package hu.voxbenedicta.lifequest.data

import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.lifequest.data.repo.LogOutcome
import hu.voxbenedicta.lifequest.domain.achievement.Achievement
import hu.voxbenedicta.lifequest.domain.engage.ExperienceKind
import hu.voxbenedicta.lifequest.domain.engage.FeedbackAction
import hu.voxbenedicta.lifequest.domain.engage.JournalTarget
import hu.voxbenedicta.lifequest.domain.engage.LifeExperience
import hu.voxbenedicta.lifequest.domain.engage.PersonalJournal
import hu.voxbenedicta.lifequest.domain.engage.RecType
import hu.voxbenedicta.lifequest.domain.engage.Reflection
import hu.voxbenedicta.lifequest.domain.engage.ReflectionTag
import hu.voxbenedicta.lifequest.domain.engage.SessionOrigin
import hu.voxbenedicta.lifequest.domain.model.BranchTemplate
import hu.voxbenedicta.lifequest.domain.model.LogSource
import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.domain.model.QuestKind
import hu.voxbenedicta.lifequest.domain.model.Tier
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream

@RunWith(AndroidJUnit4::class)
@Config(sdk = [34])
class EngagementRepositoryTest {
    private val env = Env("engage")

    @After fun tearDown() = env.db.close()

    private suspend fun quest(kind: QuestKind = QuestKind.REPEATING) =
        env.repo.saveQuest(Quest(title = "Walk", kind = kind, branchId = env.branchId(BranchTemplate.PHYSICAL), estimatedMinutes = 20))

    @Test
    fun originIsStoredAndDiscoveryAchievementCounts() = runBlocking {
        env.seed()
        val q = quest()
        repeat(5) {
            env.time.advance(86_400_000)
            env.repo.completeQuest(q, Tier.MINI, origin = SessionOrigin.DISCOVERY, force = true)
        }
        val logs = env.repo.logs.first()
        assertTrue(logs.all { it.origin == SessionOrigin.DISCOVERY })
        assertTrue(Achievement.CURIOUS_EXPLORER.storageKey in env.repo.unlocked.first().map { it.key })
        val quick = env.repo.quickLog("Dance", null, null, 10, origin = SessionOrigin.SURPRISE)
        assertEquals(SessionOrigin.SURPRISE, quick.log.origin)
    }

    @Test
    fun deepFocusAchievementIsNotDoubleAwarded() = runBlocking {
        env.seed()
        val q = quest()
        val r = (env.repo.completeQuest(q, Tier.NORMAL, durationSeconds = 25 * 60, source = LogSource.FOCUS, force = true) as LogOutcome.Logged).result
        assertTrue(Achievement.DEEP_FOCUS.storageKey in r.newAchievements)
        env.time.advance(86_400_000)
        val r2 = (env.repo.completeQuest(q, Tier.NORMAL, durationSeconds = 25 * 60, source = LogSource.FOCUS, force = true) as LogOutcome.Logged).result
        assertFalse(Achievement.DEEP_FOCUS.storageKey in r2.newAchievements)
        assertEquals(1, env.repo.unlocked.first().count { it.key == Achievement.DEEP_FOCUS.storageKey })
        // Undoing the log that unlocked it locks it again (but the second one keeps it satisfied on reconcile).
        env.repo.deleteLog(r.log.id)
        env.repo.reconcileAchievements()
        assertTrue(Achievement.DEEP_FOCUS.storageKey in env.repo.unlocked.first().map { it.key })
    }

    @Test
    fun experiencesUnlockAndDeleteRelocks() = runBlocking {
        env.seed()
        val keys = env.repo.saveExperience(LifeExperience(kind = ExperienceKind.TOGETHER, epochDay = env.time.today().toEpochDay(), title = "  Hike  ", people = "Anna"))
        assertTrue(Achievement.CONNECTION.storageKey in keys)
        val ex = env.repo.experiences.first().single()
        assertEquals("Hike", ex.title)
        env.repo.deleteExperience(ex.id)
        assertFalse(Achievement.CONNECTION.storageKey in env.repo.unlocked.first().map { it.key })
        assertTrue(env.repo.experiences.first().isEmpty())
    }

