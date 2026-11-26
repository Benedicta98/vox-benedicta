package hu.voxbenedicta.repertoire.domain.progress

import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.model.TransitionState

/**
 * Aggregated counts of a piece. Counts are cumulative: a stable bar also counts as
 * learned and as started.
 */
data class PieceStats(
    val totalBars: Int,
    val started: Int,
    val learned: Int,
    val stable: Int,
    val performanceReady: Int,
    val totalTransitions: Int,
    val practicingTransitions: Int,
    val stableTransitions: Int,
) {
    val learnedFraction: Float get() = fraction(learned, totalBars)
    val stableFraction: Float get() = fraction(stable, totalBars)
    val performanceFraction: Float get() = fraction(performanceReady, totalBars)
    val startedFraction: Float get() = fraction(started, totalBars)
    val transitionFraction: Float get() = fraction(stableTransitions, totalTransitions)

    /** Whole percentages are floored so 99.6 % never shows as 100 %. */
    val learnedPercent: Int get() = percent(learned, totalBars)
    val stablePercent: Int get() = percent(stable, totalBars)
    val performancePercent: Int get() = percent(performanceReady, totalBars)
    val transitionPercent: Int get() = percent(stableTransitions, totalTransitions)

    val isFullyLearned: Boolean get() = totalBars > 0 && learned == totalBars
    val isFullyStable: Boolean get() = totalBars > 0 && stable == totalBars
    val isPerformanceReady: Boolean get() = totalBars > 0 && performanceReady == totalBars

    val remainingToLearn: Int get() = totalBars - learned
    val remainingToStabilize: Int get() = totalBars - stable

    /** Count of bars currently in exactly the given state. */
    fun countIn(state: BarState): Int = when (state) {
        BarState.NOT_STARTED -> totalBars - started
        BarState.LEARNING -> started - learned
        BarState.LEARNED -> learned - stable
        BarState.STABLE -> stable - performanceReady
        BarState.PERFORMANCE_READY -> performanceReady
    }

    companion object {
        val EMPTY = PieceStats(0, 0, 0, 0, 0, 0, 0, 0)

        fun of(progress: PieceProgress): PieceStats = PieceStats(
            totalBars = progress.totalBars,
            started = progress.bars.countAtLeast(BarState.LEARNING.level),
            learned = progress.bars.countAtLeast(BarState.LEARNED.level),
            stable = progress.bars.countAtLeast(BarState.STABLE.level),
            performanceReady = progress.bars.countAtLeast(BarState.PERFORMANCE_READY.level),
            totalTransitions = progress.totalTransitions,
            practicingTransitions = progress.transitions.countAtLeast(TransitionState.PRACTICING.level),
            stableTransitions = progress.transitions.countAtLeast(TransitionState.STABLE.level),
        )

        fun fraction(part: Int, total: Int): Float = if (total <= 0) 0f else part.toFloat() / total
        fun percent(part: Int, total: Int): Int = if (total <= 0) 0 else (part * 100L / total).toInt()
    }
}

/** Totals over the whole repertoire (archived pieces included: documented progress stays). */
data class RepertoireTotals(
    val pieceCount: Int,
    val totalBars: Int,
    val startedBars: Int,
    val learnedBars: Int,
    val stableBars: Int,
    val performanceBars: Int,
    val totalTransitions: Int,
    val stableTransitions: Int,
    val completedPieces: Int,
    val stablePieces: Int,
    val performancePieces: Int,
) {
    val learnedFraction: Float get() = PieceStats.fraction(learnedBars, totalBars)
    val stableFraction: Float get() = PieceStats.fraction(stableBars, totalBars)
    val performanceFraction: Float get() = PieceStats.fraction(performanceBars, totalBars)
    val transitionFraction: Float get() = PieceStats.fraction(stableTransitions, totalTransitions)

    companion object {
        fun of(pieces: Collection<Piece>): RepertoireTotals {
            var bars = 0
            var started = 0
            var learned = 0
            var stable = 0
            var perf = 0
            var transitions = 0
            var stableTr = 0
            var completed = 0
            var stablePieces = 0
            var perfPieces = 0
            for (p in pieces) {
                val s = p.stats
                bars += s.totalBars
                started += s.started
                learned += s.learned
                stable += s.stable
                perf += s.performanceReady
                transitions += s.totalTransitions
                stableTr += s.stableTransitions
                if (s.isFullyLearned) completed++
                if (s.isFullyStable) stablePieces++
                if (s.isPerformanceReady) perfPieces++
            }
            return RepertoireTotals(
                pieces.size, bars, started, learned, stable, perf, transitions, stableTr,
                completed, stablePieces, perfPieces,
            )
        }
    }
}
