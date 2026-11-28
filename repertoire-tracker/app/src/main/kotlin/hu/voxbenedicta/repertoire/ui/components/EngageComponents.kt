package hu.voxbenedicta.repertoire.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.layout
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.theme.RtColors
import hu.voxbenedicta.repertoire.ui.theme.stateColor
import kotlin.math.PI
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.min
import kotlin.math.sin
import kotlin.random.Random

/** An icon on a cut-jewel hexagon in a gilded setting. */
@Composable
fun HexIcon(icon: ImageVector, color: Color, modifier: Modifier = Modifier, size: Dp = 44.dp) {
    val c = Rt.colors
    val world = Rt.world
    val setting = if (c.isDark) world.metal else world.metal.map { lerp(it, Color.Black, 0.25f) }
    Box(modifier.size(size), contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val r = this.size.minDimension / 2 * 0.95f
            val center = Offset(this.size.width / 2, this.size.height / 2)
            drawCircle(Brush.radialGradient(listOf(color.copy(alpha = 0.3f * c.glow), Color.Transparent), center, r * 1.15f), r * 1.15f, center)
            val hex = hexPath(center, r)
            drawPath(hex, Brush.linearGradient(listOf(lerp(color, Color.White, 0.1f), lerp(color, Color.Black, 0.45f), lerp(color, Color.Black, 0.7f)), Offset(center.x - r, center.y - r), Offset(center.x + r, center.y + r)))
            // Facets: light on the upper planes, the table in the middle.
            drawPath(
                Path().apply { moveTo(center.x, center.y - r); lineTo(center.x + r * 0.87f, center.y - r * 0.5f); lineTo(center.x, center.y - r * 0.35f); lineTo(center.x - r * 0.87f, center.y - r * 0.5f); close() },
                Color.White.copy(alpha = 0.16f),
            )
            drawPath(hexPath(center, r * 0.62f), Color.White.copy(alpha = 0.12f), style = Stroke(0.8.dp.toPx()))
            drawPath(hex, Brush.linearGradient(listOf(setting[0], setting[1], setting[2]), Offset(center.x - r, center.y - r), Offset(center.x + r, center.y + r)), style = Stroke(1.6.dp.toPx()))
        }
        Icon(icon, null, tint = Color.White, modifier = Modifier.size(size * 0.46f))
    }
}

/** One star of a piece's constellation: a phrase of a few bars. */
data class StarNode(val first: Int, val last: Int, val level: Float, val x: Float, val y: Float)

/**
 * Lays out a piece as a constellation: up to 24 stars (phrases) along a gentle, piece-
 * specific curve. Brightness follows the documented state of the phrase.
 */
fun constellationOf(piece: Piece, maxStars: Int = 24): List<StarNode> {
    val n = piece.totalBars
    if (n <= 0) return emptyList()
    val stars = min(n, maxStars)
    val group = ceil(n / stars.toFloat()).toInt().coerceAtLeast(1)
    val count = ceil(n / group.toFloat()).toInt()
    val rnd = Random(piece.id * 7919 + n)
    val p1 = rnd.nextFloat() * 6.28f
    val p2 = rnd.nextFloat() * 6.28f
    val f1 = 1.1f + rnd.nextFloat() * 0.5f
    val f2 = 0.7f + rnd.nextFloat() * 0.4f
    return (0 until count).map { k ->
        val first = k * group
        val last = min(n - 1, first + group - 1)
        var sum = 0
        for (i in first..last) sum += piece.progress.bars[i]
        val level = sum / (last - first + 1f)
        val t = if (count == 1) 0.5f else k / (count - 1f)
        val a = t * 2f * PI.toFloat() * 0.92f
        val x = 0.5f + 0.38f * sin(a * f1 + p1)
        val y = 0.5f + 0.36f * sin(a * f2 + p2) * cos(a * 0.35f) + (t - 0.5f) * 0.1f
        StarNode(first, last, level, x.coerceIn(0.08f, 0.92f), y.coerceIn(0.08f, 0.92f))
    }
}

private fun starColor(c: RtColors, level: Float): Color {
    val lo = floor(level).toInt().coerceIn(0, 4)
    val hi = (lo + 1).coerceAtMost(4)
    return lerp(c.stateColor(lo), c.stateColor(hi), level - lo)
}

/**
 * The constellation of one piece. Lit stars = documented phrases; teal bridges = stable
 * transitions at the phrase borders; a completed piece gets a golden monument.
 */
