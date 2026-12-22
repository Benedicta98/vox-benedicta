package hu.voxbenedicta.repertoire.ui.space

import android.graphics.Bitmap
import android.graphics.Color
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * The Cosmic Symphony: open space. A staff of five threads of light flows between the
 * planets, and the notes on it are worlds of their own; they start to shine as the
 * repertoire grows.
 */
internal class SymphonySpace(kit: SpaceKit) : Space(kit) {
    private lateinit var giant: Mesh
    private lateinit var ringNear: Mesh
    private lateinit var ocean: Mesh
    private lateinit var ember: Mesh
    private lateinit var moon: Mesh
    private lateinit var rock: List<Mesh>
    private lateinit var bead: Mesh
    private lateinit var ruler: LightRig
    private val pose = Pose()
    private val a3 = FloatArray(3)
    private val b3 = FloatArray(3)
    private val stars = seeds(150, 2)
    private val belt = seeds(46, 4)
    private val sx = -5.2f
    private val sy = 6.5f
    private val sz = 12f
    override val area = floatArrayOf(-4f, 3f, -4f, 8f)
    override val seam get() = -4f

    override fun memoryAt(a: Float, b: Float, c: Float, o: FloatArray) { o[2] = 12f + c * 16f; o[0] = (a - 0.5f) * o[2] * 0.7f; o[1] = 4f + b * o[2] * 0.5f }

