package hu.voxbenedicta.repertoire.data

import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.repertoire.data.restpause.RestPauseEngine
import hu.voxbenedicta.repertoire.data.restpause.RestPauseLedger
import hu.voxbenedicta.repertoire.data.restpause.RestPauseRepository
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.progress.ProgressCommand
import hu.voxbenedicta.repertoire.domain.restpause.RpConfig
import hu.voxbenedicta.repertoire.domain.restpause.RpCycleStatus
import hu.voxbenedicta.repertoire.domain.restpause.RpRating
import hu.voxbenedicta.repertoire.domain.restpause.RpSignal
import hu.voxbenedicta.repertoire.domain.restpause.RpStepKind
import hu.voxbenedicta.repertoire.domain.restpause.RpTemplates
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flowOf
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
class RestPauseEngineTest {
    private val env = TestEnv("restpause")
    private val rp get() = env.restPause
    private val dao get() = env.db.restPauseDao()

    @After
    fun tearDown() = env.close()

    private suspend fun twoPieces(): Pair<Long, Long> {
        val bach = env.repertoire.savePiece(env.draft(40, "BWV 542", "Bach"))
        val borodin = env.repertoire.savePiece(env.draft(30, "Au Couvent", "Borodin"))
        return bach to borodin
    }

    @Test
    fun aCycleLogsOnlyNetPracticeIntoTheOrdinarySessionTables() = runBlocking {
        val (bach, borodin) = twoPieces()
        val live = rp.startCycle(listOf(bach, borodin))!!
        assertEquals(listOf(bach, borodin), live.run.plan.blocks.map { it.pieceId })
        env.time.advance(340_000) // 5' practice, 30" rest, 10" of the second segment
        assertEquals(RpSignal.PRACTICE_START, rp.tick())
        val sitting = rp.live.value!!.sitting!!
        val session = env.db.sessionDao().getById(sitting.sessionId)!!
        assertEquals(SessionMode.REST_PAUSE.name, session.mode)
        assertEquals(310L, env.db.sessionDao().getPieces(sitting.sessionId).single { it.pieceId == bach }.seconds)

        val result = rp.finish()!!
        assertEquals(310L, result.summary.totalSeconds)
        assertEquals(mapOf(bach to 310L), result.summary.pieceSeconds)
        assertEquals(5, result.practiceXp) // 5 full minutes, no completed block yet
        assertFalse(result.cycleFinished)
        assertNull(rp.live.value)
        val cycle = dao.getCycles().single()
        assertEquals(RpCycleStatus.CLOSED.name, cycle.status) // kept, never penalised
        assertEquals(310L, cycle.netPracticeSec)
        assertEquals(30L, cycle.restSec)
        // Existing statistics see the net time (and only that).
        val today = env.time.today().toEpochDay()
        val activity = env.activity.dailyActivitySnapshot().filter { it.epochDay == today }
        assertEquals(310L, activity.sumOf { it.practiceSeconds })
        assertNotNull(env.repertoire.piece(bach).first()!!.lastPracticedAt)
    }

    @Test
    fun anInterruptedCycleResumesLaterOnTheRightDayAndFinishes() = runBlocking {
        val (bach, borodin) = twoPieces()
        env.settings.update { it.copy(restPause = it.restPause.copy(betweenPiecesSec = 60)) }
        val live = rp.startCycle(listOf(bach, borodin))!!
        val total = live.run.plan.totalMs
        env.time.advance(400_000)
        val morning = rp.leave()!!
        assertEquals(370L, morning.summary.totalSeconds)
        val open = rp.live.value!!
        assertNull(open.sitting)
        assertFalse(open.run.running)
        // Hours pass: nothing is counted while the cycle waits.
        env.time.advance(20 * 3600_000L)
        assertEquals(370_000L, open.run.view(env.time.elapsed()).netPracticeMs)
        rp.resume()
        assertNotNull(rp.live.value!!.sitting)
        env.time.advance(total) // more than what is left
        rp.tick()
        assertTrue(rp.live.value!!.run.finished)
        val evening = rp.finish()!!
        assertTrue(evening.cycleFinished)
        assertEquals(1200L - 370L, evening.summary.totalSeconds)
        assertEquals(RpCycleStatus.DONE.name, dao.getCycles().single().status)
        val blocks = dao.getAllBlocks()
        assertEquals(2, blocks.size)
        assertTrue(blocks.all { it.completed })
        assertEquals(listOf(600L, 600L), blocks.map { it.netPracticeSec })
        // Each sitting is a session on its own day.
        val sessions = env.activity.allSessions().filter { it.mode == SessionMode.REST_PAUSE }
        assertEquals(2, sessions.size)
        assertEquals(1L, sessions[1].epochDay - sessions[0].epochDay)
        assertEquals(1200L, sessions.sumOf { it.totalSeconds })
        // XP: 20 minutes + 2 completed blocks, part of the level.
        assertEquals(20L + 10L, RestPauseLedger.total(env.db, env.settings.current.xpRules))
        assertEquals(20L + 10L, env.restPauseRepo.practiceXp.first())
    }

