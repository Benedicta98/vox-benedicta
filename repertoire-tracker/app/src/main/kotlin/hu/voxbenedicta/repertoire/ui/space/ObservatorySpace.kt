package hu.voxbenedicta.repertoire.ui.space

import android.graphics.Paint
import kotlin.math.cos
import kotlin.math.sin

/**
 * The Midnight Observatory: a round chamber under a ribbed dome, open along one slit to the
 * real sky. A brass refractor follows a star, planets circle it on their rings and the
 * constellations on the dome light up with the musician's work.
 */
internal class ObservatorySpace(kit: SpaceKit) : Space(kit) {
    private val rad = 4.7f
    private val wall = 3.4f
    private val cz = 5.4f
    private val segs = 24
    private lateinit var tube: Mesh
    private lateinit var fork: Mesh
    private lateinit var orbits: List<Mesh>
    private lateinit var planets: List<Mesh>
    private lateinit var globe: Mesh
    private val pose = Pose()
    private val dust = seeds(60, 5)
    private val figure = FloatArray(12 * 3)

    private fun open(i: Int) = i == 5 || i == 6

    override val area = floatArrayOf(-3.4f, 3.4f, 1.1f, 9.6f)
    override val open get() = false

    override fun hold(cam: Camera3) {
        super.hold(cam)
        // Around the pier and inside the wall.
        val dx = cam.x; val dz = cam.z - cz
        val d = kotlin.math.sqrt(dx * dx + dz * dz).coerceAtLeast(0.01f)
        val k = d.coerceIn(1.7f, rad - 0.55f) / d
        cam.x = dx * k; cam.z = cz + dz * k
    }

    override fun memoryAt(a: Float, b: Float, c: Float, o: FloatArray) {
        val w = PI_F * (0.12f + 0.76f * a); val r = 2.4f + 1.4f * c
        o[0] = cos(w) * r; o[1] = 4.4f + b * 2.4f; o[2] = cz + sin(w) * r * 0.8f
    }

