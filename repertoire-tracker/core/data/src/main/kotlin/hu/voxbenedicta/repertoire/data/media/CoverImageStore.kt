package hu.voxbenedicta.repertoire.data.media

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.UUID

/** Copies cover images into private storage, downscaled, so they survive the source going away. */
class CoverImageStore(context: Context) {
    private val dir = File(context.filesDir, "covers").apply { mkdirs() }

    suspend fun importFromUri(context: Context, uri: Uri): String? = withContext(Dispatchers.IO) {
        runCatching {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return@runCatching null
            var sample = 1
            while (bounds.outWidth / (sample * 2) >= MAX_SIZE && bounds.outHeight / (sample * 2) >= MAX_SIZE) sample *= 2
            val opts = BitmapFactory.Options().apply { inSampleSize = sample }
            val bitmap = context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, opts) }
                ?: return@runCatching null
            val scaled = scaleDown(bitmap)
            val file = File(dir, "${UUID.randomUUID()}.jpg")
            file.outputStream().use { scaled.compress(Bitmap.CompressFormat.JPEG, 85, it) }
            if (scaled !== bitmap) scaled.recycle()
            bitmap.recycle()
            file.absolutePath
        }.getOrNull()
    }

    private fun scaleDown(bitmap: Bitmap): Bitmap {
        val longest = maxOf(bitmap.width, bitmap.height)
        if (longest <= MAX_SIZE) return bitmap
        val f = MAX_SIZE.toFloat() / longest
        return Bitmap.createScaledBitmap(bitmap, (bitmap.width * f).toInt(), (bitmap.height * f).toInt(), true)
    }

    fun delete(path: String?) {
        if (path == null) return
        val f = File(path)
        if (f.parentFile?.absolutePath == dir.absolutePath) f.delete()
    }

    fun readBase64(path: String?): String? {
        if (path == null) return null
        val f = File(path)
        if (!f.isFile) return null
        return runCatching { Base64.encodeToString(f.readBytes(), Base64.NO_WRAP) }.getOrNull()
    }

    fun writeBase64(base64: String?): String? {
        if (base64.isNullOrBlank()) return null
        return runCatching {
            val bytes = Base64.decode(base64, Base64.DEFAULT)
            val file = File(dir, "${UUID.randomUUID()}.jpg")
            file.writeBytes(bytes)
            file.absolutePath
        }.getOrNull()
    }

    /** Removes cover files no piece references any more. */
    fun prune(referenced: Set<String>) {
        dir.listFiles()?.forEach { if (it.absolutePath !in referenced) it.delete() }
    }

    companion object {
        const val MAX_SIZE = 720
    }
}
