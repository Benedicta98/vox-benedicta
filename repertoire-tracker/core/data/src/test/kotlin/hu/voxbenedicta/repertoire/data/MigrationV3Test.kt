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
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryAction
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryFeedback
import hu.voxbenedicta.repertoire.domain.discovery.Genre
import hu.voxbenedicta.repertoire.domain.discovery.Instrumentation
import hu.voxbenedicta.repertoire.domain.discovery.Popularity
import hu.voxbenedicta.repertoire.domain.engage.Era
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.io.File

/** A real version-2 database (from the 2.0 schema export) opened by the 3.0 code. */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [34])
class MigrationV3Test {

    @Test
    fun version2DataSurvivesTheMigrationToVersion3() = runBlocking {
        val context: Context = ApplicationProvider.getApplicationContext()
        val name = "migration-v3-test.db"
        context.deleteDatabase(name)
        val schema = JSONObject(File("schemas/hu.voxbenedicta.repertoire.data.db.AppDatabase/2.json").readText()).getJSONObject("database")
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
                "INSERT INTO pieces (id, composer, title, movement, totalBars, targetTempo, difficulty, coverPath, notes, category, startEpochDay, archived, createdAt, updatedAt, lastPracticedAt, completedAt, sortOrder, bars, barMax, transitions, transitionMax, favorite, era) " +
                    "VALUES (7, 'Franck', 'Choral No.3', '', 4, NULL, 4, NULL, '', 'ACTIVE', 20000, 0, 1, 2, NULL, NULL, 1, '2200', '2200', '200', '200', 1, 'ROMANTIC')",
            )
            db.execSQL("INSERT INTO rec_feedback (type, pieceId, action, timestamp) VALUES ('CONTINUE', 7, 'ACCEPTED', 5)")
            db.version = 2
        }

        val room = Room.databaseBuilder(context, AppDatabase::class.java, name)
            .addMigrations(*Migrations.ALL)
            .allowMainThreadQueries()
            .build()
        try {
            val piece = room.pieceDao().getById(7)!!.toDomain()
            assertEquals("Choral No.3", piece.title)
            assertEquals(Era.ROMANTIC, piece.era)
            assertTrue(piece.favorite)
            assertNull(piece.sourceUrl)
            assertEquals(1, room.engageDao().getFeedback().size)
            // New column and table work.
            room.pieceDao().update(piece.copy(sourceUrl = "https://imslp.org/wiki/Choral_No.3").toEntity())
            assertEquals("https://imslp.org/wiki/Choral_No.3", room.pieceDao().getById(7)!!.toDomain().sourceUrl)
            val fb = DiscoveryFeedback(0, "Choral No.3 (Franck, César)", "Franck, César", Era.ROMANTIC, setOf(Genre.CHORALE_FANTASIA), Instrumentation.ORGAN, DiscoveryAction.LIKED, 9, Popularity.KNOWN)
            room.discoveryDao().insert(fb.toEntity())
            assertEquals(fb.copy(id = 1), room.discoveryDao().getAll().single().toDomain())
            assertEquals(4, room.openHelper.readableDatabase.version) // the whole chain runs to the current version
        } finally {
            room.close()
            context.deleteDatabase(name)
        }
    }
}
