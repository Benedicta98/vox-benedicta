package hu.voxbenedicta.lifequest.ui.universe

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.exponentialDecay
import androidx.compose.animation.core.tween
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateCentroid
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.PointMode
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChanged
import androidx.compose.ui.input.pointer.util.VelocityTracker
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.sp
import hu.voxbenedicta.lifequest.LifeState
import hu.voxbenedicta.lifequest.domain.model.Rarity
import hu.voxbenedicta.lifequest.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.lifequest.ui.cosmos.heroFlare
import hu.voxbenedicta.lifequest.ui.theme.Cinzel
import hu.voxbenedicta.lifequest.ui.theme.Manrope
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.RtColors
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.ui.theme.rarityColor
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.hypot
import kotlin.math.ln
import kotlin.math.sin
import kotlin.math.sqrt

/** The opening ignition plays once per process (cold start), never again on return. */
object LifeUniverseIntro {
    @Volatile var played: Boolean = false
}

/** A camera on the universe: the world point at the view centre and px per world unit. */
@Immutable
data class UCamera(val x: Float, val y: Float, val scale: Float) {
    fun toWorld(px: Offset, viewW: Float, viewH: Float): Offset =
        Offset(x + (px.x - viewW / 2) / scale, y + (px.y - viewH / 2) / scale)

    fun toScreen(wx: Float, wy: Float, viewW: Float, viewH: Float): Offset =
        Offset(viewW / 2 + (wx - x) * scale, viewH / 2 + (wy - y) * scale)

    companion object {
        /** Fits a disc of [radius] world units into the view. */
        fun fit(radius: Float, viewW: Float, viewH: Float, fill: Float = 1f): UCamera =
            UCamera(0f, 0f, (minOf(viewW, viewH) / 2f) / radius * fill)

        /**
         * The scale at which the whole universe fills the view: the full width, and the height
         * left between the title and the bottom panel (about a fifth of it).
         */
        fun fitScale(layout: LifeUniverseLayout, viewW: Float, viewH: Float): Float =
            minOf(viewW * 0.5f / layout.extentX, viewH * 0.4f / layout.extentY) * 0.97f
    }
}

/**
 * The explorer's camera: pan, pinch, fling, double-tap zoom and the cinematic fly-to.
 * Its values are snapshot state read only while drawing.
 */
@Stable
class ExplorerCamera {
    var x by mutableFloatStateOf(0f)
    var y by mutableFloatStateOf(0f)
    /** px per world unit; 0 until the first draw fits the universe. */
    var scale by mutableFloatStateOf(0f)
    var fitScale = 1f
        private set
    var radius = 600f
        private set
    private var job: kotlinx.coroutines.Job? = null

    /** Fits the camera to a view of w×h px: called on layout, so it never waits for a draw. */
    fun viewport(w: Float, h: Float, layout: LifeUniverseLayout) {
        if (w <= 0f || h <= 0f) return
        radius = layout.radius
        fitScale = UCamera.fitScale(layout, w, h)
        if (scale == 0f) scale = fitScale
    }

    fun camera(w: Float, h: Float, layout: LifeUniverseLayout): UCamera {
        viewport(w, h, layout)
        return UCamera(x, y, scale)
    }

    /** 1 when the whole universe fits the view. */
    val zoom: Float get() = if (fitScale == 0f || scale == 0f) 1f else scale / fitScale

    private fun clamp() {
        val lim = radius * 1.1f
        x = x.coerceIn(-lim, lim)
        y = y.coerceIn(-lim, lim)
    }

    fun gesture(centroid: Offset, pan: Offset, zoomBy: Float, w: Float, h: Float) {
        if (scale == 0f) return
        val prev = centroid - pan
        val wx = x + (prev.x - w / 2) / scale
        val wy = y + (prev.y - h / 2) / scale
        scale = (scale * zoomBy).coerceIn(fitScale * MIN_ZOOM, fitScale * MAX_ZOOM)
        x = wx - (centroid.x - w / 2) / scale
        y = wy - (centroid.y - h / 2) / scale
        clamp()
    }

    fun stop() { job?.cancel() }

    suspend fun fling(vx: Float, vy: Float) = coroutineScope {
        if (scale == 0f) return@coroutineScope
        val ax = Animatable(x)
        val ay = Animatable(y)
        launch { ax.animateDecay(-vx / scale, exponentialDecay(1.6f)) { x = value; clamp() } }
        launch { ay.animateDecay(-vy / scale, exponentialDecay(1.6f)) { y = value; clamp() } }
    }

