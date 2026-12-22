package hu.voxbenedicta.irz.learn

import hu.voxbenedicta.irz.Db
import hu.voxbenedicta.irz.Row
import hu.voxbenedicta.irz.Tx
import hu.voxbenedicta.irz.clean
import hu.voxbenedicta.irz.cleanLine
import hu.voxbenedicta.irz.forbidden
import hu.voxbenedicta.irz.invalid
import hu.voxbenedicta.irz.need
import hu.voxbenedicta.irz.notFound
import hu.voxbenedicta.irz.parse
import hu.voxbenedicta.irz.people.Actor
import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.domain.irz.ActivityKind
import hu.voxbenedicta.repertoire.domain.irz.CreationKind
import hu.voxbenedicta.repertoire.domain.irz.Dimension
import hu.voxbenedicta.repertoire.domain.irz.EvidenceSource
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeType
import hu.voxbenedicta.repertoire.domain.irz.LifePhase
import hu.voxbenedicta.repertoire.domain.irz.LinkRole
import hu.voxbenedicta.repertoire.domain.irz.MaterialRole
import hu.voxbenedicta.repertoire.domain.irz.Perspective
import hu.voxbenedicta.repertoire.domain.irz.score.EarTraining
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import hu.voxbenedicta.repertoire.domain.progress.ProgressCommand
import hu.voxbenedicta.repertoire.domain.progress.ProgressEngine
import java.time.Instant
import java.time.LocalDate

/** Whose world it is, seen by [me]: my own, or that of a learner I teach. */
class Scope(val tx: Tx, val me: Actor, val learnerId: Long) {
    val own: Boolean get() = learnerId == me.id
    val teaching: Boolean get() = !own
}

/**
 * All changes to a learner's world. PostgreSQL already hides what the person may not see; here
 * stands who may change what: a learner owns their journal and their own judgement, a teacher
 * owns what they handed over, and neither can speak in the other's name.
 */
class Learning(private val db: Db) {
    fun <T> scope(me: Actor, learnerId: Long, block: Scope.() -> T): T = db.asUser(me.id) {
        if (learnerId != me.id && !(me.teaches && exists("select 1 from teaching where teacher_id = ? and student_id = ? and status = 'ACTIVE'", me.id, learnerId))) notFound()
        Scope(this, me, learnerId).block()
    }

    /** Finds the learner through a row the person can see. */
    fun <T> of(me: Actor, table: Table, id: Long, block: Scope.() -> T): T {
        val learner = db.asUser(me.id) { maybe("select learner_id from ${table.sql} where id = ?", id) { it.long("learner_id") } } ?: notFound()
        return scope(me, learner, block)
    }

    enum class Table(val sql: String) {
        WORK("works"), LEVEL("work_levels"), SECTION("work_sections"), MATERIAL("materials"), THREAD("threads"), STEP("steps"),
        JOURNAL("journal"), GOAL("goals"), KNOWLEDGE("knowledge"), LINK("knowledge_links"), CREATION("creations"), MESSAGE("messages"),
    }

    // ---- works ----

    fun addWork(me: Actor, learnerId: Long, w: WorkIn): Long = scope(me, learnerId) {
        val title = w.title.orEmpty().cleanLine(200).ifEmpty { invalid("title_missing") }
        val bars = w.totalBars?.takeIf { it in 1..Piece.MAX_BARS } ?: invalid("bars_bad")
        val p = PieceProgress.empty(bars)
        val pos = tx.long("select coalesce(max(position), 0) + 1 from works where learner_id = ?", learnerId)
        val id = tx.insert(
            """insert into works (learner_id, title, total_bars, bars, bar_max, transitions, transition_max, position, created_by) values (?, ?, ?, ?, ?, ?, ?, ?, ?) returning id""",
            learnerId, title, bars, p.bars.encode(), p.barMax.encode(), p.transitions.encode(), p.transitionMax.encode(), pos, me.id,
        )
        change(id, w.copy(title = null, totalBars = null))
        id
    }

    fun changeWork(me: Actor, id: Long, w: WorkIn) = of(me, Table.WORK, id) { change(id, w) }

