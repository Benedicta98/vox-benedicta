package hu.voxbenedicta.repertoire.ui.universe

import hu.voxbenedicta.repertoire.ui.irz.color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.Path
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.exponentialDecay
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateCentroid
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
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
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.sp
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.cosmos.LocalWorld
import hu.voxbenedicta.repertoire.ui.theme.Cinzel
import hu.voxbenedicta.repertoire.ui.theme.Manrope
import hu.voxbenedicta.repertoire.ui.theme.Rt
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.ln
import kotlin.math.sin
import kotlin.math.sqrt

/** The opening ignition plays once per process (cold start). */
object UniverseIntro {
    @Volatile var played: Boolean = false
}

/** Two works joined by shared ideas ([strength] of them). */
data class UniverseTie(val a: Long, val b: Long, val label: String, val color: Color, val strength: Int)

/** The strongest ties of the knowledge network, ready to be drawn between the constellations. */
@Composable
fun rememberTies(net: hu.voxbenedicta.repertoire.domain.irz.KnowledgeNet, limit: Int = 40): List<UniverseTie> {
    val colors = hu.voxbenedicta.repertoire.ui.theme.Rt.colors
    return remember(net, colors) {
        net.bridges.take(limit).map { b ->
            val ideas = b.knowledge.mapNotNull { net.find(it) }
            UniverseTie(b.a, b.b, ideas.take(2).joinToString(", ") { it.name } + if (ideas.size > 2) " +${ideas.size - 2}" else "", ideas.firstOrNull()?.type?.color(colors) ?: colors.teal, b.strength)
        }
    }
}

/** Builds the universe of [pieces] off the main thread; null until the first layout is ready. */
@Composable
fun rememberUniverseLayout(
    pieces: List<Piece>,
    level: Int,
    todayStartMillis: Long,
    performed: Set<Long> = emptySet(),
    bridging: Boolean = true,
): UniverseLayout? {
    val layout by produceState<UniverseLayout?>(null, pieces, level, todayStartMillis, performed, bridging) {
        value = withContext(Dispatchers.Default) {
            UniverseLayoutEngine.build(pieces.map { UPiece.of(it, todayStartMillis, it.id in performed, bridging) }, level)
        }
    }
    return layout
}

/**
 * Draws [layout] through a camera that is evaluated at draw time (so camera animations and
 * the cosmic clock only invalidate drawing, never composition).
 *
 * @param camera world → screen mapping for a view of w×h px at clock time t.
 * @param labels label opacity for a given camera and fit scale (0 = no labels).
 * @param onTap world position of a tap (and the camera used for it).
 */
