package hu.voxbenedicta.repertoire.domain.milestone

import hu.voxbenedicta.repertoire.domain.engage.Rarity
import hu.voxbenedicta.repertoire.domain.model.Piece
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
    STARTED_BARS,
    STABLE_BARS,
    PERFORMANCE_BARS,
    /** Pieces whose every bar-to-bar transition is stable. */
    FULLY_BRIDGED_PIECES,
    /** Pieces with at least one started bar. */
    DOCUMENTED_PIECES,
    /** Finished Discovery / "Surprise me" sessions with documented progress. */
    DISCOVERY_SESSIONS,
    /** Sessions of 20+ minutes with documented progress. */
    DEEP_FOCUS_SESSIONS,
    /** 45+ minutes with a single piece in one session. */
    IMMERSION_SESSIONS,
    /** Playing an already completed piece again, just for the music (5+ minutes). */
    FREE_PLAY_SESSIONS,
    /** Pieces with new progress within the last 7 days. */
    VARIETY_WEEK,
    /** Pieces that got new progress after resting for 30+ days. */
    REDISCOVERED_PIECES,
    /** Coming back to practice after a 14+ day break. */
    RETURNS,
    /** Returning to a piece completed 60+ days earlier. */
    OLD_FRIENDS,
    /** Documented performances / concerts. */
    PERFORMANCES,
    /** Documented lessons, ensemble playing or audience moments. */
    CONNECTIONS,
    // ---- 6.0: the whole musician (see IrzFacts) ----
    FOUR_VIEW_WORKS,
    LADDER_WORKS,
    IMPROVISATIONS,
    COMPOSITIONS,
    TRAVELLING_IDEAS,
    CONNECTED_IDEAS,
    KEEN_EAR_WORKS,
    PROJECTS_DONE,
    WHOLE_WORKS,
    OWN_VOICE,
    HONEST_MIRRORS,
}

enum class AchievementCategory { TECHNIQUE, REPERTOIRE, FOCUS, RETURN, ARTISTIC, JOURNEY, MUSICIANSHIP }

/**
 * Achievement Engine 2.0. Every achievement rewards real, documented musical activity —
 * none depends on streaks, daily goals, app opens, screen time or luck. Hidden ones are
 * revealed only when unlocked, as a pleasant surprise during natural, varied practice.
 *
 * Storage keys of the 1.0 achievements never change, so unlocked trophies carry over.
 */
