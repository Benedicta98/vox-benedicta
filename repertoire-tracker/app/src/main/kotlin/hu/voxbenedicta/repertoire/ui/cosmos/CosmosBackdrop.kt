package hu.voxbenedicta.repertoire.ui.cosmos

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PointMode
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.IntSize
import hu.voxbenedicta.repertoire.ui.theme.Rt
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random

private const val TAU = (2 * PI).toFloat()

/** A star of a parallax layer, in unit coordinates. */
private class StarSpec(val x: Float, val y: Float, val group: Int)

private class StarLayer(val groups: List<List<Offset>>, val radii: FloatArray, val colors: List<Color>, val phases: FloatArray)

private fun buildStars(seed: Int, count: Int, size: Size, minR: Float, maxR: Float, palette: List<Color>): StarLayer {
    val rnd = Random(seed)
    val groupCount = 9
    val lists = List(groupCount) { ArrayList<Offset>() }
    repeat(count) {
        // Denser near the "galactic band" for a natural sky.
        val x = rnd.nextFloat()
        val band = 0.35f + 0.25f * sin(x * 3.1f + seed)
        val y = if (rnd.nextFloat() < 0.45f) (band + (rnd.nextFloat() - 0.5f) * 0.35f) else rnd.nextFloat()
        lists[rnd.nextInt(groupCount)] += Offset(x * size.width, ((y % 1f + 1f) % 1f) * size.height)
    }
    val radii = FloatArray(groupCount) { g -> minR + (maxR - minR) * ((g % 3) / 2f) }
    val colors = List(groupCount) { g -> palette[g % palette.size] }
    val phases = FloatArray(groupCount) { rnd.nextFloat() * TAU }
    return StarLayer(lists, radii, colors, phases)
}

private fun DrawScope.drawStarLayer(layer: StarLayer, alpha: Float, t: Float, twinkle: Float, shift: Float) {
    val h = size.height
    val s = ((shift % h) + h) % h
    for (g in layer.groups.indices) {
        val pts = layer.groups[g]
        if (pts.isEmpty()) continue
        val tw = if (twinkle > 0f) 0.62f + 0.38f * sin(t * (0.6f + g * 0.17f) * twinkle + layer.phases[g]) else 0.85f
        val col = layer.colors[g].copy(alpha = (alpha * tw).coerceIn(0f, 1f))
        val r = layer.radii[g]
        translate(top = -s) { drawPoints(pts, PointMode.Points, col, strokeWidth = r * 2, cap = StrokeCap.Round) }
        if (s > 0f) translate(top = h - s) { drawPoints(pts, PointMode.Points, col, strokeWidth = r * 2, cap = StrokeCap.Round) }
    }
}

/**
 * The living backdrop of every screen: sky, nebula, three depth layers of stars, the
 * world's painted scene, light shafts and its atmosphere. Static parts are cached; only
 * the cheap ambient layer reads the shared clock, so nothing recomposes while it moves.
 */
@Composable
fun CosmosBackdrop(modifier: Modifier = Modifier, intensity: Float = 1f, scene: Boolean = true, content: @Composable BoxScope.() -> Unit = {}) {
    val c = Rt.colors
    val world = LocalWorld.current
    val fx = LocalFx.current
    val dark = c.isDark
    val sky = if (dark) world.sky else listOf(lerp(c.background, Color.White, 0.4f), c.background, c.backgroundDeep)
    Box(modifier.fillMaxSize().background(Brush.verticalGradient(sky))) {
        BoxWithConstraints(Modifier.fillMaxSize()) {
            val density = LocalDensity.current
            val wPx = with(density) { maxWidth.toPx() }.toInt().coerceAtLeast(1)
            val hPx = with(density) { maxHeight.toPx() }.toInt().coerceAtLeast(1)
            val nebula = rememberNebula(world, wPx, hPx, dark, if (dark) 0.85f * intensity else 0.6f * intensity)
            AmbientSky(world, nebula, IntSize(wPx, hPx), dark, fx, intensity)
            if (scene) SceneLayer(world, dark, fx, intensity)
            if (fx.particles > 0 && intensity > 0.3f) ParticleLayer(world, dark, fx.particles)
            Vignette(dark)
        }
        content()
    }
}

