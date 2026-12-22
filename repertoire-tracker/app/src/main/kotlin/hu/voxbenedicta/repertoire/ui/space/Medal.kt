package hu.voxbenedicta.repertoire.ui.space

import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.Shader
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import hu.voxbenedicta.repertoire.domain.milestone.AchievementCategory
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * The body of a medal: an outline pressed into metal. A raised, bevelled rim runs around a
 * sunk field on both sides; the field in front is enamelled. Built once per shape.
 *
 * Faces are stored in the order in which they are painted: the edge of the medal, the outer
 * bevel, the field, the inner bevel, the top of the rim. Together with leaving out what turns
 * away this shows every solid of this kind correctly without sorting.
 */
class MedalMesh private constructor(
    val pos: FloatArray, val nrm: FloatArray,
    /** 0 rim, 1 enamel in front, 2 metal field behind. */
    val part: ByteArray,
    /** −1 and 1: this face lies within the front or the back and is hidden from the other side; 0: it belongs to the edge. */
    val side: ByteArray,
    /** How bright this place of the surface is engraved. */
    val cut: FloatArray,
    /** Where around the medal the vertex lies (0–1), for rims of many colours. */
    val around: FloatArray,
    val tri: ShortArray,
) {
    val size get() = part.size

    companion object {
        /** Half the thickness of the rim, and of the metal under the sunk field. */
        const val RIM = 0.13f
        const val FIELD = 0.075f
        private const val INNER = 0.8f

        /** Points of the outline (x, y up) around the middle, clockwise from the top, reaching at most 1 from it. */
        fun outline(c: AchievementCategory): FloatArray {
            fun around(n: Int, r: (Float) -> Float) = FloatArray(n * 2) { i ->
                val a = TAU_F * (i / 2) / n
                r(a) * if (i % 2 == 0) sin(a) else cos(a)
            }
            return when (c) {
                AchievementCategory.TECHNIQUE -> around(6) { 1f }
                AchievementCategory.REPERTOIRE -> around(48) { 1f }
                AchievementCategory.FOCUS -> around(4) { 1f }
                AchievementCategory.ARTISTIC -> around(16) { a -> if ((a / TAU_F * 16).roundToInt() % 2 == 0) 1f else 0.78f }
                AchievementCategory.MUSICIANSHIP -> around(48) { a -> 0.8f + 0.2f * cos(4 * a) }
                AchievementCategory.JOURNEY -> around(48) { a -> 0.84f / (abs(cos(a)).pow4() + abs(sin(a)).pow4()).let { sqrt(sqrt(it)) } }
                AchievementCategory.RETURN -> {
                    val right = floatArrayOf(0f, 0.86f, 0.42f, 0.8f, 0.84f, 0.84f, 0.86f, 0.4f, 0.85f, 0f, 0.76f, -0.32f, 0.58f, -0.62f, 0.32f, -0.85f, 0f, -1f)
                    val n = right.size / 2
                    FloatArray((2 * n - 2) * 2) { i ->
                        val k = i / 2
                        val m = if (k < n) k else 2 * n - 2 - k
                        right[m * 2 + i % 2] * if (k >= n && i % 2 == 0) -0.92f else 0.92f
                    }
                }
            }
        }

        private fun Float.pow4() = this * this * this * this

        /** Shapes with a round edge are shaded smoothly, those with corners flat. */
        private fun round(c: AchievementCategory) = c == AchievementCategory.REPERTOIRE || c == AchievementCategory.MUSICIANSHIP || c == AchievementCategory.JOURNEY

        private val made = HashMap<AchievementCategory, MedalMesh>()
        fun of(c: AchievementCategory): MedalMesh = synchronized(made) { made.getOrPut(c) { build(c) } }

        private fun build(c: AchievementCategory): MedalMesh {
            val o = outline(c)
            val n = o.size / 2
            val smooth = round(c)
            val pos = ArrayList<Float>(); val nrm = ArrayList<Float>(); val part = ArrayList<Byte>(); val side = ArrayList<Byte>(); var within = 0; val cut = ArrayList<Float>(); val around = ArrayList<Float>(); val tri = ArrayList<Short>()
            // The normal of each side of the outline, pointing out.
            val sx = FloatArray(n); val sy = FloatArray(n)
            for (i in 0 until n) {
                val j = (i + 1) % n
                val dx = o[j * 2] - o[i * 2]; val dy = o[j * 2 + 1] - o[i * 2 + 1]
                val l = hypot(dx, dy)
                sx[i] = -dy / l; sy[i] = dx / l
                if (sx[i] * (o[i * 2] + o[j * 2]) + sy[i] * (o[i * 2 + 1] + o[j * 2 + 1]) < 0) { sx[i] = -sx[i]; sy[i] = -sy[i] }
            }
            fun vertex(x: Float, y: Float, z: Float, nx: Float, ny: Float, nz: Float, p: Int, k: Float, a: Float): Short {
                pos += x; pos += y; pos += z
                val l = sqrt(nx * nx + ny * ny + nz * nz)
                nrm += nx / l; nrm += ny / l; nrm += nz / l
                part += p.toByte(); side += within.toByte(); cut += k; around += a
                return (part.size - 1).toShort()
            }
            /** A band between two rings: the outline scaled by [ra] at depth [za] and by [rb] at [zb]; [out] and [front] make its normal. */
            fun band(ra: Float, za: Float, rb: Float, zb: Float, out: Float, front: Float, p: Int = 0) {
                for (i in 0 until n) {
                    val j = (i + 1) % n
                    fun nx(k: Int) = if (smooth) (sx[k] + sx[(k + n - 1) % n]) / 2 else sx[i]
                    fun ny(k: Int) = if (smooth) (sy[k] + sy[(k + n - 1) % n]) / 2 else sy[i]
                    fun put(k: Int, r: Float, z: Float, a: Float) = vertex(o[k * 2] * r, o[k * 2 + 1] * r, z, nx(k) * out, ny(k) * out, front, p, 1f, a)
                    val ai = i / n.toFloat(); val aj = (i + 1) / n.toFloat()
                    val a = put(i, ra, za, ai); val b = put(j, ra, za, aj); val d = put(j, rb, zb, aj); val e = put(i, rb, zb, ai)
                    tri += a; tri += b; tri += d; tri += a; tri += d; tri += e
                }
            }
            /** The sunk field, slightly domed, with fine rays cut from the middle outwards. */
            fun field(z: Float, front: Float, p: Int) {
                val fine = 4
                for (i in 0 until n) {
                    val j = (i + 1) % n
                    val steps = if (n > 20) 1 else fine
                    for (s in 0 until steps) {
                        val f0 = s / steps.toFloat(); val f1 = (s + 1) / steps.toFloat()
                        fun x(f: Float) = (o[i * 2] + (o[j * 2] - o[i * 2]) * f) * INNER
                        fun y(f: Float) = (o[i * 2 + 1] + (o[j * 2 + 1] - o[i * 2 + 1]) * f) * INNER
                        val k = if ((i * steps + s) % 2 == 0) 1f else 0.86f
                        val a = (i + f0) / n; val b = (i + f1) / n
                        val m = vertex(0f, 0f, z * 1.12f, 0f, 0f, front, p, k, (a + b) / 2)
                        val q = vertex(x(f0), y(f0), z, x(f0) * 0.16f, y(f0) * 0.16f, front, p, k * 0.8f, a)
                        val r = vertex(x(f1), y(f1), z, x(f1) * 0.16f, y(f1) * 0.16f, front, p, k * 0.8f, b)
                        tri += m; tri += q; tri += r
                    }
                }
            }
            band(1f, -RIM * 0.6f, 1f, RIM * 0.6f, 1f, 0f)
            for (s in floatArrayOf(-1f, 1f)) {
                within = 0
                band(1f, s * RIM * 0.6f, 0.95f, s * RIM, 1f, s * 0.9f)
                within = s.toInt()
                field(s * FIELD, s, if (s < 0) 1 else 2)
                band(INNER + 0.035f, s * RIM, INNER, s * FIELD, -1f, s * 0.7f)
                band(0.95f, s * RIM, INNER + 0.035f, s * RIM, 0.12f, s)
            }
            return MedalMesh(pos.toFloatArray(), nrm.toFloatArray(), part.toByteArray(), side.toByteArray(), cut.toFloatArray(), around.toFloatArray(), tri.toShortArray())
        }
    }
}

