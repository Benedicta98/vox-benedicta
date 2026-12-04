package hu.voxbenedicta.repertoire.restpause

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Build
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import hu.voxbenedicta.repertoire.domain.restpause.RpSignal
import hu.voxbenedicta.repertoire.util.Haptics
import hu.voxbenedicta.repertoire.util.SoundFx
import java.util.concurrent.ConcurrentHashMap
import kotlin.concurrent.thread
import kotlin.math.pow

/**
 * The Rest-Pause timer's own signals: short, distinct and unmistakable, so the musician never
 * has to look at the phone. Practice begins with a bright rising glass; a rest with a warm
 * falling celesta; the rest between pieces with a harp; the end of the cycle with a quiet
 * cadence. They play on the alarm stream (like a kitchen timer the musician set), so they are
 * heard with the screen off; each can be switched off in the Rest-Pause settings.
 */
object RestPauseSignals {
    private val cache = ConcurrentHashMap<RpSignal, ShortArray>()

    fun play(context: Context, signal: RpSignal, sound: Boolean, vibration: Boolean, volume: Float) {
        if (vibration) vibrate(context, signal)
        if (sound && volume > 0f) {
            thread(name = "rp-signal", isDaemon = true) {
                runCatching { out(cache.getOrPut(signal) { SoundFx.synth(notesFor(signal)) }, volume.coerceIn(0.2f, 1f)) }
            }
        }
    }

    private fun f(semis: Int) = 523.25 * 2.0.pow(semis / 12.0)
    private fun n(s: Int, at: Double, dur: Double, v: SoundFx.Voice, g: Double) = SoundFx.Note(f(s), at, dur, v, g)

    internal fun notesFor(signal: RpSignal): List<SoundFx.Note> = when (signal) {
        // Back to the instrument: two bright, rising strikes.
        RpSignal.PRACTICE_START -> listOf(n(0, 0.0, 0.25, SoundFx.Voice.GLASS, 0.55), n(7, 0.16, 0.5, SoundFx.Voice.GLASS, 0.6))
        // Let go: a soft falling third.
        RpSignal.REST_START -> listOf(n(4, 0.0, 0.35, SoundFx.Voice.CELESTA, 0.5), n(0, 0.22, 0.7, SoundFx.Voice.CELESTA, 0.45))
        // A piece is done: a falling harp arpeggio.
        RpSignal.PIECE_REST_START -> listOf(
            n(12, 0.0, 0.3, SoundFx.Voice.HARP, 0.5), n(7, 0.12, 0.3, SoundFx.Voice.HARP, 0.5),
            n(4, 0.24, 0.3, SoundFx.Voice.HARP, 0.5), n(0, 0.36, 0.8, SoundFx.Voice.HARP, 0.55),
        )
        // Manual mode: time is up, waiting for a tap.
        RpSignal.TIME_UP -> listOf(n(7, 0.0, 0.2, SoundFx.Voice.GLASS, 0.5), n(7, 0.3, 0.2, SoundFx.Voice.GLASS, 0.5), n(7, 0.6, 0.4, SoundFx.Voice.GLASS, 0.5))
        // The cycle is complete: a quiet cadence.
        RpSignal.CYCLE_DONE -> listOf(
            n(-5, 0.0, 0.4, SoundFx.Voice.CELESTA, 0.45), n(0, 0.2, 0.4, SoundFx.Voice.CELESTA, 0.45),
            n(4, 0.4, 0.4, SoundFx.Voice.CELESTA, 0.45), n(7, 0.6, 1.0, SoundFx.Voice.CELESTA, 0.5), n(12, 0.6, 1.2, SoundFx.Voice.GLASS, 0.3),
        )
    }

    /** Vibration patterns: off/on pairs in ms and their strength. */
    internal fun pattern(signal: RpSignal): Pair<LongArray, IntArray> = when (signal) {
        RpSignal.PRACTICE_START -> longArrayOf(0, 70, 90, 70) to intArrayOf(0, 230, 0, 255)
        RpSignal.REST_START -> longArrayOf(0, 320) to intArrayOf(0, 140)
        RpSignal.PIECE_REST_START -> longArrayOf(0, 320, 120, 80) to intArrayOf(0, 150, 0, 220)
        RpSignal.TIME_UP -> longArrayOf(0, 60, 80, 60, 80, 60) to intArrayOf(0, 200, 0, 200, 0, 200)
        RpSignal.CYCLE_DONE -> longArrayOf(0, 80, 100, 80, 100, 260) to intArrayOf(0, 120, 0, 180, 0, 255)
    }

    private fun vibrate(context: Context, signal: RpSignal) {
        val v: Vibrator = Haptics.vibratorOf(context) ?: return
        val (timings, amps) = pattern(signal)
        val effect = if (runCatching { v.hasAmplitudeControl() }.getOrDefault(false)) {
            VibrationEffect.createWaveform(timings, amps, -1)
        } else {
            VibrationEffect.createWaveform(timings, -1)
        }
        runCatching {
            if (Build.VERSION.SDK_INT >= 33) {
                v.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM))
            } else {
                @Suppress("DEPRECATION")
                v.vibrate(effect, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build())
            }
        }
    }

    private fun out(samples: ShortArray, gain: Float) {
        val scaled = if (gain >= 0.999f) samples else ShortArray(samples.size) { (samples[it] * gain).toInt().toShort() }
        val track = AudioTrack.Builder()
            .setAudioAttributes(
                AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build(),
            )
            .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(SoundFx.RATE).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
            .setTransferMode(AudioTrack.MODE_STATIC)
            .setBufferSizeInBytes(scaled.size * 2)
            .build()
        track.write(scaled, 0, scaled.size)
        track.play()
        Thread.sleep(scaled.size * 1000L / SoundFx.RATE + 100)
        track.release()
    }
}
