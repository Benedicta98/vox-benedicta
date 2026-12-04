package hu.voxbenedicta.lifequest.v4

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.TestSupport
import hu.voxbenedicta.lifequest.domain.model.Project
import hu.voxbenedicta.lifequest.domain.model.ProjectStatus
import hu.voxbenedicta.lifequest.domain.settings.AppSettings
import hu.voxbenedicta.lifequest.domain.settings.VisualQuality
import hu.voxbenedicta.lifequest.ui.charts.ChartMotion
import hu.voxbenedicta.lifequest.ui.charts.ChartSeries
import hu.voxbenedicta.lifequest.ui.charts.ColumnChart
import hu.voxbenedicta.lifequest.ui.charts.DonutChart
import hu.voxbenedicta.lifequest.ui.charts.LineChart
import hu.voxbenedicta.lifequest.ui.charts.Slice
import hu.voxbenedicta.lifequest.ui.cosmos.CosmosBackdrop
import hu.voxbenedicta.lifequest.ui.cosmos.LocalWorldLife
import hu.voxbenedicta.lifequest.ui.cosmos.SceneKind
import hu.voxbenedicta.lifequest.ui.cosmos.WorldLife
import hu.voxbenedicta.lifequest.ui.cosmos.Worlds
import hu.voxbenedicta.lifequest.ui.theme.LifeQuestTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * LifeQuest 4.0 cycle 5: worlds that answer a life really lived (their own lights, a star for
 * every completed main quest, a warmer horizon on a day with activity) and charts that draw
 * themselves in. The rules, then the pictures.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w360dp-h640dp-xhdpi")
class LivingWorldTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    /** The app's first-start work ends inside this test, never in the next one. */
    @Before
    fun settle() = TestSupport.awaitStartup()

    private val container get() = TestSupport.container
    private val day = 86_400_000L
    private val now = 20_000L * day + 10 * 3_600_000L

    private fun project(id: Long, status: ProjectStatus, completedAt: Long? = null) =
        Project(id = id, title = "Main quest $id", status = status, completedAt = completedAt)

    // ───────────────────────── the rules ─────────────────────────

    @Test
    fun aWorldGrowsWithTheLifeLived() {
        val beginning = WorldLife.of(1, 0, false, emptyList(), now)
        val middle = WorldLife.of(20, 60, false, emptyList(), now)
        val full = WorldLife.of(WorldLife.FULL_LEVEL, WorldLife.FULL_DAYS, false, emptyList(), now)
        assertTrue(beginning.glow < middle.glow && middle.glow < full.glow)
        assertEquals(1f, full.glow, 0.001f)
        // A new life still has a little light, and a long one never overflows.
        assertTrue(beginning.glow > 0f)
        assertEquals(1f, WorldLife.of(300, 5000, true, emptyList(), now).glow, 0.001f)
        // Both measures count: the level alone and the days alone each light the world.
        assertTrue(WorldLife.of(20, 0, false, emptyList(), now).glow > beginning.glow)
        assertTrue(WorldLife.of(1, 60, false, emptyList(), now).glow > beginning.glow)
        // The world's own lights: always a few, all of them at the top, never more than it has.
        assertEquals(2, WorldLife.lit(0f))
        assertEquals(WorldLife.MOTIFS, WorldLife.lit(1f))
        assertTrue(WorldLife.lit(beginning.glow) < WorldLife.lit(full.glow))
        // The air fills with the life, within the graphics profile's budget.
        assertEquals(24, WorldLife.particles(40, 0f))
        assertEquals(40, WorldLife.particles(40, 1f))
        assertEquals(0, WorldLife.particles(0, 1f))
    }

    @Test
    fun aDayWithActivityWakesTheWorldAndAQuietDayTakesNothingAway() {
        val active = WorldLife.of(8, 30, awake = true, projects = emptyList(), now = now)
        val quiet = WorldLife.of(8, 30, awake = false, projects = emptyList(), now = now)
        assertTrue(active.awake)
        assertFalse(quiet.awake)
        assertEquals("a quiet day dims nothing", active.glow, quiet.glow, 0.0001f)
    }

    @Test
    fun everyCompletedMainQuestStaysInTheSkyAsAStar() {
        val projects = listOf(
            project(1, ProjectStatus.COMPLETED, now - 30 * day),
            project(2, ProjectStatus.COMPLETED, now - 2 * day),
            project(3, ProjectStatus.ACTIVE),
            project(4, ProjectStatus.PAUSED),
            project(5, ProjectStatus.ARCHIVED, now - 3 * day), // set aside: not a star
            project(6, ProjectStatus.COMPLETED, null), // no date: nothing to remember it by
        )
        val life = WorldLife.of(10, 40, false, projects, now)
        assertEquals(2, life.memories.size)
        assertEquals("the newest first, and it is recent", listOf(true, false), life.memories.map { it.recent })
        // A main quest keeps its place in the sky, whatever else grows.
        assertEquals(life.memories.map { it.seed }, WorldLife.of(12, 80, true, projects, now + 1000).memories.map { it.seed })
        // At most forty stars, the newest kept.
        val many = (1L..60L).map { project(it, ProjectStatus.COMPLETED, now - it * day) }
        val crowded = WorldLife.of(10, 40, false, many, now)
        assertEquals(WorldLife.MAX_MEMORIES, crowded.memories.size)
        assertEquals(WorldLife.seedOf(many.first()), crowded.memories.first().seed)
        for (seed in -500..500) {
            val p = WorldLife.memoryPosition(seed * 7919)
            assertTrue(p.x in 0.05f..0.95f && p.y in 0.04f..0.4f)
        }
    }

    @Test
    fun chartsDrawThemselvesInAndEndWhole() {
        assertEquals(0f, ChartMotion.columnShare(0f, 0, 7), 0f)
        assertEquals(1f, ChartMotion.columnShare(1f, 6, 7), 0f)
        assertTrue("the first column leads", ChartMotion.columnShare(0.3f, 0, 7) > ChartMotion.columnShare(0.3f, 6, 7))
        var last = -1f
        for (k in 0..20) {
            val v = ChartMotion.columnShare(k / 20f, 3, 7)
            assertTrue(v >= last); last = v
        }
        assertEquals(0f, ChartMotion.sweep(0f), 0f)
        assertEquals(360f, ChartMotion.sweep(1f), 0.001f)
        assertEquals(2f, ChartMotion.head(0.5f, 5), 0.0001f)
        assertEquals(0f, ChartMotion.head(0.5f, 1), 0f)
    }

    // ───────────────────────── on screen ─────────────────────────

    private val dir = "build/screenshots/v4/living"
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

    private fun memories(n: Int, recent: Int) = List(n) { WorldLife.Memory(seed = 7_919 * (it + 3) xor 0x5bd1e995, recent = it < recent) }

    @Test
    fun everyWorldLightsUpWithTheLife() {
        TestSupport.seedDemo(rule, high)
        rule.mainClock.autoAdvance = false
        var settings by mutableStateOf(high)
        var life by mutableStateOf(WorldLife())
        rule.setContent {
            LifeQuestTheme(settings) {
                CompositionLocalProvider(LocalAppContainer provides container, LocalWorldLife provides life) {
                    CosmosBackdrop()
                }
            }
        }
        val dim = WorldLife(glow = 0.12f)
        val alive = WorldLife(glow = 1f, awake = true, memories = memories(9, 2))
        for (w in Worlds.ALL) {
            settings = high.copy(themeKey = w.theme.key)
            life = dim
            rule.mainClock.advanceTimeBy(1200)
            rule.onRoot().captureRoboImage("$dir/world_${w.theme.key}_1_beginning.png")
            life = alive
            rule.mainClock.advanceTimeBy(1200)
            rule.onRoot().captureRoboImage("$dir/world_${w.theme.key}_2_alive.png")
        }
    }

    @Test
    fun aLivingWorldBreathes() {
        TestSupport.seedDemo(rule, high)
        rule.mainClock.autoAdvance = false
        val cathedral = Worlds.ALL.first { it.scene == SceneKind.CATHEDRAL }.theme.key
        rule.setContent {
            LifeQuestTheme(high.copy(themeKey = cathedral)) {
                CompositionLocalProvider(LocalAppContainer provides container, LocalWorldLife provides WorldLife(glow = 0.9f, awake = true, memories = memories(8, 2))) {
                    CosmosBackdrop()
                }
            }
        }
        film("living_cathedral", 4000, mapOf(0 to "a", 60 to "b", 120 to "c"))
    }

    @Test
    fun ecoKeepsTheLightsStill() {
        TestSupport.seedDemo(rule, high)
        rule.mainClock.autoAdvance = false
        rule.setContent {
            LifeQuestTheme(high.copy(visualQuality = VisualQuality.CALM)) {
                CompositionLocalProvider(LocalAppContainer provides container, LocalWorldLife provides WorldLife(glow = 1f, awake = true, memories = memories(6, 1))) {
                    CosmosBackdrop()
                }
            }
        }
        rule.mainClock.advanceTimeBy(800)
        rule.onRoot().captureRoboImage("$dir/eco_alive.png")
    }

    @Test
    fun chartsRevealTheirData() {
        rule.mainClock.autoAdvance = false
        val gold = Color(0xFFE8C66A)
        val blue = Color(0xFF7FB2FF)
        rule.setContent {
            LifeQuestTheme(high) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    CosmosBackdrop(scene = false) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                            val days = listOf("M", "T", "W", "T", "F", "S", "S")
                            LineChart(
                                listOf(ChartSeries("XP", gold, listOf(30f, 80f, 120f, 110f, 180f, 240f, 310f)), ChartSeries("Quests", blue, listOf(0f, 20f, 50f, 60f, 90f, 120f, 170f))),
                                days, Modifier.fillMaxWidth().height(170.dp),
                            )
                            ColumnChart(listOf(ChartSeries("Minutes", gold, listOf(25f, 40f, 0f, 55f, 30f, 70f, 45f))), days, Modifier.fillMaxWidth().height(150.dp))
                            DonutChart(
                                listOf(Slice("Body", 30f, blue), Slice("Mind", 45f, gold), Slice("Heart", 25f, Color(0xFF9BE3B0))),
                                "XP", "100", Modifier.size(170.dp),
                            )
                        }
                    }
                }
            }
        }
        film("charts_reveal", 1400, mapOf(4 to "a_start", 13 to "b_middle", 40 to "c_whole"))
    }
}
