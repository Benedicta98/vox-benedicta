package hu.voxbenedicta.repertoire.ui.universe

import hu.voxbenedicta.repertoire.domain.engage.Collections
import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.domain.engage.Rarity
import hu.voxbenedicta.repertoire.domain.model.Piece
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.hypot
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random

/*
 * The musical universe as pure geometry (no Compose types, so it can be built off the main
 * thread and unit-tested).
 *
 * World space is an abstract plane centred on the galaxy core (0, 0); one unit ≈ 0.6 px on a
 * phone in the home view. Every piece is a constellation:
 *  - its stars are its bars (long pieces group neighbouring bars into one star: LOD),
 *  - consecutive stars are joined by bridges carrying the transitions between them,
 *  - its silhouette is a smooth curve drawn from the piece's own seed (composer + title),
 *  - its size follows its length, its hue its era, its distance from the core how recently
 *    it was practised; archived pieces drift to the dim outer rim.
 */

const val MAX_STARS_PER_CONSTELLATION = 120
const val MAX_TOTAL_STARS = 1500

/** One star = one bar or a run of neighbouring bars. */
class UStar(
    val constellation: Int,
    /** Index inside its constellation (bar order). */
    val index: Int,
    val firstBar: Int,
    val lastBar: Int,
    /** Mean bar level 0–4 (0 not practised … 4 stage-ready). */
    val level: Float,
    /** The highest bar level in the run. */
    val maxLevel: Int,
    val x: Float,
    val y: Float,
    /** Section anchors are drawn larger (first, last and every few stars). */
    val major: Boolean,
) {
    /** The visual state bucket 0–4 (a run counts as the level most of its bars reached). */
    val state: Int get() = level.roundToInt().coerceIn(0, 4)
}

/** A bridge between two consecutive stars. */
class UBridge(
    val constellation: Int,
    val from: Int,
    val to: Int,
    /** Share of stable transitions in the span 0–1. */
    val stable: Float,
    /** Share of transitions being practised 0–1. */
    val practicing: Float,
) {
    /** 0 dim thread, 1 practising, 2 stable light bridge. */
    val kind: Int get() = when {
        stable >= 0.75f -> 2
        stable + practicing >= 0.4f -> 1
        else -> 0
    }
}

class UConstellation(
    val pieceId: Long,
    val title: String,
    val composer: String,
    val era: Era?,
    val cx: Float,
    val cy: Float,
    val radius: Float,
    /** Range of this constellation's stars in [UniverseLayout.stars]. */
    val starStart: Int,
    val starEnd: Int,
    val bridgeStart: Int,
    val bridgeEnd: Int,
    val learned: Float,
    val stable: Float,
    val performance: Float,
    /** 0–1: completed works glow with a cosmic aura (1 = stage-ready). */
    val aura: Float,
    val archived: Boolean,
    val practicedToday: Boolean,
    val rarity: Rarity?,
    val seed: Int,
    /** Ignition order of the opening (0 = nearest the core). */
    val order: Int,
) {
    val starCount: Int get() = starEnd - starStart
}

/** A mote of galactic dust (the spiral arms and the bulge). */
class UDust(val x: Float, val y: Float, val tone: Int, val big: Boolean)

