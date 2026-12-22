package hu.voxbenedicta.repertoire.ui.space

import android.graphics.Bitmap
import hu.voxbenedicta.repertoire.ui.cosmos.SceneKind
import hu.voxbenedicta.repertoire.ui.cosmos.WorldLife
import hu.voxbenedicta.repertoire.ui.cosmos.WorldStyle
import androidx.compose.ui.graphics.toArgb
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin
import kotlin.random.Random

/** The places of the app inside a world: going to another tab, the viewer travels there. */
enum class Station { UNIVERSE, WORKS, PRACTICE, NETWORK, PATH, DETAIL, FOCUS }

/** The light of the real hour: dawn is rosy, noon clear, evening golden, night moonlit. */
class Daylight(val hour: Float) {
    private fun near(h: Float, wide: Float): Float { val d = abs(hour - h).let { minOf(it, 24 - it) }; return (1f - d / wide).coerceIn(0f, 1f).let { it * it * (3 - 2 * it) } }

    val dawn = near(6.2f, 2.4f)
    val dusk = near(18.6f, 2.8f)
    /** The day stands high from morning until late afternoon; only its ends belong to dawn and dusk. */
    val day = ((6.1f - abs(hour - 12.4f)) / 2.4f).coerceIn(0f, 1f).let { it * it * (3 - 2 * it) }
    val night = (1f - day - dawn - dusk).coerceIn(0f, 1f)
    /** Colour and strength of what falls through the windows. */
    val rgb: Int
    val power: Float
    /** −1 (east, morning) … 1 (west, evening). */
    val side = ((hour - 12.4f) / 6.2f).coerceIn(-1f, 1f)

    init {
        val parts = listOf(dawn to 0xFFB199, day to 0xFFF2DC, dusk to 0xFFA552, night to 0x8FB4FF)
        val sum = parts.sumOf { it.first.toDouble() }.toFloat().coerceAtLeast(0.01f)
        fun c(s: Int) = parts.sumOf { (it.first * ((it.second shr s) and 0xFF)).toDouble() }.toFloat() / sum
        rgb = (c(16).toInt() shl 16) or (c(8).toInt() shl 8) or c(0).toInt()
        power = 0.55f * night + 0.95f * day + 0.8f * dawn + 0.95f * dusk
    }
}

/** What a scene is built from. */
class SpaceKit(
    val style: WorldStyle,
    val dark: Boolean,
    /** 0 (still, few bodies) … 3 (everything). */
    val detail: Int,
    val hour: Float,
    /** How many of the world's own lights the musician has lit (of 12). */
    val lit: Int,
) {
    val light = Daylight(hour)
    val gold = style.dark.gold.toArgb() and 0xFFFFFF
    val teal = style.dark.teal.toArgb() and 0xFFFFFF
    val violet = style.dark.violet.toArgb() and 0xFFFFFF
    val lamp = style.sceneLight.toArgb() and 0xFFFFFF
    val metal = style.metal[1].toArgb() and 0xFFFFFF
    val metalDark = style.metal[2].toArgb() and 0xFFFFFF
    fun rnd(k: Int) = Random(style.seed * 7919 + k)
}

/**
 * A world one can stand in. [build] makes everything that stands still (in the background);
 * [live] adds what moves, at the time of the cosmic clock.
 */
abstract class Space(val kit: SpaceKit) {
    val bodies = ArrayList<Mesh>()
    /** Every body of the scene, the moving ones too (for tests). */
    internal val parts = ArrayList<Mesh>()
    lateinit var rig: LightRig
        protected set
    lateinit var atlas: Bitmap
        protected set
    protected lateinit var art: AtlasPainter

    var fogNear = 5f; var fogFar = 30f; var fogMax = 0.94f
    var fogTop = 0; var fogBottom = 0
    /** Where one can walk on a visit: from x, to x, from z, to z. */
    open val area: FloatArray = floatArrayOf(-1.5f, 1.5f, -1f, 12f)
    /** Does the sky show between the bodies? */
    open val open: Boolean get() = true
    /** Every finished piece hangs in the world as a star of its own. */
    var memories: List<WorldLife.Memory> = emptyList()
    /** There was practice today: the world is a little warmer. */
    var awake = false

    /**
     * Where the world meets its other half: beyond this line it goes on turned around, so a
     * visitor who looks back sees as much as one who looks ahead, and can walk over. Null: the
     * place is closed all around.
     */
    open val seam: Float? get() = null

    /** Keeps a visitor inside the world, on either side of the seam. */
    fun guard(cam: Camera3) {
        val s = seam
        if (s != null && cam.z < s) {
            cam.x = -cam.x; cam.z = 2 * s - cam.z
            hold(cam)
            cam.x = -cam.x; cam.z = 2 * s - cam.z
        } else hold(cam)
    }

    /** Keeps the viewer inside this half of the world. */
    protected open fun hold(cam: Camera3) {
        cam.x = cam.x.coerceIn(area[0], area[1]); cam.z = cam.z.coerceIn(area[2], area[3]); cam.y = cam.y.coerceIn(0.5f, 9f)
    }

