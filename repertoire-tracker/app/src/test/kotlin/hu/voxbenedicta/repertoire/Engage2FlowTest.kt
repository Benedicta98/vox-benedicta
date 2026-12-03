package hu.voxbenedicta.repertoire

import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.performScrollToNode
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.repertoire.domain.engage.FeedbackAction
import hu.voxbenedicta.repertoire.domain.engage.ReflectionTag
import hu.voxbenedicta.repertoire.domain.engage.SessionOrigin
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.feature.home.DemoData
import hu.voxbenedicta.repertoire.navigation.AppRoot
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/** 2.0 flows through the real UI: suggestion → Flow → reward → reflection, discovery, feedback. */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [34], qualifiers = "en-w400dp-h880dp-xxhdpi")
class Engage2FlowTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    private val settings = AppSettings(animationsEnabled = false, particlesEnabled = false, hapticsEnabled = false)

    private fun launchApp() {
        container.settings.replace(settings)
        runBlocking {
            container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
            container.repertoire.reconcileAchievements()
        }
        rule.waitUntil(10_000) { container.overview.value.pieces.size == DemoData.PIECE_COUNT && container.engageState.value.recommendations.isNotEmpty() }
        rule.setContent {
            RepertoireTheme(settings) { CompositionLocalProvider(LocalAppContainer provides container) { AppRoot() } }
        }
        rule.waitForIdle()
    }

    /** Room works on its own executor: pump the main looper with real time until [done]. */
    private fun settle(done: () -> Boolean) {
        repeat(200) {
            if (done()) return
            Thread.sleep(20)
            shadowOf(Looper.getMainLooper()).idle()
            rule.waitForIdle()
        }
        rule.waitUntil(15_000) { done() } // the whole suite loads the machine; alone this takes well under a second
    }

    @Test
    fun suggestionLeadsToFlowRewardAndOptionalReflection() {
        launchApp()
        // A suggestion with room to grow (a rediscovery of a stage-ready piece has nothing to mark).
        val rec = container.engageState.value.recommendations.first { r ->
            val p = container.overview.value.pieces.first { it.id == r.pieceId }
            r.range!!.any { p.progress.bars[it] < 4 }
        }
        val learnedBefore = container.overview.value.totals.learnedBars
        rule.onNodeWithTag("home_list").performScrollToNode(androidx.compose.ui.test.hasTestTag("rec_row")) // 4.0: the quick start comes first
        rule.onNodeWithTag("rec_row").performScrollTo().performScrollToNode(androidx.compose.ui.test.hasTestTag("rec_${rec.type.name}"))
        rule.onNode(hasText("Let's play") and hasClickAction() and androidx.compose.ui.test.hasAnyAncestor(androidx.compose.ui.test.hasTestTag("rec_${rec.type.name}"))).performClick()
        settle { container.sessions.active.value?.mode == SessionMode.FLOW }
        val s = container.sessions.active.value!!
        assertEquals(rec.pieceId, s.currentPieceId)
        assertEquals(SessionOrigin.RECOMMENDATION, s.origin)
        // Nothing pops up during Flow: celebrations are deferred.
        assertTrue(container.celebrations.deferred)
        rule.onNodeWithText("Stage-ready").performScrollTo().performClick()
        settle { container.overview.value.pieces.first { it.id == rec.pieceId }.progress.bars.let { b -> s.focusRange!!.all { b[it] >= 4 } } }
        assertTrue(container.overview.value.totals.learnedBars >= learnedBefore)
        rule.onNodeWithTag("flow_finish").assertIsDisplayed().performClick() // pinned below the scrolling content
        settle { container.pendingReport.value != null }
        val report = container.pendingReport.value!!
        assertEquals(SessionMode.FLOW, report.mode)
        assertTrue(report.xp >= 0)
        settle { rule.onAllNodesWithTag("reward").fetchSemanticsNodes().isNotEmpty() }
        // Optional reflection, then one of the four equal choices.
        rule.onNodeWithTag("reward").performScrollToNode(hasText("Enjoyable"))
        rule.onNodeWithText("Enjoyable").performClick()
        rule.onNodeWithTag("reward").performScrollToNode(androidx.compose.ui.test.hasTestTag("choice_finish"))
        rule.onNodeWithTag("choice_finish").performClick()
        settle { container.pendingReport.value == null }
        settle { runBlocking { container.engage.reflections.first() }.any { it.sessionId == report.sessionId } }
        val r = runBlocking { container.engage.reflections.first() }.first { it.sessionId == report.sessionId }
        assertEquals(setOf(ReflectionTag.ENJOYABLE), r.tags)
        assertFalse(container.celebrations.deferred)
        // The accepted suggestion was recorded.
        assertTrue(runBlocking { container.engage.feedback.first() }.any { it.type == rec.type && it.action == FeedbackAction.ACCEPTED })
    }

    @Test
    fun settingASuggestionAsideIsRememberedForToday() {
        launchApp()
        val rec = container.engageState.value.recommendations.first()
        rule.onNodeWithTag("home_list").performScrollToNode(androidx.compose.ui.test.hasTestTag("rec_row")) // 4.0: the quick start comes first
        rule.onNodeWithTag("rec_row").performScrollTo().performScrollToNode(androidx.compose.ui.test.hasTestTag("rec_${rec.type.name}"))
        // The card's "Not now" icon carries the content description.
        rule.onNode(androidx.compose.ui.test.hasContentDescription("Not now") and hasClickAction() and androidx.compose.ui.test.hasAnyAncestor(androidx.compose.ui.test.hasTestTag("rec_${rec.type.name}"))).performClick()
        settle { container.engageState.value.recommendations.none { it.key == rec.key } }
        assertTrue(runBlocking { container.engage.feedback.first() }.any { it.type == rec.type && it.action == FeedbackAction.DISMISSED })
    }

    @Test
    fun surpriseOffersAnIdeaThatStartsAFlowSession() {
        launchApp()
        rule.onNodeWithTag("home_list").performScrollToNode(hasTestTag("home_surprise"))
        rule.onNodeWithTag("home_surprise").performClick()
        rule.waitForIdle()
        settle { rule.onAllNodesWithText("A little surprise", substring = true, ignoreCase = true).fetchSemanticsNodes().isNotEmpty() }
        rule.onAllNodes(hasText("Start") and hasClickAction()).onFirst().performScrollTo().performClick()
        settle { container.sessions.active.value != null }
        assertEquals(SessionOrigin.SURPRISE, container.sessions.active.value!!.origin)
        assertEquals(SessionMode.FLOW, container.sessions.active.value!!.mode)
    }

    @Test
    fun favouriteToggleOnThePieceScreen() {
        launchApp()
        rule.onNodeWithTag("nav_repertoire").performClick()
        assertFalse(container.overview.value.pieces.first { it.id == 1L }.favorite)
        rule.onNodeWithText("Toccata und Fuge d-Moll").performScrollTo().performClick()
        rule.waitForIdle()
        rule.onNodeWithTag("favorite").performClick()
        settle { container.overview.value.pieces.first { it.id == 1L }.favorite }
        assertTrue(container.overview.value.pieces.first { it.id == 1L }.favorite)
        assertNull(container.pendingReport.value)
    }

    private fun androidx.compose.ui.test.junit4.ComposeTestRule.onAllNodesWithText(text: String, substring: Boolean, ignoreCase: Boolean) =
        onAllNodes(hasText(text, substring = substring, ignoreCase = ignoreCase))
}
