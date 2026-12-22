package hu.voxbenedicta.irz

import com.sun.net.httpserver.HttpExchange
import com.sun.net.httpserver.HttpServer
import hu.voxbenedicta.irz.files.Backup
import hu.voxbenedicta.irz.files.SiteBlobs
import hu.voxbenedicta.irz.files.SiteStore
import hu.voxbenedicta.irz.http.IdDto
import hu.voxbenedicta.irz.learn.WorkIn
import hu.voxbenedicta.irz.learn.WorldDto
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.net.InetSocketAddress
import java.nio.file.Files
import java.nio.file.Path
import java.time.LocalDate
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import kotlin.random.Random

/** What website/server/irz.js answers under /api/store, in memory. */
class SiteStandIn : AutoCloseable {
    val parts = ConcurrentHashMap<String, Pair<ByteArray, Boolean>>()
    val asked = java.util.Collections.synchronizedList(mutableListOf<String>())
    @Volatile var failing = 0
    private val threads = Executors.newFixedThreadPool(4)
    private val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0).apply { executor = threads; createContext("/api/store/", ::answer); start() }
    val url = "http://127.0.0.1:${server.address.port}/api/store"

    private fun answer(x: HttpExchange) = x.use {
        val path = x.requestURI.path.removePrefix("/api/store/")
        asked += "${x.requestMethod} $path"
        val body = x.requestBody.readAllBytes()
        fun say(status: Int, bytes: ByteArray = ByteArray(0)) { x.sendResponseHeaders(status, if (bytes.isEmpty() || x.requestMethod == "HEAD") -1 else bytes.size.toLong()); if (bytes.isNotEmpty() && x.requestMethod != "HEAD") x.responseBody.write(bytes) }
        when {
            x.requestHeaders.getFirst("X-IRZ-Link") != KEY -> say(404)
            failing > 0 -> { failing--; say(503) }
            path.endsWith("/") -> say(200, parts.filter { it.key.startsWith(path) && it.value.second }.keys.joinToString("\n") { it.split('/')[1] }.toByteArray())
            x.requestMethod == "PUT" -> { assertTrue("25 MB at most", body.size <= 25 * 1024 * 1024); parts[path] = body to (x.requestHeaders.getFirst("X-Last") == "1"); say(204) }
            x.requestMethod == "DELETE" -> { parts.keys.removeAll { it.startsWith("$path/") }; say(204) }
            else -> parts[path]?.let { x.responseHeaders.add("X-Last", if (it.second) "1" else "0"); say(200, it.first) } ?: say(404)
        }
    }
    override fun close() { server.stop(0); threads.shutdownNow() }
    companion object { const val KEY = "a key only the two sides know" }
}

/** The platform as a part of the website: a shared key, files and backups in the site's storage. */
class SiteTest {
    private fun <T> temp(block: (Path) -> T): T { val d = Files.createTempDirectory("irz-site"); try { return block(d) } finally { d.toFile().deleteRecursively() } }

    @Test fun theDatabasesAddressMayComeInTheHostsForm() {
        val c = Config.fromEnv(mapOf("IRZ_DB_URL" to "postgresql://owner:p%40ss+w%2Frd@ep-one-two-pooler.eu-central-1.aws.neon.tech/irz?sslmode=require&channel_binding=require"))
        assertEquals(listOf("jdbc:postgresql://ep-one-two.eu-central-1.aws.neon.tech/irz?sslmode=require&channelBinding=require", "owner", "p@ss+w/rd"), listOf(c.dbUrl, c.dbUser, c.dbPassword))
        assertEquals("jdbc:postgresql://ep-one.neon.tech/irz", Config.fromEnv(mapOf("IRZ_DB_URL" to " psql 'postgresql://o:p@ep-one.neon.tech/irz'\n")).dbUrl)
        val d = Config.fromEnv(mapOf("IRZ_DB_URL" to "jdbc:postgresql://db:5432/irz", "IRZ_DB_USER" to "u", "IRZ_DB_PASSWORD" to "p"))
        assertEquals(listOf("jdbc:postgresql://db:5432/irz", "u", "p"), listOf(d.dbUrl, d.dbUser, d.dbPassword))
    }

    @Test fun withoutTheSharedKeyNobodyGetsAnAnswer() = platform(Config(linkKey = SiteStandIn.KEY), people = false) {
        val b = browser()
        assertEquals(200, b.get("/api/health").status)
        assertEquals(404, b.get("/api/session").status)
        assertEquals(404, b.call("GET", "/api/session", headers = mapOf("X-IRZ-Link" to "a guess")).status)
        assertEquals(200, b.call("GET", "/api/session", headers = mapOf("X-IRZ-Link" to SiteStandIn.KEY)).status)
        // Attempts are counted for the visitor the site names, not for the site itself.
        suspend fun login(from: String, n: Int) = b.call("POST", "/api/login", json = """{"email":"nobody$n@pelda.hu","password":"not this one"}""", headers = mapOf("X-IRZ-Link" to SiteStandIn.KEY, "X-IRZ-Client" to from)).status
        var tries = 0
        while (login("192.0.2.1", tries) != 429) assertTrue("the limit must come", ++tries < 100)
        assertTrue(login("192.0.2.2", 0) != 429)
    }

