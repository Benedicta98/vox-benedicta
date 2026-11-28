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
    /** Added in schema 2. */
    @ColumnInfo(defaultValue = "0") val favorite: Boolean = false,
    /** Added in schema 2: musical era name, or empty. */
    @ColumnInfo(defaultValue = "") val era: String = "",
    /** Added in schema 3: where the score lives (e.g. the IMSLP work page). */
    val sourceUrl: String? = null,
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
    /** Added in schema 2: how the session was started (SessionOrigin). */
    @ColumnInfo(defaultValue = "SELF") val origin: String = "SELF",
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

/** Schema 2: the personal journal of a piece. */
@Entity(
    tableName = "piece_journals",
    foreignKeys = [
        ForeignKey(entity = PieceEntity::class, parentColumns = ["id"], childColumns = ["pieceId"], onDelete = ForeignKey.CASCADE),
    ],
)
data class PieceJournalEntity(
    @PrimaryKey val pieceId: Long,
    val why: String,
    val love: String,
    val experience: String,
    val updatedAt: Long,
)

/** Schema 2: optional reflections after practice. */
@Entity(
    tableName = "reflections",
    foreignKeys = [
        ForeignKey(entity = PieceEntity::class, parentColumns = ["id"], childColumns = ["pieceId"], onDelete = ForeignKey.SET_NULL),
        ForeignKey(entity = PracticeSessionEntity::class, parentColumns = ["id"], childColumns = ["sessionId"], onDelete = ForeignKey.SET_NULL),
    ],
    indices = [Index("pieceId"), Index("sessionId"), Index("epochDay")],
)
data class ReflectionEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val sessionId: Long?,
    val pieceId: Long?,
    val timestamp: Long,
    val epochDay: Long,
    val tags: String,
    val discovered: String,
    val feeling: String,
    val memorable: Boolean,
)

/** Schema 2: lessons, ensemble playing, performances, audience moments. */
@Entity(
    tableName = "experiences",
    foreignKeys = [
        ForeignKey(entity = PieceEntity::class, parentColumns = ["id"], childColumns = ["pieceId"], onDelete = ForeignKey.SET_NULL),
    ],
    indices = [Index("pieceId"), Index("epochDay")],
)
data class ExperienceEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val kind: String,
    val epochDay: Long,
    val title: String,
    val people: String,
    val note: String,
    val pieceId: Long?,
    val createdAt: Long,
)

/** Schema 2: accepted / set-aside suggestions (the recommender's only learning signal). */
@Entity(tableName = "rec_feedback", indices = [Index("timestamp")])
data class RecFeedbackEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val type: String,
    val pieceId: Long?,
    val action: String,
    val timestamp: Long,
)

/** Schema 3: what the musician did in Music Discovery (the taste learns from it; resettable). */
@Entity(tableName = "discovery_feedback", indices = [Index("timestamp"), Index("workKey")])
data class DiscoveryFeedbackEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    /** IMSLP page title of the work. */
    val workKey: String,
    val composer: String,
    /** Era name or empty. */
    val era: String,
    /** Genre names, comma separated. */
    val genres: String,
    val instrumentation: String,
    /** Popularity name or empty. */
    val popularity: String,
    val action: String,
    val timestamp: Long,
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
