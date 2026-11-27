package hu.voxbenedicta.lifequest.notify

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import hu.voxbenedicta.lifequest.AppContainer
import hu.voxbenedicta.lifequest.LifeQuestApp
import hu.voxbenedicta.lifequest.MainActivity
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.habit.HabitMilestones
import hu.voxbenedicta.lifequest.domain.model.ProjectStatus
import hu.voxbenedicta.lifequest.util.LocaleHelper
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import java.time.LocalDateTime
import java.time.ZoneId

/**
 * Optional, gentle notifications. Every type can be switched off separately; texts are
 * invitations ("A small step counts too"), never pressure. Alarms are inexact on purpose.
 */
object Reminders {
    private const val CH_HABITS = "habits"
    private const val CH_NUDGES = "nudges"
    private const val EXTRA_KIND = "kind"
    private const val EXTRA_QUEST = "quest"
    private const val KIND_HABIT = "habit"
    private const val KIND_DAILY = "daily"
    private const val DAILY_REQUEST = 1_000_000
    private const val KEY_SENT = "notif.sent"
    const val EXTRA_FROM_NOTIFICATION = "from_notification"

    fun channels(context: Context) {
        if (Build.VERSION.SDK_INT < 26) return
        val ctx = LocaleHelper.wrap(context)
        val nm = context.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CH_HABITS, ctx.getString(R.string.channel_habits), NotificationManager.IMPORTANCE_DEFAULT))
        nm.createNotificationChannel(NotificationChannel(CH_NUDGES, ctx.getString(R.string.channel_nudges), NotificationManager.IMPORTANCE_LOW))
    }

    fun canPost(context: Context): Boolean = Build.VERSION.SDK_INT < 33 ||
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    /** Re-plans every alarm from the current settings and habits (idempotent). */
    suspend fun reschedule(context: Context, container: AppContainer) {
        channels(context)
        val am = context.getSystemService(AlarmManager::class.java) ?: return
        val quests = container.repo.allQuests()
        val n = container.settings.current.notifications
        // Cancel all habit alarms first, then add the enabled ones.
        for (q in quests) am.cancel(pending(context, q.id.toInt(), KIND_HABIT, q.id))
        am.cancel(pending(context, DAILY_REQUEST, KIND_DAILY, 0))
        if (!n.enabled) return
        if (n.habitReminders) {
            for (q in quests.filter { it.isHabit && !it.archived && it.reminderMinuteOfDay != null }) {
                schedule(am, pending(context, q.id.toInt(), KIND_HABIT, q.id), q.reminderMinuteOfDay!!)
            }
        }
        if (n.anyInvitation) schedule(am, pending(context, DAILY_REQUEST, KIND_DAILY, 0), n.dailyNudgeMinute)
    }

    private fun schedule(am: AlarmManager, pi: PendingIntent, minuteOfDay: Int) {
        val now = LocalDateTime.now()
        var at = now.toLocalDate().atTime(minuteOfDay / 60, minuteOfDay % 60)
        if (!at.isAfter(now)) at = at.plusDays(1)
        val millis = at.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
        am.setWindow(AlarmManager.RTC_WAKEUP, millis, 15 * 60_000L, pi)
    }

    private fun pending(context: Context, request: Int, kind: String, questId: Long): PendingIntent =
        PendingIntent.getBroadcast(
            context, request,
            Intent(context, ReminderReceiver::class.java).putExtra(EXTRA_KIND, kind).putExtra(EXTRA_QUEST, questId),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

    internal fun fire(context: Context, intent: Intent) {
        val app = context.applicationContext as? LifeQuestApp ?: return
        val c = app.container
        val n = c.settings.current.notifications
        val ctx = LocaleHelper.wrap(context)
        val nowTime = java.time.LocalTime.now()
        val minute = nowTime.hour * 60 + nowTime.minute
        runBlocking {
            val state = c.state.first { it.loaded }
            when (intent.getStringExtra(EXTRA_KIND)) {
                KIND_HABIT -> {
                    val q = c.repo.quest(intent.getLongExtra(EXTRA_QUEST, 0)) ?: return@runBlocking
                    if (InvitationRules.habitAllowed(minute, n) && !q.archived && state.completions(q.id).today == 0) {
                        post(context, q.id.toInt(), CH_HABITS, q.title, ctx.getString(R.string.notif_habit_text, q.triggerText.ifBlank { ctx.getString(R.string.notif_habit_default) }))
                    }
                }
                KIND_DAILY -> if (InvitationRules.allowed(InvitationRules.decode(c.settings.getString(KEY_SENT)), System.currentTimeMillis(), minute, n)) {
                    val nearMilestone = state.quests.filter { it.isHabit && !it.archived }.firstOrNull { q ->
                        val count = state.completions(q.id).total
                        val next = HabitMilestones.next(count)
                        next != null && next - count == 1 && count > 0
                    }
                    val activeProject = state.projects.firstOrNull { it.status == ProjectStatus.ACTIVE }
                    val idea = if (n.discoveryNudge) hu.voxbenedicta.lifequest.domain.engage.LifeDiscovery.surprise(
                        state.quests, state.completions, state.branches, state.projects, state.lastBranchDay, state.today, System.currentTimeMillis(),
                    ) else null
                    val ideaQuest = idea?.let { state.questById[it.questId] }
                    // Rotate the kinds of invitation so they stay varied and surprising.
                    val options = listOfNotNull(
                        if (n.milestoneNudge && nearMilestone != null) ctx.getString(R.string.notif_milestone_title) to ctx.getString(R.string.notif_milestone_text, nearMilestone.title) else null,
                        if (n.activeQuestNudge && activeProject != null) ctx.getString(R.string.notif_active_title) to ctx.getString(R.string.notif_active_text, activeProject.title) else null,
                        if (ideaQuest != null) ctx.getString(R.string.notif_discovery_title) to ctx.getString(R.string.notif_discovery_text, ideaQuest.title) else null,
                        if (n.dailyNudge) ctx.getString(R.string.notif_daily_title) to ctx.getString(R.string.notif_daily_text) else null,
                    )
                    val pick = options.getOrNull(Math.floorMod(state.today.toEpochDay(), options.size.coerceAtLeast(1).toLong()).toInt())
                    if (pick != null && state.todayLogs.isEmpty()) {
                        post(context, DAILY_REQUEST, CH_NUDGES, pick.first, pick.second)
                        val now = System.currentTimeMillis()
                        c.settings.putString(KEY_SENT, InvitationRules.encode(InvitationRules.decode(c.settings.getString(KEY_SENT)) + now, now))
                    }
                }
            }
            reschedule(context, c)
        }
    }

    private fun post(context: Context, id: Int, channel: String, title: String, text: String) {
        if (!canPost(context)) return
        val open = PendingIntent.getActivity(
            context, 0, Intent(context, MainActivity::class.java).putExtra(EXTRA_FROM_NOTIFICATION, true),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val notification = NotificationCompat.Builder(context, channel)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setContentIntent(open)
            .setAutoCancel(true)
            .build()
        runCatching { NotificationManagerCompat.from(context).notify(id, notification) }
    }
}

class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val result = goAsync()
        Thread {
            try { Reminders.fire(context, intent) } finally { result.finish() }
        }.start()
    }
}

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val app = context.applicationContext as? LifeQuestApp ?: return
        val result = goAsync()
        Thread {
            try { runBlocking { Reminders.reschedule(context, app.container) } } finally { result.finish() }
        }.start()
    }
}
