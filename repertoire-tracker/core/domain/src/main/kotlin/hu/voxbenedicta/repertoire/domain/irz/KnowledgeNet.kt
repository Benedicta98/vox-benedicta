package hu.voxbenedicta.repertoire.domain.irz

/**
 * How far a musical idea has become the musician's own. Meeting it in a work is only the
 * beginning: every further step needs something the musician documented.
 */
enum class KnowledgeState { MET, RECOGNISED, APPLIED, CONNECTED }

/** Two works joined by shared ideas. */
data class WorkBridge(val a: Long, val b: Long, val knowledge: List<Long>) {
    val strength: Int get() = knowledge.size
}

class KnowledgeNet(
    val knowledge: List<Knowledge>,
    val links: List<KnowledgeLink>,
    val relations: List<KnowledgeRelation> = emptyList(),
) {
    private val byKnowledge: Map<Long, List<KnowledgeLink>> = links.groupBy { it.knowledgeId }
    private val byId: Map<Long, Knowledge> = knowledge.associateBy { it.id }

    fun find(id: Long): Knowledge? = byId[id]
    fun linksOf(id: Long): List<KnowledgeLink> = byKnowledge[id].orEmpty()
    fun state(id: Long): KnowledgeState = stateOf(linksOf(id))
    fun worksOf(id: Long): List<Long> = linksOf(id).mapNotNull { it.pieceId }.distinct()
    fun creationsOf(id: Long): List<Long> = linksOf(id).mapNotNull { it.creationId }.distinct()
    fun ofWork(pieceId: Long): List<Knowledge> = links.filter { it.pieceId == pieceId }.map { it.knowledgeId }.distinct().mapNotNull { byId[it] }
    fun parents(id: Long): List<Knowledge> = relations.filter { it.childId == id }.mapNotNull { byId[it.parentId] }
    fun children(id: Long): List<Knowledge> = relations.filter { it.parentId == id }.mapNotNull { byId[it.childId] }

    /** Pairs of works that share at least one idea, strongest first. */
    val bridges: List<WorkBridge> by lazy {
        val shared = LinkedHashMap<Pair<Long, Long>, MutableList<Long>>()
        for (k in knowledge) {
            val works = worksOf(k.id).sorted()
            for (i in works.indices) for (j in i + 1 until works.size) shared.getOrPut(works[i] to works[j]) { ArrayList() } += k.id
        }
        shared.map { (p, ids) -> WorkBridge(p.first, p.second, ids) }.sortedByDescending { it.strength }
    }

    /** Would [child] growing out of [parent] close a circle? */
    fun wouldLoop(parent: Long, child: Long): Boolean {
        if (parent == child) return true
        val seen = HashSet<Long>()
        val queue = ArrayDeque(listOf(child))
        while (queue.isNotEmpty()) {
            val c = queue.removeFirst()
            if (!seen.add(c)) continue
            for (r in relations) if (r.parentId == c) {
                if (r.childId == parent) return true
                queue += r.childId
            }
        }
        return false
    }

    companion object {
        val EMPTY = KnowledgeNet(emptyList(), emptyList())

        fun stateOf(links: List<KnowledgeLink>): KnowledgeState {
            val applied = links.filter { it.role == LinkRole.APPLIED }.map { it.context }.distinct().size
            return when {
                applied >= 2 -> KnowledgeState.CONNECTED
                applied == 1 -> KnowledgeState.APPLIED
                links.any { it.role == LinkRole.HEARD } -> KnowledgeState.RECOGNISED
                else -> KnowledgeState.MET
            }
        }
    }
}
