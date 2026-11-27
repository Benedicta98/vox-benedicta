package hu.voxbenedicta.lifequest.domain.engage

import hu.voxbenedicta.lifequest.domain.achievement.LifeProgress
import hu.voxbenedicta.lifequest.domain.habit.Availability
import hu.voxbenedicta.lifequest.domain.habit.CompletionStats
import hu.voxbenedicta.lifequest.domain.habit.HabitMilestones
import hu.voxbenedicta.lifequest.domain.habit.Schedule
import hu.voxbenedicta.lifequest.domain.model.BranchTemplate
import hu.voxbenedicta.lifequest.domain.model.DailyState
import hu.voxbenedicta.lifequest.domain.model.Project
import hu.voxbenedicta.lifequest.domain.model.ProjectStatus
import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.domain.model.QuestKind
import hu.voxbenedicta.lifequest.domain.model.SkillBranch
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.domain.model.TimeOfDay
import hu.voxbenedicta.lifequest.domain.recommend.Recommender
import hu.voxbenedicta.lifequest.domain.xp.LevelCurve
import java.time.LocalDate
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.pow
import kotlin.math.tanh
import kotlin.random.Random

/** Kinds of suggestion cards on the dynamic home screen. */
enum class RecType { CONTINUE, DISCOVER, QUICK_WIN, NEAR_MILESTONE, FAVORITE, PROJECT_STEP, REDISCOVER }

/** Human-readable reasons ("why this?"). */
enum class RecReason {
    RHYTHM, RECENTLY_ACTIVE, NEW_TERRITORY, QUIET_AREA, SHORT_AND_DOABLE, MILESTONE_CLOSE, LEVEL_CLOSE,
    MAIN_QUEST, FAVORITE, OFTEN_CHOSEN, ENJOYED_BEFORE, MATCHES_STATE, FITS_TIME, TIME_OF_DAY,
    FRESH_VARIETY, YOU_LIKE_THIS_KIND, RESTED_A_WHILE,
}

/** Scoring dimensions; their contributions are shown in the explanation sheet. */
enum class RecFactor { INTEREST, ENJOYMENT, GOALS, SUCCESS, VARIETY, LEARNING, ENERGY }

data class LifeRecommendation(
    val type: RecType,
    val questId: Long,
    val tier: Tier,
    val minutes: Int?,
    val reasons: List<RecReason>,
    val score: Double,
    val factors: Map<RecFactor, Double>,
    /** For NEAR_MILESTONE: the next habit milestone and completions still needed. */
    val milestone: Int = 0,
    val toMilestone: Int = 0,
    /** Days since the quest was last done (null: never). */
    val daysAway: Int? = null,
) {
    val key: String get() = "${type.name}:$questId"
}

data class LifeRecInput(
    val today: LocalDate,
    val nowMillis: Long,
    val timeOfDay: TimeOfDay,
    val quests: List<Quest>,
    val completions: Map<Long, CompletionStats>,
    val branches: List<SkillBranch>,
    val projects: List<Project>,
    val progress: LifeProgress? = null,
    /** Last activity day per life area. */
    val lastBranchDay: Map<Long, Long> = emptyMap(),
    /** Positive minus tiring reflections per quest (self-reported enjoyment). */
    val enjoyment: Map<Long, Int> = emptyMap(),
    val feedback: List<RecFeedback> = emptyList(),
    val state: DailyState? = null,
    val minutes: Int? = null,
    /** Off: no interest / enjoyment / feedback learning — a plain, predictable ordering. */
    val personalized: Boolean = true,
)

/**
 * The life suggestion engine (offline, explainable). Interest, reported enjoyment, the
 * user's own goals, achievable success and variety weigh most — never the amount of
 * activity. Every suggestion is an invitation and can be set aside.
 */
object LifeRecommender {
    private const val FEEDBACK_HALF_LIFE_DAYS = 30.0

    private data class W(val interest: Double, val enjoyment: Double, val goals: Double, val success: Double, val variety: Double, val learning: Double)

    private val PERSONAL = W(0.22, 0.13, 0.18, 0.20, 0.15, 0.12)
    private val PLAIN = W(0.0, 0.0, 0.35, 0.40, 0.25, 0.0)