    override fun build() {
        val dark = kit.dark
        val stone = art.stone(192, 6, 8, 0.3f)
        val wood = art.wood(128, 6)
        val dome = art.tile(256, 256) { w, h ->
            drawColor(0xFFFFFFFF.toInt())
            val r = kit.rnd(4)
            val p = Paint(Paint.ANTI_ALIAS_FLAG)
            val c0 = if (dark) 0xFF101B48.toInt() else 0xFF8FA6E0.toInt(); val c1 = if (dark) 0xFF2C4390.toInt() else 0xFFD2DDF8.toInt()
            val px = IntArray(256 * 256) { i -> AtlasPainter.blend(c0, c1, AtlasPainter.fbm((i % 256) / 40f, (i / 256) / 40f, 12)) }
            drawBitmap(android.graphics.Bitmap.createBitmap(px, 256, 256, android.graphics.Bitmap.Config.ARGB_8888), 0f, 0f, null)
            p.color = 0xFFFFE2A0.toInt(); p.strokeWidth = 2.2f
            repeat(5) {
                var x = r.nextFloat() * w; var y = r.nextFloat() * h
                repeat(5) {
                    val nx = (x + (r.nextFloat() - 0.4f) * 60f).coerceIn(8f, w - 8f); val ny = (y + (r.nextFloat() - 0.5f) * 60f).coerceIn(8f, h - 8f)
                    p.alpha = 150; drawLine(x, y, nx, ny, p); p.alpha = 255; drawCircle(nx, ny, 3f + r.nextFloat() * 2.5f, p)
                    x = nx; y = ny
                }
            }
            repeat(70) { p.alpha = 120 + r.nextInt(130); drawCircle(r.nextFloat() * w, r.nextFloat() * h, 0.7f + r.nextFloat(), p) }
        }
        val floor = art.tile(384, 384) { w, h ->
            val n = 384
            val px = IntArray(n * n) { i -> AtlasPainter.grey(0.6f + 0.35f * AtlasPainter.fbm((i % n) / 34f, (i / n) / 34f, 21)) }
            drawBitmap(android.graphics.Bitmap.createBitmap(px, n, n, android.graphics.Bitmap.Config.ARGB_8888), 0f, 0f, null)
            val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; color = 0xFFFFDB94.toInt() }
            val c = w / 2
            for ((k, s) in listOf(0.98f to 5f, 0.88f to 2f, 0.62f to 4f, 0.56f to 1.6f, 0.3f to 3f)) { p.strokeWidth = s; drawCircle(c, c, c * k, p) }
            for (k in 0 until 72) { save(); rotate(5f * k, c, c); p.strokeWidth = if (k % 6 == 0) 3f else 1.2f; drawLine(c, c - c * 0.88f, c, c - c * (if (k % 6 == 0) 0.62f else 0.83f), p); restore() }
            p.style = Paint.Style.FILL
            for (k in 0 until 12) { save(); rotate(30f * k + 15f, c, c); drawPath(android.graphics.Path().apply { moveTo(c, c - c * 0.55f); lineTo(c + 9f, c - c * 0.33f); lineTo(c - 9f, c - c * 0.33f); close() }, p); drawCircle(c, c - c * 0.745f, 7f, p); restore() }
            check(h > 0)
        }
        val moon = Lamp(-1.2f, 7.2f, cz + 0.6f, mixRgb(kit.light.rgb, 0xBFD0FF, 0.5f), 1.7f, 9f)
        val lamps = arrayListOf(moon)
        lamps += Lamp(0f, 3.0f, cz, kit.lamp, 1.5f, 5.5f, 3)
        for (k in 0 until 6) {
            val a = TAU_F * k / 6
            lamps += Lamp(cos(a) * (rad - 0.7f), 2.1f, cz + sin(a) * (rad - 0.7f), kit.lamp, 1.25f, 3.6f, 1 + k % 2)
        }
        rig = LightRig(if (dark) 0x5A78D8 else 0xFFFFFF, if (dark) 0x33261C else 0xD9CDB4, if (dark) 0.36f else 0.86f, -0.4f, 1f, -0.1f, 0xA9BEFF, if (dark) 0.2f else 0.25f, lights(lamps))
        fogTop = if (dark) 0x0B1433 else 0xE9ECF6
        fogBottom = if (dark) 0x04070F else 0xDDDDE4
        fogNear = 6f; fogFar = 26f; fogMax = 0.7f

        val pale = if (dark) 0x7D86A8 else 0xF0EEE8
        val oak = if (dark) 0x6E4A30 else 0xAD8558
        val brass = kit.metal