@Composable
fun UniverseCanvas(
    layout: UniverseLayout,
    modifier: Modifier = Modifier,
    camera: (w: Float, h: Float, t: Float) -> UCamera,
    intro: () -> Float = { 1f },
    selected: Long? = null,
    labels: (cam: UCamera, fit: Float) -> Float = { _, _ -> 0f },
    galaxy: Boolean = true,
    motion: Boolean = Rt.fx.motion,
    brightness: Float = 1f,
    description: String? = null,
    ties: List<UniverseTie> = emptyList(),
    onTap: ((world: Offset, cam: UCamera) -> Unit)? = null,
    onDoubleTap: ((world: Offset, cam: UCamera) -> Unit)? = null,
) {
    val world = LocalWorld.current
    val palette = remember(world) { UniversePalette.of(world) }
    val render = remember(layout) { UniverseRender(layout) }
    val clock = LocalCosmicClock.current
    val density = LocalDensity.current.density
    val measurer = rememberTextMeasurer(cacheSize = 64)
    val titleStyle = TextStyle(fontFamily = Cinzel, fontWeight = FontWeight.Bold, fontSize = 11.sp, letterSpacing = 0.6.sp, textAlign = TextAlign.Center, color = palette.label)
    val subStyle = TextStyle(fontFamily = Manrope, fontWeight = FontWeight.SemiBold, fontSize = 9.sp, letterSpacing = 0.4.sp, textAlign = TextAlign.Center, color = palette.gold)
    val centres = remember(layout) { layout.constellations.associateBy { it.pieceId } }
    val tieLabels = remember(ties, measurer) { HashMap<UniverseTie, TextLayoutResult>() }
    val labelCache = remember(layout, measurer) { HashMap<Long, Pair<TextLayoutResult, TextLayoutResult>>() }

    val gestures = if (onTap != null || onDoubleTap != null) {
        Modifier.pointerInput(layout, onTap, onDoubleTap) {
            detectTapGestures(
                onTap = onTap?.let { cb ->
                    { pos: Offset ->
                        val cam = camera(size.width.toFloat(), size.height.toFloat(), clock.time.value)
                        cb(cam.toWorld(pos, size.width.toFloat(), size.height.toFloat()), cam)
                    }
                },
                onDoubleTap = onDoubleTap?.let { cb ->
                    { pos: Offset ->
                        val cam = camera(size.width.toFloat(), size.height.toFloat(), clock.time.value)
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
                    val t = clock.time.value
                    val cam = camera(size.width, size.height, t)
                    val fit = UCamera.fit(layout.radius, size.width, size.height).scale
                    val boost = sqrt((cam.scale / fit).coerceIn(1f, 9f)).coerceAtMost(2.2f)
                    drawUniverse(render, UniverseFrame(cam, t, motion, intro(), selected, density, boost, brightness, galaxy), palette)
                    val la = labels(cam, fit)
                    for (tie in ties) {
                        val a = centres[tie.a] ?: continue
                        val b = centres[tie.b] ?: continue
                        val near = selected == tie.a || selected == tie.b
                        val alpha = (if (selected == null) 0.4f else if (near) 0.95f else 0.1f) * intro().coerceIn(0f, 1f) * brightness
                        val p0 = cam.toScreen(a.cx, a.cy, size.width, size.height)
                        val p1 = cam.toScreen(b.cx, b.cy, size.width, size.height)
                        // A light bow between the two works; ideas travel along it both ways.
                        val bow = Offset(-(p1.y - p0.y), p1.x - p0.x) * 0.16f
                        val mid = (p0 + p1) / 2f + bow
                        val path = Path().apply { moveTo(p0.x, p0.y); quadraticTo(mid.x, mid.y, p1.x, p1.y) }
                        val w = (0.9f + 0.5f * minOf(tie.strength, 4)) * density
                        drawPath(path, tie.color.copy(alpha = alpha * 0.28f), style = Stroke(w * 3f, cap = StrokeCap.Round))
                        drawPath(path, tie.color.copy(alpha = alpha), style = Stroke(w, cap = StrokeCap.Round))
                        if (motion) for (k in 0 until minOf(tie.strength, 3)) {
                            val f = ((t * 0.07f + k * 0.37f) % 1f).let { if (k % 2 == 0) it else 1f - it }
                            val q = p0 * ((1 - f) * (1 - f)) + mid * (2 * f * (1 - f)) + p1 * (f * f)
                            drawCircle(Color.White.copy(alpha = alpha), 1.6f * density, q)
                            drawCircle(tie.color.copy(alpha = alpha * 0.4f), 4.5f * density, q)
                        }
                        val shown = if (near) 1f else if (selected == null) la else 0f
                        if (shown > 0.05f) {
                            val m = tieLabels.getOrPut(tie) { measurer.measure(tie.label, titleStyle.copy(fontFamily = Manrope, fontSize = 11.sp, letterSpacing = 0.sp), maxLines = 2, constraints = Constraints(maxWidth = (150 * density).toInt())) }
                            val c = p0 * 0.25f + mid * 0.5f + p1 * 0.25f
                            drawText(m, tie.color, Offset(c.x - m.size.width / 2f, c.y - m.size.height - 4 * density), alpha = shown)
                        }
                    }
                    if (la > 0.01f || selected != null) {
                        for (c in layout.constellations) {
                            val a = if (c.pieceId == selected) 1f else la * (if (c.archived) 0.5f else 1f)
                            if (a <= 0.01f) continue
                            val pair = labelCache.getOrPut(c.pieceId) {
                                val maxW = (150 * density).toInt()
                                measurer.measure(shorten(c.title, 34), titleStyle, maxLines = 2, constraints = Constraints(maxWidth = maxW)) to
                                    measurer.measure(shortComposer(c.composer), subStyle, maxLines = 1, constraints = Constraints(maxWidth = maxW))
                            }
                            val anchor = cam.toScreen(c.cx, c.cy + c.radius * 1.05f, size.width, size.height)
                            // Zoomed out, a figure is only a few dp tall: keep the label clear of its
                            // stars and of the selection ring (≈ 24 dp around the centre).
                            val centreY = cam.toScreen(c.cx, c.cy, size.width, size.height).y
                            val top = maxOf(anchor.y + 6 * density, centreY + (if (c.pieceId == selected) 30 else 18) * density)
                            if (anchor.x < -200 || anchor.x > size.width + 200 || top > size.height + 50 || top < -100) continue
                            drawText(pair.second, topLeft = Offset(anchor.x - pair.second.size.width / 2f, top), alpha = a)
                            drawText(pair.first, topLeft = Offset(anchor.x - pair.first.size.width / 2f, top + pair.second.size.height), alpha = a)
                        }
                    }
                }
            },
    )
}

private fun shorten(s: String, max: Int) = if (s.length <= max) s else s.take(max - 1).trimEnd() + "…"

/** "César Franck" → "Franck"; "J. S. Bach" → "J. S. Bach". */
private fun shortComposer(c: String): String = c.uppercase()

/**
 * The explorer's camera: pan, pinch, fling, double-tap zoom and cinematic fly-to.
 * Values are snapshot state read only while drawing.
 */
@Stable
class ExplorerCamera {
    var x by mutableFloatStateOf(0f)
    var y by mutableFloatStateOf(0f)
    /** px per world unit; 0 until the first layout pass fits the universe. */
    var scale by mutableFloatStateOf(0f)
    var fitScale = 1f
        private set
    var radius = 600f
        private set
    private var job: kotlinx.coroutines.Job? = null

    fun camera(w: Float, h: Float, layoutRadius: Float): UCamera {
        radius = layoutRadius
        fitScale = UCamera.fit(layoutRadius, w, h, 0.92f).scale
        if (scale == 0f) scale = fitScale
        return UCamera(x, y, scale)
    }

    val zoom: Float get() = if (fitScale == 0f) 1f else scale / fitScale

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
        scale = (scale * zoomBy).coerceIn(fitScale * 0.7f, fitScale * 14f)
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

    /** Flies to (tx, ty) at [targetScale]: a gentle pull-back in the middle, like a camera on a crane. */
    suspend fun flyTo(tx: Float, ty: Float, targetScale: Float, animate: Boolean) {
        val target = targetScale.coerceIn(fitScale * 0.7f, fitScale * 14f)
        if (!animate || scale == 0f) {
            x = tx; y = ty; if (target > 0f) scale = target
            return
        }
        val x0 = x
        val y0 = y
        val s0 = scale
        val p = Animatable(0f)
        p.animateTo(1f, tween(1100, easing = FastOutSlowInEasing)) {
            val e = value
            x = x0 + (tx - x0) * e
            y = y0 + (ty - y0) * e
            val ls = exp(ln(s0) + (ln(target) - ln(s0)) * e)
            scale = ls * (1f - 0.28f * sin(PI.toFloat() * e))
        }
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

/** A single piece's constellation (cards, previews); static, cheap. */
@Composable
fun ConstellationMini(piece: Piece, modifier: Modifier = Modifier, bridging: Boolean = true, description: String? = null) {
    val layout by produceState<UniverseLayout?>(null, piece, bridging) {
        value = withContext(Dispatchers.Default) {
            UniverseLayoutEngine.build(listOf(UPiece.of(piece.copy(archived = false), Long.MAX_VALUE, false, bridging)), 0)
        }
    }
    val l = layout ?: run { Box(modifier); return }
    val c = l.constellations.firstOrNull() ?: run { Box(modifier); return }
    UniverseCanvas(
        l, modifier,
        camera = { w, h, _ -> UCamera(c.cx, c.cy, (minOf(w, h) / 2f) / (c.radius * 1.45f)) },
        galaxy = false, motion = false, description = description,
    )
}

/** Fallback colour for previews outside a theme. */
internal val NightSky = Color(0xFF060914)