/** Nebula + stars (+ hero flares). */
@Composable
private fun AmbientSky(world: WorldStyle, nebula: androidx.compose.ui.graphics.ImageBitmap?, sizePx: IntSize, dark: Boolean, fx: Fx, intensity: Float) {
    val clock = LocalCosmicClock.current
    val parallax = LocalParallax.current
    val c = Rt.colors
    val density = LocalDensity.current.density
    val starCount = (240 * world.starDensity * fx.starDensity * intensity).toInt()
    val starPalette = if (dark) listOf(Color(0xFFE8F0FF), Color(0xFFFFF4DC), Color(0xFFBFD8FF), world.dark.teal.copy(alpha = 1f), world.dark.gold) else
        listOf(c.goldDeep, c.violet, c.teal)
    Box(
        Modifier.fillMaxSize().drawWithCache {
            val far = buildStars(world.seed, starCount, size, 0.45f * density, 0.9f * density, starPalette)
            val mid = buildStars(world.seed + 1, starCount / 3, size, 0.8f * density, 1.4f * density, starPalette)
            val near = buildStars(world.seed + 2, starCount / 9 + 4, size, 1.3f * density, 2.1f * density, starPalette)
            val rnd = Random(world.seed + 5)
            val heroes = List((6 * world.starDensity).toInt().coerceIn(2, 9)) { Offset(rnd.nextFloat() * size.width, rnd.nextFloat() * size.height * 0.75f) }
            onDrawBehind {
                val t = clock.time.value * world.tempo
                val p = parallax.offset.floatValue
                val starAlpha = if (dark) 1f else 0.5f
                if (nebula != null) {
                    val drift = if (fx.motion) sin(t * 0.03f) * 0.02f else 0f
                    val breathe = if (fx.motion) 0.9f + 0.1f * sin(t * 0.12f) else 1f
                    val scale = 1.12f + drift
                    val w = size.width * scale
                    val h = size.height * scale
                    val dx = (size.width - w) / 2 + sin(t * 0.021f) * size.width * 0.03f
                    val dy = (size.height - h) / 2 - (p * 0.015f).coerceIn(0f, size.height * 0.06f)
                    drawImage(
                        nebula, dstOffset = androidx.compose.ui.unit.IntOffset(dx.toInt(), dy.toInt()),
                        dstSize = IntSize(w.toInt(), h.toInt()), alpha = (if (dark) 1f else 0.7f) * breathe, filterQuality = FilterQuality.Low,
                    )
                }
                val twinkle = if (fx.motion) 1f else 0f
                drawStarLayer(far, 0.55f * starAlpha, t, twinkle, p * 0.02f)
                drawStarLayer(mid, 0.75f * starAlpha, t, twinkle, p * 0.05f)
                drawStarLayer(near, 0.95f * starAlpha, t, twinkle, p * 0.1f)
                if (dark) {
                    heroes.forEachIndexed { i, hp ->
                        val pulse = if (fx.motion) 0.7f + 0.3f * sin(t * (0.5f + i * 0.13f) + i) else 0.85f
                        val pos = Offset(hp.x, hp.y - (p * 0.1f) % size.height)
                        heroFlare(pos, (5f + (i % 3) * 2f) * density, world.dark.gold.copy(alpha = 1f), pulse)
                    }
                }
            }
        },
    )
}

/** A bright star with soft glow and four diffraction spikes. */
fun DrawScope.heroFlare(pos: Offset, r: Float, tint: Color, strength: Float) {
    val white = Color.White
    drawCircle(Brush.radialGradient(listOf(lerp(tint, white, 0.6f).copy(alpha = 0.35f * strength), Color.Transparent), pos, r * 4f), r * 4f, pos)
    val len = r * 5.5f * strength
    drawLine(Brush.horizontalGradient(listOf(Color.Transparent, white.copy(alpha = 0.7f * strength), Color.Transparent), pos.x - len, pos.x + len), Offset(pos.x - len, pos.y), Offset(pos.x + len, pos.y), strokeWidth = r * 0.16f)
    drawLine(Brush.verticalGradient(listOf(Color.Transparent, white.copy(alpha = 0.7f * strength), Color.Transparent), pos.y - len, pos.y + len), Offset(pos.x, pos.y - len), Offset(pos.x, pos.y + len), strokeWidth = r * 0.16f)
    drawCircle(white.copy(alpha = 0.95f * strength), r * 0.35f, pos)
}

// ─────────────────────────────── Scenes ───────────────────────────────

@Composable
private fun SceneLayer(world: WorldStyle, dark: Boolean, fx: Fx, intensity: Float) {
    val clock = LocalCosmicClock.current
    val parallax = LocalParallax.current
    val c = Rt.colors
    val density = LocalDensity.current.density
    val sil = if (dark) world.silhouette else lerp(c.outline, c.background, 0.3f)
    val light = if (dark) world.sceneLight else c.goldDeep
    Box(
        Modifier.fillMaxSize().drawWithCache {
            val w = size.width
            val h = size.height
            val scene = buildScene(world.scene, w, h, world.seed, density)
            onDrawBehind {
                val t = clock.time.value * world.tempo
                val p = parallax.offset.floatValue
                val a = intensity * (if (dark) 1f else 0.55f)
                drawScene(scene, world, sil, light, t, p, fx.motion, a, dark, density)
                if (world.lightRays && dark) lightRays(world, t, fx.motion, a)
            }
        },
    )
}

/** Precomputed, size-dependent geometry of a scene. */
private class Scene(
    val kind: SceneKind,
    val paths: List<Path>,
    val accents: List<Offset>,
    val points: List<Offset> = emptyList(),
    val pointColors: List<Color> = emptyList(),
    val anchor: Offset = Offset.Zero,
    val radius: Float = 0f,
)

