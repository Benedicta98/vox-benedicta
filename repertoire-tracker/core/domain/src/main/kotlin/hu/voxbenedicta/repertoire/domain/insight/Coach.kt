package hu.voxbenedicta.repertoire.domain.insight

import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.domain.model.PracticeSession
import hu.voxbenedicta.repertoire.domain.model.ProgressEvent
import hu.voxbenedicta.repertoire.domain.model.ProgressTarget
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import hu.voxbenedicta.repertoire.domain.stats.DailyActivity
import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.TemporalAdjusters

/*
 * The practice assistant: explainable observations from the musician's own records.
 * Every insight carries the evidence it was drawn from ([Insight.evidence]); thresholds are
 * named constants below. With too little data an observation is simply not made.
 */

enum class InsightKind {
    /** Practised for a while, but no new learned bar or stable bridge recently. */
    STALLED,
    /** Bars that slipped back more than once. */
    FRAGILE_BARS,
    /** Bridges that stay "practising" for long, or slipped back from stable. */
    HARD_TRANSITIONS,
    /** The next concrete target in a piece being learned. */
    NEXT_TARGET,
    /** A learned piece that has not been played for a while. */
    MAINTENANCE,
    /** The learning pace of the last weeks is clearly higher than before. */
    PACE_UP,
}

/** Evidence keys used in [Insight.evidence]. */
object Evidence {
    const val MINUTES = "minutes"
    const val SESSIONS = "sessions"
    const val DAYS = "days"
    const val COUNT = "count"
    const val PERCENT = "percent"
    const val BARS_RECENT = "barsRecent"
    const val BARS_BEFORE = "barsBefore"
}

data class Insight(
    val kind: InsightKind,
    /** Higher = shown earlier. */
    val priority: Int,
    val pieceId: Long? = null,
    /** 0-based bars this insight is about (also the suggested practice range). */
    val bars: List<Int> = emptyList(),
    /** Transition indices (between bar i and i + 1). */
    val transitions: List<Int> = emptyList(),
    val evidence: Map<String, Long> = emptyMap(),
    val returnPoint: ReturnPoint? = null,
) {
    /** A practice range covering the insight (0-based, inclusive), if it has one. */
    val range: IntRange?
        get() {
            val all = bars + transitions.flatMap { listOf(it, it + 1) }
            return if (all.isEmpty()) returnPoint?.suggested else all.min()..all.max()
        }
}

data class WeekPoint(val weekStart: LocalDate, val practiceSeconds: Long, val barsLearned: Int, val bridgesStable: Int)

data class Habits(
    val preferredWeekday: DayOfWeek,
    val timeOfDay: TimeOfDay,
    val medianSessionMinutes: Int,
    val sessionsPerWeek: Float,
    /** The time of day with the most learned bars per practised hour, when it clearly differs. */
    val mostProductive: TimeOfDay?,
    val sessionCount: Int,
)

data class CoachReport(
    val insights: List<Insight>,
    /** The last [PracticeCoach.WEEKS] weeks, oldest first. */
    val weeks: List<WeekPoint>,
    val habits: Habits?,
)

object PracticeCoach {
    const val WINDOW_DAYS = 14
    const val STALL_MIN_MINUTES = 20
    const val STALL_MIN_SESSIONS = 2
    const val FRAGILE_MIN_DROPS = 2
    const val FRAGILE_WINDOW_DAYS = 60
    const val HARD_PRACTICING_DAYS = 10
    const val MAINTENANCE_DAYS = 21
    const val MAINTENANCE_SHOWN = 2
    const val HABIT_MIN_SESSIONS = 6
    const val WEEKS = 12

