package hu.voxbenedicta.repertoire.v5

import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToKey
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.MainActivity
import hu.voxbenedicta.repertoire.RepertoireApp
import hu.voxbenedicta.repertoire.data.repo.PieceDraft
import hu.voxbenedicta.repertoire.domain.backup.BackupFile
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.ThemeMode
import hu.voxbenedicta.repertoire.domain.settings.VisualQuality
import hu.voxbenedicta.repertoire.feature.home.DemoData
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** The real activity: the middle tab of the dock opens practice, whatever the data and settings. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "hu-w360dp-h800dp-xxhdpi")
class PracticeTabTest {
    @get:Rule
    val rule = createAndroidComposeRule<MainActivity>()

    private val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    /** The "animations removed" tests change a process-wide scale: put it back for whatever runs next. */
    @org.junit.After
    fun restoreAnimationScale() {
        runCatching { android.animation.ValueAnimator::class.java.getDeclaredMethod("setDurationScale", Float::class.javaPrimitiveType).invoke(null, 1f) }
    }

    private fun open(name: String, settings: AppSettings = AppSettings(), demo: Boolean = true, practising: Boolean = false, animatorScale: Float? = null, neverPractised: Boolean = false) {
        if (animatorScale != null) {
            val resolver = ApplicationProvider.getApplicationContext<RepertoireApp>().contentResolver
            android.provider.Settings.Global.putFloat(resolver, android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, animatorScale)
            android.provider.Settings.Global.putFloat(resolver, android.provider.Settings.Global.TRANSITION_ANIMATION_SCALE, animatorScale)
            android.provider.Settings.Global.putFloat(resolver, android.provider.Settings.Global.WINDOW_ANIMATION_SCALE, animatorScale)
            android.animation.ValueAnimator::class.java.getDeclaredMethod("setDurationScale", Float::class.javaPrimitiveType).invoke(null, animatorScale)
        }
        container.settings.replace(settings)
        runBlocking {
            if (demo) {
                container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
                container.repertoire.reconcileAchievements()
            } else {
                container.backups.restore(BackupFile(exportedAt = 0, appVersion = "test", pieces = emptyList(), events = emptyList(), sessions = emptyList()), restoreSettings = false)
            }
            // A piece added and not practised yet, beside practised ones of the same shelf.
            if (neverPractised) container.repertoire.savePiece(PieceDraft(composer = "Test", title = "Never practised", totalBars = 24, startEpochDay = container.time.today().toEpochDay()))
        }
        val expected = (if (demo) DemoData.PIECE_COUNT else 0) + (if (neverPractised) 1 else 0)
        rule.waitUntil(10_000) { container.overview.value.loaded && container.overview.value.pieces.size == expected }
        if (neverPractised) check(container.overview.value.pieces.any { it.lastPracticedAt == null && !it.archived })
        if (practising) runBlocking { container.sessions.start(container.overview.value.pieces.first().id) }
        rule.mainClock.autoAdvance = false
        rule.mainClock.advanceTimeBy(1500)
        rule.onRoot().captureRoboImage("build/screenshots/v5/practice_tab/${name}_0.png")
        rule.onNodeWithTag("nav_practice", useUnmergedTree = true).performClick()
        for (i in 1..6) {
            rule.mainClock.advanceTimeBy(320)
            rule.onRoot().captureRoboImage("build/screenshots/v5/practice_tab/${name}_$i.png")
        }
        rule.onNodeWithTag("practice_list", useUnmergedTree = true).assertExists()
    }

    @Test fun withTheDemo() = open("demo")

    /** performScrollToNode would wait forever here: its scroll needs the clock that this test holds still. */
    private fun scrollTo(tag: String) {
        repeat(20) {
            val list = rule.onNodeWithTag("practice_list", useUnmergedTree = true).fetchSemanticsNode()
            val node = rule.onAllNodesWithTag(tag, useUnmergedTree = true).fetchSemanticsNodes().firstOrNull()
            if (node != null && node.positionInRoot.y + node.size.height < list.boundsInRoot.bottom - 24f) return
            rule.runOnUiThread { list.config[SemanticsActions.ScrollBy].action!!(0f, list.size.height * 0.4f) }
            rule.mainClock.advanceTimeBy(700)
        }
        error("$tag is not on the practice list")
    }

