package hu.voxbenedicta.repertoire.domain.engage

import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import kotlin.random.Random

/** Short, easy-to-start musical ideas whose main purpose is curiosity. */
enum class DiscoveryKind(val minutes: Int) {
    /** A six-note movement cell inside one bar. */
    MOTION_CELL(3),
    /** One brand-new bar. */
    NEW_BAR(5),
    /** Join two learned bars into one gesture. */
    CONNECT_TWO(4),
    /** A short motif somewhere new in the piece. */
    MOTIF(6),
    /** Play an already learned passage freely, just for the music. */
    FREE_PLAY(5),
    /** Make a practising transition feel secure. */
    STABILIZE_BRIDGE(4),
    /** A short visit to another piece that has been resting. */
    OTHER_PIECE(6),
}

data class DiscoveryIdea(
    val kind: DiscoveryKind,
    val pieceId: Long,
    /** Bars (0-based, inclusive). */
    val range: IntRange,
    val minutes: Int = kind.minutes,
) {
    val key: String get() = "${kind.name}:$pieceId:${range.first}"
}

/**
 * Generates discovery ideas from the active repertoire. Every idea is small and concrete
 * and can be chosen, swapped or set aside — nothing is assigned.
 */
object DiscoveryEngine {

    /** All ideas the repertoire allows, at most one per kind and piece. */
    fun allIdeas(
        pieces: List<Piece>,
        todayEpochDay: Long,
        dayOf: (Long) -> Long = { Math.floorDiv(it, 86_400_000L) },
        bridgingEnabled: Boolean = true,
        seed: Long = todayEpochDay,
    ): List<DiscoveryIdea> {
        val rnd = Random(seed)
        val usable = pieces.filter { !it.archived && it.totalBars > 0 }
        val out = ArrayList<DiscoveryIdea>()
        for (p in usable) {
            val prog = p.progress
            val active = p.category != PieceCategory.LATER
            if (active) {
                cellBar(prog)?.let { out += DiscoveryIdea(DiscoveryKind.MOTION_CELL, p.id, it..it) }
                newBar(prog)?.let { out += DiscoveryIdea(DiscoveryKind.NEW_BAR, p.id, it..it) }
                motif(prog, rnd)?.let { out += DiscoveryIdea(DiscoveryKind.MOTIF, p.id, it) }
                if (bridgingEnabled) {
                    connectTwo(prog)?.let { out += DiscoveryIdea(DiscoveryKind.CONNECT_TWO, p.id, it..(it + 1)) }
                    practicingBridge(prog)?.let { out += DiscoveryIdea(DiscoveryKind.STABILIZE_BRIDGE, p.id, it..(it + 1)) }
                } else {
                    connectTwoBars(prog)?.let { out += DiscoveryIdea(DiscoveryKind.CONNECT_TWO, p.id, it..(it + 1)) }
                }
            }
            freePlay(prog)?.let { out += DiscoveryIdea(DiscoveryKind.FREE_PLAY, p.id, it) }
            val days = p.lastPracticedAt?.let { todayEpochDay - dayOf(it) }
            if (days == null || days >= 7) {
                val r = Recommender.firstIndex(prog) { it < BarState.LEARNED.level }?.let { Recommender.window(it, 2, prog.totalBars) }
                    ?: Recommender.longestRun(prog, 4) { it >= BarState.LEARNED.level }
                if (r != null) out += DiscoveryIdea(DiscoveryKind.OTHER_PIECE, p.id, r)
            }
        }
        return out
    }

    /** One idea per kind, spread across pieces where possible (the Discovery screen). */
    fun ideas(
        pieces: List<Piece>,
        todayEpochDay: Long,
        dayOf: (Long) -> Long = { Math.floorDiv(it, 86_400_000L) },
        bridgingEnabled: Boolean = true,
        seed: Long = todayEpochDay,
        exclude: Set<String> = emptySet(),
    ): List<DiscoveryIdea> {
        val rnd = Random(seed)
        val all = allIdeas(pieces, todayEpochDay, dayOf, bridgingEnabled, seed).filter { it.key !in exclude }
        val usedPieces = HashMap<Long, Int>()
        val out = ArrayList<DiscoveryIdea>()
        for (kind in DiscoveryKind.entries) {
            val options = all.filter { it.kind == kind }.shuffled(rnd)
            val pick = options.minByOrNull { usedPieces[it.pieceId] ?: 0 } ?: continue
            out += pick
            usedPieces[pick.pieceId] = (usedPieces[pick.pieceId] ?: 0) + 1
        }
        return out
    }

