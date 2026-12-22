package hu.voxbenedicta.irz.http

import hu.voxbenedicta.irz.ApiError
import hu.voxbenedicta.irz.ai.AiState
import hu.voxbenedicta.irz.learn.PulseDto
import hu.voxbenedicta.irz.people.Accounts
import hu.voxbenedicta.irz.people.Prefs
import hu.voxbenedicta.irz.people.Register
import hu.voxbenedicta.irz.people.UserDto
import io.ktor.http.ContentDisposition
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.response.respondOutputStream
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.patch
import io.ktor.server.routing.post
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable

@Serializable data class SessionDto(val user: UserDto? = null, val setup: Boolean = false, val pulse: PulseDto? = null, val ai: AiState? = null, val controller: String = "", val contact: String = "", val consentVersion: String = Accounts.CONSENT_VERSION, val maxUploadMb: Long = 0)
@Serializable data class LoginIn(val email: String, val password: String)
@Serializable data class TokenIn(val token: String)
@Serializable data class MeIn(val name: String? = null, val prefs: Prefs? = null, val timeZone: String? = null)
@Serializable data class PasswordIn(val old: String, val new: String)
@Serializable data class ConfirmIn(val password: String)
@Serializable data class IdDto(val id: Long)
@Serializable class Ok

fun Route.accountRoutes(s: Services, cookie: SessionCookie) {
    get("/api/health") {
        val ok = io { runCatching { s.db.system { exists("select 1") } }.getOrDefault(false) }
        call.respond(if (ok) HttpStatusCode.OK else HttpStatusCode.ServiceUnavailable, mapOf("ok" to ok))
    }
    get("/api/session") {
        val me = call.actorOrNull()
        val c = s.config
        call.respond(io {
            if (me == null) SessionDto(setup = s.accounts.needsSetup(), controller = c.controllerName, contact = c.controllerContact)
            else SessionDto(me.dto(), false, s.talk.pulse(me), s.ai.state(me), c.controllerName, c.controllerContact, maxUploadMb = c.maxUploadBytes / 1024 / 1024)
        })
    }
    get("/api/pulse") { val me = call.actor(); call.respond(io { s.talk.pulse(me) }) }

    post("/api/login") {
        val b = call.receive<LoginIn>()
        val (me, token) = io { s.accounts.signIn(b.email, b.password, call.ip(s.config), call.device()) }
        cookie.write(call, token)
        call.respond(me.dto())
    }
    post("/api/logout") {
        cookie.read(call)?.let { t -> io { s.accounts.signOut(t) } }
        cookie.clear(call)
        // Whatever this browser kept for the person goes with them.
        if (s.config.secure) call.response.header("Clear-Site-Data", "\"cache\", \"storage\"")
        call.respond(Ok())
    }
    post("/api/setup") {
        val (me, token) = call.receive<Register>().let { b -> io { s.accounts.createTeacher(b, call.ip(s.config), call.device()) } }
        cookie.write(call, token)
        call.respond(me.dto())
    }
    post("/api/invite/look") { val b = call.receive<TokenIn>(); call.respond(io { s.accounts.look(b.token, call.ip(s.config)) }) }
    post("/api/invite/accept") {
        val (me, token) = call.receive<Register>().let { b -> io { s.accounts.accept(b, call.ip(s.config), call.device()) } }
        cookie.write(call, token)
        call.respond(me.dto())
    }

    patch("/api/me") { val me = call.actor(); val b = call.receive<MeIn>(); call.respond(io { s.accounts.update(me, b.name, b.prefs, b.timeZone) }) }
    post("/api/me/password") {
        val me = call.actor(); val b = call.receive<PasswordIn>()
        io { s.accounts.changePassword(me, b.old, b.new, cookie.read(call)!!, call.ip(s.config)) }
        call.respond(Ok())
    }
    get("/api/me/devices") { val me = call.actor(); call.respond(io { s.accounts.devices(me, cookie.read(call)!!) }) }
    delete("/api/me/devices/{device}") {
        val me = call.actor()
        io { s.accounts.closeDevice(me, call.parameters["device"]?.takeIf { it != "others" }, cookie.read(call)!!) }
        call.respond(Ok())
    }
    get("/api/me/export") {
        val me = call.actor()
        call.response.header(HttpHeaders.ContentDisposition, ContentDisposition.Attachment.withParameter(ContentDisposition.Parameters.FileName, "irz-adataim.zip").toString())
        call.respondOutputStream(ContentType.Application.Zip) { withContext(Dispatchers.IO) { s.privacy.export(me.id, this@respondOutputStream) } }
    }
    post("/api/me/erase") {
        val me = call.actor(); val b = call.receive<ConfirmIn>()
        io { s.accounts.confirm(me, b.password, call.ip(s.config)); s.privacy.erase(me.id, me) }
        cookie.clear(call)
        call.respond(Ok())
    }
    route404()
}

/** An unknown address under /api is an answer in JSON, never the web page. */
private fun Route.route404() {
    get("/api/{...}") { throw ApiError(HttpStatusCode.NotFound, "not_found") }
}
