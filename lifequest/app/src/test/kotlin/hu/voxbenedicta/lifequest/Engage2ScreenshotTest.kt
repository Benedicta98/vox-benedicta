package hu.voxbenedicta.lifequest

import androidx.activity.ComponentActivity
import androidx.compose.runtime.Composable
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performScrollToNode
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.lifequest.domain.engage.SessionOrigin
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.domain.settings.AppSettings
import hu.voxbenedicta.lifequest.domain.settings.FlowTimerMode
import hu.voxbenedicta.lifequest.feature.engage.AnalyticsScreen
import hu.voxbenedicta.lifequest.feature.engage.CollectionScreen
import hu.voxbenedicta.lifequest.feature.engage.DiscoveryScreen
import hu.voxbenedicta.lifequest.feature.engage.ExperiencesScreen
import hu.voxbenedicta.lifequest.feature.engage.MemoriesScreen
import hu.voxbenedicta.lifequest.feature.engage.MyJournalScreen
import hu.voxbenedicta.lifequest.feature.engage.SessionRewardScreen
import hu.voxbenedicta.lifequest.feature.engage.WorldScreen
import hu.voxbenedicta.lifequest.feature.focus.FocusScreen
import hu.voxbenedicta.lifequest.feature.home.HomeScreen
import hu.voxbenedicta.lifequest.feature.quests.QuestDetailScreen
import hu.voxbenedicta.lifequest.feature.settings.SettingsScreen
import hu.voxbenedicta.lifequest.feature.trophies.TrophiesScreen
import hu.voxbenedicta.lifequest.navigation.Navigator
import kotlinx.coroutines.runBlocking
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Shared 2.0 screenshot scenarios; subclasses pick the language and screen size. */
abstract class Engage2Shots {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    abstract val prefix: String
    abstract val settings: AppSettings
    private val container get() = TestSupport.container

    protected fun show(name: String, s: AppSettings = settings, scrollTo: Pair<String, String>? = null, before: () -> Unit = {}, content: @Composable (Navigator) -> Unit) {
        TestSupport.seedDemo(rule, s)
        before()
        rule.setContent { TestSupport.Host(s, content) }
        // Room delivers on its own threads: give it real time before the picture is taken.
        repeat(15) {
            Thread.sleep(30)
            org.robolectric.Shadows.shadowOf(android.os.Looper.getMainLooper()).idle()
            rule.mainClock.advanceTimeBy(200)
            rule.waitForIdle()
        }
        scrollTo?.let { (list, target) ->
            rule.onNodeWithTag(list).performScrollToNode(hasTestTag(target))
            rule.mainClock.advanceTimeBy(800)
            rule.waitForIdle()
        }
        rule.onRoot().captureRoboImage("build/screenshots/${prefix}$name.png")
    }

    private fun finishedSession() {
        container.startFocus(4L, Tier.NORMAL, SessionOrigin.RECOMMENDATION)
        container.startFocus(11L, Tier.MINI, SessionOrigin.RECOMMENDATION)
        val s = container.focus.finish()!!
        runBlocking { container.finishFocus(s, mapOf(4L to Tier.NORMAL, 11L to Tier.MINI)) }
    }

    @Test fun homeForYou() = show("20_home_for_you", scrollTo = "home_list" to "rec_row") { HomeScreen(it) }
    @Test fun homeWorld() = show("21_home_world", scrollTo = "home_list" to "anticipation_card") { HomeScreen(it) }
    @Test fun flow() = show("22_flow", before = { container.startFocus(4L, Tier.NORMAL) }) { FocusScreen(it) }
    @Test fun flowHidden() = show("22b_flow_hidden", settings.copy(flowTimerMode = FlowTimerMode.HIDDEN), before = { container.startFocus(3L, Tier.MINI) }) { FocusScreen(it) }
    @Test fun reward() = show("23_reward", before = ::finishedSession) { SessionRewardScreen(it) }
    @Test fun rewardChoices() = show("23b_reward_choices", scrollTo = "reward" to "choice_finish", before = ::finishedSession) { SessionRewardScreen(it) }
    @Test fun discovery() = show("24_discovery") { DiscoveryScreen(it, surpriseOnOpen = true) }
    @Test fun world() = show("25_world") { WorldScreen(it) }
    @Test fun collection() = show("26_collection") { CollectionScreen(it) }
    @Test fun trophies() = show("27_trophies") { TrophiesScreen(it) }
    @Test fun myJournal() = show("28_my_journal") { MyJournalScreen(it) }
    @Test fun experiences() = show("29_experiences") { ExperiencesScreen(it) }
    @Test fun analytics() = show("30_analytics") { AnalyticsScreen(it) }
    @Test fun memories() = show("31_memories") { MemoriesScreen(it) }
    @Test fun settingsEngine() = show("32_settings_engine", scrollTo = "settings_list" to "settings_engine") { SettingsScreen(it) }
    @Test fun questJournal() = show("33_quest_journal") { QuestDetailScreen(4L, it) }
}

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w400dp-h880dp-xxhdpi")
class Engage2ScreenshotTest : Engage2Shots() {
    override val prefix = ""
    override val settings = AppSettings(animationsEnabled = false, particlesEnabled = false, hapticsEnabled = false)
}

/** Long Hungarian words on a narrow phone with large text. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "hu-w360dp-h800dp-xxhdpi")
class HungarianEngage2ScreenshotTest : Engage2Shots() {
    override val prefix = "hu_"
    override val settings = AppSettings(animationsEnabled = false, particlesEnabled = false, hapticsEnabled = false, textScale = 1.3f)
}
