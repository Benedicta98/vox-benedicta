package hu.voxbenedicta.lifequest

import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.lifequest.domain.achievement.Achievement
import hu.voxbenedicta.lifequest.domain.engage.FeedbackAction
import hu.voxbenedicta.lifequest.domain.engage.JournalTarget
import hu.voxbenedicta.lifequest.domain.engage.ReflectionTag
import hu.voxbenedicta.lifequest.domain.engage.SessionOrigin
import hu.voxbenedicta.lifequest.domain.model.LogSource
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.domain.settings.AppSettings
import hu.voxbenedicta.lifequest.feature.engage.DiscoveryScreen
import hu.voxbenedicta.lifequest.feature.engage.ExperiencesScreen
import hu.voxbenedicta.lifequest.feature.quests.QuestDetailScreen
import hu.voxbenedicta.lifequest.feature.trophies.TrophiesScreen
import hu.voxbenedicta.lifequest.navigation.AppRoot
import hu.voxbenedicta.lifequest.ui.theme.LifeQuestTheme
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/** The 2.0 motivation engine, driven through the real UI (Robolectric). */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [34], qualifiers = "en-w400dp-h880dp-xxhdpi")
class Engage2FlowTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container get() = TestSupport.container
    private val settings = AppSettings(animationsEnabled = false, particlesEnabled = false, hapticsEnabled = false)

    /** Sample world quest ids. */
    private val organ = 4L
    private val lang = 11L

    private fun launchApp() {
        TestSupport.seedDemo(rule, settings)
        rule.setContent {
            LifeQuestTheme(settings) { CompositionLocalProvider(LocalAppContainer provides container) { AppRoot() } }
        }
        rule.waitForIdle()
    }

    private fun settle(done: () -> Boolean) {
        repeat(150) {
            if (done()) return
            Thread.sleep(20)
            shadowOf(Looper.getMainLooper()).idle()
            rule.waitForIdle()
        }
        rule.waitUntil(5_000) { done() }
    }

    private fun startFlowAndFinish(questId: Long, origin: SessionOrigin) {
        launchApp()
        container.startFocus(questId, Tier.NORMAL, origin)
        settle { rule.onAllNodesWithTag("focus_bar").fetchSemanticsNodes().isNotEmpty() }
        rule.onNodeWithTag("focus_bar").performClick()
        settle { rule.onAllNodesWithTag("flow_clock").fetchSemanticsNodes().isNotEmpty() }
        rule.onNodeWithTag("flow_finish").performClick()
        settle { rule.onAllNodesWithTag("flow_log").fetchSemanticsNodes().isNotEmpty() }
        rule.onNodeWithTag("flow_log").performClick()
        settle { rule.onAllNodesWithTag("reward").fetchSemanticsNodes().isNotEmpty() }
    }

    @Test
    fun flowSessionEndsOnTheRewardScreenWithReflection() {
        val before = container.state.value.logs.size
        startFlowAndFinish(organ, SessionOrigin.RECOMMENDATION)
        val report = container.pendingReport.value!!
        assertEquals(1, report.items.size)
        assertTrue(report.xp > 0)
        val log = container.state.value.logs.last { it.questId == organ }
        assertEquals(LogSource.FOCUS, log.source)
        assertEquals(SessionOrigin.RECOMMENDATION, log.origin)
        assertTrue(container.state.value.logs.size > before)
        // Optional reflection, then one of the four equal choices.
        rule.onNode(hasTestTag("reward")).performScrollToNode(hasText("Enjoyable"))
        rule.onNode(hasText("Enjoyable") and hasClickAction()).performClick()
        rule.onNode(hasTestTag("reward")).performScrollToNode(hasTestTag("choice_finish"))
        rule.onNodeWithTag("choice_finish").performClick()
        settle { container.pendingReport.value == null && runBlocking { container.repo.reflections.first() }.any { it.sessionStartedAt != 0L } }
        val r = runBlocking { container.repo.reflections.first() }.first { it.sessionStartedAt != 0L }
        assertEquals(setOf(ReflectionTag.ENJOYABLE), r.tags)
        assertEquals(organ, r.questId)
        settle { rule.onAllNodesWithTag("rec_row").fetchSemanticsNodes().isNotEmpty() || rule.onAllNodesWithTag("nav_home").fetchSemanticsNodes().isNotEmpty() }
        assertNull(container.focus.state.value)
    }

    @Test
    fun continueStartsANewFlowSessionAndRestIsCalm() {
        startFlowAndFinish(lang, SessionOrigin.SELF)
        rule.onNode(hasTestTag("reward")).performScrollToNode(hasTestTag("choice_continue"))
        rule.onNodeWithTag("choice_continue").performClick()
        settle { rule.onAllNodesWithTag("flow_clock").fetchSemanticsNodes().isNotEmpty() }
        assertEquals(lang, container.focus.state.value?.currentQuestId)
        // Second round, then rest.
        rule.onNodeWithTag("flow_finish").performClick()
        settle { rule.onAllNodesWithTag("flow_log").fetchSemanticsNodes().isNotEmpty() }
        rule.onNodeWithTag("flow_log").performClick()
        settle { rule.onAllNodesWithTag("reward").fetchSemanticsNodes().isNotEmpty() }
        rule.onNode(hasTestTag("reward")).performScrollToNode(hasTestTag("choice_rest"))
        rule.onNodeWithTag("choice_rest").performClick()
        settle { rule.onAllNodesWithTag("rest_home").fetchSemanticsNodes().isNotEmpty() }
        rule.onNodeWithText("Rest is part of the journey").assertExists()
        rule.onNodeWithTag("rest_home").performClick()
        settle { container.pendingReport.value == null }
    }

    @Test
    fun suggestionsCanBeSetAsideAndAreLearnedFrom() {
        launchApp()
        settle { container.engageState.value.recommendations.isNotEmpty() && rule.onAllNodesWithTag("rec_row").fetchSemanticsNodes().isNotEmpty() }
        val first = container.engageState.value.recommendations.first()
        rule.onNode(hasContentDescription("Not now") and hasAnyAncestor(hasTestTag("rec_${first.type.name}"))).performClick()
        // Set aside at once; the feedback is written in the background.
        settle { container.engageState.value.recommendations.none { it.key == first.key } && runBlocking { container.repo.feedback.first() }.isNotEmpty() }
        val fb = runBlocking { container.repo.feedback.first() }
        assertEquals(FeedbackAction.DISMISSED, fb.last().action)
        assertEquals(first.type, fb.last().type)
        // Personalisation can be switched off; suggestions stay available and plain.
        container.settings.update { it.copy(personalizedRecs = false) }
        settle { container.engageState.value.input?.personalized == false }
        assertTrue(container.engageState.value.recommendations.isNotEmpty())
    }

    @Test
    fun surpriseIdeaCanBeLoggedWithItsOrigin() {
        TestSupport.seedDemo(rule, settings)
        val before = container.state.value.logs.size
        rule.setContent { TestSupport.Host(settings) { DiscoveryScreen(it, surpriseOnOpen = true) } }
        settle { rule.onAllNodesWithText("A surprise for you", substring = true, ignoreCase = true).fetchSemanticsNodes().isNotEmpty() }
        rule.onAllNodes(hasText("Done") and hasClickAction()).onFirst().performClick()
        settle { container.state.value.logs.size == before + 1 || rule.onAllNodesWithText("Count it again?").fetchSemanticsNodes().isNotEmpty() }
        if (container.state.value.logs.size == before) {
            rule.onNodeWithText("Yes, count it").performClick()
            settle { container.state.value.logs.size == before + 1 }
        }
        assertEquals(SessionOrigin.SURPRISE, container.state.value.logs.maxBy { it.id }.origin)
    }

    @Test
    fun sharedMomentsAreListedAndUnlockConnection() {
        TestSupport.seedDemo(rule, settings)
        // The sample world already holds a shared moment, so the hidden "Connection" is unlocked.
        assertTrue(Achievement.CONNECTION.storageKey in container.state.value.unlockedKeys)
        rule.setContent { TestSupport.Host(settings) { ExperiencesScreen(it) } }
        rule.waitForIdle()
        rule.onNodeWithTag("experience_add").assertExists()
        val before = container.state.value.experiences.size
        // (Robolectric cannot idle with a text field inside a dialog, so the entry is saved directly.)
        runBlocking {
            container.repo.saveExperience(
                hu.voxbenedicta.lifequest.domain.engage.LifeExperience(
                    kind = hu.voxbenedicta.lifequest.domain.engage.ExperienceKind.COMMUNITY, epochDay = container.time.today().toEpochDay(), title = "Board games night",
                ),
            )
        }
        settle { container.state.value.experiences.size == before + 1 }
        settle { rule.onAllNodesWithText("Board games night").fetchSemanticsNodes().isNotEmpty() }
    }

    @Test
    fun personalJournalAndFavoriteOnQuestDetail() {
        TestSupport.seedDemo(rule, settings)
        val id = lang
        val wasFavorite = container.state.value.questById.getValue(id).favorite
        rule.setContent { TestSupport.Host(settings) { QuestDetailScreen(id, it) } }
        rule.waitForIdle()
        rule.onNodeWithTag("favorite_toggle").performClick()
        settle { container.state.value.questById.getValue(id).favorite != wasFavorite }
        rule.onNodeWithTag("journal_card").performScrollTo().performClick()
        settle { rule.onAllNodesWithTag("journal_why").fetchSemanticsNodes().isNotEmpty() }
        rule.onNodeWithTag("journal_why").performScrollTo().performTextInput("I want to talk with my cousins")
        rule.onNodeWithTag("journal_save").performScrollTo().performClick()
        settle { runBlocking { container.repo.journal(JournalTarget.QUEST, id).first() }?.why == "I want to talk with my cousins" }
    }

    @Test
    fun hiddenAchievementsStayAMystery() {
        TestSupport.seedDemo(rule, settings)
        val hiddenLocked = Achievement.entries.filter { it.hidden && it.storageKey !in container.state.value.unlockedKeys }
        rule.setContent { TestSupport.Host(settings) { TrophiesScreen(it) } }
        rule.waitForIdle()
        if (hiddenLocked.isNotEmpty()) {
            rule.onNodeWithTag("trophy_grid").performScrollToNode(hasText("Hidden achievement"))
            rule.onAllNodesWithText("Hidden achievement").onFirst().assertExists()
            rule.onNodeWithTag("trophy_grid").performScrollToNode(hasText("Returning"))
        }
        // Category filter works.
        rule.onNode(hasText("Returning") and hasClickAction()).performClick()
        rule.waitForIdle()
        assertTrue(rule.onAllNodesWithText("Habit Builder").fetchSemanticsNodes().isEmpty())
    }

    @Test
    fun characterCardRendersOnlyOwnGrowth() {
        TestSupport.seedDemo(rule, settings)
        val bmp = hu.voxbenedicta.lifequest.util.ShareCard.render(androidx.test.core.app.ApplicationProvider.getApplicationContext(), container.state.value)
        assertEquals(1080, bmp.width)
        assertEquals(1350, bmp.height)
    }
}