    /** Another idea of the same kind (different piece or place), or any other idea. */
    fun replacement(
        current: DiscoveryIdea,
        pieces: List<Piece>,
        todayEpochDay: Long,
        dayOf: (Long) -> Long = { Math.floorDiv(it, 86_400_000L) },
        bridgingEnabled: Boolean = true,
        seed: Long,
        exclude: Set<String> = emptySet(),
    ): DiscoveryIdea? {
        val all = allIdeas(pieces, todayEpochDay, dayOf, bridgingEnabled, seed)
            .filter { it.key != current.key && it.key !in exclude }
        val rnd = Random(seed)
        return all.filter { it.kind == current.kind }.shuffled(rnd).firstOrNull()
            ?: all.shuffled(rnd).firstOrNull()
    }

    /**
     * "Surprise me": one interesting, short and doable idea from the active repertoire.
     * Variety comes from the seed; every idea is a real, concrete musical task.
     */
    fun surprise(
        pieces: List<Piece>,
        todayEpochDay: Long,
        dayOf: (Long) -> Long = { Math.floorDiv(it, 86_400_000L) },
        bridgingEnabled: Boolean = true,
        seed: Long,
        exclude: Set<String> = emptySet(),
    ): DiscoveryIdea? {
        val all = allIdeas(pieces, todayEpochDay, dayOf, bridgingEnabled, seed).filter { it.key !in exclude }
        if (all.isEmpty()) return null
        val rnd = Random(seed)
        // Prefer kinds that feel fresh: free play and motifs a bit more often than chores.
        val weighted = all.flatMap { idea ->
            val w = when (idea.kind) {
                DiscoveryKind.FREE_PLAY, DiscoveryKind.MOTIF, DiscoveryKind.OTHER_PIECE -> 3
                DiscoveryKind.NEW_BAR, DiscoveryKind.MOTION_CELL -> 2
                DiscoveryKind.CONNECT_TWO, DiscoveryKind.STABILIZE_BRIDGE -> 2
            }
            List(w) { idea }
        }
        return weighted[rnd.nextInt(weighted.size)]
    }

    // ---- Idea finders --------------------------------------------------------------------

    private fun cellBar(prog: PieceProgress): Int? =
        Recommender.firstIndex(prog) { it == BarState.LEARNING.level }
            ?: Recommender.firstIndex(prog) { it == BarState.NOT_STARTED.level }

    private fun newBar(prog: PieceProgress): Int? {
        // The first not-started bar right after something already known; otherwise the first one.
        for (i in 1 until prog.totalBars) {
            if (prog.bars[i] == 0 && prog.bars[i - 1] >= BarState.LEARNED.level) return i
        }
        return Recommender.firstIndex(prog) { it == 0 }
    }

    private fun motif(prog: PieceProgress, rnd: Random): IntRange? {
        val starts = (0 until prog.totalBars - 1).filter { prog.bars[it] == 0 && prog.bars[it + 1] == 0 }
        if (starts.isEmpty()) return null
        val s = starts[rnd.nextInt(starts.size)]
        val end = if (s + 2 < prog.totalBars && prog.bars[s + 2] == 0) s + 2 else s + 1
        return s..end
    }

    private fun connectTwo(prog: PieceProgress): Int? = (0 until prog.totalTransitions).firstOrNull {
        prog.transitions[it] == TransitionState.NONE.level &&
            prog.bars[it] >= BarState.LEARNED.level && prog.bars[it + 1] >= BarState.LEARNED.level
    }

    private fun connectTwoBars(prog: PieceProgress): Int? = (0 until prog.totalBars - 1).firstOrNull {
        prog.bars[it] >= BarState.LEARNED.level && prog.bars[it + 1] == BarState.LEARNING.level
    }

    private fun practicingBridge(prog: PieceProgress): Int? = (0 until prog.totalTransitions).firstOrNull {
        prog.transitions[it] == TransitionState.PRACTICING.level
    }

    private fun freePlay(prog: PieceProgress): IntRange? {
        val run = Recommender.longestRun(prog, 8) { it >= BarState.LEARNED.level } ?: return null
        return if (run.count() >= 4) run else null
    }
}
