package hu.voxbenedicta.repertoire.data.discovery

import hu.voxbenedicta.repertoire.domain.discovery.ImslpPages
import hu.voxbenedicta.repertoire.domain.discovery.ImslpParser
import hu.voxbenedicta.repertoire.domain.discovery.ImslpSearchPage
import hu.voxbenedicta.repertoire.domain.discovery.OnlineStatus
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URL
import java.net.URLEncoder
import java.net.UnknownHostException
import java.security.MessageDigest

/** One HTTP answer. */
data class HttpResponse(val code: Int, val body: String)

/** The network, replaceable in tests. Blocking; called on the IO dispatcher. */
fun interface ImslpTransport {
    @Throws(IOException::class)
    fun get(url: String, userAgent: String): HttpResponse
}

/** Plain HttpURLConnection, HTTPS only, short timeouts. */
object HttpUrlTransport : ImslpTransport {
    override fun get(url: String, userAgent: String): HttpResponse {
        require(url.startsWith("https://")) { "HTTPS only" }
        val c = URL(url).openConnection() as HttpURLConnection
        try {
            c.connectTimeout = 10_000
            c.readTimeout = 20_000
            c.instanceFollowRedirects = true
            c.setRequestProperty("User-Agent", userAgent)
            c.setRequestProperty("Accept", "application/json")
            val code = c.responseCode
            val stream = if (code in 200..299) c.inputStream else c.errorStream
            val body = stream?.use { s -> s.readBytes().toString(Charsets.UTF_8) }.orEmpty()
            return HttpResponse(code, body)
        } finally {
            c.disconnect()
        }
    }
}

/** A result, or why there is none. */
sealed interface ImslpResult<out T> {
    data class Ok<T>(val value: T, val fromCache: Boolean) : ImslpResult<T>
    data class Failed(val status: OnlineStatus, val message: String? = null) : ImslpResult<Nothing>
}

/**
 * Small on-disk cache for api.php answers: one file per request URL, a time-to-live, and a
 * total size cap (least recently used files go first).
 */
class ResponseCache(
    private val dir: File,
    private val ttlMillis: Long = 7L * 24 * 3600 * 1000,
    private val maxBytes: Long = 4L * 1024 * 1024,
    private val now: () -> Long = System::currentTimeMillis,
) {
    private fun file(key: String): File {
        val hash = MessageDigest.getInstance("SHA-1").digest(key.toByteArray()).joinToString("") { "%02x".format(it) }
        return File(dir, "$hash.json")
    }

    @Synchronized
    fun get(key: String): String? {
        val f = file(key)
        if (!f.exists()) return null
        val text = runCatching { f.readText() }.getOrNull() ?: return null
        val stamp = text.substringBefore('\n').toLongOrNull() ?: return null.also { f.delete() }
        if (now() - stamp > ttlMillis) { f.delete(); return null }
        f.setLastModified(now())
        return text.substringAfter('\n')
    }

    @Synchronized
    fun put(key: String, body: String) {
        dir.mkdirs()
        val f = file(key)
        val tmp = File(dir, f.name + ".tmp")
        runCatching {
            tmp.writeText("${now()}\n$body")
            if (!tmp.renameTo(f)) { f.writeText(tmp.readText()); tmp.delete() }
            f.setLastModified(now())
        }
        trim()
    }

    @Synchronized
    fun clear() { dir.listFiles()?.forEach { it.delete() } }

    fun sizeBytes(): Long = dir.listFiles()?.sumOf { it.length() } ?: 0L

    private fun trim() {
        val files = dir.listFiles()?.filter { it.isFile && it.name.endsWith(".json") } ?: return
        var total = files.sumOf { it.length() }
        if (total <= maxBytes) return
        for (f in files.sortedBy { it.lastModified() }) {
            if (total <= maxBytes) break
            total -= f.length()
            f.delete()
        }
    }
}

/**
 * IMSLP's MediaWiki api.php — the only endpoint used. Rules (see docs/IMSLP_NOTES.md):
 * at least [minIntervalMillis] between requests (IMSLP's robots.txt asks for a 2 s crawl
 * delay), answers cached for a week, an honest User-Agent with no personal data, and never
 * any score download: scores are opened on the IMSLP work page in the browser.
 */
