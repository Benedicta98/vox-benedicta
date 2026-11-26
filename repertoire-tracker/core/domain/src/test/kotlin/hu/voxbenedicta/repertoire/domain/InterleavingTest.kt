package hu.voxbenedicta.repertoire.domain

import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.practice.BlockKind
import hu.voxbenedicta.repertoire.domain.practice.InterleavingConfig
import hu.voxbenedicta.repertoire.domain.practice.InterleavingPlanner
import hu.voxbenedicta.repertoire.domain.practice.InterleavingSlot
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import kotlin.random.Random

class InterleavingTest {
    private fun progress(bars: String) = PieceProgress.decode(bars.length, bars, bars, "", "")

    @Test
    fun learnRangeStartsAtFirstUnlearnedBarFromCursor() {
        val p = progress("2220022000")
        assertEquals(3..4, InterleavingPlanner.suggestLearnRange(p, 2, 0))
        assertEquals(7..9, InterleavingPlanner.suggestLearnRange(p, 4, 5))
        // wraps around
        assertEquals(3..4, InterleavingPlanner.suggestLearnRange(progress("22202"), 4, 4))
        assertNull(InterleavingPlanner.suggestLearnRange(progress("2342"), 2, 0))
    }

    @Test
    fun reviewPrefersLearnedButUnstableWindows() {
        val p = progress("33332222000")
        val r = InterleavingPlanner.suggestReviewRange(p, 4, Random(1))
        assertEquals(4..7, r)
        assertNull(InterleavingPlanner.suggestReviewRange(progress("0011"), 2, Random(1)))
        // no full window → longest learned run
        assertEquals(1..2, InterleavingPlanner.suggestReviewRange(progress("02201"), 4, Random(1)))
    }

    @Test
    fun rotatesThroughPiecesAndInsertsReviews() {
        val pieces = mapOf(1L to progress("22000000"), 2L to progress("00000000"), 3L to progress("22220000"))
        val config = InterleavingConfig(
            slots = listOf(InterleavingSlot(1, 2), InterleavingSlot(2, 2), InterleavingSlot(3, 2)),
            reviewEveryRounds = 1,
            reviewBars = 2,
        )
        var s = InterleavingPlanner.start(config, { pieces[it] }, Random(7))
        val seen = mutableListOf<Pair<Long, BlockKind>>()
        repeat(5) {
            val b = s.current!!
            seen += b.pieceId to b.kind
            s = InterleavingPlanner.advance(s, { pieces[it] }, Random(7))
        }
        assertEquals(
            listOf(1L to BlockKind.LEARN, 2L to BlockKind.LEARN, 3L to BlockKind.LEARN, 1L to BlockKind.REVIEW, 1L to BlockKind.LEARN),
            seen,
        )
    }

    @Test
    fun cursorAdvancesAfterLearnBlock() {
        val pieces = mapOf(1L to progress("00000000"))
        val config = InterleavingConfig(slots = listOf(InterleavingSlot(1, 2)), reviewEveryRounds = 0)
        var s = InterleavingPlanner.start(config, { pieces[it] })
        assertEquals(0..1, s.current!!.bars)
        s = InterleavingPlanner.advance(s, { pieces[it] })
        assertEquals(2..3, s.current!!.bars)
        assertEquals(1, s.completedBlocks)
    }

    @Test
    fun skipsFinishedPiecesAndEndsWhenNothingLeft() {
        val pieces = mapOf(1L to progress("2222"), 2L to progress("0000"))
        val config = InterleavingConfig(slots = listOf(InterleavingSlot(1, 2), InterleavingSlot(2, 2)), reviewEveryRounds = 0)
        val s = InterleavingPlanner.start(config, { pieces[it] })
        assertEquals(2L, s.current!!.pieceId)
        val empty = mapOf(1L to progress("0000"))
        val none = InterleavingPlanner.start(InterleavingConfig(slots = emptyList()), { empty[it] })
        assertNull(none.current)
    }

    @Test
    fun userCanJumpToAnyPiece() {
        val pieces = mapOf(1L to progress("0000"), 2L to progress("0000"), 3L to progress("2000"))
        val config = InterleavingConfig(slots = listOf(InterleavingSlot(1), InterleavingSlot(2), InterleavingSlot(3)), reviewEveryRounds = 0)
        val s = InterleavingPlanner.start(config, { pieces[it] })
        val j = InterleavingPlanner.jumpTo(s, 2) { pieces[it] }
        assertEquals(3L, j.current!!.pieceId)
        assertEquals(1..2, j.current!!.bars)
        assertEquals(listOf(1L, 2L), InterleavingPlanner.upcomingPieces(j, 2))
    }
}