    fun recommend(input: LifeRecInput, limit: Int = 5, seed: Long = input.today.toEpochDay(), exclude: Set<String> = emptySet()): List<LifeRecommendation> {
        val rnd = Random(seed)
        val ranked = candidates(input).filter { it.key !in exclude }
            .map { it to it.score + (rnd.nextDouble() - 0.5) * 0.06 }
            .sortedByDescending { it.second }.map { it.first }
        val out = ArrayList<LifeRecommendation>()
        val types = HashSet<RecType>()
        val perQuest = HashMap<Long, Int>()
        for (r in ranked) {
            if (out.size >= limit) break
            if (r.type in types || (perQuest[r.questId] ?: 0) >= 1) continue
            out += r
            types += r.type
            perQuest[r.questId] = 1
        }
        return out
    }

    fun candidates(input: LifeRecInput): List<LifeRecommendation> {
        val branchById = input.branches.associateBy { it.id }
        val activeProjects = input.projects.filter { it.status == ProjectStatus.ACTIVE }.map { it.id }.toSet()
        val usable = input.quests.filter { q ->
            !q.archived && (q.projectId == null || q.projectId in activeProjects) &&
                q.branchId?.let { branchById[it]?.archived } != true
        }
        val maxDone = usable.maxOfOrNull { input.completions[it.id]?.total ?: 0 }?.coerceAtLeast(1) ?: 1
        val branchShare = HashMap<Long, Double>()
        val totalDone = usable.sumOf { input.completions[it.id]?.total ?: 0 }.coerceAtLeast(1)
        for (q in usable) q.branchId?.let { b -> branchShare.merge(b, (input.completions[q.id]?.total ?: 0).toDouble() / totalDone, Double::plus) }
        val todayDay = input.today.toEpochDay()
        val out = ArrayList<LifeRecommendation>()
        for (q in usable) {
            val stats = input.completions[q.id] ?: CompletionStats()
            val availability = Schedule.availability(q, stats, input.today)
            if (availability == Availability.COMPLETED || availability == Availability.DONE_FOR_NOW) continue
            val branch = q.branchId?.let { branchById[it] }
            val daysAway = stats.lastEpochDay?.let { (todayDay - it).toInt() }
            val branchQuietDays = q.branchId?.let { b -> input.lastBranchDay[b]?.let { (todayDay - it).toInt() } }
            // Size: start from the day's mood, shrink until it fits the time available.
            var tier = Recommender.preferredTier(input.state)
            val avail = input.minutes
            if (avail != null) {
                val start = tier
                val order = listOf(Tier.EXTENDED, Tier.NORMAL, Tier.MINI).dropWhile { it.ordinal > start.ordinal }
                tier = order.firstOrNull { t -> (Recommender.minutesFor(q, t) ?: avail) <= avail } ?: continue
            }
            val types = ArrayList<RecType>()
            val next = HabitMilestones.next(stats.total)
            if (stats.total > 0 && next != null && next - stats.total in 1..2) types += RecType.NEAR_MILESTONE
            if (q.isHabit && availability == Availability.AVAILABLE && (Recommender.minutesFor(q, Tier.MINI) ?: 99) <= 5) types += RecType.QUICK_WIN
            if (q.projectId != null) types += RecType.PROJECT_STEP
            if (q.favorite) types += RecType.FAVORITE
            if (daysAway != null && daysAway >= 14) types += RecType.REDISCOVER
            if (stats.total == 0 || branchQuietDays == null || branchQuietDays >= 7) types += RecType.DISCOVER
            if (daysAway != null && daysAway <= 6 && (q.isHabit || q.kind == QuestKind.REPEATING || q.kind == QuestKind.DAILY)) types += RecType.CONTINUE
            for (t in types) {
                out += score(
                    t, q, if (t == RecType.QUICK_WIN) Tier.MINI else tier, stats, branch, daysAway, branchQuietDays,
                    next ?: 0, input, maxDone, q.branchId?.let { branchShare[it] } ?: 0.0, availability,
                )
            }
        }
        return out
    }

