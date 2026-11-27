package hu.voxbenedicta.repertoire.feature.engage

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import hu.voxbenedicta.repertoire.ui.celebration.TAU
import hu.voxbenedicta.repertoire.ui.celebration.span
import hu.voxbenedicta.repertoire.ui.celebration.starGlyph
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.cosmos.LocalFx
import hu.voxbenedicta.repertoire.ui.cosmos.LocalWorld
import hu.voxbenedicta.repertoire.ui.cosmos.heroFlare
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.theme.RtColors
import hu.voxbenedicta.repertoire.ui.theme.stateColor
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random

// ───────────────────────── Constellation ignition ─────────────────────────

/** One star of a piece's constellation: a run of bars at a position in the unit square. */
internal class StarGroup(val bars: IntRange, val x: Float, val y: Float)

/**
 * A piece's constellation: up to [maxStars] stars along a spiral arm, each standing for a
 * run of consecutive bars. Deterministic for a piece (seeded by [seed]).
 */
internal fun constellationGroups(totalBars: Int, seed: Int, maxStars: Int = 30): List<StarGroup> {
    if (totalBars <= 0) return emptyList()
    val per = ceil(totalBars / maxStars.toFloat()).toInt().coerceAtLeast(1)
    val n = ceil(totalBars / per.toFloat()).toInt()
    val rnd = Random(seed)
    val phase = rnd.nextFloat() * TAU
    val turns = 1.05f + rnd.nextFloat() * 0.35f
    return List(n) { k ->
        val t = if (n == 1) 0.5f else k / (n - 1f)
        val r = 0.1f + 0.36f * sqrt(t)
        val a = phase + t * TAU * turns
        val jx = (rnd.nextFloat() - 0.5f) * 0.06f
        val jy = (rnd.nextFloat() - 0.5f) * 0.06f
        StarGroup(k * per until min(totalBars, (k + 1) * per), 0.5f + r * cos(a) + jx, 0.5f + r * sin(a) * 0.82f + jy)
    }
}

private fun groupColor(c: RtColors, p: PieceProgress, g: IntRange): Pair<Color, Float> {
    var learned = 0; var stable = 0; var ready = 0; var started = 0
    for (i in g) {
        val l = p.bars.getOrZero(i)
        if (l >= BarState.LEARNING.level) started++
        if (l >= BarState.LEARNED.level) learned++
        if (l >= BarState.STABLE.level) stable++
        if (l >= BarState.PERFORMANCE_READY.level) ready++
    }
    val n = g.count().coerceAtLeast(1)
    val lf = learned / n.toFloat()
    val warm = lerp(c.gold, Color.White, 0.45f)
    val color = when {
        ready == n -> lerp(c.statePerformance, Color.White, 0.25f)
        stable == n -> lerp(c.stateStable, Color.White, 0.25f)
        learned > 0 -> lerp(lerp(c.textTertiary, warm, 0.5f), warm, lf)
        started > 0 -> lerp(c.textTertiary, c.stateLearning, 0.5f)
        else -> c.textTertiary
    }
    // Brightness 0.25 (dark sky) … 1 (fully learned).
    return color to (0.25f + 0.75f * max(lf, if (started > 0) 0.15f else 0f))
}

/**
 * The piece's constellation as it was before the session; the stars of newly learned bars
 * ignite in order as [progress] runs 0 → 1, and newly stable transitions light up as
 * bridges. With [progress] = 1 it is the calm, finished picture.
 */
