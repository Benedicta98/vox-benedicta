package hu.voxbenedicta.repertoire

import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.navigation.compose.rememberNavController
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.feature.home.DemoData
import hu.voxbenedicta.repertoire.feature.home.HomeScreen
import hu.voxbenedicta.repertoire.feature.piece.PieceScreen
import hu.voxbenedicta.repertoire.feature.stats.StatsScreen
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.GameBackground
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import kotlinx.coroutines.runBlocking
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Hungarian strings are longer: make sure the key screens still lay out. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "hu-w360dp-h800dp-xxhdpi")
class HungarianScreenshotTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    private val s = AppSettings(animationsEnabled = false, particlesEnabled = false, textScale = 1.3f)

    private fun shot(name: String, content: @androidx.compose.runtime.Composable (Navigator) -> Unit) {
        container.settings.replace(s)
        runBlocking { container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false) }
        rule.waitUntil(10_000) { container.overview.value.pieces.size == DemoData.PIECE_COUNT }
        rule.setContent {
            RepertoireTheme(s) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    val nav = rememberNavController()
                    GameBackground { content(Navigator(nav)) }
                }
            }
        }
        rule.mainClock.advanceTimeBy(2500)
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("build/screenshots/hu_$name.png")
    }

    @Test fun home() = shot("home") { HomeScreen(it) }

    @Test fun piece() = shot("piece") { PieceScreen(3L, false, it) }

    @Test fun stats() = shot("stats") { StatsScreen(it) }

    @Test fun flow() = shot("flow") { hu.voxbenedicta.repertoire.feature.engage.FlowScreen(2, 70..73, hu.voxbenedicta.repertoire.domain.engage.SessionOrigin.SELF, it) }

    @Test fun discovery() = shot("discovery") { hu.voxbenedicta.repertoire.feature.engage.DiscoveryScreen(it, surpriseOnOpen = true) }

    @Test fun world() = shot("world") { hu.voxbenedicta.repertoire.feature.engage.WorldScreen(it) }

    @Test fun collection() = shot("collection") { hu.voxbenedicta.repertoire.feature.engage.CollectionScreen(it) }

    @Test fun analytics() = shot("analytics") { hu.voxbenedicta.repertoire.feature.engage.AnalyticsScreen(it) }

    @Test fun trophies() = shot("trophies") { hu.voxbenedicta.repertoire.feature.trophies.TrophiesScreen(it) }

    @Test fun journal() = shot("journal") { hu.voxbenedicta.repertoire.feature.engage.JournalScreen(2, it) }

    @Test fun settings() = shot("settings") { hu.voxbenedicta.repertoire.feature.settings.SettingsScreen(it) }

    @Test fun reward() {
        container.settings.replace(s)
        runBlocking {
            container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
            container.startPractice(2, hu.voxbenedicta.repertoire.domain.model.SessionMode.FLOW, hu.voxbenedicta.repertoire.domain.engage.SessionOrigin.DISCOVERY, 70..73)
            container.applyProgress(2, hu.voxbenedicta.repertoire.domain.progress.ProgressCommand.RaiseBarsTo((70..73).toList(), hu.voxbenedicta.repertoire.domain.model.BarState.LEARNED))
            container.finishSession()
        }
        rule.waitUntil(10_000) { container.pendingReport.value != null }
        rule.setContent {
            RepertoireTheme(s) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    val nav = rememberNavController()
                    hu.voxbenedicta.repertoire.ui.components.GameBackground { hu.voxbenedicta.repertoire.feature.engage.SessionRewardScreen(Navigator(nav)) }
                }
            }
        }
        rule.mainClock.advanceTimeBy(2500)
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("build/screenshots/hu_reward.png")
    }

    @Test fun fullApp() {
        container.settings.replace(s)
        runBlocking { container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false) }
        rule.waitUntil(10_000) { container.overview.value.pieces.size == DemoData.PIECE_COUNT }
        rule.setContent {
            RepertoireTheme(s) { CompositionLocalProvider(LocalAppContainer provides container) { hu.voxbenedicta.repertoire.navigation.AppRoot() } }
        }
        rule.mainClock.advanceTimeBy(2500)
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("build/screenshots/hu_app.png")
    }
}
