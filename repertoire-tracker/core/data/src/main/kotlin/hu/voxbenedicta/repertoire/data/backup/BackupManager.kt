package hu.voxbenedicta.repertoire.data.backup

import androidx.room.withTransaction
import hu.voxbenedicta.repertoire.data.db.AchievementEntity
import hu.voxbenedicta.repertoire.data.db.AppDatabase
import hu.voxbenedicta.repertoire.data.db.PracticeSessionEntity
import hu.voxbenedicta.repertoire.data.db.RpBlockEntity
import hu.voxbenedicta.repertoire.data.db.RpCycleEntity
import hu.voxbenedicta.repertoire.data.db.RpPieceConfigEntity
import hu.voxbenedicta.repertoire.data.db.RpRecallEntity
import hu.voxbenedicta.repertoire.data.db.RpTemplateEntity
import hu.voxbenedicta.repertoire.domain.backup.RestPauseBackup
import hu.voxbenedicta.repertoire.domain.backup.RpBlockBackup
import hu.voxbenedicta.repertoire.domain.backup.RpCycleBackup
import hu.voxbenedicta.repertoire.domain.backup.RpPieceConfigBackup
import hu.voxbenedicta.repertoire.domain.backup.RpRecallBackup
import hu.voxbenedicta.repertoire.domain.backup.RpTemplateBackup
import hu.voxbenedicta.repertoire.data.db.SessionPieceEntity
import hu.voxbenedicta.repertoire.data.db.toDomain
import hu.voxbenedicta.repertoire.data.db.toEntity
import hu.voxbenedicta.repertoire.data.irz.IrzRepository
import hu.voxbenedicta.repertoire.data.irz.MaterialStore
import hu.voxbenedicta.repertoire.data.media.CoverImageStore
import hu.voxbenedicta.repertoire.data.repo.RepertoireRepository
import hu.voxbenedicta.repertoire.data.settings.SettingsRepository
import hu.voxbenedicta.repertoire.data.util.TimeSource
import hu.voxbenedicta.repertoire.domain.backup.BackupCodec
import hu.voxbenedicta.repertoire.domain.backup.BackupFile
import hu.voxbenedicta.repertoire.domain.export.CsvExporter
import hu.voxbenedicta.repertoire.domain.stats.StatsCalculator
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.time.Instant
import java.time.format.DateTimeFormatter
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream

data class ImportSummary(val pieces: Int, val events: Int, val sessions: Int, val achievements: Int)

data class AutoBackupInfo(val file: File, val createdAt: Long, val sizeBytes: Long)

/**
 * JSON backup / restore, automatic local snapshots and CSV exports.
 * Restoring always writes a safety snapshot of the current data first.
 */
