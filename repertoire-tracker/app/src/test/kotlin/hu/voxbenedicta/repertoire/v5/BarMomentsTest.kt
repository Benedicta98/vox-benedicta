package hu.voxbenedicta.repertoire.v5

import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.dp
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.RepertoireApp
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.LevelArray
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.progress.ProgressCommand
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.VisualQuality
import hu.voxbenedicta.repertoire.ui.barmap.BarEvent
import hu.voxbenedicta.repertoire.ui.barmap.BarEvents
import hu.voxbenedicta.repertoire.ui.barmap.BarMap
import hu.voxbenedicta.repertoire.ui.celebration.Celebration
import hu.voxbenedicta.repertoire.ui.celebration.CelebrationHost
import hu.voxbenedicta.repertoire.ui.celebration.PieceGlint
import hu.voxbenedicta.repertoire.ui.celebration.XpFlights
import hu.voxbenedicta.repertoire.ui.cosmos.CosmosBackdrop
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.feature.home.DemoData
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * 5.0 cycle 2: the micro-events of the bar map (learned, stable, bridge, stage-ready), the
 * "+XP" ribbon with the piece's small constellation and the light that flies into it.
 * Frames of each event are written for the videos (tools/video/make_videos.sh).
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w360dp-h640dp-xhdpi")
class BarMomentsTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    @After
    fun reset() = XpFlights.clear()

    // ───────────────────────── the rules (pure) ─────────────────────────

    @Test
    fun eventsAreClassifiedAndRankedByMeaning() {
        assertEquals(BarEvent.LEARNING, BarEvents.forBar(0, 1))
        assertEquals(BarEvent.LEARNED, BarEvents.forBar(0, 2))
        assertEquals(BarEvent.LEARNED, BarEvents.forBar(1, 2))
        assertEquals(BarEvent.STABLE, BarEvents.forBar(2, 3))
        assertEquals(BarEvent.PERFORMANCE_READY, BarEvents.forBar(3, 4))
        assertNull("a fall is never celebrated", BarEvents.forBar(3, 1))
        assertNull(BarEvents.forBar(2, 2))
        assertEquals(BarEvent.BRIDGE, BarEvents.forBridge(1, 2))
        assertEquals(BarEvent.BRIDGE, BarEvents.forBridge(0, 2))
        assertNull("practising a transition is not yet a bridge", BarEvents.forBridge(0, 1))
        assertNull(BarEvents.forBridge(2, 0))

        // Each event is short; the higher the meaning, the longer (and never above 1.6 s).
        val durations = BarEvent.entries.sortedBy { it.rank }.map { it.durationMs }
        assertEquals(durations.sorted(), durations)
        assertTrue(durations.all { it in 500..1600 })

        val batch = BarEvents.classify(
            prevBars = intArrayOf(0, 1, 2, 3, 0, 4),
            nextBars = LevelArray.of(2, 2, 3, 4, 1, 2),
            prevBridges = intArrayOf(0, 1, 2, 0, 0),
            nextBridges = LevelArray.of(2, 2, 2, 1, 0),
        )
        assertEquals(listOf(0, 1), batch.bars[BarEvent.LEARNED])
        assertEquals(listOf(2), batch.bars[BarEvent.STABLE])
        assertEquals(listOf(3), batch.bars[BarEvent.PERFORMANCE_READY])
        assertEquals(listOf(4), batch.bars[BarEvent.LEARNING])
        assertEquals(listOf(0, 1), batch.bridges)
        // One voice for the whole change: the most significant event.
        assertEquals(BarEvent.PERFORMANCE_READY, batch.top)
        // Light flies from the most meaningful bars first; a bar that only started sends none.
        assertEquals(listOf(3, 2, 0, 1), batch.gainBars(10))

        val bridgesOnly = BarEvents.classify(intArrayOf(2, 2), LevelArray.of(2, 2), intArrayOf(1), LevelArray.of(2))
        assertEquals(BarEvent.BRIDGE, bridgesOnly.top)
        assertTrue(BarEvents.classify(intArrayOf(2), LevelArray.of(2), intArrayOf(), LevelArray.EMPTY).isEmpty)
    }

    @Test
    fun theConstellationShinesWhereThePieceIsLearned() {
        assertEquals(5, PieceGlint.starsFor(4))
        assertEquals(11, PieceGlint.starsFor(400))
        // 10 bars, 5 stars: each star stands for two bars.
        val levels = intArrayOf(2, 2, 0, 0, 4, 4, 1, 3, 0, 0)
        val f = PieceGlint.fill(levels, 5)
        assertEquals(0.6f, f[0], 1e-4f)
        assertEquals(0f, f[1], 1e-4f)
        assertEquals(1f, f[2], 1e-4f)
        assertEquals((0.25f + 0.85f) / 2, f[3], 1e-4f)
        val g = PieceGlint(7, PieceGlint.fill(intArrayOf(0, 0, 0, 0, 0, 0, 0, 0, 0, 0), 5), f)
        assertEquals(listOf(2, 0, 3), g.ignited())
        // Two quick changes of the same piece: from the first "before" to the latest "after".
        val later = PieceGlint(7, f, PieceGlint.fill(IntArray(10) { 4 }, 5))
        val merged = PieceGlint.merge(g, later)!!
        assertEquals(0f, merged.before[2], 0f)
        assertEquals(1f, merged.after[1], 0f)
        assertEquals(later, PieceGlint.merge(PieceGlint(8, f, f), later))
    }

    @Test
    fun lightOnlyFliesWhenXpIsReallyEarned() {
        XpFlights.clear()
        // XP without learned bars on screen: nothing flies.
        XpFlights.xpEarned(now = 1_000)
        assertNull(XpFlights.flights.value)
        // Bars a moment later: now it flies.
        XpFlights.fromBars(listOf(Offset(10f, 400f), Offset(60f, 400f)), Color.Yellow, now = 1_300)
        assertEquals(2, XpFlights.flights.value!!.from.size)

        XpFlights.clear()
        // Bars first, XP within the window.
        XpFlights.fromBars(List(9) { Offset(it * 10f, 300f) }, Color.Yellow, now = 5_000)
        assertNull(XpFlights.flights.value)
        XpFlights.xpEarned(now = 5_400)
        assertEquals("at most a handful of motes", XpFlights.MAX_MOTES, XpFlights.flights.value!!.from.size)

        XpFlights.clear()
        // Bars and XP too far apart (an old change): nothing.
        XpFlights.fromBars(listOf(Offset(1f, 1f)), Color.Yellow, now = 9_000)
        XpFlights.xpEarned(now = 11_000)
        assertNull(XpFlights.flights.value)
    }

    @Test
    fun aRealChangeCarriesTheGlintAndTheLevelBar() {
        seed()
        val piece = container.overview.value.pieces.first { it.id == 3L }
        val fresh = (0 until piece.totalBars).filter { piece.progress.bars[it] == 0 }.take(3)
        assertTrue(fresh.size == 3)
        val result = runBlocking { container.repertoire.apply(piece.id, ProgressCommand.SetBars(fresh, BarState.LEARNED)) }!!
        assertTrue(result.xpGained > 0)
        val glint = PieceGlint.of(result)
        assertNotNull(glint)
        glint!!
        assertEquals(PieceGlint.starsFor(piece.totalBars), glint.stars)
        assertTrue("the stars over the learned bars gained light", glint.ignited().isNotEmpty())
        for (s in 0 until glint.stars) assertTrue(glint.after[s] >= glint.before[s])
        // Transitions only: no glint (no bar changed).
        val bridgeResult = runBlocking {
            val tr = (0 until piece.progress.totalTransitions).first { piece.progress.transitions[it] == 0 }
            container.repertoire.apply(piece.id, ProgressCommand.SetTransitions(listOf(tr), hu.voxbenedicta.repertoire.domain.model.TransitionState.STABLE))
        }
        if (bridgeResult != null) assertNull(PieceGlint.of(bridgeResult))
    }

    // ───────────────────────── the moments on screen ─────────────────────────

    private fun seed() {
        container.settings.replace(AppSettings(hapticsEnabled = false, soundsEnabled = false))
        runBlocking {
            container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
        }
        rule.waitUntil(10_000) { container.overview.value.pieces.isNotEmpty() }
    }

    private fun progressOf(levels: IntArray, bridges: IntArray = IntArray(levels.size - 1)): PieceProgress {
        val b = LevelArray.of(*levels)
        val t = LevelArray.of(*bridges)
        return PieceProgress(b, b, t, t)
    }

    /** A 24-bar study whose first rows hold every state. */
    private val start = intArrayOf(
        2, 2, 2, 3, 3, 4,
        2, 2, 1, 0, 0, 0,
        3, 3, 3, 2, 2, 2,
        0, 0, 0, 0, 0, 0,
    )

    private var progress by mutableStateOf(progressOf(start))

    private fun stage(settings: AppSettings) {
        container.settings.replace(settings)
        rule.mainClock.autoAdvance = false
        rule.setContent {
            RepertoireTheme(settings) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    CosmosBackdrop {
                        Box(Modifier.fillMaxSize()) {
                            BarMap(
                                progress = progress, selection = emptySet(), onSelectionChange = {},
                                modifier = Modifier.fillMaxSize(), tileSize = 50.dp,
                                header = { Spacer(Modifier.fillMaxWidth().height(96.dp).background(Rt.colors.surface.copy(alpha = 0f))) },
                            )
                            CelebrationHost(container.celebrations.events)
                        }
                    }
                }
            }
        }
        rule.mainClock.advanceTimeBy(600)
    }

    private val dir = "build/screenshots/v5/moments"

    /** Applies [next], announces [xp] (as the repository would) and records [frames] frames at 31.25 fps (32 ms). */
    private fun play(name: String, next: PieceProgress, xp: Int, frames: Int, keyAt: Set<Int> = emptySet()) {
        val before = progress
        progress = next
        if (xp > 0) {
            val n = PieceGlint.starsFor(next.totalBars)
            container.celebrations.emit(
                Celebration.XpGain(
                    container.celebrations.nextId(), xp, levelFrom = 0.42f, levelTo = 0.58f,
                    glint = PieceGlint(4242, PieceGlint.fill(IntArray(before.totalBars) { before.bars[it] }, n), PieceGlint.fill(IntArray(next.totalBars) { next.bars[it] }, n)),
                ),
            )
        }
        File("$dir/frames/$name").mkdirs()
        for (f in 0 until frames) {
            rule.mainClock.advanceTimeBy(32) // two whole vsyncs: other steps are rounded up
            val key = "$dir/${name}_%02d.png".format(f)
            if (recordFrames) {
                val frame = "$dir/frames/$name/f%03d.png".format(f)
                rule.onRoot().captureRoboImage(frame)
                if (f in keyAt) File(frame).copyTo(File(key), overwrite = true)
            } else if (f in keyAt) {
                rule.onRoot().captureRoboImage(key)
            }
        }
    }

    /** Full frame sequences only when asked (-Pframes / a system property); key stills always. */
    private val recordFrames: Boolean get() = System.getProperty("rt.frames") == "1" || File("build/record_frames").exists()

    private fun with(levels: IntArray, changes: Map<Int, Int>): IntArray = levels.copyOf().also { a -> changes.forEach { (i, v) -> a[i] = v } }

    @Test
    fun theFourMomentsOnTheMap() {
        seed()
        stage(AppSettings(visualQuality = VisualQuality.HIGH, hapticsEnabled = false, soundsEnabled = false))
        rule.onNodeWithTag("xp_ribbon").assertDoesNotExist()

        // 1 · Learned: two bars activate, a wave of light runs across, gold dust rises, light flies to the ribbon.
        val learned = with(start, mapOf(9 to 2, 10 to 2))
        play("1_learned", progressOf(learned), xp = 12, frames = 40, keyAt = setOf(6, 14))
        rule.onNodeWithTag("xp_ribbon").assertExists()
        rule.mainClock.advanceTimeBy(1500)

        // 2 · Stable: light converges, the bar sets like a crystal.
        val stable = with(learned, mapOf(15 to 3))
        play("2_stable", progressOf(stable), xp = 8, frames = 40, keyAt = setOf(8, 18))
        rule.mainClock.advanceTimeBy(1500)

        // 3 · Bridge: light runs from bar 13 to 14 and builds the bridge.
        val bridges = IntArray(23).also { it[12] = 2; it[13] = 2 }
        play("3_bridge", progressOf(stable, bridges), xp = 0, frames = 36, keyAt = setOf(8, 16))
        rule.mainClock.advanceTimeBy(1500)

        // 4 · Ready for the stage: rays, a pillar of light, sparks and the star crown.
        val ready = with(stable, mapOf(3 to 4))
        play("4_performance_ready", progressOf(ready, bridges), xp = 20, frames = 54, keyAt = setOf(7, 16, 34))
        rule.mainClock.advanceTimeBy(2500)
        rule.onRoot().captureRoboImage("$dir/5_after.png")
    }

    @Test
    fun ecoProfileKeepsItQuiet() {
        seed()
        stage(AppSettings(visualQuality = VisualQuality.CALM, hapticsEnabled = false, soundsEnabled = false))
        assertFalse(Fx_bursts(VisualQuality.CALM))
        play("eco_learned", progressOf(with(start, mapOf(9 to 2))), xp = 12, frames = 12, keyAt = setOf(8))
        // The ribbon still tells the XP; no light flies in Eco.
        rule.onNodeWithTag("xp_ribbon").assertExists()
        rule.onNodeWithTag("xp_flight").assertDoesNotExist()
    }

    @Test
    fun reducedMotionShowsTheResultAtOnce() {
        seed()
        stage(AppSettings(visualQuality = VisualQuality.CINEMATIC, reducedMotion = true, hapticsEnabled = false, soundsEnabled = false))
        play("reduced_learned", progressOf(with(start, mapOf(9 to 2, 10 to 2))), xp = 12, frames = 2, keyAt = setOf(1))
        rule.onNodeWithTag("xp_flight").assertDoesNotExist()
        rule.onNodeWithTag("xp_ribbon").assertExists()
    }

    private fun Fx_bursts(q: VisualQuality) =
        hu.voxbenedicta.repertoire.ui.cosmos.Fx.resolve(AppSettings(visualQuality = q), systemAnimationsOff = false, powerSave = false).bursts
}