    /** Flies to (tx, ty) at [targetScale]: a gentle pull-back midway, like a camera on a crane. */
    suspend fun flyTo(tx: Float, ty: Float, targetScale: Float, animate: Boolean) {
        val target = targetScale.coerceIn(fitScale * MIN_ZOOM, fitScale * MAX_ZOOM)
        if (!animate || scale == 0f) {
            x = tx; y = ty; if (target > 0f) scale = target
            clamp()
            return
        }
        val x0 = x
        val y0 = y
        val s0 = scale
        val p = Animatable(0f)
        p.animateTo(1f, tween(FLY_MS, easing = FastOutSlowInEasing)) {
            val e = value
            x = x0 + (tx - x0) * e
            y = y0 + (ty - y0) * e
            val ls = exp(ln(s0) + (ln(target) - ln(s0)) * e)
            scale = ls * (1f - 0.24f * sin(PI.toFloat() * e))
        }
        clamp()
    }

    companion object {
        const val MIN_ZOOM = 0.7f
        const val MAX_ZOOM = 12f
        const val FLY_MS = 1100
    }
}

/** Pan / pinch / fling input for an [ExplorerCamera]. */
fun Modifier.explorerGestures(cam: ExplorerCamera): Modifier = this.pointerInput(cam) {
    coroutineScope {
        awaitEachGesture {
            awaitFirstDown(requireUnconsumed = false)
            cam.stop()
            val tracker = VelocityTracker()
            var moved = false
            do {
                val event = awaitPointerEvent()
                val zoom = event.calculateZoom()
                val pan = event.calculatePan()
                val centroid = event.calculateCentroid(useCurrent = true)
                if (zoom != 1f || pan.getDistance() > 0.5f) {
                    if (moved || pan.getDistance() > viewConfiguration.touchSlop / 3 || zoom != 1f) {
                        moved = true
                        cam.gesture(centroid, pan, zoom, size.width.toFloat(), size.height.toFloat())
                        event.changes.forEach { if (it.positionChanged()) it.consume() }
                    }
                }
                event.changes.firstOrNull()?.let { tracker.addPosition(it.uptimeMillis, it.position) }
            } while (event.changes.any { it.pressed })
            if (moved) {
                val v = tracker.calculateVelocity()
                launch { cam.fling(v.x, v.y) }
            }
        }
    }
}

/** Builds the life universe off the main thread; null until the first layout is ready. */
@Composable
fun rememberLifeUniverse(state: LifeState, unaligned: String): LifeUniverseLayout? {
    val layout by produceState<LifeUniverseLayout?>(null, state.branches, state.quests, state.projects, state.progress, state.completions, unaligned) {
        value = withContext(Dispatchers.Default) {
            val (realms, quests, mains) = LifeUniverseEngine.inputs(state)
            LifeUniverseEngine.build(realms, quests, mains, state.progress.level.level, unaligned)
        }
    }
    return layout
}

/** Colours of the universe, from the world's night palette. */
@Immutable
class LifePalette(
    val tiers: List<Color>,
    val unlit: Color,
    val gold: Color,
    val core: Color,
    val dust: List<Color>,
    val label: Color,
    val labelDim: Color,
    val thread: Color,
    private val colors: RtColors,
) {
    fun realm(hue: Float): Color = colors.branchColor(hue)

    companion object {
        fun of(c: RtColors): LifePalette {
            val white = Color(0xFFF6F8FF)
            return LifePalette(
                tiers = listOf(Color(0xFF7F8FB4)) + Rarity.entries.map { c.rarityColor(it) },
                unlit = Color(0xFF6E7A9C),
                gold = c.gold,
                core = lerp(c.gold, white, 0.45f),
                dust = listOf(lerp(c.gold, white, 0.55f), Color(0xFFCAD6FF), lerp(c.violet, Color(0xFF9FB8FF), 0.5f)),
                label = c.textPrimary,
                labelDim = c.textSecondary,
                thread = lerp(c.gold, white, 0.25f),
                colors = c,
            )
        }
    }
}

