package hu.voxbenedicta.repertoire

import android.content.Context
import androidx.compose.runtime.staticCompositionLocalOf
import hu.voxbenedicta.repertoire.data.backup.BackupManager
import hu.voxbenedicta.repertoire.data.db.AppDatabase
import hu.voxbenedicta.repertoire.data.irz.IrzData
import hu.voxbenedicta.repertoire.data.irz.IrzImporter
import hu.voxbenedicta.repertoire.data.irz.IrzOutcome
import hu.voxbenedicta.repertoire.data.irz.IrzRepository
import hu.voxbenedicta.repertoire.data.irz.MaterialStore
import hu.voxbenedicta.repertoire.data.media.CoverImageStore
import hu.voxbenedicta.repertoire.data.repo.ActivityRepository
import hu.voxbenedicta.repertoire.data.repo.ChangeResult
import hu.voxbenedicta.repertoire.data.repo.RepertoireRepository
import hu.voxbenedicta.repertoire.data.session.PracticeSessionManager
import hu.voxbenedicta.repertoire.data.repo.EngagementRepository
import hu.voxbenedicta.repertoire.domain.engage.Anticipation
import hu.voxbenedicta.repertoire.domain.engage.AnticipationEngine
import hu.voxbenedicta.repertoire.domain.engage.Energy
import hu.voxbenedicta.repertoire.domain.engage.Memory
import hu.voxbenedicta.repertoire.domain.engage.ProgressMemory
import hu.voxbenedicta.repertoire.domain.engage.RecFeedback
import hu.voxbenedicta.repertoire.domain.engage.RecInput
import hu.voxbenedicta.repertoire.domain.engage.Recommendation
import hu.voxbenedicta.repertoire.domain.engage.Recommender
import hu.voxbenedicta.repertoire.domain.engage.Reflection
import hu.voxbenedicta.repertoire.domain.engage.ReflectionTag
import hu.voxbenedicta.repertoire.domain.engage.SessionOrigin
import hu.voxbenedicta.repertoire.domain.engage.SessionReport
import hu.voxbenedicta.repertoire.domain.milestone.AchievementFacts
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.mapLatest
import hu.voxbenedicta.repertoire.data.settings.SettingsRepository
import hu.voxbenedicta.repertoire.data.util.SystemTimeSource
import hu.voxbenedicta.repertoire.data.util.TimeSource
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.UnlockedAchievement
import hu.voxbenedicta.repertoire.domain.progress.ProgressCommand
import hu.voxbenedicta.repertoire.domain.progress.RepertoireTotals
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.stats.DailyActivity
import hu.voxbenedicta.repertoire.domain.stats.StatsCalculator
import hu.voxbenedicta.repertoire.domain.stats.TodaySummary
import hu.voxbenedicta.repertoire.domain.xp.LevelInfo
import hu.voxbenedicta.repertoire.domain.xp.LevelSystem
import hu.voxbenedicta.repertoire.media.Deck
import hu.voxbenedicta.repertoire.media.ScoreShelf
import hu.voxbenedicta.repertoire.ui.celebration.CelebrationCenter
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.stateIn
import java.io.File
import java.time.LocalDate

/** Repertoire-wide numbers every screen needs (level, totals, today's progress). */
data class Overview(
    val loaded: Boolean = false,
    val pieces: List<Piece> = emptyList(),
    val settings: AppSettings = AppSettings(),
    val totals: RepertoireTotals = RepertoireTotals.of(emptyList()),
    val totalXp: Long = 0,
    val level: LevelInfo = LevelSystem.levelFor(0),
    val unlocked: List<UnlockedAchievement> = emptyList(),
    val activity: List<DailyActivity> = emptyList(),
    val today: TodaySummary = TodaySummary(0, 0, 0, emptyList()),
    val todayDate: LocalDate = LocalDate.now(),
) {
    val unlockedKeys: Set<String> by lazy { unlocked.map { it.key }.toSet() }
    val activePieces: List<Piece> get() = pieces.filter { !it.archived }
}

/** Manual dependency container: small, explicit and easy to replace in tests. */
class AppContainer(context: Context, val time: TimeSource = SystemTimeSource) {
    val appScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    val db: AppDatabase = AppDatabase.create(context)

    val settings = SettingsRepository(context)
    val repertoire = RepertoireRepository(db, settings, time)
    val activity = ActivityRepository(db, time)
    val sessions = PracticeSessionManager(db, settings, time, appScope)
    val covers = CoverImageStore(context)
    val materials = MaterialStore(context)

