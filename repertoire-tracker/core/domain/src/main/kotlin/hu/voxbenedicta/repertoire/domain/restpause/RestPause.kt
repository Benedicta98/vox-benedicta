package hu.voxbenedicta.repertoire.domain.restpause

import kotlinx.serialization.Serializable

/*
 * Rest-Pause Practice: each piece gets its own complete block of focused practice segments
 * separated by short micro-rests (rest-pause + chaining), the pieces follow one another
 * (interleaving across the day, never inside a block), and the same repertoire can be
 * visited in several short cycles a day (distributed practice).
 *
 * Everything in this file is pure Kotlin: the timer is a state machine over a monotonic
 * clock, so it stays exact while the screen is off and can be tested without a device.
 */

/** One piece's block shape: practice segments (seconds) separated by micro-rests (seconds). */
@Serializable
data class RpConfig(
    val practice: List<Int> = listOf(300, 180, 120),
    /** Micro-rest after each practice segment except the last one (size = practice.size - 1). 0 = no rest. */
    val rests: List<Int> = listOf(30, 30),
) {
    /** Clamped to sensible limits; the rest list always matches the segments. */
    fun sanitized(): RpConfig {
        val p = practice.take(MAX_SEGMENTS).map { it.coerceIn(MIN_PRACTICE_SEC, MAX_PRACTICE_SEC) }.ifEmpty { listOf(300) }
        val fallback = rests.lastOrNull() ?: DEFAULT_REST_SEC
        val r = List(p.size - 1) { i -> (rests.getOrNull(i) ?: fallback).coerceIn(0, MAX_REST_SEC) }
        return RpConfig(p, r)
    }

    val segments: Int get() = practice.size
    val plannedPracticeSec: Int get() = practice.sum()
    val plannedRestSec: Int get() = rests.sum()

    /** Stable identity of the shape, used to compare configurations in the analytics. */
    val signature: String get() = practice.joinToString("+") + "/" + rests.joinToString("+")

    /** "5′ · 3′ · 2′" */
    val label: String get() = practice.joinToString(" · ") { RpFormat.short(it) }

    /** "30″" when every micro-rest is the same, otherwise "30″ · 45″"; "" without rests. */
    val restLabel: String get() = when {
        rests.isEmpty() -> ""
        rests.distinct().size == 1 -> RpFormat.short(rests.first())
        else -> rests.joinToString(" · ") { RpFormat.short(it) }
    }

    fun withPractice(index: Int, sec: Int): RpConfig =
        copy(practice = practice.toMutableList().also { if (index in it.indices) it[index] = sec }).sanitized()

    fun withRest(index: Int, sec: Int): RpConfig =
        copy(rests = rests.toMutableList().also { if (index in it.indices) it[index] = sec }).sanitized()

    /** Adds a segment at the end (as long as the last one, with the last rest). */
    fun addSegment(): RpConfig {
        if (segments >= MAX_SEGMENTS) return this
        val last = practice.last()
        val rest = rests.lastOrNull() ?: DEFAULT_REST_SEC
        return RpConfig(practice + last, rests + rest).sanitized()
    }

    fun removeSegment(index: Int): RpConfig {
        if (segments <= 1 || index !in practice.indices) return this
        val p = practice.toMutableList().also { it.removeAt(index) }
        val r = rests.toMutableList().also { if (it.isNotEmpty()) it.removeAt(index.coerceAtMost(it.lastIndex)) }
        return RpConfig(p, r).sanitized()
    }

    companion object {
        const val MIN_PRACTICE_SEC = 15
        const val MAX_PRACTICE_SEC = 60 * 60
        const val MAX_REST_SEC = 15 * 60
        const val DEFAULT_REST_SEC = 30
        const val MAX_SEGMENTS = 12
        val DEFAULT = RpConfig()
    }
}

/** A saved shape. Built-in templates have negative ids and a [builtIn] key (named by the app). */
@Serializable
data class RpTemplate(val id: Long, val name: String, val config: RpConfig, val builtIn: String? = null)

