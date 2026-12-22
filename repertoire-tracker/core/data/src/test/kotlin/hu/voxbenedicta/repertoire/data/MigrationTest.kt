package hu.voxbenedicta.repertoire.data

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.repertoire.data.db.AppDatabase
import hu.voxbenedicta.repertoire.data.db.Migrations
import hu.voxbenedicta.repertoire.data.db.PieceJournalEntity
import hu.voxbenedicta.repertoire.data.db.toDomain
import hu.voxbenedicta.repertoire.domain.engage.SessionOrigin
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.io.File

/**
 * Builds a real version-1 database from the 1.0 schema export, fills it with data, then
 * opens it with the current code: Room runs MIGRATION_1_2 and validates the result
 * against schema 2. Nothing the musician documented may be lost.
 */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [34])
class MigrationTest {

    @Test
    fun version1DataSurvivesTheMigrationToVersion2() = runBlocking {
        val context: Context = ApplicationProvider.getApplicationContext()
        val name = "migration-test.db"
        context.deleteDatabase(name)
        val schema = JSONObject(File("schemas/hu.voxbenedicta.repertoire.data.db.AppDatabase/1.json").readText()).getJSONObject("database")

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
                "INSERT INTO pieces (id, composer, title, movement, totalBars, targetTempo, difficulty, coverPath, notes, category, startEpochDay, archived, createdAt, updatedAt, lastPracticedAt, completedAt, sortOrder, bars, barMax, transitions, transitionMax) " +
                    "VALUES (1, 'J. S. Bach', 'Toccata', '', 4, 84, 4, NULL, 'note', 'ACTIVE', 20000, 0, 1, 2, 3, NULL, 1, '2210', '2210', '200', '200')",
            )
            db.execSQL("INSERT INTO practice_sessions (id, startedAt, endedAt, epochDay, mode, totalSeconds, note, active) VALUES (5, 10, 70, 20000, 'FOCUS', 60, '', 0)")
            db.execSQL("INSERT INTO session_pieces (sessionId, pieceId, seconds) VALUES (5, 1, 60)")
            db.execSQL("INSERT INTO progress_events (pieceId, batchId, timestamp, epochDay, target, idx, fromLevel, toLevel, prevMax, newMax, sessionId) VALUES (1, 'b1', 20, 20000, 0, 0, 0, 2, 0, 2, 5)")
            db.execSQL("INSERT INTO achievements (`key`, unlockedAt, batchId, pieceId) VALUES ('ach:first_bar', 20, 'b1', NULL)")
            db.version = 1
        }

        val room = Room.databaseBuilder(context, AppDatabase::class.java, name)
            .addMigrations(*Migrations.ALL)
            .allowMainThreadQueries()
            .build()
        try {
            val piece = room.pieceDao().getById(1)!!.toDomain()
            assertEquals("Toccata", piece.title)
            assertEquals(2, piece.stats.learned)
            assertEquals(1, piece.stats.stableTransitions)
            assertFalse(piece.favorite)
            assertNull(piece.era)
            val session = room.sessionDao().getAllFinished().single().toDomain()
            assertEquals(SessionOrigin.SELF, session.origin)
            assertEquals(60, session.pieces.single().seconds)
            assertEquals(1, room.eventDao().count())
            assertEquals(listOf("ach:first_bar"), room.achievementDao().getAll().map { it.key })
            // New tables work.
            room.engageDao().upsertJournal(PieceJournalEntity(1, "why", "", "", 1))
            assertEquals("why", room.engageDao().getJournals().single().why)
            assertEquals(5, room.openHelper.readableDatabase.version) // the whole chain runs to the current version
            assertNull(piece.sourceUrl)
        } finally {
            room.close()
            context.deleteDatabase(name)
        }
    }
}
