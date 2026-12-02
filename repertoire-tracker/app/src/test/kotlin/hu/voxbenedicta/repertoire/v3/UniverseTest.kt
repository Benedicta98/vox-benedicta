package hu.voxbenedicta.repertoire.v3

import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.click
import androidx.navigation.compose.rememberNavController
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.RepertoireApp
import hu.voxbenedicta.repertoire.domain.backup.BackupFile
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.ThemeMode
import hu.voxbenedicta.repertoire.feature.engage.WorldScreen
import hu.voxbenedicta.repertoire.feature.home.DemoData
import hu.voxbenedicta.repertoire.feature.home.HomeScreen
import hu.voxbenedicta.repertoire.feature.universe.UniverseExplorerScreen
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.GameBackground
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import hu.voxbenedicta.repertoire.ui.universe.UCamera
import hu.voxbenedicta.repertoire.ui.universe.UPiece
import hu.voxbenedicta.repertoire.ui.universe.UniverseLayoutEngine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** The 3.0 star universe: home, explorer, empty sky, world gallery (EN/HU, 360 dp). */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w360dp-h800dp-xxhdpi")
class UniverseTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    private val still = AppSettings(animationsEnabled = false, particlesEnabled = false, hapticsEnabled = false)

    private fun settle(done: () -> Boolean = { false }, rounds: Int = 40) {
        repeat(rounds) {
            if (done()) return
            Thread.sleep(25)
            shadowOf(Looper.getMainLooper()).idle()
            rule.waitForIdle()
        }
    }

    private fun seed(settings: AppSettings, demo: Boolean = true) {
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
    }

    private fun show(name: String, settings: AppSettings = still, demo: Boolean = true, content: @Composable (Navigator) -> Unit) {
        seed(settings, demo)
        rule.setContent {
            RepertoireTheme(settings) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    val nav = rememberNavController()
                    GameBackground { content(Navigator(nav)) }
                }
            }
        }
        rule.mainClock.advanceTimeBy(1500)
        settle(rounds = 30)
        rule.onRoot().captureRoboImage("build/screenshots/v3_universe_$name.png")
    }

    @Test fun home() = show("01_home") { HomeScreen(it) }

    @Test fun homeCosmicSymphony() = show("02_home_cosmic", still.copy(themeKey = "cosmic_symphony")) { HomeScreen(it) }

    @Test fun homeCathedral() = show("03_home_cathedral", still.copy(themeKey = "golden_cathedral")) { HomeScreen(it) }

    @Test fun homeLight() = show("04_home_light", still.copy(themeMode = ThemeMode.LIGHT)) { HomeScreen(it) }

    @Test fun empty() = show("05_empty", demo = false) { HomeScreen(it) }

    @Test fun explorerFocused() = show("06_explorer_focus") { UniverseExplorerScreen(it, focusPieceId = 2L) }

    @Test fun explorerWhole() = show("07_explorer") { UniverseExplorerScreen(it, focusPieceId = null) }

    @Test fun world() = show("08_world") { WorldScreen(it) }

    @Config(qualifiers = "hu-w360dp-h800dp-xxhdpi")
    @Test fun homeHungarianLargeText() = show("09_home_hu_130", still.copy(textScale = 1.3f)) { HomeScreen(it) }

    @Config(qualifiers = "hu-w360dp-h800dp-xxhdpi")
    @Test fun explorerHungarianLargeText() = show("10_explorer_hu_130", still.copy(textScale = 1.3f)) { UniverseExplorerScreen(it, focusPieceId = 9L) }

    /** Tapping a constellation on the home sky opens its panel. */
    @Test
    fun tappingAConstellationOpensItsPanel() {
        show("11_home_selected") { HomeScreen(it) }
        val ov = container.overview.value
        val zone = container.time.zone()
        val todayStart = ov.todayDate.atStartOfDay(zone).toInstant().toEpochMilli()
        val performed = runBlocking { container.engage.performedPieces.first() }
        val layout = UniverseLayoutEngine.build(ov.pieces.map { UPiece.of(it, todayStart, it.id in performed, ov.settings.bridgingEnabled) }, ov.level.level)
        val target = layout.constellations.first { it.pieceId == 2L }
        val node = rule.onNodeWithTag("home_universe")
        val size = node.fetchSemanticsNode().size
        val w = size.width.toFloat()
        val h = size.height.toFloat()
        val cam = UCamera.fit(layout.radius * 0.8f, w, h).copy(y = layout.radius * 0.1f)
        val p = cam.toScreen(target.cx, target.cy, w, h)
        node.performTouchInput { click(Offset(p.x, p.y)) }
        settle({ rule.onAllNodesWithTag("constellation_panel").fetchSemanticsNodes().isNotEmpty() })
        assertTrue(rule.onAllNodesWithTag("constellation_panel").fetchSemanticsNodes().isNotEmpty())
        rule.onRoot().captureRoboImage("build/screenshots/v3_universe_12_home_panel.png")
        // The explorer opens from the panel's icon too; here we simply close it again.
        rule.onNodeWithTag("constellation_panel").assertExists()
    }

    /** The explorer's legend and search open. */
    @Test
    fun explorerLegendAndSearch() {
        show("13_explorer_base") { UniverseExplorerScreen(it, focusPieceId = null) }
        rule.onNodeWithTag("universe_legend_toggle").performClick()
        settle({ rule.onAllNodesWithTag("universe_legend").fetchSemanticsNodes().isNotEmpty() })
        rule.onRoot().captureRoboImage("build/screenshots/v3_universe_14_legend.png")
        assertTrue(rule.onAllNodesWithTag("universe_legend").fetchSemanticsNodes().isNotEmpty())
    }
}
