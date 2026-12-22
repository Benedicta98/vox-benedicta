package hu.voxbenedicta.repertoire.feature.work

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.irz.Knowledge
import hu.voxbenedicta.repertoire.domain.irz.Perspective
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.cosmos.heroFlare
import hu.voxbenedicta.repertoire.ui.irz.color
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.universe.UniverseLayoutEngine
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

/** One plane of the work: a complexity level, or the original on top. */
private class Plane(val levelId: Long?, val name: String, val light: Float, val scored: Boolean)

/** The stars of a plane: each stands for the same bars on every plane. */
private class WorkFigure(val x: FloatArray, val y: FloatArray, val bars: List<IntRange>, val levels: FloatArray)

private fun figureOf(work: WorkScope): WorkFigure {
    val p = work.piece
    val n = UniverseLayoutEngine.starsFor(p.totalBars).coerceIn(1, 42)
    val raw = UniverseLayoutEngine.figure(UniverseLayoutEngine.seedOf(p.composer, p.title), n, 1f)
    val bars = (0 until n).map { i -> (i * p.totalBars / n)..(((i + 1) * p.totalBars / n) - 1).coerceAtLeast(i * p.totalBars / n) }
    return WorkFigure(
        FloatArray(n) { raw[it * 2] }, FloatArray(n) { raw[it * 2 + 1] }, bars,
        FloatArray(n) { i -> bars[i].map { b -> p.progress.bars[b] }.average().toFloat() / 4f },
    )
}

/**
 * The work as it really is: one constellation, standing in several planes above each other.
 * The top plane is the original, below it lie the musician's complexity levels, down to the
 * plainest. Every star is the same place of the music on each plane; the beam marks where the
 * musician last was and passes through all of them. Small satellites are the ideas found here.
 */
