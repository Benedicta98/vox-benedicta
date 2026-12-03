package hu.voxbenedicta.repertoire.domain.insight

import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.Piece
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
 * Long-term progress views built strictly from what the musician recorded: goals, personal
 * records, monthly / yearly summaries and return points. No value is invented; when there is
 * not enough data a view says so (null / empty) instead of guessing.
 */

/** A day counts as a practice day from one minute of practice or any recorded progress. */
internal fun DailyActivity.isPracticeDay(): Boolean =
    practiceSeconds >= 60 || newStarted + newLearned + newStable + newPerformance + newStableTransitions > 0

internal fun List<DailyActivity>.byDay(): Map<Long, DailyActivity> =
    groupBy { it.epochDay }.mapValues { (day, list) -> list.fold(DailyActivity(day, 0)) { a, b -> a + b } }

/** The day a piece became fully learned (every bar ≥ learned), or null. */
fun completionDay(piece: Piece, events: List<ProgressEvent>): Long? {
    if (piece.totalBars == 0 || piece.stats.learned < piece.totalBars) return null
    return events.filter { it.pieceId == piece.id && it.target == ProgressTarget.BAR && it.firstReached(BarState.LEARNED.level) }
        .maxOfOrNull { it.epochDay } ?: piece.completedAt?.let { it / 86_400_000L }
}

enum class TimeOfDay { MORNING, AFTERNOON, EVENING, NIGHT;
    companion object {
        fun of(hour: Int): TimeOfDay = when (hour) {
            in 5..11 -> MORNING
            in 12..17 -> AFTERNOON
            in 18..22 -> EVENING
            else -> NIGHT
        }
    }
}

// ─────────────────────────────── Goals ───────────────────────────────

/**
 * Gentle daily / weekly goals. Nothing is lost when a goal is missed: the counters only ever
 * grow ([weeksMet], [daysMet]), and an unmet goal is simply not shown as met.
 */
data class GoalStatus(
    val todayMinutes: Int,
    val dailyGoal: Int?,
    /** Practice days this week (Monday-based), and minutes. */
    val weekDays: Int,
    val weekMinutes: Int,
    val weeklyGoal: Int?,
    /** Monday … today: was it a practice day? */
    val weekFlags: List<Boolean>,
    /** Total weeks / days on which the goal was met, ever. */
    val weeksMet: Int,
    val daysMet: Int,
) {
    val dailyMet: Boolean get() = dailyGoal != null && todayMinutes >= dailyGoal
    val weeklyMet: Boolean get() = weeklyGoal != null && weekDays >= weeklyGoal
    val dailyFraction: Float get() = dailyGoal?.let { (todayMinutes.toFloat() / it).coerceIn(0f, 1f) } ?: 0f
    val weeklyFraction: Float get() = weeklyGoal?.let { (weekDays.toFloat() / it).coerceIn(0f, 1f) } ?: 0f
}

object Goals {
    fun status(activity: List<DailyActivity>, today: LocalDate, dailyGoal: Int?, weeklyGoal: Int?): GoalStatus {
        val days = activity.byDay()
        val monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
        val week = (0..(today.toEpochDay() - monday.toEpochDay()).toInt()).map { monday.toEpochDay() + it }
        val flags = week.map { days[it]?.isPracticeDay() == true }
        val todayMin = ((days[today.toEpochDay()]?.practiceSeconds ?: 0L) / 60).toInt()
        val weekMin = (week.sumOf { days[it]?.practiceSeconds ?: 0L } / 60).toInt()
        val daysMet = if (dailyGoal == null) 0 else days.values.count { it.practiceSeconds / 60 >= dailyGoal }
        val weeksMet = if (weeklyGoal == null) 0 else days.values.filter { it.isPracticeDay() }
            .groupBy { LocalDate.ofEpochDay(it.epochDay).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)) }
            .count { it.value.size >= weeklyGoal }
        return GoalStatus(todayMin, dailyGoal, flags.count { it }, weekMin, weeklyGoal, flags, weeksMet, daysMet)
    }
}

// ─────────────────────────────── Personal records ───────────────────────────────