@Composable
internal fun ConstellationIgnition(
    before: PieceProgress,
    after: PieceProgress,
    newlyLearned: List<Int>,
    seed: Int,
    progress: Float,
    bridging: Boolean,
    modifier: Modifier = Modifier,
    description: String = "",
) {
    val c = Rt.colors
    val clock = LocalCosmicClock.current
    val motion = LocalFx.current.motion
    val world = LocalWorld.current
    val groups = remember(after.totalBars, seed) { constellationGroups(after.totalBars, seed) }
    val newSet = remember(newlyLearned) { newlyLearned.toSet() }
    val igniting = remember(groups, newSet) { groups.indices.filter { g -> groups[g].bars.any { it in newSet } } }
    // Groups that changed state without a newly learned bar (e.g. learned → stable) brighten quietly.
    Canvas(modifier.semantics { if (description.isNotEmpty()) contentDescription = description }) {
        val w = size.width
        val h = size.height
        val side = min(w, h * 1.22f)
        fun pos(g: StarGroup) = Offset(w / 2 + (g.x - 0.5f) * side, h / 2 + (g.y - 0.5f) * side)
        val time = if (motion) clock.time.value else 0f
        val m = igniting.size.coerceAtLeast(1)
        fun igniteStart(g: Int): Float {
            val j = igniting.indexOf(g)
            return if (j < 0) -1f else 0.12f + 0.68f * j / m
        }
        // Bridges first (under the stars).
        for (k in 0 until groups.size - 1) {
            val a = pos(groups[k])
            val b = pos(groups[k + 1])
            val tIndex = groups[k].bars.last
            val tb = if (bridging) TransitionState.fromLevel(before.transitions.getOrZero(tIndex)) else TransitionState.NONE
            val ta = if (bridging) TransitionState.fromLevel(after.transitions.getOrZero(tIndex)) else TransitionState.NONE
            val newlyStable = tb != TransitionState.STABLE && ta == TransitionState.STABLE
            val bridgeStart = 0.35f + 0.5f * k / groups.size
            val kb = if (newlyStable) span(progress, bridgeStart, bridgeStart + 0.22f) else 1f
            val shown = if (newlyStable && kb < 1f) tb else ta
            drawLine(c.textTertiary.copy(alpha = 0.16f), a, b, strokeWidth = 0.8.dp.toPx())
            when (shown) {
                TransitionState.STABLE -> {
                    drawLine(c.bridgeStable.copy(alpha = 0.28f), a, b, strokeWidth = 5.dp.toPx(), cap = StrokeCap.Round)
                    drawLine(lerp(c.bridgeStable, Color.White, 0.4f), a, b, strokeWidth = 1.4.dp.toPx(), cap = StrokeCap.Round)
                }
                TransitionState.PRACTICING -> drawLine(c.bridgePracticing.copy(alpha = 0.55f), a, b, strokeWidth = 1.1.dp.toPx(), cap = StrokeCap.Round)
                TransitionState.NONE -> {}
            }
            if (newlyStable && kb in 0.001f..0.999f) {
                // Light travelling along the new bridge.
                val head = Offset(a.x + (b.x - a.x) * kb, a.y + (b.y - a.y) * kb)
                drawLine(Brush.linearGradient(listOf(Color.Transparent, lerp(c.bridgeStable, Color.White, 0.6f)), a, head), a, head, strokeWidth = 2.dp.toPx(), cap = StrokeCap.Round)
                drawCircle(Brush.radialGradient(listOf(Color.White.copy(alpha = 0.9f), c.bridgeStable.copy(alpha = 0.3f), Color.Transparent), head, 9.dp.toPx()), 9.dp.toPx(), head)
            }
        }
        // Stars.
        val base = 3.2.dp.toPx()
        groups.forEachIndexed { k, g ->
            val p = pos(g)
            val start = igniteStart(k)
            val ki = if (start < 0f) 1f else span(progress, start, start + 0.16f)
            val (cb, bb) = groupColor(c, before, g.bars)
            val (ca, ba) = groupColor(c, after, g.bars)
            val col = lerp(cb, ca, ki)
            val bright = bb + (ba - bb) * ki
            val tw = if (motion) 0.85f + 0.15f * sin(time * (0.9f + (k % 5) * 0.17f) + k) else 1f
            val r = base * (0.55f + 0.75f * bright)
            drawCircle(Brush.radialGradient(listOf(col.copy(alpha = 0.45f * bright * tw), Color.Transparent), p, r * 4.2f), r * 4.2f, p)
            if (bright > 0.6f) starGlyph(p, r * 1.7f, col.copy(alpha = tw), glow = 0f)
            drawCircle(lerp(col, Color.White, 0.35f * bright).copy(alpha = (0.35f + 0.65f * bright) * tw), r * 0.7f, p)
            if (start >= 0f && ki in 0.001f..0.999f) {
                // The ignition: an expanding ring and a flare.
                drawCircle(lerp(c.gold, Color.White, 0.5f).copy(alpha = 0.8f * (1f - ki)), r * (1.5f + 9f * ki), p, style = Stroke(1.6.dp.toPx() * (1f - ki) + 0.4f))
                heroFlare(p, 5.dp.toPx(), world.dark.gold, sin(ki * Math.PI.toFloat()))
            }
        }
    }
}

