package hu.voxbenedicta.irz.people

import hu.voxbenedicta.irz.Db
import hu.voxbenedicta.irz.files.DiskBlobs
import hu.voxbenedicta.irz.files.Materials
import hu.voxbenedicta.irz.forbidden
import hu.voxbenedicta.irz.notFound
import java.io.OutputStream
import java.nio.file.Files
import java.util.zip.Deflater
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

/** The rights of the person behind the data: to take it along, and to have it erased. */
class Privacy(private val db: Db, private val blobs: DiskBlobs, private val materials: Materials) {
    /** Everything stored about one person, as plain JSON tables and the original files. */
    fun export(userId: Long, out: OutputStream) {
        ZipOutputStream(out.buffered()).use { zip ->
            fun entry(name: String, text: String) { zip.putNextEntry(ZipEntry(name)); zip.write(text.toByteArray()); zip.closeEntry() }
            val files = db.system {
                entry("OLVASS-EL.txt", README)
                fun table(name: String, sql: String, vararg args: Any?) {
                    // PostgreSQL itself writes the JSON, so a new column can never be forgotten here.
                    entry("adatok/$name.json", maybe("select coalesce(jsonb_pretty(jsonb_agg(to_jsonb(x))), '[]') as j from ($sql) x", *args) { it.str("j") }!!)
                }
                table("fiok", "select id, email, name, role, status, prefs, time_zone, consent_version, consent_at, created_at, last_seen_at from users where id = ?", userId)
                table("bejelentkezesek", "select device, created_at, last_used_at from sessions where user_id = ?", userId)
                table("tanarok", "select t.teacher_id, u.name, t.status, t.since from teaching t join users u on u.id = t.teacher_id where t.student_id = ?", userId)
                for (t in TABLES) table(t, "select * from $t where learner_id = ?", userId)
                table("uzenetek", "select * from messages where learner_id = ? or author_id = ? order by id", userId, userId)
                table("tanari_jegyzetek", "select body, updated_at from teacher_notes where learner_id = ?", userId)
                table("naplozott_muveletek", "select at, action, target from audit_log where actor_id = ? order by id", userId)
                list(
                    "select distinct f.id, f.original_name, f.format from files f where exists (select 1 from materials m where m.file_id = f.id and m.learner_id = ?) or exists (select 1 from messages m where m.file_id = f.id and (m.learner_id = ? or m.author_id = ?))",
                    userId, userId, userId,
                ) { it.uuidOrNull("id")!! to it.str("original_name") }
            }
            zip.setLevel(Deflater.BEST_SPEED)
            for ((id, name) in files) {
                if (!blobs.has(id)) continue
                zip.putNextEntry(ZipEntry("fajlok/${id.toString().take(8)}-${name.replace(Regex("[^\\p{L}\\p{N}._ -]"), "_").takeLast(100)}"))
                Files.copy(blobs.path(id), zip)
                zip.closeEntry()
            }
        }
        db.system { audit(userId, "data_exported") }
    }

    /** Erases the account and everything that belongs to it, at once and for good. */
    fun erase(userId: Long, by: Actor) {
        db.system {
            val who = maybe("select role, is_admin from users where id = ?", userId) { it.str("role") to it.bool("is_admin") } ?: notFound()
            if (who.second && exists("select 1 from teaching where teacher_id = ? and status = 'ACTIVE'", userId)) forbidden("still_has_students")
            // The log keeps that it happened, not to whom by name.
            audit(if (by.id == userId) null else by.id, "account_erased", "$userId")
            run("delete from users where id = ?", userId)
        }
        materials.sweep()
    }

    /** Ends the teaching: the teacher loses sight at once, the learner keeps everything. */
    fun endTeaching(teacher: Actor, studentId: Long) = db.system {
        if (run("update teaching set status = 'ENDED' where teacher_id = ? and student_id = ? and status = 'ACTIVE'", teacher.id, studentId) == 0) notFound()
        run("delete from teacher_notes where teacher_id = ? and learner_id = ?", teacher.id, studentId)
        audit(teacher.id, "teaching_ended", "$studentId")
    }

    private companion object {
        val TABLES = listOf("learner_profiles", "works", "work_levels", "work_sections", "materials", "anchors", "threads", "steps", "journal", "evidence", "creations", "knowledge", "knowledge_links", "goals")
        const val README = "Minden, amit az IRZ rólad tárol. / Everything IRZ stores about you.\n\nadatok/  táblánként egy JSON-fájl / one JSON file per table\nfajlok/  az eredeti kották, felvételek / the original scores and recordings\n"
    }
}
