package hu.voxbenedicta.repertoire.v3

import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.ui.universe.MAX_STARS_PER_CONSTELLATION
import hu.voxbenedicta.repertoire.ui.universe.MAX_TOTAL_STARS
import hu.voxbenedicta.repertoire.ui.universe.UCamera
import hu.voxbenedicta.repertoire.ui.universe.UPiece
import hu.voxbenedicta.repertoire.ui.universe.UniverseLayoutEngine
import hu.voxbenedicta.repertoire.ui.universe.ignition
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.hypot

class UniverseLayoutTest {
    private fun piece(id: Long, bars: Int, level: Int = 2, era: Era? = Era.ROMANTIC, archived: Boolean = false, title: String = "Piece $id") =
        UPiece(id, title, "Composer $id", era, IntArray(bars) { level }, IntArray((bars - 1).coerceAtLeast(0)) { if (level >= 3) 2 else 0 }, archived, 1_000L * id, false, null)

    @Test
    fun theSamePieceAlwaysDrawsTheSameConstellation() {
        val a = UniverseLayoutEngine.build(listOf(piece(1, 120), piece(2, 64)), level = 5)
        val b = UniverseLayoutEngine.build(listOf(piece(1, 120), piece(2, 64)), level = 5)
        assertEquals(a.stars.size, b.stars.size)
        a.stars.zip(b.stars).forEach { (x, y) -> assertEquals(x.x, y.x, 0f); assertEquals(x.y, y.y, 0f) }
        // A different title gives a different silhouette.
        val f1 = UniverseLayoutEngine.figure(UniverseLayoutEngine.seedOf("Bach", "Toccata"), 40, 100f)
        val f2 = UniverseLayoutEngine.figure(UniverseLayoutEngine.seedOf("Bach", "Fugue"), 40, 100f)
        assertTrue(f1.indices.any { f1[it] != f2[it] })
    }

    @Test
    fun longPiecesGroupBarsAndEveryBarBelongsToExactlyOneStar() {
        val l = UniverseLayoutEngine.build(listOf(piece(1, 5000), piece(2, 12)), level = 1)
        val long = l.constellations.first { it.pieceId == 1L }
        assertEquals(MAX_STARS_PER_CONSTELLATION, long.starCount)
        val stars = l.stars.subList(long.starStart, long.starEnd)
        assertEquals(0, stars.first().firstBar)
        assertEquals(4999, stars.last().lastBar)
        stars.zipWithNext().forEach { (a, b) -> assertEquals(a.lastBar + 1, b.firstBar) }
        // Short pieces keep one star per bar.
        assertEquals(12, l.constellations.first { it.pieceId == 2L }.starCount)
        assertEquals(long.starCount - 1, long.bridgeEnd - long.bridgeStart)
    }

    @Test
    fun theTotalStarCountIsCapped() {
        val many = (1..60L).map { piece(it, 400) }
        val l = UniverseLayoutEngine.build(many, level = 10)
        assertTrue("${l.stars.size}", l.stars.size <= MAX_TOTAL_STARS)
        assertTrue(l.constellations.all { it.starCount >= 6 })
    }

    @Test
    fun constellationsDoNotOverlapAndArchivedOnesDriftOutside() {
        val ps = (1..14L).map { piece(it, 60 + it.toInt() * 10, era = Era.entries[(it % Era.entries.size).toInt()]) } + piece(99, 100, archived = true)
        val l = UniverseLayoutEngine.build(ps, level = 3)
        val active = l.constellations.filter { !it.archived }
        for (i in active.indices) for (j in i + 1 until active.size) {
            val a = active[i]
            val b = active[j]
            assertTrue("${a.pieceId}/${b.pieceId}", hypot(a.cx - b.cx, a.cy - b.cy) >= a.radius + b.radius)
        }
        val arch = l.constellations.first { it.archived }
        val outer = active.maxOf { hypot(it.cx, it.cy) }
        assertTrue(hypot(arch.cx, arch.cy) > outer)
    }

    @Test
    fun completedWorksReceiveAnAuraAndTheCoreFollowsTheLevel() {
        val l = UniverseLayoutEngine.build(listOf(piece(1, 30, level = 4), piece(2, 30, level = 2), piece(3, 30, level = 1)), level = 40)
        assertEquals(1f, l.constellations.first { it.pieceId == 1L }.aura, 0f)
        assertEquals(0.7f, l.constellations.first { it.pieceId == 2L }.aura, 0f)
        assertEquals(0f, l.constellations.first { it.pieceId == 3L }.aura, 0f)
        assertEquals(1f, l.core, 0.001f)
        assertTrue(UniverseLayoutEngine.build(listOf(piece(1, 30)), level = 1).core < 0.4f)
        // Stable transitions become light bridges.
        assertTrue(l.bridges.filter { it.constellation == l.constellations.indexOfFirst { c -> c.pieceId == 1L } }.all { it.kind == 2 })
    }

    @Test
    fun cameraRoundTripsAndIgnitionRunsFromTheCoreOutwards() {
        val cam = UCamera(120f, -40f, 0.7f, 0.3f)
        val w = cam.toWorld(cam.toScreen(10f, 20f, 1080f, 1600f), 1080f, 1600f)
        assertEquals(10f, w.x, 0.01f)
        assertEquals(20f, w.y, 0.01f)
        assertEquals(1f, ignition(1f, 5, 6), 0f)
        assertTrue(ignition(0.3f, 0, 6) > ignition(0.3f, 5, 6))
        assertEquals(0f, ignition(0f, 0, 6), 0f)
    }
}
