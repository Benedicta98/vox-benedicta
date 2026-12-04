package hu.voxbenedicta.lifequest.util

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import hu.voxbenedicta.lifequest.domain.engage.FinaleStyle
import java.util.concurrent.ConcurrentHashMap
import kotlin.concurrent.thread
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.tanh
import kotlin.random.Random

/**
 * The app's own sound design — synthesized in code, so every sound is original and needs no
 * licence. Voices: celesta, flue organ, glass (crystal partials), brass (harmonics that open
 * with the attack), string pad, harp (plucked string) and a cosmic swell (filtered noise).
 * A small room reverb glues them together.
 *
 * Two categories with their own switches: [Category.EFFECT] (small replies to a tap: a quest
 * done, a habit chain link, a card) and [Category.FANFARE] (level-ups, worlds, finished main
 * quests). Nothing plays unless sounds are on; nothing plays on its own, and while a focus
 * session runs nothing plays at all — focus time is for the work alone (the haptics still
 * answer a tap, and the session's ceremonies wait for its end). Rendered buffers are cached,
 * so a repeated sound costs nothing.
 */
object SoundFx {
    enum class Category { EFFECT, FANFARE }

    enum class Kind(val category: Category) {
        XP(Category.EFFECT),
        QUEST_DONE(Category.EFFECT),
        QUEST_GREAT(Category.EFFECT),
        CHAIN(Category.EFFECT),
        CARD(Category.EFFECT),
        COMPLETE(Category.EFFECT),
        MILESTONE(Category.FANFARE),
        BRANCH_UP(Category.FANFARE),
        LEVEL_UP(Category.FANFARE),
        RANK_UP(Category.FANFARE),
        LEGENDARY(Category.FANFARE),
        RARITY(Category.FANFARE),
        TROPHY(Category.FANFARE),
        WORLD_UNLOCK(Category.FANFARE),
        FINALE_SCHOLAR(Category.FANFARE),
        FINALE_VOYAGE(Category.FANFARE),
        FINALE_HEARTH(Category.FANFARE),
        FINALE_ARTISAN(Category.FANFARE),
        FINALE_VITALITY(Category.FANFARE),
    }

    internal const val RATE = 32_000
    private const val C5 = 523.25

    @Volatile private var master = false
    @Volatile private var effects = true
    @Volatile private var fanfares = true
    @Volatile private var volume = 0.8f

    private var lastKind: Kind? = null
    private var lastAt = 0L
    private val cache = ConcurrentHashMap<Kind, ShortArray>()

    /** Called whenever the settings change. */
    fun configure(enabled: Boolean, effects: Boolean, fanfares: Boolean, volume: Float) {
        master = enabled
        this.effects = effects
        this.fanfares = fanfares
        this.volume = volume.coerceIn(0f, 1f)
    }

    /** A focus session is running: silence. */
    @Volatile var practicing = false

    fun allowed(kind: Kind): Boolean = master && !practicing && volume > 0f && when (kind.category) {
        Category.EFFECT -> effects
        Category.FANFARE -> fanfares
    }

    fun play(kind: Kind) {
        if (!allowed(kind)) return
        val now = System.currentTimeMillis()
        if (kind == lastKind && now - lastAt < 150) return
        lastKind = kind
        lastAt = now
        thread(name = "sfx", isDaemon = true) {
            runCatching { out(cache.getOrPut(kind) { synth(notesFor(kind)) }, if (kind.category == Category.EFFECT) 0.7f else 1f) }
        }
    }

    /** The sound of finishing a main quest, in the style of its life realm. */
    fun playCompletion(style: FinaleStyle) = play(completionKind(style))

    fun completionKind(style: FinaleStyle): Kind = when (style) {
        FinaleStyle.SCHOLAR -> Kind.FINALE_SCHOLAR
        FinaleStyle.VOYAGE -> Kind.FINALE_VOYAGE
        FinaleStyle.HEARTH -> Kind.FINALE_HEARTH
        FinaleStyle.ARTISAN -> Kind.FINALE_ARTISAN
        FinaleStyle.VITALITY -> Kind.FINALE_VITALITY
    }

