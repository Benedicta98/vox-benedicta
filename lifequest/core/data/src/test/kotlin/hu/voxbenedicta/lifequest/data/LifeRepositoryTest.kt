package hu.voxbenedicta.lifequest.data

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.lifequest.data.backup.BackupManager
import hu.voxbenedicta.lifequest.data.db.LifeDatabase
import hu.voxbenedicta.lifequest.data.media.ImageStore
import hu.voxbenedicta.lifequest.data.repo.DefaultNames
import hu.voxbenedicta.lifequest.data.repo.LifeRepository
import hu.voxbenedicta.lifequest.data.repo.LogOutcome
import hu.voxbenedicta.lifequest.data.session.FocusSessionManager
import hu.voxbenedicta.lifequest.data.session.InterleaveStep
import hu.voxbenedicta.lifequest.data.settings.SettingsRepository
import hu.voxbenedicta.lifequest.data.util.FakeTimeSource
import hu.voxbenedicta.lifequest.domain.achievement.Achievement
import hu.voxbenedicta.lifequest.domain.achievement.LifeProgress
import hu.voxbenedicta.lifequest.domain.integration.RepertoireImport
import hu.voxbenedicta.lifequest.domain.model.BranchTemplate
import hu.voxbenedicta.lifequest.domain.model.LogSource
import hu.voxbenedicta.lifequest.domain.model.Project
import hu.voxbenedicta.lifequest.domain.model.ProjectMilestone
import hu.voxbenedicta.lifequest.domain.model.ProjectStatus
import hu.voxbenedicta.lifequest.domain.model.QuantityUnit
import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.domain.model.QuestKind
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.domain.model.TierSpec
import hu.voxbenedicta.lifequest.domain.model.Tiers
import hu.voxbenedicta.lifequest.domain.quest.DuplicateGuard
import hu.voxbenedicta.lifequest.domain.xp.XpRules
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
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File

class Env(val name: String, val dbFile: File? = null) {
    val context: Context = ApplicationProvider.getApplicationContext()
    val time = FakeTimeSource()
    val prefs = context.getSharedPreferences(name, Context.MODE_PRIVATE).also { it.edit().clear().commit() }
    val settings = SettingsRepository(prefs)
    var db: LifeDatabase = open()
    var repo = LifeRepository(db, settings, time)
    val images = ImageStore(context)
    val backups get() = BackupManager(db, settings, images, time, File(context.filesDir, "bk-$name").apply { if (!exists()) mkdirs() }, "test")

    fun open(): LifeDatabase = if (dbFile == null) LifeDatabase.inMemory(context) else
        androidx.room.Room.databaseBuilder(context, LifeDatabase::class.java, dbFile.absolutePath).allowMainThreadQueries().build()

    /** Simulates an app restart: new database connection + new repository over the same storage. */
    fun restart() {
        db.close(); db = open(); repo = LifeRepository(db, settings, time)
    }

    val names = DefaultNames { it.name.lowercase() }
    suspend fun seed() = repo.seedDefaultsIfEmpty(names)
    suspend fun branchId(t: BranchTemplate) = repo.allBranches().first { it.template == t }.id
    suspend fun progress() = LifeProgress.compute(repo.logs.first(), repo.quests.first(), repo.projects.first())
}

@RunWith(AndroidJUnit4::class)
@Config(sdk = [34])
class LifeRepositoryTest {
    private val env = Env("repo")

    @After fun tearDown() = env.db.close()

    private suspend fun habit(title: String = "Organ", branch: BranchTemplate = BranchTemplate.MUSIC) = env.repo.saveQuest(
        Quest(
            title = title, kind = QuestKind.HABIT, branchId = env.branchId(branch), difficulty = 1, unit = QuantityUnit.BARS,
            tiers = Tiers(TierSpec(1.0), TierSpec(4.0), TierSpec(8.0)), xpPerUnit = 1.0,
        ),
    )

    private fun logged(o: LogOutcome) = (o as LogOutcome.Logged).result

    @Test
    fun aRealmIsAddedOnceWithItsSubskills() = runBlocking {
        env.seed()
        val repo = env.repo
        val id = repo.addRealm(hu.voxbenedicta.lifequest.domain.model.BranchTemplate.FINANCES, env.names)
        val again = repo.addRealm(hu.voxbenedicta.lifequest.domain.model.BranchTemplate.FINANCES, env.names)
        assertEquals(id, again)
        val b = repo.allBranches().single { it.id == id }
        assertEquals(hu.voxbenedicta.lifequest.domain.model.BranchTemplate.FINANCES, b.template)
        assertEquals("wallet", b.iconKey)
        assertEquals(4, repo.subskills.first().count { it.branchId == id })
    }

    @Test
    fun seedingHappensOnce() = runBlocking {
        assertTrue(env.seed())
        assertFalse(env.seed())
        assertEquals(8, env.repo.allBranches().size)
        assertEquals(36, env.repo.subskills.first().size)
    }

