package hu.voxbenedicta.repertoire.data

import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.repertoire.data.discovery.DiscoveryRepository
import hu.voxbenedicta.repertoire.data.discovery.HttpResponse
import hu.voxbenedicta.repertoire.data.discovery.ImslpClient
import hu.voxbenedicta.repertoire.data.discovery.ImslpTransport
import hu.voxbenedicta.repertoire.data.settings.SettingsRepository
import hu.voxbenedicta.repertoire.domain.discovery.CatalogWork
import hu.voxbenedicta.repertoire.domain.discovery.CopyrightStatus
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryAction
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryFilter
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryShelf
import hu.voxbenedicta.repertoire.domain.discovery.LevelSource
import hu.voxbenedicta.repertoire.domain.discovery.OnlineStatus
import hu.voxbenedicta.repertoire.domain.discovery.WorkSource
import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.domain.settings.VisualQuality
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.io.IOException

@RunWith(AndroidJUnit4::class)
@Config(sdk = [34])
class DiscoveryRepositoryTest {
    private val env = TestEnv("discovery")

    private val catalogJson = """
        {"version": 1, "attribution": "Work data: IMSLP (imslp.org), CC BY-SA 4.0.", "works": [
          {"key": "Organ Sonata No.11, Op.148 (Rheinberger, Josef Gabriel)", "title": "Organ Sonata No.11", "composer": "Rheinberger, Josef Gabriel",
           "born": 1839, "died": 1901, "nationality": "Liechtensteinian", "era": "ROMANTIC", "year": "1887", "opus": "Op.148",
           "instrumentation": "ORGAN", "genres": ["SONATA"], "difficulty": {"level": 8, "source": "CURATED_ESTIMATE"}, "barsEstimate": 420, "popularity": "RARE", "transcription": null},
          {"key": "Passacaglia in C minor, BWV 582 (Bach, Johann Sebastian)", "title": "Passacaglia in C minor, BWV 582", "composer": "Bach, Johann Sebastian",
           "born": 1685, "died": 1750, "era": "BAROQUE", "instrumentation": "ORGAN", "genres": ["PASSACAGLIA"],
           "difficulty": {"level": 11, "source": "IMSLP_COMMUNITY", "votes": 4}, "popularity": "STAPLE", "transcription": null},
          {"key": "Choral No.3 in A minor (Franck, César)", "title": "Choral No.3 in A minor", "composer": "Franck, César", "died": 1890,
           "era": "ROMANTIC", "instrumentation": "ORGAN", "genres": ["CHORALE_FANTASIA"], "difficulty": {"level": 9.5, "source": "CURATED_ESTIMATE"}, "popularity": "KNOWN", "transcription": null},
          {"key": "Ave Maria, D.839 (Schubert, Franz)", "title": "Ave Maria, D.839", "composer": "Schubert, Franz", "died": 1828, "era": "ROMANTIC",
           "instrumentation": "VOICE_AND_KEYBOARD", "genres": ["SONG"], "difficulty": {"level": 5, "source": "CURATED_ESTIMATE"}, "popularity": "STAPLE",
           "transcription": {"feasibility": "HIGH", "reasons": ["SINGING_MELODY"], "approaches": ["MELODY_ON_SOLO_STOP"], "estimated": true, "existingOrganArrangement": false}}
        ]}
    """.trimIndent()

