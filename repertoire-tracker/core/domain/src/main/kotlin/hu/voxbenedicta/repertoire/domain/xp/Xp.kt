package hu.voxbenedicta.repertoire.domain.xp

import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.model.ProgressTarget
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import hu.voxbenedicta.repertoire.domain.progress.ProgressDelta
import kotlinx.serialization.Serializable

/**
 * XP rewards for the first time a bar (or a transition) reaches a state.
 *
 * XP is always derived from the *best-ever* states stored per bar, so:
 *  - marking the same state again never pays twice,
 *  - dropping a bar back and re-raising it never pays twice,
 *  - jumping straight from "not started" to "stable" pays every level passed,
 *  - changing the reward values re-scores the whole documented history consistently.
 */
@Serializable
data class XpRules(
    val learningStarted: Int = DEFAULT_LEARNING_STARTED,
    val learned: Int = DEFAULT_LEARNED,
    val stable: Int = DEFAULT_STABLE,
    val performanceReady: Int = DEFAULT_PERFORMANCE_READY,
    val transitionStable: Int = DEFAULT_TRANSITION_STABLE,
    /** Rest-Pause: XP per full minute of net (active) practice in a piece's block. Rest never counts. */
    val practiceMinute: Int = DEFAULT_PRACTICE_MINUTE,
    /** Rest-Pause: XP for a completed block (every segment ended, at least half the planned practice done). */
    val restPauseBlock: Int = DEFAULT_REST_PAUSE_BLOCK,
    /** 6.0: XP per unit of documented musical growth outside the bar map (see IrzRewards). */
    val musicianship: Int = DEFAULT_MUSICIANSHIP,
) {
    fun sanitized(): XpRules = XpRules(
        learningStarted.coerceIn(0, MAX_VALUE),
        learned.coerceIn(0, MAX_VALUE),
        stable.coerceIn(0, MAX_VALUE),
        performanceReady.coerceIn(0, MAX_VALUE),
        transitionStable.coerceIn(0, MAX_VALUE),
        practiceMinute.coerceIn(0, MAX_PRACTICE_MINUTE),
        restPauseBlock.coerceIn(0, MAX_VALUE),
        musicianship.coerceIn(0, MAX_VALUE),
    )

    fun rewardForReaching(state: BarState): Int = when (state) {
        BarState.NOT_STARTED -> 0
        BarState.LEARNING -> learningStarted
        BarState.LEARNED -> learned
        BarState.STABLE -> stable
        BarState.PERFORMANCE_READY -> performanceReady
    }

    /** Total XP a bar has earned when its best-ever level is [maxLevel]. */
    fun barXpForMax(maxLevel: Int): Int {
        var sum = 0
        for (level in 1..maxLevel.coerceIn(0, BarState.MAX_LEVEL)) {
            sum += rewardForReaching(BarState.fromLevel(level))
        }
        return sum
    }

    fun transitionXpForMax(maxLevel: Int): Int =
        if (maxLevel >= TransitionState.STABLE.level) transitionStable else 0

    fun xpFor(delta: ProgressDelta): Int = when (delta.target) {
        ProgressTarget.BAR -> barXpForMax(delta.newMax) - barXpForMax(delta.prevMax)
        ProgressTarget.TRANSITION -> transitionXpForMax(delta.newMax) - transitionXpForMax(delta.prevMax)
    }.coerceAtLeast(0)

    fun xpFor(deltas: Collection<ProgressDelta>): Int = deltas.sumOf { xpFor(it) }

    fun xpFor(progress: PieceProgress): Long {
        val barTable = IntArray(BarState.MAX_LEVEL + 1) { barXpForMax(it) }
        var total = 0L
        for (i in progress.barMax.indices) total += barTable[progress.barMax[i]]
        total += progress.transitionMax.countAtLeast(TransitionState.STABLE.level).toLong() * transitionStable
        return total
    }

    fun totalXp(pieces: Collection<Piece>): Long = pieces.sumOf { xpFor(it.progress) }

    companion object {
        const val DEFAULT_LEARNING_STARTED = 2
        const val DEFAULT_LEARNED = 10
        const val DEFAULT_STABLE = 15
        const val DEFAULT_PERFORMANCE_READY = 20
        const val DEFAULT_TRANSITION_STABLE = 5
        const val DEFAULT_PRACTICE_MINUTE = 1
        const val DEFAULT_REST_PAUSE_BLOCK = 5
        const val DEFAULT_MUSICIANSHIP = 10
        const val MAX_PRACTICE_MINUTE = 10
        const val MAX_VALUE = 1000
        val DEFAULT = XpRules()
    }
}

