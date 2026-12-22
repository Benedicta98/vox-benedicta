package hu.voxbenedicta.repertoire.ui.space

import android.graphics.Paint
import android.graphics.Path
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin

/**
 * The Golden Cathedral: a Gothic nave. Light falls through coloured glass and lies on the
 * floor, lamps swing on their long chains, votive candles burn for the work that has been
 * done, and doves cross the vault.
 */
internal class CathedralSpace(kit: SpaceKit) : Space(kit) {
    private val hw = 2.45f
    private val bay = 3.3f
    private val bays = if (kit.detail >= 2) 7 else 6
    private val z0 = -3.3f
    private val zEnd get() = z0 + bays * bay
    private lateinit var lampBody: Mesh
    private lateinit var wing: Mesh
    private lateinit var dove: Mesh
    private val pose = Pose()
    private val o = FloatArray(3)
    private val q = FloatArray(3)
    private val dust = seeds(90, 6)
    private val votives = ArrayList<FloatArray>()
    private val hues = intArrayOf(0xFF6A4A, 0x4A7AFF, 0xFFC04A, 0x4AD0A0, 0xC060FF, 0xFF4A7A)

    override val area = floatArrayOf(-0.75f, 0.75f, z0, 13.6f)
    override val seam get() = z0
    override val open get() = false

    override fun memoryAt(a: Float, b: Float, c: Float, o: FloatArray) { o[0] = (a - 0.5f) * 3f; o[1] = 5.2f + b * 3.4f; o[2] = 5f + c * 10f }

    override fun build() {
        val dark = kit.dark
        val stone = art.stone(256, 7, 15, 0.24f)
        val smooth = art.stone(128, 0, 16, 0.24f)
        val wood = art.wood(128, 9)
        val floor = art.tile(256, 256) { w, h ->
            val n = 256
            val px = IntArray(n * n) { i ->
                val x = i % n; val y = i / n
                val a = ((x + y) / 64 + 8) % 2 == ((x - y + 256) / 64) % 2
                val g = 0.75f + 0.35f * (AtlasPainter.fbm(x / 22f, y / 22f + 2f * AtlasPainter.fbm(x / 50f, y / 50f, 4), 9) - 0.4f)
                AtlasPainter.blend(0xFF000000.toInt(), if (a) 0xFFF6E6C6.toInt() else 0xFF8A5A3C.toInt(), g.coerceIn(0f, 1f))
            }
            drawBitmap(android.graphics.Bitmap.createBitmap(px, n, n, android.graphics.Bitmap.Config.ARGB_8888), 0f, 0f, null)
            val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 4f; color = 0xFFFFD27A.toInt() }
            drawRect(3f, 3f, w - 3f, h - 3f, p)
        }
        val web = if (dark) starry(192, 0xFF101A4E.toInt(), 0xFF26388A.toInt()) else starry(192, 0xFFB4C2F2.toInt(), 0xFFDCE4FC.toInt())
        val glassHues = hues.map { it or (255 shl 24) }
        val windows = List(3) { k -> art.tile(96, 256) { w, h -> with(AtlasPainter) { glass(w, h, listOf(glassHues[k], glassHues[(k + 1) % 6], glassHues[(k + 3) % 6], 0xFFFFE6A8.toInt()), 5 + k, 3) } } }
        val rose = art.tile(320, 320) { w, h ->
            val c = w / 2
            val p = Paint(Paint.ANTI_ALIAS_FLAG)
            p.color = 0xFF120A06.toInt(); drawCircle(c, c, c, p)
            fun petal(n: Int, r0: Float, r1: Float, half: Float, off: Float, cols: List<Int>) {
                for (k in 0 until n) {
                    save(); rotate(360f * k / n + off, c, c)
                    val a = cols[k % cols.size]
                    p.shader = android.graphics.LinearGradient(c, c - c * r1, c, c - c * r0, AtlasPainter.blend(a, -1, 0.35f), AtlasPainter.shade(a, 0.75f), android.graphics.Shader.TileMode.CLAMP)
                    drawPath(Path().apply { moveTo(c, c - c * r0); cubicTo(c + c * half, c - c * (r0 + (r1 - r0) * 0.3f), c + c * half, c - c * (r1 - 0.05f), c, c - c * r1); cubicTo(c - c * half, c - c * (r1 - 0.05f), c - c * half, c - c * (r0 + (r1 - r0) * 0.3f), c, c - c * r0); close() }, p)
                    restore()
                }
            }
            petal(16, 0.62f, 0.94f, 0.13f, 0f, listOf(glassHues[1], glassHues[4])); petal(8, 0.24f, 0.62f, 0.15f, 0f, listOf(glassHues[0], glassHues[2])); petal(8, 0.36f, 0.62f, 0.07f, 22.5f, listOf(glassHues[3]))
            p.shader = android.graphics.RadialGradient(c, c, c * 0.22f, 0xFFFFF6D8.toInt(), 0xFFFFB84A.toInt(), android.graphics.Shader.TileMode.CLAMP); drawCircle(c, c, c * 0.2f, p); p.shader = null
            p.style = Paint.Style.STROKE; p.color = 0xFF1A100A.toInt(); p.strokeWidth = 6f
            for (r in listOf(0.21f, 0.64f, 0.97f)) drawCircle(c, c, c * r, p)
            check(h > 0)
        }

