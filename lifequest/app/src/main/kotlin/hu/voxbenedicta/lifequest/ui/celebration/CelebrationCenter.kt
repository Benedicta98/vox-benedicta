package hu.voxbenedicta.lifequest.ui.celebration

import hu.voxbenedicta.lifequest.data.repo.CompletionResult
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import java.util.concurrent.atomic.AtomicLong

sealed interface Celebration {
    val id: Long

    /** Small toast: "+15 XP · Music" — with a warm welcome-back line after a break. */
    data class XpGain(override val id: Long, val xp: Int, val branchId: Long?, val comeback: Boolean) : Celebration
    data class LevelUp(override val id: Long, val level: Int) : Celebration
    data class BranchLevelUp(override val id: Long, val branchId: Long, val level: Int) : Celebration
    data class HabitMilestone(override val id: Long, val questId: Long, val title: String, val count: Int) : Celebration
    data class AchievementUnlocked(override val id: Long, val key: String) : Celebration
}

class CelebrationCenter {
    private val ids = AtomicLong()
    private val _events = MutableSharedFlow<Celebration>(extraBufferCapacity = 64)
    val events: SharedFlow<Celebration> = _events.asSharedFlow()

    fun nextId() = ids.incrementAndGet()

    fun emit(c: Celebration) {
        _events.tryEmit(c)
    }

    fun onResult(r: CompletionResult, isHabit: Boolean) {
        emit(Celebration.XpGain(nextId(), r.log.xp, r.log.branchId, r.log.comeback))
        if (isHabit) r.milestonesCrossed.maxOrNull()?.let { emit(Celebration.HabitMilestone(nextId(), r.log.questId ?: 0, r.log.title, it)) }
        r.newAchievements.forEach { emit(Celebration.AchievementUnlocked(nextId(), it)) }
        val br = r.branch
        if (r.branchLeveledUp && br != null) emit(Celebration.BranchLevelUp(nextId(), br.id, r.branchLevelAfter))
        if (r.leveledUp) emit(Celebration.LevelUp(nextId(), r.levelAfter.level))
    }
}
