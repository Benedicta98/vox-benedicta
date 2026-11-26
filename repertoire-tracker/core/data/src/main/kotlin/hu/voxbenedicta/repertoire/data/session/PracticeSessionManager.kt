package hu.voxbenedicta.repertoire.data.session

import androidx.room.withTransaction
import hu.voxbenedicta.repertoire.data.db.AppDatabase
import hu.voxbenedicta.repertoire.data.db.PracticeSessionEntity
import hu.voxbenedicta.repertoire.data.db.SessionPieceEntity
import hu.voxbenedicta.repertoire.data.settings.SettingsRepository
import hu.voxbenedicta.repertoire.data.util.TimeSource
import hu.voxbenedicta.repertoire.domain.engage.SessionOrigin
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import hu.voxbenedicta.repertoire.domain.practice.InterleavingState
import hu.voxbenedicta.repertoire.domain.progress.ProgressDelta
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.Json

/**
 * The live practice timer. Time is measured with a monotonic clock and attributed to the
 * piece currently in focus, so it stays correct while the app is in the background.
 */
data class ActiveSession(
    val sessionId: Long,
    val mode: SessionMode,
    val startedAt: Long,
    val running: Boolean,
    val currentPieceId: Long,
    /** Finished segments per piece, in milliseconds (excluding the running segment). */
    val accumulatedMs: Map<Long, Long>,
    /** Monotonic timestamp when the running segment started; null while paused. */
    val segmentStartElapsed: Long?,
    val interleaving: InterleavingState? = null,
    /** Total session milliseconds at the moment the current interleaving block began. */
    val blockStartTotalMs: Long = 0,
    /** How the session was started (analytics only). */
    val origin: SessionOrigin = SessionOrigin.SELF,
    /** Optional focus range of a Flow / Discovery session (0-based bars). */
    val focusRange: IntRange? = null,
) {
    fun runningMs(nowElapsed: Long): Long =
        if (segmentStartElapsed == null) 0 else (nowElapsed - segmentStartElapsed).coerceAtLeast(0)

    fun totalMs(nowElapsed: Long): Long = accumulatedMs.values.sum() + runningMs(nowElapsed)

    fun pieceMs(pieceId: Long, nowElapsed: Long): Long =
        (accumulatedMs[pieceId] ?: 0L) + if (pieceId == currentPieceId) runningMs(nowElapsed) else 0L

    fun blockMs(nowElapsed: Long): Long = (totalMs(nowElapsed) - blockStartTotalMs).coerceAtLeast(0)

    /** Folds the running segment into [accumulatedMs]. */
    fun folded(nowElapsed: Long): Map<Long, Long> {
        val run = runningMs(nowElapsed)
        if (run == 0L) return accumulatedMs
        return accumulatedMs + (currentPieceId to ((accumulatedMs[currentPieceId] ?: 0L) + run))
    }
}

data class SessionSummary(
    val sessionId: Long,
    val mode: SessionMode,
    val totalSeconds: Long,
    val pieceSeconds: Map<Long, Long>,
    val newLearned: Int,
    val newStable: Int,
    val newPerformance: Int,
    val newStableTransitions: Int,
    val xpGained: Int,
    val saved: Boolean,
    val origin: SessionOrigin = SessionOrigin.SELF,
    val startedAt: Long = 0,
)

