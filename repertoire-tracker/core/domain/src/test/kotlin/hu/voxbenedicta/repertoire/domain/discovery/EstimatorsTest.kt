package hu.voxbenedicta.repertoire.domain.discovery

import hu.voxbenedicta.repertoire.domain.engage.Era
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class EstimatorsTest {

    @Test
    fun instrumentationFromImslpText() {
        val c = InstrumentationClassifier
        assertEquals(Instrumentation.ORGAN, c.classify("organ"))
        assertEquals(Instrumentation.ORGAN_WITH_ENSEMBLE, c.classify("voice, organ"))
        assertEquals(Instrumentation.ORGAN_WITH_ENSEMBLE, c.classify("organ, orchestra"))
        assertEquals(Instrumentation.PIANO, c.classify("piano"))
        assertEquals(Instrumentation.PEDAL_PIANO, c.classify("pedal piano"))
        assertEquals(Instrumentation.MECHANICAL_ORGAN, c.classify("flute clock"))
        assertEquals(Instrumentation.HARPSICHORD, c.classify("harpsichord"))
        assertEquals(Instrumentation.CHOIR, c.classify("mixed chorus"))
        assertEquals(Instrumentation.VOICE_AND_KEYBOARD, c.classify("voice, piano"))
        assertEquals(Instrumentation.BRASS, c.classify("2 trumpets, 2 trombones"))
        assertEquals(Instrumentation.STRINGS, c.classify("string quartet"))
        assertEquals(Instrumentation.CHAMBER, c.classify("flute, violin, cello"))
        assertEquals(Instrumentation.ORCHESTRA, c.classify("orchestra"))
        // Arrangement categories never decide the original instrumentation.
        assertEquals(Instrumentation.PIANO, c.classify("", listOf("For organ (arr)", "For piano")))
        assertEquals(Instrumentation.ORGAN, c.classify("", listOf("For organ", "For piano (arr)")))
    }

    @Test
    fun genresFromMultilingualTitles() {
        assertEquals(setOf(Genre.PRELUDE_FUGUE), GenreGuesser.guess("Präludium und Fuge e-Moll"))
        assertEquals(setOf(Genre.CHORALE_PRELUDE), GenreGuesser.guess("Choralvorspiel 'Wachet auf'"))
        assertTrue(Genre.TRIO_SONATA in GenreGuesser.guess("Trio Sonata No.1 in E-flat") && Genre.SONATA !in GenreGuesser.guess("Trio Sonata No.1"))
        assertEquals(setOf(Genre.PASSACAGLIA), GenreGuesser.guess("Passacaglia in C minor"))
        assertTrue(Genre.TOCCATA in GenreGuesser.guess("Toccata, Adagio und Fuge"))
        assertTrue(Genre.NOEL in GenreGuesser.guess("Noël sur les flûtes"))
        assertTrue(Genre.CONCERT_PIECE in GenreGuesser.guess("Variations de Concert"))
    }

    @Test
    fun composerKeysMatchImslpAndFreeText() {
        assertEquals("bach", DiscoveryText.composerKey("Bach, Johann Sebastian"))
        assertEquals("bach", DiscoveryText.composerKey("J. S. Bach"))
        assertEquals("grigny", DiscoveryText.composerKey("Nicolas de Grigny"))
        assertEquals("grigny", DiscoveryText.composerKey("Grigny, Nicolas de"))
        assertEquals("saint-saens", DiscoveryText.composerKey("Camille Saint-Saëns"))
        assertEquals("beethoven", DiscoveryText.composerKey("Ludwig van Beethoven"))
        assertEquals("mendelssohn", DiscoveryText.composerKeyMatching("Felix Mendelssohn Bartholdy", setOf("mendelssohn", "bach")))
        assertEquals("liszt", DiscoveryText.composerKeyMatching("Liszt Ferenc", setOf("liszt")))
        assertEquals("prelude", DiscoveryText.fold("Prélude").take(7))
    }

    @Test
    fun difficultyEstimatesAreOrderedAndMarked() {
        val trio = DifficultyEstimator.estimate("Trio Sonata No.6", setOf(Genre.TRIO_SONATA), Era.BAROQUE, Instrumentation.ORGAN)
        val chorale = DifficultyEstimator.estimate("Chorale prelude 'Nun komm' manualiter", setOf(Genre.CHORALE_PRELUDE), Era.BAROQUE, Instrumentation.ORGAN)
        val modern = DifficultyEstimator.estimate("Toccata", setOf(Genre.TOCCATA), Era.MODERN, Instrumentation.ORGAN)
        assertTrue(trio.level > chorale.level + 4)
        assertTrue(modern.level > trio.level - 1)
        listOf(trio, chorale, modern).forEach {
            assertEquals(DifficultySource.AUTO_ESTIMATE, it.source)
            assertTrue(it.isEstimate)
            assertTrue(it.spread > 0f)
            assertTrue(it.level in 1f..15f)
            assertTrue(it.range.start <= it.level && it.range.endInclusive >= it.level)
        }
        assertEquals(4, trio.stars)
        assertEquals(1, chorale.stars)
    }

    @Test
    fun transcriptionFeasibilityFollowsTheTexture() {
        assertNull(TranscriptionEstimator.assess(Instrumentation.ORGAN, emptySet(), Era.BAROQUE))
        assertNull(TranscriptionEstimator.assess(Instrumentation.PEDAL_PIANO, emptySet(), Era.ROMANTIC))
        val choir = TranscriptionEstimator.assess(Instrumentation.CHOIR, setOf(Genre.MOTET), Era.RENAISSANCE)!!
        assertEquals(Feasibility.HIGH, choir.feasibility)
        assertTrue(TranscriptionApproach.SATB_TO_MANUALS_PEDAL in choir.approaches)
        assertTrue(choir.estimated)
        val harpsichord = TranscriptionEstimator.assess(Instrumentation.HARPSICHORD, setOf(Genre.SUITE), Era.BAROQUE)!!
        assertEquals(Feasibility.HIGH, harpsichord.feasibility)
        val romanticOrchestra = TranscriptionEstimator.assess(Instrumentation.ORCHESTRA, setOf(Genre.SYMPHONY), Era.ROMANTIC)!!
        assertEquals(Feasibility.LOW, romanticOrchestra.feasibility)
        assertTrue(TranscriptionReason.DENSE_TEXTURE in romanticOrchestra.reasons)
        val gabrieli = TranscriptionEstimator.assess(Instrumentation.BRASS, setOf(Genre.CANZONA), Era.RENAISSANCE, "Canzon in echo duodecimi toni à 10")!!
        assertTrue(TranscriptionReason.POLYCHORAL in gabrieli.reasons)
        assertTrue(TranscriptionApproach.CHOIRS_ON_SEPARATE_MANUALS in gabrieli.approaches)
        val existing = TranscriptionEstimator.assess(Instrumentation.ORCHESTRA, setOf(Genre.SYMPHONY), Era.ROMANTIC, categories = listOf("For organ (arr)"))!!
        assertFalse(existing.estimated)
        assertTrue(existing.existingOrganArrangement)
        assertEquals(TranscriptionReason.EXISTING_ORGAN_ARRANGEMENT, existing.reasons.first())
        assertEquals(Feasibility.HIGH, existing.feasibility)
    }

    @Test
    fun popularityIsGuessedFromCommunitySignals() {
        assertEquals(Popularity.FORGOTTEN, PopularityEstimator.guess(listOf("For organ", "Romantic")))
        assertEquals(Popularity.RARE, PopularityEstimator.guess(listOf("For organ", "Scores published by Novello", "For piano (arr)")))
        val staple = List(14) { "For x$it (arr)" } + List(6) { "Recordings published in 19$it" } + listOf("Pages with commercial recordings")
        assertEquals(Popularity.STAPLE, PopularityEstimator.guess(staple))
    }

    @Test
    fun erasFromStyleAndYear() {
        assertEquals(Era.MODERN, EraGuess.fromStyle("Early 20th century"))
        assertEquals(Era.ROMANTIC, EraGuess.fromStyle("Romantic"))
        assertEquals(Era.BAROQUE, EraGuess.fromStyle("Baroque"))
        assertNull(EraGuess.fromStyle(""))
        assertEquals(Era.CLASSICAL, EraGuess.fromYear(1790))
    }
}
