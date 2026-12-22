package hu.voxbenedicta.repertoire.domain.irz

import hu.voxbenedicta.repertoire.domain.engage.Energy
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.Piece
import kotlin.math.min
import kotlin.random.Random

/** Why a step (or a work) was chosen; shown to the musician word for word. */
enum class WeaveReason {
    PROJECT_NEAR, FAVORITE, LONG_REST, RECENT, CHOSEN, SHARED_IDEA, FITS_ENERGY, UNEXPLORED,
    SIMPLER_LEVEL, FROM_MEASURED, PHASE, INTEREST, CLOSES_THREAD,
}

/** One work with everything the weaver may use from it. */
data class WeaveWork(
    val piece: Piece,
    val phase: LifePhase,
    val daysAway: Int?,
    val map: DevelopmentMap = DevelopmentMap.EMPTY,
    val sections: List<WorkSection> = emptyList(),
    val levels: List<WorkLevel> = emptyList(),
    val materials: List<Material> = emptyList(),
    /** Nearest target day of an active project with this work, in days from today. */
    val projectInDays: Int? = null,
    val recentKinds: List<ActivityKind> = emptyList(),
    val lastBar: Int = 0,
)

data class WeaveInput(
    val works: List<WeaveWork>,
    val net: KnowledgeNet = KnowledgeNet.EMPTY,
    val energy: Energy? = null,
    val minutes: Int? = null,
    /** What the musician feels like today. */
    val leaning: Perspective? = null,
    val focusPieceId: Long? = null,
    val focusKnowledgeId: Long? = null,
    val seed: Long = 0,
)

data class WeaveStep(
    val kind: ActivityKind,
    val pieceId: Long,
    /** 0-based inclusive. */
    val bars: IntRange? = null,
    val sectionId: Long? = null,
    val levelId: Long? = null,
    val materialId: Long? = null,
    val knowledgeId: Long? = null,
    val minutes: Int = 5,
    val reasons: List<WeaveReason> = emptyList(),
) {
    val key: String get() = "${kind.name}:$pieceId:$sectionId:$levelId:$materialId:$knowledgeId:${bars?.first}"
}

/** A thread through one work (and maybe a second one that shares its idea). Every step is optional. */
data class Weave(
    val pieceId: Long,
    val phase: LifePhase,
    /** The idea that ties the steps together, if the work has one. */
    val knowledgeId: Long?,
    val partnerPieceId: Long?,
    val steps: List<WeaveStep>,
    val reasons: List<WeaveReason>,
) {
    val minutes: Int get() = steps.sumOf { it.minutes }
}

/**
 * The practice companion of 6.0. It does not hand out tasks: it picks a work that makes sense
 * today, finds an idea in it, and weaves playing, listening, improvising and writing around
 * that idea. It only offers what the material at hand really allows.
 */
object Weaver {
    fun weave(input: WeaveInput): Weave? = weaves(input, 1).firstOrNull()

    /** Up to [limit] different threads, the most fitting first. */
    fun weaves(input: WeaveInput, limit: Int = 3): List<Weave> {
        val candidates = input.works.filter { !it.piece.archived && it.piece.totalBars > 0 }
        val focused = when {
            input.focusPieceId != null -> candidates.filter { it.piece.id == input.focusPieceId }
            input.focusKnowledgeId != null -> input.net.worksOf(input.focusKnowledgeId).let { ids -> candidates.filter { it.piece.id in ids } }
            else -> candidates
        }
        val rnd = Random(input.seed)
        return focused
            .map { it to score(it, input) }
            .map { (w, s) -> Triple(w, s.first + rnd.nextDouble() * 0.08, s.second) }
            .sortedByDescending { it.second }
            .take(limit)
            .mapNotNull { (w, _, reasons) -> build(w, reasons, input, candidates) }
    }