enum class RecordKind(val higherIsBetter: Boolean = true) {
    LONGEST_SESSION,
    BEST_DAY_MINUTES,
    BEST_DAY_BARS,
    BEST_DAY_BRIDGES,
    BEST_WEEK_MINUTES,
    BEST_WEEK_BARS,
    MOST_DAYS_IN_MONTH,
    FASTEST_PIECE(higherIsBetter = false),
    LONGEST_PIECE_LEARNED,
}

/** [value]: seconds for time records, a count otherwise, days for [RecordKind.FASTEST_PIECE]. */
data class PersonalRecord(val kind: RecordKind, val value: Long, val epochDay: Long, val pieceId: Long? = null)

object Records {
    fun compute(activity: List<DailyActivity>, sessions: List<PracticeSession>, pieces: List<Piece>, events: List<ProgressEvent>): List<PersonalRecord> {
        val out = ArrayList<PersonalRecord>()
        val days = activity.byDay().values
        sessions.filter { it.totalSeconds > 0 }.maxByOrNull { it.totalSeconds }?.let {
            out += PersonalRecord(RecordKind.LONGEST_SESSION, it.totalSeconds, it.epochDay, it.pieces.maxByOrNull { p -> p.seconds }?.pieceId)
        }
        days.filter { it.practiceSeconds > 0 }.maxByOrNull { it.practiceSeconds }?.let { out += PersonalRecord(RecordKind.BEST_DAY_MINUTES, it.practiceSeconds, it.epochDay) }
        days.filter { it.newLearned > 0 }.maxByOrNull { it.newLearned }?.let { out += PersonalRecord(RecordKind.BEST_DAY_BARS, it.newLearned.toLong(), it.epochDay) }
        days.filter { it.newStableTransitions > 0 }.maxByOrNull { it.newStableTransitions }?.let { out += PersonalRecord(RecordKind.BEST_DAY_BRIDGES, it.newStableTransitions.toLong(), it.epochDay) }
        val weeks = days.groupBy { LocalDate.ofEpochDay(it.epochDay).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).toEpochDay() }
        weeks.map { (w, l) -> w to l.sumOf { it.practiceSeconds } }.filter { it.second > 0 }.maxByOrNull { it.second }
            ?.let { out += PersonalRecord(RecordKind.BEST_WEEK_MINUTES, it.second, it.first) }
        weeks.map { (w, l) -> w to l.sumOf { it.newLearned }.toLong() }.filter { it.second > 0 }.maxByOrNull { it.second }
            ?.let { out += PersonalRecord(RecordKind.BEST_WEEK_BARS, it.second, it.first) }
        days.filter { it.isPracticeDay() }.groupBy { LocalDate.ofEpochDay(it.epochDay).withDayOfMonth(1).toEpochDay() }
            .maxByOrNull { it.value.size }?.let { out += PersonalRecord(RecordKind.MOST_DAYS_IN_MONTH, it.value.size.toLong(), it.key) }
        val completed = pieces.mapNotNull { p -> completionDay(p, events)?.let { p to it } }
        completed.filter { (p, d) -> d >= p.startEpochDay }.minByOrNull { (p, d) -> d - p.startEpochDay }
            ?.let { (p, d) -> out += PersonalRecord(RecordKind.FASTEST_PIECE, (d - p.startEpochDay).coerceAtLeast(1), d, p.id) }
        completed.maxByOrNull { it.first.totalBars }?.let { (p, d) -> out += PersonalRecord(RecordKind.LONGEST_PIECE_LEARNED, p.totalBars.toLong(), d, p.id) }
        return out
    }

    /** Records in [after] that beat (strictly) the same record in [before]. */
    fun improved(before: List<PersonalRecord>, after: List<PersonalRecord>): List<PersonalRecord> {
        val old = before.associateBy { it.kind }
        return after.filter { r ->
            val o = old[r.kind] ?: return@filter before.isNotEmpty()
            if (r.kind.higherIsBetter) r.value > o.value else r.value < o.value
        }
    }
}

// ─────────────────────────────── Monthly / yearly summaries ───────────────────────────────

enum class PeriodKind { MONTH, YEAR }

