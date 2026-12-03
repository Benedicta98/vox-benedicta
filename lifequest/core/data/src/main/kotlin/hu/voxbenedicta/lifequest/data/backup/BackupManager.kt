package hu.voxbenedicta.lifequest.data.backup

import androidx.room.withTransaction
import hu.voxbenedicta.lifequest.data.db.DayStateEntity
import hu.voxbenedicta.lifequest.data.db.LifeDatabase
import hu.voxbenedicta.lifequest.data.db.ProfileEntity
import hu.voxbenedicta.lifequest.data.db.UnlockedEntity
import hu.voxbenedicta.lifequest.data.db.toDomain
import hu.voxbenedicta.lifequest.data.db.toEntity
import hu.voxbenedicta.lifequest.data.media.ImageStore
import hu.voxbenedicta.lifequest.data.settings.SettingsRepository
import hu.voxbenedicta.lifequest.data.util.TimeSource
import hu.voxbenedicta.lifequest.domain.achievement.LifeProgress
import hu.voxbenedicta.lifequest.domain.backup.BackupCodec
import hu.voxbenedicta.lifequest.domain.backup.BackupFile
import hu.voxbenedicta.lifequest.domain.backup.BranchB
import hu.voxbenedicta.lifequest.domain.backup.CustomAchB
import hu.voxbenedicta.lifequest.domain.backup.DayStateB
import hu.voxbenedicta.lifequest.domain.backup.ExperienceB
import hu.voxbenedicta.lifequest.domain.backup.FeedbackB
import hu.voxbenedicta.lifequest.domain.backup.SleepB
import hu.voxbenedicta.lifequest.domain.backup.JournalB
import hu.voxbenedicta.lifequest.domain.backup.ReflectionB
import hu.voxbenedicta.lifequest.data.db.ExperienceEntity
import hu.voxbenedicta.lifequest.data.db.JournalEntity
import hu.voxbenedicta.lifequest.data.db.RecFeedbackEntity
import hu.voxbenedicta.lifequest.data.db.SleepEntity
import hu.voxbenedicta.lifequest.data.db.ReflectionEntity
import hu.voxbenedicta.lifequest.domain.engage.SessionOrigin
import hu.voxbenedicta.lifequest.domain.backup.LogB
import hu.voxbenedicta.lifequest.domain.backup.MilestoneB
import hu.voxbenedicta.lifequest.domain.backup.ProfileB
import hu.voxbenedicta.lifequest.domain.backup.ProjectB
import hu.voxbenedicta.lifequest.domain.backup.QuestB
import hu.voxbenedicta.lifequest.domain.backup.SubSkillB
import hu.voxbenedicta.lifequest.domain.backup.UnlockedB
import hu.voxbenedicta.lifequest.domain.export.CsvExporter
import hu.voxbenedicta.lifequest.domain.model.ActivityLog
import hu.voxbenedicta.lifequest.domain.model.BranchTemplate
import hu.voxbenedicta.lifequest.domain.model.CustomAchievement
import hu.voxbenedicta.lifequest.domain.model.CustomMetric
import hu.voxbenedicta.lifequest.domain.model.HabitStage
import hu.voxbenedicta.lifequest.domain.model.LogSource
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
import hu.voxbenedicta.lifequest.domain.model.TimeOfDay
import hu.voxbenedicta.lifequest.domain.model.parseEnum
import hu.voxbenedicta.lifequest.domain.quest.CompletionIndex
import hu.voxbenedicta.lifequest.domain.quest.ProjectLogic
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.time.Instant
import java.time.format.DateTimeFormatter

data class AutoBackupInfo(val file: File, val createdAt: Long, val sizeBytes: Long)

