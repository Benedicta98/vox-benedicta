package hu.voxbenedicta.repertoire.domain.irz.score

import org.xml.sax.Attributes
import org.xml.sax.InputSource
import org.xml.sax.helpers.DefaultHandler
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.StringReader
import java.nio.charset.Charset
import java.util.zip.ZipInputStream
import javax.xml.parsers.SAXParserFactory
import kotlin.math.roundToInt
import kotlin.math.roundToLong

/** Reads the uncompressed XML out of a MusicXML or MXL file. */
object MusicXmlFile {
    private const val MAX_XML = 64 * 1024 * 1024

    fun isZip(bytes: ByteArray): Boolean = bytes.size > 4 && bytes[0] == 'P'.code.toByte() && bytes[1] == 'K'.code.toByte() && bytes[2].toInt() == 3

    /** The score document as text, whichever of the two formats the file is in. */
    fun text(bytes: ByteArray): String = decode(if (isZip(bytes)) unpack(bytes) else bytes)

    private fun unpack(bytes: ByteArray): ByteArray {
        val entries = LinkedHashMap<String, ByteArray>()
        var total = 0L
        ZipInputStream(ByteArrayInputStream(bytes)).use { zip ->
            while (true) {
                val e = zip.nextEntry ?: break
                val name = e.name.replace('\\', '/')
                if (e.isDirectory || !name.lowercase().let { it.endsWith(".xml") || it.endsWith(".musicxml") }) continue
                val data = zip.readLimited(MAX_XML - total)
                total += data.size
                entries[name] = data
            }
        }
        val container = entries["META-INF/container.xml"]?.let { decode(it) }
        val root = container?.let { Regex("full-path\\s*=\\s*[\"']([^\"']+)[\"']").find(it)?.groupValues?.get(1) }
        return root?.let { entries[it] }
            ?: entries.entries.firstOrNull { !it.key.startsWith("META-INF/") }?.value
            ?: throw ScoreFormatException("No score in the MXL archive")
    }

    /** Text in the encoding the file declares (BOM, XML declaration, or UTF-8). */
    fun decode(bytes: ByteArray): String {
        fun at(i: Int) = bytes.getOrNull(i)?.toInt()?.and(0xFF) ?: -1
        val (charset, skip) = when {
            at(0) == 0xEF && at(1) == 0xBB && at(2) == 0xBF -> Charsets.UTF_8 to 3
            at(0) == 0xFE && at(1) == 0xFF -> Charsets.UTF_16BE to 2
            at(0) == 0xFF && at(1) == 0xFE -> Charsets.UTF_16LE to 2
            at(0) == 0 && at(1) == '<'.code -> Charsets.UTF_16BE to 0
            at(0) == '<'.code && at(1) == 0 -> Charsets.UTF_16LE to 0
            else -> {
                val head = String(bytes, 0, minOf(bytes.size, 200), Charsets.ISO_8859_1)
                val name = Regex("encoding\\s*=\\s*[\"']([A-Za-z0-9._-]+)[\"']").find(head)?.groupValues?.get(1)
                (runCatching { name?.let { Charset.forName(it) } }.getOrNull()?.takeIf { !it.name().startsWith("UTF-16") } ?: Charsets.UTF_8) to 0
            }
        }
        return String(bytes, skip, bytes.size - skip, charset)
    }
}

/** Copies at most [limit] bytes; more than that is refused (a damaged or hostile archive). */
fun java.io.InputStream.readLimited(limit: Long): ByteArray {
    val out = ByteArrayOutputStream()
    val buf = ByteArray(16 * 1024)
    var n = 0L
    while (true) {
        val r = read(buf)
        if (r < 0) break
        n += r
        if (n > limit) throw ScoreFormatException("The file is too large")
        out.write(buf, 0, r)
    }
    return out.toByteArray()
}

/**
 * MusicXML (score-partwise) → [Score]. Reads pitches, rhythm, voices, ties, metre, key, tempo
 * and chord symbols. Bars stay in written order: repeats are not unfolded, so a bar number
 * always means the same place.
 */
object MusicXmlParser {
    private const val MAX_NOTES = 400_000

    fun parse(bytes: ByteArray): Score = parseText(MusicXmlFile.text(bytes))

    fun parseText(xml: String): Score {
        val h = Handler()
        try {
            val f = SAXParserFactory.newInstance().apply { isNamespaceAware = false; isValidating = false }
            f.newSAXParser().parse(InputSource(StringReader(xml.substringFrom('<'))), h)
        } catch (e: ScoreFormatException) {
            throw e
        } catch (e: Exception) {
            throw ScoreFormatException(e.message ?: "Not a readable MusicXML file", e)
        }
        return h.result()
    }

    private fun String.substringFrom(c: Char): String = indexOf(c).let { if (it > 0) substring(it) else this }

    private class PendingMeasure(var number: String) {
        var ticks = 0
        var beats = 0
        var beatType = 0
        var fifths: Int? = null
        var tempo: Double? = null
    }