/**
 * Draws medals. The metal shows a painted room in every facet – what it mirrors depends on where
 * the facet points and from where it is seen –, first as the colour of the metal, then as
 * light on top of it. One pen serves every medal of the screen (drawing copies what it is given).
 */
class MedalPen {
    private var room = 0
    private var xy = FloatArray(0)
    private var uv = FloatArray(0)
    private var uvLight = FloatArray(0)
    private var base = IntArray(0)
    private var gloss = IntArray(0)
    private var idx = ShortArray(0)
    private val body = Paint(Paint.FILTER_BITMAP_FLAG).apply { shader = BitmapShader(mirror(false), Shader.TileMode.CLAMP, Shader.TileMode.CLAMP) }
    private val light = Paint(Paint.FILTER_BITMAP_FLAG).apply {
        shader = BitmapShader(mirror(true), Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
        xfermode = PorterDuffXfermode(PorterDuff.Mode.ADD)
    }
    private val from = floatArrayOf(-0.5f, -0.5f, 0.5f, -0.5f, 0.5f, 0.5f, -0.5f, 0.5f)
    private val to = FloatArray(8)

    /** Maps the unit square (−½…½, y down) onto the field of the medal; for the emblem and the writing. */
    val plane = Matrix()
    /** Does the front (or the back) show? */
    var front = true
        private set
    /** How many triangles were drawn last (for tests). */
    var drawn = 0
        private set

    private fun reserve(n: Int, tris: Int) {
        if (n > room) { room = n; xy = FloatArray(n * 2); uv = FloatArray(n * 2); uvLight = FloatArray(n * 2); base = IntArray(n); gloss = IntArray(n) }
        if (idx.size < tris) idx = ShortArray(tris)
    }

    /**
     * [r] is the radius on the screen, [yaw] and [pitch] the turn in radians. [rim] is the colour
     * of the metal, or with [spectrum] many colours that run around by [flow].
     */
    fun draw(
        canvas: Canvas, m: MedalMesh, x: Float, y: Float, r: Float, yaw: Float, pitch: Float,
        rim: Int, enamel: Int, spectrum: IntArray? = null, flow: Float = 0f, alpha: Float = 1f, shine: Float = 1f,
    ) {
        reserve(m.size, m.tri.size)
        val cy = cos(yaw); val sy = sin(yaw); val cp = cos(pitch); val sp = sin(pitch)
        val a = (alpha.coerceIn(0f, 1f) * 255f).toInt() shl 24
        val back = darker(rim, 0.82f)
        // The eye, seen from the medal: beyond which of its two faces does it lie? The other one is not worked out at all.
        val eye = EYE * cy * cp
        val shown = if (eye > MedalMesh.RIM) -1 else if (eye < -MedalMesh.RIM) 1 else 0
        for (i in 0 until m.size) {
            if (m.side[i].toInt().let { it != 0 && it != shown }) continue
            val px = m.pos[i * 3]; val py = m.pos[i * 3 + 1]; val pz = m.pos[i * 3 + 2]
            val x1 = px * cy + pz * sy; val z1 = -px * sy + pz * cy
            val y2 = py * cp - z1 * sp; val z2 = py * sp + z1 * cp
            val k = EYE / (EYE + z2)
            xy[i * 2] = x + x1 * k * r; xy[i * 2 + 1] = y - y2 * k * r
            // The facet's direction, and the direction from it to the eye.
            val nx0 = m.nrm[i * 3]; val ny0 = m.nrm[i * 3 + 1]; val nz0 = m.nrm[i * 3 + 2]
            val nx = nx0 * cy + nz0 * sy; val nz1 = -nx0 * sy + nz0 * cy
            val ny = ny0 * cp - nz1 * sp; val nz = ny0 * sp + nz1 * cp
            var vx = -x1; var vy = -y2; var vz = -EYE - z2
            val vl = sqrt(vx * vx + vy * vy + vz * vz); vx /= vl; vy /= vl; vz /= vl
            val d = 2 * (nx * vx + ny * vy + nz * vz)
            val rx = d * nx - vx; val ry = d * ny - vy; val rz = d * nz - vz
            // The mirror ball: straight at the viewer is its middle, away from them its rim.
            val q = 2.04f * sqrt(max(1e-4f, rx * rx + ry * ry + (1f - rz) * (1f - rz)))
            val u = (0.5f + rx / q) * MIRROR; val v = (0.5f - ry / q) * MIRROR
            uv[i * 2] = u; uv[i * 2 + 1] = v
            uvLight[i * 2] = u; uvLight[i * 2 + 1] = v
            val kind = m.part[i].toInt()
            val c = when {
                kind == 1 -> enamel
                kind == 2 -> back
                spectrum != null -> pick(spectrum, m.around[i] + flow)
                else -> rim
            }
            base[i] = a or darker(c, m.cut[i])
            val g = (alpha * shine * (if (kind == 1) 0.55f else 1f)).coerceIn(0f, 1f)
            // Light on coloured metal takes a little of its colour.
            gloss[i] = (255 shl 24) or darker(lighter(c, 0.62f), g)
        }
        var n = 0
        for (t in 0 until m.tri.size / 3) {
            val i = m.tri[t * 3].toInt(); val j = m.tri[t * 3 + 1].toInt(); val k = m.tri[t * 3 + 2].toInt()
            if (m.side[i].toInt().let { it != 0 && it != shown }) continue
            val s = (xy[j * 2] - xy[i * 2]) * (xy[k * 2 + 1] - xy[i * 2 + 1]) - (xy[j * 2 + 1] - xy[i * 2 + 1]) * (xy[k * 2] - xy[i * 2])
            // Which way round a face is wound differs from part to part; its own direction tells.
            val nz0 = m.nrm[i * 3 + 2] + m.nrm[j * 3 + 2] + m.nrm[k * 3 + 2]
            if (abs(s) < 0.01f || !facing(m, i, nz0, cy, sy, cp, sp)) continue
            idx[n++] = m.tri[t * 3]; idx[n++] = m.tri[t * 3 + 1]; idx[n++] = m.tri[t * 3 + 2]
        }
        drawn = n / 3
        if (n > 0) {
            canvas.drawVertices(Canvas.VertexMode.TRIANGLES, m.size * 2, xy, 0, uv, 0, base, 0, idx, 0, n, body)
            canvas.drawVertices(Canvas.VertexMode.TRIANGLES, m.size * 2, xy, 0, uvLight, 0, gloss, 0, idx, 0, n, light)
        }
        // The plane of the side that shows.
        front = cy * cp >= 0f
        val z = if (front) -MedalMesh.FIELD * 1.14f else MedalMesh.FIELD * 1.14f
        val turn = if (front) 1f else -1f
        for (i in 0..3) {
            val px = from[i * 2] * turn; val py = -from[i * 2 + 1]
            val x1 = px * cy + z * sy; val z1 = -px * sy + z * cy
            val y2 = py * cp - z1 * sp; val z2 = py * sp + z1 * cp
            val k = EYE / (EYE + z2)
            to[i * 2] = x + x1 * k * r; to[i * 2 + 1] = y - y2 * k * r
        }
        plane.setPolyToPoly(from, 0, to, 0, 4)
    }

    /** Does the face at vertex [i] look at the viewer? */
    private fun facing(m: MedalMesh, i: Int, nzSum: Float, cy: Float, sy: Float, cp: Float, sp: Float): Boolean {
        val px = m.pos[i * 3]; val py = m.pos[i * 3 + 1]; val pz = m.pos[i * 3 + 2]
        // Flat enough parts are judged by the side of the medal they belong to.
        val nx0 = m.nrm[i * 3]; val ny0 = m.nrm[i * 3 + 1]; val nz0 = if (abs(nzSum) > 2.4f) nzSum / 3 else m.nrm[i * 3 + 2]
        val nx = nx0 * cy + nz0 * sy; val nz1 = -nx0 * sy + nz0 * cy
        val ny = ny0 * cp - nz1 * sp; val nz = ny0 * sp + nz1 * cp
        val x1 = px * cy + pz * sy; val z1 = -px * sy + pz * cy
        val y2 = py * cp - z1 * sp; val z2 = py * sp + z1 * cp
        return nx * -x1 + ny * -y2 + nz * (-EYE - z2) > 0f
    }

    companion object {
        /** How far away the medal is held, in its own radii. */
        const val EYE = 5f
        private const val MIRROR = 128f

        internal fun darker(c: Int, f: Float): Int {
            fun k(s: Int) = (((c shr s) and 0xFF) * f).toInt().coerceIn(0, 255)
            return (k(16) shl 16) or (k(8) shl 8) or k(0)
        }

        internal fun lighter(c: Int, f: Float): Int {
            fun k(s: Int) = ((c shr s) and 0xFF).let { (it + (255 - it) * f).toInt() }
            return (k(16) shl 16) or (k(8) shl 8) or k(0)
        }

        internal fun pick(s: IntArray, at: Float): Int {
            val f = ((at % 1f) + 1f) % 1f * s.size
            val i = f.toInt() % s.size
            return AtlasPainter.blend(s[i], s[(i + 1) % s.size], f - f.toInt()) and 0xFFFFFF
        }

        /** The room the metal mirrors, painted on a ball: windows above, a warm floor, a dark horizon. [only] its lights. */
        private fun mirror(only: Boolean): Bitmap {
            val n = MIRROR.toInt()
            val px = IntArray(n * n) { i ->
                val u = ((i % n) + 0.5f) / n * 2 - 1; val v = ((i / n) + 0.5f) / n * 2 - 1
                fun spot(x: Float, y: Float, w: Float, h: Float) = exp(-((u - x) * (u - x) / (w * w) + (v - y) * (v - y) / (h * h)))
                val window = spot(-0.36f, -0.42f, 0.2f, 0.16f) + 0.7f * spot(0.4f, -0.5f, 0.1f, 0.2f)
                val streak = 0.55f * exp(-((u * 0.5f + v + 0.02f) * (u * 0.5f + v + 0.02f)) / 0.004f)
                if (only) {
                    AtlasPainter.grey(0.95f * window + 0.5f * streak + 0.25f * spot(0.1f, 0.72f, 0.4f, 0.08f))
                } else {
                    val sky = 0.92f - 0.34f * (v + 1f) / 2f
                    val dark = 0.42f * exp(-((v - 0.16f) * (v - 0.16f)) / 0.03f)
                    AtlasPainter.grey(sky - dark + 0.2f * window + 0.12f * spot(0f, 0.7f, 0.6f, 0.2f))
                }
            }
            return Bitmap.createBitmap(px, n, n, Bitmap.Config.ARGB_8888)
        }

        private var shared: MedalPen? = null
        /** The pen of the drawing thread. */
        fun get(): MedalPen = shared ?: MedalPen().also { shared = it }
    }
}

/** How far a medal has been turned by hand; let go, it swings on and comes to rest with a face to the viewer. */
@Stable
class MedalTurn {
    val yaw = mutableFloatStateOf(0f)
    private var job: Job? = null

