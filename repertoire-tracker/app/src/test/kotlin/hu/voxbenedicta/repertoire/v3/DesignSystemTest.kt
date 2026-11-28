package hu.voxbenedicta.repertoire.v3

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.dp
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.RepertoireApp
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.ThemeMode
import hu.voxbenedicta.repertoire.feature.home.DemoData
import hu.voxbenedicta.repertoire.navigation.AppRoot
import hu.voxbenedicta.repertoire.ui.components.DifficultyGems
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.LevelEmblem
import hu.voxbenedicta.repertoire.ui.components.MedallionIcon
import hu.voxbenedicta.repertoire.ui.components.OrnateTabRow
import hu.voxbenedicta.repertoire.ui.components.Pill
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.components.ScreenTitle
import hu.voxbenedicta.repertoire.ui.components.SectionHeader
import hu.voxbenedicta.repertoire.ui.components.StatTile
import hu.voxbenedicta.repertoire.ui.components.XpBar
import hu.voxbenedicta.repertoire.ui.cosmos.CosmosBackdrop
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.cosmos.Worlds
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import hu.voxbenedicta.repertoire.ui.theme.Rt
import kotlinx.coroutines.runBlocking
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** The 3.0 design system: a component sheet in every world (dark + light) and the app with its dock. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w360dp-h800dp-xxhdpi")
class DesignSystemTest {
    @get:Rule val rule = createAndroidComposeRule<ComponentActivity>()

    private fun settle() {
        rule.waitForIdle()
        Thread.sleep(700)
        shadowOf(android.os.Looper.getMainLooper()).idle()
        rule.waitForIdle()
    }

    @Test
    fun componentSheets() {
        var settings by mutableStateOf(AppSettings(animationsEnabled = false))
        rule.setContent {
            RepertoireTheme(settings) {
                CosmosBackdrop(Modifier.fillMaxSize()) {
                    val c = Rt.colors
                    Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        ScreenTitle("Repertoire", eyebrow = "Your collection", contentPadding = androidx.compose.foundation.layout.PaddingValues(start = 4.dp, top = 8.dp)) {
                            IconCircleButton(RtIcons.Settings, null, {})
                        }
                        LayeredCard(Modifier.fillMaxWidth(), accent = c.gold) {
                            SectionHeader("Prélude, choral et fugue", eyebrow = "César Franck")
                            Text("Bars 70–92 are glowing. One more bridge to the fugue.", style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, modifier = Modifier.padding(top = 8.dp))
                            Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                LevelEmblem(12, fraction = 0.42f)
                                Column(Modifier.weight(1f)) {
                                    XpBar(0.62f)
                                    Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        DifficultyGems(4)
                                        DifficultyGems(3, estimate = true)
                                    }
                                }
                            }
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            StatTile("1 240", "Bars learned", Modifier.weight(1f), icon = RtIcons.Star)
                            StatTile("37", "Day streak", Modifier.weight(1f), icon = RtIcons.Sparkle, accent = c.teal)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            RtChip("Baroque", true, {})
                            RtChip("Romantic", false, {})
                            Pill("Mythic", c.violet, icon = RtIcons.Gem)
                        }
                        OrnateTabRow(listOf("For you", "Hidden gems", "Organ"), 1, {})
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            GlowButton("Practice", {}, Modifier.weight(1f), icon = RtIcons.Play)
                            GhostButton("Open score", {}, Modifier.weight(1f), icon = RtIcons.Score)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            listOf(RtIcons.Search, RtIcons.Filter, RtIcons.Heart, RtIcons.Share, RtIcons.Lock, RtIcons.Seal).forEach { IconCircleButton(it, null, {}) }
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            MedallionIcon(RtIcons.Compass, c.teal)
                            MedallionIcon(RtIcons.Quill, c.violet)
                            MedallionIcon(RtIcons.Aura, c.gold)
                            GlowButton("Add", {}, Modifier.width(120.dp), icon = RtIcons.Add, color = c.teal, compact = true)
                        }
                    }
                }
            }
        }
        val variants = Worlds.ALL.map { it.theme.key to ThemeMode.DARK } +
            listOf("celestial_archive" to ThemeMode.LIGHT, "golden_cathedral" to ThemeMode.LIGHT)
        for ((key, mode) in variants) {
            settings = AppSettings(themeKey = key, themeMode = mode, animationsEnabled = false)
            settle()
            rule.onRoot().captureRoboImage("build/screenshots/v3/design_${key}_${mode.name.lowercase()}.png")
        }
    }

    private fun appShot(name: String) {
        val container = ApplicationProvider.getApplicationContext<RepertoireApp>().container
        val settings = AppSettings(animationsEnabled = false, particlesEnabled = false, hapticsEnabled = false)
        container.settings.replace(settings)
        runBlocking {
            container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
        }
        rule.waitUntil(10_000) { container.overview.value.pieces.isNotEmpty() }
        rule.setContent {
            RepertoireTheme(settings) {
                CompositionLocalProvider(LocalAppContainer provides container) { AppRoot() }
            }
        }
        settle()
        rule.mainClock.advanceTimeBy(1500)
        settle()
        rule.onNodeWithTag("astral_dock").assertExists()
        rule.onRoot().captureRoboImage("build/screenshots/v3/design_app_$name.png")
    }

    @Test fun appWithDockEn() = appShot("en")

    @Test
    @Config(qualifiers = "hu-w360dp-h800dp-xxhdpi", fontScale = 1.3f)
    fun appWithDockHuLargeText() = appShot("hu_13x")
}
