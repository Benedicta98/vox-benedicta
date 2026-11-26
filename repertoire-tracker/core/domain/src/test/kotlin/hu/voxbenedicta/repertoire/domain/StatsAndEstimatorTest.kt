package hu.voxbenedicta.repertoire.domain

import hu.voxbenedicta.repertoire.domain.model.PracticeSession
import hu.voxbenedicta.repertoire.domain.model.ProgressEvent
import hu.voxbenedicta.repertoire.domain.model.ProgressTarget
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.model.SessionPieceTime
import hu.voxbenedicta.repertoire.domain.stats.DailyActivity
import hu.voxbenedicta.repertoire.domain.stats.EstimateBasis
import hu.voxbenedicta.repertoire.domain.stats.Estimator
import hu.voxbenedicta.repertoire.domain.stats.StatsCalculator
import hu.voxbenedicta.repertoire.domain.stats.StatsPeriod
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class StatsAndEstimatorTest {
    private val today = LocalDate.of(2026, 11, 26) // Thursday
    private val d0 = today.toEpochDay()

    private fun ev(day: Long, from: Int, to: Int, prevMax: Int, newMax: Int, piece: Long = 1, idx: Int = 0, ts: Long = day * 1000 + idx) =
        ProgressEvent(0, piece, "b", ts, day, ProgressTarget.BAR, idx, from, to, prevMax, newMax)

    @Test
    fun dailyActivityCountsOnlyFirstTimeAchievements() {
        val events = listOf(
            ev(d0, 0, 2, 0, 2, idx = 0), // new started + learned
            ev(d0, 2, 0, 2, 2, idx = 0), // drop: nothing new
            ev(d0, 0, 2, 2, 2, idx = 0), // re-learn: nothing new
            ev(d0, 0, 4, 0, 4, idx = 1), // jump: all four
            ProgressEvent(0, 1, "b", 5, d0, ProgressTarget.TRANSITION, 0, 0, 2, 0, 2),
        )
        val sessions = listOf(PracticeSession(1, 0, 1, d0, SessionMode.FOCUS, 1800, pieces = listOf(SessionPieceTime(1, 1800))))
        val a = StatsCalculator.dailyActivity(events, sessions).single()
        assertEquals(2, a.newStarted)
        assertEquals(2, a.newLearned)
        assertEquals(1, a.newStable)
        assertEquals(1, a.newPerformance)
        assertEquals(1, a.newStableTransitions)
        assertEquals(1800L, a.practiceSeconds)
    }

    @Test
    fun weeklyAndMonthlyBuckets() {
        val activity = listOf(
            DailyActivity(d0, 1, practiceSeconds = 3600, newLearned = 4),
            DailyActivity(d0 - 3, 2, practiceSeconds = 1800, newLearned = 2), // Monday this week
            DailyActivity(d0 - 4, 1, newLearned = 5), // Sunday last week
        )
        val weeks = StatsCalculator.buckets(activity, StatsPeriod.WEEK, today, 2)
        assertEquals(2, weeks.size)
        assertEquals(LocalDate.of(2026, 11, 23).toEpochDay(), weeks[1].startDay)
        assertEquals(6, weeks[1].newLearned)
        assertEquals(5400L, weeks[1].practiceSeconds)
        assertEquals(5, weeks[0].newLearned)
        assertEquals(6 / 1.5, weeks[1].barsPerHour!!, 1e-9)
        assertNull("no time logged → no rate", weeks[0].barsPerHour)

        val months = StatsCalculator.buckets(activity, StatsPeriod.MONTH, today, 3)
        assertEquals(LocalDate.of(2026, 9, 1).toEpochDay(), months[0].startDay)
        assertEquals(11, months[2].newLearned)

        val onlyPiece2 = StatsCalculator.buckets(activity, StatsPeriod.DAY, today, 7) { it == 2L }
        assertEquals(2, onlyPiece2.sumOf { it.newLearned })

        val t = StatsCalculator.today(activity, today)
        assertEquals(4, t.newLearnedToday)
        assertEquals(11, t.newLearnedLast7)
    }

    @Test
    fun cumulativeSeriesFollowsCrossings() {
        val events = listOf(
            ev(d0 - 10, 0, 2, 0, 2, idx = 0), // before window
            ev(d0 - 2, 0, 3, 0, 3, idx = 1),
            ev(d0 - 1, 3, 1, 3, 3, idx = 1), // falls below learned
            ev(d0, 2, 4, 2, 4, idx = 0),
        )
        val series = StatsCalculator.cumulative(events, d0 - 3, d0)
        assertEquals(4, series.size)
        assertEquals(listOf(1, 2, 1, 1), series.map { it.learned })
        assertEquals(listOf(0, 1, 0, 1), series.map { it.stable })
        assertEquals(listOf(0, 0, 0, 1), series.map { it.performance })
    }

    @Test
    fun estimatorNeedsEnoughData() {
        val tooLittle = listOf(DailyActivity(d0, 1, practiceSeconds = 600, newLearned = 10))
        assertNull(Estimator.rate(tooLittle, d0, Estimator.Metric.LEARNED))
        val notEnoughBars = listOf(DailyActivity(d0, 1, practiceSeconds = 7200, newLearned = 2))
        assertNull(Estimator.rate(notEnoughBars, d0, Estimator.Metric.LEARNED))
    }

    @Test
    fun estimatorUsesOwnRateAndWeighsRecentDays() {
        val steady = listOf(
            DailyActivity(d0 - 1, 1, practiceSeconds = 3600, newLearned = 8),
            DailyActivity(d0, 1, practiceSeconds = 3600, newLearned = 8),
        )
        val r = Estimator.rate(steady, d0, Estimator.Metric.LEARNED)!!
        assertEquals(8.0, r.barsPerHour, 1e-9)
        val e = Estimator.estimate(40, r, null)!!
        assertEquals(5 * 3600L, e.seconds)
        assertEquals(EstimateBasis.PIECE, e.basis)

        // Old slow days + recent fast days → rate closer to the recent speed.
        val improving = listOf(
            DailyActivity(d0 - 120, 1, practiceSeconds = 3600, newLearned = 2),
            DailyActivity(d0, 1, practiceSeconds = 3600, newLearned = 10),
        )
        val r2 = Estimator.rate(improving, d0, Estimator.Metric.LEARNED)!!
        assertTrue(r2.barsPerHour > 9.0)
    }

    @Test
    fun estimatorBlendsAndFallsBack() {
        val piece = Estimator.rate(listOf(DailyActivity(d0, 1, practiceSeconds = 3600, newLearned = 10)), d0, Estimator.Metric.LEARNED)!!
        val global = Estimator.rate(listOf(DailyActivity(d0, 2, practiceSeconds = 36000, newLearned = 40)), d0, Estimator.Metric.LEARNED)!!
        val blended = Estimator.estimate(10, piece, global)!!
        assertEquals(EstimateBasis.BLENDED, blended.basis)
        assertTrue(blended.barsPerHour in 4.0..10.0)
        val fallback = Estimator.estimate(10, null, global)!!
        assertEquals(EstimateBasis.REPERTOIRE, fallback.basis)
        assertEquals(10 * 3600L / 4, fallback.seconds)
        assertNull(Estimator.estimate(10, null, null))
        assertEquals(0L, Estimator.estimate(0, null, null)!!.seconds)
        assertNotNull(Estimator.estimate(0, piece, null))
    }
}
