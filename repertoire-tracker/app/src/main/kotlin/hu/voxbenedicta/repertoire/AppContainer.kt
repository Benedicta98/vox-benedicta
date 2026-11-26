package hu.voxbenedicta.repertoire

import android.content.Context
import androidx.compose.runtime.staticCompositionLocalOf
import hu.voxbenedicta.repertoire.data.backup.BackupManager
import hu.voxbenedicta.repertoire.data.db.AppDatabase
import hu.voxbenedicta.repertoire.data.media.CoverImageStore
import hu.voxbenedicta.repertoire.data.repo.ActivityRepository
import hu.voxbenedicta.repertoire.data.repo.ChangeResult
import hu.voxbenedicta.repertoire.data.repo.RepertoireRepository
import hu.voxbenedicta.repertoire.data.session.PracticeSessionManager
import hu.voxbenedicta.repertoire.data.session.SessionSummary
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
import hu.voxbenedicta.repertoire.ui.celebration.CelebrationCenter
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
    val backups = BackupManager(
        db, repertoire, settings, covers, time,
        File(context.filesDir, "backups"), BuildConfig.VERSION_NAME,
    )
    val celebrations = CelebrationCenter()

    private val dateTicker: Flow<LocalDate> = flow {
        while (true) {
            emit(time.today())
            delay(60_000)
        }
    }.distinctUntilChanged()

    val overview: StateFlow<Overview> = combine(
        repertoire.pieces,
        settings.settings,
        repertoire.achievements,
        activity.dailyActivity,
        dateTicker,
    ) { pieces, settings, unlocked, activity, today ->
        val xp = settings.xpRules.totalXp(pieces)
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

    /** Summary of the last finished session, shown as a dialog by the app shell. */
    val lastSummary = MutableStateFlow<SessionSummary?>(null)

    suspend fun finishSession(discard: Boolean = false): SessionSummary? {
        val summary = sessions.stop(discard)
        if (summary != null && summary.saved) lastSummary.value = summary
        return summary
    }

    /** Applies a bar-map command, attaching the running practice session and celebrating. */
    suspend fun applyProgress(pieceId: Long, command: ProgressCommand): ChangeResult? {
        val result = repertoire.apply(pieceId, command, sessions.currentSessionId())
        if (result != null) celebrations.onChange(result)
        return result
    }
}

val LocalAppContainer = staticCompositionLocalOf<AppContainer> { error("AppContainer not provided") }
