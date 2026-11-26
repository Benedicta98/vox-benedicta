package hu.voxbenedicta.lifequest

import androidx.activity.ComponentActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import com.github.takahirom.roborazzi.captureRoboImage
import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.lifequest.domain.model.QuestKind
import hu.voxbenedicta.lifequest.domain.settings.AppSettings
import hu.voxbenedicta.lifequest.domain.settings.ThemeMode
import hu.voxbenedicta.lifequest.feature.focus.InterleaveSetupScreen
import hu.voxbenedicta.lifequest.feature.home.HomeScreen
import hu.voxbenedicta.lifequest.feature.profile.ProfileScreen
import hu.voxbenedicta.lifequest.feature.projects.ProjectDetailScreen
import hu.voxbenedicta.lifequest.feature.quests.QuestDetailScreen
import hu.voxbenedicta.lifequest.feature.quests.QuestEditorScreen
import hu.voxbenedicta.lifequest.feature.quests.QuestsScreen
import hu.voxbenedicta.lifequest.feature.settings.SettingsScreen
import hu.voxbenedicta.lifequest.feature.skills.BranchDetailScreen
import hu.voxbenedicta.lifequest.feature.skills.SkillsScreen
import hu.voxbenedicta.lifequest.feature.stats.JournalScreen
import hu.voxbenedicta.lifequest.feature.stats.StatsScreen
import hu.voxbenedicta.lifequest.feature.trophies.TrophiesScreen
import hu.voxbenedicta.lifequest.navigation.AppRoot
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.ui.celebration.Celebration
import hu.voxbenedicta.lifequest.ui.theme.LifeQuestTheme
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/**
 * Renders every screen with the sample world. Doubles as a smoke test (each screen
 * must compose without crashing) and produces review images under app/build/screenshots/.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w400dp-h880dp-xxhdpi")
class ScreenshotTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container get() = TestSupport.container
    private val noAnim = AppSettings(animationsEnabled = false, particlesEnabled = false, hapticsEnabled = false)

    private fun show(name: String, settings: AppSettings = noAnim, content: @Composable (Navigator) -> Unit) {
        TestSupport.seedDemo(rule, settings)
        rule.setContent { TestSupport.Host(settings, content) }
        rule.mainClock.advanceTimeBy(2500)
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("build/screenshots/$name.png")
    }

    @Test fun home() = show("01_home") { HomeScreen(it) }
    @Test fun homeLight() = show("01b_home_light", noAnim.copy(themeMode = ThemeMode.LIGHT)) { HomeScreen(it) }
    @Test fun quests() = show("02_quests") { QuestsScreen(it) }
    @Test fun habitDetail() = show("03_habit_detail") { QuestDetailScreen(3L, it) }
    @Test fun questDetail() = show("03b_quest_detail") { QuestDetailScreen(8L, it) }
    @Test fun editorHabit() = show("04_editor_habit") { QuestEditorScreen(2L, null, null, null, it) }
    @Test fun editorNew() = show("04b_editor_new") { QuestEditorScreen(null, QuestKind.HABIT, null, null, it) }
    @Test fun project() = show("05_project") { ProjectDetailScreen(1L, it) }
    @Test fun skills() = show("06_skills") { SkillsScreen(it) }
    @Test fun branch() = show("06b_branch") { BranchDetailScreen(container.state.value.branches[1].id, it) }
    @Test fun stats() = show("07_stats") { StatsScreen(it) }
    @Test fun statsLight() = show("07b_stats_light", noAnim.copy(themeMode = ThemeMode.LIGHT)) { StatsScreen(it) }
    @Test fun journal() = show("07c_journal") { JournalScreen(it) }
    @Test fun trophies() = show("08_trophies") { TrophiesScreen(it) }
    @Test fun profile() = show("09_profile") { ProfileScreen(it) }
    @Test fun settings() = show("10_settings") { SettingsScreen(it) }
    @Test fun interleave() = show("11_interleave") { InterleaveSetupScreen(it) }

    @Test fun fullAppWithLevelUp() {
        TestSupport.seedDemo(rule, noAnim)
        rule.setContent {
            LifeQuestTheme(noAnim) { CompositionLocalProvider(LocalAppContainer provides container) { AppRoot() } }
        }
        rule.mainClock.advanceTimeBy(1500)
        container.celebrations.emit(Celebration.LevelUp(container.celebrations.nextId(), container.state.value.progress.level.level))
        rule.mainClock.advanceTimeBy(1200)
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("build/screenshots/12_level_up.png")
    }

    @Test fun achievementCelebration() {
        TestSupport.seedDemo(rule, noAnim)
        rule.setContent {
            LifeQuestTheme(noAnim) { CompositionLocalProvider(LocalAppContainer provides container) { AppRoot() } }
        }
        rule.mainClock.advanceTimeBy(1500)
        container.celebrations.emit(Celebration.AchievementUnlocked(container.celebrations.nextId(), container.state.value.unlocked.first().key))
        rule.mainClock.advanceTimeBy(1200)
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("build/screenshots/13_achievement.png")
    }

    @Test fun emptyHome() {
        val s = noAnim
        container.settings.replace(s)
        rule.setContent {
            LifeQuestTheme(s) { CompositionLocalProvider(LocalAppContainer provides container) { AppRoot() } }
        }
        rule.waitUntil(10_000) { container.state.value.loaded && container.state.value.branches.isNotEmpty() }
        rule.mainClock.advanceTimeBy(1500)
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("build/screenshots/00_empty_home.png")
    }
}