    /** 0–~1.6 and the reasons that carried weight. */
    internal fun score(w: WeaveWork, input: WeaveInput): Pair<Double, List<WeaveReason>> {
        val r = ArrayList<WeaveReason>()
        var s = 0.0
        if (input.focusPieceId == w.piece.id) r += WeaveReason.CHOSEN
        w.projectInDays?.let { d -> if (d in 0..60) { s += 0.6 * (1.0 - d / 75.0); r += WeaveReason.PROJECT_NEAR } }
        if (w.piece.favorite) { s += 0.25; r += WeaveReason.FAVORITE }
        val away = w.daysAway
        when {
            away == null -> s += 0.12
            w.phase == LifePhase.REACTIVATING -> { s += if (input.energy == Energy.HIGH) 0.2 else 0.28; r += WeaveReason.LONG_REST }
            w.phase == LifePhase.LEARNING && away <= 10 -> { s += 0.32; r += WeaveReason.RECENT }
            w.phase == LifePhase.MAINTAINING && away >= 7 -> { s += min(0.35, 0.12 + away / 120.0); r += WeaveReason.LONG_REST }
            w.phase == LifePhase.DEEPENING -> s += 0.2
        }
        if (away == 0) s -= 0.12
        input.leaning?.let { p ->
            val possible = steps(w, input).any { it.kind.perspective == p }
            if (possible) { s += 0.12; r += WeaveReason.INTEREST }
        }
        if (input.net.ofWork(w.piece.id).isNotEmpty()) s += 0.08
        s += when (w.piece.category) {
            hu.voxbenedicta.repertoire.domain.model.PieceCategory.LATER -> -0.3
            hu.voxbenedicta.repertoire.domain.model.PieceCategory.ACTIVE -> 0.1
            else -> 0.0
        }
        return s to r.distinct().take(3)
    }

    private fun build(w: WeaveWork, reasons: List<WeaveReason>, input: WeaveInput, all: List<WeaveWork>): Weave? {
        val pool = steps(w, input)
        if (pool.isEmpty()) return null
        val minutes = input.minutes ?: when (input.energy) { Energy.LOW -> 15; Energy.HIGH -> 45; else -> 30 }
        val count = when {
            minutes <= 8 -> 1
            minutes <= 15 -> 2
            minutes <= 25 -> 3
            minutes <= 45 -> 4
            else -> 5
        }
        val chosen = ArrayList<WeaveStep>()
        val recipe = recipe(w.phase, input.energy)
        // What the musician feels like comes first; the recipe fills the rest in its own order.
        val order = recipe.sortedBy { k -> if (input.leaning != null && k.perspective == input.leaning) 0 else 1 }
        for (k in order) {
            if (chosen.size >= count) break
            val step = pool.firstOrNull { it.kind == k } ?: continue
            // One perspective never fills the whole thread while others are possible.
            val same = chosen.count { it.kind.perspective == k.perspective }
            val cap = if (input.leaning == k.perspective) count - 1 else (count + 1) / 2
            if (same >= cap.coerceAtLeast(1) && pool.any { p -> p.kind in recipe && p.kind.perspective != k.perspective && chosen.none { it.kind == p.kind } }) continue
            chosen += step
        }
        for (step in pool) if (chosen.size < count && chosen.none { it.kind == step.kind }) chosen += step
        val theme = chosen.firstNotNullOfOrNull { it.knowledgeId }
        val partner = theme?.let { id -> input.net.worksOf(id).firstOrNull { p -> p != w.piece.id && all.any { it.piece.id == p } } }
        // A second work that lives from the same idea closes the thread.
        if (partner != null && minutes > 15) {
            val pw = all.first { it.piece.id == partner }
            val link = input.net.linksOf(theme).firstOrNull { it.pieceId == partner && it.startBar != null }
            val step = WeaveStep(
                ActivityKind.PLAY_SECTION, partner, link?.let { it.startBar!!..(it.endBar ?: it.startBar) } ?: window(pw.piece, pw.lastBar, 4),
                knowledgeId = theme, minutes = 5, reasons = listOf(WeaveReason.SHARED_IDEA, WeaveReason.CLOSES_THREAD),
            )
            val spare = chosen.indexOfLast { it.knowledgeId != theme }
            if (chosen.size >= count && spare >= 0) chosen[spare] = step else chosen += step
        }
        // Keep a musical order: hear and understand, play, then make something of it.
        val ordered = chosen.sortedBy { if (it.pieceId != w.piece.id) 100 else recipe.indexOf(it.kind).let { i -> if (i < 0) 50 else i } }
        return Weave(w.piece.id, w.phase, theme, partner, fit(ordered, minutes), reasons)
    }

