package hu.voxbenedicta.repertoire.domain.irz

import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.TransitionState

/** One source's latest statement about a dimension. */
data class StageReading(val stage: Stage, val source: EvidenceSource, val epochDay: Long?, val count: Int, val best: Stage)

/** What is known about one dimension: the three sources side by side. */
data class DimensionReading(
    val dimension: Dimension,
    val self: StageReading? = null,
    val recorded: StageReading? = null,
    val estimate: StageReading? = null,
) {
    /**
     * The statement shown first. What was recorded weighs most while it is at least as recent
     * as the musician's own judgement (within [FRESH_DAYS]); an estimate only fills silence.
     */
    val headline: StageReading?
        get() {
            val r = recorded
            val s = self
            if (r != null && s != null) return if ((r.epochDay ?: 0) + FRESH_DAYS >= (s.epochDay ?: 0)) r else s
            return r ?: s ?: estimate
        }

    val explored: Boolean get() = self != null || recorded != null

    /** The musician's own view and the recording differ: worth a look, not an error. */
    val disagreement: Boolean
        get() = self != null && recorded != null && kotlin.math.abs(self.stage.value - recorded.stage.value) >= 1

    companion object {
        const val FRESH_DAYS = 30L
    }
}

/** The nine dimensions of a work (or of one section / level of it). */
data class DevelopmentMap(val readings: Map<Dimension, DimensionReading>) {
    operator fun get(d: Dimension): DimensionReading = readings[d] ?: DimensionReading(d)

    fun forPerspective(p: Perspective): List<DimensionReading> = Dimension.entries.filter { p in it.perspectives }.map { get(it) }

    /** Dimensions the musician has said or recorded something about. Estimates do not count. */
    val explored: Int get() = readings.values.count { it.explored }

    /** 0–1 light of a perspective, for drawing only (never shown as a number). */
    fun light(p: Perspective): Float {
        val list = forPerspective(p)
        if (list.isEmpty()) return 0f
        return list.sumOf { r ->
            val h = r.headline ?: return@sumOf 0.0
            h.stage.value / 4.0 * if (h.source == EvidenceSource.ESTIMATE) 0.5 else 1.0
        }.toFloat() / list.size
    }

    companion object {
        val EMPTY = DevelopmentMap(emptyMap())
    }
}

object Development {
    /** Dimensions the app may estimate from the bar map. For the rest it stays silent. */
    val ESTIMATED = setOf(Dimension.TECHNIQUE, Dimension.CONTINUITY, Dimension.LONG_TERM)

    /**
     * @param sectionId only statements about this section (and the bar map within [range]);
     *   null: statements about the whole work.
     * @param levelId only statements made on this level. The bar map describes the original, so
     *   there is no estimate for a level.
     */
    fun map(
        piece: Piece?,
        evidence: List<Evidence>,
        todayEpochDay: Long,
        dayOf: (Long) -> Long = { Math.floorDiv(it, 86_400_000L) },
        sectionId: Long? = null,
        range: IntRange? = null,
        levelId: Long? = null,
        bridging: Boolean = true,
    ): DevelopmentMap {
        val scoped = evidence.filter { it.sectionId == sectionId && (levelId == null || it.levelId == levelId) }
        val byDim = scoped.groupBy { it.dimension }
        return DevelopmentMap(
            Dimension.entries.associateWith { d ->
                val list = byDim[d].orEmpty()
                DimensionReading(
                    dimension = d,
                    self = reading(list, EvidenceSource.SELF),
                    recorded = reading(list, EvidenceSource.RECORDED),
                    estimate = if (levelId == null && piece != null && d in ESTIMATED) {
                        estimate(d, piece, range, todayEpochDay, dayOf, bridging)?.let { StageReading(it, EvidenceSource.ESTIMATE, null, 0, it) }
                    } else null,
                )
            },
        )
    }

    private fun reading(list: List<Evidence>, source: EvidenceSource): StageReading? {
        val own = list.filter { it.source == source }
        val last = own.maxWithOrNull(compareBy<Evidence>({ it.takenAt }, { it.id })) ?: return null
        return StageReading(last.stage, source, last.epochDay, own.size, own.maxBy { it.stage.value }.stage)
    }

    /** A cautious estimate: null when there is nothing to go on. */
    fun estimate(d: Dimension, piece: Piece, range: IntRange?, today: Long, dayOf: (Long) -> Long, bridging: Boolean = true): Stage? {
        val p = piece.progress
        val r = (range ?: (0 until p.totalBars)).let { it.first.coerceAtLeast(0)..it.last.coerceAtMost(p.totalBars - 1) }
        if (r.isEmpty()) return null
        val n = r.count()
        fun share(level: Int) = r.count { p.bars[it] >= level }.toDouble() / n
        return when (d) {
            Dimension.TECHNIQUE -> when {
                share(BarState.PERFORMANCE_READY.level) >= 0.9 -> Stage.DEEPENED
                share(BarState.STABLE.level) >= 0.75 -> Stage.RELIABLE
                share(BarState.LEARNED.level) >= 0.4 -> Stage.FORMING
                share(BarState.LEARNING.level) > 0.0 -> Stage.AWAKENING
                else -> null
            }
            Dimension.CONTINUITY -> {
                if (!bridging) return null
                val t = (r.first until r.last).filter { it < p.totalTransitions }
                if (t.isEmpty()) return null
                val stable = t.count { p.transitions[it] >= TransitionState.STABLE.level }.toDouble() / t.size
                val any = t.count { p.transitions[it] >= TransitionState.PRACTICING.level }.toDouble() / t.size
                when {
                    stable >= 0.98 && share(BarState.STABLE.level) >= 0.9 -> Stage.DEEPENED
                    stable >= 0.75 -> Stage.RELIABLE
                    stable >= 0.3 -> Stage.FORMING
                    any > 0 -> Stage.AWAKENING
                    else -> null
                }
            }
            Dimension.LONG_TERM -> {
                // Only a work that was completed earlier and is still being visited can show this.
                if (range != null) return null
                val done = piece.completedAt ?: return null
                val last = piece.lastPracticedAt ?: return null
                val kept = dayOf(last) - dayOf(done)
                val away = today - dayOf(last)
                if (share(BarState.STABLE.level) < 0.6) return if (kept >= 14) Stage.AWAKENING else null
                val stage = when {
                    kept >= 365 -> Stage.DEEPENED
                    kept >= 120 -> Stage.RELIABLE
                    kept >= 30 -> Stage.FORMING
                    kept >= 7 -> Stage.AWAKENING
                    else -> return null
                }
                if (away > 180 && stage.value > 2) Stage.FORMING else stage
            }
            else -> null
        }
    }
}

/** Which phase a work is in, unless the musician decided otherwise. */
object PhaseAdvisor {
    const val AWAY_DAYS = 45

    fun suggest(piece: Piece, daysAway: Int?): LifePhase {
        val s = piece.stats
        val learnedShare = if (s.totalBars == 0) 0.0 else s.learned.toDouble() / s.totalBars
        return when {
            learnedShare >= 0.3 && daysAway != null && daysAway >= AWAY_DAYS -> LifePhase.REACTIVATING
            !s.isFullyLearned -> LifePhase.LEARNING
            s.isFullyStable -> if (piece.category == hu.voxbenedicta.repertoire.domain.model.PieceCategory.MAINTAINED) LifePhase.MAINTAINING else LifePhase.DEEPENING
            else -> LifePhase.MAINTAINING
        }
    }

    fun phaseOf(piece: Piece, state: WorkState?, daysAway: Int?): LifePhase = state?.phase ?: suggest(piece, daysAway)
}