/** World-space draw lists, built once per layout. */
private class LifeRender(val layout: LifeUniverseLayout) {
    val dust: Array<List<Offset>>
    val dustBig: List<Offset>
    /** Each galaxy's two spiral arms as motes of light, relative to its centre. */
    val arms: List<List<Offset>>
    val armsBright: List<List<Offset>>

    init {
        val d = Array(3) { ArrayList<Offset>() }
        val big = ArrayList<Offset>()
        for (m in layout.dust) if (m.big) big += Offset(m.x, m.y) else d[m.tone] += Offset(m.x, m.y)
        dust = Array(3) { d[it] }
        dustBig = big
        val a = ArrayList<List<Offset>>()
        val b = ArrayList<List<Offset>>()
        for (g in layout.galaxies) {
            val rnd = kotlin.random.Random(g.seed)
            val pts = ArrayList<Offset>()
            val bright = ArrayList<Offset>()
            val per = (22 + g.starCount * 2).coerceAtMost(60)
            for (arm in 0 until 2) for (k in 0 until per) {
                val u = k / per.toFloat()
                val ang = arm * PI.toFloat() + u * 3.4f + (rnd.nextFloat() - 0.5f) * 0.35f
                val rad = g.radius * (0.1f + 0.92f * u) * (1f + (rnd.nextFloat() - 0.5f) * 0.12f)
                val o = Offset(rad * cos(ang), rad * sin(ang) * 0.86f)
                if (rnd.nextFloat() < 0.16f) bright += o else pts += o
            }
            // A light haze between the arms.
            repeat(per / 2) {
                val rr = g.radius * sqrt(rnd.nextFloat()) * 0.95f
                val ang = rnd.nextFloat() * 2f * PI.toFloat()
                pts += Offset(rr * cos(ang), rr * sin(ang) * 0.86f)
            }
            a += pts
            b += bright
        }
        arms = a
        armsBright = b
    }
}

/**
 * Draws [layout] through a camera that is evaluated at draw time (camera flights and the cosmic
 * clock only invalidate drawing, never composition).
 *
 * @param camera world → screen mapping for a view of w×h px.
 * @param intro opening progress 0..1 (1 = everything lit).
 * @param selectedQuest the quest whose star (and its kin) is highlighted.
 * @param selectedGalaxy index of the highlighted galaxy.
 * @param onTap world position of a tap and the camera used for it.
 */
