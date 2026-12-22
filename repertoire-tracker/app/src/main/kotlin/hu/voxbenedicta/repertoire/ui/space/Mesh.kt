package hu.voxbenedicta.repertoire.ui.space

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt

internal const val PI_F = PI.toFloat()
internal const val TAU_F = (2 * PI).toFloat()

/** A rectangle of the scene's texture atlas, in pixels. */
class Region(val u0: Float, val v0: Float, val u1: Float, val v1: Float) {
    fun u(f: Float) = u0 + (u1 - u0) * f
    fun v(f: Float) = v0 + (v1 - v0) * f

    /** The part of this region between the given fractions. */
    fun part(fu0: Float, fv0: Float, fu1: Float, fv1: Float) = Region(u(fu0), v(fv0), u(fu1), v(fv1))
}

/** Position, turn and size of a body in the world: a 3×4 affine matrix that is reused from frame to frame. */
class Pose {
    val m = FloatArray(12)

    init { reset() }

    fun reset(): Pose {
        m.fill(0f); m[0] = 1f; m[5] = 1f; m[10] = 1f
        return this
    }

    fun set(o: Pose): Pose { o.m.copyInto(m); return this }

    fun move(x: Float, y: Float, z: Float): Pose {
        for (r in 0..2) m[r * 4 + 3] += m[r * 4] * x + m[r * 4 + 1] * y + m[r * 4 + 2] * z
        return this
    }

    fun scale(x: Float, y: Float = x, z: Float = x): Pose {
        for (r in 0..2) { m[r * 4] *= x; m[r * 4 + 1] *= y; m[r * 4 + 2] *= z }
        return this
    }

    private fun mix(a: Int, b: Int, ang: Float) {
        val c = cos(ang)
        val s = sin(ang)
        for (r in 0..2) {
            val p = m[r * 4 + a]
            val q = m[r * 4 + b]
            m[r * 4 + a] = p * c + q * s
            m[r * 4 + b] = q * c - p * s
        }
    }

    fun turnX(a: Float): Pose { mix(1, 2, a); return this }
    fun turnY(a: Float): Pose { mix(2, 0, a); return this }
    fun turnZ(a: Float): Pose { mix(0, 1, a); return this }

    fun x(px: Float, py: Float, pz: Float) = m[0] * px + m[1] * py + m[2] * pz + m[3]
    fun y(px: Float, py: Float, pz: Float) = m[4] * px + m[5] * py + m[6] * pz + m[7]
    fun z(px: Float, py: Float, pz: Float) = m[8] * px + m[9] * py + m[10] * pz + m[11]
}

/**
 * A body of triangles. [rgb] is the colour of its surface, [glow] how much of that colour
 * shines by itself; [lit] and [flick] are filled by [LightRig.bake] for bodies that stand still.
 */
class Mesh(
    val pos: FloatArray,
    val nrm: FloatArray,
    val uv: FloatArray,
    val rgb: IntArray,
    val glow: FloatArray,
    /** How far the wind moves a vertex (null: nothing here moves). */
    val sway: FloatArray?,
    val tri: IntArray,
    /** Added to a triangle's distance when sorting; a floor lies behind what stands on it. */
    val bias: FloatArray,
    val twoSided: BooleanArray,
) {
    val size get() = rgb.size
    val triangles get() = tri.size / 3
    /** The surface under the scene's still light. */
    var lit: IntArray = rgb
    /** What the flickering lights add, and which of them (0–3) it belongs to. */
    var flick: IntArray? = null
    var group: ByteArray? = null

    /** The ball around the body: middle and radius. */
    val cx: Float; val cy: Float; val cz: Float; val radius: Float

    init {
        var x0 = Float.MAX_VALUE; var x1 = -Float.MAX_VALUE; var y0 = x0; var y1 = x1; var z0 = x0; var z1 = x1
        for (i in 0 until size) {
            val x = pos[i * 3]; val y = pos[i * 3 + 1]; val z = pos[i * 3 + 2]
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z
        }
        if (size == 0) { x0 = 0f; x1 = 0f; y0 = 0f; y1 = 0f; z0 = 0f; z1 = 0f }
        cx = (x0 + x1) / 2; cy = (y0 + y1) / 2; cz = (z0 + z1) / 2
        radius = sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0) + (z1 - z0) * (z1 - z0)) / 2 + 0.05f
    }
}