class PracticeSessionManager(
    private val db: AppDatabase,
    private val settings: SettingsRepository,
    private val time: TimeSource,
    private val scope: CoroutineScope,
) {
    private val sessionDao = db.sessionDao()
    private val eventDao = db.eventDao()
    private val mutex = Mutex()
    private val _active = MutableStateFlow<ActiveSession?>(null)
    val active: StateFlow<ActiveSession?> = _active.asStateFlow()
    private var heartbeat: Job? = null
    private val json = Json { ignoreUnknownKeys = true }

    /** Restores a session interrupted by process death (as paused, with the last saved time). */
    suspend fun restore() = mutex.withLock {
        if (_active.value != null) return@withLock
        val entity = sessionDao.getActive() ?: return@withLock
        val pieces = sessionDao.getPieces(entity.id)
        if (pieces.isEmpty()) {
            sessionDao.delete(entity.id)
            return@withLock
        }
        val currentPiece = settings.getLong(KEY_CURRENT_PIECE, pieces.first().pieceId)
            .takeIf { id -> pieces.any { it.pieceId == id } } ?: pieces.first().pieceId
        val interleaving = settings.getString(KEY_INTERLEAVING)?.let {
            runCatching { json.decodeFromString(InterleavingState.serializer(), it) }.getOrNull()
        }
        _active.value = ActiveSession(
            sessionId = entity.id,
            mode = SessionMode.parse(entity.mode),
            startedAt = entity.startedAt,
            running = false,
            currentPieceId = currentPiece,
            accumulatedMs = pieces.associate { it.pieceId to it.seconds * 1000 },
            segmentStartElapsed = null,
            interleaving = if (entity.mode == SessionMode.INTERLEAVING.name) interleaving else null,
            origin = SessionOrigin.parse(entity.origin),
            focusRange = settings.getString(KEY_RANGE)?.let { parseRange(it) },
        )
    }

    /** Starts a new session, or switches the running one to [pieceId]. */
    suspend fun start(
        pieceId: Long,
        mode: SessionMode = SessionMode.FOCUS,
        interleaving: InterleavingState? = null,
        origin: SessionOrigin = SessionOrigin.SELF,
        focusRange: IntRange? = null,
    ): ActiveSession =
        mutex.withLock {
            val existing = _active.value
            if (existing != null) {
                val now = time.elapsed()
                val updated = existing.copy(
                    accumulatedMs = existing.folded(now).let { if (pieceId in it) it else it + (pieceId to 0L) },
                    currentPieceId = pieceId,
                    running = true,
                    segmentStartElapsed = now,
                    interleaving = interleaving ?: existing.interleaving,
                    mode = if (interleaving != null) SessionMode.INTERLEAVING else existing.mode,
                    blockStartTotalMs = if (interleaving != null) existing.totalMs(now) else existing.blockStartTotalMs,
                    focusRange = focusRange ?: existing.focusRange.takeIf { existing.currentPieceId == pieceId },
                )
                setState(updated)
                persist(updated)
                return@withLock updated
            }
            val nowWall = time.now()
            val id = sessionDao.insert(
                PracticeSessionEntity(
                    startedAt = nowWall, endedAt = null, epochDay = time.dayOf(nowWall).toEpochDay(),
                    mode = mode.name, totalSeconds = 0, note = "", active = true, origin = origin.name,
                ),
            )
            val session = ActiveSession(
                sessionId = id, mode = mode, startedAt = nowWall, running = true, currentPieceId = pieceId,
                accumulatedMs = mapOf(pieceId to 0L), segmentStartElapsed = time.elapsed(),
                interleaving = interleaving, origin = origin, focusRange = focusRange,
            )
            setState(session)
            persist(session)
            session
        }

    suspend fun pause() = mutex.withLock {
        val s = _active.value ?: return@withLock
        if (!s.running) return@withLock
        val now = time.elapsed()
        val updated = s.copy(running = false, accumulatedMs = s.folded(now), segmentStartElapsed = null)
        setState(updated)
        persist(updated)
    }

    suspend fun resume() = mutex.withLock {
        val s = _active.value ?: return@withLock
        if (s.running) return@withLock
        val updated = s.copy(running = true, segmentStartElapsed = time.elapsed())
        setState(updated)
        persist(updated)
    }

    suspend fun switchPiece(pieceId: Long) = mutex.withLock {
        val s = _active.value ?: return@withLock
        if (s.currentPieceId == pieceId) return@withLock
        val now = time.elapsed()
        val folded = s.folded(now)
        val updated = s.copy(
            currentPieceId = pieceId,
            accumulatedMs = if (pieceId in folded) folded else folded + (pieceId to 0L),
            segmentStartElapsed = if (s.running) now else null,
        )
        setState(updated)
        persist(updated)
    }

    /** Updates the interleaving plan (new block): also restarts the block clock. */
    suspend fun updateInterleaving(state: InterleavingState, newBlock: Boolean) = mutex.withLock {
        val s = _active.value ?: return@withLock
        val now = time.elapsed()
        val pieceId = state.current?.pieceId ?: s.currentPieceId
        val folded = s.folded(now)
        val updated = s.copy(
            interleaving = state,
            currentPieceId = pieceId,
            accumulatedMs = if (pieceId in folded) folded else folded + (pieceId to 0L),
            segmentStartElapsed = if (s.running) now else null,
            blockStartTotalMs = if (newBlock) s.totalMs(now) else s.blockStartTotalMs,
        )
        setState(updated)
        persist(updated)
    }

    /**
     * Ends the session. Sessions shorter than [MIN_SAVED_SECONDS] are discarded unless they
     * contain progress. Returns a summary of what was achieved.
     */
    suspend fun stop(discard: Boolean = false): SessionSummary? = mutex.withLock {
        val s = _active.value ?: return@withLock null
        heartbeat?.cancel()
        val now = time.elapsed()
        val pieceMs = s.folded(now)
        val totalSeconds = pieceMs.values.sum() / 1000
        val events = eventDao.getForSession(s.sessionId)
        val rules = settings.current.xpRules
        val deltas = events.map {
            ProgressDelta(hu.voxbenedicta.repertoire.domain.model.ProgressTarget.fromCode(it.target), it.index, it.fromLevel, it.toLevel, it.prevMax, it.newMax)
        }
        val bars = events.filter { it.target == 0 }
        fun first(level: Int) = bars.count { it.prevMax < level && it.newMax >= level }
        val keep = !discard && (totalSeconds >= MIN_SAVED_SECONDS || events.isNotEmpty())
        db.withTransaction {
            if (keep) {
                val entity = sessionDao.getById(s.sessionId)
                if (entity != null) {
                    sessionDao.update(entity.copy(endedAt = time.now(), totalSeconds = totalSeconds, active = false))
                    sessionDao.deletePieces(s.sessionId)
                    sessionDao.upsertPieces(
                        pieceMs.filter { it.value >= 1000 }.map { SessionPieceEntity(s.sessionId, it.key, it.value / 1000) },
                    )
                }
            } else {
                sessionDao.delete(s.sessionId)
            }
        }
        settings.putString(KEY_INTERLEAVING, null)
        settings.putString(KEY_RANGE, null)
        _active.value = null
        SessionSummary(
            sessionId = s.sessionId,
            mode = s.mode,
            totalSeconds = totalSeconds,
            pieceSeconds = pieceMs.mapValues { it.value / 1000 }.filterValues { it > 0 },
            newLearned = first(BarState.LEARNED.level),
            newStable = first(BarState.STABLE.level),
            newPerformance = first(BarState.PERFORMANCE_READY.level),
            newStableTransitions = events.count { it.target == 1 && it.prevMax < TransitionState.STABLE.level && it.newMax >= TransitionState.STABLE.level },
            xpGained = rules.xpFor(deltas),
            saved = keep,
            origin = s.origin,
            startedAt = s.startedAt,
        )
    }

    /** Session id to attach to progress events (null when no timer is active). */
    fun currentSessionId(): Long? = _active.value?.sessionId

    private fun setState(s: ActiveSession) {
        _active.value = s
        settings.putLong(KEY_CURRENT_PIECE, s.currentPieceId)
        settings.putString(KEY_INTERLEAVING, s.interleaving?.let { json.encodeToString(InterleavingState.serializer(), it) })
        settings.putString(KEY_RANGE, s.focusRange?.let { "${it.first}-${it.last}" })
        if (s.running) ensureHeartbeat() else heartbeat?.cancel()
    }

    private fun ensureHeartbeat() {
        if (heartbeat?.isActive == true) return
        heartbeat = scope.launch {
            while (isActive) {
                delay(HEARTBEAT_MS)
                mutex.withLock { _active.value?.let { persist(it) } }
            }
        }
    }

    private suspend fun persist(s: ActiveSession) {
        val now = time.elapsed()
        val pieceMs = s.folded(now)
        db.withTransaction {
            val entity = sessionDao.getById(s.sessionId) ?: return@withTransaction
            sessionDao.update(entity.copy(totalSeconds = pieceMs.values.sum() / 1000, mode = s.mode.name))
            sessionDao.upsertPieces(pieceMs.map { SessionPieceEntity(s.sessionId, it.key, it.value / 1000) })
        }
    }

    companion object {
        const val MIN_SAVED_SECONDS = 30L
        const val HEARTBEAT_MS = 30_000L
        private const val KEY_CURRENT_PIECE = "session.currentPiece"
        private const val KEY_INTERLEAVING = "session.interleaving"
        private const val KEY_RANGE = "session.focusRange"

        private fun parseRange(text: String): IntRange? {
            val parts = text.split('-')
            val a = parts.getOrNull(0)?.toIntOrNull() ?: return null
            val b = parts.getOrNull(1)?.toIntOrNull() ?: return null
            return if (b >= a) a..b else null
        }
    }
}