    @Test
    fun xpGoesToCharacterAreaAndHabitWithMilestones() = runBlocking {
        env.seed()
        val id = habit()
        val r = logged(env.repo.completeQuest(id, Tier.MINI))
        assertEquals(5 + 1, r.log.xp) // mini 5 XP + 1 bar × 1 XP
        assertEquals(listOf(1), r.milestonesCrossed)
        assertTrue(Achievement.FIRST_STEP.storageKey in r.newAchievements)
        env.time.advance(3_600_000)
        val r2 = logged(env.repo.completeQuest(id, Tier.EXTENDED, force = true))
        assertEquals(30 + 8, r2.log.xp)
        val p = env.progress()
        assertEquals(44L, p.totalXp)
        assertEquals(44L, p.branchXp[env.branchId(BranchTemplate.MUSIC)])
        assertEquals(44L, p.questXp[id])
        assertEquals(2, p.questCompletions[id])
    }

    @Test
    fun duplicateGuardAsksAndOneTimeQuestsBlock() = runBlocking {
        env.seed()
        val id = habit()
        logged(env.repo.completeQuest(id, Tier.NORMAL))
        env.time.advance(30_000)
        val again = env.repo.completeQuest(id, Tier.NORMAL)
        assertEquals(LogOutcome.NeedsConfirmation(DuplicateGuard.Verdict.JUST_LOGGED), again)
        env.time.advance(3_600_000)
        assertEquals(LogOutcome.NeedsConfirmation(DuplicateGuard.Verdict.ALREADY_TODAY), env.repo.completeQuest(id, Tier.NORMAL))
        assertTrue(env.repo.completeQuest(id, Tier.NORMAL, force = true) is LogOutcome.Logged)
        val once = env.repo.saveQuest(Quest(title = "Tax return", kind = QuestKind.ONE_TIME))
        logged(env.repo.completeQuest(once, Tier.NORMAL))
        env.time.advance(86_400_000)
        assertEquals(LogOutcome.Blocked, env.repo.completeQuest(once, Tier.NORMAL, force = true))
    }

    @Test
    fun partialCompletionWithCustomAmountAndSizeChange() = runBlocking {
        env.seed()
        val novel = env.repo.saveQuest(Quest(title = "Novel", unit = QuantityUnit.WORDS, xpPerUnit = 0.05, difficulty = 1, tiers = Tiers(TierSpec(20.0), TierSpec(200.0), TierSpec(1000.0))))
        // Planned "normal" but wrote only 60 words: logged as mini with the real amount — still full progress, no penalty.
        val r = logged(env.repo.completeQuest(novel, Tier.MINI, amount = 60.0))
        assertEquals(5 + 3, r.log.xp)
        assertEquals(60.0, r.log.amount!!, 0.0)
        assertTrue(r.log.xp > 0)
    }

    @Test
    fun editingQuestsOrRulesNeverRewritesHistory() = runBlocking {
        env.seed()
        val id = habit("Organ")
        val first = logged(env.repo.completeQuest(id, Tier.NORMAL)).log
        env.repo.saveQuest(env.repo.quest(id)!!.copy(title = "Organ practice", xpReward = 50))
        env.settings.update { it.copy(xpRules = XpRules(normal = 100)) }
        val logs = env.repo.logs.first()
        assertEquals("Organ", logs.single().title)
        assertEquals(first.xp, logs.single().xp)
        env.time.advance(86_400_000)
        val second = logged(env.repo.completeQuest(id, Tier.NORMAL)).log
        assertEquals("Organ practice", second.title)
        assertEquals(50 + 4, second.xp)
    }

    @Test
    fun deletingALogUndoesItsXpAndAchievements() = runBlocking {
        env.seed()
        val r = logged(env.repo.completeQuest(habit(), Tier.NORMAL))
        assertTrue(env.repo.unlocked.first().any { it.key == Achievement.FIRST_STEP.storageKey })
        env.repo.deleteLog(r.log.id)
        assertEquals(0L, env.progress().totalXp)
        assertTrue(env.repo.unlocked.first().isEmpty())
    }

    @Test
    fun deletingAreasOrQuestsKeepsEarnedXp() = runBlocking {
        env.seed()
        val id = habit()
        logged(env.repo.completeQuest(id, Tier.NORMAL))
        val music = env.branchId(BranchTemplate.MUSIC)
        env.repo.deleteBranch(music)
        env.repo.deleteQuest(id)
        val p = env.progress()
        assertEquals(19L, p.totalXp)
        assertNull(p.branchXp[music])
        assertEquals(1, env.repo.logs.first().size)
    }

    @Test
    fun comebackIsWelcomedWithoutExtraXp() = runBlocking {
        env.seed()
        val id = habit()
        val a = logged(env.repo.completeQuest(id, Tier.NORMAL)).log
        env.time.advance(10 * 86_400_000L)
        val b = logged(env.repo.completeQuest(id, Tier.NORMAL)).log
        assertFalse(a.comeback)
        assertTrue(b.comeback)
        assertEquals(a.xp, b.xp)
    }

