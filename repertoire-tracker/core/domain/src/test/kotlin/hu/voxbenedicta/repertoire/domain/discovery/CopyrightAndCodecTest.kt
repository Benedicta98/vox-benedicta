package hu.voxbenedicta.repertoire.domain.discovery

import hu.voxbenedicta.repertoire.domain.engage.Era
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CopyrightAndCodecTest {
    private fun work(died: Int?, published: Int? = null, year: String? = null, instr: Instrumentation = Instrumentation.ORGAN, born: Int? = null) = CatalogWork(
        key = "W (X, Y)", title = "W", composer = "X, Y", born = born, died = died, year = year, firstPublished = published,
        instrumentation = instr, difficulty = Difficulty(6f, DifficultySource.CURATED_ESTIMATE),
    )

    @Test
    fun euEdgeYears() {
        assertEquals(CopyrightStatus.PUBLIC_DOMAIN, CopyrightRules.evaluate(work(1955), 2026).eu)
        assertEquals(CopyrightStatus.PROBABLY_PROTECTED, CopyrightRules.evaluate(work(1956), 2026).eu)
        assertEquals(CopyrightStatus.PUBLIC_DOMAIN, CopyrightRules.evaluate(work(1956), 2027).eu)
    }

    @Test
    fun canadaIsNotRetroactive() {
        assertEquals(CopyrightStatus.PUBLIC_DOMAIN, CopyrightRules.evaluate(work(1971), 2026).canada)
        assertEquals(CopyrightStatus.PROBABLY_PROTECTED, CopyrightRules.evaluate(work(1972), 2026).canada)
        assertEquals(CopyrightStatus.PUBLIC_DOMAIN, CopyrightRules.evaluate(work(1972), 2043).canada)
    }

    @Test
    fun usDependsOnPublication() {
        assertEquals(CopyrightStatus.PUBLIC_DOMAIN, CopyrightRules.evaluate(work(1960, published = 1930), 2026).us)
        assertEquals(CopyrightStatus.UNKNOWN, CopyrightRules.evaluate(work(1960, published = 1931), 2026).us)
        assertEquals(CopyrightStatus.PUBLIC_DOMAIN, CopyrightRules.evaluate(work(1750, year = "1708 ?"), 2026).us)
        assertEquals(CopyrightStatus.PROBABLY_PROTECTED, CopyrightRules.evaluate(work(2000, published = 1990), 2026).us)
    }

    @Test
    fun caveatsAreAlwaysThere() {
        val bach = CopyrightRules.evaluate(work(1750, published = 1831), 2026)
        assertEquals(CopyrightCaveat.EDITIONS_MAY_DIFFER, bach.caveats.first())
        assertFalse(CopyrightCaveat.ARRANGEMENT_HAS_OWN_RIGHTS in bach.caveats)
        val transcription = CopyrightRules.evaluate(work(1750, instr = Instrumentation.ORCHESTRA), 2026)
        assertTrue(CopyrightCaveat.ARRANGEMENT_HAS_OWN_RIGHTS in transcription.caveats)
        val unknown = CopyrightRules.evaluate(work(null), 2026)
        assertEquals(CopyrightStatus.UNKNOWN, unknown.eu)
        assertTrue(CopyrightCaveat.DATES_UNKNOWN in unknown.caveats)
        val posthumous = CopyrightRules.evaluate(work(1900, published = 2010), 2026)
        assertTrue(CopyrightCaveat.POSTHUMOUS_PUBLICATION_RIGHT in posthumous.caveats)
        // A composer born in 1700 is long gone even without a recorded death year.
        assertEquals(CopyrightStatus.PUBLIC_DOMAIN, CopyrightRules.evaluate(work(null, born = 1700), 2026).eu)
    }

    private val sample = """
        {"version": 1, "generated": "2026-11-27", "attribution": "IMSLP test",
         "works": [
          {"key": "Prélude, choral et fugue (Franck, César)", "title": "Prélude, choral et fugue", "composer": "Franck, César",
           "born": 1822, "died": "1890", "nationality": "Belgian", "era": "ROMANTIC", "year": 1884, "opus": "FWV 21",
           "instrumentation": "PIANO", "instrumentationText": "piano", "genres": ["PRELUDE_FUGUE", "NOT_A_GENRE"],
           "difficulty": {"level": 9.5, "source": "CURATED_ESTIMATE"}, "durationMinutes": 18, "barsEstimate": 380,
           "popularity": "KNOWN", "transcription": {"feasibility": "MEDIUM", "reasons": ["KEYBOARD_ORIGINAL", "BOGUS"], "approaches": ["BASS_TO_PEDAL"], "existingOrganArrangement": false},
           "tags": ["chorales"]},
          {"key": "Sonata (Mystery, Composer)", "instrumentation": "THEREMIN", "era": "SPACE AGE", "popularity": "VIRAL"},
          {"key": "Sonata (Mystery, Composer)", "title": "duplicate"},
          {"title": "No key at all", "composer": "Anon"},
          {"key": "Toccata (Widor, Charles-Marie)", "title": "Toccata", "composer": "Widor, Charles-Marie", "instrumentation": "ORGAN",
           "genres": ["TOCCATA"], "difficulty": {"level": 11, "source": "IMSLP_COMMUNITY", "votes": 7}, "popularity": "STAPLE", "transcription": null}
         ]}
    """.trimIndent()

    @Test
    fun catalogDecodingIsTolerant() {
        val file = CatalogCodec.decode(sample)
        assertEquals("IMSLP test", file.attribution)
        assertEquals(3, file.works.size)
        assertEquals(2, file.skipped)
        val franck = file.works[0]
        assertEquals(1890, franck.died)
        assertEquals("1884", franck.year)
        assertEquals(setOf(Genre.PRELUDE_FUGUE, Genre.OTHER), franck.genres)
        assertEquals(listOf(TranscriptionReason.KEYBOARD_ORIGINAL), franck.transcription!!.reasons)
        assertTrue(franck.transcription!!.estimated)
        val mystery = file.works[1]
        assertEquals("Sonata", mystery.title)
        assertEquals("Mystery, Composer", mystery.composer)
        assertEquals(Instrumentation.OTHER, mystery.instrumentation)
        assertNull(mystery.era)
        assertEquals(Popularity.KNOWN, mystery.popularity)
        assertEquals(DifficultySource.AUTO_ESTIMATE, mystery.difficulty.source)
        assertTrue(mystery.transcription != null)
        val widor = file.works[2]
        assertNull(widor.transcription)
        assertFalse(widor.difficulty.isEstimate)
        assertEquals(7, widor.difficulty.votes)
        assertEquals(Era.ROMANTIC, franck.era)
    }

    @Test
    fun catalogRoundTrip() {
        val file = CatalogCodec.decode(sample)
        val again = CatalogCodec.decode(CatalogCodec.encode(file))
        assertEquals(file.works, again.works)
        assertEquals(file.attribution, again.attribution)
    }

    @Test
    fun emptyOrBareArrayCatalogs() {
        assertTrue(CatalogCodec.decode("{}").works.isEmpty())
        assertEquals(1, CatalogCodec.decode("""[{"key": "A (B, C)"}]""").works.size)
        assertEquals(CatalogCodec.DEFAULT_ATTRIBUTION, CatalogCodec.decode("{}").attribution)
    }
}