    /** 5.1: Rest-Pause practice (templates, per-piece shapes, the running cycle, analytics). */
    val restPauseRepo = hu.voxbenedicta.repertoire.data.restpause.RestPauseRepository(db, settings, time)
    val restPause = hu.voxbenedicta.repertoire.data.restpause.RestPauseEngine(db, settings, time, appScope, restPauseRepo)

    /** Set by the Rest-Pause notification: the shell opens the running cycle. */
    val openRestPause = MutableStateFlow(false)

    val backups = BackupManager(
        db, repertoire, settings, covers, time,
        File(context.filesDir, "backups"), BuildConfig.VERSION_NAME,
        afterRestore = { restPause.reload() },
        materials = materials,
    )
    val celebrations = CelebrationCenter()
    val engage = EngagementRepository(db, settings, time)

    /** 6.0: one work, four perspectives — levels, materials, knowledge, evidence, creations, projects. */
    val irz = IrzRepository(db, settings, time, engage, materials)
    val importer = IrzImporter(irz)
    val irzData: StateFlow<IrzData> = irz.data.stateIn(appScope, SharingStarted.Eagerly, IrzData())
    val deck = Deck(context.applicationContext, appScope)
    val shelf = ScoreShelf(materials)

    /** What records a take; the tests put something here that needs no microphone. */
    var takeSource: () -> hu.voxbenedicta.repertoire.media.TakeSource = { hu.voxbenedicta.repertoire.media.TakeRecorder(context.applicationContext) }

    /** The shell's navigator, so screen tests can start where they need to. */
    @androidx.annotation.VisibleForTesting
    var navigatorForTests: hu.voxbenedicta.repertoire.navigation.Navigator? = null

    /** Files or text another app shared with this one; the shell offers to attach them to a work. */
    val incoming = MutableStateFlow<Incoming?>(null)

    /** Documents musical growth and celebrates what is really new. */
    suspend fun grow(change: suspend (IrzRepository) -> IrzOutcome): IrzOutcome {
        val before = overview.value.totalXp
        val out = change(irz)
        if (!out.isEmpty) celebrations.onGrowth(out.xp, out.achievements, LevelSystem.levelFor(before), LevelSystem.levelFor(before + out.xp))
        return out
    }

    /** 4.0: goals, records, summaries, return points and the practice assistant. */
    val insights = hu.voxbenedicta.repertoire.data.repo.InsightRepository(activity, repertoire, settings, time)

    private val appContext: Context = context.applicationContext

    /** Music Discovery: bundled IMSLP catalog, optional live IMSLP search, learning recommender. */
    val musicDiscovery: hu.voxbenedicta.repertoire.domain.discovery.MusicDiscoveryApi by lazy {
        hu.voxbenedicta.repertoire.data.discovery.DiscoveryRepository(
            db = db,
            settings = settings,
            repertoire = repertoire,
            time = time,
            scope = appScope,
            catalogLoader = {
                runCatching { appContext.assets.open("catalog/works.json").use { it.readBytes().toString(Charsets.UTF_8) } }.getOrNull()
            },
            client = hu.voxbenedicta.repertoire.data.discovery.ImslpClient(
                cache = hu.voxbenedicta.repertoire.data.discovery.ResponseCache(File(appContext.cacheDir, "imslp")),
            ),
            homeNationality = {
                val lang = settings.current.language.tag ?: java.util.Locale.getDefault().language
                if (lang == "hu") "Hungarian" else null
            },
        )
    }

    /** Today's optional context for the suggestions (energy, time) and set-aside cards. */
    val dayContext = MutableStateFlow(DayContext())

    /** 6.0: the threads as the musician arranged them (kept while going to the desk or to another work and back). */
    val threads = hu.voxbenedicta.repertoire.feature.weave.ThreadShelf()

    /** Sessions started shortly after opening a notification are attributed to it (analytics only). */
    @Volatile
    var notificationOriginUntil: Long = 0

    private val dateTicker: Flow<LocalDate> = flow {
        while (true) {
            emit(time.today())
            delay(60_000)
        }
    }.distinctUntilChanged()

    /** Today's epoch day, updated at midnight. */
    val todayEpochDay: Flow<Long> = dateTicker.map { it.toEpochDay() }.distinctUntilChanged()

    private val piecesAndPracticeXp = combine(repertoire.pieces, restPauseRepo.practiceXp, irz.xp) { p, x, y -> p to x + y }

