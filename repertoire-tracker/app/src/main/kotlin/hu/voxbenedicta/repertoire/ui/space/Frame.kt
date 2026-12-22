package hu.voxbenedicta.repertoire.ui.space

import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.Shader
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan

/** Where the viewer stands and looks: +z is into the picture, +y up. Angles in radians. */
class Camera3(
    var x: Float = 0f, var y: Float = 1.7f, var z: Float = 0f,
    var yaw: Float = 0f, var pitch: Float = 0f, var roll: Float = 0f,
    /** The upright field of view. */
    var fov: Float = 1.15f,
) {
    fun set(o: Camera3): Camera3 { x = o.x; y = o.y; z = o.z; yaw = o.yaw; pitch = o.pitch; roll = o.roll; fov = o.fov; return this }

    fun mix(a: Camera3, b: Camera3, f: Float): Camera3 {
        x = a.x + (b.x - a.x) * f; y = a.y + (b.y - a.y) * f; z = a.z + (b.z - a.z) * f
        yaw = a.yaw + (b.yaw - a.yaw) * f; pitch = a.pitch + (b.pitch - a.pitch) * f; roll = a.roll + (b.roll - a.roll) * f
        fov = a.fov + (b.fov - a.fov) * f
        return this
    }
}

/** A lamp. [group] 0 burns steadily, 1–3 flicker each in their own way. */
class Lamp(val x: Float, val y: Float, val z: Float, val rgb: Int, val power: Float, val reach: Float, val group: Int = 0)

/** All the light of a scene. */
class LightRig(
    /** Light from above and from below, everywhere. */
    val skyRgb: Int, val groundRgb: Int, val ambient: Float,
    /** The sun, the moon, or none: the direction the light comes from. */
    val sunX: Float, val sunY: Float, val sunZ: Float, val sunRgb: Int, val sun: Float,
    val lamps: List<Lamp>,
) {
    private val sl = sqrt(sunX * sunX + sunY * sunY + sunZ * sunZ).coerceAtLeast(1e-5f)

    /** Writes the light that arrives at a point with this normal: [out] 0–2 steady, 3–5 flickering, 6 its group. */
    fun at(px: Float, py: Float, pz: Float, nx: Float, ny: Float, nz: Float, out: FloatArray) {
        val h = 0.5f + 0.5f * ny
        var r = ambient * mix(groundRgb shr 16, skyRgb shr 16, h)
        var g = ambient * mix(groundRgb shr 8, skyRgb shr 8, h)
        var b = ambient * mix(groundRgb, skyRgb, h)
        val s = max(0f, (nx * sunX + ny * sunY + nz * sunZ) / sl) * sun
        r += s * ch(sunRgb shr 16); g += s * ch(sunRgb shr 8); b += s * ch(sunRgb)
        var fr = 0f; var fg = 0f; var fb = 0f
        var best = 0f; var grp = 0
        for (l in lamps) {
            val dx = l.x - px; val dy = l.y - py; val dz = l.z - pz
            val d2 = dx * dx + dy * dy + dz * dz
            val q = d2 / (l.reach * l.reach)
            if (q > 1f) continue
            val d = sqrt(d2).coerceAtLeast(0.05f)
            // Light wraps a little around the edges, as in a room full of dust.
            val face = max(0f, ((nx * dx + ny * dy + nz * dz) / d + 0.35f) / 1.35f)
            val a = l.power * face * (1f - q) * (1f - q)
            if (a <= 0f) continue
            if (l.group == 0) {
                r += a * ch(l.rgb shr 16); g += a * ch(l.rgb shr 8); b += a * ch(l.rgb)
            } else {
                fr += a * ch(l.rgb shr 16); fg += a * ch(l.rgb shr 8); fb += a * ch(l.rgb)
                if (a > best) { best = a; grp = l.group }
            }
        }
        out[0] = r; out[1] = g; out[2] = b; out[3] = fr; out[4] = fg; out[5] = fb; out[6] = grp.toFloat()
    }

    /** Lights a body that never moves, once and for all. */
    fun bake(m: Mesh): Mesh {
        val lit = IntArray(m.size)
        val flick = IntArray(m.size)
        val group = ByteArray(m.size)
        val o = FloatArray(7)
        for (i in 0 until m.size) {
            at(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2], m.nrm[i * 3], m.nrm[i * 3 + 1], m.nrm[i * 3 + 2], o)
            val c = m.rgb[i]
            val e = m.glow[i]
            lit[i] = expose(ch(c shr 16) * (o[0] * (1 - e) + e), ch(c shr 8) * (o[1] * (1 - e) + e), ch(c) * (o[2] * (1 - e) + e))
            val k = 1 - e
            flick[i] = pack(ch(c shr 16) * o[3] * k, ch(c shr 8) * o[4] * k, ch(c) * o[5] * k)
            group[i] = o[6].toInt().toByte()
        }
        m.lit = lit
        if (flick.any { it != 0 }) { m.flick = flick; m.group = group }
        return m
    }

    companion object {
        internal fun ch(v: Int): Float = (v and 0xFF) / 255f
        private fun mix(a: Int, b: Int, f: Float) = ch(a) * (1 - f) + ch(b) * f

        /** Bright light rolls off instead of clipping. */
        internal fun tone(v: Float) = if (v < 0.7f) v else 0.7f + (1f - 0.7f) * (1f - 1f / (1f + (v - 0.7f) / 0.3f))
        /** The same for a colour: its hue stays, and only very strong light bleaches it. */
        internal fun expose(r: Float, g: Float, b: Float): Int {
            val m = max(r, max(g, b))
            if (m <= 0.7f) return pack(r, g, b)
            val t = tone(m)
            val k = t / m
            val white = ((m - 1f) * 0.3f).coerceIn(0f, 0.45f)
            fun c(v: Float) = v * k + (t - v * k) * white
            return pack(c(r), c(g), c(b))
        }

        internal fun pack(r: Float, g: Float, b: Float): Int =
            ((min(1f, r) * 255f).toInt() shl 16) or ((min(1f, g) * 255f).toInt() shl 8) or (min(1f, b) * 255f).toInt()
    }
}

