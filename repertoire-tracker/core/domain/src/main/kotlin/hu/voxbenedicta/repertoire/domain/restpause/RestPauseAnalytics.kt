package hu.voxbenedicta.repertoire.domain.restpause

/** One piece's block as stored (a cycle has one per piece). Times are net seconds. */
data class RpBlockRecord(
    val cycleId: Long,
    val blockIndex: Int,
    val pieceId: Long,
    val epochDay: Long,
    val signature: String,
    val plannedPracticeSec: Long,
    val netPracticeSec: Long,
    val restSec: Long,
    val segmentsDone: Int,
    val segmentsTotal: Int,
    val completed: Boolean,
    val concentration: Int? = null,
    val fatigue: Int? = null,
)

data class RpCycleRecord(
    val id: Long,
    val epochDay: Long,
    val slot: RpSlot,
    val status: RpCycleStatus,
    val startedAt: Long,
    /** Rest between pieces (belongs to the cycle, not to a block). */
    val pieceRestSec: Long = 0,
)

/** Next-day self-assessment: how well did the piece practised on [practiceEpochDay] come back? 1–5. */
data class RpRecallRecord(val pieceId: Long, val practiceEpochDay: Long, val score: Int)

data class RpDayStats(
    val epochDay: Long,
    val netSec: Long,
    val restSec: Long,
    val blocks: Int,
    val completedBlocks: Int,
    val cycles: Int,
    val slots: Set<RpSlot>,
) {
    companion object {
        fun empty(day: Long) = RpDayStats(day, 0, 0, 0, 0, 0, emptySet())
    }
}

/** How one Rest-Pause shape has worked for this musician. */
data class RpConfigStats(
    val signature: String,
    val blocks: Int,
    val completedShare: Float,
    val avgNetSec: Long,
    val avgConcentration: Float?,
    val avgFatigue: Float?,
    val avgRecall: Float?,
    val recallSamples: Int,
    /** 0..1, the mean of the available signals (completion, concentration, freshness, recall); null with too little data. */
    val effectiveness: Float?,
    val best: Boolean,
) {
    val config: RpConfig? get() = RestPauseAnalytics.configOf(signature)
}

data class RpAnalytics(
    val days: List<RpDayStats>,
    val today: RpDayStats,
    /** Net practice per piece in the window, most first. */
    val perPiece: List<Pair<Long, Long>>,
    /** Share of active practice in the time spent in cycles (practice / (practice + rest)); null without data. */
    val practiceShare: Float?,
    val avgConcentration: Float?,
    val avgFatigue: Float?,
    val avgRecall: Float?,
    val configs: List<RpConfigStats>,
    val totalNetSec: Long,
    val totalBlocks: Int,
    val totalCompletedBlocks: Int,
    val totalCycles: Int,
) {
    val windowNetSec: Long get() = days.sumOf { it.netSec }
    val windowRestSec: Long get() = days.sumOf { it.restSec }
    val windowBlocks: Int get() = days.sumOf { it.completedBlocks }
    val windowCycles: Int get() = days.sumOf { it.cycles }
    val isEmpty: Boolean get() = totalBlocks == 0
}

data class RpRecallPrompt(val practiceEpochDay: Long, val pieceIds: List<Long>)

object RestPauseAnalytics {
    const val MIN_COMPARE_BLOCKS = 3
    const val MIN_RECALL_SECONDS = 60L

    fun compute(
        blocks: List<RpBlockRecord>,
        cycles: List<RpCycleRecord>,
        recalls: List<RpRecallRecord>,
        today: Long,
        days: Int = 14,
    ): RpAnalytics {
        val from = today - days + 1
        val started = blocks.filter { it.netPracticeSec > 0 || it.segmentsDone > 0 }
        val cycleById = cycles.associateBy { it.id }
        val activeCycles = started.map { it.cycleId }.toSet()

        val dayStats = (from..today).map { d ->
            val bs = started.filter { it.epochDay == d }
            val cs = cycles.filter { it.id in activeCycles && it.epochDay == d }
            RpDayStats(
                epochDay = d,
                netSec = bs.sumOf { it.netPracticeSec },
                restSec = bs.sumOf { it.restSec } + cs.sumOf { it.pieceRestSec },
                blocks = bs.size,
                completedBlocks = bs.count { it.completed },
                cycles = cs.size,
                slots = cs.map { it.slot }.toSet(),
            )
        }
        val window = started.filter { it.epochDay in from..today }
        val perPiece = window.groupBy { it.pieceId }
            .map { (id, list) -> id to list.sumOf { it.netPracticeSec } }
            .filter { it.second > 0 }
            .sortedByDescending { it.second }
        val net = dayStats.sumOf { it.netSec }
        val rest = dayStats.sumOf { it.restSec }
        val conc = window.mapNotNull { it.concentration }
        val fat = window.mapNotNull { it.fatigue }
        val recallWindow = recalls.filter { it.practiceEpochDay in from..today }

        return RpAnalytics(
            days = dayStats,
            today = dayStats.last(),
            perPiece = perPiece,
            practiceShare = if (net + rest > 0) net.toFloat() / (net + rest) else null,
            avgConcentration = conc.averageOrNull(),
            avgFatigue = fat.averageOrNull(),
            avgRecall = recallWindow.map { it.score }.averageOrNull(),
            configs = configStats(started, recalls),
            totalNetSec = started.sumOf { it.netPracticeSec },
            totalBlocks = started.size,
            totalCompletedBlocks = started.count { it.completed },
            totalCycles = activeCycles.count { it in cycleById },
        )
    }