object RpTemplates {
    val CLASSIC = RpTemplate(-1, "5-3-2", RpConfig(listOf(300, 180, 120), listOf(30, 30)), "classic")
    val SHORT = RpTemplate(-2, "3-2-1", RpConfig(listOf(180, 120, 60), listOf(20, 20)), "short")
    val DEEP = RpTemplate(-3, "8-5-3", RpConfig(listOf(480, 300, 180), listOf(45, 45)), "deep")
    val EVEN = RpTemplate(-4, "4×4", RpConfig(listOf(240, 240, 240, 240), listOf(30, 30, 30)), "even")
    val BUILT_IN = listOf(CLASSIC, SHORT, DEEP, EVEN)

    fun find(id: Long, saved: List<RpTemplate>): RpTemplate? = BUILT_IN.firstOrNull { it.id == id } ?: saved.firstOrNull { it.id == id }
}

/** The musician's Rest-Pause preferences (stored with the app settings). */
@Serializable
data class RestPausePrefs(
    /** Move on to the next segment by itself; otherwise every step waits for a tap. */
    val autoAdvance: Boolean = true,
    val sound: Boolean = true,
    val vibration: Boolean = true,
    /** Rest between two pieces' blocks, seconds. 0 = straight on. */
    val betweenPiecesSec: Int = 60,
    /** Template used for pieces without their own configuration. */
    val defaultTemplateId: Long = RpTemplates.CLASSIC.id,
    /** Start each new cycle of the day with the next piece (interleaving across cycles). */
    val rotateOrder: Boolean = true,
    /** Offer the optional concentration / fatigue rating in the rest after a block. */
    val askRatings: Boolean = true,
    /** Keep the display on while a cycle runs (the timer is exact either way). */
    val keepScreenOn: Boolean = true,
    /** The pieces of the last cycle, in order: the next cycle starts from them. */
    val lastPieceIds: List<Long> = emptyList(),
) {
    fun sanitized(): RestPausePrefs = copy(betweenPiecesSec = betweenPiecesSec.coerceIn(0, MAX_BETWEEN_SEC))

    companion object {
        const val MAX_BETWEEN_SEC = 15 * 60
        val BETWEEN_CHOICES = listOf(0, 30, 60, 90, 120, 180, 300)
    }
}

/** When in the day a cycle started. */
enum class RpSlot {
    MORNING, AFTERNOON, EVENING;

    companion object {
        fun ofHour(hour: Int): RpSlot = when (hour) {
            in 4..11 -> MORNING
            in 12..17 -> AFTERNOON
            else -> EVENING
        }

        fun parse(value: String?): RpSlot = entries.firstOrNull { it.name == value } ?: MORNING
    }
}

/** OPEN: running or paused, can be resumed. DONE: every step finished. CLOSED: ended early (kept, never penalised). */
enum class RpCycleStatus {
    OPEN, DONE, CLOSED;

    companion object {
        fun parse(value: String?): RpCycleStatus = entries.firstOrNull { it.name == value } ?: CLOSED
    }
}

enum class RpStepKind { PRACTICE, REST, PIECE_REST }

/**
 * One step of a cycle. [block] is the piece's block (for a [RpStepKind.PIECE_REST], the block
 * that has just ended); [segment] is the practice segment, or for a micro-rest the segment it
 * follows; -1 for the rest between pieces.
 */
@Serializable
data class RpStep(val kind: RpStepKind, val block: Int, val segment: Int, val ms: Long)

@Serializable
data class RpBlockPlan(val pieceId: Long, val config: RpConfig)

