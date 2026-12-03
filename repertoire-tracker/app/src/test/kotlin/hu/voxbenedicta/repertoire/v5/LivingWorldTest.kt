package hu.voxbenedicta.repertoire.v5

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.dp
import androidx.navigation.compose.rememberNavController
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.RepertoireApp
import hu.voxbenedicta.repertoire.domain.model.LevelArray
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.VisualQuality
import hu.voxbenedicta.repertoire.feature.home.DemoData
import hu.voxbenedicta.repertoire.feature.universe.UniverseExplorerScreen
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.charts.ChartMotion
import hu.voxbenedicta.repertoire.ui.charts.ChartSeries
import hu.voxbenedicta.repertoire.ui.charts.ColumnChart
import hu.voxbenedicta.repertoire.ui.charts.DonutChart
import hu.voxbenedicta.repertoire.ui.charts.LineChart
import hu.voxbenedicta.repertoire.ui.charts.Slice
import hu.voxbenedicta.repertoire.ui.components.GameBackground
import hu.voxbenedicta.repertoire.ui.cosmos.CosmosBackdrop
import hu.voxbenedicta.repertoire.ui.cosmos.LocalWorldLife
import hu.voxbenedicta.repertoire.ui.cosmos.WorldLife
import hu.voxbenedicta.repertoire.ui.cosmos.Worlds
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import hu.voxbenedicta.repertoire.ui.universe.UPiece
import hu.voxbenedicta.repertoire.ui.universe.UniverseLayoutEngine
import hu.voxbenedicta.repertoire.ui.universe.composerKey
import hu.voxbenedicta.repertoire.ui.universe.composerKin
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.time.ZoneId

