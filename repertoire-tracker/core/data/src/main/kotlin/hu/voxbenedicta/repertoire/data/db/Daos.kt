package hu.voxbenedicta.repertoire.data.db

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Transaction
import androidx.room.Update
import kotlinx.coroutines.flow.Flow

@Dao
interface PieceDao {
    @Query("SELECT * FROM pieces ORDER BY sortOrder ASC, id ASC")
    fun observeAll(): Flow<List<PieceEntity>>

    @Query("SELECT * FROM pieces WHERE id = :id")
    fun observeById(id: Long): Flow<PieceEntity?>

    @Query("SELECT * FROM pieces ORDER BY sortOrder ASC, id ASC")
    suspend fun getAll(): List<PieceEntity>

    @Query("SELECT * FROM pieces WHERE id = :id")
    suspend fun getById(id: Long): PieceEntity?

    @Insert
    suspend fun insert(entity: PieceEntity): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAll(entities: List<PieceEntity>)

    @Update
    suspend fun update(entity: PieceEntity)

    @Query(
        """UPDATE pieces SET bars = :bars, barMax = :barMax, transitions = :transitions,
           transitionMax = :transitionMax, lastPracticedAt = :lastPracticedAt,
           completedAt = :completedAt, updatedAt = :updatedAt WHERE id = :id""",
    )
    suspend fun updateProgress(
        id: Long,
        bars: String,
        barMax: String,
        transitions: String,
        transitionMax: String,
        lastPracticedAt: Long?,
        completedAt: Long?,
        updatedAt: Long,
    )

    @Query("UPDATE pieces SET archived = :archived, updatedAt = :now WHERE id = :id")
    suspend fun setArchived(id: Long, archived: Boolean, now: Long)

    @Query("UPDATE pieces SET category = :category, updatedAt = :now WHERE id = :id")
    suspend fun setCategory(id: Long, category: String, now: Long)

    @Query("UPDATE pieces SET lastPracticedAt = :time WHERE id = :id")
    suspend fun touch(id: Long, time: Long)

    @Query("DELETE FROM pieces WHERE id = :id")
    suspend fun delete(id: Long)

    @Query("DELETE FROM pieces")
    suspend fun deleteAll()

    @Query("SELECT COALESCE(MAX(sortOrder), 0) FROM pieces")
    suspend fun maxSortOrder(): Int

    @Query("SELECT COUNT(*) FROM pieces")
    suspend fun count(): Int
}

@Dao
interface ProgressEventDao {
    @Insert
    suspend fun insertAll(events: List<ProgressEventEntity>)

    @Query("DELETE FROM progress_events WHERE batchId = :batchId")
    suspend fun deleteBatch(batchId: String)

    @Query("DELETE FROM progress_events")
    suspend fun deleteAll()

    @Query("SELECT * FROM progress_events ORDER BY timestamp ASC, id ASC")
    suspend fun getAll(): List<ProgressEventEntity>

    @Query("SELECT * FROM progress_events WHERE sessionId = :sessionId")
    suspend fun getForSession(sessionId: Long): List<ProgressEventEntity>

    @Query("SELECT * FROM progress_events WHERE pieceId = :pieceId ORDER BY timestamp ASC, id ASC")
    suspend fun getForPiece(pieceId: Long): List<ProgressEventEntity>

    @Query("SELECT COUNT(*) FROM progress_events")
    suspend fun count(): Int

    @Query(
        """SELECT epochDay, pieceId,
           SUM(CASE WHEN target = 0 AND prevMax < 1 AND newMax >= 1 THEN 1 ELSE 0 END) AS newStarted,
           SUM(CASE WHEN target = 0 AND prevMax < 2 AND newMax >= 2 THEN 1 ELSE 0 END) AS newLearned,
           SUM(CASE WHEN target = 0 AND prevMax < 3 AND newMax >= 3 THEN 1 ELSE 0 END) AS newStable,
           SUM(CASE WHEN target = 0 AND prevMax < 4 AND newMax >= 4 THEN 1 ELSE 0 END) AS newPerformance,
           SUM(CASE WHEN target = 1 AND prevMax < 2 AND newMax >= 2 THEN 1 ELSE 0 END) AS newStableTransitions
           FROM progress_events GROUP BY epochDay, pieceId ORDER BY epochDay""",
    )
    fun observeDailyProgress(): Flow<List<DailyProgressRow>>