private fun buildScene(kind: SceneKind, w: Float, h: Float, seed: Int, d: Float): Scene {
    val rnd = Random(seed * 13 + 1)
    return when (kind) {
        SceneKind.ARCHIVE -> {
            // Endless shelves of light receding at both sides, a grand arch above.
            val paths = ArrayList<Path>()
            val accents = ArrayList<Offset>()
            for (side in 0..1) {
                for (depth in 0 until 3) {
                    val colW = w * (0.2f - depth * 0.045f)
                    val x0 = if (side == 0) depth * w * 0.07f else w - depth * w * 0.07f - colW
                    val top = h * (0.38f + depth * 0.1f)
                    val p = Path().apply { addRect(Rect(x0, top, x0 + colW, h)) }
                    paths += p
                    var y = top + 14 * d
                    while (y < h) {
                        var x = x0 + 4 * d
                        while (x < x0 + colW - 4 * d) {
                            if (rnd.nextFloat() < 0.18f) accents += Offset(x, y - 6 * d)
                            x += 5 * d
                        }
                        y += (18 - depth * 3) * d
                    }
                }
            }
            val arch = Path().apply {
                val cx = w / 2
                val r = w * 0.46f
                moveTo(cx - r, h * 0.62f)
                lineTo(cx - r, h * 0.24f)
                arcTo(Rect(cx - r, h * 0.24f - r, cx + r, h * 0.24f + r), 180f, 180f, false)
                lineTo(cx + r, h * 0.62f)
            }
            Scene(kind, paths + arch, accents, anchor = Offset(w / 2, h * 0.24f), radius = w * 0.46f)
        }
        SceneKind.OBSERVATORY -> {
            val r = w * 0.62f
            val cx = w * 0.5f
            val cy = h + r * 0.32f
            val dome = Path().apply { addOval(Rect(cx - r, cy - r, cx + r, cy + r)) }
            val slit = Path().apply {
                moveTo(cx - r * 0.07f, cy - r * 0.98f); lineTo(cx + r * 0.07f, cy - r * 0.98f)
                lineTo(cx + r * 0.1f, cy - r * 0.55f); lineTo(cx - r * 0.1f, cy - r * 0.55f); close()
            }
            val scope = Path().apply {
                val bx = cx
                val by = cy - r * 0.72f
                moveTo(bx - 8 * d, by); lineTo(bx + w * 0.22f, by - h * 0.16f); lineTo(bx + w * 0.22f + 9 * d, by - h * 0.16f + 12 * d)
                lineTo(bx + 6 * d, by + 10 * d); close()
            }
            val pole = Offset(w * 0.82f, h * 0.1f)
            val trails = ArrayList<Path>()
            repeat(26) { i ->
                val rr = (0.07f + i * 0.055f) * w
                val start = rnd.nextFloat() * 360f
                val sweep = 18f + rnd.nextFloat() * 48f
                trails += Path().apply { arcTo(Rect(pole.x - rr, pole.y - rr, pole.x + rr, pole.y + rr), start, sweep, true) }
            }
            Scene(kind, listOf(dome, slit, scope) + trails, emptyList(), anchor = pole, radius = r)
        }
        SceneKind.FOREST -> {
            val layers = ArrayList<Path>()
            for (layer in 0 until 3) {
                val base = h * (0.74f + layer * 0.07f)
                val p = Path().apply {
                    moveTo(0f, h); lineTo(0f, base)
                    var x = 0f
                    while (x < w + 30 * d) {
                        val treeW = (26 + rnd.nextInt(30) + layer * 8) * d
                        val treeH = (70 + rnd.nextInt(110) - layer * 10) * d
                        lineTo(x + treeW * 0.5f, base - treeH)
                        lineTo(x + treeW, base - rnd.nextInt(14) * d)
                        x += treeW * (0.75f + rnd.nextFloat() * 0.3f)
                    }
                    lineTo(w, h); close()
                }
                layers += p
            }
            Scene(kind, layers, emptyList(), anchor = Offset(w * 0.82f, h * 0.1f), radius = w * 0.16f)
        }
        SceneKind.SYMPHONY -> {
            val cx = w * 0.6f
            val cy = h * 0.27f
            val pts = ArrayList<Offset>()
            val cols = ArrayList<Color>()
            val palette = listOf(Color(0xFF7DF9FF), Color(0xFFFF8BD8), Color(0xFFFFE08A), Color(0xFFB79CFF))
            repeat(520) {
                val arm = it % 2
                val tt = rnd.nextFloat() * 3.4f
                val ang = tt * 2.4f + arm * PI.toFloat()
                val rr = (0.015f + 0.11f * tt) * w
                val jitter = (rnd.nextFloat() - 0.5f) * 0.035f * w * (1 + tt)
                pts += Offset(cx + cos(ang) * rr + jitter, cy + sin(ang) * rr * 0.55f + jitter * 0.5f)
                cols += if (tt < 0.5f) Color(0xFFFFF2D0) else palette[rnd.nextInt(palette.size)]
            }
            val rings = List(3) { i -> Path().apply { val rx = w * (0.32f + i * 0.17f); val ry = rx * 0.32f; addOval(Rect(cx - rx, cy - ry, cx + rx, cy + ry)) } }
            Scene(kind, rings, emptyList(), pts, cols, anchor = Offset(cx, cy), radius = w * 0.32f)
        }
        SceneKind.MANUSCRIPT -> {
            val staves = ArrayList<Path>()
            val notes = ArrayList<Offset>()
            repeat(5) { s ->
                val baseY = h * (0.12f + s * 0.19f) + rnd.nextFloat() * 20 * d
                val amp = (10 + rnd.nextInt(26)) * d
                val ph = rnd.nextFloat() * TAU
                for (line in 0 until 5) {
                    staves += Path().apply {
                        var x = -20 * d
                        moveTo(x, baseY + line * 6 * d + sin(ph) * amp)
                        while (x < w + 20 * d) {
                            x += 8 * d
                            lineTo(x, baseY + line * 6 * d + sin(x / w * 3.2f + ph) * amp)
                        }
                    }
                }
                repeat(6) {
                    val x = rnd.nextFloat() * w
                    notes += Offset(x, baseY + rnd.nextInt(5) * 6 * d + sin(x / w * 3.2f + ph) * amp)
                }
            }
            Scene(kind, staves, notes)
        }
        SceneKind.CATHEDRAL -> {
            val arches = ArrayList<Path>()
            for (side in 0..1) for (depth in 0 until 3) {
                val aw = w * (0.24f - depth * 0.05f)
                val x0 = if (side == 0) depth * w * 0.09f else w - depth * w * 0.09f - aw
                val top = h * (0.34f + depth * 0.08f)
                arches += Path().apply {
                    moveTo(x0, h); lineTo(x0, top + aw * 0.6f)
                    quadraticTo(x0, top, x0 + aw / 2, top - aw * 0.15f)
                    quadraticTo(x0 + aw, top, x0 + aw, top + aw * 0.6f)
                    lineTo(x0 + aw, h)
                    lineTo(x0 + aw - 7 * d, h); lineTo(x0 + aw - 7 * d, top + aw * 0.62f)
                    quadraticTo(x0 + aw - 7 * d, top + 9 * d, x0 + aw / 2, top - aw * 0.08f)
                    quadraticTo(x0 + 7 * d, top + 9 * d, x0 + 7 * d, top + aw * 0.62f)
                    lineTo(x0 + 7 * d, h); close()
                }
            }
            Scene(kind, arches, emptyList(), anchor = Offset(w / 2, h * 0.15f), radius = w * 0.27f)
        }
        SceneKind.SACRED -> {
            val pipes = ArrayList<Path>()
            val mouths = ArrayList<Offset>()
            val n = 23
            val pw = w / (n + 2f)
            for (i in 0 until n) {
                val k = abs(i - n / 2f) / (n / 2f)
                val ph = h * (0.16f + 0.22f * (1 - k) + 0.06f * cos(i * 1.7f))
                val x = pw * (i + 1.5f)
                val top = h - ph
                pipes += Path().apply {
                    addRoundRect(androidx.compose.ui.geometry.RoundRect(x - pw * 0.4f, top, x + pw * 0.4f, h + 10 * d, pw * 0.4f, pw * 0.4f))
                }
                mouths += Offset(x, h - ph * 0.22f)
            }
            Scene(kind, pipes, mouths, anchor = Offset(w / 2, h * 0.08f), radius = w * 0.12f)
        }
    }
}