    private fun fit(steps: List<WeaveStep>, minutes: Int): List<WeaveStep> {
        val weights = steps.map { if (it.kind.perspective == Perspective.PLAY) 1.4 else 1.0 }
        val total = weights.sum()
        return steps.mapIndexed { i, s -> s.copy(minutes = (minutes * weights[i] / total).toInt().coerceIn(3, 25)) }
    }

    /** The natural order of a phase. Not a prescription: everything can be moved, swapped or left out. */
    fun recipe(phase: LifePhase, energy: Energy?): List<ActivityKind> {
        val base = when (phase) {
            LifePhase.LEARNING -> listOf(
                ActivityKind.PLAY_LEVEL, ActivityKind.ANALYSE, ActivityKind.PLAY_SECTION, ActivityKind.IMPROVISE_MODEL,
                ActivityKind.SING_VOICE, ActivityKind.WRITE_FRAGMENT, ActivityKind.RECOGNISE, ActivityKind.IMPROVISE_LEVEL,
            )
            LifePhase.MAINTAINING -> listOf(
                ActivityKind.PLAY_THROUGH, ActivityKind.RECOGNISE, ActivityKind.VARY, ActivityKind.MEMORY_PLAY,
                ActivityKind.HARMONIZE, ActivityKind.LISTEN_REFERENCE,
            )
            LifePhase.REACTIVATING -> listOf(
                ActivityKind.LISTEN_REFERENCE, ActivityKind.PLAY_LEVEL, ActivityKind.PLAY_SECTION, ActivityKind.RECOGNISE,
                ActivityKind.MEMORY_PLAY, ActivityKind.IMPROVISE_MODEL,
            )
            LifePhase.DEEPENING -> listOf(
                ActivityKind.INTERPRET, ActivityKind.LISTEN_REFERENCE, ActivityKind.IMPROVISE_LEVEL, ActivityKind.RECORD_TAKE,
                ActivityKind.COUNTERPOINT, ActivityKind.HARMONIZE, ActivityKind.MEMORY_PLAY, ActivityKind.VARY,
            )
        }
        // Tired: listening and free playing first, nothing that must succeed.
        return if (energy == Energy.LOW) base.sortedBy { if (it.perspective == Perspective.LISTEN || it == ActivityKind.VARY || it == ActivityKind.PLAY_LEVEL) 0 else 1 } else base
    }

