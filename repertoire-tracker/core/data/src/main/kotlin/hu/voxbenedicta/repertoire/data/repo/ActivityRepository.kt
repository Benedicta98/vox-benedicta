package hu.voxbenedicta.repertoire.data.repo

import androidx.room.withTransaction
import hu.voxbenedicta.repertoire.data.db.AppDatabase
import hu.voxbenedicta.repertoire.data.db.PracticeSessionEntity
import hu.voxbenedicta.repertoire.data.db.SessionPieceEntity
import hu.voxbenedicta.repertoire.data.db.toDomain
import hu.voxbenedicta.repertoire.data.util.TimeSource
import hu.voxbenedicta.repertoire.domain.model.PracticeSession
import hu.voxbenedicta.repertoire.domain.model.ProgressEvent
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.stats.DailyActivity
import hu.voxbenedicta.repertoire.domain.stats.DailyCrossings
import hu.voxbenedicta.repertoire.domain.stats.StatsCalculator
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import java.time.LocalDate

/** Read side for statistics plus the practice-session log. */
class ActivityRepository(
    private val db: AppDatabase,
    private val time: TimeSource,
) {
    private val eventDao = db.eventDao()
    private val sessionDao = db.sessionDao()

    /** Per piece and day: first-time achievements and logged practice time. */
    val dailyActivity: Flow<List<DailyActivity>> = combine(
        eventDao.observeDailyProgress(),
        sessionDao.observeDailyPractice(),
    ) { progress, practice ->
        StatsCalculator.mergeDaily(
            progress.map {
                DailyActivity(
                    epochDay = it.epochDay, pieceId = it.pieceId, newStarted = it.newStarted,
                    newLearned = it.newLearned, newStable = it.newStable, newPerformance = it.newPerformance,
                    newStableTransitions = it.newStableTransitions,
                )
            },
            practice.map { DailyActivity(it.epochDay, it.pieceId, practiceSeconds = it.seconds) },
        )
    }.flowOn(Dispatchers.Default)

    val dailyCrossings: Flow<List<DailyCrossings>> = eventDao.observeDailyCrossings()
        .map { rows -> rows.map { DailyCrossings(it.epochDay, it.learned, it.stable, it.performance) } }

    fun recentSessions(limit: Int = 30): Flow<List<PracticeSession>> =
        sessionDao.observeRecent(limit).map { list -> list.map { it.toDomain() } }

    suspend fun allSessions(): List<PracticeSession> = sessionDao.getAllFinished().map { it.toDomain() }

    suspend fun allEvents(): List<ProgressEvent> = eventDao.getAll().map { it.toDomain() }

    suspend fun eventsForPiece(pieceId: Long): List<ProgressEvent> = eventDao.getForPiece(pieceId).map { it.toDomain() }

    /** The current per-day activity, read once. */
    suspend fun dailyActivitySnapshot(): List<DailyActivity> = dailyActivity.first()

    suspend fun eventsForSession(sessionId: Long): List<ProgressEvent> =
        eventDao.getForSession(sessionId).map { it.toDomain() }

    /** Logs practice time after the fact ("I practised 40 minutes on Bach yesterday"). */
    suspend fun logManualPractice(pieceId: Long, minutes: Int, day: LocalDate, note: String = ""): Long {
        val seconds = minutes.coerceIn(1, 24 * 60) * 60L
        val zone = time.zone()
        val start = day.atTime(12, 0).atZone(zone).toInstant().toEpochMilli()
        return db.withTransaction {
            val id = sessionDao.insert(
                PracticeSessionEntity(
                    startedAt = start, endedAt = start + seconds * 1000, epochDay = day.toEpochDay(),
                    mode = SessionMode.MANUAL.name, totalSeconds = seconds, note = note, active = false,
                ),
            )
            sessionDao.upsertPieces(listOf(SessionPieceEntity(id, pieceId, seconds)))
            id
        }
    }

    suspend fun deleteSession(sessionId: Long) = sessionDao.delete(sessionId)
}
