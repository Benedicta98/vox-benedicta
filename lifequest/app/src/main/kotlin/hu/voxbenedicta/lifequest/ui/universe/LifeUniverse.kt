package hu.voxbenedicta.lifequest.ui.universe

import hu.voxbenedicta.lifequest.domain.engage.LifeCollections
import hu.voxbenedicta.lifequest.domain.model.ProjectStatus
import hu.voxbenedicta.lifequest.domain.model.QuestKind
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random

/*
 * The life universe as pure geometry (no Compose types, so it is built off the main thread and
 * unit-tested).
 *
 * World space is a plane centred on the core (0, 0): the person, brighter with every level.
 * Every life area is a galaxy on a ring round the core, as large as the number of its quests;
 * every quest and habit is a star in it, as bright as its real completions (the rarity of its
 * card); a main quest draws its quests together into a constellation, and a completed one
 * keeps a golden monument; a habit anchored to another is joined to it by a thread of light,
 * across galaxies if need be. The dust of the spiral arms grows with everything ever done.
 */

const val MAX_UNIVERSE_STARS = 600

/**
 * The ring is an upright ellipse: phones are held upright, so the universe fills the screen
 * instead of floating in a band across its middle. Stretching only ever widens the gaps.
 */
const val UNIVERSE_STRETCH_Y = 1.45f

/** What the universe needs from a life area. */
class URealm(val id: Long, val name: String, val hue: Float, val level: Int)

/** What the universe needs from a quest or habit. */
class UQuest(
    val id: Long,
    val title: String,
    val realmId: Long?,
    val mainQuestId: Long?,
    val habit: Boolean,
    val completions: Int,
    val doneToday: Boolean,
    val anchorId: Long?,
    val sortOrder: Int = 0,
)

/** What the universe needs from a main quest. */
class UMainQuest(val id: Long, val title: String, val realmId: Long?, val completed: Boolean)

/** One star: a quest or a habit. */
class LStar(
    val questId: Long,
    val title: String,
    val galaxy: Int,
    val x: Float,
    val y: Float,
    /** 0 never done; 1–5 the card's rarity (common … mythic). */
    val tier: Int,
    val completions: Int,
    val habit: Boolean,
    val today: Boolean,
)

/** One life area. [realmId] is null for the quests that belong to no area. */
class LGalaxy(
    val realmId: Long?,
    val name: String,
    val hue: Float,
    val level: Int,
    val cx: Float,
    val cy: Float,
    val radius: Float,
    val starStart: Int,
    val starEnd: Int,
    /** Ignition order of the opening: round the ring from the top. */
    val order: Int,
    val seed: Int,
) {
    val starCount: Int get() = starEnd - starStart
}

/** A main quest: its quests' stars joined in order; a completed one keeps a monument. */
class LConstellation(
    val mainQuestId: Long,
    val title: String,
    val galaxy: Int,
    val stars: IntArray,
    val completed: Boolean,
    val cx: Float,
    val cy: Float,
)

/** A habit chain: the anchor's star and the linked habit's star. */
class LThread(val from: Int, val to: Int)

/** A mote of the spiral arms (tone 0 warm, 1 mid, 2 cool). */
class LDust(val x: Float, val y: Float, val tone: Int, val big: Boolean)

class LifeUniverseLayout(
    val galaxies: List<LGalaxy>,
    val stars: List<LStar>,
    val constellations: List<LConstellation>,
    val threads: List<LThread>,
    val dust: List<LDust>,
    /** 0.3–1: the core brightens with the person's level. */
    val core: Float,
    /** Radius that holds everything (world units). */
    val radius: Float,
    /** Half-width and half-height of the box that holds every galaxy (world units). */
    val extentX: Float = radius,
    val extentY: Float = radius,
) {
    val isEmpty: Boolean get() = galaxies.isEmpty()
    val litStars: Int get() = stars.count { it.tier > 0 }
    val monuments: Int get() = constellations.count { it.completed }

    fun galaxyOf(realmId: Long?): LGalaxy? = galaxies.firstOrNull { it.realmId == realmId }

    fun starOf(questId: Long): Int = stars.indexOfFirst { it.questId == questId }

    /** The galaxy whose disc holds (x, y), the nearest centre first. */
    fun galaxyAt(x: Float, y: Float, slack: Float = 1.1f): LGalaxy? =
        galaxies.filter { hypot(x - it.cx, y - it.cy) <= it.radius * slack }.minByOrNull { hypot(x - it.cx, y - it.cy) / it.radius }

    /** The star nearest to (x, y) within [maxDist] world units. */
    fun starAt(x: Float, y: Float, maxDist: Float): LStar? {
        var best: LStar? = null
        var bestD = maxDist
        for (s in stars) {
            val d = hypot(x - s.x, y - s.y)
            if (d < bestD) { bestD = d; best = s }
        }
        return best
    }

    /**
     * What a selected quest is tied to: the other stars of its main quest and of its habit chain
     * (both directions), never the quest itself.
     */
    fun kin(questId: Long): Set<Int> {
        val me = starOf(questId)
        if (me < 0) return emptySet()
        val out = HashSet<Int>()
        for (c in constellations) if (me in c.stars) c.stars.forEach { out += it }
        for (t in threads) {
            if (t.from == me) out += t.to
            if (t.to == me) out += t.from
        }
        out -= me
        return out
    }

    companion object {
        val EMPTY = LifeUniverseLayout(emptyList(), emptyList(), emptyList(), emptyList(), emptyList(), 0.3f, 600f)
    }
}