    /** A rising pentatonic ping for every star that ignites, at [offsetsMs] from now. */
    fun playIgnition(offsetsMs: List<Long>) {
        if (offsetsMs.isEmpty() || !allowed(Kind.XP)) return
        val scale = intArrayOf(0, 2, 4, 7, 9)
        val notes = offsetsMs.take(16).mapIndexed { i, ms ->
            val step = scale[i % scale.size] + 12 * (i / scale.size)
            Note(semis(C5 * 2, step.coerceAtMost(19)), ms / 1000.0, 0.5, Voice.CELESTA, 0.42)
        }
        thread(name = "sfx", isDaemon = true) { runCatching { out(synth(notes), 0.8f) } }
    }

    // ───────────────────────────── scores ─────────────────────────────

    internal enum class Voice { CELESTA, ORGAN, GLASS, BRASS, PAD, HARP, SWELL, TIMPANI }

    internal class Note(val freq: Double, val startSec: Double, val durSec: Double, val voice: Voice, val gain: Double)

    private fun semis(base: Double, n: Int) = base * 2.0.pow(n / 12.0)
    private fun n(s: Int, at: Double, dur: Double, v: Voice, g: Double, base: Double = C5) = Note(semis(base, s), at, dur, v, g)

    internal fun notesFor(kind: Kind): List<Note> = when (kind) {
        // The ascending fifth of XP.
        Kind.XP -> listOf(n(12, 0.0, 0.4, Voice.CELESTA, 0.7), n(19, 0.16, 0.9, Voice.CELESTA, 0.75), n(-5, 0.1, 0.8, Voice.ORGAN, 0.2))
        // One small crystal: a quest is done.
        Kind.QUEST_DONE -> listOf(n(19, 0.0, 0.25, Voice.GLASS, 0.42), n(26, 0.05, 0.2, Voice.GLASS, 0.16))
        // Two crystals settling into a fifth: an extended or hard quest (lower, rounder, longer).
        Kind.QUEST_GREAT -> listOf(n(7, 0.0, 0.5, Voice.GLASS, 0.45), n(14, 0.09, 0.7, Voice.GLASS, 0.4), n(-5, 0.0, 0.7, Voice.ORGAN, 0.12))
        // A glissando across: a habit chain gains a link.
        Kind.CHAIN -> listOf(0, 4, 7, 12).mapIndexed { i, s -> n(s + 12, i * 0.045, 0.3, Voice.HARP, 0.35) } + n(19, 0.2, 0.6, Voice.GLASS, 0.25)
        Kind.CARD -> listOf(n(24, 0.0, 0.25, Voice.GLASS, 0.3), n(31, 0.06, 0.4, Voice.GLASS, 0.25))
        Kind.COMPLETE -> listOf(n(7, 0.0, 0.35, Voice.CELESTA, 0.6), n(12, 0.12, 0.7, Voice.CELESTA, 0.7), n(-12, 0.0, 0.9, Voice.ORGAN, 0.25), n(-5, 0.0, 0.9, Voice.ORGAN, 0.18))
        Kind.MILESTONE -> listOf(n(4, 0.0, 0.3, Voice.CELESTA, 0.6), n(7, 0.11, 0.3, Voice.CELESTA, 0.6), n(16, 0.22, 0.9, Voice.CELESTA, 0.7), n(-8, 0.0, 1.0, Voice.ORGAN, 0.2))
        // A bright organ chord opening under bells: a life area grows a level.
        Kind.BRANCH_UP -> listOf(-12, -5, 0, 4, 7).map { n(it, 0.0, 1.6, Voice.ORGAN, 0.16) } +
            listOf(12, 19, 24).mapIndexed { i, s -> n(s, 0.15 + i * 0.1, 1.0, Voice.GLASS, 0.35) }
        // A full organ chord under a celesta arpeggio.
        Kind.LEVEL_UP -> listOf(0, 4, 7, 12).map { n(it - 12, 0.0, 1.5, Voice.ORGAN, 0.2) } +
            listOf(12, 16, 19, 24).mapIndexed { i, s -> n(s, 0.25 + i * 0.12, 0.9, Voice.CELESTA, 0.55) }
        // A short brass fanfare (fourth, fifth, octave) over strings: a new rank.
        Kind.RANK_UP -> listOf(
            n(-5, 0.0, 0.22, Voice.BRASS, 0.5), n(0, 0.24, 0.22, Voice.BRASS, 0.5), n(7, 0.48, 0.9, Voice.BRASS, 0.55),
            n(-12, 0.48, 1.6, Voice.PAD, 0.25), n(-5, 0.48, 1.6, Voice.PAD, 0.2), n(4, 0.48, 1.6, Voice.PAD, 0.18),
            n(-24, 0.48, 0.6, Voice.TIMPANI, 0.6),
        ) + listOf(19, 24).mapIndexed { i, s -> n(s, 0.7 + i * 0.12, 0.9, Voice.CELESTA, 0.4) }
        // The legendary rank: a longer fanfare, timpani and a cosmic swell.
        Kind.LEGENDARY -> listOf(
            n(-24, 0.0, 2.2, Voice.SWELL, 0.5),
            n(-5, 0.3, 0.2, Voice.BRASS, 0.5), n(-5, 0.52, 0.2, Voice.BRASS, 0.5), n(0, 0.74, 0.4, Voice.BRASS, 0.55),
            n(4, 1.18, 0.3, Voice.BRASS, 0.55), n(7, 1.5, 1.3, Voice.BRASS, 0.6),
            n(-24, 1.5, 0.7, Voice.TIMPANI, 0.7), n(-12, 1.5, 2.0, Voice.PAD, 0.28), n(-5, 1.5, 2.0, Voice.PAD, 0.22), n(4, 1.5, 2.0, Voice.PAD, 0.2),
        ) + listOf(19, 24, 28, 31).mapIndexed { i, s -> n(s, 1.65 + i * 0.1, 1.2, Voice.GLASS, 0.3) }
        // The shimmer of a card changing rarity: a quick pentatonic glissando.
        Kind.RARITY -> listOf(0, 2, 4, 7, 9, 12, 14, 16, 19).mapIndexed { i, s -> n(s, i * 0.07, 0.6, Voice.CELESTA, 0.38, C5 * 2) } +
            listOf(n(7, 0.0, 1.3, Voice.ORGAN, 0.16), n(12, 0.0, 1.3, Voice.ORGAN, 0.14))
        Kind.TROPHY -> listOf(n(-5, 0.0, 1.4, Voice.CELESTA, 0.6), n(4, 0.02, 1.2, Voice.CELESTA, 0.45), n(12, 0.3, 1.0, Voice.CELESTA, 0.5), n(-17, 0.0, 1.4, Voice.ORGAN, 0.2))
        // A new world: a deep swell opening into a sustained, wide chord with bells.
        Kind.WORLD_UNLOCK -> listOf(
            n(-24, 0.0, 2.6, Voice.SWELL, 0.55),
            n(-17, 0.9, 2.4, Voice.PAD, 0.24), n(-10, 0.9, 2.4, Voice.PAD, 0.2), n(-5, 0.9, 2.4, Voice.PAD, 0.18), n(2, 0.9, 2.4, Voice.PAD, 0.16),
        ) + listOf(14, 19, 21, 26, 31).mapIndexed { i, s -> n(s, 1.0 + i * 0.16, 1.4, Voice.GLASS, 0.28) }
        // Scholar: two organ voices in counterpoint closing on a bright major third.
        Kind.FINALE_SCHOLAR -> listOf(
            n(2, 0.0, 0.2, Voice.ORGAN, 0.3), n(5, 0.2, 0.2, Voice.ORGAN, 0.3), n(4, 0.4, 0.2, Voice.ORGAN, 0.3), n(2, 0.6, 0.2, Voice.ORGAN, 0.3), n(1, 0.8, 0.3, Voice.ORGAN, 0.3), n(2, 1.1, 1.4, Voice.ORGAN, 0.3),
            n(-10, 0.0, 0.4, Voice.ORGAN, 0.25), n(-7, 0.4, 0.4, Voice.ORGAN, 0.25), n(-3, 0.8, 0.3, Voice.ORGAN, 0.25), n(-10, 1.1, 1.4, Voice.ORGAN, 0.25),
            n(-6, 1.1, 1.4, Voice.ORGAN, 0.2), n(-22, 1.1, 1.4, Voice.ORGAN, 0.25), n(14, 1.2, 1.2, Voice.CELESTA, 0.4),
        )
        // Voyage: a walking harp figure and a clean, open cadence.
        Kind.FINALE_VOYAGE -> listOf(0, 7, 4, 7, -1, 7, 2, 7).mapIndexed { i, s -> n(s - 12, i * 0.12, 0.3, Voice.HARP, 0.35) } +
            listOf(n(16, 0.0, 0.45, Voice.CELESTA, 0.45), n(14, 0.48, 0.45, Voice.CELESTA, 0.45), n(12, 0.96, 1.2, Voice.CELESTA, 0.5)) +
            listOf(-12, -5, 0, 4).map { n(it, 0.96, 1.3, Voice.PAD, 0.16) }
        // Hearth: a warm string swell on a ninth chord, a horn call above.
        Kind.FINALE_HEARTH -> listOf(-15, -8, -3, 1, 4).map { n(it, 0.0, 2.2, Voice.PAD, 0.2) } +
            listOf(n(-3, 0.3, 0.35, Voice.BRASS, 0.35), n(4, 0.65, 0.3, Voice.BRASS, 0.35), n(9, 0.95, 1.1, Voice.BRASS, 0.4)) +
            listOf(n(16, 1.0, 1.4, Voice.CELESTA, 0.3), n(21, 1.15, 1.4, Voice.CELESTA, 0.25))
        // Artisan: prismatic quartal glass over a soft swell.
        Kind.FINALE_ARTISAN -> listOf(n(-24, 0.0, 1.8, Voice.SWELL, 0.35)) +
            listOf(0, 5, 10, 15, 20, 25).mapIndexed { i, s -> n(s, 0.1 + i * 0.06, 1.3, Voice.GLASS, 0.28) } +
            listOf(-12, -7, -2).map { n(it, 0.4, 1.6, Voice.PAD, 0.16) }
        // Vitality: brass and timpani over strings, a sunrise chord.
        Kind.FINALE_VITALITY -> listOf(
            n(-24, 0.0, 0.8, Voice.TIMPANI, 0.65), n(-12, 0.0, 2.2, Voice.PAD, 0.24), n(-5, 0.0, 2.2, Voice.PAD, 0.2), n(3, 0.0, 2.2, Voice.PAD, 0.18),
            n(-5, 0.2, 0.5, Voice.BRASS, 0.45), n(-2, 0.7, 0.35, Voice.BRASS, 0.45), n(3, 1.05, 1.1, Voice.BRASS, 0.5),
            n(-24, 1.05, 0.8, Voice.TIMPANI, 0.55), n(15, 1.1, 1.2, Voice.GLASS, 0.25),
        )
    }