private fun DrawScope.drawScene(s: Scene, world: WorldStyle, sil: Color, light: Color, t: Float, p: Float, motion: Boolean, a: Float, dark: Boolean, d: Float) {
    val w = size.width
    val h = size.height
    val shift = (p * 0.06f).coerceAtMost(h * 0.08f)
    when (s.kind) {
        SceneKind.ARCHIVE -> {
            val arch = s.paths.last()
            drawPath(arch, Brush.verticalGradient(listOf(light.copy(alpha = 0.22f * a), light.copy(alpha = 0.04f * a))), style = Stroke(1.6f * d))
            translate(top = -shift) {
                s.paths.dropLast(1).forEachIndexed { i, path ->
                    drawPath(path, sil.copy(alpha = (0.72f + (i % 3) * 0.08f) * a))
                    drawPath(path, light.copy(alpha = 0.08f * a), style = Stroke(1f * d))
                }
                // Candle-lit spines.
                s.accents.forEachIndexed { i, o ->
                    val flicker = if (motion) 0.6f + 0.4f * sin(t * 1.3f + i * 0.7f) else 0.8f
                    drawLine(light.copy(alpha = 0.22f * flicker * a), o, Offset(o.x, o.y + 6 * d), strokeWidth = 2.2f * d)
                }
            }
            // Floating pages circling the arch.
            repeat(9) { i ->
                val ang = (t * 0.05f + i * TAU / 9)
                val pos = Offset(s.anchor.x + cos(ang) * s.radius * 0.85f, s.anchor.y + sin(ang) * s.radius * 0.28f + s.radius * 0.1f)
                rotate(ang * 30f, pos) {
                    drawRect(light.copy(alpha = 0.18f * a), Offset(pos.x - 4 * d, pos.y - 5 * d), Size(8 * d, 10 * d))
                }
            }
        }
        SceneKind.OBSERVATORY -> {
            val trails = s.paths.drop(3)
            rotate(if (motion) t * 0.6f else 0f, s.anchor) {
                trails.forEachIndexed { i, path ->
                    drawPath(path, Color(0xFFBFD4FF).copy(alpha = (0.05f + (i % 4) * 0.025f) * a * (if (dark) 1f else 0.6f)), style = Stroke(1.1f * d, cap = StrokeCap.Round))
                }
            }
            drawCircle(Brush.radialGradient(listOf(Color.White.copy(alpha = 0.5f * a), Color.Transparent), s.anchor, 10 * d), 10 * d, s.anchor)
            translate(top = -shift) {
                drawPath(s.paths[0], sil.copy(alpha = 0.92f * a))
                drawPath(s.paths[0], Brush.verticalGradient(listOf(world.metal[1].copy(alpha = 0.35f * a), Color.Transparent), startY = h * 0.6f, endY = h), style = Stroke(1.5f * d))
                drawPath(s.paths[1], Brush.verticalGradient(listOf(light.copy(alpha = 0.25f * a), Color.Transparent)))
                drawPath(s.paths[2], sil.copy(alpha = a))
                drawPath(s.paths[2], world.metal[1].copy(alpha = 0.35f * a), style = Stroke(1f * d))
            }
        }
        SceneKind.FOREST -> {
            drawCircle(Brush.radialGradient(listOf(Color(0xFFF4F7D8).copy(alpha = 0.55f * a), Color(0xFFB9E3C6).copy(alpha = 0.12f * a), Color.Transparent), s.anchor, s.radius * 2.4f), s.radius * 2.4f, s.anchor)
            drawCircle(Color(0xFFF7F9E6).copy(alpha = 0.85f * a), s.radius * 0.32f, s.anchor)
            s.paths.forEachIndexed { i, path ->
                val layerShift = (p * (0.04f + i * 0.04f)).coerceAtMost(h * 0.1f)
                translate(top = -layerShift) {
                    val tone = lerp(lerp(world.sky[0], sil, 0.4f + i * 0.3f), sil, i / 2f)
                    drawPath(path, tone.copy(alpha = (0.75f + i * 0.12f) * a))
                }
                // Drifting mist between the layers.
                val mx = if (motion) sin(t * 0.04f + i) * w * 0.15f else 0f
                drawRect(
                    Brush.verticalGradient(listOf(Color.Transparent, Color(0xFFBFE8D6).copy(alpha = 0.05f * a), Color.Transparent), startY = h * (0.66f + i * 0.07f), endY = h * (0.78f + i * 0.07f)),
                    topLeft = Offset(mx - w * 0.2f, h * (0.66f + i * 0.07f)), size = Size(w * 1.4f, h * 0.12f),
                )
            }
        }
        SceneKind.SYMPHONY -> {
            drawCircle(Brush.radialGradient(listOf(Color(0xFFFFF2D0).copy(alpha = 0.6f * a), Color(0xFFFF8BD8).copy(alpha = 0.12f * a), Color.Transparent), s.anchor, s.radius * 0.6f), s.radius * 0.6f, s.anchor)
            rotate(if (motion) t * 1.2f else 0f, s.anchor) {
                // Grouped by colour: few draw calls for hundreds of stars.
                s.pointColors.distinct().forEach { col ->
                    val pts = s.points.filterIndexed { i, _ -> s.pointColors[i] == col }
                    drawPoints(pts, PointMode.Points, col.copy(alpha = 0.75f * a), strokeWidth = 1.6f * d, cap = StrokeCap.Round)
                }
            }
            s.paths.forEachIndexed { i, ring ->
                drawPath(ring, world.metal[1].copy(alpha = 0.10f * a), style = Stroke(1f * d))
                if (motion) {
                    val rx = w * (0.32f + i * 0.17f)
                    val ang = t * (0.25f - i * 0.06f) + i * 2f
                    val pos = Offset(s.anchor.x + cos(ang) * rx, s.anchor.y + sin(ang) * rx * 0.32f)
                    drawCircle(Brush.radialGradient(listOf(world.dark.teal.copy(alpha = 0.7f * a), Color.Transparent), pos, 6 * d), 6 * d, pos)
                }
            }
        }
        SceneKind.MANUSCRIPT -> {
            // Parchment vignette and ink-drawn staves.
            drawRect(Brush.radialGradient(listOf(Color.Transparent, Color(0xFF2A1A0A).copy(alpha = 0.55f * a)), Offset(w / 2, h * 0.45f), w * 1.1f))
            translate(top = -shift * 0.6f) {
                s.paths.forEach { drawPath(it, Color(0xFFD9B98A).copy(alpha = 0.07f * a), style = Stroke(0.9f * d)) }
                s.accents.forEachIndexed { i, o ->
                    val glow = if (motion) 0.5f + 0.5f * sin(t * 0.7f + i * 1.1f) else 0.6f
                    val col = if (i % 4 == 0) light.copy(alpha = 0.45f * glow * a) else Color(0xFFD9B98A).copy(alpha = 0.12f * a)
                    if (i % 4 == 0) drawCircle(Brush.radialGradient(listOf(light.copy(alpha = 0.25f * glow * a), Color.Transparent), o, 14 * d), 14 * d, o)
                    rotate(-22f, o) { drawOval(col, Offset(o.x - 4 * d, o.y - 2.8f * d), Size(8 * d, 5.6f * d)) }
                    drawLine(col, Offset(o.x + 3.6f * d, o.y), Offset(o.x + 3.6f * d, o.y - 18 * d), strokeWidth = 1f * d)
                }
            }
        }
        SceneKind.CATHEDRAL -> {
            val pulse = if (motion) 0.85f + 0.15f * sin(t * 0.25f) else 1f
            roseWindow(s.anchor, s.radius, world, a * pulse, d)
            translate(top = -shift) {
                s.paths.forEachIndexed { i, path ->
                    drawPath(path, sil.copy(alpha = (0.78f + (i % 3) * 0.06f) * a))
                    drawPath(path, Brush.verticalGradient(listOf(world.metal[1].copy(alpha = 0.22f * a), Color.Transparent), startY = h * 0.3f, endY = h * 0.75f), style = Stroke(1.2f * d))
                }
            }
        }
        SceneKind.SACRED -> {
            lancetWindows(s.anchor, w, h, a, d)
            translate(top = -shift) {
                s.paths.forEachIndexed { i, path ->
                    drawPath(path, Brush.horizontalGradient(listOf(Color(0xFF241A2A), Color(0xFF6B5A4A), Color(0xFF241A2A)).map { it.copy(alpha = 0.9f * a) }))
                    drawPath(path, world.metal[1].copy(alpha = 0.18f * a), style = Stroke(0.8f * d))
                }
                // The pipes resonate: a slow wave of light through the mouths.
                s.accents.forEachIndexed { i, o ->
                    val wave = if (motion) 0.35f + 0.65f * ((sin(t * 0.9f - i * 0.45f) + 1f) / 2f) else 0.6f
                    drawCircle(Brush.radialGradient(listOf(light.copy(alpha = 0.45f * wave * a), Color.Transparent), o, 16 * d), 16 * d, o)
                    drawOval(light.copy(alpha = 0.75f * wave * a), Offset(o.x - 4 * d, o.y - 2 * d), Size(8 * d, 4 * d))
                }
            }
        }
    }
}

