package hu.voxbenedicta.repertoire.data.repo

import androidx.room.withTransaction
import hu.voxbenedicta.repertoire.data.db.AchievementEntity
import hu.voxbenedicta.repertoire.data.db.AppDatabase
import hu.voxbenedicta.repertoire.data.db.ProgressEventEntity
import hu.voxbenedicta.repertoire.data.db.toDomain
import hu.voxbenedicta.repertoire.data.db.toEntity
import hu.voxbenedicta.repertoire.data.settings.SettingsRepository
import hu.voxbenedicta.repertoire.data.util.TimeSource
import hu.voxbenedicta.repertoire.domain.milestone.Achievement
import hu.voxbenedicta.repertoire.domain.milestone.Markers
import hu.voxbenedicta.repertoire.domain.milestone.PieceMilestones
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.model.UnlockedAchievement
import hu.voxbenedicta.repertoire.domain.progress.ProgressCommand
import hu.voxbenedicta.repertoire.domain.progress.ProgressDelta
import hu.voxbenedicta.repertoire.domain.progress.ProgressEngine
import hu.voxbenedicta.repertoire.domain.progress.ProgressSnapshot
import hu.voxbenedicta.repertoire.domain.progress.RepertoireTotals
import hu.voxbenedicta.repertoire.domain.xp.LevelInfo
import hu.voxbenedicta.repertoire.domain.xp.LevelSystem
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.util.UUID

/** Fields the user edits in the piece editor. */
data class PieceDraft(
    val id: Long? = null,
    val composer: String,
    val title: String,
    val movement: String = "",
    val totalBars: Int,
    val targetTempo: Int? = null,
    val difficulty: Int? = null,
    val coverPath: String? = null,
    val notes: String = "",
    val category: PieceCategory = PieceCategory.ACTIVE,
    val startEpochDay: Long,
    val favorite: Boolean = false,
    val era: hu.voxbenedicta.repertoire.domain.engage.Era? = null,
    /** Score link (e.g. IMSLP work page). Null on edit keeps the existing link. */
    val sourceUrl: String? = null,
)

/** Everything needed to revert one change batch. */
data class UndoToken(
    val pieceId: Long,
    val batchId: String,
    val snapshot: ProgressSnapshot,
    val previousLastPracticedAt: Long?,
    val previousCompletedAt: Long?,
    val changedCount: Int,
)

data class ChangeResult(
    val token: UndoToken,
    val deltas: List<ProgressDelta>,
    val xpGained: Int,
    val levelBefore: LevelInfo,
    val levelAfter: LevelInfo,
    /** Piece milestones (percent thresholds) reached for the first time by this change. */
    val newPieceMilestones: List<Int>,
    val newAchievements: List<Achievement>,
    val piece: Piece,
) {
    val leveledUp: Boolean get() = levelAfter.level > levelBefore.level
}

