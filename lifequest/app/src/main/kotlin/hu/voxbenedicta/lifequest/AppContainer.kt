package hu.voxbenedicta.lifequest

import android.content.Context
import androidx.compose.runtime.staticCompositionLocalOf
import hu.voxbenedicta.lifequest.data.backup.BackupManager
import hu.voxbenedicta.lifequest.data.db.LifeDatabase
import hu.voxbenedicta.lifequest.data.media.ImageStore
import hu.voxbenedicta.lifequest.data.repo.CompletionResult
import hu.voxbenedicta.lifequest.data.repo.DefaultNames
import hu.voxbenedicta.lifequest.data.repo.LifeRepository
import hu.voxbenedicta.lifequest.data.repo.LogOutcome
import hu.voxbenedicta.lifequest.data.session.FocusSessionManager
import hu.voxbenedicta.lifequest.data.settings.SettingsRepository
import hu.voxbenedicta.lifequest.data.util.SystemTimeSource
import hu.voxbenedicta.lifequest.data.util.TimeSource
import hu.voxbenedicta.lifequest.domain.achievement.LifeProgress
import hu.voxbenedicta.lifequest.domain.habit.CompletionStats
import hu.voxbenedicta.lifequest.domain.model.ActivityLog
import hu.voxbenedicta.lifequest.domain.model.CustomAchievement
import hu.voxbenedicta.lifequest.domain.model.DayState
import hu.voxbenedicta.lifequest.domain.model.LogSource
import hu.voxbenedicta.lifequest.domain.model.Profile
import hu.voxbenedicta.lifequest.domain.model.Project
import hu.voxbenedicta.lifequest.domain.model.ProjectMilestone
import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.domain.model.SkillBranch
import hu.voxbenedicta.lifequest.domain.model.SubSkill
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.domain.model.UnlockedAchievement
import hu.voxbenedicta.lifequest.domain.quest.CompletionIndex
import hu.voxbenedicta.lifequest.domain.quest.ProjectLogic
import hu.voxbenedicta.lifequest.domain.quest.ProjectProgress
import hu.voxbenedicta.lifequest.domain.settings.AppSettings
import hu.voxbenedicta.lifequest.ui.celebration.CelebrationCenter
import hu.voxbenedicta.lifequest.ui.theme.nameRes
import hu.voxbenedicta.lifequest.ui.theme.subskillNameRes
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.stateIn
import java.io.File
import java.time.LocalDate

/** Everything the screens need, derived once from the database. */
data class LifeState(
    val loaded: Boolean = false,
    val today: LocalDate = LocalDate.now(),
    val settings: AppSettings = AppSettings(),
    val profile: Profile = Profile(),
    val branches: List<SkillBranch> = emptyList(),
    val subskills: List<SubSkill> = emptyList(),
    val quests: List<Quest> = emptyList(),
    val projects: List<Project> = emptyList(),
    val milestones: List<ProjectMilestone> = emptyList(),
    val logs: List<ActivityLog> = emptyList(),
    val unlocked: List<UnlockedAchievement> = emptyList(),
    val custom: List<CustomAchievement> = emptyList(),
    val dayState: DayState? = null,
    val progress: LifeProgress = LifeProgress.EMPTY,
    val completions: Map<Long, CompletionStats> = emptyMap(),
) {
    val activeBranches: List<SkillBranch> get() = branches.filter { !it.archived }
    val branchById: Map<Long, SkillBranch> by lazy { branches.associateBy { it.id } }
    val questById: Map<Long, Quest> by lazy { quests.associateBy { it.id } }
    val unlockedKeys: Set<String> by lazy { unlocked.map { it.key }.toSet() }
    val todayLogs: List<ActivityLog> by lazy { logs.filter { it.epochDay == today.toEpochDay() } }
    val lastBranchDay: Map<Long, Long> by lazy {
        val m = HashMap<Long, Long>()
        for (l in logs) l.branchId?.let { m[it] = maxOf(m[it] ?: Long.MIN_VALUE, l.epochDay) }
        m
    }

    fun projectProgress(p: Project): ProjectProgress = ProjectLogic.progress(
        p, quests.filter { it.projectId == p.id }, milestones.filter { it.projectId == p.id }, completions, logs.filter { it.projectId == p.id },
    )

    fun completions(questId: Long): CompletionStats = completions[questId] ?: CompletionStats()
}

