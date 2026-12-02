package hu.voxbenedicta.repertoire.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Spacer
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.lerp
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.cosmos.engravedBrush
import hu.voxbenedicta.repertoire.ui.theme.NumeralStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

@Composable
fun animatedFraction(target: Float, durationMs: Int = 900, label: String = "fraction"): Float {
    val enabled = Rt.prefs.animations
    val v by animateFloatAsState(
        targetValue = target.coerceIn(0f, 1f),
        animationSpec = if (enabled) tween(durationMs, easing = FastOutSlowInEasing) else tween(0),
        label = label,
    )
    return v
}

/** Number that counts up/down to its target. */
@Composable
fun animatedInt(target: Int, durationMs: Int = 700): Int {
    val enabled = Rt.prefs.animations
    val anim = remember { Animatable(target.toFloat()) }
    LaunchedEffect(target, enabled) {
        if (enabled) anim.animateTo(target.toFloat(), tween(durationMs, easing = FastOutSlowInEasing)) else anim.snapTo(target.toFloat())
    }
    return anim.value.toInt()
}

/** Circular progress with a glowing head. Content is centered inside. */
@Composable
fun ProgressRing(
    progress: Float,
    modifier: Modifier = Modifier,
    size: Dp = 72.dp,
    stroke: Dp = 7.dp,
    color: Color = Rt.colors.gold,
    secondColor: Color? = null,
    trackColor: Color = Rt.colors.surfaceHighest,
    content: @Composable BoxScope.() -> Unit = {},
) {
    val c = Rt.colors
    val p = animatedFraction(progress)
    Box(modifier.size(size), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(size)) {
            val sw = stroke.toPx()
            val inset = sw / 2 + 2.dp.toPx()
            val arcSize = Size(this.size.width - inset * 2, this.size.height - inset * 2)
            val topLeft = Offset(inset, inset)
            drawArc(trackColor, 0f, 360f, false, topLeft, arcSize, style = Stroke(sw))
            if (p > 0f) {
                val brush = Brush.sweepGradient(
                    0f to (secondColor ?: color).copy(alpha = 0.85f),
                    p.coerceAtLeast(0.01f) to color,
                    1f to color,
                )
                rotate(-90f) {
                    // soft glow under the arc
                    drawArc(color.copy(alpha = 0.22f * c.glow), 0f, 360f * p, false, topLeft, arcSize, style = Stroke(sw * 2.4f, cap = StrokeCap.Round))
                    drawArc(brush, 0f, 360f * p, false, topLeft, arcSize, style = Stroke(sw, cap = StrokeCap.Round))
                }
                val angle = (360f * p - 90f) * (PI / 180f).toFloat()
                val r = arcSize.width / 2
                val head = Offset(center.x + r * cos(angle), center.y + r * sin(angle))
                drawCircle(Color.White.copy(alpha = 0.9f), radius = sw * 0.32f, center = head)
                drawCircle(color.copy(alpha = 0.35f * c.glow), radius = sw * 1.3f, center = head)
            }
        }
        content()
    }
}

/**
 * Three nested rings: learned (outer), stable, performance-ready (inner).
 */
@Composable
fun TripleRing(
    learned: Float,
    stable: Float,
    performance: Float,
    modifier: Modifier = Modifier,
    size: Dp = 120.dp,
    content: @Composable BoxScope.() -> Unit = {},
) {
    val c = Rt.colors
    val l = animatedFraction(learned, 1000)
    val s = animatedFraction(stable, 1200)
    val pr = animatedFraction(performance, 1400)
    Box(modifier.size(size), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(size)) {
            val sw = this.size.minDimension * 0.07f
            val gap = sw * 0.55f
            ring(l, c.stateLearned, c.surfaceHighest, sw, sw / 2 + 2f, c.glow)
            ring(s, c.stateStable, c.surfaceHighest, sw, sw * 1.5f + gap + 2f, c.glow)
            ring(pr, c.statePerformance, c.surfaceHighest, sw, sw * 2.5f + gap * 2 + 2f, c.glow)
        }
        content()
    }
}

