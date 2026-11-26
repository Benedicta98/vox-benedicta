package hu.voxbenedicta.repertoire.domain.practice

import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import kotlinx.serialization.Serializable
import kotlin.random.Random

enum class SwitchMode { BARS, TIME }

enum class BlockKind { LEARN, REVIEW }

@Serializable
data class InterleavingSlot(val pieceId: Long, val barsPerBlock: Int = 2)

@Serializable
data class InterleavingConfig(
    val slots: List<InterleavingSlot>,
    val switchMode: SwitchMode = SwitchMode.BARS,
    val minutesPerBlock: Int = 5,
    /** A review block of already learned bars after every N full rounds (0 = never). */
    val reviewEveryRounds: Int = 1,
    val reviewBars: Int = 4,
) {
    fun sanitized(): InterleavingConfig = copy(
        slots = slots.distinctBy { it.pieceId }.map { it.copy(barsPerBlock = it.barsPerBlock.coerceIn(1, 64)) },
        minutesPerBlock = minutesPerBlock.coerceIn(1, 120),
        reviewEveryRounds = reviewEveryRounds.coerceIn(0, 20),
        reviewBars = reviewBars.coerceIn(1, 64),
    )
}

/** One step of an interleaved session. [bars] are 0-based, inclusive. */
@Serializable
data class PracticeBlock(
    val sequence: Int,
    val round: Int,
    val slotIndex: Int,
    val pieceId: Long,
    val kind: BlockKind,
    val firstBar: Int,
    val lastBar: Int,
) {
    val bars: IntRange get() = firstBar..lastBar
    val barCount: Int get() = lastBar - firstBar + 1
}

/** Immutable plan state; [advance] produces the next block. */
@Serializable
data class InterleavingState(
    val config: InterleavingConfig,
    val current: PracticeBlock? = null,
    /** Where the next learn block of each piece starts looking for unlearned bars. */
    val cursors: Map<Long, Int> = emptyMap(),
    val completedBlocks: Int = 0,
    /** slot position inside the round of the *next* learn block. */
    val nextSlot: Int = 0,
    val round: Int = 0,
    val reviewPending: Boolean = false,
)

object InterleavingPlanner {

    /**
     * First window of [size] bars starting at the first not-yet-learned bar at or after
     * [cursor] (wrapping to the start). Null if every bar is learned.
     */
    fun suggestLearnRange(progress: PieceProgress, size: Int, cursor: Int = 0): IntRange? {
        val n = progress.totalBars
        if (n == 0) return null
        val start0 = cursor.coerceIn(0, n - 1)
        var first = -1
        for (k in 0 until n) {
            val i = (start0 + k) % n
            if (progress.bars[i] < BarState.LEARNED.level) {
                first = i
                break
            }
        }
        if (first < 0) return null
        val last = (first + size.coerceAtLeast(1) - 1).coerceAtMost(n - 1)
        return first..last
    }

    /**
     * A window of up to [size] already learned bars to re-check. Windows with more
     * "learned but not yet stable" bars are preferred, since re-checking them is what
     * moves them towards stability.
     */
    fun suggestReviewRange(progress: PieceProgress, size: Int, random: Random): IntRange? {
        val n = progress.totalBars
        if (n == 0) return null
        val learnedLevel = BarState.LEARNED.level
        val w = size.coerceIn(1, n)
        if (progress.bars.countAtLeast(learnedLevel) == 0) return null
        var bestScore = -1
        val candidates = ArrayList<Int>()
        for (start in 0..n - w) {
            var learned = 0
            var unstable = 0
            for (i in start until start + w) {
                val level = progress.bars[i]
                if (level >= learnedLevel) learned++
                if (level == learnedLevel) unstable++
            }
            if (learned < w) continue // review only fully learned windows
            val score = unstable
            if (score > bestScore) {
                bestScore = score
                candidates.clear()
                candidates += start
            } else if (score == bestScore) {
                candidates += start
            }
        }
        if (candidates.isEmpty()) {
            // No fully learned window of that size: fall back to the longest learned run.
            var bestStart = -1
            var bestLen = 0
            var i = 0
            while (i < n) {
                if (progress.bars[i] >= learnedLevel) {
                    val s = i
                    while (i < n && progress.bars[i] >= learnedLevel) i++
                    if (i - s > bestLen) {
                        bestLen = i - s; bestStart = s
                    }
                } else {
                    i++
                }
            }
            return if (bestStart < 0) null else bestStart until bestStart + bestLen.coerceAtMost(w)
        }
        val start = candidates[random.nextInt(candidates.size)]
        return start until start + w
    }