    private fun Scope.change(id: Long, w: WorkIn) {
        fun set(column: String, value: Any?) { tx.run("update works set $column = ?, updated_at = now() where id = ?", value, id) }
        w.composer?.let { set("composer", it.cleanLine(120)) }
        w.title?.let { set("title", it.cleanLine(200).ifEmpty { invalid("title_missing") }) }
        w.movement?.let { set("movement", it.cleanLine(200)) }
        w.catalogue?.let { set("catalogue", it.cleanLine(60)) }
        w.keyName?.let { set("key_name", it.cleanLine(40)) }
        w.tempo?.let { set("tempo", it.takeIf { t -> t in 20..320 }) }
        w.difficulty?.let { set("difficulty", it.takeIf { d -> d in 1..10 }) }
        w.era?.let { set("era", parse<Era>(it)) }
        w.category?.let { set("category", need<PieceCategory>(it)) }
        w.phase?.let { set("phase", if (it.isEmpty()) null else need<LifePhase>(it)) }
        w.note?.let { set("note", it.clean(4000)) }
        w.sourceUrl?.let { set("source_url", link(it)) }
        w.favorite?.let { set("favorite", it) }
        w.archived?.let { set("archived", it) }
        w.position?.let { set("position", it) }
        w.lastBar?.let { tx.run("update works set last_bar = greatest(0, least(?, total_bars - 1)) where id = ?", it, id) }
        w.totalBars?.let { n ->
            if (n !in 1..Piece.MAX_BARS) invalid("bars_bad")
            store(id, progress(id).resized(n))
        }
    }

    private fun Scope.progress(id: Long): PieceProgress = tx.maybe("select * from works where id = ?", id) { progressOf(it) } ?: notFound()

    private fun Scope.store(id: Long, p: PieceProgress) {
        tx.run(
            "update works set total_bars = ?, bars = ?, bar_max = ?, transitions = ?, transition_max = ?, last_bar = least(last_bar, ? - 1), updated_at = now() where id = ?",
            p.totalBars, p.bars.encode(), p.barMax.encode(), p.transitions.encode(), p.transitionMax.encode(), p.totalBars, id,
        )
    }

    /** The bar map belongs to whoever plays the work, but a teacher may colour it during a lesson. */
    fun markBars(me: Actor, id: Long, b: BarsIn) = of(me, Table.WORK, id) {
        val before = tx.maybe("select * from works where id = ? for update", id) { progressOf(it) } ?: notFound()
        val last = before.totalBars - 1
        if (b.from !in 0..last || b.to !in b.from..last) invalid("place_bad")
        val command = if (b.transitions) ProgressCommand.SetTransitions((b.from until b.to).toList(), TransitionState.fromLevel(b.state))
        else ProgressCommand.SetBars((b.from..b.to).toList(), BarState.fromLevel(b.state))
        store(id, ProgressEngine.apply(before, command).after)
        if (own) tx.run("update works set last_practiced_at = now(), last_bar = ? where id = ?", b.from, id)
        tx.run("update works set completed_at = case when position('0' in bars) = 0 and position('1' in bars) = 0 then coalesce(completed_at, now()) end where id = ?", id)
    }

    /** What the learner wrote about it in the journal stays, with the title. */
    fun deleteWork(me: Actor, id: Long) = of(me, Table.WORK, id) {
        val by = tx.maybe("select created_by from works where id = ?", id) { it.longOrNull("created_by") }
        if (by != null && by != me.id) forbidden("not_yours_to_delete")
        if (teaching && tx.exists("select 1 from materials where work_id = ? and created_by = ?", id, learnerId)) forbidden("holds_learner_files")
        tx.run("delete from works where id = ?", id)
    }

    // ---- levels and sections ----

    fun addLevels(me: Actor, workId: Long, list: List<LevelIn>): List<Long> = of(me, Table.WORK, workId) {
        if (list.isEmpty() || list.size > 20) invalid("levels_count")
        var pos = tx.long("select coalesce(max(position), -1) from work_levels where work_id = ?", workId).toInt()
        list.map { l ->
            tx.insert(
                "insert into work_levels (learner_id, work_id, position, name, description) values (?, ?, ?, ?, ?) returning id",
                learnerId, workId, l.position ?: ++pos, l.name.orEmpty().cleanLine(120).ifEmpty { invalid("name_missing") }, l.description.orEmpty().clean(2000),
            )
        }
    }

    fun changeLevel(me: Actor, id: Long, l: LevelIn) = of(me, Table.LEVEL, id) {
        l.name?.let { tx.run("update work_levels set name = ? where id = ?", it.cleanLine(120).ifEmpty { invalid("name_missing") }, id) }
        l.description?.let { tx.run("update work_levels set description = ? where id = ?", it.clean(2000), id) }
        l.position?.let { to ->
            val work = tx.long("select work_id from work_levels where id = ?", id)
            val ids = tx.list("select id from work_levels where work_id = ? order by position, id", work) { it.long("id") }.toMutableList()
            ids.remove(id)
            ids.add(to.coerceIn(0, ids.size), id)
            ids.forEachIndexed { i, l2 -> tx.run("update work_levels set position = ? where id = ?", i, l2) }
        }
    }

