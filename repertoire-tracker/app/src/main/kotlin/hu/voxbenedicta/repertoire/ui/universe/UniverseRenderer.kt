package hu.voxbenedicta.repertoire.ui.universe

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.RectF
import androidx.compose.runtime.Immutable
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.ui.cosmos.WorldStyle
import hu.voxbenedicta.repertoire.ui.cosmos.heroFlare
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin
import kotlin.math.sqrt

/** Colours of the universe (always the night palette of the current world). */
@Immutable
class UniversePalette(
    /** Glow colour per bar state 0–4. */
    val state: List<Color>,
    /** Star core colour per bar state (whitened glow). */
    val core: List<Color>,
    /** Bridge colour per kind 0–2. */
    val bridge: List<Color>,
    /** Dust tones: warm bulge, mid, cool rim. */
    val dust: List<Color>,
    val coreLight: Color,
    val gold: Color,
    val metal: Color,
    val label: Color,
    val labelDim: Color,
) {
    companion object {
        fun of(world: WorldStyle): UniversePalette {
            val d = world.dark
            val white = Color(0xFFF6F8FF)
            val states = listOf(Color(0xFF7F8FB4), d.stateLearning, d.stateLearned, d.stateStable, d.statePerformance)
            return UniversePalette(
                state = states,
                core = listOf(Color(0xFFAEB9D6), lerp(d.stateLearning, white, 0.55f), lerp(d.stateLearned, white, 0.6f), lerp(d.stateStable, white, 0.6f), lerp(d.statePerformance, white, 0.55f)),
                bridge = listOf(Color(0xFF6C7BA0), d.bridgePracticing, d.bridgeStable),
                dust = listOf(lerp(d.gold, white, 0.55f), Color(0xFFCAD6FF), lerp(d.violet, Color(0xFF9FB8FF), 0.5f)),
                coreLight = lerp(d.gold, white, 0.5f),
                gold = d.gold,
                metal = world.metal.getOrElse(1) { d.gold },
                label = d.textPrimary,
                labelDim = d.textSecondary,
            )
        }

        /** The hue of an era: tints each constellation's nebula and aura. */
        fun eraColor(era: Era?): Color = when (era) {
            Era.MEDIEVAL -> Color(0xFFE86A86)
            Era.RENAISSANCE -> Color(0xFF6FD9A6)
            Era.BAROQUE -> Color(0xFFF2C14E)
            Era.CLASSICAL -> Color(0xFF9CCBFF)
            Era.ROMANTIC -> Color(0xFFC98BFF)
            Era.MODERN -> Color(0xFF45D8E6)
            Era.CONTEMPORARY -> Color(0xFFFF84DC)
            Era.OTHER, null -> Color(0xFFBAC6DC)
        }
    }
}

/**
 * A camera on the universe: the world point at the view centre ([x], [y] on the galactic plane,
 * [z] above it), px per world unit there, how far the galaxy is turned ([rotation]) and how far
 * the camera leans over it ([pitch]: 0 looks straight down, about 1 along the disc).
 */
@Immutable
data class UCamera(val x: Float, val y: Float, val scale: Float, val rotation: Float = 0f, val pitch: Float = 0f, val z: Float = 0f) {
    /** The point of the plane at height [z] under the pixel [px]. */
    fun toWorld(px: Offset, viewW: Float, viewH: Float): Offset {
        val far = eye(viewW, viewH)
        val sx = px.x - viewW / 2
        val sy = px.y - viewH / 2
        val cp = cos(pitch)
        val sp = sin(pitch)
        val yr = sy * far / (scale * (cp * far + sy * sp).coerceAtLeast(far * 0.08f))
        val k = far / (far - yr * sp * scale).coerceAtLeast(far * NEAR)
        val xr = sx / (scale * k)
        val c = cos(-rotation)
        val s = sin(-rotation)
        return Offset(x + xr * c - yr * s, y + xr * s + yr * c)
    }

    fun toScreen(wx: Float, wy: Float, viewW: Float, viewH: Float, wz: Float = z): Offset {
        val lens = ULens().apply { aim(this@UCamera, viewW, viewH) }
        lens.project(wx, wy, wz)
        return Offset(lens.px, lens.py)
    }

    companion object {
        internal const val NEAR = 0.16f

        /** Distance of the eye in pixels: a calm lens, about 40° high. */
        internal fun eye(viewW: Float, viewH: Float): Float = maxOf(viewW, viewH) * 1.35f

        /** Fits a disc of [radius] world units into the view. */
        fun fit(radius: Float, viewW: Float, viewH: Float, fill: Float = 1f): UCamera =
            UCamera(0f, 0f, (minOf(viewW, viewH) / 2f) / radius * fill)
    }
}

