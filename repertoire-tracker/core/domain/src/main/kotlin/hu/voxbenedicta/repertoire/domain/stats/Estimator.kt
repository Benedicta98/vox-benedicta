package hu.voxbenedicta.repertoire.domain.stats

import kotlin.math.pow

enum class EstimateBasis { PIECE, BLENDED, REPERTOIRE }

data class LearningRate(
    /** Weighted bars per hour. */
    val barsPerHour: Double,
    /** Unweighted hours of practice the rate is based on. */
    val hours: Double,
    /** Unweighted number of bars the rate is based on. */
    val bars: Int,
)

data class Estimate(
    val remainingBars: Int,
    val seconds: Long,
    val barsPerHour: Double,
    val basis: EstimateBasis,
)

/**
 * Dynamic estimate of the practice time still needed, based on the user's *own*
 * measured learning speed. Recent days weigh more (exponential decay), so the
 * estimate follows the user as they get faster or slower.
 */
object Estimator {
    const val MIN_SECONDS = 30 * 60L
    const val MIN_BARS = 4
    const val HALF_LIFE_DAYS = 28.0
    /** Piece-specific data reaches full weight after this many hours. */
    const val FULL_PIECE_WEIGHT_HOURS = 3.0

    enum class Metric { LEARNED, STABLE }

    fun rate(
        activity: List<DailyActivity>,
        todayEpochDay: Long,
        metric: Metric,
        halfLifeDays: Double = HALF_LIFE_DAYS,
    ): LearningRate? {
        var weightedBars = 0.0
        var weightedHours = 0.0
        var hours = 0.0
        var bars = 0
        var seconds = 0L
        for (a in activity) {
            if (a.practiceSeconds <= 0) continue // only days with logged practice time count
            val count = when (metric) {
                Metric.LEARNED -> a.newLearned
                Metric.STABLE -> a.newStable
            }
            val age = (todayEpochDay - a.epochDay).coerceAtLeast(0)
            val w = 0.5.pow(age / halfLifeDays)
            weightedBars += w * count
            weightedHours += w * a.practiceSeconds / 3600.0
            hours += a.practiceSeconds / 3600.0
            seconds += a.practiceSeconds
            bars += count
        }
        if (seconds < MIN_SECONDS || bars < MIN_BARS || weightedHours <= 0.0 || weightedBars <= 0.0) return null
        return LearningRate(weightedBars / weightedHours, hours, bars)
    }

    fun estimate(
        remainingBars: Int,
        pieceRate: LearningRate?,
        repertoireRate: LearningRate?,
    ): Estimate? {
        if (remainingBars <= 0) return Estimate(0, 0, pieceRate?.barsPerHour ?: repertoireRate?.barsPerHour ?: 0.0, EstimateBasis.PIECE)
        val (rate, basis) = when {
            pieceRate != null && (repertoireRate == null || pieceRate.hours >= FULL_PIECE_WEIGHT_HOURS) ->
                pieceRate.barsPerHour to EstimateBasis.PIECE
            pieceRate != null && repertoireRate != null -> {
                val w = (pieceRate.hours / FULL_PIECE_WEIGHT_HOURS).coerceIn(0.0, 1.0)
                (w * pieceRate.barsPerHour + (1 - w) * repertoireRate.barsPerHour) to EstimateBasis.BLENDED
            }
            repertoireRate != null -> repertoireRate.barsPerHour to EstimateBasis.REPERTOIRE
            else -> return null
        }
        if (rate <= 0.0) return null
        val seconds = (remainingBars / rate * 3600.0).toLong()
        return Estimate(remainingBars, seconds, rate, basis)
    }
}
