package hu.voxbenedicta.lifequest.domain.backup

import hu.voxbenedicta.lifequest.domain.model.Frequency
import hu.voxbenedicta.lifequest.domain.model.Tiers
import hu.voxbenedicta.lifequest.domain.model.XpPart
import hu.voxbenedicta.lifequest.domain.settings.AppSettings
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json

/**
 * Self-contained JSON backup. Enums are stored by name and ids are kept, so a restore
 * reproduces every link (quest → branch, habit → anchor, log → quest/project).
 */
@Serializable
data class BackupFile(
    val format: String = FORMAT,
    val version: Int = VERSION,
    val exportedAt: Long,
    val appVersion: String = "",
    val profile: ProfileB? = null,
    val branches: List<BranchB> = emptyList(),
    val subskills: List<SubSkillB> = emptyList(),
    val quests: List<QuestB> = emptyList(),
    val projects: List<ProjectB> = emptyList(),
    val milestones: List<MilestoneB> = emptyList(),
    val logs: List<LogB> = emptyList(),
    val achievements: List<UnlockedB> = emptyList(),
    val customAchievements: List<CustomAchB> = emptyList(),
    val dayStates: List<DayStateB> = emptyList(),
    val settings: AppSettings? = null,
    // ---- version 2 ----
    val journals: List<JournalB> = emptyList(),
    val reflections: List<ReflectionB> = emptyList(),
    val experiences: List<ExperienceB> = emptyList(),
    val feedback: List<FeedbackB> = emptyList(),
    // ---- version 3 ----
    val sleeps: List<SleepB> = emptyList(),
) {
    companion object {
        const val FORMAT = "lifequest-backup"
        const val VERSION = 3
    }
}

@Serializable data class JournalB(val targetType: String, val targetId: Long, val why: String = "", val love: String = "", val experience: String = "", val updatedAt: Long = 0)
@Serializable data class ReflectionB(
    val id: Long, val timestamp: Long, val epochDay: Long, val questId: Long? = null, val projectId: Long? = null, val sessionStartedAt: Long = 0,
    val tags: String = "", val discovered: String = "", val feeling: String = "", val memorable: Boolean = false,
)
@Serializable data class ExperienceB(
    val id: Long, val kind: String, val epochDay: Long, val title: String, val people: String = "", val note: String = "",
    val branchId: Long? = null, val projectId: Long? = null, val createdAt: Long = 0,
)
@Serializable data class SleepB(val id: Long, val bedtime: Long, val wake: Long? = null, val windDown: Boolean = false)
@Serializable data class FeedbackB(val id: Long, val type: String, val questId: Long? = null, val action: String, val timestamp: Long)

@Serializable data class ProfileB(val name: String = "", val avatarBase64: String? = null, val avatarHue: Float = 42f, val createdAt: Long = 0)
@Serializable data class BranchB(val id: Long, val name: String, val description: String = "", val iconKey: String, val hue: Float, val template: String? = null, val sortOrder: Int = 0, val archived: Boolean = false, val createdAt: Long = 0)
@Serializable data class SubSkillB(val id: Long, val branchId: Long, val name: String, val templateKey: String? = null, val sortOrder: Int = 0)
@Serializable data class QuestB(
    val id: Long, val title: String, val description: String = "", val kind: String, val branchId: Long? = null, val subskillId: Long? = null,
    val projectId: Long? = null, val iconKey: String = "star", val xpReward: Int? = null, val estimatedMinutes: Int? = null,
    val unit: String = "NONE", val customUnit: String = "", val tiers: Tiers = Tiers(), val xpPerUnit: Double = 0.0,
    val frequency: Frequency = Frequency(), val deadlineEpochDay: Long? = null, val difficulty: Int = 2, val archived: Boolean = false,
    val sortOrder: Int = 0, val createdAt: Long = 0, val updatedAt: Long = 0, val timeOfDay: String = "ANY", val reminderMinuteOfDay: Int? = null,
    val triggerText: String = "", val anchorQuestId: Long? = null, val rewardText: String = "", val note: String = "", val stage: String = "NEW",
    val favorite: Boolean = false,
)
@Serializable data class ProjectB(
    val id: Long, val title: String, val description: String = "", val branchId: Long? = null, val iconKey: String = "flag",
    val coverBase64: String? = null, val unit: String = "NONE", val customUnit: String = "", val targetAmount: Double? = null,
    val manualPercent: Int = 0, val notes: String = "", val status: String = "ACTIVE", val createdAt: Long = 0, val completedAt: Long? = null, val sortOrder: Int = 0,
)
@Serializable data class MilestoneB(val id: Long, val projectId: Long, val title: String, val done: Boolean = false, val doneAt: Long? = null, val sortOrder: Int = 0)
@Serializable data class LogB(
    val id: Long, val timestamp: Long, val epochDay: Long, val source: String, val title: String, val questId: Long? = null,
    val projectId: Long? = null, val branchId: Long? = null, val subskillId: Long? = null, val tier: String? = null, val amount: Double? = null,
    val unit: String = "NONE", val durationSeconds: Long = 0, val xp: Int, val breakdown: List<XpPart> = emptyList(), val note: String = "",
    val externalId: String? = null, val comeback: Boolean = false, val origin: String = "SELF",
)
@Serializable data class UnlockedB(val key: String, val unlockedAt: Long)
@Serializable data class CustomAchB(val id: Long, val title: String, val description: String = "", val iconKey: String = "trophy", val rarity: String = "RARE", val metric: String, val target: Int, val refId: Long? = null, val manualDoneAt: Long? = null, val createdAt: Long = 0)
@Serializable data class DayStateB(val epochDay: Long, val state: String, val customText: String = "")