class UniverseLayout(
    val constellations: List<UConstellation>,
    val stars: List<UStar>,
    val bridges: List<UBridge>,
    val dust: List<UDust>,
    /** 0–1: the galaxy core brightens with the musician's level. */
    val core: Float,
    /** Radius that contains everything (world units). */
    val radius: Float,
) {
    val isEmpty: Boolean get() = constellations.isEmpty()
    val litStars: Int get() = stars.count { it.level >= 1.5f }

    /**
     * How high a work stands above the galactic plane: the better it is known and the safer its
     * transitions, the higher it rises; put away works sink a little below it.
     */
    fun lift(c: UConstellation): Float = when {
        constellations.size < 2 -> 0f
        c.archived -> -0.05f * radius
        else -> (0.03f + 0.12f * c.learned + 0.1f * c.stable) * radius
    }

    fun constellationAt(x: Float, y: Float, slack: Float = 1.15f): UConstellation? =
        constellations
            .filter { hypot(x - it.cx, y - it.cy) <= it.radius * slack }
            .minByOrNull { hypot(x - it.cx, y - it.cy) / it.radius }

    /** The star nearest to (x, y) within [maxDist] world units. */
    fun starAt(x: Float, y: Float, maxDist: Float): UStar? {
        var best: UStar? = null
        var bestD = maxDist
        for (s in stars) {
            val d = hypot(x - s.x, y - s.y)
            if (d < bestD) { bestD = d; best = s }
        }
        return best
    }

    companion object {
        val EMPTY = UniverseLayout(emptyList(), emptyList(), emptyList(), emptyList(), 0f, 600f)
    }
}

/** What the layout needs from a piece (keeps the engine independent of the database model). */
class UPiece(
    val id: Long,
    val title: String,
    val composer: String,
    val era: Era?,
    val bars: IntArray,
    val transitions: IntArray,
    val archived: Boolean,
    /** Last practice, or creation (epoch millis): recent pieces orbit nearer the core. */
    val recency: Long,
    val practicedToday: Boolean,
    val rarity: Rarity?,
) {
    companion object {
        fun of(p: Piece, todayStartMillis: Long, performed: Boolean = false, bridging: Boolean = true): UPiece = UPiece(
            id = p.id,
            title = p.fullTitle,
            composer = p.composer,
            era = p.era ?: Era.suggestFor(p.composer),
            bars = IntArray(p.progress.bars.size) { p.progress.bars[it] },
            transitions = IntArray(p.progress.transitions.size) { p.progress.transitions[it] },
            archived = p.archived,
            recency = p.lastPracticedAt ?: p.createdAt,
            practicedToday = (p.lastPracticedAt ?: 0L) >= todayStartMillis,
            rarity = Collections.cardRarity(p, performed, bridging),
        )
    }
}

object UniverseLayoutEngine {

    /** How many stars a piece of [bars] bars gets before the total cap (LOD). */
    fun starsFor(bars: Int): Int {
        if (bars <= 0) return 0
        val wanted = (6 + sqrt(bars.toFloat()) * 4.2f).roundToInt()
        return min(bars, min(wanted, MAX_STARS_PER_CONSTELLATION))
    }

    fun radiusFor(stars: Int): Float = 52f + 9.5f * sqrt(stars.toFloat())

    /** Stable seed of a piece: the same piece always draws the same constellation. */
    fun seedOf(composer: String, title: String): Int {
        var h = 1125899907
        for (ch in (composer.trim().lowercase() + "|" + title.trim().lowercase())) h = h * 31 + ch.code
        return h
    }

    /** Arm direction of an era (radians). */
    fun eraAngle(era: Era?): Float {
        val i = when (era) {
            Era.MEDIEVAL -> 0
            Era.RENAISSANCE -> 1
            Era.BAROQUE -> 2
            Era.CLASSICAL -> 3
            Era.ROMANTIC -> 4
            Era.MODERN -> 5
            Era.CONTEMPORARY -> 6
            Era.OTHER, null -> 7
        }
        return (i * 2.0 * PI / 8.0 + 0.35).toFloat()
    }

