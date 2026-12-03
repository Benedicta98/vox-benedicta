package hu.voxbenedicta.repertoire.domain

import hu.voxbenedicta.repertoire.domain.insight.Evidence
import hu.voxbenedicta.repertoire.domain.insight.Goals
import hu.voxbenedicta.repertoire.domain.insight.InsightKind
import hu.voxbenedicta.repertoire.domain.insight.PeriodKind
import hu.voxbenedicta.repertoire.domain.insight.PeriodSummaries
import hu.voxbenedicta.repertoire.domain.insight.PracticeCoach
import hu.voxbenedicta.repertoire.domain.insight.RecordKind
import hu.voxbenedicta.repertoire.domain.insight.Records
import hu.voxbenedicta.repertoire.domain.insight.ReturnPoint
import hu.voxbenedicta.repertoire.domain.insight.ReturnPoints
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.model.PracticeSession
import hu.voxbenedicta.repertoire.domain.model.ProgressEvent
import hu.voxbenedicta.repertoire.domain.model.ProgressTarget
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.model.SessionPieceTime
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import hu.voxbenedicta.repertoire.domain.practice.ChainPlanner
import hu.voxbenedicta.repertoire.domain.practice.ChainStep
import hu.voxbenedicta.repertoire.domain.practice.ChainStepKind
import hu.voxbenedicta.repertoire.domain.practice.Consolidation
import hu.voxbenedicta.repertoire.domain.progress.ProgressCommand
import hu.voxbenedicta.repertoire.domain.stats.DailyActivity
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.ZoneOffset

class InsightTest {
    private val zone = ZoneOffset.UTC
    private val today = LocalDate.of(2026, 12, 3) // a Thursday
    private val t = today.toEpochDay()

    private fun piece(id: Long, bars: String, seams: String = "0".repeat((bars.length - 1).coerceAtLeast(0)), start: Long = t - 100, last: Long? = null) = Piece(
        id = id, composer = "Composer $id", title = "Piece $id", totalBars = bars.length, startEpochDay = start,
        progress = PieceProgress.decode(bars.length, bars, bars, seams, seams),
        lastPracticedAt = last?.let { it * 86_400_000L + 3_600_000L },
    )

    private fun ev(piece: Long, day: Long, idx: Int, from: Int, to: Int, target: ProgressTarget = ProgressTarget.BAR, prevMax: Int = from, newMax: Int = maxOf(from, to)) =
        ProgressEvent(0, piece, "b", day * 86_400_000L + idx, day, target, idx, from, to, prevMax, newMax)

    private fun session(day: Long, minutes: Long, piece: Long = 1, hour: Int = 18) =
        PracticeSession(0, day * 86_400_000L + hour * 3_600_000L, null, day, SessionMode.FOCUS, minutes * 60, "", listOf(SessionPieceTime(piece, minutes * 60)))

    // ───────────── chaining ─────────────

    @Test
    fun chainingBuildsLinksWithTwoNoteAnticipationAndOverlap() {
        val p = PieceProgress.empty(8)
        val plan = ChainPlanner.plan(p, 0..3, unit = 1)
        val kinds = plan.steps.map { it.kind }
        assertEquals(
            listOf(
                ChainStepKind.UNIT, ChainStepKind.TWO_NOTES, ChainStepKind.ANTICIPATE, ChainStepKind.LINK,
                ChainStepKind.UNIT, ChainStepKind.TWO_NOTES, ChainStepKind.ANTICIPATE, ChainStepKind.LINK,
                ChainStepKind.RUN, // the chain grows: bars 1–2 so far
                ChainStepKind.UNIT, ChainStepKind.TWO_NOTES, ChainStepKind.ANTICIPATE, ChainStepKind.LINK,
                ChainStepKind.UNIT, ChainStepKind.RUN,
            ),
            kinds,
        )
        assertEquals(ChainStep(ChainStepKind.LINK, 1, 2, 1), plan.steps[7])
        assertEquals(0..1, plan.steps[8].bars)
        assertEquals(0..3, plan.steps.last().bars)
        assertEquals(5, plan.steps[1].cleanReps)
    }