/** Projects world points without allocating: the result stands in [px], [py] and [k] (size by distance, 1 at the camera's target). */
class ULens {
    var px = 0f; private set
    var py = 0f; private set
    var k = 1f; private set
    /** How far the scene is turned: sin(angle + turn) > 0 means the near half. */
    var turn = 0f; private set
    private var x = 0f; private var y = 0f; private var z = 0f; private var s = 1f
    private var cr = 1f; private var sr = 0f; private var cp = 1f; private var sp = 0f
    private var far = 1f; private var hw = 0f; private var hh = 0f

    fun aim(cam: UCamera, w: Float, h: Float) {
        x = cam.x; y = cam.y; z = cam.z; s = cam.scale; turn = cam.rotation
        cr = cos(cam.rotation); sr = sin(cam.rotation); cp = cos(cam.pitch); sp = sin(cam.pitch)
        far = UCamera.eye(w, h); hw = w / 2; hh = h / 2
    }

    /** False when the point lies behind the camera (the result is then clamped, not usable for drawing). */
    fun project(wx: Float, wy: Float, wz: Float): Boolean {
        val dx = wx - x
        val dy = wy - y
        val dz = wz - z
        val yr = dx * sr + dy * cr
        val d = far - (yr * sp + dz * cp) * s
        val near = far * UCamera.NEAR
        k = far / maxOf(d, near)
        px = hw + (dx * cr - dy * sr) * s * k
        py = hh + (yr * cp - dz * sp) * s * k
        return d > near
    }
}

/** Draw-ready lists (world coordinates), built once per layout. */
class UniverseRender(val layout: UniverseLayout) {
    /** Points as x, y, z triplets that grow while the layout is read. */
    class Points {
        var a = FloatArray(48); private set
        var n = 0; private set
        fun add(x: Float, y: Float, z: Float) {
            if (n * 3 + 3 > a.size) a = a.copyOf(a.size * 2)
            a[n * 3] = x; a[n * 3 + 1] = y; a[n * 3 + 2] = z
            n++
        }
    }

    /** Star points: [state * 3 + twinkleGroup]; bridges are point pairs per kind. */
    class Buckets {
        val stars = Array(15) { Points() }
        val majors = Array(5) { Points() }
        val bridges = Array(3) { Points() }
    }

    /** Typical distance between neighbouring stars of a constellation (world units). */
    val medianSpacing: Float = layout.constellations
        .filter { !it.archived && it.starEnd - it.starStart > 1 }
        .map { it.radius * 2.2f / (it.starEnd - it.starStart) }
        .sorted().let { if (it.isEmpty()) 0f else it[it.size / 2] }

    val global = Buckets()
    val per: List<Buckets> = layout.constellations.map { Buckets() }
    val dust = Array(3) { Points() }
    val dustBig = Points()
    /** Soft clouds of light along the arms. */
    val clouds = Points()
    /** Height of every star above the galactic plane. */
    val starZ = FloatArray(layout.stars.size)
    /** Stage-ready anchor stars (flares), at most 48. */
    val flares = Points()

    internal val lens = ULens()
    internal val near = Batch(); internal val mid = Batch(); internal val far = Batch()

    /** Screen positions waiting to be drawn in one go. */
    internal class Batch {
        var a = FloatArray(4096); private set
        var n = 0
        fun add(x: Float, y: Float) {
            if (n + 2 > a.size) a = a.copyOf(a.size * 2)
            a[n++] = x; a[n++] = y
        }
    }

    init {
        for ((i, d) in layout.dust.withIndex()) {
            val r = hypot(d.x, d.y) / layout.radius
            // A thick bulge, thin arms; scattered by a hash so the disc has a body.
            val h = scatter(i) * layout.radius * (if (d.tone == 0) 0.11f * (1f - r).coerceAtLeast(0.15f) else 0.022f)
            if (d.big) dustBig.add(d.x, d.y, h) else dust[d.tone].add(d.x, d.y, h)
            if (d.tone > 0 && i % 21 == 0 && clouds.n < 48) clouds.add(d.x, d.y, h * 0.5f)
        }
        for ((i, s) in layout.stars.withIndex()) {
            val c = layout.constellations[s.constellation]
            val z = layout.lift(c) + c.radius * relief(s.index, c.starCount, c.seed)
            starZ[i] = z
            val st = s.state
            per[s.constellation].stars[st * 3 + s.index % 3].add(s.x, s.y, z)
            if (!c.archived) global.stars[st * 3 + s.index % 3].add(s.x, s.y, z)
            if (s.major && st >= 1) {
                per[s.constellation].majors[st].add(s.x, s.y, z)
                if (!c.archived) global.majors[st].add(s.x, s.y, z)
                if (st == 4 && !c.archived && flares.n < 48) flares.add(s.x, s.y, z)
            }
        }
        for (b in layout.bridges) {
            val a = layout.stars[b.from]
            val z = layout.stars[b.to]
            val c = layout.constellations[b.constellation]
            per[b.constellation].bridges[b.kind].apply { add(a.x, a.y, starZ[b.from]); add(z.x, z.y, starZ[b.to]) }
            if (!c.archived) global.bridges[b.kind].apply { add(a.x, a.y, starZ[b.from]); add(z.x, z.y, starZ[b.to]) }
        }
    }

