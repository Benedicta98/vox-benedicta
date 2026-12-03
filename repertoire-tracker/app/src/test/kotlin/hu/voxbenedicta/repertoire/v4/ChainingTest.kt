package hu.voxbenedicta.repertoire.v4

import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.navigation.compose.rememberNavController
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.RepertoireApp
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.feature.chain.ChainPracticeScreen
import hu.voxbenedicta.repertoire.feature.home.DemoData
import hu.voxbenedicta.repertoire.feature.home.HomeScreen
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** 4.0 chaining practice and the home quick start, on the demo repertoire. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w360dp-h780dp-xxhdpi")
class ChainingTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    private val still = AppSettings(animationsEnabled = false, particlesEnabled = false, hapticsEnabled = false)

    private fun seed(settings: AppSettings) {
        container.settings.replace(settings)
        runBlocking {
            container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
            container.repertoire.reconcileAchievements()
        }
        val n = DemoData.build(container.time.today(), container.time.zone()).pieces.size
        rule.waitUntil(10_000) { container.overview.value.pieces.size == n }
    }

    private fun content(settings: AppSettings, body: @Composable (Navigator) -> Unit) {
        rule.setContent {
            RepertoireTheme(settings) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    val nav = rememberNavController()
                    hu.voxbenedicta.repertoire.ui.cosmos.CosmosBackdrop { body(Navigator(nav)) }
                }
            }
        }
    }

    private fun pump() {
        repeat(25) { Thread.sleep(15); shadowOf(Looper.getMainLooper()).idle() }
        rule.waitForIdle()
    }

    private fun settle(done: () -> Boolean) {
        repeat(200) {
            if (done()) return
            Thread.sleep(20)
            shadowOf(Looper.getMainLooper()).idle()
        }
        rule.waitUntil(5_000) { done() }
    }

    private fun shot(name: String) = rule.onRoot().captureRoboImage("build/screenshots/v4/chain/$name.png")

    /** The first not-yet-learned bar of the Franck chorale in the demo data. */
    private fun frontier(): Int = runBlocking { container.repertoire.getPiece(2)!! }.let { p ->
        (0 until p.totalBars).first { p.progress.bars[it] < BarState.LEARNED.level }
    }

    private fun clean(times: Int) = repeat(times) {
        rule.onNodeWithTag("chain_clean").performClick()
        rule.waitForIdle()
    }

    @Test
    fun cleanRepetitionsWriteRealProgress() {
        seed(still)
        val f = frontier()
        content(still) { ChainPracticeScreen(2, f..f + 3, it) }
        pump()
        settle { container.sessions.active.value?.mode == SessionMode.CHAINING }
        shot("01_unit")
        // Three clean repetitions of the first unit teach its bar.
        clean(3)
        settle { runBlocking { container.repertoire.getPiece(2)!! }.progress.bars[f] >= BarState.LEARNED.level }
        pump()
        shot("02_two_notes")
        // Five slow two-note repetitions put the bridge into practice.
        clean(5)
        settle { runBlocking { container.repertoire.getPiece(2)!! }.progress.transitions[f] >= 1 }
        pump()
        shot("03_anticipation")
        clean(3)
        pump()
        shot("04_link")
        // "Again" resets the clean streak: two more clean ones are not enough after a slip.
        clean(2)
        rule.onNodeWithTag("chain_again").performClick()
        clean(2)
        pump()
        shot("05_link_after_slip")
        assertEquals(SessionMode.CHAINING, container.sessions.active.value?.mode)
    }

    @Test
    fun finishingLeadsToTheReward() {
        seed(still)
        val f = frontier()
        content(still) { ChainPracticeScreen(2, f..f + 1, it) }
        pump()
        settle { container.sessions.active.value != null }
        clean(3)
        settle { runBlocking { container.repertoire.getPiece(2)!! }.progress.bars[f] >= BarState.LEARNED.level }
        Thread.sleep(1100) // a saved session needs real elapsed time
        rule.onNodeWithTag("chain_finish").performClick()
        settle { container.pendingReport.value != null || container.sessions.active.value == null }
        assertTrue(container.sessions.active.value == null)
    }

    @Test
    @Config(qualifiers = "hu-w360dp-h780dp-xxhdpi")
    fun hungarianLargeText() {
        val s = still.copy(textScale = 1.3f)
        seed(s)
        val f = frontier()
        content(s) { ChainPracticeScreen(2, f..f + 3, it) }
        pump()
        settle { container.sessions.active.value != null }
        shot("10_unit_hu")
        clean(3)
        pump()
        shot("11_two_notes_hu")
    }

    @Test
    fun homeQuickStartAndGoals() {
        seed(still)
        content(still) { HomeScreen(it) }
        pump()
        settle { container.overview.value.loaded }
        rule.onNodeWithTag("home_list").performScrollToNode(hasTestTag("quick_start"))
        pump()
        rule.onNodeWithTag("quick_start").assertExists()
        rule.onNodeWithTag("goals").assertExists()
        shot("20_home_quick")
        val q = runBlocking { container.insights.quickStart.first() }
        assertNotNull(q)
    }

    @Test
    @Config(qualifiers = "hu-w360dp-h780dp-xxhdpi")
    fun homeQuickStartHungarian() {
        val s = still.copy(textScale = 1.3f)
        seed(s)
        content(s) { HomeScreen(it) }
        pump()
        settle { container.overview.value.loaded }
        rule.onNodeWithTag("home_list").performScrollToNode(hasTestTag("quick_start"))
        pump()
        shot("21_home_quick_hu")
    }
}
