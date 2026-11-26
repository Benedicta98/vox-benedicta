package hu.voxbenedicta.repertoire.util

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import kotlin.concurrent.thread
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin

/**
 * Tiny synthesized sound effects (no audio assets): soft bell-like tones with a gentle
 * envelope. Played only when sounds are enabled in Settings.
 */
object SoundFx {
    enum class Kind { COMPLETE, MILESTONE, LEVEL_UP }

    private const val RATE = 44_100

    fun play(kind: Kind) {
        val notes = when (kind) {
            Kind.COMPLETE -> listOf(784.0 to 0.09, 1046.5 to 0.22)
            Kind.MILESTONE -> listOf(659.3 to 0.1, 880.0 to 0.1, 1318.5 to 0.3)
            Kind.LEVEL_UP -> listOf(523.3 to 0.1, 659.3 to 0.1, 784.0 to 0.1, 1046.5 to 0.45)
        }
        thread(name = "sfx", isDaemon = true) {
            runCatching {
                val samples = synth(notes)
                val track = AudioTrack.Builder()
                    .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                    .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                    .setTransferMode(AudioTrack.MODE_STATIC)
                    .setBufferSizeInBytes(samples.size * 2)
                    .build()
                track.write(samples, 0, samples.size)
                track.play()
                Thread.sleep((samples.size * 1000L / RATE) + 100)
                track.release()
            }
        }
    }

    private fun synth(notes: List<Pair<Double, Double>>): ShortArray {
        val total = notes.sumOf { (it.second * RATE).toInt() } + RATE / 4
        val out = ShortArray(total)
        var offset = 0
        for ((freq, dur) in notes) {
            val len = (dur * RATE).toInt() + RATE / 4
            for (i in 0 until len) {
                if (offset + i >= total) break
                val t = i.toDouble() / RATE
                val env = (1 - exp(-t * 120)) * exp(-t * 6)
                val v = env * (0.6 * sin(2 * PI * freq * t) + 0.25 * sin(4 * PI * freq * t) + 0.1 * sin(6 * PI * freq * t))
                val mixed = out[offset + i] + (v * 9000).toInt()
                out[offset + i] = mixed.coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
            }
            offset += (dur * RATE).toInt()
        }
        return out
    }
}
