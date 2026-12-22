package hu.voxbenedicta.repertoire.data.irz

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.security.MessageDigest
import java.util.UUID

/** A file taken into the app's own storage. [name] is made from its content, so the same file is stored once. */
data class StoredFile(val name: String, val originalName: String, val size: Long, val mime: String?)

/** Scores, recordings, videos and texts in private storage. Works offline; nothing leaves the device. */
class MaterialStore(context: Context) {
    private val app = context.applicationContext
    private val dir = File(app.filesDir, DIR).apply { mkdirs() }
    private val work = File(app.cacheDir, "materials-in").apply { mkdirs() }

    fun file(name: String): File = File(dir, name)
    fun exists(name: String?): Boolean = name != null && NAME.matches(name) && file(name).isFile

    /** Display name and type of a picked document, without reading it. */
    fun describe(uri: Uri): Pair<String, String?> {
        val mime = runCatching { app.contentResolver.getType(uri) }.getOrNull()
        val name = runCatching {
            app.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) c.getString(0) else null }
        }.getOrNull() ?: uri.lastPathSegment?.substringAfterLast('/') ?: "file"
        return name to mime
    }

    fun open(uri: Uri): InputStream = app.contentResolver.openInputStream(uri) ?: throw IOException("The file cannot be opened")

    suspend fun put(uri: Uri): StoredFile = withContext(Dispatchers.IO) {
        val (name, mime) = describe(uri)
        open(uri).use { put(it, name, mime) }
    }

    /** Copies [input] under a name made from its content. Never leaves a half-written file behind. */
    suspend fun put(input: InputStream, originalName: String, mime: String? = null): StoredFile = withContext(Dispatchers.IO) {
        dir.mkdirs(); work.mkdirs()
        val tmp = File(work, UUID.randomUUID().toString())
        try {
            val sha = MessageDigest.getInstance("SHA-256")
            var size = 0L
            tmp.outputStream().use { out ->
                val buf = ByteArray(64 * 1024)
                while (true) {
                    val n = input.read(buf)
                    if (n < 0) break
                    sha.update(buf, 0, n)
                    out.write(buf, 0, n)
                    size += n
                }
            }
            if (size == 0L) throw IOException("The file is empty")
            val ext = originalName.substringAfterLast('.', "").lowercase().filter { it in 'a'..'z' || it in '0'..'9' }.take(8)
            val name = sha.digest().joinToString("") { "%02x".format(it) }.take(32) + if (ext.isEmpty()) "" else ".$ext"
            val target = file(name)
            if (!target.isFile && !tmp.renameTo(target)) tmp.copyTo(target, overwrite = true)
            StoredFile(name, originalName, size, mime)
        } finally {
            tmp.delete()
        }
    }

    suspend fun putText(text: String, originalName: String): StoredFile = put(text.byteInputStream(Charsets.UTF_8), originalName)

    /** Moves a recording made by the app into the store. */
    suspend fun adopt(file: File, originalName: String): StoredFile = withContext(Dispatchers.IO) {
        file.inputStream().use { put(it, originalName) }.also { file.delete() }
    }

    /** Puts a file from an archive back under its own name; ignored if the name is not one of ours. */
    fun restore(name: String, input: InputStream): Boolean {
        if (!NAME.matches(name)) return false
        val target = file(name)
        if (target.isFile) return true
        dir.mkdirs(); work.mkdirs()
        val tmp = File(work, UUID.randomUUID().toString())
        return try {
            tmp.outputStream().use { input.copyTo(it) }
            tmp.renameTo(target) || runCatching { tmp.copyTo(target, overwrite = true) }.isSuccess
        } finally {
            tmp.delete()
        }
    }

    fun delete(name: String) { if (NAME.matches(name)) file(name).delete() }

    fun totalSize(): Long = dir.listFiles()?.sumOf { it.length() } ?: 0

    /** Files nothing refers to: left over from deleted works or older restores. */
    fun orphans(referenced: Set<String>): List<File> = dir.listFiles()?.filter { it.name !in referenced }.orEmpty()

    /** A new file for the recorder. */
    fun recordingFile(): File = File(work.apply { mkdirs() }, "take-${UUID.randomUUID()}.m4a")

    companion object {
        const val DIR = "materials"
        private val NAME = Regex("[0-9a-f]{32}(\\.[a-z0-9]{1,8})?")
    }
}
