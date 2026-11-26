package hu.voxbenedicta.lifequest.domain.achievement

import hu.voxbenedicta.lifequest.domain.habit.Comeback
import hu.voxbenedicta.lifequest.domain.model.ActivityLog
import hu.voxbenedicta.lifequest.domain.model.CustomAchievement
import hu.voxbenedicta.lifequest.domain.model.CustomMetric
import hu.voxbenedicta.lifequest.domain.model.LogSource
import hu.voxbenedicta.lifequest.domain.model.Project
import hu.voxbenedicta.lifequest.domain.model.ProjectStatus
import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.domain.model.Rarity
import hu.voxbenedicta.lifequest.domain.xp.LevelCurve
import hu.voxbenedicta.lifequest.domain.xp.LevelInfo

/**
 * Everything derived from the activity log in one pass: XP per scope, levels and the
 * counters that achievements look at. Every XP point counts towards the character, its
 * life area (and sub-skill) and the quest / habit / project it came from.
 */
data class LifeProgress(
    val totalXp: Long,
    val level: LevelInfo,
    val branchXp: Map<Long, Long>,
    val subskillXp: Map<Long, Long>,
    val questXp: Map<Long, Long>,
    val projectXp: Map<Long, Long>,
    val questCompletions: Map<Long, Int>,
    val completedQuests: Int,
    val activeDays: Int,
    val activeBranches: Int,
    val completedProjects: Int,
    val projectComebacks: Int,
    val focusSessions: Int,
    val totalMinutes: Long,
    val maxHabitCompletions: Int,
) {
    fun branchLevel(branchId: Long): LevelInfo = LevelCurve.BRANCH.levelFor(branchXp[branchId] ?: 0)
    fun subskillLevel(subskillId: Long): LevelInfo = LevelCurve.SUBSKILL.levelFor(subskillXp[subskillId] ?: 0)
    fun balancedBranches(minLevel: Int = 3): Int = branchXp.keys.count { branchLevel(it).level >= minLevel }

    companion object {
        val EMPTY = compute(emptyList(), emptyList(), emptyList())

        fun compute(logs: List<ActivityLog>, quests: List<Quest>, projects: List<Project>): LifeProgress {
            val habitIds = quests.filter { it.isHabit }.map { it.id }.toSet()
            val branch = HashMap<Long, Long>()
            val sub = HashMap<Long, Long>()
            val quest = HashMap<Long, Long>()
            val project = HashMap<Long, Long>()
            val completions = HashMap<Long, Int>()
            val days = HashSet<Long>()
            var total = 0L
            var completed = 0
            var focus = 0
            var seconds = 0L
            val projectDays = HashMap<Long, MutableList<Long>>()
            for (l in logs) {
                total += l.xp
                days += l.epochDay
                seconds += l.durationSeconds
                l.branchId?.let { branch[it] = (branch[it] ?: 0) + l.xp }
                l.subskillId?.let { sub[it] = (sub[it] ?: 0) + l.xp }
                l.questId?.let {
                    quest[it] = (quest[it] ?: 0) + l.xp
                    completions[it] = (completions[it] ?: 0) + 1
                }
                l.projectId?.let {
                    project[it] = (project[it] ?: 0) + l.xp
                    projectDays.getOrPut(it) { ArrayList() } += l.epochDay
                }
                if (l.source == LogSource.QUEST || l.source == LogSource.FOCUS || l.source == LogSource.QUICK) completed++
                if (l.source == LogSource.FOCUS) focus++
            }
            var comebacks = 0
            for ((_, list) in projectDays) {
                val sorted = list.distinct().sorted()
                for (i in 1 until sorted.size) if (sorted[i] - sorted[i - 1] >= Comeback.PROJECT_DAYS) comebacks++
            }
            return LifeProgress(
                totalXp = total,
                level = LevelCurve.GLOBAL.levelFor(total),
                branchXp = branch,
                subskillXp = sub,
                questXp = quest,
                projectXp = project,
                questCompletions = completions,
                completedQuests = completed,
                activeDays = days.size,
                activeBranches = branch.count { it.value > 0 },
                completedProjects = projects.count { it.status == ProjectStatus.COMPLETED },
                projectComebacks = comebacks,
                focusSessions = focus,
                totalMinutes = seconds / 60,
                maxHabitCompletions = completions.filterKeys { it in habitIds }.values.maxOrNull() ?: 0,
            )
        }
    }
}

enum class AchievementMetric {
    COMPLETED_QUESTS, HABIT_COMPLETIONS, ACTIVE_BRANCHES, COMPLETED_PROJECTS, PROJECT_COMEBACKS,
    BALANCED_BRANCHES, GLOBAL_LEVEL, FOCUS_SESSIONS,
}