/** A whole cycle: the blocks in order and the flattened steps. Steps are stored, so a saved run never changes shape. */
@Serializable
data class RpPlan(
    val blocks: List<RpBlockPlan>,
    val betweenPiecesSec: Int,
    val autoAdvance: Boolean,
    val steps: List<RpStep>,
) {
    val totalMs: Long get() = steps.sumOf { it.ms }
    val plannedPracticeMs: Long get() = steps.filter { it.kind == RpStepKind.PRACTICE }.sumOf { it.ms }
    fun pieceOf(step: RpStep): Long = blocks[step.block].pieceId
}

object RestPausePlanner {
    /** Rotates the order so cycle [rotation] of the day starts with a different piece. */
    fun order(pieceIds: List<Long>, rotation: Int, rotate: Boolean): List<Long> {
        val ids = pieceIds.distinct()
        if (!rotate || ids.size < 2) return ids
        val k = Math.floorMod(rotation, ids.size)
        return ids.drop(k) + ids.take(k)
    }

    fun plan(blocks: List<RpBlockPlan>, betweenPiecesSec: Int, autoAdvance: Boolean): RpPlan {
        val clean = blocks.map { it.copy(config = it.config.sanitized()) }
        val between = betweenPiecesSec.coerceIn(0, RestPausePrefs.MAX_BETWEEN_SEC)
        val steps = ArrayList<RpStep>()
        clean.forEachIndexed { b, block ->
            val cfg = block.config
            cfg.practice.forEachIndexed { s, sec ->
                steps += RpStep(RpStepKind.PRACTICE, b, s, sec * 1000L)
                val rest = cfg.rests.getOrNull(s) ?: 0
                if (s < cfg.practice.lastIndex && rest > 0) steps += RpStep(RpStepKind.REST, b, s, rest * 1000L)
            }
            if (b < clean.lastIndex && between > 0) steps += RpStep(RpStepKind.PIECE_REST, b, -1, between * 1000L)
        }
        return RpPlan(clean, between, autoAdvance, steps)
    }
}

/** What a finished step actually took. [skipped] = ended early by the musician. */
@Serializable
data class RpStepResult(val index: Int, val ms: Long, val skipped: Boolean = false)

/** Optional self-ratings on a 1–5 scale. */
@Serializable
data class RpRating(val concentration: Int? = null, val fatigue: Int? = null) {
    val isEmpty: Boolean get() = concentration == null && fatigue == null
    fun sanitized() = RpRating(concentration?.coerceIn(1, 5), fatigue?.coerceIn(1, 5))
}

/** A boundary the clock crossed: what the musician is told (sound, vibration). */
enum class RpSignal { PRACTICE_START, REST_START, PIECE_REST_START, TIME_UP, CYCLE_DONE }

data class RpCrossing(val signal: RpSignal, val atElapsed: Long, val fromIndex: Int)

data class RpTick(val run: RpRun, val crossings: List<RpCrossing>)

/**
 * The cycle's timer as a pure state machine over a monotonic clock (`elapsedRealtime`, which
 * keeps counting while the phone sleeps). [since] is the clock value when the current running
 * span began (null = paused or waiting); [stepMs] is the time already spent in the step before
 * that span. Boundaries are computed, never sampled, so a late wake-up loses nothing: the next
 * step starts exactly where the previous one ended.
 */
