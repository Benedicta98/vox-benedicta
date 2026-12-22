package hu.voxbenedicta.irz.people

import hu.voxbenedicta.irz.ApiError
import hu.voxbenedicta.irz.Config
import hu.voxbenedicta.irz.Db
import hu.voxbenedicta.irz.Json
import hu.voxbenedicta.irz.Row
import hu.voxbenedicta.irz.Tx
import hu.voxbenedicta.irz.cleanLine
import hu.voxbenedicta.irz.forbidden
import hu.voxbenedicta.irz.invalid
import hu.voxbenedicta.irz.notFound
import io.ktor.http.HttpStatusCode
import kotlinx.serialization.Serializable
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/** SOLO is the later, teacher-less subscriber. The model knows it; no door leads to it yet. */
enum class Role { TEACHER, STUDENT, SOLO }

/** How the app should behave for one person. Unknown fields from a newer client are ignored. */
@Serializable
data class Prefs(
    val locale: String = "hu",
    /** auto | light | dark */
    val theme: String = "auto",
    /** Milestones. Off (until the learner asks for them) means: they are not shown anywhere. */
    val game: Boolean = false,
    /** The short first conversation is over. */
    val welcomed: Boolean = false,
    val still: Boolean = false,
    val largeText: Boolean = false,
    val dailyMinutes: Int = 30,
    /** May material be sent to an outside AI service on this learner's behalf? */
    val aiConsent: Boolean = false,
) {
    fun sane() = copy(
        locale = if (locale == "en") "en" else "hu", theme = if (theme in setOf("auto", "light", "dark")) theme else "auto",
        dailyMinutes = dailyMinutes.coerceIn(5, 240),
    )
}

@Serializable
data class UserDto(val id: Long, val name: String, val email: String, val role: String, val admin: Boolean, val prefs: Prefs)

/** Who is asking. Made from a valid session and nothing else. */
class Actor(val id: Long, val name: String, val email: String, val role: Role, val admin: Boolean, val prefs: Prefs, val zone: ZoneId) {
    val teaches: Boolean get() = role == Role.TEACHER
    fun today(): LocalDate = LocalDate.now(zone)
    fun dto() = UserDto(id, name, email, role.name, admin, prefs)
}

@Serializable data class InviteDto(val id: Long, val name: String, val email: String, val createdAt: Long, val expiresAt: Long, val kind: String)
@Serializable data class InviteLook(val kind: String, val name: String, val email: String, val teacher: String)
@Serializable data class DeviceDto(val id: String, val device: String, val createdAt: Long, val lastUsedAt: Long, val current: Boolean)
@Serializable data class Register(val token: String = "", val setupCode: String = "", val name: String = "", val email: String = "", val password: String, val consent: Boolean = false, val locale: String = "hu", val timeZone: String = "")

internal val prefsJson = kotlinx.serialization.json.Json { ignoreUnknownKeys = true; encodeDefaults = true }

fun Tx.audit(actor: Long?, action: String, target: String = "") {
    run("insert into audit_log (actor_id, action, target) values (?, ?, ?)", actor, action, target)
}

class Accounts(private val db: Db, private val config: Config) {
    /** For the very first teacher only; printed to the server log when not configured. */
    val setupCode: String = config.setupCode.ifEmpty { Tokens.code() }

    fun needsSetup(): Boolean = db.system { !exists("select 1 from users where role = 'TEACHER'") }

    // ---- throttle ----

    /** Counts an attempt; refuses when [limit] was reached within [window]. */
    private fun Tx.count(key: String, limit: Int, window: Duration) {
        val from = Instant.now().minus(window)
        val hits = long(
            """insert into throttle (key, hits, window_start) values (?, 1, now())
               on conflict (key) do update set
                 hits = case when throttle.window_start < ? then 1 else throttle.hits + 1 end,
                 window_start = case when throttle.window_start < ? then now() else throttle.window_start end
               returning hits""", key, from, from,
        )
        if (hits > limit) throw ApiError(HttpStatusCode.TooManyRequests, "too_many", "${window.toMinutes()}")
    }

    private fun key(kind: String, value: String) = kind + ":" + Tokens.hash(value).take(12).joinToString("") { "%02x".format(it) }

    // ---- signing in ----

