package hu.voxbenedicta.repertoire.data.db

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

/** Schema 3: Music Discovery feedback (what the taste profile learns from). */
@Dao
interface DiscoveryDao {
    @Insert
    suspend fun insert(entity: DiscoveryFeedbackEntity): Long

    @Insert
    suspend fun insertAll(entities: List<DiscoveryFeedbackEntity>)

    @Query("SELECT * FROM discovery_feedback ORDER BY timestamp, id")
    fun observeAll(): Flow<List<DiscoveryFeedbackEntity>>

    @Query("SELECT * FROM discovery_feedback ORDER BY timestamp, id")
    suspend fun getAll(): List<DiscoveryFeedbackEntity>

    @Query("SELECT COUNT(*) FROM discovery_feedback")
    suspend fun count(): Int

    @Query("DELETE FROM discovery_feedback")
    suspend fun deleteAll()

    /** Keeps the newest [keep] rows (the learning only needs the recent past). */
    @Query("DELETE FROM discovery_feedback WHERE id NOT IN (SELECT id FROM discovery_feedback ORDER BY timestamp DESC, id DESC LIMIT :keep)")
    suspend fun trim(keep: Int)
}
