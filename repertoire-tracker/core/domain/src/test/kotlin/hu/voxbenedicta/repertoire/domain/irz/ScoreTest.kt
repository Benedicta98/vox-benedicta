package hu.voxbenedicta.repertoire.domain.irz

import hu.voxbenedicta.repertoire.domain.irz.score.EarKind
import hu.voxbenedicta.repertoire.domain.irz.score.EarSection
import hu.voxbenedicta.repertoire.domain.irz.score.EarSource
import hu.voxbenedicta.repertoire.domain.irz.score.EarTraining
import hu.voxbenedicta.repertoire.domain.irz.score.MidiReader
import hu.voxbenedicta.repertoire.domain.irz.score.MidiWriter
import hu.voxbenedicta.repertoire.domain.irz.score.MotifFinder
import hu.voxbenedicta.repertoire.domain.irz.score.MusicXmlFile
import hu.voxbenedicta.repertoire.domain.irz.score.MusicXmlParser
import hu.voxbenedicta.repertoire.domain.irz.score.PPQ
import hu.voxbenedicta.repertoire.domain.irz.score.PartInfo
import hu.voxbenedicta.repertoire.domain.irz.score.PlaybackOptions
import hu.voxbenedicta.repertoire.domain.irz.score.Score
import hu.voxbenedicta.repertoire.domain.irz.score.ScoreFormatException
import hu.voxbenedicta.repertoire.domain.irz.score.ScoreMeasure
import hu.voxbenedicta.repertoire.domain.irz.score.ScoreNote
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

/** Builds small MusicXML documents for the tests. */
object Xml {
    data class N(val step: String, val octave: Int, val dur: Int, val alter: Int = 0, val voice: Int = 1, val staff: Int = 1, val chord: Boolean = false, val tieStop: Boolean = false, val rest: Boolean = false)

    private val STEPS = listOf("C" to 0, "D" to 0, "E" to 0, "F" to 0, "G" to 0, "A" to 0, "B" to 0)

    /** Diatonic step number (C4 = 28) → note in C major. */
    fun d(i: Int, dur: Int, voice: Int = 1) = N(STEPS[i % 7].first, i / 7, dur, voice = voice)

    fun note(n: N): String = buildString {
        append("<note>")
        if (n.chord) append("<chord/>")
        if (n.rest) append("<rest/>") else append("<pitch><step>${n.step}</step>${if (n.alter != 0) "<alter>${n.alter}</alter>" else ""}<octave>${n.octave}</octave></pitch>")
        append("<duration>${n.dur}</duration>")
        if (n.tieStop) append("<tie type=\"stop\"/>")
        append("<voice>${n.voice}</voice><staff>${n.staff}</staff></note>")
    }

    fun score(measures: List<String>, title: String = "Teszt", header: String = "", doctype: Boolean = false): String =
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n" +
            (if (doctype) "<!DOCTYPE score-partwise PUBLIC \"-//Recordare//DTD MusicXML 4.0 Partwise//EN\" \"http://www.musicxml.org/dtds/partwise.dtd\">\n" else "") +
            "<score-partwise version=\"4.0\"><work><work-title>$title</work-title></work><identification><creator type=\"composer\">J. S. Bach</creator></identification>$header" +
            "<part-list><score-part id=\"P1\"><part-name>Orgel</part-name></score-part></part-list><part id=\"P1\">" +
            measures.mapIndexed { i, m -> "<measure number=\"${i + 1}\">$m</measure>" }.joinToString("") + "</part></score-partwise>"

    const val ATTR = "<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time></attributes>"
}

class ScoreTest {
    private fun bar(vararg n: Xml.N) = n.joinToString("") { Xml.note(it) }