class BackupManager(
    private val db: LifeDatabase,
    private val settings: SettingsRepository,
    private val images: ImageStore,
    private val time: TimeSource,
    private val dir: File,
    private val appVersion: String,
) {
    private val mutex = Mutex()

    suspend fun create(includeImages: Boolean = true): BackupFile = withContext(Dispatchers.IO) {
        val profile = db.meta().profile()
        BackupFile(
            exportedAt = time.now(),
            appVersion = appVersion,
            profile = profile?.let { ProfileB(it.name, if (includeImages) images.readBase64(it.avatarPath) else null, it.avatarHue, it.createdAt) },
            branches = db.branches().all().map { BranchB(it.id, it.name, it.description, it.iconKey, it.hue, it.template, it.sortOrder, it.archived, it.createdAt) },
            subskills = db.branches().allSub().map { SubSkillB(it.id, it.branchId, it.name, it.templateKey, it.sortOrder) },
            quests = db.quests().all().map { it.toDomain() }.map { q ->
                QuestB(
                    q.id, q.title, q.description, q.kind.name, q.branchId, q.subskillId, q.projectId, q.iconKey, q.xpReward, q.estimatedMinutes,
                    q.unit.name, q.customUnit, q.tiers, q.xpPerUnit, q.frequency, q.deadlineEpochDay, q.difficulty, q.archived, q.sortOrder,
                    q.createdAt, q.updatedAt, q.timeOfDay.name, q.reminderMinuteOfDay, q.triggerText, q.anchorQuestId, q.rewardText, q.note, q.stage.name,
                    q.favorite,
                )
            },
            projects = db.projects().all().map { p ->
                ProjectB(
                    p.id, p.title, p.description, p.branchId, p.iconKey, if (includeImages) images.readBase64(p.coverPath) else null, p.unit,
                    p.customUnit, p.targetAmount, p.manualPercent, p.notes, p.status, p.createdAt, p.completedAt, p.sortOrder,
                )
            },
            milestones = db.projects().allMilestones().map { MilestoneB(it.id, it.projectId, it.title, it.done, it.doneAt, it.sortOrder) },
            logs = db.logs().all().map { it.toDomain() }.map { l ->
                LogB(
                    l.id, l.timestamp, l.epochDay, l.source.name, l.title, l.questId, l.projectId, l.branchId, l.subskillId, l.tier?.name,
                    l.amount, l.unit.name, l.durationSeconds, l.xp, l.breakdown, l.note, l.externalId, l.comeback, l.origin.name,
                )
            },
            achievements = db.meta().unlocked().map { UnlockedB(it.key, it.unlockedAt) },
            customAchievements = db.meta().custom().map { CustomAchB(it.id, it.title, it.description, it.iconKey, it.rarity, it.metric, it.target, it.refId, it.manualDoneAt, it.createdAt) },
            dayStates = db.meta().dayStates().map { DayStateB(it.epochDay, it.state, it.customText) },
            settings = settings.current,
            journals = db.engage().journals().map { JournalB(it.targetType, it.targetId, it.why, it.love, it.experience, it.updatedAt) },
            reflections = db.engage().reflections().map { ReflectionB(it.id, it.timestamp, it.epochDay, it.questId, it.projectId, it.sessionStartedAt, it.tags, it.discovered, it.feeling, it.memorable) },
            experiences = db.engage().experiences().map { ExperienceB(it.id, it.kind, it.epochDay, it.title, it.people, it.note, it.branchId, it.projectId, it.createdAt) },
            feedback = db.engage().feedback().map { FeedbackB(it.id, it.type, it.questId, it.action, it.timestamp) },
            sleeps = db.regen().all().map { SleepB(it.id, it.bedtime, it.wake, it.windDown) },
        )
    }

    suspend fun exportJson(out: OutputStream) = withContext(Dispatchers.IO) {
        out.bufferedWriter(Charsets.UTF_8).use { it.write(BackupCodec.encode(create())) }
    }

    suspend fun importJson(input: InputStream, restoreSettings: Boolean = true) {
        val text = withContext(Dispatchers.IO) { input.bufferedReader(Charsets.UTF_8).use { it.readText() } }
        restore(BackupCodec.decode(text), restoreSettings)
    }

    /** Replaces all data. A safety snapshot of the current state is written first. */
    suspend fun restore(f: BackupFile, restoreSettings: Boolean = true) = mutex.withLock {
        BackupCodec.validate(f)
        if (db.logs().count() > 0 || db.quests().all().isNotEmpty()) writeSnapshotLocked("pre-restore")
        val oldImages = (db.projects().all().mapNotNull { it.coverPath } + listOfNotNull(db.meta().profile()?.avatarPath))
        withContext(Dispatchers.IO) {
            db.withTransaction {
                db.meta().deleteAllUnlocked(); db.meta().deleteAllCustom(); db.meta().deleteAllDayStates()
                db.engage().deleteAllJournals(); db.engage().deleteAllReflections(); db.engage().deleteAllExperiences(); db.engage().deleteAllFeedback()
                db.regen().deleteAll()
                db.logs().deleteAll(); db.quests().deleteAll(); db.projects().deleteAll(); db.branches().deleteAll()

                db.branches().insertAll(f.branches.map {
                    SkillBranch(it.id, it.name, it.description, it.iconKey, it.hue, it.template?.let { t -> BranchTemplate.entries.firstOrNull { e -> e.name == t } }, it.sortOrder, it.archived, it.createdAt).toEntity()
                })
                db.branches().insertAllSub(f.subskills.map { SubSkill(it.id, it.branchId, it.name, it.templateKey, it.sortOrder).toEntity() })
                db.projects().insertAll(f.projects.map {
                    Project(
                        it.id, it.title, it.description, it.branchId, it.iconKey, images.writeBase64(it.coverBase64), parseEnum(it.unit, QuantityUnit.NONE),
                        it.customUnit, it.targetAmount, it.manualPercent, it.notes, parseEnum(it.status, ProjectStatus.ACTIVE), it.createdAt, it.completedAt, it.sortOrder,
                    ).toEntity()
                })
                db.projects().insertAllMilestones(f.milestones.map { ProjectMilestone(it.id, it.projectId, it.title, it.done, it.doneAt, it.sortOrder).toEntity() })
                db.quests().insertAll(f.quests.map { q ->
                    Quest(
                        q.id, q.title, q.description, parseEnum(q.kind, QuestKind.REPEATING), q.branchId, q.subskillId, q.projectId, q.iconKey, q.xpReward,
                        q.estimatedMinutes, parseEnum(q.unit, QuantityUnit.NONE), q.customUnit, q.tiers, q.xpPerUnit, q.frequency, q.deadlineEpochDay,
                        q.difficulty, q.archived, q.sortOrder, q.createdAt, q.updatedAt, parseEnum(q.timeOfDay, TimeOfDay.ANY), q.reminderMinuteOfDay,
                        q.triggerText, q.anchorQuestId, q.rewardText, q.note, parseEnum(q.stage, HabitStage.NEW), q.favorite,
                    ).toEntity()
                })
                db.logs().insertAll(f.logs.map { l ->
                    ActivityLog(
                        l.id, l.timestamp, l.epochDay, parseEnum(l.source, LogSource.QUEST), l.title, l.questId, l.projectId, l.branchId, l.subskillId,
                        l.tier?.let { t -> Tier.entries.firstOrNull { it.name == t } }, l.amount, parseEnum(l.unit, QuantityUnit.NONE), l.durationSeconds,
                        l.xp, l.breakdown, l.note, l.externalId, l.comeback, SessionOrigin.parse(l.origin),
                    ).toEntity()
                })
                db.meta().insertUnlocked(f.achievements.map { UnlockedEntity(it.key, it.unlockedAt, null) })
                db.meta().insertAllCustom(f.customAchievements.map {
                    CustomAchievement(it.id, it.title, it.description, it.iconKey, parseEnum(it.rarity, Rarity.RARE), parseEnum(it.metric, CustomMetric.MANUAL), it.target, it.refId, it.manualDoneAt, it.createdAt).toEntity()
                })
                db.meta().insertAllDayStates(f.dayStates.map { DayStateEntity(it.epochDay, it.state, it.customText) })
                db.engage().insertAllJournals(f.journals.map { JournalEntity(it.targetType, it.targetId, it.why, it.love, it.experience, it.updatedAt) })
                db.engage().insertAllReflections(f.reflections.map { ReflectionEntity(it.id, it.timestamp, it.epochDay, it.questId, it.projectId, it.sessionStartedAt, it.tags, it.discovered, it.feeling, it.memorable) })
                db.engage().insertAllExperiences(f.experiences.map { ExperienceEntity(it.id, it.kind, it.epochDay, it.title, it.people, it.note, it.branchId, it.projectId, it.createdAt) })
                db.engage().insertAllFeedback(f.feedback.map { RecFeedbackEntity(it.id, it.type, it.questId, it.action, it.timestamp) })
                db.regen().insertAll(f.sleeps.map { SleepEntity(it.id, it.bedtime, it.wake, it.windDown) })
                val p = f.profile
                db.meta().upsertProfile(ProfileEntity(1, p?.name ?: "", images.writeBase64(p?.avatarBase64), p?.avatarHue ?: 42f, p?.createdAt ?: time.now()))
            }
            oldImages.forEach { images.delete(it) }
        }
        if (restoreSettings) f.settings?.let { settings.replace(it) }
    }

    // ---- Automatic snapshots ------------------------------------------------------------

    suspend fun autoBackupIfDue(force: Boolean = false): File? = mutex.withLock {
        if (!force && !settings.current.autoBackupEnabled) return@withLock null
        if (!force && time.now() - settings.getLong(KEY_LAST, 0) < INTERVAL_MS) return@withLock null
        if (db.logs().count() == 0 && db.quests().all().isEmpty()) return@withLock null
        writeSnapshotLocked("auto")
    }

    private suspend fun writeSnapshotLocked(prefix: String): File = withContext(Dispatchers.IO) {
        dir.mkdirs()
        val stamp = DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss").format(Instant.ofEpochMilli(time.now()).atZone(time.zone()))
        val file = File(dir, "$prefix-$stamp.json")
        val tmp = File(dir, file.name + ".tmp")
        tmp.writeText(BackupCodec.encode(create()), Charsets.UTF_8)
        if (!tmp.renameTo(file)) { file.writeText(tmp.readText()); tmp.delete() }
        settings.putLong(KEY_LAST, time.now())
        (dir.listFiles { f -> f.name.endsWith(".json") } ?: emptyArray()).sortedByDescending { it.lastModified() }.drop(MAX).forEach { it.delete() }
        file
    }

    fun snapshots(): List<AutoBackupInfo> = (dir.listFiles { f -> f.name.endsWith(".json") } ?: emptyArray())
        .sortedByDescending { it.lastModified() }.map { AutoBackupInfo(it, it.lastModified(), it.length()) }

    suspend fun restoreSnapshot(file: File) {
        val text = withContext(Dispatchers.IO) { file.readText() }
        restore(BackupCodec.decode(text), restoreSettings = false)
    }

    // ---- CSV ------------------------------------------------------------------------------

    suspend fun exportLogCsv(out: OutputStream) = withContext(Dispatchers.IO) {
        val names = db.branches().all().associate { it.id to it.name }
        out.bufferedWriter(Charsets.UTF_8).use { it.write(CsvExporter.activityLog(db.logs().all().map { l -> l.toDomain() }, names, time.zone())) }
    }

    suspend fun exportQuestCsv(out: OutputStream) = withContext(Dispatchers.IO) {
        val names = db.branches().all().associate { it.id to it.name }
        val quests = db.quests().all().map { it.toDomain() }
        val logs = db.logs().all().map { it.toDomain() }
        val p = LifeProgress.compute(logs, quests, emptyList())
        out.bufferedWriter(Charsets.UTF_8).use { it.write(CsvExporter.quests(quests, names, p.questCompletions, p.questXp)) }
    }

    suspend fun exportProjectCsv(out: OutputStream) = withContext(Dispatchers.IO) {
        val names = db.branches().all().associate { it.id to it.name }
        val projects = db.projects().all().map { it.toDomain() }
        val quests = db.quests().all().map { it.toDomain() }
        val milestones = db.projects().allMilestones().map { it.toDomain() }
        val logs = db.logs().all().map { it.toDomain() }
        val comp = CompletionIndex.build(logs, time.today())
        val percent = projects.associate { p ->
            p.id to ProjectLogic.progress(p, quests.filter { it.projectId == p.id }, milestones.filter { it.projectId == p.id }, comp, logs.filter { it.projectId == p.id }).percent
        }
        out.bufferedWriter(Charsets.UTF_8).use { it.write(CsvExporter.projects(projects, percent, names)) }
    }

    suspend fun exportJournalCsv(out: OutputStream) = withContext(Dispatchers.IO) {
        val quests = db.quests().all().associate { it.id to it.title }
        val projects = db.projects().all().associate { it.id to it.title }
        val e = db.engage()
        out.bufferedWriter(Charsets.UTF_8).use {
            it.write(CsvExporter.journal(e.journals().map { j -> j.toDomain() }, e.reflections().map { r -> r.toDomain() }, e.experiences().map { x -> x.toDomain() }, quests, projects, time.zone()))
        }
    }

    companion object {
        const val INTERVAL_MS = 12L * 3600 * 1000
        const val MAX = 10
        private const val KEY_LAST = "backup.last"
    }
}