    fun deleteLevel(me: Actor, id: Long) = of(me, Table.LEVEL, id) { tx.run("delete from work_levels where id = ?", id) }

    fun addSection(me: Actor, workId: Long, s: SectionIn): Long = of(me, Table.WORK, workId) {
        val (a, b) = place(workId, s.startBar, s.endBar)!!
        tx.insert(
            "insert into work_sections (learner_id, work_id, name, start_bar, end_bar, note) values (?, ?, ?, ?, ?, ?) returning id",
            learnerId, workId, s.name.cleanLine(120).ifEmpty { invalid("name_missing") }, a, b, s.note.clean(2000),
        )
    }

    fun deleteSection(me: Actor, id: Long) = of(me, Table.SECTION, id) { tx.run("delete from work_sections where id = ?", id) }

    /** Checks a range against the work's bars; null when none was given. */
    internal fun Scope.place(workId: Long?, from: Int?, to: Int?): Pair<Int, Int>? {
        if (from == null || workId == null) return null
        val bars = tx.maybe("select total_bars from works where id = ? and learner_id = ?", workId, learnerId) { it.int("total_bars") } ?: notFound()
        val end = to ?: from
        if (from !in 0 until bars || end !in from until bars) invalid("place_bad")
        return from to end
    }

    // ---- threads and steps ----

    fun saveThread(me: Actor, learnerId: Long, id: Long?, t: ThreadIn): Long = scope(me, learnerId) {
        if (t.steps.size > 24) invalid("steps_count")
        val at = place(t.workId, t.startBar, t.endBar)
        if (!tx.exists("select 1 from works where id = ? and learner_id = ?", t.workId, learnerId)) notFound()
        t.knowledgeId?.let { k -> if (!tx.exists("select 1 from knowledge where id = ? and learner_id = ?", k, learnerId)) notFound() }
        val title = t.title.cleanLine(160).ifEmpty { invalid("title_missing") }
        val threadId = if (id == null) {
            val origin = when { t.origin in setOf("SUGGESTED", "AI") -> t.origin!!; own -> "SELF"; else -> "TEACHER" }
            val pos = tx.long("select coalesce(max(position), 0) + 1 from threads where learner_id = ?", learnerId)
            tx.insert(
                "insert into threads (learner_id, work_id, title, idea, knowledge_id, start_bar, end_bar, visible, origin, position, created_by) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) returning id",
                learnerId, t.workId, title, t.idea.clean(4000), t.knowledgeId, at?.first, at?.second, t.visible || own, origin, pos, me.id,
            )
        } else {
            mayEditThread(id)
            tx.run(
                "update threads set work_id = ?, title = ?, idea = ?, knowledge_id = ?, start_bar = ?, end_bar = ?, visible = ?, updated_at = now() where id = ? and learner_id = ?",
                t.workId, title, t.idea.clean(4000), t.knowledgeId, at?.first, at?.second, t.visible || own, id, learnerId,
            )
            id
        }
        // Steps keep their identity (and with it their journal entries) as long as they are in the list.
        val had = tx.list("select id from steps where thread_id = ?", threadId) { it.long("id") }.toSet()
        val kept = t.steps.mapNotNull { it.id }.toSet()
        if (!had.containsAll(kept)) notFound()
        (had - kept).forEach { tx.run("delete from steps where id = ?", it) }
        t.steps.forEachIndexed { i, s ->
            val p = need<Perspective>(s.perspective)
            val kind = s.kind?.let { need<ActivityKind>(it) }
            val bars = place(t.workId, s.startBar, s.endBar)
            s.levelId?.let { l -> if (!tx.exists("select 1 from work_levels where id = ? and work_id = ?", l, t.workId)) notFound() }
            s.materialId?.let { m -> if (!tx.exists("select 1 from materials where id = ? and learner_id = ?", m, learnerId)) notFound() }
            val name = s.title.cleanLine(200).ifEmpty { invalid("title_missing") }
            val minutes = s.minutes.coerceIn(1, 240)
            if (s.id == null) tx.run(
                "insert into steps (learner_id, thread_id, perspective, kind, title, body, level_id, material_id, start_bar, end_bar, minutes, position) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                learnerId, threadId, p, kind, name, s.body.clean(8000), s.levelId, s.materialId, bars?.first, bars?.second, minutes, i,
            ) else tx.run(
                "update steps set perspective = ?, kind = ?, title = ?, body = ?, level_id = ?, material_id = ?, start_bar = ?, end_bar = ?, minutes = ?, position = ?, updated_at = now() where id = ? and thread_id = ?",
                p, kind, name, s.body.clean(8000), s.levelId, s.materialId, bars?.first, bars?.second, minutes, i, s.id, threadId,
            )
        }
        threadId
    }