    override fun build() {
        val dark = kit.dark
        val g = with(AtlasPainter) { art.planet(320, 160, listOf(0xFF4A1E6E.toInt(), 0xFF9A3FA0.toInt(), 0xFFFF9A8C.toInt(), 0xFFFFE0B8.toInt(), 0xFFC85A9A.toInt(), 0xFF6A2A8E.toInt()), 5, true) }
        val o = with(AtlasPainter) { art.planet(224, 112, listOf(0xFF07306E.toInt(), 0xFF0E6AA8.toInt(), 0xFF2FD0D0.toInt(), 0xFFD8F4C0.toInt(), 0xFFFFFFFF.toInt()), 11, false) }
        val e = with(AtlasPainter) { art.planet(192, 96, listOf(0xFF2A0A12.toInt(), 0xFF7A1E1E.toInt(), 0xFFFF7A2E.toInt(), 0xFFFFE08A.toInt()), 13, false) }
        val m = with(AtlasPainter) { art.planet(128, 64, listOf(0xFF6A6478.toInt(), 0xFFA8A0B8.toInt(), 0xFFE0D8E8.toInt()), 23, false) }
        val ring = art.tile(256, 256) { _, _ ->
            val n = 256
            val px = IntArray(n * n) { i ->
                val u = (i % n) / (n - 1f) * 2 - 1
                val v = (i / n) / (n - 1f) * 2 - 1
                val r = sqrt(u * u + v * v)
                val f = ((r - 0.55f) / 0.44f)
                if (f <= 0f || f >= 1f) 0 else {
                    val band = 0.5f + 0.5f * sin(f * 46f + 3f * AtlasPainter.noise(f * 14f, 0.5f, 3))
                    val gap = if (f in 0.56f..0.62f) 0.1f else 1f
                    val al = (sin(f * PI_F) * 0.5f + 0.5f) * (0.35f + 0.6f * band) * gap * (f / 0.05f).coerceAtMost(1f) * ((1 - f) / 0.05f).coerceAtMost(1f)
                    val c = AtlasPainter.blend(0xFFFFC8A0.toInt(), 0xFFC890FF.toInt(), f)
                    ((al.coerceIn(0f, 1f) * 235).toInt() shl 24) or (c and 0xFFFFFF)
                }
            }
            drawBitmap(Bitmap.createBitmap(px, n, n, Bitmap.Config.ARGB_8888), 0f, 0f, null)
        }
        val grit = art.stone(96, 0, 31, 0.9f)
        // One sun, almost no other light: the night side of the planets stays dark.
        rig = LightRig(if (dark) 0x5A3FA0 else 0xFFFFFF, if (dark) 0x2A5A90 else 0xE8DCF4, if (dark) 0.2f else 0.75f, sx, sy, -2.5f, 0xFFE6C8, if (dark) 1.25f else 0.5f, emptyList())
        ruler = LightRig(0xFFFFFF, 0xFFFFFF, 1f, 0f, 1f, 0f, 0, 0f, emptyList())
        fogTop = if (dark) 0x140A2E else 0xF0EAFA; fogBottom = if (dark) 0x070410 else 0xE4DCF2
        fogNear = 14f; fogFar = 60f; fogMax = if (dark) 0.6f else 0.75f

        giant = body(false) { tex = g; color = 0xFFFFFF; ball(3f, 36, 22) }
        ringNear = body(false) { tex = ring; color = 0xFFFFFF; glow = 0.4f; twoSided = true; disc(3.85f, 7f, 48, 3) }
        ocean = body(false) { tex = o; color = 0xFFFFFF; ball(1.25f, 26, 16) }
        ember = body(false) { tex = e; color = 0xFFFFFF; glow = 0.25f; ball(0.9f, 22, 14) }
        moon = body(false) { tex = m; color = 0xFFFFFF; ball(0.34f, 16, 10) }
        rock = List(3) { k ->
            val r = kit.rnd(60 + k)
            body(false) {
                tex = grit; color = 0xB8A0B0
                val seg = 7; val rings = 5
                val bump = FloatArray((seg + 1) * (rings + 1)) { 0.72f + r.nextFloat() * 0.5f }
                val ids = IntArray((seg + 1) * (rings + 1))
                for (j in 0..rings) for (i in 0..seg) {
                    val a = -PI_F / 2 + PI_F * j / rings; val b = TAU_F * i / seg
                    val q = bump[j * (seg + 1) + if (i == seg) 0 else i]
                    val x = cos(a) * cos(b); val y = sin(a); val z = cos(a) * sin(b)
                    ids[j * (seg + 1) + i] = vertex(x * q, y * q * 0.8f, z * q, x, y, z, tex.u(i / seg.toFloat()), tex.v(j / rings.toFloat()))
                }
                for (j in 0 until rings) for (i in 0 until seg) { val a = ids[j * (seg + 1) + i]; val b = ids[j * (seg + 1) + i + 1]; val c = ids[(j + 1) * (seg + 1) + i + 1]; val d = ids[(j + 1) * (seg + 1) + i]; triangle(a, b, c); triangle(a, c, d) }
            }
        }
        bead = body(false) { tex = art.white; color = 0xFFFFFF; ball(0.17f, 12, 8) }
    }

    /** The staff: a river of five lines from the near left into the far right. */
    private fun staff(u: Float, line: Float, t: Float, o: FloatArray) {
        val z = 2.6f + u * 21f
        val a = u * 5.4f - t * 0.16f
        val cx = -1.5f * cos(u * 3.4f) + 0.45f * sin(a)
        val cyy = 0.15f + u * 5.2f + 0.42f * sin(a * 1.2f + 1f)
        val tilt = 0.45f + 0.5f * sin(u * 4f - t * 0.11f)
        val s = (line - 2f) * (0.15f + 0.05f * u)
        o[0] = cx - s * sin(tilt); o[1] = cyy + s * cos(tilt); o[2] = z + s * 0.3f
    }

