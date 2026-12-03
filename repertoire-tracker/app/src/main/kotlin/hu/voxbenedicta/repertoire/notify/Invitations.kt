package hu.voxbenedicta.repertoire.notify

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
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.MainActivity
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.RepertoireApp
import hu.voxbenedicta.repertoire.domain.milestone.PieceMilestones
import hu.voxbenedicta.repertoire.util.LocaleHelper
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import java.time.LocalDateTime
import java.time.ZoneId

/**
 * Optional, rare and gentle invitations. Off by default; the musician decides how often
 * (at most N per week, never two days in a row when N is small), when, and which kinds.
 * There is a quiet period, nothing is sent on a day with practice already documented,
 * and no message uses urgency, loss or time pressure.
 */
object Invitations {
    const val EXTRA_FROM_NOTIFICATION = "fromInvitation"
    private const val CHANNEL = "invitations"
    private const val REQUEST = 4242
    private const val KEY_SENT = "invitations.sent"
    private const val WEEK_MS = 7L * 86_400_000L

    fun channels(context: Context) {
        if (Build.VERSION.SDK_INT < 26) return
        val ctx = LocaleHelper.wrap(context)
        context.getSystemService(NotificationManager::class.java)
            ?.createNotificationChannel(NotificationChannel(CHANNEL, ctx.getString(R.string.channel_invitations), NotificationManager.IMPORTANCE_LOW))
    }

    fun canPost(context: Context): Boolean = Build.VERSION.SDK_INT < 33 ||
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    /** Plans (or cancels) the single daily check from the current settings. Idempotent. */
    fun reschedule(context: Context, container: AppContainer) {
        channels(context)
        val am = context.getSystemService(AlarmManager::class.java) ?: return
        val pi = pending(context)
        am.cancel(pi)
        val n = container.settings.current.notifications.sanitized()
        if (!n.enabled || !n.anyKind) return
        var minute = n.minuteOfDay
        if (n.isQuiet(minute)) minute = n.quietEnd
        val now = LocalDateTime.now()
        var at = now.toLocalDate().atTime(minute / 60, minute % 60)
        if (!at.isAfter(now)) at = at.plusDays(1)
        am.setWindow(AlarmManager.RTC_WAKEUP, at.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli(), 30 * 60_000L, pi)
    }

    private fun pending(context: Context): PendingIntent = PendingIntent.getBroadcast(
        context, REQUEST, Intent(context, InvitationReceiver::class.java),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    /** Pure decision: may an invitation be sent now? */
    fun allowed(sentTimes: List<Long>, now: Long, maxPerWeek: Int): Boolean {
        val recent = sentTimes.filter { now - it < WEEK_MS }
        if (recent.size >= maxPerWeek) return false
        val minGap = (7.0 / maxPerWeek.coerceAtLeast(1)).coerceAtLeast(1.0) * 86_400_000L * 0.9
        return recent.maxOrNull()?.let { now - it >= minGap } ?: true
    }

    internal fun fire(context: Context) {
        val app = context.applicationContext as? RepertoireApp ?: return
        val c = app.container
        val n = c.settings.current.notifications.sanitized()
        val ctx = LocaleHelper.wrap(context)
        runBlocking {
            try {
                if (!n.enabled || !n.anyKind || !canPost(context)) return@runBlocking
                val now = c.time.now()
                val minute = LocalDateTime.now().let { it.hour * 60 + it.minute }
                if (n.isQuiet(minute)) return@runBlocking
                val sent = c.settings.getString(KEY_SENT).orEmpty().split(',').mapNotNull { it.toLongOrNull() }
                if (!allowed(sent, now, n.maxPerWeek)) return@runBlocking
                val ov = c.overview.first { it.loaded }
                if (ov.pieces.none { !it.archived }) return@runBlocking
                // Practice already documented today: nothing to invite to.
                if (ov.today.practiceSecondsToday > 0 || ov.today.newLearnedToday + ov.today.newStableToday > 0) return@runBlocking
                val active = ov.pieces.filter { !it.archived }
                val near = active.mapNotNull { p -> PieceMilestones.next(p.stats)?.takeIf { it.barsNeeded in 1..5 }?.let { p to it } }.minByOrNull { it.second.barsNeeded }
                val favorite = active.filter { it.favorite }.maxByOrNull { it.lastPracticedAt ?: 0L }
                val learned30 = ov.activity.filter { it.epochDay >= ov.todayDate.toEpochDay() - 29 }.sumOf { it.newLearned }
                val options = buildList {
                    if (n.milestone && near != null) add(ctx.getString(R.string.inv_milestone_title) to ctx.getString(R.string.inv_milestone_text, near.first.fullTitle))
                    if (n.favorite && favorite != null) add(ctx.getString(R.string.inv_favorite_title) to ctx.getString(R.string.inv_favorite_text, favorite.fullTitle))
                    if (n.progress && learned30 >= 10) add(ctx.getString(R.string.inv_progress_title) to ctx.getString(R.string.inv_progress_text, learned30))
                    if (n.discovery) add(ctx.getString(R.string.inv_discovery_title) to ctx.getString(R.string.inv_discovery_text))
                    if (n.adventure) add(ctx.getString(R.string.inv_adventure_title) to ctx.getString(R.string.inv_adventure_text))
                }
                if (options.isEmpty()) return@runBlocking
                val (title, text) = options[Math.floorMod(ov.todayDate.toEpochDay(), options.size.toLong()).toInt()]
                post(context, title, text)
                c.settings.putString(KEY_SENT, (sent.filter { now - it < WEEK_MS } + now).joinToString(","))
            } finally {
                reschedule(context, c)
            }
        }
    }

    private fun post(context: Context, title: String, text: String) {
        val open = PendingIntent.getActivity(
            context, 0,
            Intent(context, MainActivity::class.java).putExtra(EXTRA_FROM_NOTIFICATION, true).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val notification = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setContentIntent(open)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
        runCatching { NotificationManagerCompat.from(context).notify(REQUEST, notification) }
    }
}

class InvitationReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val result = goAsync()
        Thread {
            try { Invitations.fire(context) } finally { result.finish() }
        }.start()
    }
}

class InvitationBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED && intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        val app = context.applicationContext as? RepertoireApp ?: return
        Invitations.reschedule(context, app.container)
    }
}
