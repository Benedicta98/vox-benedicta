package hu.voxbenedicta.repertoire.data.repo

import hu.voxbenedicta.repertoire.data.db.AppDatabase
import hu.voxbenedicta.repertoire.data.db.toDomain
import hu.voxbenedicta.repertoire.data.util.TimeSource
import hu.voxbenedicta.repertoire.domain.engage.ExperienceKind
import hu.voxbenedicta.repertoire.domain.irz.IrzFacts
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeNet
import hu.voxbenedicta.repertoire.domain.milestone.Achievement
import hu.voxbenedicta.repertoire.domain.milestone.AchievementEvaluator
import hu.voxbenedicta.repertoire.domain.milestone.AchievementFacts
import hu.voxbenedicta.repertoire.domain.milestone.AchievementMetric
import hu.voxbenedicta.repertoire.domain.milestone.EngagementRules
import hu.voxbenedicta.repertoire.domain.milestone.Markers
import hu.voxbenedicta.repertoire.domain.model.Piece

/**
 * Collects the facts behind the context-based achievements from the documented history
 * (sessions, progress events, experiences, one-time markers) and evaluates the rules.
 */
class AchievementService(private val db: AppDatabase, private val time: TimeSource) {
    private val engage = db.engageDao()

    /** @param irz also count the 6.0 facts (not needed when only bars changed). */
    suspend fun counters(keys: Collection<String>, now: Long, irz: Boolean = false): Map<AchievementMetric, Int> {
        val whole = if (irz) irzCounters() else emptyMap()
        val exp = engage.experienceCounts().associate { ExperienceKind.parse(it.kind) to it.n }
        return whole + mapOf(
            AchievementMetric.DISCOVERY_SESSIONS to engage.discoverySessions(),
            AchievementMetric.DEEP_FOCUS_SESSIONS to engage.deepFocusSessions(EngagementRules.DEEP_FOCUS_SECONDS),
            AchievementMetric.IMMERSION_SESSIONS to engage.immersionSessions(EngagementRules.IMMERSION_SECONDS),
            AchievementMetric.FREE_PLAY_SESSIONS to engage.freePlaySessions(EngagementRules.FREE_PLAY_SECONDS),
            AchievementMetric.VARIETY_WEEK to engage.piecesWithProgressSince(now - EngagementRules.VARIETY_WINDOW_DAYS * DAY_MS),
            AchievementMetric.REDISCOVERED_PIECES to Markers.count(keys, Markers.REDISCOVER),
            AchievementMetric.RETURNS to Markers.count(keys, Markers.RETURN),
            AchievementMetric.OLD_FRIENDS to Markers.count(keys, Markers.OLD_FRIEND),
            AchievementMetric.PERFORMANCES to (exp[ExperienceKind.PERFORMANCE] ?: 0),
            AchievementMetric.CONNECTIONS to listOf(ExperienceKind.LESSON, ExperienceKind.ENSEMBLE, ExperienceKind.AUDIENCE).sumOf { exp[it] ?: 0 },
        )
    }

    private suspend fun irzCounters(): Map<AchievementMetric, Int> {
        val d = db.irzDao()
        val f = IrzFacts.of(
            evidence = d.allIrzEvidence().map { it.toDomain() }, activities = d.allIrzActivity().map { it.toDomain() },
            levels = d.allIrzLevel().map { it.toDomain() }, materials = d.allIrzMaterial().map { it.toDomain() },
            creations = d.allIrzCreation().map { it.toDomain() },
            net = KnowledgeNet(d.allIrzKnowledge().map { it.toDomain() }, d.allIrzLink().map { it.toDomain() }),
            projects = d.allIrzProject().map { it.toDomain() },
        )
        return mapOf(
            AchievementMetric.FOUR_VIEW_WORKS to f.fourViewWorks,
            AchievementMetric.LADDER_WORKS to f.ladderWorks,
            AchievementMetric.IMPROVISATIONS to f.improvisations,
            AchievementMetric.COMPOSITIONS to f.compositions,
            AchievementMetric.TRAVELLING_IDEAS to f.travellingIdeas,
            AchievementMetric.CONNECTED_IDEAS to f.connectedIdeas,
            AchievementMetric.KEEN_EAR_WORKS to f.keenEarWorks,
            AchievementMetric.PROJECTS_DONE to f.projectsDone,
            AchievementMetric.WHOLE_WORKS to f.wholeWorks,
            AchievementMetric.OWN_VOICE to f.ownVoice,
            AchievementMetric.HONEST_MIRRORS to f.honestMirrors,
        )
    }

    suspend fun facts(pieces: Collection<Piece>, level: Int, keys: Collection<String>, now: Long, irz: Boolean = false): AchievementFacts =
        AchievementFacts.of(pieces, level, counters(keys, now, irz))

    /** Achievements satisfied now that are not unlocked yet, in catalogue order. */
    suspend fun newlySatisfied(
        pieces: Collection<Piece>,
        level: Int,
        keys: Set<String>,
        bridgingEnabled: Boolean,
        now: Long,
        irz: Boolean = false,
    ): List<Achievement> = AchievementEvaluator.satisfied(facts(pieces, level, keys, now, irz), bridgingEnabled)
        .filter { it.storageKey !in keys }
        .sortedBy { it.ordinal }

    /** Last documented activity (progress or finished session) before [before]. */
    suspend fun lastActivity(pieceId: Long?, before: Long, excludeSession: Long): Long? {
        val a = if (pieceId == null) engage.lastEvent(before) else engage.lastEventForPiece(pieceId, before)
        val b = if (pieceId == null) engage.lastSession(before, excludeSession) else engage.lastSessionForPiece(pieceId, before, excludeSession)
        return listOfNotNull(a, b).maxOrNull()
    }

    fun daysBetween(earlier: Long, later: Long): Long = time.dayOf(later).toEpochDay() - time.dayOf(earlier).toEpochDay()

    /**
     * One-time markers for coming back: after a long break, to a resting piece, or to a
     * completed "old friend". [progressed] = new documented progress on [piece].
     */
    suspend fun returnMarkers(piece: Piece?, at: Long, excludeSession: Long, progressed: Boolean, keys: Set<String>): List<String> {
        val out = ArrayList<String>()
        val lastAll = lastActivity(null, at, excludeSession)
        if (lastAll != null && daysBetween(lastAll, at) >= EngagementRules.RETURN_GAP_DAYS) {
            out += Markers.RETURN + time.dayOf(at).toEpochDay()
        }
        if (piece != null) {
            val lastPiece = lastActivity(piece.id, at, excludeSession)
            val rested = lastPiece != null && daysBetween(lastPiece, at) >= EngagementRules.REDISCOVER_GAP_DAYS
            if (rested && progressed) out += Markers.REDISCOVER + piece.id
            val done = piece.completedAt
            if (rested && done != null && daysBetween(done, at) >= EngagementRules.OLD_FRIEND_COMPLETED_DAYS) {
                out += Markers.OLD_FRIEND + piece.id
            }
        }
        return out.filter { it !in keys }.distinct()
    }

    companion object {
        const val DAY_MS = 86_400_000L
    }
}
