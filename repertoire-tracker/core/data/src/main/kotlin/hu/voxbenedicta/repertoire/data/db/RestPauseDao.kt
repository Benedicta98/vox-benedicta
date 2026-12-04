package hu.voxbenedicta.repertoire.data.db

import androidx.room.Dao
import androidx.room.Entity
import androidx.room.Index
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Upsert
import hu.voxbenedicta.repertoire.domain.restpause.RpBlockRecord
import hu.voxbenedicta.repertoire.domain.restpause.RpCycleRecord
import hu.voxbenedicta.repertoire.domain.restpause.RpCycleStatus
import hu.voxbenedicta.repertoire.domain.restpause.RpRecallRecord
import hu.voxbenedicta.repertoire.domain.restpause.RpSlot
import kotlinx.coroutines.flow.Flow

// ---- 5.1: Rest-Pause practice (database version 4) ---------------------------------------
// Net practice time also goes to practice_sessions / session_pieces (mode REST_PAUSE), so every
// existing statistic sees it; these tables keep what only Rest-Pause knows.

/** A saved block shape. [config] is an RpConfig as JSON. */
@Entity(tableName = "rp_templates")
data class RpTemplateEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val name: String,
    val config: String,
    val createdAt: Long,
)

/** A piece's own block shape (overrides the default template). */
@Entity(tableName = "rp_piece_configs")
data class RpPieceConfigEntity(
    @PrimaryKey val pieceId: Long,
    val config: String,
    /** The template it was taken from, if any (for display only). */
    val templateId: Long?,
    val updatedAt: Long,
)

/**
 * One cycle through the chosen pieces. [run] is the timer state (RpRun as JSON) so an
 * interrupted cycle can be resumed; [sitting] is the open practice session (JSON) while the
 * musician is at the instrument.
 */
@Entity(tableName = "rp_cycles", indices = [Index("epochDay"), Index("status")])
data class RpCycleEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val startedAt: Long,
    val updatedAt: Long,
    val endedAt: Long?,
    val epochDay: Long,
    val slot: String,
    val status: String,
    val run: String,
    val sitting: String?,
    val netPracticeSec: Long,
    val restSec: Long,
    val pieceRestSec: Long,
)

/** One piece's block within a cycle. Ratings are optional (1–5). */
@Entity(tableName = "rp_blocks", primaryKeys = ["cycleId", "blockIndex"], indices = [Index("epochDay"), Index("pieceId")])
data class RpBlockEntity(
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
    val concentration: Int?,
    val fatigue: Int?,
    val updatedAt: Long,
)

/** Next-day recall self-assessment for a piece practised on [practiceEpochDay]. */
@Entity(tableName = "rp_recall", primaryKeys = ["pieceId", "practiceEpochDay"])
data class RpRecallEntity(
    val pieceId: Long,
    val practiceEpochDay: Long,
    val score: Int,
    val ratedAt: Long,
)

@Dao
interface RestPauseDao {
    // Templates
    @Query("SELECT * FROM rp_templates ORDER BY createdAt ASC, id ASC")
    fun observeTemplates(): Flow<List<RpTemplateEntity>>

    @Query("SELECT * FROM rp_templates ORDER BY createdAt ASC, id ASC")
    suspend fun getTemplates(): List<RpTemplateEntity>

    @Insert
    suspend fun insertTemplate(t: RpTemplateEntity): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertTemplates(t: List<RpTemplateEntity>)

    @Query("DELETE FROM rp_templates WHERE id = :id")
    suspend fun deleteTemplate(id: Long)

    // Per-piece shapes
    @Query("SELECT * FROM rp_piece_configs")
    fun observePieceConfigs(): Flow<List<RpPieceConfigEntity>>

    @Query("SELECT * FROM rp_piece_configs")
    suspend fun getPieceConfigs(): List<RpPieceConfigEntity>

    @Query("SELECT * FROM rp_piece_configs WHERE pieceId = :pieceId")
    suspend fun getPieceConfig(pieceId: Long): RpPieceConfigEntity?

    @Upsert
    suspend fun upsertPieceConfig(c: RpPieceConfigEntity)

