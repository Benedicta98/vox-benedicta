package hu.voxbenedicta.repertoire.ui.charts

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.DrawScope
import hu.voxbenedicta.repertoire.ui.cosmos.LocalWorld
import hu.voxbenedicta.repertoire.ui.cosmos.RelicShape
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.theme.RtColors
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * Chart colors: the bar-state hues stepped for chart use (validated for CVD separation
 * and contrast on both surfaces), plus a fixed categorical order for per-piece series.
 */
object ChartPalette {
    fun learned(c: RtColors) = if (c.isDark) Color(0xFFC4961C) else Color(0xFFB98A0F)
    fun stable(c: RtColors) = if (c.isDark) Color(0xFF0EA27A) else Color(0xFF0F8A6A)
    fun performance(c: RtColors) = if (c.isDark) Color(0xFFA35AF0) else Color(0xFF9333EA)
    fun single(c: RtColors) = if (c.isDark) Color(0xFF338CED) else Color(0xFF257DE0)

    private val dark = listOf(0xFF338CED, 0xFFE76624, 0xFF00A888, 0xFFD28E05, 0xFFE24D8B, 0xFF0AAC23, 0xFF9887EF)
    private val light = listOf(0xFF257DE0, 0xFFF47230, 0xFF00B894, 0xFFF2A600, 0xFFEE7FAC, 0xFF008A17, 0xFF6A4CE2)

    /** Fixed order, never cycled: callers fold everything past [MAX_CATEGORIES] into "Other". */
    fun categorical(c: RtColors, index: Int): Color = Color((if (c.isDark) dark else light)[index])
    fun other(c: RtColors): Color = if (c.isDark) Color(0xFF5B6478) else Color(0xFF9AA3B5)
    const val MAX_CATEGORIES = 7
}

@Immutable
data class ChartSeries(val name: String, val color: Color, val values: List<Float?>)

/** Round axis maximum + tick step ("nice numbers"). */
internal fun niceScale(maxValue: Float, ticks: Int = 4): Pair<Float, Float> {
    if (maxValue <= 0f) return 1f to 0.25f
    val rough = maxValue / ticks
    val mag = 10.0.pow(floor(log10(rough.toDouble()))).toFloat()
    val norm = rough / mag
    val step = when {
        norm <= 1f -> 1f
        norm <= 2f -> 2f
        norm <= 2.5f -> 2.5f
        norm <= 5f -> 5f
        else -> 10f
    } * mag
    return ceil(maxValue / step) * step to step
}

internal fun formatTick(v: Float): String = when {
    v >= 10_000 -> "${(v / 1000).roundToInt()}K"
    v == floor(v) -> "%,d".format(v.toLong())
    else -> "%.1f".format(v)
}

/** Recessive dotted grid line; the baseline is a fine gilded rule. */
internal fun DrawScope.gridLine(y: Float, x0: Float, x1: Float, color: Color, baseline: Boolean, metal: Color) {
    if (baseline) {
        drawLine(
            Brush.horizontalGradient(listOf(metal.copy(alpha = 0.85f), metal.copy(alpha = 0.25f)), x0, x1),
            Offset(x0, y), Offset(x1, y), strokeWidth = 1.2.dp.toPx(),
        )
        // A small lozenge marks the origin of the axis.
        val r = 2.6.dp.toPx()
        drawPath(Path().apply { moveTo(x0, y - r); lineTo(x0 + r, y); lineTo(x0, y + r); lineTo(x0 - r, y); close() }, metal)
    } else {
        drawLine(color.copy(alpha = 0.5f), Offset(x0, y), Offset(x1, y), strokeWidth = 1f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(2.dp.toPx(), 4.dp.toPx())))
    }
}

@Composable
fun ChartLegend(items: List<Pair<String, Color>>, lineKey: Boolean = false, modifier: Modifier = Modifier) {
    val c = Rt.colors
    @OptIn(ExperimentalLayoutApi::class)
    FlowRow(modifier, horizontalArrangement = Arrangement.spacedBy(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        items.forEach { (name, color) ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier
                        .size(width = if (lineKey) 14.dp else 10.dp, height = if (lineKey) 3.dp else 10.dp)
                        .clip(RoundedCornerShape(2.dp))
                        .background(color),
                )
                Spacer(Modifier.width(6.dp))
                Text(name, style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
            }
        }
    }
}