    fun build(pieces: List<UPiece>, level: Int, galaxySeed: Int = 7331): UniverseLayout {
        val active = pieces.filter { !it.archived && it.bars.isNotEmpty() }.sortedByDescending { it.recency }
        val archived = pieces.filter { it.archived && it.bars.isNotEmpty() }.sortedByDescending { it.recency }
        val ordered = active + archived

        // Star budgets with the global cap.
        val wanted = ordered.map { starsFor(it.bars.size) }
        val total = wanted.sum()
        val budget = if (total <= MAX_TOTAL_STARS) wanted else {
            val f = MAX_TOTAL_STARS.toFloat() / total
            wanted.map { w -> max(min(w, 6), (w * f).toInt()) }
        }

        val stars = ArrayList<UStar>(budget.sum())
        val bridges = ArrayList<UBridge>(budget.sum())
        val consts = ArrayList<UConstellation>(ordered.size)
        val placed = ArrayList<FloatArray>() // cx, cy, r

        var activeMaxR = 0f
        ordered.forEachIndexed { ci, p ->
            val n = budget[ci]
            val r = radiusFor(n)
            val seed = seedOf(p.composer, p.title)
            // ---- placement on the galaxy ----
            val (cx, cy) = if (!p.archived) {
                val rank = ci
                var dist = 175f + rank * 62f + r * 0.4f
                val arm = eraAngle(p.era)
                val jitter = Random(seed).nextFloat() * 0.5f - 0.25f
                var pos: Pair<Float, Float>
                var guard = 0
                while (true) {
                    val theta = arm + 0.85f * ln(dist / 150f) + jitter
                    pos = dist * cos(theta) to dist * sin(theta)
                    val clash = placed.any { o -> hypot(pos.first - o[0], pos.second - o[1]) < r + o[2] + 26f }
                    if (!clash || guard++ > 80) break
                    dist += 26f
                }
                activeMaxR = max(activeMaxR, dist + r)
                pos
            } else {
                val k = ci - active.size
                val ring = max(activeMaxR, 420f) + 200f + (k / 10) * 160f
                val theta = (k % 10) * (2 * PI / 10).toFloat() + 0.6f + (k / 10) * 0.3f
                var pos = ring * cos(theta) to ring * sin(theta)
                var guard = 0
                while (placed.any { o -> hypot(pos.first - o[0], pos.second - o[1]) < r + o[2] + 20f } && guard++ < 40) {
                    pos = pos.first * 1.08f to pos.second * 1.08f
                }
                pos
            }
            placed += floatArrayOf(cx, cy, r)

            // ---- the constellation's figure ----
            val pts = figure(seed, n, r)
            val starStart = stars.size
            val bars = p.bars
            val majorEvery = max(4, n / 7)
            for (k in 0 until n) {
                val first = (k.toLong() * bars.size / n).toInt()
                val last = (((k + 1).toLong() * bars.size / n).toInt() - 1).coerceAtLeast(first)
                var sum = 0
                var mx = 0
                for (b in first..last) { sum += bars[b]; mx = max(mx, bars[b]) }
                val mean = sum.toFloat() / (last - first + 1)
                stars += UStar(ci, k, first, last, mean, mx, cx + pts[2 * k], cy + pts[2 * k + 1], k == 0 || k == n - 1 || k % majorEvery == 0)
            }
            val bridgeStart = bridges.size
            val tr = p.transitions
            for (k in 0 until n - 1) {
                val a = stars[starStart + k]
                val b = stars[starStart + k + 1]
                // Transitions from the middle of one run to the middle of the next.
                val from = ((a.firstBar + a.lastBar) / 2).coerceAtMost(tr.size - 1)
                val to = ((b.firstBar + b.lastBar) / 2 - 1).coerceAtMost(tr.size - 1)
                var st = 0
                var pr = 0
                var cnt = 0
                if (from >= 0) for (t in from..max(from, to)) { cnt++; if (tr[t] >= 2) st++ else if (tr[t] == 1) pr++ }
                val c = max(cnt, 1)
                bridges += UBridge(ci, starStart + k, starStart + k + 1, st.toFloat() / c, pr.toFloat() / c)
            }

            val nb = bars.size.toFloat()
            val learned = bars.count { it >= 2 } / nb
            val stable = bars.count { it >= 3 } / nb
            val perf = bars.count { it >= 4 } / nb
            val aura = when {
                perf >= 1f -> 1f
                learned >= 1f -> 0.7f
                else -> 0f
            }
            consts += UConstellation(
                pieceId = p.id, title = p.title, composer = p.composer, era = p.era,
                cx = cx, cy = cy, radius = r,
                starStart = starStart, starEnd = stars.size, bridgeStart = bridgeStart, bridgeEnd = bridges.size,
                learned = learned, stable = stable, performance = perf, aura = aura,
                archived = p.archived, practicedToday = p.practicedToday && !p.archived, rarity = p.rarity,
                seed = seed, order = 0,
            )
        }

        // Ignition order: from the core outwards.
        val byDist = consts.indices.sortedBy { hypot(consts[it].cx, consts[it].cy) }
        val order = IntArray(consts.size).also { o -> byDist.forEachIndexed { rank, i -> o[i] = rank } }
        val finalConsts = consts.mapIndexed { i, c ->
            UConstellation(
                c.pieceId, c.title, c.composer, c.era, c.cx, c.cy, c.radius, c.starStart, c.starEnd, c.bridgeStart, c.bridgeEnd,
                c.learned, c.stable, c.performance, c.aura, c.archived, c.practicedToday, c.rarity, c.seed, order[i],
            )
        }

        val extent = finalConsts.maxOfOrNull { hypot(it.cx, it.cy) + it.radius } ?: 0f
        val radius = max(extent, 520f)
        val learnedBars = pieces.sumOf { p -> p.bars.count { it >= 2 } }
        val dust = dust(galaxySeed, max(activeMaxR, 520f), (320 + learnedBars * 2).coerceAtMost(1100))
        val core = (0.3f + 0.7f * (level.coerceAtLeast(0) / 40f)).coerceIn(0.3f, 1f)
        return UniverseLayout(finalConsts, stars, bridges, dust, core, radius)
    }

