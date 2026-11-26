package hu.voxbenedicta.repertoire.domain.engage

import hu.voxbenedicta.repertoire.domain.milestone.PieceMilestones
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import hu.voxbenedicta.repertoire.domain.stats.DailyActivity
import hu.voxbenedicta.repertoire.domain.stats.Estimator
import kotlin.math.ceil
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.tanh
import kotlin.random.Random

/** The kinds of suggestion cards on the dynamic home screen. */
enum class RecType {
    CONTINUE,
    DISCOVER,
    QUICK_WIN,
    NEAR_MILESTONE,
    FAVORITE,
    STABILIZE,
    REDISCOVER,
}

/** Human-readable reasons shown on a card ("why this?"). */
enum class RecReason {
    RECENTLY_ACTIVE,
    NEW_TERRITORY,
    SHORT_AND_DOABLE,
    FEW_BARS_TO_MILESTONE,
    LEARNED_SECTION_READY,
    NOT_PLAYED_FOR_A_WHILE,
    FAVORITE_PIECE,
    FAVORITE_COMPOSER,
    OFTEN_CHOSEN,
    ENJOYED_BEFORE,
    MATCHES_GOAL,
    MATCHES_ENERGY,
    FITS_TIME,
    FRESH_VARIETY,
    YOU_LIKE_THIS_KIND,
}

/** The scoring dimensions; their contributions are shown in the explanation sheet. */
enum class RecFactor { INTEREST, ENJOYMENT, GOALS, SUCCESS, VARIETY, LEARNING, ENERGY }

data class Recommendation(
    val type: RecType,
    val pieceId: Long,
    /** Suggested bars (0-based, inclusive). */
    val range: IntRange?,
    val minutes: Int,
    val reasons: List<RecReason>,
    val score: Double,
    /** Contribution of each factor to [score] (weight × value). */
    val factors: Map<RecFactor, Double>,
    /** For NEAR_MILESTONE: the threshold (percent) and bars still needed. */
    val milestone: Int = 0,
    val barsToMilestone: Int = 0,
    /** Days since the piece was last practiced (null: never). */
    val daysAway: Int? = null,
) {
    val key: String get() = "${type.name}:$pieceId"
}

data class RecInput(
    val todayEpochDay: Long,
    val nowMillis: Long,
    val pieces: List<Piece>,
    /** Converts a timestamp to an epoch day in the user's zone. */
    val dayOf: (Long) -> Long = { Math.floorDiv(it, 86_400_000L) },
    /** Number of finished sessions per piece — how often the musician chose it. */
    val sessionsByPiece: Map<Long, Int> = emptyMap(),
    val activity: List<DailyActivity> = emptyList(),
    /** Positive minus tiring reflections per piece (self-reported enjoyment). */
    val enjoyment: Map<Long, Int> = emptyMap(),
    val feedback: List<RecFeedback> = emptyList(),
    val todaySecondsByPiece: Map<Long, Long> = emptyMap(),
    val energy: Energy? = null,
    val minutes: Int? = null,
    /** Off: no interest/enjoyment/feedback learning — a plain, predictable ordering. */
    val personalized: Boolean = true,
    val bridgingEnabled: Boolean = true,
)

/**
 * Offline, explainable suggestion engine. It does not optimise for the amount of
 * practice: interest, enjoyment, the musician's own goals, achievable success and
 * variety weigh most, and every suggestion can be set aside.
 */
object Recommender {
    const val DEFAULT_LEARN_RATE = 8.0
    const val DEFAULT_STABILIZE_RATE = 14.0
    private const val FEEDBACK_HALF_LIFE_DAYS = 30.0

    private data class Weights(
        val interest: Double, val enjoyment: Double, val goals: Double,
        val success: Double, val variety: Double, val learning: Double,
    )

    private val PERSONAL = Weights(0.22, 0.13, 0.18, 0.20, 0.15, 0.12)
    private val PLAIN = Weights(0.0, 0.0, 0.35, 0.40, 0.25, 0.0)

