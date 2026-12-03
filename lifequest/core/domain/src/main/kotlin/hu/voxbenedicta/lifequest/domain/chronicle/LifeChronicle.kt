package hu.voxbenedicta.lifequest.domain.chronicle

import hu.voxbenedicta.lifequest.domain.model.ActivityLog
import hu.voxbenedicta.lifequest.domain.model.LogSource
import hu.voxbenedicta.lifequest.domain.model.UnlockedAchievement
import hu.voxbenedicta.lifequest.domain.regen.Regeneration
import hu.voxbenedicta.lifequest.domain.regen.SleepEntry
import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.TemporalAdjusters

/*
 * The life chronicle: a month or a year of documented life, personal records and highlight
 * days — strictly from the logs, nights and achievements the person recorded. Nothing is
 * estimated; there are no streaks to lose.
 */

enum class PeriodKind { MONTH, YEAR }

enum class DayPart { MORNING, AFTERNOON, EVENING, NIGHT;
    companion object {
        fun of(hour: Int): DayPart = when (hour) { in 5..11 -> MORNING; in 12..17 -> AFTERNOON; in 18..22 -> EVENING; else -> NIGHT }
    }
}

/** A highlight day: the most meaningful days of the period by documented XP. */
data class HighlightDay(val epochDay: Long, val xp: Int, val activities: Int, val realms: Int, val titles: List<String>)

data class LifePeriodSummary(
    val kind: PeriodKind,
    val start: LocalDate,
    /** Exclusive. */
    val end: LocalDate,
    val xp: Int,
    val activities: Int,
    val activeDays: Int,
    val focusSeconds: Long,
    val distinctQuests: Int,
    val mainQuestsCompleted: Int,
    val milestones: Int,
    /** (branchId, xp), strongest first. */
    val realms: List<Pair<Long, Int>>,
    /** (questId, times), most often first, at most 5. */
    val topQuests: List<Pair<Long, Int>>,
    val restNights: Int,
    val unwoundEvenings: Int,
    val achievements: Int,
    val busiestWeekday: DayOfWeek?,
    val dayPart: DayPart?,
    val highlights: List<HighlightDay>,
    val previousXp: Int,
    val previousActivities: Int,
    /** For a year: XP per month (12 entries). */
    val months: List<Int> = emptyList(),
) {
    val isEmpty: Boolean get() = activities == 0 && restNights == 0
}

enum class LifeRecordKind { BEST_DAY_XP, BEST_WEEK_XP, MOST_ACTIVE_DAYS_IN_MONTH, LONGEST_FOCUS, MOST_REALMS_IN_A_DAY, MOST_ACTIVITIES_IN_A_DAY }

/** [value]: XP, days, seconds or a count, depending on the kind. */
data class LifeRecord(val kind: LifeRecordKind, val value: Long, val epochDay: Long)

object LifeChronicle {
    fun bounds(kind: PeriodKind, anchor: LocalDate): Pair<LocalDate, LocalDate> = when (kind) {
        PeriodKind.MONTH -> anchor.withDayOfMonth(1).let { it to it.plusMonths(1) }
        PeriodKind.YEAR -> anchor.withDayOfYear(1).let { it to it.plusYears(1) }
    }

