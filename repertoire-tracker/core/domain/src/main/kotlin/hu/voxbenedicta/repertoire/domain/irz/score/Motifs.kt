package hu.voxbenedicta.repertoire.domain.irz.score

import kotlin.math.abs

/** A short melodic idea, independent of its key: steps between notes and the rhythm. */
data class Motif(val intervals: List<Int>, val durations: List<Int>) {
    val size: Int get() = durations.size
}

/** Where a motif was found. [transposition] in semitones, relative to where it was taken from. */
data class MotifHit(val bar: Int, val endBar: Int, val line: Score.LineId, val transposition: Int, val exact: Boolean, val startMidi: Int)

/** A stretch that looks like a sequence: the same figure repeated on other steps. */
data class SequenceHint(val startBar: Int, val endBar: Int, val unitBars: Int, val steps: List<Int>, val line: Score.LineId)

/**
 * Finds melodic ideas in the notes themselves. The result is an observation offered to the
 * musician ("this may be a sequence"), who decides whether it becomes knowledge.
 */
object MotifFinder {
    const val MIN_NOTES = 4

    /** The opening melody of [bars]: from the line that carries the most notes there (top voice wins a tie). */
    fun extract(score: Score, bars: IntRange, line: Score.LineId? = null, maxNotes: Int = 16): Pair<Motif, Score.LineId>? {
        val candidates = if (line != null) mapOf(line to score.lines[line].orEmpty()) else score.lines
        val best = candidates.mapValues { (_, l) -> l.filter { it.measure in bars } }
            .filter { it.value.size >= MIN_NOTES }
            .maxWithOrNull(compareBy({ it.value.size.coerceAtMost(maxNotes) }, { it.value.sumOf { n -> n.midi } / it.value.size })) ?: return null
        val notes = best.value.take(maxNotes)
        return Motif(notes.zipWithNext { a, b -> b.midi - a.midi }, onsets(score, notes)) to best.key
    }

    private fun onsets(score: Score, notes: List<ScoreNote>): List<Int> =
        notes.zipWithNext { a, b -> score.absolute(b) - score.absolute(a) } + notes.last().duration

    /**
     * Every occurrence of [motif]. The rhythm must match (also in augmentation or diminution);
     * from six notes on, one interval in five may differ by up to two semitones, as a tonal answer does.
     */
    fun find(motif: Motif, score: Score, limit: Int = 200): List<MotifHit> {
        val n = motif.size
        if (n < MIN_NOTES) return emptyList()
        val allowed = if (n >= 6) (n - 1) / 5 + 1 else 0
        val hits = ArrayList<MotifHit>()
        for ((id, l) in score.lines) {
            if (l.size < n) continue
            for (i in 0..l.size - n) {
                var wrong = 0
                var ok = true
                var ratio = 0.0
                for (k in 0 until n - 1) {
                    val d = l[i + k + 1].midi - l[i + k].midi
                    val want = motif.intervals[k]
                    if (d != want) {
                        if (abs(d - want) > 2 || ++wrong > allowed) { ok = false; break }
                    }
                    val gap = (score.absolute(l[i + k + 1]) - score.absolute(l[i + k])).toDouble()
                    val r = gap / motif.durations[k].coerceAtLeast(1)
                    if (k == 0) {
                        ratio = r
                        if (RATIOS.none { abs(it - r) < 0.02 }) { ok = false; break }
                    } else if (abs(r - ratio) > 0.05 * ratio) { ok = false; break }
                }
                if (ok) {
                    hits += MotifHit(l[i].measure, l[i + n - 1].measure, id, 0, wrong == 0, l[i].midi)
                    if (hits.size >= limit) return finish(hits)
                }
            }
        }
        return finish(hits)
    }

    private fun finish(hits: List<MotifHit>): List<MotifHit> {
        val sorted = hits.sortedWith(compareBy({ it.bar }, { it.line.part }, { it.line.staff }, { it.line.voice }))
        val first = sorted.firstOrNull() ?: return emptyList()
        return sorted.map { it.copy(transposition = it.startMidi - first.startMidi) }
    }

    /** Sequences: a figure of one or two bars that returns at once on another step, at least twice. */
    fun sequences(score: Score, minRepeats: Int = 2): List<SequenceHint> {
        val out = ArrayList<SequenceHint>()
        for ((id, l) in score.lines) {
            val bars = l.groupBy { it.measure }
            for (unit in 1..2) {
                var start = 0
                while (start + unit * 2 <= score.size) {
                    val steps = ArrayList<Int>()
                    var at = start
                    while (at + unit * 2 <= score.size) {
                        val step = shift(bars, at, at + unit, unit) ?: break
                        if (step == 0) break
                        if (steps.isNotEmpty() && ((step > 0) != (steps[0] > 0) || abs(step - steps[0]) > 3)) break
                        steps += step
                        at += unit
                    }
                    if (steps.size >= minRepeats) {
                        out += SequenceHint(start, start + unit * (steps.size + 1) - 1, unit, steps, id)
                        start += unit * steps.size
                    } else start++
                }
            }
        }
        // One hint per place: the longest one that covers it.
        val kept = ArrayList<SequenceHint>()
        for (h in out.sortedWith(compareByDescending<SequenceHint> { it.endBar - it.startBar }.thenBy { it.unitBars })) {
            if (kept.none { it.startBar <= h.endBar && h.startBar <= it.endBar }) kept += h
        }
        return kept.sortedBy { it.startBar }
    }

    /** Semitones from the figure at [a] to the one at [b]; null when they are not the same figure. */
    private fun shift(bars: Map<Int, List<ScoreNote>>, a: Int, b: Int, unit: Int): Int? {
        val x = (0 until unit).flatMap { k -> bars[a + k].orEmpty().map { Triple(k, it.onset, it.midi) } }
        val y = (0 until unit).flatMap { k -> bars[b + k].orEmpty().map { Triple(k, it.onset, it.midi) } }
        if (x.size < MIN_NOTES || x.size != y.size) return null
        if (x.map { it.third }.distinct().size < 3) return null
        val first = y[0].third - x[0].third
        for (i in x.indices) {
            if (x[i].first != y[i].first || x[i].second != y[i].second) return null
            // Diatonic sequences change whole and half steps.
            if (abs((y[i].third - x[i].third) - first) > 2) return null
            if (i > 0 && (x[i].third - x[i - 1].third).compareTo(0) != (y[i].third - y[i - 1].third).compareTo(0)) return null
        }
        return first
    }

    private val RATIOS = listOf(0.5, 1.0, 2.0)
}