enum class Achievement(
    val key: String,
    val metric: AchievementMetric,
    val target: Int,
    val category: AchievementCategory,
    val rarity: Rarity,
    val hidden: Boolean = false,
    val requiresBridging: Boolean = false,
) {
    // Technical growth
    CELLS_MASTER("cells_master", AchievementMetric.STARTED_BARS, 200, AchievementCategory.TECHNIQUE, Rarity.RARE),
    BRIDGES_50("bridges_50", AchievementMetric.STABLE_TRANSITIONS, 50, AchievementCategory.TECHNIQUE, Rarity.RARE, requiresBridging = true),
    BRIDGES_250("bridges_250", AchievementMetric.STABLE_TRANSITIONS, 250, AchievementCategory.TECHNIQUE, Rarity.EPIC, requiresBridging = true),
    CONTINUITY("continuity", AchievementMetric.FULLY_BRIDGED_PIECES, 1, AchievementCategory.TECHNIQUE, Rarity.EPIC, requiresBridging = true),
    STABLE_TECHNIQUE("stable_technique", AchievementMetric.STABLE_BARS, 250, AchievementCategory.TECHNIQUE, Rarity.RARE),
    PRECISE_MOTION("precise_motion", AchievementMetric.PERFORMANCE_BARS, 100, AchievementCategory.TECHNIQUE, Rarity.EPIC),

    // Building the repertoire
    FIRST_BAR("first_bar", AchievementMetric.LEARNED_BARS, 1, AchievementCategory.REPERTOIRE, Rarity.COMMON),
    BARS_100("bars_100", AchievementMetric.LEARNED_BARS, 100, AchievementCategory.REPERTOIRE, Rarity.COMMON),
    BARS_250("bars_250", AchievementMetric.LEARNED_BARS, 250, AchievementCategory.REPERTOIRE, Rarity.RARE),
    BARS_500("bars_500", AchievementMetric.LEARNED_BARS, 500, AchievementCategory.REPERTOIRE, Rarity.RARE),
    BARS_1000("bars_1000", AchievementMetric.LEARNED_BARS, 1000, AchievementCategory.REPERTOIRE, Rarity.EPIC),
    BARS_2500("bars_2500", AchievementMetric.LEARNED_BARS, 2500, AchievementCategory.REPERTOIRE, Rarity.LEGENDARY),
    BARS_5000("bars_5000", AchievementMetric.LEARNED_BARS, 5000, AchievementCategory.REPERTOIRE, Rarity.LEGENDARY),
    PIECES_5("pieces_5", AchievementMetric.COMPLETED_PIECES, 5, AchievementCategory.REPERTOIRE, Rarity.RARE),
    LIBRARY_10("library_10", AchievementMetric.DOCUMENTED_PIECES, 10, AchievementCategory.REPERTOIRE, Rarity.RARE),
    PIECES_10("pieces_10", AchievementMetric.COMPLETED_PIECES, 10, AchievementCategory.REPERTOIRE, Rarity.EPIC),
    PIECES_25("pieces_25", AchievementMetric.COMPLETED_PIECES, 25, AchievementCategory.REPERTOIRE, Rarity.LEGENDARY),

    // Focus and experience
    DEEP_FOCUS("deep_focus", AchievementMetric.DEEP_FOCUS_SESSIONS, 1, AchievementCategory.FOCUS, Rarity.COMMON),
    IMMERSION("immersion", AchievementMetric.IMMERSION_SESSIONS, 1, AchievementCategory.FOCUS, Rarity.RARE, hidden = true),
    CURIOUS_EXPLORER("curious_explorer", AchievementMetric.DISCOVERY_SESSIONS, 5, AchievementCategory.FOCUS, Rarity.RARE),
    FREE_PLAY("free_play", AchievementMetric.FREE_PLAY_SESSIONS, 1, AchievementCategory.FOCUS, Rarity.RARE, hidden = true),
    VARIETY_MASTER("variety_master", AchievementMetric.VARIETY_WEEK, 5, AchievementCategory.FOCUS, Rarity.EPIC),

    // Returning
    NEW_CHAPTER("new_chapter", AchievementMetric.RETURNS, 1, AchievementCategory.RETURN, Rarity.COMMON, hidden = true),
    REDISCOVERY("rediscovery", AchievementMetric.REDISCOVERED_PIECES, 1, AchievementCategory.RETURN, Rarity.RARE, hidden = true),
    OLD_FRIEND("old_friend", AchievementMetric.OLD_FRIENDS, 1, AchievementCategory.RETURN, Rarity.RARE, hidden = true),
    RENEWED_REPERTOIRE("renewed_repertoire", AchievementMetric.REDISCOVERED_PIECES, 3, AchievementCategory.RETURN, Rarity.EPIC),

    // Artistic milestones
    FIRST_PIECE("first_piece", AchievementMetric.COMPLETED_PIECES, 1, AchievementCategory.ARTISTIC, Rarity.RARE),
    FIRST_STABLE_PIECE("first_stable_piece", AchievementMetric.STABLE_PIECES, 1, AchievementCategory.ARTISTIC, Rarity.EPIC),
    FIRST_PERFORMANCE_PIECE("first_performance_piece", AchievementMetric.PERFORMANCE_PIECES, 1, AchievementCategory.ARTISTIC, Rarity.LEGENDARY),
    FIRST_CONCERT("first_concert", AchievementMetric.PERFORMANCES, 1, AchievementCategory.ARTISTIC, Rarity.EPIC),
    CONNECTION("connection", AchievementMetric.CONNECTIONS, 1, AchievementCategory.ARTISTIC, Rarity.COMMON, hidden = true),

    // The whole musician: understanding, hearing, improvising, composing (6.0)
    FOUR_VIEWS("four_views", AchievementMetric.FOUR_VIEW_WORKS, 1, AchievementCategory.MUSICIANSHIP, Rarity.RARE),
    FIRST_LADDER("first_ladder", AchievementMetric.LADDER_WORKS, 1, AchievementCategory.MUSICIANSHIP, Rarity.COMMON),
    FIRST_IMPROVISATION("first_improvisation", AchievementMetric.IMPROVISATIONS, 1, AchievementCategory.MUSICIANSHIP, Rarity.COMMON),
    FIRST_COMPOSITION("first_composition", AchievementMetric.COMPOSITIONS, 1, AchievementCategory.MUSICIANSHIP, Rarity.RARE),
    KEEN_EAR("keen_ear", AchievementMetric.KEEN_EAR_WORKS, 3, AchievementCategory.MUSICIANSHIP, Rarity.EPIC),
    IDEA_WEAVER("idea_weaver", AchievementMetric.CONNECTED_IDEAS, 5, AchievementCategory.MUSICIANSHIP, Rarity.EPIC),
    FIRST_PROJECT("first_project", AchievementMetric.PROJECTS_DONE, 1, AchievementCategory.MUSICIANSHIP, Rarity.RARE),
    WHOLE_MUSICIAN("whole_musician", AchievementMetric.WHOLE_WORKS, 1, AchievementCategory.MUSICIANSHIP, Rarity.MYTHIC),
    TRAVELLING_IDEA("travelling_idea", AchievementMetric.TRAVELLING_IDEAS, 1, AchievementCategory.MUSICIANSHIP, Rarity.RARE, hidden = true),
    LIVING_IDEA("living_idea", AchievementMetric.CONNECTED_IDEAS, 1, AchievementCategory.MUSICIANSHIP, Rarity.EPIC, hidden = true),
    OWN_VOICE("own_voice", AchievementMetric.OWN_VOICE, 1, AchievementCategory.MUSICIANSHIP, Rarity.LEGENDARY, hidden = true),
    HONEST_MIRROR("honest_mirror", AchievementMetric.HONEST_MIRRORS, 1, AchievementCategory.MUSICIANSHIP, Rarity.RARE, hidden = true),

    // The journey (documented-progress levels)
    LEVEL_10("level_10", AchievementMetric.LEVEL, 10, AchievementCategory.JOURNEY, Rarity.RARE),
    LEVEL_25("level_25", AchievementMetric.LEVEL, 25, AchievementCategory.JOURNEY, Rarity.EPIC),
    LEVEL_50("level_50", AchievementMetric.LEVEL, 50, AchievementCategory.JOURNEY, Rarity.LEGENDARY);

    val storageKey: String get() = "ach:$key"

    companion object {
        fun fromStorageKey(storageKey: String): Achievement? =
            entries.firstOrNull { it.storageKey == storageKey }

        fun isAchievementKey(key: String): Boolean = key.startsWith("ach:")
    }
}

