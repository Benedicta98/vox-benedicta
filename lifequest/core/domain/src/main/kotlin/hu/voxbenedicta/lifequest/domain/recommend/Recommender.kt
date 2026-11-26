package hu.voxbenedicta.lifequest.domain.recommend

import hu.voxbenedicta.lifequest.domain.habit.Availability
import hu.voxbenedicta.lifequest.domain.habit.CompletionStats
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
import java.time.LocalDate

enum class Reason { FITS_TIME, ENERGY_MATCH, HABIT_RHYTHM, ACTIVE_PROJECT, TIME_OF_DAY, FRESH_AREA, CREATIVE, RESTFUL, QUICK_WIN }

data class Recommendation(val quest: Quest, val tier: Tier, val score: Double, val reasons: List<Reason>, val minutes: Int?)

data class RecommendContext(
    val today: LocalDate,
    val timeOfDay: TimeOfDay,
    val state: DailyState?,
    /** Minutes the user has right now; null = not specified. */
    val availableMinutes: Int?,
    val quests: List<Quest>,
    val completions: Map<Long, CompletionStats>,
    val branches: List<SkillBranch>,
    val projects: List<Project>,
    /** Last activity day per branch. */
    val lastBranchDay: Map<Long, Long>,
)

/**
 * "What should I do now?" — a fully local, deterministic suggestion engine. Suggestions are
 * invitations: they never create obligations and never mention what was *not* done.
 */
object Recommender {

    /** Estimated minutes for a tier: mini ≈ ⅓, extended ≈ 2× the normal estimate. */
    fun minutesFor(quest: Quest, tier: Tier): Int? {
        val est = quest.estimatedMinutes ?: return null
        return when (tier) {
            Tier.MINI -> maxOf(2, (est + 2) / 3)
            Tier.NORMAL -> est
            Tier.EXTENDED -> est * 2
        }
    }

    fun preferredTier(state: DailyState?): Tier = when (state) {
        DailyState.LOW, DailyState.REST -> Tier.MINI
        DailyState.HIGH -> Tier.EXTENDED
        else -> Tier.NORMAL
    }

    fun recommend(ctx: RecommendContext, limit: Int = 3): List<Recommendation> {
        val branchById = ctx.branches.associateBy { it.id }
        val activeProjects = ctx.projects.filter { it.status == ProjectStatus.ACTIVE }.map { it.id }.toSet()
        val candidates = ArrayList<Recommendation>()
        for (q in ctx.quests) {
            if (q.archived) continue
            if (q.projectId != null && q.projectId !in activeProjects) continue
            val branch = q.branchId?.let { branchById[it] }
            if (branch?.archived == true) continue
            val stats = ctx.completions[q.id] ?: CompletionStats()
            val availability = Schedule.availability(q, stats, ctx.today)
            if (availability == Availability.COMPLETED || availability == Availability.DONE_FOR_NOW) continue

            val reasons = ArrayList<Reason>()
            var score = 1.0
            // Tier: start from the energy preference, then shrink until it fits the time.
            var tier = preferredTier(ctx.state)
            val avail = ctx.availableMinutes
            if (avail != null) {
                val order = listOf(Tier.EXTENDED, Tier.NORMAL, Tier.MINI).dropWhile { it.ordinal > tier.ordinal }
                val fitting = order.firstOrNull { t -> (minutesFor(q, t) ?: avail) <= avail }
                if (fitting == null) continue
                tier = fitting
                if (minutesFor(q, tier) != null) {
                    reasons += Reason.FITS_TIME; score += 1.0
                }
                if ((minutesFor(q, tier) ?: Int.MAX_VALUE) <= 5) {
                    reasons += Reason.QUICK_WIN; score += 0.3
                }
            }
            if (ctx.state != null && ctx.state != DailyState.NORMAL && ctx.state != DailyState.CUSTOM) {
                reasons += Reason.ENERGY_MATCH; score += 0.5
            }
            if (q.isHabit && availability == Availability.AVAILABLE && Schedule.weeklyTarget(q.frequency) != null) {
                reasons += Reason.HABIT_RHYTHM; score += 2.0
            } else if (q.isHabit) {
                score += 1.0
            }
            if (q.projectId != null) {
                reasons += Reason.ACTIVE_PROJECT; score += 1.5
            }
            if (q.timeOfDay != TimeOfDay.ANY && q.timeOfDay == ctx.timeOfDay) {
                reasons += Reason.TIME_OF_DAY; score += 1.5
            }
            val lastDay = q.branchId?.let { ctx.lastBranchDay[it] }
            if (q.branchId != null && (lastDay == null || ctx.today.toEpochDay() - lastDay >= 4)) {
                reasons += Reason.FRESH_AREA; score += 1.0
            }
            when (ctx.state) {
                DailyState.CREATIVE -> if (branch?.template == BranchTemplate.CREATIVITY || branch?.template == BranchTemplate.MUSIC) {
                    reasons += Reason.CREATIVE; score += 2.0
                }
                DailyState.REST -> if (branch?.template == BranchTemplate.REGENERATION) {
                    reasons += Reason.RESTFUL; score += 3.0
                } else {
                    score -= 1.0
                }
                DailyState.LOW -> if ((minutesFor(q, Tier.MINI) ?: 10) <= 10) score += 0.5
                else -> {}
            }
            if (q.kind == QuestKind.ONE_TIME && q.deadlineEpochDay != null && q.deadlineEpochDay - ctx.today.toEpochDay() in 0..3) score += 0.5
            candidates += Recommendation(q, tier, score, reasons, minutesFor(q, tier))
        }
        // Highest score first, then prefer variety across life areas.
        val sorted = candidates.sortedWith(compareByDescending<Recommendation> { it.score }.thenBy { it.quest.sortOrder }.thenBy { it.quest.id })
        val picked = ArrayList<Recommendation>()
        val usedBranches = HashSet<Long?>()
        for (r in sorted) {
            if (picked.size >= limit) break
            if (r.quest.branchId in usedBranches) continue
            picked += r; usedBranches += r.quest.branchId
        }
        for (r in sorted) {
            if (picked.size >= limit) break
            if (r !in picked) picked += r
        }
        return picked
    }

    fun timeOfDay(hour: Int): TimeOfDay = when (hour) {
        in 5..10 -> TimeOfDay.MORNING
        in 11..13 -> TimeOfDay.MIDDAY
        in 14..17 -> TimeOfDay.AFTERNOON
        else -> TimeOfDay.EVENING
    }
}
