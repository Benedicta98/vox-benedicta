package hu.voxbenedicta.lifequest.domain.engage

import hu.voxbenedicta.lifequest.domain.achievement.Achievement
import hu.voxbenedicta.lifequest.domain.achievement.AchievementEvaluator
import hu.voxbenedicta.lifequest.domain.achievement.AchievementStatus
import hu.voxbenedicta.lifequest.domain.achievement.LifeProgress
import hu.voxbenedicta.lifequest.domain.habit.HabitMilestones
import hu.voxbenedicta.lifequest.domain.model.ActivityLog
import hu.voxbenedicta.lifequest.domain.model.LogSource
import hu.voxbenedicta.lifequest.domain.model.Project
import hu.voxbenedicta.lifequest.domain.model.ProjectStatus
import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.domain.model.Rarity
import hu.voxbenedicta.lifequest.domain.model.SkillBranch
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.domain.xp.LevelCurve
import hu.voxbenedicta.lifequest.domain.xp.LevelInfo
import hu.voxbenedicta.lifequest.domain.xp.Rank
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.TemporalAdjusters

// ───────────────────────────── Session reward ─────────────────────────────

/** One activity documented during a session. */
data class SessionItem(
    val logId: Long,
    val questId: Long?,
    val title: String,
    val tier: Tier?,
    val amount: Double?,
    val seconds: Long,
    val xp: Int,
    /** Completions of this quest after the session (habits: shown with milestones). */
    val completionsAfter: Int,
)

data class BranchDelta(val branchId: Long, val xp: Long, val levelBefore: Int, val levelAfter: Int) {
    val leveledUp: Boolean get() = levelAfter > levelBefore
}

/** The end-of-session summary ("session reward"). Never judges a short session. */
data class LifeSessionReport(
    val origin: SessionOrigin,
    val totalSeconds: Long,
    val items: List<SessionItem>,
    val xp: Int,
    val levelBefore: LevelInfo,
    val levelAfter: LevelInfo,
    val branches: List<BranchDelta>,
    /** (questId, threshold) habit milestones reached in the session. */
    val habitMilestones: List<Pair<Long, Int>>,
    val achievements: List<String>,
    val saved: Boolean,
    /** Start of the focus session (links an optional reflection to it). */
    val startedAt: Long = 0,
) {
    val leveledUp: Boolean get() = levelAfter.level > levelBefore.level
    val hasProgress: Boolean get() = items.isNotEmpty()
}

object LifeSessionReporter {
    /**
     * Builds the report from the logs written in this session and the full log afterwards;
     * the "before" picture is the same history without the session's logs.
     */
    fun build(
        origin: SessionOrigin,
        totalSeconds: Long,
        sessionLogs: List<ActivityLog>,
        allLogs: List<ActivityLog>,
        quests: List<Quest>,
        projects: List<Project>,
        newAchievements: List<String>,
        saved: Boolean = sessionLogs.isNotEmpty(),
    ): LifeSessionReport {
        val ids = sessionLogs.map { it.id }.toSet()
        val before = LifeProgress.compute(allLogs.filter { it.id !in ids }, quests, projects)
        val after = LifeProgress.compute(allLogs, quests, projects)
        val habitIds = quests.filter { it.isHabit }.map { it.id }.toSet()
        val items = sessionLogs.map { l ->
            SessionItem(l.id, l.questId, l.title, l.tier, l.amount, l.durationSeconds, l.xp, l.questId?.let { after.questCompletions[it] } ?: 0)
        }
        val branchIds = sessionLogs.mapNotNull { it.branchId }.distinct()
        val branches = branchIds.map { b ->
            BranchDelta(b, (after.branchXp[b] ?: 0) - (before.branchXp[b] ?: 0), before.branchLevel(b).level, after.branchLevel(b).level)
        }.sortedByDescending { it.xp }
        val milestones = sessionLogs.mapNotNull { it.questId }.distinct().filter { it in habitIds }.flatMap { q ->
            HabitMilestones.crossed(before.questCompletions[q] ?: 0, after.questCompletions[q] ?: 0).map { q to it }
        }
        return LifeSessionReport(
            origin = origin,
            totalSeconds = totalSeconds,
            items = items,
            xp = sessionLogs.sumOf { it.xp },
            levelBefore = before.level,
            levelAfter = after.level,
            branches = branches,
            habitMilestones = milestones,
            achievements = newAchievements.distinct().sortedBy { k -> Achievement.fromStorageKey(k)?.ordinal ?: Int.MAX_VALUE },
            saved = saved,
        )
    }
}

