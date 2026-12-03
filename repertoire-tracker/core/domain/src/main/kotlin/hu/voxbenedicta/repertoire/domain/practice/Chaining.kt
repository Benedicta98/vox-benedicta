package hu.voxbenedicta.repertoire.domain.practice

import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.model.ProgressEvent
import hu.voxbenedicta.repertoire.domain.model.ProgressTarget
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import hu.voxbenedicta.repertoire.domain.progress.ProgressCommand

/*
 * Chaining practice — the musician builds a passage link by link instead of playing it
 * through and hoping. Three classic techniques are combined:
 *
 *  - Two-note transition: only the last note of a bar and the first note of the next one,
 *    slowly, until the hand "knows" the jump across the bar line.
 *  - Anticipation chaining: a unit is played together with the first note of the next unit,
 *    so every unit ends by preparing the following one.
 *  - Overlapping chaining: units overlap by one bar (1–2, 2–3, 3–4 …), so no seam is left
 *    unpractised; every few units the chain grows forward with a cumulative run.
 *
 * Progress is written only from clean repetitions. Nothing becomes "stable" on the day it was
 * first learned: stability needs a clean repetition on a later day (consolidation).
 */

enum class ChainStepKind {
    /** Play the unit (one or two bars) on its own. */
    UNIT,
    /** Last note of bar [ChainStep.from] → first note of the next bar, slowly. */
    TWO_NOTES,
    /** The unit plus the first note of the next bar. */
    ANTICIPATE,
    /** Two bars across the boundary, overlapping with the previous link. */
    LINK,
    /** The chain so far, from the start of the range. */
    RUN,
}

/**
 * One step. Bars are 0-based. For [ChainStepKind.TWO_NOTES], [ChainStepKind.ANTICIPATE]
 * and [ChainStepKind.LINK], [boundary] is the transition index (between bar `boundary` and
 * `boundary + 1`).
 */
data class ChainStep(val kind: ChainStepKind, val from: Int, val to: Int, val boundary: Int? = null) {
    /** Clean repetitions needed before the step counts as done. */
    val cleanReps: Int
        get() = when (kind) {
            ChainStepKind.TWO_NOTES -> 5
            ChainStepKind.RUN -> 2
            else -> 3
        }

    val bars: IntRange get() = from..to
}

data class ChainPlan(val range: IntRange, val unit: Int, val steps: List<ChainStep>) {
    val isEmpty: Boolean get() = steps.isEmpty()
}

/** Which bars / transitions already held their current level before today (consolidated). */
data class Consolidation(val bars: Set<Int> = emptySet(), val transitions: Set<Int> = emptySet())

object ChainPlanner {
    /** Bars per unit: single bars for short or hard passages, pairs for longer ones. */
    fun suggestedUnit(range: IntRange): Int = if (range.count() > 8) 2 else 1

    /**
     * The plan for [range] (0-based bars). Steps for bars and seams that are already stable
     * are left out when [skipMastered] is true; the final run is always kept.
     */
    fun plan(
        progress: PieceProgress,
        range: IntRange,
        unit: Int = suggestedUnit(range),
        includeTwoNotes: Boolean = true,
        skipMastered: Boolean = true,
    ): ChainPlan {
        val total = progress.totalBars
        if (total == 0) return ChainPlan(IntRange.EMPTY, unit, emptyList())
        val a = range.first.coerceIn(0, total - 1)
        val b = range.last.coerceIn(a, total - 1)
        val u = unit.coerceIn(1, 2)
        val units = (a..b step u).map { start -> start..minOf(start + u - 1, b) }
        val steps = ArrayList<ChainStep>()
        fun barMastered(i: Int) = progress.bars[i] >= BarState.STABLE.level
        fun seamMastered(t: Int) = t < progress.totalTransitions && progress.transitions[t] >= TransitionState.STABLE.level

        units.forEachIndexed { k, un ->
            if (!skipMastered || un.any { !barMastered(it) }) steps += ChainStep(ChainStepKind.UNIT, un.first, un.last)
            val next = units.getOrNull(k + 1)
            if (next != null) {
                val seam = un.last
                if (!skipMastered || !seamMastered(seam)) {
                    if (includeTwoNotes) steps += ChainStep(ChainStepKind.TWO_NOTES, seam, seam + 1, seam)
                    steps += ChainStep(ChainStepKind.ANTICIPATE, un.first, un.last, seam)
                    steps += ChainStep(ChainStepKind.LINK, seam, seam + 1, seam)
                }
                // The chain grows forward: every second unit, run everything learned so far.
                val sofar = a..un.last
                val mastered = sofar.all(::barMastered) && (a until un.last).all(::seamMastered)
                if ((k + 1) % 2 == 0 && next.last < b && (!skipMastered || !mastered)) steps += ChainStep(ChainStepKind.RUN, a, un.last)
            }
        }
        if (b > a || steps.isEmpty()) steps += ChainStep(ChainStepKind.RUN, a, b)
        return ChainPlan(a..b, u, steps.distinct())
    }

