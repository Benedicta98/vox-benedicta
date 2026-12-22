package hu.voxbenedicta.irz.files

import hu.voxbenedicta.irz.invalid
import hu.voxbenedicta.repertoire.domain.irz.MaterialFormat
import java.io.InputStream
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardCopyOption
import java.security.MessageDigest
import java.util.UUID
import kotlin.io.path.exists

/** Where files live: a disk ([DiskBlobs]) or the website's storage ([SiteBlobs]). Nothing else knows the difference. */
interface BlobStore {
    fun put(id: UUID, from: Path)
    fun path(id: UUID): Path
    fun delete(id: UUID)
    fun has(id: UUID): Boolean
    fun ids(): Sequence<UUID>
    /** Uploads land next to the store, so moving them in is atomic. */
    val incoming: Path
}

class DiskBlobs(private val root: Path) : BlobStore {
    init { Files.createDirectories(root) }

    override fun path(id: UUID): Path = root.resolve(id.toString().take(2)).resolve(id.toString())
    override fun has(id: UUID) = path(id).exists()
    override fun put(id: UUID, from: Path) {
        val to = path(id)
        Files.createDirectories(to.parent)
        Files.move(from, to, StandardCopyOption.ATOMIC_MOVE)
    }
    override fun delete(id: UUID) { Files.deleteIfExists(path(id)) }
    override fun ids(): Sequence<UUID> = Files.walk(root, 2).use { s -> s.filter { Files.isRegularFile(it) }.toList() }.asSequence().mapNotNull { runCatching { UUID.fromString(it.fileName.toString()) }.getOrNull() }

    override val incoming: Path = Files.createDirectories(root.resolveSibling("incoming"))
}

/** What a file really is, by its content. The name only decides between formats that look alike. */
class Sniffed(val format: MaterialFormat, val mime: String)

object Sniffer {
    fun sniff(head: ByteArray, name: String): Sniffed {
        fun ascii(at: Int, s: String) = head.size >= at + s.length && s.indices.all { head[at + it] == s[it].code.toByte() }
        fun byte(i: Int) = head.getOrNull(i)?.toInt()?.and(0xFF) ?: -1
        val byName = MaterialFormat.ofFileName(name)
        return when {
            ascii(0, "%PDF-") -> Sniffed(MaterialFormat.PDF, "application/pdf")
            ascii(0, "MThd") -> Sniffed(MaterialFormat.MIDI, "audio/midi")
            ascii(0, "PK\u0003\u0004") && byName == MaterialFormat.MXL -> Sniffed(MaterialFormat.MXL, "application/vnd.recordare.musicxml")
            ascii(0, "ID3") || byte(0) == 0xFF && byte(1) and 0xE0 == 0xE0 && byName == MaterialFormat.AUDIO -> Sniffed(MaterialFormat.AUDIO, if (byte(0) == 0xFF && byte(1) and 0xF6 == 0xF0) "audio/aac" else "audio/mpeg")
            ascii(0, "RIFF") && ascii(8, "WAVE") -> Sniffed(MaterialFormat.AUDIO, "audio/wav")
            ascii(0, "RIFF") && ascii(8, "WEBP") -> Sniffed(MaterialFormat.IMAGE, "image/webp")
            ascii(0, "fLaC") -> Sniffed(MaterialFormat.AUDIO, "audio/flac")
            ascii(0, "OggS") -> Sniffed(MaterialFormat.AUDIO, "audio/ogg")
            ascii(4, "ftyp") -> if (byName == MaterialFormat.AUDIO || ascii(8, "M4A")) Sniffed(MaterialFormat.AUDIO, "audio/mp4") else Sniffed(MaterialFormat.VIDEO, "video/mp4")
            byte(0) == 0x1A && byte(1) == 0x45 && byte(2) == 0xDF && byte(3) == 0xA3 -> if (name.lowercase().endsWith(".weba") || name.startsWith("felvetel")) Sniffed(MaterialFormat.AUDIO, "audio/webm") else Sniffed(MaterialFormat.VIDEO, "video/webm")
            byte(0) == 0x89 && ascii(1, "PNG") -> Sniffed(MaterialFormat.IMAGE, "image/png")
            byte(0) == 0xFF && byte(1) == 0xD8 -> Sniffed(MaterialFormat.IMAGE, "image/jpeg")
            ascii(0, "GIF8") -> Sniffed(MaterialFormat.IMAGE, "image/gif")
            byName == MaterialFormat.MUSICXML && text(head).contains(Regex("<score-(partwise|timewise)|<!DOCTYPE score|<\\?xml")) -> Sniffed(MaterialFormat.MUSICXML, "application/vnd.recordare.musicxml+xml")
            // Plain words only; a web page would run in the reader's browser.
            byName == MaterialFormat.TEXT && head.none { it == 0.toByte() } && !name.lowercase().substringAfterLast('.').startsWith("htm") -> Sniffed(MaterialFormat.TEXT, "text/plain; charset=utf-8")
            else -> invalid("file_kind_unknown", name.substringAfterLast('.', "").take(10))
        }
    }

    /** UTF-16 files have a zero in every second place. */
    private fun text(b: ByteArray) = String(b.filter { it != 0.toByte() }.toByteArray(), Charsets.ISO_8859_1)
}

/** Copies an upload to disk, counting and hashing on the way; stops at the limit. */
class Received(val file: Path, val size: Long, val sha256: ByteArray, val head: ByteArray)

fun receive(input: InputStream, into: Path, limit: Long): Received {
    val file = Files.createTempFile(into, "up", ".part")
    try {
        val digest = MessageDigest.getInstance("SHA-256")
        val head = java.io.ByteArrayOutputStream()
        var size = 0L
        Files.newOutputStream(file).use { out ->
            val buf = ByteArray(64 * 1024)
            while (true) {
                val n = input.read(buf)
                if (n < 0) break
                size += n
                if (size > limit) invalid("file_too_large", "${limit / 1024 / 1024}")
                if (head.size() < 4096) head.write(buf, 0, minOf(n, 4096 - head.size()))
                digest.update(buf, 0, n)
                out.write(buf, 0, n)
            }
        }
        if (size == 0L) invalid("file_empty")
        return Received(file, size, digest.digest(), head.toByteArray())
    } catch (e: Throwable) {
        Files.deleteIfExists(file)
        throw e
    }
}