    private val searchBody = """{"query":{"search":[
        {"ns":0,"title":"Organ Sonata No.6, Op.119 (Rheinberger, Josef Gabriel)","snippet":"organ"},
        {"ns":0,"title":"Organ Sonata No.11, Op.148 (Rheinberger, Josef Gabriel)","snippet":"organ"}]}}"""
    private val pagesBody = """{"query":{"pages":{
        "1":{"pageid":1,"ns":0,"title":"Organ Sonata No.6, Op.119 (Rheinberger, Josef Gabriel)",
             "revisions":[{"*":"| *****WORK INFO*****\n|Work Title=Organ Sonata No.6\n|Opus/Catalogue Number=Op.119\n|Movements Header=3 movements\n|Year/Date of Composition=1880\n|Year of First Publication=1881\n|Piece Style=Romantic\n|Instrumentation=organ\n| *****COMMENTS***** ="}],
             "categories":[{"ns":14,"title":"Category:For organ"},{"ns":14,"title":"Category:Sonatas"}]},
        "2":{"pageid":2,"ns":14,"title":"Category:Rheinberger, Josef Gabriel",
             "revisions":[{"*":"{{#fte:person\n|Born Year=1839|Born Month=3\n|Died Year=1901\n|Time Period=Romantic\n|Nationality=Liechtensteinian\n}}"}]}}}}"""

    private var network: ImslpTransport = ImslpTransport { url, _ ->
        if ("list=search" in url) HttpResponse(200, searchBody) else HttpResponse(200, pagesBody)
    }

    private fun repo(catalog: String? = catalogJson) = DiscoveryRepository(
        db = env.db, settings = env.settings, repertoire = env.repertoire, time = env.time, scope = env.scope,
        catalogLoader = { catalog },
        client = ImslpClient(transport = { url, ua -> network.get(url, ua) }, minIntervalMillis = 0),
        homeNationality = { "Hungarian" },
    )

    private suspend fun <T> Flow<T>.await(predicate: (T) -> Boolean): T = withTimeout(10_000) { first(predicate) }

    @After
    fun tearDown() = env.close()

    private suspend fun work(r: DiscoveryRepository, prefix: String): CatalogWork = r.catalog.first().first { it.key.startsWith(prefix) }

    @Test
    fun addingAWorkCreatesALinkedPieceOnlyOnce() = runBlocking {
        val r = repo()
        val sonata = work(r, "Organ Sonata No.11")
        val id = r.addToRepertoire(sonata)
        val piece = env.repertoire.getPiece(id)!!
        assertEquals(sonata.imslpUrl, piece.sourceUrl)
        assertEquals("Josef Gabriel Rheinberger", piece.composer)
        assertEquals("Organ Sonata No.11, Op.148", piece.title)
        assertEquals(3, piece.difficulty)
        assertEquals(Era.ROMANTIC, piece.era)
        assertEquals(420, piece.totalBars)
        assertEquals(id, r.addToRepertoire(sonata))
        assertEquals(1, env.repertoire.getAllPieces().size)
        assertTrue(sonata.key in r.inRepertoire.await { sonata.key in it })
        assertEquals(DiscoveryAction.ADDED, r.feedbackState.await { it.isNotEmpty() }[sonata.key])
        val shelf = r.shelf(DiscoveryShelf.FOR_YOU, 12).await { recs -> recs.none { it.work.key == sonata.key } }
        assertFalse(shelf.any { it.work.key == sonata.key })
    }

    @Test
    fun piecesTypedByHandAreRecognised() = runBlocking {
        val r = repo()
        env.repertoire.savePiece(env.draft(60, "Passacaglia c-moll BWV 582", "J. S. Bach"))
        val keys = r.inRepertoire.await { it.isNotEmpty() }
        assertEquals(setOf("Passacaglia in C minor, BWV 582 (Bach, Johann Sebastian)"), keys)
        val existing = env.repertoire.getAllPieces().single().id
        assertEquals(existing, r.addToRepertoire(work(r, "Passacaglia")))
    }

    @Test
    fun feedbackTeachesTheTasteAndCanBeForgotten() = runBlocking {
        val r = repo()
        val franck = work(r, "Choral No.3")
        r.record(franck, DiscoveryAction.LIKED)
        val taste = r.taste.await { "franck" in it.likedKeys }
        assertTrue(taste.composers.getValue("franck") > 0)
        assertEquals(DiscoveryAction.LIKED, r.feedbackState.await { it.isNotEmpty() }[franck.key])
        r.resetTaste()
        assertTrue(r.taste.await { it.likedKeys.isEmpty() }.likedKeys.isEmpty())
    }

