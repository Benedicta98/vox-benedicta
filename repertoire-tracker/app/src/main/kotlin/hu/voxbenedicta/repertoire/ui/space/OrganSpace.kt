package hu.voxbenedicta.repertoire.ui.space

import android.graphics.Paint
import android.graphics.Path
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

/**
 * The Sacred Resonance: before a great organ. Its towers of pipes rise to the vault; the
 * ones the musician has woken sing, their sound goes up as light and spreads in rings
 * through the hall.
 */
internal class OrganSpace(kit: SpaceKit) : Space(kit) {
    private val hw = 2.75f
    private val zo = 11.2f
    private val pose = Pose()
    private val dust = seeds(80, 9)
    private val singers = ArrayList<FloatArray>()
    private lateinit var keyboardGlow: FloatArray

    override val area = floatArrayOf(-1.2f, 1.2f, -3f, 7.4f)
    override val seam get() = -3f
    override val open get() = false

    override fun hold(cam: Camera3) { super.hold(cam); if (cam.z > 6.4f) cam.y = cam.y.coerceAtLeast(2.1f) }

    override fun memoryAt(a: Float, b: Float, c: Float, o: FloatArray) { o[0] = (a - 0.5f) * 3.6f; o[1] = 5.2f + b * 3.6f; o[2] = 4f + c * 6f }

    override fun build() {
        val dark = kit.dark
        val stone = art.stone(256, 6, 25, 0.24f)
        val smooth = art.stone(128, 0, 26, 0.24f)
        val wood = art.wood(160, 12)
        val carve = art.tile(192, 96) { w, h ->
            drawColor(0xFF6A3E22.toInt())
            val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 4.5f; color = 0xFFFFD27A.toInt(); strokeCap = Paint.Cap.ROUND }
            for (s in 0..1) {
                save(); if (s == 1) scale(-1f, 1f, w / 2, 0f)
                drawPath(Path().apply { moveTo(w / 2, h * 0.86f); cubicTo(w * 0.3f, h * 0.9f, w * 0.14f, h * 0.7f, w * 0.2f, h * 0.42f); cubicTo(w * 0.25f, h * 0.2f, w * 0.42f, h * 0.3f, w * 0.36f, h * 0.5f); cubicTo(w * 0.32f, h * 0.62f, w * 0.25f, h * 0.55f, w * 0.28f, h * 0.46f) }, p)
                drawPath(Path().apply { moveTo(w * 0.2f, h * 0.5f); cubicTo(w * 0.1f, h * 0.36f, w * 0.06f, h * 0.2f, w * 0.03f, h * 0.12f) }, p)
                restore()
            }
            p.style = Paint.Style.FILL; drawCircle(w / 2, h * 0.36f, 9f, p); drawRect(0f, 0f, w, 5f, p); drawRect(0f, h - 5f, w, h, p)
        }
        val pipe = art.tile(64, 256) { w, h ->
            // Tin: bright, with the cloudy pattern of the casting and a gilded mouth.
            val px = IntArray(64 * 256) { i ->
                val u = (i % 64) / 63f; val v = (i / 64) / 255f
                val s = 0.42f + 0.62f * kotlin.math.exp(-((u - 0.34f) * (u - 0.34f)) / 0.02f) + 0.25f * kotlin.math.exp(-((u - 0.8f) * (u - 0.8f)) / 0.012f)
                AtlasPainter.grey((s * (0.92f + 0.16f * (AtlasPainter.fbm(u * 6f, v * 22f, 5) - 0.5f))).coerceIn(0f, 1f))
            }
            drawBitmap(android.graphics.Bitmap.createBitmap(px, 64, 256, android.graphics.Bitmap.Config.ARGB_8888), 0f, 0f, null)
            check(w > 0 && h > 0)
        }
        val keys = art.tile(256, 32) { w, h ->
            drawColor(0xFFF6EEDC.toInt())
            val p = Paint(); val n = 36
            p.color = 0xFF8A7A66.toInt(); for (i in 1 until n) drawRect(i * w / n - 0.6f, 0f, i * w / n + 0.6f, h, p)
            p.color = 0xFF15100C.toInt(); for (i in 0 until n) if (i % 7 != 2 && i % 7 != 6) drawRect((i + 0.68f) * w / n, 0f, (i + 1.32f) * w / n, h * 0.6f, p)
        }
        val glassHues = listOf(0xFFB82A4A.toInt(), 0xFF3A3AC0.toInt(), 0xFFF0B850.toInt(), 0xFF7A3AC8.toInt())
        val lancet = art.tile(96, 256) { w, h -> with(AtlasPainter) { glass(w, h, glassHues, 9, 3) } }
        val sheet = art.music(128, 96, 41, 3)
        val web = if (dark) starry(192, 0xFF1C0C30.toInt(), 0xFF43246A.toInt()) else starry(192, 0xFFDCCCEC.toInt(), 0xFFF4ECFA.toInt())