    override fun stand(s: Station, cam: Camera3) {
        cam.fov = 1.2f; cam.x = 0f; cam.y = 1.6f; cam.z = -0.6f; cam.yaw = 0f; cam.pitch = 0.1f; cam.roll = 0f
        when (s) {
            Station.UNIVERSE -> { cam.pitch = 0.14f }
            Station.WORKS -> { cam.x = -1.4f; cam.y = 2.4f; cam.yaw = 0.2f; cam.pitch = -0.02f }
            Station.PRACTICE -> { cam.x = 0.4f; cam.z = 1.4f; cam.yaw = -0.05f }
            Station.NETWORK -> { cam.x = 1.6f; cam.y = 3.2f; cam.yaw = -0.24f; cam.pitch = 0.06f; cam.roll = 0.08f }
            Station.PATH -> { cam.y = 4.6f; cam.z = 0.8f; cam.pitch = -0.08f; cam.roll = -0.06f }
            Station.DETAIL -> { cam.x = 0.9f; cam.y = 2.6f; cam.z = 2f; cam.yaw = -0.1f; cam.pitch = 0.05f }
            Station.FOCUS -> { cam.y = 3f; cam.z = 3f; cam.pitch = 0.16f }
        }
    }

    override fun live(f: Frame3, t: Float) {
        val dark = kit.dark
        val k = if (dark) 1f else 0.45f
        // Stars with real depth: the near ones pass when the viewer moves.
        for (i in 0 until (60 + 30 * kit.detail).coerceAtMost(stars.size / 4)) {
            val z = 8f + stars[i * 4 + 2] * 34f
            val tw = 0.55f + 0.45f * sin(t * (0.5f + stars[i * 4 + 3]) + i)
            f.glow((stars[i * 4] - 0.5f) * z * 1.5f, 2f + (stars[i * 4 + 1] - 0.5f) * z * 1.7f, z, 0.012f * z * (0.5f + stars[i * 4 + 3]), if (i % 5 == 0) kit.gold else if (i % 3 == 0) kit.teal else 0xFFFFFF, 0.85f * tw * k, if (i % 9 == 0) art.star else art.glow, hazy = false)
        }
        // Stars to the left and right too, for a viewer who looks around.
        for (i in 0 until (30 + 20 * kit.detail)) {
            val a = (stars[i * 4 + 1] - 0.5f) * PI_F
            val r = 16f + stars[i * 4] * 22f
            val z = r * cos(a) - 4f
            if (kotlin.math.abs(a) < 0.5f) continue
            val tw = 0.55f + 0.45f * sin(t * (0.4f + stars[i * 4 + 2]) + i * 1.7f)
            f.glow(r * sin(a), 2f + (stars[i * 4 + 3] - 0.45f) * r * 1.5f, z, 0.011f * r * (0.5f + stars[i * 4 + 2]), if (i % 4 == 0) kit.violet else if (i % 3 == 0) kit.gold else 0xFFFFFF, 0.85f * tw * k, if (i % 11 == 0) art.star else art.glow, hazy = false)
        }
        // The sun, behind everything.
        f.glow(sx, sy + 5f, 26f, 9f, 0xFFB47A, 0.5f * k, art.glow, hazy = false)
        f.glow(sx, sy + 5f, 26f, 3f, 0xFFF0D8, 0.8f * k, art.star, turn = t * 0.02f, hazy = false)
        // The great planet and its ring.
        val gx = 2.7f; val gy = -1.6f; val gz = 12.5f
        f.moving(giant, pose.reset().move(gx, gy, gz).turnZ(0.36f).turnX(-0.16f).turnY(t * 0.045f), rig)
        f.moving(ringNear, pose.reset().move(gx, gy, gz).turnZ(0.36f).turnX(-0.16f).turnY(t * 0.02f), rig, bias = 0f)
        f.glow(gx, gy, gz, 4.4f, 0xFF8AC8, 0.2f * k, art.glow, hazy = false)
        // Its moon.
        val ma = t * 0.12f + 2.2f
        f.moving(moon, pose.reset().move(gx + cos(ma) * 5.2f, gy + 1.2f + sin(ma) * 1.1f, gz + sin(ma) * 5.2f).turnY(t * 0.1f), rig)
        // Two worlds further off.
        f.moving(ocean, pose.reset().move(-2.5f + 0.1f * sin(t * 0.1f), 4.6f, 15.5f).turnZ(0.4f).turnY(t * 0.07f), rig)
        f.glow(-2.5f, 4.6f, 15.5f, 1.9f, 0x4AD8FF, 0.24f * k, art.glow, hazy = false)
        f.moving(ember, pose.reset().move(2.3f, 7.9f, 19f).turnZ(-0.3f).turnY(-t * 0.09f), rig)
        f.glow(2.3f, 7.9f, 19f, 1.6f, 0xFF7A3E, 0.26f * k, art.glow, hazy = false)
        // The belt.
        for (i in 0 until (14 + 10 * kit.detail).coerceAtMost(belt.size / 4)) {
            val a = belt[i * 4] * TAU_F + t * 0.03f * (0.6f + belt[i * 4 + 1])
            val r = 8.2f + belt[i * 4 + 2] * 2.4f
            pose.reset().move(gx + cos(a) * r, gy + 0.3f + 0.36f * cos(a) * r * 0.9f + (belt[i * 4 + 3] - 0.5f), gz + sin(a) * r).turnX(t * 0.3f + i).turnY(t * 0.2f * (1 + i % 3)).scale(0.05f + 0.12f * belt[i * 4 + 1] * belt[i * 4 + 1])
            f.moving(rock[i % 3], pose, rig)
        }
        // The staff.
        val steps = if (kit.detail >= 2) 40 else 24
        for (l in 0..4) {
            f.threadFrom()
            for (i in 0..steps) {
                val u = i / steps.toFloat()
                staff(u, l.toFloat(), t, a3)
                val run = 0.55f + 0.45f * sin(u * 9f - t * 0.9f + l * 0.5f)
                f.threadTo(a3[0], a3[1], a3[2], 0.03f + 0.02f * run, mixRgb(kit.gold, 0xFF9BD9, u), (0.38f + 0.45f * run) * k, art.line)
            }
        }
        // The notes: small planets riding on it.
        for (i in 0 until 12) {
            val u = ((i + 0.5f) / 12f + t * 0.006f) % 1f
            staff(u, (i * 5 % 9) / 2f, t, a3)
            staff(u, (i * 5 % 9) / 2f + 3.2f, t, b3)
            val lit = i < kit.lit
            val c = when (i % 4) { 0 -> kit.gold; 1 -> kit.teal; 2 -> 0xFF8BD8; else -> kit.violet }
            val fade = (u / 0.06f).coerceAtMost(1f) * ((1 - u) / 0.06f).coerceAtMost(1f)
            if (f.clear(a3[0], a3[1], a3[2]) < 0.05f) continue
            f.moving(bead, pose.reset().move(a3[0], a3[1], a3[2]).scale(1f, 0.8f, 1f), rig, opacity = fade, tint = if (lit) c else 0x6A6088, glow = if (lit) 0.75f else 0.1f, bias = -0.1f)
            if (lit) {
                f.glow(a3[0], a3[1], a3[2], 0.62f, c, 0.6f * fade * (0.8f + 0.2f * sin(t * 1.3f + i)) * k, art.glow)
                f.threadFrom(); f.threadTo(a3[0] + 0.14f, a3[1], a3[2], 0.035f, c, 0.9f * fade * k, art.line); f.threadTo(b3[0] + 0.14f, b3[1], b3[2], 0.035f, c, 0.9f * fade * k, art.line)
            }
        }
        // A comet on its long way.
        val ph = (t % 17f) / 5f
        if (ph < 1f && kit.detail >= 1) {
            f.threadFrom()
            for (i in 0..10) { val u = ph - i * 0.03f; f.threadTo(-5f + u * 11f, 8f - u * 3f, 14f - u * 3f, 0.16f * (1f - i / 11f), Color.WHITE and 0xFFFFFF, sin(ph * PI_F) * (1f - i / 10f) * k, art.line) }
        }
    }
}
