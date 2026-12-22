package hu.voxbenedicta.irz.http

import hu.voxbenedicta.irz.files.Received
import hu.voxbenedicta.irz.files.Served
import hu.voxbenedicta.irz.files.receive
import hu.voxbenedicta.irz.invalid
import hu.voxbenedicta.irz.learn.AnchorDto
import hu.voxbenedicta.irz.learn.BarsIn
import hu.voxbenedicta.irz.learn.CreationIn
import hu.voxbenedicta.irz.learn.EvidenceIn
import hu.voxbenedicta.irz.learn.GoalIn
import hu.voxbenedicta.irz.learn.JournalIn
import hu.voxbenedicta.irz.learn.KnowledgeIn
import hu.voxbenedicta.irz.learn.LevelIn
import hu.voxbenedicta.irz.learn.LevelsIn
import hu.voxbenedicta.irz.learn.LinkIn
import hu.voxbenedicta.irz.learn.MaterialIn
import hu.voxbenedicta.irz.learn.MessageIn
import hu.voxbenedicta.irz.learn.ProfileIn
import hu.voxbenedicta.irz.learn.SectionIn
import hu.voxbenedicta.irz.learn.StatusIn
import hu.voxbenedicta.irz.learn.ThreadIn
import hu.voxbenedicta.irz.learn.WorkIn
import hu.voxbenedicta.irz.learn.WorldData
import hu.voxbenedicta.irz.parse
import hu.voxbenedicta.irz.path.Advisor
import hu.voxbenedicta.irz.people.Actor
import hu.voxbenedicta.repertoire.domain.engage.Energy
import hu.voxbenedicta.repertoire.domain.irz.Perspective
import hu.voxbenedicta.repertoire.domain.irz.score.EarKind
import io.ktor.http.ContentDisposition
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.decodeURLPart
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.header
import io.ktor.server.request.receive
import io.ktor.server.request.receiveChannel
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.response.respondText
import io.ktor.server.http.content.LocalPathContent
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.patch
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import io.ktor.utils.io.jvm.javaio.toInputStream

/** Whose world an address is about: "me", or the id of a learner the person teaches. */
fun ApplicationCall.learner(me: Actor): Long = if (parameters["learner"] == "me") me.id else id("learner")
fun ApplicationCall.query(name: String): String? = request.queryParameters[name]?.takeIf { it.isNotEmpty() }

/**
 * An upload is the bare file in the body; its name and description travel in the address. No
 * multipart parsing, nothing held in memory, and the size limit applies while reading.
 */
suspend fun ApplicationCall.upload(s: Services, limit: Long = s.config.maxUploadBytes): Pair<Received, String> {
    request.header(HttpHeaders.ContentLength)?.toLongOrNull()?.let { if (it > limit) invalid("file_too_large", "${limit / 1024 / 1024}") }
    val name = query("name") ?: invalid("title_missing")
    val stream = receiveChannel().toInputStream()
    return io { receive(stream, s.materials.incoming, limit) } to name
}

/** Hands a file out so that it can be looked at, but never run, in the reader's browser. */
suspend fun ApplicationCall.file(f: Served) {
    response.header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; media-src 'self'; img-src 'self'; sandbox")
    val inline = f.mime.startsWith("audio/") || f.mime.startsWith("video/") || f.mime.startsWith("image/") || f.mime == "application/pdf"
    response.header(HttpHeaders.ContentDisposition, (if (inline) ContentDisposition.Inline else ContentDisposition.Attachment).withParameter(ContentDisposition.Parameters.FileName, f.name).toString())
    // Tells the web app whether it may keep the file for practising without a connection.
    response.header("X-Keepable", if (f.keepable) "1" else "0")
    respond(LocalPathContent(f.path, ContentType.parse(f.mime)))
}