/**
 * 5.0 cycle 5: worlds that answer the musician's real work, a universe that ties a composer's
 * works together, and charts that draw themselves in. The rules, then the pictures.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w360dp-h640dp-xhdpi")
class LivingWorldTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    private val zone = ZoneId.of("Europe/Budapest")
    private val day = 86_400_000L
    private val now = 20_000L * day + 10 * 3_600_000L
    private val today = 20_000L

    private fun piece(id: Long, bars: Int, learnedBars: Int, completedAt: Long? = null, practiced: Long? = null, archived: Boolean = false): Piece {
        val levels = IntArray(bars) { if (it < learnedBars) 2 else 0 }
        return Piece(
            id = id, composer = "C$id", title = "T$id", totalBars = bars, startEpochDay = 0, archived = archived,
            completedAt = completedAt, lastPracticedAt = practiced,
            progress = PieceProgress(LevelArray.of(*levels), LevelArray.of(*levels), LevelArray.zeros(bars - 1), LevelArray.zeros(bars - 1)),
        )
    }

    // ───────────────────────── the rules ─────────────────────────

    @Test
    fun aWorldGrowsWithTheRealWork() {
        val nothing = WorldLife.of(listOf(piece(1, 20, 0)), 1, today, zone, now)
        val half = WorldLife.of(listOf(piece(1, 20, 10)), 1, today, zone, now)
        val all = WorldLife.of(listOf(piece(1, 20, 20)), 50, today, zone, now)
        assertTrue(nothing.glow < half.glow && half.glow < all.glow)
        assertEquals(1f, all.glow, 0.001f)
        // Archived pieces neither help nor hurt.
        val withArchive = WorldLife.of(listOf(piece(1, 20, 10), piece(2, 50, 0, archived = true)), 1, today, zone, now)
        assertEquals(half.glow, withArchive.glow, 0.0001f)
        // An empty repertoire still has a little light.
        assertTrue(WorldLife.of(emptyList(), 1, today, zone, now).glow > 0f)
        // The world's own lights: always a few, all of them at the top, never more than it has.
        assertEquals(2, WorldLife.lit(0f))
        assertEquals(WorldLife.MOTIFS, WorldLife.lit(1f))
        assertTrue(WorldLife.lit(nothing.glow) < WorldLife.lit(all.glow))
        // The air fills with the work, within the graphics profile's budget.
        assertEquals(24, WorldLife.particles(40, 0f))
        assertEquals(40, WorldLife.particles(40, 1f))
        assertEquals(0, WorldLife.particles(0, 1f))
    }

    @Test
    fun practiceTodayWakesTheWorldAndADayOffTakesNothingAway() {
        val practisedToday = WorldLife.of(listOf(piece(1, 20, 10, practiced = now - 3_600_000L)), 3, today, zone, now)
        val practisedYesterday = WorldLife.of(listOf(piece(1, 20, 10, practiced = now - day)), 3, today, zone, now)
        assertTrue(practisedToday.awake)
        assertFalse(practisedYesterday.awake)
        assertEquals("a day off dims nothing", practisedToday.glow, practisedYesterday.glow, 0.0001f)
    }

    @Test
    fun everyFinishedPieceStaysInTheSkyAsAStar() {
        val pieces = listOf(
            piece(1, 10, 10, completedAt = now - 30 * day),
            piece(2, 10, 10, completedAt = now - 2 * day),
            piece(3, 10, 6, completedAt = now - 5 * day), // slipped back since: not a star now
            piece(4, 10, 10, completedAt = now - 3 * day, archived = true),
            piece(5, 10, 10),
        )
        val life = WorldLife.of(pieces, 10, today, zone, now)
        assertEquals(2, life.memories.size)
        assertEquals("the newest first, and it is recent", listOf(true, false), life.memories.map { it.recent })
        // A piece keeps its place in the sky.
        assertEquals(life.memories, WorldLife.of(pieces, 12, today, zone, now + 1000).memories)
        for (seed in -500..500) {
            val p = WorldLife.memoryPosition(seed * 7919)
            assertTrue(p.x in 0.05f..0.95f && p.y in 0.04f..0.4f)
        }
    }

    @Test
    fun aComposersWorksFindEachOther() {
        assertEquals("bach", composerKey("J. S. Bach"))
        assertEquals(composerKey("J. S. Bach"), composerKey("Johann Sebastian Bach"))
        assertEquals("franck", composerKey("César Franck "))
        assertEquals("", composerKey("  "))
        seed()
        val ov = container.overview.value
        val todayStart = ov.todayDate.atStartOfDay(container.time.zone()).toInstant().toEpochMilli()
        val performed = runBlocking { container.engage.performedPieces.first() }
        val layout = UniverseLayoutEngine.build(ov.pieces.map { UPiece.of(it, todayStart, it.id in performed, ov.settings.bridgingEnabled) }, ov.level.level)
        val bach = ov.pieces.filter { composerKey(it.composer) == "bach" && !it.archived }.map { it.id }.sorted()
        assertEquals(2, bach.size)
        assertEquals(listOf(bach[1]), composerKin(layout.constellations, bach[0]).map { it.pieceId })
        assertTrue("a composer alone has no threads", composerKin(layout.constellations, ov.pieces.first { it.composer.contains("Franck") }.id).isEmpty())
        assertTrue(composerKin(layout.constellations, null).isEmpty())
    }

    @Test
    fun chartsDrawThemselvesInAndEndWhole() {
        assertEquals(0f, ChartMotion.columnShare(0f, 0, 7), 0f)
        assertEquals(1f, ChartMotion.columnShare(1f, 6, 7), 0f)
        assertTrue("the first column leads", ChartMotion.columnShare(0.3f, 0, 7) > ChartMotion.columnShare(0.3f, 6, 7))
        var last = -1f
        for (k in 0..20) {
            val v = ChartMotion.columnShare(k / 20f, 3, 7)
            assertTrue(v >= last); last = v
        }
        assertEquals(0f, ChartMotion.sweep(0f), 0f)
        assertEquals(360f, ChartMotion.sweep(1f), 0.001f)
        assertEquals(2f, ChartMotion.head(0.5f, 5), 0.0001f)
    }

    // ───────────────────────── on screen ─────────────────────────

    private fun seed(settings: AppSettings = high) {
        container.settings.replace(settings)
        runBlocking {
            container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
            container.repertoire.reconcileAchievements()
        }
        rule.waitUntil(10_000) { container.overview.value.pieces.size == DemoData.PIECE_COUNT }
    }

    private val dir = "build/screenshots/v5/living"
    private val recordFrames: Boolean get() = File("build/record_frames").exists()
    private val high = AppSettings(visualQuality = VisualQuality.HIGH, hapticsEnabled = false, soundsEnabled = false)

    private fun film(name: String, ms: Int, keys: Map<Int, String> = emptyMap()) {
        File("$dir/frames/$name").mkdirs()
        for (f in 0 until ms / 32) {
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

    private fun memories(n: Int, recent: Int) = List(n) { WorldLife.Memory(seed = 7_919 * (it + 3) xor 0x5bd1e995, recent = it < recent) }

    @Test
    fun everyWorldLightsUpWithTheWork() {
        seed()
        rule.mainClock.autoAdvance = false
        var settings by mutableStateOf(high)
        var life by mutableStateOf(WorldLife())
        rule.setContent {
            RepertoireTheme(settings) {
                CompositionLocalProvider(LocalAppContainer provides container, LocalWorldLife provides life) {
                    CosmosBackdrop()
                }
            }
        }
        val dim = WorldLife(glow = 0.12f)
        val alive = WorldLife(glow = 1f, awake = true, memories = memories(9, 2))
        for (w in Worlds.ALL) {
            settings = high.copy(themeKey = w.theme.key)
            life = dim
            rule.mainClock.advanceTimeBy(1200)
            rule.onRoot().captureRoboImage("$dir/world_${w.theme.key}_1_beginning.png")
            life = alive
            rule.mainClock.advanceTimeBy(1200)
            rule.onRoot().captureRoboImage("$dir/world_${w.theme.key}_2_alive.png")
        }
    }

    @Test
    fun aLivingWorldBreathes() {
        seed()
        rule.mainClock.autoAdvance = false
        rule.setContent {
            RepertoireTheme(high.copy(themeKey = "golden_cathedral")) {
                CompositionLocalProvider(LocalAppContainer provides container, LocalWorldLife provides WorldLife(glow = 0.9f, awake = true, memories = memories(8, 2))) {
                    CosmosBackdrop()
                }
            }
        }
        film("living_cathedral", 4000, mapOf(0 to "a", 60 to "b", 120 to "c"))
    }

    @Test
    fun aSelectedWorkIsTiedToItsComposersOtherWorks() {
        seed()
        val bach = container.overview.value.pieces.filter { composerKey(it.composer) == "bach" && !it.archived }.minOf { it.id }
        rule.mainClock.autoAdvance = false
        rule.setContent {
            RepertoireTheme(high) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    val nav = rememberNavController()
                    GameBackground { UniverseExplorerScreen(Navigator(nav), focusPieceId = bach) }
                }
            }
        }
        rule.mainClock.advanceTimeBy(4000)
        film("composer_threads", 2400, mapOf(0 to "a", 40 to "b"))
    }

    @Test
    fun chartsRevealTheirData() {
        rule.mainClock.autoAdvance = false
        val gold = Color(0xFFE8C66A)
        val blue = Color(0xFF7FB2FF)
        rule.setContent {
            RepertoireTheme(high) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    CosmosBackdrop(scene = false) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                            val days = listOf("M", "T", "W", "T", "F", "S", "S")
                            LineChart(
                                listOf(ChartSeries("learned", gold, listOf(3f, 8f, 12f, 11f, 18f, 24f, 31f)), ChartSeries("stable", blue, listOf(0f, 2f, 5f, 6f, 9f, 12f, 17f))),
                                days, Modifier.fillMaxWidth().height(170.dp),
                            )
                            ColumnChart(listOf(ChartSeries("minutes", gold, listOf(25f, 40f, 0f, 55f, 30f, 70f, 45f))), days, Modifier.fillMaxWidth().height(150.dp))
                            DonutChart(
                                listOf(Slice("Learning", 30f, blue), Slice("Learned", 45f, gold), Slice("Stable", 25f, Color(0xFF9BE3B0))),
                                "Bars", "100", Modifier.size(170.dp),
                            )
                        }
                    }
                }
            }
        }
        film("charts_reveal", 1400, mapOf(4 to "a_start", 13 to "b_middle", 40 to "c_whole"))
    }
}