    val overview: StateFlow<Overview> = combine(
        piecesAndPracticeXp,
        settings.settings,
        repertoire.achievements,
        activity.dailyActivity,
        dateTicker,
    ) { (pieces, practiceXp), settings, unlocked, activity, today ->
        // Bar progress, Rest-Pause practice and documented musicianship: one level.
        val xp = settings.xpRules.totalXp(pieces) + practiceXp
        Overview(
            loaded = true,
            pieces = pieces,
            settings = settings,
            totals = RepertoireTotals.of(pieces),
            totalXp = xp,
            level = LevelSystem.levelFor(xp),
            unlocked = unlocked,
            activity = activity,
            today = StatsCalculator.today(activity, today),
            todayDate = today,
        )
    }.stateIn(appScope, SharingStarted.Eagerly, Overview())

    /** The reward of the last finished session; the app shell shows the reward screen. */
    val pendingReport = MutableStateFlow<SessionReport?>(null)

    /** Starts (or switches) practice. Flow mode defers every celebration to the reward screen. */
    suspend fun startPractice(pieceId: Long, mode: SessionMode = SessionMode.FOCUS, origin: SessionOrigin = SessionOrigin.SELF, range: IntRange? = null) {
        // A running Rest-Pause cycle waits (paused) while another way of practising times the work: nothing is counted twice.
        if (restPause.live.value?.run?.running == true) restPause.pause()
        val o = if (origin == SessionOrigin.SELF && time.now() < notificationOriginUntil) SessionOrigin.NOTIFICATION else origin
        sessions.start(pieceId, mode, origin = o, focusRange = range)
    }

    /** Personal records broken by the last finished session (shown on the reward screen). */
    val newRecords = MutableStateFlow<List<hu.voxbenedicta.repertoire.domain.insight.PersonalRecord>>(emptyList())

    /**
     * True while an ending session is being summed up. The session is already over then and its
     * report not here yet: practice screens wait for this before they decide to step back.
     */
    val wrappingUp = MutableStateFlow(false)

    /** Runs to its end even if the screen that asked for it closes meanwhile. */
    private suspend fun <T> wrapUp(block: suspend () -> T): T {
        wrappingUp.value = true
        return appScope.async { try { block() } finally { wrappingUp.value = false } }.await()
    }

    suspend fun finishSession(discard: Boolean = false): SessionReport? = wrapUp { sumUpSession(discard) }

    private suspend fun sumUpSession(discard: Boolean): SessionReport? {
        val recordsBefore = if (discard) emptyList() else insights.records()
        val summary = sessions.stop(discard) ?: return null
        celebrations.deferred = false
        if (!summary.saved) return null
        val newAchievements = engage.evaluateAfterSession(summary)
        val report = engage.buildReport(summary, summary.mode, newAchievements)
        newRecords.value = hu.voxbenedicta.repertoire.domain.insight.Records.improved(recordsBefore, insights.records())
        pendingReport.value = report
        return report
    }

    /** Starts a Rest-Pause cycle (a running ordinary session is paused first, so time is never counted twice). */
    suspend fun startRestPause(pieceIds: List<Long>) {
        if (sessions.active.value?.running == true) sessions.pause()
        restPause.startCycle(pieceIds)
    }

    suspend fun resumeRestPause() {
        if (sessions.active.value?.running == true) sessions.pause()
        restPause.resume()
    }

    /**
     * Ends the current Rest-Pause sitting: [keepOpen] = "later" (the cycle can be resumed), else
     * the cycle ends. Either way the sitting is an ordinary session and gets its reward screen.
     */
    suspend fun endRestPause(keepOpen: Boolean): SessionReport? = wrapUp { sumUpRestPause(keepOpen) }

    private suspend fun sumUpRestPause(keepOpen: Boolean): SessionReport? {
        val recordsBefore = runCatching { insights.records() }.getOrDefault(emptyList())
        val result = (if (keepOpen) restPause.leave() else restPause.finish()) ?: return null
        val newAchievements = engage.evaluateAfterSession(result.summary)
        val report = engage.buildReport(result.summary, SessionMode.REST_PAUSE, newAchievements, result.practiceXp)
        newRecords.value = hu.voxbenedicta.repertoire.domain.insight.Records.improved(recordsBefore, insights.records())
        pendingReport.value = report
        return report
    }

    // ---- 2.0 motivation engine state ------------------------------------------------------

    private data class EngageInputs(
        val ov: Overview,
        val feedback: List<RecFeedback>,
        val sessionCounts: Map<Long, Int>,
        val reflections: List<Reflection>,
        val ctx: DayContext,
    )

    @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
    val engageState: StateFlow<EngageState> = combine(overview, engage.feedback, engage.sessionCounts, engage.reflections, dayContext) { ov, fb, sc, refl, ctx ->
        EngageInputs(ov, fb, sc, refl, ctx)
    }.mapLatest { inp -> computeEngage(inp) }
        .flowOn(Dispatchers.Default)
        .stateIn(appScope, SharingStarted.Eagerly, EngageState())

