package hu.voxbenedicta.repertoire.domain.irz

import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.LevelArray
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

/** A lifetime's repertoire must not make the app wait: 300 works of 400 bars, 1000 ideas, 4000 places. */
class LargeRepertoireTest {
    private val rnd = Random(7)
    private val pieces = (1L..300L).map { id ->
        val bars = LevelArray.decode(String(CharArray(400) { '0' + rnd.nextInt(4) }), 400)
        val tr = LevelArray.decode(String(CharArray(399) { '0' + rnd.nextInt(3) }), 399)
        Piece(id = id, composer = "Bach", title = "Mű $id", totalBars = 400, startEpochDay = 0, progress = PieceProgress(bars, bars, tr, tr))
    }
    private val ideas = (1L..1000L).map { Knowledge(it, KnowledgeType.entries[(it % KnowledgeType.entries.size).toInt()], "Gondolat $it") }
    private val links = (1L..4000L).map { KnowledgeLink(it, rnd.nextLong(1, 1001), rnd.nextLong(1, 301), null, LinkRole.entries[rnd.nextInt(LinkRole.entries.size)], rnd.nextInt(390)) }

    private fun <T> timed(what: String, limitMs: Long, block: () -> T): T {
        val t = System.nanoTime()
        val r = block()
        val ms = (System.nanoTime() - t) / 1_000_000
        println("LARGE $what: $ms ms")
        // Generous on purpose: this guards against a wrong order of growth, not against a busy machine.
        assertTrue("$what took $ms ms", ms < limitMs)
        return r
    }

    @Test
    fun everythingStaysQuick() {
        val net = timed("net", 1500) { KnowledgeNet(ideas, links, emptyList()).also { n -> ideas.forEach { n.state(it.id) } } }
        timed("bridges", 1500) { net.bridges }
        timed("atlas", 4000) { AtlasLayout.of(net, pieces.map { it.id }) }
        val maps = timed("development", 3000) { pieces.map { p -> Dimension.entries.map { Development.estimate(it, p, null, 100, { 0L }) } } }
        assertTrue(maps.size == 300)
        val works = pieces.map { p -> WeaveWork(p, LifePhase.LEARNING, 3, sections = (0L..7L).map { WorkSection(p.id * 10 + it, p.id, "S$it", (it * 50).toInt(), (it * 50 + 49).toInt()) }) }
        val woven = timed("weaves", 4000) { Weaver.weaves(WeaveInput(works, net, seed = 5)) }
        assertTrue(woven.isNotEmpty())
        timed("quests", 4000) { Quests.pick(Quests.pool(works, net), 5) }
    }
}
