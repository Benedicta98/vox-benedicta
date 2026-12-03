package hu.voxbenedicta.repertoire.domain.engage

import hu.voxbenedicta.repertoire.domain.milestone.Achievement
import hu.voxbenedicta.repertoire.domain.milestone.AchievementFacts
import hu.voxbenedicta.repertoire.domain.milestone.AchievementEvaluator
import hu.voxbenedicta.repertoire.domain.milestone.AchievementProgress
import hu.voxbenedicta.repertoire.domain.milestone.NextMilestone
import hu.voxbenedicta.repertoire.domain.milestone.PieceMilestones
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.xp.LevelInfo
import hu.voxbenedicta.repertoire.domain.xp.LevelTier

/** A collectible piece card; its rarity grows only with the musician's real progress on it. */
data class PieceCardItem(val piece: Piece, val rarity: Rarity)

data class ComposerCollection(val composer: String, val pieces: List<Piece>, val completed: Int, val rarity: Rarity)

data class EraCollection(val era: Era, val pieces: List<Piece>, val completed: Int)

/** Gallery content derived from documented activity only — nothing random, nothing bought. */
object Collections {

    /**
     * Rarity follows the piece's documented state only. Mythic = performance-ready and, on
     * top of that, every transition stable (when bridges are tracked) or a documented
     * performance of the piece.
     */
    fun cardRarity(p: Piece, performed: Boolean = false, bridging: Boolean = true): Rarity? {
        val s = p.stats
        val fullyBridged = s.totalTransitions > 0 && s.stableTransitions == s.totalTransitions
        return when {
            s.isPerformanceReady && ((bridging && fullyBridged) || performed) -> Rarity.MYTHIC
            s.isPerformanceReady -> Rarity.LEGENDARY
            s.isFullyStable -> Rarity.EPIC
            s.isFullyLearned -> Rarity.RARE
            s.started > 0 -> Rarity.COMMON
            else -> null
        }
    }

    fun pieceCards(pieces: List<Piece>, performed: Set<Long> = emptySet(), bridging: Boolean = true): List<PieceCardItem> = pieces
        .mapNotNull { p -> cardRarity(p, p.id in performed, bridging)?.let { PieceCardItem(p, it) } }
        .sortedWith(compareByDescending<PieceCardItem> { it.rarity.ordinal }.thenByDescending { it.piece.stats.learned })

    fun composers(pieces: List<Piece>): List<ComposerCollection> = pieces
        .filter { it.stats.started > 0 && it.composer.isNotBlank() }
        .groupBy { it.composer.trim() }
        .map { (name, list) ->
            val done = list.count { it.stats.isFullyLearned }
            val rarity = when {
                done >= 10 -> Rarity.MYTHIC
                done >= 5 -> Rarity.LEGENDARY
                done >= 3 -> Rarity.EPIC
                done >= 1 -> Rarity.RARE
                else -> Rarity.COMMON
            }
            ComposerCollection(name, list, done, rarity)
        }
        .sortedWith(compareByDescending<ComposerCollection> { it.completed }.thenByDescending { it.pieces.size }.thenBy { it.composer })

    fun eras(pieces: List<Piece>): List<EraCollection> = pieces
        .filter { it.stats.started > 0 }
        .groupBy { it.era ?: Era.suggestFor(it.composer) ?: Era.OTHER }
        .map { (era, list) -> EraCollection(era, list, list.count { it.stats.isFullyLearned }) }
        .sortedBy { it.era.ordinal }
}

enum class UnlockKind { FRAME, THEME }

/**
 * Visual frames and themes unlocked by documented progress. The condition is either a
 * level or an achievement; there is no other way to obtain them.
 */