@Composable
fun WorkConstellation(work: WorkScope, onLevel: (Long?) -> Unit, modifier: Modifier = Modifier, height: Dp = 320.dp) {
    val c = Rt.colors
    val clock = LocalCosmicClock.current
    val motion = Rt.fx.motion
    val figure = remember(work.piece) { figureOf(work) }
    val original = stringResource(R.string.role_original)
    val planes = remember(work, original) {
        work.levels.map { l -> Plane(l.id, l.name, work.mapOf(null, l.id).light(Perspective.PLAY), work.scoreOf(l.id) != null) } + Plane(null, original, 1f, work.original != null)
    }
    val ideas: List<Knowledge> = remember(work) { work.data.net.ofWork(work.id).take(8) }
    val bar = work.state?.lastBar ?: 0
    val here = figure.bars.indexOfFirst { bar in it }.coerceAtLeast(0)
    val rise = remember(work.id) { Animatable(if (motion) 0f else 1f) }
    LaunchedEffect(work.id) { rise.animateTo(1f, tween(1400, easing = FastOutSlowInEasing)) }
    val measurer = rememberTextMeasurer()
    val label: TextStyle = MaterialTheme.typography.labelSmall
    val description = stringResource(R.string.work_constellation, work.piece.title, planes.size)
    val path = remember { Path() }

    Canvas(
        modifier.fillMaxWidth().height(height).testTag("work_constellation").semantics { contentDescription = description }
            .pointerInput(planes) {
                detectTapGestures { p ->
                    val i = planes.indices.minBy { abs(planeY(it, planes.size, size.height.toFloat()) - p.y) }
                    onLevel(planes[i].levelId)
                }
            },
    ) {
        val t = if (motion) clock.time.value else 0f
        val turn = 0.16f * sin(t * 0.11f)
        val w = size.width
        val h = size.height
        // A title inside the picture; the same names stand in full size in the list below it.
        val rim = label.copy(fontSize = label.fontSize * (1.15f / fontScale).coerceAtMost(1f))
        val rx = w * 0.36f
        val gap = planeGap(planes.size, h)
        val ry = (gap * 0.86f).coerceIn(26.dp.toPx(), h * 0.19f)
        val cx = w * 0.53f
        val r = rise.value
        fun at(i: Int, plane: Int): Offset {
            val a = figure.x[i] * cos(turn) - figure.y[i] * sin(turn)
            val b = figure.x[i] * sin(turn) + figure.y[i] * cos(turn)
            // The planes unfold from the original downwards.
            val y0 = planeY(planes.lastIndex, planes.size, h)
            val y = planeY(plane, planes.size, h)
            return Offset(cx + (a + b * 0.22f) * rx, y0 + (y - y0) * r + b * ry * 0.62f)
        }
        // Light rising through the planes.
        drawRect(Brush.radialGradient(listOf(c.gold.copy(alpha = 0.16f * c.glow), Color.Transparent), Offset(cx, h * 0.3f), w * 0.6f))
        for (k in planes.indices) {
            val plane = planes[k]
            val top = k == planes.lastIndex
            val tone = if (planes.size == 1) c.gold else lerp(c.violet, c.gold, k / (planes.size - 1f))
            val y = planeY(planes.lastIndex, planes.size, h).let { y0 -> y0 + (planeY(k, planes.size, h) - y0) * r }
            // The plane itself: a tilted sheet of glass.
            path.rewind()
            path.moveTo(cx - rx * 1.12f, y + ry * 0.15f); path.lineTo(cx - rx * 0.2f, y - ry * 0.86f); path.lineTo(cx + rx * 1.18f, y - ry * 0.2f); path.lineTo(cx + rx * 0.26f, y + ry * 0.86f); path.close()
            drawPath(path, Brush.linearGradient(listOf(tone.copy(alpha = if (c.isDark) 0.13f else 0.10f), tone.copy(alpha = 0.03f)), Offset(cx - rx, y - ry), Offset(cx + rx, y + ry)))
            drawPath(path, tone.copy(alpha = if (top) 0.42f else 0.26f), style = Stroke(1.dp.toPx()))
            val glow = if (top) 1f else 0.32f + 0.68f * plane.light
            for (i in 0 until figure.x.size - 1) {
                val lit = if (top) (figure.levels[i] + figure.levels[i + 1]) / 2 else plane.light
                drawLine(tone.copy(alpha = (0.12f + 0.5f * lit) * (if (plane.scored) 1f else 0.5f)), at(i, k), at(i + 1, k), (0.8f + lit).dp.toPx(), StrokeCap.Round)
            }
            for (i in figure.x.indices) {
                // A plainer level keeps fewer stars: the frame of the same figure.
                if (!top && i % (planes.size - k).coerceIn(1, 4) != 0 && i != figure.x.lastIndex) continue
                val p = at(i, k)
                val lit = if (top) figure.levels[i] else plane.light
                val tw = if (motion) 0.82f + 0.18f * sin(t * (0.6f + (i % 7) * 0.12f) + i * 1.7f) else 1f
                if (top && lit >= 0.7f) heroFlare(p, (1.6f + 1.6f * lit).dp.toPx(), tone, 0.55f * tw)
                val star = if (lit > 0.02f) lerp(tone, if (c.isDark) Color.White else c.textPrimary, 0.35f * lit) else c.outlineStrong
                drawCircle(star.copy(alpha = (0.35f + 0.65f * lit) * tw * glow.coerceAtLeast(0.45f)), (1.3f + 1.5f * lit).dp.toPx(), p)
            }
            // Its name, engraved at the rim.
            val text = measurer.measure(plane.name, rim, overflow = TextOverflow.Ellipsis, maxLines = 1, constraints = Constraints(maxWidth = (w * 0.34f).toInt()))
            drawText(text, tone.let { if (c.isDark) lerp(it, Color.White, 0.25f) else lerp(it, Color.Black, 0.25f) }.copy(alpha = r), Offset(8.dp.toPx(), y - ry * 0.1f - text.size.height / 2))
        }
        // The beam: one musical place on every level.
        if (planes.isNotEmpty() && figure.x.isNotEmpty()) {
            val a = at(here, planes.lastIndex)
            val b = at(here, 0)
            drawLine(Brush.verticalGradient(listOf(c.teal.copy(alpha = 0f), c.teal.copy(alpha = 0.75f), c.teal.copy(alpha = 0.25f)), a.y - 60.dp.toPx(), b.y + 14.dp.toPx()), Offset(a.x, a.y - 60.dp.toPx()), Offset(b.x, b.y + 14.dp.toPx()), 2.dp.toPx(), blendMode = if (c.isDark) BlendMode.Plus else BlendMode.SrcOver)
            for (k in planes.indices) drawCircle(c.teal, 3.4.dp.toPx(), at(here, k), style = Stroke(1.4.dp.toPx()))
            heroFlare(a, 3.2.dp.toPx(), c.teal, 0.8f)
        }
        // The ideas of the work circle above the original.
        val y0 = planeY(planes.lastIndex, planes.size, h)
        ideas.forEachIndexed { i, idea ->
            val ang = i * 2f * PI.toFloat() / ideas.size + t * 0.05f
            val p = Offset(cx + rx * 1.02f * cos(ang), y0 - ry * 0.5f + ry * 0.62f * sin(ang))
            val col = idea.type.color(c)
            val links = work.data.net.worksOf(idea.id).size
            drawCircle(col.copy(alpha = 0.22f), (5f + links).dp.toPx(), p)
            drawCircle(col, 2.6.dp.toPx(), p)
            // An idea that lives in other works too reaches beyond this one.
            if (links > 1) drawLine(Brush.linearGradient(listOf(col.copy(alpha = 0.7f), Color.Transparent), p, Offset(p.x + (p.x - cx) * 0.6f, p.y - 30.dp.toPx())), p, Offset(p.x + (p.x - cx) * 0.6f, p.y - 30.dp.toPx()), 1.2.dp.toPx())
        }
    }
}

/** Distance of two planes; many levels stand closer, never on top of each other. */
private fun planeGap(n: Int, h: Float): Float = if (n <= 1) h * 0.4f else minOf(h * 0.62f / (n - 1), h * 0.225f)

private fun planeY(i: Int, n: Int, h: Float): Float = if (n <= 1) h * 0.52f else h * 0.54f + planeGap(n, h) * (n - 1) / 2f - i * planeGap(n, h)