    fun recommend(input: RecInput, limit: Int = 5, seed: Long = input.todayEpochDay, exclude: Set<String> = emptySet()): List<Recommendation> {
        val rnd = Random(seed)
        val ranked = candidates(input)
            .filter { it.key !in exclude }
            .map { it to it.score + (rnd.nextDouble() - 0.5) * 0.06 }
            .sortedByDescending { it.second }
            .map { it.first }
        val out = ArrayList<Recommendation>()
        val perPiece = HashMap<Long, Int>()
        val types = HashSet<RecType>()
        for (r in ranked) {
            if (out.size >= limit) break
            if (r.type in types) continue
            if ((perPiece[r.pieceId] ?: 0) >= 2) continue
            out += r
            types += r.type
            perPiece[r.pieceId] = (perPiece[r.pieceId] ?: 0) + 1
        }
        return out
    }

    /** Every possible suggestion with its score (unsorted). */
    fun candidates(input: RecInput): List<Recommendation> {
        val pieces = input.pieces.filter { !it.archived && it.totalBars > 0 }
        if (pieces.isEmpty()) return emptyList()
        val totalSessions = input.sessionsByPiece.values.sum().coerceAtLeast(1)
        val maxSessions = input.sessionsByPiece.values.maxOrNull()?.coerceAtLeast(1) ?: 1
        val composerShare = HashMap<String, Double>()
        for (p in input.pieces) {
            val n = input.sessionsByPiece[p.id] ?: 0
            if (n > 0) composerShare.merge(p.composer.trim().lowercase(), n.toDouble() / totalSessions, Double::plus)
        }
        val repLearnRate = Estimator.rate(input.activity, input.todayEpochDay, Estimator.Metric.LEARNED)?.barsPerHour
        val repStableRate = Estimator.rate(input.activity, input.todayEpochDay, Estimator.Metric.STABLE)?.barsPerHour
        val out = ArrayList<Recommendation>()
        for (p in pieces) {
            val pieceActivity = input.activity.filter { it.pieceId == p.id }
            val learnRate = Estimator.rate(pieceActivity, input.todayEpochDay, Estimator.Metric.LEARNED)?.barsPerHour
                ?: repLearnRate ?: DEFAULT_LEARN_RATE
            val stableRate = Estimator.rate(pieceActivity, input.todayEpochDay, Estimator.Metric.STABLE)?.barsPerHour
                ?: repStableRate ?: DEFAULT_STABILIZE_RATE
            val daysAway = p.lastPracticedAt?.let { (input.todayEpochDay - input.dayOf(it)).toInt().coerceAtLeast(0) }
            val ctx = PieceCtx(p, daysAway, learnRate, stableRate, composerShare[p.composer.trim().lowercase()] ?: 0.0,
                (input.sessionsByPiece[p.id] ?: 0).toDouble() / maxSessions)
            for (raw in rawCandidates(ctx, input)) out += score(raw, ctx, input)
        }
        return out
    }

    // ---- Candidate generation ---------------------------------------------------------

    private class PieceCtx(
        val piece: Piece,
        val daysAway: Int?,
        val learnRate: Double,
        val stableRate: Double,
        val composerAffinity: Double,
        val choiceFrequency: Double,
    )

    private class Raw(
        val type: RecType,
        val range: IntRange?,
        val minutes: Int,
        val milestone: Int = 0,
        val barsToMilestone: Int = 0,
    )

    private fun minutesFor(bars: Int, barsPerHour: Double): Int =
        ceil(bars / barsPerHour.coerceAtLeast(0.5) * 60.0).toInt().coerceIn(3, 60)