enum class Unlockable(
    val kind: UnlockKind,
    val key: String,
    val requiredLevel: Int = 1,
    val requiredAchievement: Achievement? = null,
) {
    FRAME_CLASSIC(UnlockKind.FRAME, "classic"),
    FRAME_BRONZE(UnlockKind.FRAME, "bronze", requiredLevel = 5),
    FRAME_SILVER(UnlockKind.FRAME, "silver", requiredLevel = 10),
    FRAME_GOLD(UnlockKind.FRAME, "gold", requiredLevel = 20),
    FRAME_CELESTIAL(UnlockKind.FRAME, "celestial", requiredAchievement = Achievement.FIRST_PERFORMANCE_PIECE),
    // 3.0: complete visual worlds (background, atmosphere, ornaments, icons, motion).
    THEME_CELESTIAL_ARCHIVE(UnlockKind.THEME, "celestial_archive"),
    THEME_MIDNIGHT_OBSERVATORY(UnlockKind.THEME, "midnight_observatory"),
    THEME_ENCHANTED_FOREST(UnlockKind.THEME, "enchanted_forest", requiredLevel = 5),
    THEME_COSMIC_SYMPHONY(UnlockKind.THEME, "cosmic_symphony", requiredLevel = 10),
    THEME_ARCANE_MANUSCRIPT(UnlockKind.THEME, "arcane_manuscript", requiredAchievement = Achievement.FIRST_STABLE_PIECE),
    THEME_GOLDEN_CATHEDRAL(UnlockKind.THEME, "golden_cathedral", requiredLevel = 20),
    THEME_SACRED_RESONANCE(UnlockKind.THEME, "sacred_resonance", requiredAchievement = Achievement.FIRST_PERFORMANCE_PIECE);

    fun isUnlocked(level: Int, unlockedKeys: Set<String>): Boolean =
        level >= requiredLevel && (requiredAchievement == null || requiredAchievement.storageKey in unlockedKeys)

    companion object {
        /** 2.0 theme keys and the 3.0 worlds that replace them (same unlock conditions or easier). */
        val LEGACY_THEME_KEYS = mapOf(
            "midnight" to "celestial_archive",
            "aurora" to "cosmic_symphony",
            "amethyst" to "arcane_manuscript",
            "ember" to "golden_cathedral",
            "forest" to "enchanted_forest",
        )

        fun parse(kind: UnlockKind, key: String?): Unlockable {
            val k = if (kind == UnlockKind.THEME) LEGACY_THEME_KEYS[key] ?: key else key
            return entries.firstOrNull { it.kind == kind && it.key == k } ?: entries.first { it.kind == kind }
        }

        /**
         * The worlds that a change opened: a level threshold crossed between [levelBefore]
         * and [levelAfter], or a required achievement among [newAchievements]. Both
         * conditions of a world must hold afterwards ([unlockedKeysAfter] holds the
         * achievements earned so far).
         */
        fun newlyUnlockedWorlds(
            levelBefore: Int,
            levelAfter: Int,
            newAchievements: Collection<Achievement>,
            unlockedKeysAfter: Set<String> = newAchievements.map { it.storageKey }.toSet(),
        ): List<Unlockable> = entries.filter { u ->
            if (u.kind != UnlockKind.THEME) return@filter false
            val ach = u.requiredAchievement
            val achievedNow = ach != null && ach in newAchievements
            val levelCrossed = levelBefore < u.requiredLevel && levelAfter >= u.requiredLevel
            val levelOk = levelAfter >= u.requiredLevel
            val achOk = ach == null || ach.storageKey in unlockedKeysAfter || achievedNow
            (achievedNow && levelOk) || (levelCrossed && achOk)
        }

        /** The current selection, falling back to the default if it is (no longer) unlocked. */
        fun effective(kind: UnlockKind, key: String?, level: Int, unlockedKeys: Set<String>): Unlockable {
            val u = parse(kind, key)
            return if (u.isUnlocked(level, unlockedKeys)) u else entries.first { it.kind == kind }
        }
    }
}

data class NearSection(val piece: Piece, val next: NextMilestone)

/** Positive anticipation: what the next steps will open — without timers or expiry. */
data class Anticipation(
    val level: LevelInfo,
    val nextTier: LevelTier?,
    val levelsToNextTier: Int,
    /** Locked frames/themes, nearest first. */
    val nextUnlocks: List<Unlockable>,
    val upcomingAchievements: List<AchievementProgress>,
    val nearSections: List<NearSection>,
)

object AnticipationEngine {
    fun compute(
        level: LevelInfo,
        facts: AchievementFacts,
        unlockedKeys: Set<String>,
        pieces: List<Piece>,
        bridgingEnabled: Boolean,
    ): Anticipation {
        val nextTier = LevelTier.entries.firstOrNull { it.minLevel > level.level }
        val nextUnlocks = Unlockable.entries
            .filter { !it.isUnlocked(level.level, unlockedKeys) }
            .sortedBy { if (it.requiredAchievement != null) Int.MAX_VALUE else it.requiredLevel }
            .take(3)
        val near = pieces
            .filter { !it.archived }
            .mapNotNull { p -> PieceMilestones.next(p.stats)?.takeIf { it.barsNeeded in 1..12 }?.let { NearSection(p, it) } }
            .sortedBy { it.next.barsNeeded }
            .take(3)
        return Anticipation(
            level = level,
            nextTier = nextTier,
            levelsToNextTier = nextTier?.let { it.minLevel - level.level } ?: 0,
            nextUnlocks = nextUnlocks,
            upcomingAchievements = AchievementEvaluator.upcoming(facts, unlockedKeys, bridgingEnabled, limit = 3),
            nearSections = near,
        )
    }
}