    /** The constellation nearest to the pixel [at], at most [slack] px outside its circle. */
    fun constellationAt(at: Offset, cam: UCamera, w: Float, h: Float, slack: Float): UConstellation? {
        lens.aim(cam, w, h)
        var best: UConstellation? = null
        var bestD = slack
        for (c in layout.constellations) {
            if (!lens.project(c.cx, c.cy, layout.lift(c))) continue
            val d = hypot(at.x - lens.px, at.y - lens.py) - c.radius * cam.scale * lens.k
            if (d <= bestD) { bestD = d; best = c }
        }
        return best
    }

    /** The star nearest to the pixel [at] within [reach] px. */
    fun starAt(at: Offset, cam: UCamera, w: Float, h: Float, reach: Float): UStar? {
        lens.aim(cam, w, h)
        var best: UStar? = null
        var bestD = reach
        for ((i, s) in layout.stars.withIndex()) {
            if (!lens.project(s.x, s.y, starZ[i])) continue
            val d = hypot(at.x - lens.px, at.y - lens.py)
            if (d < bestD) { bestD = d; best = s }
        }
        return best
    }

    companion object {
        /** How far star [i] of [n] stands before or behind the plane of its figure (−0.45…0.45 radii). */
        fun relief(i: Int, n: Int, seed: Int): Float {
            if (n <= 1) return 0f
            val u = i / (n - 1f)
            val a = (seed and 1023) / 1023f * TAU
            return 0.3f * sin(u * TAU * 1.25f + a) + 0.13f * sin(u * TAU * 3.1f + a * 2.3f)
        }

        private fun scatter(i: Int): Float {
            var h = i * -0x61c88647
            h = h xor (h ushr 15)
            val u = (h and 0xffff) / 65535f * 2 - 1
            return u * kotlin.math.abs(u)
        }
    }
}

/** Per-frame inputs that are not part of the layout. */
class UniverseFrame(
    val camera: UCamera,
    val time: Float,
    val motion: Boolean,
    /** Opening ignition 0–1 (1 = fully lit). */
    val intro: Float,
    val selected: Long?,
    /** Device density (px per dp). */
    val density: Float,
    /** Star size multiplier from zooming in (≥ 1). */
    val zoomBoost: Float,
    /** 0–1 how bright the whole sky is (0.55 in Calm previews). */
    val brightness: Float = 1f,
    /** Draw the galaxy core and its spiral dust (off for single-constellation views). */
    val galaxy: Boolean = true,
)

private const val TAU = (2 * PI).toFloat()

/** The brushes of the sky: one paint for matter, one that adds light, and a soft round glow tinted by the paint. */
private object Ink {
    val body = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply { strokeCap = Paint.Cap.ROUND; style = Paint.Style.STROKE }
    val light = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply { strokeCap = Paint.Cap.ROUND; style = Paint.Style.STROKE; xfermode = PorterDuffXfermode(PorterDuff.Mode.ADD) }
    val box = RectF()
    val glow: Bitmap by lazy {
        val n = 96
        val px = IntArray(n * n) { i ->
            val x = (i % n + 0.5f) / n * 2 - 1
            val y = (i / n + 0.5f) / n * 2 - 1
            val d = (1f - sqrt(x * x + y * y)).coerceIn(0f, 1f)
            val a = (255 * d * d * (3 - 2 * d)).toInt()
            a shl 24 or 0xFFFFFF
        }
        // Alpha only: the paint gives the colour, so nothing is allocated per frame.
        Bitmap.createBitmap(px, n, n, Bitmap.Config.ARGB_8888).extractAlpha()
    }

    fun of(plus: Boolean, color: Color, alpha: Float, width: Float = 0f): Paint = (if (plus) light else body).also {
        it.color = color.copy(alpha = (color.alpha * alpha).coerceIn(0f, 1f)).toArgb()
        it.strokeWidth = width
    }
}

private fun Canvas.glow(x: Float, y: Float, rx: Float, ry: Float, color: Color, alpha: Float, plus: Boolean = true) {
    if (alpha <= 0.004f || rx < 0.5f) return
    Ink.box.set(x - rx, y - ry, x + rx, y + ry)
    drawBitmap(Ink.glow, null, Ink.box, Ink.of(plus, color, alpha))
}