    @Test
    fun afterTheProcessDiedTheCycleComesBackPausedAtTheLastSave() = runBlocking {
        val (bach, _) = twoPieces()
        rp.startCycle(listOf(bach))
        env.time.advance(100_000)
        rp.tick() // heartbeat save at 100 s
        env.time.advance(15_000) // not saved: lost with the process
        val revived = RestPauseEngine(env.db, env.settings, env.time, env.scope, RestPauseRepository(env.db, env.settings, env.time))
        revived.restore()
        val live = revived.live.value!!
        assertFalse(live.run.running)
        assertNull(live.sitting)
        env.time.advance(3_600_000)
        assertEquals(100_000L, live.run.view(env.time.elapsed()).netPracticeMs)
        // The sitting that was cut off is an ordinary saved session with what was saved.
        val s = env.activity.allSessions().single { it.mode == SessionMode.REST_PAUSE }
        assertEquals(100L, s.totalSeconds)
        assertNotNull(s.endedAt)
        revived.resume()
        env.time.advance(20_000)
        assertEquals(120_000L, revived.live.value!!.run.view(env.time.elapsed()).netPracticeMs)
    }

    @Test
    fun skipPauseManualAdvanceAndRatings() = runBlocking {
        val (bach, borodin) = twoPieces()
        env.settings.update { it.copy(restPause = it.restPause.copy(autoAdvance = false)) }
        rp.startCycle(listOf(bach, borodin))
        env.time.advance(301_000)
        assertEquals(RpSignal.TIME_UP, rp.tick())
        assertTrue(rp.live.value!!.run.waiting)
        env.time.advance(60_000) // waiting: not practice
        rp.next()
        assertEquals(RpStepKind.REST, rp.live.value!!.run.step!!.kind)
        rp.skip()
        assertEquals(RpStepKind.PRACTICE, rp.live.value!!.run.step!!.kind)
        rp.pause()
        env.time.advance(600_000)
        rp.resume()
        rp.skipBlock()
        assertEquals(borodin, rp.live.value!!.run.plan.blocks[rp.live.value!!.run.step!!.block].pieceId)
        rp.rate(0, RpRating(concentration = 4, fatigue = 2))
        val block = dao.getBlocks(rp.live.value!!.cycleId).first { it.blockIndex == 0 }
        assertEquals(4, block.concentration)
        assertEquals(2, block.fatigue)
        assertEquals(300L, block.netPracticeSec)
        assertFalse(block.completed)
        // Switching to automatic advance mid-cycle.
        rp.setAutoAdvance(true)
        assertTrue(env.settings.current.restPause.autoAdvance)
        assertTrue(rp.live.value!!.run.plan.autoAdvance)
    }

    @Test
    fun perPieceShapesTemplatesAndRotationAcrossTheDay() = runBlocking {
        val (bach, borodin) = twoPieces()
        val tid = env.restPauseRepo.saveTemplate("Short and sharp", RpConfig(listOf(120, 60), listOf(15)))
        env.settings.update { it.copy(restPause = it.restPause.copy(defaultTemplateId = tid)) }
        env.restPauseRepo.setPieceConfig(borodin, RpConfig(listOf(240, 240, 240, 240), listOf(20, 20, 20)), RpTemplates.EVEN.id)
        val first = rp.startCycle(listOf(bach, borodin))!!
        assertEquals(RpConfig(listOf(120, 60), listOf(15)), first.run.plan.blocks[0].config)
        assertEquals(4, first.run.plan.blocks[1].config.segments)
        rp.finish()
        // The second cycle of the day starts with the next piece.
        val second = rp.startCycle(listOf(bach, borodin))!!
        assertEquals(listOf(borodin, bach), second.run.plan.blocks.map { it.pieceId })
        assertEquals(listOf(bach, borodin), env.settings.current.restPause.lastPieceIds)
        // Back to the default for Borodin; deleting the default template falls back to the classic one.
        env.restPauseRepo.setPieceConfig(borodin, null)
        env.restPauseRepo.deleteTemplate(tid)
        assertEquals(RpTemplates.CLASSIC.id, env.settings.current.restPause.defaultTemplateId)
        assertEquals(RpTemplates.CLASSIC.config, env.restPauseRepo.configsFor(listOf(borodin)).getValue(borodin))
    }

