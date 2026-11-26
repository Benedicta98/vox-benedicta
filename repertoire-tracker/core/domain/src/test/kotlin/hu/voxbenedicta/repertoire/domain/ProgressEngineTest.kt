package hu.voxbenedicta.repertoire.domain

import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.LevelArray
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.model.ProgressTarget
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import hu.voxbenedicta.repertoire.domain.progress.PieceStats
import hu.voxbenedicta.repertoire.domain.progress.ProgressCommand
import hu.voxbenedicta.repertoire.domain.progress.ProgressEngine
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ProgressEngineTest {

    @Test
    fun levelArrayEncodesAndDecodesRobustly() {
        val a = LevelArray.of(0, 1, 2, 3, 4)
        assertEquals("01234", a.encode())
        assertEquals(a, LevelArray.decode("01234", 5))
        // Padding, truncation, garbage and clamping
        assertEquals("01000", LevelArray.decode("01", 5).encode())
        assertEquals("012", LevelArray.decode("01234", 3).encode())
        assertEquals("0x9".length, 3)
        assertEquals("004", LevelArray.decode("0x9", 3, maxLevel = 4).encode())
        assertEquals("", LevelArray.decode(null, 0).encode())
    }

    @Test
    fun setBarsChangesStateAndTracksBestEver() {
        val p0 = PieceProgress.empty(8)
        val c1 = ProgressEngine.apply(p0, ProgressCommand.SetBars(listOf(0, 1, 2), BarState.LEARNED))
        assertEquals(3, c1.deltas.size)
        assertEquals("22200000", c1.after.bars.encode())
        assertEquals("22200000", c1.after.barMax.encode())

        val c2 = ProgressEngine.apply(c1.after, ProgressCommand.SetBars(listOf(1), BarState.LEARNING))
        assertEquals("21200000", c2.after.bars.encode())
        assertEquals("best ever must not decrease", "22200000", c2.after.barMax.encode())
        assertEquals(2, c2.deltas.single().prevMax)
        assertEquals(2, c2.deltas.single().newMax)
    }

    @Test
    fun unchangedBarsProduceNoDeltas() {
        val p0 = PieceProgress.empty(4)
        val c1 = ProgressEngine.apply(p0, ProgressCommand.SetBars(listOf(0, 1), BarState.STABLE))
        val c2 = ProgressEngine.apply(c1.after, ProgressCommand.SetBars(listOf(0, 1), BarState.STABLE))
        assertTrue(c2.isEmpty)
        assertEquals(c1.after, c2.after)
    }

    @Test
    fun outOfRangeIndicesAreIgnoredAndDuplicatesCollapsed() {
        val p0 = PieceProgress.empty(3)
        val c = ProgressEngine.apply(p0, ProgressCommand.SetBars(listOf(-1, 1, 1, 3, 99), BarState.LEARNED))
        assertEquals(1, c.deltas.size)
        assertEquals("020", c.after.bars.encode())
    }

    @Test
    fun promoteAndRaiseTo() {
        val p0 = PieceProgress.empty(4)
        val a = ProgressEngine.apply(p0, ProgressCommand.SetBars(listOf(3), BarState.PERFORMANCE_READY)).after
        val b = ProgressEngine.apply(a, ProgressCommand.PromoteBars(listOf(0, 1, 3))).after
        assertEquals("1104", b.bars.encode())
        val c = ProgressEngine.apply(b, ProgressCommand.RaiseBarsTo(listOf(0, 1, 2, 3), BarState.LEARNED)).after
        assertEquals("2224", c.bars.encode())
    }

    @Test
    fun transitionsAreIndependentFromBars() {
        val p0 = PieceProgress.empty(5)
        assertEquals(4, p0.totalTransitions)
        val c = ProgressEngine.apply(p0, ProgressCommand.SetTransitions(listOf(1, 2, 7), TransitionState.STABLE))
        assertEquals(2, c.deltas.size)
        assertTrue(c.deltas.all { it.target == ProgressTarget.TRANSITION })
        assertEquals("0220", c.after.transitions.encode())
        assertEquals("00000", c.after.bars.encode())
        val stats = PieceStats.of(c.after)
        assertEquals(0, stats.learnedPercent)
        assertEquals(50, stats.transitionPercent)
    }

    @Test
    fun transitionsForSelection() {
        assertEquals(setOf(11), ProgressEngine.transitionsForSelection(setOf(11), 20))
        assertEquals(setOf(11, 12), ProgressEngine.transitionsForSelection(setOf(11, 12, 13), 20))
        assertEquals(emptySet<Int>(), ProgressEngine.transitionsForSelection(setOf(19), 20))
        assertEquals(emptySet<Int>(), ProgressEngine.transitionsForSelection(setOf(2, 5), 20))
    }

    @Test
    fun resizeKeepsExistingStates() {
        val p = ProgressEngine.apply(PieceProgress.empty(4), ProgressCommand.SetBars(listOf(0, 3), BarState.STABLE)).after
        val bigger = p.resized(6)
        assertEquals("300300", bigger.bars.encode())
        assertEquals(5, bigger.totalTransitions)
        val smaller = p.resized(2)
        assertEquals("30", smaller.bars.encode())
        assertEquals(1, smaller.totalTransitions)
    }

    @Test
    fun decodeHealsInconsistentBestEver() {
        val p = PieceProgress.decode(3, "340", "100", "2", "0")
        assertEquals("340", p.barMax.encode())
        assertEquals("20", p.transitionMax.encode())
        assertEquals(2, p.totalTransitions)
    }

    @Test
    fun statsAreCumulativeAndFloored() {
        // 3 bars: perf, stable, learning -> learned = 2 of 3 = 66 %
        val p = PieceProgress.decode(3, "431", "431", "00", "00")
        val s = PieceStats.of(p)
        assertEquals(3, s.started)
        assertEquals(2, s.learned)
        assertEquals(2, s.stable)
        assertEquals(1, s.performanceReady)
        assertEquals(66, s.learnedPercent)
        assertEquals(33, s.performancePercent)
        assertEquals(1, s.countIn(BarState.LEARNING))
        assertEquals(0, s.countIn(BarState.LEARNED))
        assertEquals(1, s.countIn(BarState.STABLE))
    }
}