private fun DrawScope.roseWindow(center: Offset, r: Float, world: WorldStyle, a: Float, d: Float) {
    drawCircle(Brush.radialGradient(listOf(Color(0xFFFFE2A0).copy(alpha = 0.45f * a), Color(0xFFFF9F3A).copy(alpha = 0.16f * a), Color.Transparent), center, r * 1.9f), r * 1.9f, center)
    val gold = world.metal[1]
    drawCircle(gold.copy(alpha = 0.55f * a), r, center, style = Stroke(2.2f * d))
    drawCircle(gold.copy(alpha = 0.35f * a), r * 0.42f, center, style = Stroke(1.4f * d))
    val panes = listOf(Color(0xFFB91C1C), Color(0xFF1D4ED8), Color(0xFFF59E0B), Color(0xFF7C3AED))
    for (i in 0 until 12) {
        val ang = i * TAU / 12
        val pc = Offset(center.x + cos(ang) * r * 0.7f, center.y + sin(ang) * r * 0.7f)
        drawCircle(panes[i % 4].copy(alpha = 0.32f * a), r * 0.2f, pc)
        drawCircle(gold.copy(alpha = 0.45f * a), r * 0.2f, pc, style = Stroke(1.2f * d))
        drawLine(gold.copy(alpha = 0.35f * a), Offset(center.x + cos(ang) * r * 0.42f, center.y + sin(ang) * r * 0.42f), Offset(center.x + cos(ang) * r, center.y + sin(ang) * r), strokeWidth = 1.2f * d)
    }
    drawCircle(Color(0xFFFFE9B0).copy(alpha = 0.6f * a), r * 0.16f, center)
}

