package hu.voxbenedicta.irz

import hu.voxbenedicta.irz.http.Services
import hu.voxbenedicta.irz.http.apiJson
import hu.voxbenedicta.irz.http.irz
import hu.voxbenedicta.irz.people.Register
import hu.voxbenedicta.irz.people.UserDto
import io.ktor.client.HttpClient
import io.ktor.client.request.header
import io.ktor.client.request.request
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres
import org.junit.Assert.assertEquals
import java.nio.file.Files
import java.util.concurrent.atomic.AtomicInteger

/** One PostgreSQL for the whole run; every test gets its own database, copied from a migrated one. */
object TestDb {
    val pg: EmbeddedPostgres by lazy {
        EmbeddedPostgres.builder().start().also { pg ->
            sql(pg, "create database irz_template")
            Db.connect(pg.getJdbcUrl("postgres", "irz_template"), "postgres", "", 1).use { it.migrate() }
        }
    }
    private val n = AtomicInteger()

    fun sql(pg: EmbeddedPostgres, text: String) = pg.postgresDatabase.connection.use { c -> c.createStatement().use { it.execute(text) } }

    fun fresh(): Db {
        val name = "irz_${n.incrementAndGet()}"
        sql(pg, "create database $name template irz_template")
        return Db.connect(pg.getJdbcUrl("postgres", name), "postgres", "", 3).also { it.migrate() }
    }
}

class Answer(val status: Int, val text: String, val raw: HttpResponse) {
    inline fun <reified T> body(): T { assertEquals(text.take(300), 200, status); return apiJson.decodeFromString(text) }
    val error: String get() = apiJson.decodeFromString(ErrorDto.serializer(), text).error
}

/** One browser: keeps its cookie, sends what the web app sends. */
class Browser(val http: HttpClient, var cookie: String? = null, val origin: String? = null) {
    suspend fun call(method: String, path: String, body: Any? = null, json: String? = null, marked: Boolean = true, headers: Map<String, String> = emptyMap()): Answer {
        val r = http.request(path) {
            this.method = HttpMethod.parse(method)
            if (marked) header("X-IRZ", "1")
            origin?.let { header(HttpHeaders.Origin, it) }
            cookie?.let { header(HttpHeaders.Cookie, "irz=$it") }
            headers.forEach { (k, v) -> header(k, v) }
            if (json != null) { contentType(ContentType.Application.Json); setBody(json) }
            else if (body is ByteArray) { contentType(ContentType.Application.OctetStream); setBody(body) }
        }
        r.headers.getAll(HttpHeaders.SetCookie)?.firstOrNull { it.startsWith("irz=") }?.let { cookie = it.substringAfter("irz=").substringBefore(';').ifEmpty { null } }
        return Answer(r.status.value, if (r.headers[HttpHeaders.ContentType]?.startsWith("application/json") == true) r.bodyAsText() else "", r)
    }
    suspend fun get(path: String) = call("GET", path)
    suspend inline fun <reified B> send(method: String, path: String, body: B) = call(method, path, json = apiJson.encodeToString(body))
    suspend inline fun <reified B> post(path: String, body: B) = send("POST", path, body)
    suspend fun post(path: String) = call("POST", path)
    suspend fun delete(path: String) = call("DELETE", path)
}

/** A running platform with a teacher and two learners who know nothing of each other. */
class Stage(val app: ApplicationTestBuilder, val s: Services) {
    lateinit var teacher: Browser; lateinit var anna: Browser; lateinit var bence: Browser
    lateinit var teacherIs: UserDto; lateinit var annaIs: UserDto; lateinit var benceIs: UserDto
    fun browser(origin: String? = null) = Browser(app.client, origin = origin)

    suspend fun people() {
        teacher = browser()
        teacherIs = teacher.post("/api/setup", Register(setupCode = s.accounts.setupCode, name = "Minta Tanár", email = "tanar@pelda.hu", password = PASSWORD, consent = true)).body()
        browser().let { anna = it; annaIs = join(it, "Próba Anna", "anna@pelda.hu") }
        browser().let { bence = it; benceIs = join(it, "Próba Bence", "bence@pelda.hu") }
    }

    fun link(name: String, email: String): String = s.accounts.invite(s.accounts.signIn("tanar@pelda.hu", PASSWORD, "test", "test").first, name, email).second.substringAfter('#')
    suspend fun join(b: Browser, name: String, email: String): UserDto = b.post("/api/invite/accept", Register(token = link(name, email), password = PASSWORD, consent = true)).body()

    companion object { const val PASSWORD = "lassan de biztosan 7" }
}

fun platform(config: Config = Config(), people: Boolean = true, block: suspend Stage.() -> Unit) {
    val dir = Files.createTempDirectory("irz-test")
    TestDb.fresh().use { db ->
        try {
            val services = Services(config.copy(dataDir = dir), db)
            testApplication {
                application { irz(services) }
                Stage(this, services).apply { if (people) people(); block() }
            }
        } finally {
            dir.toFile().deleteRecursively()
        }
    }
}

inline fun <reified T> apiBody(value: T): String = apiJson.encodeToString(value)
