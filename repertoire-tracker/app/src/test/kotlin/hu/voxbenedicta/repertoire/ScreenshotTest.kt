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
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.ThemeMode
import hu.voxbenedicta.repertoire.feature.home.DemoData
import hu.voxbenedicta.repertoire.feature.home.HomeScreen
import hu.voxbenedicta.repertoire.feature.piece.PieceScreen
import hu.voxbenedicta.repertoire.feature.practice.InterleaveSetupScreen
import hu.voxbenedicta.repertoire.feature.practice.PracticeScreen
import hu.voxbenedicta.repertoire.feature.repertoire.PieceEditorScreen
import hu.voxbenedicta.repertoire.feature.repertoire.RepertoireScreen
import hu.voxbenedicta.repertoire.feature.settings.SettingsScreen
import hu.voxbenedicta.repertoire.feature.stats.StatsScreen
import hu.voxbenedicta.repertoire.feature.trophies.TrophiesScreen
import hu.voxbenedicta.repertoire.navigation.AppRoot
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.celebration.Celebration
import hu.voxbenedicta.repertoire.ui.components.GameBackground
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import kotlinx.coroutines.runBlocking
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/**
 * Renders every main screen with the sample repertoire. Doubles as a smoke test
 * (each screen must compose without crashing) and produces review images under
 * app/build/screenshots/.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w400dp-h880dp-xxhdpi")
class ScreenshotTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    private fun seed(settings: AppSettings = AppSettings()) {
        container.settings.replace(settings)
        runBlocking {
            container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
            container.repertoire.reconcileAchievements()
        }
        rule.waitUntil(10_000) { container.overview.value.pieces.size == DemoData.PIECE_COUNT && container.overview.value.unlocked.isNotEmpty() }
    }

    private fun show(name: String, settings: AppSettings = AppSettings(), content: @Composable (Navigator) -> Unit) {
        seed(settings)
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
        rule.onRoot().captureRoboImage("build/screenshots/$name.png")
    }

    private val noAnim = AppSettings(animationsEnabled = false, particlesEnabled = false)

    @Test fun home() = show("01_home", noAnim) { HomeScreen(it) }

    @Test fun homeLight() = show("01b_home_light", noAnim.copy(themeMode = ThemeMode.LIGHT)) { HomeScreen(it) }

    @Test fun repertoire() = show("02_repertoire", noAnim) { RepertoireScreen(it) }

    @Test fun piece() = show("03_piece_bach", noAnim) { PieceScreen(1L, startPractice = false, navigator = it) }

    @Test fun pieceSelection() {
        show("03b_piece_franck_selection", noAnim) { nav ->
            PieceScreen(2L, startPractice = false, navigator = nav)
        }
    }

    @Test fun editor() = show("04_editor", noAnim) { PieceEditorScreen(1L, it) }

    @Test fun practice() = show("05_practice", noAnim) { PracticeScreen(it) }

    @Test fun interleaveSetup() = show("06_interleave_setup", noAnim) { InterleaveSetupScreen(it) }

    @Test fun stats() = show("07_stats", noAnim) { StatsScreen(it) }

    @Test fun trophies() = show("08_trophies", noAnim) { TrophiesScreen(it) }

    @Test fun settings() = show("09_settings", noAnim) { SettingsScreen(it) }

    @Test fun fullAppWithLevelUp() {
        seed(noAnim)
        rule.setContent {
            RepertoireTheme(noAnim) {
                CompositionLocalProvider(LocalAppContainer provides container) { AppRoot() }
            }
        }
        rule.mainClock.advanceTimeBy(1500)
        container.celebrations.emit(Celebration.LevelUp(container.celebrations.nextId(), container.overview.value.level.level))
        rule.mainClock.advanceTimeBy(1200)
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("build/screenshots/10_level_up.png")
    }

    @Test fun emptyHome() {
        rule.setContent {
            RepertoireTheme(noAnim) {
                CompositionLocalProvider(LocalAppContainer provides container) { AppRoot() }
            }
        }
        rule.waitUntil(10_000) { container.overview.value.loaded }
        rule.mainClock.advanceTimeBy(1500)
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("build/screenshots/00_empty_home.png")
    }
}
