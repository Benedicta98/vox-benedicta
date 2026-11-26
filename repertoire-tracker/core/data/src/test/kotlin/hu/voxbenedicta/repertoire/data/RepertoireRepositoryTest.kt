package hu.voxbenedicta.repertoire.data

import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.repertoire.domain.milestone.Achievement
import hu.voxbenedicta.repertoire.domain.milestone.PieceMilestones
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import hu.voxbenedicta.repertoire.domain.progress.ProgressCommand
import hu.voxbenedicta.repertoire.domain.xp.XpRules
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(sdk = [34])
class RepertoireRepositoryTest {
    private val env = TestEnv("repo")

    @After
    fun tearDown() = env.close()

    private suspend fun totalXp() = env.settings.current.xpRules.totalXp(env.repertoire.getAllPieces())

    @Test
    fun applyingStatesAwardsXpOnlyOnce() = runBlocking {
        val id = env.repertoire.savePiece(env.draft(20))
        val r1 = env.repertoire.apply(id, ProgressCommand.SetBars((0..3).toList(), BarState.LEARNED))!!
        assertEquals(4 * 12, r1.xpGained)
        assertEquals(48L, totalXp())

        // Same command again: no change at all
        assertNull(env.repertoire.apply(id, ProgressCommand.SetBars((0..3).toList(), BarState.LEARNED)))
        // Down and up again: changes, but no XP
        env.repertoire.apply(id, ProgressCommand.SetBars((0..3).toList(), BarState.LEARNING))
        val r2 = env.repertoire.apply(id, ProgressCommand.SetBars((0..3).toList(), BarState.LEARNED))!!
        assertEquals(0, r2.xpGained)
        assertEquals(48L, totalXp())
    }

    @Test
    fun customXpValuesApply() = runBlocking {
        env.settings.update { it.copy(xpRules = XpRules(learningStarted = 1, learned = 1, stable = 1, performanceReady = 1, transitionStable = 7)) }
        val id = env.repertoire.savePiece(env.draft(3))
        val r = env.repertoire.apply(id, ProgressCommand.SetBars(listOf(0), BarState.PERFORMANCE_READY))!!
        assertEquals(4, r.xpGained)
        val t = env.repertoire.apply(id, ProgressCommand.SetTransitions(listOf(0, 1), TransitionState.STABLE))!!
        assertEquals(14, t.xpGained)
    }

    @Test
    fun undoRestoresStatesEventsAndAchievements() = runBlocking {
        val id = env.repertoire.savePiece(env.draft(10))
        env.repertoire.apply(id, ProgressCommand.SetBars(listOf(0), BarState.LEARNED))
        val before = env.repertoire.getPiece(id)!!
        val r = env.repertoire.apply(id, ProgressCommand.SetBars((1..9).toList(), BarState.STABLE))!!
        assertTrue(r.newPieceMilestones.containsAll(listOf(25, 50, 100)))
        assertTrue(Achievement.FIRST_PIECE in r.newAchievements)
        assertNotNull(env.repertoire.getPiece(id)!!.completedAt)

        val undone = env.repertoire.undoLast(id)
        assertNotNull(undone)
        val after = env.repertoire.getPiece(id)!!
        assertEquals(before.progress, after.progress)
        assertNull(after.completedAt)
        val keys = env.repertoire.achievements.first().map { it.key }.toSet()
        assertFalse(Achievement.FIRST_PIECE.storageKey in keys)
        assertTrue(PieceMilestones.key(id, 10) in keys) // from the first, not undone change
        assertFalse(PieceMilestones.key(id, 50) in keys)
        assertEquals(1, env.activity.allEvents().size)
        assertEquals(12L, totalXp())

        // Redo-ing the same work pays XP again, since the undo removed it.
        val again = env.repertoire.apply(id, ProgressCommand.SetBars((1..9).toList(), BarState.STABLE))!!
        assertEquals(r.xpGained, again.xpGained)
    }

    @Test
    fun achievementsUnlockOnceAndMilestonesArePerPiece() = runBlocking {
        val a = env.repertoire.savePiece(env.draft(4, "A"))
        val b = env.repertoire.savePiece(env.draft(4, "B"))
        val r1 = env.repertoire.apply(a, ProgressCommand.SetBars(listOf(0), BarState.LEARNED))!!
        assertEquals(listOf(Achievement.FIRST_BAR), r1.newAchievements)
        assertEquals(listOf(10, 25), r1.newPieceMilestones)
        val r2 = env.repertoire.apply(b, ProgressCommand.SetBars(listOf(0), BarState.LEARNED))!!
        assertTrue(r2.newAchievements.isEmpty())
        assertEquals(listOf(10, 25), r2.newPieceMilestones)
        // Dropping below and returning does not re-award a milestone
        env.repertoire.apply(a, ProgressCommand.SetBars(listOf(0), BarState.NOT_STARTED))
        val r3 = env.repertoire.apply(a, ProgressCommand.SetBars(listOf(0), BarState.LEARNED))!!
        assertTrue(r3.newPieceMilestones.isEmpty())
    }

    @Test
    fun levelUpIsReported() = runBlocking {
        val id = env.repertoire.savePiece(env.draft(40))
        val r = env.repertoire.apply(id, ProgressCommand.SetBars((0 until 20).toList(), BarState.LEARNED))!!
        assertEquals(1, r.levelBefore.level)
        assertEquals(2, r.levelAfter.level) // 240 XP ≥ 200
        assertTrue(r.leveledUp)
    }

    @Test
    fun editingKeepsProgressAndResizes() = runBlocking {
        val id = env.repertoire.savePiece(env.draft(5))
        env.repertoire.apply(id, ProgressCommand.SetBars(listOf(0, 4), BarState.STABLE))
        env.repertoire.savePiece(env.draft(8, title = "Toccata and Fugue").copy(id = id))
        val p = env.repertoire.getPiece(id)!!
        assertEquals("Toccata and Fugue", p.title)
        assertEquals("30003000", p.progress.bars.encode())
        assertNull("resize clears the undo history of the piece", env.repertoire.latestUndo(id))
    }

    @Test
    fun deletingRemovesHistory() = runBlocking {
        val id = env.repertoire.savePiece(env.draft(5))
        env.repertoire.apply(id, ProgressCommand.SetBars(listOf(0, 1), BarState.LEARNED))
        env.repertoire.deletePiece(id)
        assertTrue(env.repertoire.getAllPieces().isEmpty())
        assertTrue(env.activity.allEvents().isEmpty())
        assertTrue(env.repertoire.achievements.first().none { it.pieceId == id })
    }

    @Test
    fun dailyActivityFlowAggregates() = runBlocking {
        val id = env.repertoire.savePiece(env.draft(10))
        env.repertoire.apply(id, ProgressCommand.SetBars((0..2).toList(), BarState.LEARNED))
        env.repertoire.apply(id, ProgressCommand.SetBars(listOf(0), BarState.STABLE))
        env.activity.logManualPractice(id, 45, env.time.today())
        val today = env.activity.dailyActivity.first().single()
        assertEquals(3, today.newLearned)
        assertEquals(1, today.newStable)
        assertEquals(45 * 60L, today.practiceSeconds)
        val crossings = env.activity.dailyCrossings.first().single()
        assertEquals(3, crossings.learned)
        assertEquals(1, crossings.stable)
    }
}
