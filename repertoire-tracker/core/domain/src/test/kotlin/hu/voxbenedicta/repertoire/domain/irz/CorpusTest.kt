package hu.voxbenedicta.repertoire.domain.irz

import hu.voxbenedicta.repertoire.domain.irz.score.MidiReader
import hu.voxbenedicta.repertoire.domain.irz.score.MidiWriter
import hu.voxbenedicta.repertoire.domain.irz.score.MotifFinder
import hu.voxbenedicta.repertoire.domain.irz.score.MusicXmlFile
import hu.voxbenedicta.repertoire.domain.irz.score.MusicXmlParser
import org.junit.Assert.assertEquals
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.File

/**
 * Reads every score of a folder of real files (RT_SCORE_CORPUS=/path). Skipped without one:
 * the files are not part of the project.
 */
class CorpusTest {
    @Test
    fun readsRealScores() {
        val dir = System.getenv("RT_SCORE_CORPUS")?.let { File(it) }
        assumeTrue(dir != null && dir.isDirectory)
        val problems = ArrayList<String>()
        var notes = 0L
        var slowest = 0L to ""
        val files = dir!!.listFiles()!!.sortedBy { it.name }
        for (f in files) {
            try {
                val bytes = f.readBytes()
                val xml = MusicXmlFile.text(bytes)
                if (!xml.contains("<score-partwise")) { problems += "${f.name}: not partwise"; continue }
                val t0 = System.nanoTime()
                val s = MusicXmlParser.parse(bytes)
                val ms = (System.nanoTime() - t0) / 1_000_000
                if (ms > slowest.first) slowest = ms to f.name
                val written = Regex("<note[ >].*?</note>", RegexOption.DOT_MATCHES_ALL).findAll(xml).count { it.value.contains("<pitch>") && !it.value.contains("<cue") }
                if (written != s.notes.size) problems += "${f.name}: ${s.notes.size} of $written notes"
                val late = s.notes.count { !it.grace && it.onset + it.duration > s.measures[it.measure].ticks + 8 }
                if (s.notes.isEmpty()) continue // percussion only
                if (late > s.notes.size / 100) problems += "${f.name}: $late notes beyond their bar"
                val back = MidiReader.read(MidiWriter.write(s))
                val struck = s.notes.filter { !it.grace }.map { s.absolute(it) to it.midi }.distinct().size
                if (back.notes.isEmpty() || struck == 0) problems += "${f.name}: silent"
                MotifFinder.sequences(s)
                notes += s.notes.size
            } catch (e: Throwable) {
                problems += "${f.name}: ${e.javaClass.simpleName} ${e.message?.take(120)}"
            }
        }
        println("CORPUS files=${files.size} notes=$notes slowest=$slowest problems=${problems.size}")
        problems.forEach { println("CORPUS $it") }
        assertEquals("unreadable: $problems", 0, problems.count { !it.contains("not partwise") })
    }
}
