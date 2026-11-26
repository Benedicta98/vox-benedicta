package hu.voxbenedicta.repertoire.data.db

import androidx.room.ColumnInfo
import androidx.room.Embedded
import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey
import androidx.room.Relation

@Entity(tableName = "pieces", indices = [Index("archived"), Index("category")])
data class PieceEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val composer: String,
    val title: String,
    val movement: String,
    val totalBars: Int,
    val targetTempo: Int?,
    val difficulty: Int?,
    val coverPath: String?,
    val notes: String,
    val category: String,
    val startEpochDay: Long,
    val archived: Boolean,
    val createdAt: Long,
    val updatedAt: Long,
    val lastPracticedAt: Long?,
    val completedAt: Long?,
    val sortOrder: Int,
    /** One digit per bar: current state level. */
    val bars: String,
    /** One digit per bar: best state ever reached (XP source). */
    val barMax: String,
    val transitions: String,
    val transitionMax: String,
)

@Entity(
    tableName = "progress_events",
    foreignKeys = [
        ForeignKey(entity = PieceEntity::class, parentColumns = ["id"], childColumns = ["pieceId"], onDelete = ForeignKey.CASCADE),
    ],
    indices = [Index("pieceId"), Index("epochDay"), Index("batchId"), Index("sessionId")],
)
data class ProgressEventEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val pieceId: Long,
    val batchId: String,
    val timestamp: Long,
    val epochDay: Long,
    val target: Int,
    @ColumnInfo(name = "idx") val index: Int,
    val fromLevel: Int,
    val toLevel: Int,
    val prevMax: Int,
    val newMax: Int,
    val sessionId: Long?,
)

@Entity(tableName = "practice_sessions", indices = [Index("epochDay"), Index("active")])
data class PracticeSessionEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val startedAt: Long,
    val endedAt: Long?,
    val epochDay: Long,
    val mode: String,
    val totalSeconds: Long,
    val note: String,
    val active: Boolean,
)

@Entity(
    tableName = "session_pieces",
    primaryKeys = ["sessionId", "pieceId"],
    foreignKeys = [
        ForeignKey(entity = PracticeSessionEntity::class, parentColumns = ["id"], childColumns = ["sessionId"], onDelete = ForeignKey.CASCADE),
        ForeignKey(entity = PieceEntity::class, parentColumns = ["id"], childColumns = ["pieceId"], onDelete = ForeignKey.CASCADE),
    ],
    indices = [Index("pieceId")],
)
data class SessionPieceEntity(
    val sessionId: Long,
    val pieceId: Long,
    val seconds: Long,
)

@Entity(tableName = "achievements", indices = [Index("batchId"), Index("pieceId")])
data class AchievementEntity(
    @PrimaryKey val key: String,
    val unlockedAt: Long,
    val batchId: String?,
    val pieceId: Long?,
)

data class SessionWithPieces(
    @Embedded val session: PracticeSessionEntity,
    @Relation(parentColumn = "id", entityColumn = "sessionId")
    val pieces: List<SessionPieceEntity>,
)

/** Aggregated first-time achievements per piece and day (computed in SQL). */
data class DailyProgressRow(
    val epochDay: Long,
    val pieceId: Long,
    val newStarted: Int,
    val newLearned: Int,
    val newStable: Int,
    val newPerformance: Int,
    val newStableTransitions: Int,
)

data class DailyPracticeRow(
    val epochDay: Long,
    val pieceId: Long,
    val seconds: Long,
)

/** Net change of "at least learned/stable/performance-ready" bars per day. */
data class DailyCrossingRow(
    val epochDay: Long,
    val learned: Int,
    val stable: Int,
    val performance: Int,
)
