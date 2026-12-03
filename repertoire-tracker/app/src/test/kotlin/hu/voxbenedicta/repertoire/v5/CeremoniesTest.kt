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
import hu.voxbenedicta.repertoire.domain.engage.Rarity
import hu.voxbenedicta.repertoire.domain.engage.Unlockable
import hu.voxbenedicta.repertoire.domain.milestone.Achievement
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.progress.ProgressCommand
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.VisualQuality
import hu.voxbenedicta.repertoire.domain.xp.Ascension
import hu.voxbenedicta.repertoire.feature.home.DemoData
import hu.voxbenedicta.repertoire.ui.cards.GyroFilter
import hu.voxbenedicta.repertoire.ui.celebration.Celebration
import hu.voxbenedicta.repertoire.ui.celebration.CelebrationCenter
import hu.voxbenedicta.repertoire.ui.celebration.CelebrationHost
import hu.voxbenedicta.repertoire.ui.celebration.WorldGate
import hu.voxbenedicta.repertoire.ui.cosmos.CosmosBackdrop
import hu.voxbenedicta.repertoire.ui.cosmos.Worlds
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import kotlin.math.abs

/**
 * 5.0 cycle 3: level-ups in three degrees, a card's ascension and a world's seven-beat
 * entrance. Key stills always; full frame sequences for the videos when asked
 * (app/build/record_frames).
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w360dp-h640dp-xhdpi")
class CeremoniesTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    // ───────────────────────── the rules ─────────────────────────

    @Test
    fun levelUpsComeInThreeDegrees() {
        assertEquals(Ascension.LEVEL, Ascension.of(6, 7))
        assertEquals(Ascension.RANK, Ascension.of(4, 5))
        assertEquals(Ascension.RANK, Ascension.of(8, 12))
        assertEquals(Ascension.LEGENDARY, Ascension.of(49, 50))
        assertEquals(Ascension.LEGENDARY, Ascension.of(99, 100))
        assertEquals(Ascension.LEVEL, Ascension.of(51, 52))
        assertNull(Ascension.of(5, 5))
        assertEquals(Ascension.RANK, Celebration.LevelUp(1, 10, 9).ascension)
    }

    @Test
    fun worldsOpenOnlyWhenTheyAreEarned() {
        assertEquals(listOf(Unlockable.THEME_ENCHANTED_FOREST), Unlockable.newlyUnlockedWorlds(4, 5, emptyList()))
        assertEquals(listOf(Unlockable.THEME_COSMIC_SYMPHONY, Unlockable.THEME_GOLDEN_CATHEDRAL), Unlockable.newlyUnlockedWorlds(9, 21, emptyList()))
        assertEquals(listOf(Unlockable.THEME_ARCANE_MANUSCRIPT), Unlockable.newlyUnlockedWorlds(3, 3, listOf(Achievement.FIRST_STABLE_PIECE)))
        assertEquals(listOf(Unlockable.THEME_SACRED_RESONANCE), Unlockable.newlyUnlockedWorlds(3, 3, listOf(Achievement.FIRST_PERFORMANCE_PIECE)))
        assertTrue(Unlockable.newlyUnlockedWorlds(1, 4, emptyList()).isEmpty())
        assertTrue("frames are not worlds", Unlockable.newlyUnlockedWorlds(1, 30, emptyList()).all { it.name.startsWith("THEME_") })
    }

    @Test
    fun aCardAscendsOnlyToAHigherRarity() {
        assertNull("the first common card passes quietly", CelebrationCenter.cardEvolution(null, Rarity.COMMON))
        assertEquals(Rarity.RARE, CelebrationCenter.cardEvolution(Rarity.COMMON, Rarity.RARE))
        assertEquals(Rarity.EPIC, CelebrationCenter.cardEvolution(null, Rarity.EPIC))
        assertNull(CelebrationCenter.cardEvolution(Rarity.EPIC, Rarity.RARE))
        assertNull(CelebrationCenter.cardEvolution(Rarity.EPIC, Rarity.EPIC))
    }

    @Test
    fun theSevenBeatsFollowEachOther() {
        val beats = listOf(100f, 800f, 2000f, 3300f, 4100f, 5000f, 5600f).map { WorldGate.beat(it) }
        assertEquals(listOf(1, 2, 3, 4, 5, 6, 7), beats)
    }

    @Test
    fun gyroTiltAnswersToMovementNotToTheRestingAngle() {
        val f = GyroFilter()
        // Held at an angle: no tilt.
        repeat(20) { f.next(2f, 7f) }
        val still = f.next(2f, 7f)
        assertTrue(abs(still.x) < 0.5f && abs(still.y) < 0.5f)
        // A quick turn: the card follows, within limits.
        var moved = still
        repeat(6) { moved = f.next(6f, 7f) }
        assertTrue(abs(moved.y) > 3f)
        assertTrue(abs(moved.y) <= 12f)
        // Held there: the card settles back.
        repeat(400) { moved = f.next(6f, 7f) }
        assertTrue(abs(moved.y) < 1f)
    }

    @Test
    fun aRisingCardAnnouncesItselfAndNotTheMilestone() {
        seed()
        // Learned and stable throughout, not yet ready to perform: an epic card.
        val piece = container.overview.value.pieces.first { it.stats.isFullyStable && !it.stats.isPerformanceReady }
        val center = CelebrationCenter()
        val got = mutableListOf<Celebration>()
        val job = CoroutineScope(Dispatchers.Unconfined).launch { center.events.collect { got += it } }
        val result = runBlocking { container.repertoire.apply(piece.id, ProgressCommand.SetBars((0 until piece.totalBars).toList(), BarState.PERFORMANCE_READY)) }!!
        val before = hu.voxbenedicta.repertoire.domain.engage.Collections.cardRarity(CelebrationCenter.pieceBefore(result))
        val after = hu.voxbenedicta.repertoire.domain.engage.Collections.cardRarity(result.piece)
        assertEquals(piece.stats.stable, CelebrationCenter.pieceBefore(result).stats.stable)
        center.onChange(result, before, after)
        job.cancel()
        assertTrue(got.any { it is Celebration.CardEvolved && it.from == Rarity.EPIC && it.to >= Rarity.LEGENDARY })
        assertTrue("the piece was finished long ago", got.none { it is Celebration.PieceCompleted })
        assertTrue(got.none { it is Celebration.Milestone })
        assertTrue(got.first() is Celebration.XpGain)
    }

    // ───────────────────────── on screen ─────────────────────────

    private fun seed(settings: AppSettings = AppSettings(hapticsEnabled = false, soundsEnabled = false)) {
        container.settings.replace(settings)
        runBlocking {
            container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
            // As the app does after a restore: history earns its trophies silently.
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

    private val dir = "build/screenshots/v5/ceremonies"
    private val recordFrames: Boolean get() = File("build/record_frames").exists()

    /**
     * Advances [ms] in 32 ms frames (exactly two 16 ms vsyncs: the test clock rounds any other
     * step up to whole frames), writing every frame when recording and the key stills always.
     */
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

    @Test
    fun levelUpRankUpAndLegendary() {
        stage(high)
        val c = container.celebrations
        c.emit(Celebration.LevelUp(c.nextId(), 7, 6))
        film("level_1_level", 2400, mapOf(24 to "a_forming", 60 to "b_done"))
        rule.onNodeWithTag("ascension_level", useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("ascension_sky", useUnmergedTree = true).assertDoesNotExist()
        rule.onNodeWithTag("celebration", useUnmergedTree = true).performClick()
        rule.mainClock.advanceTimeBy(300)

        c.emit(Celebration.LevelUp(c.nextId(), 10, 9))
        film("level_2_rank", 2600, mapOf(24 to "a_forming", 66 to "b_done"))
        rule.onNodeWithTag("ascension_rank", useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("ascension_sky", useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("celebration", useUnmergedTree = true).performClick()
        rule.mainClock.advanceTimeBy(300)

        c.emit(Celebration.LevelUp(c.nextId(), 50, 49))
        film("level_3_legendary", 2800, mapOf(26 to "a_flood", 72 to "b_done"))
        rule.onNodeWithTag("ascension_legendary", useUnmergedTree = true).assertExists()
        // It leaves on its own.
        rule.mainClock.advanceTimeBy(6000)
        rule.onNodeWithTag("celebration", useUnmergedTree = true).assertDoesNotExist()
    }

    @Test
    fun aCardTransformsIntoItsNewRarity() {
        stage(high)
        val piece = container.overview.value.pieces.first()
        val c = container.celebrations
        c.emit(Celebration.CardEvolved(c.nextId(), piece, Rarity.EPIC, Rarity.LEGENDARY))
        film("card_evolution", 3000, mapOf(12 to "a_charge", 34 to "b_flash", 50 to "c_reveal", 88 to "d_done"))
        rule.onNodeWithTag("card_evolution", useUnmergedTree = true).assertExists()
    }

    @Test
    fun aWorldOpensInSevenBeatsAndCanBeEntered() {
        stage(high)
        val c = container.celebrations
        c.emit(Celebration.WorldUnlocked(c.nextId(), Unlockable.THEME_GOLDEN_CATHEDRAL, 20, null))
        film(
            "world_golden_cathedral", 6000,
            mapOf(12 to "1_darken", 34 to "2_symbol", 75 to "3_gate", 108 to "4_passage", 130 to "5_reveal", 153 to "6_name", 182 to "7_door"),
        )
        rule.onNodeWithTag("world_unlock_name", useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("world_unlock_reason", useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("world_unlock_enter", useUnmergedTree = true).performClick()
        rule.mainClock.advanceTimeBy(200)
        rule.waitUntil(5_000) { container.settings.settings.value.themeKey == "golden_cathedral" }
        rule.onNodeWithTag("world_unlock", useUnmergedTree = true).assertDoesNotExist()
    }

    @Test
    fun everyWorldBuildsItsOwnGateAndCanBeSkipped() {
        stage(high)
        val c = container.celebrations
        for (w in Worlds.ALL) {
            c.emit(Celebration.WorldUnlocked(c.nextId(), w.theme, w.theme.requiredLevel, w.theme.requiredAchievement))
            rule.mainClock.advanceTimeBy(2700)
            rule.onRoot().captureRoboImage("$dir/gate_${w.theme.key}.png")
            // Skip: straight to the name and the way in.
            rule.onNodeWithTag("world_unlock_skip", useUnmergedTree = true).performClick()
            rule.mainClock.advanceTimeBy(1500)
            rule.onNodeWithTag("world_unlock_name", useUnmergedTree = true).assertExists()
            rule.onNodeWithTag("world_unlock_later", useUnmergedTree = true).performClick()
            rule.mainClock.advanceTimeBy(300)
            rule.onNodeWithTag("world_unlock", useUnmergedTree = true).assertDoesNotExist()
        }
    }

    @Test
    fun backClosesTheCeremonyNotTheScreenBeneath() {
        stage(high)
        val c = container.celebrations
        c.emit(Celebration.LevelUp(c.nextId(), 7, 6))
        rule.mainClock.advanceTimeBy(800)
        rule.onNodeWithTag("celebration", useUnmergedTree = true).assertExists()
        // The sky keeps moving, so the clock stays in the test's hands.
        rule.activityRule.scenario.onActivity { it.onBackPressedDispatcher.onBackPressed() }
        rule.mainClock.advanceTimeBy(600)
        rule.onNodeWithTag("celebration", useUnmergedTree = true).assertDoesNotExist()
        assertTrue("the screen stays", !rule.activity.isFinishing)
    }

    @Test
    fun ecoShowsTheNewWorldWithoutTheJourney() {
        stage(AppSettings(visualQuality = VisualQuality.CALM, hapticsEnabled = false, soundsEnabled = false))
        val c = container.celebrations
        c.emit(Celebration.WorldUnlocked(c.nextId(), Unlockable.THEME_ENCHANTED_FOREST, 5, null))
        rule.mainClock.advanceTimeBy(900)
        rule.onNodeWithTag("world_unlock_skip", useUnmergedTree = true).assertDoesNotExist()
        rule.onNodeWithTag("world_unlock_enter", useUnmergedTree = true).assertExists()
        rule.onRoot().captureRoboImage("$dir/eco_world.png")
    }
}
