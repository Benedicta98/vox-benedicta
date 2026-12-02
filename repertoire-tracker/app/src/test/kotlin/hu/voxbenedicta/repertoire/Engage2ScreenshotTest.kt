package hu.voxbenedicta.repertoire

import androidx.activity.ComponentActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.navigation.compose.rememberNavController
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.repertoire.domain.engage.SessionOrigin
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.progress.ProgressCommand
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.ThemeMode
import hu.voxbenedicta.repertoire.feature.engage.AnalyticsScreen
import hu.voxbenedicta.repertoire.feature.engage.CollectionScreen
import hu.voxbenedicta.repertoire.feature.engage.DiscoveryScreen
import hu.voxbenedicta.repertoire.feature.engage.ExperiencesScreen
import hu.voxbenedicta.repertoire.feature.engage.FlowScreen
import hu.voxbenedicta.repertoire.feature.engage.JournalScreen
import hu.voxbenedicta.repertoire.feature.engage.MemoriesScreen
import hu.voxbenedicta.repertoire.feature.engage.SessionRewardScreen
import hu.voxbenedicta.repertoire.feature.engage.WorldScreen
import hu.voxbenedicta.repertoire.feature.home.DemoData
import hu.voxbenedicta.repertoire.feature.home.HomeScreen
import hu.voxbenedicta.repertoire.feature.practice.PracticeScreen
import hu.voxbenedicta.repertoire.feature.settings.SettingsScreen
import hu.voxbenedicta.repertoire.feature.trophies.TrophiesScreen
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.GameBackground
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import kotlinx.coroutines.runBlocking
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Screenshots (and smoke tests) of every 2.0 screen with the sample repertoire. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w400dp-h880dp-xxhdpi")
class Engage2ScreenshotTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    private val noAnim = AppSettings(animationsEnabled = false, particlesEnabled = false, hapticsEnabled = false)

    private fun seed(settings: AppSettings) {
        container.settings.replace(settings)
        runBlocking {
            container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
            container.repertoire.reconcileAchievements()
        }
        rule.waitUntil(10_000) { container.overview.value.pieces.size == DemoData.PIECE_COUNT && container.engageState.value.loaded }
    }

    private fun show(name: String, settings: AppSettings = noAnim, prepare: () -> Unit = {}, content: @Composable (Navigator) -> Unit) {
        seed(settings)
        prepare()
        rule.setContent {
            RepertoireTheme(settings) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    val nav = rememberNavController()
                    GameBackground { content(Navigator(nav)) }
                }
            }
        }
        rule.mainClock.advanceTimeBy(2500)
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("build/screenshots/v2_$name.png")
    }

    private fun finishedSession() = runBlocking {
        container.startPractice(2, SessionMode.FLOW, SessionOrigin.DISCOVERY, 70..73)
        container.applyProgress(2, ProgressCommand.RaiseBarsTo((70..73).toList(), BarState.LEARNED))
        container.applyProgress(2, ProgressCommand.RaiseBarsTo((0..5).toList(), BarState.STABLE))
        container.finishSession()
        Unit
    }

    @Test fun home() = show("01_home") { HomeScreen(it) }
    @Test fun homeLight() = show("01b_home_light", noAnim.copy(themeMode = ThemeMode.LIGHT)) { HomeScreen(it) }
    @Test fun flow() = show("02_flow", prepare = { runBlocking { container.startPractice(2, SessionMode.FLOW, SessionOrigin.SELF, 70..73) } }) { FlowScreen(2, 70..73, SessionOrigin.SELF, it) }
    @Test fun reward() = show("03_reward", prepare = ::finishedSession) { SessionRewardScreen(it) }
    @Test fun discovery() = show("04_discovery") { DiscoveryScreen(it, surpriseOnOpen = true) }
    @Test fun world() = show("05_world") { WorldScreen(it) }
    @Test fun journal() = show("06_journal") { JournalScreen(2, it) }
    @Test fun experiences() = show("07_experiences") { ExperiencesScreen(it) }
    @Test fun collection() = show("08_collection") { CollectionScreen(it) }
    @Test fun memories() = show("09_memories") { MemoriesScreen(it) }
    @Test fun analytics() = show("10_analytics") { AnalyticsScreen(it) }
    @Test fun trophies() = show("11_achievements") { TrophiesScreen(it) }
    @Test fun practice() = show("12_practice") { PracticeScreen(it) }
    @Test fun settings() = show("13_settings") { SettingsScreen(it) }
    @Test fun worldThemed() = show("14_home_aurora", noAnim.copy(themeKey = "cosmic_symphony")) { HomeScreen(it) }
}