    /** Everything this work can really offer now, in order of usefulness. */
    fun steps(w: WeaveWork, input: WeaveInput): List<WeaveStep> {
        val p = w.piece
        val out = ArrayList<WeaveStep>()
        val ideas = input.net.ofWork(p.id).sortedWith(
            compareBy(
                { if (it.id == input.focusKnowledgeId) 0 else 1 },
                { input.net.state(it.id).ordinal },
                { -input.net.worksOf(it.id).size },
            ),
        )
        val idea = ideas.firstOrNull()
        val ideaBars = idea?.let { k -> input.net.linksOf(k.id).firstOrNull { it.pieceId == p.id && it.startBar != null } }?.let { it.startBar!!..(it.endBar ?: it.startBar) }
        val frontier = (0 until p.totalBars).firstOrNull { p.progress.bars[it] < BarState.LEARNED.level }
        val section = section(w, frontier)
        val place = section?.bars ?: ideaBars ?: window(p, frontier ?: w.lastBar, 4)
        val scored = w.materials.filter { it.levelId != null && it.isScore }.mapNotNull { it.levelId }.toSet()
        val simple = w.levels.sortedBy { it.position }
        val level = when (w.phase) {
            // A step below the original while learning; the plainest one when coming back.
            LifePhase.REACTIVATING -> simple.firstOrNull { it.id in scored } ?: simple.firstOrNull()
            else -> simple.lastOrNull { it.id in scored } ?: simple.lastOrNull()
        }
        fun need(d: Dimension) = if (!w.map[d].explored) listOf(WeaveReason.UNEXPLORED) else emptyList()
        val calm = if (input.energy == Energy.LOW) listOf(WeaveReason.FITS_ENERGY) else emptyList()

        if (level != null) {
            out += WeaveStep(ActivityKind.PLAY_LEVEL, p.id, place, section?.id, level.id, materialOf(w, level.id), reasons = listOf(WeaveReason.SIMPLER_LEVEL) + calm)
        }
        out += WeaveStep(ActivityKind.PLAY_SECTION, p.id, place, section?.id, knowledgeId = idea?.id?.takeIf { ideaBars == place }, reasons = listOf(WeaveReason.PHASE))
        if (p.stats.learnedFraction >= 0.9f) {
            out += WeaveStep(ActivityKind.PLAY_THROUGH, p.id, 0 until p.totalBars, reasons = listOf(WeaveReason.PHASE))
            out += WeaveStep(ActivityKind.INTERPRET, p.id, place, section?.id, materialId = w.materials.firstOrNull { it.role == MaterialRole.INTERPRETATION_GUIDE }?.id, reasons = need(Dimension.INTERPRETATION).ifEmpty { listOf(WeaveReason.PHASE) })
        }
        if (p.stats.learned >= 4) {
            out += WeaveStep(ActivityKind.MEMORY_PLAY, p.id, learnedPlace(p, place), section?.id, reasons = need(Dimension.MEMORY).ifEmpty { listOf(WeaveReason.PHASE) })
            out += WeaveStep(ActivityKind.RECORD_TAKE, p.id, learnedPlace(p, place), section?.id, reasons = listOf(WeaveReason.FROM_MEASURED))
        }
        out += WeaveStep(ActivityKind.ANALYSE, p.id, place, section?.id, materialId = w.materials.firstOrNull { it.role == MaterialRole.ANALYSIS || it.role == MaterialRole.HARMONIC_REDUCTION }?.id, reasons = need(Dimension.HARMONY) + calm)
        if (w.materials.any { it.format.readable && it.isScore }) {
            out += WeaveStep(ActivityKind.RECOGNISE, p.id, materialId = w.materials.first { it.format.readable && it.isScore }.id, reasons = need(Dimension.AURAL).ifEmpty { listOf(WeaveReason.FROM_MEASURED) } + calm)
        }
        w.materials.firstOrNull { it.role == MaterialRole.REFERENCE_RECORDING }?.let {
            out += WeaveStep(ActivityKind.LISTEN_REFERENCE, p.id, place, section?.id, materialId = it.id, reasons = calm.ifEmpty { listOf(WeaveReason.PHASE) })
        }
        out += WeaveStep(ActivityKind.SING_VOICE, p.id, place, section?.id, reasons = need(Dimension.AURAL) + calm)
        if (idea != null) {
            val shared = if (input.net.worksOf(idea.id).size > 1) listOf(WeaveReason.SHARED_IDEA) else emptyList()
            out += WeaveStep(ActivityKind.IMPROVISE_MODEL, p.id, ideaBars, knowledgeId = idea.id, reasons = shared + need(Dimension.IMPROVISATION))
            out += WeaveStep(ActivityKind.WRITE_FRAGMENT, p.id, ideaBars, knowledgeId = idea.id, reasons = shared + need(Dimension.COMPOSITION))
        } else {
            w.materials.firstOrNull { it.role == MaterialRole.IMPROVISATION_MODEL }?.let {
                out += WeaveStep(ActivityKind.IMPROVISE_MODEL, p.id, materialId = it.id, levelId = it.levelId, reasons = need(Dimension.IMPROVISATION))
            }
            out += WeaveStep(ActivityKind.WRITE_FRAGMENT, p.id, place, section?.id, materialId = w.materials.firstOrNull { it.role == MaterialRole.COMPOSITION_TASK }?.id, reasons = need(Dimension.COMPOSITION))
        }
        if (simple.isNotEmpty()) {
            val l = simple.firstOrNull { it.id in scored } ?: simple.first()
            out += WeaveStep(ActivityKind.IMPROVISE_LEVEL, p.id, place, section?.id, l.id, materialOf(w, l.id), reasons = need(Dimension.IMPROVISATION))
        }
        out += WeaveStep(ActivityKind.VARY, p.id, learnedPlace(p, place), section?.id, reasons = need(Dimension.IMPROVISATION) + calm)
        out += WeaveStep(ActivityKind.HARMONIZE, p.id, place, section?.id, reasons = need(Dimension.HARMONY))
        ideas.firstOrNull { it.type == KnowledgeType.FUGUE_SUBJECT || it.type == KnowledgeType.COUNTERPOINT }?.let {
            out += WeaveStep(ActivityKind.COUNTERPOINT, p.id, knowledgeId = it.id, reasons = need(Dimension.COMPOSITION))
        }
        // What was done last time steps back a little, so the thread keeps changing.
        return out.map { it.copy(reasons = it.reasons.distinct().take(2)) }
            .sortedBy { s -> w.recentKinds.take(3).indexOf(s.kind).let { if (it < 0) 0 else 1 } }
    }

