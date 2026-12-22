package hu.voxbenedicta.repertoire.media

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.PlaybackParams
import android.view.Surface
import hu.voxbenedicta.repertoire.domain.irz.score.MidiWriter
import hu.voxbenedicta.repertoire.domain.irz.score.PlaybackOptions
import hu.voxbenedicta.repertoire.domain.irz.score.Score
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

data class DeckState(
    /** What is loaded: a material id, or a made-up key for a short example. */
    val key: String? = null,
    val playing: Boolean = false,
    val positionMs: Long = 0,
    val durationMs: Long = 0,
    /** Notes only: the measure of the score that sounds now. */
    val measure: Int? = null,
    val loop: LongRange? = null,
    val speed: Float = 1f,
    val failed: Boolean = false,
    /** Counts finished playings, so a screen can react to the end. */
    val finished: Int = 0,
    /** Videos: width / height. */
    val aspect: Float? = null,
)

/**
 * The one player of the app. Notes (MusicXML, MIDI) become a small MIDI file and are played by
 * the system synthesiser; recordings and videos are played as they are. Only one thing sounds
 * at a time. Works entirely on the device.
 */
class Deck(private val context: Context, private val scope: CoroutineScope) {
    private val _state = MutableStateFlow(DeckState())
    val state: StateFlow<DeckState> = _state.asStateFlow()

    private var player: MediaPlayer? = null
    private var ticker: Job? = null
    private var timeline: LongArray? = null
    private var firstMeasure = 0
    private var leadMs = 0L
    private var notesLoop = false
    private var serial = 0
    private val dir = File(context.cacheDir, "deck")
    private val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
    private val attributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build()
    private val focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT).setAudioAttributes(attributes)
        .setOnAudioFocusChangeListener { change -> if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) scope.launch(Dispatchers.Main) { pause() } }
        .build()

    /** Plays bars [options].from..to of a score, once or in a loop. */
    suspend fun playScore(key: String, score: Score, options: PlaybackOptions, loop: Boolean = false) {
        val to = options.to.coerceAtMost(score.size - 1)
        val from = options.from.coerceIn(0, to.coerceAtLeast(0))
        val o = options.copy(from = from, to = to)
        val file = withContext(Dispatchers.IO) {
            dir.mkdirs()
            // The previous file may still be open in the old player: use two in turn.
            File(dir, "notes-${serial++ % 2}.mid").apply { writeBytes(MidiWriter.write(score, o)) }
        }
        withContext(Dispatchers.Main) {
            load(key, file, null)
            timeline = score.timeline(from, to, o.speed, o.defaultTempo)
            firstMeasure = from
            leadMs = MidiWriter.leadMs(score, o)
            notesLoop = loop
            _state.value = _state.value.copy(measure = from, speed = o.speed.toFloat())
            play()
        }
    }

    /** Opens a recording or video without starting it. */
    suspend fun open(key: String, file: File, surface: Surface? = null) = withContext(Dispatchers.Main) {
        if (_state.value.key == key && player != null) { surface?.let { player?.setSurface(it) }; return@withContext }
        load(key, file, surface)
    }

    private fun load(key: String, file: File, surface: Surface?) {
        release()
        val p = MediaPlayer()
        player = p
        val ok = runCatching {
            p.setAudioAttributes(attributes)
            file.inputStream().use { p.setDataSource(it.fd) }
            if (surface != null) p.setSurface(surface)
            p.setOnCompletionListener { ended() }
            p.setOnVideoSizeChangedListener { _, w, h -> if (w > 0 && h > 0) _state.value = _state.value.copy(aspect = w.toFloat() / h) }
            p.setOnErrorListener { _, _, _ -> _state.value = _state.value.copy(playing = false, failed = true); true }
            p.prepare()
        }.isSuccess
        _state.value = DeckState(key = key, durationMs = if (ok) runCatching { p.duration.toLong() }.getOrDefault(0L).coerceAtLeast(0) else 0, failed = !ok, finished = _state.value.finished)
    }

    fun surface(s: Surface?) { runCatching { player?.setSurface(s) } }

    fun play() {
        val p = player ?: return
        if (_state.value.failed) return
        audio?.requestAudioFocus(focus)
        val ok = runCatching {
            _state.value.loop?.let { l -> if (p.currentPosition < l.first - 200 || p.currentPosition >= l.last) p.seekTo(l.first.toInt()) }
            p.start()
        }.isSuccess
        if (timeline == null) applySpeed(p, _state.value.speed)
        _state.value = _state.value.copy(playing = ok, failed = !ok)
        ticker?.cancel()
        ticker = scope.launch(Dispatchers.Main) {
            while (isActive && _state.value.playing) {
                tick()
                delay(40)
            }
        }
    }

    private fun tick() {
        val p = player ?: return
        val pos = runCatching { p.currentPosition.toLong() }.getOrDefault(0L)
        val s = _state.value
        s.loop?.let { if (pos >= it.last) { runCatching { p.seekTo(it.first.toInt()) }; return } }
        _state.value = s.copy(positionMs = pos, measure = measureAt(pos) ?: s.measure)
    }

    private fun measureAt(ms: Long): Int? {
        val t = timeline ?: return null
        val x = ms - leadMs
        if (x < 0) return firstMeasure
        var lo = 0
        var hi = t.size - 2
        while (lo < hi) {
            val mid = (lo + hi + 1) ushr 1
            if (t[mid] <= x) lo = mid else hi = mid - 1
        }
        return firstMeasure + lo.coerceAtLeast(0)
    }

    private fun ended() {
        val s = _state.value
        if (timeline != null && notesLoop || s.loop != null) {
            runCatching { player?.seekTo((s.loop?.first ?: leadMs).toInt()); player?.start() }
            return
        }
        ticker?.cancel()
        _state.value = s.copy(playing = false, positionMs = 0, finished = s.finished + 1)
        audio?.abandonAudioFocusRequest(focus)
    }

    fun pause() {
        ticker?.cancel()
        runCatching { if (player?.isPlaying == true) player?.pause() }
        if (_state.value.playing) _state.value = _state.value.copy(playing = false)
        audio?.abandonAudioFocusRequest(focus)
    }

    fun seekTo(ms: Long) {
        val to = ms.coerceIn(0, _state.value.durationMs.coerceAtLeast(0))
        runCatching { player?.seekTo(to.toInt()) }
        _state.value = _state.value.copy(positionMs = to)
    }

    fun setLoop(range: LongRange?) { _state.value = _state.value.copy(loop = range?.takeIf { it.last - it.first >= 300 }) }

    /** Recordings only: a score is played again at its new tempo instead. */
    fun setSpeed(speed: Float) {
        _state.value = _state.value.copy(speed = speed)
        if (timeline == null && _state.value.playing) player?.let { applySpeed(it, speed) }
    }

    /** The player keeps its own tempo through a pause, so going back to full tempo has to be said too. */
    private fun applySpeed(p: MediaPlayer, speed: Float) {
        val now = runCatching { p.playbackParams.speed }.getOrDefault(1f)
        if (now != speed) runCatching { p.playbackParams = PlaybackParams().setPitch(1f).setSpeed(speed) }
    }

    /** Stops and lets go of the file. */
    fun stop() {
        release()
        _state.value = DeckState(finished = _state.value.finished)
    }

    private fun release() {
        ticker?.cancel()
        timeline = null
        notesLoop = false
        leadMs = 0
        runCatching { player?.release() }
        player = null
        audio?.abandonAudioFocusRequest(focus)
    }
}
