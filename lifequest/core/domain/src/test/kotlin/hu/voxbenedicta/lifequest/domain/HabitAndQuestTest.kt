package hu.voxbenedicta.lifequest.domain

import hu.voxbenedicta.lifequest.domain.habit.Availability
import hu.voxbenedicta.lifequest.domain.habit.Comeback
import hu.voxbenedicta.lifequest.domain.habit.CompletionStats
import hu.voxbenedicta.lifequest.domain.habit.HabitChains
import hu.voxbenedicta.lifequest.domain.habit.HabitMilestones
import hu.voxbenedicta.lifequest.domain.habit.Schedule
import hu.voxbenedicta.lifequest.domain.model.ActivityLog
import hu.voxbenedicta.lifequest.domain.model.Frequency
import hu.voxbenedicta.lifequest.domain.model.LogSource
import hu.voxbenedicta.lifequest.domain.model.Project
import hu.voxbenedicta.lifequest.domain.model.ProjectMilestone
import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.domain.model.QuestKind
import hu.voxbenedicta.lifequest.domain.quest.CompletionIndex
import hu.voxbenedicta.lifequest.domain.quest.DuplicateGuard
import hu.voxbenedicta.lifequest.domain.quest.ProjectLogic
import hu.voxbenedicta.lifequest.domain.quest.ProjectProgress
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.DayOfWeek
import java.time.LocalDate

class HabitAndQuestTest {
    private val today = LocalDate.of(2026, 11, 26) // Thursday
    private val d = today.toEpochDay()

    private fun log(questId: Long, day: Long, ts: Long = day * 86_400_000, projectId: Long? = null, amount: Double? = null) =
        ActivityLog(timestamp = ts, epochDay = day, source = LogSource.QUEST, title = "x", questId = questId, projectId = projectId, amount = amount, xp = 5)

    @Test
    fun milestonesAreCumulativeNotConsecutive() {
        assertEquals(listOf(1, 3, 5, 10), HabitMilestones.reached(12))
        assertEquals(25, HabitMilestones.next(12))
        assertEquals(listOf(3, 5), HabitMilestones.crossed(2, 5))
        assertNull(HabitMilestones.next(1000))
        assertEquals(0.5f, HabitMilestones.fractionToNext(4), 0.001f) // 3 → 5
    }

    @Test
    fun completionIndexCountsTodayAndWeek() {
        val logs = listOf(log(1, d), log(1, d - 1), log(1, d - 3), log(1, d - 10), log(2, d - 2))
        val idx = CompletionIndex.build(logs, today)
        assertEquals(CompletionStats(4, d, d * 86_400_000, 1, 3), idx[1])
        assertEquals(1, idx[2]!!.thisWeek)
    }

    @Test
    fun availabilityNeverFails() {
        val daily = Quest(title = "d", kind = QuestKind.DAILY)
        assertEquals(Availability.AVAILABLE, Schedule.availability(daily, CompletionStats(), today))
        assertEquals(Availability.DONE_FOR_NOW, Schedule.availability(daily, CompletionStats(total = 1, today = 1), today))
        val once = Quest(title = "o", kind = QuestKind.ONE_TIME)
        assertEquals(Availability.COMPLETED, Schedule.availability(once, CompletionStats(total = 1), today))
        val weekly = Quest(title = "w", kind = QuestKind.WEEKLY, frequency = Frequency.timesPerWeek(2))
        assertEquals(Availability.AVAILABLE, Schedule.availability(weekly, CompletionStats(total = 1, thisWeek = 1), today))
        assertEquals(Availability.DONE_FOR_NOW, Schedule.availability(weekly, CompletionStats(total = 2, thisWeek = 2), today))
        val weekdays = Quest(title = "h", kind = QuestKind.HABIT, frequency = Frequency.weekdays(DayOfWeek.MONDAY, DayOfWeek.WEDNESDAY))
        assertEquals(Availability.RESTING, Schedule.availability(weekdays, CompletionStats(), today))
        val everyThird = Quest(title = "e", kind = QuestKind.HABIT, frequency = Frequency.everyNDays(3))
        assertEquals(Availability.RESTING, Schedule.availability(everyThird, CompletionStats(total = 1, lastEpochDay = d - 1), today))
        assertEquals(Availability.AVAILABLE, Schedule.availability(everyThird, CompletionStats(total = 1, lastEpochDay = d - 3), today))
        assertEquals(3, Schedule.weeklyTarget(Frequency.timesPerWeek(3)))
        assertEquals(2, Schedule.weeklyTarget(weekdays.frequency))
    }