    @Test
    fun masteredBarsAndSeamsAreSkippedButTheRunStays() {
        val p = PieceProgress.decode(4, "3333", "3333", "222", "222")
        val plan = ChainPlanner.plan(p, 0..3, unit = 1)
        assertEquals(listOf(ChainStep(ChainStepKind.RUN, 0, 3)), plan.steps)
        val mixed = ChainPlanner.plan(PieceProgress.decode(4, "3300", "3300", "200", "200"), 0..3, unit = 1)
        assertFalse(mixed.steps.any { it.kind == ChainStepKind.UNIT && it.from == 0 })
        assertFalse(mixed.steps.any { it.boundary == 0 })
        assertTrue(mixed.steps.any { it.kind == ChainStepKind.LINK && it.boundary == 1 })
    }

    @Test
    fun stabilityNeedsAnEarlierDay() {
        val p = PieceProgress.decode(3, "220", "220", "10", "10")
        // Seam 0 is practising; only if that was reached before today may a clean link make it stable.
        val fresh = ChainPlanner.effect(ChainStep(ChainStepKind.LINK, 0, 1, 0), p, Consolidation())
        assertTrue(fresh.none { it is ProgressCommand.SetTransitions && it.state == TransitionState.STABLE })
        val old = ChainPlanner.effect(ChainStep(ChainStepKind.LINK, 0, 1, 0), p, Consolidation(transitions = setOf(0)))
        assertTrue(old.contains(ProgressCommand.SetTransitions(listOf(0), TransitionState.STABLE)))
        // A unit only teaches its bars; a run promotes consolidated learned bars to stable.
        assertEquals(listOf(ProgressCommand.RaiseBarsTo(listOf(2), BarState.LEARNED)), ChainPlanner.effect(ChainStep(ChainStepKind.UNIT, 2, 2), p, Consolidation()))
        val run = ChainPlanner.effect(ChainStep(ChainStepKind.RUN, 0, 2), p, Consolidation(bars = setOf(0)))
        assertTrue(run.contains(ProgressCommand.RaiseBarsTo(listOf(0), BarState.STABLE)))
        assertFalse(run.any { it is ProgressCommand.RaiseBarsTo && it.state == BarState.STABLE && 1 in it.bars })
    }

    @Test
    fun consolidationIgnoresWhatWasRaisedToday() {
        val p = PieceProgress.decode(3, "220", "220", "10", "10")
        val events = listOf(ev(1, t - 3, 0, 0, 2), ev(1, t, 1, 0, 2), ev(1, t - 1, 0, 0, 1, ProgressTarget.TRANSITION))
        val c = ChainPlanner.consolidation(p, events, t)
        assertEquals(setOf(0), c.bars)
        assertEquals(setOf(0), c.transitions)
    }

    // ───────────── goals & records ─────────────

    @Test
    fun goalsCountTheWeekWithoutPunishment() {
        val monday = t - 3
        val activity = listOf(
            DailyActivity(monday, 1, practiceSeconds = 1200),
            DailyActivity(monday + 2, 1, practiceSeconds = 300, newLearned = 2),
            DailyActivity(t, 1, practiceSeconds = 900),
            DailyActivity(t, 2, practiceSeconds = 300),
            DailyActivity(t - 10, 1, practiceSeconds = 1500), // an earlier week
        )
        val g = Goals.status(activity, today, dailyGoal = 20, weeklyGoal = 3)
        assertEquals(listOf(true, false, true, true), g.weekFlags)
        assertEquals(20, g.todayMinutes)
        assertTrue(g.dailyMet)
        assertTrue(g.weeklyMet)
        assertEquals(45, g.weekMinutes)
        assertEquals(3, g.daysMet) // monday, today and the earlier 25-minute day
        assertEquals(1, g.weeksMet)
        val off = Goals.status(activity, today, null, null)
        assertFalse(off.dailyMet)
        assertEquals(0f, off.dailyFraction)
    }

