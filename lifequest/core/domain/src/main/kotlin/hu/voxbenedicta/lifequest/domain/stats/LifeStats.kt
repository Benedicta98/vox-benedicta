package hu.voxbenedicta.lifequest.domain.stats

import hu.voxbenedicta.lifequest.domain.model.ActivityLog
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.temporal.TemporalAdjusters

enum class Period { DAY, WEEK, MONTH, YEAR }

data class Bucket(val startDay: Long, val endDay: Long, val xp: Int, val count: Int, val minutes: Long)

data class DayTotal(val epochDay: Long, val xp: Int, val count: Int)

object LifeStats {
    fun periodStart(day: LocalDate, p: Period): LocalDate = when (p) {
        Period.DAY -> day
        Period.WEEK -> day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
        Period.MONTH -> day.withDayOfMonth(1)
        Period.YEAR -> day.withDayOfYear(1)
    }

    private fun next(d: LocalDate, p: Period) = when (p) {
        Period.DAY -> d.plusDays(1); Period.WEEK -> d.plusWeeks(1); Period.MONTH -> d.plusMonths(1); Period.YEAR -> d.plusYears(1)
    }

    private fun prev(d: LocalDate, p: Period) = when (p) {
        Period.DAY -> d.minusDays(1); Period.WEEK -> d.minusWeeks(1); Period.MONTH -> d.minusMonths(1); Period.YEAR -> d.minusYears(1)
    }

    fun buckets(logs: List<ActivityLog>, p: Period, today: LocalDate, count: Int, filter: ((ActivityLog) -> Boolean)? = null): List<Bucket> {
        if (count <= 0) return emptyList()
        val starts = ArrayList<LocalDate>()
        var s = periodStart(today, p)
        repeat(count) { starts.add(0, s); s = prev(s, p) }
        val byDay = daily(logs, filter).associateBy { it.epochDay }
        val minutesByDay = HashMap<Long, Long>()
        for (l in logs) if (filter == null || filter(l)) minutesByDay[l.epochDay] = (minutesByDay[l.epochDay] ?: 0) + l.durationSeconds / 60
        return starts.map { st ->
            val end = next(st, p).minusDays(1)
            var xp = 0; var n = 0; var min = 0L
            var d = st.toEpochDay()
            while (d <= end.toEpochDay()) {
                byDay[d]?.let { xp += it.xp; n += it.count }
                min += minutesByDay[d] ?: 0
                d++
            }
            Bucket(st.toEpochDay(), end.toEpochDay(), xp, n, min)
        }
    }

    fun daily(logs: List<ActivityLog>, filter: ((ActivityLog) -> Boolean)? = null): List<DayTotal> {
        val map = HashMap<Long, IntArray>()
        for (l in logs) {
            if (filter != null && !filter(l)) continue
            val a = map.getOrPut(l.epochDay) { IntArray(2) }
            a[0] += l.xp; a[1] += 1
        }
        return map.map { (d, a) -> DayTotal(d, a[0], a[1]) }.sortedBy { it.epochDay }
    }

    /** Heatmap cells for the last [weeks] weeks (Monday-first columns). Empty days are simply 0 — never "missed". */
    fun heatmap(logs: List<ActivityLog>, today: LocalDate, weeks: Int): List<DayTotal> {
        val end = today.toEpochDay()
        val start = periodStart(today, Period.WEEK).minusWeeks((weeks - 1).toLong()).toEpochDay()
        val byDay = daily(logs) { it.epochDay in start..end }.associateBy { it.epochDay }
        return (start..end).map { byDay[it] ?: DayTotal(it, 0, 0) }
    }

    /** Cumulative XP at the end of each day in the window (starting from everything before it). */
    fun cumulative(logs: List<ActivityLog>, fromDay: Long, toDay: Long): List<Pair<Long, Long>> {
        var running = logs.filter { it.epochDay < fromDay }.sumOf { it.xp.toLong() }
        val byDay = daily(logs) { it.epochDay in fromDay..toDay }.associateBy { it.epochDay }
        return (fromDay..toDay).map { d -> running += byDay[d]?.xp ?: 0; d to running }
    }

    fun xpByBranch(logs: List<ActivityLog>, filter: ((ActivityLog) -> Boolean)? = null): Map<Long?, Long> {
        val map = HashMap<Long?, Long>()
        for (l in logs) if (filter == null || filter(l)) map[l.branchId] = (map[l.branchId] ?: 0) + l.xp
        return map
    }
}
