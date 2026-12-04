package hu.voxbenedicta.repertoire.domain.model

/**
 * Learning state of a single bar. The [level] is persisted, so the order and the
 * numeric values must never change.
 */
enum class BarState(val level: Int) {
    NOT_STARTED(0),
    LEARNING(1),
    LEARNED(2),
    STABLE(3),
    PERFORMANCE_READY(4);

    fun next(): BarState = fromLevel(level + 1)

    companion object {
        const val MAX_LEVEL = 4
        fun fromLevel(level: Int): BarState = entries[level.coerceIn(0, MAX_LEVEL)]
    }
}

/** State of the connection (bridge) between bar `i` and bar `i + 1`. */
enum class TransitionState(val level: Int) {
    NONE(0),
    PRACTICING(1),
    STABLE(2);

    companion object {
        const val MAX_LEVEL = 2
        fun fromLevel(level: Int): TransitionState = entries[level.coerceIn(0, MAX_LEVEL)]
    }
}

enum class PieceCategory {
    ACTIVE,
    STABILIZING,
    CONCERT_READY,
    MAINTAINED,
    LATER;

    companion object {
        fun parse(value: String?): PieceCategory =
            entries.firstOrNull { it.name == value } ?: ACTIVE
    }
}

enum class ProgressTarget(val code: Int) {
    BAR(0),
    TRANSITION(1);

    companion object {
        fun fromCode(code: Int): ProgressTarget = if (code == 1) TRANSITION else BAR
    }
}

enum class SessionMode {
    FOCUS,
    INTERLEAVING,
    MANUAL,

    /** Minimal, uninterrupted practice; rewards are shown only at the end. */
    FLOW,

    /** 4.0: guided anticipation / overlapping chaining. */
    CHAINING,

    /** 5.1: Rest-Pause cycles — per-piece blocks of practice segments and micro-rests. Only net practice is logged. */
    REST_PAUSE;

    companion object {
        fun parse(value: String?): SessionMode = entries.firstOrNull { it.name == value } ?: FOCUS
    }
}