    @Query(
        """SELECT epochDay,
           SUM(CASE WHEN target = 0 AND fromLevel < 2 AND toLevel >= 2 THEN 1
                    WHEN target = 0 AND fromLevel >= 2 AND toLevel < 2 THEN -1 ELSE 0 END) AS learned,
           SUM(CASE WHEN target = 0 AND fromLevel < 3 AND toLevel >= 3 THEN 1
                    WHEN target = 0 AND fromLevel >= 3 AND toLevel < 3 THEN -1 ELSE 0 END) AS stable,
           SUM(CASE WHEN target = 0 AND fromLevel < 4 AND toLevel >= 4 THEN 1
                    WHEN target = 0 AND fromLevel >= 4 AND toLevel < 4 THEN -1 ELSE 0 END) AS performance
           FROM progress_events GROUP BY epochDay ORDER BY epochDay""",
    )
    fun observeDailyCrossings(): Flow<List<DailyCrossingRow>>
}

@Dao
interface SessionDao {
    @Insert
    suspend fun insert(session: PracticeSessionEntity): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAll(sessions: List<PracticeSessionEntity>)

    @Update
    suspend fun update(session: PracticeSessionEntity)

    @Query("SELECT * FROM practice_sessions WHERE id = :id")
    suspend fun getById(id: Long): PracticeSessionEntity?

    @Query("SELECT * FROM practice_sessions WHERE active = 1 ORDER BY startedAt DESC LIMIT 1")
    suspend fun getActive(): PracticeSessionEntity?

    @Query("DELETE FROM practice_sessions WHERE id = :id")
    suspend fun delete(id: Long)

    @Query("DELETE FROM practice_sessions")
    suspend fun deleteAll()

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertPieces(pieces: List<SessionPieceEntity>)

    @Query("DELETE FROM session_pieces WHERE sessionId = :sessionId")
    suspend fun deletePieces(sessionId: Long)

    @Query("SELECT * FROM session_pieces WHERE sessionId = :sessionId")
    suspend fun getPieces(sessionId: Long): List<SessionPieceEntity>

    @Transaction
    @Query("SELECT * FROM practice_sessions WHERE active = 0 ORDER BY startedAt DESC LIMIT :limit")
    fun observeRecent(limit: Int): Flow<List<SessionWithPieces>>

    @Transaction
    @Query("SELECT * FROM practice_sessions WHERE active = 0 ORDER BY startedAt ASC")
    suspend fun getAllFinished(): List<SessionWithPieces>

    @Query(
        """SELECT s.epochDay AS epochDay, sp.pieceId AS pieceId, SUM(sp.seconds) AS seconds
           FROM session_pieces sp JOIN practice_sessions s ON s.id = sp.sessionId
           GROUP BY s.epochDay, sp.pieceId ORDER BY s.epochDay""",
    )
    fun observeDailyPractice(): Flow<List<DailyPracticeRow>>
}

@Dao
interface AchievementDao {
    @Query("SELECT * FROM achievements ORDER BY unlockedAt ASC")
    fun observeAll(): Flow<List<AchievementEntity>>

    @Query("SELECT * FROM achievements")
    suspend fun getAll(): List<AchievementEntity>

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insertAll(items: List<AchievementEntity>)

    @Query("DELETE FROM achievements WHERE batchId = :batchId")
    suspend fun deleteBatch(batchId: String)

    @Query("DELETE FROM achievements WHERE pieceId = :pieceId")
    suspend fun deleteForPiece(pieceId: Long)

    @Query("DELETE FROM achievements")
    suspend fun deleteAll()
}