// ───────────────────────────── Progress memory ─────────────────────────────

enum class LifeMemoryKind {
    /** "You started this habit on …: in the first week N times, now M." */
    HABIT_JOURNEY,
    /** "On this day you completed …" (one month / one year ago). */
    ON_THIS_DAY,
    /** "This is when you completed your first project." */
    FIRST_PROJECT,
    /** "This is how much your journey grew over the last month." */
    MONTH_GROWTH,
    /** A life area before and after the last month. */
    BRANCH_BEFORE_AFTER,
    /** A habit picked up again after a pause — and kept. */
    RETURNED_HABIT,
}

data class LifeMemory(
    val kind: LifeMemoryKind,
    val questId: Long? = null,
    val projectId: Long? = null,
    val branchId: Long? = null,
    /** The remembered day. */
    val epochDay: Long,
    val valueThen: Long,
    val valueNow: Long,
    val daysAgo: Int = 0,
) {
    val key: String get() = "${kind.name}:${questId ?: projectId ?: branchId ?: 0}:$epochDay"
}

/**
 * Looks back at the road already travelled, rebuilt from the activity log. Only what really
 * happened is shown — no invented praise.
 */
object LifeMemories {
    private const val MONTH = 30L

    fun memories(
        logs: List<ActivityLog>,
        quests: List<Quest>,
        projects: List<Project>,
        branches: List<SkillBranch>,
        todayEpochDay: Long,
        zone: ZoneId = ZoneId.systemDefault(),
    ): List<LifeMemory> {
        val out = ArrayList<LifeMemory>()
        val byQuest = logs.filter { it.questId != null }.groupBy { it.questId!! }
        val liveQuests = quests.filter { !it.archived }.associateBy { it.id }

        // Habit journeys: first week vs now.
        for ((qid, list) in byQuest) {
            val q = liveQuests[qid] ?: continue
            if (!q.isHabit) continue
            val first = list.minOf { it.epochDay }
            if (todayEpochDay - first < 14) continue
            val firstWeek = list.count { it.epochDay <= first + 6 }
            if (list.size > firstWeek) out += LifeMemory(LifeMemoryKind.HABIT_JOURNEY, questId = qid, epochDay = first, valueThen = firstWeek.toLong(), valueNow = list.size.toLong(), daysAgo = (todayEpochDay - first).toInt())
        }

        // Project anniversaries and the very first completed project.
        val done = projects.filter { it.status == ProjectStatus.COMPLETED && it.completedAt != null }
            .map { it to java.time.Instant.ofEpochMilli(it.completedAt!!).atZone(zone).toLocalDate().toEpochDay() }
        for ((p, day) in done) {
            val ago = todayEpochDay - day
            if (ago > 0 && (ago % 365 == 0L || ago == MONTH)) {
                out += LifeMemory(LifeMemoryKind.ON_THIS_DAY, projectId = p.id, epochDay = day, valueThen = 0, valueNow = 100, daysAgo = ago.toInt())
            }
        }
        done.minByOrNull { it.second }?.let { (p, day) ->
            if (todayEpochDay - day >= 7) out += LifeMemory(LifeMemoryKind.FIRST_PROJECT, projectId = p.id, epochDay = day, valueThen = 0, valueNow = 100, daysAgo = (todayEpochDay - day).toInt())
        }

        // Journey growth over the last month (XP is fixed when earned, so this is exact).
        val monthAgo = todayEpochDay - MONTH
        val xpThen = logs.filter { it.epochDay <= monthAgo }.sumOf { it.xp.toLong() }
        val xpNow = logs.sumOf { it.xp.toLong() }
        if (xpThen > 0 && xpNow > xpThen) out += LifeMemory(LifeMemoryKind.MONTH_GROWTH, epochDay = monthAgo, valueThen = xpThen, valueNow = xpNow, daysAgo = MONTH.toInt())

        // The life area that grew most during the last month: level then and now.
        val liveBranches = branches.filter { !it.archived }.map { it.id }.toSet()
        val grew = liveBranches.mapNotNull { b ->
            val then = logs.filter { it.branchId == b && it.epochDay <= monthAgo }.sumOf { it.xp.toLong() }
            val now = logs.filter { it.branchId == b }.sumOf { it.xp.toLong() }
            val lt = LevelCurve.BRANCH.levelFor(then).level
            val ln = LevelCurve.BRANCH.levelFor(now).level
            if (ln > lt && then > 0) Triple(b, lt, ln) else null
        }.maxByOrNull { it.third - it.second }
        if (grew != null) out += LifeMemory(LifeMemoryKind.BRANCH_BEFORE_AFTER, branchId = grew.first, epochDay = monthAgo, valueThen = grew.second.toLong(), valueNow = grew.third.toLong(), daysAgo = MONTH.toInt())

        // A habit picked up again after 14+ days and done at least 5 times since.
        var best: LifeMemory? = null
        for ((qid, list) in byQuest) {
            val q = liveQuests[qid] ?: continue
            if (!q.isHabit) continue
            val daysSorted = list.map { it.epochDay }.sorted()
            for (i in 1 until daysSorted.size) {
                val gap = daysSorted[i] - daysSorted[i - 1]
                if (gap < 14) continue
                val since = daysSorted.size - i
                if (since >= 5 && (best == null || daysSorted[i] > best.epochDay)) {
                    best = LifeMemory(LifeMemoryKind.RETURNED_HABIT, questId = qid, epochDay = daysSorted[i], valueThen = gap, valueNow = since.toLong(), daysAgo = (todayEpochDay - daysSorted[i]).toInt())
                }
            }
        }
        best?.let { out += it }
        // Keep it varied: at most two habit journeys (the biggest growth), other kinds first.
        val journeys = out.filter { it.kind == LifeMemoryKind.HABIT_JOURNEY }
            .sortedByDescending { it.valueNow.toDouble() / it.valueThen.coerceAtLeast(1) }.take(2)
        return out.filter { it.kind != LifeMemoryKind.HABIT_JOURNEY } + journeys
    }

