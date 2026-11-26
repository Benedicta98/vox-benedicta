package hu.voxbenedicta.repertoire.domain.stats

import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.PracticeSession
import hu.voxbenedicta.repertoire.domain.model.ProgressEvent
import hu.voxbenedicta.repertoire.domain.model.ProgressTarget
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.temporal.TemporalAdjusters

/** What happened on one piece on one day. "new*" counts are first-time achievements. */
data class DailyActivity(
    val epochDay: Long,
    val pieceId: Long,
    val practiceSeconds: Long = 0,
    val newStarted: Int = 0,
    val newLearned: Int = 0,
    val newStable: Int = 0,
    val newPerformance: Int = 0,
    val newStableTransitions: Int = 0,
) {
    operator fun plus(o: DailyActivity) = copy(
        practiceSeconds = practiceSeconds + o.practiceSeconds,
        newStarted = newStarted + o.newStarted,
        newLearned = newLearned + o.newLearned,
        newStable = newStable + o.newStable,
        newPerformance = newPerformance + o.newPerformance,
        newStableTransitions = newStableTransitions + o.newStableTransitions,
    )
}

enum class StatsPeriod { DAY, WEEK, MONTH }

data class PeriodBucket(
    val startDay: Long,
    val endDay: Long,
    val practiceSeconds: Long,
    val newLearned: Int,
    val newStable: Int,
    val newPerformance: Int,
    val newStableTransitions: Int,
) {
    val hours: Double get() = practiceSeconds / 3600.0

    /** Learning speed in bars/hour, or null when too little time was logged to be meaningful. */
    val barsPerHour: Double?
        get() = if (practiceSeconds < MIN_RATE_SECONDS) null else newLearned / hours

    companion object {
        const val MIN_RATE_SECONDS = 10 * 60L
    }
}

data class DailyCrossings(
    val epochDay: Long,
    val learned: Int,
    val stable: Int,
    val performance: Int,
)

data class CumulativePoint(
    val epochDay: Long,
    val learned: Int,
    val stable: Int,
    val performance: Int,
)

data class TodaySummary(
    val newLearnedToday: Int,
    val newStableToday: Int,
    val practiceSecondsToday: Long,
    val last7Days: List<PeriodBucket>,
) {
    val newLearnedLast7: Int get() = last7Days.sumOf { it.newLearned }
    val newStableLast7: Int get() = last7Days.sumOf { it.newStable }
    val practiceSecondsLast7: Long get() = last7Days.sumOf { it.practiceSeconds }
}

object StatsCalculator {

    fun dailyActivity(events: List<ProgressEvent>, sessions: List<PracticeSession>): List<DailyActivity> {
        val map = HashMap<Pair<Long, Long>, DailyActivity>()
        fun add(a: DailyActivity) {
            val key = a.epochDay to a.pieceId
            map[key] = map[key]?.plus(a) ?: a
        }
        for (e in events) {
            when (e.target) {
                ProgressTarget.BAR -> add(
                    DailyActivity(
                        epochDay = e.epochDay,
                        pieceId = e.pieceId,
                        newStarted = if (e.firstReached(BarState.LEARNING.level)) 1 else 0,
                        newLearned = if (e.firstReached(BarState.LEARNED.level)) 1 else 0,
                        newStable = if (e.firstReached(BarState.STABLE.level)) 1 else 0,
                        newPerformance = if (e.firstReached(BarState.PERFORMANCE_READY.level)) 1 else 0,
                    ),
                )
                ProgressTarget.TRANSITION -> if (e.firstReached(TransitionState.STABLE.level)) {
                    add(DailyActivity(e.epochDay, e.pieceId, newStableTransitions = 1))
                }
            }
        }
        for (s in sessions) {
            for (p in s.pieces) {
                if (p.seconds > 0) add(DailyActivity(s.epochDay, p.pieceId, practiceSeconds = p.seconds))
            }
        }
        return map.values.sortedWith(compareBy({ it.epochDay }, { it.pieceId }))
    }

    fun periodStart(day: LocalDate, period: StatsPeriod): LocalDate = when (period) {
        StatsPeriod.DAY -> day
        StatsPeriod.WEEK -> day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
        StatsPeriod.MONTH -> day.withDayOfMonth(1)
    }

    private fun nextStart(start: LocalDate, period: StatsPeriod): LocalDate = when (period) {
        StatsPeriod.DAY -> start.plusDays(1)
        StatsPeriod.WEEK -> start.plusWeeks(1)
        StatsPeriod.MONTH -> start.plusMonths(1)
    }

    private fun previousStart(start: LocalDate, period: StatsPeriod): LocalDate = when (period) {
        StatsPeriod.DAY -> start.minusDays(1)
        StatsPeriod.WEEK -> start.minusWeeks(1)
        StatsPeriod.MONTH -> start.minusMonths(1)
    }