    /** A learner reshapes only their own threads; a teacher every thread of the learner's. */
    private fun Scope.mayEditThread(id: Long) {
        val by = tx.maybe("select created_by from threads where id = ? and learner_id = ?", id, learnerId) { it.longOrNull("created_by") ?: 0 } ?: notFound()
        if (own && by != me.id) forbidden("teachers_thread")
    }

    fun threadStatus(me: Actor, id: Long, status: String) = of(me, Table.THREAD, id) {
        if (status !in setOf("OPEN", "RESTING", "DONE")) invalid("bad_value")
        tx.run("update threads set status = ?, updated_at = now() where id = ?", status, id)
    }

    fun deleteThread(me: Actor, id: Long) = of(me, Table.THREAD, id) { mayEditThread(id); tx.run("delete from threads where id = ?", id) }

    /** Any step can be started, finished, set aside or taken up again, in any order. */
    fun stepStatus(me: Actor, id: Long, status: String) = of(me, Table.STEP, id) { step(id, status) }

    private fun Scope.step(id: Long, status: String) {
        if (status !in setOf("OPEN", "DOING", "DONE", "ASIDE")) invalid("bad_value")
        tx.run("update steps set status = ?, updated_at = now(), done_at = case when ? = 'DONE' then coalesce(done_at, now()) end where id = ?", status, status, id)
        val thread = tx.long("select thread_id from steps where id = ?", id)
        val open = tx.exists("select 1 from steps where thread_id = ? and status in ('OPEN', 'DOING')", thread)
        tx.run("update threads set status = case when ? then 'OPEN' else 'DONE' end, updated_at = now() where id = ? and status <> 'RESTING'", open, thread)
    }

    // ---- journal ----

    /** Saves or updates by the client's own key, so sending the same entry twice is harmless. */
    fun saveJournal(me: Actor, j: JournalIn): Long = scope(me, me.id) {
        if (j.clientKey.length !in 8..64) invalid("bad_value")
        val kind = j.kind?.let { need<ActivityKind>(it) }
        val step = j.stepId?.let { s -> tx.maybe("select s.title, s.perspective, s.kind, s.start_bar, s.end_bar, t.work_id from steps s join threads t on t.id = s.thread_id where s.id = ? and s.learner_id = ?", s, me.id) { r ->
            StepRef(r.str("title"), r.str("perspective"), r.strOrNull("kind"), r.long("work_id"))
        } ?: notFound() }
        val workId = j.workId ?: step?.workId
        val work = workId?.let { w -> tx.maybe("select title, composer from works where id = ? and learner_id = ?", w, me.id) { r -> listOf(r.str("composer"), r.str("title")).filter { it.isNotEmpty() }.joinToString(": ") } ?: notFound() }
        val bars = place(workId, j.startBar, j.endBar)
        val perspective = j.perspective?.let { need<Perspective>(it).name } ?: step?.perspective ?: kind?.perspective?.name
        // An entry written offline keeps its own time, within reason.
        val now = Instant.now()
        val at = j.at?.let { Instant.ofEpochMilli(it) }?.takeIf { it.isBefore(now.plusSeconds(300)) && it.isAfter(now.minusSeconds(400L * 86_400)) } ?: now
        val total = j.total?.takeIf { it in 1..200 }
        val correct = j.correct?.takeIf { total != null && it in 0..total }
        val before = tx.maybe("select draft from journal where learner_id = ? and client_key = ?", me.id, j.clientKey) { it.bool("draft") }
        val id = tx.insert(
            """insert into journal (learner_id, client_key, work_id, work_title, step_id, step_title, kind, perspective, at, day, minutes, start_bar, end_bar, feel, note, discovery, correct, total, private, draft)
               values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               on conflict (learner_id, client_key) do update set work_id = excluded.work_id, work_title = excluded.work_title, step_id = excluded.step_id, step_title = excluded.step_title,
                 kind = excluded.kind, perspective = excluded.perspective, minutes = excluded.minutes, start_bar = excluded.start_bar, end_bar = excluded.end_bar, feel = excluded.feel,
                 note = excluded.note, discovery = excluded.discovery, correct = excluded.correct, total = excluded.total, private = excluded.private,
                 -- a late autosave never turns a finished entry back into a draft
                 draft = journal.draft and excluded.draft, updated_at = now()
               returning id""",
            me.id, j.clientKey, workId, work.orEmpty(), j.stepId, step?.title.orEmpty(), kind ?: step?.kind, perspective, at, LocalDate.ofInstant(at, me.zone),
            j.minutes.coerceIn(0, 1440), bars?.first, bars?.second, j.feel?.takeIf { it in 1..4 }, j.note.clean(8000), j.discovery.clean(4000), correct, total, j.private, j.draft,
        )
        if (!j.draft) {
            workId?.let { tx.run("update works set last_practiced_at = greatest(coalesce(last_practiced_at, ?), ?), last_bar = coalesce(?, last_bar) where id = ?", at, at, bars?.first, it) }
            if (j.stepId != null) {
                if (j.finishStep) step(j.stepId, "DONE")
                else tx.run("update steps set status = 'DOING', updated_at = now() where id = ? and status = 'OPEN'", j.stepId)
            }
            // A measured result is evidence for the ear, once.
            if (before != false && workId != null && total != null && correct != null && kind == ActivityKind.RECOGNISE) {
                EarTraining.stageFor(correct, total)?.let { stage ->
                    tx.run("insert into evidence (learner_id, work_id, dimension, stage, source, said_by, day, note) values (?, ?, ?, ?, 'RECORDED', ?, ?, ?)", me.id, workId, Dimension.AURAL, stage.value, me.id, me.today(), "$correct/$total")
                }
            }
        }
        id
    }

