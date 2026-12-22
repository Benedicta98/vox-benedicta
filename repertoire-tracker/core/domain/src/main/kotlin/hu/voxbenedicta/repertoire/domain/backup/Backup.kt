package hu.voxbenedicta.repertoire.domain.backup

import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.domain.engage.ExperienceKind
import hu.voxbenedicta.repertoire.domain.engage.FeedbackAction
import hu.voxbenedicta.repertoire.domain.engage.MusicalExperience
import hu.voxbenedicta.repertoire.domain.engage.PieceJournal
import hu.voxbenedicta.repertoire.domain.engage.RecFeedback
import hu.voxbenedicta.repertoire.domain.engage.RecType
import hu.voxbenedicta.repertoire.domain.engage.Reflection
import hu.voxbenedicta.repertoire.domain.engage.ReflectionTag
import hu.voxbenedicta.repertoire.domain.engage.SessionOrigin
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
    // ---- version 2 ----
    val journals: List<JournalBackup> = emptyList(),
    val reflections: List<ReflectionBackup> = emptyList(),
    val experiences: List<ExperienceBackup> = emptyList(),
    val feedback: List<FeedbackBackup> = emptyList(),
    // ---- version 3 ----
    val discovery: List<DiscoveryFeedbackBackup> = emptyList(),
    // ---- version 4 ----
    val restPause: RestPauseBackup = RestPauseBackup(),
    // ---- version 5 ----
    val irz: hu.voxbenedicta.repertoire.domain.irz.IrzBackup = hu.voxbenedicta.repertoire.domain.irz.IrzBackup(),
) {
    companion object {
        const val FORMAT = "repertoire-tracker-backup"
        /**
         * 2: journals, reflections, experiences, suggestion feedback, favourites, eras, session origin.
         * 3: score links on pieces, Music Discovery feedback.
         * 4: Rest-Pause practice (templates, per-piece shapes, cycles, blocks, recall ratings).
         * 5: IRZ (levels, sections, materials, evidence, activities, creations, knowledge, projects, rewards).
         */
        const val CURRENT_VERSION = 5
    }
}

/** Rest-Pause data, stored as in the database ([RpCycleBackup.run] is the timer state as JSON). */
@Serializable
data class RestPauseBackup(
    val templates: List<RpTemplateBackup> = emptyList(),
    val pieceConfigs: List<RpPieceConfigBackup> = emptyList(),
    val cycles: List<RpCycleBackup> = emptyList(),
    val blocks: List<RpBlockBackup> = emptyList(),
    val recalls: List<RpRecallBackup> = emptyList(),
)

@Serializable
data class RpTemplateBackup(val id: Long, val name: String, val config: String, val createdAt: Long)

@Serializable
data class RpPieceConfigBackup(val pieceId: Long, val config: String, val templateId: Long? = null, val updatedAt: Long = 0)

@Serializable
data class RpCycleBackup(
    val id: Long,
    val startedAt: Long,
    val updatedAt: Long,
    val endedAt: Long? = null,
    val epochDay: Long,
    val slot: String,
    val status: String,
    val run: String,
    val netPracticeSec: Long = 0,
    val restSec: Long = 0,
    val pieceRestSec: Long = 0,
)

@Serializable
data class RpBlockBackup(
    val cycleId: Long,
    val blockIndex: Int,
    val pieceId: Long,
    val epochDay: Long,
    val signature: String,
    val plannedPracticeSec: Long,
    val netPracticeSec: Long,
    val restSec: Long,
    val segmentsDone: Int,
    val segmentsTotal: Int,
    val completed: Boolean,
    val concentration: Int? = null,
    val fatigue: Int? = null,
)

@Serializable
data class RpRecallBackup(val pieceId: Long, val practiceEpochDay: Long, val score: Int, val ratedAt: Long = 0)

@Serializable
data class JournalBackup(
    val pieceId: Long,
    val why: String = "",
    val love: String = "",
    val experience: String = "",
    val updatedAt: Long = 0,
)

@Serializable
data class ReflectionBackup(
    val id: Long,
    val sessionId: Long? = null,
    val pieceId: Long? = null,
    val timestamp: Long,
    val epochDay: Long,
    val tags: String = "",
    val discovered: String = "",
    val feeling: String = "",
    val memorable: Boolean = false,
)

@Serializable
data class ExperienceBackup(
    val id: Long,
    val kind: String,
    val epochDay: Long,
    val title: String,
    val people: String = "",
    val note: String = "",
    val pieceId: Long? = null,
    val createdAt: Long = 0,
)

@Serializable
data class FeedbackBackup(
    val type: String,
    val pieceId: Long? = null,
    val action: String,
    val timestamp: Long,
)

