package hu.voxbenedicta.lifequest

import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.lifequest.domain.model.LogSource
import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.domain.model.QuestKind
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.domain.settings.AppSettings
import hu.voxbenedicta.lifequest.feature.quests.QuestDetailScreen
import hu.voxbenedicta.lifequest.navigation.AppRoot
import hu.voxbenedicta.lifequest.ui.theme.LifeQuestTheme
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/** End-to-end flows driven through the real UI (Robolectric). */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [34], qualifiers = "en-w400dp-h880dp-xxhdpi")
class FlowTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container get() = TestSupport.container
    private val settings = AppSettings(animationsEnabled = false, particlesEnabled = false, hapticsEnabled = false)

    private fun launchApp() {
        TestSupport.seedDemo(rule, settings)
        rule.setContent {
            LifeQuestTheme(settings) { CompositionLocalProvider(LocalAppContainer provides container) { AppRoot() } }
        }
        rule.waitForIdle()
    }

    /** Room works on its own executor: pump the main looper with real time until [done]. */
    private fun settle(done: () -> Boolean) {
        repeat(150) {
            if (done()) return
            Thread.sleep(20)
            shadowOf(Looper.getMainLooper()).idle()
            rule.waitForIdle()
        }
        rule.waitUntil(5_000) { done() }
    }

    private fun logsFor(questId: Long) = container.state.value.logs.count { it.questId == questId }

    @Test
    fun tierButtonLogsAndRepeatAsksGentlyBeforeCountingAgain() {
        TestSupport.seedDemo(rule, settings)
        val id = runBlocking { container.repo.saveQuest(Quest(title = "Stretch", kind = QuestKind.DAILY, difficulty = 1, branchId = container.state.value.branches.first().id)) }
        settle { container.state.value.questById[id] != null }
        val xpBefore = container.state.value.progress.totalXp
        rule.setContent { TestSupport.Host(settings) { QuestDetailScreen(id, it) } }
        rule.waitForIdle()

        // Normal size = 15 XP by default
        rule.onNode(hasContentDescription("Log Normal, +15 XP") and hasClickAction()).performClick()
        settle { logsFor(id) == 1 }
        assertEquals(xpBefore + 15, container.state.value.progress.totalXp)

        // Same quest again right away: a gentle question, nothing counted yet
        rule.onNode(hasContentDescription("Log Mini, +5 XP") and hasClickAction()).performClick()
        settle { rule.onAllNodesWithText("Count it again?").fetchSemanticsNodes().isNotEmpty() }
        assertEquals(1, logsFor(id))
        rule.onNodeWithText("Yes, count it").performClick()
        settle { logsFor(id) == 2 }
        val mini = container.state.value.logs.first { it.questId == id && it.tier == Tier.MINI }
        assertEquals(5, mini.xp)
        assertEquals(xpBefore + 20, container.state.value.progress.totalXp)
    }

    @Test
    fun quickLogFromHomeCreditsFreeActivity() {
        launchApp()
        val before = container.state.value.logs.size
        // At night the rest card stands above it: scroll the home list to the button first.
        rule.onNodeWithTag("home_list").performScrollToNode(hasText("Quick log"))
        rule.onNodeWithText("Quick log").performClick()
        rule.waitForIdle()
        rule.onNode(hasSetTextAction() and hasText("What did you do?")).performTextInput("Helped a neighbour")
        rule.onNodeWithText("30 min").performScrollTo().performClick()
        rule.onNode(hasText("Log it", substring = true) and hasClickAction()).performScrollTo().performClick()
        settle { container.state.value.logs.size == before + 1 }
        val log = container.state.value.logs.first { it.title == "Helped a neighbour" }
        assertEquals(LogSource.QUICK, log.source)
        assertEquals(30, log.durationSeconds.toInt() / 60)
        assertTrue(log.xp > 0)
    }

    @Test
    fun undoRemovesTheLastEntryAndItsXp() {
        launchApp()
        val xpBefore = container.state.value.progress.totalXp
        val before = container.state.value.logs.size
        // "A slow afternoon" side quest; force skips the gentle repeat question
        runBlocking { container.complete(15L, Tier.NORMAL, force = true) }
        settle { container.state.value.logs.size == before + 1 }
        // On some days the sample world is one entry short of a new level; its celebration comes first.
        val celebration = rule.onAllNodesWithText("LEVEL UP", substring = true)
        repeat(3) { if (celebration.fetchSemanticsNodes().isNotEmpty()) { celebration.onFirst().performClick(); rule.waitForIdle() } }
        settle { celebration.fetchSemanticsNodes().isEmpty() }
        rule.onNodeWithText("Undo").performClick()
        settle { container.state.value.logs.size == before }
        assertEquals(xpBefore, container.state.value.progress.totalXp)
    }

    @Test
    fun whatNowOffersInvitations() {
        launchApp()
        rule.onNodeWithTag("home_list").performScrollToNode(hasText("What now?"))
        rule.onNodeWithText("What now?").performClick()
        rule.waitForIdle()
        rule.onNodeWithText("A few ideas", substring = true).assertExists()
        rule.onAllNodes(hasText("Done") and hasClickAction()).onFirst().assertExists()
    }

    @Test
    fun createHabitThroughTheEditor() {
        launchApp()
        rule.onNodeWithTag("nav_quests").performClick()
        rule.waitForIdle()
        rule.onNodeWithText("New").performClick()
        rule.onNodeWithText("New habit").performClick()
        rule.waitForIdle()
        rule.onNode(hasSetTextAction() and hasText("Name", substring = true)).performTextInput("Evening journal")
        rule.onNode(hasText("Save") and hasClickAction()).performClick()
        settle { container.state.value.quests.any { it.title == "Evening journal" } }
        val q = container.state.value.quests.first { it.title == "Evening journal" }
        assertEquals(QuestKind.HABIT, q.kind)
        assertTrue(q.isHabit)
    }
}