    fun signIn(email: String, password: String, ip: String, device: String): Pair<Actor, String> {
        val mail = email.trim().lowercase()
        // Counted in its own transaction: a refused attempt must stay counted.
        db.system {
            count(key("ip", ip), 60, Duration.ofMinutes(15))
            count(key("pair", "$mail|$ip"), 8, Duration.ofMinutes(15))
            count(key("mail", mail), 60, Duration.ofMinutes(60))
        }
        val found = db.system { maybe("select * from users where lower(email) = ?", mail) { it.str("password_hash") to actor(it) to it.str("status") } }
        if (found == null) { Passwords.pretend(password.take(Passwords.MAX)); throw ApiError(HttpStatusCode.Unauthorized, "wrong_login") }
        val (pair, status) = found
        val (hash, actor) = pair
        if (!Passwords.verify(password.take(Passwords.MAX), hash)) throw ApiError(HttpStatusCode.Unauthorized, "wrong_login")
        if (status != "ACTIVE") throw ApiError(HttpStatusCode.Forbidden, "account_paused")
        val token = db.system {
            run("delete from throttle where key = ?", key("pair", "$mail|$ip"))
            run("delete from sessions where expires_at < now()")
            audit(actor.id, "sign_in")
            open(actor.id, device)
        }
        return actor to token
    }

    private fun Tx.open(userId: Long, device: String): String {
        val token = Tokens.fresh()
        run("insert into sessions (token_hash, user_id, expires_at, device) values (?, ?, ?, ?)", Tokens.hash(token), userId, Instant.now().plus(IDLE), device.cleanLine(120))
        return token
    }

    /** The person behind a cookie; also keeps a session that is in use alive, up to [LONGEST]. */
    fun actorOf(token: String): Actor? {
        if (token.length !in 20..100) return null
        val hash = Tokens.hash(token)
        return db.system {
            val row = maybe(
                """select u.*, s.last_used_at, s.created_at as opened from sessions s join users u on u.id = s.user_id
                   where s.token_hash = ? and s.expires_at > now() and u.status = 'ACTIVE'""", hash,
            ) { Triple(actor(it), it.time("last_used_at"), it.time("opened")) } ?: return@system null
            val (who, used, opened) = row
            if (System.currentTimeMillis() - used > 5 * 60_000) {
                val end = minOf(Instant.now().plus(IDLE), Instant.ofEpochMilli(opened).plus(LONGEST))
                run("update sessions set last_used_at = now(), expires_at = ? where token_hash = ?", end, hash)
                run("update users set last_seen_at = now() where id = ?", who.id)
            }
            who
        }
    }

    fun signOut(token: String) { db.system { run("delete from sessions where token_hash = ?", Tokens.hash(token)) } }

    fun devices(actor: Actor, token: String): List<DeviceDto> = db.system {
        val mine = hex(Tokens.hash(token)).take(24)
        list("select * from sessions where user_id = ? and expires_at > now() order by last_used_at desc", actor.id) {
            val id = hex(it.bytes("token_hash")).take(24)
            DeviceDto(id, it.str("device"), it.time("created_at"), it.time("last_used_at"), id == mine)
        }
    }

    /** One device, or every device but this one. */
    fun closeDevice(actor: Actor, id: String?, token: String) = db.system {
        if (id == null) run("delete from sessions where user_id = ? and token_hash <> ?", actor.id, Tokens.hash(token))
        else run("delete from sessions where user_id = ? and left(encode(token_hash, 'hex'), 24) = ?", actor.id, id)
    }

    // ---- joining ----

    fun createTeacher(r: Register, ip: String, device: String): Pair<Actor, String> {
        db.system { count(key("setup", ip), 10, Duration.ofMinutes(60)) }
        if (!Tokens.same(r.setupCode.trim().uppercase(), setupCode.uppercase())) forbidden("wrong_setup_code")
        return db.system {
            exists("select pg_advisory_xact_lock(7164202)")
            if (exists("select 1 from users where role = 'TEACHER'")) forbidden("already_set_up")
            val id = addUser(r, Role.TEACHER, admin = true, email = r.email)
            audit(id, "teacher_created")
            actor(id) to open(id, device)
        }
    }

    private fun Tx.addUser(r: Register, role: Role, admin: Boolean, email: String): Long {
        val name = r.name.cleanLine(80).ifEmpty { invalid("name_missing") }
        val mail = email.trim().lowercase()
        if (!EMAIL.matches(mail) || mail.length > 200) invalid("email_bad")
        Passwords.problem(r.password, name, mail.substringBefore('@'))?.let { invalid(it) }
        if (!r.consent) invalid("consent_missing")
        if (exists("select 1 from users where lower(email) = ?", mail)) invalid("email_taken")
        val prefs = Prefs(locale = r.locale).sane()
        val zone = runCatching { ZoneId.of(r.timeZone).id }.getOrDefault("Europe/Budapest")
        val id = insert(
            "insert into users (email, name, password_hash, role, is_admin, prefs, time_zone, consent_version, consent_at) values (?, ?, ?, ?, ?, ?, ?, ?, now()) returning id",
            mail, name, Passwords.hash(r.password), role, admin, Json(prefsJson.encodeToString(Prefs.serializer(), prefs)), zone, CONSENT_VERSION,
        )
        run("insert into learner_profiles (learner_id) values (?)", id)
        return id
    }

