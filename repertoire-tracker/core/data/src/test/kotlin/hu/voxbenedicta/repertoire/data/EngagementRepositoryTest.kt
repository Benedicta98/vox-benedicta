package hu.voxbenedicta.repertoire.data

import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.domain.engage.ExperienceKind
import hu.voxbenedicta.repertoire.domain.engage.FeedbackAction
import hu.voxbenedicta.repertoire.domain.engage.MusicalExperience
import hu.voxbenedicta.repertoire.domain.engage.PieceJournal
import hu.voxbenedicta.repertoire.domain.engage.RecType
import hu.voxbenedicta.repertoire.domain.engage.Reflection
import hu.voxbenedicta.repertoire.domain.engage.ReflectionTag
import hu.voxbenedicta.repertoire.domain.engage.SessionOrigin
import hu.voxbenedicta.repertoire.domain.milestone.Achievement
import hu.voxbenedicta.repertoire.domain.milestone.Markers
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
class EngagementRepositoryTest {
    private val env = TestEnv("engage-test")
    private val day = 86_400_000L

    @After
    fun tearDown() = env.close()

    private suspend fun keys() = env.db.achievementDao().getAll().map { it.key }.toSet()

    @Test
    fun journalIsSavedAndClearedWhenEmpty() = runBlocking {
        val id = env.repertoire.savePiece(env.draft(8))
        env.engage.saveJournal(PieceJournal(id, why = " For the Easter service ", love = "The pedal line"))
        val j = env.engage.journal(id).first()!!
        assertEquals("For the Easter service", j.why)
        assertEquals("The pedal line", j.love)
        env.engage.saveJournal(PieceJournal(id))
        assertNull(env.engage.journal(id).first())
    }

    @Test
    fun oneReflectionPerSessionAndEmptyOnesAreNotStored() = runBlocking {
        val id = env.repertoire.savePiece(env.draft(8))
        val s = env.sessions.start(id)
        env.time.advance(120_000); env.time.elapsedMillis += 120_000
        val summary = env.sessions.stop()!!
        assertNull(env.engage.saveReflection(Reflection(sessionId = summary.sessionId, timestamp = 0, epochDay = 0)))
        env.engage.saveReflection(Reflection(sessionId = s.sessionId, pieceId = id, timestamp = 0, epochDay = 0, tags = setOf(ReflectionTag.CURIOUS)))
        env.engage.saveReflection(Reflection(sessionId = s.sessionId, pieceId = id, timestamp = 0, epochDay = 0, tags = setOf(ReflectionTag.ENJOYABLE), discovered = "A new fingering", memorable = true))
        val all = env.engage.reflections.first()
        assertEquals(1, all.size)
        assertEquals(setOf(ReflectionTag.ENJOYABLE), all.single().tags)
        assertTrue(all.single().memorable)
    }

    @Test
    fun experiencesUnlockArtisticAchievements() = runBlocking {
        val new = env.engage.saveExperience(MusicalExperience(kind = ExperienceKind.PERFORMANCE, epochDay = 1, title = "Advent concert"))
        assertTrue(Achievement.FIRST_CONCERT in new)
        val lesson = env.engage.saveExperience(MusicalExperience(kind = ExperienceKind.LESSON, epochDay = 2, title = "Lesson"))
        assertEquals(listOf(Achievement.CONNECTION), lesson)
        assertTrue(env.engage.saveExperience(MusicalExperience(kind = ExperienceKind.PERFORMANCE, epochDay = 3, title = "Again")).isEmpty())
    }

    @Test
    fun comingBackAfterABreakIsCelebratedOnceAndUndoRemovesIt() = runBlocking {
        val id = env.repertoire.savePiece(env.draft(20))
        env.repertoire.apply(id, ProgressCommand.SetBars(listOf(0), BarState.LEARNED))
        env.time.advance(40 * day)
        val r = env.repertoire.apply(id, ProgressCommand.SetBars(listOf(1), BarState.LEARNED))!!
        assertTrue(Achievement.NEW_CHAPTER in r.newAchievements)
        assertTrue(Achievement.REDISCOVERY in r.newAchievements)
        assertTrue(keys().any { it.startsWith(Markers.RETURN) })
        assertTrue(Markers.REDISCOVER + id in keys())
        // Undo takes the markers and the achievements back with the change.
        env.repertoire.undoLast(id)
        assertFalse(keys().any { Markers.isMarker(it) })
        assertFalse(Achievement.NEW_CHAPTER.storageKey in keys())
        // Small steps on the same day don't count as "returning" again.
        env.repertoire.apply(id, ProgressCommand.SetBars(listOf(1), BarState.LEARNED))
        env.time.advance(60_000)
        val again = env.repertoire.apply(id, ProgressCommand.SetBars(listOf(2), BarState.LEARNED))!!
        assertFalse(Achievement.NEW_CHAPTER in again.newAchievements)
    }

