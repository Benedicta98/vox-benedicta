package hu.voxbenedicta.irz.path

import hu.voxbenedicta.repertoire.domain.irz.score.PPQ
import hu.voxbenedicta.repertoire.domain.irz.score.Score
import kotlinx.serialization.Serializable
import kotlin.math.abs
import kotlin.math.ln
import kotlin.math.roundToInt

/** What makes a score demanding, measured from its notes. Every part is 0–1. */
@Serializable
data class Traits(
    /** Notes struck per second at the written tempo. */
    val speed: Double,
    /** How many independent voices sound together. */
    val voices: Double,
    /** Leaps and wide chords. */
    val reach: Double,
    /** Notes outside the key, and the key itself. */
    val chroma: Double,
    /** Variety of note values against each other. */
    val rhythm: Double,
    val ornaments: Double,
    val bars: Int,
    val voiceCount: Int,
) {
    /** 1–10, the same scale teachers use when they set the difficulty by hand. */
    val complexity: Double
        get() {
            val length = (ln(bars.coerceAtLeast(4) / 8.0) / ln(40.0)).coerceIn(0.0, 1.0)
            val sum = speed * 2.6 + voices * 2.4 + reach * 1.3 + chroma * 1.2 + rhythm * 1.1 + ornaments * 0.4 + length * 1.0
            return (1 + sum * 0.9).coerceIn(1.0, 10.0)
        }

    companion object {
        fun of(s: Score): Traits? {
            val notes = s.notes.filter { !it.grace && !it.tied }
            if (notes.size < 8) return null
            val seconds = s.timeline().last() / 1000.0
            val onsets = notes.groupBy { s.absolute(it) }.toSortedMap()
            val struck = onsets.size / seconds.coerceAtLeast(1.0)
            val lines = s.lines.values.filter { it.size >= maxOf(4, notes.size / 40) }
            val voiceCount = lines.size.coerceAtLeast(1)
            // Voices that move at different moments are independent; chords moving together are not.
            val independent = if (voiceCount < 2) 0.0 else {
                val sets = lines.map { l -> l.map { s.absolute(it) }.toSet() }
                val pairs = sets.indices.flatMap { i -> (i + 1 until sets.size).map { j -> 1.0 - sets[i].intersect(sets[j]).size.toDouble() / minOf(sets[i].size, sets[j].size) } }
                pairs.average()
            }
            val leaps = lines.flatMap { l -> l.zipWithNext { a, b -> abs(a.midi - b.midi) } }
            val wide = onsets.values.count { c -> c.maxOf { it.midi } - c.minOf { it.midi } > 24 }.toDouble() / onsets.size
            val major = setOf(0, 2, 4, 5, 7, 9, 11)
            val outside = notes.count { n -> val f = s.measures[n.measure].fifths; Math.floorMod(n.midi - f * 7, 12) !in major }.toDouble() / notes.size
            val key = s.measures.map { abs(it.fifths) }.average()
            val kinds = notes.map { it.duration }.groupingBy { it }.eachCount().values.map { it.toDouble() / notes.size }
            val entropy = -kinds.sumOf { it * ln(it) }
            val offbeat = notes.count { it.onset % (PPQ / 4) != 0 }.toDouble() / notes.size
            return Traits(
                speed = (struck / 9.0).coerceIn(0.0, 1.0),
                voices = ((voiceCount - 1) / 3.0 * (0.45 + 0.55 * independent)).coerceIn(0.0, 1.0),
                reach = (leaps.count { it > 7 }.toDouble() / leaps.size.coerceAtLeast(1) * 2.2 + wide * 0.4).coerceIn(0.0, 1.0),
                chroma = (outside * 3.0 + key / 14.0).coerceIn(0.0, 1.0),
                rhythm = (entropy / 2.4 + offbeat).coerceIn(0.0, 1.0),
                ornaments = (s.notes.count { it.grace }.toDouble() / s.size.coerceAtLeast(1) / 1.5).coerceIn(0.0, 1.0),
                bars = s.size, voiceCount = voiceCount,
            )
        }
    }
}

/** What a level between nothing and the original can be. The client names them in the learner's language. */
enum class LevelKind {
    /** Outer voices only: the tune over its bass. */
    TUNE_AND_BASS,
    /** The chords behind the music, one or two to a bar. */
    HARMONY,
    /** Four-part skeleton with good voice leading. */
    FOUR_PARTS,
    /** Every voice alone and in pairs. */
    VOICE_PAIRS,
    /** Hands or manuals and pedal apart. */
    HANDS_APART,
    /** The real rhythm on simplified notes. */
    RHYTHM_FRAME,
    /** All voices without the ornaments and fast figures. */
    PLAIN,
    /** The full text, thinned where it is densest. */
    THINNED,
    /** The full text, slowly. */
    SLOW_FULL,
}

@Serializable data class LevelAdvice(val kind: String, val reason: String)

@Serializable
data class Advice(
    /** 1–10; [measured] tells whether it comes from the score itself or from a person's estimate. */
    val complexity: Double, val measured: Boolean,
    /** Neither a score nor an estimate exists: the numbers are only a starting point. */
    val guessed: Boolean,
    val standing: Double,
    /** From the plainest to the richest; empty means: start with the original. */
    val levels: List<LevelAdvice>,
    /** A comfortable stretch for one sitting. */
    val bars: Int,
    /** EASIER, KEEP or FURTHER, from how the last practices felt; null when nobody said. */
    val adjust: String?,
    val reasons: List<String>,
    val traits: Traits? = null,
)