/**
 * One frame of a 3D scene. Bodies are turned into the view, coloured by distance and
 * sorted from far to near, then handed to the graphics chip in a single call; lights are a
 * second call that adds to the picture. All memory is taken once and used again.
 */
class Frame3(maxVertices: Int = 24_000, maxTriangles: Int = 20_000, maxSprites: Int = 1_100) {
    private val room = maxVertices + 3 * CLIP_ROOM
    private val vx = FloatArray(room)
    private val vy = FloatArray(room)
    private val vz = FloatArray(room)
    private val xy = FloatArray(room * 2)
    private val uv = FloatArray(room * 2)
    private val argb = IntArray(room)
    private var nv = 0
    private val limit = maxVertices

    private val ti = IntArray((maxTriangles + 2 * CLIP_ROOM) * 3)
    private val key = IntArray(maxTriangles + 2 * CLIP_ROOM)
    private var nt = 0
    private val triLimit = maxTriangles
    private val count = IntArray(BUCKETS + 1)
    private val order = ShortArray(ti.size)

    private val gxy = FloatArray(maxSprites * 8)
    private val guv = FloatArray(maxSprites * 8)
    private val gcol = IntArray(maxSprites * 4)
    private val gidx = ShortArray(maxSprites * 6)
    private var ng = 0
    private val spriteLimit = maxSprites

    private var ex = 0f; private var ey = 0f; private var ez = 0f
    private var cy = 1f; private var sy = 0f; private var cp = 1f; private var sp = 0f; private var cr = 1f; private var sr = 0f
    private var foc = 1f
    private var ox = 0f; private var oy = 0f; private var w = 0f; private var h = 0f