class BackupFormatException(message: String, cause: Throwable? = null) : Exception(message, cause)

object BackupCodec {
    val json = Json { ignoreUnknownKeys = true; encodeDefaults = true; explicitNulls = false }

    fun encode(file: BackupFile): String = json.encodeToString(BackupFile.serializer(), file)

    fun decode(text: String): BackupFile {
        val f = try {
            json.decodeFromString(BackupFile.serializer(), text)
        } catch (e: SerializationException) {
            throw BackupFormatException("Not a LifeQuest backup", e)
        } catch (e: IllegalArgumentException) {
            throw BackupFormatException("Not a LifeQuest backup", e)
        }
        validate(f)
        return f
    }

    fun validate(f: BackupFile) {
        if (f.format != BackupFile.FORMAT) throw BackupFormatException("Unknown format ${f.format}")
        if (f.version > BackupFile.VERSION) throw BackupFormatException("Backup is newer than this app")
        fun <T> unique(items: List<T>, id: (T) -> Long, what: String): Set<Long> {
            val s = HashSet<Long>()
            for (i in items) if (!s.add(id(i))) throw BackupFormatException("Duplicate $what id ${id(i)}")
            return s
        }
        val branches = unique(f.branches, { it.id }, "branch")
        val quests = unique(f.quests, { it.id }, "quest")
        val projects = unique(f.projects, { it.id }, "project")
        unique(f.subskills, { it.id }, "subskill")
        unique(f.logs, { it.id }, "log")
        for (s in f.subskills) if (s.branchId !in branches) throw BackupFormatException("Sub-skill ${s.id} has no branch")
        for (m in f.milestones) if (m.projectId !in projects) throw BackupFormatException("Milestone ${m.id} has no project")
        for (q in f.quests) {
            if (q.branchId != null && q.branchId !in branches) throw BackupFormatException("Quest ${q.id} refers to a missing branch")
            if (q.projectId != null && q.projectId !in projects) throw BackupFormatException("Quest ${q.id} refers to a missing project")
        }
        val ext = HashSet<String>()
        for (l in f.logs) {
            if (l.xp < 0) throw BackupFormatException("Negative XP in log ${l.id}")
            if (l.externalId != null && !ext.add(l.externalId)) throw BackupFormatException("Duplicate external activity ${l.externalId}")
            if (l.questId != null && l.questId !in quests) throw BackupFormatException("Log ${l.id} refers to a missing quest")
        }
        unique(f.reflections, { it.id }, "reflection")
        unique(f.experiences, { it.id }, "experience")
        val journalKeys = HashSet<String>()
        for (j in f.journals) if (!journalKeys.add("${j.targetType}:${j.targetId}")) throw BackupFormatException("Duplicate journal ${j.targetType}:${j.targetId}")
    }
}