    private suspend fun computeEngage(inp: EngageInputs): EngageState {
        val ov = inp.ov
        if (!ov.loaded) return EngageState()
        val s = ov.settings
        val now = time.now()
        val today = ov.todayDate.toEpochDay()
        val facts = engage.facts(ov.pieces, ov.level.level, ov.unlockedKeys)
        val enjoyment = HashMap<Long, Int>()
        for (r in inp.reflections) {
            val pid = r.pieceId ?: continue
            val v = (if (r.tags.any { it.positive == true }) 1 else 0) - (if (ReflectionTag.TIRING in r.tags) 1 else 0)
            if (v != 0) enjoyment.merge(pid, v, Int::plus)
        }
        val todaySeconds = ov.activity.filter { it.epochDay == today }.associate { it.pieceId to it.practiceSeconds }
        val input = RecInput(
            todayEpochDay = today,
            nowMillis = now,
            pieces = ov.pieces,
            dayOf = { time.dayOf(it).toEpochDay() },
            sessionsByPiece = inp.sessionCounts,
            activity = ov.activity,
            enjoyment = enjoyment,
            feedback = inp.feedback,
            todaySecondsByPiece = todaySeconds,
            energy = inp.ctx.energy,
            minutes = inp.ctx.minutes,
            personalized = s.personalizedRecs,
            bridgingEnabled = s.bridgingEnabled,
        )
        val hourBlock = time.dayOf(now).let { java.time.Instant.ofEpochMilli(now).atZone(time.zone()).hour / 3 }
        val recs = Recommender.recommend(input, limit = 5, seed = today * 8 + hourBlock, exclude = inp.ctx.setAside(today))
        val anticipation = AnticipationEngine.compute(ov.level, facts, ov.unlockedKeys, ov.pieces, s.bridgingEnabled)
        return EngageState(true, recs, facts, anticipation, input)
    }

    /** Progress memories are rebuilt from the full history, so only when the day or the totals change. */
    @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
    val memories: StateFlow<List<Memory>> = overview
        .map { Triple(it.loaded, it.totals.learnedBars + it.totals.stableBars * 7 + it.pieces.size * 31, it.todayDate) }
        .distinctUntilChanged()
        .mapLatest { (loaded, _, today) ->
            if (!loaded) emptyList() else ProgressMemory.memories(overview.value.pieces, engage.allEvents(), today.toEpochDay())
        }
        .flowOn(Dispatchers.Default)
        .stateIn(appScope, SharingStarted.Eagerly, emptyList())

    /** Applies a bar-map command, attaching the running practice session and celebrating. */
    suspend fun applyProgress(pieceId: Long, command: ProgressCommand): ChangeResult? {
        val result = repertoire.apply(pieceId, command, sessions.currentSessionId() ?: restPause.currentSessionId())
        if (result != null) {
            // The card's rarity around the change, so a card that ascends gets its ceremony.
            val performed = runCatching { pieceId in engage.performedPieces.first() }.getOrDefault(false)
            val bridging = settings.settings.value.bridgingEnabled
            val before = hu.voxbenedicta.repertoire.domain.engage.Collections.cardRarity(
                hu.voxbenedicta.repertoire.ui.celebration.CelebrationCenter.pieceBefore(result), performed, bridging,
            )
            val after = hu.voxbenedicta.repertoire.domain.engage.Collections.cardRarity(result.piece, performed, bridging)
            val place = hu.voxbenedicta.repertoire.ui.celebration.CelebrationCenter.galleryPlace(result.piece, overview.value.pieces)
            celebrations.onChange(result, before, after, place)
        }
        return result
    }
}

/** Something another app shared: documents, or a text. */
data class Incoming(val uris: List<android.net.Uri> = emptyList(), val text: String? = null)

/** Optional context the musician gives for today's suggestions. Resets every day. */
data class DayContext(
    val energy: Energy? = null,
    val minutes: Int? = null,
    val epochDay: Long = 0,
    /** Suggestion keys set aside today. */
    val setAsideKeys: Set<String> = emptySet(),
    /** 6.0: what the musician feels like today. */
    val leaning: hu.voxbenedicta.repertoire.domain.irz.Perspective? = null,
) {
    fun setAside(today: Long): Set<String> = if (epochDay == today) setAsideKeys else emptySet()
}

data class EngageState(
    val loaded: Boolean = false,
    val recommendations: List<Recommendation> = emptyList(),
    val facts: AchievementFacts = AchievementFacts(RepertoireTotals.of(emptyList()), 1),
    val anticipation: Anticipation? = null,
    val input: RecInput? = null,
)

val LocalAppContainer = staticCompositionLocalOf<AppContainer> { error("AppContainer not provided") }
