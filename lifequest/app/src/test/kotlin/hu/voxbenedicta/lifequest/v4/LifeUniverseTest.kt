package hu.voxbenedicta.lifequest.v4

import androidx.activity.ComponentActivity
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.click
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.lifequest.TestSupport
import hu.voxbenedicta.lifequest.domain.settings.AppSettings
import hu.voxbenedicta.lifequest.domain.settings.VisualQuality
import hu.voxbenedicta.lifequest.feature.universe.LifeUniverseScreen
import hu.voxbenedicta.lifequest.feature.universe.UNIVERSE_INTRO_MS
import hu.voxbenedicta.lifequest.feature.universe.realmZoom
import hu.voxbenedicta.lifequest.ui.universe.ExplorerCamera
import hu.voxbenedicta.lifequest.ui.universe.LifeUniverseEngine
import hu.voxbenedicta.lifequest.ui.universe.LifeUniverseIntro
import hu.voxbenedicta.lifequest.ui.universe.LifeUniverseLayout
import hu.voxbenedicta.lifequest.ui.universe.MAX_UNIVERSE_STARS
import hu.voxbenedicta.lifequest.ui.universe.UCamera
import hu.voxbenedicta.lifequest.ui.universe.UMainQuest
import hu.voxbenedicta.lifequest.ui.universe.UQuest
import hu.voxbenedicta.lifequest.ui.universe.URealm
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import kotlin.math.hypot