private fun DrawScope.lancetWindows(anchor: Offset, w: Float, h: Float, a: Float, d: Float) {
    val panes = listOf(Color(0xFFB4123A), Color(0xFF1E3A8A), Color(0xFFD97706), Color(0xFF6D28D9), Color(0xFF0F766E))
    for (k in -1..1) {
        val ww = w * (if (k == 0) 0.16f else 0.12f)
        val hh = h * (if (k == 0) 0.34f else 0.27f)
        val x0 = anchor.x + k * w * 0.22f - ww / 2
        val top = anchor.y + (if (k == 0) 0f else h * 0.04f)
        val path = Path().apply {
            moveTo(x0, top + hh); lineTo(x0, top + ww * 0.55f)
            quadraticTo(x0, top, x0 + ww / 2, top - ww * 0.25f)
            quadraticTo(x0 + ww, top, x0 + ww, top + ww * 0.55f)
            lineTo(x0 + ww, top + hh); close()
        }
        drawCircle(Brush.radialGradient(listOf(Color(0xFFFFD7A0).copy(alpha = 0.18f * a), Color.Transparent), Offset(x0 + ww / 2, top + hh / 2), hh), hh, Offset(x0 + ww / 2, top + hh / 2))
        val rows = 6
        for (r in 0 until rows) for (cIdx in 0 until 2) {
            val px = x0 + cIdx * ww / 2
            val py = top + ww * 0.3f + r * (hh - ww * 0.3f) / rows
            drawRect(panes[(r + cIdx + k + 5) % panes.size].copy(alpha = 0.28f * a), Offset(px + 1.5f * d, py + 1.5f * d), Size(ww / 2 - 3 * d, (hh - ww * 0.3f) / rows - 3 * d))
        }
        drawPath(path, Color(0xFFF5C86A).copy(alpha = 0.35f * a), style = Stroke(1.4f * d))
    }
}

