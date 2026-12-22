package hu.voxbenedicta.repertoire.feature.work

import kotlin.math.acos
import kotlinx.coroutines.launch
import hu.voxbenedicta.repertoire.ui.universe.ULens
import hu.voxbenedicta.repertoire.ui.universe.UCamera
import androidx.compose.ui.geometry.Size
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.animation.core.exponentialDecay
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

/** The eye on the stacked planes: how far it leans and how high each plane stands, for a picture of a given size. */
private class Stand(planes: Int, val w: Float, val h: Float) {
    val rx = w * 0.35f
    private val gap = planeGap(planes, h)
    /** The planes are seen as flat as their distance asks for: no plane hides the next one. */
    val lean = acos((gap * 0.56f / rx).coerceIn(0.2f, 0.62f))
    val cx = w * 0.54f
    private val mid = (planeY(0, planes, h) + planeY(planes - 1, planes, h)) / 2f
    private val n = planes
    fun height(plane: Float): Float = (mid - (planeY(0, n, h) - plane * (if (n > 1) gap else 0f))) / (sin(lean) * rx)
    val dy = mid - h / 2f
    val dx = cx - w / 2f
}

/**
 * The work as it really is: one constellation, standing on several glass discs above each other.
 * The top disc is the original, below it lie the musician's complexity levels, down to the
 * plainest. Every star is the same place of the music on each disc; threads of light join them,
 * and the beam marks where the musician last was. The ideas found in the work circle above. The
 * whole turns slowly, and a sideways stroke turns it by hand.
 */
