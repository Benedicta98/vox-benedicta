package hu.voxbenedicta.repertoire.v61

import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeLeft
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.ThemeMode
import hu.voxbenedicta.repertoire.domain.settings.VisualQuality
import hu.voxbenedicta.repertoire.navigation.Routes
import hu.voxbenedicta.repertoire.ui.space.SpaceThreads
import hu.voxbenedicta.repertoire.v6.V6Test
import kotlinx.coroutines.Dispatchers
import org.junit.After
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import kotlin.coroutines.EmptyCoroutineContext

/** Medals in the hand, finished works turned by the finger, tabs that swing by, and the worlds where they are chosen. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "hu-w384dp-h823dp-xhdpi")
class RelicTest : V6Test() {
    @Before fun inPlace() { SpaceThreads.context = EmptyCoroutineContext }
    @After fun back() { SpaceThreads.context = Dispatchers.Default }

    private val rich = AppSettings(visualQuality = VisualQuality.ULTRA)
    private val medals = SemanticsMatcher("an earned medal") { n -> n.config.getOrNull(SemanticsProperties.TestTag)?.let { it.startsWith("medal_") && it != "medal_big" } == true }

    @Test fun aMedalIsTakenInHandAndTurned() {
        seed(rich)
        go { trophies() }
        frames(1200)
        tap("tab_achievements")
        frames(900)
        shot("medals_shelf", "v61")
        val earned = rule.onAllNodes(medals, useUnmergedTree = false)
        assertTrue(earned.fetchSemanticsNodes().isNotEmpty())
        earned[0].performClick()
        frames(1900)
        val big: SemanticsNodeInteraction = rule.onNode(hasTestTag("medal_big"))
        big.captureRoboImage("build/screenshots/v61/medal_front.png")
        big.performClick()
        frames(2200)
        big.captureRoboImage("build/screenshots/v61/medal_back.png")
        big.performTouchInput { swipeLeft(durationMillis = 260) }
        frames(120)
        big.captureRoboImage("build/screenshots/v61/medal_spinning.png")
        frames(2600)
        assertTrue(exists("medal_big"))
    }

    @Test fun theTabsSwingByLikeWalls() {
        seed(rich)
        frames(1200)
        rule.runOnUiThread { container.navigatorForTests!!.topLevel(Routes.REPERTOIRE) }
        frames(150)
        shot("tab_turning", "v61")
        frames(1500)
        shot("tab_arrived", "v61")
        assertTrue(rule.onAllNodesWithTag("dock", useUnmergedTree = true).fetchSemanticsNodes().size <= 1)
    }

    @Test fun theWorldsAreChosenInDaylight() {
        seed(rich.copy(themeMode = ThemeMode.LIGHT))
        frames(2500)
        shot("home_light", "v61")
        go { worlds() }
        frames(1600)
        shot("world_gallery", "v61")
        go { settings() }
        frames(900)
        shot("settings_light", "v61")
        go { visit() }
        frames(2600)
        shot("visit_day", "v61")
    }

    @Test fun withoutSpaceTheMedalsArePaintedAndTheWalkSaysWhy() {
        seed(rich.copy(world3d = false))
        go { trophies() }
        frames(900)
        tap("tab_achievements")
        frames(700)
        shot("medals_painted", "v61")
        go { visit() }
        frames(1200)
        assertTrue(exists("visit_flat"))
        shot("visit_flat", "v61")
    }
}
