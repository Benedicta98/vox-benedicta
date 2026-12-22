package hu.voxbenedicta.irz

import hu.voxbenedicta.irz.http.IdDto
import hu.voxbenedicta.irz.learn.EvidenceIn
import hu.voxbenedicta.irz.learn.GoalIn
import hu.voxbenedicta.irz.learn.HandOver
import hu.voxbenedicta.irz.learn.JournalDto
import hu.voxbenedicta.irz.learn.JournalIn
import hu.voxbenedicta.irz.learn.MaterialDto
import hu.voxbenedicta.irz.learn.MessageDto
import hu.voxbenedicta.irz.learn.MessageIn
import hu.voxbenedicta.irz.learn.StepIn
import hu.voxbenedicta.irz.learn.Talk
import hu.voxbenedicta.irz.learn.ThreadIn
import hu.voxbenedicta.irz.learn.WorkIn
import hu.voxbenedicta.irz.learn.WorldDto
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.postgresql.util.PSQLException

/** What belongs to one learner stays there: checked through the server and once more in the database itself. */
class IsolationTest {
    private class Things(val work: Long, val material: Long, val thread: Long, val step: Long, val journal: Long, val goal: Long, val message: Long)

    private suspend fun Stage.annasThings(): Things {
        val w = anna.post("/api/world/me/works", WorkIn(title = "Menüett", totalBars = 16)).body<IdDto>().id
        val m = anna.call("POST", "/api/world/me/files?work=$w&name=jegyzet.txt", "titok".toByteArray()).body<MaterialDto>().id
        val t = anna.post("/api/world/me/threads", ThreadIn(w, "Saját szál", steps = listOf(StepIn(perspective = "PLAY", title = "Lassan")))).body<IdDto>().id
        val j = anna.call("PUT", "/api/journal", json = apiBody(JournalIn("anna-entry-1", w, note = "Jó volt", minutes = 10))).body<IdDto>().id
        val g = anna.post("/api/world/me/goals", GoalIn("WEEK", "Hetente háromszor")).body<IdDto>().id
        val q = anna.post("/api/messages", MessageIn(clientKey = "anna-question", kind = "QUESTION", body = "Hogyan?", workId = w)).body<MessageDto>().id
        val step = anna.get("/api/world/me").body<WorldDto>().steps.single().id
        return Things(w, m, t, step, j, g, q)
    }

    @Test fun anotherLearnerSeesNothingAndChangesNothing() = platform {
        val a = annasThings()
        val before = anna.get("/api/world/me").text
        val tries = listOf(
            "GET" to "/api/world/${annaIs.id}", "GET" to "/api/world/${annaIs.id}/journal", "GET" to "/api/world/${annaIs.id}/messages", "GET" to "/api/world/${annaIs.id}/today",
            "GET" to "/api/works/${a.work}/advice", "GET" to "/api/works/${a.work}/ear", "GET" to "/api/materials/${a.material}/file", "GET" to "/api/materials/${a.material}/anchors",
            "DELETE" to "/api/works/${a.work}", "DELETE" to "/api/materials/${a.material}", "DELETE" to "/api/threads/${a.thread}", "DELETE" to "/api/journal/${a.journal}", "DELETE" to "/api/goals/${a.goal}", "DELETE" to "/api/messages/${a.message}",
        )
        for ((m, p) in tries) assertEquals("$m $p", 404, bence.call(m, p).status)
        val bodies = listOf(
            Triple("PATCH", "/api/works/${a.work}", """{"title":"Enyém"}"""), Triple("POST", "/api/works/${a.work}/bars", """{"from":0,"to":3,"state":4}"""), Triple("POST", "/api/steps/${a.step}/status", """{"status":"DONE"}"""),
            Triple("POST", "/api/works/${a.work}/evidence", """{"dimension":"TECHNIQUE","stage":4}"""), Triple("PATCH", "/api/goals/${a.goal}", """{"status":"DONE"}"""), Triple("PATCH", "/api/materials/${a.material}", """{"title":"x"}"""),
            Triple("PATCH", "/api/world/${annaIs.id}", """{"aims":"x"}"""), Triple("POST", "/api/world/${annaIs.id}/works", """{"title":"x","totalBars":4}"""), Triple("POST", "/api/world/${annaIs.id}/threads", """{"workId":${a.work},"title":"x"}"""),
            Triple("PUT", "/api/journal", """{"clientKey":"bence-entry","workId":${a.work},"note":"x"}"""), Triple("POST", "/api/messages", """{"clientKey":"bence-message","body":"x","workId":${a.work}}"""),
            Triple("POST", "/api/messages/${a.message}/resolve", "{}"),
        )
        for ((m, p, b) in bodies) assertEquals("$m $p", 404, bence.call(m, p, json = b).status)
        for (p in listOf("/api/desk", "/api/invites", "/api/students/${annaIs.id}/note")) assertEquals(p, 403, bence.get(p).status)
        assertEquals(before, anna.get("/api/world/me").text)
    }

