package hu.voxbenedicta.repertoire.ui.space

import android.graphics.Paint
import android.graphics.Path
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin

/**
 * The Arcane Manuscript: the viewer stands, small, on an open codex. Its pages are the
 * land, towers of old volumes the cliffs; a quill writes by itself, the ink rises from it
 * as a ribbon of music, and folded birds of paper fly between the towers.
 */
internal class ManuscriptSpace(kit: SpaceKit) : Space(kit) {
    private lateinit var quill: Mesh
    private lateinit var wing: Mesh
    private lateinit var birdBody: Mesh
    private lateinit var letters: List<Mesh>
    private lateinit var leaf: Mesh
    private val pose = Pose()
    private val o = FloatArray(3)
    private val q = FloatArray(3)
    private val ink = seeds(70, 8)

    /** The bow of the open pages: high beside the gutter, sinking to the edges. */
    private fun page(x: Float): Float { val a = kotlin.math.abs(x); return 0.42f * sin((a / 5.2f).coerceIn(0f, 1f) * PI_F) * (1f - 0.35f * a / 5.2f) - 0.32f * (1f - (a / 0.35f).coerceIn(0f, 1f)) }

    override val area = floatArrayOf(-1.2f, 1.2f, -1.6f, 17f)
    override val seam get() = -1.6f

    override fun memoryAt(a: Float, b: Float, c: Float, o: FloatArray) { o[0] = (a - 0.5f) * 6f; o[1] = 5.5f + b * 5f; o[2] = 10f + c * 9f }

    override fun build() {
        val dark = kit.dark
        val paper = art.music(320, 384, 6, 7)
        val old = art.music(160, 208, 19, 6, 0xFF4A3320.toInt(), 0xFFE9D2A0.toInt())
        val leather = art.stone(128, 0, 27, 0.65f)
        val edge = art.tile(64, 128) { w, h ->
            drawColor(0xFFE8D4A8.toInt())
            val p = Paint(); val r = kit.rnd(9)
            for (y in 0 until h.toInt()) { p.color = AtlasPainter.shade(0xE8D4A8, 0.7f + r.nextFloat() * 0.4f); drawRect(0f, y.toFloat(), w, y + 1f, p) }
        }
        val gild = art.tile(192, 192) { w, h ->
            drawColor(0xFF8A3A3A.toInt())
            val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; color = 0xFFF0C868.toInt(); strokeWidth = 4f }
            drawRect(10f, 10f, w - 10f, h - 10f, p); p.strokeWidth = 2f; drawRect(20f, 20f, w - 20f, h - 20f, p)
            for (k in 0 until 8) { save(); rotate(45f * k, w / 2, h / 2); drawPath(Path().apply { moveTo(w / 2, h / 2); cubicTo(w * 0.62f, h * 0.4f, w * 0.6f, h * 0.24f, w / 2, h * 0.18f); cubicTo(w * 0.4f, h * 0.24f, w * 0.38f, h * 0.4f, w / 2, h / 2) }, p); restore() }
        }
        val plume = art.tile(96, 256) { w, h ->
            val p = Paint(Paint.ANTI_ALIAS_FLAG)
            for (k in 0 until 90) {
                val y = h * 0.04f + k * h * 0.0085f
                val f = k / 90f
                val len = w * 0.46f * kotlin.math.sqrt(sin((f * 0.9f + 0.02f) * PI_F).coerceAtLeast(0f))
                p.color = AtlasPainter.blend(0xFFFFFFFF.toInt(), 0xFF9C7BFF.toInt(), f * 0.75f); p.strokeWidth = 3.2f
                val up = (len * 0.55f).coerceAtMost(22f)
                drawLine(w / 2, y + up, w / 2 - len, y, p); drawLine(w / 2, y + up, w / 2 + len * 0.72f, y, p)
            }
            p.color = 0xFFFFF4DC.toInt(); p.strokeWidth = 4f; drawLine(w / 2, h * 0.06f, w / 2, h, p)
        }
        val initials = listOf("V", "B", "A", "M").map { ch ->
            art.tile(128, 128) { w, h ->
                val p = Paint(Paint.ANTI_ALIAS_FLAG)
                p.shader = android.graphics.LinearGradient(0f, 0f, w, h, 0xFF2B2A6E.toInt(), 0xFF7A2A5A.toInt(), android.graphics.Shader.TileMode.CLAMP); drawRect(0f, 0f, w, h, p); p.shader = null
                p.style = Paint.Style.STROKE; p.strokeWidth = 6f; p.color = 0xFFF2C868.toInt(); drawRect(5f, 5f, w - 5f, h - 5f, p)
                p.strokeWidth = 2f
                for (k in 0 until 6) drawArc(14f + k * 6, 14f + k * 9, w - 14f - k * 5, h - 14f - k * 3, k * 60f, 150f, false, p)
                p.style = Paint.Style.FILL; p.color = 0xFFFFE8A8.toInt(); p.textSize = 92f; p.textAlign = Paint.Align.CENTER; p.typeface = android.graphics.Typeface.create(android.graphics.Typeface.SERIF, android.graphics.Typeface.BOLD)
                drawText(ch, w / 2, h * 0.76f, p)
            }
        }
        val violet = kit.violet
        val lamps = arrayListOf(
            Lamp(0f, 3.4f, 7.2f, violet, 1.2f, 6f, 3),
            Lamp(-1.7f, 2.3f, 3.6f, 0xFFB45A, 1.7f, 5.5f, 1), Lamp(1.9f, 2.9f, 6.4f, 0xFFB45A, 1.6f, 5.5f, 2),
            Lamp(-2.2f, 3.6f, 10.5f, 0xFFB45A, 1.7f, 6.5f, 1), Lamp(0.4f, 5f, 21f, mixRgb(kit.light.rgb, 0xFFD090, 0.4f), 2.4f, 14f, 3),
        )
        rig = LightRig(if (dark) 0xB08C6A else 0xFFFFFF, if (dark) 0x4A3420 else 0xE0CCA4, if (dark) 0.36f else 0.88f, -0.5f, 0.9f, -0.2f, kit.light.rgb, if (dark) 0.2f else 0.28f, lights(lamps))
        fogTop = if (dark) 0x241A10 else 0xF6ECD6; fogBottom = if (dark) 0x130D08 else 0xEFE0C0
        fogNear = 6f; fogFar = 32f; fogMax = 0.93f