    fun invite(teacher: Actor, name: String, email: String): Pair<InviteDto, String> {
        if (!teacher.teaches) forbidden()
        val who = name.cleanLine(80).ifEmpty { invalid("name_missing") }
        val mail = email.trim().lowercase()
        if (mail.isNotEmpty() && !EMAIL.matches(mail)) invalid("email_bad")
        return db.system {
            if (mail.isNotEmpty() && exists("select 1 from users where lower(email) = ?", mail)) invalid("email_taken")
            val token = Tokens.fresh()
            val id = insert(
                "insert into invitations (token_hash, kind, created_by, name, email, expires_at) values (?, 'JOIN', ?, ?, ?, ?) returning id",
                Tokens.hash(token), teacher.id, who, mail, Instant.now().plus(INVITE_LIFE),
            )
            audit(teacher.id, "invite_created", "$id")
            maybe("select * from invitations where id = ?", id, map = ::invite)!! to link(token)
        }
    }

    fun invites(teacher: Actor): List<InviteDto> = db.system {
        list("select * from invitations where created_by = ? and kind = 'JOIN' and used_at is null and expires_at > now() order by created_at desc", teacher.id, map = ::invite)
    }

    fun withdrawInvite(teacher: Actor, id: Long) = db.system {
        if (run("delete from invitations where id = ? and created_by = ? and used_at is null", id, teacher.id) == 0) notFound()
        audit(teacher.id, "invite_withdrawn", "$id")
    }

    /** A new password link for a student (made by the teacher) or, from the command line, for anyone. */
    fun resetLink(by: Actor?, userId: Long): String = db.system {
        if (by != null && !exists("select 1 from teaching where teacher_id = ? and student_id = ? and status = 'ACTIVE'", by.id, userId)) notFound()
        run("delete from invitations where kind = 'RESET' and user_id = ? and used_at is null", userId)
        val token = Tokens.fresh()
        run(
            "insert into invitations (token_hash, kind, created_by, user_id, expires_at) values (?, 'RESET', ?, ?, ?)",
            Tokens.hash(token), by?.id, userId, Instant.now().plus(RESET_LIFE),
        )
        audit(by?.id, "reset_link", "$userId")
        link(token)
    }

    fun userIdByEmail(email: String): Long? = db.system { maybe("select id from users where lower(email) = ?", email.trim().lowercase()) { it.long("id") } }

    /** The secret sits behind the #, so it never reaches a server log or a referrer. */
    private fun link(token: String) = "${config.publicUrl}/csatlakozas#$token"

    private class Invitation(val id: Long, val kind: String, val teacher: Long?, val user: Long?, val name: String, val email: String)

    private fun Tx.open(token: String, lock: Boolean): Invitation = maybe(
        "select * from invitations where token_hash = ? and used_at is null and expires_at > now()" + if (lock) " for update" else "", Tokens.hash(token.trim()),
    ) { Invitation(it.long("id"), it.str("kind"), it.longOrNull("created_by"), it.longOrNull("user_id"), it.str("name"), it.str("email")) }
        ?: throw ApiError(HttpStatusCode.Gone, "link_dead")

    fun look(token: String, ip: String): InviteLook {
        db.system { count(key("look", ip), 40, Duration.ofMinutes(15)) }
        return db.system {
            val i = open(token, lock = false)
            val user = i.user?.let { u -> maybe("select name, email from users where id = ?", u) { it.str("name") to it.str("email") } }
            InviteLook(i.kind, user?.first ?: i.name, user?.second ?: i.email, i.teacher?.let { t -> maybe("select name from users where id = ?", t) { it.str("name") } }.orEmpty())
        }
    }

