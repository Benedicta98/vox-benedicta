package hu.voxbenedicta.irz

import hu.voxbenedicta.irz.files.EarDto
import hu.voxbenedicta.irz.files.PlayDto
import hu.voxbenedicta.irz.http.ConfirmIn
import hu.voxbenedicta.irz.http.IdDto
import hu.voxbenedicta.irz.http.LoginIn
import hu.voxbenedicta.irz.learn.BarsIn
import hu.voxbenedicta.irz.learn.ImportDto
import hu.voxbenedicta.irz.learn.JournalDto
import hu.voxbenedicta.irz.learn.JournalIn
import hu.voxbenedicta.irz.learn.MaterialDto
import hu.voxbenedicta.irz.learn.MessageDto
import hu.voxbenedicta.irz.learn.MessageIn
import hu.voxbenedicta.irz.learn.PulseDto
import hu.voxbenedicta.irz.learn.StepIn
import hu.voxbenedicta.irz.learn.Talk
import hu.voxbenedicta.irz.learn.ThreadIn
import hu.voxbenedicta.irz.learn.WorkIn
import hu.voxbenedicta.irz.learn.WorldDto
import hu.voxbenedicta.irz.path.Advice
import hu.voxbenedicta.irz.path.TodayDto
import hu.voxbenedicta.repertoire.domain.backup.BackupCodec
import hu.voxbenedicta.repertoire.domain.backup.BackupFile
import hu.voxbenedicta.repertoire.domain.backup.PieceBackup
import hu.voxbenedicta.repertoire.domain.irz.ActivityKind
import hu.voxbenedicta.repertoire.domain.irz.IrzActivity
import hu.voxbenedicta.repertoire.domain.irz.IrzBackup
import io.ktor.client.statement.bodyAsBytes
import io.ktor.http.HttpHeaders
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayInputStream
import java.util.zip.ZipInputStream

/** What is saved stays saved, once, and in the right place. */
class LearningTest {
    private suspend fun Stage.journal(b: Browser, j: JournalIn) = b.call("PUT", "/api/journal", json = apiBody(j)).body<IdDto>().id
    private suspend fun Browser.world() = get("/api/world/me").body<WorldDto>()

    @Test fun sendingAnEntryTwiceSavesItOnceAndADraftGrowsIntoIt() = platform {
        val w = anna.post("/api/world/me/works", WorkIn(title = "Dal", totalBars = 12)).body<IdDto>().id
        val draft = JournalIn("offline-entry-1", w, note = "Fél", draft = true)
        val id = journal(anna, draft)
        assertNull(anna.world().works.single().lastPracticedAt)
        val done = draft.copy(note = "Egész mondat", minutes = 12, startBar = 2, endBar = 5, draft = false)
        assertEquals(id, journal(anna, done)); assertEquals(id, journal(anna, done))
        // The autosave of a slow connection arrives last and must not undo anything.
        journal(anna, done.copy(draft = true))
        val e = anna.get("/api/world/me/journal").body<List<JournalDto>>().single()
        assertEquals(listOf("Egész mondat", 12, false), listOf(e.note, e.minutes, e.draft))
        val world = anna.world()
        assertEquals(2, world.works.single().lastBar); assertEquals(12, world.days.sumOf { it.minutes })
        // The same key of another person is another entry.
        journal(bence, JournalIn("offline-entry-1", note = "Bencéé"))
        assertEquals(1, anna.get("/api/world/me/journal").body<List<JournalDto>>().size)
    }

    @Test fun aThreadFollowsItsStepsInAnyOrder() = platform {
        val w = anna.post("/api/world/me/works", WorkIn(title = "Dal", totalBars = 12)).body<IdDto>().id
        val t = teacher.post("/api/world/${annaIs.id}/threads", ThreadIn(w, "Szál", steps = listOf(StepIn(perspective = "LISTEN", title = "Egy", minutes = 10), StepIn(perspective = "PLAY", title = "Kettő", minutes = 10)))).body<IdDto>().id
        val (one, two) = anna.world().steps
        journal(anna, JournalIn("entry-step-2", stepId = two.id, minutes = 8, finishStep = true))
        assertEquals(listOf("OPEN", "DONE"), anna.world().steps.map { it.status }); assertEquals("OPEN", anna.world().threads.single().status)
        anna.call("POST", "/api/steps/${one.id}/status", json = """{"status":"ASIDE"}""")
        assertEquals("DONE", anna.world().threads.single().status)
        anna.call("POST", "/api/steps/${one.id}/status", json = """{"status":"OPEN"}""")
        assertEquals("OPEN", anna.world().threads.single().status)
        // The teacher reshapes the thread: a step that stays keeps what happened in it.
        teacher.call("PUT", "/api/world/${annaIs.id}/threads/$t", json = apiBody(ThreadIn(w, "Szál", steps = listOf(StepIn(two.id, "PLAY", title = "Kettő, másképp"), StepIn(perspective = "COMPOSE", title = "Három")))))
        val after = anna.world().steps
        assertEquals(listOf(two.id to "DONE", after[1].id to "OPEN"), after.map { it.id to it.status })
        assertEquals("Kettő", anna.get("/api/world/me/journal").body<List<JournalDto>>().single().stepTitle)
    }