data class LevelInfo(
    val level: Int,
    val totalXp: Long,
    val levelStartXp: Long,
    val nextLevelXp: Long,
) {
    val xpIntoLevel: Long get() = totalXp - levelStartXp
    val xpForLevel: Long get() = nextLevelXp - levelStartXp
    val xpToNext: Long get() = (nextLevelXp - totalXp).coerceAtLeast(0)
    val fraction: Float get() = if (xpForLevel <= 0) 1f else (xpIntoLevel.toFloat() / xpForLevel).coerceIn(0f, 1f)
    val tier: LevelTier get() = LevelTier.forLevel(level)
}

/**
 * Global "documented progress" level. The curve is gentle at the start (the first
 * ~20 learned bars already give level 2) and grows quadratically afterwards.
 * The level says nothing about musicianship — only about progress logged in the app.
 */
object LevelSystem {
    const val MAX_LEVEL = 999

    /** Cumulative XP needed to reach [level] (level 1 = 0 XP). */
    fun xpRequiredFor(level: Int): Long {
        val n = (level.coerceIn(1, MAX_LEVEL) - 1).toLong()
        return 50L * n * n + 150L * n
    }

    fun levelFor(totalXp: Long): LevelInfo {
        val xp = totalXp.coerceAtLeast(0)
        // Invert 50n² + 150n = xp, then correct for rounding.
        var level = (((-150.0 + kotlin.math.sqrt(150.0 * 150.0 + 200.0 * xp)) / 100.0).toInt() + 1)
            .coerceIn(1, MAX_LEVEL)
        while (level < MAX_LEVEL && xpRequiredFor(level + 1) <= xp) level++
        while (level > 1 && xpRequiredFor(level) > xp) level--
        val start = xpRequiredFor(level)
        val next = if (level >= MAX_LEVEL) start else xpRequiredFor(level + 1)
        return LevelInfo(level, xp, start, next)
    }
}

enum class LevelTier(val minLevel: Int) {
    FIRST_STEPS(1),
    PATHFINDER(5),
    EXPLORER(10),
    CARTOGRAPHER(20),
    VOYAGER(35),
    CHRONICLER(50),
    ARCHIVIST(75),
    LEGEND_KEEPER(100);

    /** The great ranks (level 50 and beyond) are celebrated as legendary. */
    val isLegendary: Boolean get() = this >= CHRONICLER

    companion object {
        fun forLevel(level: Int): LevelTier = entries.last { level >= it.minLevel }
    }
}

/**
 * How a level-up is staged: a plain new level, a new rank (the tier changed) or a
 * legendary rank (one of the great tiers). Each has its own ceremony, sound and haptic.
 */
enum class Ascension {
    LEVEL, RANK, LEGENDARY;

    companion object {
        /** The ascension from [before] to [after], or null when the level did not rise. */
        fun of(before: Int, after: Int): Ascension? {
            if (after <= before) return null
            val from = LevelTier.forLevel(before)
            val to = LevelTier.forLevel(after)
            return when {
                to == from -> LEVEL
                to.isLegendary -> LEGENDARY
                else -> RANK
            }
        }
    }
}