    /**
     * The silhouette: a smooth Catmull-Rom curve through a seeded, gently curling walk,
     * fitted into [radius] and sampled into [n] evenly spaced stars. Returns x0,y0,x1,y1,…
     * relative to the constellation centre.
     */
    fun figure(seed: Int, n: Int, radius: Float): FloatArray {
        if (n <= 0) return FloatArray(0)
        val rnd = Random(seed)
        val k = (3 + n / 22).coerceIn(3, 8)
        val cpx = FloatArray(k)
        val cpy = FloatArray(k)
        var ang = rnd.nextFloat() * 2f * PI.toFloat()
        val curl = (if (rnd.nextBoolean()) 1f else -1f) * (0.35f + rnd.nextFloat() * 0.5f)
        var x = 0f
        var y = 0f
        for (i in 0 until k) {
            cpx[i] = x
            cpy[i] = y
            ang += curl + (rnd.nextFloat() - 0.5f) * 1.5f
            val step = 0.7f + rnd.nextFloat() * 0.6f
            x += cos(ang) * step
            y += sin(ang) * step
        }
        // Dense polyline along the spline.
        val seg = 24
        val dense = ArrayList<Float>((k - 1) * seg * 2 + 2)
        fun cp(i: Int, arr: FloatArray) = arr[i.coerceIn(0, k - 1)]
        for (i in 0 until k - 1) {
            for (s in 0 until seg) {
                val t = s / seg.toFloat()
                dense += catmull(cp(i - 1, cpx), cp(i, cpx), cp(i + 1, cpx), cp(i + 2, cpx), t)
                dense += catmull(cp(i - 1, cpy), cp(i, cpy), cp(i + 1, cpy), cp(i + 2, cpy), t)
            }
        }
        dense += cpx[k - 1]
        dense += cpy[k - 1]
        val m = dense.size / 2
        // Arc length.
        val acc = FloatArray(m)
        for (i in 1 until m) acc[i] = acc[i - 1] + hypot(dense[2 * i] - dense[2 * i - 2], dense[2 * i + 1] - dense[2 * i - 1])
        val len = acc[m - 1].coerceAtLeast(1e-3f)
        val out = FloatArray(n * 2)
        var j = 0
        for (s in 0 until n) {
            val target = if (n == 1) len / 2 else len * s / (n - 1)
            while (j < m - 2 && acc[j + 1] < target) j++
            val span = (acc[j + 1] - acc[j]).coerceAtLeast(1e-6f)
            val t = ((target - acc[j]) / span).coerceIn(0f, 1f)
            out[2 * s] = dense[2 * j] + (dense[2 * j + 2] - dense[2 * j]) * t
            out[2 * s + 1] = dense[2 * j + 1] + (dense[2 * j + 3] - dense[2 * j + 1]) * t
        }
        // Organic jitter across the line.
        val jit = Random(seed xor 0x5f3759df)
        for (s in 0 until n) {
            out[2 * s] += (jit.nextFloat() - 0.5f) * 0.12f
            out[2 * s + 1] += (jit.nextFloat() - 0.5f) * 0.12f
        }
        // Centre and fit into the radius.
        var mx = 0f
        var my = 0f
        for (s in 0 until n) { mx += out[2 * s]; my += out[2 * s + 1] }
        mx /= n; my /= n
        var maxD = 1e-3f
        for (s in 0 until n) {
            out[2 * s] -= mx; out[2 * s + 1] -= my
            maxD = max(maxD, hypot(out[2 * s], out[2 * s + 1]))
        }
        val f = radius * 0.86f / maxD
        for (i in out.indices) out[i] *= f
        return out
    }

