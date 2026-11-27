package hu.voxbenedicta.repertoire.domain.discovery

import hu.voxbenedicta.repertoire.domain.engage.Era
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Real api.php responses captured from imslp.org (test/resources/imslp). */
class ImslpParserTest {
    private fun res(name: String) = javaClass.getResource("/imslp/$name")!!.readText()

    @Test
    fun searchResolvesRedirectsAndKeepsRank() {
        val page = ImslpParser.parseSearch(res("search_rheinberger.json"))
        assertTrue(page.hits.size >= 5)
        val redirect = page.hits.first()
        assertEquals("Organ Sonata No. 10, Op.146 (Rheinberger, Josef Gabriel)", redirect.title)
        assertEquals("Organ Sonata No.10, Op.146 (Rheinberger, Josef Gabriel)", redirect.redirectTo)
        val titles = page.workTitles
        assertEquals(titles.distinct(), titles)
        assertTrue("Organ Sonata No.6, Op.119 (Rheinberger, Josef Gabriel)" in titles)
        assertFalse(titles.any { it.contains("<span") })
    }

    @Test
    fun oldSearchFixtureFindsTheFranckWork() {
        val page = ImslpParser.parseSearch(res("search.json"))
        assertEquals("Prélude, choral et fugue (Franck, César)", page.workTitles.first())
        // The redirect to the same page is not listed twice.
        assertEquals(1, page.workTitles.count { it.startsWith("Prélude, choral et fugue") })
    }

    @Test
    fun pagesFollowRedirectsAndReadWorkInfo() {
        val pages = ImslpParser.parsePages(res("works_franck.json"))
        assertEquals("3 Pièces pour grand orgue (Franck, César)", pages.resolve("Pièce Héroïque (Franck, César)"))
        val organ = pages.page("Pièce Héroïque (Franck, César)")!!
        assertTrue("For organ" in organ.categories)
        val info = ImslpParser.workInfo(organ.wikitext!!)
        assertEquals("3 Pièces pour Grand Orgue", info.workTitle)
        assertEquals("CFF 102-104; FWV 35-37", info.opus)
        assertEquals(3, info.movements)
        assertEquals("1878", info.year)
        assertEquals(1883, info.firstPublished)
        assertEquals("Romantic", info.style)
        assertEquals("organ", info.instrumentation)
        assertEquals("Public Domain", info.licenses.first())
        assertTrue(info.licenses.any { it.startsWith("Creative Commons") })
    }

    @Test
    fun organWorkBecomesALiveCatalogWork() {
        val pages = ImslpParser.parsePages(res("works_franck.json"))
        val composer = ImslpParser.composer("Franck, César", ImslpParser.parsePages(res("comp.json")).pages.single().wikitext)
        assertEquals(1822, composer.born)
        assertEquals(1890, composer.died)
        assertEquals("Belgian", composer.nationality)
        assertEquals("Romantic", composer.timePeriod)

        val w = ImslpParser.toCatalogWork(pages.page("Pièce Héroïque (Franck, César)")!!, composer)
        assertEquals("3 Pièces pour grand orgue (Franck, César)", w.key)
        assertEquals("3 Pièces pour grand orgue", w.title)
        assertEquals("Franck, César", w.composer)
        assertEquals(Instrumentation.ORGAN, w.instrumentation)
        assertEquals(Era.ROMANTIC, w.era)
        assertNull(w.transcription)
        assertEquals(WorkSource.IMSLP_LIVE, w.source)
        assertEquals(DifficultySource.AUTO_ESTIMATE, w.difficulty.source)
        assertTrue(w.difficulty.isEstimate)
        assertTrue(w.popularityEstimated)
        assertEquals(1883, w.firstPublished)
        assertTrue(w.imslpUrl.startsWith("https://imslp.org/wiki/3_Pi"))
    }

    @Test
    fun pianoWorkGetsAnEstimatedTranscriptionAssessment() {
        val pages = ImslpParser.parsePages(res("works_franck.json"))
        val w = ImslpParser.toCatalogWork(pages.page("Prélude, Choral et Fugue (Franck, César)")!!)
        assertEquals(Instrumentation.PIANO, w.instrumentation)
        val t = w.transcription!!
        assertTrue(t.estimated)
        assertFalse(t.existingOrganArrangement)
        assertTrue(TranscriptionReason.KEYBOARD_ORIGINAL in t.reasons)
        assertTrue(t.approaches.isNotEmpty())
        assertTrue(Genre.PRELUDE_FUGUE in w.genres)
    }

