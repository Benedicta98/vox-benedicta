package hu.voxbenedicta.repertoire.domain.milestone

import hu.voxbenedicta.repertoire.domain.progress.PieceStats
import hu.voxbenedicta.repertoire.domain.progress.RepertoireTotals

/** Per-piece milestones based on the learned percentage. */
object PieceMilestones {
    val THRESHOLDS: List<Int> = listOf(10, 25, 50, 75, 90, 100)

    fun isReached(stats: PieceStats, threshold: Int): Boolean =
        stats.totalBars > 0 && stats.learned.toLong() * 100 >= threshold.toLong() * stats.totalBars

    fun reached(stats: PieceStats): List<Int> = THRESHOLDS.filter { isReached(stats, it) }

    /** Bars still needed to reach [threshold]. */
    fun barsNeeded(stats: PieceStats, threshold: Int): Int {
        if (stats.totalBars <= 0) return 0
        val required = ((threshold.toLong() * stats.totalBars + 99) / 100).toInt()
        return (required - stats.learned).coerceAtLeast(0)
    }

    fun next(stats: PieceStats): NextMilestone? {
        val threshold = THRESHOLDS.firstOrNull { !isReached(stats, it) } ?: return null
        return NextMilestone(threshold, barsNeeded(stats, threshold))
    }

    fun key(pieceId: Long, threshold: Int): String = "piece:$pieceId:$threshold"

    /** Parses a key produced by [key]; returns (pieceId, threshold) or null. */
    fun parseKey(key: String): Pair<Long, Int>? {
        val parts = key.split(':')
        if (parts.size != 3 || parts[0] != "piece") return null
        val id = parts[1].toLongOrNull() ?: return null
        val t = parts[2].toIntOrNull() ?: return null
        return id to t
    }
}

data class NextMilestone(val threshold: Int, val barsNeeded: Int)

enum class AchievementMetric {
    LEARNED_BARS,
    COMPLETED_PIECES,
    STABLE_PIECES,
    PERFORMANCE_PIECES,
    STABLE_TRANSITIONS,
    LEVEL,
}

/**
 * Repertoire-wide achievements. They reward documented musical progress only —
 * none of them depend on practice time, streaks or daily goals.
 */
enum class Achievement(
    val key: String,
    val metric: AchievementMetric,
    val target: Int,
    val requiresBridging: Boolean = false,
) {
    FIRST_BAR("first_bar", AchievementMetric.LEARNED_BARS, 1),
    BARS_100("bars_100", AchievementMetric.LEARNED_BARS, 100),
    BARS_250("bars_250", AchievementMetric.LEARNED_BARS, 250),
    BARS_500("bars_500", AchievementMetric.LEARNED_BARS, 500),
    BARS_1000("bars_1000", AchievementMetric.LEARNED_BARS, 1000),
    BARS_2500("bars_2500", AchievementMetric.LEARNED_BARS, 2500),
    BARS_5000("bars_5000", AchievementMetric.LEARNED_BARS, 5000),
    FIRST_PIECE("first_piece", AchievementMetric.COMPLETED_PIECES, 1),
    PIECES_5("pieces_5", AchievementMetric.COMPLETED_PIECES, 5),
    PIECES_10("pieces_10", AchievementMetric.COMPLETED_PIECES, 10),
    PIECES_25("pieces_25", AchievementMetric.COMPLETED_PIECES, 25),
    FIRST_STABLE_PIECE("first_stable_piece", AchievementMetric.STABLE_PIECES, 1),
    FIRST_PERFORMANCE_PIECE("first_performance_piece", AchievementMetric.PERFORMANCE_PIECES, 1),
    BRIDGES_50("bridges_50", AchievementMetric.STABLE_TRANSITIONS, 50, requiresBridging = true),
    BRIDGES_250("bridges_250", AchievementMetric.STABLE_TRANSITIONS, 250, requiresBridging = true),
    LEVEL_10("level_10", AchievementMetric.LEVEL, 10),
    LEVEL_25("level_25", AchievementMetric.LEVEL, 25),
    LEVEL_50("level_50", AchievementMetric.LEVEL, 50);

    val storageKey: String get() = "ach:$key"

    companion object {
        fun fromStorageKey(storageKey: String): Achievement? =
            entries.firstOrNull { it.storageKey == storageKey }
    }
}

data class AchievementProgress(
    val achievement: Achievement,
    val current: Int,
    val unlocked: Boolean,
) {
    val fraction: Float get() = (current.toFloat() / achievement.target).coerceIn(0f, 1f)
    val remaining: Int get() = (achievement.target - current).coerceAtLeast(0)
}

object AchievementEvaluator {

    fun metricValue(totals: RepertoireTotals, level: Int, metric: AchievementMetric): Int = when (metric) {
        AchievementMetric.LEARNED_BARS -> totals.learnedBars
        AchievementMetric.COMPLETED_PIECES -> totals.completedPieces
        AchievementMetric.STABLE_PIECES -> totals.stablePieces
        AchievementMetric.PERFORMANCE_PIECES -> totals.performancePieces
        AchievementMetric.STABLE_TRANSITIONS -> totals.stableTransitions
        AchievementMetric.LEVEL -> level
    }

    /** Achievements whose condition is satisfied by the given totals. */
    fun satisfied(totals: RepertoireTotals, level: Int, bridgingEnabled: Boolean = true): Set<Achievement> =
        Achievement.entries.filter { a ->
            (bridgingEnabled || !a.requiresBridging) &&
                metricValue(totals, level, a.metric) >= a.target
        }.toSet()

    fun progress(
        totals: RepertoireTotals,
        level: Int,
        unlockedKeys: Set<String>,
        bridgingEnabled: Boolean,
    ): List<AchievementProgress> = Achievement.entries
        .filter { bridgingEnabled || !it.requiresBridging || it.storageKey in unlockedKeys }
        .map { a ->
            AchievementProgress(
                achievement = a,
                current = metricValue(totals, level, a.metric),
                unlocked = a.storageKey in unlockedKeys,
            )
        }

    /** The nearest locked achievements, ordered by how close they are. */
    fun upcoming(
        totals: RepertoireTotals,
        level: Int,
        unlockedKeys: Set<String>,
        bridgingEnabled: Boolean,
        limit: Int = 3,
    ): List<AchievementProgress> = progress(totals, level, unlockedKeys, bridgingEnabled)
        .filter { !it.unlocked }
        .groupBy { it.achievement.metric }
        .map { (_, list) -> list.minBy { it.achievement.target } }
        .sortedByDescending { it.fraction }
        .take(limit)
}