        // ── light: the sun through the glass on one side, candles on the other ──
        val sunSide = if (kit.light.side >= 0) 1 else -1
        val lamps = ArrayList<Lamp>()
        for (b in 1 until bays) lamps += Lamp(sunSide * (hw - 0.9f), 6.6f, z0 + (b + 0.5f) * bay, mixRgb(kit.light.rgb, hues[b % 6], 0.35f), 1.15f * kit.light.power, 5.2f)
        lamps += Lamp(0f, 6.4f, zEnd - 1.4f, mixRgb(kit.light.rgb, 0xFFC890, 0.5f), 1.7f, 9f)
        lamps += Lamp(0f, 1.7f, zEnd - 2.4f, kit.lamp, 1.8f, 6f, 1)
        for (b in 2 until bays step 2) lamps += Lamp(0f, 4.4f, z0 + (b + 0.5f) * bay, kit.lamp, 1.35f, 5f, 3)
        for (k in 0 until 12) {
            val s = if (k % 2 == 0) -1f else 1f
            val z = 3.2f + (k / 2) * 0.42f + (if (k / 2 > 2) 3.4f else 0f)
            votives += floatArrayOf(s * (hw - 0.45f), 0.92f + 0.1f * (k / 2 % 3), z)
        }
        for (g in 0 until 4) if (kit.lit > g * 3) lamps += Lamp((if (g % 2 == 0) -1f else 1f) * (hw - 0.6f), 1.4f, if (g < 2) 3.6f else 8.3f, 0xFF9A5A, 1.4f, 4f, 1 + g % 2)
        rig = LightRig(if (dark) 0xC09A78 else 0xFFFFFF, if (dark) 0x5A3E28 else 0xE8D6B4, if (dark) 0.34f else 0.86f, -0.6f * sunSide, 0.8f, -0.3f, kit.light.rgb, if (dark) 0.16f else 0.25f, lights(lamps))
        fogTop = if (dark) 0x2A1B0E else 0xF8EED8; fogBottom = if (dark) 0x140C06 else 0xF0E2C4
        fogNear = 6f; fogFar = 30f; fogMax = 0.8f

        val pale = if (dark) 0xA88E72 else 0xF4EAD6
        val rib = if (dark) 0xC8A880 else 0xFFFFFF
        val brass = kit.metal

