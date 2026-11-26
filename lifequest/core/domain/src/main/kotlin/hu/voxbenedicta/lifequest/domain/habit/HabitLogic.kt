package hu.voxbenedicta.lifequest.domain.habit

import hu.voxbenedicta.lifequest.domain.model.Frequency
import hu.voxbenedicta.lifequest.domain.model.FrequencyType
import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.domain.model.QuestKind
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.temporal.TemporalAdjusters

/** Cumulative milestones — never tied to consecutive days. */
object HabitMilestones {
    val THRESHOLDS = listOf(1, 3, 5, 10, 25, 50, 100, 250, 500, 1000)

    fun reached(count: Int): List<Int> = THRESHOLDS.filter { count >= it }

    fun next(count: Int): Int? = THRESHOLDS.firstOrNull { count < it }

    /** Milestones crossed when the count grows from [before] to [after]. */
    fun crossed(before: Int, after: Int): List<Int> = THRESHOLDS.filter { it in (before + 1)..after }

    /** 0…1 progress from the previous milestone to the next one. */
    fun fractionToNext(count: Int): Float {
        val next = next(count) ?: return 1f
        val prev = THRESHOLDS.lastOrNull { it <= count } ?: 0
        return ((count - prev).toFloat() / (next - prev)).coerceIn(0f, 1f)
    }
}

/** Per-quest completion history summary (computed from the activity log). */
data class CompletionStats(
    val total: Int = 0,
    val lastEpochDay: Long? = null,
    val lastTimestamp: Long? = null,
    val today: Int = 0,
    val thisWeek: Int = 0,
)

/** How a quest stands today. Nothing here is ever a "failure" state. */
enum class Availability {
    /** Can be done now. */
    AVAILABLE,
    /** Already done in its current window (today / this week / weekly target met); can still be logged again. */
    DONE_FOR_NOW,
    /** A one-time quest that is complete. */
    COMPLETED,
    /** Not scheduled today (e.g. weekday habit on another day) — still loggable. */
    RESTING,
}

object Schedule {
    fun weekStart(day: LocalDate): LocalDate = day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))

    fun availability(quest: Quest, stats: CompletionStats, today: LocalDate): Availability {
        if (quest.kind == QuestKind.ONE_TIME) return if (stats.total > 0) Availability.COMPLETED else Availability.AVAILABLE
        if (quest.kind == QuestKind.DAILY) return if (stats.today > 0) Availability.DONE_FOR_NOW else Availability.AVAILABLE
        if (quest.kind == QuestKind.WEEKLY) {
            val target = quest.frequency.timesPerWeek.coerceAtLeast(1)
            return if (stats.thisWeek >= target) Availability.DONE_FOR_NOW else Availability.AVAILABLE
        }
        return byFrequency(quest.frequency, stats, today)
    }

    fun byFrequency(f: Frequency, stats: CompletionStats, today: LocalDate): Availability = when (f.type) {
        FrequencyType.FLEXIBLE -> if (stats.today > 0) Availability.DONE_FOR_NOW else Availability.AVAILABLE
        FrequencyType.DAILY -> if (stats.today > 0) Availability.DONE_FOR_NOW else Availability.AVAILABLE
        FrequencyType.TIMES_PER_WEEK -> when {
            stats.today > 0 -> Availability.DONE_FOR_NOW
            stats.thisWeek >= f.timesPerWeek.coerceAtLeast(1) -> Availability.DONE_FOR_NOW
            else -> Availability.AVAILABLE
        }
        FrequencyType.WEEKDAYS -> when {
            stats.today > 0 -> Availability.DONE_FOR_NOW
            !f.includes(today) -> Availability.RESTING
            else -> Availability.AVAILABLE
        }
        FrequencyType.EVERY_N_DAYS -> {
            val last = stats.lastEpochDay
            when {
                stats.today > 0 -> Availability.DONE_FOR_NOW
                last == null -> Availability.AVAILABLE
                today.toEpochDay() - last >= f.everyNDays.coerceAtLeast(1) -> Availability.AVAILABLE
                else -> Availability.RESTING
            }
        }
    }

    /** Neutral weekly progress for habits that have a weekly rhythm (e.g. 2 / 3). */
    fun weeklyTarget(f: Frequency): Int? = when (f.type) {
        FrequencyType.DAILY -> 7
        FrequencyType.TIMES_PER_WEEK -> f.timesPerWeek.coerceAtLeast(1)
        FrequencyType.WEEKDAYS -> Integer.bitCount(f.weekdays).takeIf { it > 0 }
        else -> null
    }
}

/** Returning after a break is welcomed — but earns no extra XP, so skipping is never rewarded. */
object Comeback {
    const val DAYS = 7

    fun isComeback(lastEpochDay: Long?, today: Long): Boolean = lastEpochDay != null && today - lastEpochDay >= DAYS

    /** Project comebacks are counted for the "Restarter" achievement (≥ 14 days pause). */
    const val PROJECT_DAYS = 14
}

/** A habit stack: habits anchored to one another, plus the outside trigger text of the first. */
data class HabitChain(val habits: List<Quest>) {
    val trigger: String get() = habits.firstOrNull()?.triggerText.orEmpty()
}

object HabitChains {
    /**
     * Builds chains from anchor links. A habit whose anchor is missing, archived or not a habit
     * starts a chain. Cycles are broken safely. Single habits form chains of one.
     */
    fun build(habits: List<Quest>): List<HabitChain> {
        val active = habits.filter { it.isHabit && !it.archived }
        val byId = active.associateBy { it.id }
        val children = active.filter { it.anchorQuestId != null && it.anchorQuestId in byId }.groupBy { it.anchorQuestId!! }
        val roots = active.filter { it.anchorQuestId == null || it.anchorQuestId !in byId }
        val visited = HashSet<Long>()
        val chains = ArrayList<HabitChain>()
        fun walk(start: Quest): List<Quest> {
            val list = ArrayList<Quest>()
            var current: Quest? = start
            while (current != null && visited.add(current.id)) {
                list += current
                current = children[current.id]?.sortedBy { it.sortOrder }?.firstOrNull { it.id !in visited }
            }
            return list
        }
        for (r in roots.sortedBy { it.sortOrder }) {
            chains += HabitChain(walk(r))
            // Branching anchors: further children become chains of their own.
            for (extra in children[r.id].orEmpty().filter { it.id !in visited }) chains += HabitChain(walk(extra))
        }
        // Anything left is in a cycle: break it at the lowest id.
        for (h in active.filter { it.id !in visited }.sortedBy { it.id }) chains += HabitChain(walk(h))
        return chains
    }

    /** Would anchoring [habitId] to [anchorId] create a cycle? */
    fun createsCycle(habits: List<Quest>, habitId: Long, anchorId: Long?): Boolean {
        var current = anchorId
        val byId = habits.associateBy { it.id }
        val seen = HashSet<Long>()
        while (current != null) {
            if (current == habitId) return true
            if (!seen.add(current)) return true
            current = byId[current]?.anchorQuestId
        }
        return false
    }
}
