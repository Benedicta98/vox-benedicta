package hu.voxbenedicta.lifequest.data.db

import androidx.room.Dao
import androidx.room.Database
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.Update
import androidx.room.Upsert
import android.content.Context
import kotlinx.coroutines.flow.Flow

@Dao
interface BranchDao {
    @Query("SELECT * FROM branches ORDER BY sortOrder, id") fun observe(): Flow<List<BranchEntity>>
    @Query("SELECT * FROM branches ORDER BY sortOrder, id") suspend fun all(): List<BranchEntity>
    @Query("SELECT * FROM branches WHERE id = :id") suspend fun get(id: Long): BranchEntity?
    @Insert suspend fun insert(e: BranchEntity): Long
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun insertAll(e: List<BranchEntity>)
    @Update suspend fun update(e: BranchEntity)
    @Query("DELETE FROM branches WHERE id = :id") suspend fun delete(id: Long)
    @Query("DELETE FROM branches") suspend fun deleteAll()
    @Query("SELECT COALESCE(MAX(sortOrder), 0) FROM branches") suspend fun maxSort(): Int
    @Query("SELECT COUNT(*) FROM branches") suspend fun count(): Int
    @Query("UPDATE branches SET sortOrder = :order WHERE id = :id") suspend fun setOrder(id: Long, order: Int)

    @Query("SELECT * FROM subskills ORDER BY branchId, sortOrder, id") fun observeSub(): Flow<List<SubSkillEntity>>
    @Query("SELECT * FROM subskills") suspend fun allSub(): List<SubSkillEntity>
    @Insert suspend fun insertSub(e: SubSkillEntity): Long
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun insertAllSub(e: List<SubSkillEntity>)
    @Update suspend fun updateSub(e: SubSkillEntity)
    @Query("DELETE FROM subskills WHERE id = :id") suspend fun deleteSub(id: Long)
}

@Dao
interface QuestDao {
    @Query("SELECT * FROM quests ORDER BY sortOrder, id") fun observe(): Flow<List<QuestEntity>>
    @Query("SELECT * FROM quests ORDER BY sortOrder, id") suspend fun all(): List<QuestEntity>
    @Query("SELECT * FROM quests WHERE id = :id") suspend fun get(id: Long): QuestEntity?
    @Insert suspend fun insert(e: QuestEntity): Long
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun insertAll(e: List<QuestEntity>)
    @Update suspend fun update(e: QuestEntity)
    @Query("DELETE FROM quests WHERE id = :id") suspend fun delete(id: Long)
    @Query("DELETE FROM quests WHERE projectId = :projectId") suspend fun deleteForProject(projectId: Long)
    @Query("DELETE FROM quests") suspend fun deleteAll()
    @Query("SELECT COALESCE(MAX(sortOrder), 0) FROM quests") suspend fun maxSort(): Int
    @Query("UPDATE quests SET branchId = NULL, subskillId = NULL WHERE branchId = :branchId") suspend fun detachBranch(branchId: Long)
    @Query("UPDATE quests SET subskillId = NULL WHERE subskillId = :subId") suspend fun detachSub(subId: Long)
    @Query("UPDATE quests SET anchorQuestId = NULL WHERE anchorQuestId = :questId") suspend fun detachAnchor(questId: Long)
}

@Dao
interface ProjectDao {
    @Query("SELECT * FROM projects ORDER BY sortOrder, id") fun observe(): Flow<List<ProjectEntity>>
    @Query("SELECT * FROM projects") suspend fun all(): List<ProjectEntity>
    @Query("SELECT * FROM projects WHERE id = :id") suspend fun get(id: Long): ProjectEntity?
    @Insert suspend fun insert(e: ProjectEntity): Long
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun insertAll(e: List<ProjectEntity>)
    @Update suspend fun update(e: ProjectEntity)
    @Query("DELETE FROM projects WHERE id = :id") suspend fun delete(id: Long)
    @Query("DELETE FROM projects") suspend fun deleteAll()
    @Query("SELECT COALESCE(MAX(sortOrder), 0) FROM projects") suspend fun maxSort(): Int

    @Query("SELECT * FROM project_milestones ORDER BY projectId, sortOrder, id") fun observeMilestones(): Flow<List<MilestoneEntity>>
    @Query("SELECT * FROM project_milestones") suspend fun allMilestones(): List<MilestoneEntity>
    @Query("SELECT * FROM project_milestones WHERE id = :id") suspend fun milestone(id: Long): MilestoneEntity?
    @Insert suspend fun insertMilestone(e: MilestoneEntity): Long
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun insertAllMilestones(e: List<MilestoneEntity>)
    @Update suspend fun updateMilestone(e: MilestoneEntity)
    @Query("DELETE FROM project_milestones WHERE id = :id") suspend fun deleteMilestone(id: Long)
}

