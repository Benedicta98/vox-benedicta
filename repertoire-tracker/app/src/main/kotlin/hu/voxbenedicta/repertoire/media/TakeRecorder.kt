package hu.voxbenedicta.repertoire.media

import android.content.Context
import android.media.MediaRecorder
import android.os.Build
import java.io.File

/** What records a take. The microphone in the app; something quieter in the tests. */
interface TakeSource {
    /** False when nothing can be recorded now (microphone busy, or permission missing). */
    fun start(file: File): Boolean

    /** Loudness 0–1 since the last call, for the meter. */
    fun level(): Float

    /** The finished take, or null when nothing usable was recorded. */
    fun stop(): File?
}

/** Records a take with the microphone (AAC, stays on the device). One take at a time. */
class TakeRecorder(private val context: Context) : TakeSource {
    private var recorder: MediaRecorder? = null
    private var target: File? = null

    override fun start(file: File): Boolean {
        stop()?.delete()
        @Suppress("DEPRECATION")
        val r = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) MediaRecorder(context) else MediaRecorder()
        return try {
            r.setAudioSource(MediaRecorder.AudioSource.MIC)
            r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            r.setAudioSamplingRate(44_100)
            r.setAudioEncodingBitRate(160_000)
            r.setOutputFile(file.absolutePath)
            r.prepare()
            r.start()
            recorder = r
            target = file
            true
        } catch (e: Exception) {
            runCatching { r.release() }
            file.delete()
            false
        }
    }

    override fun level(): Float = runCatching { ((recorder?.maxAmplitude ?: 0) / 20_000f).coerceIn(0f, 1f) }.getOrDefault(0f)

    override fun stop(): File? {
        val r = recorder ?: return null
        val f = target
        recorder = null
        target = null
        // stop() throws when no sound arrived at all: the file is then empty.
        val ok = runCatching { r.stop() }.isSuccess
        runCatching { r.release() }
        if (!ok) f?.delete()
        return f?.takeIf { ok && it.length() > 0 }
    }
}
