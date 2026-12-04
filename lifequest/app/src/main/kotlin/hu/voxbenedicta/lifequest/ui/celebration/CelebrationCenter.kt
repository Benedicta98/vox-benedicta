package hu.voxbenedicta.lifequest.ui.celebration

import hu.voxbenedicta.lifequest.data.repo.CompletionResult
import hu.voxbenedicta.lifequest.domain.engage.LifeCollections
import hu.voxbenedicta.lifequest.domain.engage.LifeSessionReport
import hu.voxbenedicta.lifequest.domain.engage.Unlockable
import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.domain.xp.Ascension
import hu.voxbenedicta.lifequest.ui.quest.QuestMoment
import hu.voxbenedicta.lifequest.ui.quest.QuestMoments
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import java.util.concurrent.atomic.AtomicLong

sealed interface Celebration {
    val id: Long

    /**
     * The floating "+XP" ribbon: the XP, the level bar moving from [levelFrom] to [levelTo]
     * (fractions of the current level, or -1 when unknown), the realm the activity grew and,
     * after a long break, a warm welcome back. [moment] is the log's micro-moment: it alone
     * gives the sound and the haptic.
     */
    data class XpGain(
        override val id: Long,
        val xp: Int,
        val branchId: Long?,
        val comeback: Boolean,
        val levelFrom: Float = -1f,
        val levelTo: Float = -1f,
        val moment: QuestMoment = QuestMoment.DONE,
    ) : Celebration

    /** A level-up from [from] to [level]: a plain level, a new rank or a legendary rank. */
    data class LevelUp(override val id: Long, val level: Int, val from: Int = level - 1) : Celebration {
        val ascension: Ascension get() = Ascension.of(from, level) ?: Ascension.LEVEL
    }

    data class BranchLevelUp(override val id: Long, val branchId: Long, val level: Int) : Celebration
    data class HabitMilestone(override val id: Long, val questId: Long, val title: String, val count: Int) : Celebration
    data class AchievementUnlocked(override val id: Long, val key: String) : Celebration

    /** A quest's collectible card rose from [from] to [to] at its [count]th completion. */
    data class CardEvolved(
        override val id: Long,
        val questId: Long,
        val title: String,
        val iconKey: String?,
        val count: Int,
        val from: hu.voxbenedicta.lifequest.domain.model.Rarity?,
        val to: hu.voxbenedicta.lifequest.domain.model.Rarity,
    ) : Celebration

    /**
     * A main quest completed: its finale in the style of its realm. [steps] are the activities
     * logged on the way and [milestones] its finished milestones; [place] is its number among
     * the completed main quests.
     */
    data class MainQuestCompleted(
        override val id: Long,
        val projectId: Long,
        val title: String,
        val iconKey: String,
        val branchId: Long?,
        val style: hu.voxbenedicta.lifequest.domain.engage.FinaleStyle,
        val steps: Int,
        val milestones: Int,
        val completedAt: Long,
        val place: Int,
    ) : Celebration

    /** A world opened, by a level ([level]) or an achievement ([achievementKey]). */
    data class WorldUnlocked(override val id: Long, val world: Unlockable, val level: Int?, val achievementKey: String?) : Celebration
}

class CelebrationCenter {
    private val ids = AtomicLong()
    private val _events = MutableSharedFlow<Celebration>(extraBufferCapacity = 64)
    val events: SharedFlow<Celebration> = _events.asSharedFlow()

    fun nextId() = ids.incrementAndGet()

    fun emit(c: Celebration) {
        _events.tryEmit(c)
    }

    /**
     * One log. [quest] is the logged quest (null for a quick log); [chainLinked] tells that the
     * habit it is anchored to was already done today. Only the grandest story of a log gets a
     * full-screen stage of its own; a realm level-up and a habit milestone first play on the
     * quest's card as its micro-moment.
     */
    fun onResult(r: CompletionResult, quest: Quest?, chainLinked: Boolean = false, finale: ((Long) -> Celebration.MainQuestCompleted)? = null) {
        val isHabit = quest?.isHabit == true
        // A card rising to a rarer kind announces itself instead of the habit's milestone.
        val card = if (quest != null && r.completionCount > 0) LifeCollections.cardEvolution(r.completionCount - 1, r.completionCount) else null
        val milestone = if (isHabit && card == null) r.milestonesCrossed.maxOrNull() else null
        val moment = QuestMoments.of(r.log.tier, quest?.difficulty ?: 0, chainLinked && isHabit, r.branchLeveledUp || milestone != null || card != null)
        r.log.questId?.let { QuestMoments.fire(it, moment) }
        val sameLevel = r.levelAfter.level == r.levelBefore.level
        emit(
            Celebration.XpGain(
                nextId(), r.log.xp, r.log.branchId, r.log.comeback,
                levelFrom = if (sameLevel) r.levelBefore.fraction else 0f,
                levelTo = if (sameLevel) r.levelAfter.fraction else 1f,
                moment = moment,
            ),
        )
        // A completed main quest's finale comes before everything it brought with it.
        finale?.let { emit(it(nextId())) }
        if (milestone != null) emit(Celebration.HabitMilestone(nextId(), r.log.questId ?: 0, r.log.title, milestone))
        if (card != null && quest != null) emit(Celebration.CardEvolved(nextId(), quest.id, quest.title, quest.iconKey, r.completionCount, card.first, card.second))
        r.newAchievements.forEach { emit(Celebration.AchievementUnlocked(nextId(), it)) }
        val br = r.branch
        if (r.branchLeveledUp && br != null) emit(Celebration.BranchLevelUp(nextId(), br.id, r.branchLevelAfter))
        if (r.leveledUp) emit(Celebration.LevelUp(nextId(), r.levelAfter.level, r.levelBefore.level))
        worlds(r.levelBefore.level, r.levelAfter.level, r.newAchievements, unlockedKeys = null)
    }

    /**
     * After a focus session's reward screen: the reward has shown the levels and trophies; a
     * world the session opened still gets its entrance.
     */
    fun onSessionClosed(report: LifeSessionReport) {
        worlds(report.levelBefore.level, report.levelAfter.level, report.achievements, unlockedKeys = null)
    }

    private fun worlds(levelBefore: Int, levelAfter: Int, achievements: List<String>, unlockedKeys: Set<String>?) {
        for (w in Unlockable.newlyUnlockedWorlds(levelBefore, levelAfter, achievements, unlockedKeys ?: achievements.toSet())) {
            val ach = w.requiredAchievement?.storageKey?.takeIf { it in achievements }
            emit(Celebration.WorldUnlocked(nextId(), w, if (ach == null) w.requiredLevel else null, ach))
        }
    }
}
