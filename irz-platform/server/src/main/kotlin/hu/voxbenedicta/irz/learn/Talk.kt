package hu.voxbenedicta.irz.learn

import hu.voxbenedicta.irz.Db
import hu.voxbenedicta.irz.Row
import hu.voxbenedicta.irz.clean
import hu.voxbenedicta.irz.files.Materials
import hu.voxbenedicta.irz.files.Received
import hu.voxbenedicta.irz.forbidden
import hu.voxbenedicta.irz.invalid
import hu.voxbenedicta.irz.notFound
import hu.voxbenedicta.irz.people.Actor
import kotlinx.serialization.Serializable
import java.time.Instant

@Serializable
data class MessageDto(
    val id: Long, val learnerId: Long, val teacherId: Long, val authorId: Long, val clientKey: String, val kind: String, val body: String, val hasAudio: Boolean,
    val workId: Long?, val workTitle: String?, val stepId: Long?, val stepTitle: String?, val journalId: Long?, val materialId: Long?, val materialTitle: String?, val materialFormat: String?,
    val atMs: Long?, val startBar: Int?, val endBar: Int?, val replyTo: Long?, val createdAt: Long, val readAt: Long?, val resolvedAt: Long?,
)

@Serializable
data class MessageIn(
    /** The other side: the learner (when a teacher writes) or the teacher (when a learner writes; may be left out with one teacher). */
    val to: Long? = null, val clientKey: String, val kind: String = "NOTE", val body: String = "", val workId: Long? = null, val stepId: Long? = null, val journalId: Long? = null,
    val materialId: Long? = null, val atMs: Long? = null, val startBar: Int? = null, val endBar: Int? = null, val replyTo: Long? = null,
    /** A teacher's answer that leaves the question open. */
    val keepOpen: Boolean = false,
)

/** What waits for a person: unread words and, for a teacher, questions without an answer. */
@Serializable data class PulseDto(val unread: Int, val questions: Int, val latest: Long)

/** The conversation of one learner with one teacher. Every sentence can point at a bar, a step or a second of a recording. */
class Talk(private val db: Db, private val learning: Learning, private val materials: Materials) {
    fun list(me: Actor, learnerId: Long, teacherId: Long?, before: Long?, workId: Long?, limit: Int = 60): List<MessageDto> = learning.scope(me, learnerId) {
        tx.list(
            "$SELECT where m.learner_id = ? and (?::bigint is null or m.teacher_id = ?) and (?::bigint is null or m.id < ?) and (?::bigint is null or m.work_id = ?) order by m.id desc limit ?",
            learnerId, if (own) teacherId else me.id, if (own) teacherId else me.id, before, before, workId, workId, limit.coerceIn(1, 200), map = ::message,
        ).reversed()
    }

    fun send(me: Actor, m: MessageIn, audio: Pair<Received, String>? = null): MessageDto {
        if (m.clientKey.length !in 8..64) invalid("bad_value")
        val body = m.body.clean(8000)
        if (body.isEmpty() && audio == null && m.materialId == null) invalid("text_missing")
        // A learner writes in their own world, a teacher in the learner's.
        val asTeacher = m.to != null && db.asUser(me.id) { exists("select 1 from teaching where teacher_id = ? and student_id = ? and status = 'ACTIVE'", me.id, m.to) }
        val learnerId = if (asTeacher) m.to!! else me.id
        return learning.scope(me, learnerId) {
            val teacherId = if (asTeacher) me.id else {
                val mine = tx.list("select teacher_id from teaching where student_id = ? and status = 'ACTIVE' order by since", me.id) { it.long("teacher_id") }
                (if (m.to == null) mine.firstOrNull() else m.to.takeIf { it in mine }) ?: forbidden("no_teacher")
            }
            tx.maybe("$SELECT where m.author_id = ? and m.client_key = ?", me.id, m.clientKey, map = ::message)?.let { return@scope it }
            if (m.kind !in KINDS || (m.kind == "FEEDBACK" && !asTeacher)) invalid("bad_value")
            fun mine(table: String, id: Long?) { if (id != null && !tx.exists("select 1 from $table where id = ? and learner_id = ?", id, learnerId)) notFound() }
            mine("works", m.workId); mine("steps", m.stepId); mine("journal", m.journalId); mine("materials", m.materialId)
            m.replyTo?.let { r -> if (!tx.exists("select 1 from messages where id = ? and learner_id = ? and teacher_id = ?", r, learnerId, teacherId)) notFound() }
            val bars = with(learning) { place(m.workId, m.startBar, m.endBar) }
            val file = audio?.let { (r, name) -> with(materials) { storeFile(r, name) } }
            if (file != null && !file.second.mime.startsWith("audio/") && !file.second.mime.startsWith("video/")) invalid("file_kind_unknown")
            val id = tx.insert(
                "insert into messages (learner_id, teacher_id, author_id, client_key, kind, body, file_id, work_id, step_id, journal_id, material_id, at_ms, start_bar, end_bar, reply_to) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) returning id",
                learnerId, teacherId, me.id, m.clientKey, m.kind, body, file?.first, m.workId, m.stepId, m.journalId, m.materialId, m.atMs?.takeIf { it >= 0 }, bars?.first, bars?.second, m.replyTo,
            )
            if (asTeacher && !m.keepOpen) m.replyTo?.let { tx.run("update messages set resolved_at = coalesce(resolved_at, now()) where id = ? and kind = 'QUESTION'", it) }
            tx.maybe("$SELECT where m.id = ?", id, map = ::message)!!
        }
    }

