package hu.voxbenedicta.repertoire.domain.irz.score

import java.io.ByteArrayOutputStream
import kotlin.math.roundToInt

/** Standard MIDI files (formats 0 and 1) → [Score], bars laid out by the file's time signatures. */
object MidiReader {
    private const val MAX_NOTES = 400_000

    private class In(val b: ByteArray, var p: Int = 0, val end: Int = b.size) {
        fun u8(): Int { if (p >= end) throw ScoreFormatException("The MIDI file ends too early"); return b[p++].toInt() and 0xFF }
        fun u16() = (u8() shl 8) or u8()
        fun u32() = (u16().toLong() shl 16) or u16().toLong()
        fun vlq(): Int {
            var v = 0
            for (i in 0 until 4) { val x = u8(); v = (v shl 7) or (x and 0x7F); if (x and 0x80 == 0) return v }
            return v
        }
        val more get() = p < end
    }

    private class Raw(val start: Long, val end: Long, val midi: Int, val track: Int, val channel: Int)

    fun read(bytes: ByteArray): Score {
        val f = In(bytes)
        if (bytes.size < 14 || String(bytes, 0, 4, Charsets.ISO_8859_1) != "MThd") throw ScoreFormatException("The file is not MIDI")
        f.p = 4
        val headerLen = f.u32().toInt()
        val format = f.u16()
        val tracks = f.u16()
        val division = f.u16()
        if (format > 1) throw ScoreFormatException("This kind of MIDI file (format 2) is not supported")
        if (division and 0x8000 != 0 || division == 0) throw ScoreFormatException("MIDI files with SMPTE timing are not supported")
        f.p = 8 + headerLen
        val scale = PPQ.toDouble() / division
        fun t(x: Long) = Math.round(x * scale)

        val raw = ArrayList<Raw>()
        val tempos = java.util.TreeMap<Long, Double>()
        val meters = java.util.TreeMap<Long, Pair<Int, Int>>()
        val keys = java.util.TreeMap<Long, Int>()
        val names = HashMap<Int, String>()
        val programs = HashMap<Int, Int>()
        var lastTick = 0L
        for (tr in 0 until tracks) {
            if (f.p + 8 > bytes.size) break
            val id = String(bytes, f.p, 4, Charsets.ISO_8859_1)
            f.p += 4
            val len = f.u32()
            val end = (f.p + len).coerceAtMost(bytes.size.toLong()).toInt()
            if (id != "MTrk") { f.p = end; continue }
            val s = In(bytes, f.p, end)
            f.p = end
            var tick = 0L
            var status = 0
            val on = HashMap<Int, ArrayDeque<Long>>()
            while (s.more) {
                tick += s.vlq()
                var x = s.u8()
                if (x < 0x80) { s.p--; x = status } else if (x < 0xF0) status = x
                when {
                    x == 0xFF -> {
                        val type = s.u8()
                        val l = s.vlq()
                        val at = s.p
                        when (type) {
                            0x03 -> if (l > 0 && at + l <= s.end) names.putIfAbsent(tr, String(bytes, at, l, Charsets.UTF_8).trim())
                            0x51 -> if (l == 3) { val us = (s.u8() shl 16) or (s.u8() shl 8) or s.u8(); if (us > 0) tempos[t(tick)] = 60_000_000.0 / us }
                            0x58 -> if (l >= 2) { val n = s.u8(); val d = 1 shl s.u8().coerceAtMost(6); if (n in 1..128) meters[t(tick)] = n to d }
                            0x59 -> if (l >= 1) keys[t(tick)] = s.u8().toByte().toInt().coerceIn(-7, 7)
                        }
                        s.p = at + l
                    }
                    x == 0xF0 || x == 0xF7 -> { val l = s.vlq(); s.p += l }
                    x < 0x80 -> throw ScoreFormatException("The MIDI file is damaged")
                    else -> {
                        val ch = x and 0x0F
                        when (x and 0xF0) {
                            0x90, 0x80 -> {
                                val key = s.u8() and 0x7F
                                val vel = s.u8()
                                val k = ch * 128 + key
                                if (x and 0xF0 == 0x90 && vel > 0) {
                                    on.getOrPut(k) { ArrayDeque() }.addLast(tick)
                                } else on[k]?.removeFirstOrNull()?.let { st ->
                                    if (ch != 9) raw += Raw(t(st), t(tick), key, tr, ch)
                                    if (raw.size > MAX_NOTES) throw ScoreFormatException("The MIDI file is too large")
                                }
                            }
                            0xC0 -> { val p = s.u8(); programs.putIfAbsent(tr * 16 + ch, p and 0x7F) }
                            0xD0 -> s.u8()
                            0xF0 -> Unit
                            else -> { s.u8(); s.u8() }
                        }
                    }
                }
                lastTick = maxOf(lastTick, t(tick))
            }
        }
        if (raw.isEmpty()) throw ScoreFormatException("The MIDI file has no notes")
        lastTick = maxOf(raw.maxOf { it.end }, 1L)

        // Bars from the time signatures.
        val measures = ArrayList<ScoreMeasure>()
        val starts = ArrayList<Long>()
        var at = 0L
        var lastTempo: Double? = null
        while (at < lastTick && measures.size < 5000) {
            val (n, d) = meters.floorEntry(at)?.value ?: (4 to 4)
            var ticks = (n * PPQ * 4L / d).coerceAtLeast(1)
            // A change of metre in the middle of a bar starts a new bar there.
            meters.higherKey(at)?.let { nextChange -> if (nextChange < at + ticks) ticks = nextChange - at }
            val tempo = tempos.floorEntry(at)?.value ?: tempos.higherEntry(at)?.takeIf { measures.isEmpty() && it.key < at + ticks }?.value
            starts += at
            measures += ScoreMeasure(measures.size, "${measures.size + 1}", ticks.toInt(), n, d, keys.floorEntry(at)?.value ?: 0, tempo.takeIf { it != lastTempo })
            lastTempo = tempo ?: lastTempo
            at += ticks
        }
        val partIds = raw.map { it.track * 16 + it.channel }.distinct().sorted()
        val notes = ArrayList<ScoreNote>(raw.size)
        for (r in raw) {
            var i = starts.binarySearch(r.start).let { if (it >= 0) it else -it - 2 }
            if (i < 0) i = 0
            val part = partIds.indexOf(r.track * 16 + r.channel)
            // A note held over the bar line continues as a tied note, as it would be written.
            var from = r.start
            val end = maxOf(r.end, r.start + 1)
            var tied = false
            while (i < measures.size && from < end) {
                val barEnd = starts[i] + measures[i].ticks
                val to = minOf(end, barEnd)
                // Tiny overlaps (legato playing) are not ties.
                if (!tied || to - from >= PPQ / 8) notes += ScoreNote(i, (from - starts[i]).toInt(), (to - from).toInt(), r.midi, part, 1, 1, tied)
                from = to
                i++
                tied = true
            }
        }
        return Score(
            title = names[0].orEmpty(), composer = "",
            parts = partIds.map { PartInfo(names[it / 16].orEmpty(), programs[it]) },
            measures = measures, notes = notes,
        )
    }
}