fun Route.learnerRoutes(s: Services) {
    val l = s.learning

    get("/api/world/{learner}") { val me = call.actor(); val who = call.learner(me); call.respond(io { l.scope(me, who) { WorldData.of(tx, me, learnerId).world() } }) }
    patch("/api/world/{learner}") { val me = call.actor(); val who = call.learner(me); val b = call.receive<ProfileIn>(); io { l.changeProfile(me, who, b) }; call.respond(Ok()) }
    get("/api/world/{learner}/today") {
        val me = call.actor(); val who = call.learner(me)
        val minutes = call.query("minutes")?.toIntOrNull()?.coerceIn(5, 240) ?: me.prefs.dailyMinutes
        val energy = parse<Energy>(call.query("energy")); val leaning = parse<Perspective>(call.query("leaning"))
        val focus = call.query("work")?.toLongOrNull(); val round = call.query("round")?.toIntOrNull()?.coerceIn(0, 1000) ?: 0
        call.respond(io { l.scope(me, who) { WorldData.of(tx, me, learnerId).plan(minutes, energy, leaning, focus, round) } })
    }

    // works
    post("/api/world/{learner}/works") { val me = call.actor(); val who = call.learner(me); val b = call.receive<WorkIn>(); call.respond(IdDto(io { l.addWork(me, who, b) })) }
    patch("/api/works/{id}") { val me = call.actor(); val b = call.receive<WorkIn>(); val id = call.id(); io { l.changeWork(me, id, b) }; call.respond(Ok()) }
    delete("/api/works/{id}") { val me = call.actor(); val id = call.id(); io { l.deleteWork(me, id); s.materials.sweep() }; call.respond(Ok()) }
    post("/api/works/{id}/bars") { val me = call.actor(); val b = call.receive<BarsIn>(); val id = call.id(); io { l.markBars(me, id, b) }; call.respond(Ok()) }
    get("/api/works/{id}/advice") { val me = call.actor(); val id = call.id(); call.respond(io { Advisor.of(me, id, l, s.materials) }) }
    get("/api/works/{id}/ear") {
        val me = call.actor(); val id = call.id()
        val kinds = call.query("kinds")?.split(',')?.mapNotNull { parse<EarKind>(it) }?.toSet().orEmpty()
        val from = call.query("from")?.toIntOrNull()
        val range = from?.let { it..(call.query("to")?.toIntOrNull() ?: it).coerceAtLeast(it) }
        val seed = call.query("seed")?.toLongOrNull() ?: System.nanoTime()
        call.respond(io { s.materials.ear(me, id, kinds, range, seed, call.query("count")?.toIntOrNull() ?: 5) })
    }
    post("/api/works/{id}/levels") { val me = call.actor(); val b = call.receive<LevelsIn>(); val id = call.id(); call.respond(io { l.addLevels(me, id, b.levels) }) }
    patch("/api/levels/{id}") { val me = call.actor(); val b = call.receive<LevelIn>(); val id = call.id(); io { l.changeLevel(me, id, b) }; call.respond(Ok()) }
    delete("/api/levels/{id}") { val me = call.actor(); val id = call.id(); io { l.deleteLevel(me, id) }; call.respond(Ok()) }
    post("/api/works/{id}/sections") { val me = call.actor(); val b = call.receive<SectionIn>(); val id = call.id(); call.respond(IdDto(io { l.addSection(me, id, b) })) }
    delete("/api/sections/{id}") { val me = call.actor(); val id = call.id(); io { l.deleteSection(me, id) }; call.respond(Ok()) }

    // threads and steps
    post("/api/world/{learner}/threads") { val me = call.actor(); val who = call.learner(me); val b = call.receive<ThreadIn>(); call.respond(IdDto(io { l.saveThread(me, who, null, b) })) }
    put("/api/world/{learner}/threads/{id}") { val me = call.actor(); val who = call.learner(me); val b = call.receive<ThreadIn>(); val id = call.id(); call.respond(IdDto(io { l.saveThread(me, who, id, b) })) }
    post("/api/threads/{id}/status") { val me = call.actor(); val b = call.receive<StatusIn>(); val id = call.id(); io { l.threadStatus(me, id, b.status) }; call.respond(Ok()) }
    delete("/api/threads/{id}") { val me = call.actor(); val id = call.id(); io { l.deleteThread(me, id) }; call.respond(Ok()) }
    post("/api/steps/{id}/status") { val me = call.actor(); val b = call.receive<StatusIn>(); val id = call.id(); io { l.stepStatus(me, id, b.status) }; call.respond(Ok()) }

    // the learner's own word
    put("/api/journal") { val me = call.actor(); val b = call.receive<JournalIn>(); call.respond(IdDto(io { l.saveJournal(me, b) })) }
    delete("/api/journal/{id}") { val me = call.actor(); val id = call.id(); io { l.deleteJournal(me, id) }; call.respond(Ok()) }
    get("/api/world/{learner}/journal") {
        val me = call.actor(); val who = call.learner(me)
        call.respond(io { l.journal(me, who, call.query("before")?.toLongOrNull(), call.query("work")?.toLongOrNull()) })
    }
    post("/api/works/{id}/evidence") { val me = call.actor(); val b = call.receive<EvidenceIn>(); val id = call.id(); io { l.addEvidence(me, id, b) }; call.respond(Ok()) }
    post("/api/world/{learner}/goals") { val me = call.actor(); val who = call.learner(me); val b = call.receive<GoalIn>(); call.respond(IdDto(io { l.addGoal(me, who, b) })) }
    patch("/api/goals/{id}") { val me = call.actor(); val b = call.receive<GoalIn>(); val id = call.id(); io { l.changeGoal(me, id, b) }; call.respond(Ok()) }
    delete("/api/goals/{id}") { val me = call.actor(); val id = call.id(); io { l.deleteGoal(me, id) }; call.respond(Ok()) }
    post("/api/world/{learner}/knowledge") { val me = call.actor(); val who = call.learner(me); val b = call.receive<KnowledgeIn>(); call.respond(IdDto(io { l.addKnowledge(me, who, b) })) }
    delete("/api/knowledge/{id}") { val me = call.actor(); val id = call.id(); io { l.deleteKnowledge(me, id) }; call.respond(Ok()) }
    post("/api/world/{learner}/links") { val me = call.actor(); val who = call.learner(me); val b = call.receive<LinkIn>(); call.respond(IdDto(io { l.linkKnowledge(me, who, b) })) }
    delete("/api/links/{id}") { val me = call.actor(); val id = call.id(); io { l.deleteLink(me, id) }; call.respond(Ok()) }
    post("/api/creations") { val me = call.actor(); val b = call.receive<CreationIn>(); call.respond(IdDto(io { l.addCreation(me, b) })) }
    delete("/api/creations/{id}") { val me = call.actor(); val id = call.id(); io { l.deleteCreation(me, id) }; call.respond(Ok()) }

    // scores, recordings, texts
    post("/api/world/{learner}/files") {
        val me = call.actor(); val who = call.learner(me)
        val m = MaterialIn(
            title = call.query("title"), note = call.query("note"), role = call.query("role"), perspective = call.query("perspective"), levelId = call.query("level")?.toLongOrNull(),
            source = call.query("source"), private = call.query("private")?.let { it == "1" }, keepable = call.query("keepable")?.let { it == "1" },
        )
        val (received, name) = call.upload(s)
        call.respond(io { s.materials.addFile(me, who, call.query("work")?.toLongOrNull(), received, name, m) })
    }
    post("/api/world/{learner}/texts") { val me = call.actor(); val who = call.learner(me); val b = call.receive<MaterialIn>(); call.respond(io { s.materials.addText(me, who, call.query("work")?.toLongOrNull(), b) }) }
    patch("/api/materials/{id}") { val me = call.actor(); val b = call.receive<MaterialIn>(); val id = call.id(); call.respond(io { s.materials.change(me, id, b) }) }
    delete("/api/materials/{id}") { val me = call.actor(); val id = call.id(); io { s.materials.delete(me, id) }; call.respond(Ok()) }
    get("/api/materials/{id}/file") { val me = call.actor(); val id = call.id(); call.file(io { s.materials.serve(me, id) }) }
    get("/api/materials/{id}/xml") { val me = call.actor(); val id = call.id(); call.respondText(io { s.materials.xml(me, id) }, ContentType.Text.Plain) }
    get("/api/materials/{id}/play") {
        val me = call.actor(); val id = call.id()
        call.respond(io { s.materials.play(me, id, call.query("from")?.toIntOrNull() ?: 0, call.query("to")?.toIntOrNull() ?: 5000) })
    }
    get("/api/materials/{id}/anchors") { val me = call.actor(); val id = call.id(); call.respond(io { s.materials.anchors(me, id) }) }
    put("/api/materials/{id}/anchors") { val me = call.actor(); val b = call.receive<AnchorDto>(); val id = call.id(); io { s.materials.setAnchor(me, id, b, call.query("remove") == "1") }; call.respond(Ok()) }

    // the conversation
    get("/api/world/{learner}/messages") {
        val me = call.actor(); val who = call.learner(me)
        call.respond(io { s.talk.list(me, who, call.query("teacher")?.toLongOrNull(), call.query("before")?.toLongOrNull(), call.query("work")?.toLongOrNull()) })
    }
    post("/api/messages") { val me = call.actor(); val b = call.receive<MessageIn>(); call.respond(io { s.talk.send(me, b) }) }
    post("/api/messages/voice") {
        val me = call.actor()
        fun n(k: String) = call.query(k)?.toLongOrNull()
        val m = MessageIn(n("to"), call.query("key").orEmpty(), call.query("kind") ?: "NOTE", call.query("body").orEmpty(), n("work"), n("step"), n("journal"), n("material"), n("at"), n("from")?.toInt(), n("until")?.toInt(), n("reply"), call.query("open") == "1")
        val audio = call.upload(s)
        try { call.respond(io { s.talk.send(me, m, audio) }) } finally { io { java.nio.file.Files.deleteIfExists(audio.first.file) } }
    }
    get("/api/messages/{id}/audio") { val me = call.actor(); val id = call.id(); call.file(io { s.materials.serveMessage(me, id) }) }
    post("/api/world/{learner}/read") { val me = call.actor(); val who = call.learner(me); val b = call.receive<IdDto>(); io { s.talk.read(me, who, b.id) }; call.respond(Ok()) }
    post("/api/messages/{id}/resolve") { val me = call.actor(); val id = call.id(); io { s.talk.resolve(me, id, call.query("open") != "1") }; call.respond(Ok()) }
    delete("/api/messages/{id}") { val me = call.actor(); val id = call.id(); io { s.talk.delete(me, id) }; call.respond(Ok()) }

    // the Repertoire Tracker app's own backup
    post("/api/me/import") { val me = call.actor(); val (r, _) = call.upload(s, limit = maxOf(s.config.maxUploadBytes, 500L shl 20)); call.respond(io { s.imports.appBackup(me, r) }) }
}
