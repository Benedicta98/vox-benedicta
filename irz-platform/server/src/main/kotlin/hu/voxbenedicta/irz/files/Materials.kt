package hu.voxbenedicta.irz.files

import hu.voxbenedicta.irz.Config
import hu.voxbenedicta.irz.Db
import hu.voxbenedicta.irz.clean
import hu.voxbenedicta.irz.cleanLine
import hu.voxbenedicta.irz.forbidden
import hu.voxbenedicta.irz.invalid
import hu.voxbenedicta.irz.learn.AnchorDto
import hu.voxbenedicta.irz.learn.Learning
import hu.voxbenedicta.irz.learn.MaterialDto
import hu.voxbenedicta.irz.learn.MaterialIn
import hu.voxbenedicta.irz.learn.Scope
import hu.voxbenedicta.irz.need
import hu.voxbenedicta.irz.notFound
import hu.voxbenedicta.irz.parse
import hu.voxbenedicta.irz.people.Actor
import hu.voxbenedicta.repertoire.domain.irz.Classifier
import hu.voxbenedicta.repertoire.domain.irz.MaterialFormat
import hu.voxbenedicta.repertoire.domain.irz.MaterialRole
import hu.voxbenedicta.repertoire.domain.irz.Perspective
import hu.voxbenedicta.repertoire.domain.irz.score.EarKind
import hu.voxbenedicta.repertoire.domain.irz.score.EarQuestion
import hu.voxbenedicta.repertoire.domain.irz.score.EarSection
import hu.voxbenedicta.repertoire.domain.irz.score.EarSource
import hu.voxbenedicta.repertoire.domain.irz.score.EarTraining
import hu.voxbenedicta.repertoire.domain.irz.score.MidiReader
import hu.voxbenedicta.repertoire.domain.irz.score.MusicXmlFile
import hu.voxbenedicta.repertoire.domain.irz.score.MusicXmlParser
import hu.voxbenedicta.repertoire.domain.irz.score.Score
import hu.voxbenedicta.repertoire.domain.irz.score.ScoreFormatException
import kotlinx.serialization.Serializable
import java.nio.file.Files
import java.nio.file.Path
import java.util.UUID

/** A file on its way out: only made for someone who may have it. */
class Served(private val find: () -> Path, val mime: String, val name: String, val keepable: Boolean) {
    /** Asked for after the database is done: the file may have to come from afar. */
    val path: Path by lazy(find)
}

/** One note to sound: start and length in milliseconds, pitch, the part it belongs to. */
@Serializable data class NoteDto(val t: Int, val d: Int, val m: Int, val p: Int)
@Serializable data class PlayDto(val bars: Int, val from: Int, /** Start of every bar in ms, and the end. */ val starts: List<Long>, val notes: List<NoteDto>, val parts: List<String>, val tempo: Int)
@Serializable data class EarOptionDto(val key: String, val number: Int, val label: String)
@Serializable data class EarQuestionDto(val kind: String, val startBar: Int, val options: List<EarOptionDto>, val answer: Int, val notes: List<NoteDto>)
@Serializable data class EarDto(val kinds: List<String>, val questions: List<EarQuestionDto>)

class Materials(private val db: Db, private val learning: Learning, private val blobs: BlobStore, private val config: Config) {
    val incoming: Path get() = blobs.incoming

    /**
     * Takes a received file into a learner's world. A teacher's file is the learner's to read; a
     * learner's own file may be private.
     */
    fun addFile(me: Actor, learnerId: Long, workId: Long?, received: Received, name: String, m: MaterialIn): MaterialDto {
        var stored: UUID? = null
        try {
            return learning.scope(me, learnerId) {
                val fileId = storeFile(received, name)
                stored = fileId.first
                val format = fileId.second.format
                if (workId != null && !tx.exists("select 1 from works where id = ? and learner_id = ?", workId, learnerId)) notFound()
                val role = m.role?.let { need<MaterialRole>(it) } ?: Classifier.roleOfFile(name, format)
                val score = readable(format, received.file.takeIf { Files.exists(it) } ?: blobs.path(fileId.first))
                val id = tx.insert(
                    """insert into materials (learner_id, work_id, level_id, role, format, perspective, title, note, file_id, source, length, private, keepable, created_by)
                       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) returning id""",
                    learnerId, workId, level(m.levelId, workId), role, format, m.perspective?.let { need<Perspective>(it) }, m.title.orEmpty().cleanLine(200).ifEmpty { name.substringBeforeLast('.').cleanLine(200).ifEmpty { "–" } },
                    m.note.orEmpty().clean(4000), fileId.first, m.source.orEmpty().cleanLine(200), score?.size?.toLong(), own && m.private == true, m.keepable ?: own, me.id,
                )
                find(id)
            }
        } catch (e: Throwable) {
            stored?.let { blobs.delete(it) }
            throw e
        } finally {
            Files.deleteIfExists(received.file)
        }
    }

