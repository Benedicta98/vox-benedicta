package hu.voxbenedicta.repertoire.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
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

/** XP bar with a moving shimmer. */
@Composable
fun XpBar(fraction: Float, modifier: Modifier = Modifier, height: Dp = 10.dp) {
    val c = Rt.colors
    val f = animatedFraction(fraction, 1200)
    val shimmer = if (Rt.prefs.animations) {
        val t by rememberInfiniteTransition(label = "xpShimmer").animateFloat(
            0f, 1f, infiniteRepeatable(tween(2600, easing = LinearEasing), RepeatMode.Restart), label = "xpShimmerT",
        )
        t
    } else {
        -1f
    }
    Canvas(modifier.fillMaxWidth().height(height)) {
        val r = CornerRadius(size.height / 2)
        drawRoundRect(c.surfaceHighest, cornerRadius = r)
        if (f > 0f) {
            val w = (size.width * f).coerceAtLeast(size.height)
            drawRoundRect(
                Brush.horizontalGradient(listOf(c.goldDeep, c.gold, Color(0xFFFFE6A3)), endX = w),
                size = Size(w, size.height), cornerRadius = r,
            )
            if (shimmer >= 0f) {
                val x = -w * 0.3f + shimmer * w * 1.6f
                drawRoundRect(
                    Brush.horizontalGradient(
                        listOf(Color.Transparent, Color.White.copy(alpha = 0.55f), Color.Transparent),
                        startX = x - 40f, endX = x + 40f,
                    ),
                    size = Size(w, size.height), cornerRadius = r,
                )
            }
        }
    }
}

/** Hexagonal emblem with the level number — the "character badge". */
@Composable
fun LevelEmblem(level: Int, modifier: Modifier = Modifier, size: Dp = 64.dp, fraction: Float? = null) {
    val c = Rt.colors
    val f = fraction?.let { animatedFraction(it, 1200) }
    Box(modifier.size(size), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(size)) {
            val r = this.size.minDimension / 2
            val hex = hexPath(center, r * 0.92f)
            drawCircle(Brush.radialGradient(listOf(c.gold.copy(alpha = 0.35f * c.glow), Color.Transparent), radius = r * 1.1f), radius = r)
            drawPath(hex, Brush.linearGradient(listOf(c.surfaceHighest, c.backgroundDeep), start = Offset(0f, 0f), end = Offset(0f, this.size.height)))
            drawPath(hex, Brush.linearGradient(listOf(Color(0xFFFFE6A3), c.gold, c.goldDeep)), style = Stroke(r * 0.09f))
            val inner = hexPath(center, r * 0.70f)
            drawPath(inner, c.gold.copy(alpha = 0.25f), style = Stroke(r * 0.025f))
            if (f != null && f > 0f) {
                val sw = r * 0.06f
                drawArc(
                    c.teal, -90f, 360f * f, false,
                    topLeft = Offset(center.x - r * 0.98f, center.y - r * 0.98f),
                    size = Size(r * 1.96f, r * 1.96f),
                    style = Stroke(sw, cap = StrokeCap.Round),
                )
            }
        }
        Text(
            level.toString(),
            style = MaterialTheme.typography.titleLarge.copy(fontSize = (size.value * 0.36f).sp),
            color = c.textPrimary,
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
