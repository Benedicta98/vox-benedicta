package hu.voxbenedicta.repertoire.domain.engage

import hu.voxbenedicta.repertoire.domain.milestone.Achievement
import hu.voxbenedicta.repertoire.domain.milestone.PieceMilestones
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.ProgressEvent
import hu.voxbenedicta.repertoire.domain.model.ProgressTarget
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import hu.voxbenedicta.repertoire.domain.model.UnlockedAchievement
import hu.voxbenedicta.repertoire.domain.progress.ProgressDelta
import hu.voxbenedicta.repertoire.domain.xp.LevelInfo
import hu.voxbenedicta.repertoire.domain.xp.LevelSystem
import hu.voxbenedicta.repertoire.domain.xp.XpRules

/** How one piece changed during a session. */
data class PieceSessionDelta(
    val pieceId: Long,
    val seconds: Long,
    val totalBars: Int,
    val learnedBefore: Int,
    val learnedAfter: Int,
    val stableBefore: Int,
    val stableAfter: Int,
    val newLearned: Int,
    val newStable: Int,
    val newPerformance: Int,
    val newStableTransitions: Int,
    /** 3.0: card rarity before and after the session (null = not started yet). */
    val rarityBefore: Rarity? = null,
    val rarityAfter: Rarity? = null,
    /** Bars that became learned for the first time in this session (stars that ignite). */
    val newlyLearnedBars: List<Int> = emptyList(),
    /** The piece's bar and transition map as it was before the session (before/after view). */
    val progressBefore: hu.voxbenedicta.repertoire.domain.model.PieceProgress? = null,
) {
    val rarityRaised: Boolean get() = rarityAfter != null && (rarityBefore == null || rarityAfter > rarityBefore)
}

/** The end-of-practice summary ("session reward"). Never judges a short session. */
data class SessionReport(
    val sessionId: Long,
    val mode: SessionMode,
    val origin: SessionOrigin,
    val totalSeconds: Long,
    val pieces: List<PieceSessionDelta>,
    val newStarted: Int,
    val newLearned: Int,
    val newStable: Int,
    val newPerformance: Int,
    val newStableTransitions: Int,
    val xp: Int,
    val levelBefore: LevelInfo,
    val levelAfter: LevelInfo,
    /** (pieceId, threshold) milestones reached during the session. */
    val milestones: List<Pair<Long, Int>>,
    val achievements: List<Achievement>,
    val saved: Boolean,
) {
    val leveledUp: Boolean get() = levelAfter.level > levelBefore.level
    val hasProgress: Boolean get() = newStarted + newLearned + newStable + newPerformance + newStableTransitions > 0
}

object SessionReporter {