    @Test
    fun levelAndAllSettingsSurviveARestart() = runBlocking {
        val r = repo()
        r.setLevel(12.4f)
        assertEquals(LevelSource.USER, r.taste.await { it.levelSource == LevelSource.USER }.levelSource)
        env.settings.update { it.copy(themeKey = "golden_cathedral", visualQuality = VisualQuality.CALM, onlineCatalog = false) }
        val reread = SettingsRepository(env.prefs).current
        assertEquals(12, reread.discoveryLevel)
        assertEquals("golden_cathedral", reread.themeKey)
        assertEquals(VisualQuality.CALM, reread.visualQuality)
        assertFalse(reread.onlineCatalog)
        r.setLevel(null)
        assertEquals(null, SettingsRepository(env.prefs).current.discoveryLevel)
    }

    @Test
    fun searchCombinesTheCatalogWithLiveImslp() = runBlocking {
        val r = repo()
        val offline = r.search(DiscoveryFilter(query = "rheinberger"), online = false)
        assertEquals(OnlineStatus.NOT_REQUESTED, offline.online)
        assertEquals(1, offline.results.size)

        val live = r.search(DiscoveryFilter(query = "rheinberger"), online = true)
        assertEquals(OnlineStatus.OK, live.online)
        assertEquals(1, live.liveCount)
        val sixth = live.results.last().work
        assertEquals(WorkSource.IMSLP_LIVE, sixth.source)
        assertEquals("Organ Sonata No.6, Op.119 (Rheinberger, Josef Gabriel)", sixth.key)
        assertEquals(1901, sixth.died)
        assertEquals(1881, sixth.firstPublished)
        assertTrue(sixth.difficulty.isEstimate)
        assertTrue(live.results.last().reasons.isNotEmpty())
        assertEquals(sixth, r.details(sixth.copy(died = null)))

        network = ImslpTransport { _, _ -> throw IOException("airplane mode") }
        val failed = r.search(DiscoveryFilter(query = "franck"), online = true)
        assertEquals(OnlineStatus.OFFLINE, failed.online)
        assertEquals(1, failed.results.size)

        env.settings.update { it.copy(onlineCatalog = false) }
        assertEquals(OnlineStatus.DISABLED, r.search(DiscoveryFilter(query = "franck"), online = true).online)
    }

    @Test
    fun addingALiveWorkKeepsItsImslpLink() = runBlocking {
        val r = repo()
        val live = r.search(DiscoveryFilter(query = "rheinberger"), online = true).results.last().work
        val id = r.addToRepertoire(live)
        assertEquals(live.imslpUrl, env.repertoire.getPiece(id)!!.sourceUrl)
        assertTrue(live.key in r.inRepertoire.await { live.key in it })
    }

    @Test
    fun shelvesCopyrightAndAttribution() = runBlocking {
        val r = repo()
        val tr = r.shelf(DiscoveryShelf.TRANSCRIPTIONS, 12).await { it.isNotEmpty() }
        assertEquals("Ave Maria, D.839 (Schubert, Franz)", tr.single().work.key)
        val c = r.copyright(work(r, "Passacaglia"))
        assertEquals(CopyrightStatus.PUBLIC_DOMAIN, c.eu)
        assertTrue(r.attribution.first().contains("IMSLP"))
        val why = r.explain(work(r, "Ave Maria"))
        assertTrue(why.reasons.isNotEmpty())
    }

    @Test
    fun aMissingCatalogIsNotACrash() = runBlocking {
        val r = repo(catalog = null)
        assertTrue(r.catalog.first().isEmpty())
        assertTrue(r.shelf(DiscoveryShelf.FOR_YOU, 12).first().isEmpty())
        assertNotNull(r.attribution.first())
        val broken = repo(catalog = "{not json")
        assertTrue(broken.catalog.first().isEmpty())
    }
}
