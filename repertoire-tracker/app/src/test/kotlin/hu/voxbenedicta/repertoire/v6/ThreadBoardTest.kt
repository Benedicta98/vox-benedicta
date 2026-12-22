package hu.voxbenedicta.repertoire.v6

import hu.voxbenedicta.repertoire.DayContext
import hu.voxbenedicta.repertoire.domain.irz.ActivityKind
import hu.voxbenedicta.repertoire.domain.irz.IrzActivity
import hu.voxbenedicta.repertoire.domain.irz.WeaveStep
import hu.voxbenedicta.repertoire.feature.weave.Thread
import hu.voxbenedicta.repertoire.feature.weave.ThreadShelf
import hu.voxbenedicta.repertoire.feature.weave.ThreadWish
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The musician's arrangement of a thread, without any screen. */
class ThreadBoardTest {
    private val steps = listOf(ActivityKind.PLAY_SECTION, ActivityKind.RECOGNISE, ActivityKind.IMPROVISE_MODEL).map { WeaveStep(it, 1L) }
    private fun wish(piece: Long?) = ThreadWish(20_000L, piece, null, DayContext(epochDay = 20_000L))
    private val thread = Thread(wish(1), emptyList(), 0, steps)

    @Test
    fun movingStaysInsideTheThread() {
        assertEquals(steps, thread.move(steps.first(), -1).steps)
        assertEquals(steps, thread.move(steps.last(), 1).steps)
        assertEquals(listOf(steps[1], steps[0], steps[2]), thread.move(steps[0], 1).steps)
        assertEquals(steps, thread.move(steps[0], 1).move(steps[0], -1).steps)
        assertEquals(steps, thread.move(WeaveStep(ActivityKind.WRITE_FRAGMENT, 9L), 1).steps)
    }

    @Test
    fun leavingOutAndSwappingTouchOnlyThatStep() {
        assertEquals(listOf(steps[0], steps[2]), thread.without(steps[1]).steps)
        val other = WeaveStep(ActivityKind.WRITE_FRAGMENT, 1L)
        assertEquals(listOf(steps[0], other, steps[2]), thread.swap(steps[1], other).steps)
    }

    @Test
    fun aStepIsLivedThroughOnlyByItsOwnWorkAndDay() {
        val a = IrzActivity(pieceId = 1L, kind = ActivityKind.IMPROVISE_MODEL, epochDay = 20_000L)
        assertTrue(Thread.done(steps[2], listOf(a), 20_000L))
        assertFalse(Thread.done(steps[2], listOf(a), 20_001L))
        assertFalse(Thread.done(steps[2], listOf(a.copy(pieceId = 2L)), 20_000L))
        assertFalse(Thread.done(steps[0], listOf(a), 20_000L))
    }

    @Test
    fun theShelfKeepsTheLastFewThreads() {
        val shelf = ThreadShelf()
        for (i in 1L..8L) shelf.keep(Thread(wish(i), emptyList(), 0, steps))
        shelf.keep(shelf[wish(1)]!!.without(steps[0])) // arranged again: freshest now
        shelf.keep(Thread(wish(9), emptyList(), 0, steps))
        assertEquals(8, shelf.all.value.size)
        assertEquals(2, shelf[wish(1)]!!.steps.size)
        assertNull(shelf[wish(2)])
        assertNotNull(shelf[wish(9)])
    }
}
