package hu.voxbenedicta.lifequest.v4

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.TestSupport
import hu.voxbenedicta.lifequest.domain.engage.FinaleStyle
import hu.voxbenedicta.lifequest.domain.model.BranchTemplate
import hu.voxbenedicta.lifequest.domain.model.ProjectStatus
import hu.voxbenedicta.lifequest.domain.settings.AppSettings
import hu.voxbenedicta.lifequest.domain.settings.VisualQuality
import hu.voxbenedicta.lifequest.ui.celebration.Celebration
import hu.voxbenedicta.lifequest.ui.celebration.CelebrationHost
import hu.voxbenedicta.lifequest.ui.celebration.Finale
import hu.voxbenedicta.lifequest.ui.cosmos.CosmosBackdrop
import hu.voxbenedicta.lifequest.ui.theme.LifeQuestTheme
import hu.voxbenedicta.lifequest.util.SoundFx
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * LifeQuest 4.0 cycle 4: a completed main quest's finale in eight moments, staged in the
 * style of its realm (vitality, scholar, hearth, artisan, voyage). Key stills always; full
 * frame sequences for the videos when asked (app/build/record_frames).
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w360dp-h780dp-xhdpi")
class FinaleTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    /** The app's first-start work ends inside this test, never in the next one. */
    @Before
    fun settle() = TestSupport.awaitStartup()

    private val container get() = TestSupport.container
    private val high = AppSettings(visualQuality = VisualQuality.HIGH, hapticsEnabled = false, soundsEnabled = false)

    // ───────────────────────── the rules ─────────────────────────

    @Test
    fun eachRealmIsStagedAsItSounds() {
        assertEquals(FinaleStyle.VITALITY, FinaleStyle.of(BranchTemplate.PHYSICAL))
        assertEquals(FinaleStyle.SCHOLAR, FinaleStyle.of(BranchTemplate.KNOWLEDGE))
        assertEquals(FinaleStyle.HEARTH, FinaleStyle.of(BranchTemplate.RELATIONSHIPS))
        assertEquals(FinaleStyle.ARTISAN, FinaleStyle.of(BranchTemplate.CREATIVITY))
        assertEquals(FinaleStyle.VOYAGE, FinaleStyle.of(null))
        // Each style has its own fanfare.
        assertEquals(FinaleStyle.entries.size, FinaleStyle.entries.map { SoundFx.completionKind(it) }.toSet().size)
    }

    @Test
    fun stepsLightInTheirRealmsRhythm() {
        for (style in FinaleStyle.entries) {
            val o = Finale.order(style, 40, Finale.columns(40), 7)
            assertTrue("$style stays inside the moment", o.all { it in 0f..0.95f })
        }
        // Vitality: heartbeats — a step within a beat follows quickly, a new beat waits.
        val v = Finale.order(FinaleStyle.VITALITY, 36, 9, 1)
        assertTrue(v[1] - v[0] < 0.03f)
        assertTrue(v[6] - v[5] > 0.08f)
        // Scholar: both ends at once, meeting in the middle.
        val s = Finale.order(FinaleStyle.SCHOLAR, 21, 7, 1)
        assertEquals(s.first(), s.last(), 0.0001f)
        assertEquals(s.max(), s[10], 0.0001f)
        // Hearth: a swell, never going back.
        val h = Finale.order(FinaleStyle.HEARTH, 30, 6, 1)
        assertTrue((1 until h.size).all { h[it] >= h[it - 1] })
        // Artisan: chance, but every step once.
        val a = Finale.order(FinaleStyle.ARTISAN, 30, 6, 3)
        assertEquals(30, a.toSet().size)
        // Voyage: the horizon passes column by column.
        val y = Finale.order(FinaleStyle.VOYAGE, 24, 6, 1)
        assertEquals(y[0], y[6], 0.0001f)
        assertTrue(y[5] > y[0])
    }

    @Test
    fun theStageShowsTheRealWay() {
        val few = Finale.cells(steps = 3, milestones = 2)
        assertEquals("even a short way has its moment", Finale.MIN_CELLS, few.size)
        assertEquals(2, few.count { it == 1 })
        val long = Finale.cells(steps = 400, milestones = 5)
        assertEquals(Finale.MAX_CELLS, long.size)
        assertEquals(5, long.count { it == 1 })
        val mid = Finale.cells(steps = 30, milestones = 4)
        assertEquals(34, mid.size)
        // Milestones are spread along the way, not bunched at its start.
        val at = mid.indices.filter { mid[it] == 1 }
        assertTrue(at.first() > 3 && at.last() < 31)
        val stars = Finale.constellation(42, 10)
        assertEquals(10, stars.size)
        assertTrue(stars.all { it.x in 0f..1f && it.y in 0f..1f })
        assertEquals(stars, Finale.constellation(42, 10))
    }

    @Test
    fun theEightMomentsFollowEachOther() {
        val t = listOf(100f, 2000f, 3000f, 3900f, 4500f, 5000f, 5600f, 6500f)
        assertEquals((1..8).toList(), t.map { Finale.stage(it) })
    }

    @Test
    fun theDateRollsIntoPlace() {
        val text = "Completed on 4 December 2026"
        assertEquals(text, Finale.roll(text, 1f))
        val mid = Finale.roll(text, 0.3f)
        assertEquals(text.length, mid.length)
        assertEquals(text.filter { !it.isDigit() }, mid.filter { !it.isDigit() })
    }

    @Test
    fun aCompletedMainQuestTakesTheStageFirst() {
        TestSupport.seedDemo(rule, high)
        val p = container.state.value.projects.first { it.status != ProjectStatus.COMPLETED }
        val got = mutableListOf<Celebration>()
        val job = CoroutineScope(Dispatchers.Unconfined).launch { container.celebrations.events.collect { got += it } }
        val result = runBlocking { container.repo.setProjectStatus(p.id, ProjectStatus.COMPLETED) }
        assertNotNull("the first completion pays its XP", result)
        container.celebrate(result!!)
        job.cancel()
        assertTrue(got.first() is Celebration.XpGain)
        val finale = got[1] as Celebration.MainQuestCompleted
        assertEquals(p.id, finale.projectId)
        assertEquals(p.title, finale.title)
        val branch = p.branchId?.let { container.state.value.branchById[it] }
        assertEquals(FinaleStyle.of(branch?.template), finale.style)
        assertTrue(finale.place >= 1)
        assertEquals(container.state.value.logs.count { it.projectId == p.id && it.source != hu.voxbenedicta.lifequest.domain.model.LogSource.PROJECT_COMPLETE }, finale.steps)
    }

    // ───────────────────────── on screen ─────────────────────────

    private fun stage(settings: AppSettings) {
        TestSupport.seedDemo(rule, settings)
        rule.mainClock.autoAdvance = false
        rule.setContent {
            LifeQuestTheme(settings) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    CosmosBackdrop {
                        Box(Modifier.fillMaxSize()) { CelebrationHost(container.celebrations.events) }
                    }
                }
            }
        }
        rule.mainClock.advanceTimeBy(500)
    }

    private val dir = "build/screenshots/v4/finale"
    private val recordFrames: Boolean get() = File("build/record_frames").exists()

    private fun film(name: String, ms: Int, keys: Map<Int, String> = emptyMap()) {
        File("$dir/frames/$name").mkdirs()
        val frames = ms / 32
        for (f in 0 until frames) {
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

    /** The eight moments, each at its key frame (32 ms per frame). */
    private val moments = mapOf(
        37 to "1_steps", 78 to "2_constellation", 100 to "3_wave", 125 to "4_trophy",
        150 to "5_card", 172 to "6_name", 190 to "7_date", 203 to "8_gallery", 232 to "9_done",
    )

    private fun finale(style: FinaleStyle, title: String, steps: Int = 34, milestones: Int = 4, place: Int = 3): Celebration.MainQuestCompleted {
        val st = container.state.value
        val branch = st.branches.firstOrNull { FinaleStyle.of(it.template) == style } ?: st.branches.first()
        val c = container.celebrations
        return Celebration.MainQuestCompleted(c.nextId(), 900L + style.ordinal, title, "flag", branch.id, style, steps, milestones, container.time.now(), place)
    }

    @Test
    fun aVitalityFinaleInEightMoments() {
        stage(high)
        container.celebrations.emit(finale(FinaleStyle.VITALITY, "Run a half marathon"))
        film("finale_vitality", 7500, moments)
        rule.onNodeWithTag("finale_style_vitality", useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("finale_title", useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("finale_steps", useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("finale_date", useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("finale_gallery", useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("finale_skip", useUnmergedTree = true).assertDoesNotExist()
        // It waits for the person; a tap closes it.
        rule.mainClock.advanceTimeBy(5000)
        rule.onNodeWithTag("quest_finale", useUnmergedTree = true).performClick()
        rule.mainClock.advanceTimeBy(300)
        rule.onNodeWithTag("quest_finale", useUnmergedTree = true).assertDoesNotExist()
    }

    @Test
    fun aVoyageFinale() {
        stage(high)
        container.celebrations.emit(finale(FinaleStyle.VOYAGE, "Walk the Camino", steps = 60, milestones = 6, place = 1))
        film("finale_voyage", 7500, moments)
        rule.onNodeWithTag("finale_style_voyage", useUnmergedTree = true).assertExists()
    }

    @Test
    fun everyRealmStagesItsOwnFinaleAndEachCanBeSkipped() {
        stage(high)
        val cast = listOf(
            FinaleStyle.VITALITY to "Run a half marathon",
            FinaleStyle.SCHOLAR to "Finish the data course",
            FinaleStyle.HEARTH to "Family garden",
            FinaleStyle.ARTISAN to "Record an album",
            FinaleStyle.VOYAGE to "Walk the Camino",
        )
        for ((style, title) in cast) {
            val key = style.name.lowercase()
            container.celebrations.emit(finale(style, title))
            rule.mainClock.advanceTimeBy(1300)
            rule.onRoot().captureRoboImage("$dir/realm_${key}_1_steps.png")
            rule.mainClock.advanceTimeBy(1950)
            rule.onRoot().captureRoboImage("$dir/realm_${key}_2_wave.png")
            rule.mainClock.advanceTimeBy(800)
            rule.onRoot().captureRoboImage("$dir/realm_${key}_3_trophy.png")
            // Skip: straight to the finished picture.
            rule.onNodeWithTag("finale_skip", useUnmergedTree = true).performClick()
            rule.mainClock.advanceTimeBy(400)
            rule.onNodeWithTag("finale_style_$key", useUnmergedTree = true).assertExists()
            rule.onNodeWithTag("finale_skip", useUnmergedTree = true).assertDoesNotExist()
            rule.onRoot().captureRoboImage("$dir/realm_${key}_4_done.png")
            rule.onNodeWithTag("quest_finale", useUnmergedTree = true).performClick()
            rule.mainClock.advanceTimeBy(300)
            rule.onNodeWithTag("quest_finale", useUnmergedTree = true).assertDoesNotExist()
        }
    }

    @Test
    fun backSkipsThenCloses() {
        stage(high)
        container.celebrations.emit(finale(FinaleStyle.SCHOLAR, "Finish the data course"))
        rule.mainClock.advanceTimeBy(1500)
        rule.activityRule.scenario.onActivity { it.onBackPressedDispatcher.onBackPressed() }
        rule.mainClock.advanceTimeBy(400)
        rule.onNodeWithTag("finale_skip", useUnmergedTree = true).assertDoesNotExist()
        rule.onNodeWithTag("finale_gallery", useUnmergedTree = true).assertExists()
        rule.activityRule.scenario.onActivity { it.onBackPressedDispatcher.onBackPressed() }
        rule.mainClock.advanceTimeBy(400)
        rule.onNodeWithTag("quest_finale", useUnmergedTree = true).assertDoesNotExist()
        assertTrue("the screen stays", !rule.activity.isFinishing)
    }

    @Test
    fun ecoShowsTheFinishedPictureAtOnce() {
        stage(AppSettings(visualQuality = VisualQuality.CALM, hapticsEnabled = false, soundsEnabled = false))
        container.celebrations.emit(finale(FinaleStyle.HEARTH, "Family garden", place = 1))
        rule.mainClock.advanceTimeBy(900)
        rule.onNodeWithTag("finale_skip", useUnmergedTree = true).assertDoesNotExist()
        rule.onNodeWithTag("finale_title", useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("finale_gallery", useUnmergedTree = true).assertExists()
        rule.onRoot().captureRoboImage("$dir/eco_finale.png")
        rule.mainClock.autoAdvance = true
        rule.onNodeWithTag("quest_finale", useUnmergedTree = true).performClick()
        rule.waitForIdle()
        rule.onNodeWithTag("quest_finale", useUnmergedTree = true).assertDoesNotExist()
    }

    @Test
    @Config(qualifiers = "hu-w360dp-h780dp-xhdpi")
    fun hungarianFinale() {
        stage(high)
        container.celebrations.emit(finale(FinaleStyle.ARTISAN, "Saját album felvétele"))
        rule.mainClock.advanceTimeBy(1000)
        rule.onNodeWithTag("finale_skip", useUnmergedTree = true).performClick()
        rule.mainClock.advanceTimeBy(400)
        rule.onRoot().captureRoboImage("$dir/hu_finale_artisan.png")
    }
}