    /** "Sometimes": a memory on roughly two of every three days, rotating through what exists. */
    fun pickForToday(memories: List<LifeMemory>, todayEpochDay: Long): LifeMemory? {
        if (memories.isEmpty() || Math.floorMod(todayEpochDay, 3L) == 2L) return null
        memories.firstOrNull { it.kind == LifeMemoryKind.ON_THIS_DAY }?.let { return it }
        return memories[Math.floorMod(todayEpochDay, memories.size.toLong()).toInt()]
    }
}

// ───────────────────────────── Collection ─────────────────────────────

/** A collectible quest card; its rarity grows only with real completions. */
data class QuestCard(val quest: Quest, val completions: Int, val rarity: Rarity)

data class BranchCollection(val branch: SkillBranch, val level: Int, val quests: Int, val completions: Int, val rarity: Rarity)

/** Gallery content derived from documented activity only — nothing random, nothing bought. */
object LifeCollections {
    val CARD_THRESHOLDS = listOf(1 to Rarity.COMMON, 10 to Rarity.RARE, 50 to Rarity.EPIC, 250 to Rarity.LEGENDARY, 1000 to Rarity.MYTHIC)

    fun cardRarity(completions: Int): Rarity? = CARD_THRESHOLDS.lastOrNull { completions >= it.first }?.second

