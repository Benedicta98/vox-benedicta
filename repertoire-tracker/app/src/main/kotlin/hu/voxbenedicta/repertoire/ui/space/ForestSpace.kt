package hu.voxbenedicta.repertoire.ui.space

import android.graphics.Paint
import android.graphics.Path
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * The Enchanted Forest: a path between old trees leads to a stone gate full of light. Leaves
 * and ferns move in the wind, lantern flowers open along the path as the work grows, moths
 * of light and fireflies live in the air.
 */
internal class ForestSpace(kit: SpaceKit) : Space(kit) {
    private lateinit var wing: Mesh
    private lateinit var leafBody: Mesh
    private lateinit var fern: Region
    private val flowers = ArrayList<FloatArray>()
    private val shrooms = ArrayList<FloatArray>()
    private val pose = Pose()
    private val p3 = FloatArray(3)
    private val q3 = FloatArray(3)
    private val dust = seeds(80, 7)
    private val glade = 17.5f

    private fun ground(x: Float, z: Float): Float {
        // Towards the seam the ground becomes the same on both sides, so the halves meet without a step.
        val own = ((z - SEAM) / 3f).coerceIn(0f, 1f).let { it * it * (3 - 2 * it) }
        val path = 0.7f * sin(z * 0.24f) * own
        val d = kotlin.math.abs(x - path)
        val bank = ((d - 0.7f) / 2.2f).coerceIn(0f, 1f)
        return bank * bank * (0.75f + 0.5f * (0.5f + (AtlasPainter.noise(x * 0.6f + 9f, z * 0.4f, 3) - 0.5f) * own)) + 0.1f * own * AtlasPainter.noise(x * 1.7f, z * 1.7f, 5) + 0.05f * z * 0.12f
    }

    private fun Paint.leaf(c: android.graphics.Canvas, x: Float, y: Float, len: Float, ang: Float) {
        c.save(); c.rotate(ang, x, y)
        c.drawPath(Path().apply { moveTo(x, y); quadTo(x + len * 0.3f, y - len * 0.5f, x, y - len); quadTo(x - len * 0.3f, y - len * 0.5f, x, y) }, this)
        c.restore()
    }

    override val area = floatArrayOf(-1.8f, 1.8f, SEAM, 14.6f)
    override val seam get() = SEAM

    override fun hold(cam: Camera3) { super.hold(cam); cam.y = cam.y.coerceAtLeast(ground(cam.x, cam.z) + 0.9f) }

    override fun memoryAt(a: Float, b: Float, c: Float, o: FloatArray) { o[0] = (a - 0.5f) * 5f; o[1] = 3.4f + b * 3.4f; o[2] = 5f + c * 9f }