@Dao
interface LogDao {
    @Query("SELECT * FROM activity_logs ORDER BY timestamp, id") fun observe(): Flow<List<LogEntity>>
    @Query("SELECT * FROM activity_logs ORDER BY timestamp, id") suspend fun all(): List<LogEntity>
    @Query("SELECT * FROM activity_logs WHERE id = :id") suspend fun get(id: Long): LogEntity?
    @Query("SELECT * FROM activity_logs WHERE externalId = :externalId") suspend fun byExternal(externalId: String): LogEntity?
    @Query("SELECT externalId FROM activity_logs WHERE externalId IS NOT NULL") suspend fun externalIds(): List<String>
    @Insert suspend fun insert(e: LogEntity): Long
    @Insert(onConflict = OnConflictStrategy.ABORT) suspend fun insertAll(e: List<LogEntity>)
    @Query("DELETE FROM activity_logs WHERE id = :id") suspend fun delete(id: Long)
    @Query("DELETE FROM activity_logs") suspend fun deleteAll()
    @Query("SELECT MAX(epochDay) FROM activity_logs WHERE questId = :questId") suspend fun lastDayForQuest(questId: Long): Long?
    @Query("SELECT MAX(epochDay) FROM activity_logs WHERE projectId = :projectId") suspend fun lastDayForProject(projectId: Long): Long?
    @Query("SELECT MAX(epochDay) FROM activity_logs WHERE branchId = :branchId") suspend fun lastDayForBranch(branchId: Long): Long?
    @Query("UPDATE activity_logs SET branchId = NULL, subskillId = NULL WHERE branchId = :branchId") suspend fun detachBranch(branchId: Long)
    @Query("UPDATE activity_logs SET subskillId = NULL WHERE subskillId = :subId") suspend fun detachSub(subId: Long)
    @Query("UPDATE activity_logs SET questId = NULL WHERE questId = :questId") suspend fun detachQuest(questId: Long)
    @Query("UPDATE activity_logs SET projectId = NULL WHERE projectId = :projectId") suspend fun detachProject(projectId: Long)
    @Query("SELECT COUNT(*) FROM activity_logs") suspend fun count(): Int
}

@Dao
interface MetaDao {
    @Query("SELECT * FROM unlocked_achievements ORDER BY unlockedAt") fun observeUnlocked(): Flow<List<UnlockedEntity>>
    @Query("SELECT * FROM unlocked_achievements") suspend fun unlocked(): List<UnlockedEntity>
    @Insert(onConflict = OnConflictStrategy.IGNORE) suspend fun insertUnlocked(e: List<UnlockedEntity>)
    @Query("DELETE FROM unlocked_achievements WHERE sourceLogId = :logId") suspend fun deleteUnlockedForLog(logId: Long)
    @Query("DELETE FROM unlocked_achievements WHERE `key` = :key") suspend fun deleteUnlocked(key: String)
    @Query("DELETE FROM unlocked_achievements") suspend fun deleteAllUnlocked()

    @Query("SELECT * FROM custom_achievements ORDER BY id") fun observeCustom(): Flow<List<CustomAchievementEntity>>
    @Query("SELECT * FROM custom_achievements") suspend fun custom(): List<CustomAchievementEntity>
    @Insert suspend fun insertCustom(e: CustomAchievementEntity): Long
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun insertAllCustom(e: List<CustomAchievementEntity>)
    @Update suspend fun updateCustom(e: CustomAchievementEntity)
    @Query("DELETE FROM custom_achievements WHERE id = :id") suspend fun deleteCustom(id: Long)
    @Query("DELETE FROM custom_achievements") suspend fun deleteAllCustom()

    @Query("SELECT * FROM profile WHERE id = 1") fun observeProfile(): Flow<ProfileEntity?>
    @Query("SELECT * FROM profile WHERE id = 1") suspend fun profile(): ProfileEntity?
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun upsertProfile(e: ProfileEntity)

    @Query("SELECT * FROM day_states ORDER BY epochDay") fun observeDayStates(): Flow<List<DayStateEntity>>
    @Query("SELECT * FROM day_states") suspend fun dayStates(): List<DayStateEntity>
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun upsertDayState(e: DayStateEntity)
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun insertAllDayStates(e: List<DayStateEntity>)
    @Query("DELETE FROM day_states WHERE epochDay = :day") suspend fun deleteDayState(day: Long)
    @Query("DELETE FROM day_states") suspend fun deleteAllDayStates()
}

/** Schema 2: journals, reflections, experiences and suggestion feedback. */
@Dao
interface EngageDao {
    @Query("SELECT * FROM journals WHERE targetType = :type AND targetId = :id") fun observeJournal(type: String, id: Long): Flow<JournalEntity?>
    @Query("SELECT * FROM journals") fun observeJournals(): Flow<List<JournalEntity>>
    @Query("SELECT * FROM journals") suspend fun journals(): List<JournalEntity>
    @Upsert suspend fun upsertJournal(e: JournalEntity)
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun insertAllJournals(e: List<JournalEntity>)
    @Query("DELETE FROM journals WHERE targetType = :type AND targetId = :id") suspend fun deleteJournal(type: String, id: Long)
    @Query("DELETE FROM journals") suspend fun deleteAllJournals()