    @Test
    fun readsPitchesVoicesChordsTiesAndHarmony() {
        val xml = Xml.score(
            listOf(
                Xml.ATTR + "<direction><sound tempo=\"96\"/></direction>" +
                    "<harmony><root><root-step>C</root-step></root><kind>major</kind></harmony>" +
                    bar(Xml.N("C", 5, 8), Xml.N("E", 5, 8, chord = true), Xml.N("B", 4, 8, alter = -1)) +
                    "<backup><duration>16</duration></backup>" + bar(Xml.N("C", 3, 16, voice = 2, staff = 2)),
                "<harmony><root><root-step>F</root-step><root-alter>1</root-alter></root><kind text=\"m7♭5\">half-diminished</kind><bass><bass-step>A</bass-step></bass></harmony>" +
                    bar(Xml.N("C", 5, 8, tieStop = true), Xml.N("", 0, 8, rest = true)),
            ),
            doctype = true,
        )
        val s = MusicXmlParser.parseText(xml)
        assertEquals("Teszt", s.title)
        assertEquals("J. S. Bach", s.composer)
        assertEquals(2, s.size)
        assertEquals(4 * PPQ, s.measures[0].ticks)
        assertEquals(96.0, s.tempoAt(1), 0.0)
        val first = s.notesIn(0)
        assertEquals(listOf(72, 76, 48, 70), first.map { it.midi })
        assertEquals(listOf(0, 0, 0, 2 * PPQ), first.map { it.onset })
        assertEquals(2, first.first { it.midi == 48 }.voice)
        assertTrue(s.notesIn(1).single().tied)
        assertEquals(listOf("C", "F♯m7♭5/A"), s.harmonies.map { it.label })
        // The top line leaves out the continuation of a tie.
        assertEquals(listOf(76, 70), s.lines[Score.LineId(0, 1, 1)]!!.map { it.midi })
    }

    @Test
    fun pickupKeepsItsRealLengthAndEmptyBarsKeepTheirMetre() {
        val s = MusicXmlParser.parseText(Xml.score(listOf(Xml.ATTR + bar(Xml.N("G", 4, 4)), "", bar(Xml.N("C", 5, 16)))))
        assertEquals(listOf(PPQ, 4 * PPQ, 4 * PPQ), s.measures.map { it.ticks })
        assertEquals(5 * PPQ, s.startTick(2))
    }

    @Test
    fun readsCompressedFilesAndOtherEncodings() {
        val xml = Xml.score(listOf(Xml.ATTR + bar(Xml.N("C", 4, 16))), title = "Őszi fúga")
        val out = ByteArrayOutputStream()
        ZipOutputStream(out).use { z ->
            z.putNextEntry(ZipEntry("META-INF/container.xml"))
            z.write("<container><rootfiles><rootfile full-path=\"mu/zene.xml\"/></rootfiles></container>".toByteArray())
            z.putNextEntry(ZipEntry("elso.xml")); z.write("<other/>".toByteArray())
            z.putNextEntry(ZipEntry("mu/zene.xml")); z.write(xml.toByteArray())
        }
        assertEquals("Őszi fúga", MusicXmlParser.parse(out.toByteArray()).title)
        val utf16 = byteArrayOf(0xFF.toByte(), 0xFE.toByte()) + xml.replace("UTF-8", "UTF-16").toByteArray(Charsets.UTF_16LE)
        assertEquals("Őszi fúga", MusicXmlParser.parse(utf16).title)
        assertTrue(MusicXmlFile.text(out.toByteArray()).contains("score-partwise"))
    }

    @Test
    fun brokenFilesFailWithAReadableReason() {
        for (bad in listOf("", "<html></html>", "nem xml", "<score-partwise><part", "<score-timewise/>")) {
            assertThrows(bad, ScoreFormatException::class.java) { MusicXmlParser.parseText(bad) }
        }
        assertThrows(ScoreFormatException::class.java) { MidiReader.read(byteArrayOf(1, 2, 3)) }
        assertThrows(ScoreFormatException::class.java) { MidiReader.read("MThd".toByteArray() + ByteArray(20)) }
    }

    @Test
    fun externalEntitiesAreNeverRead() {
        val evil = "<?xml version=\"1.0\"?><!DOCTYPE score-partwise [<!ENTITY x SYSTEM \"file:///etc/hostname\">]>" +
            Xml.score(listOf(Xml.ATTR + bar(Xml.N("C", 4, 16))), title = "&x;").substringAfter("?>")
        val title = runCatching { MusicXmlParser.parseText(evil).title }.getOrDefault("")
        assertEquals("", title)
    }

    private fun line(vararg midi: Int, dur: Int = PPQ, start: Int = 0) =
        midi.mapIndexed { i, n -> ScoreNote(start + i * dur / (4 * PPQ), (i * dur) % (4 * PPQ), dur, n) }

    private fun score(bars: Int, notes: List<ScoreNote>, tempo: Double? = 60.0) = Score(
        "", "", listOf(PartInfo("a"), PartInfo("b")), List(bars) { ScoreMeasure(it, "${it + 1}", 4 * PPQ, 4, 4, 0, if (it == 0) tempo else null) }, notes,
    )

