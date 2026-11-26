package hu.voxbenedicta.lifequest.domain

import hu.voxbenedicta.lifequest.domain.achievement.Achievement
import hu.voxbenedicta.lifequest.domain.achievement.AchievementEvaluator
import hu.voxbenedicta.lifequest.domain.achievement.LifeProgress
import hu.voxbenedicta.lifequest.domain.achievement.customKey
import hu.voxbenedicta.lifequest.domain.habit.CompletionStats
import hu.voxbenedicta.lifequest.domain.model.ActivityLog
import hu.voxbenedicta.lifequest.domain.model.BranchTemplate
import hu.voxbenedicta.lifequest.domain.model.CustomAchievement
import hu.voxbenedicta.lifequest.domain.model.CustomMetric
import hu.voxbenedicta.lifequest.domain.model.DailyState
import hu.voxbenedicta.lifequest.domain.model.LogSource
import hu.voxbenedicta.lifequest.domain.model.Project
import hu.voxbenedicta.lifequest.domain.model.ProjectStatus
import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.domain.model.QuestKind
import hu.voxbenedicta.lifequest.domain.model.SkillBranch
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.domain.model.TimeOfDay
import hu.voxbenedicta.lifequest.domain.recommend.Reason
import hu.voxbenedicta.lifequest.domain.recommend.RecommendContext
import hu.voxbenedicta.lifequest.domain.recommend.Recommender
import hu.voxbenedicta.lifequest.domain.stats.LifeStats
import hu.voxbenedicta.lifequest.domain.stats.Period
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class AchievementRecommendStatsTest {
    private val today = LocalDate.of(2026, 11, 26)
    private val d = today.toEpochDay()

    private fun log(q: Long?, day: Long, xp: Int, branch: Long? = null, source: LogSource = LogSource.QUEST, project: Long? = null, minutes: Long = 0) =
        ActivityLog(timestamp = day * 86_400_000, epochDay = day, source = source, title = "t", questId = q, branchId = branch, projectId = project, xp = xp, durationSeconds = minutes * 60)

    @Test
    fun progressRoutesEveryXpToAllScopes() {
        val habit = Quest(id = 1, title = "h", kind = QuestKind.HABIT)
        val logs = listOf(
            log(1, d, 15, branch = 10).copy(subskillId = 100),
            log(1, d - 1, 5, branch = 10),
            log(2, d, 30, branch = 20, project = 7),
            log(null, d, 100, branch = 20, source = LogSource.PROJECT_MILESTONE, project = 7),
        )
        val p = LifeProgress.compute(logs, listOf(habit), emptyList())
        assertEquals(150L, p.totalXp)
        assertEquals(20L, p.branchXp[10])
        assertEquals(130L, p.branchXp[20])
        assertEquals(15L, p.subskillXp[100])
        assertEquals(20L, p.questXp[1])
        assertEquals(130L, p.projectXp[7])
        assertEquals(3, p.completedQuests) // milestones are not "quests"
        assertEquals(2, p.maxHabitCompletions)
        assertEquals(2, p.activeDays)
        assertEquals(2, p.level.level)
    }

    @Test
    fun builtInAchievementsUnlockAtTheirThresholds() {
        val logs = (0 until 10).map { log(1, d - it, 15, branch = (it % 5).toLong()) }
        val p = LifeProgress.compute(logs, listOf(Quest(id = 1, title = "h", kind = QuestKind.HABIT)), emptyList())
        val s = AchievementEvaluator.satisfied(p, emptyList())
        assertTrue(Achievement.FIRST_STEP.storageKey in s)
        assertTrue(Achievement.ADVENTURER.storageKey in s)
        assertTrue(Achievement.HABIT_BUILDER.storageKey in s)
        assertTrue(Achievement.VERSATILE.storageKey in s)
        assertFalse(Achievement.EXPLORER.storageKey in s)
        assertFalse(Achievement.WORLD_BUILDER.storageKey in s)
        val withProject = LifeProgress.compute(logs, emptyList(), listOf(Project(id = 1, title = "p", status = ProjectStatus.COMPLETED)))
        assertTrue(Achievement.WORLD_BUILDER.storageKey in AchievementEvaluator.satisfied(withProject, emptyList()))
    }

    @Test
    fun restarterNeedsAProjectPauseOfTwoWeeks() {
        val logs = listOf(log(1, d - 30, 5, project = 9), log(1, d - 29, 5, project = 9), log(1, d - 10, 5, project = 9))
        val p = LifeProgress.compute(logs, emptyList(), emptyList())
        assertEquals(1, p.projectComebacks)
        assertTrue(Achievement.RESTARTER.storageKey in AchievementEvaluator.satisfied(p, emptyList()))
    }

    @Test
    fun customAchievements() {
        val logs = (0 until 3).map { log(42, d - it, 20, branch = 5) }
        val p = LifeProgress.compute(logs, emptyList(), emptyList())
        val customs = listOf(
            CustomAchievement(id = 1, title = "Three walks", metric = CustomMetric.QUEST_COMPLETIONS, target = 3, refId = 42),
            CustomAchievement(id = 2, title = "Big", metric = CustomMetric.TOTAL_XP, target = 1000),
            CustomAchievement(id = 3, title = "Manual", metric = CustomMetric.MANUAL, target = 1, manualDoneAt = 123),
            CustomAchievement(id = 4, title = "Area", metric = CustomMetric.BRANCH_XP, target = 60, refId = 5),
        )
        val s = AchievementEvaluator.satisfied(p, customs)
        assertTrue(customKey(1) in s)
        assertFalse(customKey(2) in s)
        assertTrue(customKey(3) in s)
        assertTrue(customKey(4) in s)
        val statuses = AchievementEvaluator.statuses(p, customs, s)
        assertEquals(0.06f, statuses.first { it.key == customKey(2) }.fraction, 0.001f)
    }

    private val branches = listOf(
        SkillBranch(id = 1, name = "Phys", iconKey = "x", hue = 0f, template = BranchTemplate.PHYSICAL),
        SkillBranch(id = 2, name = "Crea", iconKey = "x", hue = 0f, template = BranchTemplate.CREATIVITY),
        SkillBranch(id = 3, name = "Rest", iconKey = "x", hue = 0f, template = BranchTemplate.REGENERATION),
    )
    private val quests = listOf(
        Quest(id = 1, title = "Workout", branchId = 1, estimatedMinutes = 30, kind = QuestKind.REPEATING),
        Quest(id = 2, title = "Write", branchId = 2, estimatedMinutes = 20, kind = QuestKind.REPEATING),
        Quest(id = 3, title = "Nap", branchId = 3, estimatedMinutes = 15, kind = QuestKind.REPEATING),
        Quest(id = 4, title = "Done once", branchId = 1, kind = QuestKind.ONE_TIME),
    )

    private fun ctx(state: DailyState?, minutes: Int?, completions: Map<Long, CompletionStats> = emptyMap()) = RecommendContext(
        today, TimeOfDay.AFTERNOON, state, minutes, quests, completions, branches, emptyList(), mapOf(1L to d, 2L to d - 10),
    )

    @Test
    fun recommenderRespectsTimeEnergyAndMood() {
        val tenMinutes = Recommender.recommend(ctx(DailyState.NORMAL, 10, mapOf(4L to CompletionStats(total = 1))))
        assertTrue(tenMinutes.isNotEmpty())
        assertTrue(tenMinutes.all { (it.minutes ?: 0) <= 10 })
        assertTrue(tenMinutes.none { it.quest.id == 4L }) // completed one-time quest is never suggested
        assertEquals(Tier.MINI, tenMinutes.first { it.quest.id == 1L }.tier) // 30 min workout shrinks to mini (10)

        val creative = Recommender.recommend(ctx(DailyState.CREATIVE, null))
        assertEquals(2L, creative.first().quest.id)
        assertTrue(Reason.CREATIVE in creative.first().reasons)

        val rest = Recommender.recommend(ctx(DailyState.REST, 60))
        assertEquals(3L, rest.first().quest.id)
        assertTrue(rest.all { it.tier == Tier.MINI })

        val high = Recommender.recommend(ctx(DailyState.HIGH, 120))
        assertTrue(high.all { it.tier == Tier.EXTENDED })
        // Variety: three different life areas first
        assertEquals(3, high.map { it.quest.branchId }.distinct().size)
    }

    @Test
    fun recommenderIsDeterministic() {
        assertEquals(Recommender.recommend(ctx(null, 30)), Recommender.recommend(ctx(null, 30)))
        assertEquals(TimeOfDay.MORNING, Recommender.timeOfDay(8))
        assertEquals(TimeOfDay.EVENING, Recommender.timeOfDay(22))
    }

    @Test
    fun statsBucketsHeatmapAndCumulative() {
        val logs = listOf(log(1, d, 10, minutes = 20), log(1, d - 1, 5), log(1, d - 8, 7), log(1, d - 400, 100))
        val weeks = LifeStats.buckets(logs, Period.WEEK, today, 2)
        assertEquals(15, weeks[1].xp)
        assertEquals(7, weeks[0].xp)
        assertEquals(20L, weeks[1].minutes)
        val years = LifeStats.buckets(logs, Period.YEAR, today, 2)
        assertEquals(122, years.sumOf { it.xp })
        val heat = LifeStats.heatmap(logs, today, 4)
        assertEquals(today.toEpochDay(), heat.last().epochDay)
        assertEquals(0, heat.first().xp) // empty days are simply zero
        assertEquals(22 + 3, heat.size) // 3 full weeks + Mon..Thu
        val cum = LifeStats.cumulative(logs, d - 1, d)
        assertEquals(listOf(d - 1 to 112L, d to 122L), cum)
        assertEquals(mapOf<Long?, Long>(null to 122L), LifeStats.xpByBranch(logs))
    }
}
