package hu.voxbenedicta.repertoire.data.db

import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase

/** Schema migrations. Every user's existing pieces, history and trophies are kept. */
object Migrations {

    /** 1 → 2: journal, reflections, experiences, suggestion feedback, favourites, eras, session origin. */
    val MIGRATION_1_2 = object : Migration(1, 2) {
        override fun migrate(db: SupportSQLiteDatabase) {
            db.execSQL("ALTER TABLE `pieces` ADD COLUMN `favorite` INTEGER NOT NULL DEFAULT 0")
            db.execSQL("ALTER TABLE `pieces` ADD COLUMN `era` TEXT NOT NULL DEFAULT ''")
            db.execSQL("ALTER TABLE `practice_sessions` ADD COLUMN `origin` TEXT NOT NULL DEFAULT 'SELF'")
            SCHEMA_2_TABLES.forEach { db.execSQL(it) }
        }
    }

    /** 2 → 3: score links on pieces, Music Discovery feedback. */
    val MIGRATION_2_3 = object : Migration(2, 3) {
        override fun migrate(db: SupportSQLiteDatabase) {
            db.execSQL("ALTER TABLE `pieces` ADD COLUMN `sourceUrl` TEXT")
            SCHEMA_3_TABLES.forEach { db.execSQL(it) }
        }
    }

    /**
     * 5.1: Rest-Pause practice. Only new tables — every existing row stays untouched. Net
     * practice time of Rest-Pause cycles goes to the existing practice_sessions / session_pieces.
     */
    val MIGRATION_3_4 = object : Migration(3, 4) {
        override fun migrate(db: SupportSQLiteDatabase) {
            SCHEMA_4_TABLES.forEach { db.execSQL(it) }
        }
    }

    val ALL = arrayOf(MIGRATION_1_2, MIGRATION_2_3, MIGRATION_3_4)

    /** Copied from schemas/…/4.json. */
    private val SCHEMA_4_TABLES = listOf(
        "CREATE TABLE IF NOT EXISTS `rp_templates` (`id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, `name` TEXT NOT NULL, `config` TEXT NOT NULL, `createdAt` INTEGER NOT NULL)",
        "CREATE TABLE IF NOT EXISTS `rp_piece_configs` (`pieceId` INTEGER NOT NULL, `config` TEXT NOT NULL, `templateId` INTEGER, `updatedAt` INTEGER NOT NULL, PRIMARY KEY(`pieceId`))",
        "CREATE TABLE IF NOT EXISTS `rp_cycles` (`id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, `startedAt` INTEGER NOT NULL, `updatedAt` INTEGER NOT NULL, `endedAt` INTEGER, `epochDay` INTEGER NOT NULL, `slot` TEXT NOT NULL, `status` TEXT NOT NULL, `run` TEXT NOT NULL, `sitting` TEXT, `netPracticeSec` INTEGER NOT NULL, `restSec` INTEGER NOT NULL, `pieceRestSec` INTEGER NOT NULL)",
        "CREATE INDEX IF NOT EXISTS `index_rp_cycles_epochDay` ON `rp_cycles` (`epochDay`)",
        "CREATE INDEX IF NOT EXISTS `index_rp_cycles_status` ON `rp_cycles` (`status`)",
        "CREATE TABLE IF NOT EXISTS `rp_blocks` (`cycleId` INTEGER NOT NULL, `blockIndex` INTEGER NOT NULL, `pieceId` INTEGER NOT NULL, `epochDay` INTEGER NOT NULL, `signature` TEXT NOT NULL, `plannedPracticeSec` INTEGER NOT NULL, `netPracticeSec` INTEGER NOT NULL, `restSec` INTEGER NOT NULL, `segmentsDone` INTEGER NOT NULL, `segmentsTotal` INTEGER NOT NULL, `completed` INTEGER NOT NULL, `concentration` INTEGER, `fatigue` INTEGER, `updatedAt` INTEGER NOT NULL, PRIMARY KEY(`cycleId`, `blockIndex`))",
        "CREATE INDEX IF NOT EXISTS `index_rp_blocks_epochDay` ON `rp_blocks` (`epochDay`)",
        "CREATE INDEX IF NOT EXISTS `index_rp_blocks_pieceId` ON `rp_blocks` (`pieceId`)",
        "CREATE TABLE IF NOT EXISTS `rp_recall` (`pieceId` INTEGER NOT NULL, `practiceEpochDay` INTEGER NOT NULL, `score` INTEGER NOT NULL, `ratedAt` INTEGER NOT NULL, PRIMARY KEY(`pieceId`, `practiceEpochDay`))",
    )