    /**
     * Builds the report from the session's events and the pieces' current state.
     * "Before" values are reconstructed from the net state crossings of the session.
     */
    fun build(
        sessionId: Long,
        mode: SessionMode,
        origin: SessionOrigin,
        totalSeconds: Long,
        pieceSeconds: Map<Long, Long>,
        events: List<ProgressEvent>,
        piecesNow: List<Piece>,
        rules: XpRules,
        unlockedInSession: List<UnlockedAchievement>,
        saved: Boolean,
        performedPieces: Set<Long> = emptySet(),
        bridging: Boolean = true,
        /** XP this session earned outside bar progress (Rest-Pause practice minutes and blocks). */
        practiceXp: Int = 0,
        /** All practice XP ever earned (part of the level), including [practiceXp]. */
        practiceXpTotal: Long = 0,
    ): SessionReport {
        val byId = piecesNow.associateBy { it.id }
        val bars = events.filter { it.target == ProgressTarget.BAR }
        val trs = events.filter { it.target == ProgressTarget.TRANSITION }
        fun firstReached(list: List<ProgressEvent>, level: Int) = list.count { it.firstReached(level) }
        fun net(list: List<ProgressEvent>, level: Int) = list.count { it.crossedUp(level) } - list.count { it.crossedDown(level) }

        val pieceIds = (pieceSeconds.keys + events.map { it.pieceId }).distinct()
        val deltas = pieceIds.mapNotNull { id ->
            val p = byId[id] ?: return@mapNotNull null
            val pb = bars.filter { it.pieceId == id }
            val pt = trs.filter { it.pieceId == id }
            val learnedNow = p.stats.learned
            val stableNow = p.stats.stable
            val before = progressBefore(p.progress, pb, pt)
            val performed = id in performedPieces
            PieceSessionDelta(
                pieceId = id,
                seconds = pieceSeconds[id] ?: 0,
                totalBars = p.totalBars,
                learnedBefore = (learnedNow - net(pb, BarState.LEARNED.level)).coerceIn(0, p.totalBars),
                learnedAfter = learnedNow,
                stableBefore = (stableNow - net(pb, BarState.STABLE.level)).coerceIn(0, p.totalBars),
                stableAfter = stableNow,
                newLearned = firstReached(pb, BarState.LEARNED.level),
                newStable = firstReached(pb, BarState.STABLE.level),
                newPerformance = firstReached(pb, BarState.PERFORMANCE_READY.level),
                newStableTransitions = firstReached(pt, TransitionState.STABLE.level),
                rarityBefore = Collections.cardRarity(p.copy(progress = before), performed, bridging),
                rarityAfter = Collections.cardRarity(p, performed, bridging),
                newlyLearnedBars = pb.filter { it.firstReached(BarState.LEARNED.level) }.map { it.index }.distinct().sorted(),
                progressBefore = before,
            )
        }.sortedByDescending { it.seconds + 600L * (it.newLearned + it.newStable) }

        val xp = rules.xpFor(events.map { ProgressDelta(it.target, it.index, it.fromLevel, it.toLevel, it.prevMax, it.newMax) }) + practiceXp
        val totalXp = rules.totalXp(piecesNow) + practiceXpTotal
        val milestones = unlockedInSession.mapNotNull { PieceMilestones.parseKey(it.key) }
        val achievements = unlockedInSession.mapNotNull { Achievement.fromStorageKey(it.key) }
        return SessionReport(
            sessionId = sessionId,
            mode = mode,
            origin = origin,
            totalSeconds = totalSeconds,
            pieces = deltas,
            newStarted = firstReached(bars, BarState.LEARNING.level),
            newLearned = firstReached(bars, BarState.LEARNED.level),
            newStable = firstReached(bars, BarState.STABLE.level),
            newPerformance = firstReached(bars, BarState.PERFORMANCE_READY.level),
            newStableTransitions = firstReached(trs, TransitionState.STABLE.level),
            xp = xp,
            levelBefore = LevelSystem.levelFor(totalXp - xp),
            levelAfter = LevelSystem.levelFor(totalXp),
            milestones = milestones,
            achievements = achievements.sortedBy { it.ordinal },
            saved = saved,
        )
    }

    /** Rebuilds the map before the session: every touched bar / transition gets its first event's start state. */
    fun progressBefore(
        now: hu.voxbenedicta.repertoire.domain.model.PieceProgress,
        barEvents: List<ProgressEvent>,
        transitionEvents: List<ProgressEvent>,
    ): hu.voxbenedicta.repertoire.domain.model.PieceProgress {
        fun firsts(list: List<ProgressEvent>, size: Int) = list.sortedWith(compareBy({ it.timestamp }, { it.id }))
            .filter { it.index in 0 until size }.groupBy { it.index }.mapValues { it.value.first() }
        val fb = firsts(barEvents, now.totalBars)
        val ft = firsts(transitionEvents, now.totalTransitions)
        if (fb.isEmpty() && ft.isEmpty()) return now
        return hu.voxbenedicta.repertoire.domain.model.PieceProgress(
            bars = now.bars.with(fb.mapValues { it.value.fromLevel }),
            barMax = now.barMax.with(fb.mapValues { it.value.prevMax }),
            transitions = now.transitions.with(ft.mapValues { it.value.fromLevel }),
            transitionMax = now.transitionMax.with(ft.mapValues { it.value.prevMax }),
        )
    }
}
