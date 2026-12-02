package hu.voxbenedicta.repertoire.util

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import kotlin.concurrent.thread
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin
import kotlin.math.tanh

/**
 * Small synthesized ceremonial sounds — no audio assets. Two voices: a celesta-like bell
 * (bright, quickly fading partials) and a soft organ (sustained flue pipes, slightly
 * detuned), mixed through a tiny room reverb. Played only when sounds are on in Settings.
 */
object SoundFx {
    enum class Kind { COMPLETE, MILESTONE, LEVEL_UP, XP, RARITY, TROPHY }

    private const val RATE = 32_000
    private const val C5 = 523.25
    private var lastKind: Kind? = null
    private var lastAt = 0L

    private enum class Voice { CELESTA, ORGAN }

    private class Note(val freq: Double, val startSec: Double, val durSec: Double, val voice: Voice, val gain: Double)

    private fun semis(base: Double, n: Int) = base * Math.pow(2.0, n / 12.0)

    fun play(kind: Kind) {
        val now = System.currentTimeMillis()
        if (kind == lastKind && now - lastAt < 150) return
        lastKind = kind
        lastAt = now
        render(notesFor(kind))
    }

    /** A rising pentatonic ping for every star that ignites, at [offsetsMs] from now. */
    fun playIgnition(offsetsMs: List<Long>) {
        if (offsetsMs.isEmpty()) return
        val scale = intArrayOf(0, 2, 4, 7, 9)
        val notes = offsetsMs.take(16).mapIndexed { i, ms ->
            val step = scale[i % scale.size] + 12 * (i / scale.size)
            Note(semis(C5 * 2, step.coerceAtMost(19)), ms / 1000.0, 0.5, Voice.CELESTA, 0.42)
        }
        render(notes)
    }

    private fun notesFor(kind: Kind): List<Note> = when (kind) {
        Kind.COMPLETE -> listOf(
            Note(semis(C5, 7), 0.0, 0.35, Voice.CELESTA, 0.6), Note(semis(C5, 12), 0.12, 0.7, Voice.CELESTA, 0.7),
            Note(semis(C5, -12), 0.0, 0.9, Voice.ORGAN, 0.25), Note(semis(C5, -5), 0.0, 0.9, Voice.ORGAN, 0.18),
        )
        // The ascending fifth of XP.
        Kind.XP -> listOf(
            Note(semis(C5, 12), 0.0, 0.4, Voice.CELESTA, 0.7), Note(semis(C5, 19), 0.16, 0.9, Voice.CELESTA, 0.75),
            Note(semis(C5, -5), 0.1, 0.8, Voice.ORGAN, 0.2),
        )
        Kind.MILESTONE -> listOf(
            Note(semis(C5, 4), 0.0, 0.3, Voice.CELESTA, 0.6), Note(semis(C5, 7), 0.11, 0.3, Voice.CELESTA, 0.6),
            Note(semis(C5, 16), 0.22, 0.9, Voice.CELESTA, 0.7), Note(semis(C5, -8), 0.0, 1.0, Voice.ORGAN, 0.2),
        )
        // A full organ chord under a celesta arpeggio.
        Kind.LEVEL_UP -> listOf(0, 4, 7, 12).map { Note(semis(C5, it - 12), 0.0, 1.5, Voice.ORGAN, 0.2) } +
            listOf(12, 16, 19, 24).mapIndexed { i, s -> Note(semis(C5, s), 0.25 + i * 0.12, 0.9, Voice.CELESTA, 0.55) }
        // The shimmer of a card changing rarity: a quick pentatonic glissando.
        Kind.RARITY -> listOf(0, 2, 4, 7, 9, 12, 14, 16, 19).mapIndexed { i, s -> Note(semis(C5 * 2, s), i * 0.07, 0.6, Voice.CELESTA, 0.38) } +
            listOf(Note(semis(C5, 7), 0.0, 1.3, Voice.ORGAN, 0.16), Note(semis(C5, 12), 0.0, 1.3, Voice.ORGAN, 0.14))
        Kind.TROPHY -> listOf(
            Note(semis(C5, -5), 0.0, 1.4, Voice.CELESTA, 0.6), Note(semis(C5, 4), 0.02, 1.2, Voice.CELESTA, 0.45),
            Note(semis(C5, 12), 0.3, 1.0, Voice.CELESTA, 0.5), Note(semis(C5, -17), 0.0, 1.4, Voice.ORGAN, 0.2),
        )
    }

    private fun render(notes: List<Note>) {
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

    private fun synth(notes: List<Note>): ShortArray {
        val end = notes.maxOf { it.startSec + it.durSec + if (it.voice == Voice.ORGAN) 0.3 else 1.2 }
        val total = ((end + 0.6) * RATE).toInt()
        val buf = FloatArray(total)
        for (n in notes) {
            val start = (n.startSec * RATE).toInt()
            val len = ((n.durSec + if (n.voice == Voice.ORGAN) 0.3 else 1.2) * RATE).toInt()
            val w = 2 * PI * n.freq / RATE
            for (i in 0 until len) {
                val idx = start + i
                if (idx >= total) break
                val t = i.toDouble() / RATE
                val v = when (n.voice) {
                    Voice.CELESTA -> {
                        val attack = 1 - exp(-t * 400)
                        attack * (
                            1.0 * exp(-t * 2.6) * sin(w * i) +
                                0.32 * exp(-t * 5.5) * sin(2.0 * w * i) +
                                0.12 * exp(-t * 9.0) * sin(3.01 * w * i) +
                                0.07 * exp(-t * 26.0) * sin(5.43 * w * i)
                            )
                    }
                    Voice.ORGAN -> {
                        val attack = (t / 0.05).coerceAtMost(1.0)
                        val release = if (t > n.durSec) exp(-(t - n.durSec) * 14) else 1.0
                        attack * release * (
                            0.55 * sin(w * i) + 0.5 * sin(w * 1.0015 * i) +
                                0.28 * sin(2 * w * i) + 0.14 * sin(3 * w * i) + 0.1 * sin(4 * w * i)
                            ) * 0.6
                    }
                }
                buf[idx] += (v * n.gain).toFloat()
            }
        }
        reverb(buf)
        val out = ShortArray(total)
        for (i in 0 until total) out[i] = (tanh(buf[i] * 0.9) * 0.62 * Short.MAX_VALUE).toInt().toShort()
        return out
    }

    /** A small Schroeder room: four combs and an all-pass, mixed in gently. */
    private fun reverb(x: FloatArray) {
        val combs = intArrayOf(1116, 1188, 1277, 1356).map { it * RATE / 44_100 }
        val wet = FloatArray(x.size)
        for (d in combs) {
            val line = FloatArray(d)
            var p = 0
            for (i in x.indices) {
                val y = line[p]
                line[p] = x[i] + y * 0.72f
                wet[i] += y * 0.25f
                p = (p + 1) % d
            }
        }
        val ap = 556 * RATE / 44_100
        val line = FloatArray(ap)
        var p = 0
        for (i in wet.indices) {
            val b = line[p]
            val y = -wet[i] + b
            line[p] = wet[i] + b * 0.5f
            wet[i] = y
            p = (p + 1) % ap
        }
        for (i in x.indices) x[i] = x[i] * 0.85f + wet[i] * 0.3f
    }
}