    fun read(me: Actor, learnerId: Long, upTo: Long) = learning.scope(me, learnerId) {
        tx.run("update messages set read_at = now() where learner_id = ? and author_id <> ? and read_at is null and id <= ? and (? or teacher_id = ?)", learnerId, me.id, upTo, own, me.id)
    }

    /** Either side may say that a question is settled, or open it again. */
    fun resolve(me: Actor, id: Long, done: Boolean) = learning.of(me, Learning.Table.MESSAGE, id) {
        tx.run("update messages set resolved_at = case when ? then coalesce(resolved_at, now()) end where id = ? and kind = 'QUESTION'", done, id)
    }

    /** One's own words can be taken back. */
    fun delete(me: Actor, id: Long) {
        learning.of(me, Learning.Table.MESSAGE, id) { if (tx.run("delete from messages where id = ? and author_id = ?", id, me.id) == 0) forbidden("not_yours") }
        materials.sweep()
    }

    fun pulse(me: Actor): PulseDto = db.asUser(me.id) {
        maybe(
            """select count(*) filter (where author_id <> ? and read_at is null) as unread, count(*) filter (where kind = 'QUESTION' and resolved_at is null and author_id <> ?) as questions,
               coalesce(max(id), 0) as latest from messages where learner_id = ? or teacher_id = ?""", me.id, me.id, me.id, me.id,
        ) { PulseDto(it.int("unread"), it.int("questions"), it.long("latest")) }!!
    }

    // ---- the teacher's desk ----

    @Serializable data class StudentCard(
        val learner: LearnerDto, val status: String, val since: Long, val lastSeenAt: Long?, val unread: Int, val questions: Int, val minutesWeek: Int, val entriesWeek: Int,
        val lights: List<Float>, val works: Int, val openSteps: Int, val doneWeek: Int, val lastEntryAt: Long?,
    )
    @Serializable data class NewsItem(val learnerId: Long, val learnerName: String, val at: Long, val entry: JournalDto? = null, val material: MaterialDto? = null, val isNew: Boolean)
    @Serializable data class DeskDto(val students: List<StudentCard>, val questions: List<MessageDto>, val news: List<NewsItem>)

