package hu.voxbenedicta.repertoire.data.db

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import androidx.room.Upsert
import kotlinx.coroutines.flow.Flow

data class KindCount(val kind: String, val n: Int)

data class PieceCount(val pieceId: Long, val n: Int)

/** Schema 2: journal, reflections, experiences, suggestion feedback and achievement facts. */
@Dao
interface EngageDao {
    // ---- Piece journals ----
    @Query("SELECT * FROM piece_journals WHERE pieceId = :pieceId")
    fun observeJournal(pieceId: Long): Flow<PieceJournalEntity?>

    @Query("SELECT * FROM piece_journals")
    suspend fun getJournals(): List<PieceJournalEntity>

    @Upsert
    suspend fun upsertJournal(entity: PieceJournalEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertJournals(entities: List<PieceJournalEntity>)

    @Query("DELETE FROM piece_journals WHERE pieceId = :pieceId")
    suspend fun deleteJournal(pieceId: Long)

    @Query("DELETE FROM piece_journals")
    suspend fun deleteAllJournals()

    // ---- Reflections ----
    @Insert
    suspend fun insertReflection(entity: ReflectionEntity): Long

    @Insert
    suspend fun insertReflections(entities: List<ReflectionEntity>)

    @Update
    suspend fun updateReflection(entity: ReflectionEntity)

    @Query("SELECT * FROM reflections ORDER BY timestamp DESC")
    fun observeReflections(): Flow<List<ReflectionEntity>>

    @Query("SELECT * FROM reflections ORDER BY timestamp ASC")
    suspend fun getReflections(): List<ReflectionEntity>

    @Query("SELECT * FROM reflections WHERE sessionId = :sessionId ORDER BY id DESC LIMIT 1")
    suspend fun reflectionForSession(sessionId: Long): ReflectionEntity?

    @Query("DELETE FROM reflections WHERE id = :id")
    suspend fun deleteReflection(id: Long)

    @Query("DELETE FROM reflections")
    suspend fun deleteAllReflections()

    // ---- Experiences ----
    @Insert
    suspend fun insertExperience(entity: ExperienceEntity): Long

    @Insert
    suspend fun insertExperiences(entities: List<ExperienceEntity>)

    @Update
    suspend fun updateExperience(entity: ExperienceEntity)

    @Query("SELECT * FROM experiences ORDER BY epochDay DESC, id DESC")
    fun observeExperiences(): Flow<List<ExperienceEntity>>

    @Query("SELECT * FROM experiences ORDER BY epochDay ASC, id ASC")
    suspend fun getExperiences(): List<ExperienceEntity>

    @Query("SELECT kind, COUNT(*) AS n FROM experiences GROUP BY kind")
    suspend fun experienceCounts(): List<KindCount>

    @Query("DELETE FROM experiences WHERE id = :id")
    suspend fun deleteExperience(id: Long)

    @Query("DELETE FROM experiences")
    suspend fun deleteAllExperiences()

    // ---- Suggestion feedback ----
    @Insert
    suspend fun insertFeedback(entity: RecFeedbackEntity): Long

    @Insert
    suspend fun insertFeedbacks(entities: List<RecFeedbackEntity>)

    @Query("SELECT * FROM rec_feedback ORDER BY timestamp ASC")
    fun observeFeedback(): Flow<List<RecFeedbackEntity>>

    @Query("SELECT * FROM rec_feedback ORDER BY timestamp ASC")
    suspend fun getFeedback(): List<RecFeedbackEntity>

    @Query("DELETE FROM rec_feedback")
    suspend fun deleteAllFeedback()

    // ---- Facts for the achievement rules (documented musical activity only) ----
    @Query(
        """SELECT COUNT(*) FROM practice_sessions s WHERE s.active = 0 AND s.origin IN ('DISCOVERY', 'SURPRISE')
           AND EXISTS (SELECT 1 FROM progress_events e WHERE e.sessionId = s.id AND e.newMax > e.prevMax)""",
    )
    suspend fun discoverySessions(): Int

    @Query(
        """SELECT COUNT(*) FROM practice_sessions s WHERE s.active = 0 AND s.totalSeconds >= :seconds
           AND EXISTS (SELECT 1 FROM progress_events e WHERE e.sessionId = s.id AND e.newMax > e.prevMax)""",
    )
    suspend fun deepFocusSessions(seconds: Long): Int

    @Query(
        """SELECT COUNT(*) FROM session_pieces sp JOIN practice_sessions s ON s.id = sp.sessionId
           WHERE s.active = 0 AND sp.seconds >= :seconds""",
    )
    suspend fun immersionSessions(seconds: Long): Int

    @Query(
        """SELECT COUNT(*) FROM session_pieces sp
           JOIN practice_sessions s ON s.id = sp.sessionId
           JOIN pieces p ON p.id = sp.pieceId
           WHERE s.active = 0 AND sp.seconds >= :seconds AND p.completedAt IS NOT NULL AND p.completedAt < s.startedAt""",
    )
    suspend fun freePlaySessions(seconds: Long): Int

    @Query("SELECT COUNT(DISTINCT pieceId) FROM progress_events WHERE timestamp >= :since AND newMax > prevMax")
    suspend fun piecesWithProgressSince(since: Long): Int

    @Query("SELECT MAX(timestamp) FROM progress_events WHERE pieceId = :pieceId AND timestamp < :before")
    suspend fun lastEventForPiece(pieceId: Long, before: Long): Long?

    @Query("SELECT MAX(timestamp) FROM progress_events WHERE timestamp < :before")
    suspend fun lastEvent(before: Long): Long?

    @Query(
        """SELECT MAX(s.endedAt) FROM practice_sessions s JOIN session_pieces sp ON sp.sessionId = s.id
           WHERE sp.pieceId = :pieceId AND s.active = 0 AND s.startedAt < :before AND s.id != :excludeSession""",
    )
    suspend fun lastSessionForPiece(pieceId: Long, before: Long, excludeSession: Long): Long?

    @Query("SELECT MAX(endedAt) FROM practice_sessions WHERE active = 0 AND startedAt < :before AND id != :excludeSession")
    suspend fun lastSession(before: Long, excludeSession: Long): Long?

    @Query(
        """SELECT sp.pieceId AS pieceId, COUNT(*) AS n FROM session_pieces sp
           JOIN practice_sessions s ON s.id = sp.sessionId WHERE s.active = 0 GROUP BY sp.pieceId""",
    )
    fun observeSessionCounts(): Flow<List<PieceCount>>

    @Query("UPDATE practice_sessions SET origin = :origin WHERE id = :sessionId")
    suspend fun setSessionOrigin(sessionId: Long, origin: String)

    /** Pieces with a documented performance (one of the ways to a Mythic card). */
    @Query("SELECT DISTINCT pieceId FROM experiences WHERE kind = 'PERFORMANCE' AND pieceId IS NOT NULL")
    suspend fun performedPieceIds(): List<Long>

    @Query("SELECT DISTINCT pieceId FROM experiences WHERE kind = 'PERFORMANCE' AND pieceId IS NOT NULL")
    fun observePerformedPieceIds(): Flow<List<Long>>

    @Query("UPDATE pieces SET favorite = :favorite, updatedAt = :now WHERE id = :id")
    suspend fun setFavorite(id: Long, favorite: Boolean, now: Long)
}