@Composable
fun WorkConstellation(work: WorkScope, onLevel: (Long?) -> Unit, modifier: Modifier = Modifier, height: Dp = 320.dp) {
    val c = Rt.colors
    val clock = LocalCosmicClock.current
    val motion = Rt.fx.motion
    val scope = rememberCoroutineScope()
    val figure = remember(work.piece) { figureOf(work) }
    val original = stringResource(R.string.role_original)
    val planes = remember(work, original) {
        work.levels.map { l -> Plane(l.id, l.name, work.mapOf(null, l.id).light(Perspective.PLAY), work.scoreOf(l.id) != null) } + Plane(null, original, 1f, work.original != null)
    }
    val ideas: List<Knowledge> = remember(work) { work.data.net.ofWork(work.id).take(8) }
    val bar = work.state?.lastBar ?: 0
    val here = figure.bars.indexOfFirst { bar in it }.coerceAtLeast(0)
    val rise = remember(work.id) { Animatable(if (motion) 0f else 1f) }
    LaunchedEffect(work.id) { rise.animateTo(1f, tween(1900, easing = FastOutSlowInEasing)) }
    val spin = remember { Animatable(0f) }
    val measurer = rememberTextMeasurer()
    val label: TextStyle = MaterialTheme.typography.labelSmall
    val description = stringResource(R.string.work_constellation, work.piece.title, planes.size)
    val path = remember { Path() }
    val lens = remember { ULens() }

    Canvas(
        modifier.fillMaxWidth().height(height).testTag("work_constellation").semantics { contentDescription = description }
            .draggable(
                rememberDraggableState { dx -> scope.launch { spin.snapTo(spin.value - dx / 260f) } }, Orientation.Horizontal,
                onDragStopped = { v -> if (motion) scope.launch { spin.animateDecay(-v / 260f, exponentialDecay(1.2f)) } },
            )
            .pointerInput(planes) {
                detectTapGestures { p ->
                    val i = planes.indices.minBy { abs(planeY(it, planes.size, size.height.toFloat()) - p.y) }
                    onLevel(planes[i].levelId)
                }
            },
    ) {
        val t = if (motion) clock.time.value else 0f
        val w = size.width
        val h = size.height
        // A title inside the picture; the same names stand in full size in the list below it.
        val rim = label.copy(fontSize = label.fontSize * (1.15f / fontScale).coerceAtMost(1f))
        val stand = Stand(planes.size, w, h)
        val r = rise.value
        val top = planes.lastIndex
        lens.aim(UCamera(0f, 0f, stand.rx, 0.35f + t * 0.06f + spin.value + (1f - r) * 1.8f, stand.lean + 0.03f * sin(t * 0.13f)), w, h)
        // The discs unfold from the original downwards.
        fun level(k: Int): Float { val z0 = stand.height(top.toFloat()); return z0 + (stand.height(k.toFloat()) - z0) * r }
        fun at(x: Float, y: Float, z: Float): Offset { lens.project(x, y, z); return Offset(lens.px + stand.dx, lens.py + stand.dy) }
        fun star(i: Int, k: Int): Offset = at(figure.x[i], figure.y[i], level(k) + 0.03f * sin(i * 1.3f))
        fun disc(z: Float, radius: Float) {
            path.rewind()
            for (i in 0 until 56) { val a = i * TAU / 56; val p = at(cos(a) * radius, sin(a) * radius, z); if (i == 0) path.moveTo(p.x, p.y) else path.lineTo(p.x, p.y) }
            path.close()
        }
        fun idea(i: Int) {
            val k = ideas[i]
            val ang = i * TAU / ideas.size + t * 0.16f
            val z = level(top) + 0.3f + 0.12f * sin(ang * 1f + 0.8f) + 0.03f * sin(t * 0.7f + i)
            val p = at(cos(ang) * 1.2f, sin(ang) * 1.2f, z)
            val size = lens.k
            val col = k.type.color(c)
            val links = work.data.net.worksOf(k.id).size
            // Its shadow falls on the original.
            val foot = at(cos(ang) * 1.02f, sin(ang) * 1.02f, level(top))
            drawCircle(col.copy(alpha = 0.12f), 3.5.dp.toPx() * size, foot)
            for (j in 1..5) {
                val a = ang - j * 0.055f
                drawCircle(col.copy(alpha = 0.22f * (1f - j / 6f)), (2.4f - j * 0.3f).dp.toPx() * size, at(cos(a) * 1.2f, sin(a) * 1.2f, z))
            }
            drawCircle(Brush.radialGradient(listOf(col.copy(alpha = 0.5f), Color.Transparent), p, (9f + links * 2f).dp.toPx() * size), (9f + links * 2f).dp.toPx() * size, p)
            drawCircle(col, 2.9.dp.toPx() * size, p)
            drawCircle(Color.White.copy(alpha = 0.7f), 1.dp.toPx() * size, p - Offset(0.8.dp.toPx(), 0.8.dp.toPx()) * size)
            // An idea that lives in other works too reaches beyond this one.
            if (links > 1) {
                val out = at(cos(ang) * 1.9f, sin(ang) * 1.9f, z + 0.35f)
                drawLine(Brush.linearGradient(listOf(col.copy(alpha = 0.7f), Color.Transparent), p, out), p, out, 1.2.dp.toPx())
            }
        }
        // Light rising through the discs.
        drawRect(Brush.radialGradient(listOf(c.gold.copy(alpha = 0.16f * c.glow), Color.Transparent), Offset(stand.cx, h * 0.3f), w * 0.6f))
        for (k in planes.indices) {
            val plane = planes[k]
            val first = k == top
            val tone = if (planes.size == 1) c.gold else lerp(c.violet, c.gold, k / (planes.size - 1f))
            val z = level(k)
            // Ideas on the far side pass behind the original.
            if (first) for (i in ideas.indices) if (sin(i * TAU / ideas.size + t * 0.16f + lens.turn) < 0f) idea(i)
            val centre = at(0f, 0f, z)
            // A disc of glass with a bevelled edge.
            disc(z - 0.045f, 1.13f)
            drawPath(path, tone.copy(alpha = if (first) 0.2f else 0.13f), style = Stroke(1.dp.toPx()))
            disc(z, 1.13f)
            drawPath(path, Brush.linearGradient(listOf(tone.copy(alpha = if (c.isDark) 0.2f else 0.16f), tone.copy(alpha = 0.03f), tone.copy(alpha = 0.1f)), Offset(centre.x - stand.rx, centre.y - stand.rx * 0.4f), Offset(centre.x + stand.rx, centre.y + stand.rx * 0.4f)))
            drawPath(path, tone.copy(alpha = if (first) 0.6f else 0.38f), style = Stroke(1.2.dp.toPx()))
            disc(z, 1.04f)
            drawPath(path, tone.copy(alpha = 0.16f), style = Stroke(0.7.dp.toPx()))
            // The scale of the bars around its edge: it shows the turning.
            for (i in 0 until 24) {
                val a = i * TAU / 24
                val long = i % 6 == 0
                val p = at(cos(a) * 1.13f, sin(a) * 1.13f, z)
                val near = lens.k
                drawLine(tone.copy(alpha = (if (long) 0.75f else 0.35f) * (near * near).coerceIn(0.4f, 1.2f).coerceAtMost(1f)), p, at(cos(a) * (if (long) 1.02f else 1.075f), sin(a) * (if (long) 1.02f else 1.075f), z), (if (long) 1.6f else 0.9f).dp.toPx())
            }
            val glow = if (first) 1f else 0.32f + 0.68f * plane.light
            // Threads up to the next disc: the same place of the music.
            if (!first) for (i in figure.x.indices) if (i % 3 == 0 || i == figure.x.lastIndex) {
                val a = star(i, k)
                val b = star(i, k + 1)
                drawLine(Brush.linearGradient(listOf(tone.copy(alpha = 0.22f * r), tone.copy(alpha = 0.03f)), a, b), a, b, 0.7.dp.toPx())
            }
            for (i in 0 until figure.x.size - 1) {
                val lit = if (first) (figure.levels[i] + figure.levels[i + 1]) / 2 else plane.light
                val a = star(i, k)
                val near = lens.k
                drawLine(tone.copy(alpha = (0.16f + 0.55f * lit) * (if (plane.scored) 1f else 0.5f)), a, star(i + 1, k), (0.9f + lit).dp.toPx() * near, StrokeCap.Round)
            }
            for (i in figure.x.indices) {
                // A plainer level keeps fewer stars: the frame of the same figure.
                if (!first && i % (planes.size - k).coerceIn(1, 4) != 0 && i != figure.x.lastIndex) continue
                val p = star(i, k)
                val near = lens.k
                val lit = if (first) figure.levels[i] else plane.light
                val tw = if (motion) 0.82f + 0.18f * sin(t * (0.6f + (i % 7) * 0.12f) + i * 1.7f) else 1f
                if (first && lit >= 0.7f) heroFlare(p, (1.6f + 1.6f * lit).dp.toPx() * near, tone, 0.55f * tw)
                val star = if (lit > 0.02f) lerp(tone, if (c.isDark) Color.White else c.textPrimary, 0.35f * lit) else c.outlineStrong
                drawCircle(star.copy(alpha = ((0.35f + 0.65f * lit) * tw * glow.coerceAtLeast(0.45f)).coerceAtMost(1f)), (1.3f + 1.5f * lit).dp.toPx() * near, p)
            }
            // A light plays the work on every disc at once.
            if (motion && figure.x.size > 1 && r > 0.95f) {
                val u = (t / (7f + figure.x.size * 0.2f) % 1.1f) * (figure.x.size - 1)
                for (j in 0 until 6) {
                    val v = u - j * 0.16f
                    if (v < 0f || v >= figure.x.size - 1) continue
                    val i = v.toInt()
                    val a = star(i, k)
                    val near = lens.k
                    val p = a + (star(i + 1, k) - a) * (v - i)
                    val rad = (if (j == 0) 7f else 5f - j * 0.6f).dp.toPx() * near
                    drawCircle(Brush.radialGradient(listOf((if (j == 0 && c.isDark) Color.White else tone).copy(alpha = 0.8f * (1f - j / 6f)), Color.Transparent), p, rad), rad, p)
                }
            }
            // Its name, engraved at the rim.
            val text = measurer.measure(plane.name, rim, overflow = TextOverflow.Ellipsis, maxLines = 1, constraints = Constraints(maxWidth = (w * 0.34f).toInt()))
            drawText(text, tone.let { if (c.isDark) lerp(it, Color.White, 0.25f) else lerp(it, Color.Black, 0.25f) }.copy(alpha = r), Offset(8.dp.toPx(), centre.y - 10.dp.toPx() - text.size.height))
        }
        // The beam: one musical place on every level.
        if (planes.isNotEmpty() && figure.x.isNotEmpty()) {
            val a = star(here, top)
            val b = star(here, 0)
            drawLine(Brush.verticalGradient(listOf(c.teal.copy(alpha = 0f), c.teal.copy(alpha = 0.75f), c.teal.copy(alpha = 0.25f)), a.y - 60.dp.toPx(), b.y + 14.dp.toPx()), Offset(a.x, a.y - 60.dp.toPx()), Offset(b.x, b.y + 14.dp.toPx()), 2.dp.toPx(), blendMode = if (c.isDark) BlendMode.Plus else BlendMode.SrcOver)
            for (k in planes.indices) {
                val p = star(here, k)
                val q = 5.dp.toPx() * lens.k
                drawOval(c.teal, Offset(p.x - q, p.y - q * cos(stand.lean)), Size(q * 2, q * 2 * cos(stand.lean)), style = Stroke(1.4.dp.toPx()))
            }
            heroFlare(a, 3.2.dp.toPx(), c.teal, 0.8f)
        }
        for (i in ideas.indices) if (sin(i * TAU / ideas.size + t * 0.16f + lens.turn) >= 0f) idea(i)
    }
}

private const val TAU = (2 * PI).toFloat()

/** Distance of two planes; many levels stand closer, never on top of each other. */
private fun planeGap(n: Int, h: Float): Float = if (n <= 1) h * 0.4f else minOf(h * 0.62f / (n - 1), h * 0.225f)

private fun planeY(i: Int, n: Int, h: Float): Float = if (n <= 1) h * 0.52f else h * 0.54f + planeGap(n, h) * (n - 1) / 2f - i * planeGap(n, h)