    private class StepRef(val title: String, val perspective: String, val kind: String?, val workId: Long)

    fun deleteJournal(me: Actor, id: Long) = of(me, Table.JOURNAL, id) {
        if (!own) forbidden()
        tx.run("delete from journal where id = ?", id)
    }

    fun journal(me: Actor, learnerId: Long, before: Long?, workId: Long?, limit: Int = 40): List<JournalDto> = scope(me, learnerId) {
        tx.list(
            "select * from journal where learner_id = ? and (?::timestamptz is null or at < ?) and (?::bigint is null or work_id = ?) order by at desc, id desc limit ?",
            learnerId, before?.let { Instant.ofEpochMilli(it) }, before?.let { Instant.ofEpochMilli(it) }, workId, workId, limit.coerceIn(1, 200), map = ::journalOf,
        )
    }

    // ---- judgements ----

    fun addEvidence(me: Actor, workId: Long, e: EvidenceIn) = of(me, Table.WORK, workId) {
        val d = need<Dimension>(e.dimension)
        if (e.stage !in 1..4) invalid("bad_value")
        e.materialId?.let { m -> if (!tx.exists("select 1 from materials where id = ? and learner_id = ?", m, learnerId)) notFound() }
        // Who speaks decides the source; nobody can choose it.
        val source = when { teaching -> "TEACHER"; e.materialId != null -> EvidenceSource.RECORDED.name; else -> EvidenceSource.SELF.name }
        // Changing one's mind within the same day replaces the statement.
        tx.run("delete from evidence where work_id = ? and dimension = ? and source = ? and said_by = ? and day = ?", workId, d, source, me.id, me.today())
        tx.run(
            "insert into evidence (learner_id, work_id, dimension, stage, source, material_id, said_by, day, note) values (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            learnerId, workId, d, e.stage, source, e.materialId, me.id, me.today(), e.note.clean(2000),
        )
    }

    // ---- goals ----

    fun addGoal(me: Actor, learnerId: Long, g: GoalIn): Long = scope(me, learnerId) {
        if (g.span !in SPANS) invalid("bad_value")
        g.workId?.let { w -> if (!tx.exists("select 1 from works where id = ? and learner_id = ?", w, learnerId)) notFound() }
        tx.insert(
            "insert into goals (learner_id, span, title, note, work_id, perspective, target_day, created_by) values (?, ?, ?, ?, ?, ?, ?, ?) returning id",
            learnerId, g.span, g.title.orEmpty().cleanLine(240).ifEmpty { invalid("title_missing") }, g.note.orEmpty().clean(2000), g.workId,
            g.perspective?.let { need<Perspective>(it) }, g.targetDay?.let { LocalDate.ofEpochDay(it) }, me.id,
        )
    }