        body0(floor, dark)
        for (side in intArrayOf(-1, 1)) for (b in 0 until bays) {
            body {
                val z = z0 + b * bay
                fun x(v: Float) = side * v
                // The clustered pier.
                put {
                    at.move(x(hw - 0.05f), 0f, z)
                    tex = smooth; color = pale
                    lathe(floatArrayOf(0.42f, 0f, 0.42f, 0.28f, 0.34f, 0.36f, 0.27f, 0.42f, 0.27f, 4.2f), 10)
                    for (k in 0 until 4) put { at.turnY(TAU_F * k / 4 + PI_F / 4 * 0f); at.move(0.29f, 0f, 0f); lathe(floatArrayOf(0.09f, 0.36f, 0.075f, 0.44f, 0.075f, 4.15f), 6) }
                    tex = art.metal; color = brass
                    lathe(floatArrayOf(0.3f, 4.1f, 0.36f, 4.16f, 0.33f, 4.22f, 0.42f, 4.36f, 0.47f, 4.42f, 0.47f, 4.5f), 12)
                    bias = -0.1f; lathe(floatArrayOf(0.36f, 2.0f, 0.41f, 2.04f, 0.41f, 2.1f, 0.36f, 2.14f), 12); bias = 0f
                    // The shaft that carries the vault.
                    tex = smooth; color = pale
                    put { at.move(x(-0.12f), 0f, 0f); lathe(floatArrayOf(0.11f, 4.5f, 0.1f, 7.8f), 7) }
                    tex = art.metal; color = brass
                    put { at.move(x(-0.12f), 0f, 0f); lathe(floatArrayOf(0.1f, 7.7f, 0.2f, 7.9f, 0.2f, 8.0f), 8) }
                }
                // The wall of the bay: arcade, gallery, great window.
                put {
                    at.move(x(hw), 0f, z + bay / 2); at.turnY(if (side < 0) -PI_F / 2 else PI_F / 2)
                    val h = bay / 2
                    tex = stone; color = pale
                    archWall(-h, h, 0f, 5.0f, h - 0.42f, 3.0f, 1.55f, true, 0f, 10)
                    tex = smooth; color = rib
                    val arc = archCurve(h - 0.42f, 3.0f, 1.55f, true, 10)
                    val path = FloatArray((arc.size / 2 + 2) * 3)
                    path[0] = arc[0]; for (i in 0 until arc.size / 2) { path[(i + 1) * 3] = arc[i * 2]; path[(i + 1) * 3 + 1] = arc[i * 2 + 1]; path[(i + 1) * 3 + 2] = -0.03f }
                    path[(arc.size / 2 + 1) * 3] = arc[arc.size - 2]
                    tube(path, 5) { 0.075f }
                    // The aisle behind: a dark wall with its own small window.
                    tex = stone; color = dim(pale, 0.45f); bias = 1.4f
                    panel(-h - 0.4f, 0f, h + 0.4f, 5f, 1.6f, 2, 2)
                    tex = windows[(b + 1) % 3]; color = 0xFFFFFF; glow = if (dark) 0.42f else 0.8f; bias = 1.2f
                    put { at.move(0f, 0f, 1.55f); archFace(0.36f, 1.4f, 2.7f, 0.6f, true, 0f, 8) }
                    glow = 0f; bias = 0f
                    tex = art.metal; color = brass
                    panel(-h, 5.0f, h, 5.09f, -0.05f, 2); panel(-h, 5.55f, h, 5.62f, -0.05f, 2)
                    tex = smooth; color = dim(pale, 0.75f); panel(-h, 5.09f, h, 5.55f, 0f, 2)
                    color = rib
                    for (k in 0 until 7) { val xx = -h + bay * (k + 0.5f) / 7; box(xx - 0.035f, 5.09f, -0.06f, xx + 0.035f, 5.55f, 0f, "lrf") }
                    tex = stone; color = pale
                    archWall(-h, h, 5.62f, 8.1f, 0.8f, 6.8f, 1.15f, true, 0f, 10)
                    tex = windows[b % 3]; color = 0xFFFFFF; glow = if (dark) (if (side == sunSide) 0.95f else 0.5f) else 0.95f; bias = 0.15f
                    archFace(0.8f, 5.62f, 6.8f, 1.15f, true, 0.12f, 10)
                    glow = 0f; bias = 0f; tex = smooth; color = rib
                    box(-0.03f, 5.62f, 0.02f, 0.03f, 7.8f, 0.1f, "lrf")
                }
            }
            // Pews.
            if (b in 1 until bays - 1) body {
                val z = z0 + b * bay
                tex = wood; color = if (dark) 0x7A5030 else 0xB88A5C
                for (r in 0 until 3) {
                    val pz = z + 0.45f + r * 1.0f
                    val a = side * 0.85f; val c = side * (hw - 0.75f)
                    val xa = minOf(a, c); val xb = maxOf(a, c)
                    box(xa, 0.42f, pz, xb, 0.47f, pz + 0.36f, "tfb"); box(xa, 0.47f, pz + 0.36f, xb, 0.98f, pz + 0.41f, "tfk")
                    for (e in floatArrayOf(xa, xb)) box(e - 0.035f, 0f, pz - 0.05f, e + 0.035f, 1.06f, pz + 0.43f, "lrft")
                }
            }
        }
        // ── the vault ──
        for (b in 0 until bays) body {
            val z = z0 + b * bay
            vault(archCurve(hw - 0.12f, 8f, 2.9f, true, 14), z, bay, web, 0xFFFFFF, smooth, rib, if (dark) 0.35f else 0.6f)
            tex = art.metal; color = brass; glow = 0.3f
            put { at.move(0f, 10.82f, z + bay / 2); lathe(floatArrayOf(0.002f, -0.2f, 0.16f, -0.12f, 0.2f, 0f), 10) }
        }
        // ── the choir: rose window, lancets, altar ──
        body {
            tex = stone; color = pale
            archWall(-hw - 0.1f, hw + 0.1f, 0f, 11f, hw - 0.3f, 7.1f, 3f, true, zEnd - 0.05f, 12)
            color = dim(pale, 0.7f); panel(-hw, 0f, hw, 11f, zEnd + 0.4f, 4, 6)
            tex = rose; color = 0xFFFFFF; glow = 1f; bias = -0.3f
            put {
                at.move(0f, 7.1f, zEnd + 0.36f)
                val m = vertex(0f, 0f, 0f, 0f, 0f, -1f, tex.u(0.5f), tex.v(0.5f)); var last = -1
                for (i in 0..32) { val a = TAU_F * i / 32; val v = vertex(cos(a) * 1.75f, sin(a) * 1.75f, 0f, 0f, 0f, -1f, tex.u(0.5f + 0.5f * cos(a)), tex.v(0.5f - 0.5f * sin(a))); if (last >= 0) triangle(m, last, v); last = v }
            }
            for (k in -1..1) put { tex = windows[k + 1]; at.move(k * 1.15f, 0f, zEnd + 0.36f); archFace(0.42f, 2.2f, if (k == 0) 4.4f else 3.9f, 0.7f, true, 0f, 8) }
            glow = 0.2f; tex = art.metal; color = brass; bias = -0.4f
            put { at.move(0f, 7.1f, zEnd + 0.33f); at.turnX(PI_F / 2); torus(1.78f, 0.07f, 40, 6) }
            glow = 0f; bias = 0f
            tex = smooth; color = rib
            for (s in 0 until 3) box(-2f + 0.25f * s, 0.16f * s, zEnd - 3f + 0.45f * s, 2f - 0.25f * s, 0.16f * (s + 1), zEnd + 0.3f, "tflr", nz = 3, nx = 5)
            box(-0.95f, 0.48f, zEnd - 1.5f, 0.95f, 1.35f, zEnd - 0.8f, "tflr")
            tex = art.metal; color = brass
            box(-1.02f, 1.35f, zEnd - 1.56f, 1.02f, 1.42f, zEnd - 0.75f, "tflr")
            for (k in -2..2) if (k != 0) put { at.move(k * 0.38f, 1.42f, zEnd - 1.15f); lathe(floatArrayOf(0.1f, 0f, 0.03f, 0.06f, 0.03f, 0.24f, 0.07f, 0.28f), 8); tex = art.white; color = 0xFFF0D0; glow = 0.3f; lathe(floatArrayOf(0.035f, 0.28f, 0.035f, 0.62f, 0.004f, 0.63f), 6); glow = 0f; tex = art.metal; color = brass }
            put { at.move(0f, 1.42f, zEnd - 1.15f); box(-0.025f, 0f, -0.025f, 0.025f, 1.0f, 0.025f); box(-0.25f, 0.62f, -0.025f, 0.25f, 0.67f, 0.025f) }
        }
        // ── votive stands ──
        body {
            for (side in intArrayOf(-1, 1)) for (g in 0..1) {
                val z = if (g == 0) 3.2f else 7.86f
                tex = art.metal; color = kit.metalDark
                for (r in 0 until 3) { val x = side * (hw - 0.45f); box(x - 0.13f, 0.78f + 0.1f * r, z - 0.12f + 0.42f * r, x + 0.13f, 0.82f + 0.1f * r, z + 0.12f + 0.42f * r, "tflrb"); box(x - 0.012f, 0f, z + 0.42f * r - 0.012f, x + 0.012f, 0.78f + 0.1f * r, z + 0.42f * r + 0.012f, "lrf") }
            }
            for ((i, v) in votives.withIndex()) put {
                at.move(v[0], v[1] - 0.1f, v[2])
                tex = art.white; color = 0xC02A34; glow = if (i < kit.lit) 0.85f else 0.1f
                lathe(floatArrayOf(0.05f, 0f, 0.062f, 0.05f, 0.058f, 0.13f), 8); glow = 0f
            }
        }