@Serializable
data class RpRun(
    val plan: RpPlan,
    val index: Int = 0,
    val stepMs: Long = 0,
    val since: Long? = null,
    /** Manual mode: the step's time is up (already in [results]) and the next one waits for a tap. */
    val waiting: Boolean = false,
    val finished: Boolean = false,
    val results: List<RpStepResult> = emptyList(),
    /** Optional ratings per block index. */
    val ratings: Map<Int, RpRating> = emptyMap(),
) {
    val running: Boolean get() = since != null && !finished && !waiting
    val step: RpStep? get() = plan.steps.getOrNull(index)

    /** Folds the clock up to [now]: completes every step whose time has run out. */
    fun at(now: Long): RpTick {
        var r = this
        val crossings = ArrayList<RpCrossing>(2)
        while (!r.finished && !r.waiting) {
            val start = r.since ?: break
            val step = r.plan.steps.getOrNull(r.index) ?: break
            val elapsed = r.stepMs + (now - start).coerceAtLeast(0)
            if (elapsed < step.ms) break
            val boundary = start + (step.ms - r.stepMs)
            val results = r.results + RpStepResult(r.index, step.ms)
            val last = r.index >= r.plan.steps.lastIndex
            val from = r.index
            r = when {
                last -> r.copy(results = results, finished = true, since = null, stepMs = step.ms)
                r.plan.autoAdvance -> r.copy(results = results, index = r.index + 1, stepMs = 0, since = boundary)
                else -> r.copy(results = results, waiting = true, since = null, stepMs = step.ms)
            }
            val signal = when {
                r.finished -> RpSignal.CYCLE_DONE
                r.waiting -> RpSignal.TIME_UP
                else -> signalFor(r.plan.steps[r.index].kind)
            }
            crossings += RpCrossing(signal, boundary, from)
        }
        return RpTick(r, crossings)
    }

    fun pause(now: Long): RpRun {
        val r = at(now).run
        val start = r.since ?: return r
        return r.copy(stepMs = r.stepMs + (now - start).coerceAtLeast(0), since = null)
    }

    fun resume(now: Long): RpRun = if (finished || waiting || since != null) this else copy(since = now)

    /** Manual mode: starts the next step after a finished one. */
    fun next(now: Long): RpTick {
        val r = at(now).run
        if (!r.waiting) return RpTick(r, emptyList())
        return r.enter(r.index + 1, now)
    }

    /** Ends the current step early (what was practised counts) and starts the next one. */
    fun skip(now: Long): RpTick {
        val r = at(now).run
        if (r.finished) return RpTick(r, emptyList())
        if (r.waiting) return r.next(now)
        val spent = r.stepMs + (r.since?.let { (now - it).coerceAtLeast(0) } ?: 0)
        val done = r.copy(results = r.results + RpStepResult(r.index, spent, skipped = true))
        return done.enter(r.index + 1, now)
    }

    /** Leaves the current piece: on to the next piece's first practice segment (no rest in between). */
    fun skipBlock(now: Long): RpTick {
        val r = at(now).run
        if (r.finished) return RpTick(r, emptyList())
        val step = r.step ?: return RpTick(r, emptyList())
        val target = r.plan.steps.indices.firstOrNull { it > r.index && r.plan.steps[it].block > step.block && r.plan.steps[it].kind == RpStepKind.PRACTICE }
        val done = if (r.waiting) {
            r
        } else {
            val spent = r.stepMs + (r.since?.let { (now - it).coerceAtLeast(0) } ?: 0)
            r.copy(results = r.results + RpStepResult(r.index, spent, skipped = true))
        }
        return done.enter(target ?: r.plan.steps.size, now)
    }

    fun rate(block: Int, rating: RpRating): RpRun {
        val clean = rating.sanitized()
        return copy(ratings = if (clean.isEmpty) ratings - block else ratings + (block to clean))
    }

    private fun enter(target: Int, now: Long): RpTick {
        if (target >= plan.steps.size) {
            return RpTick(copy(finished = true, waiting = false, since = null), listOf(RpCrossing(RpSignal.CYCLE_DONE, now, index)))
        }
        val r = copy(index = target, stepMs = 0, since = now, waiting = false)
        return RpTick(r, listOf(RpCrossing(signalFor(plan.steps[target].kind), now, index)))
    }

    /** Milliseconds spent in the current step at [now] (whole step when waiting or finished). */
    fun stepElapsed(now: Long): Long {
        val step = step ?: return 0
        if (waiting || finished) return step.ms
        return (stepMs + (since?.let { (now - it).coerceAtLeast(0) } ?: 0)).coerceAtMost(step.ms)
    }

    /** Per-block tallies at [now] (the clock is folded first). */
    fun tallies(now: Long): List<RpBlockTally> = at(now).run.talliesFolded(now)

    private fun talliesFolded(now: Long): List<RpBlockTally> {
        val steps = plan.steps
        val net = LongArray(plan.blocks.size)
        val rest = LongArray(plan.blocks.size)
        val segDone = IntArray(plan.blocks.size)
        val touched = BooleanArray(plan.blocks.size)
        val skipped = BooleanArray(plan.blocks.size)
        for (res in results) {
            val s = steps.getOrNull(res.index) ?: continue
            touched[s.block] = true
            when (s.kind) {
                RpStepKind.PRACTICE -> {
                    net[s.block] += res.ms
                    segDone[s.block]++
                    if (res.skipped) skipped[s.block] = true
                }
                RpStepKind.REST -> rest[s.block] += res.ms
                RpStepKind.PIECE_REST -> Unit
            }
        }
        val cur = step
        if (cur != null && !finished && !waiting) {
            val e = stepElapsed(now)
            if (cur.kind != RpStepKind.PIECE_REST && (e > 0 || since != null)) touched[cur.block] = true
            when (cur.kind) {
                RpStepKind.PRACTICE -> net[cur.block] += e
                RpStepKind.REST -> rest[cur.block] += e
                RpStepKind.PIECE_REST -> Unit
            }
        }
        return plan.blocks.mapIndexed { b, block ->
            val planned = block.config.plannedPracticeSec * 1000L
            val done = segDone[b] >= block.config.segments
            RpBlockTally(
                block = b,
                pieceId = block.pieceId,
                netMs = net[b],
                restMs = rest[b],
                segmentsDone = segDone[b],
                segmentsTotal = block.config.segments,
                plannedPracticeMs = planned,
                completed = done && net[b] * 2 >= planned,
                started = touched[b],
                skippedAny = skipped[b],
                signature = block.config.signature,
                rating = ratings[b],
            )
        }
    }

    /** Everything the timer screen and the notification show. */
    fun view(now: Long): RpView {
        val r = at(now).run
        val steps = r.plan.steps
        val cur = r.step
        val elapsed = r.stepElapsed(now)
        val tallies = r.talliesFolded(now)
        var practice = 0L
        var restMs = 0L
        for (t in tallies) {
            practice += t.netMs
            restMs += t.restMs
        }
        // Rests between pieces belong to the cycle, not to a block.
        for (res in r.results) if (steps.getOrNull(res.index)?.kind == RpStepKind.PIECE_REST) restMs += res.ms
        if (cur?.kind == RpStepKind.PIECE_REST && !r.finished && !r.waiting) restMs += elapsed
        var passed = 0L
        for (res in r.results) passed += steps.getOrNull(res.index)?.ms ?: 0
        if (cur != null && !r.finished && !r.waiting) passed += elapsed
        val total = r.plan.totalMs.coerceAtLeast(1)
        val nextIndex = if (r.finished) null else (r.index + 1).takeIf { it < steps.size }
        val nextStep = nextIndex?.let { steps[it] }
        val curBlock = cur?.block ?: 0
        val nextPiece = when {
            cur == null -> null
            cur.kind == RpStepKind.PIECE_REST -> r.plan.blocks.getOrNull(cur.block + 1)?.pieceId
            else -> r.plan.blocks.getOrNull(curBlock + 1)?.pieceId
        }
        return RpView(
            step = if (r.finished) null else cur,
            index = r.index,
            elapsedMs = elapsed,
            remainingMs = ((cur?.ms ?: 0) - elapsed).coerceAtLeast(0),
            fraction = if (cur == null || cur.ms <= 0) 1f else (elapsed.toFloat() / cur.ms).coerceIn(0f, 1f),
            running = r.running,
            waiting = r.waiting,
            finished = r.finished,
            next = nextStep,
            pieceId = cur?.let { r.plan.blocks[if (it.kind == RpStepKind.PIECE_REST) (it.block + 1).coerceAtMost(r.plan.blocks.lastIndex) else it.block].pieceId },
            nextPieceId = nextPiece,
            netPracticeMs = practice,
            restMs = restMs,
            cycleFraction = (passed.toFloat() / total).coerceIn(0f, 1f),
            remainingCycleMs = (total - passed).coerceAtLeast(0),
            blocks = tallies,
        )
    }

    /** Clock value at which the current step will end if nothing changes (null when not running). */
    fun nextBoundary(): Long? {
        val start = since ?: return null
        if (finished || waiting) return null
        val step = step ?: return null
        return start + (step.ms - stepMs)
    }

    /** Net practice per piece at [now]. */
    fun netByPiece(now: Long): Map<Long, Long> {
        val m = LinkedHashMap<Long, Long>()
        for (t in tallies(now)) if (t.netMs > 0) m.merge(t.pieceId, t.netMs, Long::plus)
        return m
    }

    companion object {
        fun start(plan: RpPlan, now: Long): RpRun = RpRun(plan, since = if (plan.steps.isEmpty()) null else now, finished = plan.steps.isEmpty())

        fun signalFor(kind: RpStepKind): RpSignal = when (kind) {
            RpStepKind.PRACTICE -> RpSignal.PRACTICE_START
            RpStepKind.REST -> RpSignal.REST_START
            RpStepKind.PIECE_REST -> RpSignal.PIECE_REST_START
        }
    }
}