/** Builds a [Mesh] from solids. Everything is placed through [at], the current pose. */
class MeshBuilder {
    private var pos = FloatArray(3 * 512)
    private var nrm = FloatArray(3 * 512)
    private var uv = FloatArray(2 * 512)
    private var rgb = IntArray(512)
    private var glowA = FloatArray(512)
    private var swayA = FloatArray(512)
    private var n = 0
    private var tri = IntArray(3 * 512)
    private var biasA = FloatArray(512)
    private var two = BooleanArray(512)
    private var nt = 0
    private var anySway = false

    val at = Pose()
    private val stack = ArrayList<Pose>()

    /** Surface settings for what is added next. */
    var color = 0xFFFFFF
    var glow = 0f
    var bias = 0f
    var twoSided = false
    var tex: Region = Region(0f, 0f, 1f, 1f)
    /** Wind per metre above [swayFrom]. */
    var sway = 0f
    var swayFrom = 0f

    val vertices get() = n
    val triangles get() = nt

    inline fun put(block: MeshBuilder.() -> Unit) {
        push()
        block()
        pop()
    }

    fun push() { stack += Pose().set(at) }
    fun pop() { at.set(stack.removeAt(stack.size - 1)) }

    fun vertex(x: Float, y: Float, z: Float, nx: Float, ny: Float, nz: Float, u: Float, v: Float, c: Int = color): Int {
        if (n == rgb.size) {
            pos = pos.copyOf(n * 6); nrm = nrm.copyOf(n * 6); uv = uv.copyOf(n * 4)
            rgb = rgb.copyOf(n * 2); glowA = glowA.copyOf(n * 2); swayA = swayA.copyOf(n * 2)
        }
        val m = at.m
        pos[n * 3] = at.x(x, y, z)
        pos[n * 3 + 1] = at.y(x, y, z)
        pos[n * 3 + 2] = at.z(x, y, z)
        val ax = m[0] * nx + m[1] * ny + m[2] * nz
        val ay = m[4] * nx + m[5] * ny + m[6] * nz
        val az = m[8] * nx + m[9] * ny + m[10] * nz
        val l = sqrt(ax * ax + ay * ay + az * az).coerceAtLeast(1e-6f)
        nrm[n * 3] = ax / l
        nrm[n * 3 + 1] = ay / l
        nrm[n * 3 + 2] = az / l
        uv[n * 2] = u
        uv[n * 2 + 1] = v
        rgb[n] = c and 0xFFFFFF
        glowA[n] = glow
        swayA[n] = if (sway > 0f) sway * (pos[n * 3 + 1] - swayFrom).coerceAtLeast(0f) else 0f
        if (swayA[n] > 0f) anySway = true
        return n++
    }

    /** Adds a triangle, turned so that it faces along the normals of its corners. */
    fun triangle(a: Int, b: Int, c: Int) {
        if (nt == biasA.size) {
            tri = tri.copyOf(nt * 6); biasA = biasA.copyOf(nt * 2); two = two.copyOf(nt * 2)
        }
        fun p(i: Int, k: Int) = pos[i * 3 + k]
        val ux = p(b, 0) - p(a, 0); val uy = p(b, 1) - p(a, 1); val uz = p(b, 2) - p(a, 2)
        val vx = p(c, 0) - p(a, 0); val vy = p(c, 1) - p(a, 1); val vz = p(c, 2) - p(a, 2)
        val cx = uy * vz - uz * vy; val cy = uz * vx - ux * vz; val cz = ux * vy - uy * vx
        if (cx * cx + cy * cy + cz * cz < 1e-14f) return
        fun s(k: Int) = nrm[a * 3 + k] + nrm[b * 3 + k] + nrm[c * 3 + k]
        val along = cx * s(0) + cy * s(1) + cz * s(2) >= 0
        tri[nt * 3] = a
        tri[nt * 3 + 1] = if (along) b else c
        tri[nt * 3 + 2] = if (along) c else b
        biasA[nt] = bias
        two[nt] = twoSided
        nt++
    }

