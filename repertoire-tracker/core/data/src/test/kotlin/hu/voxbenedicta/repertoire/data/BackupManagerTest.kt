package hu.voxbenedicta.repertoire.data

import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.repertoire.data.backup.BackupManager
import hu.voxbenedicta.repertoire.domain.backup.BackupFormatException
import hu.voxbenedicta.repertoire.domain.export.Csv
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import hu.voxbenedicta.repertoire.domain.progress.ProgressCommand
import hu.voxbenedicta.repertoire.domain.settings.MapLayout
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream

@RunWith(AndroidJUnit4::class)
@Config(sdk = [34])
class BackupManagerTest {
    private val source = TestEnv("backup-src")
    private val target = TestEnv("backup-dst")

    @After
    fun tearDown() {
        source.close(); target.close()
    }

    private suspend fun populate(env: TestEnv): Long {
        val id = env.repertoire.savePiece(env.draft(12, "Choral varié", "Duruflé").copy(notes = "Ő \"quoted\", ű"))
        val s = env.sessions.start(id)
        env.repertoire.apply(id, ProgressCommand.SetBars((0..5).toList(), BarState.LEARNED), s.sessionId)
        env.repertoire.apply(id, ProgressCommand.SetBars(listOf(0, 1), BarState.PERFORMANCE_READY), s.sessionId)
        env.repertoire.apply(id, ProgressCommand.SetTransitions(listOf(0, 1, 2), TransitionState.STABLE), s.sessionId)
        env.time.advance(25 * 60_000)
        env.sessions.stop()
        env.settings.update { it.copy(mapLayout = MapLayout.SNAKE) }
        return id
    }

    @Test
    fun exportImportRoundTripRestoresEverything() = runBlocking {
        populate(source)
        val out = ByteArrayOutputStream()
        source.backups.exportJson(out)

        val summary = target.backups.importJson(ByteArrayInputStream(out.toByteArray()))
        assertEquals(1, summary.pieces)
        assertEquals(6 + 2 + 3, summary.events)
        assertEquals(1, summary.sessions)

        assertEquals(source.repertoire.getAllPieces(), target.repertoire.getAllPieces())
        assertEquals(source.activity.allEvents().map { it.copy(id = 0) }, target.activity.allEvents().map { it.copy(id = 0) })
        assertEquals(source.activity.allSessions(), target.activity.allSessions())
        assertEquals(
            source.repertoire.achievements.first().map { it.key to it.unlockedAt },
            target.repertoire.achievements.first().map { it.key to it.unlockedAt },
        )
        assertEquals(MapLayout.SNAKE, target.settings.current.mapLayout)
        assertEquals(
            source.settings.current.xpRules.totalXp(source.repertoire.getAllPieces()),
            target.settings.current.xpRules.totalXp(target.repertoire.getAllPieces()),
        )
    }

    @Test
    fun invalidImportLeavesDataUntouched() = runBlocking {
        populate(target)
        val before = target.repertoire.getAllPieces()
        try {
            target.backups.importJson(ByteArrayInputStream("{\"format\":\"nope\"}".toByteArray()))
            fail("expected failure")
        } catch (_: BackupFormatException) {
        }
        assertEquals(before, target.repertoire.getAllPieces())
    }

    @Test
    fun restoreWritesSafetySnapshotFirst() = runBlocking {
        populate(target)
        val empty = ByteArrayOutputStream().also { source.backups.exportJson(it) }
        target.backups.importJson(ByteArrayInputStream(empty.toByteArray()))
        assertTrue(target.repertoire.getAllPieces().isEmpty())
        val snapshots = target.backups.listAutoBackups()
        assertEquals(1, snapshots.size)
        assertTrue(snapshots.single().file.name.startsWith("pre-restore"))
        // ...and that snapshot brings the data back
        target.backups.restoreAutoBackup(snapshots.single().file)
        assertEquals(1, target.repertoire.getAllPieces().size)
    }

    @Test
    fun autoBackupRespectsIntervalAndRetention() = runBlocking {
        assertNull("nothing to back up yet", source.backups.autoBackupIfDue())
        populate(source)
        assertNotNull(source.backups.autoBackupIfDue())
        assertNull("not due again so soon", source.backups.autoBackupIfDue())
        repeat(BackupManager.MAX_AUTO_BACKUPS + 3) {
            source.time.advance(BackupManager.AUTO_INTERVAL_MS + 1000)
            assertNotNull(source.backups.autoBackupIfDue())
        }
        assertEquals(BackupManager.MAX_AUTO_BACKUPS, source.backups.listAutoBackups().size)
    }

    @Test
    fun csvExports() = runBlocking {
        populate(source)
        val rep = ByteArrayOutputStream().also { source.backups.exportRepertoireCsv(it) }.toString(Charsets.UTF_8.name())
        val rows = Csv.parse(rep)
        assertEquals(2, rows.size)
        val h = rows[0]
        assertEquals("Ő \"quoted\", ű", rows[1][h.indexOf("notes")])
        assertEquals("6", rows[1][h.indexOf("bars_learned")])
        assertEquals("25", rows[1][h.indexOf("practice_minutes")])
        val log = Csv.parse(ByteArrayOutputStream().also { source.backups.exportPracticeCsv(it) }.toString(Charsets.UTF_8.name()))
        assertEquals(2, log.size)
        val progress = Csv.parse(ByteArrayOutputStream().also { source.backups.exportProgressCsv(it) }.toString(Charsets.UTF_8.name()))
        assertEquals(1 + 11, progress.size)
    }
}