/** How one piece's block went. A block counts as completed when every segment ended and at least half the planned practice happened. */
data class RpBlockTally(
    val block: Int,
    val pieceId: Long,
    val netMs: Long,
    val restMs: Long,
    val segmentsDone: Int,
    val segmentsTotal: Int,
    val plannedPracticeMs: Long,
    val completed: Boolean,
    val started: Boolean,
    val skippedAny: Boolean,
    val signature: String,
    val rating: RpRating?,
)

data class RpView(
    /** The current step (null once the cycle is finished). */
    val step: RpStep?,
    val index: Int,
    val elapsedMs: Long,
    val remainingMs: Long,
    val fraction: Float,
    val running: Boolean,
    val waiting: Boolean,
    val finished: Boolean,
    val next: RpStep?,
    /** The piece being practised (during the rest between pieces: the one that comes next). */
    val pieceId: Long?,
    val nextPieceId: Long?,
    val netPracticeMs: Long,
    val restMs: Long,
    val cycleFraction: Float,
    val remainingCycleMs: Long,
    val blocks: List<RpBlockTally>,
) {
    val isRest: Boolean get() = step != null && step.kind != RpStepKind.PRACTICE
    val completedBlocks: Int get() = blocks.count { it.completed }
}

/** XP for real practice and completed blocks — never for rest, never taken away. */
object RestPauseXp {
    fun forBlock(netSec: Long, completed: Boolean, perMinute: Int, perBlock: Int): Long =
        (netSec.coerceAtLeast(0) / 60) * perMinute + if (completed) perBlock else 0

    fun forTallies(tallies: List<RpBlockTally>, perMinute: Int, perBlock: Int): Long =
        tallies.sumOf { forBlock(it.netMs / 1000, it.completed, perMinute, perBlock) }
}

object RpFormat {
    /** 300 → "5′", 90 → "1′30″", 45 → "45″". */
    fun short(sec: Int): String = when {
        sec >= 60 && sec % 60 == 0 -> "${sec / 60}′"
        sec >= 60 -> "${sec / 60}′${(sec % 60).toString().padStart(2, '0')}″"
        else -> "${sec}″"
    }

    /** Countdown text: 312_000 → "5:12", 3_725_000 → "1:02:05". Rounds up, so "0:00" only at the very end. */
    fun clock(ms: Long): String {
        val total = ((ms.coerceAtLeast(0) + 999) / 1000)
        val h = total / 3600
        val m = (total % 3600) / 60
        val s = total % 60
        return if (h > 0) "$h:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}" else "$m:${s.toString().padStart(2, '0')}"
    }
}