    fun analyze(
        pieces: List<Piece>,
        events: List<ProgressEvent>,
        sessions: List<PracticeSession>,
        activity: List<DailyActivity>,
        today: LocalDate,
        zone: ZoneId,
    ): CoachReport {
        val t = today.toEpochDay()
        val active = pieces.filter { !it.archived && it.totalBars > 0 }
        val byPiece = events.groupBy { it.pieceId }
        val out = ArrayList<Insight>()

        // ---- stalled pieces ----
        for (p in active) {
            if (p.stats.learned == p.totalBars) continue
            val recent = sessions.filter { it.epochDay > t - WINDOW_DAYS }
            val sec = recent.sumOf { s -> s.pieces.filter { it.pieceId == p.id }.sumOf { it.seconds } }
            val count = recent.count { s -> s.pieces.any { it.pieceId == p.id && it.seconds >= 60 } }
            if (sec < STALL_MIN_MINUTES * 60 || count < STALL_MIN_SESSIONS) continue
            val own = byPiece[p.id].orEmpty()
            val gains = own.filter {
                (it.target == ProgressTarget.BAR && it.firstReached(BarState.LEARNED.level)) ||
                    (it.target == ProgressTarget.TRANSITION && it.firstReached(TransitionState.STABLE.level))
            }
            if (gains.any { it.epochDay > t - WINDOW_DAYS }) continue
            val lastGain = gains.maxOfOrNull { it.epochDay } ?: p.startEpochDay
            val rp = ReturnPoints.of(p, own)
            out += Insight(
                InsightKind.STALLED, 90, p.id, bars = rp?.suggested?.toList().orEmpty(),
                evidence = mapOf(Evidence.MINUTES to sec / 60, Evidence.SESSIONS to count.toLong(), Evidence.DAYS to (t - lastGain)),
                returnPoint = rp,
            )
        }

        // ---- fragile bars & hard transitions ----
        for (p in active) {
            val own = byPiece[p.id].orEmpty()
            val drops = own.filter { it.toLevel < it.fromLevel && it.epochDay > t - FRAGILE_WINDOW_DAYS }
            val barDrops = drops.filter { it.target == ProgressTarget.BAR }.groupingBy { it.index }.eachCount()
                .filter { it.value >= FRAGILE_MIN_DROPS && it.key < p.totalBars }
            if (barDrops.isNotEmpty()) {
                val top = barDrops.entries.sortedByDescending { it.value }.take(6)
                out += Insight(
                    InsightKind.FRAGILE_BARS, 80, p.id, bars = top.map { it.key }.sorted(),
                    evidence = mapOf(Evidence.COUNT to top.sumOf { it.value }.toLong()),
                )
            }
            val seams = p.progress.transitions
            val firstPractising = own.filter { it.target == ProgressTarget.TRANSITION && it.firstReached(TransitionState.PRACTICING.level) }
                .groupBy { it.index }.mapValues { e -> e.value.minOf { it.epochDay } }
            val longPractising = (0 until p.progress.totalTransitions).filter { i ->
                seams[i] == TransitionState.PRACTICING.level && (firstPractising[i]?.let { t - it >= HARD_PRACTICING_DAYS } == true)
            }
            val slipped = drops.filter { it.target == ProgressTarget.TRANSITION && it.fromLevel >= TransitionState.STABLE.level }.map { it.index }
            val hard = (longPractising + slipped).distinct().filter { it < p.progress.totalTransitions }
            if (hard.isNotEmpty()) {
                val oldest = hard.mapNotNull { firstPractising[it] }.minOrNull()
                out += Insight(
                    InsightKind.HARD_TRANSITIONS, 75, p.id, transitions = hard.sorted().take(6),
                    evidence = mapOf(Evidence.COUNT to hard.size.toLong(), Evidence.DAYS to (oldest?.let { t - it } ?: 0L)),
                )
            }
        }

        // ---- maintenance of learned pieces (only the two most overdue, below learning advice) ----
        val maintenance = ArrayList<Insight>()
        for (p in active) {
            val learned = p.stats.learned == p.totalBars || p.category == PieceCategory.MAINTAINED || p.category == PieceCategory.CONCERT_READY
            if (!learned) continue
            val lastDay = p.lastPracticedAt?.let { Instant.ofEpochMilli(it).atZone(zone).toLocalDate().toEpochDay() }
                ?: byPiece[p.id]?.maxOfOrNull { it.epochDay } ?: continue
            val idle = t - lastDay
            if (idle < MAINTENANCE_DAYS) continue
            val rp = ReturnPoints.of(p, byPiece[p.id].orEmpty())
            maintenance += Insight(
                InsightKind.MAINTENANCE, (50 + idle / 10).toInt().coerceAtMost(68), p.id, bars = rp?.suggested?.toList().orEmpty(),
                evidence = mapOf(Evidence.DAYS to idle), returnPoint = rp,
            )
        }
        out += maintenance.sortedByDescending { it.evidence[Evidence.DAYS] }.take(MAINTENANCE_SHOWN)

        // ---- next targets for the most recently practised pieces being learned ----
        active.filter { it.stats.learned < it.totalBars && it.lastPracticedAt != null }
            .sortedByDescending { it.lastPracticedAt }.take(2).forEachIndexed { i, p ->
                if (out.any { it.pieceId == p.id && it.kind == InsightKind.STALLED }) return@forEachIndexed
                val rp = ReturnPoints.of(p, byPiece[p.id].orEmpty()) ?: return@forEachIndexed
                out += Insight(InsightKind.NEXT_TARGET, 70 - i * 5, p.id, bars = rp.suggested.toList(), returnPoint = rp)
            }

        val weeks = weeks(activity, today)
        // ---- pace: last 4 weeks vs the 4 before, only with real data on both sides ----
        val recent = weeks.takeLast(4).sumOf { it.barsLearned }
        val before = weeks.dropLast(4).takeLast(4).sumOf { it.barsLearned }
        if (before >= 8 && recent >= before * 1.25) {
            out += Insight(
                InsightKind.PACE_UP, 60,
                evidence = mapOf(Evidence.BARS_RECENT to recent.toLong(), Evidence.BARS_BEFORE to before.toLong(), Evidence.PERCENT to ((recent - before) * 100L / before)),
            )
        }
        return CoachReport(out.sortedByDescending { it.priority }, weeks, habits(sessions, activity, zone))
    }