class RepertoireRepository(
    private val db: AppDatabase,
    private val settings: SettingsRepository,
    private val time: TimeSource,
) {
    private val pieceDao = db.pieceDao()
    private val eventDao = db.eventDao()
    private val achievementDao = db.achievementDao()
    private val engageDao = db.engageDao()
    private val achievementService = AchievementService(db, time)
    private val mutex = Mutex()

    private val undoStack = ArrayDeque<UndoToken>()
    private val _undoState = MutableStateFlow<List<UndoToken>>(emptyList())

    /** Tokens that can still be undone, newest last. */
    val undoState: StateFlow<List<UndoToken>> = _undoState.asStateFlow()

    val pieces: Flow<List<Piece>> = pieceDao.observeAll()
        .map { list -> list.map { it.toDomain() } }
        .flowOn(Dispatchers.Default)

    val achievements: Flow<List<UnlockedAchievement>> = achievementDao.observeAll()
        .map { list -> list.map { it.toDomain() } }

    fun piece(id: Long): Flow<Piece?> = pieceDao.observeById(id)
        .distinctUntilChanged()
        .map { it?.toDomain() }
        .flowOn(Dispatchers.Default)

    suspend fun getPiece(id: Long): Piece? = pieceDao.getById(id)?.toDomain()

    suspend fun getAllPieces(): List<Piece> = pieceDao.getAll().map { it.toDomain() }

    suspend fun savePiece(draft: PieceDraft): Long = mutex.withLock {
        val now = time.now()
        val bars = draft.totalBars.coerceIn(1, Piece.MAX_BARS)
        val existing = draft.id?.let { pieceDao.getById(it)?.toDomain() }
        if (existing == null) {
            val piece = Piece(
                composer = draft.composer.trim(),
                title = draft.title.trim(),
                movement = draft.movement.trim(),
                totalBars = bars,
                targetTempo = draft.targetTempo,
                difficulty = draft.difficulty?.coerceIn(1, 5),
                coverPath = draft.coverPath,
                notes = draft.notes,
                category = draft.category,
                startEpochDay = draft.startEpochDay,
                createdAt = now,
                updatedAt = now,
                sortOrder = pieceDao.maxSortOrder() + 1,
                progress = PieceProgress.empty(bars),
                favorite = draft.favorite,
                era = draft.era,
                sourceUrl = draft.sourceUrl,
            )
            pieceDao.insert(piece.toEntity())
        } else {
            val resized = existing.progress.resized(bars)
            val stillComplete = resized.bars.countAtLeast(2) == bars
            val updated = existing.copy(
                composer = draft.composer.trim(),
                title = draft.title.trim(),
                movement = draft.movement.trim(),
                totalBars = bars,
                targetTempo = draft.targetTempo,
                difficulty = draft.difficulty?.coerceIn(1, 5),
                coverPath = draft.coverPath,
                notes = draft.notes,
                category = draft.category,
                startEpochDay = draft.startEpochDay,
                updatedAt = now,
                completedAt = if (stillComplete) existing.completedAt ?: now else existing.completedAt,
                progress = resized,
                favorite = draft.favorite,
                era = draft.era,
                sourceUrl = draft.sourceUrl ?: existing.sourceUrl,
            )
            pieceDao.update(updated.toEntity())
            if (bars != existing.totalBars) dropUndo(existing.id)
            existing.id
        }
    }

    suspend fun setArchived(id: Long, archived: Boolean) = pieceDao.setArchived(id, archived, time.now())

    suspend fun setCategory(id: Long, category: PieceCategory) = pieceDao.setCategory(id, category.name, time.now())

    suspend fun touch(id: Long) = pieceDao.touch(id, time.now())

    suspend fun setFavorite(id: Long, favorite: Boolean) = engageDao.setFavorite(id, favorite, time.now())

    /** Deletes the piece with all its history. Returns the cover path so the caller can remove the file. */
    suspend fun deletePiece(id: Long): String? = mutex.withLock {
        db.withTransaction {
            val cover = pieceDao.getById(id)?.coverPath
            achievementDao.deleteForPiece(id)
            pieceDao.delete(id)
            dropUndo(id)
            cover
        }
    }

    /**
     * Applies a bar-map command atomically: updates states, logs the events, awards
     * achievements and returns what changed (or null when nothing changed).
     */
    suspend fun apply(pieceId: Long, command: ProgressCommand, sessionId: Long? = null): ChangeResult? = mutex.withLock {
        val result = db.withTransaction {
            val all = pieceDao.getAll().map { it.toDomain() }
            val piece = all.firstOrNull { it.id == pieceId } ?: return@withTransaction null
            val change = ProgressEngine.apply(piece.progress, command)
            if (change.isEmpty) return@withTransaction null

            val now = time.now()
            val day = time.dayOf(now).toEpochDay()
            val current = settings.current
            val rules = current.xpRules
            val xpBefore = rules.totalXp(all) + hu.voxbenedicta.repertoire.data.restpause.RestPauseLedger.total(db, rules)
            val xpGained = rules.xpFor(change.deltas)
            val levelBefore = LevelSystem.levelFor(xpBefore)
            val levelAfter = LevelSystem.levelFor(xpBefore + xpGained)

            val updatedPiece = piece.copy(progress = change.after, lastPracticedAt = now, updatedAt = now)
            val stats = updatedPiece.stats
            val completedAt = if (stats.isFullyLearned && piece.completedAt == null) now else piece.completedAt
            val finalPiece = updatedPiece.copy(completedAt = completedAt)

            pieceDao.updateProgress(
                id = pieceId,
                bars = change.after.bars.encode(),
                barMax = change.after.barMax.encode(),
                transitions = change.after.transitions.encode(),
                transitionMax = change.after.transitionMax.encode(),
                lastPracticedAt = now,
                completedAt = completedAt,
                updatedAt = now,
            )

            val batchId = UUID.randomUUID().toString()
            eventDao.insertAll(
                change.deltas.map { d ->
                    ProgressEventEntity(
                        pieceId = pieceId, batchId = batchId, timestamp = now, epochDay = day,
                        target = d.target.code, index = d.index, fromLevel = d.fromLevel, toLevel = d.toLevel,
                        prevMax = d.prevMax, newMax = d.newMax, sessionId = sessionId,
                    )
                },
            )

            // Achievements: piece milestones, return markers, then the full rule set.
            val unlockedKeys = achievementDao.getAll().map { it.key }.toSet()
            val newMilestones = PieceMilestones.reached(stats)
                .filter { PieceMilestones.key(pieceId, it) !in unlockedKeys }
            val progressed = change.deltas.any { it.newMax > it.prevMax }
            val markers = if (progressed) {
                achievementService.returnMarkers(piece, now, sessionId ?: -1L, progressed = true, keys = unlockedKeys)
            } else {
                emptyList()
            }
            val keysWithMarkers = unlockedKeys + markers
            val allAfter = all.map { if (it.id == pieceId) finalPiece else it }
            val newAchievements = achievementService.newlySatisfied(allAfter, levelAfter.level, keysWithMarkers, current.bridgingEnabled, now)
            val toInsert = newMilestones.map { AchievementEntity(PieceMilestones.key(pieceId, it), now, batchId, pieceId) } +
                markers.map { AchievementEntity(it, now, batchId, if (it.startsWith(Markers.RETURN)) null else pieceId) } +
                newAchievements.map { AchievementEntity(it.storageKey, now, batchId, null) }
            if (toInsert.isNotEmpty()) achievementDao.insertAll(toInsert)

            val token = UndoToken(
                pieceId = pieceId,
                batchId = batchId,
                snapshot = ProgressSnapshot.of(piece.progress),
                previousLastPracticedAt = piece.lastPracticedAt,
                previousCompletedAt = piece.completedAt,
                changedCount = change.deltas.size,
            )
            ChangeResult(token, change.deltas, xpGained, levelBefore, levelAfter, newMilestones, newAchievements, finalPiece)
        }
        if (result != null) pushUndo(result.token)
        result
    }

    /**
     * Unlocks (silently) every achievement already satisfied by the current data — used after
     * imports or demo data, so trophies reflect documented history without a celebration storm.
     */
    suspend fun reconcileAchievements(): Int = mutex.withLock {
        db.withTransaction {
            val all = pieceDao.getAll().map { it.toDomain() }
            val unlocked = achievementDao.getAll().map { it.key }.toSet()
            val now = time.now()
            val current = settings.current
            val level = LevelSystem.levelFor(current.xpRules.totalXp(all) + hu.voxbenedicta.repertoire.data.restpause.RestPauseLedger.total(db, current.xpRules)).level
            val missing = ArrayList<AchievementEntity>()
            for (p in all) {
                for (t in PieceMilestones.reached(p.stats)) {
                    val key = PieceMilestones.key(p.id, t)
                    if (key !in unlocked) missing += AchievementEntity(key, p.completedAt ?: p.lastPracticedAt ?: now, null, p.id)
                }
            }
            for (a in achievementService.newlySatisfied(all, level, unlocked, current.bridgingEnabled, now)) {
                missing += AchievementEntity(a.storageKey, now, null, null)
            }
            if (missing.isNotEmpty()) achievementDao.insertAll(missing)
            missing.size
        }
    }

    /** Most recent undoable change of the given piece (or of any piece when null). */
    fun latestUndo(pieceId: Long? = null): UndoToken? =
        _undoState.value.lastOrNull { pieceId == null || it.pieceId == pieceId }

    /**
     * Reverts the most recent change of [pieceId]: restores the states, removes the logged
     * events (so XP and statistics go back too) and the achievements it unlocked.
     */
    suspend fun undoLast(pieceId: Long? = null): UndoToken? = mutex.withLock {
        val token = undoStack.lastOrNull { pieceId == null || it.pieceId == pieceId } ?: return@withLock null
        db.withTransaction {
            val s = token.snapshot
            pieceDao.updateProgress(
                id = token.pieceId,
                bars = s.bars.encode(),
                barMax = s.barMax.encode(),
                transitions = s.transitions.encode(),
                transitionMax = s.transitionMax.encode(),
                lastPracticedAt = token.previousLastPracticedAt,
                completedAt = token.previousCompletedAt,
                updatedAt = time.now(),
            )
            eventDao.deleteBatch(token.batchId)
            achievementDao.deleteBatch(token.batchId)
        }
        undoStack.remove(token)
        publishUndo()
        token
    }

    fun clearUndo() {
        undoStack.clear()
        publishUndo()
    }

    private fun pushUndo(token: UndoToken) {
        undoStack.addLast(token)
        while (undoStack.size > MAX_UNDO) undoStack.removeFirst()
        publishUndo()
    }

    private fun dropUndo(pieceId: Long) {
        undoStack.removeAll { it.pieceId == pieceId }
        publishUndo()
    }

    private fun publishUndo() {
        _undoState.value = undoStack.toList()
    }

    companion object {
        const val MAX_UNDO = 100
    }
}