/** Thresholds of the context-based achievements (see [AchievementMetric]). */
object EngagementRules {
    const val RETURN_GAP_DAYS = 14L
    const val REDISCOVER_GAP_DAYS = 30L
    const val OLD_FRIEND_COMPLETED_DAYS = 60L
    const val DEEP_FOCUS_SECONDS = 20 * 60L
    const val IMMERSION_SECONDS = 45 * 60L
    const val FREE_PLAY_SECONDS = 5 * 60L
    const val VARIETY_WINDOW_DAYS = 7L
}

/**
 * One-time markers stored next to the achievements (so undo removes them too):
 * a return after a break, a rediscovered piece, an old friend revisited.
 */
object Markers {
    const val RETURN = "mark:return:"
    const val REDISCOVER = "mark:rediscover:"
    const val OLD_FRIEND = "mark:oldfriend:"

    fun isMarker(key: String): Boolean = key.startsWith("mark:")
    fun count(keys: Collection<String>, prefix: String): Int = keys.count { it.startsWith(prefix) }
}

/** Everything the achievement rules look at. */
data class AchievementFacts(
    val totals: RepertoireTotals,
    val level: Int,
    val fullyBridgedPieces: Int = 0,
    val documentedPieces: Int = 0,
    val counters: Map<AchievementMetric, Int> = emptyMap(),
) {
    fun value(metric: AchievementMetric): Int = when (metric) {
        AchievementMetric.LEARNED_BARS -> totals.learnedBars
        AchievementMetric.COMPLETED_PIECES -> totals.completedPieces
        AchievementMetric.STABLE_PIECES -> totals.stablePieces
        AchievementMetric.PERFORMANCE_PIECES -> totals.performancePieces
        AchievementMetric.STABLE_TRANSITIONS -> totals.stableTransitions
        AchievementMetric.LEVEL -> level
        AchievementMetric.STARTED_BARS -> totals.startedBars
        AchievementMetric.STABLE_BARS -> totals.stableBars
        AchievementMetric.PERFORMANCE_BARS -> totals.performanceBars
        AchievementMetric.FULLY_BRIDGED_PIECES -> fullyBridgedPieces
        AchievementMetric.DOCUMENTED_PIECES -> documentedPieces
        else -> counters[metric] ?: 0
    }

    companion object {
        fun of(pieces: Collection<Piece>, level: Int, counters: Map<AchievementMetric, Int> = emptyMap()) = AchievementFacts(
            totals = RepertoireTotals.of(pieces),
            level = level,
            fullyBridgedPieces = pieces.count { it.stats.totalTransitions > 0 && it.stats.stableTransitions == it.stats.totalTransitions },
            documentedPieces = pieces.count { it.stats.started > 0 },
            counters = counters,
        )
    }
}