    fun weeks(activity: List<DailyActivity>, today: LocalDate): List<WeekPoint> {
        val monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
        val days = activity.byDay()
        return (WEEKS - 1 downTo 0).map { k ->
            val start = monday.minusWeeks(k.toLong())
            val list = (0L until 7L).mapNotNull { days[start.toEpochDay() + it] }
            WeekPoint(start, list.sumOf { it.practiceSeconds }, list.sumOf { it.newLearned }, list.sumOf { it.newStableTransitions })
        }
    }

    fun habits(sessions: List<PracticeSession>, activity: List<DailyActivity>, zone: ZoneId): Habits? {
        val real = sessions.filter { it.totalSeconds >= 120 }
        if (real.size < HABIT_MIN_SESSIONS) return null
        val weekday = real.groupBy { LocalDate.ofEpochDay(it.epochDay).dayOfWeek }.maxByOrNull { it.value.size }!!.key
        val tod = real.groupBy { TimeOfDay.of(Instant.ofEpochMilli(it.startedAt).atZone(zone).hour) }
        val preferred = tod.maxByOrNull { it.value.size }!!.key
        val minutes = real.map { it.totalSeconds / 60 }.sorted()
        val median = minutes[minutes.size / 2].toInt()
        val spanDays = (real.maxOf { it.epochDay } - real.minOf { it.epochDay } + 1).coerceAtLeast(7)
        // Learned bars per practised hour, by time of day (only days with a single time slot count).
        val learnedByDay = activity.byDay().mapValues { it.value.newLearned }
        val rate = tod.mapValues { (_, list) ->
            val secs = list.sumOf { it.totalSeconds }
            val bars = list.map { it.epochDay }.distinct().filter { d -> real.filter { it.epochDay == d }.map { TimeOfDay.of(Instant.ofEpochMilli(it.startedAt).atZone(zone).hour) }.distinct().size == 1 }
                .sumOf { learnedByDay[it] ?: 0 }
            if (secs < 3600) null else bars * 3600.0 / secs
        }.filterValues { it != null }.mapValues { it.value!! }
        val best = rate.maxByOrNull { it.value }
        val second = rate.filterKeys { it != best?.key }.maxOfOrNull { it.value }
        val productive = if (best != null && second != null && best.value >= second * 1.3 && best.value > 0) best.key else null
        return Habits(weekday, preferred, median, real.size * 7f / spanDays, productive, real.size)
    }
}