    /** A flat four-cornered face with [nu]×[nv] cells; with [tile] every cell shows the whole texture. */
    fun quad(
        ax: Float, ay: Float, az: Float, bx: Float, by: Float, bz: Float,
        cx: Float, cy: Float, cz: Float, dx: Float, dy: Float, dz: Float,
        nx: Float, ny: Float, nz: Float, nu: Int = 1, nv: Int = 1, tile: Boolean = false, r: Region = tex,
        shade: ((u: Float, v: Float) -> Int)? = null,
    ) {
        fun px(u: Float, v: Float) = (ax * (1 - u) + bx * u) * (1 - v) + (dx * (1 - u) + cx * u) * v
        fun py(u: Float, v: Float) = (ay * (1 - u) + by * u) * (1 - v) + (dy * (1 - u) + cy * u) * v
        fun pz(u: Float, v: Float) = (az * (1 - u) + bz * u) * (1 - v) + (dz * (1 - u) + cz * u) * v
        if (tile) {
            for (j in 0 until nv) for (i in 0 until nu) {
                val u0 = i / nu.toFloat(); val u1 = (i + 1f) / nu
                val v0 = j / nv.toFloat(); val v1 = (j + 1f) / nv
                fun w(u: Float, v: Float, fu: Float, fv: Float) = vertex(px(u, v), py(u, v), pz(u, v), nx, ny, nz, r.u(fu), r.v(fv), shade?.invoke(u, v) ?: color)
                val a = w(u0, v0, 0f, 1f); val b = w(u1, v0, 1f, 1f); val c = w(u1, v1, 1f, 0f); val d = w(u0, v1, 0f, 0f)
                triangle(a, b, c); triangle(a, c, d)
            }
            return
        }
        val first = n
        for (j in 0..nv) for (i in 0..nu) {
            val u = i / nu.toFloat()
            val v = j / nv.toFloat()
            vertex(px(u, v), py(u, v), pz(u, v), nx, ny, nz, r.u(u), r.v(1f - v), shade?.invoke(u, v) ?: color)
        }
        for (j in 0 until nv) for (i in 0 until nu) {
            val a = first + j * (nu + 1) + i
            triangle(a, a + 1, a + nu + 2); triangle(a, a + nu + 2, a + nu + 1)
        }
    }

    /** An upright rectangle facing the viewer (−z). */
    fun panel(x0: Float, y0: Float, x1: Float, y1: Float, z: Float = 0f, nu: Int = 1, nv: Int = 1, tile: Boolean = false, r: Region = tex) =
        quad(x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z, 0f, 0f, -1f, nu, nv, tile, r)

    /** A box; [faces] chooses the sides: l(eft) r(ight) b(ottom) t(op) f(ront, towards the viewer) k(back). */
    fun box(x0: Float, y0: Float, z0: Float, x1: Float, y1: Float, z1: Float, faces: String = "lrbtfk", nz: Int = 1, ny: Int = 1, r: Region = tex, nx: Int = 1) {
        if ('f' in faces) quad(x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, 0f, 0f, -1f, nx, ny, r = r)
        if ('k' in faces) quad(x1, y0, z1, x0, y0, z1, x0, y1, z1, x1, y1, z1, 0f, 0f, 1f, nx, ny, r = r)
        if ('l' in faces) quad(x0, y0, z1, x0, y0, z0, x0, y1, z0, x0, y1, z1, -1f, 0f, 0f, nz, ny, r = r)
        if ('r' in faces) quad(x1, y0, z0, x1, y0, z1, x1, y1, z1, x1, y1, z0, 1f, 0f, 0f, nz, ny, r = r)
        if ('t' in faces) quad(x0, y1, z0, x1, y1, z0, x1, y1, z1, x0, y1, z1, 0f, 1f, 0f, nx, nz, r = r)
        if ('b' in faces) quad(x0, y0, z1, x1, y0, z1, x1, y0, z0, x0, y0, z0, 0f, -1f, 0f, nx, nz, r = r)
    }

