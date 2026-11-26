package hu.voxbenedicta.repertoire.domain.engage

import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.LevelArray
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.model.ProgressEvent
import hu.voxbenedicta.repertoire.domain.model.ProgressTarget

enum class MemoryKind {
    /** "You started this piece on …: then you knew N bars, now M." */
    PIECE_JOURNEY,
    /** "On this day you completed …" (one month / one year ago). */
    ON_THIS_DAY,
    /** "This is when you finished your first complete piece." */
    FIRST_COMPLETED,
    /** "This section once felt hard — now it is stable." */
    HARD_SECTION,
    /** "This is how your repertoire grew over the last month." */
    MONTH_GROWTH,
    /** Before / after bar maps of the piece that grew most recently. */
    BEFORE_AFTER,
}

data class Memory(
    val kind: MemoryKind,
    val pieceId: Long?,
    /** The remembered day. */
    val epochDay: Long,
    val valueThen: Int,
    val valueNow: Int,
    val total: Int = 0,
    val range: IntRange? = null,
    val daysAgo: Int = 0,
    /** For BEFORE_AFTER: the reconstructed bar map at [epochDay]. */
    val progressThen: PieceProgress? = null,
) {
    val key: String get() = "${kind.name}:${pieceId ?: 0}:$epochDay"
}

/**
 * Looks back at the road already travelled, rebuilt from the documented progress events.
 * Only what really happened is shown — no invented praise.
 */
object ProgressMemory {
    private const val MONTH = 30L

    /** Bar and transition levels of a piece at the end of [untilEpochDay] (replayed from events). */
    fun progressAt(piece: Piece, events: List<ProgressEvent>, untilEpochDay: Long): PieceProgress {
        val bars = IntArray(piece.totalBars)
        val barMax = IntArray(piece.totalBars)
        val trs = IntArray(PieceProgress.transitionCountFor(piece.totalBars))
        val trMax = IntArray(trs.size)
        for (e in events) {
            if (e.pieceId != piece.id || e.epochDay > untilEpochDay) continue
            when (e.target) {
                ProgressTarget.BAR -> if (e.index in bars.indices) {
                    bars[e.index] = e.toLevel.coerceIn(0, BarState.MAX_LEVEL)
                    barMax[e.index] = maxOf(barMax[e.index], e.newMax.coerceIn(0, BarState.MAX_LEVEL), bars[e.index])
                }
                ProgressTarget.TRANSITION -> if (e.index in trs.indices) {
                    trs[e.index] = e.toLevel.coerceIn(0, 2)
                    trMax[e.index] = maxOf(trMax[e.index], e.newMax.coerceIn(0, 2), trs[e.index])
                }
            }
        }
        fun arr(a: IntArray) = LevelArray.zeros(a.size).with(a.indices.associateWith { a[it] })
        return PieceProgress(arr(bars), arr(barMax), arr(trs), arr(trMax))
    }

