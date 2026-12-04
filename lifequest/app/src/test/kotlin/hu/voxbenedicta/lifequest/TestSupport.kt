package hu.voxbenedicta.lifequest

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.navigation.compose.rememberNavController
import androidx.test.core.app.ApplicationProvider
import hu.voxbenedicta.lifequest.domain.settings.AppSettings
import hu.voxbenedicta.lifequest.feature.home.DemoData
import hu.voxbenedicta.lifequest.navigation.Completer
import hu.voxbenedicta.lifequest.navigation.CompletionDialogs
import hu.voxbenedicta.lifequest.navigation.LocalCompleter
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.ui.components.GameBackground
import hu.voxbenedicta.lifequest.ui.theme.LifeQuestTheme
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking

/** Shared helpers for Robolectric UI tests. */
object TestSupport {
    val container: AppContainer
        get() = ApplicationProvider.getApplicationContext<LifeQuestApp>().container

    /**
     * Waits for the app's first-start work. Started when the test's application is created, it
     * must end inside the same test: left running, it reaches into the next test's sandbox.
     */
    fun awaitStartup() = runBlocking { ApplicationProvider.getApplicationContext<LifeQuestApp>().startup.join() }

    /** Number of quests and habits in the sample world. */
    const val DEMO_QUESTS = 19

    /** Loads the sample world (using the default areas in the current locale). */
    fun seedDemo(rule: ComposeContentTestRule, settings: AppSettings) {
        val c = container
        val ctx = ApplicationProvider.getApplicationContext<Context>()
        c.settings.replace(settings)
        awaitStartup()
        runBlocking {
            c.repo.seedDefaultsIfEmpty(c.defaultNames)
            val branches = c.repo.branches.first()
            val subs = c.repo.subskills.first()
            c.backups.restore(DemoData.build(c.time.today(), c.time.zone(), branches, subs, c.defaultNames, { ctx.getString(it) }), restoreSettings = false)
            c.repo.reconcileAchievements()
        }
        rule.waitUntil(10_000) { c.state.value.quests.size == DEMO_QUESTS && c.state.value.unlocked.isNotEmpty() && c.state.value.settings == settings }
    }

    /** A single screen inside the app's theme, container and completion flow. */
    @Composable
    fun Host(settings: AppSettings, content: @Composable (Navigator) -> Unit) {
        val c = container
        LifeQuestTheme(settings) {
            CompositionLocalProvider(LocalAppContainer provides c) {
                val nav = rememberNavController()
                val scope = rememberCoroutineScope()
                val completer = remember { Completer(c, scope) }
                CompositionLocalProvider(LocalCompleter provides completer) {
                    GameBackground { content(remember(nav) { Navigator(nav) }) }
                    CompletionDialogs(completer)
                }
            }
        }
    }
}
