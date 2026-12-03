package hu.voxbenedicta.lifequest.domain.regen

import java.time.Instant
import java.time.ZoneId

/*
 * Regeneration as a game mechanic: rest is progress, not the absence of it.
 *
 * - A night is logged with two taps ("Good night" in the evening, "I'm awake" in the morning).
 * - Nights are never scored and never earn XP by the hour (that would reward oversleeping or
 *   punish short nights). Each logged night lights a star in the rest constellation, and rest
 *   milestones count documented nights — nothing can be lost.
 * - Numbers shown are descriptive (how long, how many), never a health assessment.
 */

data class SleepEntry(
    val id: Long = 0,
    /** Epoch millis when the musician said good night. */
    val bedtime: Long,
    /** Epoch millis of "I'm awake"; null while the night is open. */
    val wake: Long? = null,
    /** The evening wind-down ritual was done before going to bed. */
    val windDown: Boolean = false,
) {
    val open: Boolean get() = wake == null
    val minutes: Int? get() = wake?.let { ((it - bedtime) / 60_000L).toInt() }
}

enum class RestMilestone(val nights: Int) { FIRST_NIGHT(1), FIRST_WEEK(7), THREE_WEEKS(21), FIFTY_NIGHTS(50), HUNDRED_NIGHTS(100), A_YEAR_OF_REST(365) }

data class RestStatus(
    /** Completed nights in the plausible range. */
    val nights: Int,
    /** Evenings that ended with the wind-down ritual. */
    val unwoundEvenings: Int,
    val reached: List<RestMilestone>,
    val next: RestMilestone?,
    /** Average length of the last (up to) seven counted nights, in minutes; null without nights. */
    val averageMinutes: Int?,
    val lastNight: SleepEntry?,
    /** The night in progress, if any. */
    val open: SleepEntry?,
)

object Regeneration {
    /** Shorter "nights" (an accidental tap, a nap) and impossible ones are not counted. */
    const val MIN_NIGHT_MINUTES = 120
    const val MAX_NIGHT_MINUTES = 16 * 60

    fun counts(e: SleepEntry): Boolean = e.minutes?.let { it in MIN_NIGHT_MINUTES..MAX_NIGHT_MINUTES } == true

    fun status(entries: List<SleepEntry>): RestStatus {
        val counted = entries.filter(::counts).sortedByDescending { it.bedtime }
        val n = counted.size
        val reached = RestMilestone.entries.filter { n >= it.nights }
        val last7 = counted.take(7)
        return RestStatus(
            nights = n,
            unwoundEvenings = counted.count { it.windDown },
            reached = reached,
            next = RestMilestone.entries.firstOrNull { n < it.nights },
            averageMinutes = if (last7.isEmpty()) null else last7.sumOf { it.minutes!! } / last7.size,
            lastNight = counted.firstOrNull(),
            open = entries.filter { it.open }.maxByOrNull { it.bedtime },
        )
    }

    /** The evening ritual is offered from 19:00 until 3:00. */
    fun isEvening(hour: Int): Boolean = hour >= 19 || hour < 3

    /** An open night older than this is not "this night" any more (forgotten morning tap). */
    const val STALE_OPEN_HOURS = 20

    fun isStale(e: SleepEntry, now: Long): Boolean = e.open && now - e.bedtime > STALE_OPEN_HOURS * 3_600_000L

    /** The local hour of [millis]. */
    fun hourOf(millis: Long, zone: ZoneId): Int = Instant.ofEpochMilli(millis).atZone(zone).hour
}