    /** Other things that could stand in the place of [step], different in kind. */
    fun alternatives(step: WeaveStep, w: WeaveWork, input: WeaveInput, current: List<WeaveStep>): List<WeaveStep> =
        steps(w, input).filter { a -> current.none { it.kind == a.kind } }
            .sortedBy { if (it.kind.perspective == step.kind.perspective) 0 else 1 }
            .map { it.copy(minutes = step.minutes) }

    private fun materialOf(w: WeaveWork, levelId: Long): Long? = w.materials.firstOrNull { it.levelId == levelId && it.isScore }?.id

    private fun section(w: WeaveWork, frontier: Int?): WorkSection? {
        if (w.sections.isEmpty()) return null
        if (w.phase == LifePhase.LEARNING && frontier != null) {
            w.sections.filter { frontier in it.bars }.minByOrNull { it.size }?.let { return it }
        }
        return w.sections.filter { w.lastBar in it.bars }.minByOrNull { it.size } ?: w.sections.first()
    }

    private fun window(p: Piece, start: Int, size: Int): IntRange {
        val s = start.coerceIn(0, (p.totalBars - 1).coerceAtLeast(0))
        return s..min(s + size - 1, p.totalBars - 1)
    }

    /** A place the hands already know; [fallback] when nothing longer is learned. */
    private fun learnedPlace(p: Piece, fallback: IntRange): IntRange {
        if (fallback.all { p.progress.bars[it] >= BarState.LEARNED.level }) return fallback
        var best: IntRange? = null
        var i = 0
        while (i < p.totalBars) {
            if (p.progress.bars[i] >= BarState.LEARNED.level) {
                var j = i
                while (j + 1 < p.totalBars && p.progress.bars[j + 1] >= BarState.LEARNED.level) j++
                if (best == null || j - i > best.last - best.first) best = i..j
                i = j + 1
            } else i++
        }
        return best?.let { it.first..min(it.last, it.first + 15) } ?: fallback
    }
}

