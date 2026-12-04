package hu.voxbenedicta.repertoire.data.restpause

import androidx.room.withTransaction
import hu.voxbenedicta.repertoire.data.db.AppDatabase
import hu.voxbenedicta.repertoire.data.db.PracticeSessionEntity
import hu.voxbenedicta.repertoire.data.db.RpBlockEntity
import hu.voxbenedicta.repertoire.data.db.RpCycleEntity
import hu.voxbenedicta.repertoire.data.db.SessionPieceEntity
import hu.voxbenedicta.repertoire.data.session.PracticeSessionManager
import hu.voxbenedicta.repertoire.data.session.SessionSummary
import hu.voxbenedicta.repertoire.data.settings.SettingsRepository
import hu.voxbenedicta.repertoire.data.util.TimeSource
import hu.voxbenedicta.repertoire.domain.engage.SessionOrigin
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.ProgressTarget
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import hu.voxbenedicta.repertoire.domain.progress.ProgressDelta
import hu.voxbenedicta.repertoire.domain.restpause.RestPausePlanner
import hu.voxbenedicta.repertoire.domain.restpause.RestPauseXp
import hu.voxbenedicta.repertoire.domain.restpause.RpBlockPlan
import hu.voxbenedicta.repertoire.domain.restpause.RpBlockTally
import hu.voxbenedicta.repertoire.domain.restpause.RpCycleStatus
import hu.voxbenedicta.repertoire.domain.restpause.RpRating
import hu.voxbenedicta.repertoire.domain.restpause.RpRun
import hu.voxbenedicta.repertoire.domain.restpause.RpSignal
import hu.voxbenedicta.repertoire.domain.restpause.RpSlot
import hu.voxbenedicta.repertoire.domain.restpause.RpTick
import hu.voxbenedicta.repertoire.domain.xp.XpRules
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import java.time.Instant

/**
 * One stretch at the instrument inside a cycle. It is an ordinary practice session
 * (mode REST_PAUSE) whose piece times are the *net* practice of this stretch only — so a cycle
 * interrupted in the morning and resumed in the evening gives two sessions on the right days.
 */
@Serializable
data class RpSitting(
    val sessionId: Long,
    val startedAt: Long,
    val epochDay: Long,
    /** Net practice per piece (ms) when the sitting began. */
    val baseNet: Map<Long, Long> = emptyMap(),
    /** Net practice per block (ms) and the completed blocks when the sitting began (for XP and block days). */
    val baseBlocks: Map<Int, Long> = emptyMap(),
    val baseCompleted: Set<Int> = emptySet(),
    /** Clock values of the last save: a cycle restored after the process died continues from here. */
    val persistElapsed: Long = 0,
    val persistWall: Long = 0,
)

/** The cycle that is open right now (running, paused or waiting to be resumed). */
data class RpLive(
    val cycleId: Long,
    val run: RpRun,
    val slot: RpSlot,
    val startedAt: Long,
    val epochDay: Long,
    /** Non-null while the musician is in a sitting. */
    val sitting: RpSitting?,
)

/** What a closed sitting gave: an ordinary session summary plus its practice XP. */
data class RpSittingResult(val summary: SessionSummary, val practiceXp: Int, val cycleFinished: Boolean)

/**
 * Runs Rest-Pause cycles. The timer itself is the pure [RpRun]; this class keeps it, saves it
 * (every step change and every [HEARTBEAT_MS]), writes the net practice into the ordinary
 * session tables, and wakes up exactly at each boundary to announce it through [signals].
 * A foreground service keeps the process (and the CPU) awake while a cycle runs, so the
 * wake-ups stay exact with the screen off.
 */