    fun summary(
        kind: PeriodKind,
        anchor: LocalDate,
        logs: List<ActivityLog>,
        sleeps: List<SleepEntry>,
        unlocked: List<UnlockedAchievement>,
        zone: ZoneId,
    ): LifePeriodSummary {
        val (start, end) = bounds(kind, anchor)
        val prevStart = if (kind == PeriodKind.MONTH) start.minusMonths(1) else start.minusYears(1)
        val s0 = start.toEpochDay()
        val e0 = end.toEpochDay()
        val inP = logs.filter { it.epochDay in s0 until e0 }
        val prev = logs.filter { it.epochDay in prevStart.toEpochDay() until s0 }
        val realms = inP.filter { it.branchId != null }.groupBy { it.branchId!! }.mapValues { e -> e.value.sumOf { it.xp } }
            .entries.sortedByDescending { it.value }.map { it.key to it.value }
        val topQuests = inP.filter { it.questId != null }.groupingBy { it.questId!! }.eachCount()
            .entries.sortedByDescending { it.value }.take(5).map { it.key to it.value }
        fun dayOf(ms: Long) = Instant.ofEpochMilli(ms).atZone(zone).toLocalDate().toEpochDay()
        val nights = sleeps.filter { Regeneration.counts(it) && it.wake!!.let(::dayOf) in s0 until e0 }
        val byDay = inP.groupBy { it.epochDay }
        val highlights = byDay.map { (d, l) ->
            HighlightDay(d, l.sumOf { it.xp }, l.size, l.mapNotNull { it.branchId }.distinct().size, l.map { it.title }.distinct().take(3))
        }.sortedByDescending { it.xp }.take(3)
        val months = if (kind == PeriodKind.YEAR) (0 until 12).map { m ->
            val ms = start.plusMonths(m.toLong()).toEpochDay()
            val me = start.plusMonths(m + 1L).toEpochDay()
            inP.filter { it.epochDay in ms until me }.sumOf { it.xp }
        } else emptyList()
        return LifePeriodSummary(
            kind = kind, start = start, end = end,
            xp = inP.sumOf { it.xp },
            activities = inP.size,
            activeDays = byDay.size,
            focusSeconds = inP.filter { it.source == LogSource.FOCUS }.sumOf { it.durationSeconds },
            distinctQuests = inP.mapNotNull { it.questId }.distinct().size,
            mainQuestsCompleted = inP.count { it.source == LogSource.PROJECT_COMPLETE },
            milestones = inP.count { it.source == LogSource.PROJECT_MILESTONE },
            realms = realms,
            topQuests = topQuests,
            restNights = nights.size,
            unwoundEvenings = nights.count { it.windDown },
            achievements = unlocked.count { dayOf(it.unlockedAt) in s0 until e0 },
            busiestWeekday = inP.groupBy { LocalDate.ofEpochDay(it.epochDay).dayOfWeek }.maxByOrNull { e -> e.value.sumOf { it.xp } }?.key,
            dayPart = inP.groupBy { DayPart.of(Instant.ofEpochMilli(it.timestamp).atZone(zone).hour) }.maxByOrNull { it.value.size }?.key,
            highlights = highlights,
            previousXp = prev.sumOf { it.xp },
            previousActivities = prev.size,
            months = months,
        )
    }

    fun records(logs: List<ActivityLog>): List<LifeRecord> {
        if (logs.isEmpty()) return emptyList()
        val out = ArrayList<LifeRecord>()
        val byDay = logs.groupBy { it.epochDay }
        byDay.maxByOrNull { e -> e.value.sumOf { it.xp } }?.let { (d, l) -> out += LifeRecord(LifeRecordKind.BEST_DAY_XP, l.sumOf { it.xp }.toLong(), d) }
        byDay.maxByOrNull { it.value.size }?.let { (d, l) -> out += LifeRecord(LifeRecordKind.MOST_ACTIVITIES_IN_A_DAY, l.size.toLong(), d) }
        byDay.maxByOrNull { e -> e.value.mapNotNull { it.branchId }.distinct().size }?.let { (d, l) ->
            val n = l.mapNotNull { it.branchId }.distinct().size
            if (n > 0) out += LifeRecord(LifeRecordKind.MOST_REALMS_IN_A_DAY, n.toLong(), d)
        }
        logs.groupBy { LocalDate.ofEpochDay(it.epochDay).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).toEpochDay() }
            .maxByOrNull { e -> e.value.sumOf { it.xp } }?.let { (w, l) -> out += LifeRecord(LifeRecordKind.BEST_WEEK_XP, l.sumOf { it.xp }.toLong(), w) }
        byDay.keys.groupBy { LocalDate.ofEpochDay(it).withDayOfMonth(1).toEpochDay() }.maxByOrNull { it.value.size }
            ?.let { (m, days) -> out += LifeRecord(LifeRecordKind.MOST_ACTIVE_DAYS_IN_MONTH, days.size.toLong(), m) }
        logs.filter { it.source == LogSource.FOCUS && it.durationSeconds > 0 }.maxByOrNull { it.durationSeconds }
            ?.let { out += LifeRecord(LifeRecordKind.LONGEST_FOCUS, it.durationSeconds, it.epochDay) }
        return out
    }
}