/** Soft volumetric shafts of light from the scene's light source. */
private fun DrawScope.lightRays(world: WorldStyle, t: Float, motion: Boolean, a: Float) {
    val w = size.width
    val h = size.height
    val src = when (world.scene) {
        SceneKind.FOREST -> Offset(w * 0.82f, h * 0.1f)
        SceneKind.CATHEDRAL -> Offset(w * 0.5f, h * 0.15f)
        SceneKind.SACRED -> Offset(w * 0.5f, h * 0.12f)
        else -> Offset(w * 0.5f, -h * 0.05f)
    }
    val col = world.sceneLight
    for (i in 0 until 5) {
        val sway = if (motion) sin(t * 0.07f + i * 1.3f) * 0.05f else 0f
        val ang = (PI.toFloat() / 2f) + (i - 2) * 0.2f + sway + (if (world.scene == SceneKind.FOREST) 0.45f else 0f)
        val len = h * (0.95f + (i % 2) * 0.2f)
        val spread = w * (0.05f + (i % 3) * 0.025f)
        val end = Offset(src.x + cos(ang) * len, src.y + sin(ang) * len)
        val nx = -sin(ang)
        val ny = cos(ang)
        val path = Path().apply {
            moveTo(src.x - nx * 2f, src.y - ny * 2f)
            lineTo(end.x - nx * spread, end.y - ny * spread)
            lineTo(end.x + nx * spread, end.y + ny * spread)
            lineTo(src.x + nx * 2f, src.y + ny * 2f)
            close()
        }
        val flicker = if (motion) 0.75f + 0.25f * sin(t * 0.18f + i * 2.1f) else 0.85f
        drawPath(path, Brush.linearGradient(listOf(col.copy(alpha = 0.10f * flicker * a), col.copy(alpha = 0.03f * a), Color.Transparent), src, end), blendMode = BlendMode.Plus)
    }
}

// ─────────────────────────────── Atmosphere ───────────────────────────────

