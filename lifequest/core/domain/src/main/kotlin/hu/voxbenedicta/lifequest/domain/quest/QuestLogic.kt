package hu.voxbenedicta.lifequest.domain.quest

import hu.voxbenedicta.lifequest.domain.habit.CompletionStats
import hu.voxbenedicta.lifequest.domain.habit.Schedule
import hu.voxbenedicta.lifequest.domain.model.ActivityLog
import hu.voxbenedicta.lifequest.domain.model.Project
import hu.voxbenedicta.lifequest.domain.model.ProjectMilestone
import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.domain.model.QuestKind
import java.time.LocalDate

/** Guards against logging the same activity twice by accident. */
object DuplicateGuard {
    const val RECENT_MS = 2 * 60 * 1000L

    enum class Verdict {
        OK,
        /** The same quest was logged moments ago — ask before counting it again. */
        JUST_LOGGED,
        /** Already done in today's window — fine to log again, but ask. */
        ALREADY_TODAY,
        /** One-time quest is already complete — cannot be counted twice. */
        BLOCKED,
    }

    fun check(quest: Quest, stats: CompletionStats, now: Long): Verdict = when {
        quest.kind == QuestKind.ONE_TIME && stats.total > 0 -> Verdict.BLOCKED
        stats.lastTimestamp != null && now - stats.lastTimestamp in 0 until RECENT_MS -> Verdict.JUST_LOGGED
        stats.today > 0 && quest.kind in setOf(QuestKind.DAILY, QuestKind.HABIT, QuestKind.REPEATING) -> Verdict.ALREADY_TODAY
        else -> Verdict.OK
    }
}

object CompletionIndex {
    /** Completion summary per quest from the activity log. */
    fun build(logs: List<ActivityLog>, today: LocalDate): Map<Long, CompletionStats> {
        val todayDay = today.toEpochDay()
        val weekStart = Schedule.weekStart(today).toEpochDay()
        val map = HashMap<Long, CompletionStats>()
        for (l in logs) {
            val q = l.questId ?: continue
            val s = map[q] ?: CompletionStats()
            map[q] = CompletionStats(
                total = s.total + 1,
                lastEpochDay = maxOf(s.lastEpochDay ?: Long.MIN_VALUE, l.epochDay),
                lastTimestamp = maxOf(s.lastTimestamp ?: Long.MIN_VALUE, l.timestamp),
                today = s.today + if (l.epochDay == todayDay) 1 else 0,
                thisWeek = s.thisWeek + if (l.epochDay in weekStart..todayDay) 1 else 0,
            )
        }
        return map
    }
}

data class ProjectProgress(
    val percent: Int,
    val amountDone: Double,
    val subtasksDone: Int,
    val subtasksTotal: Int,
    val milestonesDone: Int,
    val milestonesTotal: Int,
    val basis: Basis,
) {
    enum class Basis { AMOUNT, SUBTASKS, MILESTONES, MANUAL }
    val fraction: Float get() = percent / 100f
}

object ProjectLogic {
    /**
     * Completion percentage. Sub-tasks and milestones can be done in any order (non-linear).
     * Priority: quantity target → sub-tasks → milestones → manual percentage.
     */
    fun progress(
        project: Project,
        subtasks: List<Quest>,
        milestones: List<ProjectMilestone>,
        completions: Map<Long, CompletionStats>,
        projectLogs: List<ActivityLog>,
    ): ProjectProgress {
        val amount = projectLogs.sumOf { it.amount ?: 0.0 }
        val tasks = subtasks.filter { !it.archived }
        val doneTasks = tasks.count { (completions[it.id]?.total ?: 0) > 0 }
        val doneMs = milestones.count { it.done }
        val target = project.targetAmount
        val (percent, basis) = when {
            project.status == hu.voxbenedicta.lifequest.domain.model.ProjectStatus.COMPLETED -> 100 to ProjectProgress.Basis.MANUAL
            target != null && target > 0 -> ((amount / target) * 100).toInt().coerceIn(0, 100) to ProjectProgress.Basis.AMOUNT
            tasks.isNotEmpty() -> (doneTasks * 100 / tasks.size) to ProjectProgress.Basis.SUBTASKS
            milestones.isNotEmpty() -> (doneMs * 100 / milestones.size) to ProjectProgress.Basis.MILESTONES
            else -> project.manualPercent.coerceIn(0, 100) to ProjectProgress.Basis.MANUAL
        }
        return ProjectProgress(percent, amount, doneTasks, tasks.size, doneMs, milestones.size, basis)
    }
}