    @Test
    fun discoverySessionsBuildTheReportAndCountForCuriousExplorer() = runBlocking {
        val id = env.repertoire.savePiece(env.draft(40))
        var last: List<Achievement> = emptyList()
        repeat(5) { i ->
            val s = env.sessions.start(id, SessionMode.FLOW, origin = SessionOrigin.DISCOVERY, focusRange = (i * 2)..(i * 2 + 1))
            env.repertoire.apply(id, ProgressCommand.SetBars(listOf(i * 2, i * 2 + 1), BarState.LEARNED), s.sessionId)
            env.time.advance(25 * 60_000L); env.time.elapsedMillis += 25 * 60_000L
            val summary = env.sessions.stop()!!
            assertEquals(SessionOrigin.DISCOVERY, summary.origin)
            last = env.engage.evaluateAfterSession(summary)
            val report = env.engage.buildReport(summary, SessionMode.FLOW, last)
            assertEquals(2, report.newLearned)
            assertEquals(2 * (i + 1), report.pieces.single().learnedAfter)
            assertEquals(2 * i, report.pieces.single().learnedBefore)
            assertTrue(report.xp > 0)
            if (i == 0) {
                assertTrue(Achievement.FIRST_BAR in report.achievements)
                assertTrue(Achievement.DEEP_FOCUS in report.achievements)
            }
            env.time.advance(day)
        }
        assertTrue(Achievement.CURIOUS_EXPLORER in last)
    }

    @Test
    fun feedbackIsStoredAndCanBeReset() = runBlocking {
        env.engage.recordFeedback(RecType.DISCOVER, null, FeedbackAction.DISMISSED)
        env.engage.recordFeedback(RecType.QUICK_WIN, null, FeedbackAction.ACCEPTED)
        assertEquals(2, env.engage.feedback.first().size)
        env.engage.resetLearning()
        assertTrue(env.engage.feedback.first().isEmpty())
    }

    @Test
    fun favouritesErasAndV2DataSurviveABackupRoundTrip() = runBlocking {
        val id = env.repertoire.savePiece(env.draft(8).copy(era = Era.BAROQUE))
        env.repertoire.setFavorite(id, true)
        env.engage.saveJournal(PieceJournal(id, love = "Everything"))
        env.engage.saveExperience(MusicalExperience(kind = ExperienceKind.ENSEMBLE, epochDay = 3, title = "Duo", pieceId = id))
        env.engage.recordFeedback(RecType.FAVORITE, id, FeedbackAction.ACCEPTED)
        val s = env.sessions.start(id, origin = SessionOrigin.SURPRISE)
        env.time.advance(90_000); env.time.elapsedMillis += 90_000
        env.sessions.stop()
        env.engage.saveReflection(Reflection(sessionId = s.sessionId, pieceId = id, timestamp = 0, epochDay = 0, feeling = "Light"))

        val file = env.backups.createBackup(includeCovers = false)
        env.backups.restore(file.copy(pieces = emptyList(), events = emptyList(), sessions = emptyList(), achievements = emptyList(), journals = emptyList(), reflections = emptyList(), experiences = emptyList(), feedback = emptyList()))
        assertTrue(env.repertoire.getAllPieces().isEmpty())
        env.backups.restore(file)
        val p = env.repertoire.getPiece(id)!!
        assertTrue(p.favorite)
        assertEquals(Era.BAROQUE, p.era)
        assertEquals("Everything", env.engage.journal(id).first()!!.love)
        assertEquals("Light", env.engage.reflections.first().single().feeling)
        assertEquals(id, env.engage.experiences.first().single().pieceId)
        assertEquals(1, env.engage.feedback.first().size)
        val sessions = env.db.sessionDao().getAllFinished()
        assertEquals("SURPRISE", sessions.single().session.origin)
        assertNotNull(env.engage.reflectionForSession(s.sessionId))
    }
}