    @Test
    fun midiRoundTripKeepsNotesBarsAndTempo() {
        val s = score(3, line(60, 62, 64, 65, 67, 69, 71, 72) + ScoreNote(1, 0, 4 * PPQ, 48, part = 1) + ScoreNote(2, 0, 2 * PPQ, 48, part = 1, tied = true))
        val back = MidiReader.read(MidiWriter.write(s, PlaybackOptions(program = 19)))
        assertEquals(3, back.size)
        assertEquals(60.0, back.tempoAt(0), 0.01)
        assertEquals(listOf(60, 62, 64, 65), back.notesIn(0).map { it.midi })
        assertEquals(listOf(0, PPQ, 2 * PPQ, 3 * PPQ), back.notesIn(0).map { it.onset })
        // The held bass comes back as a struck note and its continuation.
        assertEquals(listOf(false, true), back.notes.filter { it.midi == 48 }.map { it.tied })
        assertEquals(19, back.parts.first().program)
    }

    @Test
    fun playbackCanBeCutSlowedAndCountedIn() {
        val s = score(4, line(60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79))
        val o = PlaybackOptions(from = 1, to = 1, speed = 0.5, countIn = true)
        assertEquals(8000L, MidiWriter.leadMs(s, o))
        val back = MidiReader.read(MidiWriter.write(s, o))
        assertEquals(30.0, back.tempoAt(0), 0.01)
        assertEquals(listOf(67, 69, 71, 72), back.notesIn(1).map { it.midi })
        assertTrue(back.notesIn(0).isEmpty())
        assertEquals(listOf(0L, 8000L, 16000L), s.timeline(0, 1, 0.5).toList())
    }

    @Test
    fun sameKeyInTwoVoicesNeverLeavesAHangingNote() {
        val s = score(1, listOf(ScoreNote(0, 0, 4 * PPQ, 60, voice = 1), ScoreNote(0, PPQ, PPQ, 60, voice = 2)))
        val bytes = MidiWriter.write(s)
        val back = MidiReader.read(bytes)
        assertEquals(2, back.notes.size)
        assertTrue(back.notes.all { it.onset + it.duration <= 4 * PPQ })
    }

    @Test
    fun findsASequenceButNotAnOstinato() {
        // Bars 1–4: a falling figure, each time a step lower; bars 5–8: the same bar again and again.
        fun fig(root: Int, bar: Int) = listOf(root, root + 4, root + 2, root - 1).mapIndexed { i, m -> ScoreNote(bar, i * PPQ, PPQ, m) }
        val s = score(8, fig(72, 0) + fig(70, 1) + fig(68, 2) + fig(67, 3) + (4..7).flatMap { fig(60, it) })
        val hints = MotifFinder.sequences(s)
        assertEquals(1, hints.size)
        assertEquals(0, hints[0].startBar)
        assertEquals(3, hints[0].endBar)
        assertEquals(listOf(-2, -2, -1), hints[0].steps)
    }

    @Test
    fun findsEveryEntryOfASubjectEvenWhenAnsweredTonally() {
        val subject = intArrayOf(67, 72, 71, 72, 74, 67, 74, 75)
        val notes = subject.mapIndexed { i, m -> ScoreNote(i / 4, (i % 4) * PPQ, PPQ, m) } +
            // A fifth lower in another voice, with one interval changed (tonal answer)
            intArrayOf(60, 67, 66, 67, 69, 62, 69, 70).mapIndexed { i, m -> ScoreNote(3 + i / 4, (i % 4) * PPQ, PPQ, m, voice = 2) } +
            // In half values, elsewhere
            subject.mapIndexed { i, m -> ScoreNote(6, i * PPQ / 2, PPQ / 2, m - 12, voice = 3) } +
            // The right notes in the wrong rhythm
            subject.mapIndexed { i, m -> ScoreNote(8, i * PPQ / 4 + (if (i > 3) PPQ else 0), PPQ / 4, m) }
        val s = score(10, notes)
        val (motif, line) = MotifFinder.extract(s, 0..1)!!
        assertEquals(8, motif.size)
        assertEquals(1, line.voice)
        val hits = MotifFinder.find(motif, s)
        assertEquals(listOf(0, 3, 6), hits.map { it.bar })
        assertEquals(listOf(true, false, true), hits.map { it.exact })
        assertEquals(listOf(0, -7, -12), hits.map { it.transposition })
    }