    @Test
    fun barProgressDuringACycleBelongsToItsSessionAndTheReportCountsPracticeXp() = runBlocking {
        val (bach, _) = twoPieces()
        rp.startCycle(listOf(bach))
        env.repertoire.apply(bach, ProgressCommand.SetBars(listOf(0, 1), BarState.LEARNED), rp.currentSessionId())
        env.time.advance(180_000)
        val result = rp.finish()!!
        assertEquals(2, result.summary.newLearned)
        assertEquals(3, result.practiceXp)
        val report = env.engage.buildReport(result.summary, SessionMode.REST_PAUSE, emptyList(), result.practiceXp)
        val rules = env.settings.current.xpRules
        assertEquals(2 * (rules.learningStarted + rules.learned) + 3, report.xp)
        assertEquals(SessionMode.REST_PAUSE, report.mode)
    }

    @Test
    fun analyticsAndNextDayRecall() = runBlocking {
        val (bach, borodin) = twoPieces()
        val live = rp.startCycle(listOf(bach, borodin))!!
        env.time.advance(live.run.plan.totalMs)
        rp.tick()
        rp.rate(0, RpRating(5, 1))
        rp.finish()
        val today = env.time.today().toEpochDay()
        val a = env.restPauseRepo.analytics(flowOf(today)).first()
        assertEquals(1200L, a.today.netSec)
        assertEquals(2, a.today.completedBlocks)
        assertEquals(1, a.today.cycles)
        assertEquals(5f, a.avgConcentration!!, 0.01f)
        assertNull(env.restPauseRepo.recallPrompt(flowOf(today)).first())
        val prompt = env.restPauseRepo.recallPrompt(flowOf(today + 1)).first()!!
        assertEquals(listOf(bach, borodin), prompt.pieceIds)
        env.restPauseRepo.saveRecall(bach, today, 4)
        env.restPauseRepo.saveRecall(borodin, today, 3)
        assertNull(env.restPauseRepo.recallPrompt(flowOf(today + 1)).first())
        assertEquals(3.5f, env.restPauseRepo.analytics(flowOf(today + 1)).first().avgRecall!!, 0.01f)
    }

    @Test
    fun backupsCarryRestPauseDataAndRestoreReloadsTheOpenCycle() = runBlocking {
        val (bach, borodin) = twoPieces()
        env.restPauseRepo.saveTemplate("Mine", RpConfig(listOf(200, 100), listOf(20)))
        env.restPauseRepo.setPieceConfig(bach, RpConfig(listOf(100)))
        rp.startCycle(listOf(bach, borodin))
        env.time.advance(200_000)
        rp.leave()
        env.restPauseRepo.saveRecall(bach, env.time.today().toEpochDay(), 5)
        val backup = env.backups.createBackup(includeCovers = false)
        assertEquals(1, backup.restPause.templates.size)
        assertEquals(1, backup.restPause.cycles.size)
        // Bach's own shape is a single 100 s segment: after a minute's rest Borodin has run for 40 s.
        assertEquals(2, backup.restPause.blocks.size)
        // Wipe and restore.
        env.restPause.finish()
        dao.deleteAllBlocks(); dao.deleteAllCycles(); dao.deleteAllTemplates(); dao.deleteAllRecalls(); dao.deleteAllPieceConfigs()
        env.backups.restore(backup, restoreSettings = false)
        assertEquals(1, dao.getTemplates().size)
        assertEquals(1, dao.getRecalls().size)
        assertEquals(RpConfig(listOf(100), emptyList()), env.restPauseRepo.configsFor(listOf(bach)).getValue(bach))
        val reloaded = rp.live.value!!
        assertEquals(140_000L, reloaded.run.view(env.time.elapsed()).netPracticeMs)
        assertEquals(borodin, reloaded.run.plan.blocks[reloaded.run.step!!.block].pieceId)
    }
}
