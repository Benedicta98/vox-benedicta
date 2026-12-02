package hu.voxbenedicta.repertoire.v3

import androidx.activity.ComponentActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeUp
import androidx.navigation.compose.rememberNavController
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.RepertoireApp
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryAction
import hu.voxbenedicta.repertoire.domain.discovery.OnlineStatus
import hu.voxbenedicta.repertoire.domain.discovery.WorkReason
import hu.voxbenedicta.repertoire.domain.discovery.WorkRecommendation
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.ThemeMode
import hu.voxbenedicta.repertoire.feature.musicdiscovery.DiscoveryTab
import hu.voxbenedicta.repertoire.feature.musicdiscovery.MusicDiscoveryScreen
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.GameBackground
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Music Discovery: screenshots of every state and smoke tests of the actions. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w360dp-h800dp-xxhdpi")
class MusicDiscoveryTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    private val base = AppSettings(animationsEnabled = false, particlesEnabled = false, hapticsEnabled = false)

    private fun show(
        api: FakeMusicDiscovery = FakeMusicDiscovery(),
        settings: AppSettings = base,
        tab: DiscoveryTab = DiscoveryTab.EXPLORE,
        shelf: String? = null,
        detail: WorkRecommendation? = null,
        content: (@Composable (Navigator) -> Unit)? = null,
    ): FakeMusicDiscovery {
        container.settings.replace(settings)
        rule.setContent {
            RepertoireTheme(settings) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    val nav = Navigator(rememberNavController())
                    GameBackground {
                        if (content != null) content(nav) else MusicDiscoveryScreen(nav, shelf, api, tab, detail)
                    }
                }
            }
        }
        settle()
        return api
    }

    private fun settle() {
        rule.mainClock.advanceTimeBy(1500)
        rule.waitForIdle()
    }

    private fun shot(name: String) = rule.onRoot().captureRoboImage("build/screenshots/v3/md_$name.png")

    @Test fun expedition() {
        show()
        shot("01_expedition")
    }

    @Test fun expeditionCathedralTreasureOpened() {
        val api = show(settings = base.copy(themeKey = "golden_cathedral"))
        rule.onNodeWithTag("treasure").performClick()
        settle()
        assertTrue(api.recorded.any { it.second == DiscoveryAction.VIEWED })
        shot("02_treasure_open_cathedral")
    }

    @Test fun shelfFocusAndLight() {
        show(settings = base.copy(themeMode = ThemeMode.LIGHT), shelf = "TRANSCRIPTIONS")
        rule.onNodeWithTag("shelf:TRANSCRIPTIONS").assertExists()
        shot("03_transcriptions_light")
    }

    @Test fun organWorkDetail() {
        show(detail = FakeMusicDiscovery.rec(FakeMusicDiscovery.FRANCK, WorkReason.LOVED_COMPOSER, WorkReason.RIGHT_LEVEL))
        shot("04_detail_organ")
    }

    @Test fun transcriptionDetail() {
        show(settings = base.copy(themeKey = "midnight_observatory"), detail = FakeMusicDiscovery.rec(FakeMusicDiscovery.GABRIELI, WorkReason.TRANSCRIPTION_FITS, WorkReason.VARIETY))
        rule.onNodeWithTag("workDetail").performTouchInput { swipeUp(durationMillis = 300) }
        settle()
        shot("05_detail_transcription")
    }

    @Test fun searchWithFiltersAndLive() {
        val api = show(tab = DiscoveryTab.SEARCH)
        rule.onNodeWithTag("searchField").performTextInput("franck")
        rule.onNodeWithTag("liveSwitch").performClick()
        settle()
        assertTrue(api.searches.last().second)
        rule.onNodeWithTag("musicDiscovery").performScrollToNode(hasTestTag("searchStatus"))
        settle()
        shot("06_search_live")
    }

    @Test fun searchOffline() {
        val api = show(FakeMusicDiscovery(liveStatus = OnlineStatus.OFFLINE), tab = DiscoveryTab.SEARCH)
        rule.onNodeWithTag("instr:ORCHESTRA").performClick()
        rule.onNodeWithTag("liveSwitch").performClick()
        settle()
        assertTrue(api.searches.isNotEmpty())
        rule.onNodeWithTag("musicDiscovery").performScrollToNode(hasTestTag("searchStatus"))
        settle()
        shot("07_search_offline")
    }

    @Test fun compass() {
        val api = show(tab = DiscoveryTab.COMPASS)
        shot("08_compass")
        rule.onNodeWithTag("musicDiscovery").performScrollToNode(hasTestTag("reset"))
        rule.onNodeWithTag("reset").performClick()
        settle()
        rule.onNodeWithTag("resetYes").performClick()
        settle()
        assertTrue(api.resetCalled)
        rule.onNodeWithTag("musicDiscovery").performScrollToNode(hasTestTag("levelAuto"))
        rule.onNodeWithTag("levelAuto").performClick()
        settle()
        assertEquals(null, api.levelSet)
    }

    @Test fun emptyCatalog() {
        show(FakeMusicDiscovery(empty = true))
        rule.onNodeWithTag("musicDiscovery").performScrollToNode(hasTestTag("sources").or(hasTestTag("tab:EXPLORE")))
        shot("09_empty")
    }

    @Test fun addLikeDismiss() {
        val work = FakeMusicDiscovery.ELGAR
        val api = show(detail = FakeMusicDiscovery.rec(work, WorkReason.TRANSCRIPTION_FITS))
        rule.onNodeWithTag("addWork").performClick()
        settle()
        assertEquals(listOf(work.key), api.added)
        rule.onNodeWithTag("added").assertExists()
        shot("10_added")
        rule.onNodeWithTag("like").performScrollTo().performClick()
        settle()
        rule.onNodeWithTag("dismiss").performScrollTo().performClick()
        settle()
        assertTrue(api.recorded.contains(work.key to DiscoveryAction.LIKED))
        assertTrue(api.recorded.contains(work.key to DiscoveryAction.DISMISSED))
        assertTrue(api.recorded.contains(work.key to DiscoveryAction.VIEWED))
    }

    @Test
    @Config(qualifiers = "hu-w360dp-h800dp-xxhdpi")
    fun hungarianLargeText() {
        show(settings = base.copy(textScale = 1.3f))
        shot("11_hu_expedition")
    }

    @Test
    @Config(qualifiers = "hu-w360dp-h800dp-xxhdpi")
    fun hungarianDetailLargeText() {
        show(settings = base.copy(textScale = 1.3f), detail = FakeMusicDiscovery.rec(FakeMusicDiscovery.CHOPIN, WorkReason.TRANSCRIPTION_FITS, WorkReason.SHORT_AND_SWEET))
        rule.onNodeWithTag("workDetail").performTouchInput { swipeUp(durationMillis = 300) }
        settle()
        shot("12_hu_detail")
    }

    @Test
    @Config(qualifiers = "hu-w360dp-h800dp-xxhdpi")
    fun hungarianSearchAndCompass() {
        show(settings = base.copy(textScale = 1.3f), tab = DiscoveryTab.SEARCH)
        shot("13_hu_search")
        rule.onNodeWithTag("tab:COMPASS").performClick()
        settle()
        shot("14_hu_compass")
    }
}