/** One frame of the sky: the projection and the sizes shared by its parts. */
private class Sky(val r: UniverseRender, val f: UniverseFrame, val p: UniversePalette, val c: Canvas, val w: Float, val h: Float) {
    val lens = r.lens.also { it.aim(f.camera, w, h) }
    val t = f.time
    val dp = f.density
    val s = f.camera.scale

    fun hidden(margin: Float) = lens.px < -margin || lens.py < -margin || lens.px > w + margin || lens.py > h + margin

    /** Sorts points into far, middle and near ones: near stars are drawn larger and brighter. */
    fun points(src: UniverseRender.Points, stride: Int, share: Float, spin: Float = 0f) {
        r.near.n = 0; r.mid.n = 0; r.far.n = 0
        val n = (src.n * share).toInt().coerceIn(0, src.n)
        val cs = cos(spin)
        val sn = sin(spin)
        var i = 0
        while (i < n) {
            val x = src.a[i * 3]
            val y = src.a[i * 3 + 1]
            val ok = if (spin == 0f) lens.project(x, y, src.a[i * 3 + 2]) else lens.project(x * cs - y * sn, x * sn + y * cs, src.a[i * 3 + 2])
            if (ok && !hidden(20f)) (if (lens.k < 0.9f) r.far else if (lens.k > 1.14f) r.near else r.mid).add(lens.px, lens.py)
            i += stride
        }
    }

    fun drawPoints(color: Color, alpha: Float, width: Float, plus: Boolean) {
        if (r.far.n > 0) c.drawPoints(r.far.a, 0, r.far.n, Ink.of(plus, color, alpha * 0.72f, width * 0.8f))
        if (r.mid.n > 0) c.drawPoints(r.mid.a, 0, r.mid.n, Ink.of(plus, color, alpha, width))
        if (r.near.n > 0) c.drawPoints(r.near.a, 0, r.near.n, Ink.of(plus, color, alpha, width * 1.32f))
    }

    fun lines(src: UniverseRender.Points, share: Float) {
        r.near.n = 0; r.mid.n = 0; r.far.n = 0
        val pairs = ((src.n / 2) * share).toInt()
        for (i in 0 until pairs) {
            val a = i * 6
            if (!lens.project(src.a[a], src.a[a + 1], src.a[a + 2])) continue
            val x0 = lens.px; val y0 = lens.py; val out = hidden(200f)
            if (!lens.project(src.a[a + 3], src.a[a + 4], src.a[a + 5]) || (out && hidden(200f))) continue
            (if (lens.k < 0.9f) r.far else if (lens.k > 1.14f) r.near else r.mid).apply { add(x0, y0); add(lens.px, lens.py) }
        }
    }

    fun drawLines(color: Color, alpha: Float, width: Float, plus: Boolean = false) {
        if (r.far.n > 0) c.drawLines(r.far.a, 0, r.far.n, Ink.of(plus, color, alpha * 0.72f, width * 0.8f))
        if (r.mid.n > 0) c.drawLines(r.mid.a, 0, r.mid.n, Ink.of(plus, color, alpha, width))
        if (r.near.n > 0) c.drawLines(r.near.a, 0, r.near.n, Ink.of(plus, color, alpha, width * 1.25f))
    }

    /** A ring in space around (x, y, z), leaning by [lean] about an axis turned by [axis]; what lies behind is fainter. */
    fun ring(x: Float, y: Float, z: Float, radius: Float, color: Color, alpha: Float, width: Float, lean: Float = 0f, axis: Float = 0f, steps: Int = 72) {
        if (alpha <= 0.004f) return
        r.near.n = 0; r.mid.n = 0; r.far.n = 0
        lens.project(x, y, z)
        val mid = lens.k
        val ca = cos(axis); val sa = sin(axis); val cl = cos(lean); val sl = sin(lean)
        var ok = false
        var lx = 0f
        var ly = 0f
        for (i in 0..steps) {
            val a = i * TAU / steps
            val u = cos(a) * radius
            val v = sin(a) * radius
            val good = lens.project(x + u * ca - v * cl * sa, y + u * sa + v * cl * ca, z + v * sl)
            if (good && ok) (if (lens.k < mid) r.far else r.mid).apply { add(lx, ly); add(lens.px, lens.py) }
            ok = good; lx = lens.px; ly = lens.py
        }
        if (r.far.n > 0) c.drawLines(r.far.a, 0, r.far.n, Ink.of(false, color, alpha * 0.45f, width * 0.85f))
        if (r.mid.n > 0) c.drawLines(r.mid.a, 0, r.mid.n, Ink.of(false, color, alpha, width))
    }
}

