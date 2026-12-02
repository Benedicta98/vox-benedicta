package hu.voxbenedicta.repertoire.ui.universe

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
