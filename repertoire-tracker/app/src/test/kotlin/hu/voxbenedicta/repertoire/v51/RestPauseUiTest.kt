package hu.voxbenedicta.repertoire.v51

import android.os.Looper
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipe
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.MainActivity
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.RepertoireApp
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.restpause.RestPausePrefs
import hu.voxbenedicta.repertoire.domain.restpause.RpConfig
import hu.voxbenedicta.repertoire.domain.restpause.RpRating
import hu.voxbenedicta.repertoire.domain.restpause.RpStepKind
import hu.voxbenedicta.repertoire.domain.restpause.RpTemplates
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.feature.home.DemoData
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.ShadowSystemClock
import java.time.Duration

/**
 * Rest-Pause in the real activity: from the Practice tab to the hall, a cycle on the timer
 * (practice, micro-rest, pause, the rest between pieces with ratings), leaving and coming
 * back through the bar, ending with the reward; manual advance; analytics. The monotonic
 * clock is moved by hand, so every boundary is exact and the screenshots are stable.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w384dp-h823dp-xxhdpi")
class RestPauseUiTest {
    @get:Rule
    val rule = createAndroidComposeRule<MainActivity>()

    private val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    private fun quiet(prefs: RestPausePrefs = RestPausePrefs()) = AppSettings(restPause = prefs.copy(sound = false, vibration = false))

    private fun seed(settings: AppSettings = quiet()) {
        container.settings.replace(settings)
        runBlocking {
            container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
            container.repertoire.reconcileAchievements()
        }
        rule.waitUntil(10_000) { container.overview.value.loaded && container.overview.value.pieces.size == DemoData.PIECE_COUNT }
        rule.mainClock.autoAdvance = false
        rule.mainClock.advanceTimeBy(1500)
    }

    /** Runs what is posted to the main looper (navigation after a suspend call), then [ms] of frames. */
    private fun frames(ms: Long = 900) {
        shadowOf(Looper.getMainLooper()).idle()
        rule.mainClock.advanceTimeBy(ms)
        shadowOf(Looper.getMainLooper()).idle()
    }

    private fun settle(what: String, done: () -> Boolean) {
        repeat(400) {
            if (done()) return
            Thread.sleep(10)
            shadowOf(Looper.getMainLooper()).idle()
            rule.mainClock.advanceTimeBy(48)
        }
        assertTrue("timed out waiting for: $what", done())
    }

    private fun shot(name: String) = rule.onRoot().captureRoboImage("build/screenshots/v51/rest_pause/$name.png")

    /** Moves the monotonic clock (what the timer runs on) and lets the engine take the boundary. */
    private fun advance(sec: Long) {
        ShadowSystemClock.advanceBy(Duration.ofSeconds(sec))
        runBlocking { container.restPause.tick() }
        frames(600)
    }

    /**
     * Brings [tag] fully into view inside the scrollable [list] with slow swipes, advancing
     * frames in between (the test clock is driven by hand, so a lazy list composes new rows
     * only on the frames given to it).
     */
    private fun scrollTo(list: String, tag: String) {
        repeat(40) {
            // The list runs on behind the dock: what is under it cannot be touched.
            val dock = rule.onAllNodesWithTag("astral_dock", useUnmergedTree = true).fetchSemanticsNodes().firstOrNull()?.boundsInRoot?.top
            val listBounds = rule.onNodeWithTag(list).fetchSemanticsNode().boundsInRoot.let { b -> if (dock != null) b.copy(bottom = minOf(b.bottom, dock)) else b }
            val nodes = rule.onAllNodesWithTag(tag, useUnmergedTree = true).fetchSemanticsNodes()
            // Unclipped: a node wholly outside the list would otherwise report an empty rectangle at the origin.
            val b = nodes.firstOrNull()?.let { n -> androidx.compose.ui.geometry.Rect(n.positionInRoot, androidx.compose.ui.geometry.Size(n.size.width.toFloat(), n.size.height.toFloat())) }
            when {
                b != null && b.top >= listBounds.top && b.bottom <= listBounds.bottom -> return
                b != null && b.top < listBounds.top -> rule.onNodeWithTag(list).performTouchInput {
                    swipe(Offset(centerX, height * 0.3f), Offset(centerX, height * 0.3f + minOf(listBounds.top - b.top + 40f, height * 0.5f)), 700)
                }
                b != null -> rule.onNodeWithTag(list).performTouchInput {
                    swipe(Offset(centerX, height * 0.8f), Offset(centerX, height * 0.8f - minOf(b.bottom - listBounds.bottom + 40f, height * 0.5f)), 700)
                }
                else -> rule.onNodeWithTag(list).performTouchInput { swipe(Offset(centerX, height * 0.85f), Offset(centerX, height * 0.35f), 700) }
            }
            frames(700)
        }
        error("could not scroll $tag into view in $list")
    }

    private fun str(id: Int, vararg args: Any) = ApplicationProvider.getApplicationContext<RepertoireApp>().getString(id, *args)

    /** The pieces the hall preselects on a first visit: the first three active ones. */
    private fun preselected(): List<Long> =
        container.overview.value.pieces.filter { !it.archived && it.category == PieceCategory.ACTIVE }.take(3).map { it.id }

    private val live get() = container.restPause.live.value

    @Test
    fun fromThePracticeTabThroughACycleToTheReward() {
        seed()
        val todayBefore = container.overview.value.today.practiceSecondsToday
        rule.onNodeWithTag("nav_practice", useUnmergedTree = true).performClick()
        frames(1200)
        scrollTo("practice_list", "practice_rest_pause")
        frames()
        shot("en_01_practice_tab_entry")
        rule.onNodeWithTag("practice_rest_pause", useUnmergedTree = true).performClick()
        frames(1500)
        rule.onNodeWithTag("rp_hub").assertExists()
        shot("en_02_hub")

        // A shape of its own for the first piece: the classic 5-3-2 plus one more segment.
        val ids = preselected()
        assertEquals(3, ids.size)
        scrollTo("rp_hub", "rp_tune_${ids[0]}")
        frames()
        shot("en_03_hub_pieces")
        rule.onNodeWithTag("rp_tune_${ids[0]}", useUnmergedTree = true).performClick()
        frames()
        rule.onNodeWithTag("rp_editor").assertExists()
        shot("en_04_shape_editor")
        rule.onNodeWithTag("rp_add_segment", useUnmergedTree = true).performClick()
        frames(300)
        rule.onNodeWithTag("rp_editor_save", useUnmergedTree = true).performClick()
        settle("own shape saved") { runBlocking { container.restPauseRepo.pieceConfigs.first()[ids[0]]?.segments } == 4 }
        frames()

        scrollTo("rp_hub", "rp_start")
        frames()
        shot("en_05_hub_start")
        rule.onNodeWithTag("rp_start", useUnmergedTree = true).performClick()
        settle("cycle started") { live?.sitting != null }
        frames(1500)
        rule.onNodeWithTag("rp_run").assertExists()
        shot("en_06_run_practice")
        val plan = live!!.run.plan
        assertEquals(ids, plan.blocks.map { it.pieceId })
        assertEquals(4, plan.blocks[0].config.segments)
        assertEquals(RpTemplates.CLASSIC.config, plan.blocks[1].config)

        // The first segment ends exactly at 5:00: the micro-rest begins.
        advance(301)
        settle("micro-rest") { live?.run?.step?.kind == RpStepKind.REST }
        frames()
        shot("en_07_run_micro_rest")

        // Pause and resume from the main button.
        rule.onNodeWithTag("rp_primary", useUnmergedTree = true).performClick()
        settle("paused") { live?.run?.running == false }
        frames()
        shot("en_08_run_paused")
        rule.onNodeWithTag("rp_primary", useUnmergedTree = true).performClick()
        settle("running again") { live?.run?.running == true }

        // Skipping the rest of the block step by step (skipped steps add no time) leads to the
        // rest between pieces, which asks (optionally) how it went.
        repeat(8) {
            if (live?.run?.step?.kind != RpStepKind.PIECE_REST) {
                val before = live!!.run.index
                rule.onNodeWithTag("rp_skip", useUnmergedTree = true).performClick()
                settle("skipped a step") { live!!.run.index > before }
            }
        }
        settle("rest between pieces") { live?.run?.step?.kind == RpStepKind.PIECE_REST }
        // Skipped steps add only the moments spent on them (the test clock barely moves while tapping).
        assertTrue(live!!.run.view(container.time.elapsed()).netPracticeMs in 300_000L..301_000L)
        frames()
        rule.onNodeWithTag("rp_ratings").assertExists()
        shot("en_09_run_between_pieces")
        rule.onNodeWithTag("rp_conc_4", useUnmergedTree = true).performScrollTo()
        frames(800)
        rule.onNodeWithTag("rp_conc_4", useUnmergedTree = true).performClick()
        settle("concentration") { live?.run?.ratings?.get(0)?.concentration == 4 }
        rule.onNodeWithTag("rp_fatigue_2", useUnmergedTree = true).performScrollTo()
        frames(800)
        rule.onNodeWithTag("rp_fatigue_2", useUnmergedTree = true).performClick()
        settle("fatigue") { live?.run?.ratings?.get(0) == RpRating(4, 2) }
        frames()
        shot("en_10_run_rated")

        // Leaving the timer keeps the cycle running, with its bar everywhere else.
        rule.onNodeWithContentDescription(str(R.string.rp_back_keep_running)).performClick()
        frames(1500)
        rule.onNodeWithTag("rp_bar", useUnmergedTree = true).assertExists()
        shot("en_11_hub_with_bar")
        assertTrue(live!!.run.running)
        rule.onNodeWithTag("rp_bar", useUnmergedTree = true).performClick()
        frames(1500)
        rule.onNodeWithTag("rp_run").assertExists()

        // Out of the rest into piece two, then "next piece" goes straight to piece three's first segment.
        rule.onNodeWithTag("rp_skip", useUnmergedTree = true).performClick()
        settle("piece two") { live?.run?.step?.let { it.block == 1 && it.kind == RpStepKind.PRACTICE } == true }
        rule.onNodeWithTag("rp_skip_block", useUnmergedTree = true).performClick()
        settle("piece three") { live?.run?.step?.let { it.block == 2 && it.kind == RpStepKind.PRACTICE && it.segment == 0 } == true }
        frames()

        // Ending the cycle: the sitting is saved as an ordinary session and rewarded.
        rule.onNodeWithTag("rp_menu", useUnmergedTree = true).performClick()
        frames(400)
        shot("en_12_run_menu")
        rule.onNodeWithTag("rp_end", useUnmergedTree = true).performClick()
        settle("report") { container.pendingReport.value != null }
        frames(2500)
        rule.onNodeWithTag("reward").assertExists()
        shot("en_13_reward")
        val report = container.pendingReport.value!!
        assertTrue("practice XP for 5 net minutes", report.xp >= 5)
        assertNull("the cycle is closed", live)
        settle("today counts the net time") { container.overview.value.today.practiceSecondsToday >= todayBefore + 300 }
        val rp = runBlocking { container.activity.allSessions() }.filter { it.mode == SessionMode.REST_PAUSE }
        assertEquals(1, rp.size)
        assertEquals("net seconds only (rest is never counted)", 300L, rp[0].totalSeconds)
    }

    @Config(qualifiers = "hu-w384dp-h823dp-xxhdpi")
    @Test
    fun manualAdvanceWaitsAndACycleCanBeContinuedLater() {
        seed(quiet(RestPausePrefs(autoAdvance = false)))
        val ids = preselected().take(2)
        runBlocking { container.startRestPause(ids) }
        container.openRestPause.value = true // what the notification does
        frames(1500)
        rule.onNodeWithTag("rp_run").assertExists()
        shot("hu_01_run_practice")

        advance(301)
        settle("waiting") { live?.run?.waiting == true }
        frames()
        shot("hu_02_waiting_for_tap")
        // Nothing moves on while waiting: the net time stays at the planned 5 minutes.
        advance(120)
        assertEquals(300_000L, live!!.run.view(container.time.elapsed()).netPracticeMs)
        rule.onNodeWithTag("rp_primary", useUnmergedTree = true).performClick()
        settle("micro-rest after the tap") { live?.run?.step?.kind == RpStepKind.REST && live?.run?.running == true }
        frames()
        shot("hu_03_micro_rest")

        // Switching to automatic advance from the menu.
        rule.onNodeWithTag("rp_menu", useUnmergedTree = true).performClick()
        frames(400)
        rule.onNodeWithTag("rp_toggle_auto", useUnmergedTree = true).performClick()
        settle("auto advance on") { container.settings.current.restPause.autoAdvance && live?.run?.plan?.autoAdvance == true }

        // "Continue later": the sitting is saved and rewarded, the cycle stays open.
        rule.onNodeWithTag("rp_menu", useUnmergedTree = true).performClick()
        frames(400)
        rule.onNodeWithTag("rp_later", useUnmergedTree = true).performClick()
        settle("report") { container.pendingReport.value != null }
        frames(2000)
        assertNotNull(live)
        assertNull(live!!.sitting)
        container.pendingReport.value = null
        frames(1500) // the reward screen leaves for home by itself
        container.openRestPause.value = true
        frames(1500)
        scrollTo("rp_hub", "rp_open_cycle")
        shot("hu_04_hub_open_cycle")
        rule.onNodeWithTag("rp_resume_cycle", useUnmergedTree = true).performClick()
        settle("resumed") { live?.sitting != null && live?.run?.running == true }
        frames(1500)
        rule.onNodeWithTag("rp_run").assertExists()
        assertEquals(RpStepKind.REST, live!!.run.step?.kind)
        shot("hu_05_resumed")
    }

    @Test
    fun analyticsShowWhatWorks() {
        seed()
        val ids = preselected().take(2)
        // Cycle 1: classic shape, block one fully completed and rated, then stopped.
        runBlocking { container.startRestPause(ids) }
        advance(300); advance(30); advance(180); advance(30); advance(120)
        settle("between pieces") { live?.run?.step?.kind == RpStepKind.PIECE_REST }
        runBlocking { container.restPause.rate(0, RpRating(4, 2)) }
        advance(60)
        advance(200)
        runBlocking { container.endRestPause(keepOpen = false) }
        container.pendingReport.value = null
        // Cycle 2: a short shape for both pieces, run to the end.
        container.settings.update { it.copy(restPause = it.restPause.copy(defaultTemplateId = RpTemplates.SHORT.id, betweenPiecesSec = 0)) }
        runBlocking { container.startRestPause(ids) }
        repeat(2) { advance(180); advance(20); advance(120); advance(20); advance(60) }
        settle("cycle 2 done") { live?.run?.finished == true }
        runBlocking { container.restPause.rate(1, RpRating(5, 1)) }
        frames(1200)
        container.openRestPause.value = true
        frames(1500)
        rule.onNodeWithTag("rp_done").assertExists()
        shot("en_20_run_done")
        rule.onNodeWithTag("rp_finish", useUnmergedTree = true).performClick()
        settle("finished") { container.pendingReport.value != null && live == null }
        frames(1500)
        container.pendingReport.value = null
        frames(2500) // the reward screen leaves for home by itself
        runBlocking { container.restPauseRepo.saveRecall(ids[0], container.time.today().toEpochDay(), 4) }

        val a = runBlocking { container.restPauseRepo.analytics(container.todayEpochDay, 14).first() }
        assertEquals(2, a.today.cycles)
        assertEquals(3, a.today.completedBlocks)
        assertEquals((300 + 180 + 120 + 200 + 2 * 360).toLong(), a.today.netSec)
        assertTrue(a.practiceShare!! > 0.8f)

        rule.onNodeWithTag("nav_journey", useUnmergedTree = true).performClick()
        frames()
        rule.onNodeWithTag("nav_stats", useUnmergedTree = true).performClick()
        frames(1500)
        rule.onNodeWithTag("stats_rest_pause", useUnmergedTree = true).performClick()
        frames(1500)
        rule.onNodeWithTag("rp_stats").assertExists()
        shot("en_21_analytics")
        scrollTo("rp_stats", "rp_per_piece")
        frames()
        shot("en_22_analytics_pieces")
        scrollTo("rp_stats", "rp_shape_${RpTemplates.SHORT.config.signature}")
        frames()
        shot("en_23_analytics_shapes")
    }

    @Config(qualifiers = "hu-w360dp-h800dp-xxhdpi", fontScale = 1.3f)
    @Test
    fun largeTextHungarian() {
        seed()
        container.openRestPause.value = true
        frames(1500)
        shot("hu130_01_hub")
        scrollTo("rp_hub", "rp_start")
        frames()
        shot("hu130_02_hub_start")
        rule.onNodeWithTag("rp_start", useUnmergedTree = true).assertExists()
        // The timer with large text, practice and the rest between pieces.
        runBlocking {
            container.restPauseRepo.setPieceConfig(preselected()[0], RpConfig(listOf(120, 60), listOf(15)))
            container.startRestPause(preselected().take(2))
        }
        container.openRestPause.value = true
        frames(1500)
        settle("on the timer") { live?.sitting != null }
        rule.onNodeWithTag("rp_run").assertExists()
        shot("hu130_03_run_practice")
        advance(121); advance(15); advance(61)
        settle("between pieces") { live?.run?.step?.kind == RpStepKind.PIECE_REST }
        frames()
        shot("hu130_04_run_between_pieces")
        rule.onNodeWithTag("rp_menu", useUnmergedTree = true).performClick()
        frames(400)
        rule.onNodeWithTag("rp_end", useUnmergedTree = true).performClick()
        settle("report") { container.pendingReport.value != null }
        frames(1500)
        container.pendingReport.value = null
        frames(1500) // the reward screen leaves for home by itself
        container.openRestPause.value = true
        frames(1500)
        rule.onNodeWithTag("rp_open_stats", useUnmergedTree = true).performClick()
        frames(1500)
        rule.onNodeWithTag("rp_stats").assertExists()
        shot("hu130_05_analytics")
    }

    @Config(qualifiers = "hu-w360dp-h800dp-xxhdpi")
    @Test
    fun emptyAnalyticsAndLightHall() {
        seed(quiet().copy(themeMode = hu.voxbenedicta.repertoire.domain.settings.ThemeMode.LIGHT))
        container.openRestPause.value = true
        frames(1500)
        shot("hu_10_hub_light")
        rule.onNodeWithTag("rp_open_stats", useUnmergedTree = true).performClick()
        frames(1500)
        // The analytics come from the database on a thread of their own: a busy machine may need a moment.
        settle("analytics") { rule.onAllNodesWithTag("rp_stats_empty").fetchSemanticsNodes().isNotEmpty() }
        shot("hu_11_analytics_empty")
    }
}