    override fun build() {
        val dark = kit.dark
        val bark = art.tile(128, 256) { _, _ ->
            val px = IntArray(128 * 256) { i ->
                val u = (i % 128) / 128f
                val v = (i / 128) / 256f
                val a = AtlasPainter.fbm(cos(u * TAU_F) * 3.4f + 0.7f * AtlasPainter.noise(u * 6f, v * 9f, 3), sin(u * TAU_F) * 3.4f + v * 2.2f, 5)
                AtlasPainter.grey(0.35f + 0.95f * (a - 0.18f))
            }
            drawBitmap(android.graphics.Bitmap.createBitmap(px, 128, 256, android.graphics.Bitmap.Config.ARGB_8888), 0f, 0f, null)
        }
        val moss = art.stone(192, 0, 17, 0.8f)
        val stone = art.stone(128, 3, 13, 0.5f)
        val rnd = kit.rnd(1)
        val leaves = List(2) { k ->
            art.tile(224, 224) { w, h ->
                val p = Paint(Paint.ANTI_ALIAS_FLAG)
                repeat(150) {
                    val a = rnd.nextFloat() * TAU_F
                    val r = sqrt(rnd.nextFloat()) * w * 0.42f
                    val x = w / 2 + cos(a) * r; val y = h / 2 + sin(a) * r * 0.85f + 12f
                    p.color = AtlasPainter.blend(0xFF6E8F5A.toInt(), if (k == 0) 0xFFE8FFC0.toInt() else 0xFFB8E8C8.toInt(), rnd.nextFloat() * 0.8f + 0.2f * (1f - y / h))
                    p.leaf(this, x, y, 15f + rnd.nextFloat() * 17f, rnd.nextFloat() * 360f)
                }
            }
        }
        fern = art.tile(160, 128) { w, h ->
            val p = Paint(Paint.ANTI_ALIAS_FLAG)
            for (k in 0 until 9) {
                val a = -78f + k * 19.5f
                save(); rotate(a, w / 2, h - 2f)
                p.color = AtlasPainter.blend(0xFF7FA86A.toInt(), 0xFFD8F0A8.toInt(), rnd.nextFloat())
                val len = h * (0.72f + 0.2f * rnd.nextFloat())
                drawRect(w / 2 - 0.8f, h - len, w / 2 + 0.8f, h, p)
                for (j in 2 until 13) { val y = h - len * j / 13.5f; val s = 15f * (1f - j / 15f); p.leaf(this, w / 2, y, s, 62f); p.leaf(this, w / 2, y, s, -62f) }
                restore()
            }
        }
        val moth = art.tile(96, 96) { w, h ->
            val p = Paint(Paint.ANTI_ALIAS_FLAG)
            p.shader = android.graphics.RadialGradient(0f, h * 0.55f, w, intArrayOf(-1, 0xFFBFF6FF.toInt(), 0xCC5AC8E8.toInt(), 0x663A90D0), floatArrayOf(0f, 0.35f, 0.75f, 1f), android.graphics.Shader.TileMode.CLAMP)
            drawPath(Path().apply { moveTo(0f, h * 0.55f); cubicTo(w * 0.2f, h * 0.05f, w * 0.85f, -h * 0.02f, w * 0.95f, h * 0.2f); cubicTo(w, h * 0.45f, w * 0.6f, h * 0.55f, 0f, h * 0.58f); close() }, p)
            drawPath(Path().apply { moveTo(0f, h * 0.56f); cubicTo(w * 0.45f, h * 0.55f, w * 0.72f, h * 0.7f, w * 0.62f, h * 0.88f); cubicTo(w * 0.45f, h, w * 0.15f, h * 0.85f, 0f, h * 0.62f); close() }, p)
            p.shader = null; p.color = 0xFFFFF6C8.toInt(); drawCircle(w * 0.62f, h * 0.24f, 7f, p); drawCircle(w * 0.42f, h * 0.76f, 5f, p)
        }

        // Places of the flowers along the path; mushrooms on the banks.
        for (k in 0 until 12) {
            val z = 2.6f + k * 1.15f
            val s = if (k % 2 == 0) -1 else 1
            val x = 0.7f * sin(z * 0.24f) + s * (0.95f + 0.25f * rnd.nextFloat())
            flowers += floatArrayOf(x, ground(x, z), z)
        }
        repeat(14) { k ->
            val z = 2.4f + rnd.nextFloat() * 12f
            val x = (if (k % 2 == 0) -1 else 1) * (1.5f + rnd.nextFloat() * 1.2f)
            shrooms += floatArrayOf(x, ground(x, z), z, 0.1f + rnd.nextFloat() * 0.16f)
        }
        val lamps = arrayListOf(Lamp(0.7f * sin(glade * 0.24f), 2.4f, glade - 0.8f, mixRgb(kit.light.rgb, 0xD9F27A, 0.45f), 2.2f, 9.5f, 3))
        for ((k, fl) in flowers.withIndex()) if (k < kit.lit) lamps += Lamp(fl[0], fl[1] + 0.75f, fl[2], 0xC8F27A, 1.0f, 2.6f, 1 + k % 2)
        // The moon behind the leaves, and its light along the trunks.
        lamps += Lamp(-0.6f, 7.2f, 5.5f, mixRgb(kit.light.rgb, 0xA8F0D0, 0.35f), 1.5f * kit.light.power + 0.3f, 7.5f)
        lamps += Lamp(0.8f, 8.2f, 11f, mixRgb(kit.light.rgb, 0xD9F2A0, 0.35f), 1.5f * kit.light.power + 0.3f, 8.5f)
        lamps += Lamp(0.2f, 3.4f, 5.2f, mixRgb(kit.light.rgb, 0x9FE0D8, 0.4f), 0.85f, 5f)
        for ((k, m) in shrooms.withIndex()) if (k % 2 == 0) lamps += Lamp(m[0], m[1] + 0.35f, m[2], kit.teal, 0.75f, 1.7f, 3)
        rig = LightRig(if (dark) 0x6FB8A8 else 0xFFFFFF, if (dark) 0x1E3426 else 0xC9D8B8, if (dark) 0.4f else 0.8f, 0.5f * kit.light.side + 0.2f, 1f, 0.35f, kit.light.rgb, if (dark) 0.42f * kit.light.power else 0.4f, lights(lamps))
        fogTop = if (dark) 0x123A34 else 0xEAF4E4
        fogBottom = if (dark) 0x0B2019 else 0xD8E8CC
        fogNear = 3.5f; fogFar = 24f; fogMax = if (dark) 0.93f else 0.92f

        // ── the ground ──
        val nx = 14
        for (part in 0 until 5) body {
            tex = moss; bias = 1.6f
            val rows = 7
            val zz0 = -2f + part * 5f
            val ids = IntArray((nx + 1) * (rows + 1))
            for (j in 0..rows) for (i in 0..nx) {
                val x = -7f + 14f * i / nx
                val z = zz0 + 5f * j / rows
                val e = 0.3f
                val gx = ground(x + e, z) - ground(x - e, z); val gz = ground(x, z + e) - ground(x, z - e)
                val onPath = (1f - (kotlin.math.abs(x - 0.7f * sin(z * 0.24f) * ((z - SEAM) / 3f).coerceIn(0f, 1f)) / 1f)).coerceIn(0f, 1f)
                val c = if (dark) mixRgb(0x35603A, 0x6E6444, onPath) else mixRgb(0xA9CB8C, 0xE6DCB8, onPath)
                fun fold(v: Float) = kotlin.math.abs(((v % 2f) + 2f) % 2f - 1f)
                ids[j * (nx + 1) + i] = vertex(x, ground(x, z), z, -gx / (2 * e), 1f, -gz / (2 * e), tex.u(fold(x * 0.45f)), tex.v(fold(z * 0.45f)), c)
            }
            for (j in 0 until rows) for (i in 0 until nx) {
                val a = ids[j * (nx + 1) + i]; val b = ids[j * (nx + 1) + i + 1]; val c = ids[(j + 1) * (nx + 1) + i + 1]; val d = ids[(j + 1) * (nx + 1) + i]
                triangle(a, b, c); triangle(a, c, d)
            }
        }
        // ── trees ──
        data class Tree(val x: Float, val z: Float, val r: Float, val h: Float)
        val trees = arrayListOf(Tree(-2.25f, 4.4f, 0.42f, 12f), Tree(2.5f, 5.6f, 0.5f, 13f), Tree(-2.7f, 8.4f, 0.36f, 12f), Tree(2.2f, 9.6f, 0.34f, 11f), Tree(-1.9f, 12.2f, 0.3f, 12f), Tree(3.1f, 13f, 0.42f, 13f))
        val more = if (kit.detail >= 2) 18 else 10
        repeat(more) { k ->
            val s = if (k % 2 == 0) -1 else 1
            trees += Tree(s * (3f + rnd.nextFloat() * 3.6f), 6f + k * 0.85f + rnd.nextFloat(), 0.2f + rnd.nextFloat() * 0.26f, 10f + rnd.nextFloat() * 4f)
        }
        // And to the left and right of the path, for one who looks aside.
        for (k in 0 until 12) {
            val s = if (k % 2 == 0) -1 else 1
            trees += Tree(s * (3.7f + (k * 0.618f % 1f) * 2.9f), -1.2f + k * 1.35f, 0.24f + (k * 0.37f % 1f) * 0.2f, 11f + (k * 0.77f % 1f) * 3f)
        }
        for ((ti, tr) in trees.withIndex()) body {
            val near = ti < 6
            val g = ground(tr.x, tr.z)
            val bend = (rnd.nextFloat() - 0.5f) * 1.1f - tr.x * 0.1f
            val bow = rnd.nextFloat() * 6f
            val c = if (dark) mixRgb(0x9A7C60, 0x72907A, rnd.nextFloat()) else mixRgb(0xB79A7C, 0xA8B498, rnd.nextFloat())
            tex = bark; color = c
            val n = if (near) 9 else 5
            fun px(f: Float) = tr.x + bend * f * f + 0.12f * sin(f * 5f + bow)
            fun py(f: Float) = g - 0.2f + tr.h * f
            val path = FloatArray((n + 1) * 3)
            // More rings where the roots spread.
            for (i in 0..n) { val f = (i / n.toFloat()).let { it * it * 0.85f + it * 0.15f }; path[i * 3] = px(f); path[i * 3 + 1] = py(f); path[i * 3 + 2] = tr.z }
            tube(path, if (near) 10 else 6, vScale = 1f, shade = { f -> AtlasPainter.shade(c, 0.6f + 0.5f * f) and 0xFFFFFF }) { f -> tr.r * (1f - 0.62f * f) * (1f + 0.75f * (1f - f * 9f).coerceAtLeast(0f).let { it * it }) }
            if (near) for (k in 0 until 5) {
                // Roots.
                val a = TAU_F * k / 5 + bow
                val root = FloatArray(6 * 3)
                for (i in 0..5) {
                    val f = i / 5f
                    val w = a + 0.35f * sin(f * 3f + k)
                    val rr = tr.r * (0.55f + 2.1f * f)
                    root[i * 3] = tr.x + cos(w) * rr; root[i * 3 + 2] = tr.z + sin(w) * rr
                    root[i * 3 + 1] = ground(root[i * 3], root[i * 3 + 2]) + 0.55f * (1f - f) * (1f - f) * (1f - f) + 0.05f - 0.14f * f
                }
                tube(root, 6) { f -> tr.r * 0.42f * (1f - 0.72f * f) }
            }
            val branches = if (near) 5 else 2
            for (k in 0 until branches) {
                val f0 = 0.36f + 0.5f * k / branches
                val a = k * 2.4f + bow
                val len = (1.3f + rnd.nextFloat() * 1.1f) * (if (near) 1f else 1.2f)
                val x0 = px(f0); val y0 = py(f0)
                val x2 = x0 + cos(a) * len; val y2 = y0 + 0.5f + rnd.nextFloat() * 0.5f; val z2 = tr.z + sin(a) * len
                tex = bark; color = c
                tube(floatArrayOf(x0, y0, tr.z, (x0 + x2) / 2, y0 + 0.16f, (tr.z + z2) / 2, x2, y2, z2), 5) { f -> tr.r * 0.32f * (1f - 0.8f * f) }
                crown(x2, y2 + 0.1f, z2, 1.05f + rnd.nextFloat() * 0.5f, leaves[k % 2], dark, if (near) 3 else 2)
            }
            crown(px(1f), py(1f) - 0.4f, tr.z, 1.9f, leaves[ti % 2], dark, 3)
            crown(px(0.86f) + 0.6f, py(0.86f), tr.z - 0.4f, 1.6f, leaves[(ti + 1) % 2], dark, 2)
        }
        // ── undergrowth ──
        body {
            tex = fern; twoSided = true; sway = 0.12f
            repeat(if (kit.detail >= 2) 46 else 24) { k ->
                val z = 1.4f + rnd.nextFloat() * 14f
                val s = if (k % 2 == 0) -1 else 1
                val x = 0.7f * sin(z * 0.24f) + s * (1.0f + rnd.nextFloat() * 2.6f)
                val y = ground(x, z)
                val w = 0.3f + rnd.nextFloat() * 0.38f
                swayFrom = y
                color = if (dark) mixRgb(0x4E8A54, 0x7FC08A, rnd.nextFloat()) else mixRgb(0x86B870, 0xC8E0A0, rnd.nextFloat())
                val a = rnd.nextFloat() * 1.2f - 0.6f
                for (c in 0..1) put { at.move(x, y - 0.04f, z); at.turnY(a + c * 1.4f); quad(-w, 0f, 0f, w, 0f, 0f, w, w * 1.5f, 0.12f, -w, w * 1.5f, 0.12f, 0f, 0.8f, -0.6f, 1, 2) }
            }
        }
        // ── mushrooms, flower stems ──
        body {
            for (m in shrooms) put {
                at.move(m[0], m[1] - 0.02f, m[2]); at.scale(m[3] / 0.2f)
                tex = art.white; color = 0xE8F0E0; glow = 0.25f
                lathe(floatArrayOf(0.05f, 0f, 0.035f, 0.12f, 0.03f, 0.26f), 6)
                color = kit.teal; glow = 0.7f
                lathe(floatArrayOf(0.17f, 0.23f, 0.19f, 0.26f, 0.15f, 0.34f, 0.08f, 0.39f, 0.002f, 0.41f), 9, shade = { v -> mixRgb(kit.teal, 0xFFFFFF, 0.15f + 0.5f * v) })
                glow = 0f
            }
            tex = art.white
            for ((k, fl) in flowers.withIndex()) put {
                at.move(fl[0], fl[1], fl[2])
                val b = if (k % 2 == 0) 0.1f else -0.1f
                color = if (dark) 0x5C8A58 else 0x7FA868
                tube(floatArrayOf(0f, -0.05f, 0f, b * 0.3f, 0.35f, 0f, b, 0.7f, 0f, b * 2.2f, 0.78f, 0f, b * 2.7f, 0.7f, 0f), 4) { 0.012f }
                // The bell of the flower: closed and dim until it is lit.
                at.move(b * 2.7f, 0.54f, 0f)
                val lit = k < kit.lit
                color = if (lit) 0xE9FFB0 else 0x6A8A70; glow = if (lit) 0.95f else 0f
                val w = if (lit) 1f else 0.6f
                lathe(floatArrayOf(0.1f * w, 0f, 0.085f * w, 0.05f, 0.075f, 0.11f, 0.03f, 0.16f, 0.004f, 0.17f), 8)
                glow = 0f
            }
        }
        // ── the gate in the glade ──
        body {
            put {
                at.move(0.7f * sin(glade * 0.24f), ground(0f, glade) - 0.1f, glade)
                tex = stone; color = if (dark) 0x8FA898 else 0xE6E8DA
                val arc = archCurve(1.25f, 2.9f, 1.25f, false, 14)
                val path = FloatArray((arc.size / 2 + 2) * 3)
                path[0] = -1.25f
                for (i in 0 until arc.size / 2) { path[(i + 1) * 3] = arc[i * 2]; path[(i + 1) * 3 + 1] = arc[i * 2 + 1] }
                path[(arc.size / 2 + 1) * 3] = 1.25f
                tube(path, 7, vScale = 3f) { 0.24f }
                tex = art.metal; color = kit.gold; glow = 0.7f
                for (i in 1 until arc.size / 2 - 1 step 2) put { at.move(arc[i * 2] * 0.98f, arc[i * 2 + 1], -0.25f); at.scale(0.07f); at.turnZ(0.78f); box(-1f, -1f, -0.3f, 1f, 1f, 0.3f, "f") }
                glow = 0f
                tex = stone; color = if (dark) 0x7F9888 else 0xDFE2D2
                box(-1.7f, 0f, -0.45f, -0.85f, 0.35f, 0.45f, "lrtf"); box(0.85f, 0f, -0.45f, 1.7f, 0.35f, 0.45f, "lrtf")
                for (k in 0 until 3) box(-1.1f + 0.12f * k, 0.12f * k, -1.1f + 0.3f * k, 1.1f - 0.12f * k, 0.12f * (k + 1), 0.4f, "ltrf")
            }
        }
        wing = body(false) { tex = moth; color = 0xFFFFFF; glow = 0.95f; twoSided = true; quad(0f, 0f, -0.16f, 0.2f, 0f, -0.16f, 0.2f, 0f, 0.16f, 0f, 0f, 0.16f, 0f, 1f, 0f) }
        leafBody = body(false) { tex = leaves[0].part(0.38f, 0.38f, 0.62f, 0.62f); color = if (dark) 0xB8D888 else 0x9CC070; glow = 0.25f; twoSided = true; quad(-0.07f, 0f, -0.07f, 0.07f, 0f, -0.07f, 0.07f, 0f, 0.07f, -0.07f, 0f, 0.07f, 0f, 1f, 0f) }
    }

