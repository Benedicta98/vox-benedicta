package hu.voxbenedicta.repertoire.ui.celebration

import hu.voxbenedicta.repertoire.data.repo.ChangeResult
import hu.voxbenedicta.repertoire.domain.milestone.Achievement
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

    data class LevelUp(override val id: Long, val level: Int) : Celebration

    data class Milestone(
        override val id: Long,
        val pieceId: Long,
        val composer: String,
        val title: String,
        val threshold: Int,
    ) : Celebration

    data class AchievementUnlocked(override val id: Long, val achievement: Achievement) : Celebration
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

    fun onChange(result: ChangeResult) {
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
        // When several thresholds are crossed at once only the highest one gets the spotlight.
        result.newPieceMilestones.maxOrNull()?.let {
            _events.tryEmit(
                Celebration.Milestone(ids.incrementAndGet(), result.piece.id, result.piece.composer, result.piece.fullTitle, it),
            )
        }
        result.newAchievements.forEach { _events.tryEmit(Celebration.AchievementUnlocked(ids.incrementAndGet(), it)) }
        if (result.leveledUp) _events.tryEmit(Celebration.LevelUp(ids.incrementAndGet(), result.levelAfter.level))
    }

    fun emit(celebration: Celebration) {
        _events.tryEmit(celebration)
    }

    fun nextId(): Long = ids.incrementAndGet()
}