    @Test
    fun projectMilestonesAndCompletionPayOnce() = runBlocking {
        env.seed()
        val pid = env.repo.saveProject(Project(title = "Novel", branchId = env.branchId(BranchTemplate.CREATIVITY)))
        val mid = env.repo.saveMilestone(ProjectMilestone(projectId = pid, title = "Act I"))
        assertEquals(100, env.repo.setMilestoneDone(mid, true)!!.log.xp)
        env.repo.setMilestoneDone(mid, false)
        assertNull(env.repo.setMilestoneDone(mid, true))
        val done = env.repo.setProjectStatus(pid, ProjectStatus.COMPLETED)!!
        assertEquals(250, done.log.xp)
        assertTrue(Achievement.WORLD_BUILDER.storageKey in done.newAchievements)
        env.repo.setProjectStatus(pid, ProjectStatus.ACTIVE)
        assertNull(env.repo.setProjectStatus(pid, ProjectStatus.COMPLETED))
        assertEquals(350L, env.progress().totalXp)
    }

    @Test
    fun repertoireImportNeverDoubleCounts() = runBlocking {
        env.seed()
        val acts = listOf(
            RepertoireImport.MusicActivity("rt:A", 1000, 20000, "Bach", 4, 0, 0, 0),
            RepertoireImport.MusicActivity("rt:B", 2000, 20001, "Bach", 0, 2, 0, 0),
        )
        val r1 = env.repo.importRepertoire(acts)
        assertEquals(2, r1.imported)
        assertEquals(8 + 2, r1.xp)
        val r2 = env.repo.importRepertoire(acts + RepertoireImport.MusicActivity("rt:C", 3000, 20002, "Franck", 1, 0, 0, 0))
        assertEquals(1, r2.imported)
        assertEquals(2, r2.skippedAsDuplicate)
        val logs = env.repo.logs.first()
        assertEquals(3, logs.size)
        assertTrue(logs.all { it.source == LogSource.EXTERNAL && it.subskillId != null })
    }

    @Test
    fun backupRoundTripAndSafetySnapshot() = runBlocking {
        env.seed()
        val id = habit()
        logged(env.repo.completeQuest(id, Tier.NORMAL))
        env.repo.saveProject(Project(title = "App", status = ProjectStatus.ACTIVE))
        val out = ByteArrayOutputStream().also { env.backups.exportJson(it) }
        val before = env.progress()

        val other = Env("repo-target")
        other.backups.importJson(ByteArrayInputStream(out.toByteArray()))
        val after = other.progress()
        assertEquals(before.totalXp, after.totalXp)
        assertEquals(env.repo.quests.first(), other.repo.quests.first())
        assertEquals(env.repo.logs.first(), other.repo.logs.first())
        assertEquals(env.repo.unlocked.first().map { it.key }, other.repo.unlocked.first().map { it.key })
        // Restoring over existing data keeps a safety snapshot
        other.backups.importJson(ByteArrayInputStream(out.toByteArray()))
        assertTrue(other.backups.snapshots().any { it.file.name.startsWith("pre-restore") })
        other.db.close()
    }
}

@RunWith(AndroidJUnit4::class)
@Config(sdk = [34])
class RestartTest {
    @Test
    fun everythingSurvivesARestart() = runBlocking {
        val file = File(ApplicationProvider.getApplicationContext<Context>().cacheDir, "restart-${System.nanoTime()}.db")
        val env = Env("restart", file)
        env.seed()
        val id = env.repo.saveQuest(Quest(title = "Walk", kind = QuestKind.HABIT, difficulty = 1))
        (env.repo.completeQuest(id, Tier.NORMAL) as LogOutcome.Logged)
        val focus = FocusSessionManager(env.settings, env.time)
        focus.startInterleave(listOf(InterleaveStep(id, 5), InterleaveStep(null, 2)))
        env.time.advance(90_000)

        env.restart()
        val revived = FocusSessionManager(env.settings, env.time)
        assertEquals(1, env.repo.logs.first().size)
        assertEquals(15L, env.progress().totalXp)
        assertEquals(8, env.repo.allBranches().size)
        val s = revived.state.value
        assertNotNull(s)
        assertFalse("restored sessions come back paused", s!!.running)
        assertEquals(2, s.interleave.size)
        env.db.close()
        file.delete()
        Unit
    }

    @Test
    fun focusTimeIsAttributedPerQuest() {
        val env = Env("focus")
        val f = FocusSessionManager(env.settings, env.time)
        f.startInterleave(listOf(InterleaveStep(1, 5), InterleaveStep(2, 5), InterleaveStep(null, 2)))
        env.time.advance(5 * 60_000)
        f.next()
        env.time.advance(3 * 60_000)
        f.pause()
        env.time.advance(60 * 60_000)
        f.resume()
        env.time.advance(60_000)
        assertEquals(4 * 60_000L, f.state.value!!.stepElapsedMs(env.time.elapsed())) // paused hour does not count
        f.next() // break
        env.time.advance(120_000)
        f.next() // back to quest 1 (wraps)
        val end = f.finish()!!
        assertEquals(5 * 60_000L, end.questMs[1])
        assertEquals(4 * 60_000L, end.questMs[2])
        assertEquals(120_000L, end.breakMs)
        assertNull(f.state.value)
        env.db.close()
    }
}