    @Test fun theTeacherSeesTheWorkButNotWhatTheLearnerKeepsPrivate() = platform {
        val a = annasThings()
        anna.call("PUT", "/api/journal", json = apiBody(JournalIn("anna-private", a.work, note = "Csak nekem", private = true)))
        anna.call("PUT", "/api/journal", json = apiBody(JournalIn("anna-draft-1", a.work, note = "Félkész", draft = true)))
        val secret = anna.call("POST", "/api/world/me/files?work=${a.work}&name=dal.txt&private=1", "privát".toByteArray()).body<MaterialDto>().id
        assertEquals(listOf("Jó volt"), teacher.get("/api/world/${annaIs.id}/journal").body<List<JournalDto>>().map { it.note })
        assertEquals(3, anna.get("/api/world/me/journal").body<List<JournalDto>>().size)
        val seen = teacher.get("/api/world/${annaIs.id}").body<WorldDto>()
        assertEquals(listOf(a.material), seen.materials.map { it.id })
        assertEquals(404, teacher.get("/api/materials/$secret/file").status)
        assertEquals(200, anna.get("/api/materials/$secret/file").status)
        val desk = teacher.get("/api/desk")
        assertFalse(desk.text, "Csak nekem" in desk.text || "Félkész" in desk.text || "dal.txt" in desk.text)
        assertEquals(1, desk.body<Talk.DeskDto>().questions.size)
        // Nobody else writes the learner's journal or hides the learner's things.
        assertEquals(403, teacher.delete("/api/journal/${a.journal}").status)
    }

    @Test fun everyoneSpeaksInTheirOwnNameOnly() = platform {
        val a = annasThings()
        anna.post("/api/works/${a.work}/evidence", EvidenceIn("TECHNIQUE", 1))
        teacher.post("/api/works/${a.work}/evidence", EvidenceIn("TECHNIQUE", 3))
        val d = anna.get("/api/world/me").body<WorldDto>().works.single().dimensions.first { it.dimension == "TECHNIQUE" }
        assertEquals(listOf(1, 3, 3, "TEACHER", true), listOf(d.self, d.teacher, d.shown, d.source, d.differs))
        assertEquals(422, anna.post("/api/messages", MessageIn(clientKey = "fake-feedback", kind = "FEEDBACK", body = "Kiváló!")).status)
        val t = teacher.post("/api/world/${annaIs.id}/threads", ThreadIn(a.work, "A tanár szála", steps = listOf(StepIn(perspective = "LISTEN", title = "Hallgasd")))).body<IdDto>().id
        assertEquals("teachers_thread", anna.delete("/api/threads/$t").error)
    }

    @Test fun aThreadInTheMakingIsTheTeachersOwnBusiness() = platform {
        val a = annasThings()
        val draft = ThreadIn(a.work, "Készülőben", visible = false, steps = listOf(StepIn(perspective = "PLAY", title = "Titkos lépés")))
        val t = teacher.post("/api/world/${annaIs.id}/threads", draft).body<IdDto>().id
        assertFalse("Titkos lépés" in anna.get("/api/world/me").text)
        assertTrue("Titkos lépés" in teacher.get("/api/world/${annaIs.id}").text)
        teacher.call("PUT", "/api/world/${annaIs.id}/threads/$t", json = apiBody(draft.copy(visible = true)))
        assertTrue("Titkos lépés" in anna.get("/api/world/me").text)
    }

    @Test fun whenTeachingEndsTheTeacherLosesSightAndTheLearnerKeepsEverything() = platform {
        val a = annasThings()
        assertEquals(200, teacher.post("/api/students/${annaIs.id}/end").status)
        for (p in listOf("/api/world/${annaIs.id}", "/api/world/${annaIs.id}/journal", "/api/world/${annaIs.id}/messages", "/api/materials/${a.material}/file")) assertEquals(p, 404, teacher.get(p).status)
        assertEquals(1, teacher.get("/api/desk").body<Talk.DeskDto>().students.size)
        assertEquals(1, anna.get("/api/world/me").body<WorldDto>().works.size)
        assertEquals("no_teacher", anna.post("/api/messages", MessageIn(clientKey = "after-the-end", body = "Halló?")).error)
    }

