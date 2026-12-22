package hu.voxbenedicta.repertoire.v6

import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.repertoire.domain.irz.Perspective
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.ThemeMode
import hu.voxbenedicta.repertoire.domain.settings.VisualQuality
import hu.voxbenedicta.repertoire.navigation.Routes
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** The same walk through the 6.0 screens in daylight, on a wide screen, with large letters and with motion switched off. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w384dp-h823dp-xhdpi")
class LooksTest : V6Test() {
    private fun walk(name: String, settings: AppSettings) {
        seed(settings)
        go { openPiece(1L) }
        settle("world") { exists("work_world") }
        frames(1500)
        shot("${name}_1_work")
        go { openSide(1L, Perspective.IMPROVISE) }
        frames(900)
        shot("${name}_2_improvise")
        go { back() }
        go { back() }
        go { topLevel(Routes.ATLAS) }
        frames(1500)
        shot("${name}_3_atlas")
        go { weave(pieceId = 1L) }
        settle("thread") { exists("thread_work") }
        frames(900)
        shot("${name}_4_thread")
        go { topLevel(Routes.JOURNEY) }
        settle("journey") { exists("journey") }
        frames(900)
        shot("${name}_5_journey")
        go { topLevel(Routes.HOME) }
        frames(1500)
        shot("${name}_6_home")
    }

    @Test fun daylight() = walk("light", AppSettings(themeMode = ThemeMode.LIGHT))

    @Test
    @Config(qualifiers = "hu-w960dp-h600dp-land-hdpi")
    fun wideScreen() = walk("wide", AppSettings())

    @Test
    @Config(qualifiers = "hu-w360dp-h800dp-xhdpi", fontScale = 1.6f)
    fun largeLetters() = walk("large", AppSettings())

    @Test
    @Config(qualifiers = "hu-w360dp-h740dp-xhdpi")
    fun stillAndLight() = walk("still", AppSettings(themeMode = ThemeMode.LIGHT, visualQuality = VisualQuality.CALM, animationsEnabled = false, particlesEnabled = false))
}
