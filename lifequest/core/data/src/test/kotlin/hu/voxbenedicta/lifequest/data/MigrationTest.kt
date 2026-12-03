package hu.voxbenedicta.lifequest.data

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.lifequest.data.db.JournalEntity
import hu.voxbenedicta.lifequest.data.db.LifeDatabase
import hu.voxbenedicta.lifequest.data.db.Migrations
import hu.voxbenedicta.lifequest.data.db.toDomain
import hu.voxbenedicta.lifequest.domain.engage.SessionOrigin
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.io.File

/**
 * Builds a real version-1 database from the 1.0 schema export, fills it with data, then
 * opens it with the current code: Room runs MIGRATION_1_2 and validates the result
 * against schema 2. Nothing the user documented may be lost.
 */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [34])
class MigrationTest {

    @Test
    fun version1DataSurvivesTheMigrationToVersion2() = runBlocking {
        val context: Context = ApplicationProvider.getApplicationContext()
        val name = "lq-migration-test.db"
        context.deleteDatabase(name)
        val schema = JSONObject(File("schemas/hu.voxbenedicta.lifequest.data.db.LifeDatabase/1.json").readText()).getJSONObject("database")
        val file = context.getDatabasePath(name).apply { parentFile?.mkdirs() }
        SQLiteDatabase.openOrCreateDatabase(file, null).use { db ->
            val entities = schema.getJSONArray("entities")
            for (i in 0 until entities.length()) {
                val e = entities.getJSONObject(i)
                val table = e.getString("tableName")
                db.execSQL(e.getString("createSql").replace("\${TABLE_NAME}", table))
                val idx = e.optJSONArray("indices")
                if (idx != null) for (k in 0 until idx.length()) db.execSQL(idx.getJSONObject(k).getString("createSql").replace("\${TABLE_NAME}", table))
            }
            val setup = schema.getJSONArray("setupQueries")
            for (i in 0 until setup.length()) db.execSQL(setup.getString(i))
            db.execSQL("INSERT INTO branches (id, name, description, iconKey, hue, template, sortOrder, archived, createdAt) VALUES (1, 'Zene', '', 'music', 100, 'MUSIC', 0, 0, 1)")
            db.execSQL(
                "INSERT INTO quests (id, title, description, kind, branchId, subskillId, projectId, iconKey, xpReward, estimatedMinutes, unit, customUnit, tiersJson, xpPerUnit, frequencyJson, deadlineEpochDay, difficulty, archived, sortOrder, createdAt, updatedAt, timeOfDay, reminderMinuteOfDay, triggerText, anchorQuestId, rewardText, note, stage) " +
                    "VALUES (7, 'Skálák', '', 'HABIT', 1, NULL, NULL, 'star', NULL, 10, 'NONE', '', '{}', 0.0, '{}', NULL, 2, 0, 1, 1, 1, 'ANY', NULL, '', NULL, '', '', 'NEW')",
            )
            db.execSQL(
                "INSERT INTO activity_logs (id, timestamp, epochDay, source, title, questId, projectId, branchId, subskillId, tier, amount, unit, durationSeconds, xp, breakdownJson, note, externalId, comeback) " +
                    "VALUES (3, 100, 20000, 'FOCUS', 'Skálák', 7, NULL, 1, NULL, 'NORMAL', NULL, 'NONE', 1500, 15, '[]', '', NULL, 0)",
            )
            db.execSQL("INSERT INTO unlocked_achievements (`key`, unlockedAt, sourceLogId) VALUES ('ach:first_step', 100, 3)")
            db.version = 1
        }

        val room = Room.databaseBuilder(context, LifeDatabase::class.java, name).addMigrations(*Migrations.ALL).allowMainThreadQueries().build()
        try {
            val quest = room.quests().get(7)!!.toDomain()
            assertEquals("Skálák", quest.title)
            assertFalse(quest.favorite)
            val log = room.logs().get(3)!!.toDomain()
            assertEquals(SessionOrigin.SELF, log.origin)
            assertEquals(15, log.xp)
            assertEquals(listOf("ach:first_step"), room.meta().unlocked().map { it.key })
            room.engage().upsertJournal(JournalEntity("QUEST", 7, "why", "", "", 1))
            assertEquals("why", room.engage().journals().single().why)
            room.engage().setFavorite(7, true, 2)
            assertEquals(true, room.quests().get(7)!!.favorite)
            // Schema 3: the regeneration table exists and works after 1 → 2 → 3.
            room.regen().insert(hu.voxbenedicta.lifequest.data.db.SleepEntity(bedtime = 1_000, wake = null, windDown = true))
            assertEquals(true, room.regen().open()!!.windDown)
        } finally {
            room.close()
            context.deleteDatabase(name)
        }
    }

    @Test
    fun version2DataSurvivesTheMigrationToVersion3() = runBlocking {
        val context: Context = ApplicationProvider.getApplicationContext()
        val name = "lq-migration-test-v2.db"
        context.deleteDatabase(name)
        val schema = JSONObject(File("schemas/hu.voxbenedicta.lifequest.data.db.LifeDatabase/2.json").readText()).getJSONObject("database")
        val file = context.getDatabasePath(name).apply { parentFile?.mkdirs() }
        SQLiteDatabase.openOrCreateDatabase(file, null).use { db ->
            val entities = schema.getJSONArray("entities")
            for (i in 0 until entities.length()) {
                val e = entities.getJSONObject(i)
                val table = e.getString("tableName")
                db.execSQL(e.getString("createSql").replace("\${TABLE_NAME}", table))
                val idx = e.optJSONArray("indices")
                if (idx != null) for (k in 0 until idx.length()) db.execSQL(idx.getJSONObject(k).getString("createSql").replace("\${TABLE_NAME}", table))
            }
            val setup = schema.getJSONArray("setupQueries")
            for (i in 0 until setup.length()) db.execSQL(setup.getString(i))
            db.execSQL("INSERT INTO branches (id, name, description, iconKey, hue, template, sortOrder, archived, createdAt) VALUES (1, 'Pihenés', '', 'moon', 260, 'REGENERATION', 0, 0, 1)")
            db.execSQL(
                "INSERT INTO activity_logs (id, timestamp, epochDay, source, title, questId, projectId, branchId, subskillId, tier, amount, unit, durationSeconds, xp, breakdownJson, note, externalId, comeback, origin) " +
                    "VALUES (5, 100, 20000, 'QUICK', 'Séta', NULL, NULL, 1, NULL, NULL, NULL, 'NONE', 900, 9, '[]', '', NULL, 0, 'SELF')",
            )
            db.execSQL("INSERT INTO journals (targetType, targetId, why, love, experience, updatedAt) VALUES ('QUEST', 3, 'mert jó', '', '', 1)")
            db.version = 2
        }
        val room = Room.databaseBuilder(context, LifeDatabase::class.java, name).addMigrations(*Migrations.ALL).allowMainThreadQueries().build()
        try {
            assertEquals(9, room.logs().get(5)!!.toDomain().xp)
            assertEquals("mert jó", room.engage().journals().single().why)
            assertEquals(null, room.regen().open())
            val id = room.regen().insert(hu.voxbenedicta.lifequest.data.db.SleepEntity(bedtime = 1_000, wake = null, windDown = false))
            room.regen().setWake(id, 1_000 + 8 * 3_600_000L)
            assertEquals(1_000 + 8 * 3_600_000L, room.regen().all().single().wake)
        } finally {
            room.close()
            context.deleteDatabase(name)
        }
    }
}
