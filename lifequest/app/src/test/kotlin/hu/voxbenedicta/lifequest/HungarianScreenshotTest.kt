package hu.voxbenedicta.lifequest

import androidx.activity.ComponentActivity
import androidx.compose.runtime.Composable
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.lifequest.domain.settings.AppSettings
import hu.voxbenedicta.lifequest.feature.home.HomeScreen
import hu.voxbenedicta.lifequest.feature.projects.ProjectDetailScreen
import hu.voxbenedicta.lifequest.feature.quests.QuestDetailScreen
import hu.voxbenedicta.lifequest.feature.quests.QuestEditorScreen
import hu.voxbenedicta.lifequest.feature.quests.QuestsScreen
import hu.voxbenedicta.lifequest.feature.settings.SettingsScreen
import hu.voxbenedicta.lifequest.feature.skills.SkillsScreen
import hu.voxbenedicta.lifequest.feature.stats.StatsScreen
import hu.voxbenedicta.lifequest.feature.trophies.TrophiesScreen
import hu.voxbenedicta.lifequest.navigation.Navigator
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/**
 * Hungarian words are long: render the key screens on a narrow 360dp phone with
 * large text (1.3×) to catch clipped or overlapping labels.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "hu-w360dp-h800dp-xxhdpi")
class HungarianScreenshotTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val s = AppSettings(animationsEnabled = false, particlesEnabled = false, hapticsEnabled = false, textScale = 1.3f)

    private fun shot(name: String, content: @Composable (Navigator) -> Unit) {
        TestSupport.seedDemo(rule, s)
        rule.setContent { TestSupport.Host(s, content) }
        rule.mainClock.advanceTimeBy(2500)
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("build/screenshots/hu_$name.png")
    }

    @Test fun home() = shot("01_home") { HomeScreen(it) }
    @Test fun quests() = shot("02_quests") { QuestsScreen(it) }
    @Test fun habit() = shot("03_habit") { QuestDetailScreen(1L, it) }
    @Test fun editor() = shot("04_editor") { QuestEditorScreen(1L, null, null, null, it) }
    @Test fun project() = shot("05_project") { ProjectDetailScreen(1L, it) }
    @Test fun skills() = shot("06_skills") { SkillsScreen(it) }
    @Test fun stats() = shot("07_stats") { StatsScreen(it) }
    @Test fun trophies() = shot("08_trophies") { TrophiesScreen(it) }
    @Test fun settings() = shot("10_settings") { SettingsScreen(it) }

    @Test fun fullApp() {
        TestSupport.seedDemo(rule, s)
        rule.setContent {
            hu.voxbenedicta.lifequest.ui.theme.LifeQuestTheme(s) {
                androidx.compose.runtime.CompositionLocalProvider(LocalAppContainer provides TestSupport.container) { hu.voxbenedicta.lifequest.navigation.AppRoot() }
            }
        }
        rule.mainClock.advanceTimeBy(2500)
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("build/screenshots/hu_00_app.png")
    }
}
