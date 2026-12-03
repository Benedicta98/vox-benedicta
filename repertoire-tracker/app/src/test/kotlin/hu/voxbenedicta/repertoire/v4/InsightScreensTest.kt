package hu.voxbenedicta.repertoire.v4

import android.graphics.Bitmap
import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.navigation.compose.rememberNavController
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.RepertoireApp
import hu.voxbenedicta.repertoire.domain.insight.PeriodKind
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.feature.chronicle.ChronicleScreen
import hu.voxbenedicta.repertoire.feature.coach.CoachScreen
import hu.voxbenedicta.repertoire.feature.home.DemoData
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.cosmos.Worlds
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import hu.voxbenedicta.repertoire.util.ShareFormat
import hu.voxbenedicta.repertoire.util.ShareImages
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** 4.0 assistant, chronicle and share images on the demo repertoire. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w360dp-h780dp-xxhdpi")
class InsightScreensTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    private val still = AppSettings(animationsEnabled = false, particlesEnabled = false, hapticsEnabled = false)

    private fun seed(settings: AppSettings) {
        container.settings.replace(settings)
        runBlocking {
            container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
            container.repertoire.reconcileAchievements()
        }
        val n = DemoData.build(container.time.today(), container.time.zone()).pieces.size
        rule.waitUntil(10_000) { container.overview.value.pieces.size == n }
    }

    private fun content(settings: AppSettings, body: @Composable (Navigator) -> Unit) {
        rule.setContent {
            RepertoireTheme(settings) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    body(Navigator(rememberNavController()))
                }
            }
        }
    }

    private fun pump() {
        repeat(30) { Thread.sleep(20); shadowOf(Looper.getMainLooper()).idle() }
        rule.waitForIdle()
    }

    private fun settle(done: () -> Boolean) {
        repeat(250) {
            if (done()) return
            Thread.sleep(20)
            shadowOf(Looper.getMainLooper()).idle()
        }
        rule.waitUntil(5_000) { done() }
    }

    private fun shot(name: String) = rule.onRoot().captureRoboImage("build/screenshots/v4/insight/$name.png")

    @Test
    fun assistantShowsEvidenceBackedInsights() {
        seed(still)
        val report = runBlocking { container.insights.coach.first() }
        // The demo history is rich enough for real observations and a practice rhythm.
        assertTrue(report.insights.isNotEmpty())
        assertTrue(report.habits != null)
        content(still) { CoachScreen(it) }
        pump()
        settle { runCatching { rule.onNodeWithTag("coach_list").assertExists() }.isSuccess }
        pump()
        shot("01_coach")
    }

    @Test
    @Config(qualifiers = "hu-w360dp-h780dp-xxhdpi")
    fun assistantHungarianLargeText() {
        val s = still.copy(textScale = 1.3f)
        seed(s)
        content(s) { CoachScreen(it) }
        pump()
        pump()
        shot("02_coach_hu")
    }

    @Test
    fun chronicleMonthYearAndRecords() {
        seed(still)
        val month = runBlocking { container.insights.summary(PeriodKind.MONTH, container.time.today()) }
        val year = runBlocking { container.insights.summary(PeriodKind.YEAR, container.time.today()) }
        assertFalse(year.isEmpty)
        assertEquals(12, year.months.size)
        assertTrue(year.practiceSeconds >= month.practiceSeconds)
        content(still) { ChronicleScreen(it) }
        pump()
        settle { runCatching { rule.onNodeWithTag("period_title").assertExists() }.isSuccess }
        pump()
        shot("10_chronicle_month")
        rule.onNodeWithText("Year").performClick()
        pump()
        settle { runCatching { rule.onNodeWithTag("sum_months").assertExists() }.isSuccess }
        pump()
        shot("11_chronicle_year")
        rule.onNodeWithText("Records").performClick()
        pump()
        settle { runCatching { rule.onNodeWithTag("record_LONGEST_SESSION").assertExists() }.isSuccess }
        shot("12_chronicle_records")
    }

    @Test
    @Config(qualifiers = "hu-w360dp-h780dp-xxhdpi")
    fun chronicleHungarianLargeText() {
        val s = still.copy(textScale = 1.3f)
        seed(s)
        content(s) { ChronicleScreen(it) }
        pump()
        pump()
        shot("13_chronicle_hu")
    }

    @Test
    fun shareImagesInEveryFormat() {
        seed(still)
        val ctx = ApplicationProvider.getApplicationContext<RepertoireApp>()
        val pieces = runBlocking { container.repertoire.getAllPieces() }.associateBy { it.id }
        val today = container.time.today()
        val month = runBlocking { container.insights.summary(PeriodKind.YEAR, today) }
        val records = runBlocking { container.insights.records() }
        val dir = File("build/screenshots/v4/share").apply { mkdirs() }
        val world = Worlds.ALL.first()
        for (f in ShareFormat.entries) {
            val img = ShareImages.summary(ctx, month, pieces, world, f, true, today)
            assertEquals(f.width, img.width)
            assertEquals(f.height, img.height)
            File(dir, "summary_${f.name.lowercase()}.png").outputStream().use { img.compress(Bitmap.CompressFormat.PNG, 100, it) }
        }
        val rec = ShareImages.records(ctx, records, pieces, Worlds.ALL[3], ShareFormat.PORTRAIT, today, { it.name }, { it.value.toString() })
        File(dir, "records_portrait.png").outputStream().use { rec.compress(Bitmap.CompressFormat.PNG, 100, it) }
        val p = pieces.getValue(2)
        val con = ShareImages.constellationImage(ctx, p, Worlds.ALL[5], ShareFormat.STORY, true, today)
        File(dir, "constellation_story.png").outputStream().use { con.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }
}
