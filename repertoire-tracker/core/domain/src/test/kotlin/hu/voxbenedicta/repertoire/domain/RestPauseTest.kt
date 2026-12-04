package hu.voxbenedicta.repertoire.domain

import hu.voxbenedicta.repertoire.domain.restpause.RestPauseAnalytics
import hu.voxbenedicta.repertoire.domain.restpause.RestPausePlanner
import hu.voxbenedicta.repertoire.domain.restpause.RestPauseXp
import hu.voxbenedicta.repertoire.domain.restpause.RpBlockPlan
import hu.voxbenedicta.repertoire.domain.restpause.RpBlockRecord
import hu.voxbenedicta.repertoire.domain.restpause.RpConfig
import hu.voxbenedicta.repertoire.domain.restpause.RpCycleRecord
import hu.voxbenedicta.repertoire.domain.restpause.RpCycleStatus
import hu.voxbenedicta.repertoire.domain.restpause.RpFormat
import hu.voxbenedicta.repertoire.domain.restpause.RpRating
import hu.voxbenedicta.repertoire.domain.restpause.RpRecallRecord
import hu.voxbenedicta.repertoire.domain.restpause.RpRun
import hu.voxbenedicta.repertoire.domain.restpause.RpSignal
import hu.voxbenedicta.repertoire.domain.restpause.RpSlot
import hu.voxbenedicta.repertoire.domain.restpause.RpStepKind
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.xp.XpRules
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RestPauseTest {

    private val bach = RpBlockPlan(1, RpConfig(listOf(300, 180, 120), listOf(30, 30)))
    private val borodin = RpBlockPlan(2, RpConfig(listOf(300, 180, 120), listOf(30, 30)))
    private fun plan(auto: Boolean = true, between: Int = 60) = RestPausePlanner.plan(listOf(bach, borodin), between, auto)
    private val t0 = 1_000_000L

    @Test
    fun aBlockIsTheWholePieceAndPiecesNeverMixInside() {
        val p = plan()
        // Bach: 5' · 30" · 3' · 30" · 2', a rest between pieces, then Borodin the same.
        assertEquals(
            listOf(RpStepKind.PRACTICE, RpStepKind.REST, RpStepKind.PRACTICE, RpStepKind.REST, RpStepKind.PRACTICE, RpStepKind.PIECE_REST,
                RpStepKind.PRACTICE, RpStepKind.REST, RpStepKind.PRACTICE, RpStepKind.REST, RpStepKind.PRACTICE),
            p.steps.map { it.kind },
        )
        assertEquals(listOf(300_000L, 30_000L, 180_000L, 30_000L, 120_000L, 60_000L), p.steps.take(6).map { it.ms })
        // Every step of a block belongs to one piece; the blocks follow each other.
        val blocksInOrder = p.steps.filter { it.kind != RpStepKind.PIECE_REST }.map { it.block }
        assertEquals(blocksInOrder.sorted(), blocksInOrder)
        assertEquals(1200_000L, p.plannedPracticeMs)
    }

    @Test
    fun anyNumberOfSegmentsAndPerGapRestsAndZeroRestsAreHonoured() {
        val cfg = RpConfig(listOf(60, 60, 60, 60, 60), listOf(10, 0, 45, 20))
        val p = RestPausePlanner.plan(listOf(RpBlockPlan(9, cfg)), 90, true)
        assertEquals(5, p.steps.count { it.kind == RpStepKind.PRACTICE })
        assertEquals(listOf(10_000L, 45_000L, 20_000L), p.steps.filter { it.kind == RpStepKind.REST }.map { it.ms })
        assertEquals(0, p.steps.count { it.kind == RpStepKind.PIECE_REST }) // one piece: nothing between pieces
        // Sanitising keeps the rests in step with the segments and clamps lengths.
        val messy = RpConfig(listOf(5, 99_999, 120), listOf(5000)).sanitized()
        assertEquals(listOf(RpConfig.MIN_PRACTICE_SEC, RpConfig.MAX_PRACTICE_SEC, 120), messy.practice)
        assertEquals(2, messy.rests.size)
        assertEquals(RpConfig.MAX_REST_SEC, messy.rests[0])
        assertEquals(4, RpConfig().addSegment().segments)
        assertEquals(RpConfig(listOf(300, 120), listOf(30)), RpConfig().removeSegment(1))
        assertEquals(RpConfig(listOf(300)), RpConfig(listOf(300)).removeSegment(0))
    }

    @Test
    fun theClockCrossesEveryBoundaryExactlyEvenWhenWokenLate() {
        val run = RpRun.start(plan(), t0)
        // Asleep for 5'40": the first segment and the micro-rest passed, the second segment is 10 s old.
        val tick = run.at(t0 + 340_000)
        assertEquals(2, tick.run.index)
        assertEquals(listOf(RpSignal.REST_START, RpSignal.PRACTICE_START), tick.crossings.map { it.signal })
        assertEquals(listOf(t0 + 300_000, t0 + 330_000), tick.crossings.map { it.atElapsed })
        assertEquals(10_000L, tick.run.stepElapsed(t0 + 340_000))
        val v = run.view(t0 + 340_000)
        assertEquals(300_000L + 10_000L, v.netPracticeMs)
        assertEquals(30_000L, v.restMs)
        assertEquals(170_000L, v.remainingMs)
        assertEquals(1L, v.pieceId)
        assertEquals(2L, v.nextPieceId)
    }

    @Test
    fun aWholeCycleLogsOnlyNetPracticeAndFinishes() {
        val run = RpRun.start(plan(), t0)
        val end = t0 + run.plan.totalMs
        val tick = run.at(end + 50_000)
        assertTrue(tick.run.finished)
        assertEquals(RpSignal.CYCLE_DONE, tick.crossings.last().signal)
        val v = tick.run.view(end + 50_000)
        assertEquals(1200_000L, v.netPracticeMs)
        assertEquals(4 * 30_000L + 60_000L, v.restMs)
        assertEquals(2, v.completedBlocks)
        assertEquals(mapOf(1L to 600_000L, 2L to 600_000L), tick.run.netByPiece(end))
        assertEquals(1f, v.cycleFraction)
    }

    @Test
    fun pauseFreezesTimeAndResumeContinuesWhereItStopped() {
        var run = RpRun.start(plan(), t0)
        run = run.pause(t0 + 100_000)
        assertFalse(run.running)
        // An hour later nothing has moved.
        assertEquals(100_000L, run.view(t0 + 3_700_000).netPracticeMs)
        run = run.resume(t0 + 3_700_000)
        val v = run.view(t0 + 3_700_000 + 50_000)
        assertEquals(150_000L, v.netPracticeMs)
        assertEquals(0, v.index)
        assertNull(run.pause(t0).nextBoundary())
    }

    @Test
    fun skippingASegmentCountsWhatWasPractisedAndMovesOn() {
        var run = RpRun.start(plan(), t0)
        val tick = run.skip(t0 + 60_000)
        run = tick.run
        assertEquals(1, run.index) // the micro-rest
        assertEquals(RpSignal.REST_START, tick.crossings.single().signal)
        assertTrue(run.results.single().skipped)
        assertEquals(60_000L, run.view(t0 + 60_000).netPracticeMs)
        // Skipping the rest starts the next segment at once.
        run = run.skip(t0 + 61_000).run
        assertEquals(RpStepKind.PRACTICE, run.step!!.kind)
        assertEquals(t0 + 61_000 + 180_000, run.nextBoundary())
    }

    @Test
    fun manualAdvanceWaitsAtEveryBoundaryWithoutCountingOvertime() {
        var run = RpRun.start(plan(auto = false), t0)
        val tick = run.at(t0 + 400_000)
        run = tick.run
        assertTrue(run.waiting)
        assertEquals(RpSignal.TIME_UP, tick.crossings.single().signal)
        assertEquals(300_000L, run.view(t0 + 900_000).netPracticeMs) // overtime is not practice we can know about
        val next = run.next(t0 + 900_000)
        assertEquals(RpSignal.REST_START, next.crossings.single().signal)
        assertEquals(1, next.run.index)
        assertTrue(next.run.running)
    }

    @Test
    fun skippingAPieceGoesStraightToTheNextPiecesFirstSegment() {
        val run = RpRun.start(plan(), t0)
        val tick = run.skipBlock(t0 + 90_000)
        assertEquals(1, tick.run.step!!.block)
        assertEquals(RpStepKind.PRACTICE, tick.run.step!!.kind)
        assertEquals(0, tick.run.step!!.segment)
        val bach = tick.run.tallies(t0 + 90_000).first()
        assertEquals(90_000L, bach.netMs)
        assertFalse(bach.completed)
        // Skipping the last piece ends the cycle.
        assertTrue(tick.run.skipBlock(t0 + 100_000).run.finished)
    }

    @Test
    fun aBlockIsCompletedWhenEverySegmentEndedAndHalfThePracticeHappened() {
        var run = RpRun.start(RestPausePlanner.plan(listOf(bach), 0, true), t0)
        run = run.at(t0 + 300_000 + 30_000 + 180_000 + 30_000 + 10_000).run
        run = run.skip(t0 + 300_000 + 30_000 + 180_000 + 30_000 + 10_000).run // last segment ended after 10 s
        val t = run.tallies(t0 + 10_000_000).single()
        assertEquals(3, t.segmentsDone)
        assertTrue(t.completed) // 490 s of 600 s
        var hurried = RpRun.start(RestPausePlanner.plan(listOf(bach), 0, true), t0)
        repeat(5) { hurried = hurried.skip(t0 + 1000).run }
        assertTrue(hurried.finished)
        assertFalse(hurried.tallies(t0 + 1000).single().completed)
    }

    @Test
    fun ratingsAreOptionalAndClamped() {
        var run = RpRun.start(plan(), t0)
        run = run.rate(0, RpRating(concentration = 9, fatigue = 0))
        assertEquals(RpRating(5, 1), run.ratings[0])
        run = run.rate(0, RpRating())
        assertTrue(run.ratings.isEmpty())
    }

    @Test
    fun aSavedRunRestoresToTheSameState() {
        val run = RpRun.start(plan(), t0).skip(t0 + 1000).run.rate(0, RpRating(4, 2))
        val json = Json { encodeDefaults = true }
        val back = json.decodeFromString(RpRun.serializer(), json.encodeToString(RpRun.serializer(), run))
        assertEquals(run, back)
        assertEquals(run.view(t0 + 5000), back.view(t0 + 5000))
    }

    @Test
    fun cyclesRotateTheStartingPieceAcrossTheDay() {
        val ids = listOf(1L, 2L, 3L)
        assertEquals(listOf(1L, 2L, 3L), RestPausePlanner.order(ids, 0, true))
        assertEquals(listOf(2L, 3L, 1L), RestPausePlanner.order(ids, 1, true))
        assertEquals(listOf(3L, 1L, 2L), RestPausePlanner.order(ids, 2, true))
        assertEquals(listOf(1L, 2L, 3L), RestPausePlanner.order(ids, 3, true))
        assertEquals(ids, RestPausePlanner.order(ids, 1, false))
        assertEquals(RpSlot.MORNING, RpSlot.ofHour(7))
        assertEquals(RpSlot.AFTERNOON, RpSlot.ofHour(14))
        assertEquals(RpSlot.EVENING, RpSlot.ofHour(21))
        assertEquals(RpSlot.EVENING, RpSlot.ofHour(1))
    }

    @Test
    fun xpRewardsRealPracticeAndCompletedBlocksButNeverRest() {
        val rules = XpRules()
        assertEquals(10L + 5L, RestPauseXp.forBlock(600, true, rules.practiceMinute, rules.restPauseBlock))
        assertEquals(1L, RestPauseXp.forBlock(119, false, rules.practiceMinute, rules.restPauseBlock))
        val run = RpRun.start(plan(), t0)
        val full = run.at(t0 + run.plan.totalMs).run.tallies(t0 + run.plan.totalMs)
        assertEquals(30L, RestPauseXp.forTallies(full, 1, 5))
        // Sitting in a rest earns nothing more.
        val inRest = run.at(t0 + 300_000 + 29_000).run.tallies(t0 + 329_000)
        assertEquals(5L, RestPauseXp.forTallies(inRest, 1, 5))
        assertEquals(XpRules(practiceMinute = 10, restPauseBlock = 0), XpRules(practiceMinute = 99, restPauseBlock = -3).sanitized())
    }

    @Test
    fun oldSettingsWithoutRestPauseStillLoad() {
        val json = Json { ignoreUnknownKeys = true; encodeDefaults = true; coerceInputValues = true }
        val old = """{"themeMode":"DARK","xpRules":{"learningStarted":2,"learned":10,"stable":15,"performanceReady":20,"transitionStable":5}}"""
        val s = json.decodeFromString(AppSettings.serializer(), old)
        assertTrue(s.restPause.autoAdvance)
        assertEquals(1, s.xpRules.practiceMinute)
        assertEquals(5, s.xpRules.restPauseBlock)
    }

    @Test
    fun formatsAreCompact() {
        assertEquals("5′", RpFormat.short(300))
        assertEquals("1′30″", RpFormat.short(90))
        assertEquals("45″", RpFormat.short(45))
        assertEquals("5:00", RpFormat.clock(300_000))
        assertEquals("0:01", RpFormat.clock(1))
        assertEquals("1:02:05", RpFormat.clock(3_725_000))
        assertEquals("5′ · 3′ · 2′", RpConfig().label)
        assertEquals("30″", RpConfig().restLabel)
    }

    private fun block(cycle: Long, i: Int, piece: Long, day: Long, sig: String, net: Long, done: Boolean, c: Int? = null, f: Int? = null) =
        RpBlockRecord(cycle, i, piece, day, sig, 600, net, 60, if (done) 3 else 1, 3, done, c, f)

    @Test
    fun analyticsAggregateDaysCyclesPiecesAndRatio() {
        val today = 20_000L
        val blocks = listOf(
            block(1, 0, 1, today, "a", 600, true, 4, 2),
            block(1, 1, 2, today, "a", 300, false),
            block(2, 0, 2, today, "a", 600, true, 5, 1),
            block(3, 0, 1, today - 1, "b", 600, true, 2, 4),
        )
        val cycles = listOf(
            RpCycleRecord(1, today, RpSlot.MORNING, RpCycleStatus.DONE, 0, 60),
            RpCycleRecord(2, today, RpSlot.EVENING, RpCycleStatus.OPEN, 0, 0),
            RpCycleRecord(3, today - 1, RpSlot.AFTERNOON, RpCycleStatus.CLOSED, 0, 0),
            RpCycleRecord(4, today, RpSlot.AFTERNOON, RpCycleStatus.CLOSED, 0, 0), // nothing practised: not counted
        )
        val a = RestPauseAnalytics.compute(blocks, cycles, emptyList(), today, days = 7)
        assertEquals(7, a.days.size)
        assertEquals(1500L, a.today.netSec)
        assertEquals(3 * 60L + 60L, a.today.restSec)
        assertEquals(2, a.today.completedBlocks)
        assertEquals(2, a.today.cycles)
        assertEquals(setOf(RpSlot.MORNING, RpSlot.EVENING), a.today.slots)
        assertEquals(listOf(1L to 1200L, 2L to 900L), a.perPiece)
        assertEquals(2100f / (2100f + 300f), a.practiceShare!!, 0.001f)
        assertEquals(11f / 3f, a.avgConcentration!!, 0.001f)
        assertEquals(3, a.totalCycles)
        assertEquals(3, RestPauseAnalytics.cyclesToday(cycles, today))
    }

    @Test
    fun configurationsAreComparedOnCompletionRatingsAndRecall() {
        val d = 30_000L
        val blocks = (0 until 3).map { block(10L + it, 0, 1, d + it, "300+180+120/30+30", 600, true, 5, 1) } +
            (0 until 3).map { block(20L + it, 0, 2, d + it, "480+300+180/45+45", 400, it == 0, 2, 5) } +
            listOf(block(30, 0, 3, d, "60/", 60, true))
        val recalls = listOf(RpRecallRecord(1, d, 5), RpRecallRecord(2, d, 2))
        val stats = RestPauseAnalytics.configStats(blocks, recalls)
        val best = stats.first()
        assertEquals("300+180+120/30+30", best.signature)
        assertTrue(best.best)
        assertEquals(1f, best.effectiveness!!, 0.001f)
        assertEquals(5f, best.avgRecall!!, 0.001f)
        val deep = stats.first { it.signature.startsWith("480") }
        assertFalse(deep.best)
        assertTrue(deep.effectiveness!! < 0.3f)
        assertNull(stats.first { it.signature == "60/" }.effectiveness) // one block: too little to judge
        assertEquals(RpConfig(listOf(60), emptyList()), RestPauseAnalytics.configOf("60/"))
        assertEquals(RpConfig(), RestPauseAnalytics.configOf(RpConfig().signature))
    }

    @Test
    fun recallIsAskedTheNextDayOnlyForPiecesReallyPractised() {
        val today = 40_000L
        val blocks = listOf(
            block(1, 0, 7, today - 1, "a", 600, true),
            block(1, 1, 8, today - 1, "a", 30, false), // half a minute: not worth asking
            block(1, 2, 9, today - 1, "a", 300, false),
            block(2, 0, 5, today - 3, "a", 600, true),
            block(3, 0, 6, today, "a", 600, true),
        )
        val prompt = RestPauseAnalytics.pendingRecall(blocks, emptyList(), today)
        assertNotNull(prompt)
        assertEquals(today - 1, prompt!!.practiceEpochDay)
        assertEquals(listOf(7L, 9L), prompt.pieceIds)
        val after = RestPauseAnalytics.pendingRecall(blocks, listOf(RpRecallRecord(7, today - 1, 4), RpRecallRecord(9, today - 1, 3)), today)
        assertNull(after)
        assertNull(RestPauseAnalytics.pendingRecall(blocks.filter { it.epochDay == today }, emptyList(), today))
    }
}
