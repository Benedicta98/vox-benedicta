package hu.voxbenedicta.irz.learn

import hu.voxbenedicta.irz.Tx
import hu.voxbenedicta.irz.cleanLine
import hu.voxbenedicta.irz.clean
import hu.voxbenedicta.irz.files.Materials
import hu.voxbenedicta.irz.files.Received
import hu.voxbenedicta.irz.files.receive
import hu.voxbenedicta.irz.invalid
import hu.voxbenedicta.irz.people.Actor
import hu.voxbenedicta.repertoire.domain.backup.BackupCodec
import hu.voxbenedicta.repertoire.domain.backup.BackupFile
import hu.voxbenedicta.repertoire.domain.backup.BackupFormatException
import hu.voxbenedicta.repertoire.domain.irz.EvidenceSource
import hu.voxbenedicta.repertoire.domain.irz.IrzPackage
import hu.voxbenedicta.repertoire.domain.irz.IrzPackageCodec
import hu.voxbenedicta.repertoire.domain.irz.IrzPackageException
import hu.voxbenedicta.repertoire.domain.irz.ProjectStatus
import kotlinx.serialization.Serializable
import java.io.ByteArrayInputStream
import java.io.InputStream
import java.nio.file.Files
import java.nio.file.Path
import java.time.Instant
import java.time.LocalDate
import java.util.zip.ZipInputStream

@Serializable data class ImportDto(val works: Int = 0, val updated: Int = 0, val materials: Int = 0, val journal: Int = 0, val knowledge: Int = 0, val skipped: List<String> = emptyList())
@Serializable data class PackageDto(val title: String, val composer: String, val sections: List<String>, val levels: List<String>, val materials: List<String>, val knowledge: List<String>, val done: Boolean)

/**
 * The way in from the Repertoire Tracker app: its own backup, as it is. Importing the same person's
 * backup again brings the works up to date and never makes a second copy of anything.
 */
class Imports(private val learning: Learning, private val materials: Materials) {
    private class Archive(val backup: BackupFile, val files: Map<String, Path>)

    private fun open(file: Path): Archive {
        fun decode(text: String) = try { BackupCodec.decode(text) } catch (e: BackupFormatException) { invalid("backup_unreadable", e.message.orEmpty().take(200)) }
        val zip = Files.newInputStream(file).use { s -> s.read() == 'P'.code && s.read() == 'K'.code }
        if (!zip) return Archive(decode(Files.readString(file)), emptyMap())
        var backup: BackupFile? = null
        val files = HashMap<String, Path>()
        try {
            each(file) { name, stream ->
                if (name == "backup.json") backup = decode(String(stream.readNBytes(200 shl 20)))
                else if (backup != null && Regex("materials/[A-Za-z0-9._-]+").matches(name) && files.size < 2000) {
                    val to = Files.createTempFile(materials.incoming, "im", ".part")
                    files[name.removePrefix("materials/")] = to
                    Files.newOutputStream(to).use { copyLimited(stream, it, 200L shl 20) }
                }
            }
            return Archive(backup ?: invalid("backup_unreadable"), files)
        } catch (e: Throwable) {
            files.values.forEach { Files.deleteIfExists(it) }
            throw e
        }
    }

    private fun each(file: Path, block: (String, InputStream) -> Unit) = ZipInputStream(Files.newInputStream(file).buffered()).use { zip ->
        try {
            while (true) { val e = zip.nextEntry ?: break; if (!e.isDirectory) block(e.name, zip) }
        } catch (e: java.util.zip.ZipException) { invalid("backup_unreadable") }
    }

    private fun copyLimited(from: InputStream, to: java.io.OutputStream, limit: Long) {
        val buf = ByteArray(64 * 1024)
        var n = 0L
        while (true) { val r = from.read(buf); if (r < 0) break; n += r; if (n > limit) invalid("file_too_large"); to.write(buf, 0, r) }
    }

