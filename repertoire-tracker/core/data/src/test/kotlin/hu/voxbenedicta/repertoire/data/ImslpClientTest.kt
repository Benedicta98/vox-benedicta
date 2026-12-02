package hu.voxbenedicta.repertoire.data

import hu.voxbenedicta.repertoire.data.discovery.HttpResponse
import hu.voxbenedicta.repertoire.data.discovery.ImslpClient
import hu.voxbenedicta.repertoire.data.discovery.ImslpResult
import hu.voxbenedicta.repertoire.data.discovery.ImslpTransport
import hu.voxbenedicta.repertoire.data.discovery.ResponseCache
import hu.voxbenedicta.repertoire.domain.discovery.OnlineStatus
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException
import java.nio.file.Files

class ImslpClientTest {
    private var now = 1_000_000L
    private val slept = mutableListOf<Long>()
    private val urls = mutableListOf<String>()
    private val agents = mutableListOf<String>()

    private val searchBody = """{"query":{"search":[{"ns":0,"title":"Organ Sonata No.6, Op.119 (Rheinberger, Josef Gabriel)","snippet":"organ"}]}}"""
    private val pagesBody = """{"query":{"pages":{"1":{"pageid":1,"ns":0,"title":"Organ Sonata No.6, Op.119 (Rheinberger, Josef Gabriel)",
        "revisions":[{"*":"{{#fte:imslppage\n| *****FILES***** ={{#fte:imslpfile\n|Copyright=Public Domain\n}}\n| *****WORK INFO*****\n|Work Title=Organ Sonata No.6\n|Opus/Catalogue Number=Op.119\n|Movements Header=3 movements\n|Year/Date of Composition=1880\n|Piece Style=Romantic\n|Instrumentation=organ\n|Tags=sonatas ; org\n| *****COMMENTS***** =\n}}${"x".repeat(5000)}"}],
        "categories":[{"ns":14,"title":"Category:For organ"},{"ns":14,"title":"Category:Sonatas"}]}}}}"""

    private fun client(transport: ImslpTransport, cache: ResponseCache? = null) = ImslpClient(
        transport = transport, cache = cache, minIntervalMillis = 2_000, clock = { now },
        sleep = { ms -> slept += ms; now += ms },
    )

    private val ok = ImslpTransport { url, ua ->
        urls += url; agents += ua
        if ("list=search" in url) HttpResponse(200, searchBody) else HttpResponse(200, pagesBody)
    }

    @Test
    fun requestsAreSpacedAtLeastTwoSecondsApart(): Unit = runBlocking {
        val c = client(ok)
        c.search("rheinberger sonata")
        now += 500
        c.search("rheinberger trio")
        now += 3_000
        c.search("franck choral")
        assertEquals(3, c.requests)
        assertEquals(listOf(1_500L), slept)
        assertTrue(agents.all { it == ImslpClient.USER_AGENT && "@" !in it })
        assertTrue(urls.all { it.startsWith("https://imslp.org/api.php?") })
        assertTrue(urls.none { "Special:" in it || "/images/" in it || "imglnks" in it })
    }

    @Test
    fun answersAreCachedCompactedAndExpire(): Unit = runBlocking {
        val dir = Files.createTempDirectory("imslp-cache").toFile()
        val cache = ResponseCache(dir, ttlMillis = 10_000, now = { now })
        val c = client(ok, cache)
        val first = c.pages(listOf("Organ Sonata No.6, Op.119 (Rheinberger, Josef Gabriel)"))
        val second = c.pages(listOf("Organ Sonata No.6, Op.119 (Rheinberger, Josef Gabriel)"))
        assertEquals(1, c.requests)
        assertTrue((first as ImslpResult.Ok).fromCache.not())
        assertTrue((second as ImslpResult.Ok).fromCache)
        assertEquals(first.value.pages.single().categories, second.value.pages.single().categories)
        // The cached copy holds only what the app reads.
        assertTrue(cache.sizeBytes() < pagesBody.length)
        now += 20_000
        c.pages(listOf("Organ Sonata No.6, Op.119 (Rheinberger, Josef Gabriel)"))
        assertEquals(2, c.requests)
        dir.deleteRecursively()
    }

    @Test
    fun cacheKeepsToItsSizeCap() {
        val dir = Files.createTempDirectory("imslp-cap").toFile()
        val cache = ResponseCache(dir, maxBytes = 3_000, now = { now })
        repeat(10) { i -> now += 2_000; cache.put("k$i", "y".repeat(900)) }
        assertTrue(cache.sizeBytes() <= 3_000)
        assertEquals(null, cache.get("k0"))
        assertTrue(cache.get("k9") != null)
        dir.deleteRecursively()
    }

    @Test
    fun failuresAreReportedGracefully(): Unit = runBlocking {
        val offline = client(ImslpTransport { _, _ -> throw IOException("no network") })
        assertEquals(OnlineStatus.OFFLINE, (offline.search("x") as ImslpResult.Failed).status)
        val limited = client(ImslpTransport { _, _ -> HttpResponse(429, "") })
        assertEquals(OnlineStatus.RATE_LIMITED, (limited.search("x") as ImslpResult.Failed).status)
        val broken = client(ImslpTransport { _, _ -> HttpResponse(500, "") })
        assertEquals(OnlineStatus.ERROR, (broken.search("x") as ImslpResult.Failed).status)
        val apiError = client(ImslpTransport { _, _ -> HttpResponse(200, """{"error":{"code":"x"}}""") })
        assertEquals(OnlineStatus.ERROR, (apiError.search("x") as ImslpResult.Failed).status)
    }

    @Test
    fun parsedResultsComeBack(): Unit = runBlocking {
        val c = client(ok)
        val s = (c.search("rheinberger") as ImslpResult.Ok).value
        assertEquals(listOf("Organ Sonata No.6, Op.119 (Rheinberger, Josef Gabriel)"), s.workTitles)
        val p = (c.pages(s.workTitles) as ImslpResult.Ok).value
        assertEquals("Organ Sonata No.6, Op.119 (Rheinberger, Josef Gabriel)", p.pages.single().title)
        assertTrue(urls.last().contains("titles=Organ+Sonata+No.6"))
    }
}
