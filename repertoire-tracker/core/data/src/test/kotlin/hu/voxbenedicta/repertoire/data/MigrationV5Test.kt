package hu.voxbenedicta.repertoire.data

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.repertoire.data.db.AppDatabase
import hu.voxbenedicta.repertoire.data.db.Migrations
import hu.voxbenedicta.repertoire.data.db.toDomain
import hu.voxbenedicta.repertoire.data.db.toEntity
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.io.File

/** A real version-4 database (from the 5.1 schema export) opened by the 6.0 code: every row survives, byte for byte. */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [34])
class MigrationV5Test {

    @Test
    fun version4DataSurvivesTheMigrationToVersion5() = runBlocking {
        val context: Context = ApplicationProvider.getApplicationContext()
        val name = "migration-v5-test.db"
        context.deleteDatabase(name)
        val schema = JSONObject(File("schemas/hu.voxbenedicta.repertoire.data.db.AppDatabase/4.json").readText()).getJSONObject("database")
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
            db.execSQL(
                "INSERT INTO pieces (id, composer, title, movement, totalBars, targetTempo, difficulty, coverPath, notes, category, startEpochDay, archived, createdAt, updatedAt, lastPracticedAt, completedAt, sortOrder, bars, barMax, transitions, transitionMax, favorite, era, sourceUrl) " +
                    "VALUES (3, 'Bach', 'Fantasia and Fugue BWV 542', '', 4, NULL, 5, NULL, '', 'ACTIVE', 20000, 0, 1, 2, NULL, NULL, 1, '2230', '2230', '200', '200', 0, 'BAROQUE', NULL)",
            )
            db.execSQL("INSERT INTO practice_sessions (id, startedAt, endedAt, epochDay, mode, totalSeconds, note, active, origin) VALUES (11, 100, 1900, 20000, 'REST_PAUSE', 1800, 'jó', 0, 'SELF')")
            db.execSQL("INSERT INTO session_pieces (sessionId, pieceId, seconds) VALUES (11, 3, 1800)")
            db.execSQL("INSERT INTO achievements (`key`, unlockedAt, batchId, pieceId) VALUES ('ach:first_bar', 5, NULL, NULL)")
            db.execSQL("INSERT INTO piece_journals (pieceId, why, love, experience, updatedAt) VALUES (3, 'A fúga miatt', 'a pedál', '', 9)")
            db.execSQL("INSERT INTO reflections (id, sessionId, pieceId, timestamp, epochDay, tags, discovered, feeling, memorable) VALUES (1, 11, 3, 5, 20000, 'CURIOUS', 'a téma a pedálban', '', 1)")
            db.execSQL("INSERT INTO rp_blocks (cycleId, blockIndex, pieceId, epochDay, signature, plannedPracticeSec, netPracticeSec, restSec, segmentsDone, segmentsTotal, completed, concentration, fatigue, updatedAt) VALUES (1, 0, 3, 20000, 's', 600, 600, 60, 3, 3, 1, 4, 2, 9)")
            for (t in OLD_TABLES) before[t] = dump(db, t)
            db.version = 4
        }

        val room = Room.databaseBuilder(context, AppDatabase::class.java, name)
            .addMigrations(*Migrations.ALL)
            .allowMainThreadQueries()
            .build()
        try {
            assertEquals(5, room.openHelper.writableDatabase.version)
            assertEquals("Fantasia and Fugue BWV 542", room.pieceDao().getById(3)!!.toDomain().title)
            for (t in OLD_TABLES) room.openHelper.readableDatabase.query("SELECT * FROM `$t`").use { assertEquals(t, before[t], rows(it)) }
            assertEquals("ten practised minutes and a finished block", 15L, hu.voxbenedicta.repertoire.data.repo.XpLedger.total(room, hu.voxbenedicta.repertoire.domain.xp.XpRules()))
            // The new tables work and hang on the old ones.
            val d = room.irzDao()
            val level = d.addIrzLevel(hu.voxbenedicta.repertoire.domain.irz.WorkLevel(0, 3, 0, "Váz").toEntity())
            d.addIrzMaterial(hu.voxbenedicta.repertoire.domain.irz.Material(0, 3, level, title = "x").toEntity())
            d.deleteIrzLevel(level)
            assertEquals(null, d.allIrzMaterial().single().levelId)
            room.pieceDao().delete(3)
            assertTrue(d.allIrzMaterial().isEmpty())
        } finally {
            room.close()
            context.deleteDatabase(name)
        }
    }

    private val before = HashMap<String, List<String>>()

    private fun dump(db: SQLiteDatabase, table: String): List<String> = db.rawQuery("SELECT * FROM `$table`", null).use { rows(it) }

    private fun rows(c: android.database.Cursor): List<String> = buildList {
        while (c.moveToNext()) add((0 until c.columnCount).joinToString("|") { "${c.getColumnName(it)}=${c.getString(it)}" })
    }

    private companion object {
        val OLD_TABLES = listOf(
            "pieces", "progress_events", "practice_sessions", "session_pieces", "achievements", "piece_journals", "reflections", "experiences",
            "rec_feedback", "discovery_feedback", "rp_templates", "rp_piece_configs", "rp_cycles", "rp_blocks", "rp_recall",
        )
    }
}
