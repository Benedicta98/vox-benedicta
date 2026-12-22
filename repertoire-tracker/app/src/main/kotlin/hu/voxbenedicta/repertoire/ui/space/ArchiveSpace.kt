package hu.voxbenedicta.repertoire.ui.space

import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * The Celestial Archive: a tall library under an open vault. Books stand in two storeys on
 * both sides, a gallery runs along them, a golden armillary sphere turns over the aisle and
 * the rarest volumes fly by themselves.
 */
internal class ArchiveSpace(kit: SpaceKit) : Space(kit) {
    private val hw = 2.3f
    private val bay = 3.2f
    private val bays = if (kit.detail >= 2) 8 else 6
    private val z0 = -3.2f
    private val zEnd get() = z0 + bays * bay
    private val candles = ArrayList<FloatArray>()
    private lateinit var ring: List<Mesh>
    private lateinit var globe: Mesh
    private lateinit var cover: Mesh
    private lateinit var leaf: Mesh
    private lateinit var sheet: Mesh
    private val pose = Pose()
    private val out = FloatArray(3)
    private val dust = seeds(90, 3)

    override val area = floatArrayOf(-0.8f, 0.8f, z0, 15f)
    override val seam get() = z0

    override fun build() {
        val dark = kit.dark
        val stone = art.stone(192, 0, 5, 0.3f)
        val wood = art.wood()
        val colors = listOf(0x7A2E2E, 0x2B3E70, 0x2F5642, 0x7C5C3A, 0x9A7C3E, 0x4A2F5E)
        val shelves = List(4) { art.books(256, 60, 20 + it, colors) }
        val floor = art.tile(256, 256) { w, h ->
            drawColor(0xFFB8BED0.toInt())
            val p = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG)
            val n = 256
            val px = IntArray(n * n) { i -> AtlasPainter.grey(0.62f + 0.38f * AtlasPainter.fbm((i % n) / 26f, (i / n) / 26f + 2f * AtlasPainter.fbm((i % n) / 60f, (i / n) / 60f, 4), 9)) }
            drawBitmap(android.graphics.Bitmap.createBitmap(px, n, n, android.graphics.Bitmap.Config.ARGB_8888), 0f, 0f, null)
            p.color = 0xFFFFD98A.toInt(); p.style = android.graphics.Paint.Style.STROKE; p.strokeWidth = 3f
            drawRect(6f, 6f, w - 6f, h - 6f, p); drawCircle(w / 2, h / 2, w * 0.36f, p); drawCircle(w / 2, h / 2, w * 0.31f, p)
            p.style = android.graphics.Paint.Style.FILL
            for (k in 0 until 8) {
                save(); rotate(45f * k, w / 2, h / 2)
                val len = if (k % 2 == 0) w * 0.3f else w * 0.19f
                drawPath(android.graphics.Path().apply { moveTo(w / 2, h / 2 - len); lineTo(w / 2 + 9f, h / 2); lineTo(w / 2, h / 2 + 4f); lineTo(w / 2 - 9f, h / 2); close() }, p)
                restore()
            }
        }
        val page = art.music(160, 208, 5)
        val leather = art.stone(96, 0, 33, 0.5f)
        val window = art.tile(256, 256) { w, h -> rose(w, h) }

        // ── light ──
        val lamps = ArrayList<Lamp>()
        for (k in 0 until 12) {
            val side = if (k % 2 == 0) -1f else 1f
            val z = z0 + bay * (1 + k / 2) + 0.0f
            if (z > zEnd - 0.5f) continue
            candles += floatArrayOf(side * (hw - 0.5f), 1.42f, z)
            if (k < kit.lit) lamps += Lamp(side * (hw - 0.62f), 1.75f, z, kit.lamp, 1.5f, 4.6f, 1 + k % 2)
        }
        lamps += Lamp(0f, 4.6f, 9.6f, mixRgb(kit.gold, 0xFFFFFF, 0.3f), 1.25f, 7.5f, 3)
        lamps += Lamp(0f, 4.6f, zEnd - 0.6f, kit.light.rgb, 1.7f * kit.light.power, 9f)
        rig = LightRig(
            skyRgb = if (dark) 0x6F8FD0 else 0xFFFFFF, groundRgb = if (dark) 0x3A2A1C else 0xD8C8A8, ambient = if (dark) 0.34f else 0.95f,
            sunX = 0.35f * kit.light.side, sunY = 0.7f, sunZ = 0.7f, sunRgb = kit.light.rgb, sun = if (dark) 0.22f * kit.light.power else 0.3f, lamps = lights(lamps),
        )
        fogTop = if (dark) 0x0A1226 else 0xF1EADB
        fogBottom = if (dark) 0x05070F else 0xE6DCC6
        fogNear = 7f; fogFar = 27f; fogMax = if (dark) 0.8f else 0.86f

