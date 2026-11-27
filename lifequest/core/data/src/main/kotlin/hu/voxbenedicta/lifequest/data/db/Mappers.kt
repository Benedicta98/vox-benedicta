package hu.voxbenedicta.lifequest.data.db

import hu.voxbenedicta.lifequest.domain.engage.ExperienceKind
import hu.voxbenedicta.lifequest.domain.engage.FeedbackAction
import hu.voxbenedicta.lifequest.domain.engage.JournalTarget
import hu.voxbenedicta.lifequest.domain.engage.LifeExperience
import hu.voxbenedicta.lifequest.domain.engage.PersonalJournal
import hu.voxbenedicta.lifequest.domain.engage.RecFeedback
import hu.voxbenedicta.lifequest.domain.engage.RecType
import hu.voxbenedicta.lifequest.domain.engage.Reflection
import hu.voxbenedicta.lifequest.domain.engage.ReflectionTag
import hu.voxbenedicta.lifequest.domain.engage.SessionOrigin
import hu.voxbenedicta.lifequest.domain.model.ActivityLog
import hu.voxbenedicta.lifequest.domain.model.BranchTemplate
import hu.voxbenedicta.lifequest.domain.model.CustomAchievement
import hu.voxbenedicta.lifequest.domain.model.CustomMetric
import hu.voxbenedicta.lifequest.domain.model.DailyState
import hu.voxbenedicta.lifequest.domain.model.DayState
import hu.voxbenedicta.lifequest.domain.model.Frequency
import hu.voxbenedicta.lifequest.domain.model.HabitStage
import hu.voxbenedicta.lifequest.domain.model.LogSource
import hu.voxbenedicta.lifequest.domain.model.Profile
import hu.voxbenedicta.lifequest.domain.model.Project
import hu.voxbenedicta.lifequest.domain.model.ProjectMilestone
import hu.voxbenedicta.lifequest.domain.model.ProjectStatus
import hu.voxbenedicta.lifequest.domain.model.QuantityUnit
import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.domain.model.QuestKind
import hu.voxbenedicta.lifequest.domain.model.Rarity
import hu.voxbenedicta.lifequest.domain.model.SkillBranch
import hu.voxbenedicta.lifequest.domain.model.SubSkill
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.domain.model.Tiers
import hu.voxbenedicta.lifequest.domain.model.TimeOfDay
import hu.voxbenedicta.lifequest.domain.model.UnlockedAchievement
import hu.voxbenedicta.lifequest.domain.model.XpPart
import hu.voxbenedicta.lifequest.domain.model.parseEnum
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json

internal val dbJson = Json { ignoreUnknownKeys = true; encodeDefaults = true }

private fun tiersFrom(s: String): Tiers = runCatching { dbJson.decodeFromString(Tiers.serializer(), s) }.getOrDefault(Tiers())
private fun freqFrom(s: String): Frequency = runCatching { dbJson.decodeFromString(Frequency.serializer(), s) }.getOrDefault(Frequency())
private val partsSer = ListSerializer(XpPart.serializer())
fun partsFrom(s: String): List<XpPart> = runCatching { dbJson.decodeFromString(partsSer, s) }.getOrDefault(emptyList())
fun partsTo(p: List<XpPart>): String = dbJson.encodeToString(partsSer, p)

fun BranchEntity.toDomain() = SkillBranch(id, name, description, iconKey, hue, template?.let { t -> BranchTemplate.entries.firstOrNull { it.name == t } }, sortOrder, archived, createdAt)
fun SkillBranch.toEntity() = BranchEntity(id, name, description, iconKey, hue, template?.name, sortOrder, archived, createdAt)
fun SubSkillEntity.toDomain() = SubSkill(id, branchId, name, templateKey, sortOrder)
fun SubSkill.toEntity() = SubSkillEntity(id, branchId, name, templateKey, sortOrder)

fun QuestEntity.toDomain() = Quest(
    id = id, title = title, description = description, kind = parseEnum(kind, QuestKind.REPEATING), branchId = branchId,
    subskillId = subskillId, projectId = projectId, iconKey = iconKey, xpReward = xpReward, estimatedMinutes = estimatedMinutes,
    unit = parseEnum(unit, QuantityUnit.NONE), customUnit = customUnit, tiers = tiersFrom(tiersJson), xpPerUnit = xpPerUnit,
    frequency = freqFrom(frequencyJson), deadlineEpochDay = deadlineEpochDay, difficulty = difficulty, archived = archived,
    sortOrder = sortOrder, createdAt = createdAt, updatedAt = updatedAt, timeOfDay = parseEnum(timeOfDay, TimeOfDay.ANY),
    reminderMinuteOfDay = reminderMinuteOfDay, triggerText = triggerText, anchorQuestId = anchorQuestId,
    rewardText = rewardText, note = note, stage = parseEnum(stage, HabitStage.NEW), favorite = favorite,
)

