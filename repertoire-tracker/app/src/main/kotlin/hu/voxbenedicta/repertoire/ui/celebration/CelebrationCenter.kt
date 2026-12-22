package hu.voxbenedicta.repertoire.ui.celebration

import hu.voxbenedicta.repertoire.data.repo.ChangeResult
import hu.voxbenedicta.repertoire.domain.engage.Rarity
import hu.voxbenedicta.repertoire.domain.engage.SessionReport
import hu.voxbenedicta.repertoire.domain.engage.Unlockable
import hu.voxbenedicta.repertoire.domain.milestone.Achievement
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.ProgressTarget
import hu.voxbenedicta.repertoire.domain.xp.Ascension
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import java.util.concurrent.atomic.AtomicLong

sealed interface Celebration {
    val id: Long

    /**
     * Small floating "+XP" ribbon: the XP, the level bar moving from [levelFrom] to
     * [levelTo] (fractions of the current level, or -1 when unknown) and the piece's
     * small constellation whose stars gain light.
     */
    data class XpGain(
        override val id: Long,
        val xp: Int,
        val levelFrom: Float = -1f,
        val levelTo: Float = -1f,
        val glint: PieceGlint? = null,
    ) : Celebration

    /** A level-up from [from] to [level]: a plain level, a new rank or a legendary rank. */
    data class LevelUp(override val id: Long, val level: Int, val from: Int = level - 1) : Celebration {
        val ascension: Ascension get() = Ascension.of(from, level) ?: Ascension.LEVEL
    }

    data class Milestone(
        override val id: Long,
        val pieceId: Long,
        val composer: String,
        val title: String,
        val threshold: Int,
    ) : Celebration

    data class AchievementUnlocked(override val id: Long, val achievement: Achievement) : Celebration

    /** A piece's card rose to a higher rarity: the old card transforms into the new one. */
    data class CardEvolved(override val id: Long, val piece: Piece, val from: Rarity?, val to: Rarity) : Celebration

    /** A world opened, by a level ([level]) or an achievement ([achievement]). */
    data class WorldUnlocked(override val id: Long, val world: Unlockable, val level: Int?, val achievement: Achievement?) : Celebration

    /**
     * Every bar of a piece is learned: its finale, staged in the style of its era. The card
     * moves from [from] to [to]; [completedAt] is when it was finished (epoch ms) and
     * [place] its number among the finished pieces of the gallery (0 = unknown).
     */
    data class PieceCompleted(
        override val id: Long,
        val piece: Piece,
        val from: Rarity?,
        val to: Rarity?,
        val completedAt: Long,
        val place: Int,
    ) : Celebration
}

class CelebrationCenter {
    private val ids = AtomicLong()
    private val _events = MutableSharedFlow<Celebration>(extraBufferCapacity = 64)
    val events: SharedFlow<Celebration> = _events.asSharedFlow()

    /**
     * Flow mode: nothing pops up while the musician plays — the session reward screen
     * shows everything at the end.
     */
    @Volatile
    var deferred: Boolean = false

    /**
     * A change of the bar map. [rarityBefore]/[rarityAfter] are the piece's card rarity
     * around the change (computed by the caller, who knows the settings and performances).
     */
    fun onChange(result: ChangeResult, rarityBefore: Rarity? = null, rarityAfter: Rarity? = null, galleryPlace: Int = 0) {
        if (deferred) return
        if (result.xpGained > 0) {
            val sameLevel = result.levelAfter.level == result.levelBefore.level
            _events.tryEmit(
                Celebration.XpGain(
                    ids.incrementAndGet(), result.xpGained,
                    levelFrom = if (sameLevel) result.levelBefore.fraction else 0f,
                    levelTo = if (sameLevel) result.levelAfter.fraction else 1f,
                    glint = PieceGlint.of(result),
                ),
            )
        }
        // A finished piece is the grandest story of a change: its finale holds the last
        // milestone and the card's transformation, so neither gets a stage of its own.
        val completed = COMPLETE in result.newPieceMilestones
        if (completed) {
            _events.tryEmit(
                Celebration.PieceCompleted(
                    ids.incrementAndGet(), result.piece, rarityBefore, rarityAfter,
                    result.piece.completedAt ?: System.currentTimeMillis(), galleryPlace,
                ),
            )
        }
        val evolved = if (completed) null else cardEvolution(rarityBefore, rarityAfter)
        // When several thresholds are crossed at once only the highest one gets the spotlight;
        // a card that ascends tells the same story more grandly, so it takes the stage instead.
        val milestone = result.newPieceMilestones.maxOrNull()
        if (milestone != null && evolved == null && !completed) {
            _events.tryEmit(
                Celebration.Milestone(ids.incrementAndGet(), result.piece.id, result.piece.composer, result.piece.fullTitle, milestone),
            )
        }
        if (evolved != null) _events.tryEmit(Celebration.CardEvolved(ids.incrementAndGet(), result.piece, rarityBefore, evolved))
        result.newAchievements.forEach { _events.tryEmit(Celebration.AchievementUnlocked(ids.incrementAndGet(), it)) }
        if (result.leveledUp) _events.tryEmit(Celebration.LevelUp(ids.incrementAndGet(), result.levelAfter.level, result.levelBefore.level))
        worlds(result.levelBefore.level, result.levelAfter.level, result.newAchievements)
    }