    @Upsert
    suspend fun upsertPieceConfigs(c: List<RpPieceConfigEntity>)

    @Query("DELETE FROM rp_piece_configs WHERE pieceId = :pieceId")
    suspend fun deletePieceConfig(pieceId: Long)

    // Cycles
    @Insert
    suspend fun insertCycle(c: RpCycleEntity): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertCycles(c: List<RpCycleEntity>)

    @Upsert
    suspend fun upsertCycle(c: RpCycleEntity)

    @Query("SELECT * FROM rp_cycles WHERE id = :id")
    suspend fun getCycle(id: Long): RpCycleEntity?

    @Query("SELECT * FROM rp_cycles WHERE status = 'OPEN' ORDER BY updatedAt DESC")
    suspend fun getOpenCycles(): List<RpCycleEntity>

    @Query("SELECT * FROM rp_cycles ORDER BY startedAt ASC")
    suspend fun getCycles(): List<RpCycleEntity>

    @Query("SELECT id, epochDay, slot, status, startedAt, pieceRestSec FROM rp_cycles ORDER BY startedAt ASC")
    fun observeCycleRows(): Flow<List<RpCycleRow>>

    @Query("SELECT COUNT(*) FROM rp_cycles WHERE epochDay = :day")
    suspend fun countCyclesOn(day: Long): Int

    // Blocks
    @Upsert
    suspend fun upsertBlocks(b: List<RpBlockEntity>)

    @Query("SELECT * FROM rp_blocks WHERE cycleId = :cycleId ORDER BY blockIndex")
    suspend fun getBlocks(cycleId: Long): List<RpBlockEntity>

    @Query("SELECT * FROM rp_blocks ORDER BY cycleId, blockIndex")
    suspend fun getAllBlocks(): List<RpBlockEntity>

    @Query("SELECT * FROM rp_blocks ORDER BY cycleId, blockIndex")
    fun observeBlocks(): Flow<List<RpBlockEntity>>

    @Query("SELECT netPracticeSec, completed FROM rp_blocks")
    suspend fun xpRows(): List<RpXpRow>

    @Query("SELECT netPracticeSec, completed FROM rp_blocks")
    fun observeXpRows(): Flow<List<RpXpRow>>

    // Recall
    @Upsert
    suspend fun upsertRecall(r: RpRecallEntity)

    @Upsert
    suspend fun upsertRecalls(r: List<RpRecallEntity>)

    @Query("SELECT * FROM rp_recall ORDER BY practiceEpochDay")
    fun observeRecalls(): Flow<List<RpRecallEntity>>

    @Query("SELECT * FROM rp_recall ORDER BY practiceEpochDay")
    suspend fun getRecalls(): List<RpRecallEntity>

    @Query("SELECT id FROM pieces")
    suspend fun pieceIds(): List<Long>

    // Restore
    @Query("DELETE FROM rp_recall")
    suspend fun deleteAllRecalls()

    @Query("DELETE FROM rp_blocks")
    suspend fun deleteAllBlocks()

    @Query("DELETE FROM rp_cycles")
    suspend fun deleteAllCycles()

    @Query("DELETE FROM rp_piece_configs")
    suspend fun deleteAllPieceConfigs()

    @Query("DELETE FROM rp_templates")
    suspend fun deleteAllTemplates()
}

data class RpCycleRow(val id: Long, val epochDay: Long, val slot: String, val status: String, val startedAt: Long, val pieceRestSec: Long)

data class RpXpRow(val netPracticeSec: Long, val completed: Boolean)

fun RpBlockEntity.toRecord() = RpBlockRecord(
    cycleId, blockIndex, pieceId, epochDay, signature, plannedPracticeSec, netPracticeSec, restSec,
    segmentsDone, segmentsTotal, completed, concentration, fatigue,
)

fun RpCycleRow.toRecord() = RpCycleRecord(id, epochDay, RpSlot.parse(slot), RpCycleStatus.parse(status), startedAt, pieceRestSec)

fun RpRecallEntity.toRecord() = RpRecallRecord(pieceId, practiceEpochDay, score)