/**
 * LifeQuest 4.1: the life universe. The core is the person, every life area a galaxy, every
 * quest and habit a star lit by its real completions, main quests constellations with
 * monuments, habit chains threads of light. The rules, then the pictures.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w360dp-h780dp-xhdpi")
class LifeUniverseTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @Before
    fun settle() = TestSupport.awaitStartup()

    private fun realms(n: Int) = List(n) { URealm(it + 1L, "Realm ${it + 1}", (it * 37f) % 360f, it * 3) }

    private fun quest(id: Long, realm: Long?, done: Int = 0, main: Long? = null, habit: Boolean = false, anchor: Long? = null, today: Boolean = false) =
        UQuest(id, "Quest $id", realm, main, habit, done, today, anchor, id.toInt())

    private fun build(realms: List<URealm>, quests: List<UQuest>, mains: List<UMainQuest> = emptyList(), level: Int = 10) =
        LifeUniverseEngine.build(realms, quests, mains, level, "Free stars")

    // ───────────────────────── the rules ─────────────────────────

    @Test
    fun theSameLifeAlwaysMakesTheSameUniverse() {
        val r = realms(5)
        val q = (1L..40L).map { quest(it, (it % 5) + 1, done = (it * 7 % 60).toInt()) }
        val a = build(r, q)
        val b = build(r, q.shuffled(java.util.Random(3)))
        assertEquals(a.stars.size, b.stars.size)
        for (s in a.stars) {
            val t = b.stars[b.starOf(s.questId)]
            assertEquals(s.x, t.x, 0.001f)
            assertEquals(s.y, t.y, 0.001f)
        }
        assertEquals(a.dust.size, b.dust.size)
    }

    @Test
    fun galaxiesNeverOverlapAndEveryStarLivesInItsOwn() {
        for (n in 1..14) for (per in listOf(0, 1, 6, 30, 80)) {
            val r = realms(n)
            var id = 0L
            val q = r.flatMap { realm -> List(if (realm.id == 1L) per * 2 else per) { quest(++id, realm.id, done = (id % 40).toInt()) } }
            val l = build(r, q)
            assertEquals(n, l.galaxies.size)
            if (n > 1) assertTrue("n=$n per=$per gap=${LifeUniverseEngine.minGap(l)}", LifeUniverseEngine.minGap(l) >= 40f)
            l.galaxies.forEach { g ->
                for (i in g.starStart until g.starEnd) {
                    val s = l.stars[i]
                    assertEquals(l.galaxies.indexOf(g), s.galaxy)
                    assertTrue(hypot(s.x - g.cx, s.y - g.cy) <= g.radius)
                }
                assertTrue("the universe holds every galaxy", hypot(g.cx, g.cy) + g.radius <= l.radius)
                assertTrue(kotlin.math.abs(g.cx) + g.radius <= l.extentX && kotlin.math.abs(g.cy) + g.radius <= l.extentY)
            }
        }
    }

    @Test
    fun aStarShinesByItsRealCompletions() {
        // The same steps as the quest cards: the first completion lights a star.
        assertEquals(0, LifeUniverseEngine.tierOf(0))
        assertEquals(1, LifeUniverseEngine.tierOf(1))
        assertEquals(1, LifeUniverseEngine.tierOf(9))
        assertEquals(2, LifeUniverseEngine.tierOf(10))
        assertEquals(3, LifeUniverseEngine.tierOf(50))
        assertEquals(4, LifeUniverseEngine.tierOf(250))
        assertEquals(5, LifeUniverseEngine.tierOf(5000))
        val l = build(realms(1), listOf(quest(1, 1, done = 0), quest(2, 1, done = 12), quest(3, 1, done = 300)))
        assertEquals(2, l.litStars)
        // The most-done star sits nearest the galaxy's heart.
        val g = l.galaxies[0]
        val d = { id: Long -> l.stars[l.starOf(id)].let { hypot(it.x - g.cx, it.y - g.cy) } }
        assertTrue(d(3) < d(2) && d(2) < d(1))
    }

    @Test
    fun mainQuestsDrawConstellationsAndCompletedOnesKeepMonuments() {
        val q = listOf(quest(1, 1, 5, main = 100), quest(2, 1, 20, main = 100), quest(3, 2, 0, main = 100), quest(4, 2, 3, main = 200), quest(5, 1, 1))
        val mains = listOf(UMainQuest(100, "Novel", 1, false), UMainQuest(200, "Concert", 2, true), UMainQuest(300, "Chorale", 2, true), UMainQuest(400, "Idea", 1, false))
        val l = build(realms(2), q, mains)
        val novel = l.constellations.first { it.mainQuestId == 100L }
        assertEquals("a main quest joins its steps, across galaxies if need be", 3, novel.stars.size)
        assertEquals(0, novel.galaxy)
        assertFalse(novel.completed)
        assertTrue(l.constellations.first { it.mainQuestId == 200L }.completed)
        val chorale = l.constellations.first { it.mainQuestId == 300L }
        assertTrue("a completed main quest without steps still keeps its monument", chorale.completed && chorale.stars.isEmpty())
        val home = l.galaxies[chorale.galaxy]
        assertEquals(2L, home.realmId)
        assertTrue(hypot(chorale.cx - home.cx, chorale.cy - home.cy) <= home.radius)
        assertNull("an unfinished main quest with no steps draws nothing", l.constellations.firstOrNull { it.mainQuestId == 400L })
        assertEquals(2, l.monuments)
        // The kin of a step: the other steps, never itself.
        assertEquals(setOf(l.starOf(2), l.starOf(3)), l.kin(1))
    }

    @Test
    fun habitChainsBecomeThreadsOfLight() {
        val q = listOf(
            quest(1, 1, 30, habit = true), quest(2, 1, 10, habit = true, anchor = 1), quest(3, 2, 4, habit = true, anchor = 2),
            quest(4, 2, habit = true, anchor = 4), quest(5, 2, habit = true, anchor = 999),
        )
        val l = build(realms(2), q)
        assertEquals("self-anchors and missing anchors are ignored", 2, l.threads.size)
        val cross = l.threads.first { l.stars[it.to].questId == 3L }
        assertEquals(2L, l.stars[cross.from].questId)
        assertTrue("a chain may cross galaxies", l.stars[cross.from].galaxy != l.stars[cross.to].galaxy)
        assertEquals(setOf(l.starOf(1), l.starOf(3)), l.kin(2))
    }

    @Test
    fun aThreadBetweenGalaxiesArcsRoundTheCoreNeverThroughIt() {
        val r = realms(6)
        val q = listOf(quest(1, 1, 5, habit = true), quest(2, 4, 5, habit = true, anchor = 1), quest(3, 1, 5, habit = true, anchor = 1))
        val l = build(r, q)
        for (t in l.threads) {
            val a = l.stars[t.from]
            val b = l.stars[t.to]
            val (cx, cy) = hu.voxbenedicta.lifequest.ui.universe.threadControl(l, a, b)
            // The curve's midpoint: (a + 2c + b) / 4.
            val mx = (a.x + 2 * cx + b.x) / 4
            val my = (a.y + 2 * cy + b.y) / 4
            assertTrue("thread ${a.questId}→${b.questId} keeps clear of the core", hypot(mx, my) > 120f)
        }
    }

    @Test
    fun theUniverseGrowsWithTheLifeLivedAndNeverShrinksForAQuietDay() {
        val r = realms(3)
        val young = build(r, listOf(quest(1, 1, 2)), level = 1)
        val grown = build(r, listOf(quest(1, 1, 900)), level = 25)
        val full = build(r, listOf(quest(1, 1, 100_000)), level = 400)
        assertTrue(grown.dust.size > young.dust.size)
        assertTrue(grown.core > young.core)
        assertEquals(1100, full.dust.size)
        assertEquals(1f, full.core, 0f)
        assertEquals(0.3f, young.core, 0.03f)
        // "Today" only adds a pulse: the same history without today's log is the same universe.
        val withToday = build(r, listOf(quest(1, 1, 40, today = true)))
        val without = build(r, listOf(quest(1, 1, 40, today = false)))
        assertEquals(withToday.stars[0].tier, without.stars[0].tier)
        assertEquals(withToday.dust.size, without.dust.size)
    }

    @Test
    fun questsWithoutAnAreaBecomeFreeStarsAndAnEmptyLifeIsAnEmptySky() {
        val l = build(realms(2), listOf(quest(1, 1), quest(2, null, 12), quest(3, 77, 3)))
        assertEquals(3, l.galaxies.size)
        val free = l.galaxyOf(null)
        assertNotNull(free)
        assertEquals("Free stars", free!!.name)
        assertEquals("unknown and missing areas both join the free stars", 2, free.starCount)
        assertNull(build(realms(2), listOf(quest(1, 1))).galaxyOf(null))
        assertTrue(build(emptyList(), emptyList()).isEmpty)
    }

    @Test
    fun aVeryFullLifeKeepsItsBrightestStars() {
        val q = (1L..900L).map { quest(it, (it % 4) + 1, done = (it % 300).toInt()) }
        val l = build(realms(4), q)
        assertEquals(MAX_UNIVERSE_STARS, l.stars.size)
        assertTrue(l.stars.minOf { it.completions } >= q.map { it.completions }.sortedDescending()[MAX_UNIVERSE_STARS - 1])
    }

    @Test
    fun theCameraMapsBothWaysAndTapsFindTheirTargets() {
        val cam = UCamera(120f, -40f, 1.7f)
        val p = cam.toScreen(33f, 77f, 1080f, 2000f)
        val back = cam.toWorld(p, 1080f, 2000f)
        assertEquals(33f, back.x, 0.01f)
        assertEquals(77f, back.y, 0.01f)
        val fit = UCamera.fit(500f, 1000f, 2000f)
        assertEquals(1f, fit.scale, 0.0001f)
        val l = build(realms(3), (1L..12L).map { quest(it, (it % 3) + 1, done = 15) })
        val explorer = ExplorerCamera()
        explorer.viewport(1000f, 2000f, l)
        assertEquals("the first view shows everything", 1f, explorer.zoom, 0.0001f)
        // The whole universe fits: every galaxy's edge is on screen.
        val whole = explorer.camera(1000f, 2000f, l)
        for (g in l.galaxies) {
            val p0 = whole.toScreen(g.cx - g.radius, g.cy - g.radius, 1000f, 2000f)
            val p1 = whole.toScreen(g.cx + g.radius, g.cy + g.radius, 1000f, 2000f)
            assertTrue(p0.x >= 0f && p1.x <= 1000f && p0.y >= 0f && p1.y <= 2000f)
        }
        explorer.gesture(Offset(500f, 1000f), Offset.Zero, 100f, 1000f, 2000f)
        assertEquals("pinching stops at the closest view", ExplorerCamera.MAX_ZOOM, explorer.zoom, 0.001f)
        val s = l.stars[5]
        assertEquals(s.questId, l.starAt(s.x + 1f, s.y - 1f, 6f)?.questId)
        assertEquals(l.galaxies[s.galaxy], l.galaxyAt(s.x, s.y))
        assertNull(l.galaxyAt(0f, 0f))
    }

    @Test
    fun theOpeningLightsTheCoreThenEveryRealmInTurn() {
        assertEquals(0f, LifeUniverseEngine.coreIgnition(0f), 0f)
        assertEquals(1f, LifeUniverseEngine.coreIgnition(0.2f), 0f)
        for (n in listOf(1, 4, 11)) {
            for (o in 0 until n) {
                var last = -1f
                for (k in 0..50) {
                    val v = LifeUniverseEngine.ignition(k / 50f, o, n)
                    assertTrue(v >= last); last = v
                }
                assertEquals(1f, LifeUniverseEngine.ignition(1f, o, n), 0f)
                assertEquals(0f, LifeUniverseEngine.ignition(0f, o, n), 0f)
            }
            if (n > 1) assertTrue("the first realm leads", LifeUniverseEngine.ignition(0.3f, 0, n) >= LifeUniverseEngine.ignition(0.3f, n - 1, n))
        }
    }

    // ───────────────────────── on screen ─────────────────────────

    private val dir = "build/screenshots/v4/universe"
    private val recordFrames: Boolean get() = File("build/record_frames").exists()
    private val high = AppSettings(visualQuality = VisualQuality.HIGH, hapticsEnabled = false, soundsEnabled = false)

    private fun film(name: String, ms: Int, keys: Map<Int, String> = emptyMap()) {
        File("$dir/frames/$name").mkdirs()
        for (f in 0 until ms / 32) {
            rule.mainClock.advanceTimeBy(32)
            val key = keys[f]?.let { "$dir/${name}_$it.png" }
            if (recordFrames) {
                val frame = "$dir/frames/$name/f%03d.png".format(f)
                rule.onRoot().captureRoboImage(frame)
                if (key != null) File(frame).copyTo(File(key), overwrite = true)
            } else if (key != null) {
                rule.onRoot().captureRoboImage(key)
            }
        }
    }

    private fun open(settings: AppSettings, intro: Boolean = false) {
        TestSupport.seedDemo(rule, settings)
        LifeUniverseIntro.played = !intro
        rule.mainClock.autoAdvance = false
        rule.setContent { TestSupport.Host(settings) { nav -> LifeUniverseScreen(nav) } }
        // The layout is built off the main thread: let frames pass until it is drawn.
        repeat(400) {
            if (rule.onAllNodes(androidx.compose.ui.test.hasTestTag("universe_canvas")).fetchSemanticsNodes().isNotEmpty()) return
            rule.mainClock.advanceTimeBy(16)
            Thread.sleep(5)
        }
        error("the universe never appeared")
    }

    /** Taps the brightest star of [g] where the camera shows it once it has flown to [g]. */
    private fun tapBrightestStar(l: LifeUniverseLayout, g: hu.voxbenedicta.lifequest.ui.universe.LGalaxy) {
        val star = (g.starStart until g.starEnd).maxBy { l.stars[it].completions }.let { l.stars[it] }
        val node = rule.onNodeWithTag("universe_canvas").fetchSemanticsNode()
        val w = node.size.width.toFloat()
        val h = node.size.height.toFloat()
        val cam = UCamera(g.cx, g.cy + g.radius * 0.35f, UCamera.fitScale(l, w, h) * realmZoom(l, g))
        val at = cam.toScreen(star.x, star.y, w, h)
        rule.onNodeWithTag("universe_canvas").performTouchInput { click(at) }
        rule.mainClock.advanceTimeBy(700)
    }

    private fun layoutNow(): LifeUniverseLayout {
        val st = TestSupport.container.state.value
        val (r, q, m) = LifeUniverseEngine.inputs(st)
        return LifeUniverseEngine.build(r, q, m, st.progress.level.level, "Free stars")
    }

    @Test
    fun theUniverseOpensWithTheCoreAndEveryRealm() {
        open(high, intro = true)
        film("universe_intro", UNIVERSE_INTRO_MS + 600, mapOf(4 to "a_core", 30 to "b_realms", 60 to "c_lit", (UNIVERSE_INTRO_MS + 400) / 32 to "d_whole"))
        rule.onNodeWithTag("universe_hint").assertIsDisplayed()
    }

    @Test
    fun aRealmFliesIntoViewAndAStarOpensItsStory() {
        open(high)
        rule.mainClock.advanceTimeBy(600)
        rule.onRoot().captureRoboImage("$dir/universe_1_overview.png")
        val l = layoutNow()
        // The first realm's chip (on screen without scrolling the row).
        val g = l.galaxies.first()
        rule.onNodeWithTag("universe_chip_${g.realmId}").performClick()
        film("universe_fly", ExplorerCamera.FLY_MS + 300, mapOf(8 to "a_leaving", 18 to "b_crane", (ExplorerCamera.FLY_MS + 200) / 32 to "c_arrived"))
        rule.onNodeWithTag("universe_realm_panel").assertIsDisplayed()
        rule.onRoot().captureRoboImage("$dir/universe_2_realm.png")

        tapBrightestStar(l, g)
        rule.onNodeWithTag("universe_star_panel").assertIsDisplayed()
        rule.onRoot().captureRoboImage("$dir/universe_3_star.png")

        rule.onNodeWithTag("universe_legend_toggle").performClick()
        rule.mainClock.advanceTimeBy(500)
        rule.onNodeWithTag("universe_legend").assertIsDisplayed()
        rule.onRoot().captureRoboImage("$dir/universe_4_legend.png")
    }

    @Test
    fun zoomButtonsDiveInWithoutAPinch() {
        open(high)
        rule.onNodeWithTag("universe_zoom_in").performClick()
        rule.mainClock.advanceTimeBy(ExplorerCamera.FLY_MS + 200L)
        rule.onNodeWithTag("universe_zoom_in").performClick()
        rule.mainClock.advanceTimeBy(ExplorerCamera.FLY_MS + 200L)
        rule.onRoot().captureRoboImage("$dir/universe_5_zoomed.png")
        rule.onNodeWithTag("universe_fit").performClick()
        rule.mainClock.advanceTimeBy(ExplorerCamera.FLY_MS + 200L)
        rule.onNodeWithTag("universe_hint").assertIsDisplayed()
    }

    @Test
    fun ecoShowsTheWholeUniverseAtOnce() {
        open(high.copy(visualQuality = VisualQuality.CALM), intro = true)
        rule.mainClock.advanceTimeBy(300)
        rule.onRoot().captureRoboImage("$dir/universe_eco.png")
        assertTrue("Eco has no opening to play", !LifeUniverseIntro.played)
    }

    @Test
    @Config(qualifiers = "hu-w360dp-h780dp-xhdpi")
    fun hungarianUniverse() {
        open(high)
        rule.mainClock.advanceTimeBy(600)
        rule.onRoot().captureRoboImage("$dir/universe_hu_overview.png")
        val l = layoutNow()
        val g = l.galaxies.first()
        rule.onNodeWithTag("universe_chip_${g.realmId}").performClick()
        rule.mainClock.advanceTimeBy(ExplorerCamera.FLY_MS + 300L)
        rule.onRoot().captureRoboImage("$dir/universe_hu_realm.png")
        rule.onNodeWithTag("universe_legend_toggle").performClick()
        rule.mainClock.advanceTimeBy(500)
        rule.onRoot().captureRoboImage("$dir/universe_hu_legend.png")
    }

    /** UX precision: Hungarian at 130 % text on a 360 dp phone; nothing may be cut or overlap. */
    @Test
    @Config(qualifiers = "hu-w360dp-h780dp-xhdpi")
    fun hungarianLargeTextKeepsEveryWordReadable() {
        open(high.copy(textScale = 1.3f))
        rule.mainClock.advanceTimeBy(600)
        rule.onRoot().captureRoboImage("$dir/universe_hu130_overview.png")
        val l = layoutNow()
        val g = l.galaxies.first()
        rule.onNodeWithTag("universe_chip_${g.realmId}").performClick()
        rule.mainClock.advanceTimeBy(ExplorerCamera.FLY_MS + 300L)
        rule.onNodeWithTag("universe_open_realm").assertIsDisplayed()
        rule.onRoot().captureRoboImage("$dir/universe_hu130_realm.png")
        tapBrightestStar(l, g)
        rule.onNodeWithTag("universe_open_quest").assertIsDisplayed()
        rule.onRoot().captureRoboImage("$dir/universe_hu130_star.png")
        rule.onNodeWithTag("universe_legend_toggle").performClick()
        rule.mainClock.advanceTimeBy(500)
        rule.onRoot().captureRoboImage("$dir/universe_hu130_legend.png")
    }

    @Test
    fun theWorldOpensTheUniverse() {
        TestSupport.seedDemo(rule, high)
        rule.mainClock.autoAdvance = false
        rule.setContent { TestSupport.Host(high) { nav -> hu.voxbenedicta.lifequest.feature.engage.WorldScreen(nav) } }
        rule.mainClock.advanceTimeBy(800)
        rule.onNodeWithTag("world_open_universe").assertIsDisplayed()
        rule.onRoot().captureRoboImage("$dir/world_entry.png")
    }
}