    /** Where the star of a finished piece hangs; [a], [b], [c] are its own numbers, 0..1. */
    protected open fun memoryAt(a: Float, b: Float, c: Float, o: FloatArray) { o[0] = (a - 0.5f) * 3.4f; o[1] = 4.2f + b * 3.2f; o[2] = 5f + c * 8f }

    protected abstract fun build()
    abstract fun stand(s: Station, cam: Camera3)
    abstract fun live(f: Frame3, t: Float)

    fun ready(): Space {
        art = AtlasPainter()
        build()
        atlas = art.bitmap
        return this
    }

    protected fun body(baked: Boolean = true, make: MeshBuilder.() -> Unit): Mesh {
        val b = MeshBuilder()
        b.tex = art.white
        b.make()
        val m = b.build()
        parts += m
        if (baked) { rig.bake(m); bodies += m }
        return m
    }

    fun draw(f: Frame3, t: Float) {
        f.fogNear = fogNear; f.fogFar = fogFar; f.fogMax = fogMax; f.fogTop = fogTop; f.fogBottom = fogBottom
        f.flame[1] = 0.86f + 0.1f * sin(t * 7.1f) + 0.06f * sin(t * 12.7f + 1f)
        f.flame[2] = 0.86f + 0.1f * sin(t * 6.3f + 2f) + 0.06f * sin(t * 14.1f)
        f.flame[3] = 0.9f + 0.1f * sin(t * 1.3f + 4f)
        f.windT = t * 0.9f
        val s = seam
        if (s == null || f.eyeZ > s || f.lookZ > -0.7f) { for (b in bodies) f.still(b); live(f, t) }
        if (s != null && (f.eyeZ < s || f.lookZ < 0.7f)) {
            f.turnAround(s)
            for (b in bodies) f.still(b)
            live(f, t)
            f.turnAround(s)
        }
        val k = if (kit.dark) 1f else 0.6f
        for ((i, m) in memories.withIndex()) {
            val h = m.seed * 0x9E3779B1.toInt()
            memoryAt(((h ushr 8) and 0xFF) / 255f, ((h ushr 16) and 0xFF) / 255f, ((h ushr 24) and 0xFF) / 255f, star)
            val tw = 0.75f + 0.25f * sin(t * 0.6f + i * 1.37f)
            val y = star[1] + 0.05f * sin(t * 0.4f + i)
            f.glow(star[0], y, star[2], if (m.recent) 0.62f else 0.3f, kit.gold, 0.42f * tw * k, art.glow)
            f.glow(star[0], y, star[2], if (m.recent) 0.34f else 0.2f, 0xFFF4D8, 0.95f * tw, art.star, turn = if (m.recent) t * 0.1f else 0f)
        }
        if (awake) f.glow(0f, 0.9f, 16f, 7f, kit.lamp, 0.16f * k * (0.85f + 0.15f * sin(t * 0.4f)), art.glow, hazy = false)
    }

    private val star = FloatArray(3)

    /** Lamps as they are at this time: by day they hardly show. */
    protected fun lights(l: List<Lamp>): List<Lamp> = if (kit.dark) l else l.map { Lamp(it.x, it.y, it.z, it.rgb, it.power * 0.3f, it.reach, it.group) }

    /** A painted vault over one bay, with its ribs. */
    protected fun MeshBuilder.vault(arc: FloatArray, z: Float, bay: Float, web: Region, webColor: Int, stone: Region, rib: Int, shine: Float) {
        val n = arc.size / 2 - 1
        tex = web; color = webColor; bias = 0.35f; glow = shine
        for (i in 0 until n) {
            val xa = arc[i * 2]; val ya = arc[i * 2 + 1]; val xb = arc[(i + 1) * 2]; val yb = arc[(i + 1) * 2 + 1]
            quad(xa, ya, z, xb, yb, z, xb, yb, z + bay, xa, ya, z + bay, yb - ya, xa - xb, 0f, 1, 3, r = web.part((i % 7) / 7f, 0f, (i % 7 + 1) / 7f, 1f))
        }
        bias = 0f; glow = 0f; tex = stone; color = rib
        fun ribAt(za: Float, zb: Float, s: Int, th: Float) {
            val path = FloatArray((n + 1) * 3)
            for (i in 0..n) { path[i * 3] = s * arc[i * 2]; path[i * 3 + 1] = arc[i * 2 + 1] - 0.06f; path[i * 3 + 2] = za + (zb - za) * i / n }
            tube(path, 5) { th }
        }
        ribAt(z, z, 1, 0.11f); ribAt(z, z + bay, 1, 0.06f); ribAt(z, z + bay, -1, 0.06f)
    }