data class AchievementProgress(
    val achievement: Achievement,
    val current: Int,
    val unlocked: Boolean,
) {
    val fraction: Float get() = (current.toFloat() / achievement.target).coerceIn(0f, 1f)
    val remaining: Int get() = (achievement.target - current).coerceAtLeast(0)

    /** Hidden achievements stay a surprise until they are unlocked. */
    val concealed: Boolean get() = achievement.hidden && !unlocked
}

object AchievementEvaluator {

    fun metricValue(totals: RepertoireTotals, level: Int, metric: AchievementMetric): Int =
        AchievementFacts(totals, level).value(metric)

    private fun visible(a: Achievement, bridgingEnabled: Boolean) = bridgingEnabled || !a.requiresBridging

    /** Achievements whose condition is satisfied by the given facts. */
    fun satisfied(facts: AchievementFacts, bridgingEnabled: Boolean = true): Set<Achievement> =
        Achievement.entries.filter { visible(it, bridgingEnabled) && facts.value(it.metric) >= it.target }.toSet()

    fun satisfied(totals: RepertoireTotals, level: Int, bridgingEnabled: Boolean = true): Set<Achievement> =
        satisfied(AchievementFacts(totals, level), bridgingEnabled)

    fun progress(facts: AchievementFacts, unlockedKeys: Set<String>, bridgingEnabled: Boolean): List<AchievementProgress> =
        Achievement.entries
            .filter { visible(it, bridgingEnabled) || it.storageKey in unlockedKeys }
            .map { a -> AchievementProgress(a, facts.value(a.metric), a.storageKey in unlockedKeys) }

    fun progress(totals: RepertoireTotals, level: Int, unlockedKeys: Set<String>, bridgingEnabled: Boolean): List<AchievementProgress> =
        progress(AchievementFacts(totals, level), unlockedKeys, bridgingEnabled)

    /** The nearest visible locked achievements, ordered by how close they are. */
    fun upcoming(facts: AchievementFacts, unlockedKeys: Set<String>, bridgingEnabled: Boolean, limit: Int = 3): List<AchievementProgress> =
        progress(facts, unlockedKeys, bridgingEnabled)
            .filter { !it.unlocked && !it.achievement.hidden }
            .groupBy { it.achievement.metric }
            .map { (_, list) -> list.minBy { it.achievement.target } }
            .sortedByDescending { it.fraction }
            .take(limit)

    fun upcoming(totals: RepertoireTotals, level: Int, unlockedKeys: Set<String>, bridgingEnabled: Boolean, limit: Int = 3): List<AchievementProgress> =
        upcoming(AchievementFacts(totals, level), unlockedKeys, bridgingEnabled, limit)
}