/** Draws the universe. Everything heavy is precomputed in [UniverseRender]. */
fun DrawScope.drawUniverse(r: UniverseRender, f: UniverseFrame, p: UniversePalette) {
    val canvas = drawContext.canvas.nativeCanvas
    val sky = Sky(r, f, p, canvas, size.width, size.height)
    val layout = r.layout
    val introing = f.intro < 1f
    val lens = sky.lens
    val dp = f.density
    val t = f.time
    if (f.galaxy) sky.galaxy(f.brightness * (if (introing) (0.25f + 0.75f * f.intro) else 1f))

    // ---- per-constellation nebulae, auras, comets ----
    val n = layout.constellations.size
    for (c in layout.constellations) {
        val ign = ignition(f.intro, c.order, n)
        if (ign <= 0f) continue
        val z = layout.lift(c)
        if (!lens.project(c.cx, c.cy, z)) continue
        val x = lens.px
        val y = lens.py
        val rad = c.radius * sky.s * lens.k
        if (x < -rad * 1.7f || y < -rad * 1.7f || x > size.width + rad * 1.7f || y > size.height + rad * 1.7f) continue
        val era = UniversePalette.eraColor(c.era)
        val dim = if (c.archived) 0.35f else 1f
        canvas.glow(x, y, rad * 1.5f, rad * 1.5f, era, (0.12f + 0.16f * c.learned) * dim * ign)
        // How high the work has risen: a thread of light down to the galactic plane.
        if (f.galaxy && f.camera.pitch > 0.12f && z > 1f) sky.stem(c, z, era, ign)
        if (c.aura > 0f && !c.archived) {
            val pulse = if (f.motion) 0.85f + 0.15f * sin(t * 0.6f + c.seed % 7) else 1f
            canvas.glow(x, y, rad * 1.75f, rad * 1.75f, lerp(era, Color.White, 0.35f), 0.24f * c.aura * pulse * ign)
            val gold = lerp(era, p.gold, 0.4f)
            val turn = if (f.motion) t * 0.12f + c.seed % 6 else (c.seed % 6).toFloat()
            sky.ring(c.cx, c.cy, z, c.radius * 1.12f, gold, 0.42f * c.aura * ign, 0.9f * dp)
            sky.ring(c.cx, c.cy, z, c.radius * 1.22f, gold, 0.24f * c.aura * ign, 0.7f * dp, 0.42f, turn)
        }
        if (c.practicedToday && ign >= 1f) sky.comet(c, z)
        if (c.pieceId == f.selected) with(this) { selection(sky, c, z) }
    }

    // ---- the composer's other works, joined to the selected one by threads of light ----
    if (!introing && f.selected != null) sky.composerThreads(f.selected)

    // ---- bridges & stars ----
    // Level of detail: how many dp apart neighbouring stars are on screen. At galaxy
    // overview they are only a pixel or two apart, so each figure is thinned to its
    // strongest stars and the glows shrink — otherwise the glows melt into blobs.
    val detail = if (r.medianSpacing <= 0f) 1f else ((r.medianSpacing * sky.s / f.density - 1.5f) / 7.5f).coerceIn(0f, 1f)
    if (!introing) {
        sky.bridges(r.global, 1f, 1f, detail, f.motion)
        sky.stars(r.global, 1f, 1f, detail, f.motion)
        for ((ci, c) in layout.constellations.withIndex()) if (c.archived) {
            sky.bridges(r.per[ci], 0.4f, 1f, detail, false)
            sky.stars(r.per[ci], 0.4f, 1f, detail, false)
        }
        if (f.motion) for (c in layout.constellations) if (c.pieceId == f.selected || (c.practicedToday && !c.archived)) sky.melody(c)
    } else {
        for ((ci, c) in layout.constellations.withIndex()) {
            val ign = ignition(f.intro, c.order, n)
            if (ign <= 0f) continue
            val dim = if (c.archived) 0.4f else 1f
            sky.bridges(r.per[ci], dim, ign, detail, f.motion)
            sky.stars(r.per[ci], dim, ign, detail, f.motion)
        }
    }

    // ---- stage-ready flares ----
    if (!introing || f.intro > 0.85f) {
        for (i in 0 until r.flares.n) {
            if (!lens.project(r.flares.a[i * 3], r.flares.a[i * 3 + 1], r.flares.a[i * 3 + 2]) || sky.hidden(40f)) continue
            val pulse = if (f.motion) 0.75f + 0.25f * sin(t * (0.7f + (i % 5) * 0.11f) + i) else 0.9f
            heroFlare(Offset(lens.px, lens.py), 3.2f * dp * f.zoomBoost * lens.k, p.state[4], pulse * 0.8f)
        }
    }
}

