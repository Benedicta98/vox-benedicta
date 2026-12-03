package hu.voxbenedicta.lifequest.data.db

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(tableName = "branches")
data class BranchEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val name: String,
    val description: String,
    val iconKey: String,
    val hue: Float,
    val template: String?,
    val sortOrder: Int,
    val archived: Boolean,
    val createdAt: Long,
)

@Entity(
    tableName = "subskills",
    foreignKeys = [ForeignKey(entity = BranchEntity::class, parentColumns = ["id"], childColumns = ["branchId"], onDelete = ForeignKey.CASCADE)],
    indices = [Index("branchId")],
)
data class SubSkillEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val branchId: Long,
    val name: String,
    val templateKey: String?,
    val sortOrder: Int,
)

@Entity(tableName = "quests", indices = [Index("branchId"), Index("projectId"), Index("kind")])
data class QuestEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val title: String,
    val description: String,
    val kind: String,
    val branchId: Long?,
    val subskillId: Long?,
    val projectId: Long?,
    val iconKey: String,
    val xpReward: Int?,
    val estimatedMinutes: Int?,
    val unit: String,
    val customUnit: String,
    val tiersJson: String,
    val xpPerUnit: Double,
    val frequencyJson: String,
    val deadlineEpochDay: Long?,
    val difficulty: Int,
    val archived: Boolean,
    val sortOrder: Int,
    val createdAt: Long,
    val updatedAt: Long,
    val timeOfDay: String,
    val reminderMinuteOfDay: Int?,
    val triggerText: String,
    val anchorQuestId: Long?,
    val rewardText: String,
    val note: String,
    val stage: String,
    /** Schema 2: the user's own favourite mark. */
    @ColumnInfo(defaultValue = "0") val favorite: Boolean = false,
)

@Entity(tableName = "projects")
data class ProjectEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val title: String,
    val description: String,
    val branchId: Long?,
    val iconKey: String,
    val coverPath: String?,
    val unit: String,
    val customUnit: String,
    val targetAmount: Double?,
    val manualPercent: Int,
    val notes: String,
    val status: String,
    val createdAt: Long,
    val completedAt: Long?,
    val sortOrder: Int,
)

@Entity(
    tableName = "project_milestones",
    foreignKeys = [ForeignKey(entity = ProjectEntity::class, parentColumns = ["id"], childColumns = ["projectId"], onDelete = ForeignKey.CASCADE)],
    indices = [Index("projectId")],
)
data class MilestoneEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val projectId: Long,
    val title: String,
    val done: Boolean,
    val doneAt: Long?,
    val sortOrder: Int,
)

/** The XP ledger. No foreign keys on purpose: history outlives deleted quests, projects and areas. */
@Entity(
    tableName = "activity_logs",
    indices = [Index("epochDay"), Index("questId"), Index("projectId"), Index("branchId"), Index(value = ["externalId"], unique = true)],
)
data class LogEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val timestamp: Long,
    val epochDay: Long,
    val source: String,
    val title: String,
    val questId: Long?,
    val projectId: Long?,
    val branchId: Long?,
    val subskillId: Long?,
    val tier: String?,
    val amount: Double?,
    val unit: String,
    val durationSeconds: Long,
    val xp: Int,
    val breakdownJson: String,
    val note: String,
    val externalId: String?,
    val comeback: Boolean,
    /** Schema 2: how the activity was started (SessionOrigin name). */
    @ColumnInfo(defaultValue = "'SELF'") val origin: String = "SELF",
)

@Entity(tableName = "unlocked_achievements", indices = [Index("sourceLogId")])
data class UnlockedEntity(
    @PrimaryKey val key: String,
    val unlockedAt: Long,
    /** The log that triggered the unlock (removed again if that log is undone). */
    val sourceLogId: Long?,
)

@Entity(tableName = "custom_achievements")
data class CustomAchievementEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val title: String,
    val description: String,
    val iconKey: String,
    val rarity: String,
    val metric: String,
    val target: Int,
    val refId: Long?,
    val manualDoneAt: Long?,
    val createdAt: Long,
)

@Entity(tableName = "profile")
data class ProfileEntity(
    @PrimaryKey val id: Int = 1,
    val name: String,
    val avatarPath: String?,
    val avatarHue: Float,
    val createdAt: Long,
)

@Entity(tableName = "day_states")
data class DayStateEntity(
    @PrimaryKey val epochDay: Long,
    val state: String,
    val customText: String,
)

/** Schema 2: the personal "why" journal of a quest or project. No foreign keys: kept simple and safe. */
@Entity(tableName = "journals", primaryKeys = ["targetType", "targetId"])
data class JournalEntity(
    val targetType: String,
    val targetId: Long,
    val why: String,
    val love: String,
    val experience: String,
    val updatedAt: Long,
)

/** Schema 2: optional reflections after an activity. */
@Entity(tableName = "reflections", indices = [Index("epochDay"), Index("questId")])
data class ReflectionEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val timestamp: Long,
    val epochDay: Long,
    val questId: Long?,
    val projectId: Long?,
    val sessionStartedAt: Long,
    val tags: String,
    val discovered: String,
    val feeling: String,
    val memorable: Boolean,
)

/** Schema 2: shared moments and life celebrations. */
@Entity(tableName = "experiences", indices = [Index("epochDay")])
data class ExperienceEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val kind: String,
    val epochDay: Long,
    val title: String,
    val people: String,
    val note: String,
    val branchId: Long?,
    val projectId: Long?,
    val createdAt: Long,
)

/** Schema 2: accepted / set-aside suggestions (the recommender's only learning signal). */
@Entity(tableName = "rec_feedback", indices = [Index("timestamp")])
data class RecFeedbackEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val type: String,
    val questId: Long?,
    val action: String,
    val timestamp: Long,
)

/** Schema 3: regeneration — one row per night (wake is null while the night is open). */
@Entity(tableName = "sleep_log", indices = [Index("bedtime")])
data class SleepEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val bedtime: Long,
    val wake: Long?,
    val windDown: Boolean,
)