    fun appBackup(me: Actor, received: Received): ImportDto {
        val archive = try { open(received.file) } finally { Files.deleteIfExists(received.file) }
        try {
            return learning.scope(me, me.id) { Import(this, archive).run() }
        } finally {
            archive.files.values.forEach { Files.deleteIfExists(it) }
        }
    }

    private inner class Import(val s: Scope, val a: Archive) {
        val tx: Tx = s.tx
        val b = a.backup
        val me = s.learnerId
        val works = HashMap<Long, Long>()
        val fresh = HashSet<Long>()
        val levels = HashMap<Long, Long>()
        val mats = HashMap<Long, Long>()
        val ideas = HashMap<Long, Long>()
        val creations = HashMap<Long, Long>()
        val skipped = ArrayList<String>()
        var updated = 0
        var journal = 0
        var knowledge = 0
        fun time(ms: Long): Instant = Instant.ofEpochMilli(ms.takeIf { it > 0 } ?: b.exportedAt)

        fun run(): ImportDto {
            pieces(); structure(); music(); past()
            return ImportDto(fresh.size, updated, mats.size, journal, knowledge, skipped.take(20))
        }

        private fun pieces() {
            var pos = tx.long("select coalesce(max(position), 0) from works where learner_id = ?", me).toInt()
            for (pb in b.pieces.sortedBy { it.sortOrder }) {
                val p = BackupCodec.fromBackup(pb, null)
                val g = p.progress
                val key = "rt:${p.id}:${p.createdAt}"
                val phase = b.irz.works.firstOrNull { it.pieceId == p.id }
                val last = (phase?.lastBar ?: 0).coerceIn(0, p.totalBars - 1)
                val old = tx.maybe("select id from works where learner_id = ? and import_key = ?", me, key) { it.long("id") }
                if (old != null) {
                    tx.run(
                        "update works set total_bars = ?, bars = ?, bar_max = ?, transitions = ?, transition_max = ?, last_bar = ?, archived = ?, favorite = ?, category = ?, last_practiced_at = greatest(last_practiced_at, ?), completed_at = ?, updated_at = now() where id = ?",
                        p.totalBars, g.bars.encode(), g.barMax.encode(), g.transitions.encode(), g.transitionMax.encode(), last, p.archived, p.favorite, p.category, p.lastPracticedAt?.let { time(it) }, p.completedAt?.let { time(it) }, old,
                    )
                    works[p.id] = old
                    updated++
                } else {
                    works[p.id] = tx.insert(
                        """insert into works (learner_id, composer, title, movement, total_bars, bars, bar_max, transitions, transition_max, tempo, difficulty, era, category, phase, note, source_url, favorite, archived, position, last_bar, import_key, created_by, created_at, last_practiced_at, completed_at)
                           values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) returning id""",
                        // The app counts difficulty 1–5, the platform 1–10.
                        me, p.composer, p.title, p.movement, p.totalBars, g.bars.encode(), g.barMax.encode(), g.transitions.encode(), g.transitionMax.encode(), p.targetTempo, p.difficulty?.times(2), p.era, p.category, phase?.phase,
                        listOf(p.notes, phase?.note.orEmpty(), b.journals.firstOrNull { it.pieceId == p.id }?.let { j -> listOf(j.why, j.love, j.experience).filter { it.isNotBlank() }.joinToString("\n") }.orEmpty()).filter { it.isNotBlank() }.joinToString("\n\n"),
                        p.sourceUrl, p.favorite, p.archived, ++pos, last, key, me, time(p.createdAt), p.lastPracticedAt?.let { time(it) }, p.completedAt?.let { time(it) },
                    )
                    fresh += p.id
                }
            }
        }

        /** Levels, sections, scores: only for works that are new here, so that nothing edited on the web is overwritten. */
        private fun structure() {
            for (l in b.irz.levels) if (l.pieceId in fresh) levels[l.id] = tx.insert(
                "insert into work_levels (learner_id, work_id, position, name, description) values (?, ?, ?, ?, ?) returning id", me, works[l.pieceId], l.position, l.name.ifBlank { "${l.position + 1}" }, l.description)
            val bars = b.pieces.associate { it.id to it.totalBars }
            for (x in b.irz.sections) if (x.pieceId in fresh && x.startBar in 0..x.endBar && x.endBar < bars.getValue(x.pieceId)) tx.run(
                "insert into work_sections (learner_id, work_id, name, start_bar, end_bar, note) values (?, ?, ?, ?, ?, ?)", me, works[x.pieceId], x.name, x.startBar, x.endBar, x.note)
            for (m in b.irz.materials) {
                val piece = m.pieceId ?: continue
                if (piece !in fresh) continue
                var file: java.util.UUID? = null
                if (m.fileName != null) {
                    val from = a.files[m.fileName!!]
                    if (from == null) { skipped += m.title; continue }
                    val name = m.originalName.ifBlank { m.fileName!! }
                    file = try {
                        val r = Files.newInputStream(from).use { receive(it, materials.incoming, 200L shl 20) }
                        with(materials) { s.storeFile(r, name) }.first
                    } catch (e: hu.voxbenedicta.irz.ApiError) { if (e.code == "quota_full") throw e; skipped += m.title; continue }
                }
                mats[m.id] = tx.insert(
                    "insert into materials (learner_id, work_id, level_id, role, format, perspective, title, note, file_id, body, url, source, length, private, keepable, created_by, created_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, true, ?, ?) returning id",
                    me, works[piece], m.levelId?.let { levels[it] }, m.role, m.format, m.perspectiveOverride, m.title, m.note, file, m.text, m.url?.let { Learning.link(it) }, m.source, m.length, false, me, time(m.createdAt),
                )
            }
            for (x in b.irz.anchors) mats[x.materialId]?.let { m -> tx.run("insert into anchors (learner_id, material_id, bar, value) values (?, ?, ?, ?) on conflict do nothing", me, m, x.bar, x.value) }
        }

        private fun music() {
            for (k in b.irz.knowledge) {
                val old = tx.maybe("select id from knowledge where learner_id = ? and lower(name) = lower(?) and type = ?", me, k.name, k.type) { it.long("id") }
                ideas[k.id] = old ?: tx.insert("insert into knowledge (learner_id, type, name, pattern, description, created_at) values (?, ?, ?, ?, ?, ?) returning id", me, k.type, k.name, k.pattern, k.description, time(k.createdAt)).also { knowledge++ }
            }
            for (c in b.irz.creations) {
                val day = LocalDate.ofEpochDay(c.epochDay)
                val old = tx.maybe("select id from creations where learner_id = ? and title = ? and day = ?", me, c.title, day) { it.long("id") }
                creations[c.id] = old ?: tx.insert("insert into creations (learner_id, kind, title, work_id, material_id, note, day, created_at) values (?, ?, ?, ?, ?, ?, ?, ?) returning id",
                    me, c.kind, c.title, c.pieceId?.let { works[it] }, c.materialId?.let { mats[it] }, c.note, day, time(c.createdAt))
            }
            for (l in b.irz.links) {
                val k = ideas[l.knowledgeId] ?: continue
                val w = l.pieceId?.let { works[it] }
                val c = l.creationId?.let { creations[it] }
                if (w == null && c == null) continue
                val start = if (w != null) l.startBar else null
                if (tx.exists("select 1 from knowledge_links where knowledge_id = ? and work_id is not distinct from ?::bigint and creation_id is not distinct from ?::bigint and role = ? and start_bar is not distinct from ?::int", k, w, c, l.role, start)) continue
                tx.run("insert into knowledge_links (learner_id, knowledge_id, work_id, creation_id, role, start_bar, end_bar, note, day) values (?, ?, ?, ?, ?, ?, ?, ?, ?)", me, k, w, c, l.role, start, start?.let { l.endBar ?: it }, l.note, LocalDate.ofEpochDay(l.epochDay))
            }
            for (e in b.irz.evidence) {
                val w = works[e.pieceId] ?: continue
                if (e.source == EvidenceSource.ESTIMATE || e.sectionId != null || e.levelId != null) continue
                if (tx.exists("select 1 from evidence where work_id = ? and dimension = ? and source = ? and at = ?", w, e.dimension, e.source, time(e.takenAt))) continue
                tx.run("insert into evidence (learner_id, work_id, dimension, stage, source, said_by, at, day, note) values (?, ?, ?, ?, ?, ?, ?, ?, ?)", me, w, e.dimension, e.stage.value, e.source, me, time(e.takenAt), LocalDate.ofEpochDay(e.epochDay), e.note)
            }
            for (p in b.irz.projects) {
                if (p.status == ProjectStatus.DONE || tx.exists("select 1 from goals where learner_id = ? and title = ?", me, p.title)) continue
                tx.run("insert into goals (learner_id, span, title, note, work_id, target_day, created_by) values (?, 'LONG', ?, ?, ?, ?, ?)", me, p.title, p.goal, b.irz.projectWorks.filter { it.projectId == p.id }.minByOrNull { it.position }?.let { works[it.pieceId] }, p.targetDay?.let { LocalDate.ofEpochDay(it) }, me)
            }
        }

        private fun entry(key: String, piece: Long?, at: Long, day: Long, minutes: Int, kind: String?, perspective: String?, note: String, discovery: String, correct: Int? = null, total: Int? = null) {
            val p = piece?.let { id -> b.pieces.firstOrNull { it.id == id } }
            journal += tx.run(
                "insert into journal (learner_id, client_key, work_id, work_title, kind, perspective, at, day, minutes, note, discovery, correct, total) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (learner_id, client_key) do nothing",
                me, key, piece?.let { works[it] }, p?.let { "${it.composer}: ${it.title}" }.orEmpty(), kind, perspective, time(at), LocalDate.ofEpochDay(day), minutes.coerceIn(0, 1440), note, discovery, correct, total,
            )
        }

        private fun past() {
            for (x in b.irz.activities) entry("rt:act:${x.id}:${x.at}", x.pieceId, x.at, x.epochDay, x.minutes, x.kind.name, x.kind.perspective.name, x.note, x.discovery, x.correct, x.total)
            for (x in b.sessions) {
                if (x.pieces.isEmpty()) entry("rt:ses:${x.id}:${x.startedAt}", null, x.startedAt, x.epochDay, (x.totalSeconds / 60).toInt(), null, "PLAY", x.note, "")
                x.pieces.forEachIndexed { i, p -> entry("rt:ses:${x.id}:${x.startedAt}:${p.pieceId}", p.pieceId, x.startedAt, x.epochDay, ((p.seconds + 30) / 60).toInt(), null, "PLAY", if (i == 0) x.note else "", "") }
            }
            for (x in b.reflections) if (x.discovered.isNotBlank() || x.feeling.isNotBlank()) entry("rt:ref:${x.id}:${x.timestamp}", x.pieceId, x.timestamp, x.epochDay, 0, null, null, x.feeling, x.discovered)
            for (x in b.experiences) entry("rt:exp:${x.id}:${x.createdAt}", x.pieceId, x.createdAt, x.epochDay, 0, null, null, listOf(x.title, x.people, x.note).filter { it.isNotBlank() }.joinToString("\n"), "")
        }
    }