    private class Handler : DefaultHandler() {
        private val text = StringBuilder()
        private var root: String? = null
        private val partNames = LinkedHashMap<String, String>()
        private val partPrograms = HashMap<String, Int>()
        private var partId = ""
        private var part = -1
        private val measures = ArrayList<PendingMeasure>()
        private val notes = ArrayList<ScoreNote>()
        private val harmonies = ArrayList<ScoreHarmony>()
        private val partOrder = ArrayList<String>()
        private var title = ""
        private var movement = ""
        private var composer = ""
        private var creatorType = ""

        // position in the current measure
        private var m = -1
        private var divisions = 1.0
        private var cursor = 0.0
        private var lastOnset = 0.0
        private var furthest = 0.0
        private var transpose = 0

        // current note
        private var inNote = false
        private var chord = false
        private var grace = false
        private var rest = false
        private var cue = false
        private var step = ' '
        private var alter = 0.0
        private var octave = 4
        private var duration = 0.0
        private var voice = 1
        private var staff = 1
        private var tieStop = false
        private var printed = true

        // backup / forward
        private var inBackup = false
        private var inForward = false

        // harmony
        private var inHarmony = false
        private var hRoot = ""
        private var hAlter = 0
        private var hKind = ""
        private var hKindText: String? = null
        private var hBass = ""
        private var hBassAlter = 0
        private var hOffset = 0.0
        private var hNumeral = ""

        private var time: Pair<Int, Int> = 4 to 4
        private var beatsText = ""
        private var beatTypeText = ""

        override fun resolveEntity(publicId: String?, systemId: String?): InputSource = InputSource(StringReader(""))

        override fun startElement(uri: String?, localName: String?, qName: String, a: Attributes) {
            text.setLength(0)
            if (root == null) {
                root = qName
                if (qName == "score-timewise") throw ScoreFormatException("Timewise MusicXML is not supported; export it as partwise")
                if (qName != "score-partwise") throw ScoreFormatException("The file is not MusicXML")
            }
            when (qName) {
                "score-part" -> partId = a.getValue("id").orEmpty()
                "part" -> if (root == "score-partwise") {
                    part++
                    partOrder += a.getValue("id").orEmpty()
                    m = -1
                    divisions = 1.0
                    transpose = 0
                    time = 4 to 4
                }
                "measure" -> {
                    m++
                    if (m >= measures.size) measures += PendingMeasure(a.getValue("number") ?: "${m + 1}")
                    cursor = 0.0; lastOnset = 0.0; furthest = 0.0
                }
                "creator" -> creatorType = a.getValue("type").orEmpty()
                "note" -> {
                    inNote = true
                    chord = false; grace = false; rest = false; cue = false; tieStop = false
                    step = ' '; alter = 0.0; octave = 4; duration = 0.0; voice = 1; staff = 1
                    printed = true
                }
                "chord" -> chord = true
                "grace" -> grace = true
                "cue" -> cue = true
                "rest" -> rest = true
                "tie" -> if (a.getValue("type") == "stop") tieStop = true
                "backup" -> { inBackup = true; duration = 0.0 }
                "forward" -> { inForward = true; duration = 0.0 }
                "harmony" -> {
                    inHarmony = true
                    hRoot = ""; hAlter = 0; hKind = ""; hKindText = null; hBass = ""; hBassAlter = 0; hOffset = 0.0; hNumeral = ""
                }
                "kind" -> hKindText = a.getValue("text")
                "sound" -> a.getValue("tempo")?.toDoubleOrNull()?.takeIf { it in 5.0..1000.0 }?.let { t ->
                    measures.getOrNull(m)?.let { if (it.tempo == null) it.tempo = t }
                }
                "time" -> { beatsText = ""; beatTypeText = "" }
            }
        }

        override fun characters(ch: CharArray, start: Int, length: Int) { text.append(ch, start, length) }

