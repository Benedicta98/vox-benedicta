package hu.voxbenedicta.lifequest.util

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin
import kotlin.math.tanh
import kotlin.random.Random

/**
 * A quiet, slowly breathing ambience for each world — synthesized once per world into a
 * seamless 16-second loop. It is optional (off by default), never plays while a focus session
 * runs, during the evening wind-down or on a focus screen, and stops whenever the app leaves
 * the screen.
 */
object Ambience {
    private const val RATE = 22_050
    private const val LOOP_SEC = 16
    private val worker = Executors.newSingleThreadExecutor { r -> Thread(r, "ambience").apply { isDaemon = true } }
    private val suppressions = AtomicInteger(0)

    @Volatile private var enabled = false
    @Volatile private var world: String? = null
    @Volatile private var volume = 0.8f
    @Volatile private var foreground = true
    @Volatile private var practicing = false

    private var track: AudioTrack? = null
    private var playingWorld: String? = null

    fun configure(enabled: Boolean, worldKey: String, volume: Float) {
        this.enabled = enabled
        this.world = worldKey
        this.volume = volume
        refresh()
    }

    fun setForeground(value: Boolean) { foreground = value; refresh() }

    fun setPracticing(value: Boolean) { practicing = value; refresh() }

    fun suppress(on: Boolean) {
        if (on) suppressions.incrementAndGet() else suppressions.updateAndGet { (it - 1).coerceAtLeast(0) }
        refresh()
    }

    /** Should the ambience sound right now? (Pure, for tests.) */
    fun shouldPlay(enabled: Boolean, foreground: Boolean, practicing: Boolean, suppressed: Int): Boolean =
        enabled && foreground && !practicing && suppressed == 0

    private fun refresh() {
        val want = shouldPlay(enabled, foreground, practicing, suppressions.get())
        val key = world
        val vol = volume
        worker.execute {
            runCatching {
                if (!want || key == null) { stop(); return@runCatching }
                if (playingWorld == key && track != null) { track?.setVolume(vol * 0.35f); return@runCatching }
                stop()
                val pcm = render(key)
                val t = AudioTrack.Builder()
                    .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                    .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                    .setTransferMode(AudioTrack.MODE_STATIC)
                    .setBufferSizeInBytes(pcm.size * 2)
                    .build()
                t.write(pcm, 0, pcm.size)
                t.setLoopPoints(0, pcm.size, -1)
                t.setVolume(vol * 0.35f)
                t.play()
                track = t
                playingWorld = key
            }
        }
    }

    private fun stop() {
        runCatching { track?.stop() }
        runCatching { track?.release() }
        track = null
        playingWorld = null
    }

    private class Layer(val semis: List<Int>, val base: Double, val bright: Double, val breathe: Double)

    /** Each world's chord, register, brightness and breathing speed. */
    private fun layerFor(world: String): Layer = when (world) {
        "aurora" -> Layer(listOf(0, 5, 10, 14, 19), 98.0, 0.45, 0.04) // cosmic empire
        "amethyst" -> Layer(listOf(0, 3, 7, 10, 14), 123.5, 0.3, 0.06) // magic academy
        "ember" -> Layer(listOf(0, 7, 12, 16, 19), 87.3, 0.55, 0.03) // golden cathedral
        "forest" -> Layer(listOf(0, 7, 12, 14, 19), 146.8, 0.25, 0.08) // ethereal kingdom
        "atlantis" -> Layer(listOf(0, 2, 7, 9, 14), 110.0, 0.2, 0.07) // deep, slow water
        "metropolis" -> Layer(listOf(0, 7, 10, 14, 17), 116.5, 0.5, 0.05)
        "sky_palace" -> Layer(listOf(-12, 0, 7, 12, 19), 130.8, 0.6, 0.025)
        "ancient" -> Layer(listOf(0, 5, 7, 12, 17), 98.0, 0.35, 0.035)
        "infinite" -> Layer(listOf(0, 7, 14, 21, 26), 82.4, 0.4, 0.02)
        else -> Layer(listOf(0, 7, 14, 15, 22), 110.0, 0.35, 0.05) // midnight observatory
    }

    /** A seamless loop: rendered a little longer, the tail cross-faded into the head. */
    internal fun render(world: String): ShortArray {
        val l = layerFor(world)
        val n = RATE * LOOP_SEC
        val fade = RATE * 2
        val buf = FloatArray(n + fade)
        val rnd = Random(world.hashCode())
        for ((v, s) in l.semis.withIndex()) {
            val f = l.base * Math.pow(2.0, s / 12.0)
            // Every voice breathes at a rate that fits the loop exactly, so the loop never clicks.
            val cycles = (1 + v % 3).toDouble()
            val phase = rnd.nextDouble() * 2 * PI
            for (i in buf.indices) {
                val t = i.toDouble() / RATE
                val swell = 0.55 + 0.45 * sin(2 * PI * cycles * t / LOOP_SEC + phase)
                val tone = sin(2 * PI * f * t) + l.bright * 0.5 * sin(4 * PI * f * t) + l.bright * 0.2 * sin(6 * PI * f * 1.001 * t)
                buf[i] += (tone * swell * 0.09).toFloat()
            }
        }
        // Air: very soft filtered noise.
        var lp = 0.0
        for (i in buf.indices) {
            lp += 0.02 * (rnd.nextDouble() * 2 - 1 - lp)
            buf[i] += (lp * 0.25).toFloat()
        }
        // Occasional glass bells (the same ones every loop).
        repeat(4) { k ->
            val at = (rnd.nextDouble() * (LOOP_SEC - 4) * RATE).toInt()
            val f = l.base * 8 * Math.pow(2.0, l.semis[k % l.semis.size] / 12.0)
            for (i in 0 until RATE * 3) {
                val idx = at + i
                if (idx >= n) break
                val t = i.toDouble() / RATE
                buf[idx] += (exp(-t * 2.2) * (sin(2 * PI * f * t) + 0.3 * sin(2 * PI * 2.756 * f * t)) * 0.05).toFloat()
            }
        }
        for (i in 0 until fade) {
            val k = i.toFloat() / fade
            buf[i] = buf[i] * k + buf[n + i] * (1 - k)
        }
        val out = ShortArray(n)
        for (i in 0 until n) out[i] = (tanh(buf[i] * 1.2) * 0.5 * Short.MAX_VALUE).toInt().toShort()
        return out
    }
}

/** Keeps the ambience silent while this screen is shown (focus and evening screens). */
@Composable
fun SilenceAmbience() {
    DisposableEffect(Unit) {
        Ambience.suppress(true)
        onDispose { Ambience.suppress(false) }
    }
}