    private fun rawCandidates(c: PieceCtx, input: RecInput): List<Raw> {
        val p = c.piece
        val prog = p.progress
        val s = p.stats
        val out = ArrayList<Raw>()
        val frontier = firstIndex(prog) { it < BarState.LEARNED.level }

        if (!s.isFullyLearned && c.daysAway != null && c.daysAway <= 14 && frontier != null) {
            val r = window(frontier, 4, prog.totalBars)
            out += Raw(RecType.CONTINUE, r, minutesFor(r.count(), c.learnRate))
        }
        PieceMilestones.next(s)?.let { next ->
            if (next.barsNeeded in 1..8) {
                val r = unlearnedWindow(prog, next.barsNeeded)
                if (r != null) out += Raw(RecType.NEAR_MILESTONE, r, minutesFor(next.barsNeeded, c.learnRate), next.threshold, next.barsNeeded)
            }
        }
        val learning = runOf(prog, maxLen = 2) { it == BarState.LEARNING.level }
        if (learning != null) {
            out += Raw(RecType.QUICK_WIN, learning, minutesFor(learning.count(), c.learnRate * 1.6).coerceAtMost(10))
        } else if (input.bridgingEnabled) {
            val t = (0 until prog.totalTransitions).firstOrNull {
                prog.transitions[it] == TransitionState.PRACTICING.level &&
                    prog.bars[it] >= BarState.LEARNED.level && prog.bars[it + 1] >= BarState.LEARNED.level
            }
            if (t != null) out += Raw(RecType.QUICK_WIN, t..t + 1, 4)
        }
        val toStabilize = runOf(prog, maxLen = 6) { it == BarState.LEARNED.level }
        if (toStabilize != null && toStabilize.count() >= 3) {
            out += Raw(RecType.STABILIZE, toStabilize, minutesFor(toStabilize.count(), c.stableRate))
        }
        if (s.started == 0) {
            val r = window(0, 2, prog.totalBars)
            out += Raw(RecType.DISCOVER, r, minutesFor(r.count(), c.learnRate))
        } else if (frontier != null) {
            // A not-yet-touched stretch away from the usual starting point: a fresh corner.
            val fresh = freshStretch(prog, after = frontier + 8) ?: freshStretch(prog, after = 0)
            if (fresh != null) out += Raw(RecType.DISCOVER, fresh, minutesFor(fresh.count(), c.learnRate))
        }
        if (p.favorite) {
            val r = frontier?.let { window(it, 4, prog.totalBars) } ?: longestRun(prog, 8) { it >= BarState.LEARNED.level }
            if (r != null) out += Raw(RecType.FAVORITE, r, if (frontier != null) minutesFor(r.count(), c.learnRate) else 10)
        }
        if (s.learned >= 4 && c.daysAway != null && c.daysAway >= 21) {
            val r = longestRun(prog, 8) { it >= BarState.LEARNED.level }
            if (r != null) out += Raw(RecType.REDISCOVER, r, 10)
        }
        return out
    }

    // ---- Scoring ------------------------------------------------------------------------

