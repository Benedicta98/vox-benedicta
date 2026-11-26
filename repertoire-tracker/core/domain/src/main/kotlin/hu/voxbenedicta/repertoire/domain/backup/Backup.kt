package hu.voxbenedicta.repertoire.domain.backup

import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.model.PracticeSession
import hu.voxbenedicta.repertoire.domain.model.ProgressEvent
import hu.voxbenedicta.repertoire.domain.model.ProgressTarget
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.model.SessionPieceTime
import hu.voxbenedicta.repertoire.domain.model.UnlockedAchievement
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json

@Serializable
data class BackupFile(
    val format: String = FORMAT,
    val version: Int = CURRENT_VERSION,
    val exportedAt: Long,
    val appVersion: String = "",
    val pieces: List<PieceBackup> = emptyList(),
    val events: List<EventBackup> = emptyList(),
    val sessions: List<SessionBackup> = emptyList(),
    val achievements: List<AchievementBackup> = emptyList(),
    val settings: AppSettings? = null,
) {
    companion object {
        const val FORMAT = "repertoire-tracker-backup"
        const val CURRENT_VERSION = 1
    }
}

@Serializable
data class PieceBackup(
    val id: Long,
    val composer: String,
    val title: String,
    val movement: String = "",
    val totalBars: Int,
    val targetTempo: Int? = null,
    val difficulty: Int? = null,
    val notes: String = "",
    val category: String = PieceCategory.ACTIVE.name,
    val startEpochDay: Long,
    val archived: Boolean = false,
    val createdAt: Long = 0,
    val updatedAt: Long = 0,
    val lastPracticedAt: Long? = null,
    val completedAt: Long? = null,
    val sortOrder: Int = 0,
    val bars: String = "",
    val barMax: String = "",
    val transitions: String = "",
    val transitionMax: String = "",
    /** Cover image as base64 JPEG (optional). */
    val coverJpegBase64: String? = null,
)

@Serializable
data class EventBackup(
    @SerialName("p") val pieceId: Long,
    @SerialName("b") val batchId: String,
    @SerialName("t") val timestamp: Long,
    @SerialName("d") val epochDay: Long,
    @SerialName("k") val target: Int,
    @SerialName("i") val index: Int,
    @SerialName("f") val fromLevel: Int,
    @SerialName("to") val toLevel: Int,
    @SerialName("pm") val prevMax: Int,
    @SerialName("nm") val newMax: Int,
    @SerialName("s") val sessionId: Long? = null,
)

@Serializable
data class SessionBackup(
    val id: Long,
    val startedAt: Long,
    val endedAt: Long? = null,
    val epochDay: Long,
    val mode: String = SessionMode.FOCUS.name,
    val totalSeconds: Long,
    val note: String = "",
    val pieces: List<SessionPieceBackup> = emptyList(),
)

@Serializable
data class SessionPieceBackup(val pieceId: Long, val seconds: Long)

@Serializable
data class AchievementBackup(
    val key: String,
    val unlockedAt: Long,
    val pieceId: Long? = null,
)

class BackupFormatException(message: String, cause: Throwable? = null) : Exception(message, cause)

