package hu.voxbenedicta.lifequest.data.repo

import androidx.room.withTransaction
import hu.voxbenedicta.lifequest.data.db.DayStateEntity
import hu.voxbenedicta.lifequest.data.db.LifeDatabase
import hu.voxbenedicta.lifequest.data.db.ProfileEntity
import hu.voxbenedicta.lifequest.data.db.UnlockedEntity
import hu.voxbenedicta.lifequest.data.db.toDomain
import hu.voxbenedicta.lifequest.data.db.toEntity
import hu.voxbenedicta.lifequest.data.settings.SettingsRepository
import hu.voxbenedicta.lifequest.data.util.TimeSource
import hu.voxbenedicta.lifequest.domain.achievement.AchievementEvaluator
import hu.voxbenedicta.lifequest.domain.achievement.LifeProgress
import hu.voxbenedicta.lifequest.domain.defaults.DefaultContent
import hu.voxbenedicta.lifequest.domain.engage.FeedbackAction
import hu.voxbenedicta.lifequest.domain.engage.JournalTarget
import hu.voxbenedicta.lifequest.domain.engage.LifeExperience
import hu.voxbenedicta.lifequest.domain.engage.PersonalJournal
import hu.voxbenedicta.lifequest.domain.engage.RecFeedback
import hu.voxbenedicta.lifequest.domain.engage.RecType
import hu.voxbenedicta.lifequest.domain.engage.Reflection
import hu.voxbenedicta.lifequest.domain.engage.SessionOrigin
import hu.voxbenedicta.lifequest.domain.habit.Comeback
import hu.voxbenedicta.lifequest.domain.habit.HabitChains
import hu.voxbenedicta.lifequest.domain.habit.HabitMilestones
import hu.voxbenedicta.lifequest.domain.integration.RepertoireImport
import hu.voxbenedicta.lifequest.domain.model.ActivityLog
import hu.voxbenedicta.lifequest.domain.model.BranchTemplate
import hu.voxbenedicta.lifequest.domain.model.CustomAchievement
import hu.voxbenedicta.lifequest.domain.model.DailyState
import hu.voxbenedicta.lifequest.domain.model.DayState
import hu.voxbenedicta.lifequest.domain.model.LogSource
import hu.voxbenedicta.lifequest.domain.model.Profile
import hu.voxbenedicta.lifequest.domain.model.Project
import hu.voxbenedicta.lifequest.domain.model.ProjectMilestone
import hu.voxbenedicta.lifequest.domain.model.ProjectStatus
import hu.voxbenedicta.lifequest.domain.model.QuantityUnit
import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.domain.model.SkillBranch
import hu.voxbenedicta.lifequest.domain.model.SubSkill
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.domain.model.UnlockedAchievement
import hu.voxbenedicta.lifequest.domain.model.XpPart
import hu.voxbenedicta.lifequest.domain.model.XpPartKind
import hu.voxbenedicta.lifequest.domain.quest.CompletionIndex
import hu.voxbenedicta.lifequest.domain.quest.DuplicateGuard
import hu.voxbenedicta.lifequest.domain.xp.LevelCurve
import hu.voxbenedicta.lifequest.domain.xp.LevelInfo
import hu.voxbenedicta.lifequest.domain.xp.XpCalculator
import hu.voxbenedicta.lifequest.domain.xp.XpResult
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/** What a completed activity changed — the UI turns this into feedback and celebrations. */
data class CompletionResult(
    val log: ActivityLog,
    val levelBefore: LevelInfo,
    val levelAfter: LevelInfo,
    val branch: SkillBranch?,
    val branchLevelBefore: Int,
    val branchLevelAfter: Int,
    /** Habit / quest completion count after this log, and milestones crossed by it. */
    val completionCount: Int,
    val milestonesCrossed: List<Int>,
    val newAchievements: List<String>,
) {
    val leveledUp: Boolean get() = levelAfter.level > levelBefore.level
    val branchLeveledUp: Boolean get() = branch != null && branchLevelAfter > branchLevelBefore
}

sealed interface LogOutcome {
    /** Possible accidental double entry: ask the user, then call again with `force = true`. */
    data class NeedsConfirmation(val verdict: DuplicateGuard.Verdict) : LogOutcome
    data class Logged(val result: CompletionResult) : LogOutcome
    /** One-time quest already done, or an internal one-time award already granted. */
    data object Blocked : LogOutcome
}