    /** Copied from schemas/…/3.json. */
    private val SCHEMA_3_TABLES = listOf(
        "CREATE TABLE IF NOT EXISTS `discovery_feedback` (`id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, `workKey` TEXT NOT NULL, `composer` TEXT NOT NULL, `era` TEXT NOT NULL, `genres` TEXT NOT NULL, `instrumentation` TEXT NOT NULL, `popularity` TEXT NOT NULL, `action` TEXT NOT NULL, `timestamp` INTEGER NOT NULL)",
        "CREATE INDEX IF NOT EXISTS `index_discovery_feedback_timestamp` ON `discovery_feedback` (`timestamp`)",
        "CREATE INDEX IF NOT EXISTS `index_discovery_feedback_workKey` ON `discovery_feedback` (`workKey`)",
    )

    /** Copied from schemas/…/2.json (Room validates the result against it). */
    private val SCHEMA_2_TABLES = listOf<String>(
        "CREATE TABLE IF NOT EXISTS `piece_journals` (`pieceId` INTEGER NOT NULL, `why` TEXT NOT NULL, `love` TEXT NOT NULL, `experience` TEXT NOT NULL, `updatedAt` INTEGER NOT NULL, PRIMARY KEY(`pieceId`), FOREIGN KEY(`pieceId`) REFERENCES `pieces`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE )",
        "CREATE TABLE IF NOT EXISTS `reflections` (`id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, `sessionId` INTEGER, `pieceId` INTEGER, `timestamp` INTEGER NOT NULL, `epochDay` INTEGER NOT NULL, `tags` TEXT NOT NULL, `discovered` TEXT NOT NULL, `feeling` TEXT NOT NULL, `memorable` INTEGER NOT NULL, FOREIGN KEY(`pieceId`) REFERENCES `pieces`(`id`) ON UPDATE NO ACTION ON DELETE SET NULL , FOREIGN KEY(`sessionId`) REFERENCES `practice_sessions`(`id`) ON UPDATE NO ACTION ON DELETE SET NULL )",
        "CREATE INDEX IF NOT EXISTS `index_reflections_pieceId` ON `reflections` (`pieceId`)",
        "CREATE INDEX IF NOT EXISTS `index_reflections_sessionId` ON `reflections` (`sessionId`)",
        "CREATE INDEX IF NOT EXISTS `index_reflections_epochDay` ON `reflections` (`epochDay`)",
        "CREATE TABLE IF NOT EXISTS `experiences` (`id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, `kind` TEXT NOT NULL, `epochDay` INTEGER NOT NULL, `title` TEXT NOT NULL, `people` TEXT NOT NULL, `note` TEXT NOT NULL, `pieceId` INTEGER, `createdAt` INTEGER NOT NULL, FOREIGN KEY(`pieceId`) REFERENCES `pieces`(`id`) ON UPDATE NO ACTION ON DELETE SET NULL )",
        "CREATE INDEX IF NOT EXISTS `index_experiences_pieceId` ON `experiences` (`pieceId`)",
        "CREATE INDEX IF NOT EXISTS `index_experiences_epochDay` ON `experiences` (`epochDay`)",
        "CREATE TABLE IF NOT EXISTS `rec_feedback` (`id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, `type` TEXT NOT NULL, `pieceId` INTEGER, `action` TEXT NOT NULL, `timestamp` INTEGER NOT NULL)",
        "CREATE INDEX IF NOT EXISTS `index_rec_feedback_timestamp` ON `rec_feedback` (`timestamp`)",
    )
}
