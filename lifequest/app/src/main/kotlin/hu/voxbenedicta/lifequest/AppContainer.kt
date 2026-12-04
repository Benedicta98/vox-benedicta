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
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.mapLatest
import hu.voxbenedicta.lifequest.data.session.FocusSession
import hu.voxbenedicta.lifequest.domain.engage.LifeAnticipation
import hu.voxbenedicta.lifequest.domain.engage.LifeAnticipationEngine
import hu.voxbenedicta.lifequest.domain.engage.LifeMemories
import hu.voxbenedicta.lifequest.domain.engage.LifeMemory
import hu.voxbenedicta.lifequest.domain.engage.LifeRecInput
import hu.voxbenedicta.lifequest.domain.engage.LifeRecommendation
import hu.voxbenedicta.lifequest.domain.engage.LifeRecommender
import hu.voxbenedicta.lifequest.domain.engage.LifeSessionReport
import hu.voxbenedicta.lifequest.domain.engage.LifeSessionReporter
import hu.voxbenedicta.lifequest.domain.engage.RecFeedback
import hu.voxbenedicta.lifequest.domain.engage.Reflection
import hu.voxbenedicta.lifequest.domain.engage.ReflectionTag
import hu.voxbenedicta.lifequest.domain.engage.SessionOrigin
import hu.voxbenedicta.lifequest.domain.recommend.Recommender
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
    val experiences: List<hu.voxbenedicta.lifequest.domain.engage.LifeExperience> = emptyList(),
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
    private data class Part2(val logs: List<ActivityLog>, val unlocked: List<UnlockedAchievement>, val custom: List<CustomAchievement>, val profile: Profile?, val days: List<DayState>, val experiences: List<hu.voxbenedicta.lifequest.domain.engage.LifeExperience>)

    private val part1 = combine(repo.branches, repo.subskills, repo.quests, repo.projects, repo.milestones) { a, b, c, d, e -> Part1(a, b, c, d, e) }
    private val part2 = combine(
        combine(repo.logs, repo.unlocked, repo.customAchievements) { a, b, c -> Triple(a, b, c) },
        combine(repo.profile, repo.dayStates, repo.experiences) { d, e, f -> Triple(d, e, f) },
    ) { x, y -> Part2(x.first, x.second, x.third, y.first, y.second, y.third) }

    val state: StateFlow<LifeState> = combine(part1, part2, settings.settings, dateTicker) { p1, p2, s, today ->
        LifeState(
            loaded = true, today = today, settings = s, profile = p2.profile ?: Profile(),
            branches = p1.branches, subskills = p1.subs, quests = p1.quests, projects = p1.projects, milestones = p1.ms,
            logs = p2.logs, experiences = p2.experiences, unlocked = p2.unlocked, custom = p2.custom,
            dayState = p2.days.firstOrNull { it.epochDay == today.toEpochDay() },
            progress = LifeProgress.compute(p2.logs, p1.quests, p1.projects, p2.experiences),
            completions = CompletionIndex.build(p2.logs, today),
        )
    }.flowOn(Dispatchers.Default).stateIn(appScope, SharingStarted.Eagerly, LifeState())

    /** Undo-able "last logged" entry for the snackbar. */
    val lastLogged = MutableStateFlow<CompletionResult?>(null)

    /** Logs a quest completion and triggers all feedback. */
    suspend fun complete(questId: Long, tier: Tier, amount: Double? = null, durationSeconds: Long = 0, source: LogSource = LogSource.QUEST, force: Boolean = false, origin: SessionOrigin = SessionOrigin.SELF): LogOutcome {
        val outcome = repo.completeQuest(questId, tier, amount, durationSeconds, "", source, force, attribute(origin))
        if (outcome is LogOutcome.Logged) celebrate(outcome.result)
        return outcome
    }

    // ---- 2.0 motivation engine ---------------------------------------------------------------

    /** Optional context for today's suggestions (time available) and set-aside cards. Resets daily. */
    val dayContext = MutableStateFlow(DayContext())

    /** Activities started shortly after opening a notification are attributed to it (analytics only). */
    @Volatile
    var notificationOriginUntil: Long = 0

    private fun attribute(origin: SessionOrigin): SessionOrigin =
        if (origin == SessionOrigin.SELF && time.now() < notificationOriginUntil) SessionOrigin.NOTIFICATION else origin

    /** The reward of the last finished focus session; the app shell shows the reward screen. */
    val pendingReport = MutableStateFlow<LifeSessionReport?>(null)

    fun startFocus(questId: Long, tier: Tier, origin: SessionOrigin = SessionOrigin.SELF) = focus.startFocus(questId, tier, attribute(origin))

    /**
     * Ends the focus session, logs the chosen activities without any popup (Flow mode keeps
     * every celebration for the end) and prepares the reward screen. Null when nothing was logged.
     */
    suspend fun finishFocus(session: FocusSession, tiers: Map<Long, Tier>): LifeSessionReport? {
        val logs = ArrayList<ActivityLog>()
        val achievements = ArrayList<String>()
        for ((qid, tier) in tiers) {
            val o = repo.completeQuest(qid, tier, session.amounts[qid]?.takeIf { it > 0 }, (session.questMs[qid] ?: 0) / 1000, "", LogSource.FOCUS, force = true, origin = session.origin)
            if (o is LogOutcome.Logged) {
                logs += o.result.log
                achievements += o.result.newAchievements
            }
        }
        if (logs.isEmpty()) return null
        val total = (session.questMs.values.sum() + session.breakMs) / 1000
        val report = LifeSessionReporter.build(
            session.origin, total, logs, repo.allLogs(), repo.allQuests(), repo.allProjects(), achievements,
        ).copy(startedAt = session.startedAt)
        pendingReport.value = report
        return report
    }

    @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
    val engageState: StateFlow<EngageState> = combine(state, repo.feedback, repo.reflections, dayContext) { st, fb, refl, ctx ->
        EngageInputs(st, fb, refl, ctx)
    }.mapLatest { computeEngage(it) }
        .flowOn(Dispatchers.Default)
        .stateIn(appScope, SharingStarted.Eagerly, EngageState())

    private data class EngageInputs(val st: LifeState, val feedback: List<RecFeedback>, val reflections: List<Reflection>, val ctx: DayContext)

    private fun computeEngage(inp: EngageInputs): EngageState {
        val st = inp.st
        if (!st.loaded) return EngageState()
        val now = time.now()
        val today = st.today.toEpochDay()
        val enjoyment = HashMap<Long, Int>()
        for (r in inp.reflections) {
            val q = r.questId ?: continue
            val v = (if (r.tags.any { it.positive == true }) 1 else 0) - (if (ReflectionTag.TIRING in r.tags) 1 else 0)
            if (v != 0) enjoyment.merge(q, v, Int::plus)
        }
        val hour = java.time.Instant.ofEpochMilli(now).atZone(time.zone()).hour
        val input = LifeRecInput(
            today = st.today, nowMillis = now, timeOfDay = Recommender.timeOfDay(hour), quests = st.quests, completions = st.completions,
            branches = st.branches, projects = st.projects, progress = st.progress, lastBranchDay = st.lastBranchDay,
            enjoyment = enjoyment, feedback = inp.feedback, state = st.dayState?.state, minutes = inp.ctx.minutes.takeIf { inp.ctx.epochDay == today },
            personalized = st.settings.personalizedRecs,
        )
        val recs = LifeRecommender.recommend(input, limit = 5, seed = today * 8 + hour / 3, exclude = inp.ctx.setAside(today))
        val anticipation = LifeAnticipationEngine.compute(st.progress, st.quests, st.branches, st.unlockedKeys)
        return EngageState(true, recs, anticipation, input)
    }

    /** Progress memories, rebuilt only when the day or the history changes. */
    @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
    val memories: StateFlow<List<LifeMemory>> = state
        .map { Triple(it.loaded, it.logs.size * 31L + it.projects.count { p -> p.completedAt != null }, it.today) }
        .distinctUntilChanged()
        .mapLatest { (loaded, _, today) ->
            val st = state.value
            if (!loaded) emptyList() else LifeMemories.memories(st.logs, st.quests, st.projects, st.branches, today.toEpochDay(), time.zone())
        }
        .flowOn(Dispatchers.Default)
        .stateIn(appScope, SharingStarted.Eagerly, emptyList())

    fun setAside(key: String) {
        val today = time.today().toEpochDay()
        dayContext.value = dayContext.value.let { ctx -> ctx.copy(epochDay = today, setAsideKeys = ctx.setAside(today) + key, minutes = if (ctx.epochDay == today) ctx.minutes else null) }
    }

    fun setMinutes(minutes: Int?) {
        val today = time.today().toEpochDay()
        dayContext.value = dayContext.value.let { ctx -> ctx.copy(epochDay = today, minutes = minutes, setAsideKeys = ctx.setAside(today)) }
    }

    /** The finale of a main quest that [result] just completed, built from what the state knows of its way. */
    private fun mainQuestFinale(st: LifeState, result: CompletionResult, projectId: Long): ((Long) -> hu.voxbenedicta.lifequest.ui.celebration.Celebration.MainQuestCompleted)? {
        val p = st.projects.firstOrNull { it.id == projectId } ?: return null
        val branch = p.branchId?.let { st.branchById[it] } ?: result.branch
        val steps = st.logs.count { it.projectId == projectId && it.source != LogSource.PROJECT_COMPLETE }
        val milestones = st.milestones.count { it.projectId == projectId && it.done }
        val before = st.projects.count { it.status == hu.voxbenedicta.lifequest.domain.model.ProjectStatus.COMPLETED && it.id != projectId }
        return { id ->
            hu.voxbenedicta.lifequest.ui.celebration.Celebration.MainQuestCompleted(
                id, projectId, p.title, p.iconKey, branch?.id, hu.voxbenedicta.lifequest.domain.engage.FinaleStyle.of(branch?.template),
                steps, milestones, result.log.timestamp, before + 1,
            )
        }
    }

    fun celebrate(result: CompletionResult) {
        lastLogged.value = result
        val st = state.value
        val quest = result.log.questId?.let { st.questById[it] }
        // A habit logged after the habit it is anchored to: the chain gains a link today.
        val chained = quest?.anchorQuestId?.let { st.completions(it).today > 0 } == true
        val finale = result.log.projectId?.takeIf { result.log.source == LogSource.PROJECT_COMPLETE }?.let { pid -> mainQuestFinale(st, result, pid) }
        celebrations.onResult(result, quest, chained, finale)
    }
}

/** Optional context the user gives for today's suggestions. Resets every day. */
data class DayContext(
    val minutes: Int? = null,
    val epochDay: Long = 0,
    /** Suggestion keys set aside today. */
    val setAsideKeys: Set<String> = emptySet(),
) {
    fun setAside(today: Long): Set<String> = if (epochDay == today) setAsideKeys else emptySet()
}

data class EngageState(
    val loaded: Boolean = false,
    val recommendations: List<LifeRecommendation> = emptyList(),
    val anticipation: LifeAnticipation? = null,
    val input: LifeRecInput? = null,
)

val LocalAppContainer = staticCompositionLocalOf<AppContainer> { error("AppContainer not provided") }