/** Which voices sound, and how. */
data class PlaybackOptions(
    val from: Int = 0,
    val to: Int = Int.MAX_VALUE,
    /** 0.25–2 × the written tempo. */
    val speed: Double = 1.0,
    /** General MIDI program for every part; null keeps the file's own. */
    val program: Int? = 0,
    val mutedParts: Set<Int> = emptySet(),
    /** Bars of clicks before the music. */
    val countIn: Boolean = false,
    val defaultTempo: Double = Score.DEFAULT_TEMPO,
)

/** A [Score] (or a stretch of it) as a Standard MIDI file, for the system's own synthesiser. */
object MidiWriter {
    private const val DIV = PPQ

    fun write(score: Score, o: PlaybackOptions = PlaybackOptions()): ByteArray {
        val from = o.from.coerceIn(0, (score.size - 1).coerceAtLeast(0))
        val to = o.to.coerceIn(from, (score.size - 1).coerceAtLeast(0))
        val base = score.startTick(from)
        val lead = if (o.countIn) score.measures[from].let { it.beats * PPQ * 4 / it.beatType } else 0
        val conductor = ArrayList<Pair<Int, ByteArray>>()
        var last = -1.0
        for (i in from..to) {
            val tempo = score.tempoAt(i, o.defaultTempo) * o.speed.coerceIn(0.1, 4.0)
            if (tempo != last) {
                val us = (60_000_000.0 / tempo).roundToInt().coerceIn(1, 0xFFFFFF)
                val tick = if (i == from) 0 else lead + score.startTick(i) - base
                conductor += tick to byteArrayOf(0xFF.toByte(), 0x51, 3, (us shr 16).toByte(), (us shr 8).toByte(), us.toByte())
                last = tempo
            }
        }
        if (lead > 0) {
            val beat = PPQ * 4 / score.measures[from].beatType
            for (b in 0 until score.measures[from].beats) {
                conductor += b * beat to byteArrayOf(0x99.toByte(), if (b == 0) 76 else 77, 90)
                conductor += b * beat + beat / 4 to byteArrayOf(0x89.toByte(), if (b == 0) 76 else 77, 0)
            }
        }
        val endTick = lead + score.startTick(to + 1) - base
        val tracks = ArrayList<ByteArray>()
        tracks += track(conductor, endTick)
        // Ties: extend the struck note through its continuations.
        for ((part, all) in score.notes.filter { it.part !in o.mutedParts }.groupBy { it.part }) {
            val ch = part % 15 + if (part % 15 >= 9) 1 else 0
            val events = ArrayList<Pair<Int, ByteArray>>()
            val program = o.program ?: score.parts.getOrNull(part)?.program ?: 0
            events += 0 to byteArrayOf((0xC0 or ch).toByte(), program.coerceIn(0, 127).toByte())
            val open = HashMap<Int, IntArray>() // midi -> [on, off]
            fun flush(midi: Int) {
                open.remove(midi)?.let { (on, off) ->
                    events += on to byteArrayOf((0x90 or ch).toByte(), midi.toByte(), 80)
                    events += maxOf(off - 1, on + 1) to byteArrayOf((0x80 or ch).toByte(), midi.toByte(), 0)
                }
            }
            for (n in all) {
                if (n.measure !in from..to || n.grace) continue
                val on = lead + score.absolute(n) - base
                val off = (on + n.duration).coerceAtMost(endTick)
                val cur = open[n.midi]
                if (cur != null && (n.tied && cur[1] >= on - 2 || cur[0] == on)) {
                    cur[1] = maxOf(cur[1], off)
                } else {
                    // The same key struck again (or by another voice) ends the first sound.
                    if (cur != null) cur[1] = minOf(cur[1], on)
                    flush(n.midi)
                    open[n.midi] = intArrayOf(on, off)
                }
            }
            open.keys.toList().forEach { flush(it) }
            tracks += track(events, endTick)
        }
        val out = ByteArrayOutputStream()
        out.write("MThd".toByteArray(Charsets.ISO_8859_1))
        out.u32(6); out.u16(1); out.u16(tracks.size); out.u16(DIV)
        for (t in tracks) { out.write("MTrk".toByteArray(Charsets.ISO_8859_1)); out.u32(t.size); out.write(t) }
        return out.toByteArray()
    }