    /** Distance haze: starts at [fogNear], full (up to [fogMax]) at [fogFar], coloured like the sky at that height of the screen. */
    var fogNear = 4f; var fogFar = 40f; var fogMax = 0.94f
    var fogTop = 0; var fogBottom = 0
    /** Overall opacity of the scene. */
    var alpha = 1f
    /** Brightness of the flickering light groups. */
    val flame = floatArrayOf(1f, 1f, 1f, 1f)
    /** Wind now: metres of movement per unit of a vertex's sway. */
    var windX = 0f; var windT = 0f

    private val body = Paint(Paint.FILTER_BITMAP_FLAG)
    private val light = Paint(Paint.FILTER_BITMAP_FLAG).apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.ADD) }
    private var atlas: Bitmap? = null

    init {
        for (i in 0 until maxSprites) {
            val q = i * 4
            val k = i * 6
            gidx[k] = q.toShort(); gidx[k + 1] = (q + 1).toShort(); gidx[k + 2] = (q + 2).toShort()
            gidx[k + 3] = q.toShort(); gidx[k + 4] = (q + 2).toShort(); gidx[k + 5] = (q + 3).toShort()
        }
    }

    val drawnTriangles get() = nt
    val drawnVertices get() = nv
    val drawnSprites get() = ng

    fun begin(cam: Camera3, width: Float, height: Float) {
        nv = 0; nt = 0; ng = 0
        ex = cam.x; ey = cam.y; ez = cam.z
        cy = cos(cam.yaw); sy = sin(cam.yaw); cp = cos(cam.pitch); sp = sin(cam.pitch); cr = cos(cam.roll); sr = sin(cam.roll)
        w = width; h = height
        foc = 0.5f * height / tan(cam.fov / 2)
        ox = width / 2; oy = height / 2
    }

    /** The viewer's place along the hall, and how much they look along it (1 ahead, −1 back). */
    val eyeZ: Float get() = ez
    val lookZ: Float get() = cy * cp

    /** Turns the world half way round the upright line at (0, [seam]): its bodies then stand on the other side. */
    fun turnAround(seam: Float) { ex = -ex; ez = 2 * seam - ez; cy = -cy; sy = -sy }

    // The last projected point.
    var px = 0f; private set
    var py = 0f; private set
    var pz = 0f; private set

    /** Projects a point into [px], [py] (screen) and [pz] (distance). False when it is behind the viewer. */
    fun project(x: Float, y: Float, z: Float): Boolean {
        val dx = x - ex; val dy = y - ey; val dz = z - ez
        val x1 = dx * cy - dz * sy
        val z1 = dx * sy + dz * cy
        val y2 = dy * cp - z1 * sp
        pz = dy * sp + z1 * cp
        if (pz < NEAR) return false
        val x3 = x1 * cr - y2 * sr
        val y3 = x1 * sr + y2 * cr
        val k = foc / pz
        px = ox + x3 * k
        py = oy - y3 * k
        return true
    }

    /** Pixels per metre at the last projected point. */
    val perMetre: Float get() = foc / pz

    private fun haze(z: Float): Float = ((z - fogNear) / (fogFar - fogNear)).coerceIn(0f, 1f).let { it * (2f - it) } * fogMax

    private fun color(base: Int, flick: Int, amp: Float, a: Float, z: Float, sy: Float): Int {
        var r = (base shr 16) and 0xFF; var g = (base shr 8) and 0xFF; var b = base and 0xFF
        if (flick != 0) {
            r = min(255, r + (((flick shr 16) and 0xFF) * amp).toInt())
            g = min(255, g + (((flick shr 8) and 0xFF) * amp).toInt())
            b = min(255, b + ((flick and 0xFF) * amp).toInt())
        }
        val f = haze(z)
        if (f > 0f) {
            val v = (sy / h).coerceIn(0f, 1f)
            r = (r + (fogCh(16, v) - r) * f).toInt()
            g = (g + (fogCh(8, v) - g) * f).toInt()
            b = (b + (fogCh(0, v) - b) * f).toInt()
        }
        return ((a * 255f).toInt() shl 24) or (r shl 16) or (g shl 8) or b
    }

    private fun fogCh(s: Int, v: Float): Float {
        val a = (fogTop shr s) and 0xFF
        val b = (fogBottom shr s) and 0xFF
        return a + (b - a) * v
    }

    /** Can a ball around this point be seen at all? */
    private fun visible(x: Float, y: Float, z: Float, r: Float): Boolean {
        val dx = x - ex; val dy = y - ey; val dz = z - ez
        val x1 = dx * cy - dz * sy
        val z1 = dx * sy + dz * cy
        val y2 = dy * cp - z1 * sp
        val z2 = dy * sp + z1 * cp
        if (z2 < -r) return false
        val x3 = x1 * cr - y2 * sr
        val y3 = x1 * sr + y2 * cr
        val hw = w / 2; val hh = h / 2
        if ((kotlin.math.abs(x3) * foc - z2 * hw) > r * sqrt(foc * foc + hw * hw)) return false
        return (kotlin.math.abs(y3) * foc - z2 * hh) <= r * sqrt(foc * foc + hh * hh)
    }

    /** Adds a body that stands where it was built, under its baked light. */
    fun still(m: Mesh, opacity: Float = 1f) {
        if (!visible(m.cx, m.cy, m.cz, m.radius)) return
        if (nv + m.size > limit || nt + m.triangles > triLimit) return
        val first = nv
        val p = m.pos
        val sway = m.sway
        val fl = m.flick
        val gr = m.group
        val a = alpha * opacity
        for (i in 0 until m.size) {
            var x = p[i * 3]
            val y = p[i * 3 + 1]
            var z = p[i * 3 + 2]
            if (sway != null && sway[i] > 0f && windX != 0f) {
                x += sway[i] * windX * sin(windT + x * 0.7f + z * 0.5f)
                z += sway[i] * windX * 0.6f * sin(windT * 0.8f + z * 0.9f)
            }
            vertexOut(x, y, z, m.uv[i * 2], m.uv[i * 2 + 1], m.lit[i], if (fl != null) fl[i] else 0, if (gr != null) flame[gr[i].toInt()] else 1f, a)
        }
        triangles(m, first)
    }

    private val near = FloatArray(7)

    /** Adds a body that moves: placed by [pose], lit by [rig] as it is now. */
    fun moving(m: Mesh, pose: Pose, rig: LightRig, opacity: Float = 1f, tint: Int = 0xFFFFFF, glow: Float = 0f, bias: Float = 0f) {
        if (!visible(pose.x(m.cx, m.cy, m.cz), pose.y(m.cx, m.cy, m.cz), pose.z(m.cx, m.cy, m.cz), m.radius * sizeOf(pose))) return
        if (nv + m.size > limit || nt + m.triangles > triLimit) return
        val first = nv
        val p = m.pos
        val q = pose.m
        val inv = 1f / sqrt(q[0] * q[0] + q[4] * q[4] + q[8] * q[8]).coerceAtLeast(1e-5f)
        val a = alpha * opacity
        val tr = LightRig.ch(tint shr 16); val tg = LightRig.ch(tint shr 8); val tb = LightRig.ch(tint)
        for (i in 0 until m.size) {
            val x = p[i * 3]; val y = p[i * 3 + 1]; val z = p[i * 3 + 2]
            val nx = m.nrm[i * 3]; val ny = m.nrm[i * 3 + 1]; val nz = m.nrm[i * 3 + 2]
            val wx = pose.x(x, y, z); val wy = pose.y(x, y, z); val wz = pose.z(x, y, z)
            rig.at(wx, wy, wz, (q[0] * nx + q[1] * ny + q[2] * nz) * inv, (q[4] * nx + q[5] * ny + q[6] * nz) * inv, (q[8] * nx + q[9] * ny + q[10] * nz) * inv, near)
            val amp = flame[near[6].toInt()]
            val e = max(glow, m.glow[i])
            val c = m.rgb[i]
            val col = LightRig.expose(
                LightRig.ch(c shr 16) * tr * ((near[0] + near[3] * amp) * (1 - e) + e),
                LightRig.ch(c shr 8) * tg * ((near[1] + near[4] * amp) * (1 - e) + e),
                LightRig.ch(c) * tb * ((near[2] + near[5] * amp) * (1 - e) + e),
            )
            vertexOut(wx, wy, wz, m.uv[i * 2], m.uv[i * 2 + 1], col, 0, 1f, a)
        }
        triangles(m, first, bias)
    }

    /** 0 right before the viewer's eyes, 1 from [far] on: small flying things fade instead of filling the screen. */
    fun clear(x: Float, y: Float, z: Float, near: Float = 0.7f, far: Float = 2f): Float {
        val dx = x - ex; val dy = y - ey; val dz = z - ez
        return ((sqrt(dx * dx + dy * dy + dz * dz) - near) / (far - near)).coerceIn(0f, 1f)
    }

    private fun sizeOf(p: Pose): Float {
        var best = 0f
        for (c in 0..2) best = max(best, p.m[c] * p.m[c] + p.m[4 + c] * p.m[4 + c] + p.m[8 + c] * p.m[8 + c])
        return sqrt(best)
    }

    private fun vertexOut(x: Float, y: Float, z: Float, u: Float, v: Float, base: Int, flick: Int, amp: Float, a: Float) {
        val dx = x - ex; val dy = y - ey; val dz = z - ez
        val x1 = dx * cy - dz * sy
        val z1 = dx * sy + dz * cy
        val y2 = dy * cp - z1 * sp
        val z2 = dy * sp + z1 * cp
        val x3 = x1 * cr - y2 * sr
        val y3 = x1 * sr + y2 * cr
        val i = nv++
        vx[i] = x3; vy[i] = y3; vz[i] = z2
        uv[i * 2] = u; uv[i * 2 + 1] = v
        if (z2 >= NEAR) {
            val k = foc / z2
            xy[i * 2] = ox + x3 * k
            xy[i * 2 + 1] = oy - y3 * k
        } else {
            // Never drawn itself; a wild number here would make the whole call vanish.
            xy[i * 2] = 0f
            xy[i * 2 + 1] = 0f
        }
        argb[i] = color(base, flick, amp, a, z2, xy[i * 2 + 1])
    }

    private fun triangles(m: Mesh, first: Int, extra: Float = 0f) {
        val t = m.tri
        for (k in 0 until m.triangles) {
            val a = first + t[k * 3]
            val b = first + t[k * 3 + 1]
            val c = first + t[k * 3 + 2]
            val behind = (if (vz[a] < NEAR) 1 else 0) + (if (vz[b] < NEAR) 1 else 0) + (if (vz[c] < NEAR) 1 else 0)
            if (behind == 3) continue
            if (behind == 0) triangle(a, b, c, m.twoSided[k], m.bias[k] + extra) else clip(a, b, c, m.twoSided[k], m.bias[k] + extra)
        }
    }

    private fun triangle(a: Int, b: Int, c: Int, two: Boolean, bias: Float) {
        val ax = xy[a * 2]; val ay = xy[a * 2 + 1]
        val bx = xy[b * 2]; val by = xy[b * 2 + 1]
        val cx = xy[c * 2]; val cyy = xy[c * 2 + 1]
        if (!two && (bx - ax) * (cyy - ay) - (by - ay) * (cx - ax) <= 0f) return
        if (min(ax, min(bx, cx)) > w || max(ax, max(bx, cx)) < 0f || min(ay, min(by, cyy)) > h || max(ay, max(by, cyy)) < 0f) return
        if (nt >= key.size) return
        ti[nt * 3] = a; ti[nt * 3 + 1] = b; ti[nt * 3 + 2] = c
        val z = (vz[a] + vz[b] + vz[c]) / 3f + bias
        key[nt] = ((z * PER_METRE).toInt()).coerceIn(0, BUCKETS - 1)
        nt++
    }

    private val poly = IntArray(4)

    /** Cuts a triangle at the plane just in front of the eye. */
    private fun clip(a: Int, b: Int, c: Int, two: Boolean, bias: Float) {
        if (nv + 2 > room) return
        poly[0] = a; poly[1] = b; poly[2] = c
        var n = 0
        val out = IntArray(4)
        for (i in 0..2) {
            val p = poly[i]
            val q = poly[(i + 1) % 3]
            val pin = vz[p] >= NEAR
            val qin = vz[q] >= NEAR
            if (pin) out[n++] = p
            if (pin != qin) out[n++] = between(p, q, (NEAR - vz[p]) / (vz[q] - vz[p]))
        }
        for (i in 1 until n - 1) triangle(out[0], out[i], out[i + 1], two, bias)
    }

    private fun between(p: Int, q: Int, f: Float): Int {
        val i = nv++
        vx[i] = vx[p] + (vx[q] - vx[p]) * f
        vy[i] = vy[p] + (vy[q] - vy[p]) * f
        vz[i] = NEAR
        uv[i * 2] = uv[p * 2] + (uv[q * 2] - uv[p * 2]) * f
        uv[i * 2 + 1] = uv[p * 2 + 1] + (uv[q * 2 + 1] - uv[p * 2 + 1]) * f
        val k = foc / NEAR
        xy[i * 2] = ox + vx[i] * k
        xy[i * 2 + 1] = oy - vy[i] * k
        val s = argb[if (vz[p] >= vz[q]) p else q]
        argb[i] = s
        return i
    }

    // ───────────────────────── light: sprites, beams, ribbons ─────────────────────────

    private fun corner(x: Float, y: Float, u: Float, v: Float, c: Int, k: Int) {
        gxy[k * 2] = x; gxy[k * 2 + 1] = y; guv[k * 2] = u; guv[k * 2 + 1] = v; gcol[k] = c
    }

    private fun shine(rgb: Int, a: Float): Int = ((a.coerceIn(0f, 1f) * alpha * 255f).toInt() shl 24) or (rgb and 0xFFFFFF)

    /** A light of [size] metres that always faces the viewer. [hazy]: it fades with distance. */
    fun glow(x: Float, y: Float, z: Float, size: Float, rgb: Int, a: Float, r: Region, turn: Float = 0f, stretch: Float = 1f, hazy: Boolean = true) {
        if (ng >= spriteLimit || a <= 0.003f || !project(x, y, z)) return
        val f = if (hazy) 1f - 0.85f * haze(pz) else 1f
        val s = size * perMetre
        if (px < -s || px > w + s || py < -s * stretch || py > h + s * stretch) return
        spot(px, py, s, rgb, a * f, r, turn, stretch)
    }

    /** The same on the screen, in pixels. */
    fun spot(x: Float, y: Float, s: Float, rgb: Int, a: Float, r: Region, turn: Float = 0f, stretch: Float = 1f) {
        if (ng >= spriteLimit) return
        val c = shine(rgb, a)
        val co = cos(turn) * s
        val si = sin(turn) * s
        val k = ng * 4
        corner(x - co + si * stretch, y - si - co * stretch, r.u0, r.v0, c, k)
        corner(x + co + si * stretch, y + si - co * stretch, r.u1, r.v0, c, k + 1)
        corner(x + co - si * stretch, y + si + co * stretch, r.u1, r.v1, c, k + 2)
        corner(x - co - si * stretch, y - si + co * stretch, r.u0, r.v1, c, k + 3)
        ng++
    }

    private val bx = FloatArray(4)
    private val by = FloatArray(4)

    /** A sheet of light between four points of the world, each with its own strength. */
    fun beam(p: FloatArray, rgb: Int, a0: Float, a1: Float, a2: Float, a3: Float, r: Region) {
        if (ng >= spriteLimit) return
        for (i in 0..3) {
            if (!project(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])) return
            bx[i] = px; by[i] = py
        }
        val k = ng * 4
        corner(bx[0], by[0], r.u0, r.v0, shine(rgb, a0), k)
        corner(bx[1], by[1], r.u1, r.v0, shine(rgb, a1), k + 1)
        corner(bx[2], by[2], r.u1, r.v1, shine(rgb, a2), k + 2)
        corner(bx[3], by[3], r.u0, r.v1, shine(rgb, a3), k + 3)
        ng++
    }

    private var lx = 0f; private var ly = 0f; private var lz = 0f; private var lw = 0f; private var la = 0; private var has = false

    /** A thread of light through the world: call [threadTo] for every point after this. */
    fun threadFrom() { has = false }

    fun threadTo(x: Float, y: Float, z: Float, width: Float, rgb: Int, a: Float, r: Region) {
        if (!project(x, y, z)) { has = false; return }
        val hw = max(0.6f, width * perMetre / 2)
        val c = shine(rgb, a * (1f - 0.85f * haze(pz)))
        if (has && ng < spriteLimit) {
            val dx = px - lx; val dy = py - ly
            val l = sqrt(dx * dx + dy * dy)
            if (l > 0.01f && (max(px, lx) > 0 && min(px, lx) < w && max(py, ly) > 0 && min(py, ly) < h)) {
                val nx = -dy / l; val ny = dx / l
                val k = ng * 4
                // The picture must not collapse to a line: a face without area on the texture is not drawn at all.
                corner(lx - nx * lw, ly - ny * lw, r.u0, r.v0, la, k)
                corner(px - nx * hw, py - ny * hw, r.u1, r.v0, c, k + 1)
                corner(px + nx * hw, py + ny * hw, r.u1, r.v1, c, k + 2)
                corner(lx + nx * lw, ly + ny * lw, r.u0, r.v1, la, k + 3)
                ng++
            }
        }
        lx = px; ly = py; lz = pz; lw = hw; la = c; has = true
    }

    /** Draws what was added: the bodies from far to near, then the light. */
    fun draw(canvas: Canvas, tex: Bitmap) {
        if (atlas !== tex) {
            atlas = tex
            body.shader = BitmapShader(tex, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
            light.shader = BitmapShader(tex, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
        }
        if (nt > 0) {
            sort()
            canvas.drawVertices(Canvas.VertexMode.TRIANGLES, nv * 2, xy, 0, uv, 0, argb, 0, order, 0, nt * 3, body)
        }
        if (ng > 0) canvas.drawVertices(Canvas.VertexMode.TRIANGLES, ng * 8, gxy, 0, guv, 0, gcol, 0, gidx, 0, ng * 6, light)
    }

    /** Far to near in one pass over the triangles (a counting sort; equal distances keep their order). */
    private fun sort() {
        count.fill(0)
        for (i in 0 until nt) count[BUCKETS - 1 - key[i] + 1]++
        for (i in 1..BUCKETS) count[i] += count[i - 1]
        for (i in 0 until nt) {
            val at = count[BUCKETS - 1 - key[i]]++
            order[at * 3] = ti[i * 3].toShort()
            order[at * 3 + 1] = ti[i * 3 + 1].toShort()
            order[at * 3 + 2] = ti[i * 3 + 2].toShort()
        }
    }

    /** For tests: the distances of the triangles in the order they are drawn. */
    internal fun drawnDistances(): FloatArray {
        sort()
        return FloatArray(nt) { i ->
            var z = 0f
            for (k in 0..2) z += vz[order[i * 3 + k].toInt() and 0xFFFF]
            z / 3f
        }
    }

    companion object {
        const val NEAR = 0.12f
        private const val CLIP_ROOM = 700
        private const val BUCKETS = 4096
        private const val PER_METRE = 40f
    }
}
