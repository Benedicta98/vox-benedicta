package hu.voxbenedicta.repertoire.v61

import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.ThemeMode
import hu.voxbenedicta.repertoire.domain.settings.VisualQuality
import hu.voxbenedicta.repertoire.navigation.Routes
import hu.voxbenedicta.repertoire.ui.space.SpaceThreads
import hu.voxbenedicta.repertoire.v6.V6Test
import kotlinx.coroutines.Dispatchers
import org.junit.After
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import kotlin.coroutines.EmptyCoroutineContext

/** The app inside its worlds: the real screens before the 3D scene, frame by frame on one thread. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "hu-w384dp-h823dp-xhdpi")
class InSpaceTest : V6Test() {
    @Before fun inPlace() { SpaceThreads.context = EmptyCoroutineContext }
    @After fun back() { SpaceThreads.context = Dispatchers.Default }

    private fun walk(name: String, settings: AppSettings) {
        seed(settings)
        frames(5200)
        shot("${name}_home", "v61")
        go { topLevel(Routes.REPERTOIRE) }
        frames(700)
        shot("${name}_flight", "v61")
        frames(1500)
        shot("${name}_works", "v61")
        go { topLevel(Routes.PRACTICE) }
        frames(2200)
        shot("${name}_practice", "v61")
        go { openPiece(1L) }
        settle("world") { exists("work_world") }
        frames(2200)
        shot("${name}_work", "v61")
        go { back() }
        go { topLevel(Routes.JOURNEY) }
        settle("journey") { exists("journey") }
        frames(2200)
        shot("${name}_journey", "v61")
    }

    @Test fun night() = walk("night", AppSettings(visualQuality = VisualQuality.ULTRA))
    @Test fun daylight() = walk("day", AppSettings(themeMode = ThemeMode.LIGHT, visualQuality = VisualQuality.HIGH))
}
