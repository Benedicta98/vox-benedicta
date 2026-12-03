package hu.voxbenedicta.repertoire.domain.perf

import kotlin.math.ceil
import kotlin.math.roundToInt

/**
 * Statistics of real rendered frames (durations measured by the platform's frame metrics).
 * A frame is "janky" when it took longer than its vsync budget plus a small tolerance, i.e.
 * when it would have missed a refresh of the display.
 */
data class FrameStats(
    val frames: Int,
    /** Frames per second over the measured wall-clock window (capped by the display). */
    val fps: Float,
    val p50Ms: Float,
    val p95Ms: Float,
    val p99Ms: Float,
    val worstMs: Float,
    val jankPercent: Float,
    val budgetMs: Float,
) {
    /** A short verdict for the person reading the meter. */
    val verdict: Verdict
        get() = when {
            frames < 30 -> Verdict.TOO_FEW
            jankPercent <= 1f && p95Ms <= budgetMs * 1.05f -> Verdict.SMOOTH
            jankPercent <= 5f -> Verdict.MOSTLY_SMOOTH
            else -> Verdict.STUTTERING
        }

    enum class Verdict { TOO_FEW, SMOOTH, MOSTLY_SMOOTH, STUTTERING }

    companion object {
        /**
         * @param durationsNs total duration of each frame, oldest first
         * @param windowNs the wall-clock time the frames were collected over
         * @param refreshHz the display's refresh rate while measuring
         */
        fun of(durationsNs: LongArray, windowNs: Long, refreshHz: Float): FrameStats {
            val budget = 1000f / refreshHz.coerceAtLeast(1f)
            if (durationsNs.isEmpty()) return FrameStats(0, 0f, 0f, 0f, 0f, 0f, 0f, budget)
            val ms = durationsNs.map { it / 1_000_000f }.sorted()
            fun pct(p: Float): Float = ms[(ceil(p * ms.size).toInt() - 1).coerceIn(0, ms.size - 1)]
            val janky = ms.count { it > budget * 1.2f }
            val fps = if (windowNs > 0) (durationsNs.size * 1e9f / windowNs).coerceAtMost(refreshHz) else 0f
            return FrameStats(
                frames = ms.size,
                fps = (fps * 10).roundToInt() / 10f,
                p50Ms = pct(0.5f),
                p95Ms = pct(0.95f),
                p99Ms = pct(0.99f),
                worstMs = ms.last(),
                jankPercent = (janky * 1000f / ms.size).roundToInt() / 10f,
                budgetMs = budget,
            )
        }
    }
}

/** A fixed-size ring of frame durations; never allocates after construction. */
class FrameRing(val capacity: Int = 720) {
    private val data = LongArray(capacity)
    private var next = 0
    var size = 0
        private set

    @Synchronized
    fun add(ns: Long) {
        data[next] = ns
        next = (next + 1) % capacity
        if (size < capacity) size++
    }

    @Synchronized
    fun snapshot(): LongArray {
        val out = LongArray(size)
        val start = (next - size + capacity) % capacity
        for (i in 0 until size) out[i] = data[(start + i) % capacity]
        return out
    }

    @Synchronized
    fun clear() {
        size = 0
        next = 0
    }
}