fun Quest.toEntity() = QuestEntity(
    id, title, description, kind.name, branchId, subskillId, projectId, iconKey, xpReward, estimatedMinutes, unit.name, customUnit,
    dbJson.encodeToString(Tiers.serializer(), tiers), xpPerUnit, dbJson.encodeToString(Frequency.serializer(), frequency),
    deadlineEpochDay, difficulty, archived, sortOrder, createdAt, updatedAt, timeOfDay.name, reminderMinuteOfDay, triggerText,
    anchorQuestId, rewardText, note, stage.name, favorite,
)

fun ProjectEntity.toDomain() = Project(
    id, title, description, branchId, iconKey, coverPath, parseEnum(unit, QuantityUnit.NONE), customUnit, targetAmount, manualPercent,
    notes, parseEnum(status, ProjectStatus.ACTIVE), createdAt, completedAt, sortOrder,
)
fun Project.toEntity() = ProjectEntity(
    id, title, description, branchId, iconKey, coverPath, unit.name, customUnit, targetAmount, manualPercent, notes, status.name,
    createdAt, completedAt, sortOrder,
)
fun MilestoneEntity.toDomain() = ProjectMilestone(id, projectId, title, done, doneAt, sortOrder)
fun ProjectMilestone.toEntity() = MilestoneEntity(id, projectId, title, done, doneAt, sortOrder)

fun LogEntity.toDomain() = ActivityLog(
    id, timestamp, epochDay, parseEnum(source, LogSource.QUEST), title, questId, projectId, branchId, subskillId,
    tier?.let { t -> Tier.entries.firstOrNull { it.name == t } }, amount, parseEnum(unit, QuantityUnit.NONE), durationSeconds, xp,
    partsFrom(breakdownJson), note, externalId, comeback, SessionOrigin.parse(origin),
)
fun ActivityLog.toEntity() = LogEntity(
    id, timestamp, epochDay, source.name, title, questId, projectId, branchId, subskillId, tier?.name, amount, unit.name,
    durationSeconds, xp.coerceAtLeast(0), partsTo(breakdown), note, externalId, comeback, origin.name,
)

fun UnlockedEntity.toDomain() = UnlockedAchievement(key, unlockedAt)
fun CustomAchievementEntity.toDomain() = CustomAchievement(
    id, title, description, iconKey, parseEnum(rarity, Rarity.RARE), parseEnum(metric, CustomMetric.MANUAL), target, refId, manualDoneAt, createdAt,
)
fun CustomAchievement.toEntity() = CustomAchievementEntity(id, title, description, iconKey, rarity.name, metric.name, target, refId, manualDoneAt, createdAt)
fun ProfileEntity.toDomain() = Profile(name, avatarPath, avatarHue, createdAt)
fun DayStateEntity.toDomain() = DayState(epochDay, parseEnum(state, DailyState.NORMAL), customText)

fun JournalEntity.toDomain() = PersonalJournal(parseEnum(targetType, JournalTarget.QUEST), targetId, why, love, experience, updatedAt)
fun PersonalJournal.toEntity() = JournalEntity(target.name, targetId, why, love, experience, updatedAt)

fun ReflectionEntity.toDomain() = Reflection(id, timestamp, epochDay, questId, projectId, sessionStartedAt, ReflectionTag.parseSet(tags), discovered, feeling, memorable)
fun Reflection.toEntity() = ReflectionEntity(id, timestamp, epochDay, questId, projectId, sessionStartedAt, ReflectionTag.encode(tags), discovered, feeling, memorable)

fun ExperienceEntity.toDomain() = LifeExperience(id, ExperienceKind.parse(kind), epochDay, title, people, note, branchId, projectId, createdAt)
fun LifeExperience.toEntity() = ExperienceEntity(id, kind.name, epochDay, title, people, note, branchId, projectId, createdAt)

fun RecFeedbackEntity.toDomain() = RecFeedback(id, parseEnum(type, RecType.CONTINUE), questId, parseEnum(action, FeedbackAction.DISMISSED), timestamp)
fun RecFeedback.toEntity() = RecFeedbackEntity(id, type.name, questId, action.name, timestamp)