    @Test
    fun personalRecordsComeFromRealSessionsAndPieces() {
        val learned = piece(1, "2222", start = t - 30)
        val events = (0..3).map { ev(1, t - 30 + 6 + it, it, 0, 2) }
        val sessions = listOf(session(t - 5, 25), session(t - 2, 70), session(t - 1, 15))
        val activity = listOf(DailyActivity(t - 2, 1, practiceSeconds = 4200, newLearned = 6), DailyActivity(t - 1, 1, practiceSeconds = 900, newLearned = 2))
        val r = Records.compute(activity, sessions, listOf(learned, piece(2, "2200")), events).associateBy { it.kind }
        assertEquals(4200L, r.getValue(RecordKind.LONGEST_SESSION).value)
        assertEquals(t - 2, r.getValue(RecordKind.BEST_DAY_BARS).epochDay)
        assertEquals(9L, r.getValue(RecordKind.FASTEST_PIECE).value)
        assertEquals(4L, r.getValue(RecordKind.LONGEST_PIECE_LEARNED).value)
        val before = Records.compute(activity.take(1), sessions.take(1), emptyList(), emptyList())
        val improved = Records.improved(before, r.values.toList()).map { it.kind }
        assertTrue(RecordKind.LONGEST_SESSION in improved)
        assertFalse(RecordKind.BEST_DAY_MINUTES in improved) // the same day, not beaten
        assertTrue(Records.improved(emptyList(), r.values.toList()).isEmpty()) // no flood on the first day
    }

    @Test
    fun monthlySummaryComparesWithThePreviousMonth() {
        val dec1 = LocalDate.of(2026, 12, 1).toEpochDay()
        val activity = listOf(
            DailyActivity(dec1, 1, practiceSeconds = 1800, newLearned = 4, newStableTransitions = 2),
            DailyActivity(dec1 + 1, 2, practiceSeconds = 600, newLearned = 1),
            DailyActivity(dec1 - 5, 1, practiceSeconds = 1200, newLearned = 3),
        )
        val sessions = listOf(session(dec1, 30, 1, hour = 7), session(dec1 + 1, 10, 2, hour = 8), session(dec1 - 5, 20))
        val pieces = listOf(piece(1, "2200"), piece(2, "2000"))
        val s = PeriodSummaries.of(PeriodKind.MONTH, today, activity, sessions, pieces, emptyList(), zone)
        assertEquals(2400L, s.practiceSeconds)
        assertEquals(5, s.barsLearned)
        assertEquals(2, s.bridgesStable)
        assertEquals(2, s.practiceDays)
        assertEquals(1L, s.topPieces.first().first)
        assertEquals("Composer 1", s.topComposers.first().first)
        assertEquals(1200L, s.previousSeconds)
        assertEquals(3, s.previousBarsLearned)
        assertEquals(hu.voxbenedicta.repertoire.domain.insight.TimeOfDay.MORNING, s.timeOfDay)
        assertEquals(DayOfWeek.TUESDAY, s.busiestWeekday)
        val year = PeriodSummaries.of(PeriodKind.YEAR, today, activity, sessions, pieces, emptyList(), zone)
        assertEquals(12, year.months.size)
        assertEquals(1200L to 3, year.months[10])
        assertTrue(PeriodSummaries.of(PeriodKind.MONTH, today.minusMonths(6), activity, sessions, pieces, emptyList(), zone).isEmpty)
    }

    // ───────────── return points ─────────────

    @Test
    fun returnPointsConsolidateContinueOrReview() {
        val fresh = ReturnPoints.of(piece(1, "22000000"), emptyList())!!
        assertEquals(ReturnPoint.Kind.FRESH_START, fresh.kind)
        assertEquals(2..5, fresh.suggested)

        val weak = piece(2, "22210000")
        val r1 = ReturnPoints.of(weak, listOf(ev(2, t - 1, 2, 0, 2), ev(2, t - 1, 3, 0, 1)))!!
        assertEquals(ReturnPoint.Kind.CONSOLIDATE, r1.kind)
        assertEquals(3, r1.suggested.first)

        val r2 = ReturnPoints.of(piece(3, "22220000", seams = "1110000"), listOf(ev(3, t - 1, 2, 0, 2), ev(3, t - 1, 3, 0, 2), ev(3, t - 1, 2, 0, 1, ProgressTarget.TRANSITION)))!!
        assertEquals(ReturnPoint.Kind.CONTINUE, r2.kind)
        assertEquals(3, r2.suggested.first) // starts one known bar early to chain on
        assertTrue(4 in r2.suggested)

        val done = ReturnPoints.of(piece(4, "4444333322224444", seams = "2".repeat(15)), listOf(ev(4, t - 9, 0, 3, 4)))!!
        assertEquals(ReturnPoint.Kind.REVIEW, done.kind)
        assertEquals(4..11, done.suggested) // the weakest window of eight bars
    }