    /** Puts the bytes away and notes them in the files table. */
    internal fun Scope.storeFile(r: Received, name: String): Pair<UUID, Sniffed> {
        val kind = Sniffer.sniff(r.head, name)
        val used = tx.long("select coalesce(sum(f.size_bytes), 0) from (select distinct m.file_id from materials m where m.learner_id = ? and m.file_id is not null) x join files f on f.id = x.file_id", learnerId)
        if (used + r.size > config.learnerQuotaBytes) invalid("quota_full")
        val id = UUID.randomUUID()
        tx.run("insert into files (id, uploaded_by, sha256, size_bytes, format, mime, original_name) values (?, ?, ?, ?, ?, ?, ?)", id, me.id, r.sha256, r.size, kind.format, kind.mime, name.cleanLine(200))
        blobs.put(id, r.file)
        return id to kind
    }

    private fun Scope.level(id: Long?, workId: Long?): Long? {
        if (id == null || id == 0L) return null
        if (!tx.exists("select 1 from work_levels where id = ? and work_id = ?", id, workId)) notFound()
        return id
    }

    /** A text or a link. */
    fun addText(me: Actor, learnerId: Long, workId: Long?, m: MaterialIn): MaterialDto = learning.scope(me, learnerId) {
        if (workId != null && !tx.exists("select 1 from works where id = ? and learner_id = ?", workId, learnerId)) notFound()
        val url = m.url?.let { Learning.link(it) ?: invalid("link_bad") }
        val body = m.body?.clean(60_000)?.ifEmpty { null }
        if (url == null && body == null) invalid("text_missing")
        val id = tx.insert(
            "insert into materials (learner_id, work_id, level_id, role, format, perspective, title, note, body, url, source, private, keepable, created_by) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, true, ?) returning id",
            learnerId, workId, level(m.levelId, workId), m.role?.let { need<MaterialRole>(it) } ?: MaterialRole.OTHER, if (url != null) MaterialFormat.LINK else MaterialFormat.TEXT, m.perspective?.let { need<Perspective>(it) },
            m.title.orEmpty().cleanLine(200).ifEmpty { invalid("title_missing") }, m.note.orEmpty().clean(4000), body, url, m.source.orEmpty().cleanLine(200), own && m.private == true, me.id,
        )
        find(id)
    }

    private fun Scope.find(id: Long): MaterialDto = tx.maybe("select m.*, f.original_name, f.size_bytes from materials m left join files f on f.id = m.file_id where m.id = ?", id, map = Learning::materialOf) ?: notFound()

    /** Everyone changes only what they brought; the learner alone decides what is private. */
    fun change(me: Actor, id: Long, m: MaterialIn): MaterialDto = learning.of(me, Learning.Table.MATERIAL, id) {
        val now = find(id)
        if (now.createdBy != null && now.createdBy != me.id && !(teaching && now.createdBy != learnerId)) forbidden("not_yours")
        fun set(column: String, value: Any?) { tx.run("update materials set $column = ? where id = ?", value, id) }
        m.title?.let { set("title", it.cleanLine(200).ifEmpty { invalid("title_missing") }) }
        m.note?.let { set("note", it.clean(4000)) }
        m.role?.let { set("role", need<MaterialRole>(it)) }
        m.perspective?.let { set("perspective", if (it.isEmpty()) null else need<Perspective>(it)) }
        m.levelId?.let { set("level_id", level(it, now.workId)) }
        m.body?.let { if (now.format == MaterialFormat.TEXT.name && !now.hasFile) set("body", it.clean(60_000)) }
        m.source?.let { set("source", it.cleanLine(200)) }
        m.private?.let { if (own && now.createdBy == me.id) set("private", it) }
        m.keepable?.let { set("keepable", it) }
        find(id)
    }