    /** The last [count] periods ending with the one containing [today], oldest first. */
    fun buckets(
        activity: List<DailyActivity>,
        period: StatsPeriod,
        today: LocalDate,
        count: Int,
        pieceFilter: ((Long) -> Boolean)? = null,
    ): List<PeriodBucket> {
        if (count <= 0) return emptyList()
        val starts = ArrayList<LocalDate>(count)
        var s = periodStart(today, period)
        repeat(count) {
            starts.add(0, s)
            s = previousStart(s, period)
        }
        val firstDay = starts.first().toEpochDay()
        val byDay = HashMap<Long, DailyActivity>()
        for (a in activity) {
            if (a.epochDay < firstDay) continue
            if (pieceFilter != null && !pieceFilter(a.pieceId)) continue
            byDay[a.epochDay] = byDay[a.epochDay]?.plus(a) ?: a.copy(pieceId = 0)
        }
        return starts.map { start ->
            val end = nextStart(start, period).minusDays(1)
            var secs = 0L
            var learned = 0
            var stable = 0
            var perf = 0
            var tr = 0
            var d = start.toEpochDay()
            val endDay = end.toEpochDay()
            while (d <= endDay) {
                byDay[d]?.let {
                    secs += it.practiceSeconds
                    learned += it.newLearned
                    stable += it.newStable
                    perf += it.newPerformance
                    tr += it.newStableTransitions
                }
                d++
            }
            PeriodBucket(start.toEpochDay(), endDay, secs, learned, stable, perf, tr)
        }
    }

    fun today(activity: List<DailyActivity>, today: LocalDate): TodaySummary {
        val last7 = buckets(activity, StatsPeriod.DAY, today, 7)
        val t = last7.last()
        return TodaySummary(t.newLearned, t.newStable, t.practiceSeconds, last7)
    }

    /**
     * Number of bars currently at least learned / stable / performance-ready at the end of
     * each day in [fromDay]..[toDay], reconstructed from state crossings.
     */
    fun cumulative(events: List<ProgressEvent>, fromDay: Long, toDay: Long): List<CumulativePoint> {
        val byDay = HashMap<Long, IntArray>()
        for (e in events) {
            if (e.target != ProgressTarget.BAR) continue
            val arr = byDay.getOrPut(e.epochDay) { IntArray(3) }
            arr[0] += crossing(e, BarState.LEARNED.level)
            arr[1] += crossing(e, BarState.STABLE.level)
            arr[2] += crossing(e, BarState.PERFORMANCE_READY.level)
        }
        val crossings = byDay.map { (day, a) -> DailyCrossings(day, a[0], a[1], a[2]) }
        return cumulativeFromCrossings(crossings, fromDay, toDay)
    }

    /** Same as [cumulative] but from per-day net crossings (as aggregated by the database). */
    fun cumulativeFromCrossings(crossings: List<DailyCrossings>, fromDay: Long, toDay: Long): List<CumulativePoint> {
        if (toDay < fromDay) return emptyList()
        var learned = 0
        var stable = 0
        var perf = 0
        val inWindow = HashMap<Long, DailyCrossings>()
        for (c in crossings) {
            if (c.epochDay < fromDay) {
                learned += c.learned; stable += c.stable; perf += c.performance
            } else if (c.epochDay <= toDay) {
                inWindow[c.epochDay] = c
            }
        }
        val result = ArrayList<CumulativePoint>((toDay - fromDay + 1).toInt())
        var day = fromDay
        while (day <= toDay) {
            inWindow[day]?.let { learned += it.learned; stable += it.stable; perf += it.performance }
            result += CumulativePoint(day, learned, stable, perf)
            day++
        }
        return result
    }

    fun mergeDaily(progress: List<DailyActivity>, practice: List<DailyActivity>): List<DailyActivity> {
        val map = HashMap<Pair<Long, Long>, DailyActivity>()
        for (a in progress + practice) {
            val key = a.epochDay to a.pieceId
            map[key] = map[key]?.plus(a) ?: a
        }
        return map.values.sortedWith(compareBy({ it.epochDay }, { it.pieceId }))
    }

    private fun crossing(e: ProgressEvent, level: Int): Int = when {
        e.crossedUp(level) -> 1
        e.crossedDown(level) -> -1
        else -> 0
    }

    fun practiceSecondsByPiece(sessions: List<PracticeSession>): Map<Long, Long> {
        val map = HashMap<Long, Long>()
        for (s in sessions) for (p in s.pieces) map[p.pieceId] = (map[p.pieceId] ?: 0L) + p.seconds
        return map
    }

    fun firstActivityDay(events: List<ProgressEvent>, sessions: List<PracticeSession>): Long? {
        val e = events.minOfOrNull { it.epochDay }
        val s = sessions.minOfOrNull { it.epochDay }
        return listOfNotNull(e, s).minOrNull()
    }
}