    /** Milliseconds of the count-in for these options. */
    fun leadMs(score: Score, o: PlaybackOptions): Long {
        if (!o.countIn || score.size == 0) return 0
        val m = score.measures[o.from.coerceIn(0, score.size - 1)]
        return (m.beats * 4.0 / m.beatType * 60_000.0 / (score.tempoAt(o.from, o.defaultTempo) * o.speed)).toLong()
    }

    private fun track(events: List<Pair<Int, ByteArray>>, end: Int): ByteArray {
        val out = ByteArrayOutputStream()
        var t = 0
        // Note-offs before note-ons at the same moment, program changes first.
        for ((tick, data) in events.sortedWith(compareBy({ it.first }, { rank(it.second) }))) {
            out.vlq((tick - t).coerceAtLeast(0)); t = maxOf(t, tick)
            out.write(data)
        }
        out.vlq((end - t).coerceAtLeast(0) + PPQ / 4)
        out.write(byteArrayOf(0xFF.toByte(), 0x2F, 0))
        return out.toByteArray()
    }

    private fun rank(b: ByteArray): Int = when (b[0].toInt() and 0xF0) { 0xF0 -> 0; 0xC0 -> 1; 0x80 -> 2; else -> 3 }

    private fun ByteArrayOutputStream.u16(v: Int) { write(v shr 8 and 0xFF); write(v and 0xFF) }
    private fun ByteArrayOutputStream.u32(v: Int) { u16(v ushr 16); u16(v and 0xFFFF) }
    private fun ByteArrayOutputStream.vlq(v: Int) {
        var n = v and 0x0FFFFFFF
        val buf = IntArray(4)
        var i = 0
        do { buf[i++] = n and 0x7F; n = n shr 7 } while (n > 0)
        while (--i >= 0) write(if (i > 0) buf[i] or 0x80 else buf[i])
    }
}