    /**
     * The card of a quest rising from [before] to [after] completions: its old rarity (null when
     * it had no card) and the new one, or null when nothing changed. The very first common card
     * appears quietly in the collection; only a real rise is celebrated.
     */
    fun cardEvolution(before: Int, after: Int): Pair<Rarity?, Rarity>? {
        val from = cardRarity(before)
        val to = cardRarity(after) ?: return null
        if (from == to || (from != null && to.ordinal < from.ordinal)) return null
        if (from == null && to == Rarity.COMMON) return null
        return from to to
    }

    /** Completions still needed for the next card rarity (null at the top). */
    fun nextCardStep(completions: Int): Pair<Int, Rarity>? = CARD_THRESHOLDS.firstOrNull { completions < it.first }?.let { (it.first - completions) to it.second }

    fun questCards(quests: List<Quest>, progress: LifeProgress): List<QuestCard> = quests
        .mapNotNull { q -> val c = progress.questCompletions[q.id] ?: 0; cardRarity(c)?.let { QuestCard(q, c, it) } }
        .sortedWith(compareByDescending<QuestCard> { it.rarity.ordinal }.thenByDescending { it.completions })

    fun branchRarity(level: Int): Rarity = when {
        level >= 35 -> Rarity.MYTHIC
        level >= 20 -> Rarity.LEGENDARY
        level >= 10 -> Rarity.EPIC
        level >= 5 -> Rarity.RARE
        else -> Rarity.COMMON
    }

    fun branches(branches: List<SkillBranch>, quests: List<Quest>, progress: LifeProgress): List<BranchCollection> = branches
        .filter { (progress.branchXp[it.id] ?: 0) > 0 }
        .map { b ->
            val qs = quests.filter { it.branchId == b.id && (progress.questCompletions[it.id] ?: 0) > 0 }
            val lvl = progress.branchLevel(b.id).level
            BranchCollection(b, lvl, qs.size, qs.sumOf { progress.questCompletions[it.id] ?: 0 }, branchRarity(lvl))
        }
        .sortedWith(compareByDescending<BranchCollection> { it.level }.thenBy { it.branch.sortOrder })
}

enum class UnlockKind { FRAME, THEME }

/**
 * Visual frames and world themes unlocked by documented progress. The condition is either a
 * level or an achievement; there is no other way to obtain them.
 */
