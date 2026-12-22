package hu.voxbenedicta.irz.ai

import hu.voxbenedicta.irz.clean
import hu.voxbenedicta.irz.cleanLine
import hu.voxbenedicta.irz.learn.Learning
import hu.voxbenedicta.irz.learn.WorldData
import hu.voxbenedicta.irz.notFound
import hu.voxbenedicta.irz.parse
import hu.voxbenedicta.irz.people.Actor
import hu.voxbenedicta.repertoire.domain.irz.ActivityKind
import hu.voxbenedicta.repertoire.domain.irz.Perspective
import hu.voxbenedicta.repertoire.domain.irz.WeaveInput
import hu.voxbenedicta.repertoire.domain.irz.WeaveWork
import hu.voxbenedicta.repertoire.domain.irz.Weaver
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

@Serializable data class DraftAsk(val startBar: Int? = null, val endBar: Int? = null, val idea: String = "", val wish: String = "", val minutes: Int = 60, /** false: only the built-in rules */ val ai: Boolean = true)
/** A step proposal. Without a title the client names it after its kind, in the reader's language. */
@Serializable data class DraftStep(val perspective: String, val kind: String? = null, val title: String = "", val body: String = "", val startBar: Int? = null, val endBar: Int? = null, val levelId: Long? = null, val materialId: Long? = null, val minutes: Int = 10)
@Serializable data class ThreadDraft(val origin: String, val title: String = "", val idea: String = "", val startBar: Int?, val endBar: Int?, val steps: List<DraftStep>)

/** First sketches of a thread: one idea seen from all four sides. A person always reads and changes it before anyone gets it. */
class ThreadDrafts(private val learning: Learning, private val ai: AiGateway) {
    fun draft(me: Actor, workId: Long, ask: DraftAsk): ThreadDraft {
        val (work, input) = learning.of(me, Learning.Table.WORK, workId) {
            val w = WorldData.of(tx, me, learnerId)
            val row = w.workRows.firstOrNull { it.piece.id == workId } ?: notFound()
            w.weaveWork(row) to WeaveInput(emptyList(), w.net, focusPieceId = workId)
        }
        val last = work.piece.totalBars - 1
        val from = ask.startBar?.coerceIn(0, last)
        val bars = from?.let { it..(ask.endBar ?: it).coerceIn(it, last) }
        if (ask.ai) ai.ask(me, "thread_draft", request(work, bars, ask, me.prefs.locale == "hu")) { read(it, work) }?.let { return it.copy(startBar = bars?.first ?: it.startBar, endBar = bars?.last ?: it.endBar) }
        return byRules(work, input, bars, ask.minutes)
    }

    private fun byRules(w: WeaveWork, input: WeaveInput, bars: IntRange?, minutes: Int): ThreadDraft {
        val pool = Weaver.steps(w, input)
        // Understand it, play it, take it further, write it down: one step from every side.
        val steps = listOf(Perspective.LISTEN, Perspective.PLAY, Perspective.IMPROVISE, Perspective.COMPOSE).mapNotNull { p -> pool.firstOrNull { it.kind.perspective == p } }
        val place = bars ?: steps.firstNotNullOfOrNull { it.bars }
        return ThreadDraft("SUGGESTED", "", "", place?.first, place?.last, steps.map { s ->
            DraftStep(s.kind.perspective.name, s.kind.name, startBar = (bars ?: s.bars)?.first, endBar = (bars ?: s.bars)?.last, levelId = s.levelId, materialId = s.materialId, minutes = (minutes / steps.size).coerceIn(5, 30))
        })
    }