/** The kinds of creative quests. None expires, none is counted against the musician. */
enum class QuestTemplate(val kind: CreationKind) {
    CONTINUE_IDEA(CreationKind.COMPOSITION),
    IDEA_IN_NEW_KEY(CreationKind.IMPROVISATION),
    MEET_TWO_WORKS(CreationKind.IMPROVISATION),
    COUNTERSUBJECT(CreationKind.COMPOSITION),
    OWN_CADENCE(CreationKind.CADENZA),
    DRESS_THE_SKELETON(CreationKind.ARRANGEMENT),
    OTHER_CHARACTER(CreationKind.IMPROVISATION),
    ANSWER_SECTION(CreationKind.COMPOSITION),
    ONE_BAR_SEED(CreationKind.STUDY),
}

data class Quest(
    val template: QuestTemplate,
    val pieceId: Long,
    val knowledgeId: Long? = null,
    val sectionId: Long? = null,
    val levelId: Long? = null,
    val secondPieceId: Long? = null,
    val bar: Int? = null,
) {
    val key: String get() = "${template.name}:$pieceId:${knowledgeId ?: 0}:${sectionId ?: 0}:${levelId ?: 0}:${secondPieceId ?: 0}:${bar ?: -1}"
}

/** Creative invitations made from what the repertoire really contains. */
object Quests {
    fun pool(works: List<WeaveWork>, net: KnowledgeNet, done: Set<String> = emptySet()): List<Quest> {
        val out = ArrayList<Quest>()
        val alive = works.filter { !it.piece.archived }
        val ids = alive.map { it.piece.id }.toSet()
        for (k in net.knowledge) {
            val at = net.worksOf(k.id).filter { it in ids }
            val home = at.firstOrNull() ?: continue
            when (k.type) {
                KnowledgeType.SEQUENCE, KnowledgeType.HARMONIC_SCHEMA, KnowledgeType.MODULATION, KnowledgeType.MOTIVIC -> {
                    out += Quest(QuestTemplate.CONTINUE_IDEA, home, k.id)
                    out += Quest(QuestTemplate.IDEA_IN_NEW_KEY, home, k.id)
                }
                KnowledgeType.FUGUE_SUBJECT, KnowledgeType.COUNTERPOINT -> out += Quest(QuestTemplate.COUNTERSUBJECT, home, k.id)
                KnowledgeType.CADENCE -> out += Quest(QuestTemplate.OWN_CADENCE, home, k.id)
                else -> out += Quest(QuestTemplate.IDEA_IN_NEW_KEY, home, k.id)
            }
            if (at.size >= 2) out += Quest(QuestTemplate.MEET_TWO_WORKS, at[0], k.id, secondPieceId = at[1])
        }
        for (w in alive) {
            w.levels.minByOrNull { it.position }?.let { out += Quest(QuestTemplate.DRESS_THE_SKELETON, w.piece.id, levelId = it.id) }
            w.sections.firstOrNull()?.let {
                out += Quest(QuestTemplate.ANSWER_SECTION, w.piece.id, sectionId = it.id)
                out += Quest(QuestTemplate.OTHER_CHARACTER, w.piece.id, sectionId = it.id)
            }
            if (w.piece.stats.learned > 0) {
                val bar = (0 until w.piece.totalBars).first { w.piece.progress.bars[it] >= BarState.LEARNED.level }
                out += Quest(QuestTemplate.ONE_BAR_SEED, w.piece.id, bar = bar)
            }
        }
        return out.distinctBy { it.key }.filter { it.key !in done }
    }

    /** A few different ones; [round] turns the page. */
    fun pick(pool: List<Quest>, seed: Long, round: Int = 0, count: Int = 3): List<Quest> {
        if (pool.isEmpty()) return emptyList()
        val shuffled = pool.shuffled(Random(seed))
        val varied = ArrayList<Quest>()
        val rest = ArrayList(shuffled)
        // Alternate between templates so a page never shows the same kind twice if it can be helped.
        while (rest.isNotEmpty()) {
            val used = varied.takeLast(count - 1).map { it.template }.toSet()
            val next = rest.firstOrNull { it.template !in used } ?: rest.first()
            varied += next
            rest -= next
        }
        val start = (round * count) % varied.size
        return (0 until min(count, varied.size)).map { varied[(start + it) % varied.size] }
    }
}