    @Test fun todayOffersThreadsFirstFitsTheTimeAndNeverRunsDry() = platform {
        assertEquals(0, anna.get("/api/world/me/today").body<TodayDto>().plans.size)
        val w = anna.post("/api/world/me/works", WorkIn(title = "Dal", totalBars = 24)).body<IdDto>().id
        val v = anna.post("/api/world/me/works", WorkIn(title = "Másik dal", totalBars = 24)).body<IdDto>().id
        teacher.post("/api/world/${annaIs.id}/threads", ThreadIn(w, "Szál", steps = listOf("LISTEN", "PLAY", "IMPROVISE", "COMPOSE").map { StepIn(perspective = it, title = it, minutes = 15) }))
        val today = anna.get("/api/world/me/today?minutes=30").body<TodayDto>()
        assertEquals("THREAD" to w, today.plans[0].source to today.plans[0].workId)
        assertEquals(30, today.plans[0].minutes); assertTrue("FROM_TEACHER" in today.plans[0].reasons)
        assertTrue(today.plans.any { it.source == "WEAVE" && it.workId == v })
        assertEquals("IMPROVISE", anna.get("/api/world/me/today?minutes=10&leaning=IMPROVISE").body<TodayDto>().plans[0].steps.single().perspective)
        assertTrue(anna.get("/api/world/me/today?minutes=5&energy=LOW&round=3").body<TodayDto>().plans.isNotEmpty())
    }

    @Test fun scoresAreReadPlayedQuestionedAndMeasured() = platform {
        val w = anna.post("/api/world/me/works", WorkIn(title = "Menuet", totalBars = 32)).body<IdDto>().id
        val xml = DemoScores.menuet(DemoScores.Kind.FULL)
        val m = anna.call("POST", "/api/world/me/files?work=$w&name=menuet.musicxml", xml.toByteArray()).body<MaterialDto>()
        assertEquals("MUSICXML" to 32L, m.format to m.length)
        val play = anna.get("/api/materials/${m.id}/play?from=0&to=1").body<PlayDto>()
        assertEquals(listOf(0L, 1500L, 3000L), play.starts); assertEquals(74, play.notes.first { it.m > 70 }.m)
        val ear = anna.get("/api/works/$w/ear?seed=5&count=6").body<EarDto>()
        assertTrue(ear.kinds.isNotEmpty() && ear.questions.isNotEmpty() && ear.questions.all { it.answer in it.options.indices && it.notes.isNotEmpty() })
        val menuet = anna.get("/api/works/$w/advice").body<Advice>()
        assertTrue(menuet.measured && !menuet.guessed); assertTrue("${menuet.complexity}", menuet.complexity in 1.5..5.0)
        assertEquals("score_unreadable", anna.call("POST", "/api/world/me/files?work=$w&name=rossz.musicxml", "<score-partwise>".toByteArray()).error)
        // An outside entity in a score must not read the server's files.
        val xxe = xml.replace("<score-partwise", "<!DOCTYPE score-partwise [<!ENTITY x SYSTEM \"file:///etc/passwd\">]><score-partwise").replace("Zongora", "&x;")
        val evil = anna.call("POST", "/api/world/me/files?work=$w&name=gonosz.musicxml", xxe.toByteArray())
        if (evil.status == 200) assertTrue("root:" !in anna.get("/api/materials/${evil.body<MaterialDto>().id}/play").text)
    }

