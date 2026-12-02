package hu.voxbenedicta.repertoire.ui.charts

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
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
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.cosmos.LocalWorld
import hu.voxbenedicta.repertoire.ui.cosmos.OrnateDivider
import hu.voxbenedicta.repertoire.ui.cosmos.WorldStyle
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.theme.RtColors
import java.time.LocalDate
import java.time.format.TextStyle as JTextStyle
import java.util.Locale
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.ln
import kotlin.math.min
import kotlin.math.sin

/*
 * The "observatory" vocabulary shared by the statistics, trophy, piece and settings screens:
 * engraved headings, gem ratings, a star-field practice calendar and an astrolabe dial.
 * Ambient motion reads the cosmic clock only inside draw lambdas (draw-only invalidation)
 * and stops entirely when the visual budget has no motion.
 */

/** Text brush of engraved titles: the world's metal in the dark, deep ink-gold in the light. */
@Composable
@ReadOnlyComposable
fun engravedBrush(): Brush {
    val c = Rt.colors
    val world = LocalWorld.current
    return engravedBrush(world, c)
}

fun engravedBrush(world: WorldStyle, c: RtColors): Brush = if (c.isDark) {
    Brush.verticalGradient(listOf(world.metal[0], world.metal[1], lerp(world.metal[1], world.metal[2], 0.45f)))
} else {
    Brush.verticalGradient(listOf(c.goldDeep, lerp(c.goldDeep, c.textPrimary, 0.55f)))
}

/** The metal tone used for hairlines and rims (readable on both surfaces). */
fun metalTone(world: WorldStyle, c: RtColors): Color = if (c.isDark) world.metal[1] else world.metalLight[1]

/** Section heading: small-caps eyebrow, engraved Cinzel title, optional ornate divider. */
@Composable
fun EngravedHeading(
    title: String,
    modifier: Modifier = Modifier,
    eyebrow: String? = null,
    accent: Color = Rt.colors.gold,
    style: TextStyle = MaterialTheme.typography.headlineSmall,
    divider: Boolean = false,
    maxLines: Int = 2,
) {
    Column(modifier) {
        if (eyebrow != null) {
            Text(eyebrow.uppercase(), style = EyebrowStyle, color = accent, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.height(2.dp))
        }
        Text(title, style = style.copy(brush = engravedBrush()), maxLines = maxLines, overflow = TextOverflow.Ellipsis)
        if (divider) {
            Spacer(Modifier.height(6.dp))
            OrnateDivider()
        }
    }
}

/** A faceted gem (difficulty, levels). */
fun DrawScope.gem(center: Offset, r: Float, color: Color, filled: Boolean, glow: Float) {
    val path = Path().apply {
        moveTo(center.x, center.y - r)
        lineTo(center.x + r * 0.72f, center.y - r * 0.2f)
        lineTo(center.x, center.y + r)
        lineTo(center.x - r * 0.72f, center.y - r * 0.2f)
        close()
    }
    if (filled) {
        if (glow > 0f) drawCircle(Brush.radialGradient(listOf(color.copy(alpha = 0.45f * glow), Color.Transparent), center, r * 2.1f), r * 2.1f, center)
        drawPath(path, Brush.linearGradient(listOf(lerp(color, Color.White, 0.55f), color, lerp(color, Color.Black, 0.35f)), Offset(center.x - r, center.y - r), Offset(center.x + r, center.y + r)))
        // Facets: the table and a bright crown edge.
        drawLine(Color.White.copy(alpha = 0.55f), Offset(center.x - r * 0.72f, center.y - r * 0.2f), Offset(center.x + r * 0.72f, center.y - r * 0.2f), strokeWidth = r * 0.12f)
        drawLine(Color.White.copy(alpha = 0.35f), Offset(center.x, center.y - r), Offset(center.x, center.y + r), strokeWidth = r * 0.08f)
    } else {
        drawPath(path, color.copy(alpha = 0.5f), style = Stroke(r * 0.16f))
    }
}

/**
 * [value] of [max] gems. With [onSelect] each gem is a button (tap the current value
 * again to clear it, as in the editor).
 */
@Composable
fun GemRating(
    value: Int?,
    modifier: Modifier = Modifier,
    max: Int = 5,
    color: Color = Rt.colors.violet,
    gemSize: Dp = 14.dp,
    describe: ((Int) -> String)? = null,
    onSelect: ((Int) -> Unit)? = null,
) {
    val c = Rt.colors
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(if (onSelect != null) 0.dp else 3.dp), verticalAlignment = Alignment.CenterVertically) {
        for (n in 1..max) {
            val on = (value ?: 0) >= n
            val cell = if (onSelect != null) gemSize * 2.9f else gemSize
            Box(
                Modifier
                    .size(cell)
                    .then(
                        if (onSelect != null) {
                            Modifier.clickable(role = Role.Button) { onSelect(n) }.semantics { describe?.let { contentDescription = it(n) } }
                        } else {
                            Modifier
                        },
                    ),
                contentAlignment = Alignment.Center,
            ) {
                Canvas(Modifier.size(gemSize)) {
                    gem(center, size.minDimension / 2f, if (on) color else c.textTertiary, on, c.glow)
                }
            }
        }
    }
}