    fun delete(me: Actor, id: Long) {
        learning.of(me, Learning.Table.MATERIAL, id) {
            val now = find(id)
            if (now.createdBy != null && now.createdBy != me.id && !(teaching && now.createdBy != learnerId)) forbidden("not_yours")
            tx.run("delete from materials where id = ?", id)
        }
        sweep()
    }

    /** Removes files that nothing refers to any more. */
    fun sweep() {
        val gone = db.system {
            val ids = list("select id from files f where not exists (select 1 from materials m where m.file_id = f.id) and not exists (select 1 from messages m where m.file_id = f.id) and created_at < now() - interval '1 minute'") { it.uuidOrNull("id")!! }
            ids.filter { run("delete from files f where id = ? and not exists (select 1 from materials m where m.file_id = f.id) and not exists (select 1 from messages m where m.file_id = f.id)", it) > 0 }
        }
        gone.forEach { blobs.delete(it) }
    }

    private fun served(id: UUID, mime: String, name: String, keepable: Boolean) = Served({ blobs.path(id) }, mime, name, keepable)

    fun serve(me: Actor, id: Long): Served = db.asUser(me.id) {
        maybe("select f.id, f.mime, f.original_name, m.keepable from materials m join files f on f.id = m.file_id where m.id = ?", id) { served(it.uuidOrNull("id")!!, it.str("mime"), it.str("original_name"), it.bool("keepable")) }
    } ?: notFound()

    fun serveMessage(me: Actor, messageId: Long): Served = db.asUser(me.id) {
        maybe("select f.id, f.mime, f.original_name from messages m join files f on f.id = m.file_id where m.id = ?", messageId) { served(it.uuidOrNull("id")!!, it.str("mime"), it.str("original_name"), false) }
    } ?: notFound()

    // ---- anchors: which bar is where in a PDF or a recording ----

    fun anchors(me: Actor, id: Long): List<AnchorDto> = learning.of(me, Learning.Table.MATERIAL, id) { tx.list("select bar, value from anchors where material_id = ? order by bar", id) { AnchorDto(it.int("bar"), it.long("value")) } }

    fun setAnchor(me: Actor, id: Long, a: AnchorDto, remove: Boolean) = learning.of(me, Learning.Table.MATERIAL, id) {
        if (remove) tx.run("delete from anchors where material_id = ? and bar = ?", id, a.bar)
        else {
            if (a.bar !in 0..5000 || a.value < 0) invalid("place_bad")
            tx.run("insert into anchors (learner_id, material_id, bar, value) values (?, ?, ?, ?) on conflict (material_id, bar) do update set value = excluded.value", learnerId, id, a.bar, a.value)
        }
    }

    // ---- scores the server can read ----

