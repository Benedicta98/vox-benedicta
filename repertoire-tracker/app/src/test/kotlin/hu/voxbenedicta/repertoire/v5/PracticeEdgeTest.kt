package hu.voxbenedicta.repertoire.v5

import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.navigation.compose.rememberNavController
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.RepertoireApp
import hu.voxbenedicta.repertoire.data.repo.PieceDraft
import hu.voxbenedicta.repertoire.domain.engage.SessionOrigin
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.feature.chain.ChainPracticeScreen
import hu.voxbenedicta.repertoire.feature.engage.FlowScreen
import hu.voxbenedicta.repertoire.feature.home.DemoData
import hu.voxbenedicta.repertoire.feature.piece.PieceScreen
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.GameBackground
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/**
 * Every way into practice, with every kind of piece: finished, untouched, archived, one
 * bar, two bars — each screen drawn frame by frame, so a fault in drawing shows here.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "hu-w360dp-h800dp-xxhdpi")
class PracticeEdgeTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    private fun seed(): List<Long> {
        container.settings.replace(AppSettings())
        runBlocking {
            container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
            container.repertoire.reconcileAchievements()
            val day = container.time.today().toEpochDay()
            container.repertoire.savePiece(PieceDraft(composer = "Test", title = "One bar", totalBars = 1, startEpochDay = day))
            container.repertoire.savePiece(PieceDraft(composer = "Test", title = "Two bars", totalBars = 2, startEpochDay = day))
        }
        rule.waitUntil(10_000) { container.overview.value.pieces.size == DemoData.PIECE_COUNT + 2 }
        return container.overview.value.pieces.map { it.id }
    }

    private fun walk(name: String, screen: @androidx.compose.runtime.Composable (Long, Navigator) -> Unit) {
        val ids = seed()
        rule.mainClock.autoAdvance = false
        var current by mutableLongStateOf(ids.first())
        rule.setContent {
            RepertoireTheme(AppSettings()) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    val nav = rememberNavController()
                    GameBackground { key(current) { screen(current, Navigator(nav)) } }
                }
            }
        }
        for (id in ids) {
            current = id
            for (f in 1..5) {
                rule.mainClock.advanceTimeBy(320)
                rule.onRoot().captureRoboImage("build/screenshots/v5/practice_edge/${name}_${id}_$f.png")
            }
            stopPractice()
        }
    }

    /**
     * Ends the session the screen started, as the app does: from a coroutine, never by
     * blocking the main thread (the session's lock and the database need it), which keeps
     * turning meanwhile.
     */
    private fun stopPractice() {
        if (container.sessions.active.value == null) return
        val job = kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.Default).launch { container.sessions.stop(discard = true) }
        val deadline = System.currentTimeMillis() + 10_000
        while (!job.isCompleted) {
            check(System.currentTimeMillis() < deadline) { "the session did not stop" }
            org.robolectric.Shadows.shadowOf(android.os.Looper.getMainLooper()).idle()
            rule.mainClock.advanceTimeBy(16)
            Thread.sleep(5)
        }
    }

    @Test fun chainingWithEveryPiece() = walk("chain") { id, nav -> ChainPracticeScreen(id, null, nav) }

    @Test fun flowWithEveryPiece() = walk("flow") { id, nav -> FlowScreen(id, null, SessionOrigin.SELF, nav) }

    @Test fun everyPieceOpensForPractice() = walk("piece") { id, nav -> PieceScreen(id, startPractice = true, navigator = nav) }
}
