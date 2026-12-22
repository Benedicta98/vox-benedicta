package hu.voxbenedicta.repertoire.domain.irz.score

import hu.voxbenedicta.repertoire.domain.irz.Stage
import kotlin.math.abs
import kotlin.random.Random

/** What an ear question asks. Each one is made from the work's own notes. */
enum class EarKind { WHICH_BAR, WHICH_SECTION, WHICH_LEVEL, WHICH_CHORD, WHICH_INTERVAL }

/** One of a question's answers: a bar, a section / level id, a chord label or an interval. */
data class EarOption(val key: String, val number: Int = 0, val label: String = "")

data class EarQuestion(
    val kind: EarKind,
    /** Which of the given scores to play. */
    val scoreIndex: Int,
    val bars: IntRange,
    val options: List<EarOption>,
    val answer: Int,
    /** WHICH_INTERVAL: the two notes to play. */
    val notes: List<Int> = emptyList(),
)

data class EarSource(val id: Long, val label: String, val score: Score)
data class EarSection(val id: Long, val name: String, val bars: IntRange)

object EarTraining {
    const val QUESTIONS = 8
    /** Below this many answers a result says too little to become evidence. */
    const val MIN_FOR_EVIDENCE = 6

    /** Kinds that can really be asked with this material. */
    fun available(main: EarSource, levels: List<EarSource>, sections: List<EarSection>): Set<EarKind> {
        val out = LinkedHashSet<EarKind>()
        val sounding = main.score.measures.indices.map { main.score.fingerprint(it) }.filter { it.isNotEmpty() }
        if (sounding.distinct().size >= 4) out += EarKind.WHICH_BAR
        if (sections.count { s -> s.bars.any { main.score.notesIn(it).isNotEmpty() } } >= 2) out += EarKind.WHICH_SECTION
        if (levels.map { it.score.size }.let { l -> l.size >= 2 && l.distinct().size == 1 }) out += EarKind.WHICH_LEVEL
        if (main.score.harmonies.map { it.label }.distinct().size >= 3) out += EarKind.WHICH_CHORD
        if (intervals(main.score).map { abs(it.second - it.first) }.distinct().size >= 4) out += EarKind.WHICH_INTERVAL
        return out
    }

    /**
     * @param main the score the bar, chord and interval questions are taken from.
     * @param levels scores of the complexity levels (same number of bars) for WHICH_LEVEL.
     */
    fun questions(
        kinds: Set<EarKind>,
        main: EarSource,
        levels: List<EarSource>,
        sections: List<EarSection>,
        seed: Long,
        count: Int = QUESTIONS,
        range: IntRange? = null,
    ): List<EarQuestion> {
        val usable = available(main, levels, sections).filter { it in kinds }
        if (usable.isEmpty()) return emptyList()
        val rnd = Random(seed)
        val out = ArrayList<EarQuestion>()
        var guard = 0
        var turn = 0
        var tries = 0
        while (out.size < count && guard++ < count * 40) {
            // A kind this music cannot answer gives way to the next one.
            if (tries++ >= 6) { turn++; tries = 1 }
            val kind = usable[turn % usable.size]
            val q = when (kind) {
                EarKind.WHICH_BAR -> whichBar(main.score, rnd, range)
                EarKind.WHICH_SECTION -> whichSection(main.score, sections, rnd)
                EarKind.WHICH_LEVEL -> whichLevel(levels, rnd, range)
                EarKind.WHICH_CHORD -> whichChord(main.score, rnd, range)
                EarKind.WHICH_INTERVAL -> whichInterval(main.score, rnd, range)
            } ?: continue
            // The same question twice in a row teaches nothing.
            if (guard < count * 30 && out.any { it.kind == q.kind && it.bars == q.bars && it.scoreIndex == q.scoreIndex && it.notes == q.notes }) continue
            out += q
            turn++
            tries = 0
        }
        return out
    }

    private fun Score.sounding(range: IntRange?): List<Int> =
        measures.indices.filter { (range == null || it in range) && notesIn(it).any { n -> !n.tied } }

    private fun whichBar(s: Score, rnd: Random, range: IntRange?): EarQuestion? {
        val bars = s.sounding(range).ifEmpty { s.sounding(null) }
        val target = bars.randomOrNull(rnd) ?: return null
        val print = s.fingerprint(target)
        // Identical bars elsewhere would also be right answers.
        val others = s.sounding(null).filter { it != target && s.fingerprint(it) != print }.distinctBy { s.fingerprint(it) }
        if (others.size < 3) return null
        val near = others.sortedBy { abs(it - target) }.take(8).shuffled(rnd).take(2)
        val far = (others - near.toSet()).shuffled(rnd).take(3 - near.size)
        val options = (near + far + target).sorted()
        return EarQuestion(EarKind.WHICH_BAR, 0, target..target, options.map { EarOption("b$it", it) }, options.indexOf(target))
    }