    // ───────────────────────────── synthesis ─────────────────────────────

    private fun tail(v: Voice): Double = when (v) {
        Voice.ORGAN, Voice.PAD -> 0.4
        Voice.BRASS -> 0.25
        Voice.SWELL -> 0.3
        Voice.TIMPANI -> 1.0
        else -> 1.2
    }

    internal fun synth(notes: List<Note>): ShortArray {
        val end = notes.maxOf { it.startSec + it.durSec + tail(it.voice) }
        val total = ((end + 0.6) * RATE).toInt()
        val buf = FloatArray(total)
        for (n in notes) render(n, buf)
        reverb(buf)
        val out = ShortArray(total)
        for (i in 0 until total) out[i] = (tanh(buf[i] * 0.9) * 0.62 * Short.MAX_VALUE).toInt().toShort()
        return out
    }

    private fun render(n: Note, buf: FloatArray) {
        val start = (n.startSec * RATE).toInt()
        val len = ((n.durSec + tail(n.voice)) * RATE).toInt()
        val w = 2 * PI * n.freq / RATE
        when (n.voice) {
            Voice.HARP -> { pluck(n, start, len, buf); return }
            Voice.SWELL -> { swell(n, start, len, buf); return }
            else -> {}
        }
        for (i in 0 until len) {
            val idx = start + i
            if (idx >= buf.size) break
            val t = i.toDouble() / RATE
            val release = if (t > n.durSec) exp(-(t - n.durSec) * 12) else 1.0
            val v = when (n.voice) {
                Voice.CELESTA -> (1 - exp(-t * 400)) * (
                    1.0 * exp(-t * 2.6) * sin(w * i) + 0.32 * exp(-t * 5.5) * sin(2.0 * w * i) +
                        0.12 * exp(-t * 9.0) * sin(3.01 * w * i) + 0.07 * exp(-t * 26.0) * sin(5.43 * w * i)
                    )
                Voice.ORGAN -> (t / 0.05).coerceAtMost(1.0) * release * (
                    0.55 * sin(w * i) + 0.5 * sin(w * 1.0015 * i) + 0.28 * sin(2 * w * i) + 0.14 * sin(3 * w * i) + 0.1 * sin(4 * w * i)
                    ) * 0.6
                // Struck glass: inharmonic partials of a free plate, long clear decay.
                Voice.GLASS -> (1 - exp(-t * 900)) * (
                    1.0 * exp(-t * 3.2) * sin(w * i) + 0.42 * exp(-t * 6.0) * sin(2.756 * w * i) +
                        0.22 * exp(-t * 11.0) * sin(5.404 * w * i) + 0.1 * exp(-t * 19.0) * sin(8.933 * w * i)
                    )
                // Brass: the higher harmonics open after the lower ones; gentle vibrato later.
                Voice.BRASS -> {
                    val vib = 1 + 0.004 * sin(2 * PI * 5.5 * t) * (t / 0.3).coerceIn(0.0, 1.0)
                    var s = 0.0
                    for (h in 1..8) s += (1.0 / h) * (1 - exp(-t * 60.0 / h)) * sin(w * vib * h * i)
                    (t / 0.03).coerceAtMost(1.0) * release * s * 0.55
                }
                // String pad: three slightly detuned voices, slow bow.
                Voice.PAD -> {
                    var s = 0.0
                    for (d in doubleArrayOf(0.997, 1.0, 1.0031)) for (h in 1..5) s += (0.7 / h) * sin(w * d * h * i)
                    (t / 0.45).coerceAtMost(1.0) * release * s * 0.22
                }
                // Timpani: a low drum whose pitch drops a little after the stroke.
                Voice.TIMPANI -> {
                    val f = 1 + 0.06 * exp(-t * 18)
                    exp(-t * 3.5) * (sin(w * f * i) + 0.5 * sin(1.5 * w * f * i) * exp(-t * 6))
                }
                else -> 0.0
            }
            buf[idx] += (v * n.gain).toFloat()
        }
    }