        // ── the pages ──
        for (part in 0 until 5) body {
            tex = paper; bias = 2.4f
            color = if (dark) 0xC8AE84 else 0xFFFFFF
            val zz = -1.6f + part * 5.6f
            for (s in intArrayOf(-1, 1)) {
                val nx = 10; val nz = 9
                val ids = IntArray((nx + 1) * (nz + 1))
                for (j in 0..nz) for (i in 0..nx) {
                    val x = 5.2f * i / nx
                    val slope = page(x + 0.05f) - page((x - 0.05f).coerceAtLeast(0f))
                    ids[j * (nx + 1) + i] = vertex(s * x, page(x), zz + 5.6f * j / nz, -s * slope * 10f, 1f, 0f, tex.u(if (s > 0) i / nx.toFloat() else 1f - i / nx.toFloat()), tex.v(1f - j / nz.toFloat()))
                }
                for (j in 0 until nz) for (i in 0 until nx) { val a = ids[j * (nx + 1) + i]; val b = ids[j * (nx + 1) + i + 1]; val c = ids[(j + 1) * (nx + 1) + i + 1]; val d = ids[(j + 1) * (nx + 1) + i]; triangle(a, b, c); triangle(a, c, d) }
            }
        }
        // ── towers of books ──
        val rnd = kit.rnd(2)
        val cloth = listOf(0x7A2E2E, 0x2F3A78, 0x2F5A48, 0x6E4A2A, 0x5A2F66, 0x8A6A34)
        data class Tower(val x: Float, val z: Float, val n: Int, val w: Float)
        val towers = arrayListOf(Tower(-2.5f, 5.2f, 5, 1.15f), Tower(2.6f, 7.4f, 8, 1.2f), Tower(-2.9f, 10.4f, 11, 1.3f), Tower(2.9f, 13f, 14, 1.35f), Tower(-2.7f, 16.4f, 15, 1.3f), Tower(3f, 19.5f, 17, 1.4f), Tower(-3.2f, 22f, 18, 1.4f),
            // At the edges of the page, for one who looks aside.
            Tower(4.5f, -0.4f, 9, 0.95f), Tower(-4.6f, 1.9f, 11, 1f), Tower(4.7f, 3.6f, 8, 0.9f), Tower(-4.7f, 7.8f, 12, 1f), Tower(4.7f, 10.2f, 10, 1f), Tower(-4.8f, 13.6f, 13, 1f), Tower(4.8f, 16.4f, 12, 1f))
        val tops = ArrayList<FloatArray>()
        for (tw in towers) body {
            var y = page(tw.x) - 0.1f
            for (k in 0 until tw.n) {
                val th = 0.22f + rnd.nextFloat() * 0.26f
                val w = tw.w * (0.78f + rnd.nextFloat() * 0.3f); val d = w * 0.72f
                put {
                    at.move(tw.x + (rnd.nextFloat() - 0.5f) * 0.3f, y, tw.z + (rnd.nextFloat() - 0.5f) * 0.3f); at.turnY((rnd.nextFloat() - 0.5f) * 0.7f)
                    val c = cloth[rnd.nextInt(cloth.size)]
                    val cc = if (dark) mixRgb(c, 0xFFFFFF, 0.1f) else mixRgb(c, 0xFFFFFF, 0.35f)
                    tex = leather; color = cc
                    box(-w, 0f, -d, w, 0.035f, d, "lrtfb"); box(-w, th - 0.035f, -d, w, th, d, "lrtfb")
                    if (k == tw.n - 1) { tex = gild; color = if (dark) 0xE0D0D0 else 0xFFFFFF; quad(-w, th + 0.002f, -d, w, th + 0.002f, -d, w, th + 0.002f, d, -w, th + 0.002f, d, 0f, 1f, 0f, 2, 2) }
                    // Spine towards the viewer on some, the cut of the pages on others.
                    if (k % 3 != 1) {
                        tex = leather; color = cc
                        panel(-w, 0.03f, w, th - 0.03f, -d + 0.01f, 3)
                        tex = art.metal; color = kit.metal
                        for (b in 0 until 4) { val bx = -w * 0.8f + w * 1.6f * b / 3f; panel(bx - 0.02f, 0.03f, bx + 0.02f, th - 0.03f, -d - 0.004f) }
                        tex = edge; color = 0xFFFFFF; box(-w + 0.05f, 0.03f, -d + 0.05f, w - 0.05f, th - 0.03f, d - 0.05f, "lr")
                    } else { tex = edge; color = if (dark) 0xD8C49C else 0xFFFFFF; box(-w + 0.06f, 0.03f, -d + 0.06f, w - 0.06f, th - 0.03f, d - 0.05f, "lrf") }
                }
                y += th
            }
            tops += floatArrayOf(tw.x, y, tw.z)
        }
        // ── candles on the towers, the inkwell ──
        body {
            for ((i, c) in tops.withIndex()) if (i < 5) put {
                at.move(c[0], c[1], c[2] - 0.3f)
                tex = art.metal; color = kit.metalDark
                lathe(floatArrayOf(0.2f, 0f, 0.22f, 0.04f, 0.07f, 0.06f, 0.06f, 0.14f), 9)
                tex = art.white; color = 0xF4E4BE; glow = 0.3f
                lathe(floatArrayOf(0.07f, 0.1f, 0.075f, 0.3f, 0.065f, 0.62f, 0.006f, 0.63f), 8); glow = 0f
                wicks += floatArrayOf(c[0], c[1] + 0.64f, c[2] - 0.3f)
            }
            put {
                at.move(1.55f, page(1.55f), 4.3f)
                tex = art.metal; color = mixRgb(violet, 0x202040, 0.5f)
                lathe(floatArrayOf(0.34f, 0f, 0.4f, 0.08f, 0.38f, 0.32f, 0.2f, 0.42f, 0.17f, 0.52f, 0.24f, 0.58f, 0.2f, 0.6f), 14)
                tex = art.white; color = 0x2A1E6E; glow = 0.4f; at.move(0f, 0.56f, 0f); disc(0.001f, 0.18f, 12); glow = 0f
            }
        }
        for (k in 0 until 12) glyphs += floatArrayOf((if (k % 2 == 0) -1f else 1f) * (0.75f + 0.5f * (k % 3)), 0f, 2.6f + k * 1.05f)