/** Built-in achievements. Targets reward documented variety and persistence, never excess. */
enum class Achievement(val key: String, val metric: AchievementMetric, val target: Int, val rarity: Rarity) {
    FIRST_STEP("first_step", AchievementMetric.COMPLETED_QUESTS, 1, Rarity.COMMON),
    ADVENTURER("adventurer", AchievementMetric.COMPLETED_QUESTS, 10, Rarity.COMMON),
    EXPLORER("explorer", AchievementMetric.COMPLETED_QUESTS, 50, Rarity.RARE),
    SEASONED("seasoned", AchievementMetric.COMPLETED_QUESTS, 100, Rarity.RARE),
    PERSISTENT_CREATOR("persistent_creator", AchievementMetric.COMPLETED_QUESTS, 500, Rarity.EPIC),
    LEGENDARY_TRAVELER("legendary_traveler", AchievementMetric.COMPLETED_QUESTS, 1000, Rarity.LEGENDARY),
    HABIT_BUILDER("habit_builder", AchievementMetric.HABIT_COMPLETIONS, 10, Rarity.RARE),
    HABIT_MASTER("habit_master", AchievementMetric.HABIT_COMPLETIONS, 100, Rarity.EPIC),
    HABIT_LEGEND("habit_legend", AchievementMetric.HABIT_COMPLETIONS, 1000, Rarity.MYTHIC),
    VERSATILE("versatile", AchievementMetric.ACTIVE_BRANCHES, 5, Rarity.RARE),
    WORLD_BUILDER("world_builder", AchievementMetric.COMPLETED_PROJECTS, 1, Rarity.LEGENDARY),
    RESTARTER("restarter", AchievementMetric.PROJECT_COMEBACKS, 1, Rarity.RARE),
    BALANCE("balance", AchievementMetric.BALANCED_BRANCHES, 4, Rarity.EPIC),
    FIRST_FOCUS("first_focus", AchievementMetric.FOCUS_SESSIONS, 1, Rarity.COMMON),
    LEVEL_10("level_10", AchievementMetric.GLOBAL_LEVEL, 10, Rarity.RARE),
    LEVEL_25("level_25", AchievementMetric.GLOBAL_LEVEL, 25, Rarity.EPIC),
    LEVEL_50("level_50", AchievementMetric.GLOBAL_LEVEL, 50, Rarity.LEGENDARY),
    LEVEL_100("level_100", AchievementMetric.GLOBAL_LEVEL, 100, Rarity.MYTHIC);

    val storageKey: String get() = "ach:$key"

    companion object {
        fun fromStorageKey(k: String): Achievement? = entries.firstOrNull { it.storageKey == k }
    }
}

fun customKey(id: Long) = "custom:$id"

data class AchievementStatus(
    val key: String,
    val current: Int,
    val target: Int,
    val rarity: Rarity,
    val unlocked: Boolean,
    val builtIn: Achievement? = null,
    val custom: CustomAchievement? = null,
) {
    val fraction: Float get() = if (target <= 0) 1f else (current.toFloat() / target).coerceIn(0f, 1f)
}

object AchievementEvaluator {
    fun value(p: LifeProgress, metric: AchievementMetric): Int = when (metric) {
        AchievementMetric.COMPLETED_QUESTS -> p.completedQuests
        AchievementMetric.HABIT_COMPLETIONS -> p.maxHabitCompletions
        AchievementMetric.ACTIVE_BRANCHES -> p.activeBranches
        AchievementMetric.COMPLETED_PROJECTS -> p.completedProjects
        AchievementMetric.PROJECT_COMEBACKS -> p.projectComebacks
        AchievementMetric.BALANCED_BRANCHES -> p.balancedBranches()
        AchievementMetric.GLOBAL_LEVEL -> p.level.level
        AchievementMetric.FOCUS_SESSIONS -> p.focusSessions
    }

    fun value(p: LifeProgress, c: CustomAchievement): Int = when (c.metric) {
        CustomMetric.TOTAL_QUESTS -> p.completedQuests
        CustomMetric.QUEST_COMPLETIONS -> c.refId?.let { p.questCompletions[it] } ?: 0
        CustomMetric.BRANCH_LEVEL -> c.refId?.let { p.branchLevel(it).level } ?: 0
        CustomMetric.BRANCH_XP -> c.refId?.let { (p.branchXp[it] ?: 0).toInt() } ?: 0
        CustomMetric.TOTAL_XP -> p.totalXp.toInt()
        CustomMetric.ACTIVE_DAYS -> p.activeDays
        CustomMetric.MANUAL -> if (c.manualDoneAt != null) 1 else 0
    }

    /** Storage keys of every achievement whose condition holds now. */
    fun satisfied(p: LifeProgress, custom: List<CustomAchievement>): Set<String> {
        val out = HashSet<String>()
        for (a in Achievement.entries) if (value(p, a.metric) >= a.target) out += a.storageKey
        for (c in custom) {
            val target = if (c.metric == CustomMetric.MANUAL) 1 else c.target
            if (value(p, c) >= target) out += customKey(c.id)
        }
        return out
    }

    fun statuses(p: LifeProgress, custom: List<CustomAchievement>, unlocked: Set<String>): List<AchievementStatus> =
        Achievement.entries.map { a ->
            AchievementStatus(a.storageKey, value(p, a.metric), a.target, a.rarity, a.storageKey in unlocked, builtIn = a)
        } + custom.map { c ->
            val target = if (c.metric == CustomMetric.MANUAL) 1 else c.target
            AchievementStatus(customKey(c.id), value(p, c), target, c.rarity, customKey(c.id) in unlocked, custom = c)
        }
}
