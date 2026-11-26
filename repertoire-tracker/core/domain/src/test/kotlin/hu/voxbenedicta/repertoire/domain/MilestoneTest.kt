package hu.voxbenedicta.repertoire.domain

import hu.voxbenedicta.repertoire.domain.milestone.Achievement
import hu.voxbenedicta.repertoire.domain.milestone.AchievementEvaluator
import hu.voxbenedicta.repertoire.domain.milestone.PieceMilestones
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.progress.PieceStats
import hu.voxbenedicta.repertoire.domain.progress.RepertoireTotals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MilestoneTest {

    private fun stats(learned: Int, total: Int): PieceStats {
        val bars = "2".repeat(learned) + "0".repeat(total - learned)
        return PieceStats.of(PieceProgress.decode(total, bars, bars, "", ""))
    }

    @Test
    fun pieceMilestonesUseExactFractions() {
        assertEquals(listOf(10), PieceMilestones.reached(stats(3, 30)))
        assertEquals(emptyList<Int>(), PieceMilestones.reached(stats(2, 30)))
        // 7 of 28 = exactly 25 %
        assertTrue(PieceMilestones.isReached(stats(7, 28), 25))
        assertFalse(PieceMilestones.isReached(stats(6, 28), 25))
        assertEquals(PieceMilestones.THRESHOLDS, PieceMilestones.reached(stats(28, 28)))
    }

    @Test
    fun nextMilestoneAndBarsNeeded() {
        val s = stats(10, 37)
        val next = PieceMilestones.next(s)!!
        assertEquals(50, next.threshold)
        // ceil(0.5 * 37) = 19 → 9 more
        assertEquals(9, next.barsNeeded)
        assertNull(PieceMilestones.next(stats(5, 5)))
    }

    @Test
    fun milestoneKeysRoundTrip() {
        val key = PieceMilestones.key(42, 75)
        assertEquals(42L to 75, PieceMilestones.parseKey(key))
        assertNull(PieceMilestones.parseKey("ach:first_bar"))
    }

    private fun piece(id: Long, bars: String) = Piece(
        id = id, composer = "C", title = "T$id", totalBars = bars.length, startEpochDay = 0,
        progress = PieceProgress.decode(bars.length, bars, bars, "", ""),
    )

    @Test
    fun achievementsFollowTotals() {
        val pieces = listOf(piece(1, "2".repeat(60)), piece(2, "3".repeat(40) + "0".repeat(10)), piece(3, "4".repeat(5)))
        val totals = RepertoireTotals.of(pieces)
        assertEquals(105, totals.learnedBars)
        assertEquals(2, totals.completedPieces)
        assertEquals(1, totals.stablePieces)
        assertEquals(1, totals.performancePieces)
        val sat = AchievementEvaluator.satisfied(totals, level = 3)
        assertTrue(Achievement.FIRST_BAR in sat)
        assertTrue(Achievement.BARS_100 in sat)
        assertFalse(Achievement.BARS_250 in sat)
        assertTrue(Achievement.FIRST_PIECE in sat)
        assertTrue(Achievement.FIRST_STABLE_PIECE in sat)
        assertTrue(Achievement.FIRST_PERFORMANCE_PIECE in sat)
        assertFalse(Achievement.PIECES_5 in sat)
    }

    @Test
    fun bridgingAchievementsHiddenWhenDisabled() {
        val totals = RepertoireTotals.of(emptyList())
        val list = AchievementEvaluator.progress(totals, 1, emptySet(), bridgingEnabled = false)
        assertTrue(list.none { it.achievement.requiresBridging })
        val upcoming = AchievementEvaluator.upcoming(totals, 1, emptySet(), bridgingEnabled = true, limit = 10)
        // one entry per metric, the nearest target of each
        assertEquals(upcoming.map { it.achievement.metric }.distinct().size, upcoming.size)
        assertTrue(upcoming.any { it.achievement == Achievement.FIRST_BAR })
    }
}