    @Test
    fun earQuestionsHaveExactlyOneRightAnswer() {
        val rnd = kotlin.random.Random(5)
        val notes = (0 until 16).flatMap { b -> if (b == 9) (0..3).map { ScoreNote(9, it * PPQ, PPQ, 60 + it) } else if (b == 3) (0..3).map { ScoreNote(3, it * PPQ, PPQ, 60 + it) } else (0..3).map { ScoreNote(b, it * PPQ, PPQ, 55 + rnd.nextInt(24)) } }
        val main = EarSource(1, "Eredeti", score(16, notes))
        val plain = EarSource(2, "Váz", score(16, notes.filter { it.onset == 0 }))
        val sections = listOf(EarSection(1, "A", 0..7), EarSection(2, "B", 8..15))
        val kinds = EarTraining.available(main, listOf(main, plain), sections)
        assertEquals(setOf(EarKind.WHICH_BAR, EarKind.WHICH_SECTION, EarKind.WHICH_LEVEL, EarKind.WHICH_INTERVAL), kinds)
        for (seed in 0L..40L) {
            val qs = EarTraining.questions(kinds, main, listOf(main, plain), sections, seed)
            assertEquals(EarTraining.QUESTIONS, qs.size)
            for (q in qs) {
                assertEquals(q.options.size, q.options.map { it.key }.distinct().size)
                assertTrue(q.answer in q.options.indices)
                if (q.kind == EarKind.WHICH_BAR) {
                    assertEquals(q.bars.first, q.options[q.answer].number)
                    val prints = q.options.map { main.score.fingerprint(it.number) }
                    assertEquals("identical bars offered", prints.size, prints.distinct().size)
                }
                // Bars 4 and 10 sound the same, so they cannot tell the sections apart.
                if (q.kind == EarKind.WHICH_SECTION) assertFalse(q.bars.first == 3 || q.bars.first == 9)
                if (q.kind == EarKind.WHICH_INTERVAL) assertEquals(kotlin.math.abs(q.notes[1] - q.notes[0]), q.options[q.answer].number)
            }
        }
    }

    @Test
    fun aKindTheMusicCannotAnswerDoesNotStopTheRound() {
        // Both sections hold the same bars, so "which section?" never has a single right answer.
        val notes = (0 until 16).flatMap { b -> listOf(0, 4, 7, 12).mapIndexed { i, d -> ScoreNote(b, i * PPQ, PPQ, 60 + b % 8 + d * (1 + b % 3)) } }
        val same = notes.filter { it.measure < 8 }.flatMap { listOf(it, it.copy(measure = it.measure + 8)) }
        val main = EarSource(-1, "", score(16, same))
        val sections = listOf(EarSection(1, "A", 0..7), EarSection(2, "B", 8..15))
        val asked = EarTraining.questions(EarKind.entries.toSet(), main, emptyList(), sections, seed = 5)
        assertTrue("only ${asked.size} questions", asked.size >= EarTraining.MIN_FOR_EVIDENCE)
        assertTrue(asked.none { it.kind == EarKind.WHICH_SECTION })
    }

    @Test
    fun chordQuestionsNeedSymbolsAndResultsNeedEnoughAnswers() {
        val xml = Xml.score(
            listOf("C", "G", "A", "F").mapIndexed { i, r ->
                (if (i == 0) Xml.ATTR else "") + "<harmony><root><root-step>$r</root-step></root><kind>major</kind></harmony>" + bar(Xml.N(r, 4, 16))
            },
        )
        val s = EarSource(1, "x", MusicXmlParser.parseText(xml))
        assertTrue(EarKind.WHICH_CHORD in EarTraining.available(s, emptyList(), emptyList()))
        val q = EarTraining.questions(setOf(EarKind.WHICH_CHORD), s, emptyList(), emptyList(), 1)
        assertTrue(q.all { it.options[it.answer].label == s.score.harmonies.first { h -> h.measure == it.bars.first }.label })
        assertEquals(null, EarTraining.stageFor(5, 5))
        assertEquals(Stage.DEEPENED, EarTraining.stageFor(7, 8))
        assertEquals(Stage.RELIABLE, EarTraining.stageFor(6, 8))
        assertEquals(Stage.FORMING, EarTraining.stageFor(4, 8))
        assertEquals(Stage.AWAKENING, EarTraining.stageFor(2, 8))
        assertNotNull(EarTraining.intervalScore(listOf(60, 67)))
    }
}