    private fun score(
        type: RecType,
        q: Quest,
        tier: Tier,
        stats: CompletionStats,
        branch: SkillBranch?,
        daysAway: Int?,
        branchQuietDays: Int?,
        nextMilestone: Int,
        input: LifeRecInput,
        maxDone: Int,
        branchShare: Double,
        availability: Availability,
    ): LifeRecommendation {
        val w = if (input.personalized) PERSONAL else PLAIN
        val minutes = Recommender.minutesFor(q, tier)
        val reasons = LinkedHashSet<RecReason>()
        reasons += when (type) {
            RecType.CONTINUE -> RecReason.RECENTLY_ACTIVE
            RecType.DISCOVER -> if (stats.total == 0) RecReason.NEW_TERRITORY else RecReason.QUIET_AREA
            RecType.QUICK_WIN -> RecReason.SHORT_AND_DOABLE
            RecType.NEAR_MILESTONE -> RecReason.MILESTONE_CLOSE
            RecType.FAVORITE -> RecReason.FAVORITE
            RecType.PROJECT_STEP -> RecReason.MAIN_QUEST
            RecType.REDISCOVER -> RecReason.RESTED_A_WHILE
        }
        // Interest: favourites and the user's own choices.
        val interest = ((if (q.favorite) 0.45 else 0.0) + (stats.total.toDouble() / maxDone) * 0.3 + (branchShare * 1.5).coerceAtMost(1.0) * 0.25).coerceIn(0.0, 1.0)
        if (input.personalized) {
            if (q.favorite) reasons += RecReason.FAVORITE
            if (stats.total.toDouble() / maxDone >= 0.6 && stats.total >= 3) reasons += RecReason.OFTEN_CHOSEN
        }
        val e = input.enjoyment[q.id] ?: 0
        val enjoyment = 0.5 + 0.5 * tanh(e / 3.0)
        if (input.personalized && e > 0) reasons += RecReason.ENJOYED_BEFORE
        // Goals: rhythm the user chose, main quests, the time of day they picked.
        var goals = when {
            q.isHabit && availability == Availability.AVAILABLE -> 0.95
            q.projectId != null -> 0.85
            q.kind == QuestKind.ONE_TIME -> 0.6
            else -> 0.65
        }
        if (q.isHabit && availability == Availability.AVAILABLE && Schedule.weeklyTarget(q.frequency) != null) reasons += RecReason.RHYTHM
        if (q.timeOfDay != TimeOfDay.ANY && q.timeOfDay == input.timeOfDay) {
            goals = (goals + 0.1).coerceAtMost(1.0)
            reasons += RecReason.TIME_OF_DAY
        }
        // Achievable success.
        var success = when (type) {
            RecType.QUICK_WIN -> 1.0
            RecType.NEAR_MILESTONE -> 0.95
            RecType.CONTINUE -> 0.7
            RecType.PROJECT_STEP -> 0.65
            RecType.FAVORITE -> 0.6
            RecType.REDISCOVER -> 0.6
            RecType.DISCOVER -> 0.5
        }
        if ((minutes ?: 30) <= 10) success = (success + 0.05).coerceAtMost(1.0)
        input.progress?.let { p ->
            val bid = q.branchId
            if (bid != null) {
                val lvl = p.branchLevel(bid)
                val questXp = q.xpReward ?: 15
                if (lvl.xpToNext in 1..questXp.toLong()) {
                    reasons += RecReason.LEVEL_CLOSE
                    success = (success + 0.08).coerceAtMost(1.0)
                }
            }
        }
        if (input.minutes != null && minutes != null && minutes <= input.minutes) reasons += RecReason.FITS_TIME
        if (minutes != null && minutes <= 5) reasons += RecReason.SHORT_AND_DOABLE
        // Variety: gently prefer what has been resting.
        val variety = (
            when (daysAway) {
                null -> 0.7
                0 -> 0.25
                1 -> 0.45
                in 2..6 -> 0.6
                in 7..20 -> 0.8
                else -> 0.9
            } + if (branchQuietDays == null || branchQuietDays >= 7) 0.1 else 0.0
            ).coerceIn(0.0, 1.0)
        if (type != RecType.REDISCOVER && type != RecType.DISCOVER && (branchQuietDays ?: 99) >= 7) reasons += RecReason.FRESH_VARIETY
        val learning = feedbackScore(type, q.id, input)
        if (input.personalized && learning >= 0.65) reasons += RecReason.YOU_LIKE_THIS_KIND
        val energy = stateNudge(type, branch, input.state)
        if (energy > 0) reasons += RecReason.MATCHES_STATE
        val factors = linkedMapOf(
            RecFactor.INTEREST to w.interest * interest,
            RecFactor.ENJOYMENT to w.enjoyment * enjoyment,
            RecFactor.GOALS to w.goals * goals,
            RecFactor.SUCCESS to w.success * success,
            RecFactor.VARIETY to w.variety * variety,
            RecFactor.LEARNING to w.learning * learning,
            RecFactor.ENERGY to energy,
        )
        return LifeRecommendation(
            type = type, questId = q.id, tier = tier, minutes = minutes, reasons = reasons.take(3),
            score = factors.values.sum(), factors = factors,
            milestone = if (type == RecType.NEAR_MILESTONE) nextMilestone else 0,
            toMilestone = if (type == RecType.NEAR_MILESTONE) nextMilestone - stats.total else 0,
            daysAway = daysAway,
        )
    }

