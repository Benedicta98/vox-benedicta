package hu.voxbenedicta.repertoire.data.repo

import androidx.room.withTransaction
import hu.voxbenedicta.repertoire.data.db.AchievementEntity
import hu.voxbenedicta.repertoire.data.db.AppDatabase
import hu.voxbenedicta.repertoire.data.db.toDomain
import hu.voxbenedicta.repertoire.data.db.toEntity
import hu.voxbenedicta.repertoire.data.session.SessionSummary
import hu.voxbenedicta.repertoire.data.settings.SettingsRepository
import hu.voxbenedicta.repertoire.data.util.TimeSource
import hu.voxbenedicta.repertoire.domain.engage.FeedbackAction
import hu.voxbenedicta.repertoire.domain.engage.MusicalExperience
import hu.voxbenedicta.repertoire.domain.engage.PieceJournal
import hu.voxbenedicta.repertoire.domain.engage.RecFeedback
import hu.voxbenedicta.repertoire.domain.engage.RecType
import hu.voxbenedicta.repertoire.domain.engage.Reflection
import hu.voxbenedicta.repertoire.domain.engage.SessionReport
import hu.voxbenedicta.repertoire.domain.engage.SessionReporter
import hu.voxbenedicta.repertoire.domain.milestone.Achievement
import hu.voxbenedicta.repertoire.domain.milestone.EngagementRules
import hu.voxbenedicta.repertoire.domain.milestone.Markers
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.xp.LevelSystem
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/**
 * The 2.0 motivation engine's storage: piece journals, optional reflections, shared
 * musical experiences, suggestion feedback, and achievements that are evaluated when a
 * session ends or an experience is documented.
 */
