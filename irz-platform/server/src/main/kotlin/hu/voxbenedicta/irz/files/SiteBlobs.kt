package hu.voxbenedicta.irz.files

import org.slf4j.LoggerFactory
import java.io.IOException
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardCopyOption
import java.time.Duration
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import kotlin.io.path.exists

/**
 * The website's own storage, reached over https with the key the two sides share. Values travel in
 * parts, because the store takes 25 MB at a time; a value is whole once its last part is there.
 */
class SiteStore(private val url: String, private val key: String) {
    /** Made at first use: loading the certificates would hold up a small server's start by seconds. */
    private val client by lazy { HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(20)).build() }

    private fun request(name: String, part: Int? = null) = HttpRequest.newBuilder(URI(url + "/" + name + (part?.let { "/$it" } ?: ""))).header("X-IRZ-Link", key).timeout(Duration.ofMinutes(3))

    /** Three tries: a free network may drop a connection now and then, and every request here can be repeated. */
    private fun <T> send(r: HttpRequest, body: HttpResponse.BodyHandler<T>, vararg fine: Int = intArrayOf(200, 204)): HttpResponse<T> {
        var last: IOException? = null
        repeat(3) { n ->
            if (n > 0) Thread.sleep(1500L * n)
            try {
                val a = client.send(r, body)
                if (a.statusCode() in fine) return a
                last = IOException("The site's store answered ${a.statusCode()} to ${r.method()} ${r.uri().path}")
                if (a.statusCode() in 400..499 && a.statusCode() != 429) throw Refused(last!!.message!!)
            } catch (e: Refused) { throw e } catch (e: IOException) { last = e }
        }
        throw last!!
    }
    private class Refused(m: String) : IOException(m)

    fun put(name: String, from: Path) {
        val size = Files.size(from)
        Files.newInputStream(from).use { input ->
            var part = 0
            var sent = 0L
            do {
                val bytes = input.readNBytes(PART)
                sent += bytes.size
                send(request(name, part++).header("X-Last", if (sent >= size) "1" else "0").PUT(HttpRequest.BodyPublishers.ofByteArray(bytes)).build(), HttpResponse.BodyHandlers.discarding())
            } while (sent < size)
        }
    }

    /** False when there is no such value. */
    fun get(name: String, to: Path): Boolean {
        Files.newOutputStream(to).use { out ->
            var part = 0
            while (true) {
                val a = send(request(name, part).GET().build(), HttpResponse.BodyHandlers.ofInputStream(), 200, 404)
                a.body().use { if (a.statusCode() == 200) it.copyTo(out) }
                if (a.statusCode() == 404) { if (part == 0) return false else throw IOException("$name is incomplete in the site's store") }
                if (a.headers().firstValue("X-Last").orElse("1") == "1") return true
                part++
            }
        }
    }

    fun delete(name: String) { send(request(name).DELETE().build(), HttpResponse.BodyHandlers.discarding(), 200, 204, 404) }
    fun has(name: String): Boolean = send(request(name, 0).method("HEAD", HttpRequest.BodyPublishers.noBody()).build(), HttpResponse.BodyHandlers.discarding(), 200, 404).statusCode() == 200
    /** Names under a folder, one per line. */
    fun list(folder: String): List<String> = send(request(folder + "/").GET().build(), HttpResponse.BodyHandlers.ofString()).body().lines().filter { it.isNotBlank() }

    companion object { const val PART = 10 * 1024 * 1024 }
}

/** For a host whose own disk does not last: files live in the site's store, the disk is only a cache. */
class SiteBlobs(private val store: SiteStore, private val root: Path, private val room: Long = 300L * 1024 * 1024) : BlobStore {
    init { Files.createDirectories(root) }
    private val busy = ConcurrentHashMap<UUID, Any>()
    private fun kept(id: UUID) = root.resolve(id.toString())
    private fun name(id: UUID) = "files/$id"

    override val incoming: Path = Files.createDirectories(root.resolveSibling("incoming"))

    override fun put(id: UUID, from: Path) {
        store.put(name(id), from)
        Files.move(from, kept(id), StandardCopyOption.ATOMIC_MOVE)
        tidy(id)
    }

    override fun path(id: UUID): Path {
        val f = kept(id)
        if (f.exists()) { Files.setLastModifiedTime(f, java.nio.file.attribute.FileTime.fromMillis(System.currentTimeMillis())); return f }
        // Two people opening the same score fetch it once.
        synchronized(busy.computeIfAbsent(id) { Any() }) {
            if (!f.exists()) {
                val part = Files.createTempFile(incoming, "get", ".part")
                try {
                    if (store.get(name(id), part)) Files.move(part, f, StandardCopyOption.ATOMIC_MOVE) else log.warn("file {} is missing from the site's store", id)
                } finally { Files.deleteIfExists(part) }
                tidy(id)
            }
        }
        busy.remove(id)
        return f
    }

    override fun delete(id: UUID) { Files.deleteIfExists(kept(id)); store.delete(name(id)) }
    override fun has(id: UUID) = kept(id).exists() || store.has(name(id))
    override fun ids(): Sequence<UUID> = store.list("files").asSequence().mapNotNull { runCatching { UUID.fromString(it) }.getOrNull() }

    /** Lets go of what was not opened for the longest time, never of what may still be on its way out. */
    @Synchronized private fun tidy(keep: UUID) {
        val files = root.toFile().listFiles()?.filter { it.isFile }?.sortedBy { it.lastModified() } ?: return
        var over = files.sumOf { it.length() } - room
        val still = System.currentTimeMillis() - 10 * 60_000
        for (f in files) { if (over <= 0) break; if (f.name == keep.toString() || f.lastModified() > still) continue; val n = f.length(); if (f.delete()) over -= n }
    }

    private companion object { val log = LoggerFactory.getLogger("files")!! }
}