        val rose = 0xE8487A
        val round = art.tile(256, 256) { w, h ->
            val c = w / 2
            val p = Paint(Paint.ANTI_ALIAS_FLAG)
            p.shader = android.graphics.RadialGradient(c, c, c, intArrayOf(-1, 0xFFFFE2A0.toInt(), 0xFFE0609A.toInt(), 0xFF5A2A9A.toInt()), floatArrayOf(0f, 0.3f, 0.68f, 1f), android.graphics.Shader.TileMode.CLAMP)
            drawCircle(c, c, c, p); p.shader = null
            p.style = Paint.Style.STROKE; p.color = 0xFF150A1A.toInt()
            for ((r, s) in listOf(0.97f to 9f, 0.7f to 6f, 0.3f to 6f)) { p.strokeWidth = s; drawCircle(c, c, c * r, p) }
            p.strokeWidth = 5f
            for (k in 0 until 12) { save(); rotate(30f * k, c, c); drawLine(c, c - c * 0.3f, c, c - c * 0.7f, p); drawCircle(c, c - c * 0.835f, c * 0.13f, p); restore() }
            for (k in 0 until 6) { save(); rotate(60f * k, c, c); drawCircle(c, c - c * 0.16f, c * 0.13f, p); restore() }
            check(h > 0)
        }
        val lamps = arrayListOf(
            Lamp(0f, 2.6f, zo - 2.6f, kit.lamp, 1.7f, 5.5f, 1), Lamp(-1.9f, 2.6f, zo - 3.2f, kit.lamp, 1.35f, 5f, 2), Lamp(1.9f, 2.6f, zo - 3.2f, kit.lamp, 1.35f, 5f, 1),
            Lamp(-2f, 7.4f, zo - 2.6f, mixRgb(kit.violet, rose, 0.4f), 1.5f, 6f, 3), Lamp(2f, 7.4f, zo - 2.6f, mixRgb(kit.light.rgb, 0x6A8AFF, 0.4f), 1.4f, 6f, 3),
            Lamp(0f, 9.4f, zo - 2.2f, mixRgb(kit.light.rgb, kit.gold, 0.5f), 1.5f, 6.5f),
            Lamp(-2f, 2.4f, 3f, kit.lamp, 1.2f, 4.5f, 2), Lamp(2f, 2.4f, 3f, kit.lamp, 1.2f, 4.5f, 1),
        )
        rig = LightRig(if (dark) 0x9A7AC0 else 0xFFFFFF, if (dark) 0x4A2C34 else 0xE8D8D0, if (dark) 0.36f else 0.84f, 0.2f, 0.7f, -0.8f, kit.light.rgb, if (dark) 0.26f else 0.3f, lights(lamps))
        fogTop = if (dark) 0x1E0E26 else 0xF6EEF6; fogBottom = if (dark) 0x0E0714 else 0xEEE2E6
        fogNear = 6f; fogFar = 27f; fogMax = 0.7f

        val pale = if (dark) 0x84708E else 0xF2EAEC
        val oak = if (dark) 0x7E4A2C else 0xBC8656
        val brass = kit.metal