    /** Karplus–Strong plucked string (harp). */
    private fun pluck(n: Note, start: Int, len: Int, buf: FloatArray) {
        val period = (RATE / n.freq).toInt().coerceAtLeast(2)
        val line = FloatArray(period)
        val rnd = Random(period)
        for (i in line.indices) line[i] = rnd.nextFloat() * 2 - 1
        var p = 0
        for (i in 0 until len) {
            val idx = start + i
            if (idx >= buf.size) break
            val a = line[p]
            val b = line[(p + 1) % period]
            line[p] = (a + b) * 0.4985f
            buf[idx] += (a * n.gain * 0.8).toFloat()
            p = (p + 1) % period
        }
    }

    /** A rising, opening wash of noise: the cosmic "whoosh" of a new world. */
    private fun swell(n: Note, start: Int, len: Int, buf: FloatArray) {
        val rnd = Random(start)
        var lp = 0.0
        var lp2 = 0.0
        for (i in 0 until len) {
            val idx = start + i
            if (idx >= buf.size) break
            val t = i.toDouble() / RATE
            val k = (t / n.durSec).coerceIn(0.0, 1.0)
            val env = sin(PI * k).pow(1.5) // up and gently down
            val cutoff = 0.01 + 0.16 * k * k
            lp += cutoff * (rnd.nextDouble() * 2 - 1 - lp)
            lp2 += cutoff * (lp - lp2)
            val tone = 0.25 * sin(2 * PI * n.freq * (1 + k) * t) // a faint rising tone inside the wash
            buf[idx] += ((lp2 * 3.0 + tone) * env * n.gain).toFloat()
        }
    }

    /** A small Schroeder room: four combs and an all-pass, mixed in gently. */
    internal fun reverb(x: FloatArray, wetGain: Float = 0.3f) {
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
        for (i in x.indices) x[i] = x[i] * 0.85f + wet[i] * wetGain
    }

    private fun out(samples: ShortArray, gain: Float) {
        val track = AudioTrack.Builder()
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
            .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
            .setTransferMode(AudioTrack.MODE_STATIC)
            .setBufferSizeInBytes(samples.size * 2)
            .build()
        track.write(samples, 0, samples.size)
        track.setVolume(volume * gain)
        track.play()
        Thread.sleep((samples.size * 1000L / RATE) + 100)
        track.release()
    }

    /** Peak level of a rendered sound (for tests): never clipping, never silent. */
    internal fun peak(samples: ShortArray): Int = samples.maxOf { abs(it.toInt()) }
}
