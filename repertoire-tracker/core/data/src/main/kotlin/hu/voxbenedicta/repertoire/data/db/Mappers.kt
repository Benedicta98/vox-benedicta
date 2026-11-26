package hu.voxbenedicta.repertoire.data.db

import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.model.PracticeSession
import hu.voxbenedicta.repertoire.domain.model.ProgressEvent
import hu.voxbenedicta.repertoire.domain.model.ProgressTarget
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.model.SessionPieceTime
import hu.voxbenedicta.repertoire.domain.model.UnlockedAchievement

fun PieceEntity.toDomain(): Piece = Piece(
    id = id,
    composer = composer,
    title = title,
    movement = movement,
    totalBars = totalBars,
    targetTempo = targetTempo,
    difficulty = difficulty,
    coverPath = coverPath,
    notes = notes,
    category = PieceCategory.parse(category),
    startEpochDay = startEpochDay,
    archived = archived,
    createdAt = createdAt,
    updatedAt = updatedAt,
    lastPracticedAt = lastPracticedAt,
    completedAt = completedAt,
    sortOrder = sortOrder,
    progress = PieceProgress.decode(totalBars, bars, barMax, transitions, transitionMax),
)

fun Piece.toEntity(): PieceEntity = PieceEntity(
    id = id,
    composer = composer,
    title = title,
    movement = movement,
    totalBars = totalBars,
    targetTempo = targetTempo,
    difficulty = difficulty,
    coverPath = coverPath,
    notes = notes,
    category = category.name,
    startEpochDay = startEpochDay,
    archived = archived,
    createdAt = createdAt,
    updatedAt = updatedAt,
    lastPracticedAt = lastPracticedAt,
    completedAt = completedAt,
    sortOrder = sortOrder,
    bars = progress.bars.encode(),
    barMax = progress.barMax.encode(),
    transitions = progress.transitions.encode(),
    transitionMax = progress.transitionMax.encode(),
)

fun ProgressEventEntity.toDomain() = ProgressEvent(
    id, pieceId, batchId, timestamp, epochDay, ProgressTarget.fromCode(target), index,
    fromLevel, toLevel, prevMax, newMax, sessionId,
)

fun ProgressEvent.toEntity() = ProgressEventEntity(
    0, pieceId, batchId, timestamp, epochDay, target.code, index, fromLevel, toLevel, prevMax, newMax, sessionId,
)

fun SessionWithPieces.toDomain() = PracticeSession(
    id = session.id,
    startedAt = session.startedAt,
    endedAt = session.endedAt,
    epochDay = session.epochDay,
    mode = SessionMode.parse(session.mode),
    totalSeconds = session.totalSeconds,
    note = session.note,
    pieces = pieces.map { SessionPieceTime(it.pieceId, it.seconds) },
)

fun AchievementEntity.toDomain() = UnlockedAchievement(key, unlockedAt, batchId, pieceId)