    private fun whichSection(s: Score, sections: List<EarSection>, rnd: Random): EarQuestion? {
        val usable = sections.filter { sec -> sec.bars.any { s.notesIn(it).isNotEmpty() } }
        val target = usable.randomOrNull(rnd) ?: return null
        val starts = target.bars.filter { b -> s.notesIn(b).isNotEmpty() && usable.none { it.id != target.id && b in it.bars } }
        val b = starts.randomOrNull(rnd) ?: return null
        val print = s.fingerprint(b)
        if (usable.any { o -> o.id != target.id && o.bars.any { s.fingerprint(it) == print } }) return null
        val options = ((usable - target).shuffled(rnd).take(3) + target).sortedBy { it.bars.first }
        val end = minOf(b + 1, target.bars.last, s.size - 1)
        return EarQuestion(EarKind.WHICH_SECTION, 0, b..end, options.map { EarOption("s${it.id}", 0, it.name) }, options.indexOf(target))
    }

    private fun whichLevel(levels: List<EarSource>, rnd: Random, range: IntRange?): EarQuestion? {
        val i = levels.indices.random(rnd)
        val bars = levels[i].score.sounding(range).ifEmpty { levels[i].score.sounding(null) }
        val b = bars.randomOrNull(rnd) ?: return null
        val end = minOf(b + 1, levels[i].score.size - 1)
        fun print(k: Int) = (b..end).joinToString("|") { levels[k].score.fingerprint(it) }
        if (levels.indices.any { it != i && print(it) == print(i) }) return null
        val picked = ((levels.indices - i).shuffled(rnd).take(3) + i).sorted()
        return EarQuestion(EarKind.WHICH_LEVEL, i, b..end, picked.map { EarOption("l${levels[it].id}", 0, levels[it].label) }, picked.indexOf(i))
    }

    private fun whichChord(s: Score, rnd: Random, range: IntRange?): EarQuestion? {
        // Bars with a single symbol: what sounds is what is asked.
        val single = s.harmonies.groupBy { it.measure }.filter { it.value.size == 1 && s.notesIn(it.key).isNotEmpty() }.map { it.value.first() }
        val pool = single.filter { range == null || it.measure in range }.ifEmpty { single }
        val target = pool.randomOrNull(rnd) ?: return null
        val others = (s.harmonies.map { it.label }.distinct() - target.label).shuffled(rnd).take(3)
        if (others.size < 2) return null
        val options = (others + target.label).shuffled(rnd)
        return EarQuestion(EarKind.WHICH_CHORD, 0, target.measure..target.measure, options.map { EarOption("c$it", 0, it) }, options.indexOf(target.label))
    }

    /** Neighbouring melody notes up to an octave apart: (from, to) with the bar as third. */
    private fun intervals(s: Score): List<Triple<Int, Int, Int>> =
        s.lines.values.flatMap { l -> l.zipWithNext { a, b -> Triple(a.midi, b.midi, a.measure) } }.filter { abs(it.second - it.first) in 1..12 }

    private fun whichInterval(s: Score, rnd: Random, range: IntRange?): EarQuestion? {
        val all = intervals(s)
        val pool = all.filter { range == null || it.third in range }.ifEmpty { all }
        // Every size gets a fair chance, not only the seconds that fill any melody.
        val size = pool.map { abs(it.second - it.first) }.distinct().randomOrNull(rnd) ?: return null
        val target = pool.filter { abs(it.second - it.first) == size }.random(rnd)
        val others = (1..12).filter { it != size }.sortedBy { abs(it - size) }.take(5).shuffled(rnd).take(3)
        val options = (others + size).sorted()
        return EarQuestion(
            EarKind.WHICH_INTERVAL, 0, target.third..target.third, options.map { EarOption("i$it", it) }, options.indexOf(size),
            listOf(target.first, target.second),
        )
    }

    /** What a measured result says, in the same four stages as everything else. */
    fun stageFor(correct: Int, total: Int): Stage? {
        if (total < MIN_FOR_EVIDENCE) return null
        val r = correct.toDouble() / total
        return when {
            r >= 0.87 -> Stage.DEEPENED
            r >= 0.7 -> Stage.RELIABLE
            r >= 0.45 -> Stage.FORMING
            else -> Stage.AWAKENING
        }
    }

    /** Two notes as a tiny score, for the interval question. */
    fun intervalScore(notes: List<Int>): Score = Score(
        "", "", listOf(PartInfo("")),
        listOf(ScoreMeasure(0, "1", PPQ * 4, 4, 4, 0, 72.0)),
        notes.mapIndexed { i, n -> ScoreNote(0, i * PPQ, if (i == notes.lastIndex) PPQ * 2 else PPQ, n) },
    )
}
