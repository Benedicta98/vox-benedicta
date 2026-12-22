package hu.voxbenedicta.irz.http

import hu.voxbenedicta.irz.ApiError
import hu.voxbenedicta.irz.Config
import hu.voxbenedicta.irz.Db
import hu.voxbenedicta.irz.ErrorDto
import hu.voxbenedicta.irz.ai.AiGateway
import hu.voxbenedicta.irz.ai.ThreadDrafts
import hu.voxbenedicta.irz.files.Backup
import hu.voxbenedicta.irz.files.BlobStore
import hu.voxbenedicta.irz.files.DiskBlobs
import hu.voxbenedicta.irz.files.Materials
import hu.voxbenedicta.irz.files.SiteBlobs
import hu.voxbenedicta.irz.files.SiteStore
import hu.voxbenedicta.irz.learn.Imports
import hu.voxbenedicta.irz.learn.Learning
import hu.voxbenedicta.irz.learn.Talk
import hu.voxbenedicta.irz.people.Accounts
import hu.voxbenedicta.irz.people.Actor
import hu.voxbenedicta.irz.people.Privacy
import hu.voxbenedicta.irz.people.Tokens
import io.ktor.http.ContentType
import io.ktor.http.Cookie
import io.ktor.http.CookieEncoding
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.application.Application
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.ApplicationCallPipeline
import io.ktor.server.application.install
import io.ktor.server.application.call
import io.ktor.server.plugins.BadRequestException
import io.ktor.server.plugins.compression.Compression
import io.ktor.server.plugins.compression.gzip
import io.ktor.server.plugins.compression.matchContentType
import io.ktor.server.plugins.compression.minimumSize
import io.ktor.server.plugins.contentnegotiation.ContentNegotiation
import io.ktor.server.plugins.origin
import io.ktor.server.plugins.partialcontent.PartialContent
import io.ktor.server.plugins.statuspages.StatusPages
import io.ktor.server.request.header
import io.ktor.server.request.httpMethod
import io.ktor.server.request.path
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.routing.routing
import io.ktor.util.AttributeKey
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import org.slf4j.LoggerFactory

/** Everything the routes need, wired once. */
class Services(val config: Config, val db: Db) {
    val accounts = Accounts(db, config)
    private val store = config.storeUrl.takeIf { it.isNotEmpty() }?.let { SiteStore(it, config.linkKey) }
    val blobs: BlobStore = config.dataDir.resolve("files").let { d -> store?.let { SiteBlobs(it, d) } ?: DiskBlobs(d) }
    val backup = store?.let { Backup(config, it) }
    val learning = Learning(db)
    val materials = Materials(db, learning, blobs, config)
    val talk = Talk(db, learning, materials)
    val ai = AiGateway(db, config.ai)
    val drafts = ThreadDrafts(learning, ai)
    val privacy = Privacy(db, blobs, materials)
    val imports = Imports(learning, materials)
}

private val ActorKey = AttributeKey<Actor>("actor")
private val log = LoggerFactory.getLogger("http")

val apiJson = Json { ignoreUnknownKeys = true; encodeDefaults = true; explicitNulls = true }

/** Database and files block; they never run on the threads that keep connections alive. */
suspend fun <T> io(block: () -> T): T = withContext(Dispatchers.IO) { block() }

fun ApplicationCall.actor(): Actor = attributes.getOrNull(ActorKey) ?: throw ApiError(HttpStatusCode.Unauthorized, "signed_out")
fun ApplicationCall.actorOrNull(): Actor? = attributes.getOrNull(ActorKey)
fun ApplicationCall.id(name: String = "id"): Long = parameters[name]?.toLongOrNull() ?: throw ApiError(HttpStatusCode.NotFound, "not_found")
fun ApplicationCall.device(): String = request.header(HttpHeaders.UserAgent).orEmpty()