    @Test
    fun bachPagesGiveYearsBarsAndInstrumentation() {
        val pages = ImslpParser.parsePages(res("works_bach.json"))
        val toccata = ImslpParser.toCatalogWork(pages.page("Toccata and Fugue in D minor, BWV 565 (Bach, Johann Sebastian)")!!)
        assertEquals(Instrumentation.ORGAN, toccata.instrumentation)
        assertEquals(Era.BAROQUE, toccata.era)
        assertEquals(1831, toccata.firstPublished)
        assertEquals("1708 ?", toccata.year)
        assertEquals("BWV 565 ; BC J 37", toccata.opus)
        assertTrue(Genre.TOCCATA in toccata.genres)
        assertEquals(Popularity.STAPLE, toccata.popularity)

        val suite = ImslpParser.toCatalogWork(pages.page("Orchestral Suite No.3 in D major, BWV 1068 (Bach, Johann Sebastian)")!!)
        assertEquals(Instrumentation.ORCHESTRA, suite.instrumentation)
        assertEquals(6, suite.movements)
        assertEquals(244 + 36 + 52 + 64 + 64 + 144, suite.barsEstimate)
        // IMSLP already holds an organ arrangement of the suite: not an estimate any more.
        val t = suite.transcription!!
        assertTrue(t.existingOrganArrangement)
        assertFalse(t.estimated)
        assertEquals(Feasibility.HIGH, t.feasibility)
        assertEquals(TranscriptionReason.EXISTING_ORGAN_ARRANGEMENT, t.reasons.first())
        assertTrue(TranscriptionReason.WALKING_BASS in t.reasons)
        assertTrue(Genre.SUITE in suite.genres)
    }

    @Test
    fun composerTemplateVariantsAreRead() {
        val pages = ImslpParser.parsePages(res("composer_rheinberger.json"))
        val c = ImslpParser.composer(pages.pages.single().title, pages.pages.single().wikitext)
        assertEquals("Rheinberger, Josef Gabriel", c.name)
        assertEquals(1839, c.born)
        assertEquals(1901, c.died)
        assertEquals("Liechtensteinian", c.nationality)
        assertEquals("Romantic", c.timePeriod)
    }

    @Test
    fun compactedResponseKeepsEverythingTheAppReads() {
        val full = res("works_bach.json")
        val compact = ImslpParser.compactPagesResponse(full)
        assertTrue("compact ${compact.length} vs ${full.length}", compact.length * 5 < full.length)
        val a = ImslpParser.parsePages(full)
        val b = ImslpParser.parsePages(compact)
        assertEquals(a.pages.map { it.title }.toSet(), b.pages.map { it.title }.toSet())
        for (p in a.pages) {
            val q = b.pages.first { it.title == p.title }
            assertEquals(p.categories, q.categories)
            val wa = ImslpParser.toCatalogWork(p)
            val wb = ImslpParser.toCatalogWork(q)
            assertEquals(wa, wb)
        }
    }

    @Test
    fun categoryMembersAndCategoriesFixturesParse() {
        val cats = ImslpParser.parsePages(res("cats.json"))
        assertTrue(cats.pages.single().categories.contains("For piano"))
        assertNotNull(cats.pages.single().pageId)
    }

    @Test
    fun wikiMarkupIsCleaned() {
        assertEquals("Fugue. Tempo I (b, ends in B)", ImslpParser.clean("Fugue. Tempo I  ({{K|b}}, ends in {{K|B}})"))
        assertEquals("1883 Durand", ImslpParser.clean("1883 {{EN}} [[Durand]]"))
        assertEquals("Wikipedia article", ImslpParser.clean("[[wikipedia:Prelude, Chorale and Fugue (Franck)|Wikipedia article]]"))
    }

    @Test
    fun pageTitlesSplitIntoTitleAndComposer() {
        assertEquals("Toccata (in C)" to "Bach, J.", DiscoveryText.splitPageTitle("Toccata (in C) (Bach, J.)"))
        assertEquals("Prelude" to null, DiscoveryText.splitPageTitle("Prelude"))
        assertEquals(
            "Prélude, choral et fugue (Franck, César)",
            DiscoveryText.pageTitleFromUrl(CatalogWork.imslpUrlFor("Prélude, choral et fugue (Franck, César)")),
        )
    }
}