    fun accept(r: Register, ip: String, device: String): Pair<Actor, String> {
        db.system { count(key("look", ip), 40, Duration.ofMinutes(15)) }
        return db.system {
            val i = open(r.token, lock = true)
            val id = if (i.kind == "RESET") {
                val u = i.user!!
                val who = actor(u)
                Passwords.problem(r.password, who.name, who.email.substringBefore('@'))?.let { invalid(it) }
                run("update users set password_hash = ? where id = ?", Passwords.hash(r.password), u)
                // Whoever knew the old password is out.
                run("delete from sessions where user_id = ?", u)
                audit(u, "password_reset")
                u
            } else {
                val u = addUser(r.copy(name = r.name.ifBlank { i.name }), Role.STUDENT, admin = false, email = i.email.ifEmpty { r.email })
                run("insert into teaching (teacher_id, student_id) values (?, ?)", i.teacher, u)
                audit(u, "joined", "invite ${i.id}")
                u
            }
            run("update invitations set used_at = now() where id = ?", i.id)
            if (!exists("select 1 from users where id = ? and status = 'ACTIVE'", id)) throw ApiError(HttpStatusCode.Forbidden, "account_paused")
            actor(id) to open(id, device)
        }
    }

    // ---- one's own account ----

    fun update(actor: Actor, name: String?, prefs: Prefs?, zone: String?): UserDto = db.asUser(actor.id) {
        name?.let { run("update users set name = ? where id = ?", it.cleanLine(80).ifEmpty { invalid("name_missing") }, actor.id) }
        prefs?.let { run("update users set prefs = ? where id = ?", Json(prefsJson.encodeToString(Prefs.serializer(), it.sane())), actor.id) }
        zone?.let { z -> runCatching { ZoneId.of(z).id }.getOrNull()?.let { run("update users set time_zone = ? where id = ?", it, actor.id) } }
        maybe("select $COLUMNS from users where id = ?", actor.id) { actor(it).dto() }!!
    }

    fun changePassword(actor: Actor, old: String, new: String, token: String, ip: String) {
        confirm(actor, old, ip)
        Passwords.problem(new, actor.name, actor.email.substringBefore('@'))?.let { invalid(it) }
        db.system {
            run("update users set password_hash = ? where id = ?", Passwords.hash(new), actor.id)
            run("delete from sessions where user_id = ? and token_hash <> ?", actor.id, Tokens.hash(token))
            audit(actor.id, "password_changed")
        }
    }

    /** Asks for the password again before something that cannot be undone. */
    fun confirm(actor: Actor, password: String, ip: String) {
        db.system { count(key("confirm", "${actor.id}|$ip"), 8, Duration.ofMinutes(15)) }
        val hash = db.system { maybe("select password_hash from users where id = ?", actor.id) { it.str("password_hash") } }.orEmpty()
        if (!Passwords.verify(password.take(Passwords.MAX), hash)) throw ApiError(HttpStatusCode.Forbidden, "wrong_password")
    }

    fun setStudentStatus(teacher: Actor, studentId: Long, paused: Boolean) = db.system {
        if (!exists("select 1 from teaching where teacher_id = ? and student_id = ? and status = 'ACTIVE'", teacher.id, studentId)) notFound()
        run("update users set status = ? where id = ? and role = 'STUDENT'", if (paused) "PAUSED" else "ACTIVE", studentId)
        if (paused) run("delete from sessions where user_id = ?", studentId)
        audit(teacher.id, if (paused) "student_paused" else "student_resumed", "$studentId")
    }

    private fun Tx.actor(id: Long): Actor = maybe("select $COLUMNS from users where id = ?", id) { actor(it) } ?: notFound()

    companion object {
        const val CONSENT_VERSION = "2026-12"
        const val COLUMNS = "id, email, name, role, is_admin, status, prefs, time_zone, created_at, last_seen_at"
        val IDLE: Duration = Duration.ofDays(30)
        val LONGEST: Duration = Duration.ofDays(180)
        val INVITE_LIFE: Duration = Duration.ofDays(14)
        val RESET_LIFE: Duration = Duration.ofHours(48)
        private val EMAIL = Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$")

        fun actor(r: Row) = Actor(
            r.long("id"), r.str("name"), r.str("email"), Role.valueOf(r.str("role")), r.bool("is_admin"),
            runCatching { prefsJson.decodeFromString(Prefs.serializer(), r.str("prefs")) }.getOrDefault(Prefs()),
            runCatching { ZoneId.of(r.str("time_zone")) }.getOrDefault(ZoneId.of("Europe/Budapest")),
        )

        private fun invite(r: Row) = InviteDto(r.long("id"), r.str("name"), r.str("email"), r.time("created_at"), r.time("expires_at"), r.str("kind"))
        private fun hex(b: ByteArray) = b.joinToString("") { "%02x".format(it) }
    }
}