@Composable
fun ConstellationCanvas(piece: Piece, modifier: Modifier = Modifier, description: String = "") {
    val c = Rt.colors
    val nodes = remember(piece.id, piece.progress, piece.totalBars) { constellationOf(piece) }
    val clock = hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock.current
    val motion = Rt.fx.motion
    val stats = piece.stats
    val completed = stats.isFullyLearned
    Canvas(modifier.semantics { if (description.isNotEmpty()) contentDescription = description }) {
        // Read in the draw phase only: twinkling never recomposes.
        val twinkle = if (motion) (clock.time.value / 5.2f) % 1f else 0.25f
        val w = this.size.width
        val h = this.size.height
        val unit = min(w, h)
        // Region glow grows with the learned share.
        val glow = 0.08f + 0.32f * stats.learnedFraction
        drawCircle(
            Brush.radialGradient(listOf(lerp(c.teal, c.gold, stats.learnedFraction).copy(alpha = glow * c.glow), Color.Transparent), Offset(w / 2, h / 2), unit * 0.62f),
            unit * 0.62f, Offset(w / 2, h / 2),
        )
        fun pos(n: StarNode) = Offset(n.x * w, n.y * h)
        // Bridges between consecutive stars.
        for (k in 1 until nodes.size) {
            val a = nodes[k - 1]
            val b = nodes[k]
            val t = a.last // transition between the last bar of a and the first of b
            val tl = if (t < piece.progress.totalTransitions) piece.progress.transitions[t] else 0
            val lit = a.level >= 2f && b.level >= 2f
            when {
                tl >= 2 -> drawLine(c.bridgeStable, pos(a), pos(b), strokeWidth = 2.6.dp.toPx(), cap = StrokeCap.Round)
                tl == 1 -> drawLine(c.bridgePracticing.copy(alpha = 0.8f), pos(a), pos(b), strokeWidth = 1.8.dp.toPx(), cap = StrokeCap.Round, pathEffect = PathEffect.dashPathEffect(floatArrayOf(6f, 6f)))
                lit -> drawLine(c.gold.copy(alpha = 0.45f), pos(a), pos(b), strokeWidth = 1.4.dp.toPx(), cap = StrokeCap.Round)
                else -> drawLine(c.outlineStrong.copy(alpha = 0.55f), pos(a), pos(b), strokeWidth = 1.dp.toPx(), cap = StrokeCap.Round)
            }
        }
        // Stars.
        nodes.forEachIndexed { k, n ->
            val p = pos(n)
            val base = unit * 0.018f
            if (n.level <= 0.01f) {
                drawCircle(c.outlineStrong, base * 0.9f, p)
            } else {
                val col = starColor(c, n.level)
                val tw = 0.75f + 0.25f * sin((twinkle + k * 0.137f) * 2f * PI.toFloat())
                drawCircle(Brush.radialGradient(listOf(col.copy(alpha = 0.55f * tw * c.glow + 0.15f), Color.Transparent), p, base * 4.5f), base * 4.5f, p)
                drawCircle(col, base * (1.1f + n.level * 0.18f), p)
                drawCircle(Color.White.copy(alpha = 0.7f * tw), base * 0.45f, p)
            }
        }
        // Monument for a completed piece.
        if (completed) {
            val top = Offset(w / 2, h * 0.5f)
            val col = if (stats.isPerformanceReady) c.statePerformance else if (stats.isFullyStable) c.stateStable else c.gold
            drawCircle(Brush.radialGradient(listOf(col.copy(alpha = 0.5f * c.glow + 0.1f), Color.Transparent), top, unit * 0.22f), unit * 0.22f, top)
            val r = unit * 0.07f
            val star = Path().apply {
                for (i in 0 until 10) {
                    val a = -PI / 2 + i * PI / 5
                    val rr = if (i % 2 == 0) r else r * 0.45f
                    val q = Offset(top.x + (rr * cos(a)).toFloat(), top.y + (rr * sin(a)).toFloat())
                    if (i == 0) moveTo(q.x, q.y) else lineTo(q.x, q.y)
                }
                close()
            }
            drawPath(star, Brush.linearGradient(listOf(Color.White, col), Offset(top.x - r, top.y - r), Offset(top.x + r, top.y + r)))
        }
    }
}

/** Lets an item inside a horizontally padded list span the full width again (e.g. a top bar). */
fun Modifier.bleedHorizontal(amount: Dp): Modifier = this.then(
    Modifier.layout { measurable, constraints ->
        val extra = amount.roundToPx() * 2
        val maxW = if (constraints.hasBoundedWidth) constraints.maxWidth + extra else constraints.maxWidth
        val placeable = measurable.measure(constraints.copy(minWidth = maxW.coerceAtMost(constraints.minWidth + extra), maxWidth = maxW))
        val w = if (constraints.hasBoundedWidth) constraints.maxWidth else placeable.width
        layout(w, placeable.height) { placeable.place(-amount.roundToPx(), 0) }
    },
)
