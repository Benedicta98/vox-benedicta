package hu.voxbenedicta.repertoire.ui.celebration

import android.os.SystemClock
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import hu.voxbenedicta.repertoire.data.repo.ChangeResult
import hu.voxbenedicta.repertoire.domain.model.ProgressTarget
import hu.voxbenedicta.repertoire.ui.universe.UniverseLayoutEngine
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * A piece's small constellation as the "+XP" ribbon shows it: a handful of stars, each
 * standing for an equal stretch of the piece and as bright as that stretch is learned.
 * [before] and [after] hold each star's brightness (0..1) around one change, so the stars
 * that gained light can flare as the XP arrives.
 */
class PieceGlint(val seed: Int, val before: FloatArray, val after: FloatArray) {
    val stars: Int get() = after.size

    /** Stars that became brighter, the most changed first. */
    fun ignited(): List<Int> = after.indices.filter { after[it] - before[it] > 0.004f }.sortedByDescending { after[it] - before[it] }

    companion object {
        /** 5 stars for a short piece, up to 11 for a long one. */
        fun starsFor(bars: Int): Int = (3 + sqrt(bars.coerceAtLeast(0).toFloat())).roundToInt().coerceIn(5, 11)

        private val WEIGHT = floatArrayOf(0f, 0.25f, 0.6f, 0.85f, 1f)

        fun weight(level: Int): Float = WEIGHT[level.coerceIn(0, 4)]

        /** Brightness of each of [n] stars: the mean weight of the bars it stands for. */
        fun fill(levels: IntArray, n: Int): FloatArray {
            val out = FloatArray(n)
            if (levels.isEmpty() || n <= 0) return out
            for (s in 0 until n) {
                val a = levels.size * s / n
                val b = (levels.size * (s + 1) / n).coerceAtLeast(a + 1).coerceAtMost(levels.size)
                var sum = 0f
                for (i in a until b) sum += weight(levels[i])
                out[s] = sum / (b - a)
            }
            return out
        }

        /** The glint of a change: null when no bar changed (transitions only, or nothing). */
        fun of(result: ChangeResult): PieceGlint? {
            val barDeltas = result.deltas.filter { it.target == ProgressTarget.BAR }
            if (barDeltas.isEmpty()) return null
            val bars = result.piece.progress.bars
            if (bars.size == 0) return null
            val after = IntArray(bars.size) { bars[it] }
            val before = after.copyOf()
            for (d in barDeltas) if (d.index in before.indices) before[d.index] = d.fromLevel
            val n = starsFor(after.size)
            return PieceGlint(UniverseLayoutEngine.seedOf(result.piece.composer, result.piece.fullTitle), fill(before, n), fill(after, n))
        }

        /** Two quick changes of the same piece read as one: from the first "before" to the last "after". */
        fun merge(earlier: PieceGlint?, later: PieceGlint?): PieceGlint? = when {
            later == null -> earlier
            earlier == null -> later
            earlier.seed == later.seed && earlier.stars == later.stars -> PieceGlint(later.seed, earlier.before, later.after)
            else -> later
        }
    }
}

/**
 * Light that flies from the bars a musician just learned into the "+XP" ribbon. The bar map
 * reports where the light starts; the celebration host reports that XP was earned. Only
 * when both happen within a moment of each other does a flight start, so light never flies
 * towards a ribbon that is not there. Main thread only.
 */
object XpFlights {
    class Flight(val id: Long, val from: List<Offset>, val color: Color)

    private const val WINDOW_MS = 1_200L
    private var seq = 0L
    private var pendingFrom: List<Offset> = emptyList()
    private var pendingColor: Color = Color.Unspecified
    private var pendingFromAt = Long.MIN_VALUE / 2
    private var pendingXpAt = Long.MIN_VALUE / 2

    private val _flights = MutableStateFlow<Flight?>(null)
    val flights: StateFlow<Flight?> = _flights

    /** Bars at these root positions just gained light ([color] of their new state). */
    fun fromBars(points: List<Offset>, color: Color, now: Long = SystemClock.uptimeMillis()) {
        if (points.isEmpty()) return
        if (now - pendingXpAt <= WINDOW_MS) {
            pendingXpAt = Long.MIN_VALUE / 2
            launch(points, color)
        } else {
            pendingFrom = points
            pendingColor = color
            pendingFromAt = now
        }
    }

    /** XP was just shown in the ribbon. */
    fun xpEarned(now: Long = SystemClock.uptimeMillis()) {
        if (pendingFrom.isNotEmpty() && now - pendingFromAt <= WINDOW_MS) {
            launch(pendingFrom, pendingColor)
            pendingFrom = emptyList()
        } else {
            pendingXpAt = now
        }
    }

    fun clear() {
        pendingFrom = emptyList()
        pendingXpAt = Long.MIN_VALUE / 2
        _flights.value = null
    }

    private fun launch(points: List<Offset>, color: Color) {
        _flights.value = Flight(++seq, points.subList(0, min(points.size, MAX_MOTES)), color)
    }

    const val MAX_MOTES = 6
}