    private fun startFrom(tag: String, name: String, neverPractised: Boolean = false) {
        open(name, neverPractised = neverPractised)
        scrollTo(tag)
        rule.onNodeWithTag(tag, useUnmergedTree = true).performClick()
        for (i in 1..10) {
            rule.mainClock.advanceTimeBy(320)
            rule.onRoot().captureRoboImage("build/screenshots/v5/practice_tab/${name}_start_$i.png")
        }
    }

    @Test fun chainingStartsFromThePracticeTab() = startFrom("practice_chain", "chain")

    @Test fun flowStartsFromThePracticeTab() = startFrom("practice_flow", "flow")

    @Test fun withAnEmptyRepertoire() = open("empty", demo = false)

    @Test fun whilePractising() = open("practising", practising = true)

    @Test fun cinematic() = open("cinematic", AppSettings(visualQuality = VisualQuality.CINEMATIC))

    @Test fun ultraLight() = open("ultra_light", AppSettings(visualQuality = VisualQuality.ULTRA, themeMode = ThemeMode.LIGHT))

    @Test fun eco() = open("eco", AppSettings(visualQuality = VisualQuality.CALM))

    @Test fun withSoundsAndAmbience() = open("sound", AppSettings(soundsEnabled = true, ambientSound = true))

    @Config(qualifiers = "en-w411dp-h891dp-xxhdpi")
    @Test fun english() = open("english")

    // A Galaxy S23 Ultra at its default resolution (1080 × 2316, 450 dpi), with Samsung's font sizes.
    @Config(qualifiers = "hu-w384dp-h823dp-xxhdpi")
    @Test fun galaxyS23Ultra() = open("s23")

    @Config(qualifiers = "hu-w384dp-h823dp-xxhdpi", fontScale = 1.3f)
    @Test fun galaxyS23UltraLargeText() = open("s23_large")

    @Config(qualifiers = "hu-w384dp-h823dp-xxhdpi", fontScale = 2.0f)
    @Test fun galaxyS23UltraLargestText() = open("s23_largest")

    @Config(qualifiers = "hu-w384dp-h823dp-xxhdpi", fontScale = 2.0f)
    @Test fun galaxyS23UltraLargestTextWithAnEmptyRepertoire() = open("s23_largest_empty", demo = false)

    @Config(qualifiers = "hu-w384dp-h823dp-xxhdpi", fontScale = 2.0f)
    @Test fun galaxyS23UltraLargestTextWhilePractising() = open("s23_largest_practising", practising = true)

    // The same phone on Android 16 (One UI 8).
    @Config(sdk = [36], qualifiers = "hu-w384dp-h823dp-xxhdpi")
    @Test fun galaxyS23UltraAndroid16() = open("s23_android16")

    @Config(sdk = [36], qualifiers = "hu-w384dp-h823dp-xxhdpi", fontScale = 1.3f)
    @Test fun galaxyS23UltraAndroid16PractisingWithLargeText() = open("s23_android16_practising", practising = true)

    // Samsung's "Remove animations" (accessibility) sets every animation scale to 0.
    @Config(qualifiers = "hu-w384dp-h823dp-xxhdpi")
    @Test fun galaxyS23UltraWithAnimationsRemoved() = open("s23_no_animations", animatorScale = 0f)

    @Config(sdk = [36], qualifiers = "hu-w384dp-h823dp-xxhdpi")
    @Test fun galaxyS23UltraAndroid16WithAnimationsRemovedWhilePractising() = open("s23_android16_no_animations", practising = true, animatorScale = 0f)

