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
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.domain.engage.ExperienceKind
import hu.voxbenedicta.lifequest.domain.engage.LifeExperience
import hu.voxbenedicta.lifequest.domain.engage.SessionOrigin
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
    /** Focus sessions of 20+ minutes. */
    val deepFocusSessions: Int = 0,
    /** A single activity of 45+ minutes. */
    val immersionSessions: Int = 0,
    /** Activities started from Discovery or "Surprise me". */
    val discoverySessions: Int = 0,
    /** Most life areas touched within any 7-day window. */
    val varietyWeek: Int = 0,
    /** Coming back after a 14+ day pause. */
    val returns: Int = 0,
    /** Quests done again after resting for 30+ days. */
    val rediscoveredQuests: Int = 0,
    /** Mini-version completions. */
    val miniCompletions: Int = 0,
    /** Days on which a habit and the habit it is stacked on were both done. */
    val chainDays: Int = 0,
    /** Documented shared moments (together, mentor, community). */
    val connections: Int = 0,
    /** Documented life celebrations. */
    val celebrations: Int = 0,
    /** All documented experiences. */
    val experiences: Int = 0,
) {
    fun branchLevel(branchId: Long): LevelInfo = LevelCurve.BRANCH.levelFor(branchXp[branchId] ?: 0)
    fun subskillLevel(subskillId: Long): LevelInfo = LevelCurve.SUBSKILL.levelFor(subskillXp[subskillId] ?: 0)
    fun balancedBranches(minLevel: Int = 3): Int = branchXp.keys.count { branchLevel(it).level >= minLevel }

    companion object {
        val EMPTY = compute(emptyList(), emptyList(), emptyList())

        const val DEEP_FOCUS_SECONDS = 20 * 60L
        const val IMMERSION_SECONDS = 45 * 60L
        const val RETURN_DAYS = 14
        const val REDISCOVER_DAYS = 30

        fun compute(logs: List<ActivityLog>, quests: List<Quest>, projects: List<Project>, experiences: List<LifeExperience> = emptyList()): LifeProgress {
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
            var deep = 0
            var immersion = 0
            var discovery = 0
            var mini = 0
            val branchesByDay = HashMap<Long, MutableSet<Long>>()
            val questDays = HashMap<Long, MutableSet<Long>>()
            val questsByDay = HashMap<Long, MutableSet<Long>>()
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
                if (l.source == LogSource.FOCUS && l.durationSeconds >= DEEP_FOCUS_SECONDS) deep++
                if (l.durationSeconds >= IMMERSION_SECONDS) immersion++
                if (l.origin == SessionOrigin.DISCOVERY || l.origin == SessionOrigin.SURPRISE) discovery++
                if (l.tier == Tier.MINI) mini++
                l.branchId?.let { b -> branchesByDay.getOrPut(l.epochDay) { HashSet() } += b }
                l.questId?.let { q ->
                    questDays.getOrPut(q) { HashSet() } += l.epochDay
                    questsByDay.getOrPut(l.epochDay) { HashSet() } += q
                }
            }
            // Variety: distinct life areas in any 7-day window.
            var variety = 0
            for (d in branchesByDay.keys) {
                val set = HashSet<Long>()
                for (k in 0L..6L) branchesByDay[d - k]?.let { set += it }
                if (set.size > variety) variety = set.size
            }
            val sortedDays = days.sorted()
            var returns = 0
            for (i in 1 until sortedDays.size) if (sortedDays[i] - sortedDays[i - 1] >= RETURN_DAYS) returns++
            var rediscovered = 0
            for ((_, set) in questDays) {
                val sorted = set.sorted()
                if ((1 until sorted.size).any { sorted[it] - sorted[it - 1] >= REDISCOVER_DAYS }) rediscovered++
            }
            val stacked = quests.filter { it.isHabit && it.anchorQuestId != null && it.anchorQuestId in habitIds }
            val chainDays = if (stacked.isEmpty()) 0 else questsByDay.values.count { set -> stacked.any { it.id in set && it.anchorQuestId in set } }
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
                deepFocusSessions = deep,
                immersionSessions = immersion,
                discoverySessions = discovery,
                varietyWeek = variety,
                returns = returns,
                rediscoveredQuests = rediscovered,
                miniCompletions = mini,
                chainDays = chainDays,
                connections = experiences.count { it.kind == ExperienceKind.TOGETHER || it.kind == ExperienceKind.MENTOR || it.kind == ExperienceKind.COMMUNITY },
                celebrations = experiences.count { it.kind == ExperienceKind.CELEBRATION },
                experiences = experiences.size,
            )
        }
    }
}