    private val cache = object : LinkedHashMap<UUID, Score>(16, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<UUID, Score>) = size > 24
    }

    private fun readable(format: MaterialFormat, file: Path): Score? = when (format) {
        MaterialFormat.MUSICXML, MaterialFormat.MXL -> try { MusicXmlParser.parse(Files.readAllBytes(file)) } catch (e: ScoreFormatException) { invalid("score_unreadable", e.message.orEmpty().take(200)) }
        MaterialFormat.MIDI -> try { MidiReader.read(Files.readAllBytes(file)) } catch (e: ScoreFormatException) { invalid("score_unreadable", e.message.orEmpty().take(200)) }
        else -> null
    }

    fun score(me: Actor, id: Long): Score {
        val (file, format) = db.asUser(me.id) {
            maybe("select f.id, f.format from materials m join files f on f.id = m.file_id where m.id = ?", id) { it.uuidOrNull("id")!! to it.str("format") }
        } ?: notFound()
        synchronized(cache) { cache[file] }?.let { return it }
        val s = readable(parse<MaterialFormat>(format) ?: MaterialFormat.OTHER, blobs.path(file)) ?: invalid("score_unreadable")
        synchronized(cache) { cache[file] = s }
        return s
    }

    /** The best readable score of a work: the original first, then its levels. */
    fun mainScore(me: Actor, workId: Long): Pair<Long, Score>? {
        val ids = db.asUser(me.id) {
            list("select id, role from materials where work_id = ? and file_id is not null and format in ('MUSICXML', 'MXL', 'MIDI') and role in ('ORIGINAL_SCORE', 'LEVEL_SCORE', 'HARMONIC_REDUCTION') order by case role when 'ORIGINAL_SCORE' then 0 else 1 end, case format when 'MIDI' then 1 else 0 end, id", workId) { it.long("id") }
        }
        return ids.firstNotNullOfOrNull { id -> runCatching { score(me, id) }.getOrNull()?.takeIf { it.size > 0 }?.let { id to it } }
    }

    fun xml(me: Actor, id: Long): String {
        val s = serve(me, id)
        if (!s.mime.contains("musicxml")) invalid("score_unreadable")
        return MusicXmlFile.text(Files.readAllBytes(s.path))
    }

    fun play(me: Actor, id: Long, from: Int, to: Int): PlayDto = playable(score(me, id), from, to)

    /** Questions for the ear, made from the notes of the work itself. */
    fun ear(me: Actor, workId: Long, kinds: Set<EarKind>, range: IntRange?, seed: Long, count: Int): EarDto {
        learning.of(me, Learning.Table.WORK, workId) { }
        val (mainId, main) = mainScore(me, workId) ?: return EarDto(emptyList(), emptyList())
        val (levelRows, sections) = db.asUser(me.id) {
            list("select m.id, l.id as level, l.name from materials m join work_levels l on l.id = m.level_id where m.work_id = ? and m.file_id is not null and m.format in ('MUSICXML', 'MXL', 'MIDI') order by l.position", workId) { Triple(it.long("id"), it.long("level"), it.str("name")) } to
                list("select id, name, start_bar, end_bar from work_sections where work_id = ?", workId) { EarSection(it.long("id"), it.str("name"), it.int("start_bar")..it.int("end_bar")) }
        }
        val source = EarSource(mainId, "", main)
        val levels = levelRows.distinctBy { it.second }.mapNotNull { (m, l, n) -> runCatching { EarSource(l, n, score(me, m)) }.getOrNull() }.filter { it.score.size == main.size }
        val can = EarTraining.available(source, levels, sections)
        val questions = EarTraining.questions(kinds.ifEmpty { can }, source, levels, sections, seed, count.coerceIn(1, 20), range)
        return EarDto(can.map { it.name }, questions.map { q -> question(q, main, levels) })
    }

    private fun question(q: EarQuestion, main: Score, levels: List<EarSource>): EarQuestionDto {
        val notes = when (q.kind) {
            EarKind.WHICH_INTERVAL -> playable(EarTraining.intervalScore(q.notes), 0, 0).notes
            EarKind.WHICH_LEVEL -> playable(levels[q.scoreIndex].score, q.bars.first, q.bars.last).notes
            else -> playable(main, q.bars.first, q.bars.last).notes
        }
        return EarQuestionDto(q.kind.name, q.bars.first, q.options.map { EarOptionDto(it.key, it.number, it.label) }, q.answer, notes)
    }

    companion object {
        /** A stretch of a score as sounding notes, ties joined, at the written tempo. */
        fun playable(s: Score, from: Int, to: Int): PlayDto {
            val a = from.coerceIn(0, (s.size - 1).coerceAtLeast(0))
            val b = to.coerceIn(a, (s.size - 1).coerceAtLeast(a)).coerceAtMost(a + 400)
            val starts = s.timeline(a, b)
            val open = HashMap<Triple<Int, Int, Int>, Int>()
            val out = ArrayList<NoteDto>()
            for (n in s.notes) {
                if (n.measure !in a..b) continue
                val i = n.measure - a
                val ms = (starts[i + 1] - starts[i]).toDouble() / s.measures[n.measure].ticks.coerceAtLeast(1)
                val t = (starts[i] + n.onset * ms).toInt()
                val d = if (n.grace) 90 else (n.duration * ms).toInt()
                val key = Triple(n.part, n.voice * 10 + n.staff, n.midi)
                if (n.tied) { open[key]?.let { k -> out[k] = out[k].copy(d = t + d - out[k].t); return@let } ?: run { open[key] = out.size; out += NoteDto(t, d, n.midi, n.part) } }
                else { open[key] = out.size; out += NoteDto(if (n.grace) (t - 90).coerceAtLeast(0) else t, d, n.midi, n.part) }
            }
            return PlayDto(s.size, a, starts.toList(), out.sortedBy { it.t }, s.parts.map { it.name }, s.tempoAt(a).toInt())
        }
    }
}