enum class Unlockable(
    val kind: UnlockKind,
    val key: String,
    val requiredLevel: Int = 1,
    val requiredAchievement: Achievement? = null,
) {
    FRAME_CLASSIC(UnlockKind.FRAME, "classic"),
    FRAME_BRONZE(UnlockKind.FRAME, "bronze", requiredLevel = 5),
    FRAME_SILVER(UnlockKind.FRAME, "silver", requiredLevel = 10),
    FRAME_GOLD(UnlockKind.FRAME, "gold", requiredLevel = 20),
    FRAME_CELESTIAL(UnlockKind.FRAME, "celestial", requiredAchievement = Achievement.WORLD_BUILDER),
    THEME_MIDNIGHT(UnlockKind.THEME, "midnight"),
    THEME_AURORA(UnlockKind.THEME, "aurora", requiredLevel = 10),
    THEME_AMETHYST(UnlockKind.THEME, "amethyst", requiredAchievement = Achievement.BALANCE),
    THEME_EMBER(UnlockKind.THEME, "ember", requiredLevel = 20),
    THEME_FOREST(UnlockKind.THEME, "forest", requiredLevel = 35),
    // 3.0: new worlds, unlocked by documented progress only.
    THEME_ATLANTIS(UnlockKind.THEME, "atlantis", requiredLevel = 15),
    THEME_METROPOLIS(UnlockKind.THEME, "metropolis", requiredAchievement = Achievement.ARCHITECT),
    THEME_SKY_PALACE(UnlockKind.THEME, "sky_palace", requiredLevel = 30),
    THEME_ANCIENT(UnlockKind.THEME, "ancient", requiredAchievement = Achievement.HABIT_MASTER),
    THEME_INFINITE(UnlockKind.THEME, "infinite", requiredLevel = 50);

    fun isUnlocked(level: Int, unlockedKeys: Set<String>): Boolean =
        level >= requiredLevel && (requiredAchievement == null || requiredAchievement.storageKey in unlockedKeys)

    companion object {
        fun parse(kind: UnlockKind, key: String?): Unlockable =
            entries.firstOrNull { it.kind == kind && it.key == key } ?: entries.first { it.kind == kind }

        /**
         * The worlds one log opened: a level threshold crossed between [levelBefore] and
         * [levelAfter], or a required achievement among [newAchievementKeys]. Both conditions of
         * a world must hold afterwards ([unlockedKeysAfter] holds every achievement earned so far).
         */
        fun newlyUnlockedWorlds(
            levelBefore: Int,
            levelAfter: Int,
            newAchievementKeys: Collection<String>,
            unlockedKeysAfter: Set<String> = newAchievementKeys.toSet(),
        ): List<Unlockable> = entries.filter { u ->
            if (u.kind != UnlockKind.THEME) return@filter false
            val ach = u.requiredAchievement
            val achievedNow = ach != null && ach.storageKey in newAchievementKeys
            val levelCrossed = levelBefore < u.requiredLevel && levelAfter >= u.requiredLevel
            val levelOk = levelAfter >= u.requiredLevel
            val achOk = ach == null || ach.storageKey in unlockedKeysAfter || achievedNow
            (achievedNow && levelOk) || (levelCrossed && achOk)
        }

        /** The current selection, falling back to the default if it is (no longer) unlocked. */
        fun effective(kind: UnlockKind, key: String?, level: Int, unlockedKeys: Set<String>): Unlockable {
            val u = parse(kind, key)
            return if (u.isUnlocked(level, unlockedKeys)) u else entries.first { it.kind == kind }
        }
    }
}

data class NearHabitMilestone(val quest: Quest, val count: Int, val next: Int) {
    val remaining: Int get() = next - count
}

data class NearBranchLevel(val branch: SkillBranch, val level: LevelInfo)

/** Positive anticipation: what the next steps will open — without timers or expiry. */
data class LifeAnticipation(
    val level: LevelInfo,
    val nextRank: Rank?,
    val levelsToNextRank: Int,
    /** Locked frames / themes, nearest first. */
    val nextUnlocks: List<Unlockable>,
    val upcomingAchievements: List<AchievementStatus>,
    val nearHabits: List<NearHabitMilestone>,
    val nearBranches: List<NearBranchLevel>,
)

object LifeAnticipationEngine {
    fun compute(progress: LifeProgress, quests: List<Quest>, branches: List<SkillBranch>, unlockedKeys: Set<String>): LifeAnticipation {
        val level = progress.level
        val nextRank = Rank.entries.firstOrNull { it.minLevel > level.level }
        val nextUnlocks = Unlockable.entries
            .filter { !it.isUnlocked(level.level, unlockedKeys) }
            .sortedBy { if (it.requiredAchievement != null) Int.MAX_VALUE else it.requiredLevel }
            .take(3)
        val upcoming = AchievementEvaluator.statuses(progress, emptyList(), unlockedKeys)
            .filter { !it.unlocked && it.builtIn?.hidden != true && it.current > 0 }
            .sortedByDescending { it.fraction }
            .take(3)
        val nearHabits = quests.filter { it.isHabit && !it.archived }.mapNotNull { q ->
            val c = progress.questCompletions[q.id] ?: 0
            val n = HabitMilestones.next(c) ?: return@mapNotNull null
            if (c > 0 && n - c in 1..3) NearHabitMilestone(q, c, n) else null
        }.sortedBy { it.remaining }.take(3)
        val nearBranches = branches.filter { !it.archived && (progress.branchXp[it.id] ?: 0) > 0 }
            .map { NearBranchLevel(it, progress.branchLevel(it.id)) }
            .filter { it.level.fraction >= 0.75f }
            .sortedByDescending { it.level.fraction }
            .take(3)
        return LifeAnticipation(level, nextRank, nextRank?.let { it.minLevel - level.level } ?: 0, nextUnlocks, upcoming, nearHabits, nearBranches)
    }
}

