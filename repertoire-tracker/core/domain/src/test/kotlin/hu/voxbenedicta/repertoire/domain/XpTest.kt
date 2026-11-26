package hu.voxbenedicta.repertoire.domain

import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import hu.voxbenedicta.repertoire.domain.progress.ProgressCommand
import hu.voxbenedicta.repertoire.domain.progress.ProgressEngine
import hu.voxbenedicta.repertoire.domain.xp.LevelSystem
import hu.voxbenedicta.repertoire.domain.xp.LevelTier
import hu.voxbenedicta.repertoire.domain.xp.XpRules
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class XpTest {
    private val rules = XpRules()

    private fun apply(p: PieceProgress, cmd: ProgressCommand): Pair<PieceProgress, Int> {
        val change = ProgressEngine.apply(p, cmd)
        return change.after to rules.xpFor(change.deltas)
    }

    @Test
    fun defaultRewardsMatchSpecification() {
        assertEquals(2, rules.rewardForReaching(BarState.LEARNING))
        assertEquals(10, rules.rewardForReaching(BarState.LEARNED))
        assertEquals(15, rules.rewardForReaching(BarState.STABLE))
        assertEquals(20, rules.rewardForReaching(BarState.PERFORMANCE_READY))
        assertEquals(5, rules.transitionStable)
    }

    @Test
    fun eachLevelPaysOnlyOnce() {
        var p = PieceProgress.empty(1)
        var xp: Int
        apply(p, ProgressCommand.SetBars(listOf(0), BarState.LEARNING)).let { p = it.first; xp = it.second }
        assertEquals(2, xp)
        apply(p, ProgressCommand.SetBars(listOf(0), BarState.LEARNED)).let { p = it.first; xp = it.second }
        assertEquals(10, xp)
        // same state again
        apply(p, ProgressCommand.SetBars(listOf(0), BarState.LEARNED)).let { p = it.first; xp = it.second }
        assertEquals(0, xp)
        // go down and up again: still nothing
        apply(p, ProgressCommand.SetBars(listOf(0), BarState.NOT_STARTED)).let { p = it.first; xp = it.second }
        assertEquals(0, xp)
        apply(p, ProgressCommand.SetBars(listOf(0), BarState.LEARNED)).let { p = it.first; xp = it.second }
        assertEquals(0, xp)
        // a genuinely new level pays
        apply(p, ProgressCommand.SetBars(listOf(0), BarState.STABLE)).let { p = it.first; xp = it.second }
        assertEquals(15, xp)
        assertEquals(27L, rules.xpFor(p))
    }

    @Test
    fun jumpingSeveralLevelsPaysEveryLevelPassed() {
        val (p, xp) = apply(PieceProgress.empty(2), ProgressCommand.SetBars(listOf(0, 1), BarState.PERFORMANCE_READY))
        assertEquals(2 * (2 + 10 + 15 + 20), xp)
        assertEquals(xp.toLong(), rules.xpFor(p))
    }

    @Test
    fun transitionsPayOnceWhenStabilised() {
        var p = PieceProgress.empty(3)
        var xp: Int
        apply(p, ProgressCommand.SetTransitions(listOf(0), TransitionState.PRACTICING)).let { p = it.first; xp = it.second }
        assertEquals(0, xp)
        apply(p, ProgressCommand.SetTransitions(listOf(0, 1), TransitionState.STABLE)).let { p = it.first; xp = it.second }
        assertEquals(10, xp)
        apply(p, ProgressCommand.SetTransitions(listOf(0), TransitionState.NONE)).let { p = it.first; xp = it.second }
        apply(p, ProgressCommand.SetTransitions(listOf(0), TransitionState.STABLE)).let { p = it.first; xp = it.second }
        assertEquals(0, xp)
        assertEquals(10L, rules.xpFor(p))
    }

    @Test
    fun customRulesAreUsedAndSanitized() {
        val custom = XpRules(learningStarted = 1, learned = 4, stable = 6, performanceReady = 9, transitionStable = 3)
        assertEquals(1 + 4 + 6, custom.barXpForMax(3))
        val p = ProgressEngine.apply(PieceProgress.empty(2), ProgressCommand.SetBars(listOf(0), BarState.LEARNED)).after
        assertEquals(5L, custom.xpFor(p))
        val weird = XpRules(-5, 99999, 1, 1, -1).sanitized()
        assertEquals(0, weird.learningStarted)
        assertEquals(XpRules.MAX_VALUE, weird.learned)
        assertEquals(0, weird.transitionStable)
    }

    @Test
    fun levelCurveIsMonotonicAndInvertible() {
        assertEquals(0L, LevelSystem.xpRequiredFor(1))
        assertEquals(200L, LevelSystem.xpRequiredFor(2))
        assertEquals(500L, LevelSystem.xpRequiredFor(3))
        for (level in 1..300) {
            val need = LevelSystem.xpRequiredFor(level)
            assertTrue(LevelSystem.xpRequiredFor(level + 1) > need)
            assertEquals(level, LevelSystem.levelFor(need).level)
            if (need > 0) assertEquals(level - 1, LevelSystem.levelFor(need - 1).level)
        }
        val info = LevelSystem.levelFor(350)
        assertEquals(2, info.level)
        assertEquals(150L, info.xpIntoLevel)
        assertEquals(300L, info.xpForLevel)
        assertEquals(0.5f, info.fraction, 0.0001f)
        assertEquals(1, LevelSystem.levelFor(-10).level)
    }

    @Test
    fun tiers() {
        assertEquals(LevelTier.FIRST_STEPS, LevelTier.forLevel(1))
        assertEquals(LevelTier.PATHFINDER, LevelTier.forLevel(5))
        assertEquals(LevelTier.EXPLORER, LevelTier.forLevel(19))
        assertEquals(LevelTier.LEGEND_KEEPER, LevelTier.forLevel(500))
    }
}