private fun DrawScope.ring(p: Float, color: Color, track: Color, sw: Float, inset: Float, glow: Float) {
    val arcSize = Size(size.width - inset * 2, size.height - inset * 2)
    val topLeft = Offset(inset, inset)
    drawArc(track, 0f, 360f, false, topLeft, arcSize, style = Stroke(sw))
    if (p <= 0f) return
    rotate(-90f) {
        drawArc(color.copy(alpha = 0.25f * glow), 0f, 360f * p, false, topLeft, arcSize, style = Stroke(sw * 2f, cap = StrokeCap.Round))
        drawArc(color, 0f, 360f * p, false, topLeft, arcSize, style = Stroke(sw, cap = StrokeCap.Round))
    }
}

/** Layered horizontal bar: learned ⊇ stable ⊇ performance-ready. */
@Composable
fun LayeredProgressBar(
    learned: Float,
    stable: Float,
    performance: Float,
    modifier: Modifier = Modifier,
    height: Dp = 10.dp,
    started: Float = 0f,
) {
    val c = Rt.colors
    val st = animatedFraction(started)
    val l = animatedFraction(learned)
    val s = animatedFraction(stable, 1100)
    val p = animatedFraction(performance, 1300)
    Canvas(
        modifier
            .fillMaxWidth()
            .height(height)
            .semantics { contentDescription = "${(learned * 100).toInt()}%" },
    ) {
        val r = CornerRadius(size.height / 2)
        drawRoundRect(c.surfaceHighest, cornerRadius = r)
        fun seg(f: Float, color: Color, alpha: Float = 1f) {
            if (f <= 0f) return
            val w = (size.width * f).coerceAtLeast(size.height)
            drawRoundRect(
                Brush.horizontalGradient(listOf(color.copy(alpha = 0.75f * alpha), color.copy(alpha = alpha)), endX = w),
                size = Size(w, size.height), cornerRadius = r,
            )
        }
        seg(st, c.stateLearning, 0.55f)
        seg(l, c.stateLearned)
        seg(s, c.stateStable)
        seg(p, c.statePerformance)
        // glassy highlight
        drawRoundRect(
            Brush.verticalGradient(listOf(Color.White.copy(alpha = 0.18f), Color.Transparent), endY = size.height * 0.6f),
            cornerRadius = r,
        )
    }
}

/** A bar with pointed (crest) ends, inset by [inset]. */
private fun crestBar(left: Float, top: Float, right: Float, bottom: Float): Path {
    val h = bottom - top
    val p = h * 0.55f
    return Path().apply {
        moveTo(left + p, top); lineTo(right - p, top); lineTo(right, top + h / 2); lineTo(right - p, bottom)
        lineTo(left + p, bottom); lineTo(left, top + h / 2); close()
    }
}

/**
 * The gilded XP bar: a dark engraved channel with a fine metal rim, filled with the world's
 * molten metal; light flows through it (clock-driven, still when motion is off) and a
 * small gem burns at its head.
 */