/** A four-pointed star with a halo (data points, calendar days, milestones). */
fun DrawScope.starPoint(center: Offset, r: Float, color: Color, halo: Float = 0.5f, spikes: Boolean = true) {
    if (halo > 0f) drawCircle(Brush.radialGradient(listOf(color.copy(alpha = halo), Color.Transparent), center, r * 3.2f), r * 3.2f, center)
    if (spikes) {
        val p = Path().apply {
            moveTo(center.x, center.y - r * 1.6f)
            quadraticTo(center.x, center.y, center.x + r * 1.6f, center.y)
            quadraticTo(center.x, center.y, center.x, center.y + r * 1.6f)
            quadraticTo(center.x, center.y, center.x - r * 1.6f, center.y)
            quadraticTo(center.x, center.y, center.x, center.y - r * 1.6f)
            close()
        }
        drawPath(p, color)
    }
    drawCircle(lerp(color, Color.White, 0.55f), r * 0.55f, center)
}

/**
 * The practice sky: one star per day of the last [weeks] weeks (Monday first). The
 * brighter and larger the star, the longer the practice; empty days stay faint dust.
 * Tap a day to read its value.
 */
@Composable
fun StarCalendar(
    secondsByDay: Map<Long, Long>,
    todayEpochDay: Long,
    modifier: Modifier = Modifier,
    weeks: Int = 16,
    description: String = "",
    dayLabel: @Composable (Long, Long) -> String,
    legendLess: String,
    legendMore: String,
) {
    val c = Rt.colors
    val world = LocalWorld.current
    val measurer = rememberTextMeasurer()
    val labelStyle = MaterialTheme.typography.labelSmall.copy(color = c.textTertiary)
    val today = LocalDate.ofEpochDay(todayEpochDay)
    val firstDay = todayEpochDay - (today.dayOfWeek.value - 1) - (weeks - 1) * 7L
    val max = remember(secondsByDay, firstDay) { secondsByDay.filterKeys { it >= firstDay }.values.maxOrNull() ?: 0L }
    var picked by remember(secondsByDay) { mutableStateOf<Long?>(null) }
    val locale = Locale.getDefault()
    val low = lerp(c.teal, c.stateLearning, 0.3f)
    val high = c.gold

    fun level(s: Long): Int = if (s <= 0 || max <= 0) 0 else (1 + (3.0 * ln(1.0 + s / 60.0) / ln(1.0 + max / 60.0)).toInt()).coerceIn(1, 4)

    Column(modifier) {
        Canvas(
            Modifier
                .fillMaxWidth()
                .height(22.dp * 7 + 18.dp)
                .semantics { contentDescription = description }
                .pointerInput(firstDay, weeks) {
                    detectTapGestures { pos ->
                        val top = 18.dp.toPx()
                        val cellW = size.width / weeks.toFloat()
                        val cellH = (size.height - top) / 7f
                        val col = (pos.x / cellW).toInt().coerceIn(0, weeks - 1)
                        val row = ((pos.y - top) / cellH).toInt().coerceIn(0, 6)
                        val day = firstDay + col * 7L + row
                        picked = if (day > todayEpochDay || picked == day) null else day
                    }
                },
        ) {
            val top = 18.dp.toPx()
            val cellW = size.width / weeks.toFloat()
            val cellH = (size.height - top) / 7f
            val unit = min(cellW, cellH)
            var lastMonth = -1
            for (w in 0 until weeks) {
                val weekStart = LocalDate.ofEpochDay(firstDay + w * 7L)
                if (weekStart.monthValue != lastMonth) {
                    lastMonth = weekStart.monthValue
                    val label = weekStart.month.getDisplayName(JTextStyle.SHORT_STANDALONE, locale)
                    val layout = measurer.measure(label, labelStyle)
                    val x = w * cellW
                    if (x + layout.size.width <= size.width) drawText(layout, topLeft = Offset(x, 0f))
                }
                for (d in 0 until 7) {
                    val day = firstDay + w * 7L + d
                    if (day > todayEpochDay) continue
                    val center = Offset(w * cellW + cellW / 2, top + d * cellH + cellH / 2)
                    val s = secondsByDay[day] ?: 0L
                    val lv = level(s)
                    if (lv == 0) {
                        drawCircle(c.outlineStrong.copy(alpha = 0.55f), unit * 0.07f, center)
                    } else {
                        val col = lerp(low, high, (lv - 1) / 3f)
                        val r = unit * (0.09f + 0.05f * lv)
                        starPoint(center, r, col, halo = (0.12f + 0.1f * lv) * c.glow + 0.05f, spikes = lv >= 3)
                    }
                    if (day == todayEpochDay || day == picked) {
                        drawCircle(metalLine(world, c), unit * 0.36f, center, style = Stroke(1.2.dp.toPx()))
                    }
                }
            }
        }
        Row(Modifier.fillMaxWidth().padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            val p = picked
            Text(
                if (p != null) dayLabel(p, secondsByDay[p] ?: 0L) else "",
                style = MaterialTheme.typography.labelMedium, color = c.textPrimary, modifier = Modifier.weight(1f),
                maxLines = 1, overflow = TextOverflow.Ellipsis,
            )
            Text(legendLess, style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
            Spacer(Modifier.width(6.dp))
            Canvas(Modifier.size(width = 64.dp, height = 14.dp)) {
                val step = size.width / 4f
                for (lv in 1..4) {
                    val center = Offset(step * (lv - 0.5f), size.height / 2)
                    starPoint(center, size.height * (0.1f + 0.05f * lv), lerp(low, high, (lv - 1) / 3f), halo = 0.2f * c.glow, spikes = lv >= 3)
                }
            }
            Spacer(Modifier.width(6.dp))
            Text(legendMore, style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
        }
    }
}

private fun metalLine(world: WorldStyle, c: RtColors): Color = metalTone(world, c).copy(alpha = 0.9f)

/**
 * An astrolabe: a gilded limb with degree ticks, three progress rings (learned, stable,
 * stage-ready) and a slowly turning rete. Content sits in the middle.
 */
@Composable
fun AstrolabeDial(
    rings: List<Pair<Float, Color>>,
    modifier: Modifier = Modifier,
    dialSize: Dp = 190.dp,
    content: @Composable BoxScope.() -> Unit,
) {
    val c = Rt.colors
    val world = LocalWorld.current
    val fx = Rt.fx
    val clock = LocalCosmicClock.current
    val metal = metalTone(world, c)
    Box(modifier.size(dialSize), contentAlignment = Alignment.Center) {
        Box(
            Modifier
                .fillMaxSize()
                .drawWithCache {
                    val center = Offset(size.width / 2, size.height / 2)
                    val outer = size.minDimension / 2f - 2.dp.toPx()
                    val ticks = Path().apply {
                        for (i in 0 until 72) {
                            val a = (i * 5.0 - 90.0) * PI / 180.0
                            val len = if (i % 6 == 0) outer * 0.09f else outer * 0.045f
                            moveTo(center.x + (cos(a) * outer).toFloat(), center.y + (sin(a) * outer).toFloat())
                            lineTo(center.x + (cos(a) * (outer - len)).toFloat(), center.y + (sin(a) * (outer - len)).toFloat())
                        }
                    }
                    val rete = Path().apply {
                        val rr = outer * 0.8f
                        for (k in 0 until 12) {
                            val a = k * PI / 6
                            val tip = Offset(center.x + (cos(a) * rr).toFloat(), center.y + (sin(a) * rr).toFloat())
                            val side = rr * 0.86f
                            val a1 = a - 0.07
                            val a2 = a + 0.07
                            moveTo(center.x + (cos(a1) * side).toFloat(), center.y + (sin(a1) * side).toFloat())
                            lineTo(tip.x, tip.y)
                            lineTo(center.x + (cos(a2) * side).toFloat(), center.y + (sin(a2) * side).toFloat())
                        }
                    }
                    val ringW = outer * 0.075f
                    val metalBrush = Brush.sweepGradient(listOf(metal, lerp(metal, Color.White, 0.4f), metal.copy(alpha = 0.6f), metal), center)
                    onDrawBehind {
                        val t = if (fx.motion) clock.time.value else 0f
                        drawCircle(Brush.radialGradient(listOf(c.worldAccent.copy(alpha = 0.18f * c.glow), Color.Transparent), center, outer * 1.15f), outer * 1.15f, center)
                        drawCircle(metalBrush, outer, center, style = Stroke(1.6.dp.toPx()))
                        drawCircle(metal.copy(alpha = 0.35f), outer * 0.86f, center, style = Stroke(0.8.dp.toPx()))
                        drawPath(ticks, metal.copy(alpha = 0.7f), style = Stroke(1.dp.toPx(), cap = StrokeCap.Round))
                        rotate(t * 2.2f, center) { drawPath(rete, metal.copy(alpha = 0.22f), style = Stroke(1.dp.toPx())) }
                        rings.forEachIndexed { i, (fraction, color) ->
                            val r = outer * (0.74f - i * 0.12f)
                            val tl = Offset(center.x - r, center.y - r)
                            val s = Size(r * 2, r * 2)
                            drawArc(c.stateNotStarted.copy(alpha = 0.7f), 0f, 360f, false, tl, s, style = Stroke(ringW))
                            if (fraction > 0f) {
                                drawArc(color.copy(alpha = 0.35f * c.glow), -90f, 360f * fraction, false, tl, s, style = Stroke(ringW * 2.2f, cap = StrokeCap.Round), blendMode = if (c.isDark) BlendMode.Plus else BlendMode.SrcOver)
                                drawArc(color, -90f, 360f * fraction, false, tl, s, style = Stroke(ringW, cap = StrokeCap.Round))
                                val end = (-90f + 360f * fraction) * PI.toFloat() / 180f
                                starPoint(Offset(center.x + cos(end) * r, center.y + sin(end) * r), ringW * 0.55f, lerp(color, Color.White, 0.3f), halo = 0.5f * c.glow)
                            }
                        }
                    }
                },
        )
        content()
    }
}