@Composable
fun LifeUniverseCanvas(
    layout: LifeUniverseLayout,
    modifier: Modifier = Modifier,
    camera: (w: Float, h: Float) -> UCamera,
    intro: () -> Float = { 1f },
    selectedQuest: Long? = null,
    selectedGalaxy: Int? = null,
    motion: Boolean = Rt.fx.motion,
    description: String? = null,
    onTap: ((world: Offset, cam: UCamera) -> Unit)? = null,
    onDoubleTap: ((world: Offset, cam: UCamera) -> Unit)? = null,
) {
    val colors = Rt.colors
    val palette = remember(colors) { LifePalette.of(colors) }
    val render = remember(layout) { LifeRender(layout) }
    val clock = LocalCosmicClock.current
    val density = LocalDensity.current.density
    val measurer = rememberTextMeasurer(cacheSize = 96)
    val realmStyle = TextStyle(fontFamily = Cinzel, fontWeight = FontWeight.Bold, fontSize = 12.sp, letterSpacing = 0.6.sp, textAlign = TextAlign.Center, color = palette.label)
    val levelStyle = TextStyle(fontFamily = Manrope, fontWeight = FontWeight.SemiBold, fontSize = 9.sp, letterSpacing = 0.6.sp, textAlign = TextAlign.Center, color = palette.gold)
    val questStyle = TextStyle(fontFamily = Manrope, fontWeight = FontWeight.SemiBold, fontSize = 10.sp, textAlign = TextAlign.Center, color = palette.label)
    val realmLabels = remember(layout, measurer) { HashMap<Int, Pair<TextLayoutResult, TextLayoutResult>>() }
    val questLabels = remember(layout, measurer) { HashMap<Long, TextLayoutResult>() }
    val kin = remember(layout, selectedQuest) { selectedQuest?.let { layout.kin(it) } ?: emptySet() }
    val selectedStar = remember(layout, selectedQuest) { selectedQuest?.let { layout.starOf(it) } ?: -1 }

    val gestures = if (onTap != null || onDoubleTap != null) {
        Modifier.pointerInput(layout, onTap, onDoubleTap) {
            detectTapGestures(
                onTap = onTap?.let { cb ->
                    { pos: Offset ->
                        val cam = camera(size.width.toFloat(), size.height.toFloat())
                        cb(cam.toWorld(pos, size.width.toFloat(), size.height.toFloat()), cam)
                    }
                },
                onDoubleTap = onDoubleTap?.let { cb ->
                    { pos: Offset ->
                        val cam = camera(size.width.toFloat(), size.height.toFloat())
                        cb(cam.toWorld(pos, size.width.toFloat(), size.height.toFloat()), cam)
                    }
                },
            )
        }
    } else Modifier

    Box(
        modifier
            .then(if (description != null) Modifier.semantics { contentDescription = description } else Modifier)
            .then(gestures)
            .drawWithCache {
                onDrawBehind {
                    val t = if (motion) clock.time.value else 0f
                    val cam = camera(size.width, size.height)
                    val fit = UCamera.fitScale(layout, size.width, size.height)
                    val zoom = (cam.scale / fit).coerceAtLeast(0.1f)
                    val frame = Frame(cam, t, motion, intro().coerceIn(0f, 1f), density, zoom)
                    drawLifeUniverse(render, frame, palette, selectedStar, kin, selectedGalaxy)

                    // ---- labels ----
                    val ig = frame.intro
                    val taken = ArrayList<Rect>()
                    val realmA = ((2.6f - zoom) / 0.8f).coerceIn(0.35f, 1f)
                    layout.galaxies.forEachIndexed { gi, g ->
                        val a = LifeUniverseEngine.ignition(ig, g.order, layout.galaxies.size) * (if (gi == selectedGalaxy) 1f else realmA)
                        if (a <= 0.02f) return@forEachIndexed
                        val pair = realmLabels.getOrPut(gi) {
                            val maxW = (150 * density).toInt()
                            measurer.measure(g.name, realmStyle, maxLines = 2, overflow = TextOverflow.Ellipsis, constraints = Constraints(maxWidth = maxW)) to
                                measurer.measure(levelText(g.level), levelStyle, maxLines = 1, constraints = Constraints(maxWidth = maxW))
                        }
                        val anchor = cam.toScreen(g.cx, g.cy + g.radius, size.width, size.height)
                        val top = anchor.y + 6 * density
                        if (anchor.x < -200 || anchor.x > size.width + 200 || top > size.height + 40 || top < -120) return@forEachIndexed
                        val w = maxOf(pair.first.size.width, pair.second.size.width).toFloat()
                        val hgt = (pair.first.size.height + pair.second.size.height).toFloat()
                        // A galaxy at the edge keeps its whole name on screen.
                        val edge = 8 * density
                        val cx = if (w + 2 * edge >= size.width) size.width / 2 else anchor.x.coerceIn(edge + w / 2, size.width - edge - w / 2)
                        taken += Rect(cx - w / 2, top, cx + w / 2, top + hgt)
                        drawText(pair.first, topLeft = Offset(cx - pair.first.size.width / 2f, top), alpha = a)
                        if (g.level > 0) drawText(pair.second, topLeft = Offset(cx - pair.second.size.width / 2f, top + pair.first.size.height), alpha = a)
                    }
                    val questA = ((zoom - 2.2f) / 0.8f).coerceIn(0f, 1f)
                    if (questA > 0.01f || selectedStar >= 0) {
                        // The selected star first, then the brightest: a label never covers another.
                        val order = layout.stars.indices.sortedWith(compareByDescending<Int> { it == selectedStar }.thenByDescending { layout.stars[it].tier })
                        for (i in order) {
                            val s = layout.stars[i]
                            val a = if (i == selectedStar) 1f else questA * (if (s.tier == 0) 0.7f else 1f)
                            if (a <= 0.01f) continue
                            val p = cam.toScreen(s.x, s.y, size.width, size.height)
                            if (p.x < -80 || p.x > size.width + 80 || p.y < -40 || p.y > size.height + 40) continue
                            val tl = questLabels.getOrPut(s.questId) {
                                measurer.measure(s.title, questStyle, maxLines = 2, overflow = TextOverflow.Ellipsis, constraints = Constraints(maxWidth = (112 * density).toInt()))
                            }
                            val top = p.y + (8 + s.tier * 1.2f) * density * frame.boost
                            val r = Rect(p.x - tl.size.width / 2f, top, p.x + tl.size.width / 2f, top + tl.size.height)
                            if (i != selectedStar && taken.any { it.overlaps(r) }) continue
                            taken += r
                            drawText(tl, topLeft = r.topLeft, alpha = a)
                        }
                    }
                }
            },
    )
}