    @Test fun filesLiveInTheSitesStorageAndTheDiskIsOnlyACache() = SiteStandIn().use { site -> temp { dir ->
        val store = SiteStore(site.url, SiteStandIn.KEY)
        val big = Random(1).nextBytes(23 * 1024 * 1024)
        val small = "egy kis kotta".toByteArray()
        fun blobs(name: String, room: Long = 300L * 1024 * 1024) = SiteBlobs(store, Files.createDirectories(dir.resolve(name)).resolve("files"), room)
        val one = blobs("one")
        val (a, b) = UUID.randomUUID() to UUID.randomUUID()
        site.failing = 1 // A dropped request is asked again.
        one.put(a, Files.write(one.incoming.resolve("a"), big)); one.put(b, Files.write(one.incoming.resolve("b"), small))
        assertEquals(setOf("files/$a/0", "files/$a/1", "files/$a/2", "files/$b/0"), site.parts.keys)
        // A new start, an empty disk: everything is still there, and is fetched once.
        val two = blobs("two")
        assertEquals(setOf(a, b), two.ids().toSet()); assertTrue(two.has(a))
        assertArrayEquals(big, Files.readAllBytes(two.path(a)))
        site.asked.clear()
        assertArrayEquals(big, Files.readAllBytes(two.path(a))); assertEquals(emptyList<String>(), site.asked.toList())
        // What broke off on its way in does not count as a file.
        site.parts["files/${UUID.randomUUID()}/0"] = small to false
        assertEquals(setOf(a, b), two.ids().toSet())
        // With little room the longest unopened goes first, and comes back when asked for.
        val three = blobs("three", 1000)
        assertTrue(Files.exists(three.path(a)))
        Files.setLastModifiedTime(three.path(a), java.nio.file.attribute.FileTime.fromMillis(System.currentTimeMillis() - 3_600_000))
        three.path(b)
        assertEquals(listOf(b.toString()), dir.resolve("three/files").toFile().list()!!.toList())
        assertArrayEquals(big, Files.readAllBytes(three.path(a)))
        two.delete(a)
        assertFalse(two.has(a)); assertEquals(setOf("files/$b/0"), site.parts.keys.filter { !it.contains("/0") || it.contains("$b") }.toSet())
    } }

    /** Needs pg_dump and pg_restore of the server's version or newer, as the image has them. */
    @Test fun aBackupBringsEverythingBackAndRunsOnceADay() = SiteStandIn().use { site ->
        val version = runCatching { ProcessBuilder("pg_dump", "--version").start().inputStream.bufferedReader().readText() }.getOrDefault("")
        assumeTrue("pg_dump 18 is not here: $version", (Regex("""\) (\d+)""").find(version)?.groupValues?.get(1)?.toInt() ?: 0) >= 18)
        platform {
            val url = s.db.system { maybe("select current_database() as d") { it.str("d") } }!!.let { TestDb.pg.getJdbcUrl("postgres", it) }
            val backup = Backup(Config(dbUrl = url, dbUser = "postgres", linkKey = SiteStandIn.KEY, storeUrl = site.url), SiteStore(site.url, SiteStandIn.KEY))
            anna.post("/api/world/me/works", WorkIn(title = "Megmarad", totalBars = 12)).body<IdDto>()
            val day = LocalDate.of(2026, 12, 20)
            for (d in 0L..15L) backup.daily(day.minusDays(15 - d))
            backup.daily(day)
            assertEquals(15, backup.list().size); assertEquals("irz-2026-12-20.dump", backup.list().last())
            fun titles() = runBlocking { anna.get("/api/world/me").body<WorldDto>().works.map { it.title } }
            repeat(2) { n ->
                val extra = anna.post("/api/world/me/works", WorkIn(title = "Később jött $n", totalBars = 12)).body<IdDto>()
                assertTrue(extra.id > 0); assertEquals(2, titles().size)
                backup.restoreOnce(if (n == 0) "irz-2026-12-20.dump" else "irz-2026-12-20.dump#2")
                s.db.migrate()
                assertEquals(listOf("Megmarad"), titles())
                assertEquals(0, runBlocking { bence.get("/api/world/me").body<WorldDto>() }.works.size)
            }
            // The next start does not turn the clock back again.
            anna.post("/api/world/me/works", WorkIn(title = "Új", totalBars = 12)).body<IdDto>()
            backup.restoreOnce("irz-2026-12-20.dump")
            assertEquals(2, titles().size)
            assertEquals(2, backup.list().count { it.startsWith("before-restore-") })
        }
    }
}