fun ApplicationCall.ip(config: Config): String =
    (if (config.linkKey.isNotEmpty()) request.header("X-IRZ-Client")?.take(64) else if (config.trustProxy) request.header("X-Forwarded-For")?.split(',')?.last()?.trim() else null) ?: request.origin.remoteHost

/** __Host- ties the cookie to this very host; browsers accept that name only over https. */
class SessionCookie(private val config: Config) {
    private val name = if (config.secure) "__Host-irz" else "irz"
    fun read(call: ApplicationCall): String? = call.request.cookies[name, CookieEncoding.RAW]
    fun write(call: ApplicationCall, token: String) = call.response.cookies.append(cookie(token, Accounts.LONGEST.seconds.toInt()))
    fun clear(call: ApplicationCall) = call.response.cookies.append(cookie("", 0))
    private fun cookie(value: String, age: Int) = Cookie(name, value, CookieEncoding.RAW, maxAge = age, path = "/", secure = config.secure, httpOnly = true, extensions = mapOf("SameSite" to "Lax"))
}

fun Application.irz(s: Services) {
    val cookie = SessionCookie(s.config)

    install(ContentNegotiation) { json(apiJson) }
    install(PartialContent)
    install(Compression) {
        gzip { matchContentType(ContentType.Application.Json, ContentType.Text.Any, ContentType.Application.JavaScript, ContentType.Image.SVG); minimumSize(1024) }
    }
    install(StatusPages) {
        exception<ApiError> { call, e -> call.respond(e.status, ErrorDto(e.code, e.detail)) }
        exception<BadRequestException> { call, _ -> call.respond(HttpStatusCode.BadRequest, ErrorDto("bad_request")) }
        exception<Throwable> { call, e ->
            // The log gets the cause; the client gets nothing that describes the inside.
            log.error("{} {}", call.request.httpMethod.value, call.request.path(), e)
            call.respond(HttpStatusCode.InternalServerError, ErrorDto("server_error"))
        }
    }

    intercept(ApplicationCallPipeline.Setup) {
        with(call.response) {
            header("X-Content-Type-Options", "nosniff")
            header("X-Frame-Options", "DENY")
            header("Referrer-Policy", "no-referrer")
            header("Cross-Origin-Opener-Policy", "same-origin")
            header("Cross-Origin-Resource-Policy", "same-origin")
            header("Permissions-Policy", "microphone=(self), camera=(), geolocation=(), payment=(), usb=()")
            if (s.config.secure) header("Strict-Transport-Security", "max-age=31536000")
            if (call.request.path().startsWith("/api/")) header(HttpHeaders.CacheControl, "no-store")
        }
    }
    intercept(ApplicationCallPipeline.Plugins) {
        val path = call.request.path()
        // As a part of the website the server answers the website alone; hosts ask for /api/health to see it is up.
        if (s.config.linkKey.isNotEmpty() && path != "/api/health" && !Tokens.same(call.request.header("X-IRZ-Link").orEmpty(), s.config.linkKey)) throw ApiError(HttpStatusCode.NotFound, "not_found")
        if (!path.startsWith("/api/")) return@intercept
        if (call.request.httpMethod !in SAFE) {
            // A form on another site can send neither this header nor a matching Origin.
            val origin = call.request.header(HttpHeaders.Origin)
            if (call.request.header("X-IRZ") == null || (origin != null && origin != s.config.origin)) throw ApiError(HttpStatusCode.Forbidden, "foreign_request")
        }
        cookie.read(call)?.takeIf { it.isNotEmpty() }?.let { t -> io { s.accounts.actorOf(t) } }?.let { call.attributes.put(ActorKey, it) }
    }

    routing {
        accountRoutes(s, cookie)
        learnerRoutes(s)
        teacherRoutes(s)
        webApp(s.config)
    }
}

private val SAFE = setOf(HttpMethod.Get, HttpMethod.Head, HttpMethod.Options)
