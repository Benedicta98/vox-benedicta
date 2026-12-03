package hu.voxbenedicta.repertoire.domain.perf

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class FrameStatsTest {
    @Test
    fun smoothSixtyHertz() {
        val frames = LongArray(120) { 14_000_000L } // 14 ms each, budget 16.7 ms
        val s = FrameStats.of(frames, 2_000_000_000L, 60f)
        assertEquals(60f, s.fps, 0.01f)
        assertEquals(0f, s.jankPercent, 0.001f)
        assertEquals(FrameStats.Verdict.SMOOTH, s.verdict)
    }

    @Test
    fun jankIsMeasuredAgainstTheRefreshBudget() {
        // 120 Hz: budget 8.3 ms; 10 % of the frames take 20 ms.
        val frames = LongArray(200) { if (it % 10 == 0) 20_000_000L else 7_000_000L }
        val s = FrameStats.of(frames, 2_000_000_000L, 120f)
        assertEquals(10f, s.jankPercent, 0.01f)
        assertEquals(20f, s.worstMs, 0.01f)
        assertEquals(20f, s.p99Ms, 0.01f)
        assertEquals(7f, s.p50Ms, 0.01f)
        assertEquals(FrameStats.Verdict.STUTTERING, s.verdict)
        // The same frames are within budget on a 60 Hz display.
        assertEquals(0f, FrameStats.of(frames, 2_000_000_000L, 60f).jankPercent, 0.01f)
    }

    @Test
    fun ringKeepsTheNewestFrames() {
        val r = FrameRing(4)
        (1L..6L).forEach(r::add)
        assertTrue(r.snapshot().contentEquals(longArrayOf(3, 4, 5, 6)))
        r.clear()
        assertEquals(0, r.snapshot().size)
        assertEquals(FrameStats.Verdict.TOO_FEW, FrameStats.of(LongArray(5) { 1 }, 1, 60f).verdict)
    }
}
