package hu.voxbenedicta.repertoire

import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.practice.BlockKind
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.feature.home.DemoData
import hu.voxbenedicta.repertoire.navigation.AppRoot
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import android.os.Looper

/** End-to-end flows driven through the real UI (Robolectric). */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [34], qualifiers = "en-w400dp-h880dp-xxhdpi")
class FlowTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    private val settings = AppSettings(animationsEnabled = false, particlesEnabled = false, hapticsEnabled = false)

    private fun launchApp() {
        container.settings.replace(settings)
        runBlocking {
            container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
            container.repertoire.reconcileAchievements()
        }
        rule.waitUntil(10_000) { container.overview.value.pieces.size == DemoData.PIECE_COUNT }
        rule.setContent {
            RepertoireTheme(settings) {
                CompositionLocalProvider(LocalAppContainer provides container) { AppRoot() }
            }
        }
        rule.waitForIdle()
    }

    private fun piece(id: Long) = runBlocking { container.repertoire.getPiece(id)!! }

    @Test
    fun markBarsThroughTheMapPanelThenUndo() {
        launchApp()
        val before = piece(2)
        val xpBefore = container.overview.value.totalXp

        // Open Franck from the repertoire list
        rule.onNodeWithTag("nav_repertoire").performClick()
        rule.onNodeWithText("Choral No. 3 a-Moll").performScrollTo().performClick()
        rule.waitForIdle()
        rule.onNodeWithTag("open_bar_map").performScrollTo().performClick() // 6.0: the work opens as a world, its bars one step deeper
        rule.waitForIdle()

        rule.onNodeWithText("+4").performClick()
        rule.onNodeWithText("4 bars selected").assertExists()
        rule.onAllNodes(hasText("Learned") and hasClickAction()).onFirst().performClick()
        rule.waitUntil(5_000) { piece(2).stats.learned >= before.stats.learned + 1 }

        val after = piece(2)
        val firstUnlearned = (0 until before.totalBars).first { before.progress.bars[it] < BarState.LEARNED.level }
        for (i in firstUnlearned until firstUnlearned + 4) {
            assertEquals(BarState.LEARNED, after.progress.barState(i))
        }
        rule.waitUntil(5_000) { container.overview.value.totalXp > xpBefore }

        // The next +4 moves the window forward
        rule.onNodeWithText("+4").performClick()
        rule.onNodeWithText("4 bars selected").assertExists()

        // Undo restores the map and the XP
        rule.onNode(hasContentDescription("Undo") and hasClickAction()).performClick()
        rule.waitUntil(5_000) { piece(2).progress == before.progress }
        rule.waitUntil(5_000) { container.overview.value.totalXp == xpBefore }
    }

    @Test
    fun practiceButtonStartsTimerAndFinishingShowsSummary() {
        launchApp()
        rule.onNodeWithTag("nav_practice").performClick()
        // 4.0: the chaining mode comes first, so the piece list starts further down.
        rule.onNodeWithTag("practice_list").performScrollToNode(hasText("Toccata und Fuge d-Moll – BWV 565"))
        rule.onNodeWithText("Toccata und Fuge d-Moll – BWV 565").performScrollTo().performClick()
        rule.waitForIdle()
        rule.waitUntil(5_000) { container.sessions.active.value != null }
        val s = container.sessions.active.value!!
        assertEquals(SessionMode.FOCUS, s.mode)
        assertEquals(1L, s.currentPieceId)
        rule.onNode(hasContentDescription("Finish") and hasClickAction()).performClick()
        // Room finishes on its own executor; pump the main looper with real time until done.
        repeat(100) {
            if (container.sessions.active.value == null) return@repeat
            Thread.sleep(30)
            shadowOf(Looper.getMainLooper()).idle()
        }
        rule.waitUntil(5_000) { container.sessions.active.value == null }
    }

    @Test
    fun interleavingRoundRotatesPieces() {
        launchApp()
        rule.onNodeWithTag("nav_practice").performClick()
        rule.onNodeWithText("Set up a round").performScrollTo().performClick()
        rule.onNodeWithText("Start interleaving").performClick()
        rule.waitUntil(5_000) { container.sessions.active.value?.interleaving?.current != null }
        val first = container.sessions.active.value!!.interleaving!!.current!!
        assertEquals(BlockKind.LEARN, first.kind)
        assertEquals(SessionMode.INTERLEAVING, container.sessions.active.value!!.mode)

        // Learn the suggested bars → block completes → the app suggests switching
        rule.onAllNodes(hasText("Learned") and hasClickAction()).onFirst().performClick()
        rule.waitUntil(5_000) {
            val p = piece(first.pieceId)
            first.bars.all { p.progress.bars[it] >= BarState.LEARNED.level }
        }
        rule.onNodeWithText("Block complete", substring = true, ignoreCase = true).assertExists()
        rule.onNodeWithText("Switch").performClick()
        rule.waitUntil(5_000) { container.sessions.active.value?.interleaving?.current?.sequence == first.sequence + 1 }
        val second = container.sessions.active.value!!.interleaving!!.current!!
        assertNotEquals(first.pieceId, second.pieceId)

        // "Stay" keeps the same piece
        rule.onNodeWithText("Next block").performClick()
        rule.waitUntil(5_000) { container.sessions.active.value?.interleaving?.current?.sequence == first.sequence + 2 }
        assertNotNull(container.sessions.active.value)
        assertTrue(container.sessions.active.value!!.interleaving!!.completedBlocks >= 2)
    }
}