    /** A turned body around the y axis; [profile] is r0, y0, r1, y1 … from bottom to top. */
    fun lathe(profile: FloatArray, seg: Int, from: Float = 0f, to: Float = TAU_F, r: Region = tex, flat: Boolean = false, shade: ((v: Float) -> Int)? = null) {
        val rows = profile.size / 2
        val first = n
        for (j in 0 until rows) {
            val r0 = profile[maxOf(0, j - 1) * 2]; val y0 = profile[maxOf(0, j - 1) * 2 + 1]
            val r1 = profile[minOf(rows - 1, j + 1) * 2]; val y1 = profile[minOf(rows - 1, j + 1) * 2 + 1]
            val dr = r1 - r0
            val dy = y1 - y0
            val v = j / (rows - 1f)
            val c = shade?.invoke(v) ?: color
            for (i in 0..seg) {
                val a = from + (to - from) * i / seg
                val ca = cos(a)
                val sa = sin(a)
                vertex(profile[j * 2] * ca, profile[j * 2 + 1], profile[j * 2] * sa, dy * ca, -dr, dy * sa, r.u(i / seg.toFloat()), r.v(1f - v), c)
            }
        }
        for (j in 0 until rows - 1) for (i in 0 until seg) {
            val a = first + j * (seg + 1) + i
            if (flat) {
                // Own corners for every face: crisp edges on fluted or cut bodies.
                fun copy(k: Int, mx: Float, my: Float, mz: Float): Int = raw(k, mx, my, mz)
                var mx = 0f; var my = 0f; var mz = 0f
                for (k in intArrayOf(a, a + 1, a + seg + 1, a + seg + 2)) { mx += nrm[k * 3]; my += nrm[k * 3 + 1]; mz += nrm[k * 3 + 2] }
                val p = copy(a, mx, my, mz); val q = copy(a + 1, mx, my, mz); val s = copy(a + seg + 2, mx, my, mz); val t = copy(a + seg + 1, mx, my, mz)
                triangle(p, q, s); triangle(p, s, t)
            } else {
                triangle(a, a + 1, a + seg + 2); triangle(a, a + seg + 2, a + seg + 1)
            }
        }
    }

    /** Repeats vertex [k] with another normal (world space, no further placing). */
    private fun raw(k: Int, nx: Float, ny: Float, nz: Float): Int {
        val i = vertex(0f, 0f, 0f, 0f, 1f, 0f, uv[k * 2], uv[k * 2 + 1], rgb[k])
        for (q in 0..2) pos[i * 3 + q] = pos[k * 3 + q]
        val l = sqrt(nx * nx + ny * ny + nz * nz).coerceAtLeast(1e-6f)
        nrm[i * 3] = nx / l; nrm[i * 3 + 1] = ny / l; nrm[i * 3 + 2] = nz / l
        glowA[i] = glowA[k]; swayA[i] = swayA[k]
        return i
    }

    /** A ball; the texture is wrapped around it like a map. */
    fun ball(rad: Float, seg: Int = 14, rings: Int = 9, r: Region = tex) {
        val first = n
        for (j in 0..rings) {
            val a = -PI_F / 2 + PI_F * j / rings
            for (i in 0..seg) {
                val b = TAU_F * i / seg
                val x = cos(a) * cos(b); val y = sin(a); val z = cos(a) * sin(b)
                vertex(x * rad, y * rad, z * rad, x, y, z, r.u(i / seg.toFloat()), r.v(1f - j / rings.toFloat()))
            }
        }
        for (j in 0 until rings) for (i in 0 until seg) {
            val a = first + j * (seg + 1) + i
            triangle(a, a + 1, a + seg + 2); triangle(a, a + seg + 2, a + seg + 1)
        }
    }

    /** A level disc (or ring) facing up; the texture lies on it as seen from above. */
    fun disc(r0: Float, r1: Float, seg: Int = 24, rows: Int = 1, r: Region = tex, up: Float = 1f, shade: ((f: Float) -> Int)? = null) {
        val first = n
        for (j in 0..rows) {
            val rad = r0 + (r1 - r0) * j / rows
            for (i in 0..seg) {
                val a = TAU_F * i / seg
                val x = cos(a) * rad; val z = sin(a) * rad
                vertex(x, 0f, z, 0f, up, 0f, r.u(0.5f + 0.5f * x / r1), r.v(0.5f - 0.5f * z / r1), shade?.invoke(j / rows.toFloat()) ?: color)
            }
        }
        for (j in 0 until rows) for (i in 0 until seg) {
            val a = first + j * (seg + 1) + i
            triangle(a, a + 1, a + seg + 2); triangle(a, a + seg + 2, a + seg + 1)
        }
    }