    /** What leaves the house: the work and the task. No name, no address, no journal, nothing about the learner. */
    internal fun request(w: WeaveWork, bars: IntRange?, ask: DraftAsk, hungarian: Boolean): AiRequest {
        val p = w.piece
        val kinds = ActivityKind.entries.groupBy { it.perspective }.entries.joinToString("\n") { (k, l) -> "$k: ${l.joinToString(", ") { it.name }}" }
        val system = """
You prepare teaching material for Integrated Repertoire-Based Music Learning: one work, four perspectives (PLAY, COMPOSE, IMPROVISE, LISTEN).
Write one "thread": a single musical idea from the given place of the work, followed through all four perspectives so that every step uses what the previous one found.
Rules:
- 4 to 6 steps, all four perspectives present, each step concrete and doable in its minutes, addressed to the learner, warm and plain, never judging.
- Speak only about what you surely know of this work. If you are not sure of the notes in these bars, describe how the learner can find it out instead of claiming it.
- Write in ${if (hungarian) "Hungarian" else "English"}.
Answer with one JSON object and nothing else:
{"title": "…", "idea": "one or two sentences: what holds the thread together", "steps": [{"perspective": "LISTEN", "kind": "SING_VOICE", "title": "short", "body": "2–5 sentences of instruction", "from": 1, "to": 8, "minutes": 10}]}
Bars are numbered from 1. Allowed kinds:
$kinds""".trim()
        val user = buildString {
            appendLine("Work: ${p.composer}: ${p.fullTitle}, ${p.totalBars} bars.")
            appendLine("Place: ${bars?.let { "bars ${it.first + 1}–${it.last + 1}" } ?: "choose a short, fruitful one"}.")
            if (w.sections.isNotEmpty()) appendLine("Sections: ${w.sections.joinToString("; ") { "${it.name} (${it.startBar + 1}–${it.endBar + 1})" }}.")
            if (w.levels.isNotEmpty()) appendLine("Simplified levels available: ${w.levels.sortedBy { it.position }.joinToString("; ") { it.name }}.")
            if (ask.idea.isNotBlank()) appendLine("Idea: ${ask.idea.cleanLine(400)}")
            if (ask.wish.isNotBlank()) appendLine("The teacher's wish: ${ask.wish.clean(1000)}")
            append("Time altogether: about ${ask.minutes.coerceIn(10, 240)} minutes.")
        }
        return AiRequest(system, user)
    }

    @Serializable private data class RawStep(val perspective: String = "", val kind: String? = null, val title: String = "", val body: String = "", val from: Int? = null, val to: Int? = null, val minutes: Int = 10)
    @Serializable private data class Raw(val title: String = "", val idea: String = "", val steps: List<RawStep> = emptyList())

    /** Takes an answer only if it is a whole thread; bars outside the work are dropped, not believed. */
    internal fun read(text: String, w: WeaveWork): ThreadDraft? {
        val a = text.indexOf('{')
        val b = text.lastIndexOf('}')
        if (a < 0 || b <= a) return null
        val raw = lenient.decodeFromString(Raw.serializer(), text.substring(a, b + 1))
        val steps = raw.steps.take(8).mapNotNull { s ->
            val p = parse<Perspective>(s.perspective) ?: return@mapNotNull null
            val title = s.title.cleanLine(200)
            if (title.isEmpty() || s.body.isBlank()) return@mapNotNull null
            val from = s.from?.minus(1)?.takeIf { it in 0 until w.piece.totalBars }
            DraftStep(p.name, parse<ActivityKind>(s.kind)?.takeIf { it.perspective == p }?.name, title, s.body.clean(8000), from, from?.let { (s.to ?: s.from!!).minus(1).coerceIn(it, w.piece.totalBars - 1) }, minutes = s.minutes.coerceIn(3, 60))
        }
        if (raw.title.isBlank() || steps.map { it.perspective }.distinct().size < 3) return null
        return ThreadDraft("AI", raw.title.cleanLine(160), raw.idea.clean(4000), steps.firstNotNullOfOrNull { it.startBar }, steps.mapNotNull { it.endBar }.maxOrNull(), steps)
    }

    private companion object { val lenient = Json { ignoreUnknownKeys = true; isLenient = true } }
}
