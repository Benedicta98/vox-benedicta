package hu.voxbenedicta.lifequest.notify

import hu.voxbenedicta.lifequest.domain.settings.NotificationSettings

/**
 * The rules that keep invitations rare and gentle (pure, unit-tested):
 * a weekly budget chosen by the user, an even spread across the week, and nothing in the
 * quiet period. Habit reminders the user set on a habit only respect the quiet period.
 */
object InvitationRules {
    const val WEEK_MS = 7 * 86_400_000L

    /** Minimum days between two invitations so the budget spreads over the week. */
    fun minGapDays(maxPerWeek: Int): Int = maxOf(1, 7 / maxPerWeek.coerceIn(1, 7))

    fun allowed(sentAt: List<Long>, now: Long, minuteOfDay: Int, n: NotificationSettings): Boolean {
        val s = n.sanitized()
        if (!s.enabled || !s.anyInvitation || s.isQuiet(minuteOfDay)) return false
        val recent = sentAt.filter { it in (now - WEEK_MS + 1)..now }
        if (recent.size >= s.maxPerWeek) return false
        val last = recent.maxOrNull() ?: return true
        // A little slack (2 h) so a daily alarm drifting by minutes still qualifies.
        return now - last >= minGapDays(s.maxPerWeek) * 86_400_000L - 2 * 3_600_000L
    }

    fun habitAllowed(minuteOfDay: Int, n: NotificationSettings): Boolean = n.enabled && n.habitReminders && !n.isQuiet(minuteOfDay)

    fun encode(sentAt: List<Long>, now: Long): String = sentAt.filter { it > now - WEEK_MS }.sorted().joinToString(",")

    fun decode(text: String?): List<Long> = text.orEmpty().split(',').mapNotNull { it.trim().toLongOrNull() }
}
