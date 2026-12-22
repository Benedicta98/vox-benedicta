package hu.voxbenedicta.irz

import hu.voxbenedicta.irz.http.IdDto
import hu.voxbenedicta.irz.http.InviteIn
import hu.voxbenedicta.irz.http.InviteMade
import hu.voxbenedicta.irz.http.LinkDto
import hu.voxbenedicta.irz.http.LoginIn
import hu.voxbenedicta.irz.http.PasswordIn
import hu.voxbenedicta.irz.http.PauseIn
import hu.voxbenedicta.irz.http.SessionDto
import hu.voxbenedicta.irz.http.TokenIn
import hu.voxbenedicta.irz.learn.WorkIn
import hu.voxbenedicta.irz.people.DeviceDto
import hu.voxbenedicta.irz.people.InviteLook
import hu.voxbenedicta.irz.people.Register
import io.ktor.http.HttpHeaders
import io.ktor.server.application.pluginOrNull
import io.ktor.server.routing.RoutingRoot
import io.ktor.server.routing.getAllRoutes
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Who gets in, how, and what a link is worth. */
class AccessTest {
    @Test fun theFirstTeacherNeedsTheSetupCodeAndThereIsOnlyOneFirst() = platform(people = false) {
        val b = browser()
        assertTrue(b.get("/api/session").body<SessionDto>().setup)
        val r = Register(setupCode = "WRONG", name = "Tanár", email = "t@pelda.hu", password = Stage.PASSWORD, consent = true)
        assertEquals("wrong_setup_code", b.post("/api/setup", r).error)
        val good = r.copy(setupCode = s.accounts.setupCode)
        assertEquals("password_short", b.post("/api/setup", good.copy(password = "rövid")).error)
        assertEquals("consent_missing", b.post("/api/setup", good.copy(consent = false)).error)
        assertEquals(200, b.post("/api/setup", good).status)
        val me = b.get("/api/session").body<SessionDto>()
        assertEquals("TEACHER", me.user!!.role); assertTrue(me.user!!.admin); assertFalse(me.setup)
        assertEquals("already_set_up", browser().post("/api/setup", good.copy(email = "masik@pelda.hu")).error)
    }

    @Test fun signingInTellsNothingAboutWhoExistsAndSlowsGuessing() = platform {
        val b = browser()
        assertEquals("wrong_login", b.post("/api/login", LoginIn("anna@pelda.hu", "nem ez a jelszó")).error)
        assertEquals("wrong_login", b.post("/api/login", LoginIn("senki@pelda.hu", "nem ez a jelszó")).error)
        assertEquals(200, b.post("/api/login", LoginIn(" Anna@Pelda.hu ", Stage.PASSWORD)).status)
        val guess = browser()
        repeat(8) { guess.post("/api/login", LoginIn("bence@pelda.hu", "próba $it próba")) }
        assertEquals(429, guess.post("/api/login", LoginIn("bence@pelda.hu", Stage.PASSWORD)).status)
        // Someone else's guessing does not lock Bence out of the place where Bence is signed in.
        assertEquals(200, bence.get("/api/world/me").status)
    }

    @Test fun theCookieIsOutOfReachForScriptsAndDiesWithSigningOut() = platform {
        val b = browser()
        val r = b.post("/api/login", LoginIn("anna@pelda.hu", Stage.PASSWORD))
        val set = r.raw.headers[HttpHeaders.SetCookie]!!
        assertTrue(set, "HttpOnly" in set && "SameSite=Lax" in set && "Path=/" in set)
        val stolen = b.cookie
        // The database knows only the hash.
        assertFalse(s.db.system { list("select encode(token_hash, 'escape') as h from sessions") { it.str("h") } }.any { stolen!! in it })
        b.post("/api/logout")
        assertNull(b.cookie)
        assertEquals(401, Browser(app.client, stolen).get("/api/world/me").status)
    }

    @Test fun overHttpsTheCookieIsBoundToTheHost() = platform(Config(publicUrl = "https://irz.pelda.hu"), people = false) {
        val r = browser().post("/api/setup", Register(setupCode = s.accounts.setupCode, name = "Tanár", email = "t@pelda.hu", password = Stage.PASSWORD, consent = true))
        val set = r.raw.headers[HttpHeaders.SetCookie]!!
        assertTrue(set, set.startsWith("__Host-irz=") && "Secure" in set)
        assertNotNull(r.raw.headers["Strict-Transport-Security"])
    }

    @Test fun anInvitationWorksOnceForOnePerson() = platform {
        val made = teacher.post("/api/invites", InviteIn("Próba Cili", "cili@pelda.hu")).body<InviteMade>()
        assertTrue(made.link, made.link.startsWith("http://localhost:8080/csatlakozas#"))
        val token = made.link.substringAfter('#')
        val look = browser().post("/api/invite/look", TokenIn(token)).body<InviteLook>()
        assertEquals(listOf("JOIN", "Próba Cili", "Minta Tanár"), listOf(look.kind, look.name, look.teacher))
        val b = browser()
        // The address in the invitation counts, not the one a stranger types.
        val me = b.post("/api/invite/accept", Register(token = token, email = "mas@pelda.hu", password = Stage.PASSWORD, consent = true)).body<hu.voxbenedicta.irz.people.UserDto>()
        assertEquals("cili@pelda.hu" to "STUDENT", me.email to me.role)
        assertEquals("link_dead", browser().post("/api/invite/accept", Register(token = token, email = "x@pelda.hu", password = Stage.PASSWORD, consent = true)).error)
        val second = teacher.post("/api/invites", InviteIn("Másik")).body<InviteMade>()
        assertEquals(200, teacher.delete("/api/invites/${second.invite.id}").status)
        assertEquals("link_dead", browser().post("/api/invite/look", TokenIn(second.link.substringAfter('#'))).error)
        assertEquals(403, anna.post("/api/invites", InviteIn("Barát")).status)
    }