// ───────────────────────── Before / after ─────────────────────────

private class TileGrid(val cols: Int, val rows: Int, val tile: Float, val gap: Float) {
    val height: Float get() = rows * tile + (rows - 1).coerceAtLeast(0) * gap
}

private fun tileGrid(n: Int, width: Float, maxHeight: Float, density: Float): TileGrid {
    var tile = 15f * density
    val gap = 2.5f * density
    while (true) {
        val cols = max(1, floor((width + gap) / (tile + gap)).toInt())
        val rows = ceil(n / cols.toFloat()).toInt()
        val g = TileGrid(cols, rows, tile, if (tile < 6f * density) 1f * density else gap)
        if (g.height <= maxHeight || tile <= 3f * density) return g
        tile *= 0.88f
    }
}

/**
 * The bar map before and after, revealed by a blade of light at [blade] (0–1 of the width):
 * left of it the map is as it is now, right of it as it was. Drag to compare.
 */
@Composable
internal fun BeforeAfterStrip(
    before: PieceProgress,
    after: PieceProgress,
    blade: Float,
    modifier: Modifier = Modifier,
    maxHeight: Dp = 170.dp,
    draggable: Boolean = true,
    description: String = "",
) {
    val c = Rt.colors
    val density = LocalDensity.current.density
    var manual by remember { mutableStateOf<Float?>(null) }
    BoxWithConstraints(modifier.fillMaxWidth()) {
        val wPx = constraints.maxWidth.toFloat()
        val grid = remember(after.totalBars, wPx) { tileGrid(after.totalBars, wPx, maxHeight.value * density, density) }
        val h = (grid.height / density).dp + 14.dp
        Canvas(
            Modifier.fillMaxWidth().height(h)
                .semantics { if (description.isNotEmpty()) contentDescription = description }
                .then(if (draggable) Modifier.pointerInput(Unit) { detectHorizontalDragGestures { change, _ -> manual = (change.position.x / size.width).coerceIn(0f, 1f) } } else Modifier),
        ) {
            val bx = (manual ?: blade).coerceIn(0f, 1f) * size.width
            val top = 7.dp.toPx()
            val gridW = grid.cols * grid.tile + (grid.cols - 1) * grid.gap
            val left = (size.width - gridW) / 2
            val cr = CornerRadius(grid.tile * 0.22f)
            for (i in 0 until after.totalBars) {
                val col = i % grid.cols
                val row = i / grid.cols
                val x = left + col * (grid.tile + grid.gap)
                val y = top + row * (grid.tile + grid.gap)
                val cx = x + grid.tile / 2
                val lb = before.bars.getOrZero(i)
                val la = after.bars[i]
                val revealed = cx <= bx
                val level = if (revealed) la else lb
                drawRoundRect(c.stateColor(level), Offset(x, y), Size(grid.tile, grid.tile), cr)
                if (la > lb) {
                    val near = 1f - (kotlin.math.abs(cx - bx) / (grid.tile * 3f)).coerceIn(0f, 1f)
                    if (revealed && near > 0f) drawRoundRect(Color.White.copy(alpha = 0.7f * near), Offset(x, y), Size(grid.tile, grid.tile), cr, blendMode = BlendMode.SrcOver)
                    if (revealed) drawRoundRect(lerp(c.gold, Color.White, 0.4f).copy(alpha = 0.55f), Offset(x, y), Size(grid.tile, grid.tile), cr, style = Stroke(1.dp.toPx()))
                }
            }
            if (bx > 0.5f && bx < size.width - 0.5f) {
                val bottom = top + grid.height
                drawRect(Brush.horizontalGradient(listOf(Color.Transparent, c.gold.copy(alpha = 0.28f), Color.Transparent), bx - 18.dp.toPx(), bx + 18.dp.toPx()), Offset(bx - 18.dp.toPx(), 0f), Size(36.dp.toPx(), size.height))
                drawLine(Brush.verticalGradient(listOf(Color.Transparent, lerp(c.gold, Color.White, 0.5f), Color.Transparent), 0f, size.height), Offset(bx, 0f), Offset(bx, size.height), strokeWidth = 2.dp.toPx())
                val mid = (top + bottom) / 2
                val d = 6.dp.toPx()
                drawPath(Path().apply { moveTo(bx, mid - d); lineTo(bx + d * 0.7f, mid); lineTo(bx, mid + d); lineTo(bx - d * 0.7f, mid); close() }, lerp(c.gold, Color.White, 0.3f))
            }
        }
    }
}