        override fun endElement(uri: String?, localName: String?, qName: String) {
            val t = text.toString().trim()
            text.setLength(0)
            when (qName) {
                "work-title" -> title = t
                "movement-title" -> movement = t
                "creator" -> if (composer.isEmpty() && (creatorType == "composer" || creatorType.isEmpty())) composer = t
                "part-name" -> partNames[partId] = t
                "midi-program" -> t.toIntOrNull()?.let { partPrograms[partId] = (it - 1).coerceIn(0, 127) }
                "divisions" -> t.toDoubleOrNull()?.takeIf { it > 0 }?.let { divisions = it }
                "fifths" -> t.toIntOrNull()?.let { f -> if (part == 0) measures.getOrNull(m)?.fifths = f.coerceIn(-9, 9) }
                "beats" -> beatsText = if (beatsText.isEmpty()) t else "$beatsText+$t"
                "beat-type" -> if (beatTypeText.isEmpty()) beatTypeText = t
                "time" -> {
                    val b = beatsText.split('+').sumOf { it.trim().toIntOrNull() ?: 0 }
                    val bt = beatTypeText.toIntOrNull() ?: 0
                    if (b in 1..128 && bt in 1..64) {
                        time = b to bt
                        measures.getOrNull(m)?.let { it.beats = b; it.beatType = bt }
                    }
                }
                "chromatic" -> if (!inNote) t.toDoubleOrNull()?.let { transpose = it.roundToInt() }
                "step" -> if (inNote) step = t.firstOrNull()?.uppercaseChar() ?: ' '
                "alter" -> if (inNote) alter = t.toDoubleOrNull() ?: 0.0
                "octave" -> if (inNote) octave = t.toIntOrNull() ?: 4
                "duration" -> duration = t.toDoubleOrNull()?.takeIf { it >= 0 } ?: 0.0
                "voice" -> voice = t.toIntOrNull() ?: 1
                "staff" -> staff = t.toIntOrNull() ?: 1
                "note" -> endNote()
                "backup" -> { inBackup = false; cursor = (cursor - duration / divisions).coerceAtLeast(0.0) }
                "forward" -> { inForward = false; advance(duration / divisions) }
                "root-step" -> hRoot = t
                "root-alter" -> hAlter = t.toDoubleOrNull()?.roundToInt() ?: 0
                "numeral-root", "function" -> hNumeral = t
                "kind" -> hKind = t
                "bass-step" -> hBass = t
                "bass-alter" -> hBassAlter = t.toDoubleOrNull()?.roundToInt() ?: 0
                "offset" -> if (inHarmony) hOffset = t.toDoubleOrNull() ?: 0.0
                "harmony" -> {
                    inHarmony = false
                    val label = harmonyLabel()
                    if (label.isNotEmpty() && m >= 0) harmonies += ScoreHarmony(m, ticks((cursor + hOffset / divisions).coerceAtLeast(0.0)), label)
                }
                "measure" -> measures.getOrNull(m)?.let { pm ->
                    if (pm.beats == 0) { pm.beats = time.first; pm.beatType = time.second }
                    pm.ticks = maxOf(pm.ticks, ticks(furthest))
                }
            }
        }

        private fun ticks(quarters: Double): Int = (quarters * PPQ).roundToLong().coerceIn(0, 64L * PPQ).toInt()

        private fun advance(q: Double) { cursor += q; furthest = maxOf(furthest, cursor) }

        private fun endNote() {
            inNote = false
            val q = duration / divisions
            val onset = if (chord) lastOnset else cursor
            if (!rest && !cue && m >= 0) {
                val semis = when (step) { 'C' -> 0; 'D' -> 2; 'E' -> 4; 'F' -> 5; 'G' -> 7; 'A' -> 9; 'B' -> 11; else -> -1 }
                if (semis >= 0) {
                    val midi = (octave + 1) * 12 + semis + alter.roundToInt() + transpose
                    if (midi in 0..127) notes += ScoreNote(m, ticks(onset), if (grace) 0 else ticks(q), midi, part.coerceAtLeast(0), staff, voice, tieStop, grace)
                    if (notes.size > MAX_NOTES) throw ScoreFormatException("The score is too large")
                }
            }
            if (!grace && !chord) {
                lastOnset = cursor
                advance(q)
            }
        }

        private fun accidental(a: Int) = when {
            a > 0 -> "♯".repeat(a.coerceAtMost(2))
            a < 0 -> "♭".repeat((-a).coerceAtMost(2))
            else -> ""
        }

        private fun harmonyLabel(): String {
            if (hRoot.isEmpty()) return hKindText?.takeIf { it.isNotBlank() } ?: hNumeral
            if (hKind == "none") return "N.C."
            val kind = hKindText ?: KINDS[hKind] ?: ""
            val bass = if (hBass.isEmpty()) "" else "/$hBass${accidental(hBassAlter)}"
            return hRoot + accidental(hAlter) + kind + bass
        }

        fun result(): Score {
            if (root == null) throw ScoreFormatException("The file is empty")
            if (measures.isEmpty()) throw ScoreFormatException("The score has no bars")
            var fifths = 0
            val out = measures.mapIndexed { i, p ->
                p.fifths?.let { fifths = it }
                val nominal = p.beats * PPQ * 4 / p.beatType.coerceAtLeast(1)
                // An empty measure lasts as long as its metre says; a pickup as long as its notes.
                ScoreMeasure(i, p.number, if (p.ticks == 0) nominal else p.ticks, p.beats, p.beatType, fifths, p.tempo)
            }
            return Score(
                title = movement.ifEmpty { title }, composer = composer,
                parts = partOrder.map { PartInfo(partNames[it].orEmpty(), partPrograms[it]) },
                measures = out, notes = notes, harmonies = harmonies.sortedWith(compareBy({ it.measure }, { it.onset })),
            )
        }
    }

    private val KINDS = mapOf(
        "major" to "", "minor" to "m", "augmented" to "+", "diminished" to "°", "dominant" to "7", "major-seventh" to "maj7",
        "minor-seventh" to "m7", "diminished-seventh" to "°7", "augmented-seventh" to "+7", "half-diminished" to "ø7",
        "major-minor" to "m(maj7)", "major-sixth" to "6", "minor-sixth" to "m6", "dominant-ninth" to "9", "major-ninth" to "maj9",
        "minor-ninth" to "m9", "suspended-second" to "sus2", "suspended-fourth" to "sus4", "power" to "5",
    )
}
