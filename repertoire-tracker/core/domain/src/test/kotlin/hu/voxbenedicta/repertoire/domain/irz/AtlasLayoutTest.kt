package hu.voxbenedicta.repertoire.domain.irz

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.hypot

class AtlasLayoutTest {
    private fun idea(id: Long) = Knowledge(id, KnowledgeType.SEQUENCE, "i$id")
    private fun met(id: Long, k: Long, piece: Long) = KnowledgeLink(id, k, piece)

    private fun net(n: Int, works: Int): KnowledgeNet {
        val ideas = (1L..n).map { idea(it) }
        val links = ideas.flatMapIndexed { i, k -> listOf(met(i * 2L + 1, k.id, 1L + i % works), met(i * 2L + 2, k.id, 1L + (i * 3 + 1) % works)) }
        return KnowledgeNet(ideas, links, listOf(KnowledgeRelation(1, 2)))
    }

    @Test
    fun theSameKnowledgeGivesTheSameMap() {
        val a = AtlasLayout.of(net(24, 6), (1L..6).toList())
        val b = AtlasLayout.of(net(24, 6), (1L..6).toList().reversed())
        assertEquals(a.ideas, b.ideas)
        assertEquals(a.works.toSet(), b.works.toSet())
    }

    @Test
    fun ideasDoNotStandOnEachOtherAndStayInside() {
        val l = AtlasLayout.of(net(60, 9), (1L..9).toList())
        assertEquals(60, l.ideas.size)
        var close = 0
        for (i in l.ideas) {
            assertTrue(hypot(i.x, i.y) <= l.radius)
            for (j in l.ideas) if (i.id < j.id && hypot(i.x - j.x, i.y - j.y) < 46f) close++
        }
        assertTrue("$close pairs too close", close <= 2)
    }

    @Test
    fun anIdeaOfTwoWorksStandsBetweenThem() {
        val net = KnowledgeNet(listOf(idea(1), idea(2)), listOf(met(1, 1, 10), met(2, 1, 20), met(3, 2, 10)))
        val l = AtlasLayout.of(net, listOf(10, 20, 30))
        assertEquals("a work without ideas is not on this map", 2, l.works.size)
        fun d(k: Long, w: Long) = hypot(l.idea(k)!!.x - l.work(w)!!.x, l.idea(k)!!.y - l.work(w)!!.y)
        assertTrue(kotlin.math.abs(d(1, 10) - d(1, 20)) < l.radius * 0.6f)
        assertTrue(d(2, 10) < d(2, 20))
    }

    @Test
    fun anEmptyNetIsAnEmptySky() {
        val l = AtlasLayout.of(KnowledgeNet.EMPTY, listOf(1, 2))
        assertTrue(l.ideas.isEmpty() && l.works.isEmpty() && l.radius > 0)
    }
}