    /** A small nudge from the (optional) mood of the day — never a filter. */
    fun stateNudge(type: RecType, branch: SkillBranch?, state: DailyState?): Double = when (state) {
        DailyState.LOW -> when (type) {
            RecType.QUICK_WIN -> 0.08
            RecType.FAVORITE -> 0.05
            RecType.DISCOVER -> -0.06
            else -> 0.0
        }
        DailyState.HIGH -> when (type) {
            RecType.DISCOVER -> 0.07
            RecType.NEAR_MILESTONE, RecType.PROJECT_STEP -> 0.05
            RecType.QUICK_WIN -> -0.02
            else -> 0.0
        }
        DailyState.CREATIVE -> if (branch?.template == BranchTemplate.CREATIVITY || branch?.template == BranchTemplate.MUSIC) 0.08 else 0.0
        DailyState.REST -> if (branch?.template == BranchTemplate.REGENERATION) 0.1 else -0.04
        else -> 0.0
    }

    /** 0.5 = neutral; rises when this kind is usually picked, falls when set aside. */
    fun feedbackScore(type: RecType, questId: Long, input: LifeRecInput): Double {
        if (!input.personalized) return 0.5
        var acc = 0.0
        var dis = 0.0
        var penalty = 0.0
        for (f in input.feedback) {
            val age = (input.nowMillis - f.timestamp).coerceAtLeast(0) / 86_400_000.0
            val wt = 0.5.pow(age / FEEDBACK_HALF_LIFE_DAYS)
            if (f.type != type) continue
            if (f.action == FeedbackAction.ACCEPTED) acc += wt else dis += wt
            if (f.questId == questId && f.action == FeedbackAction.DISMISSED && age < 3) penalty = max(penalty, 0.6 * exp(-age))
        }
        return ((acc + 1) / (acc + dis + 2) - penalty).coerceIn(0.0, 1.0)
    }
}

/** Short, easy-to-start ideas whose purpose is curiosity. */
enum class DiscoveryKind { MINI_VERSION, NEW_QUEST, QUIET_AREA, PROJECT_STEP, FIVE_MINUTES, NEXT_IN_CHAIN, REVISIT }

data class DiscoveryIdea(val kind: DiscoveryKind, val questId: Long, val tier: Tier, val minutes: Int?) {
    val key: String get() = "${kind.name}:$questId"
}

/** Discovery ideas from the user's own quests. Each can be started, swapped or set aside. */
object LifeDiscovery {