    // ---- teaching packages (docs/IRZ_PACKAGE.md in the app): levels, scores, ideas for one work ----

    fun teachingPackage(me: Actor, workId: Long, received: Received, commit: Boolean): PackageDto {
        val files = HashMap<String, ByteArray>()
        val pkg: IrzPackage = try {
            val bytes = Files.readAllBytes(received.file)
            val zip = bytes.size > 2 && bytes[0] == 'P'.code.toByte() && bytes[1] == 'K'.code.toByte()
            var text: String? = null
            if (zip) {
                var total = 0L
                each(received.file) { name, stream ->
                    val data = stream.readNBytes((LIMIT - total).toInt().coerceAtLeast(0) + 1)
                    total += data.size
                    if (total > LIMIT) invalid("file_too_large")
                    if (name.endsWith(".json") && text == null) text = String(data) else files[name.replace('\\', '/')] = data
                }
            } else text = String(bytes)
            try { IrzPackageCodec.decode(text ?: invalid("package_unreadable")) } catch (e: IrzPackageException) { invalid("package_unreadable", e.message.orEmpty().take(200)) }
        } finally { Files.deleteIfExists(received.file) }
        if (pkg.isEmpty) invalid("package_empty")
        val dto = PackageDto(pkg.title, pkg.composer, pkg.sections.map { "${it.name} (${it.startBar + 1}–${it.endBar + 1})" }, pkg.levels.filter { !it.original }.map { it.name }, pkg.materials.map { it.title }, pkg.knowledge.map { it.name }, commit)
        if (!commit) return dto
        learning.of(me, Learning.Table.WORK, workId) {
            val bars = tx.long("select total_bars from works where id = ?", workId).toInt()
            var pos = tx.long("select coalesce(max(position), -1) from work_levels where work_id = ?", workId).toInt()
            val refs = pkg.levels.filter { !it.original }.associate { l -> l.ref to tx.insert("insert into work_levels (learner_id, work_id, position, name, description) values (?, ?, ?, ?, ?) returning id", learnerId, workId, ++pos, l.name.cleanLine(120), l.description.clean(2000)) }
            for (x in pkg.sections) if (x.endBar < bars) tx.run("insert into work_sections (learner_id, work_id, name, start_bar, end_bar, note) values (?, ?, ?, ?, ?, ?)", learnerId, workId, x.name.cleanLine(120), x.startBar, x.endBar, x.note.clean(2000))
            for (m in pkg.materials) {
                val data = m.file?.let { f -> files[f] ?: files.entries.firstOrNull { it.key.endsWith("/$f") }?.value } ?: m.base64?.let { runCatching { java.util.Base64.getMimeDecoder().decode(it) }.getOrNull() }
                    ?: m.content?.takeIf { m.format.readable }?.toByteArray()
                val name = m.file?.substringAfterLast('/') ?: (m.title.cleanLine(80) + "." + (m.format.extensions.firstOrNull() ?: "txt"))
                val file = data?.let { with(materials) { storeFile(receive(ByteArrayInputStream(it), incoming, LIMIT), name) } }
                val body = if (file == null) m.content?.clean(60_000) else null
                val url = m.url?.let { Learning.link(it) }
                if (file == null && body == null && url == null) continue
                tx.run(
                    "insert into materials (learner_id, work_id, level_id, role, format, perspective, title, note, file_id, body, url, source, created_by) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    learnerId, workId, m.levelRef?.let { refs[it] }, m.role, file?.second?.format ?: m.format, m.perspective, m.title.cleanLine(200), m.note.clean(4000), file?.first, body, url, pkg.source.cleanLine(200), me.id,
                )
            }
            for (k in pkg.knowledge) {
                val id = tx.maybe("select id from knowledge where learner_id = ? and lower(name) = lower(?)", learnerId, k.name) { it.long("id") }
                    ?: tx.insert("insert into knowledge (learner_id, type, name, pattern, description) values (?, ?, ?, ?, ?) returning id", learnerId, k.type, k.name.cleanLine(160), k.pattern.cleanLine(200), k.description.clean(4000))
                val from = k.startBar?.takeIf { it < bars }
                tx.run("insert into knowledge_links (learner_id, knowledge_id, work_id, role, start_bar, end_bar, day) values (?, ?, ?, 'MET', ?, ?, ?)", learnerId, id, workId, from, from?.let { (k.endBar ?: it).coerceIn(it, bars - 1) }, me.today())
            }
        }
        return dto
    }

    private companion object { const val LIMIT = 60L shl 20 }
}
