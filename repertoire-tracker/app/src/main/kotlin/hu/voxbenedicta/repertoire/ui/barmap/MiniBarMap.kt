package hu.voxbenedicta.repertoire.ui.barmap

import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.theme.stateColor
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.sqrt

/**
 * Non-interactive thumbnail of a bar map: fits every bar of the piece into the given box.
 */
@Composable
fun MiniBarMap(progress: PieceProgress, modifier: Modifier = Modifier, description: String = "") {
    val c = Rt.colors
    Canvas(modifier.semantics { if (description.isNotEmpty()) contentDescription = description }) {
        val n = progress.totalBars
        if (n == 0) return@Canvas
        // Largest square cell that fits all bars in the box.
        val area = size.width * size.height
        var cell = sqrt(area / n)
        var cols: Int
        var rows: Int
        while (true) {
            cols = max(1, floor(size.width / cell).toInt())
            rows = ceil(n / cols.toFloat()).toInt()
            if (rows * cell <= size.height || cell < 1.5f) break
            cell *= 0.96f
        }
        val gap = (cell * 0.18f).coerceAtMost(3f)
        val s = cell - gap
        val radius = CornerRadius(s * 0.25f)
        val usedWidth = cols * cell
        val x0 = (size.width - usedWidth) / 2f
        for (i in 0 until n) {
            val r = i / cols
            val col = i % cols
            drawRoundRect(
                c.stateColor(progress.bars[i]),
                topLeft = Offset(x0 + col * cell, r * cell),
                size = Size(s, s),
                cornerRadius = radius,
            )
        }
    }
}