        // ── what moves ──
        quill = body(false) {
            tex = plume; color = 0xFFFFFF; glow = 0.3f; twoSided = true
            // The feather bends back.
            val n = 8; val w = 0.42f
            var l = -1; var r = -1
            for (i in 0..n) {
                val f = i / n.toFloat()
                val y = 0.35f + 2.3f * f; val z = 0.55f * f * f
                val a = vertex(-w, y, z + 0.1f, 0f, 0.3f, -1f, tex.u(0f), tex.v(1f - f)); val b = vertex(w, y, z + 0.1f, 0f, 0.3f, -1f, tex.u(1f), tex.v(1f - f))
                val m = vertex(0f, y, z, 0f, 0.3f, -1f, tex.u(0.5f), tex.v(1f - f))
                if (l >= 0) { triangle(l, l + 2, m); triangle(l, m, a); triangle(l + 2, r, b); triangle(l + 2, b, m) }
                l = a; r = b
            }
            twoSided = false; tex = art.metal; color = kit.metal; glow = 0.2f
            lathe(floatArrayOf(0.002f, 0f, 0.02f, 0.12f, 0.028f, 0.4f, 0.02f, 0.5f), 7)
        }
        wing = body(false) { tex = old; color = 0xFFFFFF; glow = 0.22f; twoSided = true
            val a = vertex(0f, 0f, -0.2f, 0f, 1f, 0f, tex.u(0f), tex.v(0f)); val b = vertex(0f, 0f, 0.22f, 0f, 1f, 0f, tex.u(0f), tex.v(1f)); val c = vertex(0.62f, 0f, 0.16f, 0f, 1f, 0f, tex.u(1f), tex.v(0.8f)); val d = vertex(0.3f, 0.02f, -0.16f, 0f, 1f, 0f, tex.u(0.5f), tex.v(0f))
            triangle(a, b, d); triangle(b, c, d)
        }
        birdBody = body(false) { tex = old; color = 0xF4E8D0; glow = 0.2f; twoSided = true
            fun v(x: Float, y: Float, z: Float, n: Float) = vertex(x, y, z, n, 0.4f, 0f, tex.u(0.5f + x), tex.v(0.5f + z * 0.5f))
            val s = listOf(-1f, 1f)
            for (k in s) { val a = v(0f, -0.09f, 0f, k); val b = v(0f, 0.02f, 0.24f, k); val c = v(0f, 0.02f, -0.22f, k); val h = v(0f, 0.17f, 0.42f, k); val tt = v(0f, 0.13f, -0.46f, k); val sd = v(k * 0.05f, 0f, 0f, k); triangle(a, b, sd); triangle(a, c, sd); triangle(b, h, sd); triangle(c, tt, sd) }
        }
        letters = initials.map { r -> body(false) { tex = r; color = 0xFFFFFF; glow = 0.45f; box(-0.3f, -0.3f, -0.05f, 0.3f, 0.3f, 0.05f, "fk"); tex = art.metal; color = kit.metal; box(-0.33f, -0.33f, -0.045f, 0.33f, 0.33f, 0.045f, "lrtb") } }
        leaf = body(false) { tex = old; color = 0xFFFFFF; glow = 0.2f; twoSided = true; quad(-0.2f, 0f, -0.27f, 0.2f, 0f, -0.27f, 0.2f, 0f, 0.27f, -0.2f, 0f, 0.27f, 0f, 1f, 0f, 2, 2) }
    }

    private val wicks = ArrayList<FloatArray>()
    private val glyphs = ArrayList<FloatArray>()

    override fun stand(s: Station, cam: Camera3) {
        cam.fov = 1.25f; cam.x = 0f; cam.y = 2.1f; cam.z = 0f; cam.yaw = 0f; cam.pitch = 0.1f
        when (s) {
            Station.UNIVERSE -> { cam.y = 2.3f; cam.pitch = 0.2f }
            Station.WORKS -> { cam.x = -0.6f; cam.z = 2f; cam.y = 2.6f; cam.yaw = 0.28f; cam.pitch = 0.08f }
            Station.PRACTICE -> { cam.y = 1.8f; cam.z = 1f; cam.pitch = 0.02f }
            Station.NETWORK -> { cam.x = 0.6f; cam.y = 4.2f; cam.z = 2.4f; cam.yaw = -0.2f; cam.pitch = 0.02f }
            Station.PATH -> { cam.y = 5.4f; cam.z = 1.6f; cam.pitch = -0.1f }
            Station.DETAIL -> { cam.x = 0.7f; cam.y = 2.2f; cam.z = 2.8f; cam.yaw = -0.24f; cam.pitch = 0.08f }
            Station.FOCUS -> { cam.y = 2.6f; cam.z = 7f; cam.pitch = 0.08f }
        }
    }

    override fun live(f: Frame3, t: Float) {
        val k = if (kit.dark) 1f else 0.4f
        f.glow(0.3f, 5.6f, 25f, 8f, mixRgb(kit.light.rgb, 0xFFD090, 0.5f), 0.42f * k, art.glow, hazy = false)
        // Far behind the towers a dial of light turns: the hours of prayer, or the circle of fifths.
        val dy = 8.6f; val dz = 26f
        ring(f, 0f, dy, dz, 5.6f, 0.09f, kit.gold, 0.5f * k); ring(f, 0f, dy, dz, 5.2f, 0.05f, kit.gold, 0.35f * k); ring(f, 0f, dy, dz, 3.3f, 0.06f, kit.violet, 0.5f * k)
        for (i in 0 until 12) {
            val a = i * TAU_F / 12 + t * 0.02f
            f.threadFrom(); f.threadTo(5.2f * cos(a), dy + 5.2f * sin(a), dz, 0.05f, kit.gold, 0.4f * k, art.line); f.threadTo(3.3f * cos(a + 0.2f), dy + 3.3f * sin(a + 0.2f), dz, 0.05f, kit.violet, 0.4f * k, art.line)
            f.glow(4.3f * cos(a + 0.12f), dy + 4.3f * sin(a + 0.12f), dz, 0.55f, if (i < kit.lit) 0xFFE0A0 else 0x7A6A90, (if (i < kit.lit) 0.8f else 0.3f) * k, art.notes[i % 3], hazy = false)
        }
        for (i in 0 until 3) { val a = -t * 0.03f + i * TAU_F / 3; f.threadFrom(); f.threadTo(3.3f * cos(a), dy + 3.3f * sin(a), dz, 0.06f, kit.gold, 0.4f * k, art.line); f.threadTo(3.3f * cos(a + TAU_F / 3), dy + 3.3f * sin(a + TAU_F / 3), dz, 0.06f, kit.gold, 0.4f * k, art.line) }
        // The quill writes line after line.
        val line = (t * 0.09f) % 1f
        val x = -1.25f + 2.5f * line
        val z = 5.1f
        val y = page(x) + 0.03f + 0.03f * kotlin.math.abs(sin(t * 5f))
        f.moving(quill, pose.reset().move(x, y, z).turnZ(-0.42f + 0.05f * sin(t * 5f)).turnX(0.2f), rig, bias = -0.3f)
        // What it has written glows for a while.
        f.threadFrom()
        for (i in 0..14) { val u = line - i * 0.022f; if (u < 0f) break; val px = -1.25f + 2.5f * u; f.threadTo(px, page(px) + 0.03f, z + 0.05f * sin(px * 17f), 0.035f, kit.violet, (1f - i / 14f) * k, art.line) }
        // The ink rises as a ribbon with notes on it.
        for (l in 0..2) {
            f.threadFrom()
            for (i in 0..30) {
                val u = i / 30f
                ribbon(u, l, t, x, y, z, o)
                f.threadTo(o[0], o[1], o[2], (0.1f - 0.05f * l) * (0.4f + u), if (l == 1) kit.gold else kit.violet, (0.55f - 0.12f * l) * sin((u * 0.94f + 0.06f) * PI_F) * k, art.line)
            }
        }
        for (i in 0 until 9) {
            val u = (i / 9f + t * 0.025f) % 1f
            ribbon(u, 0, t, x, y, z, o)
            f.glow(o[0], o[1] + 0.12f, o[2], 0.2f + 0.14f * u, if (i % 3 == 0) kit.teal else kit.gold, 0.95f * sin(u * PI_F) * k, art.notes[i % 3], turn = 0.2f * sin(t + i))
        }
        for ((i, w) in wicks.withIndex()) flame(f, w[0], w[1], w[2], t, i, size = 0.17f, halo = 0xFFB45A)
        // Gilded initials turn over the land.
        for ((i, m) in letters.withIndex()) {
            val a = t * 0.1f + i * TAU_F / 4
            f.moving(m, pose.reset().move(1.55f * sin(a), 4.6f + 0.55f * sin(a * 1.3f + i), 9.5f + 2.6f * cos(a)).turnY(0.7f * sin(t * 0.33f + i * 1.7f)).turnZ(0.1f * sin(t * 0.5f + i)), rig, glow = 0.25f)
        }
        // Birds of folded paper.
        val n = if (kit.detail >= 2) 8 else 4
        for (i in 0 until n) {
            fly(t, i, o); fly(t + 0.1f, i, q)
            val yaw = atan2(q[0] - o[0], q[2] - o[2])
            val near = f.clear(o[0], o[1], o[2])
            val beat = 0.2f + 0.65f * sin(t * (4f + 0.4f * (i % 3)) + i * 2f)
            f.moving(birdBody, pose.reset().move(o[0], o[1] - 0.06f * beat, o[2]).turnY(yaw), rig, near)
            for (s in 0..1) { pose.reset().move(o[0], o[1] - 0.06f * beat, o[2]).turnY(yaw); if (s == 1) pose.scale(-1f, 1f, 1f); f.moving(wing, pose.turnZ(beat), rig, near) }
        }
        // Signs on the page, waking with the work.
        for ((i, g) in glyphs.withIndex()) {
            val yy = page(g[0]) + 0.1f
            if (i < kit.lit) {
                val p = 0.7f + 0.3f * sin(t * 1.1f + i)
                f.glow(g[0], yy + 0.16f + 0.05f * sin(t * 0.8f + i), g[2], 0.5f, kit.gold, 0.42f * p * k, art.glow); f.glow(g[0], yy + 0.18f + 0.05f * sin(t * 0.8f + i), g[2], 0.17f, 0xFFF0C0, 0.95f * p, art.notes[i % 3])
            } else f.glow(g[0], yy, g[2], 0.12f, kit.violet, 0.16f * k, art.glow)
        }
        // Leaves torn from old books.
        for (i in 0 until n) {
            val u = (i * 0.131f + t * 0.018f) % 1f
            pose.reset().move(2f * sin(i * 2.1f + t * 0.13f), 9f * (1f - u), 5f + (i * 2.3f) % 11f).turnY(t * 0.4f + i).turnX(0.8f * sin(t * 0.7f + i)).turnZ(0.5f * sin(t * 0.5f + i * 2f))
            f.moving(leaf, pose, rig, sin(u * PI_F) * f.clear(pose.x(0f, 0f, 0f), pose.y(0f, 0f, 0f), pose.z(0f, 0f, 0f)))
        }
        if (kit.detail >= 1) motes(f, t, 14 + 14 * kit.detail, ink, 5f, 7f, 2f, 14f, 0xFFD8A0, kit.violet, a = 0.6f * k)
    }

    private fun ribbon(u: Float, l: Int, t: Float, x: Float, y: Float, z: Float, r: FloatArray) {
        val a = u * 5.2f - t * 0.35f + l * 0.4f
        val grow = u * 1.5f
        r[0] = x * (1f - u) + grow * sin(a) ; r[1] = y + 0.2f + u * 7f + 0.2f * sin(a * 1.4f + l); r[2] = z + u * 5f + grow * 0.8f * cos(a)
    }

    private fun fly(t: Float, i: Int, r: FloatArray) {
        val a = t * 0.2f + i * 0.62f
        r[0] = 1.9f * sin(a) + 0.4f * sin(a * 2.3f + i); r[1] = 4.2f + 1.5f * sin(a * 0.7f + i * 0.9f) + (i % 3) * 0.5f; r[2] = 9f + 4.2f * cos(a) + (i % 4) * 0.5f
    }
}