    fun start(config: InterleavingConfig, progressOf: (Long) -> PieceProgress?, random: Random = Random.Default): InterleavingState {
        val initial = InterleavingState(config = config.sanitized())
        return advance(initial, progressOf, random)
    }

    /**
     * Completes the current block (if any) and plans the next one. Learn blocks follow the
     * configured piece order; after every `reviewEveryRounds` complete rounds a review
     * block is inserted. Pieces with nothing left to learn are skipped.
     * When nothing can be planned at all, `current` becomes null.
     */
    fun advance(state: InterleavingState, progressOf: (Long) -> PieceProgress?, random: Random = Random.Default): InterleavingState {
        val config = state.config
        val slots = config.slots
        if (slots.isEmpty()) return state.copy(current = null)

        val finished = state.current
        val cursors = state.cursors.toMutableMap()
        if (finished != null && finished.kind == BlockKind.LEARN) {
            cursors[finished.pieceId] = finished.lastBar + 1
        }
        val completed = state.completedBlocks + if (finished != null) 1 else 0
        val sequence = (finished?.sequence ?: -1) + 1

        var reviewPending = state.reviewPending
        if (reviewPending) {
            val review = planReview(config, state.round, sequence, progressOf, random)
            if (review != null) {
                return state.copy(current = review, cursors = cursors, completedBlocks = completed, reviewPending = false)
            }
            reviewPending = false
        }

        var slot = state.nextSlot
        var round = state.round
        // Try every slot once; find the next piece with unlearned bars.
        for (attempt in slots.indices) {
            if (slot >= slots.size) {
                slot = 0
                round++
                if (config.reviewEveryRounds > 0 && round % config.reviewEveryRounds == 0) {
                    val review = planReview(config, round - 1, sequence, progressOf, random)
                    if (review != null) {
                        return state.copy(
                            current = review, cursors = cursors, completedBlocks = completed,
                            nextSlot = 0, round = round, reviewPending = false,
                        )
                    }
                }
            }
            val s = slots[slot]
            val progress = progressOf(s.pieceId)
            val range = progress?.let { suggestLearnRange(it, s.barsPerBlock, cursors[s.pieceId] ?: 0) }
            if (range != null) {
                val block = PracticeBlock(sequence, round, slot, s.pieceId, BlockKind.LEARN, range.first, range.last)
                return state.copy(
                    current = block, cursors = cursors, completedBlocks = completed,
                    nextSlot = slot + 1, round = round, reviewPending = reviewPending,
                )
            }
            slot++
        }
        // Nothing left to learn anywhere: keep reviewing if possible.
        val review = planReview(config, round, sequence, progressOf, random)
        return state.copy(current = review, cursors = cursors, completedBlocks = completed, nextSlot = 0, round = round + 1)
    }

    /** Jump directly to a learn block of the given slot (the user decides, not the app). */
    fun jumpTo(state: InterleavingState, slotIndex: Int, progressOf: (Long) -> PieceProgress?): InterleavingState {
        val slot = state.config.slots.getOrNull(slotIndex) ?: return state
        val progress = progressOf(slot.pieceId) ?: return state
        val range = suggestLearnRange(progress, slot.barsPerBlock, state.cursors[slot.pieceId] ?: 0) ?: return state
        val sequence = (state.current?.sequence ?: -1) + 1
        val cursors = state.cursors.toMutableMap()
        state.current?.let { if (it.kind == BlockKind.LEARN) cursors[it.pieceId] = it.lastBar + 1 }
        return state.copy(
            current = PracticeBlock(sequence, state.round, slotIndex, slot.pieceId, BlockKind.LEARN, range.first, range.last),
            cursors = cursors,
            completedBlocks = state.completedBlocks + if (state.current != null) 1 else 0,
            nextSlot = slotIndex + 1,
        )
    }

    private fun planReview(
        config: InterleavingConfig,
        round: Int,
        sequence: Int,
        progressOf: (Long) -> PieceProgress?,
        random: Random,
    ): PracticeBlock? {
        val slots = config.slots
        for (k in slots.indices) {
            val idx = (round + k).mod(slots.size)
            val s = slots[idx]
            val progress = progressOf(s.pieceId) ?: continue
            val range = suggestReviewRange(progress, config.reviewBars, random) ?: continue
            return PracticeBlock(sequence, round, idx, s.pieceId, BlockKind.REVIEW, range.first, range.last)
        }
        return null
    }

    /** Preview of the piece order for the next learn blocks (for the "up next" strip). */
    fun upcomingPieces(state: InterleavingState, count: Int): List<Long> {
        val slots = state.config.slots
        if (slots.isEmpty()) return emptyList()
        return (0 until count).map { slots[(state.nextSlot + it).mod(slots.size)].pieceId }
    }
}