    private fun score(raw: Raw, c: PieceCtx, input: RecInput): Recommendation {
        val w = if (input.personalized) PERSONAL else PLAIN
        val p = c.piece
        var range = raw.range
        var minutes = raw.minutes
        val reasons = LinkedHashSet<RecReason>()
        reasons += when (raw.type) {
            RecType.CONTINUE -> RecReason.RECENTLY_ACTIVE
            RecType.DISCOVER -> RecReason.NEW_TERRITORY
            RecType.QUICK_WIN -> RecReason.SHORT_AND_DOABLE
            RecType.NEAR_MILESTONE -> RecReason.FEW_BARS_TO_MILESTONE
            RecType.FAVORITE -> RecReason.FAVORITE_PIECE
            RecType.STABILIZE -> RecReason.LEARNED_SECTION_READY
            RecType.REDISCOVER -> RecReason.NOT_PLAYED_FOR_A_WHILE
        }

        // Interest: the musician's own favourites and choices.
        val interest = (
            (if (p.favorite) 0.45 else 0.0) +
                min(1.0, c.composerAffinity * 1.5) * 0.30 +
                c.choiceFrequency * 0.25
            ).coerceIn(0.0, 1.0)
        if (input.personalized) {
            if (p.favorite) reasons += RecReason.FAVORITE_PIECE
            if (c.composerAffinity >= 0.3) reasons += RecReason.FAVORITE_COMPOSER
            if (c.choiceFrequency >= 0.6) reasons += RecReason.OFTEN_CHOSEN
        }

        // Enjoyment: what the musician said they enjoyed (never what they "should" do).
        val e = input.enjoyment[p.id] ?: 0
        val enjoyment = 0.5 + 0.5 * tanh(e / 3.0)
        if (input.personalized && e > 0) reasons += RecReason.ENJOYED_BEFORE

        // Goals: the category the musician chose for the piece.
        val goals = categoryFit(raw.type, p.category)
        if (goals >= 0.9) reasons += RecReason.MATCHES_GOAL

        // Achievable success: short, clear, close to something meaningful.
        var success = when (raw.type) {
            RecType.QUICK_WIN -> 1.0
            RecType.NEAR_MILESTONE -> (1.0 - 0.04 * raw.barsToMilestone).coerceAtLeast(0.6)
            RecType.STABILIZE -> 0.68
            RecType.CONTINUE -> 0.62
            RecType.REDISCOVER -> 0.6
            RecType.FAVORITE -> 0.58
            RecType.DISCOVER -> 0.5
        }
        // Available time: shrink the suggestion to fit, never stretch the musician.
        input.minutes?.let { avail ->
            if (minutes > avail && range != null) {
                val rate = if (raw.type == RecType.STABILIZE || raw.type == RecType.REDISCOVER) c.stableRate else c.learnRate
                val bars = max(1, (rate * avail / 60.0).toInt()).coerceAtMost(range.count())
                range = range.first..(range.first + bars - 1)
                minutes = min(avail, minutesFor(bars, rate))
                if (raw.type == RecType.NEAR_MILESTONE) success -= 0.15
            }
            if (minutes <= avail) reasons += RecReason.FITS_TIME
        }

        // Variety: gently prefer what has not been played today.
        val variety = when (val d = c.daysAway) {
            null -> 0.7
            0 -> 0.25
            1 -> 0.45
            in 2..6 -> 0.6
            in 7..20 -> 0.8
            else -> 0.9
        } - if ((input.todaySecondsByPiece[p.id] ?: 0) > 30 * 60) 0.15 else 0.0
        if (raw.type != RecType.REDISCOVER && (c.daysAway ?: 0) >= 7) reasons += RecReason.FRESH_VARIETY

        // Learning from accepted / set-aside suggestions (decaying with time).
        val learning = feedbackScore(raw.type, p.id, input)
        if (input.personalized && learning >= 0.65) reasons += RecReason.YOU_LIKE_THIS_KIND

        // Energy: a small nudge, never a filter.
        val energy = energyNudge(raw.type, input.energy)
        if (energy > 0) reasons += RecReason.MATCHES_ENERGY

        val factors = linkedMapOf(
            RecFactor.INTEREST to w.interest * interest,
            RecFactor.ENJOYMENT to w.enjoyment * enjoyment,
            RecFactor.GOALS to w.goals * goals,
            RecFactor.SUCCESS to w.success * success,
            RecFactor.VARIETY to w.variety * variety.coerceIn(0.0, 1.0),
            RecFactor.LEARNING to w.learning * learning,
            RecFactor.ENERGY to energy,
        )
        return Recommendation(
            type = raw.type, pieceId = p.id, range = range, minutes = minutes,
            reasons = reasons.take(3), score = factors.values.sum(), factors = factors,
            milestone = raw.milestone, barsToMilestone = raw.barsToMilestone, daysAway = c.daysAway,
        )
    }

    fun categoryFit(type: RecType, category: PieceCategory): Double = when (category) {
        PieceCategory.ACTIVE -> when (type) {
            RecType.CONTINUE, RecType.NEAR_MILESTONE -> 1.0
            RecType.DISCOVER, RecType.QUICK_WIN, RecType.FAVORITE -> 0.8
            RecType.STABILIZE -> 0.6
            RecType.REDISCOVER -> 0.5
        }
        PieceCategory.STABILIZING -> when (type) {
            RecType.STABILIZE, RecType.QUICK_WIN -> 1.0
            RecType.NEAR_MILESTONE, RecType.FAVORITE -> 0.75
            RecType.CONTINUE, RecType.REDISCOVER -> 0.6
            RecType.DISCOVER -> 0.4
        }
        PieceCategory.CONCERT_READY -> when (type) {
            RecType.STABILIZE, RecType.REDISCOVER -> 1.0
            RecType.QUICK_WIN, RecType.FAVORITE -> 0.8
            RecType.NEAR_MILESTONE -> 0.6
            RecType.CONTINUE, RecType.DISCOVER -> 0.4
        }
        PieceCategory.MAINTAINED -> when (type) {
            RecType.REDISCOVER, RecType.FAVORITE -> 1.0
            RecType.STABILIZE, RecType.QUICK_WIN -> 0.7
            else -> 0.4
        }
        PieceCategory.LATER -> when (type) {
            RecType.DISCOVER -> 0.6
            RecType.FAVORITE -> 0.5
            else -> 0.2
        }
    }

