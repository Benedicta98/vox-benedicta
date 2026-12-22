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

    /** 6.0: one work, four perspectives. Only new tables — no existing row or column changes. */
    val MIGRATION_4_5 = object : Migration(4, 5) {
        override fun migrate(db: SupportSQLiteDatabase) {
            SCHEMA_5_TABLES.forEach { db.execSQL(it) }
        }
    }

    val ALL = arrayOf(MIGRATION_1_2, MIGRATION_2_3, MIGRATION_3_4, MIGRATION_4_5)

    /** Copied from schemas/…/5.json. */
    private val SCHEMA_5_TABLES = listOf(
        "CREATE TABLE IF NOT EXISTS `irz_works` (`pieceId` INTEGER NOT NULL, `phase` TEXT, `lastBar` INTEGER NOT NULL, `lastMaterialId` INTEGER, `lastLevelId` INTEGER, `lastPerspective` TEXT NOT NULL, `note` TEXT NOT NULL, `updatedAt` INTEGER NOT NULL, PRIMARY KEY(`pieceId`), FOREIGN KEY(`pieceId`) REFERENCES `pieces`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE )",
        "CREATE TABLE IF NOT EXISTS `irz_sections` (`id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, `pieceId` INTEGER NOT NULL, `name` TEXT NOT NULL, `startBar` INTEGER NOT NULL, `endBar` INTEGER NOT NULL, `note` TEXT NOT NULL, FOREIGN KEY(`pieceId`) REFERENCES `pieces`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE )",
        "CREATE INDEX IF NOT EXISTS `index_irz_sections_pieceId` ON `irz_sections` (`pieceId`)",
        "CREATE TABLE IF NOT EXISTS `irz_levels` (`id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, `pieceId` INTEGER NOT NULL, `position` INTEGER NOT NULL, `name` TEXT NOT NULL, `description` TEXT NOT NULL, `bars` INTEGER, `createdAt` INTEGER NOT NULL, FOREIGN KEY(`pieceId`) REFERENCES `pieces`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE )",
        "CREATE INDEX IF NOT EXISTS `index_irz_levels_pieceId` ON `irz_levels` (`pieceId`)",
        "CREATE TABLE IF NOT EXISTS `irz_materials` (`id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, `pieceId` INTEGER, `levelId` INTEGER, `role` TEXT NOT NULL, `format` TEXT NOT NULL, `perspectiveOverride` TEXT, `title` TEXT NOT NULL, `note` TEXT NOT NULL, `fileName` TEXT, `originalName` TEXT NOT NULL, `sizeBytes` INTEGER NOT NULL, `text` TEXT, `url` TEXT, `source` TEXT NOT NULL, `length` INTEGER, `createdAt` INTEGER NOT NULL, FOREIGN KEY(`pieceId`) REFERENCES `pieces`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE , FOREIGN KEY(`levelId`) REFERENCES `irz_levels`(`id`) ON UPDATE NO ACTION ON DELETE SET NULL )",
        "CREATE INDEX IF NOT EXISTS `index_irz_materials_pieceId` ON `irz_materials` (`pieceId`)",
        "CREATE INDEX IF NOT EXISTS `index_irz_materials_levelId` ON `irz_materials` (`levelId`)",
        "CREATE TABLE IF NOT EXISTS `irz_anchors` (`materialId` INTEGER NOT NULL, `bar` INTEGER NOT NULL, `value` INTEGER NOT NULL, PRIMARY KEY(`materialId`, `bar`), FOREIGN KEY(`materialId`) REFERENCES `irz_materials`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE )",
        "CREATE TABLE IF NOT EXISTS `irz_evidence` (`id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, `pieceId` INTEGER NOT NULL, `dimension` TEXT NOT NULL, `stage` INTEGER NOT NULL, `source` TEXT NOT NULL, `sectionId` INTEGER, `levelId` INTEGER, `materialId` INTEGER, `takenAt` INTEGER NOT NULL, `epochDay` INTEGER NOT NULL, `note` TEXT NOT NULL, FOREIGN KEY(`pieceId`) REFERENCES `pieces`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE )",
        "CREATE INDEX IF NOT EXISTS `index_irz_evidence_pieceId` ON `irz_evidence` (`pieceId`)",
        "CREATE TABLE IF NOT EXISTS `irz_activities` (`id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, `pieceId` INTEGER, `kind` TEXT NOT NULL, `at` INTEGER NOT NULL, `epochDay` INTEGER NOT NULL, `minutes` INTEGER NOT NULL, `sectionId` INTEGER, `levelId` INTEGER, `knowledgeId` INTEGER, `note` TEXT NOT NULL, `discovery` TEXT NOT NULL, `correct` INTEGER, `total` INTEGER, FOREIGN KEY(`pieceId`) REFERENCES `pieces`(`id`) ON UPDATE NO ACTION ON DELETE SET NULL )",
        "CREATE INDEX IF NOT EXISTS `index_irz_activities_pieceId` ON `irz_activities` (`pieceId`)",
        "CREATE INDEX IF NOT EXISTS `index_irz_activities_epochDay` ON `irz_activities` (`epochDay`)",
        "CREATE TABLE IF NOT EXISTS `irz_creations` (`id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, `kind` TEXT NOT NULL, `title` TEXT NOT NULL, `pieceId` INTEGER, `note` TEXT NOT NULL, `materialId` INTEGER, `questKey` TEXT, `epochDay` INTEGER NOT NULL, `createdAt` INTEGER NOT NULL, FOREIGN KEY(`pieceId`) REFERENCES `pieces`(`id`) ON UPDATE NO ACTION ON DELETE SET NULL , FOREIGN KEY(`materialId`) REFERENCES `irz_materials`(`id`) ON UPDATE NO ACTION ON DELETE SET NULL )",
        "CREATE INDEX IF NOT EXISTS `index_irz_creations_pieceId` ON `irz_creations` (`pieceId`)",
        "CREATE INDEX IF NOT EXISTS `index_irz_creations_materialId` ON `irz_creations` (`materialId`)",
        "CREATE TABLE IF NOT EXISTS `irz_knowledge` (`id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, `type` TEXT NOT NULL, `name` TEXT NOT NULL, `pattern` TEXT NOT NULL, `description` TEXT NOT NULL, `createdAt` INTEGER NOT NULL)",
        "CREATE TABLE IF NOT EXISTS `irz_knowledge_links` (`id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, `knowledgeId` INTEGER NOT NULL, `pieceId` INTEGER, `creationId` INTEGER, `role` TEXT NOT NULL, `startBar` INTEGER, `endBar` INTEGER, `note` TEXT NOT NULL, `epochDay` INTEGER NOT NULL, `createdAt` INTEGER NOT NULL, FOREIGN KEY(`knowledgeId`) REFERENCES `irz_knowledge`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE , FOREIGN KEY(`pieceId`) REFERENCES `pieces`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE , FOREIGN KEY(`creationId`) REFERENCES `irz_creations`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE )",
        "CREATE INDEX IF NOT EXISTS `index_irz_knowledge_links_knowledgeId` ON `irz_knowledge_links` (`knowledgeId`)",
        "CREATE INDEX IF NOT EXISTS `index_irz_knowledge_links_pieceId` ON `irz_knowledge_links` (`pieceId`)",
        "CREATE INDEX IF NOT EXISTS `index_irz_knowledge_links_creationId` ON `irz_knowledge_links` (`creationId`)",
        "CREATE TABLE IF NOT EXISTS `irz_knowledge_relations` (`parentId` INTEGER NOT NULL, `childId` INTEGER NOT NULL, PRIMARY KEY(`parentId`, `childId`), FOREIGN KEY(`parentId`) REFERENCES `irz_knowledge`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE , FOREIGN KEY(`childId`) REFERENCES `irz_knowledge`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE )",
        "CREATE INDEX IF NOT EXISTS `index_irz_knowledge_relations_childId` ON `irz_knowledge_relations` (`childId`)",
        "CREATE TABLE IF NOT EXISTS `irz_projects` (`id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, `kind` TEXT NOT NULL, `title` TEXT NOT NULL, `goal` TEXT NOT NULL, `targetDay` INTEGER, `status` TEXT NOT NULL, `createdAt` INTEGER NOT NULL, `completedAt` INTEGER)",
        "CREATE TABLE IF NOT EXISTS `irz_project_works` (`projectId` INTEGER NOT NULL, `pieceId` INTEGER NOT NULL, `position` INTEGER NOT NULL, `note` TEXT NOT NULL, PRIMARY KEY(`projectId`, `pieceId`), FOREIGN KEY(`projectId`) REFERENCES `irz_projects`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE , FOREIGN KEY(`pieceId`) REFERENCES `pieces`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE )",
        "CREATE INDEX IF NOT EXISTS `index_irz_project_works_pieceId` ON `irz_project_works` (`pieceId`)",
        "CREATE TABLE IF NOT EXISTS `irz_project_steps` (`id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, `projectId` INTEGER NOT NULL, `title` TEXT NOT NULL, `done` INTEGER NOT NULL, `position` INTEGER NOT NULL, FOREIGN KEY(`projectId`) REFERENCES `irz_projects`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE )",
        "CREATE INDEX IF NOT EXISTS `index_irz_project_steps_projectId` ON `irz_project_steps` (`projectId`)",
        "CREATE TABLE IF NOT EXISTS `irz_rewards` (`key` TEXT NOT NULL, `units` INTEGER NOT NULL, `pieceId` INTEGER, `earnedAt` INTEGER NOT NULL, PRIMARY KEY(`key`))",
    )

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