// ───────────────────────────── Analytics ─────────────────────────────

data class LifeWeekPoint(val weekStartEpochDay: Long, val activities: Int, val xp: Int, val branchesTouched: Int, val minutes: Long)

/**
 * Optional, local view of the *experience* of living the quests. Deliberately absent: time
 * in the app, number of app opens and notification clicks — none of them is a goal.
 */
data class LifeAnalytics(
    val totalActivities: Int,
    val byOrigin: Map<SessionOrigin, Int>,
    val weeks: List<LifeWeekPoint>,
    val tagCounts: Map<ReflectionTag, Int>,
    val reflectionCount: Int,
    /** Activities that picked a quest up again after a week or more. */
    val comebacks: Int,
    /** Distinct quests done in the last 30 days. */
    val questsExplored30d: Int,
    /** Distinct life areas touched in the last 30 days. */
    val branchesExplored30d: Int,
    /** Activities per life area (the user's own choices), most frequent first. */
    val branchChoices: List<Pair<Long, Int>>,
    val focusMinutes30d: Long,
    val experiences: Int,
) {
    /** Share of activities the user started on their own (incl. suggestions they picked). */
    val selfStartedShare: Float
        get() = if (totalActivities == 0) 0f else (totalActivities - (byOrigin[SessionOrigin.NOTIFICATION] ?: 0)).toFloat() / totalActivities
}

object LifeAnalyticsCalculator {
    private val ACTIVITY = setOf(LogSource.QUEST, LogSource.QUICK, LogSource.FOCUS)

    fun compute(
        logs: List<ActivityLog>,
        reflections: List<Reflection>,
        experiences: List<LifeExperience>,
        todayEpochDay: Long,
        weeks: Int = 12,
    ): LifeAnalytics {
        val acts = logs.filter { it.source in ACTIVITY }
        val today = LocalDate.ofEpochDay(todayEpochDay)
        val thisWeek = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).toEpochDay()
        val firstWeek = thisWeek - 7L * (weeks - 1)
        val points = (0 until weeks).map { w ->
            val start = firstWeek + 7L * w
            val list = acts.filter { it.epochDay in start..(start + 6) }
            LifeWeekPoint(start, list.size, list.sumOf { it.xp }, list.mapNotNull { it.branchId }.distinct().size, list.sumOf { it.durationSeconds } / 60)
        }
        val since30 = todayEpochDay - 29
        val recent = acts.filter { it.epochDay >= since30 }
        val tags = HashMap<ReflectionTag, Int>()
        for (r in reflections) for (t in r.tags) tags.merge(t, 1, Int::plus)
        return LifeAnalytics(
            totalActivities = acts.size,
            byOrigin = acts.groupingBy { it.origin }.eachCount(),
            weeks = points,
            tagCounts = tags,
            reflectionCount = reflections.count { !it.isEmpty },
            comebacks = acts.count { it.comeback },
            questsExplored30d = recent.mapNotNull { it.questId }.distinct().size,
            branchesExplored30d = recent.mapNotNull { it.branchId }.distinct().size,
            branchChoices = acts.mapNotNull { it.branchId }.groupingBy { it }.eachCount().entries.sortedByDescending { it.value }.map { it.key to it.value }.take(6),
            focusMinutes30d = recent.filter { it.source == LogSource.FOCUS }.sumOf { it.durationSeconds } / 60,
            experiences = experiences.size,
        )
    }
}
