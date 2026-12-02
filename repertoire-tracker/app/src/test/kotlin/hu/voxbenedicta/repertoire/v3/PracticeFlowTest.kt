package hu.voxbenedicta.repertoire.v3

import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToIndex
import androidx.navigation.compose.rememberNavController
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.RepertoireApp
import hu.voxbenedicta.repertoire.domain.engage.SessionOrigin
import hu.voxbenedicta.repertoire.domain.milestone.Achievement
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.practice.InterleavingConfig
import hu.voxbenedicta.repertoire.domain.practice.InterleavingPlanner
import hu.voxbenedicta.repertoire.domain.practice.InterleavingSlot
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.ThemeMode
import hu.voxbenedicta.repertoire.domain.settings.VisualQuality
import hu.voxbenedicta.repertoire.feature.engage.FlowScreen
import hu.voxbenedicta.repertoire.feature.engage.flowLightLevel
import hu.voxbenedicta.repertoire.feature.home.DemoData
import hu.voxbenedicta.repertoire.feature.practice.InterleaveRunScreen
import hu.voxbenedicta.repertoire.feature.practice.InterleaveSetupScreen
import hu.voxbenedicta.repertoire.feature.practice.PracticeScreen
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.celebration.Celebration
import hu.voxbenedicta.repertoire.ui.celebration.CelebrationCenter
import hu.voxbenedicta.repertoire.ui.celebration.CelebrationHost
import hu.voxbenedicta.repertoire.ui.celebration.CelebrationOverlay
import hu.voxbenedicta.repertoire.ui.cosmos.CosmosBackdrop
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** 3.0 practice side: calm Flow, the practice hall, interleaving and the in-app celebrations. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w360dp-h780dp-xxhdpi")
class PracticeFlowTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    /** Stills: Cinematic quality, but no ambient motion, so the cosmic clock stands still. */
    private val still = AppSettings(animationsEnabled = false, particlesEnabled = false, hapticsEnabled = false)
    private val stillHu = still.copy(textScale = 1.3f)

    private fun seed(settings: AppSettings) {
        container.settings.replace(settings)
        runBlocking {
            container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
            container.repertoire.reconcileAchievements()
        }
        rule.waitUntil(10_000) { container.overview.value.pieces.size == DemoData.build(container.time.today(), container.time.zone()).pieces.size }
    }

    private fun content(settings: AppSettings, body: @Composable (Navigator) -> Unit) {
        rule.setContent {
            RepertoireTheme(settings) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    val nav = rememberNavController()
                    CosmosBackdrop { body(Navigator(nav)) }
                }
            }
        }
    }

    /** Room flows run on background threads: pump real time before looking. */
    private fun pump() {
        repeat(20) { Thread.sleep(15); shadowOf(Looper.getMainLooper()).idle() }
        rule.waitForIdle()
    }

    private fun settle(done: () -> Boolean) {
        repeat(150) {
            if (done()) return
            Thread.sleep(20)
            shadowOf(Looper.getMainLooper()).idle()
        }
        rule.waitUntil(5_000) { done() }
    }

    private fun shot(name: String) = rule.onRoot().captureRoboImage("build/screenshots/v3/practice/$name.png")

    // ── Pure logic ──

    @Test
    fun flowLightGrowsOnlyWithMarkedSteps() {
        assertEquals(0.35f, flowLightLevel(0), 0.0001f)
        assertEquals(flowLightLevel(0), flowLightLevel(-4), 0f)
        var last = flowLightLevel(0)
        for (g in 1..80) {
            val l = flowLightLevel(g)
            assertTrue(l > last && l <= 1f)
            last = l
        }
    }

    // ── Flow ──

    private fun flow(name: String, settings: AppSettings = still) {
        seed(settings)
        runBlocking { container.startPractice(2, SessionMode.FLOW, SessionOrigin.SELF, 70..73) }
        content(settings) { FlowScreen(2, 70..73, SessionOrigin.SELF, it) }
        pump()
        shot(name)
    }

    @Test fun flowDark() = flow("30_flow")

    @Test fun flowForest() = flow("31_flow_forest", still.copy(themeKey = "enchanted_forest"))

    @Test fun flowSymphony() = flow("32_flow_symphony", still.copy(themeKey = "cosmic_symphony"))

    /** Flow stays a night sanctuary even when the app is light. */
    @Test fun flowInLightApp() = flow("33_flow_light_app", still.copy(themeMode = ThemeMode.LIGHT, themeKey = "golden_cathedral"))

    @Test
    @Config(qualifiers = "hu-w360dp-h780dp-xxhdpi")
    fun flowHu() = flow("hu_30_flow", stillHu)

    @Test
    fun flowMarkingRaisesBarsAndBrightens() {
        seed(still)
        runBlocking { container.startPractice(2, SessionMode.FLOW, SessionOrigin.SELF, 70..73) }
        content(still) { FlowScreen(2, 70..73, SessionOrigin.SELF, it) }
        pump()
        rule.onNodeWithText("Stable").performScrollTo().performClick()
        settle { container.overview.value.pieces.first { it.id == 2L }.progress.bars.let { b -> (70..73).all { b[it] >= BarState.STABLE.level } } }
        pump()
        rule.onNodeWithText("+", substring = true).assertExists()
        shot("34_flow_marked")
        rule.onNodeWithTag("flow_finish").assertIsDisplayed() // pinned: always reachable
        assertTrue(container.celebrations.deferred)
    }

    // ── The practice hall ──

    private fun hall(name: String, settings: AppSettings, scrollTo: Int? = null) {
        seed(settings)
        content(settings) { PracticeScreen(it) }
        pump()
        if (scrollTo != null) {
            rule.onNodeWithTag("practice_list").performScrollToIndex(scrollTo)
            pump()
        }
        shot(name)
    }

    @Test fun practiceHall() = hall("40_practice", still)

    @Test fun practiceHallModes() = hall("40b_practice_modes", still, scrollTo = 2)

    @Test fun practiceHallLightWorld() = hall("41_practice_light_cathedral", still.copy(themeMode = ThemeMode.LIGHT, themeKey = "golden_cathedral"))

    @Test
    @Config(qualifiers = "hu-w360dp-h780dp-xxhdpi")
    fun practiceHallHu() = hall("hu_40_practice", stillHu)

    @Test
    @Config(qualifiers = "hu-w360dp-h780dp-xxhdpi")
    fun practiceHallModesHu() = hall("hu_40b_practice_modes", stillHu, scrollTo = 2)

    // ── Interleaving ──

    @Test
    fun interleaveSetup() {
        seed(still)
        content(still) { InterleaveSetupScreen(it) }
        pump()
        shot("42_interleave_setup")
    }

    @Test
    @Config(qualifiers = "hu-w360dp-h780dp-xxhdpi")
    fun interleaveSetupHu() {
        seed(stillHu)
        content(stillHu) { InterleaveSetupScreen(it) }
        pump()
        shot("hu_42_interleave_setup")
    }

    private fun startRound(advance: Int) {
        val pieces = container.overview.value.pieces.filter { !it.archived && !it.stats.isFullyLearned }.take(4)
        val progress = container.overview.value.pieces.associate { it.id to it.progress }
        var state = InterleavingPlanner.start(InterleavingConfig(slots = pieces.map { InterleavingSlot(it.id, 2) }), { progress[it] })
        repeat(advance) { state = InterleavingPlanner.advance(state, { progress[it] }) }
        runBlocking { container.sessions.start(state.current!!.pieceId, SessionMode.INTERLEAVING, state) }
    }

    @Test
    fun interleaveRun() {
        seed(still)
        startRound(advance = 1)
        content(still) { InterleaveRunScreen(it) }
        pump()
        shot("43_interleave_run")
    }

    @Test
    @Config(qualifiers = "hu-w360dp-h780dp-xxhdpi")
    fun interleaveRunHu() {
        seed(stillHu)
        startRound(advance = 2)
        content(stillHu) { InterleaveRunScreen(it) }
        pump()
        shot("hu_43_interleave_run")
    }

    // ── In-app celebrations ──

    private fun celebration(name: String, settings: AppSettings, e: Celebration) {
        seed(settings)
        content(settings) { CelebrationOverlay(e) {} }
        pump()
        shot(name)
    }

    @Test fun celebrationLevelUp() = celebration("50_celebration_level", still, Celebration.LevelUp(1, 12))

    @Test fun celebrationTrophy() = celebration("51_celebration_trophy", still, Celebration.AchievementUnlocked(2, Achievement.FIRST_PERFORMANCE_PIECE))

    @Test
    @Config(qualifiers = "hu-w360dp-h780dp-xxhdpi")
    fun celebrationMilestoneHu() = celebration("hu_52_celebration_milestone", stillHu, Celebration.Milestone(3, 2, "César Franck", "Choral No. 3 a-Moll", 75))

    @Test
    fun celebrationIsShortAndDismissedByATap() {
        val cinematic = AppSettings(particlesEnabled = false, hapticsEnabled = false)
        seed(cinematic)
        val center = CelebrationCenter()
        rule.mainClock.autoAdvance = false
        rule.setContent {
            RepertoireTheme(cinematic) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    Box(Modifier.fillMaxSize()) { CelebrationHost(center.events) }
                }
            }
        }
        rule.mainClock.advanceTimeBy(200)
        center.emit(Celebration.LevelUp(center.nextId(), 7))
        rule.mainClock.advanceTimeBy(700)
        rule.onNodeWithTag("celebration").assertExists()
        rule.onNodeWithTag("celebration").performClick()
        rule.mainClock.advanceTimeBy(300)
        rule.onNodeWithTag("celebration").assertDoesNotExist()
        // Left alone, it leaves by itself after a few seconds.
        center.emit(Celebration.Milestone(center.nextId(), 2, "César Franck", "Choral No. 3", 50))
        rule.mainClock.advanceTimeBy(700)
        rule.onNodeWithTag("celebration").assertExists()
        rule.mainClock.advanceTimeBy(3_200)
        rule.onNodeWithTag("celebration").assertDoesNotExist()
    }

    @Test
    fun calmCelebrationIsAStillFade() {
        val calm = AppSettings(visualQuality = VisualQuality.CALM, hapticsEnabled = false, textScale = 1.3f)
        celebration("53_celebration_calm", calm, Celebration.LevelUp(4, 12))
        rule.onNodeWithText("Level 12", substring = true).assertExists()
    }
}
