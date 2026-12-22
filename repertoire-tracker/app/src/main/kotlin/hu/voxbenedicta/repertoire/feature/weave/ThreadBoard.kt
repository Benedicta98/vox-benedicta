package hu.voxbenedicta.repertoire.feature.weave

import hu.voxbenedicta.repertoire.DayContext
import hu.voxbenedicta.repertoire.domain.irz.IrzActivity
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeNet
import hu.voxbenedicta.repertoire.domain.irz.Weave
import hu.voxbenedicta.repertoire.domain.irz.WeaveInput
import hu.voxbenedicta.repertoire.domain.irz.WeaveStep
import hu.voxbenedicta.repertoire.domain.irz.WeaveWork
import hu.voxbenedicta.repertoire.domain.irz.Weaver
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/** What a thread was asked for. Another wish gives another thread; the same wish keeps the musician's changes. */
data class ThreadWish(val epochDay: Long, val pieceId: Long?, val knowledgeId: Long?, val day: DayContext, val round: Int = 0) {
    fun input(works: List<WeaveWork>, net: KnowledgeNet) = WeaveInput(
        works, net, day.energy, day.minutes, day.leaning, pieceId, knowledgeId, epochDay * 31 + round,
    )
}

/** The thread as the musician arranged it. Steps can be moved, swapped and left out; nothing has to be done. */
data class Thread(val wish: ThreadWish, val offered: List<Weave>, val chosen: Int = 0, val steps: List<WeaveStep>) {
    val weave: Weave? get() = offered.getOrNull(chosen)

    fun choose(i: Int): Thread = copy(chosen = i, steps = offered.getOrNull(i)?.steps.orEmpty())
    fun without(s: WeaveStep): Thread = copy(steps = steps.filter { it.key != s.key })
    fun swap(old: WeaveStep, new: WeaveStep): Thread = copy(steps = steps.map { if (it.key == old.key) new else it })
    fun move(s: WeaveStep, by: Int): Thread {
        val i = steps.indexOfFirst { it.key == s.key }
        val j = i + by
        if (i < 0 || j !in steps.indices) return this
        return copy(steps = steps.toMutableList().apply { add(j, removeAt(i)) })
    }

    companion object {
        fun of(wish: ThreadWish, works: List<WeaveWork>, net: KnowledgeNet): Thread {
            // The most fitting works stay the same through the day; a new round looks further.
            val all = Weaver.weaves(wish.input(works, net), 3 * (wish.round + 1))
            val offered = if (all.size > 3) all.drop(3 * wish.round % all.size).ifEmpty { all }.take(3) else all
            return Thread(wish, offered, 0, offered.firstOrNull()?.steps.orEmpty())
        }

        /** A step is lived through when something of its kind was kept for this work today. */
        fun done(s: WeaveStep, activities: List<IrzActivity>, today: Long): Boolean = activities.any { it.pieceId == s.pieceId && it.kind == s.kind && it.epochDay == today }
    }
}

/** The last few threads, each under the wish it was woven for. A new day brings new wishes; old ones fall off the end. */
class ThreadShelf {
    private val _all = MutableStateFlow<Map<ThreadWish, Thread>>(emptyMap())
    val all: StateFlow<Map<ThreadWish, Thread>> = _all.asStateFlow()

    fun keep(t: Thread) = _all.update { old -> (old.filterKeys { it != t.wish }.entries.map { it.toPair() } + (t.wish to t)).takeLast(LIMIT).toMap() }
    operator fun get(wish: ThreadWish): Thread? = _all.value[wish]

    private companion object { const val LIMIT = 8 }
}