    fun changeGoal(me: Actor, id: Long, g: GoalIn) = of(me, Table.GOAL, id) {
        g.title?.let { tx.run("update goals set title = ? where id = ?", it.cleanLine(240).ifEmpty { invalid("title_missing") }, id) }
        g.note?.let { tx.run("update goals set note = ? where id = ?", it.clean(2000), id) }
        g.span?.let { if (it !in SPANS) invalid("bad_value"); tx.run("update goals set span = ? where id = ?", it, id) }
        g.targetDay?.let { tx.run("update goals set target_day = ? where id = ?", if (it <= 0) null else LocalDate.ofEpochDay(it), id) }
        g.status?.let {
            if (it !in setOf("OPEN", "DONE", "LET_GO")) invalid("bad_value")
            tx.run("update goals set status = ?, closed_at = case when ? = 'OPEN' then null else now() end where id = ?", it, it, id)
        }
    }

    fun deleteGoal(me: Actor, id: Long) = of(me, Table.GOAL, id) { tx.run("delete from goals where id = ?", id) }

    // ---- musical ideas ----

    fun addKnowledge(me: Actor, learnerId: Long, k: KnowledgeIn): Long = scope(me, learnerId) {
        tx.insert(
            "insert into knowledge (learner_id, type, name, pattern, description) values (?, ?, ?, ?, ?) returning id",
            learnerId, need<KnowledgeType>(k.type), k.name.cleanLine(160).ifEmpty { invalid("name_missing") }, k.pattern.cleanLine(200), k.description.clean(4000),
        )
    }

    fun linkKnowledge(me: Actor, learnerId: Long, l: LinkIn): Long = scope(me, learnerId) {
        if (!tx.exists("select 1 from knowledge where id = ? and learner_id = ?", l.knowledgeId, learnerId)) notFound()
        val bars = place(l.workId, l.startBar, l.endBar)
        if (!tx.exists("select 1 from works where id = ? and learner_id = ?", l.workId, learnerId)) notFound()
        tx.insert(
            "insert into knowledge_links (learner_id, knowledge_id, work_id, role, start_bar, end_bar, note, day) values (?, ?, ?, ?, ?, ?, ?, ?) returning id",
            learnerId, l.knowledgeId, l.workId, need<LinkRole>(l.role), bars?.first, bars?.second, l.note.clean(2000), me.today(),
        )
    }

    fun deleteKnowledge(me: Actor, id: Long) = of(me, Table.KNOWLEDGE, id) { tx.run("delete from knowledge where id = ?", id) }
    fun deleteLink(me: Actor, id: Long) = of(me, Table.LINK, id) { tx.run("delete from knowledge_links where id = ?", id) }

    fun addCreation(me: Actor, c: CreationIn): Long = scope(me, me.id) {
        c.workId?.let { w -> if (!tx.exists("select 1 from works where id = ? and learner_id = ?", w, me.id)) notFound() }
        c.materialId?.let { m -> if (!tx.exists("select 1 from materials where id = ? and learner_id = ?", m, me.id)) notFound() }
        val id = tx.insert(
            "insert into creations (learner_id, kind, title, work_id, material_id, note, day) values (?, ?, ?, ?, ?, ?, ?) returning id",
            me.id, need<CreationKind>(c.kind), c.title.cleanLine(200).ifEmpty { invalid("title_missing") }, c.workId, c.materialId, c.note.clean(4000), me.today(),
        )
        for (k in c.knowledge.distinct().take(12)) {
            if (!tx.exists("select 1 from knowledge where id = ? and learner_id = ?", k, me.id)) notFound()
            tx.run("insert into knowledge_links (learner_id, knowledge_id, creation_id, role, day) values (?, ?, ?, 'APPLIED', ?)", me.id, k, id, me.today())
        }
        id
    }

    fun deleteCreation(me: Actor, id: Long) = of(me, Table.CREATION, id) { if (!own) forbidden(); tx.run("delete from creations where id = ?", id) }

    // ---- the learner's profile ----

    fun changeProfile(me: Actor, learnerId: Long, p: ProfileIn) = scope(me, learnerId) {
        fun set(column: String, value: Any?) { tx.run("update learner_profiles set $column = ?, updated_at = now() where learner_id = ?", value, learnerId) }
        p.instrument?.let { set("instrument", it.cleanLine(120)) }
        p.aims?.let { set("aims", it.clean(4000)) }
        p.weeklyMinutes?.let { set("weekly_minutes", it.coerceIn(0, 6000)) }
        p.standing?.takeIf { it.size == 4 }?.let { s -> listOf("play", "compose", "improvise", "listen").forEachIndexed { i, c -> set(c, s[i].coerceIn(1, 10)) } }
    }