data class PeriodSummary(
    val kind: PeriodKind,
    val start: LocalDate,
    /** Exclusive. */
    val end: LocalDate,
    val practiceSeconds: Long,
    val sessions: Int,
    val practiceDays: Int,
    val barsLearned: Int,
    val barsStable: Int,
    val barsPerformance: Int,
    val bridgesStable: Int,
    val piecesCompleted: List<Long>,
    val piecesStarted: List<Long>,
    /** (pieceId, seconds), most practised first, at most 3. */
    val topPieces: List<Pair<Long, Long>>,
    /** (composer, seconds), at most 3. */
    val topComposers: List<Pair<String, Long>>,
    val busiestWeekday: DayOfWeek?,
    val timeOfDay: TimeOfDay?,
    val longestSessionSeconds: Long,
    /** The same numbers for the previous period, for honest comparisons. */
    val previousSeconds: Long,
    val previousBarsLearned: Int,
    /** For a year: practice seconds and learned bars per month (12 entries). */
    val months: List<Pair<Long, Int>> = emptyList(),
) {
    val isEmpty: Boolean get() = practiceSeconds == 0L && barsLearned == 0 && bridgesStable == 0 && sessions == 0
    val averageSessionSeconds: Long get() = if (sessions == 0) 0 else practiceSeconds / sessions
}

object PeriodSummaries {
    fun bounds(kind: PeriodKind, anchor: LocalDate): Pair<LocalDate, LocalDate> = when (kind) {
        PeriodKind.MONTH -> anchor.withDayOfMonth(1).let { it to it.plusMonths(1) }
        PeriodKind.YEAR -> anchor.withDayOfYear(1).let { it to it.plusYears(1) }
    }

    fun of(
        kind: PeriodKind,
        anchor: LocalDate,
        activity: List<DailyActivity>,
        sessions: List<PracticeSession>,
        pieces: List<Piece>,
        events: List<ProgressEvent>,
        zone: ZoneId,
    ): PeriodSummary {
        val (start, end) = bounds(kind, anchor)
        val (pStart, _) = bounds(kind, if (kind == PeriodKind.MONTH) start.minusMonths(1) else start.minusYears(1))
        val s0 = start.toEpochDay()
        val e0 = end.toEpochDay()
        fun inP(day: Long) = day in s0 until e0
        val days = activity.byDay().values
        val inDays = days.filter { inP(it.epochDay) }
        val prevDays = days.filter { it.epochDay in pStart.toEpochDay() until s0 }
        val inSessions = sessions.filter { inP(it.epochDay) && it.totalSeconds > 0 }
        val byPiece = HashMap<Long, Long>()
        for (s in inSessions) for (p in s.pieces) byPiece[p.pieceId] = (byPiece[p.pieceId] ?: 0) + p.seconds
        val pieceById = pieces.associateBy { it.id }
        val byComposer = HashMap<String, Long>()
        for ((id, sec) in byPiece) pieceById[id]?.composer?.takeIf { it.isNotBlank() }?.let { byComposer[it] = (byComposer[it] ?: 0) + sec }
        val weekday = inSessions.groupBy { LocalDate.ofEpochDay(it.epochDay).dayOfWeek }
            .mapValues { e -> e.value.sumOf { it.totalSeconds } }.maxByOrNull { it.value }?.key
        val tod = inSessions.groupBy { TimeOfDay.of(Instant.ofEpochMilli(it.startedAt).atZone(zone).hour) }
            .mapValues { e -> e.value.sumOf { it.totalSeconds } }.maxByOrNull { it.value }?.key
        val months = if (kind == PeriodKind.YEAR) (0 until 12).map { m ->
            val ms = start.plusMonths(m.toLong()).toEpochDay()
            val me = start.plusMonths(m + 1L).toEpochDay()
            val d = days.filter { it.epochDay in ms until me }
            d.sumOf { it.practiceSeconds } to d.sumOf { it.newLearned }
        } else emptyList()
        return PeriodSummary(
            kind = kind, start = start, end = end,
            practiceSeconds = inDays.sumOf { it.practiceSeconds },
            sessions = inSessions.size,
            practiceDays = inDays.count { it.isPracticeDay() },
            barsLearned = inDays.sumOf { it.newLearned },
            barsStable = inDays.sumOf { it.newStable },
            barsPerformance = inDays.sumOf { it.newPerformance },
            bridgesStable = inDays.sumOf { it.newStableTransitions },
            piecesCompleted = pieces.filter { p -> completionDay(p, events)?.let(::inP) == true }.map { it.id },
            piecesStarted = pieces.filter { inP(it.startEpochDay) }.map { it.id },
            topPieces = byPiece.entries.sortedByDescending { it.value }.take(3).map { it.key to it.value },
            topComposers = byComposer.entries.sortedByDescending { it.value }.take(3).map { it.key to it.value },
            busiestWeekday = weekday,
            timeOfDay = tod,
            longestSessionSeconds = inSessions.maxOfOrNull { it.totalSeconds } ?: 0,
            previousSeconds = prevDays.sumOf { it.practiceSeconds },
            previousBarsLearned = prevDays.sumOf { it.newLearned },
            months = months,
        )
    }
}

