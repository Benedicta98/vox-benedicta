package hu.voxbenedicta.repertoire.data.irz

import android.graphics.pdf.PdfRenderer
import android.media.MediaMetadataRetriever
import android.os.ParcelFileDescriptor
import hu.voxbenedicta.repertoire.domain.irz.MaterialFormat
import hu.voxbenedicta.repertoire.domain.irz.score.MidiReader
import hu.voxbenedicta.repertoire.domain.irz.score.MusicXmlParser
import hu.voxbenedicta.repertoire.domain.irz.score.Score
import hu.voxbenedicta.repertoire.domain.irz.score.ScoreFormatException
import java.io.File
import java.util.zip.ZipException

/** What can be learned about a file by opening it once. */
object MaterialProbe {
    /** Bars, pages or milliseconds; null when the file does not say. */
    fun length(file: File, format: MaterialFormat): Long? = runCatching {
        when (format) {
            MaterialFormat.PDF -> ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { fd -> PdfRenderer(fd).use { it.pageCount.toLong() } }
            MaterialFormat.MUSICXML, MaterialFormat.MXL, MaterialFormat.MIDI -> score(file, format).size.toLong()
            MaterialFormat.AUDIO, MaterialFormat.VIDEO -> {
                val r = MediaMetadataRetriever()
                try {
                    r.setDataSource(file.absolutePath)
                    r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()?.takeIf { it > 0 }
                } finally {
                    r.release()
                }
            }
            else -> null
        }
    }.getOrNull()

    /** Reads a score file. Throws [ScoreFormatException] with a readable reason. */
    fun score(file: File, format: MaterialFormat): Score {
        if (!file.isFile) throw ScoreFormatException("The file is missing")
        if (file.length() > MAX_SCORE_BYTES) throw ScoreFormatException("The file is too large")
        val bytes = file.readBytes()
        return try {
            if (format == MaterialFormat.MIDI) MidiReader.read(bytes) else MusicXmlParser.parse(bytes)
        } catch (e: ZipException) {
            throw ScoreFormatException("The MXL archive is damaged", e)
        }
    }

    /** ".xml" files are only scores if they say so. */
    fun isMusicXml(file: File): Boolean = runCatching {
        val head = file.inputStream().use { s -> ByteArray(4096).let { b -> b.copyOf(s.read(b).coerceAtLeast(0)) } }
        String(head, Charsets.ISO_8859_1).replace("\u0000", "").let { it.contains("score-partwise") || it.contains("score-timewise") }
    }.getOrDefault(false)

    private const val MAX_SCORE_BYTES = 64L * 1024 * 1024
}