    fun by(radians: Float) { job?.cancel(); yaw.floatValue += radians }

    /** Swings on with [speed] (radians a second) and settles at the nearest face in that direction. */
    suspend fun release(speed: Float) {
        val goal = restAfter(yaw.floatValue, speed)
        var v = speed.coerceIn(-26f, 26f)
        var last = 0L
        while (abs(goal - yaw.floatValue) > 0.002f || abs(v) > 0.02f) {
            withFrameNanos { now ->
                val dt = if (last == 0L) 0.016f else min(0.05f, (now - last) / 1e9f)
                last = now
                // A soft spring towards the resting face, damped so that it swings through once at most.
                v += ((goal - yaw.floatValue) * 26f - v * 7.6f) * dt
                yaw.floatValue += v * dt
            }
        }
        yaw.floatValue = ((goal / TAU_F) - kotlin.math.floor(goal / TAU_F)) * TAU_F
    }

    /** Half a turn, to the other face. */
    fun flip(scope: kotlinx.coroutines.CoroutineScope) = start(scope, (PI / 0.28).toFloat())

    internal fun start(scope: kotlinx.coroutines.CoroutineScope, speed: Float) { job?.cancel(); job = scope.launch { release(speed) } }

    companion object {
        /** The face (a whole number of half turns) at which a medal comes to rest. */
        fun restAfter(yaw: Float, speed: Float): Float {
            val half = PI.toFloat()
            return ((yaw + speed.coerceIn(-26f, 26f) * 0.28f) / half).roundToInt() * half
        }
    }
}

@Composable
fun rememberMedalTurn(): MedalTurn = remember { MedalTurn() }

/** Turns what [turn] belongs to with the finger, sideways. */
@Composable
fun Modifier.turnedBy(turn: MedalTurn): Modifier {
    val scope = rememberCoroutineScope()
    val perPixel = 0.011f / LocalDensity.current.density
    return draggable(
        rememberDraggableState { turn.by(-it * perPixel) }, Orientation.Horizontal,
        onDragStopped = { turn.start(scope, -it * perPixel) },
    )
}
