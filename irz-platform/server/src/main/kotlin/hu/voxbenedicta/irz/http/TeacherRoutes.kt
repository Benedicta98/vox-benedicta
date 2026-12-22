package hu.voxbenedicta.irz.http

import hu.voxbenedicta.irz.ai.DraftAsk
import hu.voxbenedicta.irz.forbidden
import hu.voxbenedicta.irz.learn.HandOver
import hu.voxbenedicta.irz.people.Actor
import hu.voxbenedicta.irz.people.InviteDto
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import kotlinx.serialization.Serializable

@Serializable data class InviteIn(val name: String, val email: String = "")
@Serializable data class InviteMade(val invite: InviteDto, val link: String)
@Serializable data class LinkDto(val link: String)
@Serializable data class PauseIn(val paused: Boolean)
@Serializable data class TextIn(val text: String)
@Serializable data class ShareIn(val workId: Long)

private fun ApplicationCall.teacher(): Actor = actor().also { if (!it.teaches) forbidden() }

fun Route.teacherRoutes(s: Services) {
    get("/api/desk") { val me = call.teacher(); call.respond(io { s.talk.desk(me) }) }
    post("/api/students/{id}/seen") { val me = call.teacher(); val id = call.id(); io { s.talk.seen(me, id) }; call.respond(Ok()) }
    get("/api/students/{id}/note") { val me = call.teacher(); val id = call.id(); call.respond(TextIn(io { s.talk.note(me, id) })) }
    put("/api/students/{id}/note") { val me = call.teacher(); val id = call.id(); val b = call.receive<TextIn>(); io { s.talk.setNote(me, id, b.text) }; call.respond(Ok()) }
    post("/api/students/{id}/pause") { val me = call.teacher(); val id = call.id(); val b = call.receive<PauseIn>(); io { s.accounts.setStudentStatus(me, id, b.paused) }; call.respond(Ok()) }
    post("/api/students/{id}/reset") { val me = call.teacher(); val id = call.id(); call.respond(LinkDto(io { s.accounts.resetLink(me, id) })) }
    post("/api/students/{id}/end") { val me = call.teacher(); val id = call.id(); io { s.privacy.endTeaching(me, id) }; call.respond(Ok()) }

    get("/api/invites") { val me = call.teacher(); call.respond(io { s.accounts.invites(me) }) }
    post("/api/invites") { val me = call.teacher(); val b = call.receive<InviteIn>(); call.respond(io { s.accounts.invite(me, b.name, b.email) }.let { (i, link) -> InviteMade(i, link) }) }
    delete("/api/invites/{id}") { val me = call.teacher(); val id = call.id(); io { s.accounts.withdrawInvite(me, id) }; call.respond(Ok()) }

    // from the library to a learner
    post("/api/works/{id}/hand") { val me = call.teacher(); val id = call.id(); val b = call.receive<HandOver>(); call.respond(IdDto(io { s.learning.handOver(me, id, b) })) }
    post("/api/materials/{id}/share") { val me = call.teacher(); val id = call.id(); val b = call.receive<ShareIn>(); call.respond(IdDto(io { s.learning.shareMaterial(me, id, b.workId) })) }
    post("/api/works/{id}/package") {
        val me = call.teacher(); val id = call.id()
        val (r, _) = call.upload(s)
        call.respond(io { s.imports.teachingPackage(me, id, r, commit = call.query("commit") == "1") })
    }
    post("/api/works/{id}/draft") { val me = call.teacher(); val id = call.id(); val b = call.receive<DraftAsk>(); call.respond(io { s.drafts.draft(me, id, b) }) }
}