        // ── floor ──
        body {
            tex = floor; bias = 4f; color = if (dark) 0x505C86 else 0xF2EEE4
            put { at.move(0f, 0f, cz); disc(0.01f, rad, 32, 6) }
            bias = 0.6f; tex = art.metal; color = brass
            put { at.move(0f, 0.02f, cz); torus(1.35f, 0.035f, 36, 5) }
        }
        // ── the round wall and its niches ──
        for (i in 0 until segs) body {
            val a0 = TAU_F * i / segs
            val mid = a0 + TAU_F / segs / 2
            // Local frame: x along the wall, z outwards.
            put {
                at.move(0f, 0f, cz); at.turnY(-(mid - PI_F / 2)); at.move(0f, 0f, rad * cos(TAU_F / segs / 2))
                val half = rad * sin(TAU_F / segs / 2)
                tex = wood; color = oak
                panel(-half, 0f, half, 0.95f, 0f, 1, 1)
                tex = art.metal; color = brass
                panel(-half, 0.95f, half, 1.0f, -0.01f)
                tex = stone; color = pale
                if (i % 2 == 0) {
                    archWall(-half, half, 1f, wall, half * 0.72f, 2.2f, 0.65f, false, 0f, 8)
                    // The niche: a deep blue recess with a chart, or a window with the night in it.
                    val win = i % 4 == 0
                    tex = if (win) art.white else dome; color = if (win) mixRgb(kit.light.rgb, 0x3355AA, 0.35f) else 0xFFFFFF; glow = if (win) 0.75f else 0.4f; bias = 0.4f
                    archFace(half * 0.72f, 1f, 2.2f, 0.65f, false, 0.18f, 8)
                    glow = 0f; bias = 0f
                    if (win) { tex = art.metal; color = kit.metalDark; panel(-0.012f, 1f, 0.012f, 2.84f, 0.12f); panel(-half * 0.72f, 1.75f, half * 0.72f, 1.78f, 0.12f) }
                } else {
                    panel(-half, 1f, half, wall, 0f, 1, 2)
                    tex = art.metal; color = brass
                    put { at.move(0f, 0f, -0.06f); box(-0.07f, 1f, -0.05f, 0.07f, wall, 0.05f, "lrf", ny = 2) }
                }
            }
        }
        body {
            tex = art.metal; color = brass
            bias = -0.25f; put { at.move(0f, wall, cz); torus(rad - 0.08f, 0.1f, 48, 6) }; bias = 0f
        }
        // ── the dome ──
        val rows = 6
        fun point(i: Float, j: Float, r: Float, o: FloatArray) {
            val a = TAU_F * i / segs
            val b = PI_F / 2 * j / rows
            o[0] = cos(a) * cos(b) * r; o[1] = wall + sin(b) * r; o[2] = cz + sin(a) * cos(b) * r
        }
        val q = FloatArray(3)
        for (part in 0 until 4) body {
            tex = dome; color = 0xFFFFFF; bias = 0.4f; glow = if (dark) 0.3f else 0.5f
            for (i in part * 6 until part * 6 + 6) {
                if (open(i)) continue
                var last = IntArray(2)
                for (j in 0..rows) {
                    val row = IntArray(2)
                    for (s in 0..1) {
                        point((i + s).toFloat(), j.toFloat(), rad, q)
                        val nx = -q[0]; val ny = -(q[1] - wall); val nz = -(q[2] - cz)
                        row[s] = vertex(q[0], q[1], q[2], nx, ny, nz, tex.u(((i % 4) + s) / 4f), tex.v(1f - j / rows.toFloat()))
                    }
                    if (j > 0) { triangle(last[0], last[1], row[1]); triangle(last[0], row[1], row[0]) }
                    last = row
                }
            }
        }
        body {
            for (i in 0 until segs step 2) {
                val at0 = if (i == 6) continue else i
                val path = FloatArray((rows + 1) * 3)
                for (j in 0..rows) { point(at0.toFloat(), j.toFloat(), rad - 0.06f, q); path[j * 3] = q[0]; path[j * 3 + 1] = q[1]; path[j * 3 + 2] = q[2] }
                tex = art.metal; color = kit.metalDark
                tube(path, 5) { 0.05f }
            }
            // The edges of the slit, gilded.
            for (e in intArrayOf(5, 7)) {
                val path = FloatArray((rows + 1) * 3)
                for (j in 0..rows) { point(e.toFloat(), j.toFloat(), rad - 0.08f, q); path[j * 3] = q[0]; path[j * 3 + 1] = q[1]; path[j * 3 + 2] = q[2] }
                color = brass
                tube(path, 6) { 0.09f }
            }
            for (j in intArrayOf(2, 4)) {
                val path = FloatArray((segs - 1) * 3)
                for (k in 0 until segs - 1) { point(7f + k * (segs - 2f) / (segs - 2f), j.toFloat(), rad - 0.06f, q); path[k * 3] = q[0]; path[k * 3 + 1] = q[1]; path[k * 3 + 2] = q[2] }
                color = brass
                tube(path, 5) { 0.03f }
            }
        }
        // ── the pier of the telescope, stairs, lamps ──
        body {
            put {
                at.move(0f, 0f, cz)
                tex = stone; color = pale
                lathe(floatArrayOf(1.2f, 0f, 1.2f, 0.16f, 0.95f, 0.16f, 0.95f, 0.32f, 0.7f, 0.32f, 0.62f, 0.5f, 0.42f, 0.7f, 0.36f, 1.3f, 0.46f, 1.55f, 0.52f, 1.62f), 16)
                tex = art.metal; color = brass
                lathe(floatArrayOf(0.5f, 1.62f, 0.52f, 1.68f, 0.3f, 1.74f, 0.22f, 1.9f, 0.16f, 2.0f), 14)
                bias = -0.2f; put { at.move(0f, 0.7f, 0f); torus(0.45f, 0.03f, 24, 5) }; bias = 0f
            }
            for (k in 0 until 6) {
                val a = TAU_F * k / 6
                put {
                    at.move(cos(a) * (rad - 0.55f), 0f, cz + sin(a) * (rad - 0.55f))
                    tex = art.metal; color = kit.metalDark
                    lathe(floatArrayOf(0.16f, 0f, 0.05f, 0.08f, 0.03f, 0.9f, 0.06f, 1.0f, 0.025f, 1.1f, 0.025f, 1.7f, 0.1f, 1.76f, 0.11f, 1.8f), 7)
                    tex = art.white; color = kit.lamp; glow = 0.95f
                    lathe(floatArrayOf(0.07f, 1.8f, 0.13f, 1.94f, 0.1f, 2.1f, 0.03f, 2.16f), 8)
                    glow = 0f
                }
            }
            // Two globes of the heavens on their stands.
            for (s in intArrayOf(-1, 1)) put {
                at.move(s * 1.75f, 0f, cz - 2.2f)
                tex = wood; color = oak
                lathe(floatArrayOf(0.3f, 0f, 0.26f, 0.06f, 0.06f, 0.12f, 0.05f, 0.5f, 0.1f, 0.6f, 0.04f, 0.68f), 8)
                tex = art.metal; color = brass
                put { at.move(0f, 1.08f, 0f); torus(0.44f, 0.022f, 28, 5); at.turnX(1.2f); torus(0.44f, 0.02f, 28, 5) }
            }
        }
        for (k in 0 until 12) { point(9.6f + k * 0.48f, 2.1f + 1.1f * sin(k * 1.1f) * 0.8f, rad - 0.25f, q); q.copyInto(figure, k * 3) }