    @Test fun aResetLinkComesFromOnesOwnTeacherAndClosesEveryOldDoor() = platform {
        val link = teacher.post("/api/students/${annaIs.id}/reset").body<LinkDto>().link
        val b = browser()
        assertEquals(200, b.post("/api/invite/accept", Register(token = link.substringAfter('#'), password = "egészen új jelszó 9")).status)
        assertEquals(401, anna.get("/api/world/me").status)
        assertEquals(200, b.get("/api/world/me").status)
        assertEquals("wrong_login", browser().post("/api/login", LoginIn("anna@pelda.hu", Stage.PASSWORD)).error)
        assertEquals(403, bence.post("/api/students/${annaIs.id}/reset").status)
        assertEquals(404, teacher.post("/api/students/${teacherIs.id}/reset").status)
    }

    @Test fun changingThePasswordSignsOtherDevicesOut() = platform {
        val phone = browser().also { it.post("/api/login", LoginIn("anna@pelda.hu", Stage.PASSWORD)) }
        assertEquals(2, anna.get("/api/me/devices").body<List<DeviceDto>>().size)
        assertEquals("wrong_password", anna.post("/api/me/password", PasswordIn("nem ez volt", "egészen új jelszó 9")).error)
        assertEquals(200, anna.post("/api/me/password", PasswordIn(Stage.PASSWORD, "egészen új jelszó 9")).status)
        assertEquals(401, phone.get("/api/world/me").status)
        assertEquals(200, anna.get("/api/world/me").status)
    }

    @Test fun aPausedLearnerIsOutAtOnceAndComesBackWithEverything() = platform {
        val w = anna.post("/api/world/me/works", WorkIn(title = "Dal", totalBars = 8)).body<IdDto>().id
        teacher.post("/api/students/${annaIs.id}/pause", PauseIn(true))
        assertEquals(401, anna.get("/api/world/me").status)
        assertEquals("account_paused", browser().post("/api/login", LoginIn("anna@pelda.hu", Stage.PASSWORD)).error)
        teacher.post("/api/students/${annaIs.id}/pause", PauseIn(false))
        assertEquals(200, anna.post("/api/login", LoginIn("anna@pelda.hu", Stage.PASSWORD)).status)
        assertEquals(listOf(w), anna.get("/api/world/me").body<hu.voxbenedicta.irz.learn.WorldDto>().works.map { it.id })
    }

    @Test fun requestsForgedByOtherSitesAreRefused() = platform {
        val body = apiBody(WorkIn(title = "Idegen", totalBars = 4))
        assertEquals("foreign_request", anna.call("POST", "/api/world/me/works", json = body, marked = false).error)
        assertEquals("foreign_request", Browser(app.client, anna.cookie, origin = "https://gonosz.pelda").call("POST", "/api/world/me/works", json = body).error)
        assertEquals(200, Browser(app.client, anna.cookie, origin = "http://localhost:8080").call("POST", "/api/world/me/works", json = body).status)
    }

    /** No route may be forgotten: every address of the server is asked without a session. */
    @Test fun withoutSigningInEveryDoorIsClosed() = platform {
        val open = setOf("GET /api/health", "GET /api/session", "POST /api/login", "POST /api/logout", "POST /api/setup", "POST /api/invite/look", "POST /api/invite/accept", "GET /api/{...}", "GET /{...}")
        app.startApplication()
        val routes = app.application.pluginOrNull(RoutingRoot)!!.getAllRoutes().map { r ->
            val text = r.toString()
            val method = Regex("\\(method:(\\w+)\\)").find(text)!!.groupValues[1]
            method to text.replace(Regex("/\\(method:\\w+\\)"), "").replace(Regex("^/?"), "/")
        }.filter { (m, p) -> "$m $p" !in open }
        assertTrue("${routes.size}", routes.size > 60)
        for ((method, path) in routes) {
            val r = browser().call(method, path.replace("{learner}", "${annaIs.id}").replace(Regex("\\{\\w+\\}"), "1"), json = if (method == "GET" || method == "DELETE") null else "{}")
            assertEquals("$method $path", 401, r.status)
        }
    }

    @Test fun answersCarryTheHeadersThatKeepBrowsersCareful() = platform {
        val h = anna.get("/api/world/me").raw.headers
        assertEquals("nosniff", h["X-Content-Type-Options"]); assertEquals("DENY", h["X-Frame-Options"]); assertEquals("no-store", h[HttpHeaders.CacheControl])
        assertEquals("no-referrer", h["Referrer-Policy"])
        assertEquals(404, anna.get("/api/nincs/ilyen").status)
        assertNotEquals(500, anna.call("POST", "/api/world/me/works", json = "{rossz").status)
    }
}
