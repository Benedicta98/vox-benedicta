package hu.voxbenedicta.repertoire.v3

import androidx.activity.ComponentActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performScrollTo
import androidx.navigation.compose.rememberNavController
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.RepertoireApp
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.ThemeMode
import hu.voxbenedicta.repertoire.domain.settings.VisualQuality
import hu.voxbenedicta.repertoire.feature.engage.AnalyticsScreen
import hu.voxbenedicta.repertoire.feature.engage.DiscoveryScreen
import hu.voxbenedicta.repertoire.feature.engage.JournalScreen
import hu.voxbenedicta.repertoire.feature.home.DemoData
import hu.voxbenedicta.repertoire.feature.piece.PieceScreen
import hu.voxbenedicta.repertoire.feature.repertoire.PieceEditorScreen
import hu.voxbenedicta.repertoire.feature.settings.SettingsScreen
import hu.voxbenedicta.repertoire.feature.stats.StatsScreen
import hu.voxbenedicta.repertoire.feature.trophies.TrophiesScreen
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.GameBackground
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** 3.0 restyled screens (piece, editor, stats, trophies, settings, practice ideas, journal, insights). */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w360dp-h800dp-xxhdpi")
class ScreensTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    private val base = AppSettings(animationsEnabled = false, particlesEnabled = false, hapticsEnabled = false)
    private val large = base.copy(textScale = 1.3f)
    private val light = base.copy(themeMode = ThemeMode.LIGHT, themeKey = "golden_cathedral")

    private fun scrollLazyTo(tag: String) {
        rule.onAllNodes(androidx.compose.ui.test.hasScrollToNodeAction()).onFirst().performScrollToNode(androidx.compose.ui.test.hasTestTag(tag))
    }

    private fun settle() {
        repeat(3) {
            Thread.sleep(250)
            shadowOf(android.os.Looper.getMainLooper()).idle()
            rule.waitForIdle()
        }
    }

    private fun show(name: String, settings: AppSettings = base, after: () -> Unit = {}, content: @Composable (Navigator) -> Unit) {
        container.settings.replace(settings)
        runBlocking {
            container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
            container.repertoire.reconcileAchievements()
        }
        rule.waitUntil(10_000) { container.overview.value.pieces.size == DemoData.build(container.time.today(), container.time.zone()).pieces.size && container.engageState.value.loaded }
        rule.setContent {
            val s by container.settings.settings.collectAsStateWithLifecycle()
            RepertoireTheme(s) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    val nav = rememberNavController()
                    GameBackground { content(Navigator(nav)) }
                }
            }
        }
        rule.mainClock.advanceTimeBy(2500)
        settle()
        after()
        settle()
        rule.onRoot().captureRoboImage("build/screenshots/v3/G_$name.png")
    }

    @Test fun piece() = show("piece") { PieceScreen(2, false, it) }
    @Test fun pieceLight() = show("piece_light", light) { PieceScreen(2, false, it) }

    @Config(qualifiers = "hu-w360dp-h800dp-xxhdpi")
    @Test fun pieceHu() = show("piece_hu_large", large) { PieceScreen(2, false, it) }

    @Test fun editor() = show("editor") { PieceEditorScreen(2, it) }
    @Test fun stats() = show("stats") { StatsScreen(it) }

    @Config(qualifiers = "hu-w360dp-h800dp-xxhdpi")
    @Test fun statsHu() = show("stats_hu_large", large, after = { scrollLazyTo("star_calendar") }) { StatsScreen(it) }

    @Test fun trophies() = show("trophies") { TrophiesScreen(it) }
    @Test fun settings() = show("settings") { SettingsScreen(it) }

    @Config(qualifiers = "hu-w360dp-h800dp-xxhdpi")
    @Test fun settingsHu() = show("settings_hu_large", large) { SettingsScreen(it) }

    @Test fun settingsDiscovery() = show(
        "settings_discovery", base.copy(discoveryLevel = 9),
        after = { rule.onNodeWithTag("section_discovery").performScrollTo() },
    ) { SettingsScreen(it) }

    @Test fun settingsLight() = show("settings_light", light) { SettingsScreen(it) }
    @Test fun practiceIdeas() = show("practice_ideas", after = { scrollLazyTo("ideas_music_discovery") }) { DiscoveryScreen(it) }
    @Test fun journal() = show("journal") { JournalScreen(2, it) }
    @Test fun insights() = show("insights") { AnalyticsScreen(it) }

    @Test fun choosingCalmQualityUpdatesSettings() {
        show("settings_calm", after = {
            rule.onNodeWithTag("vq_CALM").performScrollTo().performClick()
        }) { SettingsScreen(it) }
        rule.waitUntil(5_000) { container.settings.settings.value.visualQuality == VisualQuality.CALM }
        assertEquals(VisualQuality.CALM, container.settings.settings.value.visualQuality)
    }
}