    @Test fun filesAreWhatTheyAreAndTheServerSaysSo() = platform(Config(maxUploadBytes = 200_000, learnerQuotaBytes = 300_000)) {
        assertEquals("file_kind_unknown", anna.call("POST", "/api/world/me/files?name=kep.png", "<html><script>alert(1)</script>".toByteArray()).error)
        assertEquals("file_kind_unknown", anna.call("POST", "/api/world/me/files?name=oldal.html", "<html>".toByteArray()).error)
        assertEquals("file_too_large", anna.call("POST", "/api/world/me/files?name=nagy.mp3", ByteArray(250_000)).error)
        assertEquals("file_empty", anna.call("POST", "/api/world/me/files?name=ures.mp3", ByteArray(0)).error)
        val sound = "ID3".toByteArray() + ByteArray(150_000) { (it % 251).toByte() }
        val m = anna.call("POST", "/api/world/me/files?name=..%2F..%2Fdal%20%C5%91.mp3", sound).body<MaterialDto>()
        assertEquals("quota_full", anna.call("POST", "/api/world/me/files?name=masodik.mp3", sound).error)
        val all = anna.get("/api/materials/${m.id}/file")
        assertArrayEquals(sound, all.raw.bodyAsBytes()); assertEquals("audio/mpeg", all.raw.headers[HttpHeaders.ContentType])
        assertTrue("sandbox" in all.raw.headers["Content-Security-Policy"]!!); assertEquals("nosniff", all.raw.headers["X-Content-Type-Options"])
        // Seeking in a recording asks for a part of it.
        val part = anna.call("GET", "/api/materials/${m.id}/file", headers = mapOf(HttpHeaders.Range to "bytes=1000-1999"))
        assertEquals(206, part.status); assertArrayEquals(sound.copyOfRange(1000, 2000), part.raw.bodyAsBytes())
        assertEquals(0, s.materials.incoming.toFile().list()!!.size)
    }

    @Test fun questionsWaitForAnAnswerAndVoicesTravel() = platform {
        val w = anna.post("/api/world/me/works", WorkIn(title = "Dal", totalBars = 12)).body<IdDto>().id
        val q = anna.post("/api/messages", MessageIn(clientKey = "question-1", kind = "QUESTION", body = "Melyik ujj?", workId = w, startBar = 11)).body<MessageDto>()
        assertEquals(1 to 1, teacher.get("/api/pulse").body<PulseDto>().let { it.unread to it.questions })
        val voice = teacher.call("POST", "/api/messages/voice?to=${annaIs.id}&key=answer-voice-1&reply=${q.id}&body=Hallgasd&name=felvetel.webm", byteArrayOf(0x1A, 0x45, 0xDF.toByte(), 0xA3.toByte()) + ByteArray(500)).body<MessageDto>()
        assertTrue(voice.hasAudio)
        assertEquals(0, teacher.get("/api/pulse").body<PulseDto>().questions)
        assertEquals(1, anna.get("/api/pulse").body<PulseDto>().unread)
        assertEquals("audio/webm", anna.get("/api/messages/${voice.id}/audio").raw.headers[HttpHeaders.ContentType])
        assertEquals(404, bence.get("/api/messages/${voice.id}/audio").status)
        anna.post("/api/world/me/read", IdDto(voice.id))
        assertEquals(0, anna.get("/api/pulse").body<PulseDto>().unread)
        assertEquals(listOf(q.id, voice.id), anna.get("/api/world/me/messages").body<List<MessageDto>>().map { it.id })
        // Sent twice over a shaky line, there once.
        anna.post("/api/messages", MessageIn(clientKey = "question-1", kind = "QUESTION", body = "Melyik ujj?", workId = w))
        assertEquals(2, anna.get("/api/world/me/messages").body<List<MessageDto>>().size)
        assertEquals(0, teacher.get("/api/desk").body<Talk.DeskDto>().questions.size)
    }