@Composable
fun XpBar(fraction: Float, modifier: Modifier = Modifier, height: Dp = 10.dp) {
    val c = Rt.colors
    val world = Rt.world
    val dark = c.isDark
    val motion = Rt.fx.motion
    val clock = LocalCosmicClock.current
    val f = animatedFraction(fraction, 1200)
    val metal = if (dark) world.metal else world.metal.map { lerp(it, Color.Black, 0.18f) }
    // Geometry and brushes are cached; only the flowing light and the gem's pulse follow the clock.
    Spacer(
        modifier.fillMaxWidth().height(height + 4.dp).drawWithCache {
            val pad = 2.dp.toPx()
            val top = pad
            val bottom = size.height - pad
            val h = bottom - top
            val channel = crestBar(0f, top, size.width, bottom)
            val channelBrush = Brush.verticalGradient(listOf(lerp(c.backgroundDeep, Color.Black, 0.3f).copy(alpha = 0.85f), c.surfaceHighest.copy(alpha = 0.9f)), top, bottom)
            val tickColor = metal[1].copy(alpha = 0.16f)
            val tickWidth = 1.dp.toPx()
            val w = (size.width * f).coerceAtLeast(h * 1.4f)
            val fill = crestBar(0f, top, w, bottom)
            val fillBrush = Brush.horizontalGradient(listOf(metal[2], metal[1], lerp(metal[0], metal[1], 0.4f)), 0f, w)
            val shadeBrush = Brush.verticalGradient(listOf(Color.White.copy(alpha = 0.35f), Color.Transparent, Color.Black.copy(alpha = 0.15f)), top, bottom)
            val head = Offset(w - h * 0.55f, top + h / 2)
            val gem = Path().apply { moveTo(head.x, head.y - h * 0.62f); lineTo(head.x + h * 0.42f, head.y); lineTo(head.x, head.y + h * 0.62f); lineTo(head.x - h * 0.42f, head.y); close() }
            val rimBrush = Brush.verticalGradient(listOf(metal[0].copy(alpha = 0.7f), metal[2].copy(alpha = 0.55f)), top, bottom)
            val rim = Stroke(1.dp.toPx())
            val flowSize = Size(w, h)
            onDrawBehind {
                drawPath(channel, channelBrush)
                // Engraved ticks every tenth.
                for (i in 1 until 10) {
                    val x = size.width * i / 10f
                    drawLine(tickColor, Offset(x, top + h * 0.25f), Offset(x, bottom - h * 0.25f), strokeWidth = tickWidth)
                }
                if (f > 0f) {
                    drawPath(fill, fillBrush)
                    drawPath(fill, shadeBrush)
                    if (motion) {
                        // Light flowing toward the head of the bar.
                        val k = (clock.time.value % 3.2f) / 3.2f
                        val x = -w * 0.25f + k * w * 1.5f
                        clipPath(fill) {
                            drawRect(
                                Brush.horizontalGradient(listOf(Color.Transparent, Color.White.copy(alpha = 0.5f), Color.Transparent), x - h * 3, x + h * 3),
                                Offset(0f, top), flowSize,
                            )
                        }
                    }
                    val pulse = if (motion) 0.75f + 0.25f * sin(clock.time.value * 2.4f) else 0.9f
                    drawCircle(Brush.radialGradient(listOf(metal[0].copy(alpha = 0.55f * pulse * c.glow + 0.1f), Color.Transparent), head, h * 1.6f), h * 1.6f, head)
                    drawPath(gem, Color.White.copy(alpha = 0.92f))
                }
                drawPath(channel, rimBrush, style = rim)
            }
        },
    )
}

/**
 * The level crest: a gilded hexagonal medallion with the level in engraved numerals,
 * ringed by faint runes that turn slowly (static when motion is off) and the progress to
 * the next level as a teal arc.
 */