    /** A pipe along [path] (x, y, z …); [radius] may change along it (0–1). */
    fun tube(path: FloatArray, sides: Int, closed: Boolean = false, r: Region = tex, vScale: Float = 1f, shade: ((f: Float) -> Int)? = null, radius: (f: Float) -> Float) {
        val k = path.size / 3
        val rows = if (closed) k + 1 else k
        val first = n
        // A frame carried along the path, so the pipe does not twist.
        var ux = 0f; var uy = 1f; var uz = 0f
        for (j in 0 until rows) {
            val i = j % k
            val a = if (closed) (i + k - 1) % k else maxOf(0, i - 1)
            val b = if (closed) (i + 1) % k else minOf(k - 1, i + 1)
            var tx = path[b * 3] - path[a * 3]; var ty = path[b * 3 + 1] - path[a * 3 + 1]; var tz = path[b * 3 + 2] - path[a * 3 + 2]
            val tl = sqrt(tx * tx + ty * ty + tz * tz).coerceAtLeast(1e-6f)
            tx /= tl; ty /= tl; tz /= tl
            if (j == 0 && abs(ty) > 0.9f) { ux = 1f; uy = 0f }
            var d = ux * tx + uy * ty + uz * tz
            ux -= d * tx; uy -= d * ty; uz -= d * tz
            var ul = sqrt(ux * ux + uy * uy + uz * uz)
            if (ul < 1e-3f) { ux = tz; uy = 0f; uz = -tx; ul = sqrt(ux * ux + uz * uz).coerceAtLeast(1e-6f); d = 0f }
            ux /= ul; uy /= ul; uz /= ul
            val wx = ty * uz - tz * uy; val wy = tz * ux - tx * uz; val wz = tx * uy - ty * ux
            val f = j / (rows - 1f)
            val rad = radius(f)
            val c = shade?.invoke(f) ?: color
            for (s in 0..sides) {
                val an = TAU_F * s / sides
                val ca = cos(an); val sa = sin(an)
                val nx = ux * ca + wx * sa; val ny = uy * ca + wy * sa; val nz = uz * ca + wz * sa
                vertex(path[i * 3] + nx * rad, path[i * 3 + 1] + ny * rad, path[i * 3 + 2] + nz * rad, nx, ny, nz, r.u(s / sides.toFloat()), r.v(1f - (f * vScale) % 1.0001f), c)
            }
        }
        for (j in 0 until rows - 1) for (s in 0 until sides) {
            val a = first + j * (sides + 1) + s
            triangle(a, a + 1, a + sides + 2); triangle(a, a + sides + 2, a + sides + 1)
        }
    }

    /** A ring of round section lying in the xz plane. */
    fun torus(rad: Float, thick: Float, seg: Int = 32, sides: Int = 6, r: Region = tex) {
        val path = FloatArray(seg * 3)
        for (i in 0 until seg) { path[i * 3] = cos(TAU_F * i / seg) * rad; path[i * 3 + 2] = sin(TAU_F * i / seg) * rad }
        tube(path, sides, closed = true, r = r) { thick }
    }