/** The disc itself: haze, clouds and dust of the arms turning slowly around a glowing heart. */
private fun Sky.galaxy(bright: Float) {
    val lay = r.layout
    val flat = cos(f.camera.pitch)
    val spin = if (f.motion) t * 0.009f else 0f
    if (!lens.project(0f, 0f, 0f)) return
    val x = lens.px
    val y = lens.py
    val unit = s * lens.k
    val breath = if (f.motion) 0.92f + 0.08f * sin(t * 0.35f) else 1f
    // The disc seen aslant.
    val haze = lay.radius * 1.02f * unit
    c.glow(x, y, haze, haze * (0.12f + 0.88f * flat), p.dust[2], 0.16f * bright)
    val disc = lay.radius * 0.5f * unit
    c.glow(x, y, disc, disc * (0.2f + 0.8f * flat), p.coreLight, 0.24f * (0.4f + 0.6f * lay.core) * bright)
    // Orbits on the galactic plane.
    for (i in 1..3) ring(0f, 0f, 0f, lay.radius * (0.3f * i), p.metal, (0.17f - 0.035f * i) * bright, 0.8f * dp, steps = 96)
    // Clouds along the arms.
    val cs = cos(spin); val sn = sin(spin)
    for (i in 0 until r.clouds.n) {
        val cx = r.clouds.a[i * 3]
        val cy = r.clouds.a[i * 3 + 1]
        if (!lens.project(cx * cs - cy * sn, cx * sn + cy * cs, r.clouds.a[i * 3 + 2])) continue
        val rad = lay.radius * (0.1f + 0.05f * (i % 4)) * s * lens.k
        if (hidden(rad)) continue
        c.glow(lens.px, lens.py, rad, rad * (0.35f + 0.65f * flat), if (i % 3 == 0) p.dust[0] else p.dust[2], 0.07f * bright)
    }
    for (tone in 0..2) {
        if (r.dust[tone].n == 0) continue
        points(r.dust[tone], 1, 1f, spin)
        drawPoints(p.dust[tone], (0.62f - tone * 0.1f) * bright, 1.2f * dp, false)
    }
    if (r.dustBig.n > 0) {
        points(r.dustBig, 1, 1f, spin)
        drawPoints(p.dust[1], 0.16f * bright, 5f * dp, true)
        drawPoints(Color.White, 0.85f * bright, 1.7f * dp, false)
    }
    // The heart: a ball of light, brighter with the musician's level.
    val core = lay.radius * 0.24f * unit
    c.glow(x, y, core, core * (0.62f + 0.38f * flat), p.coreLight, 0.34f * lay.core * breath * bright)
    c.glow(x, y, core * 0.26f, core * 0.22f, Color.White, 0.75f * lay.core * bright)
    if (lay.core > 0.3f) {
        val turn = if (f.motion) t * 0.1f else 0.6f
        ring(0f, 0f, 0f, lay.radius * 0.085f, p.gold, 0.3f * lay.core * bright, 0.9f * dp, 0.5f, turn, 40)
        ring(0f, 0f, 0f, lay.radius * 0.105f, p.gold, 0.2f * lay.core * bright, 0.7f * dp, 1.1f, -turn * 0.7f, 40)
    }
}

/** From the constellation down to its place on the galactic plane. */
private fun Sky.stem(k: UConstellation, z: Float, era: Color, ign: Float) {
    if (!lens.project(k.cx, k.cy, 0f)) return
    val x = lens.px
    val y = lens.py
    if (!lens.project(k.cx, k.cy, z - k.radius * 0.25f)) return
    val lean = (f.camera.pitch / 0.5f).coerceIn(0f, 1f) * ign
    c.drawLine(x, y, lens.px, lens.py, Ink.of(true, era, 0.34f * lean, 0.9f * dp))
    ring(k.cx, k.cy, 0f, k.radius * 0.3f, era, 0.4f * lean, 0.8f * dp, steps = 28)
    c.glow(x, y, 5f * dp, 5f * dp * cos(f.camera.pitch), era, 0.5f * lean)
}

/** How lit constellation number [order] of [count] is at opening progress [intro]. */
fun ignition(intro: Float, order: Int, count: Int): Float {
    if (intro >= 1f) return 1f
    val stagger = if (count <= 1) 0f else 0.55f / (count - 1)
    return ((intro - order * stagger) / 0.45f).coerceIn(0f, 1f)
}

private fun Sky.bridges(b: UniverseRender.Buckets, alpha: Float, ign: Float, detail: Float, motion: Boolean) {
    if (b.bridges[0].n > 0) {
        lines(b.bridges[0], ign)
        drawLines(p.bridge[0], 0.26f * alpha, 0.8f * dp)
    }
    if (b.bridges[1].n > 0) {
        lines(b.bridges[1], ign)
        drawLines(p.bridge[1], 0.55f * alpha, 1.1f * dp)
    }
    if (b.bridges[2].n > 0) {
        val shimmer = if (motion) 0.85f + 0.15f * sin(t * 1.1f) else 1f
        lines(b.bridges[2], ign)
        drawLines(p.bridge[2], 0.16f * alpha * shimmer * (0.4f + 0.6f * detail), (1.8f + 3.7f * detail) * dp, true)
        drawLines(lerp(p.bridge[2], Color.White, 0.45f), 0.85f * alpha, 1.3f * dp)
    }
}

