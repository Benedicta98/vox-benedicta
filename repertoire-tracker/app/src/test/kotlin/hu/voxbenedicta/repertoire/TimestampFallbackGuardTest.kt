package hu.voxbenedicta.repertoire

import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * 5.0.1: `piece.lastPracticedAt ?: 0` is a Long or an Int depending on the piece, so ordering
 * by it threw ClassCastException (Long.compareTo(Integer)) as soon as a never-practised piece
 * met a practised one. The compiler cannot see it; this guard keeps every nullable timestamp
 * (named `…At`) from falling back to an Int literal anywhere in the app's sources.
 */
class TimestampFallbackGuardTest {
    private val pattern = Regex("""[a-z]At\s*\?:\s*-?\d+(?![\dLxX.fF_])""")

    @Test
    fun noNullableTimestampFallsBackToAnInt() {
        val roots = listOf(File("src/main"), File("../core/domain/src/main"), File("../core/data/src/main"))
        val sources = roots.flatMap { r -> r.walkTopDown().filter { it.isFile && it.extension == "kt" }.toList() }
        assertTrue("the sources were found", sources.size > 50)
        val hits = sources.flatMap { f ->
            f.readLines().mapIndexedNotNull { i, line -> if (pattern.containsMatchIn(line)) "${f.path}:${i + 1}: ${line.trim()}" else null }
        }
        assertTrue("use a Long fallback (0L):\n" + hits.joinToString("\n"), hits.isEmpty())
    }
}