    /**
     * A phone draws every frame (120 per second on this one), the very first frames of the
     * entrance included; the frames above are 320 ms apart. Here every 8 ms frame of the
     * first 1.6 s after the tap is drawn.
     */
    private fun everyFrame(name: String, settings: AppSettings = AppSettings(), practising: Boolean = false, demo: Boolean = true) {
        container.settings.replace(settings)
        runBlocking {
            if (demo) {
                container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
                container.repertoire.reconcileAchievements()
            } else {
                container.backups.restore(BackupFile(exportedAt = 0, appVersion = "test", pieces = emptyList(), events = emptyList(), sessions = emptyList()), restoreSettings = false)
            }
        }
        rule.waitUntil(10_000) { container.overview.value.loaded && container.overview.value.pieces.size == (if (demo) DemoData.PIECE_COUNT else 0) }
        if (practising) runBlocking { container.sessions.start(container.overview.value.pieces.first().id) }
        rule.mainClock.autoAdvance = false
        rule.mainClock.advanceTimeBy(1500)
        var frame: android.graphics.Bitmap? = null
        fun draw() = rule.activityRule.scenario.onActivity { a ->
            val v = a.window.decorView
            val bmp = frame ?: android.graphics.Bitmap.createBitmap(v.width, v.height, android.graphics.Bitmap.Config.ARGB_8888).also { frame = it }
            v.draw(android.graphics.Canvas(bmp))
        }
        draw()
        rule.onNodeWithTag("nav_practice", useUnmergedTree = true).performClick()
        draw()
        for (i in 1..200) {
            rule.mainClock.advanceTimeBy(8)
            draw()
        }
        rule.onRoot().captureRoboImage("build/screenshots/v5/practice_tab/${name}_every_frame.png")
        rule.onNodeWithTag("practice_list", useUnmergedTree = true).assertExists()
    }

    @Config(qualifiers = "hu-w384dp-h823dp-xxhdpi")
    @Test fun everyFrameOfTheTap() = everyFrame("frames_high")

    @Config(qualifiers = "hu-w384dp-h823dp-xxhdpi")
    @Test fun everyFrameOfTheTapCinematic() = everyFrame("frames_cinematic", AppSettings(visualQuality = VisualQuality.CINEMATIC))

    @Config(qualifiers = "hu-w384dp-h823dp-xxhdpi")
    @Test fun everyFrameOfTheTapUltraWhilePractising() = everyFrame("frames_ultra_practising", AppSettings(visualQuality = VisualQuality.ULTRA), practising = true)

    @Config(qualifiers = "hu-w384dp-h823dp-xxhdpi")
    @Test fun everyFrameOfTheTapEmpty() = everyFrame("frames_empty", demo = false)

    @Config(qualifiers = "hu-w384dp-h823dp-xxhdpi")
    @Test fun everyFrameOfTheTapLight() = everyFrame("frames_light", AppSettings(themeMode = ThemeMode.LIGHT))

    // 5.0.1, from a phone's crash report: a piece never practised (no last-practised time)
    // beside practised ones made the practice list's ordering compare a Long with an Int.
    @Test fun withAPieceNeverPractised() = open("never_practised", neverPractised = true)

    @Test fun flowWithAPieceNeverPractised() = startFrom("practice_flow", "never_practised_flow", neverPractised = true)

    @Test fun chainingWithAPieceNeverPractised() = startFrom("practice_chain", "never_practised_chain", neverPractised = true)

    /** The manual log's default piece and the modes' target, chosen among practised and never-practised pieces. */
    @Test fun choosingAPieceWithOneNeverPractised() {
        runBlocking {
            container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
            container.repertoire.savePiece(PieceDraft(composer = "Test", title = "Never practised", totalBars = 24, startEpochDay = container.time.today().toEpochDay()))
        }
        rule.waitUntil(10_000) { container.overview.value.pieces.size == DemoData.PIECE_COUNT + 1 }
        val pieces = container.overview.value.pieces
        val never = pieces.first { it.lastPracticedAt == null }
        val latest = pieces.filter { it.lastPracticedAt != null }.maxBy { it.lastPracticedAt!! }
        assertEquals(latest.id, hu.voxbenedicta.repertoire.feature.practice.lastPractised(pieces)!!.id)
        val target = hu.voxbenedicta.repertoire.feature.practice.practiceTarget(pieces)!!
        assertTrue(!target.archived && !target.stats.isFullyLearned && target.id != never.id)
        // Only the never-practised piece left to learn: it is the one chosen.
        assertEquals(never.id, hu.voxbenedicta.repertoire.feature.practice.practiceTarget(pieces.filter { it.id == never.id || it.stats.isFullyLearned })!!.id)
    }

    @Config(sdk = [36], qualifiers = "hu-w384dp-h823dp-xxhdpi")
    @Test fun galaxyS23UltraAndroid16WithAPieceNeverPractised() = open("s23_android16_never_practised", neverPractised = true)
}
