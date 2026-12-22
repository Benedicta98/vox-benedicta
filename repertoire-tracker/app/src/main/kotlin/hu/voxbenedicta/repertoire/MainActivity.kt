package hu.voxbenedicta.repertoire

import android.content.Context
import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.foundation.layout.fillMaxSize
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.navigation.AppRoot
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import hu.voxbenedicta.repertoire.ui.theme.isAppDark
import hu.voxbenedicta.repertoire.util.LocaleHelper

class MainActivity : ComponentActivity() {

    override fun attachBaseContext(newBase: Context) {
        super.attachBaseContext(LocaleHelper.wrap(newBase))
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        val container = (application as RepertoireApp).container
        handleInvitation(intent)
        if (savedInstanceState == null) handleShared(intent)
        setContent {
            val settings by container.settings.settings.collectAsStateWithLifecycle()
            val dark = isAppDark(settings.themeMode)
            LaunchedEffect(dark) {
                val style = if (dark) {
                    SystemBarStyle.dark(Color.TRANSPARENT)
                } else {
                    SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
                }
                enableEdgeToEdge(statusBarStyle = style, navigationBarStyle = style)
            }
            val normalSession by container.sessions.active.collectAsStateWithLifecycle()
            val restPause by container.restPause.live.collectAsStateWithLifecycle()
            val practicing = normalSession ?: restPause?.sitting
            LaunchedEffect(settings.soundsEnabled, settings.soundEffects, settings.soundFanfares, settings.soundVolume) {
                hu.voxbenedicta.repertoire.util.SoundFx.configure(settings.soundsEnabled, settings.soundEffects, settings.soundFanfares, settings.soundVolume)
            }
            LaunchedEffect(settings.soundsEnabled, settings.ambientSound, settings.themeKey, settings.soundVolume) {
                hu.voxbenedicta.repertoire.util.Ambience.configure(settings.soundsEnabled && settings.ambientSound, settings.themeKey, settings.soundVolume)
            }
            LaunchedEffect(practicing != null) {
                hu.voxbenedicta.repertoire.util.Ambience.setPracticing(practicing != null)
                hu.voxbenedicta.repertoire.util.SoundFx.practicing = practicing != null
            }
            RepertoireTheme(settings) {
                val fx = hu.voxbenedicta.repertoire.ui.theme.Rt.fx
                LaunchedEffect(fx.highRefresh, fx.lowRefresh) {
                    runCatching { hu.voxbenedicta.repertoire.util.perf.RefreshRate.apply(this@MainActivity, fx.highRefresh, fx.lowRefresh) }
                }
                // The world answers the musician's real work (see WorldLife).
                val overview by container.overview.collectAsStateWithLifecycle()
                val life = androidx.compose.runtime.remember(overview.pieces, overview.totalXp) {
                    hu.voxbenedicta.repertoire.ui.cosmos.WorldLife.of(
                        overview.pieces, hu.voxbenedicta.repertoire.domain.xp.LevelSystem.levelFor(overview.totalXp).level,
                        container.time.today().toEpochDay(), container.time.zone(), container.time.now(),
                    )
                }
                CompositionLocalProvider(LocalAppContainer provides container, hu.voxbenedicta.repertoire.ui.cosmos.LocalWorldLife provides life) {
                    androidx.compose.foundation.layout.Box(androidx.compose.ui.Modifier.fillMaxSize()) {
                        AppRoot()
                        hu.voxbenedicta.repertoire.ui.components.CrashReportDialog()
                        if (settings.perfOverlay) {
                            hu.voxbenedicta.repertoire.util.perf.PerfHud(this@MainActivity, androidx.compose.ui.Modifier.align(androidx.compose.ui.Alignment.TopEnd))
                        }
                    }
                }
            }
        }
    }

    override fun onStart() {
        super.onStart()
        hu.voxbenedicta.repertoire.util.Ambience.setForeground(true)
    }

    override fun onStop() {
        hu.voxbenedicta.repertoire.util.Ambience.setForeground(false)
        super.onStop()
    }

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        handleInvitation(intent)
        handleShared(intent)
    }

    /** A session started within 30 minutes of opening an invitation is attributed to it (analytics only). */
    private fun handleInvitation(intent: android.content.Intent?) {
        if (intent?.getBooleanExtra(EXTRA_OPEN_REST_PAUSE, false) == true) {
            (application as RepertoireApp).container.openRestPause.value = true
            intent.removeExtra(EXTRA_OPEN_REST_PAUSE)
        }
        if (intent?.getBooleanExtra(hu.voxbenedicta.repertoire.notify.Invitations.EXTRA_FROM_NOTIFICATION, false) == true) {
            val container = (application as RepertoireApp).container
            container.notificationOriginUntil = container.time.now() + 30 * 60_000L
            intent.removeExtra(hu.voxbenedicta.repertoire.notify.Invitations.EXTRA_FROM_NOTIFICATION)
        }
    }

    /** Scores, recordings or texts another app sent here. Only content from other apps is taken, never a path. */
    private fun handleShared(intent: android.content.Intent?) {
        val i = intent ?: return
        if (i.action !in setOf(android.content.Intent.ACTION_SEND, android.content.Intent.ACTION_SEND_MULTIPLE, android.content.Intent.ACTION_VIEW)) return
        val uris = LinkedHashSet<android.net.Uri>()
        if (i.action == android.content.Intent.ACTION_VIEW) i.data?.let { uris += it }
        else {
            i.clipData?.let { clip -> for (k in 0 until clip.itemCount) clip.getItemAt(k).uri?.let { uris += it } }
            androidx.core.content.IntentCompat.getParcelableExtra(i, android.content.Intent.EXTRA_STREAM, android.net.Uri::class.java)?.let { uris += it }
            if (i.action == android.content.Intent.ACTION_SEND_MULTIPLE) androidx.core.content.IntentCompat.getParcelableArrayListExtra(i, android.content.Intent.EXTRA_STREAM, android.net.Uri::class.java)?.let { uris += it }
        }
        val safe = uris.filter { it.scheme == "content" && it.authority?.startsWith(packageName) == false }.take(50)
        val text = if (safe.isEmpty()) i.getStringExtra(android.content.Intent.EXTRA_TEXT)?.takeIf { it.isNotBlank() } else null
        if (safe.isNotEmpty() || text != null) (application as RepertoireApp).container.incoming.value = Incoming(safe, text)
        i.action = android.content.Intent.ACTION_MAIN // taken once
    }

    companion object {
        /** From the Rest-Pause notification: open the running cycle. */
        const val EXTRA_OPEN_REST_PAUSE = "open_rest_pause"
    }
}
