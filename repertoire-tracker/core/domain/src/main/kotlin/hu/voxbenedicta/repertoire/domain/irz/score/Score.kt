package hu.voxbenedicta.repertoire.domain.irz.score

/** Ticks per quarter note used by the whole score model. */
const val PPQ = 480

/** One sounding note. [onset] counts from the start of its measure. */
data class ScoreNote(
    val measure: Int,
    val onset: Int,
    val duration: Int,
    val midi: Int,
    val part: Int = 0,
    val staff: Int = 1,
    val voice: Int = 1,
    /** Continues the previous note: not struck again. */
    val tied: Boolean = false,
    val grace: Boolean = false,
)

data class ScoreHarmony(val measure: Int, val onset: Int, val label: String)

data class ScoreMeasure(
    val index: Int,
    /** The printed number ("0" or "X1" for a pickup, for example). */
    val number: String,
    val ticks: Int,
    val beats: Int,
    val beatType: Int,
    /** Sharps (+) or flats (−). */
    val fifths: Int,
    /** Quarter notes per minute from the start of this measure, if the score gives one. */
    val tempo: Double? = null,
)

data class PartInfo(val name: String, val program: Int? = null)

/** The musical content of a MusicXML, MXL or MIDI file: enough to play, compare and question it. */
class Score(
    val title: String,
    val composer: String,
    val parts: List<PartInfo>,
    val measures: List<ScoreMeasure>,
    notes: List<ScoreNote>,
    val harmonies: List<ScoreHarmony> = emptyList(),
) {
    val notes: List<ScoreNote> = notes.sortedWith(compareBy({ it.measure }, { it.onset }, { it.part }, { it.staff }, { it.midi }))

    val size: Int get() = measures.size

    private val starts: IntArray = IntArray(measures.size + 1).also { a ->
        for (i in measures.indices) a[i + 1] = a[i] + measures[i].ticks
    }

    /** Absolute start tick of measure [index] (or the end of the score). */
    fun startTick(index: Int): Int = starts[index.coerceIn(0, measures.size)]

    fun absolute(n: ScoreNote): Int = startTick(n.measure) + n.onset

    private val byMeasure: Map<Int, List<ScoreNote>> by lazy { this.notes.groupBy { it.measure } }

    fun notesIn(measure: Int): List<ScoreNote> = byMeasure[measure].orEmpty()

    /** What the measure sounds like, independent of how it is written: used to tell bars apart. */
    fun fingerprint(measure: Int): String =
        notesIn(measure).filter { !it.grace }.map { Triple(it.onset, it.midi, it.tied) }.distinct()
            .sortedWith(compareBy({ it.first }, { it.second })).joinToString(";") { "${it.first}:${it.second}${if (it.third) "t" else ""}" }

    /** A single melodic line per part/staff/voice: the highest note of every onset, ties joined. */
    val lines: Map<LineId, List<ScoreNote>> by lazy {
        this.notes.filter { !it.grace && !it.tied }
            .groupBy { LineId(it.part, it.staff, it.voice) }
            .mapValues { (_, l) -> l.groupBy { it.measure to it.onset }.values.map { c -> c.maxBy { it.midi } }.sortedWith(compareBy({ it.measure }, { it.onset })) }
    }

    /** Tempo in force at every measure. */
    fun tempoAt(measure: Int, fallback: Double = DEFAULT_TEMPO): Double {
        for (i in measure.coerceIn(0, (size - 1).coerceAtLeast(0)) downTo 0) measures.getOrNull(i)?.tempo?.let { return it }
        return fallback
    }

    /** Start of every measure in milliseconds (size + 1 values), at [speed] × the written tempo. */
    fun timeline(from: Int = 0, to: Int = size - 1, speed: Double = 1.0, fallback: Double = DEFAULT_TEMPO): LongArray {
        if (size == 0 || to < from) return longArrayOf(0)
        val out = LongArray(to - from + 2)
        var ms = 0.0
        for (i in from..to) {
            out[i - from] = ms.toLong()
            ms += measures[i].ticks / PPQ.toDouble() * 60_000.0 / (tempoAt(i, fallback) * speed)
        }
        out[to - from + 1] = ms.toLong()
        return out
    }

    data class LineId(val part: Int, val staff: Int, val voice: Int)

    companion object {
        const val DEFAULT_TEMPO = 72.0
    }
}

class ScoreFormatException(message: String, cause: Throwable? = null) : Exception(message, cause)
