package hu.voxbenedicta.repertoire.v3

import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.navigation.compose.rememberNavController
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.RepertoireApp
import hu.voxbenedicta.repertoire.domain.engage.PieceSessionDelta
import hu.voxbenedicta.repertoire.domain.engage.Rarity
import hu.voxbenedicta.repertoire.domain.engage.SessionOrigin
import hu.voxbenedicta.repertoire.domain.engage.SessionReport
import hu.voxbenedicta.repertoire.domain.milestone.Achievement
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.xp.LevelSystem
import hu.voxbenedicta.repertoire.feature.engage.CeremonyStill
import hu.voxbenedicta.repertoire.feature.engage.FlowScreen
import hu.voxbenedicta.repertoire.feature.engage.RewardBeat
import hu.voxbenedicta.repertoire.feature.engage.SessionRewardScreen
import hu.voxbenedicta.repertoire.feature.engage.rewardBeats
import hu.voxbenedicta.repertoire.feature.engage.xpBarAt
import hu.voxbenedicta.repertoire.feature.home.DemoData
import hu.voxbenedicta.repertoire.feature.practice.InterleaveSetupScreen
import hu.voxbenedicta.repertoire.feature.practice.PracticeScreen
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.cosmos.CosmosBackdrop
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** 3.0 cinematic reward, calm Flow and the practice hall: stills of every stage, calm mode, smoke tests. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w360dp-h780dp-xxhdpi")
class RewardFlowTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    /** Stills: full visual budget, but no ambient motion, so frames are deterministic. */
    private val still = AppSettings(animationsEnabled = false, particlesEnabled = false, hapticsEnabled = false, textScale = 1.3f)

    private fun seed(settings: AppSettings) {
        container.settings.replace(settings)
        runBlocking {
            container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
            container.repertoire.reconcileAchievements()
        }
        rule.waitUntil(10_000) { container.overview.value.pieces.size == DemoData.build(container.time.today(), container.time.zone()).pieces.size }
    }

    /** A session that raised a card, a level, a milestone and two achievements — all of it "real" demo data. */
    private fun richReport(): SessionReport {
        val p = container.overview.value.pieces.first { it.id == 2L }
        val learned = (0 until p.totalBars).filter { p.progress.bars[it] >= 2 }
        val stepK = (learned.size / 9).coerceAtLeast(1)
        val newly = learned.filterIndexed { i, _ -> i % stepK == 0 }.take(9)
        val bridges = (0 until p.progress.totalTransitions).filter { p.progress.transitions[it] >= 2 }.take(3)
        val before = p.progress.copy(
            bars = p.progress.bars.with(newly.associateWith { 1 }),
            transitions = p.progress.transitions.with(bridges.associateWith { 1 }),
        )
        val delta = PieceSessionDelta(
            pieceId = p.id, seconds = 1560, totalBars = p.totalBars,
            learnedBefore = p.stats.learned - newly.size, learnedAfter = p.stats.learned,
            stableBefore = (p.stats.stable - 3).coerceAtLeast(0), stableAfter = p.stats.stable,
            newLearned = newly.size, newStable = 3, newPerformance = 0, newStableTransitions = bridges.size,
            rarityBefore = Rarity.RARE, rarityAfter = Rarity.EPIC, newlyLearnedBars = newly, progressBefore = before,
        )
        val after = LevelSystem.levelFor(5_200)
        val levelBefore = LevelSystem.levelFor(after.levelStartXp - 140)
        return SessionReport(
            sessionId = 9001, mode = SessionMode.FLOW, origin = SessionOrigin.SELF, totalSeconds = 1560,
            pieces = listOf(delta), newStarted = 2, newLearned = newly.size, newStable = 3, newPerformance = 0,
            newStableTransitions = bridges.size, xp = (after.totalXp - levelBefore.totalXp).toInt(),
            levelBefore = levelBefore, levelAfter = after,
            milestones = listOf(p.id to 75),
            achievements = listOf(Achievement.FIRST_PERFORMANCE_PIECE, Achievement.STABLE_TECHNIQUE),
            saved = true,
        )
    }

    /** A quiet session: time only, nothing marked. */
    private fun quietReport(): SessionReport {
        val lv = LevelSystem.levelFor(container.overview.value.totalXp)
        return SessionReport(9002, SessionMode.FOCUS, SessionOrigin.SELF, 900, emptyList(), 0, 0, 0, 0, 0, 0, lv, lv, emptyList(), emptyList(), true)
    }

    private fun content(settings: AppSettings, body: @Composable (Navigator) -> Unit) {
        rule.setContent {
            RepertoireTheme(settings) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    val nav = rememberNavController()
                    CosmosBackdrop { body(Navigator(nav)) }
                }
            }
        }
    }

    private fun pump() {
        repeat(20) { Thread.sleep(15); shadowOf(Looper.getMainLooper()).idle() }
        rule.waitForIdle()
    }

    private fun shot(name: String) = rule.onRoot().captureRoboImage("build/screenshots/v3/reward/$name.png")

    // ── Pure logic ──

    @Test
    fun stagesFollowRealResultsOnly() {
        seed(still)
        val rich = rewardBeats(richReport())
        assertEquals(RewardBeat.Gather, rich.first())
        assertTrue(rich.contains(RewardBeat.Xp))
        assertTrue(rich.any { it is RewardBeat.Stars })
        assertTrue(rich.any { it is RewardBeat.Compare })
        assertTrue(rich.any { it is RewardBeat.Card })
        assertTrue(rich.contains(RewardBeat.Level))
        assertEquals(2, rich.count { it is RewardBeat.Trophy })
        // Ceremonial order: XP → stars → before/after → card → level → milestone → trophies.
        val order = rich.map { it::class.simpleName }
        assertEquals(listOf("Gather", "Xp", "Stars", "Compare", "Card", "Level", "Milestone", "Trophy", "Trophy"), order)
        // A quiet session has nothing to celebrate but the time itself.
        assertEquals(listOf(RewardBeat.Gather), rewardBeats(quietReport()))
    }

    @Test
    fun xpBarWrapsOnLevelUp() {
        seed(still)
        val r = richReport()
        assertEquals(r.levelBefore.fraction, xpBarAt(r, 0f).first, 0.001f)
        assertFalse(xpBarAt(r, 0f).second)
        assertTrue(xpBarAt(r, 1f).second)
        assertEquals(r.levelAfter.fraction, xpBarAt(r, 1f).first, 0.001f)
    }

    // ── Stills of every stage ──

    private fun stage(name: String, pick: (List<RewardBeat>) -> Int, t: Float, settings: AppSettings = still) {
        seed(settings)
        val r = richReport()
        val beats = rewardBeats(r)
        val pieces = container.overview.value.pieces.associateBy { it.id }
        content(settings) { CeremonyStill(r, pieces, true, beats, pick(beats), t) }
        pump()
        shot(name)
    }

    @Test fun stageGather() = stage("01_gather", { 0 }, 0.9f)
    @Test fun stageXp() = stage("02_xp", { b -> b.indexOf(RewardBeat.Xp) }, 0.55f)
    @Test fun stageStars() = stage("03_stars_igniting", { b -> b.indexOfFirst { it is RewardBeat.Stars } }, 0.5f)
    @Test fun stageStarsDone() = stage("03b_stars_done", { b -> b.indexOfFirst { it is RewardBeat.Stars } }, 1f)
    @Test fun stageCompare() = stage("04_before_after", { b -> b.indexOfFirst { it is RewardBeat.Compare } }, 0.45f)
    @Test fun stageCard() = stage("05_card", { b -> b.indexOfFirst { it is RewardBeat.Card } }, 0.9f)
    @Test fun stageLevel() = stage("06_level_forming", { b -> b.indexOf(RewardBeat.Level) }, 0.6f)
    @Test fun stageLevelDone() = stage("06b_level", { b -> b.indexOf(RewardBeat.Level) }, 1f)
    @Test fun stageMilestone() = stage("07_milestone", { b -> b.indexOfFirst { it is RewardBeat.Milestone } }, 1f)
    @Test fun stageTrophy() = stage("08_trophy", { b -> b.indexOfFirst { it is RewardBeat.Trophy } }, 1f)

    @Test
    @Config(qualifiers = "hu-w360dp-h780dp-xxhdpi")
    fun stageLevelHu() = stage("hu_06_level", { b -> b.indexOf(RewardBeat.Level) }, 1f)

    @Test
    @Config(qualifiers = "hu-w360dp-h780dp-xxhdpi")
    fun stageCompareHu() = stage("hu_04_before_after", { b -> b.indexOfFirst { it is RewardBeat.Compare } }, 1f)

    // ── The summary (the whole reward at once: Calm mode) ──

    private fun summary(name: String, report: () -> SessionReport, scrollTo: String? = null) {
        seed(still)
        container.pendingReport.value = report()
        content(still) { SessionRewardScreen(it) }
        pump()
        if (scrollTo != null) {
            rule.onNodeWithTag("reward").performScrollToNode(hasTestTag(scrollTo))
            pump()
        }
        shot(name)
    }

    @Test fun summaryTop() = summary("10_summary", ::richReport)
    @Test fun summaryConstellation() = summary("11_summary_constellation", ::richReport, scrollTo = "summary_constellation")
    @Test fun summaryChoices() = summary("12_summary_choices", ::richReport, scrollTo = "choice_finish")
    @Test fun summaryQuiet() = summary("13_summary_quiet", ::quietReport)

    @Test
    @Config(qualifiers = "hu-w360dp-h780dp-xxhdpi")
    fun summaryHu() = summary("hu_10_summary", ::richReport, scrollTo = "summary_constellation")

    // ── Ceremony smoke test: tap = next stage, skip = summary ──

    @Test
    fun ceremonyAdvancesOnTapAndSkipsToSummary() {
        val cinematic = AppSettings(particlesEnabled = false, hapticsEnabled = false)
        seed(cinematic)
        container.pendingReport.value = richReport()
        rule.mainClock.autoAdvance = false
        content(cinematic) { SessionRewardScreen(it) }
        rule.mainClock.advanceTimeBy(400)
        rule.onNodeWithTag("reward_ceremony").assertExists()
        rule.onNodeWithTag("beat_gather", useUnmergedTree = true).assertExists()
        // On its own the opening gives way to the XP stage.
        rule.mainClock.advanceTimeBy(2600)
        rule.onNodeWithTag("beat_xp", useUnmergedTree = true).assertExists()
        // Tap: the next stage.
        rule.onNodeWithTag("reward_ceremony").performClick()
        rule.mainClock.advanceTimeBy(700)
        rule.onNodeWithTag("beat_stars", useUnmergedTree = true).assertExists()
        rule.mainClock.advanceTimeBy(1200)
        shot("20_live_stars")
        // Skip: straight to the summary, which keeps every action.
        rule.onNodeWithTag("ceremony_skip").performClick()
        rule.mainClock.advanceTimeBy(1200)
        rule.onNodeWithTag("reward_ceremony").assertDoesNotExist()
        rule.onNodeWithTag("reward").performScrollToNode(hasTestTag("choice_finish"))
        rule.onNodeWithTag("choice_finish").assertExists()
        rule.onNodeWithTag("reward").performScrollToNode(hasTestTag("ceremony_replay"))
        rule.onNodeWithTag("ceremony_replay").assertExists()
    }

    @Test
    fun calmModeShowsNoCeremony() {
        val calm = AppSettings(visualQuality = hu.voxbenedicta.repertoire.domain.settings.VisualQuality.CALM, hapticsEnabled = false, textScale = 1.3f)
        seed(calm)
        container.pendingReport.value = richReport()
        content(calm) { SessionRewardScreen(it) }
        pump()
        rule.onNodeWithTag("reward_ceremony").assertDoesNotExist()
        rule.onNodeWithTag("reward").assertExists()
        shot("14_summary_calm")
    }

    // ── Flow and the practice hall ──

    private fun flow(name: String) {
        seed(still)
        runBlocking { container.startPractice(2, SessionMode.FLOW, SessionOrigin.SELF, 70..73) }
        content(still) { FlowScreen(2, 70..73, SessionOrigin.SELF, it) }
        pump()
        shot(name)
    }

    @Test fun flowDark() = flow("30_flow")

    @Test
    @Config(qualifiers = "hu-w360dp-h780dp-xxhdpi")
    fun flowHu() = flow("hu_30_flow")

    @Test
    fun flowLight() {
        val light = still.copy(themeMode = hu.voxbenedicta.repertoire.domain.settings.ThemeMode.LIGHT)
        seed(light)
        runBlocking { container.startPractice(2, SessionMode.FLOW, SessionOrigin.SELF, 70..73) }
        content(light) { FlowScreen(2, 70..73, SessionOrigin.SELF, it) }
        pump()
        shot("31_flow_light")
    }

    @Test
    fun practiceHall() {
        seed(still)
        content(still) { PracticeScreen(it) }
        pump()
        shot("40_practice")
    }

    @Test
    @Config(qualifiers = "hu-w360dp-h780dp-xxhdpi")
    fun practiceHallHu() {
        seed(still)
        content(still) { PracticeScreen(it) }
        pump()
        shot("hu_40_practice")
    }

    @Test
    fun interleaveSetup() {
        seed(still)
        content(still) { InterleaveSetupScreen(it) }
        pump()
        shot("41_interleave_setup")
    }
}