    /** Even a query that forgets to ask whose row it is gets only the asker's rows. */
    @Test fun theDatabaseItselfKeepsLearnersApart() = platform {
        val a = annasThings()
        anna.call("PUT", "/api/journal", json = apiBody(JournalIn("anna-private", a.work, note = "Csak nekem", private = true)))
        val tables = listOf("works", "materials", "threads", "steps", "journal", "goals", "messages", "learner_profiles", "files")
        for (t in tables) {
            assertEquals(t, 0L, s.db.asUser(benceIs.id) { long(if (t == "learner_profiles") "select count(*) from $t where learner_id <> ?" else "select count(*) from $t where ? > 0", benceIs.id) })
            assertEquals(t, 0L, s.db.asUser(0) { long("select count(*) from $t") })
            assertTrue(t, s.db.asUser(annaIs.id) { long("select count(*) from $t") } > 0)
        }
        assertEquals(1L, s.db.asUser(teacherIs.id) { long("select count(*) from journal") })
        assertEquals(listOf(benceIs.id, teacherIs.id).sorted(), s.db.asUser(benceIs.id) { list("select id from users order by id") { it.long("id") } })
        refused { s.db.asUser(benceIs.id) { run("insert into goals (learner_id, span, title) values (?, 'DAY', 'x')", annaIs.id) } }
        refused { s.db.asUser(teacherIs.id) { run("insert into journal (learner_id, client_key, day) values (?, 'teacher-writes', current_date)", annaIs.id) } }
        refused { s.db.asUser(benceIs.id) { long("select count(password_hash) from users") } }
        refused { s.db.asUser(benceIs.id) { long("select count(*) from sessions") } }
        refused { s.db.asUser(benceIs.id) { long("select count(*) from invitations") } }
        // Claiming to be the system from inside a request changes nothing.
        assertEquals(0L, s.db.asUser(benceIs.id) { exists("select set_config('app.system', 'on', true)"); long("select count(*) from works") })
    }

    /** The usual case with a hosted PostgreSQL: the login owns the tables but is no superuser. */
    @Test fun theRowRulesAlsoBindAnOrdinaryDatabaseOwner() {
        val pg = TestDb.pg
        TestDb.sql(pg, "do $$ begin if not exists (select 1 from pg_roles where rolname = 'plain_owner') then create role plain_owner login password 'x'; end if; end $$")
        TestDb.sql(pg, "create database irz_plain owner plain_owner")
        Db.connect("jdbc:postgresql://localhost:${pg.port}/irz_plain", "plain_owner", "x", 2).use { db ->
            db.migrate()
            val s = hu.voxbenedicta.irz.http.Services(Config(dataDir = java.nio.file.Files.createTempDirectory("irz-plain")), db)
            assertTrue(Demo(s).fill().first().startsWith("Teacher"))
            val bence = s.accounts.userIdByEmail(Demo.STUDENT_TWO)!!
            assertEquals(1L, db.asUser(bence) { long("select count(*) from works") })
            assertEquals(0L, db.asUser(0) { long("select count(*) from works") })
            assertTrue(db.asUser(s.accounts.userIdByEmail(Demo.TEACHER)!!) { long("select count(*) from works") } >= 6)
            db.migrate()
        }
    }

    private fun refused(block: () -> Unit) { try { block() } catch (e: PSQLException) { return }; fail("The database let it through") }

    @Test fun aHandedOverWorkIsTheLearnersOwnCopyWithSharedFiles() = platform {
        val w = teacher.post("/api/world/me/works", WorkIn(title = "Menüett", totalBars = 16)).body<IdDto>().id
        val m = teacher.call("POST", "/api/world/me/files?work=$w&name=kotta.pdf", "%PDF-1.4 test".toByteArray()).body<MaterialDto>().id
        teacher.call("POST", "/api/world/me/files?work=$w&name=sajat.mp3&role=OWN_RECORDING", "ID3 sound".toByteArray())
        val forAnna = teacher.post("/api/works/$w/hand", HandOver(annaIs.id)).body<IdDto>().id
        val forBence = teacher.post("/api/works/$w/hand", HandOver(benceIs.id)).body<IdDto>().id
        assertEquals("already_handed_over", teacher.post("/api/works/$w/hand", HandOver(annaIs.id)).error)
        teacher.call("PATCH", "/api/works/$forAnna", json = """{"title":"Csak Annának"}""")
        assertEquals("Menüett", bence.get("/api/world/me").body<WorldDto>().works.single { it.id == forBence }.title)
        val annas = anna.get("/api/world/me").body<WorldDto>().materials.single()
        assertEquals("kotta.pdf", annas.fileName)
        assertEquals(404, anna.get("/api/materials/$m/file").status)
        assertEquals(200, anna.get("/api/materials/${annas.id}/file").status)
        assertEquals(2L, s.db.system { long("select count(*) from files") })
        // The file goes only with its last user.
        teacher.delete("/api/works/$w"); teacher.delete("/api/works/$forBence")
        s.db.system { run("update files set created_at = now() - interval '1 hour'") }
        s.materials.sweep()
        assertEquals(1L, s.db.system { long("select count(*) from files") })
        assertEquals(200, anna.get("/api/materials/${annas.id}/file").status)
        teacher.delete("/api/works/$forAnna"); s.materials.sweep()
        assertEquals(0, s.blobs.ids().count())
    }
}