/** A small static strip of the bar map (summary: before and after one above the other). */
@Composable
internal fun BarStrip(progress: PieceProgress, highlight: PieceProgress?, modifier: Modifier = Modifier, maxHeight: Dp = 64.dp) {
    BeforeAfterStrip(highlight ?: progress, progress, blade = 1f, modifier = modifier, maxHeight = maxHeight, draggable = false)
}

// ───────────────────────── XP bar ─────────────────────────

/**
 * The ornate XP bar: a gilded capsule with pointed ends, a liquid-gold fill and a glowing
 * tip. [fraction] is read in the draw phase, so animating it never recomposes.
 */
@Composable
internal fun OrnateXpBar(fraction: () -> Float, modifier: Modifier = Modifier, height: Dp = 18.dp) {
    val c = Rt.colors
    val world = LocalWorld.current
    val metal = if (c.isDark) world.metal else world.metalLight
    Canvas(modifier.fillMaxWidth().height(height).drawWithCache { onDrawBehind { } }) {
        val h = size.height
        val w = size.width
        val p = h * 0.5f
        fun capsule(inset: Float) = Path().apply {
            moveTo(p + inset, inset); lineTo(w - p - inset, inset); lineTo(w - inset, h / 2)
            lineTo(w - p - inset, h - inset); lineTo(p + inset, h - inset); lineTo(inset, h / 2); close()
        }
        val outer = capsule(0.7f)
        drawPath(outer, Brush.verticalGradient(listOf(c.backgroundDeep, c.surfaceHighest)))
        val f = fraction().coerceIn(0f, 1f)
        val fillW = (w - 2 * 3.dp.toPx()) * f
        if (fillW > 0f) {
            val inner = capsule(3.dp.toPx())
            clipPathCompat(inner) {
                drawRect(Brush.horizontalGradient(listOf(c.goldDeep, c.gold, lerp(c.gold, Color.White, 0.45f)), 0f, 3.dp.toPx() + fillW), Offset(0f, 0f), Size(3.dp.toPx() + fillW, h))
                drawRect(Brush.verticalGradient(listOf(Color.White.copy(alpha = 0.35f), Color.Transparent), 0f, h * 0.55f), Offset(0f, 0f), Size(3.dp.toPx() + fillW, h * 0.55f))
            }
            val tip = Offset(3.dp.toPx() + fillW, h / 2)
            drawCircle(Brush.radialGradient(listOf(Color.White.copy(alpha = 0.8f), c.gold.copy(alpha = 0.35f), Color.Transparent), tip, h * 1.3f), h * 1.3f, tip)
        }
        for (k in 1 until 10) {
            val x = p + (w - 2 * p) * k / 10f
            drawLine(metal[1].copy(alpha = 0.35f), Offset(x, h * 0.28f), Offset(x, h * 0.72f), strokeWidth = 0.8.dp.toPx())
        }
        drawPath(outer, Brush.linearGradient(metal, Offset.Zero, Offset(w, h)), style = Stroke(1.3.dp.toPx()))
    }
}

private inline fun androidx.compose.ui.graphics.drawscope.DrawScope.clipPathCompat(path: Path, block: androidx.compose.ui.graphics.drawscope.DrawScope.() -> Unit) {
    drawContext.canvas.save()
    drawContext.canvas.clipPath(path)
    block()
    drawContext.canvas.restore()
}
