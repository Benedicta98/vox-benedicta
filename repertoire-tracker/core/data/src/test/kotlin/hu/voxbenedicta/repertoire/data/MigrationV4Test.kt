package hu.voxbenedicta.repertoire.data

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.repertoire.data.db.AppDatabase
import hu.voxbenedicta.repertoire.data.db.Migrations
import hu.voxbenedicta.repertoire.data.db.RpBlockEntity
import hu.voxbenedicta.repertoire.data.db.toDomain
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.io.File

/** A real version-3 database (from the 5.0 schema export) opened by the 5.1 code: every row survives. */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [34])
class MigrationV4Test {

    @Test
    fun version3DataSurvivesTheMigrationToVersion4() = runBlocking {
        val context: Context = ApplicationProvider.getApplicationContext()
        val name = "migration-v4-test.db"
        context.deleteDatabase(name)
        val schema = JSONObject(File("schemas/hu.voxbenedicta.repertoire.data.db.AppDatabase/3.json").readText()).getJSONObject("database")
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
            db.execSQL("INSERT INTO practice_sessions (id, startedAt, endedAt, epochDay, mode, totalSeconds, note, active, origin) VALUES (11, 100, 1900, 20000, 'FLOW', 1800, 'good', 0, 'SELF')")
            db.execSQL("INSERT INTO session_pieces (sessionId, pieceId, seconds) VALUES (11, 3, 1800)")
            db.execSQL("INSERT INTO achievements (`key`, unlockedAt, batchId, pieceId) VALUES ('first_bar', 5, NULL, NULL)")
            db.version = 3
        }

        val room = Room.databaseBuilder(context, AppDatabase::class.java, name)
            .addMigrations(*Migrations.ALL)
            .allowMainThreadQueries()
            .build()
        try {
            val piece = room.pieceDao().getById(3)!!.toDomain()
            assertEquals("Fantasia and Fugue BWV 542", piece.title)
            assertEquals(4, piece.totalBars)
            val session = room.sessionDao().getAllFinished().single()
            assertEquals(1800L, session.session.totalSeconds)
            assertEquals(1800L, session.pieces.single().seconds)
            assertEquals(1, room.achievementDao().getAll().size)
            // The new tables work.
            val rp = room.restPauseDao()
            rp.upsertBlocks(listOf(RpBlockEntity(1, 0, 3, 20001, "300+180+120/30+30", 600, 600, 60, 3, 3, true, 4, 2, 9)))
            assertEquals(1, rp.xpRows().size)
            assertTrue(rp.getOpenCycles().isEmpty())
            assertEquals(4, room.openHelper.readableDatabase.version)
        } finally {
            room.close()
            context.deleteDatabase(name)
        }
    }
}