    /** Crossed sheets of leaves around a branch end. */
    private fun MeshBuilder.crown(x: Float, y: Float, z: Float, r: Float, leaves: Region, dark: Boolean, n: Int) {
        val rnd = kit.rnd((x * 97 + z * 31).toInt())
        tex = leaves; twoSided = true; sway = 0.05f; swayFrom = y - r
        for (k in 0 until n) put {
            at.move(x + (rnd.nextFloat() - 0.5f) * r * 0.5f, y + (rnd.nextFloat() - 0.5f) * r * 0.4f, z + (k - n / 2f) * r * 0.3f)
            at.turnZ(rnd.nextFloat() * 6f); at.turnY((rnd.nextFloat() - 0.5f) * 1.2f)
            val c = if (dark) mixRgb(0x3E8A5C, 0x8CC878, rnd.nextFloat()) else mixRgb(0x8FBF78, 0xC4DC98, rnd.nextFloat())
            color = c
            val e = r * (0.85f + 0.3f * rnd.nextFloat())
            quad(-e, -e, 0f, e, -e, 0f, e, e, 0f, -e, e, 0f, 0f, 0.7f, -0.7f)
        }
        twoSided = false; sway = 0f
    }

    override fun stand(s: Station, cam: Camera3) {
        cam.fov = 1.25f; cam.x = 0f; cam.y = 1.7f; cam.z = 0f; cam.yaw = 0f; cam.pitch = 0.14f
        when (s) {
            Station.UNIVERSE -> { cam.y = 1.9f; cam.pitch = 0.3f }
            Station.WORKS -> { cam.x = -0.4f; cam.z = 1.8f; cam.yaw = 0.24f }
            Station.PRACTICE -> { cam.x = 0.3f; cam.y = 1.35f; cam.z = 3.0f; cam.yaw = 0.04f; cam.pitch = 0.08f }
            Station.NETWORK -> { cam.x = 0.5f; cam.y = 3.4f; cam.z = 1.6f; cam.yaw = -0.2f; cam.pitch = 0.05f }
            Station.PATH -> { cam.x = 0.4f; cam.y = 2.3f; cam.z = 5.2f; cam.yaw = 0.02f; cam.pitch = 0.1f }
            Station.DETAIL -> { cam.x = 0.7f; cam.z = 4.2f; cam.yaw = -0.24f }
            Station.FOCUS -> { cam.x = 0.55f; cam.z = 9.4f; cam.y = 1.7f; cam.yaw = -0.05f; cam.pitch = 0.1f }
        }
    }