class ImslpClient(
    private val transport: ImslpTransport = HttpUrlTransport,
    private val cache: ResponseCache? = null,
    private val minIntervalMillis: Long = 2_000,
    private val clock: () -> Long = System::currentTimeMillis,
    private val sleep: suspend (Long) -> Unit = { delay(it) },
) {
    private val gate = Mutex()
    private var lastRequestAt = Long.MIN_VALUE / 2

    /** Number of real network requests made (for tests and diagnostics). */
    @Volatile
    var requests: Int = 0
        private set

    suspend fun search(query: String, limit: Int = 20): ImslpResult<ImslpSearchPage> =
        request(
            linkedMapOf(
                "action" to "query", "list" to "search", "srsearch" to query.trim(), "srnamespace" to "0",
                "srlimit" to limit.coerceIn(1, 50).toString(), "format" to "json",
            ),
        ) { it }.map { ImslpParser.parseSearch(it) }

    /**
     * Wikitext and categories of up to 50 pages in one request (work pages and
     * "Category:Composer" pages can be mixed). Redirects are followed.
     */
    suspend fun pages(titles: List<String>): ImslpResult<ImslpPages> {
        val list = titles.map { it.trim() }.filter { it.isNotEmpty() }.distinct().take(50)
        if (list.isEmpty()) return ImslpResult.Ok(ImslpPages(emptyList(), emptyMap(), emptyMap()), true)
        return request(
            linkedMapOf(
                "action" to "query", "prop" to "revisions|categories", "rvprop" to "content", "redirects" to "1",
                "cllimit" to "max", "titles" to list.joinToString("|"), "format" to "json",
            ),
            compact = ImslpParser::compactPagesResponse,
        ) { it }.map { ImslpParser.parsePages(it) }
    }

    private suspend fun request(params: Map<String, String>, compact: ((String) -> String)? = null, transform: (String) -> String): ImslpResult<String> {
        val url = BASE + params.entries.joinToString("&") { (k, v) -> k + "=" + URLEncoder.encode(v, "UTF-8") }
        cache?.get(url)?.let { return ImslpResult.Ok(transform(it), fromCache = true) }
        return gate.withLock {
            // Another caller may have fetched it while we waited.
            cache?.get(url)?.let { return@withLock ImslpResult.Ok(transform(it), fromCache = true) }
            val wait = lastRequestAt + minIntervalMillis - clock()
            if (wait > 0) sleep(wait)
            lastRequestAt = clock()
            requests++
            val response = try {
                withContext(Dispatchers.IO) { transport.get(url, USER_AGENT) }
            } catch (e: UnknownHostException) {
                return@withLock ImslpResult.Failed(OnlineStatus.OFFLINE, e.message)
            } catch (e: SocketTimeoutException) {
                return@withLock ImslpResult.Failed(OnlineStatus.OFFLINE, e.message)
            } catch (e: IOException) {
                return@withLock ImslpResult.Failed(OnlineStatus.OFFLINE, e.message)
            } catch (e: Exception) {
                return@withLock ImslpResult.Failed(OnlineStatus.ERROR, e.message)
            }
            lastRequestAt = clock()
            when {
                response.code == 429 || response.code == 503 -> ImslpResult.Failed(OnlineStatus.RATE_LIMITED, "HTTP ${response.code}")
                response.code !in 200..299 -> ImslpResult.Failed(OnlineStatus.ERROR, "HTTP ${response.code}")
                response.body.contains("\"error\"") && !response.body.contains("\"query\"") -> ImslpResult.Failed(OnlineStatus.ERROR, response.body.take(200))
                else -> {
                    val body = runCatching { compact?.invoke(response.body) ?: response.body }.getOrElse { response.body }
                    cache?.put(url, body)
                    ImslpResult.Ok(transform(body), fromCache = false)
                }
            }
        }
    }

    private inline fun <T, R> ImslpResult<T>.map(f: (T) -> R): ImslpResult<R> = when (this) {
        is ImslpResult.Ok -> runCatching { ImslpResult.Ok(f(value), fromCache) }.getOrElse { ImslpResult.Failed(OnlineStatus.ERROR, it.message) }
        is ImslpResult.Failed -> this
    }

    companion object {
        const val BASE = "https://imslp.org/api.php?"
        const val USER_AGENT = "RepertoireTracker/3.0 (Android; IMSLP discovery)"
    }
}