@Composable
private fun Tooltip(title: String, rows: List<Triple<String, String, Color>>, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val metal = metalTone(LocalWorld.current, c)
    val shape = RelicShape(8.dp)
    Column(
        modifier
            .widthIn(max = 220.dp)
            .clip(shape)
            .background(Brush.verticalGradient(listOf(c.surfaceHighest, c.surfaceRaised)))
            .border(1.dp, Brush.linearGradient(listOf(metal, metal.copy(alpha = 0.35f))), shape)
            .padding(horizontal = 12.dp, vertical = 8.dp),
    ) {
        Text(title, style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
        rows.forEach { (name, value, color) ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(width = 10.dp, height = 2.dp).background(color))
                Spacer(Modifier.width(6.dp))
                Text(value, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                Spacer(Modifier.width(6.dp))
                Text(name, style = MaterialTheme.typography.labelSmall, color = c.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

/** Tracks the scrub position (x in px) while a finger is down; null otherwise. */
private fun Modifier.scrub(onScrub: (Float?) -> Unit): Modifier = pointerInput(Unit) {
    awaitEachGesture {
        val down = awaitFirstDown()
        onScrub(down.position.x)
        while (true) {
            val event = awaitPointerEvent()
            val change = event.changes.firstOrNull { it.id == down.id } ?: break
            if (!change.pressed) break
            // Only claim horizontal moves so vertical scrolling still works.
            val delta = change.position - change.previousPosition
            if (abs(delta.x) > abs(delta.y)) change.consume()
            onScrub(change.position.x)
        }
        onScrub(null)
    }
}

/**
 * Line chart with recessive grid, 2 px lines, end dots with a surface ring and a
 * crosshair tooltip listing every series at the touched x.
 */
@Composable
fun LineChart(
    series: List<ChartSeries>,
    xLabels: List<String>,
    modifier: Modifier = Modifier,
    valueFormat: (Float) -> String = ::formatTick,
    areaUnderFirst: Boolean = true,
    description: String = "",
) {
    val c = Rt.colors
    val metal = metalTone(LocalWorld.current, c)
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val axisStyle = MaterialTheme.typography.labelSmall.copy(color = c.textTertiary)
    var scrubX by remember { mutableStateOf<Float?>(null) }
    val n = series.maxOfOrNull { it.values.size } ?: 0
    val maxV = series.flatMap { it.values }.filterNotNull().maxOrNull() ?: 0f
    val (top, step) = niceScale(maxV)
    val reveal = rememberChartReveal(series)

    BoxWithConstraints(modifier.semantics { contentDescription = description }) {
        val widthPx = constraints.maxWidth.toFloat()
        val leftPad = with(density) { 36.dp.toPx() }
        val rightPad = with(density) { 10.dp.toPx() }
        val plotW = widthPx - leftPad - rightPad
        fun xOf(i: Int) = leftPad + if (n <= 1) plotW / 2 else plotW * i / (n - 1)
        val idx = scrubX?.let { x -> if (n <= 1) 0 else ((x - leftPad) / plotW * (n - 1)).roundToInt().coerceIn(0, n - 1) }

        Canvas(Modifier.fillMaxSize().scrub { scrubX = it }) {
            val bottomPad = 22.dp.toPx()
            val plotH = size.height - bottomPad - 6.dp.toPx()
            val top0 = 6.dp.toPx()
            fun yOf(v: Float) = top0 + plotH * (1f - v / top)
            // grid + ticks
            var t = 0f
            while (t <= top + 0.001f) {
                val y = yOf(t)
                gridLine(y, leftPad, size.width - rightPad, c.outlineStrong, t == 0f, metal)
                val layout = measurer.measure(formatTick(t), axisStyle)
                drawText(layout, topLeft = Offset(leftPad - layout.size.width - 6.dp.toPx(), y - layout.size.height / 2f))
                t += step
            }
            // x labels: first, middle, last
            if (n > 0 && xLabels.isNotEmpty()) {
                val picks = listOf(0, (n - 1) / 2, n - 1).distinct()
                picks.forEach { i ->
                    val label = xLabels.getOrNull(i) ?: return@forEach
                    val layout = measurer.measure(label, axisStyle)
                    val x = (xOf(i) - layout.size.width / 2f).coerceIn(leftPad - 10f, size.width - layout.size.width.toFloat())
                    drawText(layout, topLeft = Offset(x, size.height - bottomPad + 6.dp.toPx()))
                }
            }
            val k = reveal.value
            val revealX = if (k >= 1f) size.width else leftPad + plotW * k
            clipRect(right = revealX) {
            series.forEachIndexed { sIdx, s ->
                val path = Path()
                var started = false
                var lastPoint: Offset? = null
                s.values.forEachIndexed { i, v ->
                    if (v == null) {
                        started = false; return@forEachIndexed
                    }
                    val p = Offset(xOf(i), yOf(v))
                    if (!started) path.moveTo(p.x, p.y) else path.lineTo(p.x, p.y)
                    started = true
                    lastPoint = p
                }
                if (sIdx == 0 && areaUnderFirst && s.values.all { it != null } && n > 1) {
                    val area = Path().apply {
                        addPath(path)
                        lineTo(xOf(n - 1), yOf(0f))
                        lineTo(xOf(0), yOf(0f))
                        close()
                    }
                    drawPath(area, androidx.compose.ui.graphics.Brush.verticalGradient(listOf(s.color.copy(alpha = 0.16f), s.color.copy(alpha = 0f)), startY = top0, endY = top0 + plotH))
                }
                // A soft beam of light under the line, then the line itself.
                drawPath(
                    path, s.color.copy(alpha = 0.28f * c.glow + 0.06f),
                    style = Stroke(6.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round),
                    blendMode = if (c.isDark) BlendMode.Plus else BlendMode.SrcOver,
                )
                drawPath(path, s.color, style = Stroke(2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
                // Star markers on sparse series; a bright star at the end.
                if (n in 2..16) {
                    s.values.forEachIndexed { i, v ->
                        if (v != null && i != n - 1) starPoint(Offset(xOf(i), yOf(v)), 1.6.dp.toPx(), s.color, halo = 0.25f * c.glow, spikes = false)
                    }
                }
                if (k >= 1f) lastPoint?.let {
                    drawCircle(c.surface, radius = 5.dp.toPx(), center = it)
                    starPoint(it, 3.dp.toPx(), s.color, halo = 0.55f * c.glow + 0.1f)
                }
            }
            }
            // While the line runs in, a bright head leads each series.
            if (k < 1f && n > 1) {
                val fi = ChartMotion.head(k, n)
                val i0 = fi.toInt().coerceIn(0, n - 1)
                val i1 = (i0 + 1).coerceAtMost(n - 1)
                series.forEach { s ->
                    val v0 = s.values.getOrNull(i0) ?: return@forEach
                    val v1 = s.values.getOrNull(i1) ?: v0
                    val p = Offset(revealX, yOf(v0 + (v1 - v0) * (fi - i0)))
                    starPoint(p, 3.4.dp.toPx(), s.color, halo = 0.7f * c.glow + 0.15f)
                }
            }
            if (idx != null) {
                val x = xOf(idx)
                drawLine(Brush.verticalGradient(listOf(Color.Transparent, metal, Color.Transparent), top0, top0 + plotH), Offset(x, top0), Offset(x, top0 + plotH), strokeWidth = 1.dp.toPx())
                series.forEach { s ->
                    s.values.getOrNull(idx)?.let { v ->
                        drawCircle(c.surface, radius = 6.dp.toPx(), center = Offset(x, yOf(v)))
                        drawCircle(s.color, radius = 4.dp.toPx(), center = Offset(x, yOf(v)))
                    }
                }
            }
        }
        if (idx != null) {
            val x = xOf(idx)
            val tipX = with(density) { (if (x > widthPx / 2) x - 200.dp.toPx() else x + 10.dp.toPx()).roundToInt() }
            Tooltip(
                title = xLabels.getOrNull(idx) ?: "",
                rows = series.map { s -> Triple(s.name, s.values.getOrNull(idx)?.let(valueFormat) ?: "–", s.color) },
                modifier = Modifier.offset { IntOffset(tipX.coerceAtLeast(0), 0) },
            )
        }
    }
}

/**
 * Grouped columns (≤ 24 dp thick, 4 dp rounded data end, square at the baseline,
 * 2 dp surface gap between neighbours). Touch a group to see its values.
 */
@Composable
fun ColumnChart(
    series: List<ChartSeries>,
    xLabels: List<String>,
    modifier: Modifier = Modifier,
    valueFormat: (Float) -> String = ::formatTick,
    description: String = "",
) {
    val c = Rt.colors
    val metal = metalTone(LocalWorld.current, c)
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val axisStyle = MaterialTheme.typography.labelSmall.copy(color = c.textTertiary)
    var scrubX by remember { mutableStateOf<Float?>(null) }
    val n = xLabels.size
    val maxV = series.flatMap { it.values }.filterNotNull().maxOrNull() ?: 0f
    val (top, step) = niceScale(maxV)
    val reveal = rememberChartReveal(series)

    BoxWithConstraints(modifier.semantics { contentDescription = description }) {
        val widthPx = constraints.maxWidth.toFloat()
        val leftPad = with(density) { 36.dp.toPx() }
        val plotW = widthPx - leftPad - with(density) { 6.dp.toPx() }
        val band = if (n == 0) 0f else plotW / n
        val idx = scrubX?.let { ((it - leftPad) / band).toInt().coerceIn(0, max(0, n - 1)) }

        Canvas(Modifier.fillMaxSize().scrub { scrubX = it }) {
            val bottomPad = 22.dp.toPx()
            val top0 = 6.dp.toPx()
            val plotH = size.height - bottomPad - top0
            fun yOf(v: Float) = top0 + plotH * (1f - v / top)
            var t = 0f
            while (t <= top + 0.001f) {
                val y = yOf(t)
                gridLine(y, leftPad, size.width, c.outlineStrong, t == 0f, metal)
                val layout = measurer.measure(formatTick(t), axisStyle)
                drawText(layout, topLeft = Offset(leftPad - layout.size.width - 6.dp.toPx(), y - layout.size.height / 2f))
                t += step
            }
            val gap = 2.dp.toPx()
            val k = series.size.coerceAtLeast(1)
            val barW = min(24.dp.toPx(), (band * 0.7f - gap * (k - 1)) / k).coerceAtLeast(2f)
            val groupW = barW * k + gap * (k - 1)
            // Thin the x labels until they never overlap (long Hungarian dates, large text).
            val widest = xLabels.maxOfOrNull { measurer.measure(it, axisStyle).size.width } ?: 0
            val labelEvery = max(max(1, ceil(n / 7f).toInt()), ceil((widest + 8.dp.toPx()) / band.coerceAtLeast(1f)).toInt())
            for (i in 0 until n) {
                val gx = leftPad + band * i + (band - groupW) / 2
                if (idx == i) {
                    drawRect(
                        Brush.verticalGradient(listOf(metal.copy(alpha = 0f), metal.copy(alpha = 0.16f)), top0, top0 + plotH),
                        Offset(leftPad + band * i, top0), Size(band, plotH),
                    )
                }
                val grown = ChartMotion.columnShare(reveal.value, i, n)
                series.forEachIndexed { s, ser ->
                    val v = (ser.values.getOrNull(i) ?: return@forEachIndexed) * grown
                    if (v <= 0f) return@forEachIndexed
                    val x = gx + s * (barW + gap)
                    val y = yOf(v)
                    val h = yOf(0f) - y
                    val r = min(4.dp.toPx(), min(barW / 2, h))
                    val rr = RoundRect(
                        left = x, top = y, right = x + barW, bottom = yOf(0f),
                        topLeftCornerRadius = CornerRadius(r), topRightCornerRadius = CornerRadius(r),
                        bottomLeftCornerRadius = CornerRadius.Zero, bottomRightCornerRadius = CornerRadius.Zero,
                    )
                    // A column of light: brighter crown, deeper base and a glowing cap.
                    drawPath(
                        Path().apply { addRoundRect(rr) },
                        Brush.verticalGradient(
                            listOf(androidx.compose.ui.graphics.lerp(ser.color, Color.White, 0.25f), ser.color, androidx.compose.ui.graphics.lerp(ser.color, Color.Black, 0.25f)),
                            y, yOf(0f),
                        ),
                    )
                    if (h > 3.dp.toPx()) {
                        drawCircle(
                            Brush.radialGradient(listOf(ser.color.copy(alpha = 0.45f * c.glow), Color.Transparent), Offset(x + barW / 2, y), barW),
                            barW, Offset(x + barW / 2, y),
                        )
                        drawLine(Color.White.copy(alpha = 0.6f), Offset(x + r * 0.6f, y + 0.8.dp.toPx()), Offset(x + barW - r * 0.6f, y + 0.8.dp.toPx()), strokeWidth = 1.dp.toPx())
                    }
                }
                if (i % labelEvery == 0) {
                    val layout = measurer.measure(xLabels[i], axisStyle)
                    val lx = (leftPad + band * i + band / 2 - layout.size.width / 2f).coerceIn(leftPad - 8f, size.width - layout.size.width)
                    drawText(layout, topLeft = Offset(lx, size.height - bottomPad + 6.dp.toPx()))
                }
            }
        }
        if (idx != null && n > 0) {
            val x = leftPad + band * idx + band / 2
            val tipX = with(density) { (if (x > widthPx / 2) x - 200.dp.toPx() else x + 10.dp.toPx()).roundToInt() }
            Tooltip(
                title = xLabels[idx],
                rows = series.map { s -> Triple(s.name, s.values.getOrNull(idx)?.let(valueFormat) ?: "–", s.color) },
                modifier = Modifier.offset { IntOffset(tipX.coerceAtLeast(0), 0) },
            )
        }
    }
}

/**
 * How charts draw themselves in: a line runs in from the left with a bright head, columns
 * grow from the baseline one after another, a donut sweeps round. Pure, so it can be tested.
 */
object ChartMotion {
    const val MILLIS = 900

    /** How far column [i] of [n] has grown at reveal [k] (0..1): a wave from left to right. */
    fun columnShare(k: Float, i: Int, n: Int): Float {
        if (k >= 1f) return 1f
        val start = if (n <= 1) 0f else 0.4f * i / (n - 1)
        val x = ((k - start) / 0.6f).coerceIn(0f, 1f)
        return 1f - (1f - x) * (1f - x) * (1f - x)
    }

    /** The angle (degrees) a donut has swept at reveal [k]. */
    fun sweep(k: Float): Float = 360f * (1f - (1f - k.coerceIn(0f, 1f)).let { it * it })

    /** Where the head of a line of [n] points is at reveal [k], as a fractional index. */
    fun head(k: Float, n: Int): Float = if (n <= 1) 0f else k.coerceIn(0f, 1f) * (n - 1)
}

/** The reveal of a chart showing [key]; again when [key] changes, at once without motion. */
@Composable
internal fun rememberChartReveal(key: Any?): androidx.compose.animation.core.Animatable<Float, androidx.compose.animation.core.AnimationVector1D> {
    val play = Rt.fx.motion && Rt.prefs.animations
    val a = remember(key) { androidx.compose.animation.core.Animatable(if (play) 0f else 1f) }
    androidx.compose.runtime.LaunchedEffect(key, play) {
        if (play) a.animateTo(1f, androidx.compose.animation.core.tween(ChartMotion.MILLIS, easing = androidx.compose.animation.core.FastOutSlowInEasing)) else a.snapTo(1f)
    }
    return a
}

@Immutable
data class Slice(val label: String, val value: Float, val color: Color)

/** Donut with 2 dp surface gaps; tap a segment to emphasise it. Center shows the total or the selection. */
@Composable
fun DonutChart(
    slices: List<Slice>,
    centerTitle: String,
    centerValue: String,
    modifier: Modifier = Modifier,
    valueFormat: (Float) -> String = ::formatTick,
) {
    val c = Rt.colors
    val metal = metalTone(LocalWorld.current, c)
    var selected by remember(slices) { mutableStateOf<Int?>(null) }
    val total = slices.sumOf { it.value.toDouble() }.toFloat()
    val reveal = rememberChartReveal(slices)
    Box(modifier, contentAlignment = Alignment.Center) {
        Canvas(
            Modifier
                .fillMaxSize()
                .pointerInput(slices) {
                    awaitEachGesture {
                        val down = awaitFirstDown()
                        val center = Offset(size.width / 2f, size.height / 2f)
                        val d = down.position - center
                        val r = sqrt(d.x * d.x + d.y * d.y)
                        val outer = min(size.width, size.height) / 2f
                        if (r < outer * 0.55f || r > outer || total <= 0f) {
                            selected = null; return@awaitEachGesture
                        }
                        val angle = (atan2(d.y, d.x) * 180f / PI.toFloat() + 90f + 360f) % 360f
                        var acc = 0f
                        for ((i, s) in slices.withIndex()) {
                            val sweep = s.value / total * 360f
                            if (angle >= acc && angle < acc + sweep) {
                                selected = if (selected == i) null else i
                                break
                            }
                            acc += sweep
                        }
                    }
                },
        ) {
            if (total <= 0f) return@Canvas
            val stroke = size.minDimension * 0.16f
            val inset = stroke / 2 + if (selected != null) 4.dp.toPx() else 0f
            val arcSize = Size(size.minDimension - inset * 2, size.minDimension - inset * 2)
            val topLeft = Offset((size.width - arcSize.width) / 2, (size.height - arcSize.height) / 2)
            val gapDeg = if (slices.size > 1) (2.dp.toPx() / (arcSize.width / 2)) * 180f / PI.toFloat() else 0f
            val mid = Offset(size.width / 2, size.height / 2)
            // Gilded limb outside, a fine inner rule inside.
            drawCircle(metal.copy(alpha = 0.55f), size.minDimension / 2 - 0.8.dp.toPx(), mid, style = Stroke(1.dp.toPx()))
            drawCircle(metal.copy(alpha = 0.3f), arcSize.width / 2 - stroke * 0.75f, mid, style = Stroke(0.8.dp.toPx()))
            var start = -90f
            val limit = -90f + ChartMotion.sweep(reveal.value)
            slices.forEachIndexed { i, s ->
                val sweep = s.value / total * 360f
                if (start >= limit) return@forEachIndexed
                val visible = (min(sweep, limit - start) - gapDeg).coerceAtLeast(0.5f)
                val w = if (selected == i) stroke * 1.25f else stroke
                if (c.isDark && (selected == null || selected == i)) {
                    drawArc(s.color.copy(alpha = 0.22f * c.glow), start + gapDeg / 2, visible, false, topLeft, arcSize, style = Stroke(w * 1.6f), blendMode = BlendMode.Plus)
                }
                drawArc(
                    s.color.copy(alpha = if (selected == null || selected == i) 1f else 0.35f),
                    start + gapDeg / 2, visible, false, topLeft, arcSize, style = Stroke(w),
                )
                start += sweep
            }
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            val sel = selected?.let { slices.getOrNull(it) }
            Text(sel?.let { valueFormat(it.value) } ?: centerValue, style = hu.voxbenedicta.repertoire.ui.theme.NumeralStyle.copy(fontSize = 19.sp), color = c.textPrimary, maxLines = 1)
            Text(
                sel?.label ?: centerTitle, style = MaterialTheme.typography.labelSmall, color = c.textSecondary,
                maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.widthIn(max = 110.dp),
            )
        }
    }
}

/** Plain value table, the non-visual twin of every chart. */
@Composable
fun ChartTable(header: List<String>, rows: List<List<String>>, modifier: Modifier = Modifier) {
    val c = Rt.colors
    Column(modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
            header.forEachIndexed { i, h ->
                Text(h, style = MaterialTheme.typography.labelSmall, color = c.textTertiary, modifier = Modifier.weight(if (i == 0) 1.6f else 1f), maxLines = 1)
            }
        }
        rows.forEach { r ->
            Box(Modifier.fillMaxWidth().height(1.dp).background(c.outline.copy(alpha = 0.5f)))
            Row(Modifier.fillMaxWidth().padding(vertical = 5.dp)) {
                r.forEachIndexed { i, v ->
                    Text(
                        v, style = if (i == 0) MaterialTheme.typography.bodySmall else MaterialTheme.typography.labelMedium,
                        color = if (i == 0) c.textSecondary else c.textPrimary,
                        modifier = Modifier.weight(if (i == 0) 1.6f else 1f), maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
    }
}