class EngagementRepository(
    private val db: AppDatabase,
    private val settings: SettingsRepository,
    private val time: TimeSource,
) {
    private val dao = db.engageDao()
    private val achievementDao = db.achievementDao()
    private val service = AchievementService(db, time)
    private val mutex = Mutex()

    val reflections: Flow<List<Reflection>> = dao.observeReflections().map { l -> l.map { it.toDomain() } }.flowOn(Dispatchers.Default)
    val experiences: Flow<List<MusicalExperience>> = dao.observeExperiences().map { l -> l.map { it.toDomain() } }.flowOn(Dispatchers.Default)
    /** Pieces with a documented performance (feeds the Mythic card rarity). */
    val performedPieces: Flow<Set<Long>> = dao.observePerformedPieceIds().map { it.toSet() }
    val feedback: Flow<List<RecFeedback>> = dao.observeFeedback().map { l -> l.mapNotNull { it.toDomain() } }.flowOn(Dispatchers.Default)
    val sessionCounts: Flow<Map<Long, Int>> = dao.observeSessionCounts().map { l -> l.associate { it.pieceId to it.n } }

    fun journal(pieceId: Long): Flow<PieceJournal?> = dao.observeJournal(pieceId).map { it?.toDomain() }

    suspend fun saveJournal(journal: PieceJournal) {
        val j = journal.copy(why = journal.why.trim(), love = journal.love.trim(), experience = journal.experience.trim(), updatedAt = time.now())
        if (j.isEmpty) dao.deleteJournal(j.pieceId) else dao.upsertJournal(j.toEntity())
    }

    /** Saves (or replaces) the optional reflection of a session. Empty reflections are not stored. */
    suspend fun saveReflection(reflection: Reflection): Long? = mutex.withLock {
        val existing = reflection.sessionId?.let { dao.reflectionForSession(it) }
        val now = time.now()
        val r = reflection.copy(
            id = existing?.id ?: reflection.id,
            discovered = reflection.discovered.trim(),
            feeling = reflection.feeling.trim(),
            timestamp = existing?.timestamp ?: now,
            epochDay = existing?.epochDay ?: time.dayOf(now).toEpochDay(),
        )
        when {
            r.isEmpty && r.id != 0L -> { dao.deleteReflection(r.id); null }
            r.isEmpty -> null
            r.id != 0L -> { dao.updateReflection(r.toEntity()); r.id }
            else -> dao.insertReflection(r.toEntity())
        }
    }

    suspend fun deleteReflection(id: Long) = dao.deleteReflection(id)

    suspend fun reflectionForSession(sessionId: Long): Reflection? = dao.reflectionForSession(sessionId)?.toDomain()

    /** Documents a shared musical experience; returns newly unlocked achievements. */
    suspend fun saveExperience(e: MusicalExperience): List<Achievement> = mutex.withLock {
        db.withTransaction {
            val entity = e.copy(title = e.title.trim(), people = e.people.trim(), note = e.note.trim(), createdAt = if (e.createdAt == 0L) time.now() else e.createdAt).toEntity()
            if (e.id == 0L) dao.insertExperience(entity) else dao.updateExperience(entity)
            evaluateLocked(markers = emptyList())
        }
    }

    suspend fun deleteExperience(id: Long) = dao.deleteExperience(id)

    suspend fun recordFeedback(type: RecType, pieceId: Long?, action: FeedbackAction) {
        dao.insertFeedback(RecFeedback(0, type, pieceId, action, time.now()).toEntity())
    }

    /** "Reset what the suggestions learned": forgets every accepted / set-aside signal. */
    suspend fun resetLearning() = dao.deleteAllFeedback()

    /**
     * Called when a session was saved: records "coming back" markers and unlocks any
     * achievement the session completed. Returns the new achievements.
     */
    suspend fun evaluateAfterSession(summary: SessionSummary): List<Achievement> = mutex.withLock {
        if (!summary.saved) return@withLock emptyList()
        db.withTransaction {
            val keys = achievementDao.getAll().map { it.key }.toSet()
            val pieces = db.pieceDao().getAll().map { it.toDomain() }.associateBy { it.id }
            val at = summary.startedAt.takeIf { it > 0 } ?: time.now()
            val markers = LinkedHashSet<String>()
            // A real practice block (not just an opened screen) counts as coming back.
            val main = summary.pieceSeconds.filterValues { it >= EngagementRules.FREE_PLAY_SECONDS }.keys
            if (summary.totalSeconds >= 5 * 60 || summary.newLearned + summary.newStable > 0) {
                markers += service.returnMarkers(null, at, summary.sessionId, progressed = false, keys = keys)
            }
            for (id in main) {
                markers += service.returnMarkers(pieces[id], at, summary.sessionId, progressed = false, keys = keys)
                    .filter { it.startsWith(Markers.OLD_FRIEND) }
            }
            evaluateLocked(markers.toList())
        }
    }

    /** Achievements outside a session (6.0: after documenting musical growth). */
    suspend fun evaluate(): List<Achievement> = mutex.withLock { db.withTransaction { evaluateLocked(emptyList()) } }

    private suspend fun evaluateLocked(markers: List<String>): List<Achievement> {
        val now = time.now()
        val keys = achievementDao.getAll().map { it.key }.toSet()
        val fresh = markers.filter { it !in keys }
        val pieces = db.pieceDao().getAll().map { it.toDomain() }
        val current = settings.current
        val level = LevelSystem.levelFor(current.xpRules.totalXp(pieces) + XpLedger.total(db, current.xpRules)).level
        val new = service.newlySatisfied(pieces, level, keys + fresh, current.bridgingEnabled, now, irz = true)
        val rows = fresh.map { m ->
            AchievementEntity(m, now, null, m.substringAfterLast(':').toLongOrNull()?.takeIf { !m.startsWith(Markers.RETURN) })
        } + new.map { AchievementEntity(it.storageKey, now, null, null) }
        if (rows.isNotEmpty()) achievementDao.insertAll(rows)
        return new
    }

    suspend fun facts(pieces: List<hu.voxbenedicta.repertoire.domain.model.Piece>, level: Int, keys: Set<String>) =
        service.facts(pieces, level, keys, time.now(), irz = true)

    suspend fun allEvents(): List<hu.voxbenedicta.repertoire.domain.model.ProgressEvent> =
        db.eventDao().getAll().map { it.toDomain() }

    suspend fun allSessions(): List<hu.voxbenedicta.repertoire.domain.model.PracticeSession> =
        db.sessionDao().getAllFinished().map { it.toDomain() }

    /** The end-of-practice reward summary for a saved session. */
    suspend fun buildReport(summary: SessionSummary, mode: SessionMode, extraAchievements: List<Achievement>, practiceXp: Int = 0): SessionReport {
        val events = db.eventDao().getForSession(summary.sessionId).map { it.toDomain() }
        val batches = events.map { it.batchId }.toSet()
        val unlocked = achievementDao.getAll().map { it.toDomain() }.filter { it.batchId != null && it.batchId in batches }
        val extra = extraAchievements.map { hu.voxbenedicta.repertoire.domain.model.UnlockedAchievement(it.storageKey, time.now(), null, null) }
        val pieces = db.pieceDao().getAll().map { it.toDomain() }
        return SessionReporter.build(
            sessionId = summary.sessionId,
            mode = mode,
            origin = summary.origin,
            totalSeconds = summary.totalSeconds,
            pieceSeconds = summary.pieceSeconds,
            events = events,
            piecesNow = pieces,
            rules = settings.current.xpRules,
            unlockedInSession = unlocked + extra,
            saved = summary.saved,
            performedPieces = db.engageDao().performedPieceIds().toSet(),
            bridging = settings.current.bridgingEnabled,
            practiceXp = practiceXp,
            practiceXpTotal = XpLedger.total(db, settings.current.xpRules),
        )
    }
}