data class AdviceInput(
    val totalBars: Int,
    val traits: Traits? = null,
    /** Set by hand, 1–10. */
    val difficulty: Int? = null,
    /** PLAY, COMPOSE, IMPROVISE, LISTEN; 1–10. */
    val standing: List<Int>,
    val weeklyMinutes: Int,
    /** How the last practices of this work felt, newest first, 1 hard – 4 by itself. */
    val feels: List<Int> = emptyList(),
    /** What the teacher last said about the technique of this work, 1–4. */
    val teacherStage: Int? = null,
    /** Perspectives the learner has goals in. */
    val goalPerspectives: Set<String> = emptySet(),
    /** Days until a dated goal with this work. */
    val dueInDays: Int? = null,
    val existingLevels: Int = 0,
)

/**
 * How many steps lead to a work, and which. There is no fixed ladder: the same piece may need six
 * levels for one person and none for another. Everything here is a proposal with its reasons.
 */
object PathAdvisor {
    fun advise(i: AdviceInput): Advice {
        val reasons = ArrayList<String>()
        val measured = i.traits != null && i.difficulty == null
        val complexity = i.difficulty?.toDouble() ?: i.traits?.complexity ?: 5.0
        if (measured) reasons += "FROM_SCORE" else if (i.difficulty != null) reasons += "FROM_PERSON"

        var standing = i.standing[0].toDouble()
        val feel = i.feels.take(6).takeIf { it.size >= 3 }?.average()
        if (feel != null) standing += ((feel - 2.5) * 0.6)
        i.teacherStage?.let { standing += (it - 2) * 0.5; reasons += "TEACHER_HEARD" }
        val gap = complexity - standing

        var n = when {
            gap <= 0.5 -> 0.0
            else -> 0.6 + gap * 0.8
        }
        if (n > 0 && i.totalBars > 100) n += 0.7
        // Every level costs time: with little of it, fewer and clearer steps.
        if (n > 1 && i.weeklyMinutes in 1..80) { n -= 1.0; reasons += "LITTLE_TIME" }
        if (n > 1 && i.dueInDays != null && i.dueInDays in 0..35) { n -= 1.0; reasons += "NEAR_GOAL" }
        // Whoever wants to write, improvise or listen needs the harmony even when the hands do not.
        val wantsHarmony = i.goalPerspectives.any { it != "PLAY" }
        val count = n.roundToInt().coerceIn(0, 7)
        if (gap <= 0.5) reasons += "WITHIN_REACH"
        val kinds = pick(i, count, wantsHarmony)
        if (wantsHarmony && kinds.any { it.kind == LevelKind.HARMONY.name }) reasons += "GOAL_BEYOND_PLAYING"

        val base = when { gap <= 0.5 -> 16; gap <= 2 -> 8; gap <= 4 -> 4; else -> 2 }
        val time = when { i.weeklyMinutes >= 300 -> 1.5; i.weeklyMinutes <= 80 -> 0.6; else -> 1.0 }
        val adjust = feel?.let { when { it <= 1.7 -> "EASIER"; it >= 3.5 -> "FURTHER"; else -> "KEEP" } }
        return Advice(
            complexity = (complexity * 10).roundToInt() / 10.0, measured = measured, guessed = i.traits == null && i.difficulty == null,
            standing = (standing * 10).roundToInt() / 10.0, levels = kinds,
            bars = (base * time * when (adjust) { "EASIER" -> 0.5; "FURTHER" -> 1.5; else -> 1.0 }).roundToInt().coerceIn(1, 32).coerceAtMost(i.totalBars),
            adjust = adjust, reasons = reasons, traits = i.traits,
        )
    }

    /** The most useful steps for this music, then put in order from plain to rich. */
    private fun pick(i: AdviceInput, count: Int, harmony: Boolean): List<LevelAdvice> {
        val t = i.traits
        val wish = ArrayList<Pair<LevelKind, String>>()
        val many = t != null && t.voiceCount >= 3 && t.voices >= 0.45
        if (harmony) wish += LevelKind.HARMONY to "FOR_CREATING"
        wish += LevelKind.TUNE_AND_BASS to "OUTLINE"
        if (many) wish += LevelKind.VOICE_PAIRS to "MANY_VOICES" else wish += LevelKind.HANDS_APART to "COORDINATION"
        if (t != null && t.ornaments + t.speed * 0.5 > 0.4) wish += LevelKind.PLAIN to "FAST_FIGURES"
        if (!harmony) wish += LevelKind.HARMONY to "UNDERSTAND"
        if (t != null && t.speed > 0.45) wish += LevelKind.SLOW_FULL to "FAST"
        if (t != null && t.rhythm > 0.55) wish += LevelKind.RHYTHM_FRAME to "RHYTHM"
        wish += LevelKind.THINNED to "BRIDGE"
        wish += LevelKind.FOUR_PARTS to "VOICE_LEADING"
        wish += LevelKind.SLOW_FULL to "BRIDGE"
        wish += LevelKind.PLAIN to "BRIDGE"
        val chosen = wish.distinctBy { it.first }.take(if (harmony) maxOf(count, 1) else count)
        return chosen.sortedBy { ORDER.indexOf(it.first) }.map { LevelAdvice(it.first.name, it.second) }
    }

    private val ORDER = listOf(
        LevelKind.TUNE_AND_BASS, LevelKind.HARMONY, LevelKind.FOUR_PARTS, LevelKind.RHYTHM_FRAME, LevelKind.HANDS_APART, LevelKind.VOICE_PAIRS,
        LevelKind.PLAIN, LevelKind.THINNED, LevelKind.SLOW_FULL,
    )
}
