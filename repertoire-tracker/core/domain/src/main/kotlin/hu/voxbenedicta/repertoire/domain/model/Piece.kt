package hu.voxbenedicta.repertoire.domain.model

import hu.voxbenedicta.repertoire.domain.progress.PieceStats

/**
 * Current and best-ever states of every bar and every bar-to-bar transition of a piece.
 *
 * `barMax` / `transitionMax` remember the highest state ever reached. XP is derived from
 * them, which is what makes repeated toggling of the same state worthless.
 */
data class PieceProgress(
    val bars: LevelArray,
    val barMax: LevelArray,
    val transitions: LevelArray,
    val transitionMax: LevelArray,
) {
    init {
        require(bars.size == barMax.size) { "bars/barMax size mismatch" }
        require(transitions.size == transitionMax.size) { "transition size mismatch" }
        require(transitions.size == transitionCountFor(bars.size)) { "transition count must be bars - 1" }
    }

    val totalBars: Int get() = bars.size
    val totalTransitions: Int get() = transitions.size

    fun barState(index: Int): BarState = BarState.fromLevel(bars[index])
    fun transitionState(index: Int): TransitionState = TransitionState.fromLevel(transitions[index])

    /** Changes the number of bars, keeping the states of the bars that remain. */
    fun resized(newTotalBars: Int): PieceProgress {
        val t = transitionCountFor(newTotalBars)
        return PieceProgress(
            bars = bars.resized(newTotalBars),
            barMax = barMax.resized(newTotalBars),
            transitions = transitions.resized(t),
            transitionMax = transitionMax.resized(t),
        )
    }

    companion object {
        fun transitionCountFor(totalBars: Int): Int = (totalBars - 1).coerceAtLeast(0)

        fun empty(totalBars: Int): PieceProgress {
            val t = transitionCountFor(totalBars)
            return PieceProgress(
                LevelArray.zeros(totalBars), LevelArray.zeros(totalBars),
                LevelArray.zeros(t), LevelArray.zeros(t),
            )
        }

        fun decode(totalBars: Int, bars: String?, barMax: String?, transitions: String?, transitionMax: String?): PieceProgress {
            val t = transitionCountFor(totalBars)
            val b = LevelArray.decode(bars, totalBars, BarState.MAX_LEVEL)
            val bm = LevelArray.decode(barMax, totalBars, BarState.MAX_LEVEL)
            val tr = LevelArray.decode(transitions, t, TransitionState.MAX_LEVEL)
            val tm = LevelArray.decode(transitionMax, t, TransitionState.MAX_LEVEL)
            // Self-heal: the best-ever state can never be below the current state.
            val healedBarMax = bm.with(b.indices.filter { b[it] > bm[it] }.associateWith { b[it] })
            val healedTrMax = tm.with(tr.indices.filter { tr[it] > tm[it] }.associateWith { tr[it] })
            return PieceProgress(b, healedBarMax, tr, healedTrMax)
        }
    }
}

data class Piece(
    val id: Long = 0,
    val composer: String,
    val title: String,
    val movement: String = "",
    val totalBars: Int,
    val targetTempo: Int? = null,
    val difficulty: Int? = null,
    val coverPath: String? = null,
    val notes: String = "",
    val category: PieceCategory = PieceCategory.ACTIVE,
    val startEpochDay: Long,
    val archived: Boolean = false,
    val createdAt: Long = 0,
    val updatedAt: Long = 0,
    val lastPracticedAt: Long? = null,
    val completedAt: Long? = null,
    val sortOrder: Int = 0,
    val progress: PieceProgress = PieceProgress.empty(totalBars),
    /** The user's own favourite mark (feeds the recommendations, never required). */
    val favorite: Boolean = false,
    /** Musical era, for the era collections (optional). */
    val era: hu.voxbenedicta.repertoire.domain.engage.Era? = null,
    /** 3.0: where the score lives (e.g. the IMSLP work page), if known. */
    val sourceUrl: String? = null,
) {
    init {
        require(progress.totalBars == totalBars) { "Progress size must match totalBars" }
    }

    val stats: PieceStats by lazy(LazyThreadSafetyMode.PUBLICATION) { PieceStats.of(progress) }

    /** "Title – Movement" or just the title. */
    val fullTitle: String
        get() = if (movement.isBlank()) title else "$title – $movement"

    companion object {
        const val MAX_BARS = 5000
    }
}

data class ProgressEvent(
    val id: Long = 0,
    val pieceId: Long,
    val batchId: String,
    val timestamp: Long,
    val epochDay: Long,
    val target: ProgressTarget,
    val index: Int,
    val fromLevel: Int,
    val toLevel: Int,
    val prevMax: Int,
    val newMax: Int,
    val sessionId: Long? = null,
) {
    fun firstReached(level: Int): Boolean = prevMax < level && newMax >= level
    fun crossedUp(level: Int): Boolean = fromLevel < level && toLevel >= level
    fun crossedDown(level: Int): Boolean = fromLevel >= level && toLevel < level
}

data class SessionPieceTime(val pieceId: Long, val seconds: Long)

data class PracticeSession(
    val id: Long = 0,
    val startedAt: Long,
    val endedAt: Long?,
    val epochDay: Long,
    val mode: SessionMode,
    val totalSeconds: Long,
    val note: String = "",
    val pieces: List<SessionPieceTime> = emptyList(),
    /** How the session was started (for the optional engagement analytics). */
    val origin: hu.voxbenedicta.repertoire.domain.engage.SessionOrigin = hu.voxbenedicta.repertoire.domain.engage.SessionOrigin.SELF,
)

data class UnlockedAchievement(
    val key: String,
    val unlockedAt: Long,
    val batchId: String?,
    val pieceId: Long?,
)