    /** All memories available today (events must be sorted by time). */
    fun memories(pieces: List<Piece>, events: List<ProgressEvent>, todayEpochDay: Long): List<Memory> {
        val out = ArrayList<Memory>()
        val byPiece = events.groupBy { it.pieceId }
        val live = pieces.filter { it.totalBars > 0 }

        // Journey of a piece: first documented week vs now.
        for (p in live) {
            val ev = byPiece[p.id].orEmpty()
            if (ev.isEmpty()) continue
            val firstDay = ev.minOf { it.epochDay }
            if (todayEpochDay - firstDay < 14) continue
            val then = progressAt(p, ev, firstDay + 6).bars.countAtLeast(BarState.LEARNED.level)
            val now = p.stats.learned
            if (now > then) out += Memory(MemoryKind.PIECE_JOURNEY, p.id, firstDay, then, now, p.totalBars, daysAgo = (todayEpochDay - firstDay).toInt())
        }

        // Completion anniversaries and the very first completed piece.
        val completed = live.filter { it.stats.isFullyLearned && it.completedAt != null }
        val firstDone = byPiece.mapNotNull { (id, ev) ->
            val p = live.firstOrNull { it.id == id } ?: return@mapNotNull null
            if (!p.stats.isFullyLearned) return@mapNotNull null
            dayFullyLearned(p, ev)?.let { p to it }
        }
        for ((p, day) in firstDone) {
            val ago = todayEpochDay - day
            if (ago > 0 && (ago % 365 == 0L || ago == MONTH)) {
                out += Memory(MemoryKind.ON_THIS_DAY, p.id, day, p.totalBars, p.stats.learned, p.totalBars, daysAgo = ago.toInt())
            }
        }
        firstDone.minByOrNull { it.second }?.let { (p, day) ->
            if (completed.isNotEmpty() && todayEpochDay - day >= 7) {
                out += Memory(MemoryKind.FIRST_COMPLETED, p.id, day, p.totalBars, p.totalBars, p.totalBars, daysAgo = (todayEpochDay - day).toInt())
            }
        }

        // A section that took long to learn and is stable now.
        hardestStableSection(live, byPiece)?.let { out += it.copy(daysAgo = (todayEpochDay - it.epochDay).toInt()) }

        // Repertoire growth over the last month (first-time learned bars).
        val monthAgo = todayEpochDay - MONTH
        val learnedEver = events.count { it.target == ProgressTarget.BAR && it.firstReached(BarState.LEARNED.level) }
        val learnedThen = events.count { it.target == ProgressTarget.BAR && it.epochDay <= monthAgo && it.firstReached(BarState.LEARNED.level) }
        if (learnedThen > 0 && learnedEver > learnedThen) {
            out += Memory(MemoryKind.MONTH_GROWTH, null, monthAgo, learnedThen, learnedEver, daysAgo = MONTH.toInt())
        }

        // Before / after: the piece that grew the most during the last month.
        val grew = live.mapNotNull { p ->
            val ev = byPiece[p.id].orEmpty()
            if (ev.none { it.epochDay > monthAgo }) return@mapNotNull null
            val then = progressAt(p, ev, monthAgo)
            val gain = p.stats.learned - then.bars.countAtLeast(BarState.LEARNED.level)
            if (gain >= 4) Triple(p, then, gain) else null
        }.maxByOrNull { it.third }
        if (grew != null) {
            val (p, then, _) = grew
            out += Memory(
                MemoryKind.BEFORE_AFTER, p.id, monthAgo, then.bars.countAtLeast(BarState.LEARNED.level), p.stats.learned,
                p.totalBars, daysAgo = MONTH.toInt(), progressThen = then,
            )
        }
        return out
    }

    /** "Sometimes": a memory on roughly two of every three days, rotating through what exists. */
    fun pickForToday(memories: List<Memory>, todayEpochDay: Long): Memory? {
        if (memories.isEmpty() || Math.floorMod(todayEpochDay, 3L) == 2L) return null
        val priority = memories.filter { it.kind == MemoryKind.ON_THIS_DAY }
        if (priority.isNotEmpty()) return priority.first()
        return memories[Math.floorMod(todayEpochDay, memories.size.toLong()).toInt()]
    }

    private fun dayFullyLearned(p: Piece, events: List<ProgressEvent>): Long? {
        val firstLearned = HashMap<Int, Long>()
        for (e in events) {
            if (e.target == ProgressTarget.BAR && e.firstReached(BarState.LEARNED.level) && e.index !in firstLearned) {
                firstLearned[e.index] = e.epochDay
            }
        }
        if (firstLearned.size < p.totalBars) return null
        return firstLearned.values.maxOrNull()
    }

    private fun hardestStableSection(pieces: List<Piece>, byPiece: Map<Long, List<ProgressEvent>>): Memory? {
        var best: Memory? = null
        var bestDays = 0L
        for (p in pieces) {
            val ev = byPiece[p.id].orEmpty().filter { it.target == ProgressTarget.BAR }
            val started = HashMap<Int, Long>()
            val learned = HashMap<Int, Long>()
            for (e in ev) {
                if (e.firstReached(BarState.LEARNING.level) && e.index !in started) started[e.index] = e.epochDay
                if (e.firstReached(BarState.LEARNED.level) && e.index !in learned) learned[e.index] = e.epochDay
            }
            val slow = learned.keys.filter { i ->
                val s = started[i] ?: return@filter false
                learned.getValue(i) - s >= 7 && i < p.totalBars && p.progress.bars[i] >= BarState.STABLE.level
            }.sorted()
            if (slow.isEmpty()) continue
            // The longest consecutive run of such bars.
            var runStart = slow.first()
            var prev = slow.first()
            var bestRun = runStart..prev
            for (i in slow.drop(1)) {
                if (i == prev + 1) prev = i else {
                    runStart = i
                    prev = i
                }
                if (prev - runStart > bestRun.last - bestRun.first) bestRun = runStart..prev
            }
            val days = bestRun.maxOf { learned.getValue(it) - started.getValue(it) }
            if (days > bestDays) {
                bestDays = days
                val startDay = bestRun.minOf { started.getValue(it) }
                best = Memory(MemoryKind.HARD_SECTION, p.id, startDay, days.toInt(), p.progress.bars[bestRun.first], p.totalBars, bestRun)
            }
        }
        return best
    }
}
