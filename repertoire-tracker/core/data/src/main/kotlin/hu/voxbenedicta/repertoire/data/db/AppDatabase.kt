package hu.voxbenedicta.repertoire.data.db

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(
    entities = [
        PieceEntity::class,
        ProgressEventEntity::class,
        PracticeSessionEntity::class,
        SessionPieceEntity::class,
        AchievementEntity::class,
        PieceJournalEntity::class,
        ReflectionEntity::class,
        ExperienceEntity::class,
        RecFeedbackEntity::class,
        DiscoveryFeedbackEntity::class,
        RpTemplateEntity::class,
        RpPieceConfigEntity::class,
        RpCycleEntity::class,
        RpBlockEntity::class,
        RpRecallEntity::class,
        IrzWorkEntity::class,
        IrzSectionEntity::class,
        IrzLevelEntity::class,
        IrzMaterialEntity::class,
        IrzAnchorEntity::class,
        IrzEvidenceEntity::class,
        IrzActivityEntity::class,
        IrzCreationEntity::class,
        IrzKnowledgeEntity::class,
        IrzLinkEntity::class,
        IrzRelationEntity::class,
        IrzProjectEntity::class,
        IrzProjectWorkEntity::class,
        IrzProjectStepEntity::class,
        IrzRewardEntity::class,
    ],
    version = 5,
    exportSchema = true,
)
abstract class AppDatabase : RoomDatabase() {
    abstract fun pieceDao(): PieceDao
    abstract fun eventDao(): ProgressEventDao
    abstract fun sessionDao(): SessionDao
    abstract fun achievementDao(): AchievementDao
    abstract fun engageDao(): EngageDao
    abstract fun discoveryDao(): DiscoveryDao
    abstract fun restPauseDao(): RestPauseDao
    abstract fun irzDao(): IrzDao

    companion object {
        const val NAME = "repertoire.db"

        fun create(context: Context): AppDatabase =
            Room.databaseBuilder(context.applicationContext, AppDatabase::class.java, NAME)
                .setJournalMode(JournalMode.WRITE_AHEAD_LOGGING)
                .addMigrations(*Migrations.ALL)
                .build()

        fun inMemory(context: Context): AppDatabase =
            Room.inMemoryDatabaseBuilder(context.applicationContext, AppDatabase::class.java)
                .allowMainThreadQueries()
                .build()
    }
}