    private val ray = FloatArray(12)

    override fun live(f: Frame3, t: Float) {
        val k = if (kit.dark) 1f else 0.4f
        f.windX = if (kit.detail >= 1) 0.5f + 0.35f * sin(t * 0.23f) else 0f
        val gx = 0.7f * sin(glade * 0.24f)
        val pulse = 0.85f + 0.15f * sin(t * 0.5f)
        val gate = mixRgb(kit.light.rgb, 0xE9FFB0, 0.5f)
        f.glow(gx, 2.7f, glade + 0.2f, 3.6f, gate, 0.55f * pulse * k, art.glow, hazy = false)
        f.glow(gx, 2.4f, glade, 1.15f, 0xFFFFFF, 0.42f * k, art.cloud, turn = t * 0.05f, stretch = 1.4f, hazy = false)
        f.glow(gx, 2.4f, glade, 1.3f, gate, 0.5f * k, art.cloud, turn = -t * 0.07f, stretch = 1.4f, hazy = false)
        // Moon or sun between the trunks.
        for (i in 0 until 4) {
            val x = -2.3f + i * 1.5f + 0.15f * sin(t * 0.1f + i)
            val z = 7f + i * 1.7f
            val a = (0.13f + 0.05f * sin(t * 0.27f + i * 2f)) * k * (0.6f + kit.light.power * 0.5f)
            ray[0] = x - 0.35f; ray[1] = 10f; ray[2] = z; ray[3] = x + 0.45f; ray[4] = 10f; ray[5] = z
            ray[6] = x + 1.6f; ray[7] = 0.2f; ray[8] = z - 1.5f; ray[9] = x + 0.5f; ray[10] = 0.2f; ray[11] = z - 1.5f
            f.beam(ray, kit.light.rgb, a, a, a * 0.6f, a * 0.6f, art.shaft)
        }
        for ((i, fl) in flowers.withIndex()) if (i < kit.lit) {
            val b = if (i % 2 == 0) 0.27f else -0.27f
            val p = 0.75f + 0.25f * sin(t * 0.9f + i * 1.3f)
            f.glow(fl[0] + b, fl[1] + 0.6f, fl[2], 0.62f, 0xC8F27A, 0.5f * p * k, art.glow); f.glow(fl[0] + b, fl[1] + 0.6f, fl[2], 0.12f, 0xFFFFE8, 0.8f * p, art.glow)
        }
        for ((i, m) in shrooms.withIndex()) f.glow(m[0], m[1] + m[3] * 1.7f, m[2], m[3] * 3.4f, kit.teal, (0.24f + 0.1f * sin(t * 0.7f + i)) * k, art.glow)
        // Moths of light.
        val n = if (kit.detail >= 2) 7 else 3
        for (i in 0 until n) {
            wander(t * 0.9f, i + 0.3f, p3); wander(t * 0.9f + 0.12f, i + 0.3f, q3)
            val x = p3[0] * 1.7f; val y = 2.3f + p3[1] * 1.3f; val z = 6.4f + p3[2] * 3.2f
            val near = f.clear(x, y, z, 1f, 2.2f)
            val yaw = kotlin.math.atan2(q3[0] - p3[0], q3[2] - p3[2])
            val beat = 0.35f + 0.85f * sin(t * (9f + i) + i)
            for (s in 0..1) {
                pose.reset().move(x, y + 0.03f * beat, z).turnY(yaw).turnX(-0.4f)
                if (s == 1) pose.scale(-1f, 1f, 1f)
                pose.turnZ(beat)
                f.moving(wing, pose, rig, near)
            }
            f.glow(x, y, z, 0.4f, 0x7FE0FF, 0.3f * k * near, art.glow)
        }
        // Falling leaves.
        for (i in 0 until n) {
            val fall = (i * 0.171f + t * 0.03f * (0.8f + 0.06f * i)) % 1f
            pose.reset().move(-1.8f + (i * 0.77f) % 3.8f + 0.4f * sin(t * 0.8f + i), 7.5f * (1 - fall), 4f + (i * 1.9f) % 7f).turnY(t + i).turnX(t * 1.3f + i)
            f.moving(leafBody, pose, rig, sin(fall * PI_F) * f.clear(pose.x(0f, 0f, 0f), pose.y(0f, 0f, 0f), pose.z(0f, 0f, 0f)))
        }
        // Fireflies: they shine and go dark, each at its own time.
        for (i in 0 until (12 + 14 * kit.detail).coerceAtMost(dust.size / 4)) {
            val a = dust[i * 4]; val b = dust[i * 4 + 1]; val c = dust[i * 4 + 2]; val d = dust[i * 4 + 3]
            val s = sin(t * (0.6f + d) + a * TAU_F).coerceAtLeast(0f)
            if (s <= 0.02f) continue
            val x = (a - 0.5f) * 6f + 0.6f * sin(t * (0.2f + c * 0.2f) + d * TAU_F); val y = 0.4f + b * 3f + 0.3f * sin(t * 0.31f + a * 9f); val z = 2.5f + c * 11f
            f.glow(x, y, z, 0.17f, 0xD9F27A, 0.75f * s * s * k, art.glow); f.glow(x, y, z, 0.035f, 0xFFFFE8, s, art.glow)
        }
    }
}

/** Where the forest meets its other half. */
private const val SEAM = -2f