        lampBody = body(false) {
            tex = art.metal; color = brass
            lathe(floatArrayOf(0.002f, -0.2f, 0.05f, -0.16f, 0.14f, -0.08f, 0.24f, 0.05f, 0.26f, 0.1f, 0.22f, 0.12f), 12)
            put { at.move(0f, 0.3f, 0f); torus(0.16f, 0.018f, 16, 5) }
            for (k in 0 until 3) { val a = TAU_F * k / 3; tube(floatArrayOf(cos(a) * 0.24f, 0.1f, sin(a) * 0.24f, cos(a) * 0.15f, 0.32f, sin(a) * 0.15f, 0f, 0.8f, 0f), 4) { 0.009f } }
            box(-0.007f, 0.8f, -0.007f, 0.007f, 6.2f, 0.007f, "lrfk", ny = 2)
            tex = art.white; color = 0xC0342E; glow = 0.9f
            put { at.move(0f, 0.12f, 0f); lathe(floatArrayOf(0.09f, 0f, 0.13f, 0.1f, 0.1f, 0.22f), 9) }
        }
        wing = body(false) { tex = art.white; color = 0xFFFFFF; glow = 0.35f; twoSided = true
            fun v(x: Float, y: Float, z: Float, c: Int = color) = vertex(x, y, z, 0f, 1f, 0f, tex.u(x * 2f), tex.v(0.5f + z * 2f), c)
            val a = v(0f, 0f, -0.09f); val b = v(0f, 0f, 0.1f); val c = v(0.2f, 0.02f, 0.13f); val d = v(0.2f, 0.02f, -0.08f); val e = v(0.44f, 0f, -0.02f, 0xE8E8F0)
            triangle(a, b, c); triangle(a, c, d); triangle(d, c, e)
        }
        dove = body(false) { tex = art.white; color = 0xFFFFFF; glow = 0.3f; put { at.scale(0.07f, 0.065f, 0.2f); ball(1f, 8, 6) }; put { at.move(0f, 0.05f, 0.19f); ball(0.055f, 7, 5) }
            twoSided = true; val a = vertex(0f, 0f, -0.14f, 0f, 1f, 0f, tex.u(0.5f), tex.v(0f)); val b = vertex(-0.09f, 0f, -0.36f, 0f, 1f, 0f, tex.u(0f), tex.v(1f)); val c = vertex(0.09f, 0f, -0.36f, 0f, 1f, 0f, tex.u(1f), tex.v(1f)); triangle(a, b, c) }
    }

    private fun body0(floor: Region, dark: Boolean) {
        for (b in 0 until bays) body {
            tex = floor; bias = 3f; color = if (dark) 0x9A8468 else 0xFFFFFF
            val z = z0 + b * bay
            quad(-hw - 1.6f, 0f, z, hw + 1.6f, 0f, z, hw + 1.6f, 0f, z + bay, -hw - 1.6f, 0f, z + bay, 0f, 1f, 0f, if (b < 4) 6 else 3, if (b < 4) 4 else 2, tile = true, shade = null)
        }
    }

    override fun stand(s: Station, cam: Camera3) {
        cam.fov = 1.28f; cam.x = 0f; cam.y = 1.7f; cam.z = 0f; cam.yaw = 0f; cam.pitch = 0.24f
        when (s) {
            Station.UNIVERSE -> { cam.y = 2.3f; cam.pitch = 0.26f }
            Station.WORKS -> { cam.x = -0.7f; cam.y = 2.2f; cam.z = 1.4f; cam.yaw = 0.26f; cam.pitch = 0.2f }
            Station.PRACTICE -> { cam.y = 1.6f; cam.z = 2.2f; cam.pitch = 0.16f }
            Station.NETWORK -> { cam.x = 0.7f; cam.y = 4.4f; cam.z = 1.6f; cam.yaw = -0.24f; cam.pitch = 0.16f }
            Station.PATH -> { cam.y = 5.2f; cam.z = 1f; cam.pitch = 0.06f }
            Station.DETAIL -> { cam.x = 0.7f; cam.y = 2f; cam.z = 4f; cam.yaw = -0.26f; cam.pitch = 0.2f }
            Station.FOCUS -> { cam.y = 1.9f; cam.z = 7.4f; cam.pitch = 0.22f }
        }
    }

    private val ray = FloatArray(12)

    override fun live(f: Frame3, t: Float) {
        val k = if (kit.dark) 1f else 0.42f
        val side = if (kit.light.side >= 0) 1f else -1f
        // Coloured light through the great windows, and where it lies on the floor.
        for (b in 1 until bays) {
            val z = z0 + (b + 0.5f) * bay
            val a = (0.24f + 0.06f * sin(t * 0.19f + b * 1.3f)) * (0.35f + 0.65f * kit.light.power) * k
            val c = mixRgb(kit.light.rgb, hues[b % 6], 0.45f)
            val x0 = side * (hw - 0.1f)
            ray[0] = x0; ray[1] = 8.2f; ray[2] = z - 0.55f; ray[3] = x0; ray[4] = 8.2f; ray[5] = z + 0.55f
            ray[6] = -side * 1.7f; ray[7] = 0.02f; ray[8] = z - 0.4f; ray[9] = -side * 1.7f; ray[10] = 0.02f; ray[11] = z - 1.9f
            f.beam(ray, c, a, a, a * 0.55f, a * 0.55f, art.shaft)
            f.glow(-side * 1.0f, 0.03f, z - 1.1f, 0.8f, c, 0.34f * k * kit.light.power, art.cloud, stretch = 0.5f)
        }
        f.glow(0f, 7.1f, zEnd + 0.1f, 3.6f, mixRgb(kit.light.rgb, 0xFFC070, 0.4f), 0.4f * k, art.glow, hazy = false)
        // Lamps on their chains.
        for (b in 2 until bays step 2) {
            val z = z0 + (b + 0.5f) * bay
            val a = 0.045f * sin(t * 0.8f + b); val c = 0.03f * sin(t * 0.67f + b * 2f)
            pose.reset().move(0f, 10.7f, z).turnZ(a).turnX(c).move(0f, -6.2f, 0f)
            f.moving(lampBody, pose, rig)
            f.glow(pose.x(0f, 0.2f, 0f), pose.y(0f, 0.2f, 0f), pose.z(0f, 0.2f, 0f), 0.95f, kit.lamp, 0.5f * f.flame[3] * k, art.glow)
        }
        for ((i, v) in votives.withIndex()) flame(f, v[0], v[1] - 0.02f, v[2], t, i, i < kit.lit, size = 0.07f, halo = 0xFF8A4A)
        for (i in -2..2) if (i != 0) flame(f, i * 0.38f, 2.05f, zEnd - 1.15f, t, i + 20, size = 0.1f)
        f.glow(0f, 2f, zEnd - 1.2f, 2f, kit.lamp, 0.3f * k, art.glow)
        // Doves under the vault.
        val n = if (kit.detail >= 2) 6 else 3
        for (i in 0 until n) {
            fly(t, i, o); fly(t + 0.08f, i, q)
            val yaw = atan2(q[0] - o[0], q[2] - o[2])
            // They beat a few times, then glide.
            val glide = (0.5f + 0.5f * sin(t * 0.5f + i * 2.1f))
            val beat = 0.12f + 0.75f * sin(t * 11f + i) * glide
            val near = f.clear(o[0], o[1], o[2])
            f.moving(dove, pose.reset().move(o[0], o[1], o[2]).turnY(yaw), rig, near)
            for (s in 0..1) { pose.reset().move(o[0], o[1] + 0.03f, o[2]).turnY(yaw); if (s == 1) pose.scale(-1f, 1f, 1f); f.moving(wing, pose.turnZ(beat), rig, near) }
        }
        if (kit.detail >= 1) motes(f, t, 24 + 22 * kit.detail, dust, 4.4f, 9f, 1.5f, 15f, kit.gold, 0xFFF4DC, rise = 0.04f, a = 0.75f * k)
    }

    private fun fly(t: Float, i: Int, r: FloatArray) {
        val a = t * 0.24f + i * 0.8f
        r[0] = 1.5f * sin(a) + 0.25f * sin(a * 2.7f); r[1] = 6.4f + 0.9f * sin(a * 0.8f + i) + (i % 3) * 0.35f; r[2] = 9f + 4.6f * cos(a)
    }
}
