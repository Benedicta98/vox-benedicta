package hu.voxbenedicta.repertoire.domain.engage

import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PracticeSession
import hu.voxbenedicta.repertoire.domain.stats.DailyActivity
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.temporal.TemporalAdjusters

data class WeekPoint(val weekStartEpochDay: Long, val sessions: Int, val newLearned: Int, val newStable: Int, val piecesTouched: Int)

/**
 * Optional, local view of the *experience* of practising. Deliberately absent: time in
 * the app, number of app opens and notification clicks — none of them is a goal.
 */
data class EngagementAnalytics(
    val totalSessions: Int,
    val byOrigin: Map<SessionOrigin, Int>,
    val weeks: List<WeekPoint>,
    val tagCounts: Map<ReflectionTag, Int>,
    val reflectionCount: Int,
    /** Sessions that returned to a piece practised in an earlier session. */
    val returnsToRepertoire: Int,
    /** Distinct pieces practised in the last 30 days. */
    val piecesExplored30d: Int,
    /** Sessions per composer (the musician's own choices), most frequent first. */
    val composerChoices: List<Pair<String, Int>>,
    val newLearned30d: Int,
    val newStable30d: Int,
) {
    /** Share of sessions the musician started on their own (incl. from suggestions they picked). */
    val selfStartedShare: Float
        get() = if (totalSessions == 0) 0f else (totalSessions - (byOrigin[SessionOrigin.NOTIFICATION] ?: 0)).toFloat() / totalSessions
}

object EngagementAnalyticsCalculator {

    fun compute(
        sessions: List<PracticeSession>,
        activity: List<DailyActivity>,
        reflections: List<Reflection>,
        pieces: List<Piece>,
        todayEpochDay: Long,
        weeks: Int = 12,
    ): EngagementAnalytics {
        val today = LocalDate.ofEpochDay(todayEpochDay)
        val thisWeek = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).toEpochDay()
        val firstWeek = thisWeek - 7L * (weeks - 1)
        val weekPoints = (0 until weeks).map { w ->
            val start = firstWeek + 7L * w
            val end = start + 6
            val ws = sessions.filter { it.epochDay in start..end }
            val wa = activity.filter { it.epochDay in start..end }
            WeekPoint(
                weekStartEpochDay = start,
                sessions = ws.size,
                newLearned = wa.sumOf { it.newLearned },
                newStable = wa.sumOf { it.newStable },
                piecesTouched = (ws.flatMap { s -> s.pieces.map { it.pieceId } } + wa.filter { it.newStarted + it.newLearned + it.newStable > 0 }.map { it.pieceId }).distinct().size,
            )
        }
        val sorted = sessions.sortedBy { it.startedAt }
        val seen = HashSet<Long>()
        var returns = 0
        for (s in sorted) {
            val ids = s.pieces.map { it.pieceId }
            if (ids.any { it in seen }) returns++
            seen += ids
        }
        val names = pieces.associate { it.id to it.composer.trim() }
        val composerCounts = HashMap<String, Int>()
        for (s in sessions) for (pid in s.pieces.map { it.pieceId }.distinct()) {
            val c = names[pid]?.takeIf { it.isNotBlank() } ?: continue
            composerCounts.merge(c, 1, Int::plus)
        }
        val since30 = todayEpochDay - 29
        val tags = HashMap<ReflectionTag, Int>()
        for (r in reflections) for (t in r.tags) tags.merge(t, 1, Int::plus)
        val recentActivity = activity.filter { it.epochDay >= since30 }
        return EngagementAnalytics(
            totalSessions = sessions.size,
            byOrigin = sessions.groupingBy { it.origin }.eachCount(),
            weeks = weekPoints,
            tagCounts = tags,
            reflectionCount = reflections.size,
            returnsToRepertoire = returns,
            piecesExplored30d = (
                sessions.filter { it.epochDay >= since30 }.flatMap { s -> s.pieces.map { it.pieceId } } +
                    recentActivity.filter { it.newStarted + it.newLearned + it.newStable > 0 }.map { it.pieceId }
                ).distinct().size,
            composerChoices = composerCounts.entries.sortedByDescending { it.value }.map { it.key to it.value }.take(6),
            newLearned30d = recentActivity.sumOf { it.newLearned },
            newStable30d = recentActivity.sumOf { it.newStable },
        )
    }
}
