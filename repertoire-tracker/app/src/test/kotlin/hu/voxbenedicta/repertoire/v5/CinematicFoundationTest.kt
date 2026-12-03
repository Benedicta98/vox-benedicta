package hu.voxbenedicta.repertoire.v5

import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.navigation.compose.rememberNavController
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.RepertoireApp
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.VisualQuality
import hu.voxbenedicta.repertoire.feature.settings.PerfReport
import hu.voxbenedicta.repertoire.feature.settings.SettingsScreen
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.cosmos.CosmosBackdrop
import hu.voxbenedicta.repertoire.ui.cosmos.Fx
import hu.voxbenedicta.repertoire.ui.cosmos.Staging
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import hu.voxbenedicta.repertoire.util.Ambience
import hu.voxbenedicta.repertoire.util.SoundFx
import hu.voxbenedicta.repertoire.util.perf.PerfHud
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import kotlin.math.abs

/** 5.0 foundation: graphics profiles, reduced motion, the sound design and the performance meter. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w360dp-h780dp-xxhdpi")
class CinematicFoundationTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    private fun pump() {
        repeat(25) { Thread.sleep(15); shadowOf(Looper.getMainLooper()).idle() }
        rule.waitForIdle()
    }

    private fun shot(name: String) = rule.onRoot().captureRoboImage("build/screenshots/v5/foundation/$name.png")

    @Test
    fun profilesGrowFromEcoToCinematic() {
        val fx = VisualQuality.ORDERED.map { Fx.resolve(AppSettings(visualQuality = it), systemAnimationsOff = false, powerSave = false) }
        assertEquals(listOf(0, 22, 44, 64, 96), fx.map { it.particles })
        assertEquals(listOf(0, 1, 2, 3, 3), fx.map { it.detail })
        assertEquals(listOf(false, false, false, true, true), fx.map { it.highRefresh })
        assertEquals(listOf(true, true, false, false, false), fx.map { it.lowRefresh })
        assertEquals(Staging.CINEMATIC, fx.last().staging)
        // Settings stored by 3.0/4.0 keep their meaning: CALM is the Eco profile.
        assertEquals(VisualQuality.CALM, VisualQuality.ORDERED.first())
    }

    @Test
    fun reducedMotionStillsEverythingButKeepsTheWorld() {
        val reduced = Fx.resolve(AppSettings(visualQuality = VisualQuality.CINEMATIC, reducedMotion = true), systemAnimationsOff = false, powerSave = false)
        assertFalse(reduced.motion)
        assertEquals(0, reduced.particles)
        assertFalse(reduced.parallax || reduced.tilt || reduced.gyro || reduced.depth || reduced.shimmer)
        assertEquals(Staging.STILL, reduced.staging)
        assertTrue(reduced.reducedMotion)
        assertEquals(3, reduced.detail) // the world is still drawn in full detail, just still
        // The system's "remove animations" does the same.
        assertEquals(Staging.STILL, Fx.resolve(AppSettings(), systemAnimationsOff = true, powerSave = false).staging)
        // Battery saver drops to Eco and never asks for 120 Hz.
        val saver = Fx.resolve(AppSettings(visualQuality = VisualQuality.ULTRA), systemAnimationsOff = false, powerSave = true)
        assertEquals(VisualQuality.CALM, saver.quality)
        assertFalse(saver.highRefresh)
        // Light effects have their own switch.
        assertFalse(Fx.resolve(AppSettings(lightEffects = false), false, false).lights)
        assertTrue(Fx.resolve(AppSettings(gyroParallax = true), false, false).gyro)
    }

    @Test
    fun everySoundIsCleanDistinctAndShort() {
        val rendered = SoundFx.Kind.entries.associateWith { SoundFx.synth(SoundFx.notesFor(it)) }
        for ((kind, pcm) in rendered) {
            val peak = SoundFx.peak(pcm)
            assertTrue("$kind too quiet: $peak", peak > 1500)
            assertTrue("$kind clips: $peak", peak < (Short.MAX_VALUE * 0.63).toInt())
            assertTrue("$kind too long", pcm.size < SoundFx.RATE * 5)
        }
        // Small replies stay short: a bar learned (with its reverb tail) is over in about two seconds.
        val bar = rendered.getValue(SoundFx.Kind.BAR_LEARNED).size
        assertTrue("bar learned lasts ${bar / SoundFx.RATE.toFloat()} s", bar < SoundFx.RATE * 2.2)
        // No two sounds are the same.
        val distinct = rendered.values.map { it.contentHashCode() }.toSet()
        assertEquals(rendered.size, distinct.size)
        // Each era finishes in its own style.
        assertEquals(SoundFx.Kind.PIECE_BAROQUE, SoundFx.completionKind(hu.voxbenedicta.repertoire.domain.engage.Era.BAROQUE))
        assertEquals(SoundFx.Kind.PIECE_MODERN, SoundFx.completionKind(hu.voxbenedicta.repertoire.domain.engage.Era.MODERN))
        // Off by default, and the categories are honoured.
        SoundFx.configure(enabled = false, effects = true, fanfares = true, volume = 1f)
        assertFalse(SoundFx.allowed(SoundFx.Kind.LEVEL_UP))
        SoundFx.configure(enabled = true, effects = false, fanfares = true, volume = 1f)
        assertFalse(SoundFx.allowed(SoundFx.Kind.BAR_LEARNED))
        assertTrue(SoundFx.allowed(SoundFx.Kind.LEVEL_UP))
        // While a practice session runs nothing sounds, not even a bar's reply to a tap.
        SoundFx.configure(enabled = true, effects = true, fanfares = true, volume = 1f)
        SoundFx.practicing = true
        assertFalse(SoundFx.allowed(SoundFx.Kind.BAR_LEARNED))
        assertFalse(SoundFx.allowed(SoundFx.Kind.PIECE_BAROQUE))
        SoundFx.practicing = false
        assertTrue(SoundFx.allowed(SoundFx.Kind.BAR_LEARNED))
        SoundFx.configure(enabled = false, effects = true, fanfares = true, volume = 0.8f)
    }

    @Test
    fun ambienceLoopsSeamlesslyAndNeverDuringPractice() {
        for (w in listOf("celestial_archive", "midnight_observatory", "enchanted_forest", "cosmic_symphony", "golden_cathedral", "arcane_manuscript", "sacred_resonance")) {
            val pcm = Ambience.render(w)
            val seam = abs(pcm.last().toInt() - pcm.first().toInt())
            assertTrue("$w loop clicks: $seam", seam < 2500)
            val mean = pcm.sumOf { abs(it.toInt()).toLong() } / pcm.size
            assertTrue("$w silent", mean > 150)
        }
        assertTrue(Ambience.shouldPlay(enabled = true, foreground = true, practicing = false, suppressed = 0))
        assertFalse(Ambience.shouldPlay(enabled = true, foreground = true, practicing = true, suppressed = 0))
        assertFalse(Ambience.shouldPlay(enabled = true, foreground = true, practicing = false, suppressed = 1))
        assertFalse(Ambience.shouldPlay(enabled = true, foreground = false, practicing = false, suppressed = 0))
        assertFalse(Ambience.shouldPlay(enabled = false, foreground = true, practicing = false, suppressed = 0))
    }

    @Test
    fun perfReportSurvivesARestart() {
        val r = PerfReport(1_700_000_000_000, "ULTRA", 118.4f, 6.1f, 8.0f, 11.5f, 0.6f, 1774, 120f, 41f, 63f, "SMOOTH")
        assertEquals(r, PerfReport.decode(r.encode()))
    }

    private val still = AppSettings(animationsEnabled = false, particlesEnabled = false, hapticsEnabled = false)

    private fun settings(s: AppSettings, scrollTo: String?, name: String, hud: Boolean = false) {
        container.settings.replace(s)
        rule.setContent {
            RepertoireTheme(s) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    val nav = rememberNavController()
                    CosmosBackdrop {
                        SettingsScreen(Navigator(nav))
                        if (hud) PerfHud(null, androidx.compose.ui.Modifier)
                    }
                }
            }
        }
        pump()
        if (scrollTo != null) rule.onNodeWithTag(scrollTo).performScrollTo()
        pump()
        shot(name)
    }

    @Test
    fun settingsShowTheFiveProfiles() = settings(still.copy(visualQuality = VisualQuality.ULTRA), "vq_CINEMATIC", "profiles")

    @Test
    fun soundAndHapticsSection() {
        settings(still.copy(soundsEnabled = true), "section_sound", "sound")
        rule.onNodeWithTag("section_sound").assertExists()
    }

    @Test
    fun performanceSectionAndMeter() {
        settings(still, "section_performance", "performance", hud = true)
        rule.onNodeWithTag("perf_display").assertExists()
        rule.onNodeWithTag("perf_hud").assertExists()
    }

    @Test
    fun reducedMotionCanBeSwitchedOn() {
        settings(still, null, "before_reduced")
        rule.onNodeWithTag("section_visual").assertExists()
        rule.onNode(androidx.compose.ui.test.hasText("Reduced motion")).performScrollTo().performClick()
        rule.waitUntil(5_000) { container.settings.current.reducedMotion }
    }
}
