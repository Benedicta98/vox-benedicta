package hu.voxbenedicta.lifequest.domain

import hu.voxbenedicta.lifequest.domain.backup.BackupCodec
import hu.voxbenedicta.lifequest.domain.backup.BackupFile
import hu.voxbenedicta.lifequest.domain.backup.BackupFormatException
import hu.voxbenedicta.lifequest.domain.backup.BranchB
import hu.voxbenedicta.lifequest.domain.backup.LogB
import hu.voxbenedicta.lifequest.domain.backup.QuestB
import hu.voxbenedicta.lifequest.domain.export.Csv
import hu.voxbenedicta.lifequest.domain.export.CsvExporter
import hu.voxbenedicta.lifequest.domain.integration.RepertoireImport
import hu.voxbenedicta.lifequest.domain.model.ActivityLog
import hu.voxbenedicta.lifequest.domain.model.Frequency
import hu.voxbenedicta.lifequest.domain.model.LogSource
import hu.voxbenedicta.lifequest.domain.model.TierSpec
import hu.voxbenedicta.lifequest.domain.model.Tiers
import hu.voxbenedicta.lifequest.domain.model.XpPart
import hu.voxbenedicta.lifequest.domain.model.XpPartKind
import hu.voxbenedicta.lifequest.domain.settings.AppSettings
import org.junit.Assert.assertEquals
import org.junit.Assert.fail
import org.junit.Test
import java.time.ZoneOffset

class BackupAndImportTest {
    private val file = BackupFile(
        exportedAt = 1,
        branches = listOf(BranchB(1, "Zene", iconKey = "music", hue = 268f, template = "MUSIC")),
        quests = listOf(
            QuestB(
                5, "Orgona", kind = "HABIT", branchId = 1, unit = "BARS",
                tiers = Tiers(TierSpec(1.0), TierSpec(4.0), TierSpec(8.0, "8 ütem")), frequency = Frequency.timesPerWeek(4), stage = "BUILDING",
            ),
        ),
        logs = listOf(LogB(1, 10, 0, "QUEST", "Orgona", questId = 5, branchId = 1, tier = "MINI", amount = 1.0, xp = 5, breakdown = listOf(XpPart(XpPartKind.TIER, 5, "MINI")))),
        settings = AppSettings(soundsEnabled = true),
    )

    @Test
    fun roundTrip() {
        assertEquals(file, BackupCodec.decode(BackupCodec.encode(file)))
    }

    @Test
    fun rejectsBrokenOrForeignFiles() {
        fun bad(text: String) {
            try { BackupCodec.decode(text); fail(text) } catch (_: BackupFormatException) {}
        }
        bad("{}")
        bad("not json")
        bad(BackupCodec.encode(file.copy(version = 99)))
        bad(BackupCodec.encode(file.copy(quests = file.quests + file.quests)))
        bad(BackupCodec.encode(file.copy(logs = file.logs + file.logs.first().copy(id = 2, xp = -5))))
        bad(BackupCodec.encode(file.copy(logs = listOf(file.logs.first().copy(externalId = "rt:1"), file.logs.first().copy(id = 2, externalId = "rt:1")))))
        bad(BackupCodec.encode(file.copy(branches = emptyList())))
    }

    private val rt = """
        {"format":"repertoire-tracker-backup","version":1,"exportedAt":1,
         "pieces":[{"id":1,"composer":"J. S. Bach","title":"Toccata","totalBars":10,"startEpochDay":1}],
         "events":[
           {"p":1,"b":"A","t":100,"d":20000,"k":0,"i":0,"f":0,"to":2,"pm":0,"nm":2},
           {"p":1,"b":"A","t":101,"d":20000,"k":0,"i":1,"f":0,"to":2,"pm":0,"nm":2},
           {"p":1,"b":"B","t":200,"d":20001,"k":0,"i":0,"f":2,"to":3,"pm":2,"nm":3},
           {"p":1,"b":"C","t":300,"d":20002,"k":0,"i":1,"f":2,"to":0,"pm":2,"nm":2},
           {"p":1,"b":"D","t":400,"d":20003,"k":0,"i":1,"f":0,"to":2,"pm":2,"nm":2}
         ]}
    """.trimIndent()

    @Test
    fun repertoireTrackerBatchesBecomeStableFirstTimeActivities() {
        val acts = RepertoireImport.parse(rt)
        // C (a drop) and D (re-learning) contain nothing new and are not credited
        assertEquals(listOf("rt:A", "rt:B"), acts.map { it.externalId })
        assertEquals(2, acts[0].newLearned)
        assertEquals(1, acts[1].newStable)
        assertEquals("J. S. Bach: Toccata", acts[0].pieceTitle)
        assertEquals(4, acts[0].xp(2, 1))
        assertEquals(acts, RepertoireImport.parse(rt)) // stable ids → re-import is idempotent upstream
        try { RepertoireImport.parse("""{"format":"lifequest-backup"}"""); fail() } catch (_: RepertoireImport.NotARepertoireBackup) {}
    }

    @Test
    fun csv() {
        val logs = listOf(ActivityLog(timestamp = 0, epochDay = 0, source = LogSource.QUICK, title = "Séta, \"hosszú\"", branchId = 1, xp = 8, note = "a\nb"))
        val rows = Csv.parse(CsvExporter.activityLog(logs, mapOf(1L to "Fizikai"), ZoneOffset.UTC))
        assertEquals("Séta, \"hosszú\"", rows[1][2])
        assertEquals("Fizikai", rows[1][4])
        assertEquals("a\nb", rows[1][11])
    }
}