    fun desk(me: Actor): DeskDto = db.asUser(me.id) {
        val students = list("select t.student_id, t.since, t.seen_at, u.name, u.status, u.last_seen_at from teaching t join users u on u.id = t.student_id where t.teacher_id = ? and t.status = 'ACTIVE' order by lower(u.name)", me.id) {
            Student(it.long("student_id"), it.str("name"), it.str("status"), it.time("since"), it.time("seen_at"), it.timeOrNull("last_seen_at"))
        }
        val weekAgo = me.today().minusDays(6)
        val cards = students.map { s ->
            val w = WorldData.of(this, me, s.id)
            val works = w.workRows.filter { !it.piece.archived }.map { w.work(it) }
            val week = w.activities.filter { it.day >= weekAgo.toEpochDay() }
            StudentCard(
                WorldData.learner(this, s.id), s.status, s.since, s.lastSeen,
                long("select count(*) from messages where learner_id = ? and teacher_id = ? and author_id <> ? and read_at is null", s.id, me.id, me.id).toInt(),
                long("select count(*) from messages where learner_id = ? and teacher_id = ? and kind = 'QUESTION' and resolved_at is null and author_id <> ?", s.id, me.id, me.id).toInt(),
                week.sumOf { it.minutes }, week.size,
                (0..3).map { p -> if (works.isEmpty()) 0f else works.map { it.lights[p] }.average().toFloat() },
                works.size, w.steps.count { st -> st.status == "OPEN" || st.status == "DOING" }, w.steps.count { st -> (st.doneAt ?: 0) >= weekAgo.atStartOfDay(me.zone).toInstant().toEpochMilli() },
                w.activities.firstOrNull()?.at,
            )
        }
        val questions = list("$SELECT where m.teacher_id = ? and m.author_id <> ? and m.kind = 'QUESTION' and m.resolved_at is null order by m.id", me.id, me.id, map = ::message)
        val names = students.associateBy { it.id }
        val since = Instant.now().minusSeconds(14 * 86_400)
        val entries = list("select * from journal where learner_id <> ? and at > ? and (note <> '' or discovery <> '' or step_id is not null or total is not null) order by at desc limit 40", me.id, since) { r ->
            val s = names[r.long("learner_id")] ?: return@list null
            NewsItem(s.id, s.name, r.time("at"), entry = Learning.journalOf(r), isNew = r.time("updated_at") > s.seen)
        }.filterNotNull()
        val recordings = list(
            "select m.*, f.original_name, f.size_bytes from materials m left join files f on f.id = m.file_id where m.learner_id <> ? and m.created_by = m.learner_id and m.created_at > ? order by m.created_at desc limit 20", me.id, since,
        ) { r ->
            val s = names[r.long("learner_id")] ?: return@list null
            NewsItem(s.id, s.name, r.time("created_at"), material = Learning.materialOf(r), isNew = r.time("created_at") > s.seen)
        }.filterNotNull()
        DeskDto(cards, questions, (entries + recordings).sortedByDescending { it.at }.take(40))
    }

    private class Student(val id: Long, val name: String, val status: String, val since: Long, val seen: Long, val lastSeen: Long?)

    fun seen(me: Actor, studentId: Long) = db.asUser(me.id) { run("update teaching set seen_at = now() where teacher_id = ? and student_id = ?", me.id, studentId) }

    fun note(me: Actor, studentId: Long): String = learning.scope(me, studentId) { if (own) forbidden(); tx.maybe("select body from teacher_notes where teacher_id = ? and learner_id = ?", me.id, studentId) { it.str("body") }.orEmpty() }

    fun setNote(me: Actor, studentId: Long, body: String) = learning.scope(me, studentId) {
        if (own) forbidden()
        tx.run("insert into teacher_notes (teacher_id, learner_id, body) values (?, ?, ?) on conflict (teacher_id, learner_id) do update set body = excluded.body, updated_at = now()", me.id, studentId, body.clean(20_000))
    }

    companion object {
        private val KINDS = setOf("NOTE", "QUESTION", "FEEDBACK")
        private const val SELECT = """select m.*, w.title as work_title, s.title as step_title, x.title as material_title, x.format as material_format from messages m
            left join works w on w.id = m.work_id left join steps s on s.id = m.step_id left join materials x on x.id = m.material_id"""

        fun message(r: Row) = MessageDto(
            r.long("id"), r.long("learner_id"), r.long("teacher_id"), r.long("author_id"), r.str("client_key"), r.str("kind"), r.str("body"), r.uuidOrNull("file_id") != null,
            r.longOrNull("work_id"), r.strOrNull("work_title"), r.longOrNull("step_id"), r.strOrNull("step_title"), r.longOrNull("journal_id"), r.longOrNull("material_id"), r.strOrNull("material_title"), r.strOrNull("material_format"),
            r.longOrNull("at_ms"), r.intOrNull("start_bar"), r.intOrNull("end_bar"), r.longOrNull("reply_to"), r.time("created_at"), r.timeOrNull("read_at"), r.timeOrNull("resolved_at"),
        )
    }
}
