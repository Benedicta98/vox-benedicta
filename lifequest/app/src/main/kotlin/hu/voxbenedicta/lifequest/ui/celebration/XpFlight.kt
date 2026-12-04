package hu.voxbenedicta.lifequest.ui.celebration

import android.os.SystemClock
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlin.math.min

/**
 * Light that flies from the button a quest was just logged with into the "+XP" ribbon. The
 * quest card reports where the light starts; the celebration host reports that XP was earned. Only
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

    /** Quests were logged at these root positions ([color] of the logged size). */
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
