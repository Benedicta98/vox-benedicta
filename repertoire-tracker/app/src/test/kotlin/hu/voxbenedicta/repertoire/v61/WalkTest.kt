package hu.voxbenedicta.repertoire.v61

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.pinch
import androidx.compose.ui.test.swipe
import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.VisualQuality
import hu.voxbenedicta.repertoire.navigation.Routes
import hu.voxbenedicta.repertoire.ui.space.SpaceThreads
import hu.voxbenedicta.repertoire.v6.V6Test
import kotlinx.coroutines.Dispatchers
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import kotlin.coroutines.EmptyCoroutineContext

/** Leading the camera by hand: the walk in the world, the leaning galaxy and the map of ideas. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "hu-w384dp-h823dp-xhdpi")
class WalkTest : V6Test() {
    @Before fun inPlace() { SpaceThreads.context = EmptyCoroutineContext }
    @After fun back() { SpaceThreads.context = Dispatchers.Default }

    private val rich = AppSettings(visualQuality = VisualQuality.ULTRA)

    @Test fun aWalkThroughTheWorld() {
        seed(rich)
        frames(1000)
        go { visit() }
        frames(3600)
        shot("visit_1_entrance", "v61")
        rule.onNodeWithTag("visit_hour").performSemanticsAction(SemanticsActions.SetProgress) { it(18.5f) }
        rule.onNodeWithTag("visit_WORKS").performClick()
        frames(2600)
        shot("visit_2_works_dusk", "v61")
        // Turning around and walking: the controls step aside at a tap.
        rule.onNodeWithTag("visit_surface").performTouchInput { swipe(Offset(width * 0.8f, height * 0.4f), Offset(width * 0.35f, height * 0.42f), 300) }
        rule.onNodeWithTag("visit_forward").performClick()
        frames(1400)
        rule.onNodeWithTag("visit_surface").performTouchInput { down(Offset(width * 0.5f, height * 0.3f)); up() }
        frames(1200)
        assertFalse(exists("visit_hour"))
        shot("visit_3_turned", "v61")
        rule.onNodeWithTag("visit_surface").performTouchInput { down(Offset(width * 0.5f, height * 0.3f)); up() }
        frames(900)
        assertTrue(exists("visit_now"))
        rule.onNodeWithTag("visit_now").performClick()
        frames(600)
        assertFalse(exists("visit_now"))
        go { back() }
        frames(1200)
        assertFalse(exists("visit_surface"))
    }

    @Test fun theGalaxyLeansAndTurns() {
        seed(rich)
        frames(1200)
        go { universe() }
        settle("galaxy") { exists("universe_canvas") }
        frames(1500)
        shot("galaxy_1", "v61")
        rule.onNodeWithTag("universe_canvas").performTouchInput {
            pinch(Offset(width * 0.35f, height * 0.6f), Offset(width * 0.2f, height * 0.3f), Offset(width * 0.65f, height * 0.6f), Offset(width * 0.8f, height * 0.3f))
        }
        frames(500)
        shot("galaxy_2_steep", "v61")
        rule.onNodeWithTag("universe_lean").assertIsDisplayed().performClick()
        frames(1800)
        shot("galaxy_3_above", "v61")
        go { universe(2L) }
        settle("focus") { exists("constellation_panel") }
        // Nothing is drawn here until a picture is taken, and the flight waits for the first one.
        shot("galaxy_4_focus", "v61")
        frames(2400)
        shot("galaxy_4_focus", "v61")
    }

    @Test fun theMapOfIdeas() {
        seed(rich)
        go { topLevel(Routes.ATLAS) }
        settle("atlas") { exists("atlas_map") }
        frames(2600)
        shot("atlas", "v61")
        go { openPiece(1L) }
        settle("world") { exists("work_constellation") }
        frames(2600)
        reveal("work_constellation")
        frames(400)
        shot("work_constellation", "v61")
    }
}