private val STAR_SIZE = floatArrayOf(1.5f, 2.1f, 2.7f, 3.1f, 3.5f)
private val GLOW_SIZE = floatArrayOf(0f, 5f, 8.5f, 10f, 12f)

private fun Sky.stars(b: UniverseRender.Buckets, alpha: Float, ign: Float, detail: Float, motion: Boolean) {
    val stride = when {
        detail >= 0.6f -> 1
        detail >= 0.3f -> 2
        detail >= 0.12f -> 3
        else -> 4
    }
    val glowK = 0.3f + 0.7f * detail
    val coreK = 0.65f + 0.35f * detail
    val big = dp * f.zoomBoost
    for (state in 0..4) {
        for (g in 0..2) {
            val src = b.stars[state * 3 + g]
            if (src.n == 0) continue
            points(src, stride, ign)
            val tw = if (motion && state >= 1) 0.78f + 0.22f * sin(t * (0.9f + g * 0.37f + state * 0.13f) + g * 2.1f) else 1f
            if (state >= 1) drawPoints(p.state[state], (if (state == 1) 0.16f else 0.22f) * alpha * tw * (0.5f + 0.5f * detail), GLOW_SIZE[state] * glowK * big, true)
            val coreAlpha = when (state) { 0 -> 0.42f; 1 -> 0.75f; else -> 0.95f }
            drawPoints(p.core[state], coreAlpha * alpha * tw, STAR_SIZE[state] * coreK * big, false)
        }
        if (b.majors[state].n > 0) {
            // Major stars anchor the figure; at overview their halo shrinks so neighbours stay apart.
            points(b.majors[state], 1, ign)
            drawPoints(p.state[state], 0.18f * alpha * (0.45f + 0.55f * detail), GLOW_SIZE[state] * (0.55f + 1.15f * detail) * big, true)
            drawPoints(Color.White, 0.95f * alpha, STAR_SIZE[state] * 1.35f * big, false)
        }
    }
}

/** A light that plays the work: it runs along the stars from the first bar to the last. */
private fun Sky.melody(k: UConstellation) {
    val n = k.starCount
    if (n < 2) return
    val lap = (5f + n * 0.12f)
    val u = ((t + k.seed % 11) / lap % 1.18f) * (n - 1)
    for (i in 0 until 9) {
        val v = u - i * 0.22f
        if (v < 0f || v >= n - 1) continue
        val a = k.starStart + v.toInt()
        val e = v - v.toInt()
        val s0 = r.layout.stars[a]
        val s1 = r.layout.stars[a + 1]
        if (!lens.project(s0.x + (s1.x - s0.x) * e, s0.y + (s1.y - s0.y) * e, r.starZ[a] + (r.starZ[a + 1] - r.starZ[a]) * e) || hidden(20f)) continue
        val q = 1f - i / 9f
        val rad = (if (i == 0) 6f else 2f + 2.4f * q) * dp * f.zoomBoost.coerceAtMost(1.5f) * lens.k
        c.glow(lens.px, lens.py, rad, rad, if (i == 0) Color.White else p.gold, 0.75f * q * q)
    }
}

/** A comet circling a piece practised today, on an orbit that leans. */
private fun Sky.comet(k: UConstellation, z: Float) {
    val orbit = k.radius * 1.28f
    val head = (if (f.motion) t * 0.45f else 0.8f) + (k.seed % 628) / 100f
    val axis = (k.seed % 97) * 0.13f
    val ca = cos(axis); val sa = sin(axis); val cl = cos(0.55f); val sl = sin(0.55f)
    ring(k.cx, k.cy, z, orbit, p.dust[0], 0.12f, 0.6f * dp, 0.55f, axis, 48)
    for (i in 20 downTo 0) {
        val a = head - i * 0.045f
        val q = 1f - i / 21f
        val u = cos(a) * orbit
        val v = sin(a) * orbit
        if (!lens.project(k.cx + u * ca - v * cl * sa, k.cy + u * sa + v * cl * ca, z + v * sl)) continue
        val rad = (1.2f + 3f * q) * dp * lens.k
        c.glow(lens.px, lens.py, rad, rad, p.dust[0], 0.5f * q * q)
        if (i == 0) {
            c.glow(lens.px, lens.py, 7f * dp * lens.k, 7f * dp * lens.k, Color.White, 0.4f)
            c.drawPoint(lens.px, lens.py, Ink.of(false, Color.White, 1f, 2.6f * dp * lens.k))
        }
    }
}

/** The family of a composer's name, its last word: "J. S. Bach" and "Johann Sebastian Bach" meet. */
fun composerKey(composer: String): String =
    composer.trim().split(' ', '\u00a0').lastOrNull { it.isNotBlank() }?.trim('.', ',', ' ')?.lowercase().orEmpty()

