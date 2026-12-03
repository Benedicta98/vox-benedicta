package hu.voxbenedicta.repertoire.v5

import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.hasTestTag
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.MainActivity
import hu.voxbenedicta.repertoire.RepertoireApp
import hu.voxbenedicta.repertoire.domain.backup.BackupFile
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.ThemeMode
import hu.voxbenedicta.repertoire.domain.settings.VisualQuality
import hu.voxbenedicta.repertoire.feature.home.DemoData
import kotlinx.coroutines.runBlocking
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** The real activity: the middle tab of the dock opens practice, whatever the data and settings. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "hu-w360dp-h800dp-xxhdpi")
class PracticeTabTest {
    @get:Rule
    val rule = createAndroidComposeRule<MainActivity>()

    private val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    private fun open(name: String, settings: AppSettings = AppSettings(), demo: Boolean = true, practising: Boolean = false) {
        container.settings.replace(settings)
        runBlocking {
            if (demo) {
                container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
                container.repertoire.reconcileAchievements()
            } else {
                container.backups.restore(BackupFile(exportedAt = 0, appVersion = "test", pieces = emptyList(), events = emptyList(), sessions = emptyList()), restoreSettings = false)
            }
        }
        rule.waitUntil(10_000) { container.overview.value.loaded && container.overview.value.pieces.size == (if (demo) DemoData.PIECE_COUNT else 0) }
        if (practising) runBlocking { container.sessions.start(container.overview.value.pieces.first().id) }
        rule.mainClock.autoAdvance = false
        rule.mainClock.advanceTimeBy(1500)
        rule.onRoot().captureRoboImage("build/screenshots/v5/practice_tab/${name}_0.png")
        rule.onNodeWithTag("nav_practice", useUnmergedTree = true).performClick()
        for (i in 1..6) {
            rule.mainClock.advanceTimeBy(320)
            rule.onRoot().captureRoboImage("build/screenshots/v5/practice_tab/${name}_$i.png")
        }
        rule.onNodeWithTag("practice_list", useUnmergedTree = true).assertExists()
    }

    @Test fun withTheDemo() = open("demo")

    private fun startFrom(tag: String, name: String) {
        open(name)
        rule.onNodeWithTag("practice_list", useUnmergedTree = true).performScrollToNode(hasTestTag(tag))
        rule.mainClock.advanceTimeBy(320)
        rule.onNodeWithTag(tag, useUnmergedTree = true).performClick()
        for (i in 1..10) {
            rule.mainClock.advanceTimeBy(320)
            rule.onRoot().captureRoboImage("build/screenshots/v5/practice_tab/${name}_start_$i.png")
        }
    }

    @Test fun chainingStartsFromThePracticeTab() = startFrom("practice_chain", "chain")

    @Test fun flowStartsFromThePracticeTab() = startFrom("practice_flow", "flow")

    @Test fun withAnEmptyRepertoire() = open("empty", demo = false)

    @Test fun whilePractising() = open("practising", practising = true)

    @Test fun cinematic() = open("cinematic", AppSettings(visualQuality = VisualQuality.CINEMATIC))

    @Test fun ultraLight() = open("ultra_light", AppSettings(visualQuality = VisualQuality.ULTRA, themeMode = ThemeMode.LIGHT))

    @Test fun eco() = open("eco", AppSettings(visualQuality = VisualQuality.CALM))

    @Test fun withSoundsAndAmbience() = open("sound", AppSettings(soundsEnabled = true, ambientSound = true))

    @Config(qualifiers = "en-w411dp-h891dp-xxhdpi")
    @Test fun english() = open("english")
}