        val oak = if (dark) 0x8A5A34 else 0xB98A5C
        val marble = if (dark) 0x4C567A else 0xEDE6D6
        val pale = if (dark) 0x8A86A0 else 0xF3ECDD
        val brass = kit.metal

        // ── floor ──
        body {
            tex = floor; bias = 3f
            for (b in 0 until bays) {
                val z = z0 + b * bay
                color = marble
                quad(-hw, 0f, z, hw, 0f, z, hw, 0f, z + bay, -hw, 0f, z + bay, 0f, 1f, 0f, if (b < 4) 8 else 4, if (b < 4) 9 else 4)
            }
        }
        // ── both walls ──
        for (side in intArrayOf(-1, 1)) for (b in 0 until bays) body {
            val z = z0 + b * bay
            val near = b < 5
            fun x(v: Float) = side * v
            // Pilaster with capital, base and a gilded band.
            put {
                at.move(x(hw - 0.12f), 0f, z)
                tex = stone; color = pale
                val e = 0.2f
                box(-e, 0f, -e, e, 0.35f, e, "lrft"); box(-0.14f, 0.35f, -0.14f, 0.14f, 6.1f, 0.14f, "lrf", ny = 4)
                tex = art.metal; color = brass
                box(-0.17f, 3.0f, -0.17f, 0.17f, 3.12f, 0.17f, "lrftb"); box(-0.17f, 0.35f, -0.17f, 0.17f, 0.43f, 0.17f, "lrft")
                tex = stone; color = pale
                box(-0.17f, 5.9f, -0.17f, 0.17f, 6.02f, 0.17f, "lrfb"); box(-0.23f, 6.02f, -0.23f, 0.23f, 6.25f, 0.23f, "lrfb")
            }
            val w0 = z + 0.14f
            val w1 = z + bay - 0.14f
            // The recess of the bookcase.
            fun wall(xx: Float, y0: Float, y1: Float, za: Float, zb: Float, nv: Int = 1) =
                quad(x(xx), y0, za, x(xx), y0, zb, x(xx), y1, zb, x(xx), y1, za, -side.toFloat(), 0f, 0f, 2, nv)
            tex = wood; color = dim(oak, 0.5f); bias = 0.5f
            wall(hw + 0.42f, 0f, 6f, w0, w1, 3)
            bias = 0f
            for (tier in 0..1) {
                val base = if (tier == 0) 0.25f else 3.3f
                val rows = 6
                val step = 0.45f
                for (s in 0..rows) {
                    val y = base + s * step
                    // The board, seen from the front and from above or below.
                    tex = wood; color = oak
                    quad(x(hw), y - 0.035f, w0, x(hw), y - 0.035f, w1, x(hw), y, w1, x(hw), y, w0, -side.toFloat(), 0f, 0f, 2, 1)
                    if (y < 2.4f) quad(x(hw), y, w0, x(hw), y, w1, x(hw + 0.42f), y, w1, x(hw + 0.42f), y, w0, 0f, 1f, 0f, 1, 1)
                    else quad(x(hw), y - 0.035f, w0, x(hw), y - 0.035f, w1, x(hw + 0.42f), y - 0.035f, w1, x(hw + 0.42f), y - 0.035f, w0, 0f, -1f, 0f, 1, 1)
                    if (s == rows) break
                    color = if (dark) 0xF0E6DA else 0xFFFFFF
                    val r = shelves[(b * 5 + s * 3 + tier + (if (side > 0) 2 else 0)) % shelves.size]
                    bias = 0.1f
                    quad(x(hw + 0.12f), y, w0, x(hw + 0.12f), y, w1, x(hw + 0.12f), y + step - 0.07f, w1, x(hw + 0.12f), y + step - 0.07f, w0, -side.toFloat(), 0f, 0f, 3, 1, r = r)
                    bias = 0f
                    // A few volumes stand proud of the row.
                    if (near && kit.detail >= 2 && (b + s * 2 + tier + side) % 3 == 0) {
                        val rn = kit.rnd(b * 100 + s * 10 + tier + side)
                        val bz = w0 + 0.3f + rn.nextFloat() * (bay - 1f)
                        val c = colors[rn.nextInt(colors.size)]
                        val th = 0.05f + rn.nextFloat() * 0.05f
                        val bh = 0.27f + rn.nextFloat() * 0.08f
                        val out0 = hw - 0.05f - rn.nextFloat() * 0.08f
                        tex = leather; color = mixRgb(c, 0xFFFFFF, 0.12f)
                        val xa = minOf(x(out0), x(hw + 0.12f)); val xb = maxOf(x(out0), x(hw + 0.12f))
                        box(xa, y, bz, xb, y + bh, bz + th, if (side < 0) "rtfk" else "ltfk")
                        tex = art.metal; color = brass
                        val g = x(out0 - 0.004f)
                        quad(g, y + bh * 0.72f, bz, g, y + bh * 0.72f, bz + th, g, y + bh * 0.78f, bz + th, g, y + bh * 0.78f, bz, -side.toFloat(), 0f, 0f)
                        quad(g, y + bh * 0.2f, bz, g, y + bh * 0.2f, bz + th, g, y + bh * 0.26f, bz + th, g, y + bh * 0.26f, bz, -side.toFloat(), 0f, 0f)
                    }
                }
            }
            // The gallery: a walkway with a brass rail.
            tex = wood; color = oak
            val gx = hw - 0.42f
            quad(x(gx), 3.12f, z, x(gx), 3.12f, z + bay, x(hw + 0.05f), 3.12f, z + bay, x(hw + 0.05f), 3.12f, z, 0f, -1f, 0f, 2, 1)
            quad(x(gx), 3.12f, z, x(gx), 3.12f, z + bay, x(gx), 3.28f, z + bay, x(gx), 3.28f, z, -side.toFloat(), 0f, 0f, 3, 1)
            tex = art.metal; color = brass
            quad(x(gx - 0.005f), 3.17f, z, x(gx - 0.005f), 3.17f, z + bay, x(gx - 0.005f), 3.2f, z + bay, x(gx - 0.005f), 3.2f, z, -side.toFloat(), 0f, 0f, 3, 1)
            tube(floatArrayOf(x(gx), 3.95f, z, x(gx), 3.95f, z + bay / 2, x(gx), 3.95f, z + bay), 5) { 0.024f }
            for (k in 0 until (if (near) 8 else 4)) {
                val bz = z + bay * (k + 0.5f) / (if (near) 8 else 4)
                put { at.move(x(gx), 3.28f, bz); lathe(floatArrayOf(0.02f, 0f, 0.012f, 0.1f, 0.035f, 0.3f, 0.012f, 0.5f, 0.018f, 0.66f), 5) }
            }
            // An arch closes the bay above the upper books.
            tex = stone; color = pale
            put {
                at.move(x(hw + 0.05f), 0f, z + bay / 2)
                at.turnY(if (side < 0) -PI_F / 2 else PI_F / 2)
                archWall(-bay / 2, bay / 2, 6.0f, 7.5f, bay / 2 - 0.16f, 6.02f, 1.25f, true, 0f, 10)
            }
            tex = art.metal; color = brass
            quad(x(hw + 0.03f), 7.46f, z, x(hw + 0.03f), 7.46f, z + bay, x(hw + 0.03f), 7.6f, z + bay, x(hw + 0.03f), 7.6f, z, -side.toFloat(), 0f, 0f, 2, 1)
        }
        // ── the ribs of the open vault ──
        for (b in 0..bays) body {
            tex = stone; color = pale
            run {
                val z = z0 + b * bay
                val arc = archCurve(hw - 0.05f, 6.25f, 3.1f, true, 14)
                val path = FloatArray(arc.size / 2 * 3) { i -> when (i % 3) { 0 -> arc[i / 3 * 2]; 1 -> arc[i / 3 * 2 + 1]; else -> z } }
                tube(path, 6) { 0.1f }
                if (b < bays) for (s in intArrayOf(-1, 1)) {
                    // Diagonal ribs, crossing over the middle of the bay.
                    val d = FloatArray(arc.size / 2 * 3) { i ->
                        val f = (i / 3) / (arc.size / 2 - 1f)
                        when (i % 3) { 0 -> s * arc[i / 3 * 2]; 1 -> arc[i / 3 * 2 + 1] + 0.25f * sin(f * PI_F); else -> z + bay * f }
                    }
                    color = dim(pale, 0.8f)
                    tube(d, 5) { 0.055f }
                    color = pale
                }
            }
            tex = art.metal; color = brass; glow = 0.25f
            if (b < bays) put { at.move(0f, 9.55f, z0 + (b + 0.5f) * bay); lathe(floatArrayOf(0.001f, -0.34f, 0.1f, -0.2f, 0.2f, -0.05f, 0.1f, 0.05f), 8) }
        }
        // ── the far window ──
        body {
            val z = zEnd
            tex = stone; color = pale
            archWall(-hw - 0.2f, hw + 0.2f, 0f, 10f, 1.75f, 5.6f, 2.5f, true, z, 12)
            panel(-1.75f, 0f, 1.75f, 1.9f, z)
            // The wall behind the rose, and the way out below it.
            color = dim(pale, 0.72f); bias = 0.6f
            panel(-1.8f, 1.9f, 1.8f, 8.2f, z + 0.3f, 3, 4); bias = 0f
            tex = window; color = 0xFFFFFF; glow = 1f; twoSided = true; bias = 0.2f
            put { at.move(0f, 5.2f, z + 0.1f); disc2(1.75f) }
            glow = 0.15f; tex = art.metal; color = brass; bias = 0f
            put { at.move(0f, 5.2f, z - 0.03f); at.turnX(PI_F / 2); torus(1.72f, 0.07f, 36, 6) }
            color = brass
            put { at.move(0f, 1.9f, z - 0.05f); box(-1.8f, -0.06f, -0.1f, 1.8f, 0.06f, 0.05f, "ftb") }
        }
        // ── candle stands ──
        body {
            for (c in candles) put {
                at.move(c[0], 0f, c[2])
                tex = art.metal; color = kit.metalDark
                lathe(floatArrayOf(0.17f, 0f, 0.15f, 0.04f, 0.04f, 0.1f, 0.025f, 0.35f, 0.05f, 0.45f, 0.022f, 0.55f, 0.02f, 1.0f, 0.06f, 1.1f, 0.1f, 1.16f, 0.02f, 1.17f), 8)
                tex = art.white; color = 0xF2E3C0; glow = 0.25f
                lathe(floatArrayOf(0.035f, 1.17f, 0.033f, 1.41f, 0.004f, 1.42f), 7)
                glow = 0f
            }
        }