/** The other (not archived) constellations by the composer of the [selected] piece. */
fun composerKin(constellations: List<UConstellation>, selected: Long?): List<UConstellation> {
    val sel = constellations.firstOrNull { it.pieceId == selected } ?: return emptyList()
    val key = composerKey(sel.composer)
    if (key.isEmpty()) return emptyList()
    return constellations.filter { it.pieceId != sel.pieceId && !it.archived && composerKey(it.composer) == key }
}

/** The last answer of [composerKin], so a frame does not search the sky again. */
private object KinCache {
    var list: List<UConstellation>? = null
    var selected: Long? = null
    var kin: List<UConstellation> = emptyList()
}

private fun kinOf(cs: List<UConstellation>, selected: Long): List<UConstellation> {
    if (KinCache.list !== cs || KinCache.selected != selected) {
        KinCache.kin = composerKin(cs, selected)
        KinCache.list = cs
        KinCache.selected = selected
    }
    return KinCache.kin
}

/** Bows of light from the selected constellation over the disc to the composer's other works. */
private fun Sky.composerThreads(selected: Long) {
    val cs = r.layout.constellations
    val sel = cs.firstOrNull { it.pieceId == selected } ?: return
    val kin = kinOf(cs, selected)
    if (kin.isEmpty()) return
    val z0 = r.layout.lift(sel)
    for ((i, k) in kin.withIndex()) {
        val z1 = r.layout.lift(k)
        val dx = k.cx - sel.cx
        val dy = k.cy - sel.cy
        val len = hypot(dx, dy).coerceAtLeast(1f)
        val mx = (sel.cx + k.cx) / 2 - dy * 0.12f
        val my = (sel.cy + k.cy) / 2 + dx * 0.12f
        val mz = maxOf(z0, z1) + len * 0.42f
        fun at(u: Float): Boolean {
            val v = 1f - u
            return lens.project(
                v * v * sel.cx + 2 * v * u * mx + u * u * k.cx, v * v * sel.cy + 2 * v * u * my + u * u * k.cy, v * v * z0 + 2 * v * u * mz + u * u * z1,
            )
        }
        r.near.n = 0; r.mid.n = 0; r.far.n = 0
        val steps = 44
        val run = if (f.motion) (t * 1.6f) % 2f else 0f
        var ok = at(0f)
        var lx = lens.px
        var ly = lens.py
        for (j in 1..steps) {
            val good = at(j / steps.toFloat())
            if (ok && good) {
                r.far.add(lx, ly); r.far.add(lens.px, lens.py)
                if (((j - run + 40f) % 2f) < 1.1f) { r.mid.add(lx, ly); r.mid.add(lens.px, lens.py) }
            }
            ok = good; lx = lens.px; ly = lens.py
        }
        if (r.far.n > 0) c.drawLines(r.far.a, 0, r.far.n, Ink.of(true, p.gold, 0.1f, 4f * dp))
        if (r.mid.n > 0) c.drawLines(r.mid.a, 0, r.mid.n, Ink.of(false, p.gold, 0.6f, 1f * dp))
        ring(k.cx, k.cy, z1, k.radius * 1.18f, p.metal, 0.55f, 0.9f * dp)
        if (f.motion && at((t * 0.22f + i * 0.37f) % 1f)) {
            c.glow(lens.px, lens.py, 8f * dp, 8f * dp, p.gold, 0.8f)
            c.drawPoint(lens.px, lens.py, Ink.of(false, Color.White, 0.95f, 2.6f * dp))
        }
    }
}

/** The gilded armillary that marks the selected constellation. */
private fun DrawScope.selection(sky: Sky, k: UConstellation, z: Float) {
    val p = sky.p
    val dp = sky.dp
    val r1 = k.radius * 1.32f
    val spin = if (sky.f.motion) sky.t * 0.25f else 0.4f
    sky.ring(k.cx, k.cy, z, r1, p.metal, 0.85f, 1.3f * dp)
    sky.ring(k.cx, k.cy, z, r1 * 1.05f, p.metal, 0.32f, 0.7f * dp)
    sky.ring(k.cx, k.cy, z, r1, p.gold, 0.6f, 1f * dp, 1.05f, spin)
    sky.ring(k.cx, k.cy, z, r1, p.gold, 0.4f, 0.8f * dp, 0.75f, -spin * 0.8f + 1.7f)
    for (i in 0 until 4) {
        val a = spin + i * TAU / 4
        if (!sky.lens.project(k.cx + cos(a) * r1, k.cy + sin(a) * r1, z)) continue
        heroFlare(Offset(sky.lens.px, sky.lens.py), 2.6f * dp * sky.lens.k, p.gold, 0.75f)
    }
}