class BackupManager(
    private val db: AppDatabase,
    private val repertoire: RepertoireRepository,
    private val settings: SettingsRepository,
    private val covers: CoverImageStore,
    private val time: TimeSource,
    private val backupDir: File,
    private val appVersion: String,
    /** Called after a restore (the Rest-Pause engine reloads its open cycle). */
    private val afterRestore: (suspend () -> Unit)? = null,
    /** 6.0: scores and recordings, for the full archive. */
    private val materials: MaterialStore? = null,
) {
    private val mutex = Mutex()

    suspend fun createBackup(includeCovers: Boolean = true): BackupFile = withContext(Dispatchers.IO) {
        val pieces = db.pieceDao().getAll().map { it.toDomain() }
        val events = db.eventDao().getAll().map { it.toDomain() }
        val sessions = db.sessionDao().getAllFinished().map { it.toDomain() }
        val achievements = db.achievementDao().getAll().map { it.toDomain() }
        val engage = db.engageDao()
        BackupFile(
            exportedAt = time.now(),
            appVersion = appVersion,
            pieces = pieces.map { BackupCodec.toBackup(it, if (includeCovers) covers.readBase64(it.coverPath) else null) },
            events = events.map { BackupCodec.toBackup(it) },
            sessions = sessions.map { BackupCodec.toBackup(it) },
            achievements = achievements.map { BackupCodec.toBackup(it) },
            settings = settings.current,
            journals = engage.getJournals().map { BackupCodec.toBackup(it.toDomain()) },
            reflections = engage.getReflections().map { BackupCodec.toBackup(it.toDomain()) },
            experiences = engage.getExperiences().map { BackupCodec.toBackup(it.toDomain()) },
            feedback = engage.getFeedback().mapNotNull { it.toDomain() }.map { BackupCodec.toBackup(it) },
            discovery = db.discoveryDao().getAll().mapNotNull { it.toDomain() }.map { BackupCodec.toBackup(it) },
            restPause = restPauseBackup(),
            irz = IrzRepository.export(db),
        )
    }

    private suspend fun restPauseBackup(): RestPauseBackup {
        val rp = db.restPauseDao()
        return RestPauseBackup(
            templates = rp.getTemplates().map { RpTemplateBackup(it.id, it.name, it.config, it.createdAt) },
            pieceConfigs = rp.getPieceConfigs().map { RpPieceConfigBackup(it.pieceId, it.config, it.templateId, it.updatedAt) },
            // A cycle open in a sitting is saved as it was last stored; the sitting itself is in the sessions.
            cycles = rp.getCycles().map {
                RpCycleBackup(it.id, it.startedAt, it.updatedAt, it.endedAt, it.epochDay, it.slot, it.status, it.run, it.netPracticeSec, it.restSec, it.pieceRestSec)
            },
            blocks = rp.getAllBlocks().map {
                RpBlockBackup(
                    it.cycleId, it.blockIndex, it.pieceId, it.epochDay, it.signature, it.plannedPracticeSec, it.netPracticeSec, it.restSec,
                    it.segmentsDone, it.segmentsTotal, it.completed, it.concentration, it.fatigue,
                )
            },
            recalls = rp.getRecalls().map { RpRecallBackup(it.pieceId, it.practiceEpochDay, it.score, it.ratedAt) },
        )
    }

    private suspend fun restoreRestPause(b: RestPauseBackup, pieceIds: Set<Long>) {
        val rp = db.restPauseDao()
        rp.deleteAllRecalls()
        rp.deleteAllBlocks()
        rp.deleteAllCycles()
        rp.deleteAllPieceConfigs()
        rp.deleteAllTemplates()
        rp.insertTemplates(b.templates.map { RpTemplateEntity(it.id, it.name, it.config, it.createdAt) })
        rp.upsertPieceConfigs(b.pieceConfigs.filter { it.pieceId in pieceIds }.map { RpPieceConfigEntity(it.pieceId, it.config, it.templateId, it.updatedAt) })
        rp.insertCycles(
            b.cycles.map {
                RpCycleEntity(it.id, it.startedAt, it.updatedAt, it.endedAt, it.epochDay, it.slot, it.status, it.run, null, it.netPracticeSec, it.restSec, it.pieceRestSec)
            },
        )
        rp.upsertBlocks(
            b.blocks.map {
                RpBlockEntity(
                    it.cycleId, it.blockIndex, it.pieceId, it.epochDay, it.signature, it.plannedPracticeSec, it.netPracticeSec, it.restSec,
                    it.segmentsDone, it.segmentsTotal, it.completed, it.concentration, it.fatigue, 0,
                )
            },
        )
        rp.upsertRecalls(b.recalls.map { RpRecallEntity(it.pieceId, it.practiceEpochDay, it.score.coerceIn(1, 5), it.ratedAt) })
    }

    suspend fun exportJson(out: OutputStream) = withContext(Dispatchers.IO) {
        val text = BackupCodec.encode(createBackup())
        out.bufferedWriter(Charsets.UTF_8).use { it.write(text) }
    }

    /** The backup together with every score, recording and text (ZIP): backup.json + materials/. */
    suspend fun exportArchive(out: OutputStream) = withContext(Dispatchers.IO) {
        val backup = createBackup()
        ZipOutputStream(out.buffered()).use { zip ->
            zip.putNextEntry(ZipEntry(ARCHIVE_JSON))
            zip.write(BackupCodec.encode(backup).toByteArray(Charsets.UTF_8))
            zip.closeEntry()
            // Scores inside are mostly compressed already (PDF, MXL, audio).
            zip.setLevel(java.util.zip.Deflater.BEST_SPEED)
            for (name in backup.irz.materials.mapNotNull { it.fileName }.distinct()) {
                if (materials?.exists(name) != true) continue
                zip.putNextEntry(ZipEntry(ARCHIVE_FILES + name))
                materials.file(name).inputStream().use { it.copyTo(zip) }
                zip.closeEntry()
            }
        }
    }

    /**
     * Replaces all data with the backup's content: a JSON backup or a full archive, told apart by
     * their first bytes. Throws BackupFormatException on bad input.
     */
    suspend fun importJson(input: InputStream, restoreSettings: Boolean = true): ImportSummary {
        val file = withContext(Dispatchers.IO) {
            val s = input.buffered()
            s.mark(4)
            val zip = s.read() == 'P'.code && s.read() == 'K'.code
            s.reset()
            if (zip) readArchive(s) else BackupCodec.decode(s.bufferedReader(Charsets.UTF_8).use { it.readText() })
        }
        return restore(file, restoreSettings)
    }

    private fun readArchive(input: InputStream): BackupFile {
        var file: BackupFile? = null
        try {
            ZipInputStream(input).use { zip ->
                while (true) {
                    val e = zip.nextEntry ?: break
                    when {
                        e.name == ARCHIVE_JSON -> file = BackupCodec.decode(zip.readBytes().toString(Charsets.UTF_8)).also { BackupCodec.validate(it) }
                        // Files are only taken after a valid backup.json; names that are not ours are skipped.
                        file != null && e.name.startsWith(ARCHIVE_FILES) -> materials?.restore(e.name.removePrefix(ARCHIVE_FILES), zip)
                    }
                }
            }
        } catch (e: java.util.zip.ZipException) {
            throw hu.voxbenedicta.repertoire.domain.backup.BackupFormatException("The archive is damaged")
        }
        return file ?: throw hu.voxbenedicta.repertoire.domain.backup.BackupFormatException("The archive has no backup in it")
    }

    suspend fun restore(file: BackupFile, restoreSettings: Boolean = true): ImportSummary = mutex.withLock {
        BackupCodec.validate(file)
        // Safety net: snapshot of the current state before anything is replaced.
        if (db.pieceDao().count() > 0) writeAutoBackupLocked(prefix = "pre-restore")
        val oldCovers = db.pieceDao().getAll().mapNotNull { it.coverPath }
        withContext(Dispatchers.IO) {
            db.withTransaction {
                val engage = db.engageDao()
                db.discoveryDao().deleteAll()
                engage.deleteAllFeedback()
                engage.deleteAllExperiences()
                engage.deleteAllReflections()
                engage.deleteAllJournals()
                db.achievementDao().deleteAll()
                db.sessionDao().deleteAll()
                db.eventDao().deleteAll()
                db.pieceDao().deleteAll()

                val pieces = file.pieces.map { BackupCodec.fromBackup(it, covers.writeBase64(it.coverJpegBase64)) }
                db.pieceDao().insertAll(pieces.map { it.toEntity() })
                db.eventDao().insertAll(file.events.map { BackupCodec.fromBackup(it).toEntity() })
                val sessions = file.sessions.map { BackupCodec.fromBackup(it) }
                db.sessionDao().insertAll(
                    sessions.map {
                        PracticeSessionEntity(it.id, it.startedAt, it.endedAt, it.epochDay, it.mode.name, it.totalSeconds, it.note, active = false, origin = it.origin.name)
                    },
                )
                db.sessionDao().upsertPieces(
                    sessions.flatMap { s -> s.pieces.map { SessionPieceEntity(s.id, it.pieceId, it.seconds) } },
                )
                db.achievementDao().insertAll(
                    file.achievements.map { AchievementEntity(it.key, it.unlockedAt, null, it.pieceId) },
                )
                val pieceIds = pieces.map { it.id }.toSet()
                val sessionIds = sessions.map { it.id }.toSet()
                engage.insertJournals(file.journals.map { BackupCodec.fromBackup(it).toEntity() })
                engage.insertReflections(file.reflections.map { BackupCodec.fromBackup(it, pieceIds, sessionIds).toEntity() })
                engage.insertExperiences(file.experiences.map { BackupCodec.fromBackup(it, pieceIds).toEntity() })
                engage.insertFeedbacks(file.feedback.mapNotNull { BackupCodec.fromBackup(it, pieceIds)?.toEntity() })
                db.discoveryDao().insertAll(file.discovery.mapNotNull { BackupCodec.fromBackup(it)?.toEntity() })
                restoreRestPause(file.restPause, pieceIds)
                IrzRepository.replace(db, file.irz, pieceIds)
            }
            oldCovers.forEach { covers.delete(it) }
            covers.prune(db.pieceDao().getAll().mapNotNull { it.coverPath }.toSet())
        }
        repertoire.clearUndo()
        if (restoreSettings) file.settings?.let { settings.replace(it) }
        afterRestore?.invoke()
        ImportSummary(file.pieces.size, file.events.size, file.sessions.size, file.achievements.size)
    }

    // ---- Automatic local snapshots ------------------------------------------------------

    /** Writes a snapshot if the last one is older than [AUTO_INTERVAL_MS] (or [force]). */
    suspend fun autoBackupIfDue(force: Boolean = false): File? = mutex.withLock {
        if (!force && !settings.current.autoBackupEnabled) return@withLock null
        val last = settings.getLong(KEY_LAST_AUTO, 0L)
        if (!force && time.now() - last < AUTO_INTERVAL_MS) return@withLock null
        if (db.pieceDao().count() == 0) return@withLock null
        writeAutoBackupLocked(prefix = "auto")
    }

    private suspend fun writeAutoBackupLocked(prefix: String): File = withContext(Dispatchers.IO) {
        backupDir.mkdirs()
        val stamp = DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss").format(Instant.ofEpochMilli(time.now()).atZone(time.zone()))
        val file = File(backupDir, "$prefix-$stamp.json")
        val tmp = File(backupDir, "${file.name}.tmp")
        tmp.writeText(BackupCodec.encode(createBackup()), Charsets.UTF_8)
        if (!tmp.renameTo(file)) {
            file.writeText(tmp.readText()); tmp.delete()
        }
        settings.putLong(KEY_LAST_AUTO, time.now())
        pruneAutoBackups()
        file
    }

    private fun pruneAutoBackups() {
        val files = backupDir.listFiles { f -> f.name.endsWith(".json") }?.sortedByDescending { it.lastModified() } ?: return
        files.drop(MAX_AUTO_BACKUPS).forEach { it.delete() }
    }

    fun listAutoBackups(): List<AutoBackupInfo> =
        (backupDir.listFiles { f -> f.name.endsWith(".json") } ?: emptyArray())
            .sortedByDescending { it.lastModified() }
            .map { AutoBackupInfo(it, it.lastModified(), it.length()) }

    fun lastAutoBackupAt(): Long? = settings.getLong(KEY_LAST_AUTO, 0L).takeIf { it > 0 }

    suspend fun restoreAutoBackup(file: File): ImportSummary {
        val text = withContext(Dispatchers.IO) { file.readText(Charsets.UTF_8) }
        return restore(BackupCodec.decode(text), restoreSettings = false)
    }

    // ---- CSV ------------------------------------------------------------------------------

    suspend fun exportRepertoireCsv(out: OutputStream) = withContext(Dispatchers.IO) {
        val pieces = db.pieceDao().getAll().map { it.toDomain() }
        val seconds = StatsCalculator.practiceSecondsByPiece(db.sessionDao().getAllFinished().map { it.toDomain() })
        out.writeUtf8(CsvExporter.repertoire(pieces, seconds, time.zone()))
    }

    suspend fun exportPracticeCsv(out: OutputStream) = withContext(Dispatchers.IO) {
        val names = pieceNames()
        val sessions = db.sessionDao().getAllFinished().map { it.toDomain() }
        out.writeUtf8(CsvExporter.practiceLog(sessions, names, time.zone()))
    }

    suspend fun exportProgressCsv(out: OutputStream) = withContext(Dispatchers.IO) {
        val names = pieceNames()
        val events = db.eventDao().getAll().map { it.toDomain() }
        out.writeUtf8(CsvExporter.progressLog(events, names, time.zone()))
    }

    suspend fun exportJournalCsv(out: OutputStream) = withContext(Dispatchers.IO) {
        val engage = db.engageDao()
        out.writeUtf8(
            CsvExporter.journal(
                engage.getJournals().map { it.toDomain() },
                engage.getReflections().map { it.toDomain() },
                engage.getExperiences().map { it.toDomain() },
                pieceNames(),
                time.zone(),
            ),
        )
    }

    private suspend fun pieceNames(): Map<Long, String> =
        db.pieceDao().getAll().associate { it.id to "${it.composer}: ${it.title}" + if (it.movement.isBlank()) "" else " – ${it.movement}" }

    private fun OutputStream.writeUtf8(text: String) = bufferedWriter(Charsets.UTF_8).use { it.write(text) }

    companion object {
        const val AUTO_INTERVAL_MS = 12L * 60 * 60 * 1000
        const val MAX_AUTO_BACKUPS = 10
        const val ARCHIVE_JSON = "backup.json"
        const val ARCHIVE_FILES = "materials/"
        private const val KEY_LAST_AUTO = "backup.lastAuto"
    }
}