    @Test
    fun duplicateGuard() {
        val habit = Quest(title = "h", kind = QuestKind.HABIT)
        val now = d * 86_400_000 + 3_600_000
        assertEquals(DuplicateGuard.Verdict.OK, DuplicateGuard.check(habit, CompletionStats(), now))
        assertEquals(
            DuplicateGuard.Verdict.JUST_LOGGED,
            DuplicateGuard.check(habit, CompletionStats(1, d, now - 30_000, 1, 1), now),
        )
        assertEquals(
            DuplicateGuard.Verdict.ALREADY_TODAY,
            DuplicateGuard.check(habit, CompletionStats(1, d, now - 3_000_000, 1, 1), now),
        )
        val once = Quest(title = "o", kind = QuestKind.ONE_TIME)
        assertEquals(DuplicateGuard.Verdict.BLOCKED, DuplicateGuard.check(once, CompletionStats(total = 1), now))
        val side = Quest(title = "s", kind = QuestKind.SIDE)
        assertEquals(DuplicateGuard.Verdict.OK, DuplicateGuard.check(side, CompletionStats(1, d, now - 3_000_000, 1, 1), now))
    }

    @Test
    fun comebackNeedsAWeekAndNoHistoryIsNotAComeback() {
        assertTrue(Comeback.isComeback(d - 7, d))
        assertFalse(Comeback.isComeback(d - 6, d))
        assertFalse(Comeback.isComeback(null, d))
    }

    @Test
    fun habitChainsFollowAnchorsAndSurviveCycles() {
        val a = Quest(id = 1, title = "move", kind = QuestKind.HABIT, triggerText = "After breakfast")
        val b = Quest(id = 2, title = "read", kind = QuestKind.HABIT, anchorQuestId = 1)
        val c = Quest(id = 3, title = "journal", kind = QuestKind.HABIT, anchorQuestId = 2)
        val lone = Quest(id = 4, title = "organ", kind = QuestKind.HABIT)
        val chains = HabitChains.build(listOf(c, lone, b, a))
        assertEquals(listOf(1L, 2L, 3L), chains.first { it.habits.first().id == 1L }.habits.map { it.id })
        assertEquals("After breakfast", chains.first { it.habits.first().id == 1L }.trigger)
        assertEquals(2, chains.size)
        assertTrue(HabitChains.createsCycle(listOf(a, b, c), habitId = 1, anchorId = 3))
        assertFalse(HabitChains.createsCycle(listOf(a, b, c), habitId = 4, anchorId = 3))
        val x = Quest(id = 10, title = "x", kind = QuestKind.HABIT, anchorQuestId = 11)
        val y = Quest(id = 11, title = "y", kind = QuestKind.HABIT, anchorQuestId = 10)
        assertEquals(2, HabitChains.build(listOf(x, y)).sumOf { it.habits.size })
    }

    @Test
    fun projectProgressIsNonLinearWithPriorities() {
        val p = Project(id = 1, title = "Novel", targetAmount = 1000.0)
        val logs = listOf(log(5, d, projectId = 1, amount = 300.0), log(6, d, projectId = 1, amount = 150.0))
        val byAmount = ProjectLogic.progress(p, emptyList(), emptyList(), emptyMap(), logs)
        assertEquals(45, byAmount.percent)
        assertEquals(ProjectProgress.Basis.AMOUNT, byAmount.basis)
        val tasks = listOf(Quest(id = 7, title = "a", kind = QuestKind.ONE_TIME, projectId = 2), Quest(id = 8, title = "b", kind = QuestKind.ONE_TIME, projectId = 2))
        val p2 = Project(id = 2, title = "App")
        val bySubtasks = ProjectLogic.progress(p2, tasks, emptyList(), mapOf(8L to CompletionStats(total = 1)), emptyList())
        assertEquals(50, bySubtasks.percent) // second task first: order does not matter
        val ms = listOf(ProjectMilestone(projectId = 3, title = "m1", done = true), ProjectMilestone(projectId = 3, title = "m2"))
        assertEquals(50, ProjectLogic.progress(Project(id = 3, title = "c"), emptyList(), ms, emptyMap(), emptyList()).percent)
        assertEquals(30, ProjectLogic.progress(Project(id = 4, title = "m", manualPercent = 30), emptyList(), emptyList(), emptyMap(), emptyList()).percent)
    }
}
