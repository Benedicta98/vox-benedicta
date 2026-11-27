package hu.voxbenedicta.lifequest.domain.model

import kotlinx.serialization.Serializable
import java.time.DayOfWeek
import java.time.LocalDate

data class SkillBranch(
    val id: Long = 0,
    val name: String,
    val description: String = "",
    val iconKey: String,
    val hue: Float,
    val template: BranchTemplate? = null,
    val sortOrder: Int = 0,
    val archived: Boolean = false,
    val createdAt: Long = 0,
)

data class SubSkill(
    val id: Long = 0,
    val branchId: Long,
    val name: String,
    /** Stable key for built-in sub-skills (e.g. "repertoire"), null for user-made ones. */
    val templateKey: String? = null,
    val sortOrder: Int = 0,
)

@Serializable
data class TierSpec(val amount: Double? = null, val label: String = "")

@Serializable
data class Tiers(
    val mini: TierSpec = TierSpec(),
    val normal: TierSpec = TierSpec(),
    val extended: TierSpec = TierSpec(),
) {
    fun of(tier: Tier): TierSpec = when (tier) {
        Tier.MINI -> mini
        Tier.NORMAL -> normal
        Tier.EXTENDED -> extended
    }
}

@Serializable
data class Frequency(
    val type: FrequencyType = FrequencyType.FLEXIBLE,
    val timesPerWeek: Int = 0,
    /** Bitmask, Monday = bit 0 … Sunday = bit 6. */
    val weekdays: Int = 0,
    val everyNDays: Int = 0,
) {
    fun includes(day: LocalDate): Boolean = weekdays and (1 shl (day.dayOfWeek.value - 1)) != 0

    companion object {
        val FLEXIBLE = Frequency()
        val DAILY = Frequency(FrequencyType.DAILY)
        fun timesPerWeek(n: Int) = Frequency(FrequencyType.TIMES_PER_WEEK, timesPerWeek = n)
        fun weekdays(vararg days: DayOfWeek) = Frequency(FrequencyType.WEEKDAYS, weekdays = days.fold(0) { acc, d -> acc or (1 shl (d.value - 1)) })
        fun everyNDays(n: Int) = Frequency(FrequencyType.EVERY_N_DAYS, everyNDays = n)
    }
}

/**
 * A quest. Habits are quests of kind [QuestKind.HABIT] and use the habit fields
 * (time of day, reminder, trigger / stacking anchor, reward, self-assessed stage).
 */
data class Quest(
    val id: Long = 0,
    val title: String,
    val description: String = "",
    val kind: QuestKind = QuestKind.REPEATING,
    val branchId: Long? = null,
    val subskillId: Long? = null,
    val projectId: Long? = null,
    val iconKey: String = "star",
    /** Normal-tier XP; null = the global rule value. Mini / extended scale proportionally. */
    val xpReward: Int? = null,
    val estimatedMinutes: Int? = null,
    val unit: QuantityUnit = QuantityUnit.NONE,
    val customUnit: String = "",
    val tiers: Tiers = Tiers(),
    /** Optional quantity-based XP, e.g. 0.05 XP per word or 2 XP per bar. */
    val xpPerUnit: Double = 0.0,
    val frequency: Frequency = Frequency.FLEXIBLE,
    val deadlineEpochDay: Long? = null,
    val difficulty: Int = 2,
    val archived: Boolean = false,
    val sortOrder: Int = 0,
    val createdAt: Long = 0,
    val updatedAt: Long = 0,
    // Habit fields
    val timeOfDay: TimeOfDay = TimeOfDay.ANY,
    val reminderMinuteOfDay: Int? = null,
    val triggerText: String = "",
    val anchorQuestId: Long? = null,
    val rewardText: String = "",
    val note: String = "",
    val stage: HabitStage = HabitStage.NEW,
    /** The user's own favourite mark (feeds the suggestions, never required). */
    val favorite: Boolean = false,
) {
    val isHabit: Boolean get() = kind == QuestKind.HABIT
}

data class Project(
    val id: Long = 0,
    val title: String,
    val description: String = "",
    val branchId: Long? = null,
    val iconKey: String = "flag",
    val coverPath: String? = null,
    val unit: QuantityUnit = QuantityUnit.NONE,
    val customUnit: String = "",
    val targetAmount: Double? = null,
    /** Used only when there is neither a quantity target nor sub-tasks. */
    val manualPercent: Int = 0,
    val notes: String = "",
    val status: ProjectStatus = ProjectStatus.ACTIVE,
    val createdAt: Long = 0,
    val completedAt: Long? = null,
    val sortOrder: Int = 0,
)

data class ProjectMilestone(
    val id: Long = 0,
    val projectId: Long,
    val title: String,
    val done: Boolean = false,
    val doneAt: Long? = null,
    val sortOrder: Int = 0,
)

/** One documented activity. XP is fixed at the moment it is earned and kept with its breakdown. */
data class ActivityLog(
    val id: Long = 0,
    val timestamp: Long,
    val epochDay: Long,
    val source: LogSource,
    val title: String,
    val questId: Long? = null,
    val projectId: Long? = null,
    val branchId: Long? = null,
    val subskillId: Long? = null,
    val tier: Tier? = null,
    val amount: Double? = null,
    val unit: QuantityUnit = QuantityUnit.NONE,
    val durationSeconds: Long = 0,
    val xp: Int,
    val breakdown: List<XpPart> = emptyList(),
    val note: String = "",
    /** Set for activity credited from another app (e.g. "rt:<batch>"); unique, prevents double counting. */
    val externalId: String? = null,
    val comeback: Boolean = false,
    /** How the activity was started (analytics and discovery achievements only). */
    val origin: hu.voxbenedicta.lifequest.domain.engage.SessionOrigin = hu.voxbenedicta.lifequest.domain.engage.SessionOrigin.SELF,
)

@Serializable
data class XpPart(val kind: XpPartKind, val xp: Int, val detail: String = "")

enum class XpPartKind { TIER, QUANTITY, DIFFICULTY, QUICK_BASE, QUICK_TIME, MILESTONE, PROJECT_COMPLETE, EXTERNAL, MINIMUM }

data class CustomAchievement(
    val id: Long = 0,
    val title: String,
    val description: String = "",
    val iconKey: String = "trophy",
    val rarity: Rarity = Rarity.RARE,
    val metric: CustomMetric,
    val target: Int,
    val refId: Long? = null,
    val manualDoneAt: Long? = null,
    val createdAt: Long = 0,
)

enum class CustomMetric { TOTAL_QUESTS, QUEST_COMPLETIONS, BRANCH_LEVEL, BRANCH_XP, TOTAL_XP, ACTIVE_DAYS, MANUAL }

data class UnlockedAchievement(val key: String, val unlockedAt: Long)

data class Profile(
    val name: String = "",
    val avatarPath: String? = null,
    val avatarHue: Float = 42f,
    val createdAt: Long = 0,
)

data class DayState(val epochDay: Long, val state: DailyState, val customText: String = "")