    @Test fun theAppsBackupComesOverOnceHoweverOftenItIsSent() = platform {
        fun backup(bars: String) = BackupFile(
            exportedAt = 1_790_000_000_000, pieces = listOf(PieceBackup(7, "Bach", "Invenció", totalBars = 4, difficulty = 3, startEpochDay = 20_000, createdAt = 1_780_000_000_000, bars = bars, barMax = bars, transitions = "210", transitionMax = "210")),
            irz = IrzBackup(activities = listOf(IrzActivity(id = 1, pieceId = 7, kind = ActivityKind.ANALYSE, minutes = 14, at = 1_789_000_000_000, epochDay = 20_706, discovery = "Tükrözve is ott a téma"))),
        )
        suspend fun send(b: BackupFile) = anna.call("POST", "/api/me/import?name=mentes.json", BackupCodec.encode(b).toByteArray()).body<ImportDto>()
        assertEquals(listOf(1, 0, 1), send(backup("4310")).let { listOf(it.works, it.updated, it.journal) })
        assertEquals(listOf(0, 1, 0), send(backup("4431")).let { listOf(it.works, it.updated, it.journal) })
        val w = anna.world().works.single()
        assertEquals(listOf("4431", "210", 6), listOf(w.bars, w.transitions, w.difficulty))
        assertEquals("Tükrözve is ott a téma", anna.get("/api/world/me/journal").body<List<JournalDto>>().single().discovery)
        assertEquals("backup_unreadable", anna.call("POST", "/api/me/import?name=x.json", "{}".toByteArray()).error)
    }

    @Test fun everyoneCanTakeTheirDataAlongAndBeForgotten() = platform {
        val w = anna.post("/api/world/me/works", WorkIn(title = "Dal", totalBars = 12)).body<IdDto>().id
        anna.call("POST", "/api/world/me/files?work=$w&name=dal.txt", "szöveg".toByteArray())
        journal(anna, JournalIn("entry-export", w, note = "Emlék", private = true)); anna.post("/api/messages", MessageIn(clientKey = "message-export", body = "Üzenet"))
        val zip = anna.get("/api/me/export").raw.bodyAsBytes()
        val entries = ZipInputStream(ByteArrayInputStream(zip)).use { z -> generateSequence { z.nextEntry }.map { it.name to String(z.readBytes()) }.toList() }.toMap()
        assertTrue("Emlék" in entries.getValue("adatok/journal.json")); assertTrue("Üzenet" in entries.getValue("adatok/uzenetek.json")); assertTrue("anna@pelda.hu" in entries.getValue("adatok/fiok.json"))
        assertTrue(entries.values.none { "argon2" in it || "Próba Bence" in it }); assertTrue(entries.keys.any { it.startsWith("fajlok/") })
        assertEquals("wrong_password", anna.post("/api/me/erase", ConfirmIn("nem ez az")).error)
        s.db.system { run("update files set created_at = now() - interval '1 hour'") }
        assertEquals(200, anna.post("/api/me/erase", ConfirmIn(Stage.PASSWORD)).status)
        assertEquals("wrong_login", browser().post("/api/login", LoginIn("anna@pelda.hu", Stage.PASSWORD)).error)
        val left = s.db.system {
            list("select c.table_name as t, c.column_name as c from information_schema.columns c where c.table_schema = 'public' and c.column_name in ('learner_id', 'user_id', 'student_id', 'author_id')") { it.str("t") to it.str("c") }
                .associate { (t, c) -> "$t.$c" to long("select count(*) from $t where $c = ?", annaIs.id) }
        }
        assertTrue("$left", left.size > 15 && left.values.all { it == 0L })
        assertEquals(0, s.blobs.ids().count())
        assertEquals("still_has_students", teacher.post("/api/me/erase", ConfirmIn(Stage.PASSWORD)).error)
    }

    @Test fun barsRememberTheirStateWhenTheWorkGrows() = platform {
        val w = anna.post("/api/world/me/works", WorkIn(title = "Dal", totalBars = 4)).body<IdDto>().id
        anna.post("/api/works/$w/bars", BarsIn(1, 2, 3))
        anna.call("PATCH", "/api/works/$w", json = """{"totalBars":6}""")
        assertEquals("033000", anna.world().works.single().bars)
        assertEquals(422, anna.post("/api/works/$w/bars", BarsIn(4, 9, 3)).status)
    }

    @Test fun theDemoWorldIsWholeAndStaysOutOfRealOnes() = platform(people = false) {
        assertEquals(4, Demo(s).fill().size)
        val b = browser(); b.post("/api/login", LoginIn(Demo.STUDENT, Demo.PASSWORD))
        val w = b.world()
        assertEquals(3, w.works.size); assertTrue(w.bridges.isNotEmpty()); assertTrue(w.threads.isNotEmpty())
        assertTrue(w.milestones.sumOf { it.count } >= 2)
        assertEquals(1, Demo(s).fill().size)
        assertEquals(false, s.ai.state(s.accounts.signIn(Demo.TEACHER, Demo.PASSWORD, "t", "t").first).on)
    }
}
