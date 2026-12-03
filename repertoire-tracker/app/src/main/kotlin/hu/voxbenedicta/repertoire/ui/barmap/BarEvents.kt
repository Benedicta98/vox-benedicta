package hu.voxbenedicta.repertoire.ui.barmap

import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.LevelArray
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import kotlin.math.min

/**
 * The micro-events of the bar map. Each one has its own short animation, sound and haptic,
 * ranked so that when many bars change at once only the most significant event speaks.
 * All of them are short: the longest (stage-ready) lasts about a second and a half and
 * never blocks a tap.
 */
enum class BarEvent(val rank: Int, val durationMs: Long) {
    /** A bar started: a quiet ring. */
    LEARNING(0, 640),

    /** A bar learned: the tile activates, a wave of light runs across it, gold dust rises. */
    LEARNED(1, 980),

    /** A transition stabilized: a bridge of light builds from one bar to the next. */
    BRIDGE(2, 1050),

    /** A bar stabilized: light converges and the tile sets like a cut crystal. */
    STABLE(3, 1150),

    /** Ready for the stage: rays, a pillar of light and a star crown. */
    PERFORMANCE_READY(4, 1550),
}

/** What one update of a piece's map brought, by kind of event (indices in bar order). */
class BarEventBatch(val bars: Map<BarEvent, List<Int>>, val bridges: List<Int>) {
    val isEmpty: Boolean get() = bars.isEmpty() && bridges.isEmpty()

    /** The single most significant event: it alone gets the sound and the haptic. */
    val top: BarEvent?
        get() {
            var best: BarEvent? = null
            for (e in bars.keys) if (best == null || e.rank > best.rank) best = e
            if (bridges.isNotEmpty() && (best == null || BarEvent.BRIDGE.rank > best.rank)) best = BarEvent.BRIDGE
            return best
        }

    val count: Int get() = bars.values.sumOf { it.size } + bridges.size

    /** Bars that rose to a learned state or beyond (these send light to the progress bar). */
    fun gainBars(limit: Int): List<Int> =
        bars.entries.filter { it.key.rank >= BarEvent.LEARNED.rank }
            .sortedByDescending { it.key.rank }
            .flatMap { it.value }
            .take(limit)
}

object BarEvents {
    /** The event of one bar going from [from] to [to], or null (no rise, or a fall). */
    fun forBar(from: Int, to: Int): BarEvent? {
        if (to <= from) return null
        return when (BarState.fromLevel(to)) {
            BarState.NOT_STARTED -> null
            BarState.LEARNING -> BarEvent.LEARNING
            BarState.LEARNED -> BarEvent.LEARNED
            BarState.STABLE -> BarEvent.STABLE
            BarState.PERFORMANCE_READY -> BarEvent.PERFORMANCE_READY
        }
    }

    /** A bridge event only when a transition becomes stable. */
    fun forBridge(from: Int, to: Int): BarEvent? =
        if (to > from && TransitionState.fromLevel(to) == TransitionState.STABLE) BarEvent.BRIDGE else null

    /** How long a tile animates for a change [from] → [to] (a fall only fades its colour). */
    fun barDuration(from: Int, to: Int): Long = forBar(from, to)?.durationMs ?: BASE_MS

    fun bridgeDuration(from: Int, to: Int): Long = forBridge(from, to)?.durationMs ?: BASE_MS

    const val BASE_MS = 700L

    fun classify(prevBars: IntArray, nextBars: LevelArray, prevBridges: IntArray, nextBridges: LevelArray): BarEventBatch {
        val bars = LinkedHashMap<BarEvent, MutableList<Int>>()
        for (i in 0 until min(prevBars.size, nextBars.size)) {
            val e = forBar(prevBars[i], nextBars[i]) ?: continue
            bars.getOrPut(e) { ArrayList() }.add(i)
        }
        val bridges = ArrayList<Int>()
        for (i in 0 until min(prevBridges.size, nextBridges.size)) {
            if (forBridge(prevBridges[i], nextBridges[i]) != null) bridges += i
        }
        return BarEventBatch(bars, bridges)
    }
}
