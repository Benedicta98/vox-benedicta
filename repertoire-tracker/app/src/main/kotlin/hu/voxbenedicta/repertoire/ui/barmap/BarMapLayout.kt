package hu.voxbenedicta.repertoire.ui.barmap

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import hu.voxbenedicta.repertoire.domain.settings.MapLayout
import kotlin.math.floor

/**
 * Pure geometry of the bar map (pixels). Columns snap to musically meaningful
 * counts (4, 8, 12, 16 …) so rows tend to line up with phrases.
 */
class BarMapGeometry(
    val totalBars: Int,
    val width: Float,
    targetTile: Float,
    val layout: MapLayout,
    val padding: Float,
) {
    val columns: Int
    val tile: Float
    val gapX: Float
    val gapY: Float
    val rows: Int
    val height: Float

    init {
        val usable = (width - padding * 2).coerceAtLeast(targetTile)
        val g = targetTile * 0.22f
        val raw = floor((usable + g) / (targetTile + g)).toInt().coerceAtLeast(1)
        columns = SNAP.lastOrNull { it <= raw } ?: raw.coerceAtLeast(1)
        gapX = g
        tile = (usable - (columns - 1) * gapX) / columns
        gapY = tile * 0.30f
        rows = if (totalBars == 0) 0 else (totalBars + columns - 1) / columns
        height = if (rows == 0) padding * 2 else padding * 2 + rows * tile + (rows - 1) * gapY
    }

    fun row(index: Int): Int = index / columns

    fun column(index: Int): Int {
        val r = index / columns
        val c = index % columns
        return if (layout == MapLayout.SNAKE && r % 2 == 1) columns - 1 - c else c
    }

    fun tileRect(index: Int): Rect {
        val left = padding + column(index) * (tile + gapX)
        val top = padding + row(index) * (tile + gapY)
        return Rect(left, top, left + tile, top + tile)
    }

    /** True when bar [index] and [index]+1 sit in the same row. */
    fun sameRow(index: Int): Boolean = row(index) == row(index + 1)

    /**
     * Rectangle(s) of the connector between bar [index] and [index]+1.
     * For a row break in ROWS layout two short stubs are returned (end and start of line).
     */
    fun bridgeRects(index: Int, thickness: Float): List<Rect> {
        val a = tileRect(index)
        val b = tileRect(index + 1)
        val half = thickness / 2
        return if (sameRow(index)) {
            val (left, right) = if (a.left < b.left) a.right to b.left else b.right to a.left
            val cy = a.center.y
            listOf(Rect(left - 1f, cy - half, right + 1f, cy + half))
        } else if (layout == MapLayout.SNAKE) {
            val cx = a.center.x
            listOf(Rect(cx - half, a.bottom - 1f, cx + half, b.top + 1f))
        } else {
            val stub = gapX * 0.75f
            listOf(
                Rect(a.right, a.center.y - half, a.right + stub, a.center.y + half),
                Rect(b.left - stub, b.center.y - half, b.left, b.center.y + half),
            )
        }
    }

    /** Bar index under the point, or null (gaps count as no bar). */
    fun hit(point: Offset, slop: Float = 0f): Int? {
        if (rows == 0) return null
        val x = point.x - padding
        val y = point.y - padding
        if (x < -slop || y < -slop) return null
        val col = floor((x + gapX / 2) / (tile + gapX)).toInt().coerceIn(0, columns - 1)
        val r = floor((y + gapY / 2) / (tile + gapY)).toInt().coerceIn(0, rows - 1)
        val c = if (layout == MapLayout.SNAKE && r % 2 == 1) columns - 1 - col else col
        val index = r * columns + c
        if (index !in 0 until totalBars) return null
        val rect = tileRect(index).inflate(slop + gapX / 2)
        return if (rect.contains(point)) index else null
    }

    /** Nearest bar to the point (used while dragging so gaps never interrupt a selection). */
    fun nearest(point: Offset): Int? {
        if (totalBars == 0) return null
        val r = floor((point.y - padding + gapY / 2) / (tile + gapY)).toInt().coerceIn(0, rows - 1)
        val col = floor((point.x - padding + gapX / 2) / (tile + gapX)).toInt().coerceIn(0, columns - 1)
        val c = if (layout == MapLayout.SNAKE && r % 2 == 1) columns - 1 - col else col
        return (r * columns + c).coerceIn(0, totalBars - 1)
    }

    /** Transition whose connector is under the point (with a generous touch target). */
    fun hitBridge(point: Offset, touch: Float): Int? {
        val bar = nearest(point) ?: return null
        for (i in listOf(bar - 1, bar)) {
            if (i < 0 || i >= totalBars - 1) continue
            if (bridgeRects(i, touch).any { it.contains(point) }) return i
        }
        return null
    }

    fun visibleRows(top: Float, bottom: Float): IntRange {
        if (rows == 0) return IntRange.EMPTY
        val first = floor((top - padding) / (tile + gapY)).toInt().coerceIn(0, rows - 1)
        val last = floor((bottom - padding) / (tile + gapY)).toInt().coerceIn(0, rows - 1)
        return first..last
    }

    companion object {
        val SNAP = listOf(1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32)
    }
}