    // ---- handing over from the library ----

    /**
     * Gives a learner their own copy of a library work. The copy lives its own life: it can be
     * simplified, extended or cut for this one person without touching the original. Files are
     * shared, not duplicated.
     */
    fun handOver(me: Actor, workId: Long, h: HandOver): Long {
        if (!me.teaches) forbidden()
        return scope(me, h.studentId) {
            if (own) invalid("bad_value")
            val t = learnerId
            if (!tx.exists("select 1 from works where id = ? and learner_id = ?", workId, me.id)) notFound()
            if (tx.exists("select 1 from works where origin_id = ? and learner_id = ?", workId, t)) invalid("already_handed_over")
            val pos = tx.long("select coalesce(max(position), 0) + 1 from works where learner_id = ?", t)
            val empty = PieceProgress.empty(tx.long("select total_bars from works where id = ?", workId).toInt())
            val copy = tx.insert(
                """insert into works (learner_id, composer, title, movement, catalogue, key_name, total_bars, bars, bar_max, transitions, transition_max, tempo, difficulty, era, note, source_url, position, origin_id, created_by)
                   select ?, composer, title, movement, catalogue, key_name, total_bars, ?, ?, ?, ?, tempo, difficulty, era, '', source_url, ?, id, ? from works where id = ? returning id""",
                t, empty.bars.encode(), empty.bars.encode(), empty.transitions.encode(), empty.transitions.encode(), pos, me.id, workId,
            )
            val levels = HashMap<Long, Long>()
            if (h.levels) tx.list("select * from work_levels where work_id = ? order by position, id", workId, map = ::levelOf).forEach { l ->
                levels[l.id] = tx.insert("insert into work_levels (learner_id, work_id, position, name, description) values (?, ?, ?, ?, ?) returning id", t, copy, l.position, l.name, l.description)
            }
            if (h.sections) tx.run("insert into work_sections (learner_id, work_id, name, start_bar, end_bar, note) select ?, ?, name, start_bar, end_bar, note from work_sections where work_id = ?", t, copy, workId)
            val materials = HashMap<Long, Long>()
            tx.list("select m.*, f.original_name, f.size_bytes from materials m left join files f on f.id = m.file_id where m.work_id = ? order by m.position, m.id", workId, map = ::materialOf)
                // Recordings of the teacher's own practice stay at home unless picked by name.
                .filter { m -> if (h.materials == null) !m.private && m.role != MaterialRole.OWN_RECORDING.name else m.id in h.materials }
                .forEach { m -> materials[m.id] = copyMaterial(m.id, t, copy, m.levelId?.let { levels[it] }) }
            val ideas = HashMap<Long, Long>()
            if (h.knowledge) tx.list("select distinct k.* from knowledge k join knowledge_links l on l.knowledge_id = k.id where l.work_id = ?", workId) { it.long("id") to it.str("name") }.forEach { (k, name) ->
                // The learner may already know this idea from another work: then the two works meet in it.
                val there = tx.maybe("select id from knowledge where learner_id = ? and lower(name) = lower(?)", t, name) { it.long("id") }
                    ?: tx.insert("insert into knowledge (learner_id, type, name, pattern, description) select ?, type, name, pattern, description from knowledge where id = ? returning id", t, k)
                ideas[k] = there
                tx.run(
                    "insert into knowledge_links (learner_id, knowledge_id, work_id, role, start_bar, end_bar, note, day) select ?, ?, ?, 'MET', start_bar, end_bar, note, ? from knowledge_links where knowledge_id = ? and work_id = ? and role = 'MET'",
                    t, there, copy, me.today(), k, workId,
                )
            }
            if (h.threads) tx.list("select * from threads where work_id = ? and learner_id = ? order by position, id", workId, me.id, map = ::threadOf).forEach { th ->
                val nt = tx.insert(
                    "insert into threads (learner_id, work_id, title, idea, knowledge_id, start_bar, end_bar, visible, origin, position, created_by) values (?, ?, ?, ?, ?, ?, ?, true, 'TEACHER', ?, ?) returning id",
                    t, copy, th.title, th.idea, th.knowledgeId?.let { ideas[it] }, th.startBar, th.endBar, th.position, me.id,
                )
                tx.list("select * from steps where thread_id = ? order by position, id", th.id, map = ::stepOf).forEach { s ->
                    tx.run(
                        "insert into steps (learner_id, thread_id, perspective, kind, title, body, level_id, material_id, start_bar, end_bar, minutes, position) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                        t, nt, s.perspective, s.kind, s.title, s.body, s.levelId?.let { levels[it] }, s.materialId?.let { materials[it] }, s.startBar, s.endBar, s.minutes, s.position,
                    )
                }
            }
            copy
        }
    }

