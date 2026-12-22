package hu.voxbenedicta.irz.path

import hu.voxbenedicta.irz.learn.StepDto
import hu.voxbenedicta.irz.learn.ThreadDto
import hu.voxbenedicta.repertoire.domain.engage.Energy
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeNet
import hu.voxbenedicta.repertoire.domain.irz.Perspective
import hu.voxbenedicta.repertoire.domain.irz.WeaveInput
import hu.voxbenedicta.repertoire.domain.irz.WeaveWork
import hu.voxbenedicta.repertoire.domain.irz.Weaver
import kotlinx.serialization.Serializable

/** One step of today. With a [stepId] it is part of a thread; without, the app offers it. */
@Serializable
data class PlanStep(
    val stepId: Long? = null, val workId: Long, val perspective: String, val kind: String? = null, val title: String = "",
    val startBar: Int? = null, val endBar: Int? = null, val levelId: Long? = null, val materialId: Long? = null, val knowledgeId: Long? = null,
    val minutes: Int, val reasons: List<String> = emptyList(),
)

@Serializable
data class Plan(
    /** THREAD: from a thread the teacher or the learner made; WEAVE: woven by the app from the work itself. */
    val source: String, val workId: Long, val threadId: Long? = null, val knowledgeId: Long? = null,
    val minutes: Int, val steps: List<PlanStep>, val reasons: List<String>,
)

@Serializable data class TodayDto(val plans: List<Plan>, val minutes: Int, val adjust: String? = null)

data class TodayInput(
    val threads: List<ThreadDto>, val steps: List<StepDto>, val works: List<WeaveWork>, val net: KnowledgeNet,
    val minutes: Int, val energy: Energy? = null, val leaning: Perspective? = null, val focusWork: Long? = null,
    val now: Long, val seed: Long = 0,
    /** Works practised today already. */
    val doneToday: Set<Long> = emptySet(),
)

/**
 * What makes sense today. Threads that a person made come first, the app's own weaving fills the
 * silence. Several plans are offered and none is a duty: nothing here counts what was not done.
 */
object TodayPlanner {
    fun plan(i: TodayInput, limit: Int = 4): List<Plan> {
        val alive = i.works.filter { !it.piece.archived }.associateBy { it.piece.id }
        val byThread = i.steps.groupBy { it.threadId }
        val threads = i.threads.filter { it.status == "OPEN" && it.workId in alive && (i.focusWork == null || it.workId == i.focusWork) }
            .mapNotNull { t ->
                val open = byThread[t.id].orEmpty().filter { it.status == "OPEN" || it.status == "DOING" }.sortedBy { it.position }
                if (open.isEmpty()) null else rank(t, open, alive.getValue(t.workId), i)
            }.sortedByDescending { it.first }
            .map { (_, p) -> p }
        val woven = Weaver.weaves(WeaveInput(alive.values.toList(), i.net, i.energy, i.minutes, i.leaning, i.focusWork, seed = i.seed), limit)
            // A work whose thread is already offered needs no second plan next to it.
            .filter { w -> threads.none { it.workId == w.pieceId } }
            .map { w ->
                Plan("WEAVE", w.pieceId, knowledgeId = w.knowledgeId, minutes = w.steps.sumOf { it.minutes }, reasons = w.reasons.map { it.name }, steps = w.steps.map { s ->
                    PlanStep(null, s.pieceId, s.kind.perspective.name, s.kind.name, "", s.bars?.first, s.bars?.last, s.levelId, s.materialId, s.knowledgeId, s.minutes, s.reasons.map { it.name })
                })
            }
        return (threads + woven).take(limit)
    }

    private fun rank(t: ThreadDto, open: List<StepDto>, w: WeaveWork, i: TodayInput): Pair<Double, Plan> {
        val reasons = ArrayList<String>()
        var s = 1.0
        if (open.any { it.status == "DOING" }) { s += 0.5; reasons += "UNDER_WAY" }
        if (t.origin == "TEACHER") { s += 0.3; reasons += "FROM_TEACHER" }
        if (i.now - t.createdAt < 7 * DAY) { s += 0.25; reasons += "NEW" }
        w.projectInDays?.let { if (it in 0..60) { s += 0.5 * (1 - it / 75.0); reasons += "GOAL_NEAR" } }
        w.daysAway?.let { if (it >= 5) { s += 0.15; reasons += "RESTED" } }
        if (t.workId in i.doneToday) s -= 0.4
        i.leaning?.let { l -> if (open.any { it.perspective == l.name }) { s += 0.45; reasons += "FITS_MOOD" } else s -= 0.2 }
        return s to Plan("THREAD", t.workId, t.id, t.knowledgeId, minutes = 0, steps = fit(open, i, t.knowledgeId, t.workId), reasons = reasons.take(3)).let { p -> p.copy(minutes = p.steps.sumOf { it.minutes }) }
    }

    /** As many steps as the time holds, in the thread's order, without leaving three perspectives out. */
    private fun fit(open: List<StepDto>, i: TodayInput, idea: Long?, workId: Long): List<PlanStep> {
        val order = open.sortedWith(compareBy(
            { if (it.status == "DOING") 0 else 1 },
            { if (i.leaning != null && it.perspective == i.leaning.name) 0 else 1 },
            // Tired: hearing and playing around first, nothing that must succeed.
            { if (i.energy == Energy.LOW && it.perspective in setOf("LISTEN", "IMPROVISE")) 0 else 1 },
        ))
        val out = ArrayList<StepDto>()
        var left = i.minutes
        for (s in order) {
            if (out.isNotEmpty() && left < 4) break
            val m = minOf(s.minutes, left.coerceAtLeast(3))
            // Half a step is worth starting, a crumb is not.
            if (out.isNotEmpty() && m < minOf(4, s.minutes)) continue
            out += s.copy(minutes = m)
            left -= m
        }
        if (out.size >= 2 && out.map { it.perspective }.distinct().size == 1) {
            order.firstOrNull { o -> o.perspective != out[0].perspective }?.let { out[out.lastIndex] = it.copy(minutes = out.last().minutes) }
        }
        val chosen = out.map { it.id }
        return out.sortedBy { s -> open.indexOfFirst { it.id == s.id } }.filter { it.id in chosen }.map { s ->
            PlanStep(s.id, workId, s.perspective, s.kind, s.title, s.startBar, s.endBar, s.levelId, s.materialId, idea, s.minutes, if (s.status == "DOING") listOf("UNDER_WAY") else emptyList())
        }
    }

    private const val DAY = 86_400_000L
}

/** Something that has happened and stays so. Shown only to those who asked for it. */
@Serializable data class Milestone(val key: String, val count: Int)