    @Insert suspend fun insertReflection(e: ReflectionEntity): Long
    @Update suspend fun updateReflection(e: ReflectionEntity)
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun insertAllReflections(e: List<ReflectionEntity>)
    @Query("SELECT * FROM reflections ORDER BY timestamp DESC, id DESC") fun observeReflections(): Flow<List<ReflectionEntity>>
    @Query("SELECT * FROM reflections ORDER BY timestamp, id") suspend fun reflections(): List<ReflectionEntity>
    @Query("SELECT * FROM reflections WHERE sessionStartedAt = :startedAt AND sessionStartedAt != 0 ORDER BY id DESC LIMIT 1") suspend fun reflectionForSession(startedAt: Long): ReflectionEntity?
    @Query("DELETE FROM reflections WHERE id = :id") suspend fun deleteReflection(id: Long)
    @Query("DELETE FROM reflections") suspend fun deleteAllReflections()

    @Insert suspend fun insertExperience(e: ExperienceEntity): Long
    @Update suspend fun updateExperience(e: ExperienceEntity)
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun insertAllExperiences(e: List<ExperienceEntity>)
    @Query("SELECT * FROM experiences ORDER BY epochDay DESC, id DESC") fun observeExperiences(): Flow<List<ExperienceEntity>>
    @Query("SELECT * FROM experiences ORDER BY epochDay, id") suspend fun experiences(): List<ExperienceEntity>
    @Query("DELETE FROM experiences WHERE id = :id") suspend fun deleteExperience(id: Long)
    @Query("DELETE FROM experiences") suspend fun deleteAllExperiences()

    @Insert suspend fun insertFeedback(e: RecFeedbackEntity): Long
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun insertAllFeedback(e: List<RecFeedbackEntity>)
    @Query("SELECT * FROM rec_feedback ORDER BY timestamp, id") fun observeFeedback(): Flow<List<RecFeedbackEntity>>
    @Query("SELECT * FROM rec_feedback ORDER BY timestamp, id") suspend fun feedback(): List<RecFeedbackEntity>
    @Query("DELETE FROM rec_feedback WHERE timestamp < :before") suspend fun pruneFeedback(before: Long)
    @Query("DELETE FROM rec_feedback") suspend fun deleteAllFeedback()

    @Query("UPDATE quests SET favorite = :favorite, updatedAt = :now WHERE id = :id") suspend fun setFavorite(id: Long, favorite: Boolean, now: Long)
    @Query("UPDATE activity_logs SET origin = :origin WHERE id = :id") suspend fun setOrigin(id: Long, origin: String)
}

@Dao
interface RegenDao {
    @Query("SELECT * FROM sleep_log ORDER BY bedtime DESC") fun observe(): Flow<List<SleepEntity>>
    @Query("SELECT * FROM sleep_log ORDER BY bedtime DESC") suspend fun all(): List<SleepEntity>
    @Query("SELECT * FROM sleep_log WHERE wake IS NULL ORDER BY bedtime DESC LIMIT 1") suspend fun open(): SleepEntity?
    @Insert suspend fun insert(e: SleepEntity): Long
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun insertAll(e: List<SleepEntity>)
    @Query("UPDATE sleep_log SET wake = :wake WHERE id = :id") suspend fun setWake(id: Long, wake: Long?)
    @Query("DELETE FROM sleep_log WHERE id = :id") suspend fun delete(id: Long)
    @Query("DELETE FROM sleep_log") suspend fun deleteAll()
}

@Database(
    entities = [
        BranchEntity::class, SubSkillEntity::class, QuestEntity::class, ProjectEntity::class, MilestoneEntity::class,
        LogEntity::class, UnlockedEntity::class, CustomAchievementEntity::class, ProfileEntity::class, DayStateEntity::class,
        JournalEntity::class, ReflectionEntity::class, ExperienceEntity::class, RecFeedbackEntity::class,
        SleepEntity::class,
    ],
    version = 3,
    exportSchema = true,
)
abstract class LifeDatabase : RoomDatabase() {
    abstract fun branches(): BranchDao
    abstract fun quests(): QuestDao
    abstract fun projects(): ProjectDao
    abstract fun logs(): LogDao
    abstract fun meta(): MetaDao
    abstract fun engage(): EngageDao
    abstract fun regen(): RegenDao

    companion object {
        const val NAME = "lifequest.db"
        fun create(context: Context): LifeDatabase =
            Room.databaseBuilder(context.applicationContext, LifeDatabase::class.java, NAME)
                .addMigrations(*Migrations.ALL)
                .setJournalMode(JournalMode.WRITE_AHEAD_LOGGING).build()

        fun inMemory(context: Context): LifeDatabase =
            Room.inMemoryDatabaseBuilder(context.applicationContext, LifeDatabase::class.java).allowMainThreadQueries().build()
    }
}