    /**
     * An upright wall from [x0] to [x1] with an arched opening of half width [half] around its
     * middle: the opening is straight up to [spring] and closes at [spring] + [rise].
     */
    fun archWall(x0: Float, x1: Float, bottom: Float, top: Float, half: Float, spring: Float, rise: Float, pointed: Boolean, z: Float = 0f, seg: Int = 8, r: Region = tex) {
        val mid = (x0 + x1) / 2
        fun u(x: Float) = r.u(((x - x0) / (x1 - x0)).coerceIn(0f, 1f))
        fun v(y: Float) = r.v(1f - ((y - bottom) / (top - bottom)).coerceIn(0f, 1f))
        if (mid - half > x0) { flatQuad(x0, bottom, mid - half, spring, z, ::u, ::v); flatQuad(mid + half, bottom, x1, spring, z, ::u, ::v) }
        val pts = archCurve(half, spring, rise, pointed, seg)
        val count = pts.size / 2
        var pa = -1
        var pb = -1
        for (i in 0 until count) {
            val x = mid + pts[i * 2]
            val y = pts[i * 2 + 1]
            val f = i / (count - 1f)
            val tx = if (i == 0) x0 else if (i == count - 1) x1 else x0 + (x1 - x0) * f
            val a = vertex(x, y, z, 0f, 0f, -1f, u(x), v(y))
            val b = vertex(tx, top, z, 0f, 0f, -1f, u(tx), v(top))
            if (pa >= 0) { triangle(pa, a, b); triangle(pa, b, pb) }
            pa = a; pb = b
        }
        if (mid - half > x0) {
            val a = vertex(x0, spring, z, 0f, 0f, -1f, u(x0), v(spring)); val b = vertex(mid - half, spring, z, 0f, 0f, -1f, u(mid - half), v(spring)); val c = vertex(x0, top, z, 0f, 0f, -1f, u(x0), v(top))
            triangle(a, b, c)
            val d = vertex(x1, spring, z, 0f, 0f, -1f, u(x1), v(spring)); val e = vertex(mid + half, spring, z, 0f, 0f, -1f, u(mid + half), v(spring)); val g = vertex(x1, top, z, 0f, 0f, -1f, u(x1), v(top))
            triangle(d, e, g)
        }
    }

    private fun flatQuad(x0: Float, y0: Float, x1: Float, y1: Float, z: Float, u: (Float) -> Float, v: (Float) -> Float) {
        val a = vertex(x0, y0, z, 0f, 0f, -1f, u(x0), v(y0)); val b = vertex(x1, y0, z, 0f, 0f, -1f, u(x1), v(y0))
        val c = vertex(x1, y1, z, 0f, 0f, -1f, u(x1), v(y1)); val d = vertex(x0, y1, z, 0f, 0f, -1f, u(x0), v(y1))
        triangle(a, b, c); triangle(a, c, d)
    }

    /** The face that fills an arched opening (a window, a door). */
    fun archFace(half: Float, bottom: Float, spring: Float, rise: Float, pointed: Boolean, z: Float = 0f, seg: Int = 8, r: Region = tex) {
        val h = spring + rise - bottom
        fun u(x: Float) = r.u(0.5f + 0.5f * x / half)
        fun v(y: Float) = r.v(1f - (y - bottom) / h)
        flatQuad(-half, bottom, half, spring, z, ::u, ::v)
        val pts = archCurve(half, spring, rise, pointed, seg)
        val c = vertex(0f, spring, z, 0f, 0f, -1f, u(0f), v(spring))
        var last = -1
        for (i in 0 until pts.size / 2) {
            val p = vertex(pts[i * 2], pts[i * 2 + 1], z, 0f, 0f, -1f, u(pts[i * 2]), v(pts[i * 2 + 1]))
            if (last >= 0) triangle(c, last, p)
            last = p
        }
    }

    fun build(): Mesh = Mesh(
        pos.copyOf(n * 3), nrm.copyOf(n * 3), uv.copyOf(n * 2), rgb.copyOf(n), glowA.copyOf(n), if (anySway) swayA.copyOf(n) else null,
        tri.copyOf(nt * 3), biasA.copyOf(nt), two.copyOf(nt),
    )
}

/** Points (x, y …) of an arch from its left foot to its right foot: round, or pointed like a Gothic one. */
fun archCurve(half: Float, spring: Float, rise: Float, pointed: Boolean, seg: Int): FloatArray {
    val k = seg / 2 * 2
    val out = FloatArray((k + 1) * 2)
    for (i in 0..k) {
        val f = i / k.toFloat()
        val (x, y) = if (pointed) {
            // Two arcs meeting at the top: each has its centre on the far side of the opening.
            val g = 1f - abs(2 * f - 1f)
            val rad = (half * half + rise * rise) / (2 * half)
            val end = kotlin.math.asin((rise / rad).coerceIn(-1f, 1f)).let { if (rise > rad) PI_F - it else it }
            val a = end * g
            val px = half - (rad - rad * cos(a))
            (if (f < 0.5f) -px else px) to rad * sin(a)
        } else {
            val a = PI_F * (1 - f)
            half * cos(a) to rise * sin(a)
        }
        out[i * 2] = x
        out[i * 2 + 1] = spring + y
    }
    return out
}