private fun levelText(level: Int): String = if (level > 0) "✦ $level" else ""

/** One frame's view of the universe. */
private class Frame(val cam: UCamera, val t: Float, val motion: Boolean, val intro: Float, val density: Float, val zoom: Float) {
    /** Stars grow a little as you dive in, so a close look is worth it. */
    val boost: Float = sqrt(zoom.coerceIn(1f, 6f)).coerceAtMost(2.2f)
}

private fun DrawScope.drawLifeUniverse(r: LifeRender, f: Frame, p: LifePalette, selectedStar: Int, kin: Set<Int>, selectedGalaxy: Int?) {
    val l = r.layout
    val cam = f.cam
    val w = size.width
    val h = size.height
    val d = f.density
    val n = l.galaxies.size
    fun scr(x: Float, y: Float) = cam.toScreen(x, y, w, h)
    val coreOn = LifeUniverseEngine.coreIgnition(f.intro)

    // ---- dust of the spiral arms (world space, slowly turning) ----
    val turn = if (f.motion) (f.t * 0.004f) % (2f * PI.toFloat()) else 0f
    withTransform({
        translate(w / 2, h / 2)
        scale(cam.scale, cam.scale, Offset.Zero)
        translate(-cam.x, -cam.y)
        rotate(turn * 180f / PI.toFloat(), Offset.Zero)
    }) {
        val px = 1.4f * d / cam.scale
        val dustA = 0.55f * coreOn
        for (k in 0 until 3) drawPoints(r.dust[k], PointMode.Points, p.dust[k].copy(alpha = dustA * (if (k == 0) 0.9f else 0.6f)), px, StrokeCap.Round)
        drawPoints(r.dustBig, PointMode.Points, p.dust[1].copy(alpha = 0.8f * coreOn), px * 1.9f, StrokeCap.Round)
    }

    // ---- the core: the person, brighter with every level ----
    val c0 = scr(0f, 0f)
    val breath = if (f.motion) 0.92f + 0.08f * sin(f.t * 0.9f) else 1f
    // Diving in, the core grows only a little: it must never flood the view.
    val coreR = (36f + 60f * l.core) * cam.scale.coerceAtMost(cam.scale / f.zoom * 1.6f) * breath
    drawCircle(Brush.radialGradient(listOf(p.core.copy(alpha = 0.55f * l.core * coreOn), p.gold.copy(alpha = 0.12f * coreOn), Color.Transparent), c0, coreR * 2.2f), coreR * 2.2f, c0, blendMode = BlendMode.Plus)
    drawCircle(Brush.radialGradient(listOf(Color.White.copy(alpha = 0.9f * coreOn), p.core.copy(alpha = 0.6f * coreOn), Color.Transparent), c0, coreR * 0.5f), coreR * 0.5f, c0)
    if (coreOn > 0.5f) heroFlare(c0, (3f + 3f * l.core) * d * f.boost, p.core, (coreOn - 0.5f) * 2f * (0.6f + 0.4f * l.core))

    // ---- galaxies: a nebula in the realm's colour, as rich as its level ----
    l.galaxies.forEachIndexed { gi, g ->
        val a = LifeUniverseEngine.ignition(f.intro, g.order, n)
        if (a <= 0.01f) return@forEachIndexed
        val col = p.realm(g.hue)
        val cpos = scr(g.cx, g.cy)
        val rr = g.radius * cam.scale
        if (cpos.x + rr * 1.4f < 0 || cpos.x - rr * 1.4f > w || cpos.y + rr * 1.4f < 0 || cpos.y - rr * 1.4f > h) return@forEachIndexed
        val rich = (0.14f + 0.014f * minOf(g.level, 25)).coerceAtMost(0.5f)
        drawCircle(Brush.radialGradient(listOf(col.copy(alpha = rich * a), col.copy(alpha = rich * 0.35f * a), Color.Transparent), cpos, rr * 1.35f), rr * 1.35f, cpos, blendMode = BlendMode.Plus)
        // Two arms of its own, made of motes of light and turning slowly with the clock.
        val spin = (g.seed % 7) * 0.9f + (if (f.motion) f.t * 0.02f else 0f)
        withTransform({
            translate(cpos.x, cpos.y)
            scale(cam.scale, cam.scale, Offset.Zero)
            rotate(spin * 180f / PI.toFloat(), Offset.Zero)
        }) {
            val px = 1.5f * d * f.boost / cam.scale
            drawPoints(r.arms[gi], PointMode.Points, lerp(col, Color.White, 0.25f).copy(alpha = (0.3f + rich * 0.6f) * a), px, StrokeCap.Round)
            drawPoints(r.armsBright[gi], PointMode.Points, lerp(col, Color.White, 0.55f).copy(alpha = 0.75f * a), px * 1.7f, StrokeCap.Round)
        }
        if (gi == selectedGalaxy) {
            drawCircle(p.gold.copy(alpha = 0.75f), rr * 1.08f, cpos, style = Stroke(1.4f * d, pathEffect = PathEffect.dashPathEffect(floatArrayOf(6f * d, 5f * d), if (f.motion) -f.t * 8f * d else 0f)))
        }
    }

    // ---- threads: habit chains, a dashed golden arc bending toward the core ----
    for (th in l.threads) {
        val a0 = l.stars[th.from]
        val b0 = l.stars[th.to]
        val ia = minOf(LifeUniverseEngine.ignition(f.intro, l.galaxies[a0.galaxy].order, n), LifeUniverseEngine.ignition(f.intro, l.galaxies[b0.galaxy].order, n))
        if (ia <= 0.01f) continue
        val pa = scr(a0.x, a0.y)
        val pb = scr(b0.x, b0.y)
        val (cx, cy) = threadControl(l, a0, b0)
        val ctrl = scr(cx, cy)
        val path = Path().apply { moveTo(pa.x, pa.y); quadraticTo(ctrl.x, ctrl.y, pb.x, pb.y) }
        val hot = th.from == selectedStar || th.to == selectedStar
        drawPath(
            path, p.thread.copy(alpha = (if (hot) 0.95f else 0.5f) * ia),
            style = Stroke((if (hot) 1.8f else 1.1f) * d, cap = StrokeCap.Round, pathEffect = PathEffect.dashPathEffect(floatArrayOf(5f * d, 4f * d), if (f.motion) -f.t * 10f * d else 0f)),
        )
    }

    // ---- constellations: main quests; a completed one keeps a golden monument ----
    for (cn in l.constellations) {
        val g = l.galaxies[cn.galaxy]
        val ia = LifeUniverseEngine.ignition(f.intro, g.order, n)
        if (ia <= 0.01f) continue
        val hot = selectedStar >= 0 && selectedStar in cn.stars
        val col = if (cn.completed) p.gold else p.realm(g.hue)
        if (cn.stars.size > 1) {
            val path = Path()
            cn.stars.forEachIndexed { k, si ->
                val q = scr(l.stars[si].x, l.stars[si].y)
                if (k == 0) path.moveTo(q.x, q.y) else path.lineTo(q.x, q.y)
            }
            drawPath(path, col.copy(alpha = (if (hot) 0.9f else if (cn.completed) 0.6f else 0.38f) * ia), style = Stroke((if (hot) 1.8f else 1.1f) * d, cap = StrokeCap.Round))
        }
        if (cn.completed) {
            val m = scr(cn.cx, cn.cy)
            val mr = 7f * d * f.boost
            val spin = if (f.motion) f.t * 0.35f else 0f
            drawCircle(Brush.radialGradient(listOf(p.gold.copy(alpha = 0.4f * ia), Color.Transparent), m, mr * 3f), mr * 3f, m, blendMode = BlendMode.Plus)
            drawArcRing(m, mr * 1.6f, spin, p.gold.copy(alpha = 0.8f * ia), 1.2f * d)
            drawPath(starPath(m, mr, mr * 0.45f), Brush.linearGradient(listOf(Color.White.copy(alpha = ia), p.gold.copy(alpha = ia)), Offset(m.x - mr, m.y - mr), Offset(m.x + mr, m.y + mr)))
        }
    }

    // ---- stars: quests and habits, as bright as their real completions ----
    val pulse = if (f.motion) (f.t / 2.4f) % 1f else 0.5f
    l.stars.forEachIndexed { i, s ->
        val g = l.galaxies[s.galaxy]
        val ia = LifeUniverseEngine.ignition(f.intro, g.order, n)
        if (ia <= 0.01f) return@forEachIndexed
        val q = scr(s.x, s.y)
        if (q.x < -40 || q.x > w + 40 || q.y < -40 || q.y > h + 40) return@forEachIndexed
        val dim = if (selectedStar >= 0 && i != selectedStar && i !in kin) 0.55f else 1f
        val tw = if (f.motion && s.tier > 0) 0.82f + 0.18f * sin(f.t * (1.1f + (i % 5) * 0.23f) + i * 1.7f) else 1f
        if (s.tier == 0) {
            drawCircle(p.unlit.copy(alpha = 0.75f * ia * dim), 1.5f * d * f.boost, q)
        } else {
            val col = lerp(p.realm(g.hue), p.tiers[s.tier], 0.6f)
            val core = (1.5f + s.tier * 0.75f) * d * f.boost
            drawCircle(Brush.radialGradient(listOf(col.copy(alpha = 0.55f * tw * ia * dim), Color.Transparent), q, core * 4.2f), core * 4.2f, q, blendMode = BlendMode.Plus)
            drawCircle(lerp(col, Color.White, 0.45f).copy(alpha = ia * dim), core, q)
            if (s.tier >= 4) heroFlare(q, core * 0.9f, col, 0.65f * tw * ia * dim)
        }
        if (s.habit) drawCircle(p.realm(g.hue).copy(alpha = 0.55f * ia * dim), (4.2f + s.tier * 0.8f) * d * f.boost, q, style = Stroke(0.9f * d))
        if (s.today) {
            val e = pulse
            drawCircle(p.gold.copy(alpha = (1f - e) * 0.8f * ia), (5f + 12f * e) * d * f.boost, q, style = Stroke(1.2f * d))
        }
        if (i == selectedStar) {
            drawCircle(p.gold, (9f + s.tier) * d * f.boost, q, style = Stroke(1.6f * d))
            drawCircle(p.gold.copy(alpha = 0.35f), (13f + s.tier) * d * f.boost, q, style = Stroke(0.8f * d))
        }
    }
}

