package hu.voxbenedicta.repertoire.data

import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.repertoire.data.session.PracticeSessionManager
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.progress.ProgressCommand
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
class PracticeSessionManagerTest {
    private val env = TestEnv("sessions")

    @After
    fun tearDown() = env.close()

    @Test
    fun timeIsAttributedToTheFocusedPiece() = runBlocking {
        val a = env.repertoire.savePiece(env.draft(8, "A"))
        val b = env.repertoire.savePiece(env.draft(8, "B"))
        env.sessions.start(a)
        env.time.advance(10 * 60_000)
        env.sessions.switchPiece(b)
        env.time.advance(5 * 60_000)
        env.sessions.pause()
        env.time.advance(60 * 60_000) // paused time does not count
        env.sessions.resume()
        env.time.advance(60_000)
        val active = env.sessions.active.value!!
        assertEquals(16 * 60_000L, active.totalMs(env.time.elapsed()))
        val summary = env.sessions.stop()!!
        assertTrue(summary.saved)
        assertEquals(16 * 60L, summary.totalSeconds)
        assertEquals(mapOf(a to 600L, b to 360L), summary.pieceSeconds)
        val stored = env.activity.recentSessions().first().single()
        assertEquals(960L, stored.totalSeconds)
        assertEquals(setOf(a, b), stored.pieces.map { it.pieceId }.toSet())
        assertNull(env.sessions.active.value)
    }

    @Test
    fun progressDuringSessionIsSummarised() = runBlocking {
        val a = env.repertoire.savePiece(env.draft(8))
        val s = env.sessions.start(a)
        env.repertoire.apply(a, ProgressCommand.SetBars(listOf(0, 1), BarState.LEARNED), s.sessionId)
        env.repertoire.apply(a, ProgressCommand.SetBars(listOf(0), BarState.STABLE), s.sessionId)
        env.time.advance(20 * 60_000)
        val summary = env.sessions.stop()!!
        assertEquals(2, summary.newLearned)
        assertEquals(1, summary.newStable)
        assertEquals(2 * 12 + 15, summary.xpGained)
    }

    @Test
    fun veryShortEmptySessionsAreDiscarded() = runBlocking {
        val a = env.repertoire.savePiece(env.draft(8))
        env.sessions.start(a)
        env.time.advance(5_000)
        val summary = env.sessions.stop()!!
        assertFalse(summary.saved)
        assertTrue(env.activity.recentSessions().first().isEmpty())
    }

    @Test
    fun interruptedSessionIsRestoredPaused() = runBlocking {
        val a = env.repertoire.savePiece(env.draft(8))
        env.sessions.start(a, SessionMode.FOCUS)
        env.time.advance(3 * 60_000)
        env.sessions.pause() // persists
        // Simulate process death: a brand new manager over the same database.
        val revived = PracticeSessionManager(env.db, env.settings, env.time, env.scope)
        revived.restore()
        val s = revived.active.value
        assertNotNull(s)
        assertFalse(s!!.running)
        assertEquals(180_000L, s.totalMs(env.time.elapsed()))
        assertEquals(a, s.currentPieceId)
    }
}