@Composable
fun LevelEmblem(level: Int, modifier: Modifier = Modifier, size: Dp = 64.dp, fraction: Float? = null) {
    val c = Rt.colors
    val world = Rt.world
    val dark = c.isDark
    val motion = Rt.fx.motion
    val clock = LocalCosmicClock.current
    val f = fraction?.let { animatedFraction(it, 1200) }
    val metal = if (dark) world.metal else world.metal.map { lerp(it, Color.Black, 0.25f) }
    Box(modifier.size(size), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(size)) {
            val r = this.size.minDimension / 2
            drawCircle(Brush.radialGradient(listOf(metal[1].copy(alpha = 0.32f * c.glow + 0.04f), Color.Transparent), radius = r * 1.1f), radius = r)
            // The rune ring.
            val turn = if (motion) clock.time.value * 4f else 0f
            rotate(turn) {
                for (i in 0 until 24) {
                    val a = (i * 15f - 90f) * (PI / 180f).toFloat()
                    val rr = r * 0.9f
                    val p = Offset(center.x + rr * cos(a), center.y + rr * sin(a))
                    val col = metal[1].copy(alpha = 0.45f)
                    when (i % 3) {
                        0 -> drawCircle(col, r * 0.035f, p)
                        1 -> drawLine(col, Offset(center.x + (rr - r * 0.04f) * cos(a), center.y + (rr - r * 0.04f) * sin(a)), Offset(center.x + (rr + r * 0.04f) * cos(a), center.y + (rr + r * 0.04f) * sin(a)), strokeWidth = r * 0.025f)
                        else -> drawCircle(col, r * 0.022f, p, style = Stroke(r * 0.015f))
                    }
                }
            }
            val hex = hexPath(center, r * 0.76f)
            drawPath(hex, Brush.radialGradient(listOf(lerp(c.surfaceHighest, metal[1], 0.12f), c.backgroundDeep), Offset(center.x, center.y - r * 0.3f), r))
            drawPath(hex, Brush.linearGradient(listOf(metal[0], metal[1], metal[2], metal[1]), Offset(0f, 0f), Offset(this.size.width, this.size.height)), style = Stroke(r * 0.085f))
            drawPath(hexPath(center, r * 0.6f), metal[1].copy(alpha = 0.3f), style = Stroke(r * 0.022f))
            if (f != null && f > 0f) {
                val sw = r * 0.055f
                drawArc(c.teal.copy(alpha = 0.25f * c.glow), -90f, 360f * f, false, Offset(center.x - r * 0.98f, center.y - r * 0.98f), Size(r * 1.96f, r * 1.96f), style = Stroke(sw * 2.6f, cap = StrokeCap.Round))
                drawArc(c.teal, -90f, 360f * f, false, Offset(center.x - r * 0.98f, center.y - r * 0.98f), Size(r * 1.96f, r * 1.96f), style = Stroke(sw, cap = StrokeCap.Round))
            }
        }
        Text(
            level.toString(),
            style = NumeralStyle.copy(fontSize = (size.value * 0.34f).sp, lineHeight = (size.value * 0.4f).sp, brush = engravedBrush()),
        )
    }
}

fun hexPath(center: Offset, r: Float): Path = Path().apply {
    for (i in 0 until 6) {
        val a = (PI / 3 * i - PI / 2).toFloat()
        val p = Offset(center.x + r * cos(a), center.y + r * sin(a))
        if (i == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y)
    }
    close()
}

/** "73%" with a smaller percent sign. */
@Composable
fun PercentText(percent: Int, style: TextStyle, color: Color, modifier: Modifier = Modifier) {
    val shown = animatedInt(percent)
    Text(
        buildAnnotatedString {
            append(shown.toString())
            withStyle(SpanStyle(fontSize = 0.55.em, color = color.copy(alpha = 0.7f))) { append("%") }
        },
        style = style,
        color = color,
        modifier = modifier,
    )
}

/** Tiny 7-day bar sparkline. */
@Composable
fun SparkBars(values: List<Int>, modifier: Modifier = Modifier, color: Color = Rt.colors.teal, highlightLast: Boolean = true) {
    val c = Rt.colors
    val max = (values.maxOrNull() ?: 0).coerceAtLeast(1)
    val anim = animatedFraction(1f, 900, "spark")
    Canvas(modifier) {
        if (values.isEmpty()) return@Canvas
        val gap = size.width * 0.06f
        val w = (size.width - gap * (values.size - 1)) / values.size
        values.forEachIndexed { i, v ->
            val h = if (v == 0) 3.dp.toPx() else (size.height * v / max * anim).coerceAtLeast(3.dp.toPx())
            val x = i * (w + gap)
            val col = when {
                v == 0 -> c.surfaceHighest
                highlightLast && i == values.lastIndex -> c.gold
                else -> color
            }
            drawRoundRect(col, Offset(x, size.height - h), Size(w, h), CornerRadius(min(w / 2, 4.dp.toPx())))
        }
    }
}
