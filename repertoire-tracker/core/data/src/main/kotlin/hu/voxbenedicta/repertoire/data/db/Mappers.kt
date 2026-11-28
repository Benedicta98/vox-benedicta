package hu.voxbenedicta.repertoire.data.db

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
    favorite = favorite,
    era = Era.parse(era),
    sourceUrl = sourceUrl?.takeIf { it.isNotBlank() },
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
    favorite = favorite,
    era = era?.name.orEmpty(),
    sourceUrl = sourceUrl?.takeIf { it.isNotBlank() },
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
    origin = SessionOrigin.parse(session.origin),
)

fun AchievementEntity.toDomain() = UnlockedAchievement(key, unlockedAt, batchId, pieceId)

fun PieceJournalEntity.toDomain() = PieceJournal(pieceId, why, love, experience, updatedAt)

fun PieceJournal.toEntity() = PieceJournalEntity(pieceId, why, love, experience, updatedAt)

fun ReflectionEntity.toDomain() = Reflection(
    id, sessionId, pieceId, timestamp, epochDay, ReflectionTag.parseSet(tags), discovered, feeling, memorable,
)

fun Reflection.toEntity() = ReflectionEntity(
    id, sessionId, pieceId, timestamp, epochDay, ReflectionTag.encode(tags), discovered, feeling, memorable,
)

fun ExperienceEntity.toDomain() = MusicalExperience(id, ExperienceKind.parse(kind), epochDay, title, people, note, pieceId, createdAt)

fun MusicalExperience.toEntity() = ExperienceEntity(id, kind.name, epochDay, title, people, note, pieceId, createdAt)

fun RecFeedbackEntity.toDomain(): RecFeedback? {
    val t = RecType.entries.firstOrNull { it.name == type } ?: return null
    val a = FeedbackAction.entries.firstOrNull { it.name == action } ?: return null
    return RecFeedback(id, t, pieceId, a, timestamp)
}

fun RecFeedback.toEntity() = RecFeedbackEntity(id, type.name, pieceId, action.name, timestamp)

fun DiscoveryFeedbackEntity.toDomain(): hu.voxbenedicta.repertoire.domain.discovery.DiscoveryFeedback? {
    val a = hu.voxbenedicta.repertoire.domain.discovery.DiscoveryAction.entries.firstOrNull { it.name == action } ?: return null
    return hu.voxbenedicta.repertoire.domain.discovery.DiscoveryFeedback(
        id = id,
        workKey = workKey,
        composer = composer,
        era = Era.parse(era),
        genres = genres.split(',').mapNotNull { g -> hu.voxbenedicta.repertoire.domain.discovery.Genre.entries.firstOrNull { it.name == g.trim() } }.toSet(),
        instrumentation = hu.voxbenedicta.repertoire.domain.discovery.Instrumentation.entries.firstOrNull { it.name == instrumentation }
            ?: hu.voxbenedicta.repertoire.domain.discovery.Instrumentation.OTHER,
        action = a,
        timestamp = timestamp,
        popularity = hu.voxbenedicta.repertoire.domain.discovery.Popularity.entries.firstOrNull { it.name == popularity },
    )
}

fun hu.voxbenedicta.repertoire.domain.discovery.DiscoveryFeedback.toEntity() = DiscoveryFeedbackEntity(
    id = id,
    workKey = workKey,
    composer = composer,
    era = era?.name.orEmpty(),
    genres = genres.joinToString(",") { it.name },
    instrumentation = instrumentation.name,
    popularity = popularity?.name.orEmpty(),
    action = action.name,
    timestamp = timestamp,
)
