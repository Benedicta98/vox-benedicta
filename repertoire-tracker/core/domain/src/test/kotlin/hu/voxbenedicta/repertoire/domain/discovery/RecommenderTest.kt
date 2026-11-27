package hu.voxbenedicta.repertoire.domain.discovery

import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.domain.model.Piece
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class RecommenderTest {
    private val day = 86_400_000L
    private val now = 20_000 * day

    private fun w(
        title: String, composer: String, era: Era, level: Float,
        instr: Instrumentation = Instrumentation.ORGAN, pop: Popularity = Popularity.KNOWN,
        genres: Set<Genre> = GenreGuesser.guess(title).ifEmpty { setOf(Genre.OTHER) },
        nationality: String? = null, feasibility: Feasibility = Feasibility.HIGH, minutes: Int? = null,
    ) = CatalogWork(
        key = "$title ($composer)", title = title, composer = composer, era = era, nationality = nationality,
        instrumentation = instr, genres = genres, difficulty = Difficulty(level, DifficultySource.CURATED_ESTIMATE),
        popularity = pop, durationMinutes = minutes,
        transcription = if (instr.organReady) null else TranscriptionAssessment(feasibility, listOf(TranscriptionReason.SUSTAINED_LINES), listOf(TranscriptionApproach.BASS_TO_PEDAL)),
    )

    private val catalog = listOf(
        w("Prelude and Fugue in A minor, BWV 543", "Bach, Johann Sebastian", Era.BAROQUE, 9f, pop = Popularity.STAPLE),
        w("Trio Sonata No.1, BWV 525", "Bach, Johann Sebastian", Era.BAROQUE, 11f, pop = Popularity.STAPLE),
        w("Passacaglia in C minor, BWV 582", "Bach, Johann Sebastian", Era.BAROQUE, 11.5f, pop = Popularity.STAPLE),
        w("Chorale prelude Nun komm, BWV 659", "Bach, Johann Sebastian", Era.BAROQUE, 6f, pop = Popularity.STAPLE),
        w("Praeludium in E minor", "Bruhns, Nicolaus", Era.BAROQUE, 9.5f, pop = Popularity.RARE),
        w("Praeludium in G minor, BuxWV 149", "Buxtehude, Dietrich", Era.BAROQUE, 8f),
        w("Ciacona in E minor, BuxWV 160", "Buxtehude, Dietrich", Era.BAROQUE, 7.5f, pop = Popularity.RARE),
        w("Fantasia in G minor", "Krebs, Johann Ludwig", Era.BAROQUE, 7f, pop = Popularity.FORGOTTEN),
        w("Choral No.3 in A minor", "Franck, César", Era.ROMANTIC, 9f, nationality = "Belgian"),
        w("Pièce héroïque", "Franck, César", Era.ROMANTIC, 8.5f, nationality = "Belgian"),
        w("Organ Sonata No.11", "Rheinberger, Josef Gabriel", Era.ROMANTIC, 8f, pop = Popularity.RARE),
        w("Fantasy and Fugue on BACH", "Liszt, Franz", Era.ROMANTIC, 13f, nationality = "Hungarian", pop = Popularity.KNOWN),
        w("Ave Maria, D.839", "Schubert, Franz", Era.ROMANTIC, 5f, instr = Instrumentation.VOICE_AND_KEYBOARD, pop = Popularity.STAPLE, genres = setOf(Genre.SONG), minutes = 5),
        w("Orchestral Suite No.3, BWV 1068", "Bach, Johann Sebastian", Era.BAROQUE, 8f, instr = Instrumentation.ORCHESTRA, feasibility = Feasibility.MEDIUM),
        w("Symphony No.9", "Mahler, Gustav", Era.MODERN, 14f, instr = Instrumentation.ORCHESTRA, feasibility = Feasibility.LOW),
        w("Canzon septimi toni", "Gabrieli, Giovanni", Era.RENAISSANCE, 6f, instr = Instrumentation.BRASS, pop = Popularity.RARE),
        w("Flötenuhr piece in F", "Haydn, Joseph", Era.CLASSICAL, 4f, instr = Instrumentation.MECHANICAL_ORGAN, pop = Popularity.FORGOTTEN, minutes = 2),
        w("Toccata from Symphony No.5", "Widor, Charles-Marie", Era.ROMANTIC, 11f, pop = Popularity.STAPLE),
    )

    private fun piece(composer: String, title: String, stars: Int, era: Era? = null, favorite: Boolean = false) =
        Piece(composer = composer, title = title, totalBars = 40, startEpochDay = 0, difficulty = stars, era = era, favorite = favorite)

    private val baroquePlayer = listOf(
        piece("J. S. Bach", "Toccata and Fugue in D minor, BWV 565", 3, Era.BAROQUE, favorite = true),
        piece("J. S. Bach", "Prelude and Fugue in C major", 3, Era.BAROQUE),
        piece("Dietrich Buxtehude", "Praeludium in C", 3, Era.BAROQUE),
    )

    private fun known() = catalog.map { DiscoveryText.composerKey(it.composer) }.toSet()

    private fun taste(feedback: List<DiscoveryFeedback> = emptyList(), level: Int? = null) =
        TasteProfiler.profile(baroquePlayer, feedback, now, known(), level)

    private fun ctx(inRep: Set<String> = emptySet(), fb: Map<String, DiscoveryAction> = emptyMap(), seed: Long = 1) =
        DiscoveryContext(inRep, fb, seed, "Hungarian", setOf(Era.BAROQUE))

    @Test
    fun tasteComesFromTheRepertoire() {
        val t = taste()
        assertEquals(LevelSource.REPERTOIRE, t.levelSource)
        assertEquals(8f, t.level, 0.01f)
        assertTrue(t.composers.getValue("bach") > t.composers.getValue("buxtehude"))
        assertTrue(t.eras.getValue(Era.BAROQUE) > 0.5)
        assertTrue("bach" in t.repertoireComposers)
        assertEquals(LevelSource.USER, taste(level = 12).levelSource)
        assertEquals(12f, taste(level = 12).level)
        assertEquals(LevelSource.DEFAULT, TasteProfiler.profile(emptyList(), emptyList(), now).levelSource)
    }

    @Test
    fun forYouFollowsTheTasteAndExplainsItself() {
        val recs = MusicRecommender.shelf(DiscoveryShelf.FOR_YOU, catalog, taste(), ctx(), limit = 6)
        assertEquals(6, recs.size)
        assertEquals(Era.BAROQUE, recs.first().work.era)
        assertTrue(recs.all { it.reasons.isNotEmpty() && it.factors.isNotEmpty() })
        assertTrue(recs.count { DiscoveryText.composerKey(it.work.composer) == "bach" } <= MusicRecommender.MAX_PER_COMPOSER)
        assertTrue(recs.all { it.work.difficulty.level <= 8f + 3.5f })
        val bach = recs.first { it.work.composer.startsWith("Bach") }
        assertTrue(WorkReason.LOVED_COMPOSER in bach.reasons)
        assertEquals(recs.sortedByDescending { it.score }.map { it.work.key }.take(1), recs.take(1).map { it.work.key })
    }

    @Test
    fun repertoireDismissedAndAddedWorksNeverReturn() {
        val first = MusicRecommender.shelf(DiscoveryShelf.FOR_YOU, catalog, taste(), ctx(), limit = 30)
        val gone = first[0].work.key
        val dismissed = first[1].work.key
        val added = first[2].work.key
        val again = MusicRecommender.shelf(
            DiscoveryShelf.FOR_YOU, catalog, taste(),
            ctx(inRep = setOf(gone), fb = mapOf(dismissed to DiscoveryAction.DISMISSED, added to DiscoveryAction.ADDED)), limit = 30,
        ).map { it.work.key }
        assertFalse(gone in again); assertFalse(dismissed in again); assertFalse(added in again)
    }

    @Test
    fun shelvesKeepTheirPromises() {
        val t = taste()
        val gems = MusicRecommender.shelf(DiscoveryShelf.HIDDEN_GEMS, catalog, t, ctx(), 20)
        assertTrue(gems.isNotEmpty())
        assertTrue(gems.all { it.work.popularity == Popularity.RARE || it.work.popularity == Popularity.FORGOTTEN })
        assertTrue(gems.first().reasons.first() == WorkReason.FORGOTTEN_TREASURE || gems.first().reasons.first() == WorkReason.RARELY_PLAYED)

        val tr = MusicRecommender.shelf(DiscoveryShelf.TRANSCRIPTIONS, catalog, t, ctx(), 20)
        assertTrue(tr.isNotEmpty())
        assertTrue(tr.all { !it.work.isOrganOriginal && it.work.transcription!!.feasibility != Feasibility.LOW })
        assertTrue(tr.all { WorkReason.TRANSCRIPTION_FITS in it.reasons })
        assertFalse(tr.any { it.work.composer.startsWith("Mahler") })

        val next = MusicRecommender.shelf(DiscoveryShelf.NEXT_CHALLENGE, catalog, t, ctx(), 20)
        assertTrue(next.isNotEmpty())
        assertTrue(next.all { it.work.difficulty.level > t.level + 0.5f && it.work.difficulty.level <= t.level + 3.5f })
        assertEquals(WorkReason.NEXT_CHALLENGE, next.first().reasons.first())
    }

    @Test
    fun feedbackShiftsTheRanking() {
        val franck = catalog.first { it.title == "Choral No.3 in A minor" }
        fun rank(t: TasteProfile) = MusicRecommender.shelf(DiscoveryShelf.FOR_YOU, catalog, t, ctx(), 30).indexOfFirst { it.work.key == franck.key }
        val before = rank(taste())
        val likes = listOf(
            DiscoveryFeedback(1, "Pièce héroïque (Franck, César)", "Franck, César", Era.ROMANTIC, setOf(Genre.CHARACTER_PIECE), Instrumentation.ORGAN, DiscoveryAction.LIKED, now - day),
            DiscoveryFeedback(2, "x (Widor, Charles-Marie)", "Widor, Charles-Marie", Era.ROMANTIC, setOf(Genre.SYMPHONY), Instrumentation.ORGAN, DiscoveryAction.ADDED, now - 2 * day),
        )
        val after = rank(taste(likes))
        assertTrue("before $before after $after", after < before)
        val liked = taste(likes)
        assertTrue("franck" in liked.likedKeys)
        assertTrue("era:ROMANTIC" in liked.likedKeys)
    }

    @Test
    fun oldFeedbackFadesAndDismissalsPush() {
        val fresh = DiscoveryFeedback(1, "k", "Krebs, Johann Ludwig", Era.BAROQUE, emptySet(), Instrumentation.ORGAN, DiscoveryAction.LIKED, now)
        val old = fresh.copy(timestamp = now - 120 * day)
        assertTrue(taste(listOf(fresh)).composers.getValue("krebs") > taste(listOf(old)).composers.getValue("krebs"))
        val no = fresh.copy(action = DiscoveryAction.DISMISSED)
        assertTrue(taste(listOf(no)).composers.getValue("krebs") < 0)
    }

    @Test
    fun opennessAndRarityAppetiteAreLearned() {
        val tr = (1..4).map { DiscoveryFeedback(it.toLong(), "t$it", "Schubert, Franz", Era.ROMANTIC, setOf(Genre.SONG), Instrumentation.VOICE_AND_KEYBOARD, DiscoveryAction.ADDED, now, Popularity.FORGOTTEN) }
        val t = taste(tr)
        assertTrue(t.transcriptionOpenness > 0.7)
        assertTrue(t.rarityAppetite > 0.7)
        val dismissTr = tr.map { it.copy(action = DiscoveryAction.DISMISSED) }
        assertTrue(taste(dismissTr).transcriptionOpenness < 0.3)
    }

    @Test
    fun rotationIsDeterministicButDaily() {
        val a = MusicRecommender.shelf(DiscoveryShelf.FOR_YOU, catalog, taste(), ctx(seed = 5), 12).map { it.work.key }
        val b = MusicRecommender.shelf(DiscoveryShelf.FOR_YOU, catalog, taste(), ctx(seed = 5), 12).map { it.work.key }
        assertEquals(a, b)
        val days = (1L..20L).map { s -> MusicRecommender.shelf(DiscoveryShelf.FOR_YOU, catalog, taste(), ctx(seed = s), 12).map { it.work.key } }.toSet()
        assertTrue(days.size > 1)
        assertNotEquals(MusicRecommender.rotation("a", 1), MusicRecommender.rotation("a", 2))
    }

    @Test
    fun explainWorksForAnyWorkAndKnowsHome() {
        val liszt = catalog.first { it.composer.startsWith("Liszt") }
        val rec = MusicRecommender.explain(liszt, taste(), ctx())
        assertTrue(WorkReason.FROM_YOUR_COUNTRY in rec.reasons)
        val ave = catalog.first { it.title.startsWith("Ave Maria") }
        val r2 = MusicRecommender.explain(ave, taste(), ctx())
        assertTrue(WorkReason.TRANSCRIPTION_FITS in r2.reasons)
    }

    @Test
    fun searchIsAccentInsensitiveAndFiltered() {
        val t = taste()
        val hits = MusicRecommender.search(catalog, DiscoveryFilter(query = "piece heroique"), t, ctx())
        assertEquals("Pièce héroïque", hits.first().work.title)
        val byComposer = MusicRecommender.search(catalog, DiscoveryFilter(query = "franck"), t, ctx())
        assertEquals(2, byComposer.size)
        val baroqueOrchestra = MusicRecommender.search(catalog, DiscoveryFilter(eras = setOf(Era.BAROQUE), instruments = setOf(Instrumentation.ORCHESTRA)), t, ctx())
        assertEquals(listOf("Orchestral Suite No.3, BWV 1068"), baroqueOrchestra.map { it.work.title })
        val easy = MusicRecommender.search(catalog, DiscoveryFilter(maxLevel = 5), t, ctx())
        assertTrue(easy.all { it.work.difficulty.level <= 5.5f })
        assertTrue(MusicRecommender.search(catalog, DiscoveryFilter(query = "zzzz"), t, ctx()).isEmpty())
        val bwv = MusicRecommender.search(catalog, DiscoveryFilter(query = "bwv 582"), t, ctx())
        assertEquals("Passacaglia in C minor, BWV 582", bwv.first().work.title)
    }

    @Test
    fun diversityCapsComposers() {
        val many = (1..10).map { w("Chorale prelude $it", "Bach, Johann Sebastian", Era.BAROQUE, 6f) } + catalog
        val recs = MusicRecommender.shelf(DiscoveryShelf.FOR_YOU, many, taste(), ctx(), 8)
        assertTrue(recs.count { it.work.composer.startsWith("Bach") } <= 2)
    }
}