        // ── the hall ──
        for (b in 0 until 5) body {
            val z = -3f + b * 3.2f
            tex = smooth; bias = 3f
            for (i in 0 until 6) for (j in 0 until 3) {
                val x0 = -hw - 0.2f + i * (2 * hw + 0.4f) / 6; val x1 = x0 + (2 * hw + 0.4f) / 6
                val za = z + j * 3.2f / 3; val zb = za + 3.2f / 3
                color = if (dark) (if ((i + j + b) % 2 == 0) 0x5A3A4E else 0x2E2238) else (if ((i + j + b) % 2 == 0) 0xF0E2DE else 0xCFBCC8)
                quad(x0, 0f, za, x1, 0f, za, x1, 0f, zb, x0, 0f, zb, 0f, 1f, 0f)
            }
            bias = 0f
            for (side in intArrayOf(-1, 1)) {
                put {
                    at.move(side * hw, 0f, z)
                    tex = smooth; color = pale
                    lathe(floatArrayOf(0.4f, 0f, 0.4f, 0.24f, 0.26f, 0.38f, 0.24f, 0.44f, 0.22f, 6.4f), 10)
                    tex = art.metal; color = brass
                    lathe(floatArrayOf(0.24f, 6.3f, 0.3f, 6.4f, 0.27f, 6.5f, 0.44f, 6.8f, 0.46f, 6.95f), 12); lathe(floatArrayOf(0.25f, 0.44f, 0.29f, 0.5f, 0.25f, 0.56f), 10)
                }
                put {
                    at.move(side * (hw + 0.1f), 0f, z + 1.6f); at.turnY(if (side < 0) -PI_F / 2 else PI_F / 2)
                    tex = stone; color = pale; bias = 0.3f
                    archWall(-1.6f, 1.6f, 0f, 7.0f, 0.75f, 4.7f, 1.4f, true, 0f, 10)
                    tex = lancet; color = 0xFFFFFF; glow = if (dark) 0.75f else 0.95f; bias = 0.45f
                    archFace(0.75f, 1.7f, 4.7f, 1.4f, true, 0.15f, 10)
                    glow = 0f; tex = stone; color = dim(pale, 0.7f); panel(-0.75f, 0f, 0.75f, 1.7f, 0.12f)
                    bias = 0f; tex = smooth; color = pale; box(-0.03f, 1.7f, 0.02f, 0.03f, 6f, 0.14f, "lrf")
                }
            }
            tex = smooth; color = pale
            vault(archCurve(hw - 0.05f, 6.9f, 3.9f, true, 14), z, 3.2f, web, 0xFFFFFF, smooth, pale, if (dark) 0.3f else 0.6f)
        }
        // ── the west wall behind the organ and its round window ──
        body {
            tex = stone; color = dim(pale, 0.8f); bias = 1f
            panel(-hw, 0f, hw, 11f, zo + 1.4f, 5, 8)
            tex = round; color = 0xFFFFFF; glow = 1f; bias = 0.6f
            put {
                at.move(0f, 8.7f, zo + 1.3f)
                val m = vertex(0f, 0f, 0f, 0f, 0f, -1f, tex.u(0.5f), tex.v(0.5f)); var last = -1
                for (i in 0..36) { val a = TAU_F * i / 36; val v = vertex(cos(a) * 1.5f, sin(a) * 1.5f, 0f, 0f, 0f, -1f, tex.u(0.5f + 0.5f * cos(a)), tex.v(0.5f - 0.5f * sin(a))); if (last >= 0) triangle(m, last, v); last = v }
            }
        }
        // ── the organ: podium, console, case ──
        body {
            tex = smooth; color = pale
            for (s in 0 until 4) box(-2.4f + 0.16f * s, 0.15f * s, zo - 4.4f + 0.34f * s, 2.4f - 0.16f * s, 0.15f * (s + 1), if (s == 3) zo else zo - 4.04f + 0.34f * s, "tflr", nz = if (s == 3) 6 else 1, nx = 6)
            tex = wood; color = oak; bias = 0.35f
            box(-2.45f, 0.6f, zo - 0.7f, 2.45f, 2.7f, zo + 0.6f, "flr", ny = 3, nx = 5); bias = 0f
            tex = carve; color = 0xFFFFFF
            for (k in 0 until 5) panel(-2.35f + k * 0.94f, 1.9f, -1.41f + k * 0.94f - 0.06f, 2.5f, zo - 0.712f, 2, 1)
            tex = art.metal; color = brass
            box(-2.55f, 2.7f, zo - 0.8f, 2.55f, 2.8f, zo + 0.6f, "flrtb"); box(-2.5f, 1.78f, zo - 0.73f, 2.5f, 1.83f, zo - 0.7f, "f")
            // The console with four manuals.
            tex = wood; color = dim(oak, 1.1f)
            box(-0.85f, 0.6f, zo - 1.9f, 0.85f, 1.35f, zo - 0.7f, "flrt"); box(-0.95f, 1.35f, zo - 1.5f, -0.75f, 2.1f, zo - 0.7f, "flrt"); box(0.75f, 1.35f, zo - 1.5f, 0.95f, 2.1f, zo - 0.7f, "flrt")
            box(-0.95f, 2.1f, zo - 1.55f, 0.95f, 2.16f, zo - 0.7f, "flrtb")
            tex = keys; color = 0xFFFFFF; glow = 0.2f
            for (m in 0 until 4) { val y = 1.36f + m * 0.085f; val z = zo - 1.86f + m * 0.16f; quad(-0.72f, y, z, 0.72f, y, z, 0.72f, y + 0.02f, z + 0.15f, -0.72f, y + 0.02f, z + 0.15f, 0f, 1f, -0.3f, 4, 1) }
            tex = sheet; glow = 0.35f; panel(-0.34f, 1.74f, 0.34f, 2.06f, zo - 1.2f, 2, 1)
            glow = 0f; tex = wood; color = oak
            box(-0.62f, 1.0f, zo - 2.75f, 0.62f, 1.07f, zo - 2.42f, "flrtbk"); for (x in floatArrayOf(-0.56f, 0.5f)) box(x, 0.45f, zo - 2.72f, x + 0.06f, 1.0f, zo - 2.46f, "flr")
        }
        // Towers and flats: x, half width, foot, height of the longest pipe, number of pipes, shape.
        class Field(val x: Float, val half: Float, val foot: Float, val tall: Float, val n: Int, val shape: Int, val bulge: Float)
        val fields = listOf(
            Field(0f, 0.55f, 2.95f, 5.3f, 7, 0, 0.42f), Field(-1.02f, 0.4f, 2.9f, 3.3f, 7, 1, 0f), Field(1.02f, 0.4f, 2.9f, 3.3f, 7, 2, 0f),
            Field(-1.92f, 0.45f, 2.95f, 6.3f, 5, 0, 0.4f), Field(1.92f, 0.45f, 2.95f, 6.3f, 5, 0, 0.4f),
        )
        for (fd in fields) body {
            val w = fd.half * 2 / fd.n
            tex = pipe
            var top = 0f
            for (i in 0 until fd.n) {
                val u = (i + 0.5f) / fd.n
                val x = fd.x - fd.half + u * 2 * fd.half
                val mid = 1f - abs(u - 0.5f) * 2
                val len = when (fd.shape) { 0 -> fd.tall * (0.74f + 0.26f * mid); 1 -> fd.tall * (1.0f - 0.42f * u); else -> fd.tall * (0.58f + 0.42f * u) }
                val z = zo - 0.35f - fd.bulge * sin(u * PI_F)
                val r = w * 0.47f
                val foot = 0.42f + 0.1f * mid
                put {
                    at.move(x, fd.foot, z)
                    color = if (dark) 0xC8C4E0 else 0xFFFFFF
                    // Half a turn is enough: nobody sees the back.
                    lathe(floatArrayOf(r * 0.3f, 0f, r, foot, r, foot + 0.02f, r, len, r * 0.96f, len), 8, PI_F, TAU_F)
                    // The mouth.
                    tex = art.metal; color = brass; glow = 0.15f
                    val a = vertex(-r * 0.62f, foot + 0.02f, -r * 0.98f, 0f, 0f, -1f, tex.u(0.2f), tex.v(0f)); val b = vertex(r * 0.62f, foot + 0.02f, -r * 0.98f, 0f, 0f, -1f, tex.u(0.3f), tex.v(0f)); val c = vertex(0f, foot + 0.34f + r, -r * 1.05f, 0f, 0f, -1f, tex.u(0.25f), tex.v(1f)); triangle(a, b, c)
                    glow = 0f; tex = art.white; color = 0x0C0710
                    panel(-r * 0.6f, foot - 0.02f, r * 0.6f, foot + 0.035f, -r * 1.02f)
                    tex = pipe
                }
                top = maxOf(top, len)
                if (fd.shape == 0 || i % 2 == 0) singers += floatArrayOf(x, fd.foot + foot + 0.05f, z - r, fd.foot + len, r)
            }
            // The case around the field, its cornice and crown.
            tex = wood; color = oak
            val e = fd.half + 0.06f
            val zf = zo - 0.42f
            for (s in intArrayOf(-1, 1)) { val x = fd.x + s * e; box(x - 0.05f, 2.8f, zf - 0.08f, x + 0.05f, fd.foot + top + 0.25f, zo + 0.4f, "flr", ny = 3) }
            bias = 0.6f; color = dim(oak, 0.35f); panel(fd.x - e, 2.8f, fd.x + e, fd.foot + top + 0.2f, zo + 0.2f, 1, 3); bias = 0f
            val yc = fd.foot + top + 0.2f
            tex = art.metal; color = brass
            put { at.move(fd.x, yc, zo - 0.35f); if (fd.shape == 0) { lathe(floatArrayOf(e, 0f, e + 0.09f, 0.07f, e + 0.12f, 0.16f, e * 0.9f, 0.18f), 12, PI_F, TAU_F); at.scale(1f, 1f, 0.9f) } else box(-e - 0.05f, 0f, -0.12f, e + 0.05f, 0.12f, 0.4f, "flrtb") }
            tex = carve; color = 0xFFFFFF
            if (fd.shape == 0) {
                put { at.move(fd.x, yc + 0.16f, zo - 0.55f); panel(-e * 0.95f, 0f, e * 0.95f, 0.42f) }
                tex = art.metal; color = brass; glow = 0.2f
                put { at.move(fd.x, yc + 0.56f, zo - 0.55f); lathe(floatArrayOf(0.09f, 0f, 0.12f, 0.06f, 0.04f, 0.12f, 0.09f, 0.24f, 0.05f, 0.36f, 0.002f, 0.62f), 8) }
            } else {
                // The veil: carving that follows the pipes.
                put { at.move(fd.x, yc - 0.04f, zo - 0.5f); panel(-e, 0f, e, 0.34f) }
            }
        }
        // Horizontal trumpets over the console.
        body {
            tex = art.metal; color = brass
            for (i in 0 until 9) put {
                at.move(-0.96f + i * 0.24f, 2.98f, zo - 0.72f); at.turnX(-PI_F / 2 + 0.1f)
                lathe(floatArrayOf(0.02f, 0f, 0.03f, 0.55f, 0.055f, 0.85f, 0.1f, 1.0f + 0.1f * (i % 2)), 8)
            }
        }
        // Candle holders at the steps.
        body {
            for (s in intArrayOf(-1, 1)) for (g in 0..1) put {
                at.move(s * 2.05f, 0f, if (g == 0) 3f else zo - 4.7f)
                tex = art.metal; color = kit.metalDark
                lathe(floatArrayOf(0.2f, 0f, 0.06f, 0.1f, 0.03f, 0.8f, 0.07f, 0.9f, 0.03f, 1.0f, 0.03f, 1.6f, 0.14f, 1.7f), 8)
                tex = art.white; color = 0xF6E6C4; glow = 0.3f; lathe(floatArrayOf(0.045f, 1.7f, 0.045f, 2.2f, 0.004f, 2.21f), 7); glow = 0f
            }
        }
        keyboardGlow = floatArrayOf(0f, 1.5f, zo - 1.6f)
        // The twelve that belong to the musician: spread evenly over the front.
        val pick = List(12) { singers[(it * 5 + 2) % singers.size] }
        singers.clear(); singers += pick
    }

    override fun stand(s: Station, cam: Camera3) {
        cam.fov = 1.22f; cam.x = 0f; cam.y = 1.7f; cam.z = 0f; cam.yaw = 0f; cam.pitch = 0.3f
        when (s) {
            Station.UNIVERSE -> { cam.y = 1.8f; cam.z = -0.4f; cam.pitch = 0.27f }
            Station.WORKS -> { cam.x = -0.9f; cam.z = 2f; cam.yaw = 0.2f; cam.pitch = 0.28f }
            Station.PRACTICE -> { cam.y = 1.9f; cam.z = 3.4f; cam.pitch = 0.2f }
            Station.NETWORK -> { cam.x = 0.9f; cam.y = 3.4f; cam.z = 1.6f; cam.yaw = -0.18f; cam.pitch = 0.24f }
            Station.PATH -> { cam.y = 4.6f; cam.z = 0.6f; cam.pitch = 0.08f }
            Station.DETAIL -> { cam.x = 1.2f; cam.z = 3.6f; cam.yaw = -0.22f; cam.pitch = 0.34f }
            Station.FOCUS -> { cam.y = 2.5f; cam.z = 5.2f; cam.pitch = 0.32f }
        }
    }

    private val ray = FloatArray(12)

    override fun live(f: Frame3, t: Float) {
        val k = if (kit.dark) 1f else 0.42f
        // Light from the side windows.
        val side = if (kit.light.side >= 0) 1f else -1f
        for (b in 1 until 4) {
            val z = -1.4f + b * 3.2f
            val a = (0.16f + 0.05f * sin(t * 0.2f + b)) * k * (0.4f + 0.6f * kit.light.power)
            ray[0] = side * hw; ray[1] = 6f; ray[2] = z - 0.6f; ray[3] = side * hw; ray[4] = 6f; ray[5] = z + 0.6f
            ray[6] = -side * 1.8f; ray[7] = 0.02f; ray[8] = z - 0.7f; ray[9] = -side * 1.8f; ray[10] = 0.02f; ray[11] = z - 2.1f
            f.beam(ray, mixRgb(kit.light.rgb, if (b % 2 == 0) kit.violet else 0xFF6A8A, 0.45f), a, a, a * 0.5f, a * 0.5f, art.shaft)
        }
        // The singing pipes: breath of light at the mouth, sound rising from the top.
        for ((i, p) in singers.withIndex()) {
            if (i >= kit.lit) continue
            val v = 0.55f + 0.45f * sin(t * (0.5f + 0.07f * (i % 5)) + i * 1.7f)
            val c = when (i % 3) { 0 -> kit.gold; 1 -> mixRgb(kit.violet, 0xFFFFFF, 0.2f); else -> kit.teal }
            f.glow(p[0], p[1], p[2] - 0.03f, 0.42f, c, 0.55f * v * k, art.glow)
            val hgt = 1.7f + v
            ray[0] = p[0] + p[4] * 1.8f; ray[1] = p[3] + hgt; ray[2] = p[2]; ray[3] = p[0] - p[4] * 1.8f; ray[4] = p[3] + hgt; ray[5] = p[2]
            ray[6] = p[0] - p[4]; ray[7] = p[3]; ray[8] = p[2]; ray[9] = p[0] + p[4]; ray[10] = p[3]; ray[11] = p[2]
            // The shaft picture fades towards its foot: here that is the far, upper end.
            f.beam(flip(ray), c, 0.75f * v * k, 0.75f * v * k, 0.3f * v * k, 0.3f * v * k, art.shaft)
            val u = (t * 0.16f + i * 0.29f) % 1f
            f.glow(p[0] + 0.35f * sin(t * 0.9f + i) * u, p[3] + 0.2f + u * 2.6f, p[2] - 1.6f * u, 0.17f + 0.12f * u, c, 0.95f * sin(u * PI_F) * k, art.notes[i % 3], turn = 0.25f * sin(t * 0.8f + i))
        }
        // Rings of sound through the hall.
        for (i in 0 until 3) {
            val u = (t * 0.085f + i / 3f) % 1f
            val r = 0.4f + u * 2.6f
            ring(f, 0f, 5.4f, zo - 0.9f - u * 8f, r, 0.05f + 0.05f * u, mixRgb(kit.gold, kit.violet, u), 0.6f * sin(u * PI_F) * k)
        }
        f.glow(0f, 8.7f, zo + 1.2f, 3.2f, mixRgb(kit.light.rgb, 0xFFB0D0, 0.5f), 0.35f * k, art.glow, hazy = false)
        f.glow(0f, 5.6f, zo - 1f, 3.4f, mixRgb(kit.gold, kit.violet, 0.3f + 0.2f * sin(t * 0.13f)), 0.2f * k, art.glow)
        f.glow(keyboardGlow[0], keyboardGlow[1], keyboardGlow[2], 0.8f, kit.lamp, 0.35f * k, art.glow)
        for (s in intArrayOf(-1, 1)) for (g in 0..1) flame(f, s * 2.05f, 2.2f, if (g == 0) 3f else zo - 4.7f, t, g * 2 + s, size = 0.11f)
        if (kit.detail >= 1) motes(f, t, 20 + 20 * kit.detail, dust, 5f, 9f, 1.8f, 11f, 0xFFE7B0, 0xFFB3D1, rise = 0.06f, a = 0.8f * k)
    }

    private val turned = FloatArray(12)

    /** The same sheet with its foot and head exchanged. */
    private fun flip(r: FloatArray): FloatArray { for (i in 0 until 6) { turned[i] = r[6 + i]; turned[6 + i] = r[i] }; return turned }
}
