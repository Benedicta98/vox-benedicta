package hu.voxbenedicta.repertoire.v3

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.runtime.getValue
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeUp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.RepertoireApp
import hu.voxbenedicta.repertoire.data.discovery.DiscoveryRepository
import hu.voxbenedicta.repertoire.data.discovery.ImslpClient
import hu.voxbenedicta.repertoire.domain.discovery.CatalogWork
import hu.voxbenedicta.repertoire.domain.discovery.CopyrightStatus
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryAction
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryFilter
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryShelf
import hu.voxbenedicta.repertoire.domain.discovery.Feasibility
import hu.voxbenedicta.repertoire.domain.discovery.MusicDiscoveryApi
import hu.voxbenedicta.repertoire.domain.discovery.OnlineStatus
import hu.voxbenedicta.repertoire.domain.discovery.Popularity
import hu.voxbenedicta.repertoire.domain.discovery.WorkReason
import hu.voxbenedicta.repertoire.domain.discovery.WorkRecommendation
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.ThemeMode
import hu.voxbenedicta.repertoire.feature.home.DemoData
import hu.voxbenedicta.repertoire.feature.musicdiscovery.MusicDiscoveryScreen
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.GameBackground
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.util.concurrent.atomic.AtomicInteger

/**
 * Music Discovery end to end with the REAL engine (bundled catalog + DiscoveryRepository + Room)
 * on the demo repertoire. Live IMSLP search never touches the network here: the online catalog
 * is switched off, and a counting transport proves the client is never called.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w360dp-h800dp-xxhdpi")
class MusicDiscoveryIntegrationTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    private val base = AppSettings(animationsEnabled = false, particlesEnabled = false, hapticsEnabled = false, onlineCatalog = false)

    private val api: MusicDiscoveryApi get() = container.musicDiscovery

    private fun seed(settings: AppSettings = base) {
        container.settings.replace(settings)
        runBlocking {
            container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
            container.repertoire.reconcileAchievements()
        }
        rule.waitUntil(10_000) { container.overview.value.pieces.size == DemoData.PIECE_COUNT && container.engageState.value.loaded }
    }

    private fun <T> await(block: suspend () -> T): T = runBlocking { withTimeout(15_000) { block() } }

    private fun shelf(s: DiscoveryShelf, until: (List<WorkRecommendation>) -> Boolean = { it.isNotEmpty() }) =
        await { api.shelf(s, 12).first(until) }

    private fun catalogWork(key: String): CatalogWork = await { api.catalog.first() }.first { it.key == key }

    // ---- engine ------------------------------------------------------------------------------

    @Test fun shelvesAreFilledWithSensibleReasonsAndSkipTheRepertoire() {
        seed()
        val catalog = await { api.catalog.first() }
        assertEquals(222, catalog.size)
        val owned = await { api.inRepertoire.first { it.isNotEmpty() } }
        // Every demo piece with a catalogued IMSLP page is recognised (Bach BWV 565, Franck, Vierne, Widor, ...).
        val demoKeys = DemoData.SOURCE_URLS.values.mapNotNull { hu.voxbenedicta.repertoire.domain.discovery.DiscoveryText.pageTitleFromUrl(it) }
        val catalogued = demoKeys.filter { k -> catalog.any { it.key == k } }
        assertTrue("catalogued demo works: $catalogued", catalogued.size >= 10)
        assertTrue("in repertoire: $owned", owned.containsAll(catalogued))

        for (s in DiscoveryShelf.entries) {
            val list = shelf(s)
            assertTrue("$s is empty", list.size >= 4)
            assertTrue("$s recommends a work already in the repertoire", list.none { it.work.key in owned })
            assertTrue("$s has a work without reasons", list.all { it.reasons.isNotEmpty() })
            assertTrue("$s is not ranked", list.first().score >= list.last().score - 0.2)
            assertTrue("$s repeats a composer too often", list.groupBy { it.work.composer }.values.all { it.size <= 2 })
            when (s) {
                DiscoveryShelf.TRANSCRIPTIONS -> assertTrue(list.all {
                    !it.work.isOrganOriginal && it.work.transcription!!.feasibility != Feasibility.LOW && WorkReason.TRANSCRIPTION_FITS in it.reasons
                })
                DiscoveryShelf.HIDDEN_GEMS -> assertTrue(list.all {
                    (it.work.popularity == Popularity.RARE || it.work.popularity == Popularity.FORGOTTEN) &&
                        (WorkReason.RARELY_PLAYED in it.reasons || WorkReason.FORGOTTEN_TREASURE in it.reasons)
                })
                DiscoveryShelf.NEXT_CHALLENGE -> {
                    val taste = await { api.taste.first() }
                    assertTrue(list.all { it.work.difficulty.level > taste.level && WorkReason.NEXT_CHALLENGE in it.reasons })
                }
                DiscoveryShelf.FOR_YOU -> assertTrue(
                    "an organist's FOR_YOU shelf should be mostly organ works",
                    list.count { it.work.isOrganOriginal } >= list.size / 2,
                )
            }
        }
        // The taste was learned from the organ repertoire (romantic/baroque organ music).
        val taste = await { api.taste.first() }
        assertTrue(taste.repertoireComposers.isNotEmpty())
        assertTrue(taste.level in 6f..13f)
    }

    @Test fun addingAWorkCreatesALinkedPieceAndRemovesItFromTheShelves() {
        seed()
        val top = shelf(DiscoveryShelf.FOR_YOU).first().work
        val before = container.overview.value.pieces.size
        val id = await { api.addToRepertoire(top) }
        assertTrue(id > 0)
        val piece = await { container.repertoire.pieces.first { list -> list.any { it.id == id } } }.first { it.id == id }
        assertEquals(top.imslpUrl, piece.sourceUrl)
        assertTrue(piece.sourceUrl!!.startsWith("https://imslp.org/wiki/"))
        assertEquals(top.composerDisplay, piece.composer)
        assertTrue(piece.totalBars > 0)
        assertEquals(top.era, piece.era)
        rule.waitUntil(10_000) { container.overview.value.pieces.size == before + 1 }

        await { api.inRepertoire.first { top.key in it } }
        val after = shelf(DiscoveryShelf.FOR_YOU) { list -> list.none { it.work.key == top.key } }
        assertFalse(after.any { it.work.key == top.key })
        // Adding again is idempotent: the same piece comes back.
        assertEquals(id, await { api.addToRepertoire(top) })
        assertEquals(await { api.feedbackState.first() }[top.key], DiscoveryAction.ADDED)
    }

    @Test fun dismissAndLikeChangeTheRanking() {
        seed()
        val forYou = shelf(DiscoveryShelf.FOR_YOU)
        val dismissed = forYou.first().work
        await { api.record(dismissed, DiscoveryAction.DISMISSED) }
        val without = shelf(DiscoveryShelf.FOR_YOU) { list -> list.isNotEmpty() && list.none { it.work.key == dismissed.key } }
        assertTrue(without.none { it.work.key == dismissed.key })

        // A composer the musician has never played: liking one of their works lifts the others.
        val catalog = await { api.catalog.first() }
        val taste0 = await { api.taste.first() }
        val composer = catalog.groupBy { it.composer }.entries.first { (c, works) ->
            works.size >= 2 && hu.voxbenedicta.repertoire.domain.discovery.DiscoveryText.composerKey(c) !in taste0.repertoireComposers &&
                works.all { it.isOrganOriginal }
        }
        val (liked, sibling) = composer.value
        val scoreBefore = await { api.explain(sibling) }
        await { api.record(liked, DiscoveryAction.LIKED) }
        await { api.taste.first { it.signals > taste0.signals } }
        val scoreAfter = await { api.explain(sibling) }
        assertTrue("liking ${liked.key} should lift ${sibling.key}: ${scoreBefore.score} -> ${scoreAfter.score}", scoreAfter.score > scoreBefore.score)
        assertTrue(
            scoreAfter.reasons.any { it == WorkReason.YOU_LIKED_SIMILAR || it == WorkReason.LOVED_COMPOSER },
        )
        assertEquals(DiscoveryAction.LIKED, await { api.feedbackState.first { liked.key in it } }[liked.key])
    }

    @Test fun copyrightAndAttributionArePresent() {
        seed()
        val bach = catalogWork("Passacaglia in C minor, BWV 582 (Bach, Johann Sebastian)")
        val info = api.copyright(bach)
        assertEquals(CopyrightStatus.PUBLIC_DOMAIN, info.eu)
        assertEquals(CopyrightStatus.PUBLIC_DOMAIN, info.us)
        assertEquals(1750, info.composerDied)
        // A composer who died recently is not public domain in the EU yet (life + 70 years).
        assertTrue(api.copyright(bach.copy(composer = "Recent, Someone", died = 1990)).eu != CopyrightStatus.PUBLIC_DOMAIN)
        assertTrue(await { api.catalog.first() }.all { api.copyright(it).let { c -> c.composerDied == it.died } })
        val attribution = await { api.attribution.first() }
        assertTrue(attribution, "IMSLP" in attribution && "CC BY-SA" in attribution)
    }

    @Test fun searchStaysOfflineAndNeverCallsTheNetworkWhenNotAllowed() {
        seed()
        // The app's engine: online search requested, but the online catalog is off.
        val local = await { api.search(DiscoveryFilter(query = "franck"), online = false) }
        assertEquals(OnlineStatus.NOT_REQUESTED, local.online)
        assertTrue(local.results.isNotEmpty() && local.results.all { "Franck" in it.work.composer })
        assertEquals(OnlineStatus.DISABLED, await { api.search(DiscoveryFilter(query = "franck"), online = true) }.online)

        // A second engine over the same data with a transport that counts (and refuses) requests.
        val calls = AtomicInteger()
        val client = ImslpClient(transport = { _, _ -> calls.incrementAndGet(); error("no network in tests") })
        val context = ApplicationProvider.getApplicationContext<RepertoireApp>()
        val repo = DiscoveryRepository(
            db = container.db, settings = container.settings, repertoire = container.repertoire, time = container.time,
            scope = container.appScope,
            catalogLoader = { context.assets.open("catalog/works.json").use { it.readBytes().toString(Charsets.UTF_8) } },
            client = client,
        )
        val offline = await { repo.search(DiscoveryFilter(query = "toccata"), online = false) }
        assertTrue(offline.results.isNotEmpty())
        assertEquals(OnlineStatus.DISABLED, await { repo.search(DiscoveryFilter(query = "toccata"), online = true) }.online)
        val live = CatalogWork(
            key = "Some Live Work (Nobody, Anybody)", title = "Some Live Work", composer = "Nobody, Anybody",
            difficulty = offline.results.first().work.difficulty, source = hu.voxbenedicta.repertoire.domain.discovery.WorkSource.IMSLP_LIVE,
        )
        assertEquals(live, await { repo.details(live) })
        assertEquals(0, calls.get())
        assertEquals(0, client.requests)
    }

    // ---- the real screen ---------------------------------------------------------------------

    private fun settle(rounds: Int = 3) {
        repeat(rounds) {
            Thread.sleep(250)
            shadowOf(android.os.Looper.getMainLooper()).idle()
            rule.waitForIdle()
        }
    }

    private fun showScreen(settings: AppSettings = base, detail: WorkRecommendation? = null, shelf: String? = null) {
        // Warm the shared model so the first frame already has every shelf.
        DiscoveryShelf.entries.forEach { shelf(it) }
        rule.setContent {
            val s by container.settings.settings.collectAsStateWithLifecycle()
            RepertoireTheme(s) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    val nav = rememberNavController()
                    GameBackground { MusicDiscoveryScreen(Navigator(nav), shelf = shelf, initialDetail = detail) }
                }
            }
        }
        rule.mainClock.advanceTimeBy(1500)
        settle()
        rule.waitUntil(10_000) {
            runCatching { rule.onNodeWithTag("shelf:" + (shelf ?: "FOR_YOU")).assertExists() }.isSuccess || detail != null
        }
        settle()
    }

    private fun shot(name: String) = rule.onRoot().captureRoboImage("build/screenshots/v3/mdi_$name.png")

    @Test fun realScreenDark() {
        seed()
        showScreen()
        shot("01_explore_dark")
        rule.onNodeWithTag("musicDiscovery").performScrollToNode(hasTestTag("shelf:TRANSCRIPTIONS"))
        settle()
        shot("02_explore_transcriptions")
    }

    @Test fun realScreenLightWorld() {
        seed(base.copy(themeMode = ThemeMode.LIGHT, themeKey = "golden_cathedral"))
        showScreen(shelf = "HIDDEN_GEMS")
        settle(4)
        shot("03_explore_light_cathedral")
    }

    @Test
    @Config(qualifiers = "hu-w360dp-h800dp-xxhdpi")
    fun realScreenHungarianLargeText() {
        seed(base.copy(textScale = 1.3f))
        showScreen()
        shot("04_hu_explore_large")
    }

    @Test fun organWorkDetailAndAdd() {
        seed()
        val work = catalogWork("Passacaglia in C minor, BWV 582 (Bach, Johann Sebastian)")
        assertTrue(work.isOrganOriginal)
        val rec = await { api.explain(work) }
        assertTrue(rec.reasons.isNotEmpty())
        showScreen(detail = rec)
        shot("05_detail_organ")
        rule.onNodeWithTag("addWork").performClick()
        rule.waitUntil(10_000) { container.overview.value.pieces.any { it.sourceUrl == work.imslpUrl } }
        settle()
        rule.onNodeWithTag("added").assertExists()
        await { api.inRepertoire.first { work.key in it } }
    }

    @Test fun transcriptionDetail() {
        seed(base.copy(themeKey = "midnight_observatory"))
        val work = await { api.catalog.first() }.first { !it.isOrganOriginal && it.transcription != null && it.key.contains("BWV 1004") }
        val rec = await { api.explain(work) }
        assertTrue(WorkReason.TRANSCRIPTION_FITS in rec.reasons)
        showScreen(detail = rec)
        shot("06_detail_transcription")
        rule.onNodeWithTag("workDetail").performTouchInput { swipeUp(durationMillis = 300) }
        settle()
        shot("07_detail_transcription_scrolled")
        assertNotNull(rec.work.transcription)
    }

    // ---- entry points --------------------------------------------------------------------------

    /** Home portal, Repertoire banner, Settings section and the practice-ideas card all reach Music Discovery. */
    @Test fun entryPointsOpenMusicDiscovery() {
        seed()
        var screen by androidx.compose.runtime.mutableStateOf(0)
        val screens: List<@androidx.compose.runtime.Composable (Navigator) -> Unit> = listOf(
            { hu.voxbenedicta.repertoire.feature.home.HomeScreen(it) },
            { hu.voxbenedicta.repertoire.feature.repertoire.RepertoireScreen(it) },
            { hu.voxbenedicta.repertoire.feature.settings.SettingsScreen(it) },
            { hu.voxbenedicta.repertoire.feature.engage.DiscoveryScreen(it) },
        )
        rule.setContent {
            val s by container.settings.settings.collectAsStateWithLifecycle()
            RepertoireTheme(s) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    androidx.compose.runtime.key(screen) {
                        val nav = rememberNavController()
                        NavHost(nav, "start") {
                            composable("start") { GameBackground { screens[screen](Navigator(nav)) } }
                            composable(
                                hu.voxbenedicta.repertoire.navigation.Routes.MUSIC_DISCOVERY,
                                arguments = listOf(androidx.navigation.navArgument("shelf") { type = androidx.navigation.NavType.StringType; defaultValue = "" }),
                            ) { Box(Modifier.fillMaxSize().testTag("md_reached")) }
                        }
                    }
                }
            }
        }
        val entries = listOf("portal_discovery", "repertoire_music_discovery", "settings_music_discovery", "ideas_music_discovery")
        entries.forEachIndexed { i, tag ->
            screen = i
            rule.mainClock.advanceTimeBy(1500)
            settle()
            val lazy = rule.onAllNodes(androidx.compose.ui.test.hasScrollToNodeAction()).fetchSemanticsNodes().isNotEmpty()
            if (lazy) rule.onAllNodes(androidx.compose.ui.test.hasScrollToNodeAction())[0].performScrollToNode(hasTestTag(tag))
            else rule.onNodeWithTag(tag).performScrollTo()
            settle()
            rule.onNodeWithTag(tag).performClick()
            rule.mainClock.advanceTimeBy(1500)
            settle()
            rule.onNodeWithTag("md_reached").assertExists("$tag did not open Music Discovery")
        }
    }
}