    @Test
    fun journalsReflectionsFavoritesAndFeedback() = runBlocking {
        env.seed()
        val q = quest(QuestKind.HABIT)
        env.repo.saveJournal(PersonalJournal(JournalTarget.QUEST, q, why = "Energy"))
        assertEquals("Energy", env.repo.journal(JournalTarget.QUEST, q).first()?.why)
        env.repo.saveJournal(PersonalJournal(JournalTarget.QUEST, q))
        assertNull(env.repo.journal(JournalTarget.QUEST, q).first())

        val id = env.repo.saveReflection(Reflection(timestamp = 0, epochDay = 0, questId = q, sessionStartedAt = 42, tags = setOf(ReflectionTag.ENJOYABLE)))
        val id2 = env.repo.saveReflection(Reflection(timestamp = 0, epochDay = 0, questId = q, sessionStartedAt = 42, tags = setOf(ReflectionTag.CURIOUS), feeling = "light"))
        assertEquals(id, id2)
        val refl = env.repo.reflections.first().single()
        assertEquals(setOf(ReflectionTag.CURIOUS), refl.tags)
        assertNull(env.repo.saveReflection(Reflection(timestamp = 0, epochDay = 0, sessionStartedAt = 42)))
        assertTrue(env.repo.reflections.first().isEmpty())

        env.repo.setFavorite(q, true)
        assertTrue(env.repo.quest(q)!!.favorite)

        env.repo.recordFeedback(RecType.DISCOVER, q, FeedbackAction.DISMISSED)
        assertEquals(1, env.repo.feedback.first().size)
        env.repo.resetLearning()
        assertTrue(env.repo.feedback.first().isEmpty())

        env.repo.saveJournal(PersonalJournal(JournalTarget.QUEST, q, love = "calm"))
        env.repo.deleteQuest(q)
        assertTrue(env.repo.journals.first().isEmpty())
    }

    @Test
    fun backupKeepsEngagementData() = runBlocking {
        env.seed()
        val q = quest()
        env.repo.setFavorite(q, true)
        env.repo.completeQuest(q, Tier.NORMAL, origin = SessionOrigin.RECOMMENDATION)
        env.repo.saveJournal(PersonalJournal(JournalTarget.QUEST, q, why = "Fresh air"))
        env.repo.saveReflection(Reflection(timestamp = 0, epochDay = 0, questId = q, tags = setOf(ReflectionTag.SATISFIED), memorable = true))
        env.repo.saveExperience(LifeExperience(kind = ExperienceKind.CELEBRATION, epochDay = 20_000, title = "Birthday"))
        env.repo.recordFeedback(RecType.FAVORITE, q, FeedbackAction.ACCEPTED)
        val out = ByteArrayOutputStream()
        env.backups.exportJson(out)
        env.backups.restore(hu.voxbenedicta.lifequest.domain.backup.BackupCodec.decode("""{"format":"lifequest-backup","version":1,"exportedAt":1}"""))
        assertTrue(env.repo.journals.first().isEmpty())
        env.backups.importJson(ByteArrayInputStream(out.toByteArray()))
        assertTrue(env.repo.quest(q)!!.favorite)
        assertEquals(SessionOrigin.RECOMMENDATION, env.repo.logs.first().single().origin)
        assertEquals("Fresh air", env.repo.journals.first().single().why)
        assertTrue(env.repo.reflections.first().single().memorable)
        assertEquals("Birthday", env.repo.experiences.first().single().title)
        assertEquals(1, env.repo.feedback.first().size)
        val csv = ByteArrayOutputStream()
        env.backups.exportJournalCsv(csv)
        val text = csv.toString(Charsets.UTF_8)
        assertTrue(text.contains("Fresh air") && text.contains("Birthday") && text.contains("SATISFIED"))
    }
}
