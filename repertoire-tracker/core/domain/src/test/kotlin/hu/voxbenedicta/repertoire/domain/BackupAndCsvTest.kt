package hu.voxbenedicta.repertoire.domain

import hu.voxbenedicta.repertoire.domain.backup.BackupCodec
import hu.voxbenedicta.repertoire.domain.backup.BackupFile
import hu.voxbenedicta.repertoire.domain.backup.BackupFormatException
import hu.voxbenedicta.repertoire.domain.backup.EventBackup
import hu.voxbenedicta.repertoire.domain.export.Csv
import hu.voxbenedicta.repertoire.domain.export.CsvExporter
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.model.PracticeSession
import hu.voxbenedicta.repertoire.domain.model.ProgressEvent
import hu.voxbenedicta.repertoire.domain.model.ProgressTarget
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.model.SessionPieceTime
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.MapLayout
import hu.voxbenedicta.repertoire.domain.xp.XpRules
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.time.ZoneOffset

class BackupAndCsvTest {

    private val piece = Piece(
        id = 7, composer = "Duruflé", title = "Prélude, Adagio et Choral varié", movement = "Choral, \"Veni Creator\"",
        totalBars = 5, targetTempo = 72, difficulty = 5, notes = "Ő, ű — line1\nline2", category = PieceCategory.STABILIZING,
        startEpochDay = 20000, createdAt = 1, updatedAt = 2, lastPracticedAt = 3, completedAt = null, sortOrder = 4,
        progress = PieceProgress.decode(5, "43210", "44210", "2100", "2200"),
    )

    @Test
    fun backupRoundTripPreservesEverything() {
        val event = ProgressEvent(0, 7, "batch-1", 123, 20001, ProgressTarget.TRANSITION, 2, 0, 2, 0, 2, 99)
        val session = PracticeSession(99, 1000, 2000, 20001, SessionMode.INTERLEAVING, 1, "note", listOf(SessionPieceTime(7, 1)))
        val settings = AppSettings(mapLayout = MapLayout.SNAKE, xpRules = XpRules(learned = 12))
        val file = BackupFile(
            exportedAt = 555, appVersion = "1.0",
            pieces = listOf(BackupCodec.toBackup(piece, "AAAA")),
            events = listOf(BackupCodec.toBackup(event)),
            sessions = listOf(BackupCodec.toBackup(session)),
            settings = settings,
        )
        val decoded = BackupCodec.decode(BackupCodec.encode(file))
        assertEquals(file, decoded)
        val restored = BackupCodec.fromBackup(decoded.pieces.single(), "/covers/x.jpg")
        assertEquals(piece.copy(coverPath = "/covers/x.jpg"), restored)
        assertEquals(event, BackupCodec.fromBackup(decoded.events.single()))
        assertEquals(session, BackupCodec.fromBackup(decoded.sessions.single()))
        assertEquals(12, decoded.settings!!.xpRules.learned)
    }

    @Test
    fun unknownFieldsAreIgnoredForForwardCompatibility() {
        val json = """{"format":"repertoire-tracker-backup","version":1,"exportedAt":1,"futureField":true,
            "pieces":[{"id":1,"composer":"Bach","title":"BWV 565","totalBars":143,"startEpochDay":1,"bars":"222","extra":1}]}"""
        val f = BackupCodec.decode(json)
        val p = BackupCodec.fromBackup(f.pieces.single(), null)
        assertEquals(3, p.stats.learned)
        assertEquals(143, p.totalBars)
    }

    @Test
    fun invalidBackupsAreRejected() {
        fun expectFailure(text: String) {
            try {
                BackupCodec.decode(text); fail("should fail: $text")
            } catch (_: BackupFormatException) {
            }
        }
        expectFailure("not json")
        expectFailure("""{"format":"other","version":1,"exportedAt":1}""")
        expectFailure("""{"format":"repertoire-tracker-backup","version":99,"exportedAt":1}""")
        expectFailure("""{"format":"repertoire-tracker-backup","version":1,"exportedAt":1,"pieces":[{"id":1,"composer":"a","title":"b","totalBars":0,"startEpochDay":1}]}""")
        val bad = BackupFile(exportedAt = 1, events = listOf(EventBackup(5, "b", 1, 1, 0, 0, 0, 1, 0, 1)))
        expectFailure(BackupCodec.encode(bad))
    }

    @Test
    fun csvEscapingRoundTrips() {
        val values = listOf("plain", "with,comma", "with \"quotes\"", "multi\nline", " padded ", "Ő ű", null)
        val doc = Csv.document(listOf("a", "b", "c", "d", "e", "f", "g"), listOf(values))
        assertTrue(doc.startsWith(Csv.BOM))
        val parsed = Csv.parse(doc)
        assertEquals(2, parsed.size)
        assertEquals(values.map { it ?: "" }, parsed[1])
    }

    @Test
    fun repertoireCsvContainsComputedColumns() {
        val doc = CsvExporter.repertoire(listOf(piece), mapOf(7L to 5400L), ZoneOffset.UTC)
        val rows = Csv.parse(doc)
        val header = rows[0]
        val row = rows[1]
        fun col(name: String) = row[header.indexOf(name)]
        assertEquals("Duruflé", col("composer"))
        assertEquals("Choral, \"Veni Creator\"", col("movement"))
        assertEquals("3", col("bars_learned"))
        assertEquals("60", col("learned_percent"))
        assertEquals("1", col("transitions_stable"))
        assertEquals("90", col("practice_minutes"))
        assertEquals("Ő, ű — line1\nline2", col("notes"))
    }

    @Test
    fun practiceAndProgressLogs() {
        val sessions = listOf(PracticeSession(1, 0, 60_000, 0, SessionMode.FOCUS, 60, pieces = listOf(SessionPieceTime(7, 60))))
        val log = Csv.parse(CsvExporter.practiceLog(sessions, mapOf(7L to "Duruflé"), ZoneOffset.UTC))
        assertEquals("SELF", log[1][5])
        assertEquals("Duruflé", log[1][7])
        assertEquals("1.00", log[1][8])
        val events = listOf(ProgressEvent(0, 7, "b", 0, 0, ProgressTarget.BAR, 4, 0, 2, 0, 2))
        val plog = Csv.parse(CsvExporter.progressLog(events, mapOf(7L to "D"), ZoneOffset.UTC))
        assertEquals(listOf("1970-01-01 00:00", "7", "D", "BAR", "5", "NOT_STARTED", "LEARNED", "true"), plog[1])
    }
}