    private fun catmull(p0: Float, p1: Float, p2: Float, p3: Float, t: Float): Float {
        val t2 = t * t
        val t3 = t2 * t
        return 0.5f * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
    }

    /** Two grand spiral arms and a bulge of old stars. */
    private fun dust(seed: Int, radius: Float, count: Int): List<UDust> {
        val rnd = Random(seed)
        val out = ArrayList<UDust>(count)
        for (i in 0 until count) {
            val bulge = i % 5 == 0
            if (bulge) {
                val rr = (abs(gauss(rnd)) * 0.18f) * radius
                val a = rnd.nextFloat() * 2 * PI.toFloat()
                out += UDust(rr * cos(a), rr * sin(a) * 0.82f, 0, rnd.nextFloat() < 0.08f)
            } else {
                val u = rnd.nextFloat()
                val rr = (0.12f + u * 1.0f) * radius
                val arm = if (rnd.nextBoolean()) 0f else PI.toFloat()
                val theta = arm + 1.15f * ln(rr / (radius * 0.12f)) + gauss(rnd) * (0.2f + 0.12f * u)
                val spread = gauss(rnd) * radius * 0.035f
                val x = rr * cos(theta) - spread * sin(theta)
                val y = rr * sin(theta) + spread * cos(theta)
                val tone = when {
                    u < 0.3f -> 0
                    u < 0.65f -> 1
                    else -> 2
                }
                out += UDust(x, y, tone, rnd.nextFloat() < 0.05f)
            }
        }
        return out
    }

    private fun abs(v: Float) = if (v < 0) -v else v

    private fun gauss(rnd: Random): Float {
        // Box–Muller (one sample).
        val u1 = rnd.nextFloat().coerceAtLeast(1e-6f)
        val u2 = rnd.nextFloat()
        return (sqrt(-2f * ln(u1)) * cos(2f * PI.toFloat() * u2))
    }

    /** Soft exponential fall-off used by the renderer for ignition timing. */
    fun ease(x: Float): Float = 1f - exp(-4f * x.coerceIn(0f, 1f))

    /** Angle of a point seen from the core (used for comet tails). */
    fun angleOf(x: Float, y: Float): Float = atan2(y, x)
}