@Serializable
data class DiscoveryFeedbackBackup(
    val workKey: String,
    val composer: String = "",
    val era: String? = null,
    val genres: List<String> = emptyList(),
    val instrumentation: String = "OTHER",
    val popularity: String? = null,
    val action: String,
    val timestamp: Long,
)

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
    val favorite: Boolean = false,
    val era: String? = null,
    val sourceUrl: String? = null,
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
    val origin: String = "SELF",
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
        // An enum value from a newer app becomes the field's default instead of failing the restore.
        coerceInputValues = true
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
        for (j in file.journals) {
            if (j.pieceId !in ids) throw BackupFormatException("Journal refers to unknown piece ${j.pieceId}")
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
        favorite = piece.favorite,
        era = piece.era?.name,
        sourceUrl = piece.sourceUrl,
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
        favorite = p.favorite,
        era = Era.parse(p.era),
        sourceUrl = p.sourceUrl?.takeIf { it.startsWith("https://") || it.startsWith("http://") },
    )

    fun toBackup(f: hu.voxbenedicta.repertoire.domain.discovery.DiscoveryFeedback) = DiscoveryFeedbackBackup(
        workKey = f.workKey, composer = f.composer, era = f.era?.name, genres = f.genres.map { it.name },
        instrumentation = f.instrumentation.name, popularity = f.popularity?.name, action = f.action.name, timestamp = f.timestamp,
    )

    /** Null for unknown actions (a newer app's backup) — skipped rather than failing the restore. */
    fun fromBackup(f: DiscoveryFeedbackBackup): hu.voxbenedicta.repertoire.domain.discovery.DiscoveryFeedback? {
        val action = hu.voxbenedicta.repertoire.domain.discovery.DiscoveryAction.entries.firstOrNull { it.name == f.action } ?: return null
        if (f.workKey.isBlank()) return null
        return hu.voxbenedicta.repertoire.domain.discovery.DiscoveryFeedback(
            workKey = f.workKey,
            composer = f.composer,
            era = Era.parse(f.era),
            genres = f.genres.mapNotNull { g -> hu.voxbenedicta.repertoire.domain.discovery.Genre.entries.firstOrNull { it.name == g } }.toSet(),
            instrumentation = hu.voxbenedicta.repertoire.domain.discovery.Instrumentation.entries.firstOrNull { it.name == f.instrumentation }
                ?: hu.voxbenedicta.repertoire.domain.discovery.Instrumentation.OTHER,
            action = action,
            timestamp = f.timestamp,
            popularity = hu.voxbenedicta.repertoire.domain.discovery.Popularity.entries.firstOrNull { it.name == f.popularity },
        )
    }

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
        s.origin.name,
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
        origin = SessionOrigin.parse(s.origin),
    )

    fun toBackup(a: UnlockedAchievement) = AchievementBackup(a.key, a.unlockedAt, a.pieceId)

    fun fromBackup(a: AchievementBackup) = UnlockedAchievement(a.key, a.unlockedAt, null, a.pieceId)

    fun toBackup(j: PieceJournal) = JournalBackup(j.pieceId, j.why, j.love, j.experience, j.updatedAt)

    fun fromBackup(j: JournalBackup) = PieceJournal(j.pieceId, j.why, j.love, j.experience, j.updatedAt)

    fun toBackup(r: Reflection) = ReflectionBackup(
        r.id, r.sessionId, r.pieceId, r.timestamp, r.epochDay, ReflectionTag.encode(r.tags), r.discovered, r.feeling, r.memorable,
    )

    /** Unknown pieces or sessions become "none" rather than failing the whole restore. */
    fun fromBackup(r: ReflectionBackup, pieceIds: Set<Long>, sessionIds: Set<Long>) = Reflection(
        id = r.id,
        sessionId = r.sessionId?.takeIf { it in sessionIds },
        pieceId = r.pieceId?.takeIf { it in pieceIds },
        timestamp = r.timestamp,
        epochDay = r.epochDay,
        tags = ReflectionTag.parseSet(r.tags),
        discovered = r.discovered,
        feeling = r.feeling,
        memorable = r.memorable,
    )

    fun toBackup(e: MusicalExperience) = ExperienceBackup(e.id, e.kind.name, e.epochDay, e.title, e.people, e.note, e.pieceId, e.createdAt)

    fun fromBackup(e: ExperienceBackup, pieceIds: Set<Long>) = MusicalExperience(
        id = e.id,
        kind = ExperienceKind.parse(e.kind),
        epochDay = e.epochDay,
        title = e.title,
        people = e.people,
        note = e.note,
        pieceId = e.pieceId?.takeIf { it in pieceIds },
        createdAt = e.createdAt,
    )

    fun toBackup(f: RecFeedback) = FeedbackBackup(f.type.name, f.pieceId, f.action.name, f.timestamp)

    fun fromBackup(f: FeedbackBackup, pieceIds: Set<Long>): RecFeedback? {
        val type = RecType.entries.firstOrNull { it.name == f.type } ?: return null
        val action = FeedbackAction.entries.firstOrNull { it.name == f.action } ?: return null
        return RecFeedback(0, type, f.pieceId?.takeIf { it in pieceIds }, action, f.timestamp)
    }
}