    /** Night blue with gold stars, painted ready: for vaults and domes. */
    protected fun starry(n: Int, ground: Int, ground2: Int, stars: Int = 6): Region = art.tile(n, n) { w, h ->
        val px = IntArray(n * n) { i -> AtlasPainter.blend(ground, ground2, AtlasPainter.fbm((i % n) / 40f, (i / n) / 40f, 12)) }
        drawBitmap(Bitmap.createBitmap(px, n, n, Bitmap.Config.ARGB_8888), 0f, 0f, null)
        val p = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFFFDF92.toInt() }
        for (j in 0 until stars) for (i in 0 until stars) {
            val x = (i + 0.5f + (j % 2) * 0.5f) * w / stars % w; val y = (j + 0.5f) * h / stars
            for (k in 0..2) { save(); rotate(60f * k, x, y); drawPath(android.graphics.Path().apply { moveTo(x - 1.6f, y); lineTo(x, y - 7f); lineTo(x + 1.6f, y); lineTo(x, y + 7f); close() }, p); restore() }
        }
    }

    /** A circle of light in the world, standing across the view. */
    protected fun ring(f: Frame3, x: Float, y: Float, z: Float, r: Float, width: Float, rgb: Int, a: Float, turn: Float = 0f, steps: Int = 40, part: Float = 1f) {
        if (a <= 0.01f) return
        f.threadFrom()
        for (i in 0..steps) { val b = turn + TAU_F * part * i / steps; f.threadTo(x + r * cos(b), y + r * sin(b), z, width, rgb, a, art.line) }
    }

    /** A candle flame with its halo; [on] false leaves the wick dark. */
    protected fun flame(f: Frame3, x: Float, y: Float, z: Float, t: Float, k: Int, on: Boolean = true, size: Float = 0.09f, halo: Int = kit.lamp) {
        if (!on) return
        val fl = 0.9f + 0.1f * sin(t * 8f + k * 1.9f) + 0.05f * sin(t * 15f + k)
        f.glow(x, y + size * 0.9f, z, size * 11f * fl, halo, 0.3f * fl, art.glow)
        f.glow(x + 0.008f * sin(t * 3f + k), y + size * 0.8f, z, size * 0.75f, 0xFFFFFF, 1f, art.flame, turn = 0.06f * sin(t * 2.3f + k), stretch = 1.5f * fl)
    }

    /** Motes hanging in the air of a box around the viewer; every one drifts on its own way. */
    protected fun motes(f: Frame3, t: Float, n: Int, seeds: FloatArray, w: Float, h: Float, z0: Float, z1: Float, rgb: Int, other: Int, size: Float = 0.02f, rise: Float = 0.05f, a: Float = 0.8f) {
        for (i in 0 until minOf(n, seeds.size / 4)) {
            val s0 = seeds[i * 4]; val s1 = seeds[i * 4 + 1]; val s2 = seeds[i * 4 + 2]; val s3 = seeds[i * 4 + 3]
            val y = ((s1 + t * rise * (0.3f + s3) / h) % 1f + 1f) % 1f
            val x = (s0 - 0.5f) * w + 0.25f * sin(t * (0.13f + s2 * 0.2f) + s3 * TAU_F)
            val z = z0 + (z1 - z0) * s2 + 0.2f * sin(t * 0.11f + s0 * TAU_F)
            val tw = 0.45f + 0.55f * sin(t * (0.6f + s3 * 1.4f) + s1 * TAU_F)
            f.glow(x, y * h, z, size * (0.6f + s3) * 2.4f, if (i % 4 == 0) other else rgb, a * tw * sin(y * PI_F), art.glow)
        }
    }

    protected fun seeds(n: Int, k: Int): FloatArray { val r = kit.rnd(k); return FloatArray(n * 4) { r.nextFloat() } }

    /** A path that never quite repeats: x, y, z around the origin, each within ±1. */
    protected fun wander(t: Float, k: Float, out: FloatArray) {
        out[0] = 0.62f * sin(t * 0.31f + k * 2.1f) + 0.38f * sin(t * 0.17f + k * 5.3f)
        out[1] = 0.6f * sin(t * 0.23f + k * 3.7f) + 0.4f * cos(t * 0.41f + k * 1.3f)
        out[2] = 0.62f * cos(t * 0.29f + k * 2.9f) + 0.38f * sin(t * 0.13f + k * 4.1f)
    }

    companion object {
        fun mixRgb(a: Int, b: Int, f: Float) = AtlasPainter.blend(a, b, f) and 0xFFFFFF
        fun dim(c: Int, f: Float) = AtlasPainter.shade(c, f) and 0xFFFFFF

        fun of(kit: SpaceKit): Space = when (kit.style.scene) {
            SceneKind.ARCHIVE -> ArchiveSpace(kit)
            SceneKind.OBSERVATORY -> ObservatorySpace(kit)
            SceneKind.FOREST -> ForestSpace(kit)
            SceneKind.SYMPHONY -> SymphonySpace(kit)
            SceneKind.MANUSCRIPT -> ManuscriptSpace(kit)
            SceneKind.CATHEDRAL -> CathedralSpace(kit)
            SceneKind.SACRED -> OrganSpace(kit)
        }
    }
}