object LifeUniverseEngine {
    private const val GOLDEN = 2.3999631f

    /** Disc radius of a galaxy of [stars] stars. */
    fun radiusFor(stars: Int): Float = 64f + 15f * sqrt(stars.coerceAtLeast(1).toFloat())

    /** The star's tier: 0 never done, else 1 + the rarity of its card. */
    fun tierOf(completions: Int): Int = LifeCollections.cardRarity(completions)?.let { it.ordinal + 1 } ?: 0

    /**
     * The universe of [realms], [quests] and [mainQuests] at [level]. [unaligned] names the
     * galaxy of quests that belong to no area (shown only when there are any).
     */
    fun build(
        realms: List<URealm>,
        quests: List<UQuest>,
        mainQuests: List<UMainQuest>,
        level: Int,
        unaligned: String = "",
    ): LifeUniverseLayout {
        val realmIds = realms.map { it.id }.toSet()
        val byRealm = quests.groupBy { if (it.realmId in realmIds) it.realmId else null }
        val groups = ArrayList<Pair<URealm?, List<UQuest>>>()
        for (r in realms) groups += r to (byRealm[r.id] ?: emptyList())
        byRealm[null]?.takeIf { it.isNotEmpty() }?.let { groups += null to it }
        if (groups.isEmpty()) return LifeUniverseLayout.EMPTY

        // Star budget: the most-done quests first when there are very many.
        val total = groups.sumOf { it.second.size }
        val keep: Set<Long>? = if (total <= MAX_UNIVERSE_STARS) null else
            quests.sortedWith(compareByDescending<UQuest> { it.completions }.thenBy { it.id }).take(MAX_UNIVERSE_STARS).map { it.id }.toSet()
        val members = groups.map { (r, qs) ->
            r to qs.filter { keep == null || it.id in keep }
                .sortedWith(compareByDescending<UQuest> { it.completions }.thenBy { it.sortOrder }.thenBy { it.id })
        }

        // The ring: wide enough that neighbouring discs never touch.
        val n = members.size
        val radii = members.map { radiusFor(it.second.size) }
        val maxR = radii.maxOrNull() ?: 0f
        val ring = if (n == 1) 0f else max(230f + maxR, (2 * maxR + 56f) / (2f * sin(PI.toFloat() / n)))

        val stars = ArrayList<LStar>()
        val galaxies = ArrayList<LGalaxy>(n)
        val starOfQuest = HashMap<Long, Int>()
        members.forEachIndexed { gi, (realm, qs) ->
            val angle = -PI.toFloat() / 2 + gi * 2f * PI.toFloat() / n
            val cx = ring * cos(angle)
            val cy = ring * UNIVERSE_STRETCH_Y * sin(angle)
            val r = radii[gi]
            val seed = ((realm?.id ?: -1L) * 2_654_435_761L).toInt() xor (realm?.name ?: unaligned).hashCode()
            val turn = Random(seed).nextFloat() * 2f * PI.toFloat()
            val start = stars.size
            val m = qs.size
            qs.forEachIndexed { k, q ->
                // A sunflower spiral: the most-done stars nearest the galaxy's heart.
                val rr = r * 0.86f * sqrt((k + 0.6f) / (m + 0.6f))
                val a = turn + k * GOLDEN
                starOfQuest[q.id] = stars.size
                stars += LStar(
                    q.id, q.title, gi, cx + rr * cos(a), cy + rr * sin(a) * 0.86f,
                    tierOf(q.completions), q.completions, q.habit, q.doneToday,
                )
            }
            galaxies += LGalaxy(realm?.id, realm?.name ?: unaligned, realm?.hue ?: 215f, realm?.level ?: 0, cx, cy, r, start, stars.size, gi, seed)
        }

        val constellations = mainQuests.mapNotNull { mq ->
            val idx = quests.filter { it.mainQuestId == mq.id }.sortedWith(compareBy<UQuest> { it.sortOrder }.thenBy { it.id })
                .mapNotNull { starOfQuest[it.id] }
            val home = mq.realmId?.let { id -> galaxies.indexOfFirst { it.realmId == id } }?.takeIf { it >= 0 }
            if (idx.isEmpty()) {
                // A main quest done without quests of its own still keeps its monument: on the
                // rim of its galaxy (or of the free stars), never lost.
                if (!mq.completed) return@mapNotNull null
                val g = home ?: galaxies.indexOfFirst { it.realmId == null }.takeIf { it >= 0 } ?: return@mapNotNull null
                val gal = galaxies[g]
                val a = Random(mq.id.toInt() * 31 + 7).nextFloat() * 2f * PI.toFloat()
                return@mapNotNull LConstellation(mq.id, mq.title, g, IntArray(0), true, gal.cx + gal.radius * 0.93f * cos(a), gal.cy + gal.radius * 0.93f * sin(a) * 0.86f)
            }
            val g = home ?: stars[idx.first()].galaxy
            LConstellation(mq.id, mq.title, g, idx.toIntArray(), mq.completed, idx.map { stars[it].x }.average().toFloat(), idx.map { stars[it].y }.average().toFloat())
        }
        val threads = quests.mapNotNull { q ->
            val a = q.anchorId?.let { starOfQuest[it] } ?: return@mapNotNull null
            val b = starOfQuest[q.id] ?: return@mapNotNull null
            if (a == b) null else LThread(a, b)
        }

        val extent = galaxies.maxOfOrNull { hypot(it.cx, it.cy) + it.radius } ?: 0f
        val radius = max(extent * 1.04f, 360f)
        val ex = max((galaxies.maxOfOrNull { kotlin.math.abs(it.cx) + it.radius } ?: 0f) * 1.04f, 300f)
        val ey = max((galaxies.maxOfOrNull { kotlin.math.abs(it.cy) + it.radius } ?: 0f) * 1.04f, 300f)
        val done = quests.sumOf { it.completions.toLong() }
        val dust = dust(4711, ex, (260 + done / 2).coerceAtMost(1100L).toInt())
        val core = (0.3f + 0.7f * (level.coerceAtLeast(0) / 40f)).coerceIn(0.3f, 1f)
        return LifeUniverseLayout(galaxies, stars, constellations, threads, dust, core, radius, ex, ey)
    }

