package hu.voxbenedicta.lifequest.data.db

import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase

/** Schema migrations. Every user's quests, history and trophies are kept. */
object Migrations {

    /** 1 → 2: favourites, activity origin, personal journals, reflections, experiences, suggestion feedback. */
    val MIGRATION_1_2 = object : Migration(1, 2) {
        override fun migrate(db: SupportSQLiteDatabase) {
            db.execSQL("ALTER TABLE `quests` ADD COLUMN `favorite` INTEGER NOT NULL DEFAULT 0")
            db.execSQL("ALTER TABLE `activity_logs` ADD COLUMN `origin` TEXT NOT NULL DEFAULT 'SELF'")
            SCHEMA_2_TABLES.forEach { db.execSQL(it) }
        }
    }

    /** 2 → 3: regeneration (sleep log). Nothing existing is touched. */
    val MIGRATION_2_3 = object : Migration(2, 3) {
        override fun migrate(db: SupportSQLiteDatabase) {
            db.execSQL("CREATE TABLE IF NOT EXISTS `sleep_log` (`id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, `bedtime` INTEGER NOT NULL, `wake` INTEGER, `windDown` INTEGER NOT NULL)")
            db.execSQL("CREATE INDEX IF NOT EXISTS `index_sleep_log_bedtime` ON `sleep_log` (`bedtime`)")
        }
    }

    val ALL = arrayOf(MIGRATION_1_2, MIGRATION_2_3)

    /** Copied from schemas/…/2.json (Room validates the result against it). */
    private val SCHEMA_2_TABLES = listOf(
        "CREATE TABLE IF NOT EXISTS `journals` (`targetType` TEXT NOT NULL, `targetId` INTEGER NOT NULL, `why` TEXT NOT NULL, `love` TEXT NOT NULL, `experience` TEXT NOT NULL, `updatedAt` INTEGER NOT NULL, PRIMARY KEY(`targetType`, `targetId`))",
        "CREATE TABLE IF NOT EXISTS `reflections` (`id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, `timestamp` INTEGER NOT NULL, `epochDay` INTEGER NOT NULL, `questId` INTEGER, `projectId` INTEGER, `sessionStartedAt` INTEGER NOT NULL, `tags` TEXT NOT NULL, `discovered` TEXT NOT NULL, `feeling` TEXT NOT NULL, `memorable` INTEGER NOT NULL)",
        "CREATE INDEX IF NOT EXISTS `index_reflections_epochDay` ON `reflections` (`epochDay`)",
        "CREATE INDEX IF NOT EXISTS `index_reflections_questId` ON `reflections` (`questId`)",
        "CREATE TABLE IF NOT EXISTS `experiences` (`id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, `kind` TEXT NOT NULL, `epochDay` INTEGER NOT NULL, `title` TEXT NOT NULL, `people` TEXT NOT NULL, `note` TEXT NOT NULL, `branchId` INTEGER, `projectId` INTEGER, `createdAt` INTEGER NOT NULL)",
        "CREATE INDEX IF NOT EXISTS `index_experiences_epochDay` ON `experiences` (`epochDay`)",
        "CREATE TABLE IF NOT EXISTS `rec_feedback` (`id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, `type` TEXT NOT NULL, `questId` INTEGER, `action` TEXT NOT NULL, `timestamp` INTEGER NOT NULL)",
        "CREATE INDEX IF NOT EXISTS `index_rec_feedback_timestamp` ON `rec_feedback` (`timestamp`)",
    )
}