class AppContainer(private val context: Context, val time: TimeSource = SystemTimeSource) {
    val appScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    val db = LifeDatabase.create(context)
    val settings = SettingsRepository(context)
    val repo = LifeRepository(db, settings, time)
    val focus = FocusSessionManager(settings, time)
    val images = ImageStore(context)
    val backups = BackupManager(db, settings, images, time, File(context.filesDir, "backups"), BuildConfig.VERSION_NAME)
    val celebrations = CelebrationCenter()

    /** Default life-area names in the app's current language. */
    val defaultNames: DefaultNames = object : DefaultNames {
        private val ctx get() = hu.voxbenedicta.lifequest.util.LocaleHelper.wrap(context)
        override fun branch(template: hu.voxbenedicta.lifequest.domain.model.BranchTemplate) = ctx.getString(template.nameRes)
        override fun subskill(key: String) = subskillNameRes(key)?.let { ctx.getString(it) } ?: key
    }

    private val dateTicker: Flow<LocalDate> = flow {
        while (true) { emit(time.today()); delay(60_000) }
    }.distinctUntilChanged()

    private data class Part1(val branches: List<SkillBranch>, val subs: List<SubSkill>, val quests: List<Quest>, val projects: List<Project>, val ms: List<ProjectMilestone>)
    private data class Part2(val logs: List<ActivityLog>, val unlocked: List<UnlockedAchievement>, val custom: List<CustomAchievement>, val profile: Profile?, val days: List<DayState>)

    private val part1 = combine(repo.branches, repo.subskills, repo.quests, repo.projects, repo.milestones) { a, b, c, d, e -> Part1(a, b, c, d, e) }
    private val part2 = combine(repo.logs, repo.unlocked, repo.customAchievements, repo.profile, repo.dayStates) { a, b, c, d, e -> Part2(a, b, c, d, e) }

    val state: StateFlow<LifeState> = combine(part1, part2, settings.settings, dateTicker) { p1, p2, s, today ->
        LifeState(
            loaded = true, today = today, settings = s, profile = p2.profile ?: Profile(),
            branches = p1.branches, subskills = p1.subs, quests = p1.quests, projects = p1.projects, milestones = p1.ms,
            logs = p2.logs, unlocked = p2.unlocked, custom = p2.custom,
            dayState = p2.days.firstOrNull { it.epochDay == today.toEpochDay() },
            progress = LifeProgress.compute(p2.logs, p1.quests, p1.projects),
            completions = CompletionIndex.build(p2.logs, today),
        )
    }.flowOn(Dispatchers.Default).stateIn(appScope, SharingStarted.Eagerly, LifeState())

    /** Undo-able "last logged" entry for the snackbar. */
    val lastLogged = MutableStateFlow<CompletionResult?>(null)

    /** Logs a quest completion and triggers all feedback. */
    suspend fun complete(questId: Long, tier: Tier, amount: Double? = null, durationSeconds: Long = 0, source: LogSource = LogSource.QUEST, force: Boolean = false): LogOutcome {
        val outcome = repo.completeQuest(questId, tier, amount, durationSeconds, "", source, force)
        if (outcome is LogOutcome.Logged) celebrate(outcome.result)
        return outcome
    }

    fun celebrate(result: CompletionResult) {
        lastLogged.value = result
        val quest = result.log.questId?.let { state.value.questById[it] }
        celebrations.onResult(result, isHabit = quest?.isHabit == true)
    }
}

val LocalAppContainer = staticCompositionLocalOf<AppContainer> { error("AppContainer not provided") }
