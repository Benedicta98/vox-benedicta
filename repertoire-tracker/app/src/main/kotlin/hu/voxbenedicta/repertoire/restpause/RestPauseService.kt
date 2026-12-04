package hu.voxbenedicta.repertoire.restpause

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import hu.voxbenedicta.repertoire.MainActivity
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.RepertoireApp
import hu.voxbenedicta.repertoire.data.restpause.RpLive
import hu.voxbenedicta.repertoire.domain.restpause.RpStepKind
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch

/**
 * Keeps a running Rest-Pause cycle exact while the screen is off: a foreground service (with
 * its ongoing notification and a live countdown drawn by the system) and a partial wake lock
 * while the clock runs, so the engine wakes up precisely at every boundary to sound the
 * signal. Nothing is kept when the cycle is paused or left.
 */
class RestPauseService : Service() {
    private var scope: CoroutineScope? = null
    private var wakeLock: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val app = applicationContext as? RepertoireApp ?: return START_NOT_STICKY
        val engine = app.container.restPause
        val first = engine.live.value
        if (first?.sitting == null || first.run.finished) {
            stopSelf()
            return START_NOT_STICKY
        }
        startInForeground(build(this, app, first))
        when (intent?.action) {
            ACTION_PAUSE -> app.container.appScope.launch { engine.pause() }
            ACTION_RESUME -> app.container.appScope.launch { engine.resume() }
            ACTION_SKIP -> app.container.appScope.launch { engine.skip() }
        }
        if (scope == null) {
            val s = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
            scope = s
            s.launch {
                engine.live
                    .map { l -> l?.let { Key(it.cycleId, it.run.index, it.run.running, it.run.waiting, it.run.finished, it.sitting != null) } to l }
                    .distinctUntilChanged { a, b -> a.first == b.first }
                    .collect { (_, l) ->
                        if (l?.sitting == null) {
                            stop()
                        } else {
                            holdWakeLock(l)
                            runCatching { NotificationManagerCompat.from(this@RestPauseService).notify(NOTIFICATION_ID, build(this@RestPauseService, app, l)) }
                        }
                    }
            }
        }
        return START_NOT_STICKY
    }

    private data class Key(val cycle: Long, val index: Int, val running: Boolean, val waiting: Boolean, val finished: Boolean, val sitting: Boolean)

    private fun startInForeground(n: Notification) {
        runCatching {
            val type = if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0
            ServiceCompat.startForeground(this, NOTIFICATION_ID, n, type)
        }
    }

    /** The CPU stays awake only while the clock runs (until the cycle's planned end, plus a margin). */
    private fun holdWakeLock(l: RpLive) {
        if (!l.run.running) {
            release()
            return
        }
        val app = applicationContext as RepertoireApp
        val remaining = l.run.view(app.container.time.elapsed()).remainingCycleMs
        val pm = getSystemService(POWER_SERVICE) as? PowerManager ?: return
        val lock = wakeLock ?: pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "RepertoireTracker:RestPause").also {
            it.setReferenceCounted(false)
            wakeLock = it
        }
        runCatching { lock.acquire((remaining + 5 * 60_000L).coerceIn(60_000L, 4 * 3600_000L)) }
    }

    private fun release() {
        runCatching { if (wakeLock?.isHeld == true) wakeLock?.release() }
    }

    private fun stop() {
        release()
        runCatching { ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE) }
        stopSelf()
    }

    override fun onDestroy() {
        release()
        scope?.cancel()
        scope = null
        super.onDestroy()
    }

    companion object {
        const val CHANNEL = "rest_pause"
        const val NOTIFICATION_ID = 4701
        private const val ACTION_PAUSE = "rp.pause"
        private const val ACTION_RESUME = "rp.resume"
        private const val ACTION_SKIP = "rp.skip"

        /** Starts the service while a sitting is open; it stops by itself afterwards. */
        fun sync(context: Context, live: RpLive?) {
            if (live?.sitting == null || live.run.finished) return
            runCatching {
                ensureChannel(context)
                androidx.core.content.ContextCompat.startForegroundService(context, Intent(context, RestPauseService::class.java))
            }
        }

        fun ensureChannel(context: Context) {
            if (Build.VERSION.SDK_INT < 26) return
            context.getSystemService(NotificationManager::class.java)?.createNotificationChannel(
                NotificationChannel(CHANNEL, context.getString(R.string.rp_channel), NotificationManager.IMPORTANCE_LOW).apply {
                    setShowBadge(false)
                    setSound(null, null)
                    enableVibration(false)
                },
            )
        }

        private fun action(context: Context, action: String, code: Int): PendingIntent = PendingIntent.getService(
            context, code, Intent(context, RestPauseService::class.java).setAction(action),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )

        internal fun build(context: Context, app: RepertoireApp, l: RpLive): Notification {
            ensureChannel(context)
            val c = app.container
            val now = c.time.elapsed()
            val v = l.run.view(now)
            val titles = c.overview.value.pieces.associate { it.id to it.title }
            val piece = v.pieceId?.let { titles[it] } ?: ""
            val step = v.step
            val title = when {
                step == null -> context.getString(R.string.rp_done_title)
                !l.run.running && !v.waiting -> context.getString(R.string.rp_notif_paused, piece)
                v.waiting -> context.getString(R.string.rp_notif_waiting)
                step.kind == RpStepKind.PRACTICE -> context.getString(R.string.rp_notif_practice, piece)
                step.kind == RpStepKind.REST -> context.getString(R.string.rp_notif_rest)
                else -> context.getString(R.string.rp_notif_piece_rest, piece)
            }
            val block = step?.let { l.run.plan.blocks[it.block] }
            val text = if (step != null && block != null && step.kind == RpStepKind.PRACTICE) {
                context.getString(R.string.rp_notif_segment, step.segment + 1, block.config.segments, (v.cycleFraction * 100).toInt())
            } else {
                context.getString(R.string.rp_notif_cycle, (v.cycleFraction * 100).toInt())
            }
            val open = PendingIntent.getActivity(
                context, 7,
                Intent(context, MainActivity::class.java).putExtra(MainActivity.EXTRA_OPEN_REST_PAUSE, true).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            )
            val b = NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(title)
                .setContentText(text)
                .setContentIntent(open)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            if (l.run.running && step != null) {
                // The system draws the countdown itself: exact without any update from the app.
                b.setUsesChronometer(true).setChronometerCountDown(true).setWhen(c.time.now() + v.remainingMs).setShowWhen(true)
            }
            if (step != null) {
                if (l.run.running) {
                    b.addAction(0, context.getString(R.string.rp_pause), action(context, ACTION_PAUSE, 1))
                } else if (!v.waiting) {
                    b.addAction(0, context.getString(R.string.rp_resume), action(context, ACTION_RESUME, 2))
                }
                b.addAction(0, context.getString(if (v.waiting) R.string.rp_next else R.string.rp_skip), action(context, ACTION_SKIP, 3))
            }
            return b.build()
        }
    }
}