    /** One more material for a work that was handed over earlier. */
    fun shareMaterial(me: Actor, materialId: Long, toWork: Long): Long {
        if (!me.teaches) forbidden()
        return of(me, Table.WORK, toWork) {
            if (own) invalid("bad_value")
            if (!tx.exists("select 1 from materials where id = ? and learner_id = ?", materialId, me.id)) notFound()
            copyMaterial(materialId, learnerId, toWork, null)
        }
    }

    private fun Scope.copyMaterial(id: Long, learner: Long, work: Long, level: Long?): Long {
        val n = tx.insert(
            """insert into materials (learner_id, work_id, level_id, role, format, perspective, title, note, file_id, body, url, source, length, keepable, position, created_by)
               select ?, ?, ?, role, format, perspective, title, note, file_id, body, url, source, length, keepable, position, ? from materials where id = ? returning id""",
            learner, work, level, me.id, id,
        )
        tx.run("insert into anchors (learner_id, material_id, bar, value) select ?, ?, bar, value from anchors where material_id = ?", learner, n, id)
        return n
    }

    companion object {
        private val SPANS = setOf("DAY", "WEEK", "LONG")

        fun link(s: String): String? = s.trim().take(1000).takeIf { Regex("^https?://[^\\s\"'<>]+$").matches(it) }

        fun progressOf(r: Row): PieceProgress = PieceProgress.decode(r.int("total_bars"), r.str("bars"), r.str("bar_max"), r.str("transitions"), r.str("transition_max"))
        fun levelOf(r: Row) = LevelDto(r.long("id"), r.long("work_id"), r.int("position"), r.str("name"), r.str("description"))
        fun sectionOf(r: Row) = SectionDto(r.long("id"), r.long("work_id"), r.str("name"), r.int("start_bar"), r.int("end_bar"), r.str("note"))
        /** Needs original_name and size_bytes joined in from files. */
        fun materialOf(r: Row) = MaterialDto(
            r.long("id"), r.long("learner_id"), r.longOrNull("work_id"), r.longOrNull("level_id"), r.str("role"), r.str("format"), r.strOrNull("perspective"), r.str("title"), r.str("note"),
            r.uuidOrNull("file_id") != null, r.str("original_name"), r.longOrNull("size_bytes") ?: 0, r.strOrNull("body"), r.strOrNull("url"), r.str("source"), r.longOrNull("length"),
            r.bool("private"), r.bool("keepable"), r.longOrNull("created_by"), r.time("created_at"),
        )
        fun threadOf(r: Row) = ThreadDto(
            r.long("id"), r.long("learner_id"), r.long("work_id"), r.str("title"), r.str("idea"), r.longOrNull("knowledge_id"), r.intOrNull("start_bar"), r.intOrNull("end_bar"),
            r.str("status"), r.str("origin"), r.bool("visible"), r.int("position"), r.longOrNull("created_by"), r.time("created_at"), r.time("updated_at"),
        )
        fun stepOf(r: Row) = StepDto(
            r.long("id"), r.long("thread_id"), r.str("perspective"), r.strOrNull("kind"), r.str("title"), r.str("body"), r.longOrNull("level_id"), r.longOrNull("material_id"),
            r.intOrNull("start_bar"), r.intOrNull("end_bar"), r.int("minutes"), r.int("position"), r.str("status"), r.time("updated_at"), r.timeOrNull("done_at"),
        )
        fun journalOf(r: Row) = JournalDto(
            r.long("id"), r.str("client_key"), r.longOrNull("work_id"), r.str("work_title"), r.longOrNull("step_id"), r.str("step_title"), r.strOrNull("kind"), r.strOrNull("perspective"),
            r.time("at"), r.day("day"), r.int("minutes"), r.intOrNull("start_bar"), r.intOrNull("end_bar"), r.intOrNull("feel"), r.str("note"), r.str("discovery"),
            r.intOrNull("correct"), r.intOrNull("total"), r.bool("private"), r.bool("draft"),
        )
        fun goalOf(r: Row) = GoalDto(
            r.long("id"), r.str("span"), r.str("title"), r.str("note"), r.longOrNull("work_id"), r.strOrNull("perspective"), r.dayOrNull("target_day"), r.str("status"),
            r.longOrNull("created_by"), r.time("created_at"), r.timeOrNull("closed_at"),
        )
    }
}