    /**
     * What a completed step (all clean repetitions) writes into the piece. Only raises —
     * never lowers — and "stable" requires [consolidated] knowledge from an earlier day.
     */
    fun effect(step: ChainStep, progress: PieceProgress, consolidated: Consolidation): List<ProgressCommand> {
        val out = ArrayList<ProgressCommand>()
        fun raiseBars(bars: Collection<Int>, to: BarState) {
            val list = bars.filter { it in 0 until progress.totalBars && progress.bars[it] < to.level }
            if (list.isNotEmpty()) out += ProgressCommand.RaiseBarsTo(list, to)
        }
        fun raiseSeams(seams: Collection<Int>, to: TransitionState) {
            val list = seams.filter { it in 0 until progress.totalTransitions && progress.transitions[it] < to.level }
            if (list.isNotEmpty()) out += ProgressCommand.SetTransitions(list, to)
        }
        when (step.kind) {
            ChainStepKind.UNIT -> raiseBars(step.bars.toList(), BarState.LEARNED)
            ChainStepKind.TWO_NOTES -> step.boundary?.let { raiseSeams(listOf(it), TransitionState.PRACTICING) }
            ChainStepKind.ANTICIPATE -> {
                raiseBars(step.bars.toList(), BarState.LEARNED)
                step.boundary?.let { raiseSeams(listOf(it), TransitionState.PRACTICING) }
            }
            ChainStepKind.LINK -> step.boundary?.let { t ->
                val practicedBefore = t < progress.totalTransitions && progress.transitions[t] >= TransitionState.PRACTICING.level && t in consolidated.transitions
                raiseSeams(listOf(t), if (practicedBefore) TransitionState.STABLE else TransitionState.PRACTICING)
                raiseBars(listOf(t, t + 1), BarState.LEARNED)
            }
            ChainStepKind.RUN -> {
                val bars = step.bars.toList()
                val ready = bars.filter { progress.bars[it] >= BarState.LEARNED.level && it in consolidated.bars }
                raiseBars(bars, BarState.LEARNED)
                raiseBars(ready, BarState.STABLE)
                val seams = (step.from until step.to).filter {
                    it < progress.totalTransitions && progress.transitions[it] >= TransitionState.PRACTICING.level && it in consolidated.transitions
                }
                raiseSeams(seams, TransitionState.STABLE)
            }
        }
        return out
    }

    /**
     * Indices whose current level was already reached before [today] — the ones that may be
     * promoted to "stable" by a clean repetition today.
     */
    fun consolidation(progress: PieceProgress, events: List<ProgressEvent>, today: Long): Consolidation {
        val lastRaise = HashMap<Pair<ProgressTarget, Int>, Long>()
        for (e in events) {
            if (e.toLevel > e.fromLevel) {
                val k = e.target to e.index
                if ((lastRaise[k] ?: Long.MIN_VALUE) < e.epochDay) lastRaise[k] = e.epochDay
            }
        }
        val bars = (0 until progress.totalBars).filter { i ->
            progress.bars[i] > 0 && (lastRaise[ProgressTarget.BAR to i] ?: Long.MIN_VALUE) < today
        }.toSet()
        val seams = (0 until progress.totalTransitions).filter { t ->
            progress.transitions[t] > 0 && (lastRaise[ProgressTarget.TRANSITION to t] ?: Long.MIN_VALUE) < today
        }.toSet()
        return Consolidation(bars, seams)
    }
}
