package hu.voxbenedicta.repertoire.domain.irz

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random

/** Where everything stands on the map of musical knowledge. World units, centre (0, 0). */
class AtlasLayout(val works: List<Node>, val ideas: List<Node>, val radius: Float) {
    data class Node(val id: Long, val x: Float, val y: Float)

    private val ideaById = ideas.associateBy { it.id }
    private val workById = works.associateBy { it.id }
    fun idea(id: Long): Node? = ideaById[id]
    fun work(id: Long): Node? = workById[id]

    companion object {
        val EMPTY = AtlasLayout(emptyList(), emptyList(), 230f)

        private const val GAP = 92f

        /**
         * The works form the outer circle, neighbours sharing the most. An idea stands near the
         * works it lives in, so an idea that joins works comes to stand between them. The same
         * knowledge always gives the same map.
         */
        fun of(net: KnowledgeNet, works: List<Long>): AtlasLayout {
            val shown = works.filter { w -> net.links.any { it.pieceId == w } }
            val order = order(net, shown)
            val ideas = net.knowledge.sortedBy { it.id }
            val r = max(230f, max(GAP * sqrt(ideas.size.toFloat()) * 0.95f, order.size * 120f / (2 * PI.toFloat())))
            val at = order.withIndex().associate { (i, id) ->
                val a = -PI / 2 + 2 * PI * i / max(1, order.size)
                id to floatArrayOf((r * cos(a)).toFloat(), (r * sin(a)).toFloat())
            }
            val n = ideas.size
            val x = FloatArray(n)
            val y = FloatArray(n)
            val homes = ideas.map { k -> net.worksOf(k.id).mapNotNull { at[it] } }
            for (i in 0 until n) {
                val rnd = Random(ideas[i].id * 7919 + 17)
                val h = homes[i]
                val pull = if (h.size > 1) 0.92f else 0.62f
                x[i] = (if (h.isEmpty()) 0f else h.sumOf { it[0].toDouble() }.toFloat() / h.size * pull) + (rnd.nextFloat() - 0.5f) * GAP
                y[i] = (if (h.isEmpty()) 0f else h.sumOf { it[1].toDouble() }.toFloat() / h.size * pull) + (rnd.nextFloat() - 0.5f) * GAP
            }
            val index = ideas.withIndex().associate { (i, k) -> k.id to i }
            val ties = net.relations.mapNotNull { t -> index[t.parentId]?.let { a -> index[t.childId]?.let { b -> a to b } } }
            val rounds = if (n > 160) 60 else 140
            repeat(rounds) { round ->
                val heat = 1f - round / rounds.toFloat()
                for ((a, b) in ties) {
                    val dx = x[b] - x[a]
                    val dy = y[b] - y[a]
                    val d = hypot(dx, dy)
                    if (d > GAP * 1.4f) {
                        val f = (d - GAP * 1.4f) / d * 0.05f * heat
                        x[a] += dx * f; y[a] += dy * f; x[b] -= dx * f; y[b] -= dy * f
                    }
                }
                for (i in 0 until n) for (j in i + 1 until n) {
                    var dx = x[j] - x[i]
                    var dy = y[j] - y[i]
                    var d = hypot(dx, dy)
                    if (d >= GAP) continue
                    if (d < 0.01f) { dx = 1f; dy = (i - j).toFloat(); d = hypot(dx, dy) }
                    val f = (GAP - d) / d * 0.5f
                    x[i] -= dx * f; y[i] -= dy * f; x[j] += dx * f; y[j] += dy * f
                }
                // Room around the works, and nobody leaves the sky.
                for (i in 0 until n) {
                    for (w in at.values) {
                        val dx = x[i] - w[0]
                        val dy = y[i] - w[1]
                        val d = hypot(dx, dy)
                        if (d < GAP) { val f = (GAP - d) / max(d, 0.01f); x[i] += dx * f + 0.01f; y[i] += dy * f }
                    }
                    val d = hypot(x[i], y[i])
                    if (d > r * 1.05f) { x[i] *= r * 1.05f / d; y[i] *= r * 1.05f / d }
                }
            }
            return AtlasLayout(at.map { (id, p) -> Node(id, p[0], p[1]) }, ideas.mapIndexed { i, k -> Node(k.id, x[i], y[i]) }, r + GAP)
        }

        /** A walk around the circle that keeps works with common ideas side by side. */
        private fun order(net: KnowledgeNet, works: List<Long>): List<Long> {
            if (works.size < 3) return works
            val weight = HashMap<Pair<Long, Long>, Int>()
            for (b in net.bridges) { weight[b.a to b.b] = b.strength; weight[b.b to b.a] = b.strength }
            val rest = works.sorted().toMutableList()
            val out = arrayListOf(rest.maxByOrNull { w -> rest.sumOf { weight[w to it] ?: 0 } }!!)
            rest -= out.first()
            while (rest.isNotEmpty()) {
                val next = rest.maxByOrNull { weight[out.last() to it] ?: 0 }!!
                out += next
                rest -= next
            }
            return out
        }
    }
}