    /** Two grand spiral arms and a bulge round the core. */
    private fun dust(seed: Int, radius: Float, count: Int): List<LDust> {
        val rnd = Random(seed)
        val out = ArrayList<LDust>(count)
        for (i in 0 until count) {
            if (i % 5 == 0) {
                val rr = kotlin.math.abs(gauss(rnd)) * 0.14f * radius
                val a = rnd.nextFloat() * 2 * PI.toFloat()
                out += LDust(rr * cos(a), rr * sin(a) * 0.82f * UNIVERSE_STRETCH_Y, 0, rnd.nextFloat() < 0.08f)
            } else {
                val u = rnd.nextFloat()
                val rr = (0.1f + u * 0.95f) * radius
                val arm = if (rnd.nextBoolean()) 0f else PI.toFloat()
                val theta = arm + 1.15f * ln(rr / (radius * 0.1f)) + gauss(rnd) * (0.2f + 0.12f * u)
                val spread = gauss(rnd) * radius * 0.035f
                out += LDust(rr * cos(theta) - spread * sin(theta), (rr * sin(theta) + spread * cos(theta)) * UNIVERSE_STRETCH_Y, if (u < 0.3f) 0 else if (u < 0.65f) 1 else 2, rnd.nextFloat() < 0.05f)
            }
        }
        return out
    }

    private fun gauss(rnd: Random): Float {
        val u1 = rnd.nextFloat().coerceAtLeast(1e-6f)
        val u2 = rnd.nextFloat()
        return sqrt(-2f * ln(u1)) * cos(2f * PI.toFloat() * u2)
    }

    /** How far galaxy [order] of [n] has ignited at intro progress [t] (0..1): from the top, round the ring. */
    fun ignition(t: Float, order: Int, n: Int): Float {
        if (t >= 1f) return 1f
        val span = 1f / (n + 2)
        val x = ((t - (order + 1) * span * 0.9f) / (span * 2.2f)).coerceIn(0f, 1f)
        return x * x * (3 - 2 * x)
    }

    /** The core lights first, during the first sixth of the intro. */
    fun coreIgnition(t: Float): Float = (t * 6f).coerceIn(0f, 1f).let { it * it * (3 - 2 * it) }

    /** Builds the universe's inputs from the app's state. */
    fun inputs(state: hu.voxbenedicta.lifequest.LifeState): Triple<List<URealm>, List<UQuest>, List<UMainQuest>> {
        val realms = state.activeBranches.sortedBy { it.sortOrder }.map { URealm(it.id, it.name, it.hue, state.progress.branchLevel(it.id).level) }
        val quests = state.quests.filter { !it.archived }.map { q ->
            val st = state.completions(q.id)
            UQuest(
                q.id, q.title, q.branchId, q.projectId, q.kind == QuestKind.HABIT,
                state.progress.questCompletions[q.id] ?: st.total, st.today > 0, q.anchorQuestId, q.sortOrder,
            )
        }
        val mains = state.projects.filter { it.status != ProjectStatus.ARCHIVED }.map { UMainQuest(it.id, it.title, it.branchId, it.status == ProjectStatus.COMPLETED) }
        return Triple(realms, quests, mains)
    }

    /** Keeps the arithmetic honest in tests: the smallest gap between two galaxy discs. */
    fun minGap(layout: LifeUniverseLayout): Float {
        var best = Float.MAX_VALUE
        val g = layout.galaxies
        for (i in g.indices) for (j in i + 1 until g.size) {
            best = min(best, hypot(g[i].cx - g[j].cx, g[i].cy - g[j].cy) - g[i].radius - g[j].radius)
        }
        return best
    }
}