        // ── what moves ──
        ring = listOf(1.05f, 0.9f, 0.75f).mapIndexed { i, r ->
            body(false) {
                tex = art.metal; color = brass
                put { torus(r, 0.03f, 44, 6) }
                color = mixRgb(brass, 0xFFFFFF, 0.25f)
                for (k in 0 until 12) put { at.turnY(TAU_F * k / 12); at.move(r, 0f, 0f); ball(if (k % 3 == 0) 0.055f else 0.03f, 6, 4) }
                if (i == 0) put { color = brass; at.turnX(PI_F / 2); torus(r + 0.09f, 0.022f, 44, 5) }
            }
        }
        globe = body(false) { tex = with(AtlasPainter) { art.planet(192, 96, listOf(0xFF10244A.toInt(), 0xFF1E5A78.toInt(), 0xFF2F9A94.toInt(), 0xFFE7C169.toInt()), 7, false) }; color = 0xFFFFFF; glow = 0.45f; ball(0.4f, 18, 12) }
        cover = body(false) { tex = leather; color = 0x8E3434; twoSided = true; quad(0f, 0f, -0.23f, 0f, 0f, 0.23f, 0.34f, 0f, 0.23f, 0.34f, 0f, -0.23f, 0f, 1f, 0f) }
        leaf = body(false) {
            tex = page; color = 0xFFFFFF; glow = 0.18f; twoSided = true
            // A block of leaves, curved up at the spine.
            val k = 5
            var a = -1; var c = -1
            for (i in 0..k) {
                val u = i / k.toFloat()
                val y = 0.045f * sin(u * PI_F * 0.9f) + 0.012f
                val p = vertex(u * 0.31f, y, -0.21f, 0f, 1f, 0f, page.u(u), page.v(1f))
                val q = vertex(u * 0.31f, y, 0.21f, 0f, 1f, 0f, page.u(u), page.v(0f))
                if (a >= 0) { triangle(a, p, q); triangle(a, q, c) }
                a = p; c = q
            }
        }
        sheet = body(false) { tex = page; color = 0xFFFFFF; glow = 0.2f; twoSided = true; quad(-0.11f, 0f, -0.15f, 0.11f, 0f, -0.15f, 0.11f, 0f, 0.15f, -0.11f, 0f, 0.15f, 0f, 1f, 0f, 3, 2) }
    }

    private fun android.graphics.Canvas.rose(w: Float, h: Float) {
        val c = w / 2
        val p = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG)
        val day = kit.light.rgb
        p.shader = android.graphics.RadialGradient(c, c, c, intArrayOf(-1, AtlasPainter.blend(day, 0xFFFFFF, 0.3f), AtlasPainter.shade(day, 0.75f), AtlasPainter.blend(AtlasPainter.shade(day, 0.4f), 0x1A3A80, 0.6f)), floatArrayOf(0f, 0.25f, 0.6f, 1f), android.graphics.Shader.TileMode.CLAMP)
        drawCircle(c, c, c, p)
        p.shader = null; p.style = android.graphics.Paint.Style.STROKE; p.color = 0xFF14100C.toInt(); p.strokeWidth = 5f
        for (r in listOf(0.24f, 0.62f, 0.97f)) drawCircle(c, c, c * r, p)
        p.strokeWidth = 3.4f
        for (k in 0 until 12) {
            save(); rotate(30f * k, c, c)
            drawLine(c, c - c * 0.24f, c, c - c * 0.62f, p); drawCircle(c, c - c * 0.79f, c * 0.155f, p)
            restore()
        }
        for (k in 0 until 6) { save(); rotate(60f * k, c, c); drawLine(c, c, c, c - c * 0.24f, p); restore() }
        check(h > 0)
    }

    private fun MeshBuilder.disc2(r: Float) {
        val s = 28
        val m = vertex(0f, 0f, 0f, 0f, 0f, -1f, tex.u(0.5f), tex.v(0.5f))
        var last = -1
        for (i in 0..s) {
            val a = TAU_F * i / s
            val p = vertex(cos(a) * r, sin(a) * r, 0f, 0f, 0f, -1f, tex.u(0.5f + 0.5f * cos(a)), tex.v(0.5f - 0.5f * sin(a)))
            if (last >= 0) triangle(m, last, p)
            last = p
        }
    }

    override fun stand(s: Station, cam: Camera3) {
        cam.fov = 1.28f
        when (s) {
            Station.UNIVERSE -> { cam.x = 0f; cam.y = 2.5f; cam.z = 0f; cam.yaw = 0f; cam.pitch = 0.2f }
            Station.WORKS -> { cam.x = -0.75f; cam.y = 2.1f; cam.z = 2.2f; cam.yaw = 0.27f; cam.pitch = 0.08f }
            Station.PRACTICE -> { cam.x = 0f; cam.y = 1.45f; cam.z = 1.2f; cam.yaw = 0f; cam.pitch = 0.12f }
            Station.NETWORK -> { cam.x = 0.7f; cam.y = 3.9f; cam.z = 3.4f; cam.yaw = -0.24f; cam.pitch = 0.12f }
            Station.PATH -> { cam.x = 0f; cam.y = 4.6f; cam.z = 1.4f; cam.yaw = 0f; cam.pitch = -0.06f }
            Station.DETAIL -> { cam.x = 0.8f; cam.y = 1.8f; cam.z = 4.2f; cam.yaw = -0.3f; cam.pitch = 0.1f }
            Station.FOCUS -> { cam.x = 0f; cam.y = 1.7f; cam.z = 6.5f; cam.yaw = 0f; cam.pitch = 0.05f }
        }
    }

    override fun live(f: Frame3, t: Float) {
        val dark = kit.dark
        val k = if (dark) 1f else 0.45f
        // Light from the far window and over the floor.
        f.glow(0f, 5.2f, zEnd - 0.2f, 5.2f, kit.light.rgb, 0.5f * kit.light.power * k, art.glow, hazy = false)
        val s = 0.75f + 0.25f * sin(t * 0.21f)
        for (i in -1..1) {
            val x = i * 0.95f
            shaft[0] = x - 0.45f; shaft[1] = 6.4f; shaft[2] = zEnd - 0.3f
            shaft[3] = x + 0.45f; shaft[4] = 6.4f; shaft[5] = zEnd - 0.3f
            shaft[6] = x * 1.4f + 0.9f; shaft[7] = 0.05f; shaft[8] = 7f
            shaft[9] = x * 1.4f - 0.9f; shaft[10] = 0.05f; shaft[11] = 7f
            f.beam(shaft, kit.light.rgb, 0.2f * s * k * kit.light.power, 0.2f * s * k * kit.light.power, 0.12f * k, 0.12f * k, art.shaft)
        }
        // The armillary sphere.
        val cy = 4.6f + 0.08f * sin(t * 0.5f)
        val cz = 9.6f
        f.moving(ring[0], pose.reset().move(0f, cy, cz).turnZ(0.4f).turnX(t * 0.16f + 0.5f), rig, glow = 0.25f)
        f.moving(ring[1], pose.reset().move(0f, cy, cz).turnX(1.1f).turnZ(-t * 0.23f), rig, glow = 0.25f)
        f.moving(ring[2], pose.reset().move(0f, cy, cz).turnZ(t * 0.31f).turnX(0.7f), rig, glow = 0.3f)
        f.moving(globe, pose.reset().move(0f, cy, cz).turnZ(0.41f).turnY(t * 0.12f), rig)
        f.glow(0f, cy, cz, 2.3f, kit.gold, 0.32f * k, art.glow)
        // Candles.
        for ((i, c) in candles.withIndex()) {
            flame(f, c[0], c[1], c[2], t, i, i < kit.lit)
            // Their light on the polished floor.
            if (i < kit.lit) f.glow(c[0], 0.02f, c[2] - 0.1f, 0.42f, kit.lamp, 0.2f * k, art.glow, stretch = 2.1f)
        }
        // Flying books, one behind the other around the sphere.
        val flock = if (kit.detail >= 2) 7 else if (kit.detail == 1) 4 else 2
        for (i in 0 until flock) book(f, t, i)
        // Loose leaves, sinking and turning.
        for (i in 0 until flock) {
            val fall = ((i * 0.137f + t * 0.021f * (0.7f + 0.1f * i)) % 1f)
            val x = 1.2f * sin(i * 2.4f + t * 0.17f)
            pose.reset().move(x, 8.5f * (1f - fall), 4.5f + (i * 1.7f) % 9f).turnY(t * 0.3f + i).turnX(0.6f * sin(t * 0.9f + i)).turnZ(0.5f * cos(t * 0.7f + i))
            f.moving(sheet, pose, rig, sin(fall * PI_F) * f.clear(pose.x(0f, 0f, 0f), pose.y(0f, 0f, 0f), pose.z(0f, 0f, 0f)))
        }
        if (kit.detail >= 1) motes(f, t, 20 + 22 * kit.detail, dust, 4.2f, 8f, 1.5f, 13f, kit.gold, kit.teal, a = 0.7f * k)
    }

    private val shaft = FloatArray(12)

    private fun way(t: Float, i: Int, o: FloatArray) {
        val a = t * 0.17f + i * 0.9f
        val r = 1.35f + 0.25f * sin(a * 1.7f + i)
        o[0] = r * sin(a)
        o[1] = 3.4f + 0.42f * i % 3f + 0.5f * sin(a * 2.3f + i * 1.3f)
        o[2] = 8.4f + 3.1f * cos(a) + 0.2f * i
    }

    private val ahead = FloatArray(3)

    private fun book(f: Frame3, t: Float, i: Int) {
        way(t, i, out); way(t + 0.1f, i, ahead)
        val dx = ahead[0] - out[0]; val dy = ahead[1] - out[1]; val dz = ahead[2] - out[2]
        val yaw = atan2(dx, dz)
        val climb = -atan2(dy, sqrt(dx * dx + dz * dz)) * 0.8f
        val beat = sin(t * (3.1f + 0.3f * (i % 3)) + i * 1.7f)
        val open = 0.35f + 0.55f * beat
        val y = out[1] - 0.05f * beat
        val near = f.clear(out[0], y, out[2])
        val c = when (i % 4) { 0 -> 0xFFFFFF; 1 -> 0x7FA0FF; 2 -> 0x8FE0B0; else -> 0xFFD890 }
        for (s in 0..1) {
            pose.reset().move(out[0], y, out[2]).turnY(yaw).turnX(climb)
            if (s == 1) pose.turnY(PI.toFloat())
            pose.turnZ(open)
            f.moving(cover, pose, rig, near, tint = c)
            pose.move(0.004f, 0.012f, 0f)
            f.moving(leaf, pose, rig, near, bias = if (open > 1.2f) 0.1f else -0.12f)
        }
        f.glow(out[0], y + 0.1f, out[2], 0.55f, kit.gold, 0.2f * (if (kit.dark) 1f else 0.4f), art.glow)
    }
}