/** Localized names for the default life areas, provided by the UI layer. */
fun interface DefaultNames {
    fun branch(template: BranchTemplate): String
    fun subskill(key: String): String = key
}

class LifeRepository(
    private val db: LifeDatabase,
    private val settings: SettingsRepository,
    private val time: TimeSource,
) {
    private val mutex = Mutex()
    private val branchDao = db.branches()
    private val questDao = db.quests()
    private val projectDao = db.projects()
    private val logDao = db.logs()
    private val meta = db.meta()
    private val engage = db.engage()

    val branches: Flow<List<SkillBranch>> = branchDao.observe().map { l -> l.map { it.toDomain() } }
    val subskills: Flow<List<SubSkill>> = branchDao.observeSub().map { l -> l.map { it.toDomain() } }
    val quests: Flow<List<Quest>> = questDao.observe().map { l -> l.map { it.toDomain() } }.flowOn(Dispatchers.Default)
    val projects: Flow<List<Project>> = projectDao.observe().map { l -> l.map { it.toDomain() } }
    val milestones: Flow<List<ProjectMilestone>> = projectDao.observeMilestones().map { l -> l.map { it.toDomain() } }
    val logs: Flow<List<ActivityLog>> = logDao.observe().map { l -> l.map { it.toDomain() } }.flowOn(Dispatchers.Default)
    val unlocked: Flow<List<UnlockedAchievement>> = meta.observeUnlocked().map { l -> l.map { it.toDomain() } }
    val customAchievements: Flow<List<CustomAchievement>> = meta.observeCustom().map { l -> l.map { it.toDomain() } }
    val profile: Flow<Profile?> = meta.observeProfile().map { it?.toDomain() }
    val dayStates: Flow<List<DayState>> = meta.observeDayStates().map { l -> l.map { it.toDomain() } }
    val experiences: Flow<List<LifeExperience>> = engage.observeExperiences().map { l -> l.map { it.toDomain() } }
    val reflections: Flow<List<Reflection>> = engage.observeReflections().map { l -> l.map { it.toDomain() } }
    val journals: Flow<List<PersonalJournal>> = engage.observeJournals().map { l -> l.map { it.toDomain() } }
    val feedback: Flow<List<RecFeedback>> = engage.observeFeedback().map { l -> l.map { it.toDomain() } }

    // ---- 3.0: regeneration ----
    private val regen = db.regen()
    val sleeps: Flow<List<hu.voxbenedicta.lifequest.domain.regen.SleepEntry>> = regen.observe().map { l ->
        l.map { hu.voxbenedicta.lifequest.domain.regen.SleepEntry(it.id, it.bedtime, it.wake, it.windDown) }
    }

    /** "Good night": opens tonight's entry (a stale open night from a forgotten morning is closed as not counted). */
    suspend fun goodNight(windDown: Boolean): Long = mutex.withLock {
        val now = time.now()
        regen.open()?.let { o -> regen.setWake(o.id, if (now - o.bedtime > hu.voxbenedicta.lifequest.domain.regen.Regeneration.STALE_OPEN_HOURS * 3_600_000L) o.bedtime else now) }
        regen.insert(hu.voxbenedicta.lifequest.data.db.SleepEntity(bedtime = now, wake = null, windDown = windDown))
    }

    /** "I'm awake": closes the open night. Returns the finished entry, or null if none was open. */
    suspend fun awake(): hu.voxbenedicta.lifequest.domain.regen.SleepEntry? = mutex.withLock {
        val o = regen.open() ?: return@withLock null
        val now = time.now()
        regen.setWake(o.id, now)
        hu.voxbenedicta.lifequest.domain.regen.SleepEntry(o.id, o.bedtime, now, o.windDown)
    }

    suspend fun deleteSleep(id: Long) = mutex.withLock { regen.delete(id) }

    /** Everything derived from the documented history (logs + experiences). */
    private suspend fun progressOf(logs: List<ActivityLog>, quests: List<Quest>? = null, projects: List<Project>? = null): LifeProgress =
        LifeProgress.compute(
            logs, quests ?: questDao.all().map { it.toDomain() }, projects ?: projectDao.all().map { it.toDomain() },
            engage.experiences().map { it.toDomain() },
        )

    private suspend fun progressNow(): LifeProgress = progressOf(logDao.all().map { it.toDomain() })

    // ---- Setup -----------------------------------------------------------------------

    /** Creates the default life areas on first launch. Returns true when it seeded. */
    suspend fun seedDefaultsIfEmpty(names: DefaultNames): Boolean = mutex.withLock {
        db.withTransaction {
            if (branchDao.count() > 0) return@withTransaction false
            val now = time.now()
            DefaultContent.BRANCHES.forEachIndexed { i, d ->
                val id = branchDao.insert(SkillBranch(name = names.branch(d.template), iconKey = d.iconKey, hue = d.hue, template = d.template, sortOrder = i, createdAt = now).toEntity())
                d.subskills.forEachIndexed { j, key -> branchDao.insertSub(SubSkill(branchId = id, name = names.subskill(key), templateKey = key, sortOrder = j).toEntity()) }
            }
            if (meta.profile() == null) meta.upsertProfile(ProfileEntity(name = "", avatarPath = null, avatarHue = 42f, createdAt = now))
            true
        }
    }

    /**
     * 3.0: adds a realm from its template (with its sub-skills). Returns the existing branch's id
     * if a live realm of that template is already there — realms are never duplicated.
     */
    suspend fun addRealm(template: hu.voxbenedicta.lifequest.domain.model.BranchTemplate, names: DefaultNames): Long = mutex.withLock {
        db.withTransaction {
            branchDao.all().firstOrNull { it.template == template.name && !it.archived }?.let { return@withTransaction it.id }
            val d = DefaultContent.ALL_REALMS.first { it.template == template }
            val id = branchDao.insert(SkillBranch(name = names.branch(template), iconKey = d.iconKey, hue = d.hue, template = template, sortOrder = branchDao.maxSort() + 1, createdAt = time.now()).toEntity())
            d.subskills.forEachIndexed { j, key -> branchDao.insertSub(SubSkill(branchId = id, name = names.subskill(key), templateKey = key, sortOrder = j).toEntity()) }
            id
        }
    }

    // ---- Branches & sub-skills ---------------------------------------------------------

    suspend fun allBranches(): List<SkillBranch> = branchDao.all().map { it.toDomain() }

    suspend fun saveBranch(b: SkillBranch): Long = mutex.withLock {
        if (b.id == 0L) branchDao.insert(b.copy(sortOrder = branchDao.maxSort() + 1, createdAt = time.now()).toEntity())
        else { branchDao.update(b.toEntity()); b.id }
    }

    suspend fun reorderBranches(idsInOrder: List<Long>) = mutex.withLock {
        db.withTransaction { idsInOrder.forEachIndexed { i, id -> branchDao.setOrder(id, i) } }
    }

    /** Deleting an area keeps every earned XP: logs and quests are simply detached from it. */
    suspend fun deleteBranch(id: Long) = mutex.withLock {
        db.withTransaction {
            questDao.detachBranch(id)
            logDao.detachBranch(id)
            branchDao.delete(id)
        }
    }

    suspend fun saveSubskill(s: SubSkill): Long = mutex.withLock {
        if (s.id == 0L) branchDao.insertSub(s.toEntity()) else { branchDao.updateSub(s.toEntity()); s.id }
    }

    suspend fun deleteSubskill(id: Long) = mutex.withLock {
        db.withTransaction {
            questDao.detachSub(id); logDao.detachSub(id); branchDao.deleteSub(id)
        }
    }

    // ---- Quests ----------------------------------------------------------------------

    suspend fun quest(id: Long): Quest? = questDao.get(id)?.toDomain()
    suspend fun allQuests(): List<Quest> = questDao.all().map { it.toDomain() }

    /**
     * Saves a quest. Editing never rewrites history: past logs keep their title and XP.
     * Anchors that would create a habit-stacking cycle are dropped.
     */
    suspend fun saveQuest(q: Quest): Long = mutex.withLock {
        val now = time.now()
        val all = questDao.all().map { it.toDomain() }
        val anchor = q.anchorQuestId?.takeIf { !HabitChains.createsCycle(all, q.id, it) && it != q.id }
        val clean = q.copy(anchorQuestId = anchor, difficulty = q.difficulty.coerceIn(1, 5), xpReward = q.xpReward?.coerceIn(0, 10_000), xpPerUnit = q.xpPerUnit.coerceAtLeast(0.0))
        if (q.id == 0L) questDao.insert(clean.copy(createdAt = now, updatedAt = now, sortOrder = questDao.maxSort() + 1).toEntity())
        else { questDao.update(clean.copy(updatedAt = now).toEntity()); q.id }
    }

    suspend fun setQuestArchived(id: Long, archived: Boolean) = mutex.withLock {
        questDao.get(id)?.let { questDao.update(it.copy(archived = archived, updatedAt = time.now())) }
    }

    suspend fun deleteQuest(id: Long) = mutex.withLock {
        db.withTransaction {
            engage.deleteJournal(JournalTarget.QUEST.name, id)
            logDao.detachQuest(id)
            questDao.detachAnchor(id)
            questDao.delete(id)
        }
    }

    // ---- Logging ---------------------------------------------------------------------

    /**
     * Completes a quest at a tier (with an optional real amount). XP is computed with the
     * current rules, routed to the character, its area, sub-skill and the quest / project,
     * then achievements are evaluated. Duplicate guard: see [DuplicateGuard].
     */
    suspend fun completeQuest(
        questId: Long,
        tier: Tier,
        amount: Double? = null,
        durationSeconds: Long = 0,
        note: String = "",
        source: LogSource = LogSource.QUEST,
        force: Boolean = false,
        origin: SessionOrigin = SessionOrigin.SELF,
    ): LogOutcome = mutex.withLock {
        db.withTransaction {
            val quest = questDao.get(questId)?.toDomain() ?: return@withTransaction LogOutcome.Blocked
            val now = time.now()
            val today = time.today()
            val logs = logDao.all().map { it.toDomain() }
            val stats = CompletionIndex.build(logs, today)[questId] ?: hu.voxbenedicta.lifequest.domain.habit.CompletionStats()
            val verdict = DuplicateGuard.check(quest, stats, now)
            if (verdict == DuplicateGuard.Verdict.BLOCKED) return@withTransaction LogOutcome.Blocked
            if (verdict != DuplicateGuard.Verdict.OK && !force) return@withTransaction LogOutcome.NeedsConfirmation(verdict)

            val actualAmount = amount ?: quest.tiers.of(tier).amount
            val xp = XpCalculator.forQuest(quest, tier, actualAmount, settings.current.xpRules)
            val log = ActivityLog(
                timestamp = now, epochDay = today.toEpochDay(), source = source, title = quest.title, questId = quest.id,
                projectId = quest.projectId, branchId = quest.branchId, subskillId = quest.subskillId, tier = tier,
                amount = actualAmount, unit = quest.unit, durationSeconds = durationSeconds.coerceAtLeast(0),
                xp = xp.total, breakdown = xp.parts, note = note,
                comeback = Comeback.isComeback(stats.lastEpochDay, today.toEpochDay()), origin = origin,
            )
            LogOutcome.Logged(insertAndEvaluate(log, logs, priorCount = stats.total))
        }
    }

    /** Documents a free activity in a few seconds (no quest needed). */
    suspend fun quickLog(title: String, branchId: Long?, subskillId: Long?, minutes: Int, note: String = "", origin: SessionOrigin = SessionOrigin.SELF): CompletionResult = mutex.withLock {
        db.withTransaction {
            val today = time.today()
            val logs = logDao.all().map { it.toDomain() }
            val xp = XpCalculator.forQuickLog(minutes, settings.current.xpRules)
            val lastBranchDay = branchId?.let { logDao.lastDayForBranch(it) }
            val log = ActivityLog(
                timestamp = time.now(), epochDay = today.toEpochDay(), source = LogSource.QUICK, title = title.trim(),
                branchId = branchId, subskillId = subskillId, amount = minutes.toDouble(), unit = QuantityUnit.MINUTES,
                durationSeconds = minutes * 60L, xp = xp.total, breakdown = xp.parts, note = note,
                comeback = Comeback.isComeback(lastBranchDay, today.toEpochDay()), origin = origin,
            )
            insertAndEvaluate(log, logs, priorCount = -1)
        }
    }

    private suspend fun insertAndEvaluate(log: ActivityLog, before: List<ActivityLog>, priorCount: Int): CompletionResult {
        val quests = questDao.all().map { it.toDomain() }
        val projects = projectDao.all().map { it.toDomain() }
        val progressBefore = progressOf(before, quests, projects)
        val id = logDao.insert(log.toEntity())
        val saved = log.copy(id = id)
        val after = before + saved
        val progressAfter = progressOf(after, quests, projects)
        val newKeys = unlockNew(progressAfter, id)
        val branch = log.branchId?.let { branchDao.get(it)?.toDomain() }
        val count = if (priorCount >= 0) priorCount + 1 else 0
        return CompletionResult(
            log = saved,
            levelBefore = progressBefore.level,
            levelAfter = progressAfter.level,
            branch = branch,
            branchLevelBefore = log.branchId?.let { progressBefore.branchLevel(it).level } ?: 0,
            branchLevelAfter = log.branchId?.let { progressAfter.branchLevel(it).level } ?: 0,
            completionCount = count,
            milestonesCrossed = if (priorCount >= 0) HabitMilestones.crossed(priorCount, count) else emptyList(),
            newAchievements = newKeys,
        )
    }

    private suspend fun unlockNew(progress: LifeProgress, sourceLogId: Long?): List<String> {
        val custom = meta.custom().map { it.toDomain() }
        val unlocked = meta.unlocked().map { it.key }.toSet()
        val fresh = AchievementEvaluator.satisfied(progress, custom) - unlocked
        if (fresh.isNotEmpty()) meta.insertUnlocked(fresh.map { UnlockedEntity(it, time.now(), sourceLogId) })
        return fresh.sorted()
    }

    /**
     * Removes a log entry (correcting a mistaken entry). Its XP disappears with it and any
     * achievement it unlocked is locked again — nothing else is ever deducted.
     */
    suspend fun deleteLog(logId: Long) = mutex.withLock {
        db.withTransaction {
            meta.deleteUnlockedForLog(logId)
            logDao.delete(logId)
        }
    }

    /** XP preview for the UI (exactly what [completeQuest] would award). */
    fun previewXp(quest: Quest, tier: Tier, amount: Double?): XpResult =
        XpCalculator.forQuest(quest, tier, amount ?: quest.tiers.of(tier).amount, settings.current.xpRules)

    // ---- Projects --------------------------------------------------------------------

    suspend fun project(id: Long): Project? = projectDao.get(id)?.toDomain()

    suspend fun saveProject(p: Project): Long = mutex.withLock {
        if (p.id == 0L) projectDao.insert(p.copy(createdAt = time.now(), sortOrder = projectDao.maxSort() + 1).toEntity())
        else { projectDao.update(p.toEntity()); p.id }
    }

    suspend fun deleteProject(id: Long) = mutex.withLock {
        db.withTransaction {
            engage.deleteJournal(JournalTarget.PROJECT.name, id)
            questDao.all().filter { it.projectId == id }.forEach { engage.deleteJournal(JournalTarget.QUEST.name, it.id) }
            logDao.detachProject(id)
            questDao.all().filter { it.projectId == id }.forEach { logDao.detachQuest(it.id) }
            questDao.deleteForProject(id)
            projectDao.delete(id)
        }
    }

    suspend fun saveMilestone(m: ProjectMilestone): Long = mutex.withLock {
        if (m.id == 0L) projectDao.insertMilestone(m.toEntity()) else { projectDao.updateMilestone(m.toEntity()); m.id }
    }

    suspend fun deleteMilestone(id: Long) = mutex.withLock { projectDao.deleteMilestone(id) }

    /**
     * Ticks a project milestone. Its XP is a one-time award (keyed by the milestone):
     * un-ticking keeps the XP, re-ticking does not pay again.
     */
    suspend fun setMilestoneDone(milestoneId: Long, done: Boolean): CompletionResult? = mutex.withLock {
        db.withTransaction {
            val m = projectDao.milestone(milestoneId) ?: return@withTransaction null
            projectDao.updateMilestone(m.copy(done = done, doneAt = if (done) time.now() else null))
            if (!done) return@withTransaction null
            val key = "ms:$milestoneId"
            if (logDao.byExternal(key) != null) return@withTransaction null
            val project = projectDao.get(m.projectId)?.toDomain() ?: return@withTransaction null
            oneTimeAward(key, LogSource.PROJECT_MILESTONE, "${project.title} — ${m.title}", project, XpCalculator.forProjectMilestone(settings.current.xpRules))
        }
    }

    /** Completes a project: it moves to the gallery and pays its completion XP once, ever. */
    suspend fun setProjectStatus(projectId: Long, status: ProjectStatus): CompletionResult? = mutex.withLock {
        db.withTransaction {
            val p = projectDao.get(projectId)?.toDomain() ?: return@withTransaction null
            val now = time.now()
            projectDao.update(p.copy(status = status, completedAt = if (status == ProjectStatus.COMPLETED) (p.completedAt ?: now) else p.completedAt).toEntity())
            if (status != ProjectStatus.COMPLETED) return@withTransaction null
            val key = "pc:$projectId"
            if (logDao.byExternal(key) != null) {
                // Re-completion pays nothing, but achievements may still need a refresh.
                unlockNew(progressNow(), null)
                return@withTransaction null
            }
            oneTimeAward(key, LogSource.PROJECT_COMPLETE, p.title, p.copy(status = status), XpCalculator.forProjectComplete(settings.current.xpRules))
        }
    }

    private suspend fun oneTimeAward(key: String, source: LogSource, title: String, project: Project, xp: XpResult): CompletionResult {
        val today = time.today()
        val log = ActivityLog(
            timestamp = time.now(), epochDay = today.toEpochDay(), source = source, title = title, projectId = project.id,
            branchId = project.branchId, xp = xp.total, breakdown = xp.parts, externalId = key,
        )
        return insertAndEvaluate(log, logDao.all().map { it.toDomain() }, priorCount = -1)
    }

    // ---- External activity (Repertoire Tracker) ---------------------------------------

    data class ImportResult(val imported: Int, val skippedAsDuplicate: Int, val xp: Int)

    /**
     * Credits Repertoire Tracker progress to Music → Repertoire. Activities already credited
     * (same external id) are skipped, so the same musical work is never counted twice.
     */
    suspend fun importRepertoire(activities: List<RepertoireImport.MusicActivity>, xpPerBar: Int = 2, xpPerConsolidation: Int = 1): ImportResult = mutex.withLock {
        db.withTransaction {
            val existing = logDao.externalIds().toHashSet()
            val music = branchDao.all().map { it.toDomain() }.firstOrNull { it.template == BranchTemplate.MUSIC && !it.archived }
            val sub = music?.let { m -> branchDao.allSub().firstOrNull { it.branchId == m.id && it.templateKey == DefaultContent.REPERTOIRE_SUBSKILL } }
            var imported = 0
            var skipped = 0
            var xpSum = 0
            val logs = ArrayList<hu.voxbenedicta.lifequest.data.db.LogEntity>()
            for (a in activities) {
                if (!existing.add(a.externalId)) { skipped++; continue }
                val xp = a.xp(xpPerBar, xpPerConsolidation)
                xpSum += xp
                imported++
                logs += ActivityLog(
                    timestamp = a.timestamp, epochDay = a.epochDay, source = LogSource.EXTERNAL,
                    title = a.pieceTitle, branchId = music?.id, subskillId = sub?.id,
                    amount = a.newLearned.toDouble(), unit = QuantityUnit.BARS, xp = xp,
                    breakdown = listOf(XpPart(XpPartKind.EXTERNAL, xp, "${a.newLearned}+${a.newStable}+${a.newPerformance}")),
                    externalId = a.externalId,
                ).toEntity()
            }
            if (logs.isNotEmpty()) {
                logDao.insertAll(logs)
                unlockNew(progressNow(), null)
            }
            ImportResult(imported, skipped, xpSum)
        }
    }

    // ---- Achievements, profile, day state ------------------------------------------------

    suspend fun saveCustomAchievement(c: CustomAchievement): Long = mutex.withLock {
        val id = if (c.id == 0L) meta.insertCustom(c.copy(createdAt = time.now()).toEntity()) else { meta.updateCustom(c.toEntity()); c.id }
        reconcileLocked()
        id
    }

    suspend fun deleteCustomAchievement(id: Long) = mutex.withLock {
        db.withTransaction {
            meta.deleteCustom(id)
            meta.deleteUnlocked(hu.voxbenedicta.lifequest.domain.achievement.customKey(id))
        }
    }

    /** Unlocks (silently) everything already satisfied — after imports, demo data or rule changes. */
    suspend fun reconcileAchievements(): List<String> = mutex.withLock { reconcileLocked() }

    private suspend fun reconcileLocked(): List<String> = db.withTransaction {
        unlockNew(progressNow(), null)
    }

    suspend fun saveProfile(p: Profile) = meta.upsertProfile(ProfileEntity(1, p.name.trim(), p.avatarPath, p.avatarHue, p.createdAt.takeIf { it > 0 } ?: time.now()))
    suspend fun profileNow(): Profile? = meta.profile()?.toDomain()

    suspend fun setDayState(state: DailyState?, customText: String = "") {
        val day = time.today().toEpochDay()
        if (state == null) meta.deleteDayState(day) else meta.upsertDayState(DayStateEntity(day, state.name, customText))
    }

    suspend fun logCount(): Int = logDao.count()
    suspend fun allLogs(): List<ActivityLog> = logDao.all().map { it.toDomain() }
    suspend fun allProjects(): List<Project> = projectDao.all().map { it.toDomain() }

    // ---- 2.0: favourites, journals, reflections, experiences, suggestion feedback -------

    suspend fun setFavorite(questId: Long, favorite: Boolean) = engage.setFavorite(questId, favorite, time.now())

    fun journal(target: JournalTarget, id: Long): Flow<PersonalJournal?> = engage.observeJournal(target.name, id).map { it?.toDomain() }

    /** Saves the personal journal; an all-empty journal is removed. */
    suspend fun saveJournal(j: PersonalJournal) {
        if (j.isEmpty) engage.deleteJournal(j.target.name, j.targetId)
        else engage.upsertJournal(j.copy(updatedAt = time.now()).toEntity())
    }

    /** Saves a reflection (one per focus session: a second save updates it). Empty ones are not kept. */
    suspend fun saveReflection(r: Reflection): Long? = mutex.withLock {
        val existing = if (r.id != 0L) r.id else r.sessionStartedAt.takeIf { it != 0L }?.let { engage.reflectionForSession(it)?.id }
        if (r.isEmpty) {
            existing?.let { engage.deleteReflection(it) }
            return@withLock null
        }
        val now = time.now()
        val base = r.copy(timestamp = r.timestamp.takeIf { it > 0 } ?: now, epochDay = r.epochDay.takeIf { it > 0 } ?: time.today().toEpochDay())
        if (existing != null) { engage.updateReflection(base.copy(id = existing).toEntity()); existing } else engage.insertReflection(base.copy(id = 0).toEntity())
    }

    suspend fun deleteReflection(id: Long) = engage.deleteReflection(id)

    /**
     * Documents a shared moment or celebration. Connection achievements it completes are
     * linked to it (as source −id), so deleting a mistaken entry locks them again.
     */
    suspend fun saveExperience(e: LifeExperience): List<String> = mutex.withLock {
        db.withTransaction {
            val clean = e.copy(title = e.title.trim(), people = e.people.trim(), note = e.note.trim())
            val id = if (clean.id == 0L) engage.insertExperience(clean.copy(createdAt = time.now()).toEntity()) else { engage.updateExperience(clean.toEntity()); clean.id }
            unlockNew(progressNow(), -id)
        }
    }

    suspend fun deleteExperience(id: Long) = mutex.withLock {
        db.withTransaction {
            meta.deleteUnlockedForLog(-id)
            engage.deleteExperience(id)
            unlockNew(progressNow(), null)
        }
    }

    /** Remembers that a suggestion was picked or set aside (kept 180 days). */
    suspend fun recordFeedback(type: RecType, questId: Long?, action: FeedbackAction) {
        val now = time.now()
        engage.insertFeedback(RecFeedback(type = type, questId = questId, action = action, timestamp = now).toEntity())
        engage.pruneFeedback(now - 180L * 86_400_000)
    }

    /** "Reset what the suggestions learned." */
    suspend fun resetLearning() = engage.deleteAllFeedback()
}
