package hu.voxbenedicta.lifequest.data.session

import hu.voxbenedicta.lifequest.data.settings.SettingsRepository
import hu.voxbenedicta.lifequest.data.util.TimeSource
import hu.voxbenedicta.lifequest.domain.engage.SessionOrigin
import hu.voxbenedicta.lifequest.domain.model.Tier
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** One step of an interleaving rotation. A null quest id is a short break. */
@Serializable
data class InterleaveStep(val questId: Long?, val minutes: Int)

@Serializable
data class FocusSession(
    val interleave: List<InterleaveStep> = emptyList(),
    val stepIndex: Int = 0,
    /** Quest currently being worked on (null during a break). */
    val currentQuestId: Long?,
    val running: Boolean,
    /** Finished time per quest (ms), excluding the running segment. */
    val questMs: Map<Long, Long> = emptyMap(),
    val breakMs: Long = 0,
    val segmentStart: Long? = null,
    /** Monotonic total at the start of the current interleaving step. */
    val stepStartTotalMs: Long = 0,
    val tiers: Map<Long, Tier> = emptyMap(),
    val amounts: Map<Long, Double> = emptyMap(),
    val startedAt: Long = 0,
    /** 2.0: how the session was started (analytics and discovery achievements only). */
    val origin: SessionOrigin = SessionOrigin.SELF,
) {
    val isInterleaving: Boolean get() = interleave.isNotEmpty()
    val currentStep: InterleaveStep? get() = interleave.getOrNull(stepIndex)

    fun runningMs(now: Long): Long = if (running && segmentStart != null) (now - segmentStart).coerceAtLeast(0) else 0
    fun totalMs(now: Long): Long = questMs.values.sum() + breakMs + runningMs(now)
    fun questTotalMs(questId: Long, now: Long): Long = (questMs[questId] ?: 0) + if (currentQuestId == questId) runningMs(now) else 0
    fun stepElapsedMs(now: Long): Long = (totalMs(now) - stepStartTotalMs).coerceAtLeast(0)

    /** Folds the running segment into the per-quest totals. */
    fun folded(now: Long): FocusSession {
        val run = runningMs(now)
        if (run == 0L) return copy(segmentStart = if (running) now else null)
        return if (currentQuestId == null) copy(breakMs = breakMs + run, segmentStart = now)
        else copy(questMs = questMs + (currentQuestId to ((questMs[currentQuestId] ?: 0) + run)), segmentStart = now)
    }
}

/**
 * Focus and interleaving timer. Time is measured with a monotonic clock, attributed to the
 * quest in focus, and the session survives process death (restored paused).
 * Switching is always a suggestion: [next] is only called when the user chooses it.
 */
class FocusSessionManager(private val settings: SettingsRepository, private val time: TimeSource) {
    private val json = Json { ignoreUnknownKeys = true }
    private val _state = MutableStateFlow<FocusSession?>(restore())
    val state: StateFlow<FocusSession?> = _state.asStateFlow()

    private fun restore(): FocusSession? = settings.getString(KEY)?.let {
        runCatching { json.decodeFromString(FocusSession.serializer(), it) }.getOrNull()
    }?.let { s -> if (s.running) s.copy(running = false, segmentStart = null) else s }

    private fun set(s: FocusSession?) {
        _state.value = s
        settings.putString(KEY, s?.let { json.encodeToString(FocusSession.serializer(), it) })
    }

    fun startFocus(questId: Long, tier: Tier, origin: SessionOrigin = SessionOrigin.SELF) {
        val now = time.elapsed()
        val existing = _state.value
        if (existing != null) {
            val f = existing.folded(now)
            set(f.copy(currentQuestId = questId, running = true, segmentStart = now, tiers = f.tiers + (questId to (f.tiers[questId] ?: tier))))
            return
        }
        set(FocusSession(currentQuestId = questId, running = true, segmentStart = now, tiers = mapOf(questId to tier), startedAt = time.now(), origin = origin))
    }

    fun startInterleave(steps: List<InterleaveStep>, defaultTier: Tier = Tier.NORMAL, origin: SessionOrigin = SessionOrigin.SELF) {
        val clean = steps.filter { it.minutes > 0 }
        if (clean.isEmpty()) return
        val now = time.elapsed()
        set(
            FocusSession(
                interleave = clean, stepIndex = 0, currentQuestId = clean.first().questId, running = true, segmentStart = now,
                tiers = clean.mapNotNull { it.questId }.distinct().associateWith { defaultTier }, startedAt = time.now(), origin = origin,
            ),
        )
    }

    fun pause() {
        val s = _state.value ?: return
        if (!s.running) return
        set(s.folded(time.elapsed()).copy(running = false, segmentStart = null))
    }

    fun resume() {
        val s = _state.value ?: return
        if (s.running) return
        set(s.copy(running = true, segmentStart = time.elapsed()))
    }

    /** Moves to the next interleaving step (wrapping around). */
    fun next() = jumpTo(((_state.value?.stepIndex ?: 0) + 1))

    fun jumpTo(index: Int) {
        val s = _state.value ?: return
        if (!s.isInterleaving) return
        val now = time.elapsed()
        val f = s.folded(now)
        val i = Math.floorMod(index, s.interleave.size)
        set(f.copy(stepIndex = i, currentQuestId = s.interleave[i].questId, stepStartTotalMs = f.totalMs(now), segmentStart = if (s.running) now else null))
    }

    /** "Keep going": restart the current step's clock without switching. */
    fun extendStep() {
        val s = _state.value ?: return
        set(s.copy(stepStartTotalMs = s.totalMs(time.elapsed())))
    }

    fun setTier(questId: Long, tier: Tier) {
        val s = _state.value ?: return
        set(s.copy(tiers = s.tiers + (questId to tier)))
    }

    fun addAmount(questId: Long, delta: Double) {
        val s = _state.value ?: return
        val v = ((s.amounts[questId] ?: 0.0) + delta).coerceAtLeast(0.0)
        set(s.copy(amounts = s.amounts + (questId to v)))
    }

    fun setAmount(questId: Long, value: Double?) {
        val s = _state.value ?: return
        set(s.copy(amounts = if (value == null) s.amounts - questId else s.amounts + (questId to value.coerceAtLeast(0.0))))
    }

    /** Ends the session and returns the final per-quest totals (seconds) for logging. */
    fun finish(): FocusSession? {
        val s = _state.value ?: return null
        val f = s.folded(time.elapsed()).copy(running = false, segmentStart = null)
        set(null)
        return f
    }

    fun discard() = set(null)

    companion object {
        private const val KEY = "focus.session"
    }
}
