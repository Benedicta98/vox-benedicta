package hu.voxbenedicta.repertoire.data.repo

import hu.voxbenedicta.repertoire.data.settings.SettingsRepository
import hu.voxbenedicta.repertoire.data.util.TimeSource
import hu.voxbenedicta.repertoire.domain.insight.CoachReport
import hu.voxbenedicta.repertoire.domain.insight.GoalStatus
import hu.voxbenedicta.repertoire.domain.insight.Goals
import hu.voxbenedicta.repertoire.domain.insight.PeriodKind
import hu.voxbenedicta.repertoire.domain.insight.PeriodSummaries
import hu.voxbenedicta.repertoire.domain.insight.PeriodSummary
import hu.voxbenedicta.repertoire.domain.insight.PersonalRecord
import hu.voxbenedicta.repertoire.domain.insight.PracticeCoach
import hu.voxbenedicta.repertoire.domain.insight.Records
import hu.voxbenedicta.repertoire.domain.insight.ReturnPoint
import hu.voxbenedicta.repertoire.domain.insight.ReturnPoints
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.domain.practice.ChainPlanner
import hu.voxbenedicta.repertoire.domain.practice.Consolidation
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.mapLatest
import kotlinx.coroutines.withContext
import java.time.LocalDate

/** Feeds the 4.0 insight engines with the musician's real history (events, sessions, pieces). */
@OptIn(ExperimentalCoroutinesApi::class)
class InsightRepository(
    private val activity: ActivityRepository,
    private val repertoire: RepertoireRepository,
    private val settings: SettingsRepository,
    private val time: TimeSource,
) {
    /** Daily / weekly goals; updates with every practised minute. */
    val goals: Flow<GoalStatus> = combine(activity.dailyActivity, settings.settings.map { it.dailyGoalMinutes to it.weeklyGoalDays }.distinctUntilChanged()) { a, g ->
        Goals.status(a, time.today(), g.first, g.second)
    }.flowOn(Dispatchers.Default)

    /** The assistant's observations; recomputed when pieces or activity change. */
    val coach: Flow<CoachReport> = combine(repertoire.pieces, activity.dailyActivity) { p, a -> p to a }
        .conflate()
        .mapLatest { (pieces, act) ->
            PracticeCoach.analyze(pieces, activity.allEvents(), activity.allSessions(), act, time.today(), time.zone())
        }
        .flowOn(Dispatchers.Default)

    /** The best place to start practising right now: the most recent piece still being built. */
    val quickStart: Flow<Pair<Piece, ReturnPoint>?> = combine(repertoire.pieces, activity.dailyActivity) { p, _ -> p }
        .conflate()
        .mapLatest { pieces -> pickQuickStart(pieces) }
        .flowOn(Dispatchers.Default)

    private suspend fun pickQuickStart(pieces: List<Piece>): Pair<Piece, ReturnPoint>? {
        val candidates = pieces.filter { !it.archived && it.totalBars > 0 && it.category != PieceCategory.LATER }
            .sortedWith(compareByDescending<Piece> { it.lastPracticedAt ?: Long.MIN_VALUE }.thenByDescending { it.updatedAt })
        var review: Pair<Piece, ReturnPoint>? = null
        for (p in candidates.take(6)) {
            val rp = ReturnPoints.of(p, activity.eventsForPiece(p.id)) ?: continue
            if (rp.kind != ReturnPoint.Kind.REVIEW) return p to rp
            if (review == null) review = p to rp
        }
        return review
    }

    suspend fun returnPoint(piece: Piece): ReturnPoint? = withContext(Dispatchers.Default) {
        ReturnPoints.of(piece, activity.eventsForPiece(piece.id))
    }

    /** Which bars / bridges of [piece] already held their level before today. */
    suspend fun consolidation(piece: Piece): Consolidation = withContext(Dispatchers.Default) {
        ChainPlanner.consolidation(piece.progress, activity.eventsForPiece(piece.id), time.today().toEpochDay())
    }

    suspend fun records(): List<PersonalRecord> = withContext(Dispatchers.Default) {
        Records.compute(activity.dailyActivitySnapshot(), activity.allSessions(), repertoire.getAllPieces(), activity.allEvents())
    }

    suspend fun summary(kind: PeriodKind, anchor: LocalDate): PeriodSummary = withContext(Dispatchers.Default) {
        PeriodSummaries.of(kind, anchor, activity.dailyActivitySnapshot(), activity.allSessions(), repertoire.getAllPieces(), activity.allEvents(), time.zone())
    }

    /** The first day with any record (for the period picker), or null. */
    suspend fun firstDay(): LocalDate? = withContext(Dispatchers.Default) {
        val e = activity.allEvents().minOfOrNull { it.epochDay }
        val s = activity.allSessions().minOfOrNull { it.epochDay }
        listOfNotNull(e, s).minOrNull()?.let { LocalDate.ofEpochDay(it) }
    }
}
