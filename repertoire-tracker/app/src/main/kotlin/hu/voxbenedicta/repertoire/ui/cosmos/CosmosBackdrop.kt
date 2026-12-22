package hu.voxbenedicta.repertoire.ui.cosmos

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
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
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.IntSize
import hu.voxbenedicta.repertoire.ui.space.SpaceRig
import hu.voxbenedicta.repertoire.ui.space.SpaceScene
import hu.voxbenedicta.repertoire.ui.space.SpaceVeil
import hu.voxbenedicta.repertoire.ui.space.spacePossible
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
fun CosmosBackdrop(
    modifier: Modifier = Modifier, intensity: Float = 1f, scene: Boolean = true,
    /** The app's own world: its viewer travels with the navigation. Null for small windows into a world. */
    rig: SpaceRig? = null,
    content: @Composable BoxScope.() -> Unit = {},
) {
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
            val nebula = rememberNebula(world, wPx, hPx, dark, if (dark) 1f * intensity else 0.6f * intensity)
            var failed by remember { mutableStateOf(false) }
            val space = scene && fx.space && !failed && spacePossible()
            val covered = remember { mutableStateOf(false) }
            // A closed hall hides the sky: nothing is spent on what nobody sees.
            if (!space || !covered.value) AmbientSky(world, nebula, IntSize(wPx, hPx), dark, fx, intensity)
            if (space) {
                SpaceScene(world, dark, fx, rig, IntSize(wPx, hPx), covered) { failed = true }
                if (rig != null) SpaceVeil(rig, dark, if (dark) sky[1] else c.background)
                else if (intensity < 0.98f) Box(Modifier.fillMaxSize().background(sky[1].copy(alpha = (1f - intensity).coerceIn(0f, 1f))))
                WorldLifeLayer(world, dark, fx, intensity, painted = false)
            } else if (scene) {
                WorldScene(world, dark, fx, intensity, wPx, hPx)
                WorldLifeLayer(world, dark, fx, intensity)
            }
            if (!space && fx.particles > 0 && intensity > 0.3f) ParticleLayer(world, dark, WorldLife.particles(fx.particles, LocalWorldLife.current.glow))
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
        Modifier.fillMaxSize().graphicsLayer().drawWithCache {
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
    Canvas(Modifier.fillMaxSize().graphicsLayer()) {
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
    Canvas(Modifier.fillMaxSize().graphicsLayer()) {
        val r = sqrt(size.width * size.width + size.height * size.height) * 0.62f
        drawRect(Brush.radialGradient(listOf(Color.Transparent, c.backgroundDeep.copy(alpha = if (dark) 0.62f else 0.25f)), Offset(size.width / 2, size.height * 0.42f), r))
        // Keeps text over the scene readable near the navigation dock.
        drawRect(Brush.verticalGradient(listOf(Color.Transparent, c.backgroundDeep.copy(alpha = if (dark) 0.45f else 0.15f)), startY = size.height * 0.72f, endY = size.height))
    }
}
