package hu.voxbenedicta.repertoire.domain.progress

import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.LevelArray
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.model.ProgressTarget
import hu.voxbenedicta.repertoire.domain.model.TransitionState

/** A user action on the bar map. Indices are 0-based. */
sealed interface ProgressCommand {
    /** Sets the bars to exactly [state] (may also lower a state). */
    data class SetBars(val bars: Collection<Int>, val state: BarState) : ProgressCommand

    /** Raises every bar by one state (bars already at the top are left alone). */
    data class PromoteBars(val bars: Collection<Int>) : ProgressCommand

    /** Raises bars to at least [state]; bars already above it are untouched. */
    data class RaiseBarsTo(val bars: Collection<Int>, val state: BarState) : ProgressCommand

    /** Sets transitions (index `i` = bridge between bar `i` and `i + 1`). */
    data class SetTransitions(val transitions: Collection<Int>, val state: TransitionState) : ProgressCommand
}

data class ProgressDelta(
    val target: ProgressTarget,
    val index: Int,
    val fromLevel: Int,
    val toLevel: Int,
    val prevMax: Int,
    val newMax: Int,
) {
    val isNewBest: Boolean get() = newMax > prevMax
    fun firstReached(level: Int): Boolean = prevMax < level && newMax >= level
}

data class ProgressChange(
    val before: PieceProgress,
    val after: PieceProgress,
    val deltas: List<ProgressDelta>,
) {
    val isEmpty: Boolean get() = deltas.isEmpty()
}

object ProgressEngine {

    fun apply(progress: PieceProgress, command: ProgressCommand): ProgressChange = when (command) {
        is ProgressCommand.SetBars ->
            changeBars(progress, command.bars) { _ -> command.state.level }

        is ProgressCommand.PromoteBars ->
            changeBars(progress, command.bars) { current -> (current + 1).coerceAtMost(BarState.MAX_LEVEL) }

        is ProgressCommand.RaiseBarsTo ->
            changeBars(progress, command.bars) { current -> maxOf(current, command.state.level) }

        is ProgressCommand.SetTransitions ->
            changeTransitions(progress, command.transitions, command.state.level)
    }

    private inline fun changeBars(
        progress: PieceProgress,
        indices: Collection<Int>,
        newLevel: (Int) -> Int,
    ): ProgressChange {
        val valid = indices.filter { it in 0 until progress.totalBars }.distinct().sorted()
        val stateChanges = HashMap<Int, Int>()
        val maxChanges = HashMap<Int, Int>()
        val deltas = ArrayList<ProgressDelta>()
        for (i in valid) {
            val from = progress.bars[i]
            val to = newLevel(from).coerceIn(0, BarState.MAX_LEVEL)
            if (from == to) continue
            val prevMax = progress.barMax[i]
            val newMax = maxOf(prevMax, to)
            stateChanges[i] = to
            if (newMax != prevMax) maxChanges[i] = newMax
            deltas += ProgressDelta(ProgressTarget.BAR, i, from, to, prevMax, newMax)
        }
        if (deltas.isEmpty()) return ProgressChange(progress, progress, emptyList())
        val after = progress.copy(
            bars = progress.bars.with(stateChanges),
            barMax = progress.barMax.with(maxChanges),
        )
        return ProgressChange(progress, after, deltas)
    }

    private fun changeTransitions(
        progress: PieceProgress,
        indices: Collection<Int>,
        level: Int,
    ): ProgressChange {
        val valid = indices.filter { it in 0 until progress.totalTransitions }.distinct().sorted()
        val stateChanges = HashMap<Int, Int>()
        val maxChanges = HashMap<Int, Int>()
        val deltas = ArrayList<ProgressDelta>()
        val to = level.coerceIn(0, TransitionState.MAX_LEVEL)
        for (i in valid) {
            val from = progress.transitions[i]
            if (from == to) continue
            val prevMax = progress.transitionMax[i]
            val newMax = maxOf(prevMax, to)
            stateChanges[i] = to
            if (newMax != prevMax) maxChanges[i] = newMax
            deltas += ProgressDelta(ProgressTarget.TRANSITION, i, from, to, prevMax, newMax)
        }
        if (deltas.isEmpty()) return ProgressChange(progress, progress, emptyList())
        val after = progress.copy(
            transitions = progress.transitions.with(stateChanges),
            transitionMax = progress.transitionMax.with(maxChanges),
        )
        return ProgressChange(progress, after, deltas)
    }

    /**
     * Transitions affected by a bar selection: every bridge whose both ends are selected.
     * A single selected bar means the bridge leading out of it.
     */
    fun transitionsForSelection(selection: Set<Int>, totalBars: Int): Set<Int> {
        val transitionCount = PieceProgress.transitionCountFor(totalBars)
        if (selection.isEmpty() || transitionCount == 0) return emptySet()
        if (selection.size == 1) {
            val only = selection.first()
            return if (only in 0 until transitionCount) setOf(only) else emptySet()
        }
        return selection.filter { it + 1 in selection && it in 0 until transitionCount }.toSet()
    }
}

/** Snapshot of the state strings of a piece, used to undo a change. */
data class ProgressSnapshot(
    val bars: LevelArray,
    val barMax: LevelArray,
    val transitions: LevelArray,
    val transitionMax: LevelArray,
) {
    fun toProgress(): PieceProgress = PieceProgress(bars, barMax, transitions, transitionMax)

    companion object {
        fun of(progress: PieceProgress) =
            ProgressSnapshot(progress.bars, progress.barMax, progress.transitions, progress.transitionMax)
    }
}