    // ───────────── coach ─────────────

    @Test
    fun coachFindsStallsFragileBarsHardBridgesAndMaintenance() {
        val stalled = piece(1, "22200000", start = t - 60, last = t - 1)
        val fragile = piece(2, "2222", seams = "111", start = t - 60, last = t - 1)
        val learned = piece(3, "3333", start = t - 200, last = t - 40)
        val sessions = listOf(session(t - 3, 15, 1), session(t - 1, 12, 1), session(t - 2, 10, 2))
        val events = listOf(
            ev(1, t - 30, 0, 0, 2), ev(1, t - 30, 1, 0, 2), ev(1, t - 30, 2, 0, 2),
            ev(2, t - 20, 1, 2, 1), ev(2, t - 10, 1, 2, 1), ev(2, t - 25, 1, 0, 2),
            ev(2, t - 15, 0, 0, 1, ProgressTarget.TRANSITION),
            ev(3, t - 40, 0, 2, 3),
        )
        val r = PracticeCoach.analyze(listOf(stalled, fragile, learned), events, sessions, emptyList(), today, zone)
        val stall = r.insights.single { it.kind == InsightKind.STALLED }
        assertEquals(1L, stall.pieceId)
        assertEquals(27L, stall.evidence[Evidence.MINUTES])
        assertEquals(30L, stall.evidence[Evidence.DAYS])
        assertEquals(2..6, stall.range) // continue with bar 4, chained onto the known bar 3
        val frag = r.insights.single { it.kind == InsightKind.FRAGILE_BARS }
        assertEquals(listOf(1), frag.bars)
        val hard = r.insights.single { it.kind == InsightKind.HARD_TRANSITIONS }
        assertEquals(listOf(0), hard.transitions)
        val maint = r.insights.single { it.kind == InsightKind.MAINTENANCE }
        assertEquals(3L, maint.pieceId)
        assertEquals(40L, maint.evidence[Evidence.DAYS])
        assertNull(r.habits) // too few sessions to speak about habits
        assertEquals(PracticeCoach.WEEKS, r.weeks.size)
    }

    @Test
    fun noStallWhenSomethingWasLearnedRecently() {
        val p = piece(1, "22200000", last = t - 1)
        val sessions = listOf(session(t - 3, 15), session(t - 1, 12))
        val events = listOf(ev(1, t - 2, 2, 0, 2))
        val r = PracticeCoach.analyze(listOf(p), events, sessions, emptyList(), today, zone)
        assertTrue(r.insights.none { it.kind == InsightKind.STALLED })
        assertNotNull(r.insights.firstOrNull { it.kind == InsightKind.NEXT_TARGET })
    }

    @Test
    fun habitsAndPaceNeedEnoughData() {
        val sessions = (0 until 8).map { session(t - 1 - it * 2, 20, hour = 19) }
        val r = PracticeCoach.analyze(emptyList(), emptyList(), sessions, emptyList(), today, zone)
        val h = r.habits!!
        assertEquals(hu.voxbenedicta.repertoire.domain.insight.TimeOfDay.EVENING, h.timeOfDay)
        assertEquals(20, h.medianSessionMinutes)
        val weeks = (0 until 8).flatMap { w -> listOf(DailyActivity(t - w * 7L, 1, practiceSeconds = 600, newLearned = if (w < 4) 6 else 3)) }
        val pace = PracticeCoach.analyze(emptyList(), emptyList(), emptyList(), weeks, today, zone).insights.single { it.kind == InsightKind.PACE_UP }
        assertEquals(100L, pace.evidence[Evidence.PERCENT])
    }
}