class RestPauseEngine(
    private val db: AppDatabase,
    private val settings: SettingsRepository,
    private val time: TimeSource,
    private val scope: CoroutineScope,
    val repo: RestPauseRepository,
) {
    private val dao = db.restPauseDao()
    private val sessionDao = db.sessionDao()
    private val mutex = Mutex()
    private val _live = MutableStateFlow<RpLive?>(null)
    val live: StateFlow<RpLive?> = _live.asStateFlow()
    private val _signals = MutableSharedFlow<RpSignal>(extraBufferCapacity = 8)

    /** Boundaries as they happen (one per wake-up: the latest, if several passed at once). */
    val signals: SharedFlow<RpSignal> = _signals.asSharedFlow()

    private var loop: Job? = null
    private var lastPersist = 0L
    private var restored = false

    /** Session id to attach bar progress to while a sitting runs. */
    fun currentSessionId(): Long? = _live.value?.sitting?.sessionId

    /** At start-up: the open cycle comes back paused where it was last saved (never with invented time). */
    suspend fun restore() = mutex.withLock {
        if (restored) return@withLock
        restored = true
        restoreLocked()
    }

    /** After a backup was restored: forget the in-memory cycle and load what is in the database now. */
    suspend fun reload() = mutex.withLock {
        loop?.cancel()
        _live.value = null
        restoreLocked()
    }

    private suspend fun restoreLocked() {
        val open = dao.getOpenCycles()
        for (old in open.drop(1)) closeEntityLocked(old)
        val c = open.firstOrNull() ?: return
        var run = decodeRun(c.run)
        if (run == null) {
            dao.upsertCycle(c.copy(status = RpCycleStatus.CLOSED.name, endedAt = c.updatedAt, sitting = null))
            return
        }
        val sitting = c.sitting?.let { decodeSitting(it) }
        if (run.since != null) run = run.pause(sitting?.persistElapsed?.takeIf { it > 0 } ?: run.since!!)
        var live = RpLive(c.id, run, RpSlot.parse(c.slot), c.startedAt, c.epochDay, sitting)
        if (sitting != null) {
            closeSittingLocked(live, endedAtWall = sitting.persistWall.takeIf { it > 0 } ?: c.updatedAt, elapsed = sitting.persistElapsed.takeIf { it > 0 } ?: run.since ?: 0)
            live = live.copy(sitting = null)
        }
        if (run.finished) {
            persistLocked(live, status = RpCycleStatus.DONE, endedAt = c.updatedAt)
        } else {
            persistLocked(live)
            _live.value = live
        }
    }

    /** Starts a new cycle through [pieceIds] (any open cycle is closed first and kept in the statistics). */
    suspend fun startCycle(pieceIds: List<Long>): RpLive? = mutex.withLock {
        val existing = dao.pieceIds().toSet()
        val ids = pieceIds.distinct().filter { it in existing }
        if (ids.isEmpty()) return@withLock null
        _live.value?.let { endLocked(it, keepOpen = false) }
        val prefs = settings.current.restPause.sanitized()
        val nowWall = time.now()
        val day = time.dayOf(nowWall).toEpochDay()
        val rotation = dao.countCyclesOn(day)
        val order = RestPausePlanner.order(ids, rotation, prefs.rotateOrder)
        val configs = repo.configsFor(order)
        val plan = RestPausePlanner.plan(order.map { RpBlockPlan(it, configs.getValue(it)) }, prefs.betweenPiecesSec, prefs.autoAdvance)
        val slot = RpSlot.ofHour(Instant.ofEpochMilli(nowWall).atZone(time.zone()).hour)
        val run = RpRun.start(plan, time.elapsed())
        val id = dao.insertCycle(
            RpCycleEntity(
                startedAt = nowWall, updatedAt = nowWall, endedAt = null, epochDay = day, slot = slot.name,
                status = RpCycleStatus.OPEN.name, run = encodeRun(run), sitting = null, netPracticeSec = 0, restSec = 0, pieceRestSec = 0,
            ),
        )
        settings.update { it.copy(restPause = it.restPause.copy(lastPieceIds = pieceIds.distinct())) }
        val live = RpLive(id, run, slot, nowWall, day, openSittingLocked(run))
        _live.value = live
        persistLocked(live)
        _signals.tryEmit(RpSignal.PRACTICE_START)
        ensureLoop()
        live
    }

    /** Back at the instrument: opens a sitting if needed and lets the clock run. */
    suspend fun resume() = mutex.withLock {
        val l = _live.value ?: return@withLock
        val now = time.elapsed()
        val sitting = l.sitting ?: openSittingLocked(l.run)
        val run = l.run.resume(now)
        val next = l.copy(run = run, sitting = sitting)
        _live.value = next
        persistLocked(next)
        ensureLoop()
    }

    suspend fun pause() = mutate { run, now -> RpTick(run.pause(now), emptyList()) }

    suspend fun skip() = mutate { run, now -> run.skip(now) }

    suspend fun skipBlock() = mutate { run, now -> run.skipBlock(now) }

    /** Manual mode: the next step. */
    suspend fun next() = mutate { run, now -> run.next(now) }

    suspend fun rate(block: Int, rating: RpRating) = mutate { run, _ -> RpTick(run.rate(block, rating), emptyList()) }

    /** Switches between automatic and manual advance for the running cycle (and for later ones). */
    suspend fun setAutoAdvance(auto: Boolean) {
        settings.update { it.copy(restPause = it.restPause.copy(autoAdvance = auto)) }
        mutate { run, now ->
            val r = run.at(now).run.let { it.copy(plan = it.plan.copy(autoAdvance = auto)) }
            if (auto && r.waiting) r.next(now) else RpTick(r, emptyList())
        }
    }

    private suspend fun mutate(op: (RpRun, Long) -> RpTick) = mutex.withLock {
        val l = _live.value ?: return@withLock
        val now = time.elapsed()
        val before = l.run.at(now)
        val t = op(before.run, now)
        val next = l.copy(run = t.run)
        _live.value = next
        persistLocked(next)
        (t.crossings.lastOrNull() ?: before.crossings.lastOrNull())?.let { _signals.tryEmit(it.signal) }
        ensureLoop()
    }

    /** Folds the clock; saves and announces crossed boundaries. Safe to call any time (idempotent). */
    suspend fun tick(): RpSignal? = mutex.withLock {
        val l = _live.value ?: return@withLock null
        val now = time.elapsed()
        val t = l.run.at(now)
        if (t.crossings.isNotEmpty()) {
            val next = l.copy(run = t.run)
            _live.value = next
            persistLocked(next)
            val signal = t.crossings.last().signal
            _signals.tryEmit(signal)
            return@withLock signal
        }
        if (l.sitting != null && now - lastPersist >= HEARTBEAT_MS) persistLocked(l)
        null
    }

    /** "Later": pauses, closes the sitting (saved as a session) and keeps the cycle open to resume. */
    suspend fun leave(): RpSittingResult? = mutex.withLock {
        val l = _live.value ?: return@withLock null
        endLocked(l, keepOpen = true)
    }

    /** Ends the cycle (finished or not — an unfinished cycle is simply kept as it is, never penalised). */
    suspend fun finish(): RpSittingResult? = mutex.withLock {
        val l = _live.value ?: return@withLock null
        endLocked(l, keepOpen = false)
    }

    private suspend fun endLocked(l: RpLive, keepOpen: Boolean): RpSittingResult? {
        loop?.cancel()
        val now = time.elapsed()
        val run = l.run.pause(now)
        val paused = l.copy(run = run)
        val result = closeSittingLocked(paused, endedAtWall = time.now(), elapsed = now)
        val closed = paused.copy(sitting = null)
        if (keepOpen && !run.finished) {
            persistLocked(closed)
            _live.value = closed
        } else {
            persistLocked(closed, status = if (run.finished) RpCycleStatus.DONE else RpCycleStatus.CLOSED, endedAt = time.now())
            _live.value = null
        }
        return result?.copy(cycleFinished = run.finished)
    }

    private suspend fun closeEntityLocked(c: RpCycleEntity) {
        val run = decodeRun(c.run)
        val sitting = c.sitting?.let { decodeSitting(it) }
        if (run != null && sitting != null) {
            val paused = run.pause(sitting.persistElapsed.takeIf { it > 0 } ?: run.since ?: 0)
            closeSittingLocked(RpLive(c.id, paused, RpSlot.parse(c.slot), c.startedAt, c.epochDay, sitting), sitting.persistWall.takeIf { it > 0 } ?: c.updatedAt, sitting.persistElapsed)
        }
        dao.upsertCycle(c.copy(status = if (run?.finished == true) RpCycleStatus.DONE.name else RpCycleStatus.CLOSED.name, endedAt = c.updatedAt, sitting = null))
    }

    private suspend fun openSittingLocked(run: RpRun): RpSitting {
        val nowWall = time.now()
        val now = time.elapsed()
        val day = time.dayOf(nowWall).toEpochDay()
        val id = sessionDao.insert(
            PracticeSessionEntity(
                startedAt = nowWall, endedAt = null, epochDay = day, mode = SessionMode.REST_PAUSE.name,
                totalSeconds = 0, note = "", active = false, origin = SessionOrigin.SELF.name,
            ),
        )
        val tallies = run.tallies(now)
        return RpSitting(
            sessionId = id, startedAt = nowWall, epochDay = day,
            baseNet = run.netByPiece(now),
            baseBlocks = tallies.associate { it.block to it.netMs },
            baseCompleted = tallies.filter { it.completed }.map { it.block }.toSet(),
            persistElapsed = now, persistWall = nowWall,
        )
    }

    /** Writes the sitting's session for good (or drops it when it holds less than half a minute and no progress). */
    private suspend fun closeSittingLocked(l: RpLive, endedAtWall: Long, elapsed: Long): RpSittingResult? {
        val s = l.sitting ?: return null
        val rules = settings.current.xpRules
        val tallies = l.run.tallies(elapsed)
        val pieceSec = sittingPieceSeconds(l.run, s, elapsed)
        val total = pieceSec.values.sum()
        val events = db.eventDao().getForSession(s.sessionId)
        val keep = total >= PracticeSessionManager.MIN_SAVED_SECONDS || events.isNotEmpty()
        val existingPieces = dao.pieceIds().toSet()
        db.withTransaction {
            val entity = sessionDao.getById(s.sessionId)
            if (keep && entity != null) {
                sessionDao.update(entity.copy(endedAt = endedAtWall, totalSeconds = total, active = false))
                sessionDao.deletePieces(s.sessionId)
                sessionDao.upsertPieces(pieceSec.filter { it.key in existingPieces && it.value > 0 }.map { SessionPieceEntity(s.sessionId, it.key, it.value) })
                for ((id, sec) in pieceSec) if (sec >= PracticeSessionManager.MIN_SAVED_SECONDS && id in existingPieces) db.pieceDao().touch(id, endedAtWall)
            } else if (entity != null) {
                sessionDao.delete(s.sessionId)
            }
        }
        if (!keep) return null
        val deltas = events.map { ProgressDelta(ProgressTarget.fromCode(it.target), it.index, it.fromLevel, it.toLevel, it.prevMax, it.newMax) }
        val bars = events.filter { it.target == 0 }
        fun first(level: Int) = bars.count { it.prevMax < level && it.newMax >= level }
        val practiceXp = (xpOf(tallies, rules) - baseXp(l.run, s, rules)).coerceAtLeast(0).toInt()
        val summary = SessionSummary(
            sessionId = s.sessionId,
            mode = SessionMode.REST_PAUSE,
            totalSeconds = total,
            pieceSeconds = pieceSec.filterValues { it > 0 },
            newLearned = first(BarState.LEARNED.level),
            newStable = first(BarState.STABLE.level),
            newPerformance = first(BarState.PERFORMANCE_READY.level),
            newStableTransitions = events.count { it.target == 1 && it.prevMax < TransitionState.STABLE.level && it.newMax >= TransitionState.STABLE.level },
            xpGained = rules.xpFor(deltas) + practiceXp,
            saved = true,
            origin = SessionOrigin.SELF,
            startedAt = s.startedAt,
        )
        return RpSittingResult(summary, practiceXp, l.run.finished)
    }

    private fun sittingPieceSeconds(run: RpRun, s: RpSitting, elapsed: Long): Map<Long, Long> =
        run.netByPiece(elapsed).mapValues { (id, ms) -> ((ms - (s.baseNet[id] ?: 0)).coerceAtLeast(0)) / 1000 }

    private fun xpOf(tallies: List<RpBlockTally>, rules: XpRules) = RestPauseXp.forTallies(tallies, rules.practiceMinute, rules.restPauseBlock)

    private fun baseXp(run: RpRun, s: RpSitting, rules: XpRules): Long =
        run.plan.blocks.indices.sumOf { b ->
            RestPauseXp.forBlock((s.baseBlocks[b] ?: 0) / 1000, b in s.baseCompleted, rules.practiceMinute, rules.restPauseBlock)
        }

    /** Net practice of the open sitting up to [elapsed] (what its session row holds once persisted at that moment). */
    fun sittingNetSec(l: RpLive, elapsed: Long): Long {
        val s = l.sitting ?: return 0
        return sittingPieceSeconds(l.run, s, elapsed).values.sum()
    }

    /** XP this cycle has earned so far (all its sittings). */
    fun cycleXp(run: RpRun, now: Long): Long = xpOf(run.tallies(now), settings.current.xpRules)

    private suspend fun persistLocked(l: RpLive, status: RpCycleStatus = RpCycleStatus.OPEN, endedAt: Long? = null) {
        val now = time.elapsed()
        val wall = time.now()
        val view = l.run.view(now)
        val tallies = view.blocks
        val existingPieces = dao.pieceIds().toSet()
        val sitting = l.sitting?.copy(persistElapsed = now, persistWall = wall)
        db.withTransaction {
            val old = dao.getBlocks(l.cycleId).associateBy { it.blockIndex }
            val today = sitting?.epochDay ?: time.dayOf(wall).toEpochDay()
            val rows = tallies.filter { it.started || old.containsKey(it.block) }.map { t ->
                val prev = old[t.block]
                val movedNow = sitting != null && t.netMs != (sitting.baseBlocks[t.block] ?: 0)
                RpBlockEntity(
                    cycleId = l.cycleId, blockIndex = t.block, pieceId = t.pieceId,
                    epochDay = if (prev == null || movedNow) today else prev.epochDay,
                    signature = t.signature, plannedPracticeSec = t.plannedPracticeMs / 1000,
                    netPracticeSec = t.netMs / 1000, restSec = t.restMs / 1000,
                    segmentsDone = t.segmentsDone, segmentsTotal = t.segmentsTotal, completed = t.completed,
                    concentration = t.rating?.concentration, fatigue = t.rating?.fatigue, updatedAt = wall,
                )
            }
            if (rows.isNotEmpty()) dao.upsertBlocks(rows)
            if (sitting != null) {
                val entity = sessionDao.getById(sitting.sessionId)
                if (entity != null) {
                    val pieceSec = sittingPieceSeconds(l.run, sitting, now).filter { it.value > 0 && it.key in existingPieces }
                    sessionDao.update(entity.copy(totalSeconds = pieceSec.values.sum()))
                    sessionDao.upsertPieces(pieceSec.map { SessionPieceEntity(sitting.sessionId, it.key, it.value) })
                }
            }
            val blockRest = tallies.sumOf { it.restMs }
            val c = dao.getCycle(l.cycleId)
            if (c != null) {
                dao.upsertCycle(
                    c.copy(
                        updatedAt = wall,
                        endedAt = endedAt ?: c.endedAt,
                        status = status.name,
                        run = encodeRun(l.run),
                        sitting = if (status == RpCycleStatus.OPEN) sitting?.let { encodeSitting(it) } else null,
                        netPracticeSec = view.netPracticeMs / 1000,
                        restSec = view.restMs / 1000,
                        pieceRestSec = (view.restMs - blockRest).coerceAtLeast(0) / 1000,
                    ),
                )
            }
        }
        if (sitting != null && _live.value?.cycleId == l.cycleId && _live.value?.sitting != null) {
            _live.value = _live.value?.copy(sitting = sitting)
        }
        lastPersist = now
    }

    private fun ensureLoop() {
        if (loop?.isActive == true) return
        loop = scope.launch {
            while (isActive) {
                val boundary = _live.value?.run?.nextBoundary() ?: break
                val wait = (boundary - time.elapsed()).coerceIn(0, HEARTBEAT_MS)
                delay(wait + 2)
                tick()
            }
        }
    }

    companion object {
        const val HEARTBEAT_MS = 20_000L
        private val json = RestPauseRepository.json

        fun encodeRun(r: RpRun): String = json.encodeToString(RpRun.serializer(), r)
        fun decodeRun(text: String): RpRun? = runCatching { json.decodeFromString(RpRun.serializer(), text) }.getOrNull()
        fun encodeSitting(s: RpSitting): String = json.encodeToString(RpSitting.serializer(), s)
        fun decodeSitting(text: String): RpSitting? = runCatching { json.decodeFromString(RpSitting.serializer(), text) }.getOrNull()
    }
}