// ─────────────────────────────── Return points ───────────────────────────────

/**
 * Where to pick a piece up again, derived from the last day it was practised:
 * consolidate what was being worked on if it is not yet secure, otherwise continue right
 * after it; a fully learned piece gets its weakest stretch for review.
 */
data class ReturnPoint(
    val pieceId: Long,
    val kind: Kind,
    /** 0-based bars. */
    val suggested: IntRange,
    val lastRange: IntRange?,
    val lastDay: Long?,
) {
    enum class Kind { FRESH_START, CONSOLIDATE, CONTINUE, REVIEW }
}

object ReturnPoints {
    fun of(piece: Piece, events: List<ProgressEvent>, size: Int = 4): ReturnPoint? {
        val n = piece.totalBars
        if (n == 0) return null
        val bars = piece.progress.bars
        val seams = piece.progress.transitions
        fun span(from: Int) = from..minOf(n - 1, from + size - 1)
        val own = events.filter { it.pieceId == piece.id }
        val lastDay = own.maxOfOrNull { it.epochDay }
        if (lastDay == null) {
            val first = (0 until n).firstOrNull { bars[it] < BarState.LEARNED.level } ?: return review(piece, null, null)
            return ReturnPoint(piece.id, ReturnPoint.Kind.FRESH_START, span(first), null, null)
        }
        val touched = own.filter { it.epochDay == lastDay }.flatMap {
            if (it.target == ProgressTarget.BAR) listOf(it.index) else listOf(it.index, it.index + 1)
        }.filter { it in 0 until n }
        val last = touched.minOrNull()!!..touched.maxOrNull()!!
        // Bridges only count for musicians who mark them in this piece.
        val usesBridges = (0 until piece.progress.totalTransitions).any { seams[it] > 0 }
        val weak = last.firstOrNull { bars[it] < BarState.LEARNED.level }
            ?: if (!usesBridges) null else (last.first until last.last).firstOrNull { it < piece.progress.totalTransitions && seams[it] < TransitionState.PRACTICING.level }
        if (weak != null) {
            val end = minOf(maxOf(last.last, weak + 1), weak + size + 1, n - 1)
            return ReturnPoint(piece.id, ReturnPoint.Kind.CONSOLIDATE, weak..end, last, lastDay)
        }
        val next = ((last.last + 1) until n).firstOrNull { bars[it] < BarState.LEARNED.level }
            ?: (0 until n).firstOrNull { bars[it] < BarState.LEARNED.level }
        if (next != null) {
            // Start one bar early so the new bars are chained onto what is already known.
            val from = if (next > 0 && bars[next - 1] >= BarState.LEARNED.level) next - 1 else next
            return ReturnPoint(piece.id, ReturnPoint.Kind.CONTINUE, from..minOf(n - 1, from + size), last, lastDay)
        }
        return review(piece, last, lastDay)
    }

    private fun review(piece: Piece, last: IntRange?, lastDay: Long?): ReturnPoint {
        val n = piece.totalBars
        val bars = piece.progress.bars
        // The weakest window of up to 8 bars (lowest summed level).
        val w = minOf(8, n)
        val start = (0..n - w).minByOrNull { s -> (s until s + w).sumOf { bars[it] } } ?: 0
        return ReturnPoint(piece.id, ReturnPoint.Kind.REVIEW, start until start + w, last, lastDay)
    }
}
