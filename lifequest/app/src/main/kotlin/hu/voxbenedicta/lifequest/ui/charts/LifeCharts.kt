package hu.voxbenedicta.lifequest.ui.charts

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.lifequest.domain.stats.DayTotal
import hu.voxbenedicta.lifequest.ui.theme.Rt
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.sin

data class RadarAxis(val label: String, val value: Float, val color: Color)

/** Radar of life areas (values 0…1 against the largest area). Touch an axis to read it. */
@Composable
fun RadarChart(axes: List<RadarAxis>, modifier: Modifier = Modifier, accent: Color = Rt.colors.teal, description: String = "") {
    val c = Rt.colors
    val measurer = rememberTextMeasurer()
    val labelStyle = MaterialTheme.typography.labelSmall.copy(color = c.textSecondary)
    var selected by remember(axes) { mutableStateOf<Int?>(null) }
    Box(modifier.semantics { contentDescription = description }) {
        Canvas(Modifier.fillMaxSize().pointerInput(axes) {
            detectTapGestures { p ->
                if (axes.isEmpty()) return@detectTapGestures
                val cx = size.width / 2f; val cy = size.height / 2f
                val a = (Math.toDegrees(kotlin.math.atan2((p.y - cy).toDouble(), (p.x - cx).toDouble())) + 90 + 360) % 360
                val step = 360.0 / axes.size
                selected = (((a + step / 2) / step).toInt()) % axes.size
            }
        }) {
            val n = axes.size
            if (n < 3) return@Canvas
            val r = size.minDimension / 2 * 0.62f
            val center = Offset(size.width / 2, size.height / 2)
            fun pt(i: Int, f: Float): Offset {
                val a = (2 * PI * i / n - PI / 2).toFloat()
                return Offset(center.x + cos(a) * r * f, center.y + sin(a) * r * f)
            }
            for (ring in 1..4) {
                val path = Path()
                for (i in 0 until n) { val p = pt(i, ring / 4f); if (i == 0) path.moveTo(p.x, p.y) else path.lineTo(p.x, p.y) }
                path.close()
                drawPath(path, c.outline.copy(alpha = 0.6f), style = Stroke(1f))
            }
            for (i in 0 until n) drawLine(c.outline.copy(alpha = 0.6f), center, pt(i, 1f), strokeWidth = 1f)
            val shape = Path()
            for (i in 0 until n) { val p = pt(i, axes[i].value.coerceIn(0.04f, 1f)); if (i == 0) shape.moveTo(p.x, p.y) else shape.lineTo(p.x, p.y) }
            shape.close()
            drawPath(shape, accent.copy(alpha = 0.18f))
            drawPath(shape, accent, style = Stroke(2.dp.toPx()))
            for (i in 0 until n) {
                val p = pt(i, axes[i].value.coerceIn(0.04f, 1f))
                drawCircle(c.surface, 6.dp.toPx(), p)
                drawCircle(axes[i].color, if (selected == i) 6.dp.toPx() else 4.dp.toPx(), p)
                val label = measurer.measure(axes[i].label, labelStyle, maxLines = 1)
                val lp = pt(i, 1.2f)
                val x = (lp.x - label.size.width / 2f).coerceIn(0f, size.width - label.size.width)
                val y = (lp.y - label.size.height / 2f).coerceIn(0f, size.height - label.size.height)
                drawText(label, topLeft = Offset(x, y))
            }
        }
        selected?.let { i ->
            Text("${axes[i].label}: ${(axes[i].value * 100).toInt()}%", style = MaterialTheme.typography.labelMedium, color = c.textPrimary, modifier = Modifier.align(Alignment.BottomCenter))
        }
    }
}

/**
 * Activity heatmap (weeks as columns, Monday first). Empty days use the neutral surface
 * tone — never red, never "missed". Tap a cell to read its XP.
 */
@Composable
fun Heatmap(days: List<DayTotal>, color: Color, modifier: Modifier = Modifier, format: @Composable (DayTotal) -> String) {
    val c = Rt.colors
    var selected by remember(days) { mutableStateOf<DayTotal?>(null) }
    val max = max(1, days.maxOfOrNull { it.xp } ?: 1)
    Column(modifier) {
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val density = LocalDensity.current
            val weeks = (days.size + 6) / 7
            val cellW = with(density) { (maxWidth.toPx() / weeks.coerceAtLeast(1)) }
            val cell = (cellW * 0.82f)
            val heightDp = with(density) { (cellW * 7).toDp() }
            Canvas(
                Modifier.fillMaxWidth().height(heightDp).pointerInput(days) {
                    detectTapGestures { p ->
                        val col = (p.x / cellW).toInt(); val row = (p.y / cellW).toInt()
                        selected = days.getOrNull(col * 7 + row)
                    }
                },
            ) {
                days.forEachIndexed { i, d ->
                    val col = i / 7; val row = i % 7
                    val f = d.xp.toFloat() / max
                    val fill = if (d.xp == 0) c.surfaceHighest else color.copy(alpha = 0.25f + 0.75f * f)
                    drawRoundRect(fill, Offset(col * cellW, row * cellW), Size(cell, cell), CornerRadius(cell * 0.25f))
                    if (selected == d) drawRoundRect(c.textPrimary, Offset(col * cellW, row * cellW), Size(cell, cell), CornerRadius(cell * 0.25f), style = Stroke(1.5.dp.toPx()))
                }
            }
        }
        Spacer(Modifier.height(6.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(selected?.let { format(it) } ?: "", style = MaterialTheme.typography.labelMedium, color = c.textPrimary, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
            listOf(0f, 0.33f, 0.66f, 1f).forEach { f ->
                Canvas(Modifier.size(12.dp)) { drawRoundRect(if (f == 0f) c.surfaceHighest else color.copy(alpha = 0.25f + 0.75f * f), cornerRadius = CornerRadius(3.dp.toPx())) }
                Spacer(Modifier.width(3.dp))
            }
        }
    }
}