    /**
     * After a session's reward screen: the reward ceremony has shown the levels, cards and
     * trophies; a piece the session finished gets its finale and a world it opened its
     * entrance. [pieces] are the pieces as they are now; [galleryPlace] numbers a finished one.
     */
    fun onSessionClosed(report: SessionReport, pieces: Map<Long, Piece> = emptyMap(), galleryPlace: (Piece) -> Int = { 0 }) {
        for (pid in finishedIn(report)) {
            val piece = pieces[pid] ?: continue
            val d = report.pieces.firstOrNull { it.pieceId == pid }
            _events.tryEmit(
                Celebration.PieceCompleted(
                    ids.incrementAndGet(), piece, d?.rarityBefore, d?.rarityAfter ?: d?.rarityBefore,
                    piece.completedAt ?: System.currentTimeMillis(), galleryPlace(piece),
                ),
            )
        }
        worlds(report.levelBefore.level, report.levelAfter.level, report.achievements)
    }

    /** Musical growth documented outside the bar map (6.0): its XP, trophies, levels and worlds. */
    fun onGrowth(xp: Int, achievements: List<Achievement>, before: hu.voxbenedicta.repertoire.domain.xp.LevelInfo, after: hu.voxbenedicta.repertoire.domain.xp.LevelInfo) {
        if (deferred) return
        val same = before.level == after.level
        if (xp > 0) _events.tryEmit(Celebration.XpGain(ids.incrementAndGet(), xp, if (same) before.fraction else 0f, if (same) after.fraction else 1f))
        achievements.forEach { _events.tryEmit(Celebration.AchievementUnlocked(ids.incrementAndGet(), it)) }
        if (!same) _events.tryEmit(Celebration.LevelUp(ids.incrementAndGet(), after.level, before.level))
        worlds(before.level, after.level, achievements)
    }

    private fun worlds(levelBefore: Int, levelAfter: Int, achievements: List<Achievement>) {
        for (w in Unlockable.newlyUnlockedWorlds(levelBefore, levelAfter, achievements)) {
            val ach = w.requiredAchievement?.takeIf { it in achievements }
            _events.tryEmit(Celebration.WorldUnlocked(ids.incrementAndGet(), w, if (ach == null) w.requiredLevel else null, ach))
        }
    }

    fun emit(celebration: Celebration) {
        _events.tryEmit(celebration)
    }

    fun nextId(): Long = ids.incrementAndGet()

    companion object {
        /** The milestone of a finished piece: every bar learned. */
        const val COMPLETE = 100

        /** The pieces a session finished, each once. */
        fun finishedIn(report: SessionReport): List<Long> = report.milestones.filter { it.second == COMPLETE }.map { it.first }.distinct()

        /** The number a newly finished [piece] gets among the finished pieces of [all]. */
        fun galleryPlace(piece: Piece, all: List<Piece>): Int =
            1 + all.count { it.id != piece.id && !it.archived && it.completedAt != null && it.completedAt!! <= (piece.completedAt ?: Long.MAX_VALUE) }

        /**
         * The rarity a card rose to, worth a ceremony: a higher rarity than before. The very
         * first, common card of a piece (its first marked bar) passes quietly.
         */
        fun cardEvolution(before: Rarity?, after: Rarity?): Rarity? = when {
            after == null || after == Rarity.COMMON -> null
            before == null || after.ordinal > before.ordinal -> after
            else -> null
        }

        /** The piece as it was before [result] (its bars and transitions restored). */
        fun pieceBefore(result: ChangeResult): Piece {
            val p = result.piece.progress
            val bars = result.deltas.filter { it.target == ProgressTarget.BAR && it.index in p.bars.indices }.associate { it.index to it.fromLevel }
            val trs = result.deltas.filter { it.target == ProgressTarget.TRANSITION && it.index in p.transitions.indices }.associate { it.index to it.fromLevel }
            if (bars.isEmpty() && trs.isEmpty()) return result.piece
            return result.piece.copy(progress = p.copy(bars = p.bars.with(bars), transitions = p.transitions.with(trs)))
        }
    }
}
