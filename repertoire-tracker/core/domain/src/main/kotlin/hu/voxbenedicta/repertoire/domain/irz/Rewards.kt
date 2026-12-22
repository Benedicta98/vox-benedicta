package hu.voxbenedicta.repertoire.domain.irz

import hu.voxbenedicta.repertoire.domain.xp.XpRules

/**
 * XP for real musical steps outside the bar map. Every reward has a key that can be earned
 * once; time, repetition and opening the app earn nothing here. Units are multiplied by
 * [XpRules.musicianship], so changing the rule re-scores the history like everywhere else.
 */
object IrzRewards {
    const val UNITS_SELF = 1
    const val UNITS_RECORDED = 2
    const val UNITS_RECOGNISED = 1
    const val UNITS_APPLIED = 2
    const val UNITS_CONNECTED = 5
    const val UNITS_CREATION = 3
    const val UNITS_PROJECT = 8

    /**
     * A stage reached for the first time on a work also earns the stages below it. A recorded
     * one earns more than the musician's own judgement; both can be earned.
     */
    fun forEvidence(e: Evidence): List<IrzReward> {
        if (e.source == EvidenceSource.ESTIMATE) return emptyList()
        val rec = e.source == EvidenceSource.RECORDED
        return (1..e.stage.value).map {
            IrzReward("dim:${e.pieceId}:${e.dimension.name}:$it:${if (rec) "R" else "S"}", if (rec) UNITS_RECORDED else UNITS_SELF, e.pieceId, e.takenAt)
        }
    }

    fun forKnowledge(knowledgeId: Long, state: KnowledgeState, pieceId: Long?, at: Long): List<IrzReward> = buildList {
        if (state >= KnowledgeState.RECOGNISED) add(IrzReward("know:$knowledgeId:RECOGNISED", UNITS_RECOGNISED, pieceId, at))
        if (state >= KnowledgeState.APPLIED) add(IrzReward("know:$knowledgeId:APPLIED", UNITS_APPLIED, pieceId, at))
        if (state >= KnowledgeState.CONNECTED) add(IrzReward("know:$knowledgeId:CONNECTED", UNITS_CONNECTED, pieceId, at))
    }.let { list ->
        // Used without ever ticking "recognised": only what really happened is rewarded.
        if (state >= KnowledgeState.APPLIED) list.filter { !it.key.endsWith("RECOGNISED") } else list
    }

    fun forCreation(id: Long, pieceId: Long?, at: Long) = IrzReward("create:$id", UNITS_CREATION, pieceId, at)

    fun forProject(id: Long, at: Long) = IrzReward("project:$id", UNITS_PROJECT, null, at)

    fun xp(rewards: Collection<IrzReward>, rules: XpRules): Long = rewards.sumOf { it.units.toLong() } * rules.musicianship
}

/** The counts behind the 6.0 achievements. */
data class IrzFacts(
    /** Works looked at from all four perspectives. */
    val fourViewWorks: Int = 0,
    /** Works with at least three levels that have a score. */
    val ladderWorks: Int = 0,
    val improvisations: Int = 0,
    val compositions: Int = 0,
    /** Ideas met in at least two works. */
    val travellingIdeas: Int = 0,
    /** Ideas used in at least two contexts. */
    val connectedIdeas: Int = 0,
    /** Works with a measured "reliable" ear or better. */
    val keenEarWorks: Int = 0,
    val projectsDone: Int = 0,
    /** Works where all nine dimensions are at least "reliable" (own or recorded). */
    val wholeWorks: Int = 0,
    /** Creations that use ideas from at least two works. */
    val ownVoice: Int = 0,
    /** Works where a recording changed the musician's mind. */
    val honestMirrors: Int = 0,
) {
    companion object {
        fun of(
            evidence: List<Evidence>, activities: List<IrzActivity>, levels: List<WorkLevel>, materials: List<Material>,
            creations: List<Creation>, net: KnowledgeNet, projects: List<ArtProject>,
        ): IrzFacts {
            val touched = HashMap<Long, MutableSet<Perspective>>()
            activities.forEach { a -> a.pieceId?.let { touched.getOrPut(it) { HashSet() } += a.kind.perspective } }
            evidence.forEach { e -> e.dimension.perspectives.singleOrNull()?.let { p -> touched.getOrPut(e.pieceId) { HashSet() } += p } }
            creations.forEach { c -> c.pieceId?.let { touched.getOrPut(it) { HashSet() } += if (c.kind == CreationKind.IMPROVISATION) Perspective.IMPROVISE else Perspective.COMPOSE } }
            val scored = materials.filter { it.levelId != null && it.isScore }.mapNotNull { it.levelId }.toSet()
            val byPiece = evidence.groupBy { it.pieceId }
            val worksOfIdea = net.knowledge.associate { it.id to net.worksOf(it.id).toSet() }
            return IrzFacts(
                fourViewWorks = touched.count { it.value.size == Perspective.entries.size },
                ladderWorks = levels.filter { it.id in scored }.groupBy { it.pieceId }.count { it.value.size >= 3 },
                improvisations = creations.count { it.kind == CreationKind.IMPROVISATION },
                compositions = creations.count { it.kind != CreationKind.IMPROVISATION },
                travellingIdeas = worksOfIdea.count { it.value.size >= 2 },
                connectedIdeas = net.knowledge.count { net.state(it.id) == KnowledgeState.CONNECTED },
                keenEarWorks = byPiece.count { (_, l) -> l.any { it.dimension == Dimension.AURAL && it.source == EvidenceSource.RECORDED && it.stage >= Stage.RELIABLE } },
                projectsDone = projects.count { it.status == ProjectStatus.DONE },
                wholeWorks = byPiece.count { (_, l) -> l.filter { it.stage >= Stage.RELIABLE }.map { it.dimension }.distinct().size == Dimension.entries.size },
                ownVoice = creations.count { c ->
                    net.links.filter { it.creationId == c.id }.map { it.knowledgeId }.distinct().flatMap { worksOfIdea[it].orEmpty() }.distinct().size >= 2
                },
                honestMirrors = byPiece.count { (_, l) ->
                    l.groupBy { it.dimension }.any { (_, d) ->
                        d.filter { it.source == EvidenceSource.RECORDED }.any { r ->
                            val before = d.filter { it.source == EvidenceSource.SELF && it.takenAt < r.takenAt }.maxByOrNull { it.takenAt }
                            before != null && before.stage != r.stage
                        }
                    }
                },
            )
        }
    }
}