        // ── what moves ──
        tube = body(false) {
            // Built along y; the mount turns it to the sky.
            tex = art.metal
            color = if (dark) 0x9FB0E8 else 0xE9EEFF
            lathe(floatArrayOf(0.17f, -1.25f, 0.17f, -0.7f, 0.25f, -0.55f, 0.25f, -0.2f, 0.25f, 0.1f, 0.25f, 0.42f, 0.25f, 0.75f, 0.25f, 1.08f, 0.25f, 1.4f, 0.25f, 1.9f), 16)
            color = brass
            lathe(floatArrayOf(0.25f, 1.88f, 0.32f, 1.94f, 0.34f, 2.4f, 0.3f, 2.42f), 16)
            bias = -0.35f
            for (y in floatArrayOf(-0.55f, 0.1f, 0.75f, 1.4f)) lathe(floatArrayOf(0.25f, y - 0.05f, 0.285f, y - 0.03f, 0.285f, y + 0.03f, 0.25f, y + 0.05f), 16)
            bias = 0f
            lathe(floatArrayOf(0.11f, -1.62f, 0.12f, -1.5f, 0.09f, -1.45f, 0.09f, -1.25f, 0.18f, -1.25f), 12)
            tex = art.white; color = mixRgb(kit.light.rgb, 0x88B0FF, 0.5f); glow = 0.9f
            put { at.move(0f, 2.38f, 0f); disc(0.001f, 0.3f, 16) }
            glow = 0f; tex = art.metal; color = brass
            // The finder.
            put { at.move(0.34f, 0f, 0f); lathe(floatArrayOf(0.035f, -0.5f, 0.035f, 0.6f, 0.05f, 0.62f, 0.05f, 0.8f), 8) }
        }
        fork = body(false) {
            tex = art.metal; color = kit.metalDark
            box(-0.42f, 0f, -0.12f, 0.42f, 0.1f, 0.12f); box(-0.42f, 0.1f, -0.1f, -0.32f, 0.75f, 0.1f); box(0.32f, 0.1f, -0.1f, 0.42f, 0.75f, 0.1f)
            color = brass
            for (s in intArrayOf(-1, 1)) put { at.move(s * 0.44f, 0.68f, 0f); at.turnZ(PI_F / 2); lathe(floatArrayOf(0.001f, -0.05f, 0.16f, -0.04f, 0.16f, 0.04f, 0.001f, 0.05f), 14) }
        }
        val radii = floatArrayOf(1.0f, 1.45f, 1.95f, 2.45f)
        orbits = radii.map { r -> body(false) { tex = art.metal; color = brass; torus(r, 0.012f, 56, 4) } }
        val maps = with(AtlasPainter) {
            listOf(
                art.planet(128, 64, listOf(0xFF6A4A34.toInt(), 0xFFB98A5A.toInt(), 0xFFE8D0A0.toInt()), 3, false),
                art.planet(128, 64, listOf(0xFF14366E.toInt(), 0xFF2E7FB0.toInt(), 0xFF8FD0C0.toInt(), 0xFFF4F8FF.toInt()), 9, false),
                art.planet(128, 64, listOf(0xFF7A2E1E.toInt(), 0xFFC45A32.toInt(), 0xFFF0A878.toInt()), 14, false),
                art.planet(128, 64, listOf(0xFFB08A5C.toInt(), 0xFFE8CFA0.toInt(), 0xFF9A6A44.toInt(), 0xFFF6E8C8.toInt()), 17, true),
            )
        }
        planets = maps.mapIndexed { i, r -> body(false) { tex = r; color = 0xFFFFFF; glow = 0.18f; ball(floatArrayOf(0.11f, 0.16f, 0.14f, 0.27f)[i], 16, 10); if (i == 3) { tex = art.metal; color = brass; twoSided = true; at.turnX(0.4f); disc(0.36f, 0.52f, 32) } } }
        globe = body(false) { tex = dome; color = 0xFFFFFF; glow = 0.5f; ball(0.38f, 18, 12) }
    }

    override fun stand(s: Station, cam: Camera3) {
        cam.fov = 1.3f; cam.z = 1.2f; cam.x = 0f; cam.y = 1.7f; cam.yaw = 0f; cam.pitch = 0.3f
        when (s) {
            Station.UNIVERSE -> { cam.y = 1.8f; cam.z = 1.05f; cam.pitch = 0.42f }
            Station.WORKS -> { cam.x = -1.2f; cam.yaw = 0.32f; cam.pitch = 0.16f }
            Station.PRACTICE -> { cam.y = 1.5f; cam.z = 1.7f; cam.pitch = 0.18f }
            Station.NETWORK -> { cam.x = 1.3f; cam.y = 2.4f; cam.yaw = -0.36f; cam.pitch = 0.42f }
            Station.PATH -> { cam.y = 3.2f; cam.z = 1.2f; cam.pitch = 0.1f }
            Station.DETAIL -> { cam.x = 1.4f; cam.z = 2.4f; cam.yaw = -0.4f; cam.pitch = 0.22f }
            Station.FOCUS -> { cam.z = 2.4f; cam.y = 2.0f; cam.pitch = 0.36f }
        }
    }

    private val ray = FloatArray(12)

    override fun live(f: Frame3, t: Float) {
        val k = if (kit.dark) 1f else 0.4f
        // The telescope follows its star.
        val az = 0.16f * sin(t * 0.05f) - 0.12f
        val alt = 0.62f + 0.1f * sin(t * 0.037f)
        f.moving(fork, pose.reset().move(0f, 1.95f, cz).turnY(az), rig)
        pose.reset().move(0f, 2.63f, cz).turnY(az).turnX(alt)
        f.moving(tube, pose, rig, bias = -0.2f)
        // Its line of sight.
        f.threadFrom()
        for (i in 0..6) { val y = 2.4f + i * 1.3f; f.threadTo(pose.x(0f, y, 0f), pose.y(0f, y, 0f), pose.z(0f, y, 0f), 0.35f, 0x9FC0FF, 0.2f * (1f - i / 6f) * k, art.line) }
        // Moonlight through the slit.
        val b = kit.light
        val breath = 0.8f + 0.2f * sin(t * 0.17f)
        for (i in 0..1) {
            val x = -0.35f + i * 0.7f
            ray[0] = x - 0.5f; ray[1] = 8.0f; ray[2] = cz + 0.7f; ray[3] = x + 0.5f; ray[4] = 8.0f; ray[5] = cz + 0.7f
            ray[6] = x + 1.6f + 0.8f; ray[7] = 0f; ray[8] = cz - 1.4f; ray[9] = x + 1.6f - 0.8f; ray[10] = 0f; ray[11] = cz - 1.4f
            f.beam(ray, b.rgb, 0.26f * breath * k, 0.26f * breath * k, 0.12f * k, 0.12f * k, art.shaft)
        }
        f.glow(0f, 3f, cz, 1.6f, kit.lamp, 0.22f * k, art.glow)
        // Planets around the dome.
        for (i in orbits.indices) {
            pose.reset().move(0f, 4.55f, cz).turnZ(0.16f * (i - 1.5f)).turnX(0.22f + 0.08f * i)
            f.moving(orbits[i], pose, rig, glow = 0.3f)
            val a = t * (0.22f / (i + 1)) + i * 1.9f
            val r = floatArrayOf(1.0f, 1.45f, 1.95f, 2.45f)[i]
            pose.move(cos(a) * r, 0f, sin(a) * r).turnY(t * 0.4f)
            f.moving(planets[i], pose, rig)
        }
        f.glow(0f, 4.55f, cz, 1.3f, 0xFFD890, 0.6f * k, art.glow); f.glow(0f, 4.55f, cz, 0.34f, 0xFFFFFF, 0.9f, art.glow)
        // The heavenly globes turn on their stands.
        for (s in intArrayOf(-1, 1)) f.moving(globe, pose.reset().move(s * 1.75f, 1.08f, cz - 2.2f).turnZ(0.4f).turnY(s * t * 0.15f), rig)
        // The lamps breathe.
        for (i in 0 until 6) { val a = TAU_F * i / 6; f.glow(cos(a) * (rad - 0.55f), 1.98f, cz + sin(a) * (rad - 0.55f), 0.85f, kit.lamp, 0.34f * f.flame[1 + i % 2] * k, art.glow) }
        // The figure in the sky of the dome grows with the work.
        f.threadFrom()
        for (i in 0 until kit.lit) f.threadTo(figure[i * 3], figure[i * 3 + 1], figure[i * 3 + 2], 0.03f, kit.gold, 0.5f * k, art.line)
        for (i in 0 until 12) {
            val tw = 0.7f + 0.3f * sin(t * 1.1f + i * 2f)
            if (i < kit.lit) f.glow(figure[i * 3], figure[i * 3 + 1], figure[i * 3 + 2], 0.26f, kit.gold, 0.95f * tw * k, art.star) else f.glow(figure[i * 3], figure[i * 3 + 1], figure[i * 3 + 2], 0.07f, 0x8FA0D0, 0.3f * k, art.glow)
        }
        // Shooting stars beyond the slit.
        val ph = (t % 11f) / 1.3f
        if (ph < 1f && kit.detail >= 1) {
            f.threadFrom()
            for (i in 0..6) { val u = ph - i * 0.05f; f.threadTo(2.2f - u * 4.5f, 15f - u * 3f, 13f, 0.12f, 0xFFFFFF, (1f - i / 6f) * sin(ph * PI_F), art.line) }
        }
        if (kit.detail >= 1) motes(f, t, 14 + 14 * kit.detail, dust, 6f, 6f, 2.2f, 9f, 0xCFE0FF, kit.gold, a = 0.55f * k)
    }
}
