package hu.voxbenedicta.repertoire.v5

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.RepertoireApp
import hu.voxbenedicta.repertoire.domain.engage.Collections
import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.domain.engage.PieceSessionDelta
import hu.voxbenedicta.repertoire.domain.engage.Rarity
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.engage.SessionOrigin
import hu.voxbenedicta.repertoire.domain.engage.SessionReport
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.progress.ProgressCommand
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.VisualQuality
import hu.voxbenedicta.repertoire.domain.xp.LevelSystem
import hu.voxbenedicta.repertoire.feature.engage.RewardBeat
import hu.voxbenedicta.repertoire.feature.engage.rewardBeats
import hu.voxbenedicta.repertoire.feature.home.DemoData
import hu.voxbenedicta.repertoire.ui.celebration.Celebration
import hu.voxbenedicta.repertoire.ui.celebration.CelebrationCenter
import hu.voxbenedicta.repertoire.ui.celebration.CelebrationHost
import hu.voxbenedicta.repertoire.ui.celebration.CompletionStyle
import hu.voxbenedicta.repertoire.ui.celebration.Finale
import hu.voxbenedicta.repertoire.ui.cosmos.CosmosBackdrop
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import hu.voxbenedicta.repertoire.util.SoundFx
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * 5.0 cycle 4: the finale of a finished piece, staged in the style of its era. Key stills
 * always; full frame sequences for the videos when asked (app/build/record_frames).
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w360dp-h640dp-xhdpi")
class FinaleTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    // ───────────────────────── the rules ─────────────────────────

    @Test
    fun eachEraIsStagedAsItSounds() {
        val sound = mapOf(
            CompletionStyle.BAROQUE to SoundFx.Kind.PIECE_BAROQUE,
            CompletionStyle.CLASSICAL to SoundFx.Kind.PIECE_CLASSICAL,
            CompletionStyle.ROMANTIC to SoundFx.Kind.PIECE_ROMANTIC,
            CompletionStyle.MODERN to SoundFx.Kind.PIECE_MODERN,
            CompletionStyle.FILM to SoundFx.Kind.PIECE_FILM,
        )
        for (era in Era.entries + listOf(null)) {
            assertEquals("$era", sound.getValue(CompletionStyle.of(era)), SoundFx.completionKind(era))
        }
        // A Bach fugue is not a Romantic organ symphony, and neither is a film score.
        val styles = setOf(CompletionStyle.of(Era.BAROQUE), CompletionStyle.of(Era.ROMANTIC), CompletionStyle.of(Era.CONTEMPORARY))
        assertEquals(3, styles.size)
    }

    @Test
    fun barsLightInTheirEraOrder() {
        for (style in CompletionStyle.entries) {
            for (n in listOf(1, 2, 7, 37, 144)) {
                val o = Finale.order(style, n, Finale.columns(n), seed = 5)
                assertEquals(n, o.size)
                assertTrue("$style $n", o.all { it >= 0f && it < 1f })
            }
        }
        // Baroque: four voices enter one after another, each running on from its entry.
        val fugue = Finale.order(CompletionStyle.BAROQUE, 16, 8, 0)
        assertEquals(listOf(0f, 0.18f, 0.36f, 0.54f), listOf(fugue[0], fugue[4], fugue[8], fugue[12]).map { Math.round(it * 100) / 100f })
        assertTrue((0 until 3).all { fugue[it] < fugue[it + 1] })
        // Classical: both ends first, meeting in the middle, in perfect symmetry.
        val balance = Finale.order(CompletionStyle.CLASSICAL, 9, 9, 0)
        assertEquals(0f, balance[0])
        assertEquals(0f, balance[8])
        assertTrue((0 until 9).all { balance[it] == balance[8 - it] })
        assertEquals(balance.max(), balance[4])
        // Romantic: one swell from the first bar to the last.
        val swell = Finale.order(CompletionStyle.ROMANTIC, 30, 10, 0)
        assertTrue((0 until 29).all { swell[it] <= swell[it + 1] })
        // Modern: chance, but the same chance for the same piece.
        val chance = Finale.order(CompletionStyle.MODERN, 40, 10, 7)
        assertEquals(40, chance.toSet().size)
        assertTrue(chance.contentEquals(Finale.order(CompletionStyle.MODERN, 40, 10, 7)))
        assertTrue(!chance.contentEquals(Finale.order(CompletionStyle.MODERN, 40, 10, 8)))
        assertTrue("not in reading order", (0 until 39).any { chance[it] > chance[it + 1] })
        // Film: a scanner passes column by column.
        val scan = Finale.order(CompletionStyle.FILM, 12, 4, 0)
        assertTrue((0 until 8).all { scan[it] == scan[it + 4] })
        assertTrue((0 until 3).all { scan[it] < scan[it + 1] })
    }

    @Test
    fun theEightMomentsFollowEachOther() {
        val moments = listOf(1000f, 2300f, 3200f, 3900f, 4500f, 5000f, 5700f, 6500f).map { Finale.stage(it) }
        assertEquals((1..8).toList(), moments)
    }

    @Test
    fun theDateRollsIntoPlace() {
        val text = "Completed on December 3, 2026"
        assertEquals(text, Finale.roll(text, 1f))
        val rolling = Finale.roll(text, 0.2f)
        assertEquals(text.length, rolling.length)
        assertNotEquals(text, rolling)
        assertTrue("only the digits roll", text.indices.all { text[it].isDigit() || text[it] == rolling[it] })
    }

    @Test
    fun theStageShowsTheRealBars() {
        seed()
        val piece = container.overview.value.pieces.first { it.totalBars in 2..143 }
        val cells = Finale.cells(piece)
        assertEquals(piece.totalBars, cells.size)
        assertTrue((0 until piece.totalBars).all { cells[it] == piece.progress.bars[it] })
        val long = piece.copy(totalBars = 300, progress = hu.voxbenedicta.repertoire.domain.model.PieceProgress.empty(300))
        assertEquals(Finale.MAX_CELLS, Finale.cells(long).size)
    }

    @Test
    fun aFinishedPieceTakesTheStageFromItsMilestoneAndItsCard() {
        seed()
        val piece = container.overview.value.pieces.filter { !it.stats.isFullyLearned && it.stats.learnedFraction > 0.3f }.minBy { it.totalBars }
        val center = CelebrationCenter()
        val got = mutableListOf<Celebration>()
        val job = CoroutineScope(Dispatchers.Unconfined).launch { center.events.collect { got += it } }
        val result = runBlocking { container.repertoire.apply(piece.id, ProgressCommand.SetBars((0 until piece.totalBars).toList(), BarState.LEARNED)) }!!
        assertTrue(CelebrationCenter.COMPLETE in result.newPieceMilestones)
        val before = Collections.cardRarity(CelebrationCenter.pieceBefore(result))
        val after = Collections.cardRarity(result.piece)
        val place = CelebrationCenter.galleryPlace(result.piece, container.overview.value.pieces)
        center.onChange(result, before, after, place)
        job.cancel()
        val finale = got.filterIsInstance<Celebration.PieceCompleted>().single()
        assertEquals(Rarity.COMMON, finale.from)
        assertEquals(Rarity.RARE, finale.to)
        assertEquals(result.piece.completedAt, finale.completedAt)
        val finishedBefore = container.overview.value.pieces.count { it.id != piece.id && !it.archived && it.completedAt != null }
        assertEquals(finishedBefore + 1, finale.place)
        assertTrue("the finale holds the 100 % milestone", got.none { it is Celebration.Milestone })
        assertTrue("and the card's transformation", got.none { it is Celebration.CardEvolved })
        assertTrue(got.first() is Celebration.XpGain)
    }

    @Test
    fun aSessionThatFinishesAPieceEndsWithItsFinale() {
        seed()
        val p = container.overview.value.pieces.first { it.stats.isFullyLearned }
        val lv = LevelSystem.levelFor(container.overview.value.totalXp)
        val delta = PieceSessionDelta(
            pieceId = p.id, seconds = 1200, totalBars = p.totalBars,
            learnedBefore = p.totalBars - 3, learnedAfter = p.totalBars, stableBefore = 0, stableAfter = 0,
            newLearned = 3, newStable = 0, newPerformance = 0, newStableTransitions = 0,
            rarityBefore = Rarity.COMMON, rarityAfter = Rarity.RARE, newlyLearnedBars = listOf(0, 1, 2), progressBefore = null,
        )
        val report = SessionReport(
            9100, SessionMode.FLOW, SessionOrigin.SELF, 1200, listOf(delta), 0, 3, 0, 0, 0, 40, lv, lv,
            milestones = listOf(p.id to 90, p.id to 100), achievements = emptyList(), saved = true,
        )
        // The reward ceremony leaves the finished piece to its finale.
        assertTrue(rewardBeats(report).none { it is RewardBeat.Milestone })
        val center = CelebrationCenter()
        val got = mutableListOf<Celebration>()
        val job = CoroutineScope(Dispatchers.Unconfined).launch { center.events.collect { got += it } }
        center.onSessionClosed(report, mapOf(p.id to p)) { 4 }
        job.cancel()
        val finale = got.filterIsInstance<Celebration.PieceCompleted>().single()
        assertEquals(p.id, finale.piece.id)
        assertEquals(Rarity.COMMON, finale.from)
        assertEquals(Rarity.RARE, finale.to)
        assertEquals(4, finale.place)
    }

    // ───────────────────────── on screen ─────────────────────────

    private fun seed(settings: AppSettings = AppSettings(hapticsEnabled = false, soundsEnabled = false)) {
        container.settings.replace(settings)
        runBlocking {
            container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
            container.repertoire.reconcileAchievements()
        }
        rule.waitUntil(10_000) { container.overview.value.pieces.isNotEmpty() }
    }

    private fun stage(settings: AppSettings) {
        seed(settings)
        rule.mainClock.autoAdvance = false
        rule.setContent {
            RepertoireTheme(settings) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    CosmosBackdrop {
                        Box(Modifier.fillMaxSize()) { CelebrationHost(container.celebrations.events) }
                    }
                }
            }
        }
        rule.mainClock.advanceTimeBy(500)
    }

    /** A demo piece, finished for real through the repository: its bars, states and date are true. */
    private fun finished(match: (Piece) -> Boolean): Piece {
        val p = container.overview.value.pieces.filter { !it.stats.isFullyLearned && it.totalBars > 0 }.first(match)
        return runBlocking { container.repertoire.apply(p.id, ProgressCommand.SetBars((0 until p.totalBars).toList(), BarState.LEARNED)) }!!.piece
    }

    private val dir = "build/screenshots/v5/finale"
    private val recordFrames: Boolean get() = File("build/record_frames").exists()

    /** Advances [ms] in 32 ms frames, writing every frame when recording and the key stills always. */
    private fun film(name: String, ms: Int, keys: Map<Int, String> = emptyMap()) {
        File("$dir/frames/$name").mkdirs()
        val frames = ms / 32
        for (f in 0 until frames) {
            rule.mainClock.advanceTimeBy(32)
            val key = keys[f]?.let { "$dir/${name}_$it.png" }
            if (recordFrames) {
                val frame = "$dir/frames/$name/f%03d.png".format(f)
                rule.onRoot().captureRoboImage(frame)
                if (key != null) File(frame).copyTo(File(key), overwrite = true)
            } else if (key != null) {
                rule.onRoot().captureRoboImage(key)
            }
        }
    }

    private val high = AppSettings(visualQuality = VisualQuality.HIGH, hapticsEnabled = false, soundsEnabled = false)

    /** The eight moments, each at its key frame (32 ms per frame). */
    private val moments = mapOf(
        37 to "1_bars", 78 to "2_constellation", 100 to "3_wave", 125 to "4_trophy",
        150 to "5_card", 172 to "6_name", 190 to "7_date", 203 to "8_gallery", 232 to "9_done",
    )

    @Test
    fun aBaroqueFinaleInEightMoments() {
        stage(high)
        val bach = finished { it.era == Era.BAROQUE }
        val c = container.celebrations
        c.emit(Celebration.PieceCompleted(c.nextId(), bach, Rarity.COMMON, Rarity.RARE, bach.completedAt!!, 5))
        film("finale_baroque", 7500, moments)
        rule.onNodeWithTag("finale_style_baroque", useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("finale_composer", useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("finale_date", useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("finale_gallery", useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("finale_skip", useUnmergedTree = true).assertDoesNotExist()
        // It waits for the musician; a tap closes it.
        rule.mainClock.advanceTimeBy(5000)
        rule.onNodeWithTag("piece_finale", useUnmergedTree = true).performClick()
        rule.mainClock.advanceTimeBy(300)
        rule.onNodeWithTag("piece_finale", useUnmergedTree = true).assertDoesNotExist()
    }

    @Test
    fun aFilmScoreFinale() {
        stage(high)
        val piece = finished { it.era == Era.ROMANTIC }.copy(composer = "Hans Zimmer", title = "Interstellar", movement = "First Step", era = Era.CONTEMPORARY)
        val c = container.celebrations
        c.emit(Celebration.PieceCompleted(c.nextId(), piece, Rarity.COMMON, Rarity.RARE, piece.completedAt!!, 2))
        film("finale_film", 7500, moments)
        rule.onNodeWithTag("finale_style_film", useUnmergedTree = true).assertExists()
    }

    @Test
    fun everyEraStagesItsOwnFinaleAndEachCanBeSkipped() {
        stage(high)
        val base = finished { it.era == Era.ROMANTIC }
        val cast = listOf(
            CompletionStyle.BAROQUE to base.copy(composer = "Johann Sebastian Bach", title = "Fuge g-Moll", movement = "BWV 578", era = Era.BAROQUE),
            CompletionStyle.CLASSICAL to base.copy(composer = "Wolfgang Amadeus Mozart", title = "Fantasie f-Moll", movement = "KV 608", era = Era.CLASSICAL),
            CompletionStyle.ROMANTIC to base,
            CompletionStyle.MODERN to base.copy(composer = "Olivier Messiaen", title = "Apparition de l'église éternelle", movement = "", era = Era.MODERN),
            CompletionStyle.FILM to base.copy(composer = "Hans Zimmer", title = "Interstellar", movement = "First Step", era = Era.CONTEMPORARY),
        )
        val c = container.celebrations
        for ((style, piece) in cast) {
            val key = style.name.lowercase()
            c.emit(Celebration.PieceCompleted(c.nextId(), piece, Rarity.COMMON, Rarity.RARE, piece.completedAt!!, 3))
            rule.mainClock.advanceTimeBy(1300)
            rule.onRoot().captureRoboImage("$dir/era_${key}_1_bars.png")
            rule.mainClock.advanceTimeBy(1950)
            rule.onRoot().captureRoboImage("$dir/era_${key}_2_wave.png")
            rule.mainClock.advanceTimeBy(800)
            rule.onRoot().captureRoboImage("$dir/era_${key}_3_trophy.png")
            // Skip: straight to the finished picture.
            rule.onNodeWithTag("finale_skip", useUnmergedTree = true).performClick()
            rule.mainClock.advanceTimeBy(400)
            rule.onNodeWithTag("finale_style_$key", useUnmergedTree = true).assertExists()
            rule.onNodeWithTag("finale_skip", useUnmergedTree = true).assertDoesNotExist()
            rule.onRoot().captureRoboImage("$dir/era_${key}_4_done.png")
            rule.onNodeWithTag("piece_finale", useUnmergedTree = true).performClick()
            rule.mainClock.advanceTimeBy(300)
            rule.onNodeWithTag("piece_finale", useUnmergedTree = true).assertDoesNotExist()
        }
    }

    @Test
    fun ecoShowsTheFinishedPieceAtOnce() {
        stage(AppSettings(visualQuality = VisualQuality.CALM, hapticsEnabled = false, soundsEnabled = false))
        val piece = finished { it.era == Era.BAROQUE }
        val c = container.celebrations
        c.emit(Celebration.PieceCompleted(c.nextId(), piece, Rarity.COMMON, Rarity.RARE, piece.completedAt!!, 1))
        rule.mainClock.advanceTimeBy(900)
        rule.onNodeWithTag("finale_skip", useUnmergedTree = true).assertDoesNotExist()
        rule.onNodeWithTag("finale_composer", useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("finale_gallery", useUnmergedTree = true).assertExists()
        rule.onRoot().captureRoboImage("$dir/eco_finale.png")
        // Nothing animates in the calm profile: let the clock run on its own, as on a device.
        rule.mainClock.autoAdvance = true
        rule.onNodeWithTag("piece_finale", useUnmergedTree = true).performClick()
        rule.waitForIdle()
        rule.onNodeWithTag("piece_finale", useUnmergedTree = true).assertDoesNotExist()
    }
}