    fun energyNudge(type: RecType, energy: Energy?): Double = when (energy) {
        Energy.LOW -> when (type) {
            RecType.QUICK_WIN -> 0.08
            RecType.REDISCOVER -> 0.06
            RecType.FAVORITE -> 0.05
            RecType.DISCOVER -> -0.06
            RecType.CONTINUE -> -0.02
            else -> 0.0
        }
        Energy.HIGH -> when (type) {
            RecType.DISCOVER -> 0.07
            RecType.NEAR_MILESTONE -> 0.05
            RecType.CONTINUE -> 0.04
            RecType.QUICK_WIN -> -0.02
            else -> 0.0
        }
        Energy.NORMAL, null -> 0.0
    }

    /** 0.5 = neutral; rises when this kind of card is usually accepted, falls when set aside. */
    fun feedbackScore(type: RecType, pieceId: Long, input: RecInput): Double {
        if (!input.personalized) return 0.5
        var acc = 0.0
        var dis = 0.0
        var piecePenalty = 0.0
        for (f in input.feedback) {
            val ageDays = ((input.nowMillis - f.timestamp).coerceAtLeast(0) / 86_400_000.0)
            val w = 0.5.pow(ageDays / FEEDBACK_HALF_LIFE_DAYS)
            if (f.type == type) {
                if (f.action == FeedbackAction.ACCEPTED) acc += w else dis += w
                if (f.pieceId == pieceId && f.action == FeedbackAction.DISMISSED && ageDays < 3) {
                    piecePenalty = max(piecePenalty, 0.6 * exp(-ageDays))
                }
            }
        }
        return ((acc + 1) / (acc + dis + 2) - piecePenalty).coerceIn(0.0, 1.0)
    }

    // ---- Range helpers -------------------------------------------------------------------

    fun firstIndex(prog: PieceProgress, pred: (Int) -> Boolean): Int? =
        (0 until prog.totalBars).firstOrNull { pred(prog.bars[it]) }

    fun window(start: Int, size: Int, total: Int): IntRange =
        start..(start + size - 1).coerceAtMost(total - 1)

    /** The first [count] not-yet-learned bars, starting at the first of them (contiguous window). */
    internal fun unlearnedWindow(prog: PieceProgress, count: Int): IntRange? {
        val first = firstIndex(prog) { it < BarState.LEARNED.level } ?: return null
        var last = first
        var found = 0
        for (i in first until prog.totalBars) {
            if (prog.bars[i] < BarState.LEARNED.level) {
                found++
                last = i
                if (found >= count) break
            }
        }
        return first..last
    }

    /** First run of bars matching [pred], at most [maxLen] long. */
    internal fun runOf(prog: PieceProgress, maxLen: Int, pred: (Int) -> Boolean): IntRange? {
        val start = firstIndex(prog, pred) ?: return null
        var end = start
        while (end + 1 < prog.totalBars && end - start + 1 < maxLen && pred(prog.bars[end + 1])) end++
        return start..end
    }

    /** Longest run of bars matching [pred], cut to at most [maxLen]. */
    internal fun longestRun(prog: PieceProgress, maxLen: Int, pred: (Int) -> Boolean): IntRange? {
        var best: IntRange? = null
        var i = 0
        while (i < prog.totalBars) {
            if (pred(prog.bars[i])) {
                var j = i
                while (j + 1 < prog.totalBars && pred(prog.bars[j + 1])) j++
                if (best == null || j - i > best.last - best.first) best = i..j
                i = j + 1
            } else {
                i++
            }
        }
        return best?.let { it.first..min(it.last, it.first + maxLen - 1) }
    }

    /** Start of a not-started stretch of at least 2 bars at or after [after]; returns a 2-bar window. */
    internal fun freshStretch(prog: PieceProgress, after: Int): IntRange? {
        for (i in after.coerceAtLeast(0) until prog.totalBars - 1) {
            if (prog.bars[i] == 0 && prog.bars[i + 1] == 0 && (i == 0 || prog.bars[i - 1] == 0 || i >= after)) {
                return i..(i + 1)
            }
        }
        return null
    }
}