enum class AchievementMetric {
    COMPLETED_QUESTS, HABIT_COMPLETIONS, ACTIVE_BRANCHES, COMPLETED_PROJECTS, PROJECT_COMEBACKS,
    BALANCED_BRANCHES, GLOBAL_LEVEL, FOCUS_SESSIONS,
    DEEP_FOCUS_SESSIONS, IMMERSION_SESSIONS, DISCOVERY_SESSIONS, VARIETY_WEEK, RETURNS, REDISCOVERED_QUESTS,
    MINI_COMPLETIONS, CHAIN_DAYS, CONNECTIONS, CELEBRATIONS, EXPERIENCES,
}

enum class AchievementCategory { HABITS, WORLD, FOCUS, RETURN, CONNECTION, JOURNEY }

/**
 * Achievement Engine 2.0. Every achievement rewards real, documented activity — none depends
 * on streaks, daily goals, app opens, screen time or luck. Hidden ones are revealed only when
 * unlocked, as a pleasant surprise during natural, varied living.
 *
 * Storage keys of the 1.0 achievements never change, so unlocked trophies carry over.
 */
enum class Achievement(
    val key: String,
    val metric: AchievementMetric,
    val target: Int,
    val rarity: Rarity,
    val category: AchievementCategory,
    val hidden: Boolean = false,
) {
    // The journey
    FIRST_STEP("first_step", AchievementMetric.COMPLETED_QUESTS, 1, Rarity.COMMON, AchievementCategory.JOURNEY),
    ADVENTURER("adventurer", AchievementMetric.COMPLETED_QUESTS, 10, Rarity.COMMON, AchievementCategory.JOURNEY),
    EXPLORER("explorer", AchievementMetric.COMPLETED_QUESTS, 50, Rarity.RARE, AchievementCategory.JOURNEY),
    SEASONED("seasoned", AchievementMetric.COMPLETED_QUESTS, 100, Rarity.RARE, AchievementCategory.JOURNEY),
    PERSISTENT_CREATOR("persistent_creator", AchievementMetric.COMPLETED_QUESTS, 500, Rarity.EPIC, AchievementCategory.JOURNEY),
    LEGENDARY_TRAVELER("legendary_traveler", AchievementMetric.COMPLETED_QUESTS, 1000, Rarity.LEGENDARY, AchievementCategory.JOURNEY),

    // Habits
    HABIT_BUILDER("habit_builder", AchievementMetric.HABIT_COMPLETIONS, 10, Rarity.RARE, AchievementCategory.HABITS),
    HABIT_MASTER("habit_master", AchievementMetric.HABIT_COMPLETIONS, 100, Rarity.EPIC, AchievementCategory.HABITS),
    HABIT_LEGEND("habit_legend", AchievementMetric.HABIT_COMPLETIONS, 1000, Rarity.MYTHIC, AchievementCategory.HABITS),
    MINI_POWER("mini_power", AchievementMetric.MINI_COMPLETIONS, 25, Rarity.RARE, AchievementCategory.HABITS),
    CHAIN_LINK("chain_link", AchievementMetric.CHAIN_DAYS, 1, Rarity.RARE, AchievementCategory.HABITS, hidden = true),

    // The world
    VERSATILE("versatile", AchievementMetric.ACTIVE_BRANCHES, 5, Rarity.RARE, AchievementCategory.WORLD),
    CARTOGRAPHER("cartographer", AchievementMetric.ACTIVE_BRANCHES, 8, Rarity.EPIC, AchievementCategory.WORLD),
    VARIETY_MASTER("variety_master", AchievementMetric.VARIETY_WEEK, 5, Rarity.EPIC, AchievementCategory.WORLD),
    BALANCE("balance", AchievementMetric.BALANCED_BRANCHES, 4, Rarity.EPIC, AchievementCategory.WORLD),
    WORLD_BUILDER("world_builder", AchievementMetric.COMPLETED_PROJECTS, 1, Rarity.LEGENDARY, AchievementCategory.WORLD),
    ARCHITECT("architect", AchievementMetric.COMPLETED_PROJECTS, 3, Rarity.LEGENDARY, AchievementCategory.WORLD),

    // Focus and curiosity
    FIRST_FOCUS("first_focus", AchievementMetric.FOCUS_SESSIONS, 1, Rarity.COMMON, AchievementCategory.FOCUS),
    DEEP_FOCUS("deep_focus", AchievementMetric.DEEP_FOCUS_SESSIONS, 1, Rarity.COMMON, AchievementCategory.FOCUS),
    IMMERSION("immersion", AchievementMetric.IMMERSION_SESSIONS, 1, Rarity.RARE, AchievementCategory.FOCUS, hidden = true),
    CURIOUS_EXPLORER("curious_explorer", AchievementMetric.DISCOVERY_SESSIONS, 5, Rarity.RARE, AchievementCategory.FOCUS),

    // Returning
    RESTARTER("restarter", AchievementMetric.PROJECT_COMEBACKS, 1, Rarity.RARE, AchievementCategory.RETURN),
    NEW_CHAPTER("new_chapter", AchievementMetric.RETURNS, 1, Rarity.COMMON, AchievementCategory.RETURN, hidden = true),
    REDISCOVERY("rediscovery", AchievementMetric.REDISCOVERED_QUESTS, 1, Rarity.RARE, AchievementCategory.RETURN, hidden = true),
    RENEWED("renewed", AchievementMetric.REDISCOVERED_QUESTS, 3, Rarity.EPIC, AchievementCategory.RETURN),

    // Connection
    CONNECTION("connection", AchievementMetric.CONNECTIONS, 1, Rarity.COMMON, AchievementCategory.CONNECTION, hidden = true),
    COMMUNITY_SPIRIT("community_spirit", AchievementMetric.EXPERIENCES, 5, Rarity.RARE, AchievementCategory.CONNECTION),
    LIFE_MILESTONE("life_milestone", AchievementMetric.CELEBRATIONS, 1, Rarity.EPIC, AchievementCategory.CONNECTION),

    // Levels
    LEVEL_10("level_10", AchievementMetric.GLOBAL_LEVEL, 10, Rarity.RARE, AchievementCategory.JOURNEY),
    LEVEL_25("level_25", AchievementMetric.GLOBAL_LEVEL, 25, Rarity.EPIC, AchievementCategory.JOURNEY),
    LEVEL_50("level_50", AchievementMetric.GLOBAL_LEVEL, 50, Rarity.LEGENDARY, AchievementCategory.JOURNEY),
    LEVEL_100("level_100", AchievementMetric.GLOBAL_LEVEL, 100, Rarity.MYTHIC, AchievementCategory.JOURNEY);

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
        AchievementMetric.DEEP_FOCUS_SESSIONS -> p.deepFocusSessions
        AchievementMetric.IMMERSION_SESSIONS -> p.immersionSessions
        AchievementMetric.DISCOVERY_SESSIONS -> p.discoverySessions
        AchievementMetric.VARIETY_WEEK -> p.varietyWeek
        AchievementMetric.RETURNS -> p.returns
        AchievementMetric.REDISCOVERED_QUESTS -> p.rediscoveredQuests
        AchievementMetric.MINI_COMPLETIONS -> p.miniCompletions
        AchievementMetric.CHAIN_DAYS -> p.chainDays
        AchievementMetric.CONNECTIONS -> p.connections
        AchievementMetric.CELEBRATIONS -> p.celebrations
        AchievementMetric.EXPERIENCES -> p.experiences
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
