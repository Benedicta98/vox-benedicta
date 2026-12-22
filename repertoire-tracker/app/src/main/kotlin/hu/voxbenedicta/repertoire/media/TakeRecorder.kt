package hu.voxbenedicta.repertoire.media

import android.content.Context
import android.media.MediaRecorder
import android.os.Build
import java.io.File

/** Records a take with the microphone (AAC, stays on the device). One take at a time. */
class TakeRecorder(private val context: Context) {
    private var recorder: MediaRecorder? = null
    private var target: File? = null

    val active: Boolean get() = recorder != null

    /** False when the microphone cannot be used now (busy, or permission missing). */
    fun start(file: File): Boolean {
        cancel()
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

    /** Loudness 0–1 since the last call, for the meter. */
    fun level(): Float = runCatching { ((recorder?.maxAmplitude ?: 0) / 20_000f).coerceIn(0f, 1f) }.getOrDefault(0f)

    /** The finished take, or null when nothing usable was recorded. */
    fun stop(): File? {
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

    fun cancel() { stop()?.delete() }
}