    fun allIdeas(
        quests: List<Quest>,
        completions: Map<Long, CompletionStats>,
        branches: List<SkillBranch>,
        projects: List<Project>,
        lastBranchDay: Map<Long, Long>,
        today: LocalDate,
    ): List<DiscoveryIdea> {
        val active = projects.filter { it.status == ProjectStatus.ACTIVE }.map { it.id }.toSet()
        val archivedBranches = branches.filter { it.archived }.map { it.id }.toSet()
        val usable = quests.filter { q -> !q.archived && (q.projectId == null || q.projectId in active) && q.branchId !in archivedBranches }
        val day = today.toEpochDay()
        val doneToday = usable.filter { (completions[it.id]?.today ?: 0) > 0 }.map { it.id }.toSet()
        val out = ArrayList<DiscoveryIdea>()
        for (q in usable) {
            val st = completions[q.id] ?: CompletionStats()
            val av = Schedule.availability(q, st, today)
            if (av == Availability.COMPLETED) continue
            fun idea(k: DiscoveryKind, t: Tier) = DiscoveryIdea(k, q.id, t, Recommender.minutesFor(q, t))
            if (q.isHabit && st.today == 0) out += idea(DiscoveryKind.MINI_VERSION, Tier.MINI)
            if (st.total == 0) out += idea(DiscoveryKind.NEW_QUEST, Tier.MINI)
            val quiet = q.branchId?.let { b -> lastBranchDay[b]?.let { day - it } } ?: Long.MAX_VALUE
            if (q.branchId != null && quiet >= 7) out += idea(DiscoveryKind.QUIET_AREA, Tier.MINI)
            if (q.projectId != null && st.today == 0) out += idea(DiscoveryKind.PROJECT_STEP, Tier.NORMAL)
            if ((Recommender.minutesFor(q, Tier.MINI) ?: 99) <= 5 && st.today == 0) out += idea(DiscoveryKind.FIVE_MINUTES, Tier.MINI)
            if (q.isHabit && st.today == 0 && q.anchorQuestId != null && q.anchorQuestId in doneToday) out += idea(DiscoveryKind.NEXT_IN_CHAIN, Tier.NORMAL)
            val away = st.lastEpochDay?.let { day - it }
            if (away != null && away >= 14) out += idea(DiscoveryKind.REVISIT, Tier.MINI)
        }
        return out
    }

    /** One idea per kind, spread across quests where possible. */
    fun ideas(
        quests: List<Quest>, completions: Map<Long, CompletionStats>, branches: List<SkillBranch>, projects: List<Project>,
        lastBranchDay: Map<Long, Long>, today: LocalDate, seed: Long, exclude: Set<String> = emptySet(),
    ): List<DiscoveryIdea> {
        val rnd = Random(seed)
        val all = allIdeas(quests, completions, branches, projects, lastBranchDay, today).filter { it.key !in exclude }
        val used = HashMap<Long, Int>()
        val out = ArrayList<DiscoveryIdea>()
        for (k in DiscoveryKind.entries) {
            val pick = all.filter { it.kind == k }.shuffled(rnd).minByOrNull { used[it.questId] ?: 0 } ?: continue
            out += pick
            used[pick.questId] = (used[pick.questId] ?: 0) + 1
        }
        return out
    }

    /** "Surprise me": one interesting, short, doable idea. */
    fun surprise(
        quests: List<Quest>, completions: Map<Long, CompletionStats>, branches: List<SkillBranch>, projects: List<Project>,
        lastBranchDay: Map<Long, Long>, today: LocalDate, seed: Long, exclude: Set<String> = emptySet(),
    ): DiscoveryIdea? {
        val all = allIdeas(quests, completions, branches, projects, lastBranchDay, today).filter { it.key !in exclude }
        if (all.isEmpty()) return null
        val weighted = all.flatMap { i ->
            val wt = when (i.kind) {
                DiscoveryKind.NEW_QUEST, DiscoveryKind.QUIET_AREA, DiscoveryKind.REVISIT -> 3
                else -> 2
            }
            List(wt) { i }
        }
        return weighted[Random(seed).nextInt(weighted.size)]
    }
}

/** Branch XP still needed to the next level (helper for the UI). */
fun LifeProgress.branchXpToNext(branchId: Long): Long = LevelCurve.BRANCH.levelFor(branchXp[branchId] ?: 0).xpToNext
