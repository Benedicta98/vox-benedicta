package hu.voxbenedicta.repertoire.util.perf

import android.app.Activity
import android.os.Debug
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import android.view.FrameMetrics
import android.view.Window
import hu.voxbenedicta.repertoire.domain.perf.FrameRing
import hu.voxbenedicta.repertoire.domain.perf.FrameStats
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** One reading of the meter. */
data class PerfSnapshot(
    val stats: FrameStats,
    val refreshHz: Float,
    val maxRefreshHz: Float,
    /** Java heap in use (MB). */
    val heapMb: Float,
    /** Native heap in use (MB) — bitmaps and render buffers live here. */
    val nativeMb: Float,
)

/**
 * Measures real rendered frames with the platform's frame metrics (the duration of every
 * frame the hardware renderer produced, input to swap). Nothing is estimated: when nothing
 * is drawn, nothing is counted. Runs only while the meter is shown or a measurement is taken.
 */
object FrameMonitor {
    private val live = FrameRing(600)
    private val session = FrameRing(4000)
    private var thread: HandlerThread? = null
    private var listener: Window.OnFrameMetricsAvailableListener? = null
    private var window: Window? = null
    private var liveSince = 0L
    private var sessionSince = 0L
    private val _snapshot = MutableStateFlow<PerfSnapshot?>(null)
    val snapshot: StateFlow<PerfSnapshot?> = _snapshot.asStateFlow()

    val running: Boolean get() = listener != null

    fun start(activity: Activity) {
        if (listener != null) return
        val t = HandlerThread("frame-metrics").also { it.start() }
        val l = Window.OnFrameMetricsAvailableListener { _, metrics, _ ->
            if (metrics.getMetric(FrameMetrics.FIRST_DRAW_FRAME) == 0L) {
                val ns = metrics.getMetric(FrameMetrics.TOTAL_DURATION)
                live.add(ns)
                session.add(ns)
            }
        }
        runCatching {
            activity.window.addOnFrameMetricsAvailableListener(l, Handler(t.looper))
            thread = t
            listener = l
            window = activity.window
            live.clear()
            liveSince = SystemClock.elapsedRealtimeNanos()
        }.onFailure { t.quitSafely() }
    }

    fun stop() {
        val w = window
        val l = listener
        if (w != null && l != null) runCatching { w.removeOnFrameMetricsAvailableListener(l) }
        thread?.quitSafely()
        thread = null
        listener = null
        window = null
    }

    /** The live meter: the frames since the previous call (about one second). */
    fun sampleLive(activity: Activity?): PerfSnapshot {
        val now = SystemClock.elapsedRealtimeNanos()
        val snap = snapshotOf(activity, live.snapshot(), now - liveSince)
        live.clear()
        liveSince = now
        _snapshot.value = snap
        return snap
    }

    /** Starts a measurement window (e.g. 15 seconds of normal use). */
    fun beginMeasurement() {
        session.clear()
        sessionSince = SystemClock.elapsedRealtimeNanos()
    }

    fun measurement(activity: Activity?): PerfSnapshot =
        snapshotOf(activity, session.snapshot(), SystemClock.elapsedRealtimeNanos() - sessionSince)

    private fun snapshotOf(activity: Activity?, frames: LongArray, windowNs: Long): PerfSnapshot {
        val (hz, max) = RefreshRate.current(activity)
        val rt = Runtime.getRuntime()
        return PerfSnapshot(
            stats = FrameStats.of(frames, windowNs.coerceAtLeast(1), hz),
            refreshHz = hz,
            maxRefreshHz = max,
            heapMb = (rt.totalMemory() - rt.freeMemory()) / 1_048_576f,
            nativeMb = Debug.getNativeHeapAllocatedSize() / 1_048_576f,
        )
    }
}