object BackupCodec {
    val json: Json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        explicitNulls = false
        prettyPrint = false
    }

    fun encode(file: BackupFile): String = json.encodeToString(BackupFile.serializer(), file)

    /** Parses and validates a backup. Throws [BackupFormatException] for anything unusable. */
    fun decode(text: String): BackupFile {
        val file = try {
            json.decodeFromString(BackupFile.serializer(), text)
        } catch (e: SerializationException) {
            throw BackupFormatException("Not a valid backup file", e)
        } catch (e: IllegalArgumentException) {
            throw BackupFormatException("Not a valid backup file", e)
        }
        validate(file)
        return file
    }

    fun validate(file: BackupFile) {
        if (file.format != BackupFile.FORMAT) throw BackupFormatException("Unknown format: ${file.format}")
        if (file.version > BackupFile.CURRENT_VERSION) {
            throw BackupFormatException("Backup version ${file.version} is newer than supported (${BackupFile.CURRENT_VERSION})")
        }
        val ids = HashSet<Long>()
        for (p in file.pieces) {
            if (!ids.add(p.id)) throw BackupFormatException("Duplicate piece id ${p.id}")
            if (p.totalBars !in 1..Piece.MAX_BARS) throw BackupFormatException("Invalid bar count for piece ${p.id}")
        }
        for (e in file.events) {
            if (e.pieceId !in ids) throw BackupFormatException("Event refers to unknown piece ${e.pieceId}")
        }
        for (s in file.sessions) for (sp in s.pieces) {
            if (sp.pieceId !in ids) throw BackupFormatException("Session refers to unknown piece ${sp.pieceId}")
        }
    }

    // ---- Mapping helpers -------------------------------------------------------------

    fun toBackup(piece: Piece, coverBase64: String?): PieceBackup = PieceBackup(
        id = piece.id,
        composer = piece.composer,
        title = piece.title,
        movement = piece.movement,
        totalBars = piece.totalBars,
        targetTempo = piece.targetTempo,
        difficulty = piece.difficulty,
        notes = piece.notes,
        category = piece.category.name,
        startEpochDay = piece.startEpochDay,
        archived = piece.archived,
        createdAt = piece.createdAt,
        updatedAt = piece.updatedAt,
        lastPracticedAt = piece.lastPracticedAt,
        completedAt = piece.completedAt,
        sortOrder = piece.sortOrder,
        bars = piece.progress.bars.encode(),
        barMax = piece.progress.barMax.encode(),
        transitions = piece.progress.transitions.encode(),
        transitionMax = piece.progress.transitionMax.encode(),
        coverJpegBase64 = coverBase64,
    )

    fun fromBackup(p: PieceBackup, coverPath: String?): Piece = Piece(
        id = p.id,
        composer = p.composer,
        title = p.title,
        movement = p.movement,
        totalBars = p.totalBars,
        targetTempo = p.targetTempo,
        difficulty = p.difficulty?.coerceIn(1, 5),
        coverPath = coverPath,
        notes = p.notes,
        category = PieceCategory.parse(p.category),
        startEpochDay = p.startEpochDay,
        archived = p.archived,
        createdAt = p.createdAt,
        updatedAt = p.updatedAt,
        lastPracticedAt = p.lastPracticedAt,
        completedAt = p.completedAt,
        sortOrder = p.sortOrder,
        progress = PieceProgress.decode(p.totalBars, p.bars, p.barMax, p.transitions, p.transitionMax),
    )

    fun toBackup(e: ProgressEvent) = EventBackup(
        e.pieceId, e.batchId, e.timestamp, e.epochDay, e.target.code, e.index,
        e.fromLevel, e.toLevel, e.prevMax, e.newMax, e.sessionId,
    )

    fun fromBackup(e: EventBackup) = ProgressEvent(
        pieceId = e.pieceId,
        batchId = e.batchId,
        timestamp = e.timestamp,
        epochDay = e.epochDay,
        target = ProgressTarget.fromCode(e.target),
        index = e.index,
        fromLevel = e.fromLevel.coerceIn(0, BarState.MAX_LEVEL),
        toLevel = e.toLevel.coerceIn(0, BarState.MAX_LEVEL),
        prevMax = e.prevMax.coerceIn(0, BarState.MAX_LEVEL),
        newMax = e.newMax.coerceIn(0, BarState.MAX_LEVEL),
        sessionId = e.sessionId,
    )

    fun toBackup(s: PracticeSession) = SessionBackup(
        s.id, s.startedAt, s.endedAt, s.epochDay, s.mode.name, s.totalSeconds, s.note,
        s.pieces.map { SessionPieceBackup(it.pieceId, it.seconds) },
    )

    fun fromBackup(s: SessionBackup) = PracticeSession(
        id = s.id,
        startedAt = s.startedAt,
        endedAt = s.endedAt ?: (s.startedAt + s.totalSeconds * 1000),
        epochDay = s.epochDay,
        mode = SessionMode.parse(s.mode),
        totalSeconds = s.totalSeconds.coerceAtLeast(0),
        note = s.note,
        pieces = s.pieces.map { SessionPieceTime(it.pieceId, it.seconds.coerceAtLeast(0)) },
    )

    fun toBackup(a: UnlockedAchievement) = AchievementBackup(a.key, a.unlockedAt, a.pieceId)

    fun fromBackup(a: AchievementBackup) = UnlockedAchievement(a.key, a.unlockedAt, null, a.pieceId)
}