    /** Compares the shapes used so far. Recall is attributed to every shape that piece was practised with that day. */
    fun configStats(blocks: List<RpBlockRecord>, recalls: List<RpRecallRecord>): List<RpConfigStats> {
        val recallByKey = recalls.associateBy { it.pieceId to it.practiceEpochDay }
        val raw = blocks.groupBy { it.signature }.map { (sig, list) ->
            val conc = list.mapNotNull { it.concentration }
            val fat = list.mapNotNull { it.fatigue }
            val rec = list.mapNotNull { recallByKey[it.pieceId to it.epochDay] }.distinct().map { it.score }
            val completed = list.count { it.completed }.toFloat() / list.size
            val avgConc = conc.averageOrNull()
            val avgFat = fat.averageOrNull()
            val avgRec = rec.averageOrNull()
            val parts = buildList {
                add(completed)
                avgConc?.let { add((it - 1f) / 4f) }
                avgFat?.let { add((5f - it) / 4f) }
                avgRec?.let { add((it - 1f) / 4f) }
            }
            RpConfigStats(
                signature = sig,
                blocks = list.size,
                completedShare = completed,
                avgNetSec = list.sumOf { it.netPracticeSec } / list.size,
                avgConcentration = avgConc,
                avgFatigue = avgFat,
                avgRecall = avgRec,
                recallSamples = rec.size,
                effectiveness = if (list.size >= 2) parts.average().toFloat().coerceIn(0f, 1f) else null,
                best = false,
            )
        }
        val comparable = raw.filter { it.blocks >= MIN_COMPARE_BLOCKS && it.effectiveness != null }
        val bestSig = if (comparable.size >= 2) comparable.maxByOrNull { it.effectiveness!! }?.signature else null
        return raw.map { if (it.signature == bestSig) it.copy(best = true) else it }
            .sortedWith(compareByDescending<RpConfigStats> { it.effectiveness ?: -1f }.thenByDescending { it.blocks })
    }

    /**
     * The pieces worth a quick recall check today: those practised in Rest-Pause on the most
     * recent earlier day (up to [lookback] days back) that have no recall yet.
     */
    fun pendingRecall(blocks: List<RpBlockRecord>, recalls: List<RpRecallRecord>, today: Long, lookback: Int = 3, max: Int = 8): RpRecallPrompt? {
        val done = recalls.map { it.pieceId to it.practiceEpochDay }.toSet()
        val day = blocks.filter { it.epochDay in (today - lookback) until today && it.netPracticeSec >= MIN_RECALL_SECONDS }
            .maxOfOrNull { it.epochDay } ?: return null
        val ids = blocks.filter { it.epochDay == day && it.netPracticeSec >= MIN_RECALL_SECONDS }
            .sortedWith(compareBy({ it.cycleId }, { it.blockIndex }))
            .map { it.pieceId }
            .distinct()
            .filter { (it to day) !in done }
            .take(max)
        return if (ids.isEmpty()) null else RpRecallPrompt(day, ids)
    }

    /** Number of cycles started today: the next cycle's rotation. */
    fun cyclesToday(cycles: List<RpCycleRecord>, today: Long): Int = cycles.count { it.epochDay == today }

    /** "300+180+120/30+30" back to a configuration (null when malformed). */
    fun configOf(signature: String): RpConfig? {
        val parts = signature.split('/')
        val p = parts.getOrNull(0)?.split('+')?.mapNotNull { it.toIntOrNull() } ?: return null
        if (p.isEmpty()) return null
        val r = parts.getOrNull(1)?.takeIf { it.isNotEmpty() }?.split('+')?.mapNotNull { it.toIntOrNull() } ?: emptyList()
        return RpConfig(p, r)
    }

    private fun List<Int>.averageOrNull(): Float? = if (isEmpty()) null else average().toFloat()
}