@Composable
private fun ParticleLayer(world: WorldStyle, dark: Boolean, count: Int) {
    val clock = LocalCosmicClock.current
    val density = LocalDensity.current.density
    val c = Rt.colors
    val seeds = remember(world, count) {
        val rnd = Random(world.seed + 99)
        List(count) { FloatArray(6) { rnd.nextFloat() } }
    }
    Canvas(Modifier.fillMaxSize()) {
        val t = clock.time.value * world.tempo
        val w = size.width
        val h = size.height
        val d = density
        val gold = world.dark.gold
        val tealC = world.dark.teal
        val violetC = world.dark.violet
        val mode = if (dark) BlendMode.Plus else BlendMode.SrcOver
        val tone = if (dark) 1f else 0.55f
        for ((i, s) in seeds.withIndex()) {
            when (world.particles) {
                ParticleKind.STARDUST, ParticleKind.LIGHT_MOTES, ParticleKind.GOLD_DUST -> {
                    val speed = 0.006f + s[2] * 0.014f
                    val y = ((s[1] - t * speed) % 1f + 1f) % 1f
                    val x = s[0] + 0.02f * sin(t * (0.2f + s[3] * 0.3f) + s[4] * TAU)
                    val tw = 0.5f + 0.5f * sin(t * (0.8f + s[5] * 1.6f) + s[4] * TAU)
                    val col = when (world.particles) {
                        ParticleKind.LIGHT_MOTES -> if (i % 3 == 0) Color(0xFFFFB3D1) else Color(0xFFFFE7B0)
                        ParticleKind.GOLD_DUST -> lerp(gold, Color.White, 0.3f)
                        else -> if (i % 3 == 0) tealC else gold
                    }
                    val r = (if (world.particles == ParticleKind.LIGHT_MOTES) 1.6f + s[3] * 2.4f else 0.7f + s[3] * 1.4f) * d
                    // Gold dust gathers where the light falls.
                    val inBeam = if (world.particles == ParticleKind.GOLD_DUST) (1f - abs(x - 0.5f) * 1.6f).coerceIn(0.15f, 1f) else 1f
                    val pos = Offset(x * w, y * h)
                    drawCircle(col.copy(alpha = 0.18f * tw * inBeam * tone), r * 4f, pos, blendMode = mode)
                    drawCircle(col.copy(alpha = 0.8f * tw * inBeam * tone), r, pos, blendMode = mode)
                }
                ParticleKind.FIREFLIES -> {
                    if (i > count * 0.6f) continue
                    val x = s[0] + 0.08f * sin(t * (0.11f + s[2] * 0.12f) + s[4] * TAU) + 0.03f * sin(t * 0.7f + i)
                    val y = 0.45f + s[1] * 0.5f + 0.06f * cos(t * (0.09f + s[3] * 0.1f) + s[5] * TAU)
                    val pulse = ((sin(t * (0.6f + s[2]) + s[4] * TAU) + 1f) / 2f).let { it * it }
                    val pos = Offset(x * w, y * h)
                    val col = Color(0xFFD9F27A)
                    drawCircle(Brush.radialGradient(listOf(col.copy(alpha = 0.45f * pulse * tone), Color.Transparent), pos, 14 * d), 14 * d, pos, blendMode = mode)
                    drawCircle(Color(0xFFFFFFE0).copy(alpha = 0.9f * pulse * tone), 1.6f * d, pos, blendMode = mode)
                }
                ParticleKind.NEBULA_SPARKS -> {
                    val ang = t * (0.02f + s[2] * 0.03f) + s[4] * TAU
                    val rr = 0.15f + s[1] * 0.55f
                    val x = 0.6f + cos(ang) * rr * 0.7f
                    val y = 0.3f + sin(ang) * rr * 0.6f + s[3] * 0.4f
                    val col = listOf(tealC, violetC, gold, Color(0xFFFF8BD8))[i % 4]
                    val tw = 0.5f + 0.5f * sin(t * (1f + s[5]) + i)
                    val pos = Offset(x * w, y * h)
                    drawCircle(col.copy(alpha = 0.22f * tw * tone), 5 * d, pos, blendMode = mode)
                    drawCircle(col.copy(alpha = 0.9f * tw * tone), 1.2f * d, pos, blendMode = mode)
                }
                ParticleKind.INK -> {
                    val speed = 0.004f + s[2] * 0.008f
                    val y = ((s[1] + t * speed) % 1f + 1f) % 1f
                    val x = s[0] + 0.03f * sin(t * 0.2f + s[4] * TAU)
                    val pos = Offset(x * w, y * h)
                    if (i % 5 == 0) {
                        val glow = 0.5f + 0.5f * sin(t * 0.8f + i)
                        drawCircle(Brush.radialGradient(listOf(violetC.copy(alpha = 0.5f * glow * tone), Color.Transparent), pos, 9 * d), 9 * d, pos, blendMode = mode)
                        drawCircle(lerp(violetC, Color.White, 0.5f).copy(alpha = 0.8f * glow * tone), 1.3f * d, pos, blendMode = mode)
                    } else {
                        drawCircle(Color(0xFFE6C99A).copy(alpha = 0.18f * tone), (0.8f + s[3] * 1.6f) * d, pos)
                    }
                }
                ParticleKind.METEORS -> {
                    if (i < 4) {
                        val period = 9f + s[2] * 14f
                        val ph = ((t + s[4] * period) % period)
                        if (ph < 1.4f) {
                            val k = ph / 1.4f
                            val start = Offset(s[0] * w * 0.8f + w * 0.2f, s[1] * h * 0.4f)
                            val dir = Offset(-0.75f, 0.45f)
                            val head = start + dir * (k * w * 0.5f)
                            val tail = head - dir * (w * 0.12f)
                            val fade = sin(k * PI.toFloat())
                            drawLine(Brush.linearGradient(listOf(Color.Transparent, Color.White.copy(alpha = 0.85f * fade * tone)), tail, head), tail, head, strokeWidth = 1.6f * d, cap = StrokeCap.Round)
                        }
                    } else if (i < count / 2) {
                        val pos = Offset(s[0] * w, s[1] * h)
                        val tw = ((sin(t * (0.9f + s[3]) + s[5] * TAU) + 1f) / 2f).let { it * it * it }
                        drawCircle(Color(0xFFDDE8FF).copy(alpha = 0.9f * tw * tone), 1.4f * d, pos, blendMode = mode)
                    }
                }
            }
        }
    }
}

@Composable
private fun Vignette(dark: Boolean) {
    val c = Rt.colors
    Canvas(Modifier.fillMaxSize()) {
        val r = sqrt(size.width * size.width + size.height * size.height) * 0.62f
        drawRect(Brush.radialGradient(listOf(Color.Transparent, c.backgroundDeep.copy(alpha = if (dark) 0.62f else 0.25f)), Offset(size.width / 2, size.height * 0.42f), r))
        // Keeps text over the scene readable near the navigation dock.
        drawRect(Brush.verticalGradient(listOf(Color.Transparent, c.backgroundDeep.copy(alpha = if (dark) 0.45f else 0.15f)), startY = size.height * 0.72f, endY = size.height))
    }
}