/**
 * The bend of a habit chain's thread (world space). Within a galaxy it bows gently; between
 * galaxies it arcs out along the ring, never through the core.
 */
internal fun threadControl(l: LifeUniverseLayout, a: LStar, b: LStar): Pair<Float, Float> {
    val mx = (a.x + b.x) / 2
    val my = (a.y + b.y) / 2
    val dx = b.x - a.x
    val dy = b.y - a.y
    val len = hypot(dx, dy).coerceAtLeast(1f)
    if (a.galaxy == b.galaxy) return (mx - dy / len * len * 0.25f) to (my + dx / len * len * 0.25f)
    val ga = l.galaxies[a.galaxy]
    val gb = l.galaxies[b.galaxy]
    val ring = (hypot(ga.cx, ga.cy) + hypot(gb.cx, gb.cy)) / 2
    val m = hypot(mx, my)
    // Out from the core through the midpoint; for opposite galaxies, square to the chord.
    val (ux, uy) = if (m > ring * 0.3f) (mx / m) to (my / m) else (-dy / len) to (dx / len)
    val reach = (2f * ring - m).coerceAtLeast(m)
    return (ux * reach) to (uy * reach)
}

private fun DrawScope.drawArcRing(c: Offset, r: Float, spin: Float, color: Color, width: Float) {
    for (k in 0 until 4) {
        val start = spin * 180f / PI.toFloat() + k * 90f
        drawArc(color, start, 56f, useCenter = false, topLeft = Offset(c.x - r, c.y - r), size = androidx.compose.ui.geometry.Size(r * 2, r * 2), style = Stroke(width, cap = StrokeCap.Round))
    }
}

private fun starPath(c: Offset, outer: Float, inner: Float): Path = Path().apply {
    for (j in 0 until 10) {
        val a = -PI / 2 + j * PI / 5
        val rr = if (j % 2 == 0) outer else inner
        val x = c.x + (rr * cos(a)).toFloat()
        val y = c.y + (rr * sin(a)).toFloat()
        if (j == 0) moveTo(x, y) else lineTo(x, y)
    }
    close()
}
