package hu.voxbenedicta.lifequest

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
import hu.voxbenedicta.lifequest.navigation.AppRoot
import hu.voxbenedicta.lifequest.ui.theme.LifeQuestTheme
import hu.voxbenedicta.lifequest.ui.theme.isAppDark
import hu.voxbenedicta.lifequest.util.LocaleHelper

class MainActivity : ComponentActivity() {
    override fun attachBaseContext(newBase: Context) {
        super.attachBaseContext(LocaleHelper.wrap(newBase))
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        val container = (application as LifeQuestApp).container
        noteNotificationOpen(intent)
        setContent {
            val settings by container.settings.settings.collectAsStateWithLifecycle()
            val dark = isAppDark(settings.themeMode)
            LaunchedEffect(dark) {
                val style = if (dark) SystemBarStyle.dark(Color.TRANSPARENT) else SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
                enableEdgeToEdge(statusBarStyle = style, navigationBarStyle = style)
            }
            val focusing by container.focus.state.collectAsStateWithLifecycle()
            LaunchedEffect(settings.soundsEnabled, settings.soundEffects, settings.soundFanfares, settings.soundVolume) {
                hu.voxbenedicta.lifequest.util.SoundFx.configure(settings.soundsEnabled, settings.soundEffects, settings.soundFanfares, settings.soundVolume)
            }
            LaunchedEffect(settings.soundsEnabled, settings.ambientSound, settings.themeKey, settings.soundVolume) {
                hu.voxbenedicta.lifequest.util.Ambience.configure(settings.soundsEnabled && settings.ambientSound, settings.themeKey, settings.soundVolume)
            }
            // A running focus session is quiet: no ambience, no sounds (the haptics still answer a tap).
            LaunchedEffect(focusing != null) {
                hu.voxbenedicta.lifequest.util.Ambience.setPracticing(focusing != null)
                hu.voxbenedicta.lifequest.util.SoundFx.practicing = focusing != null
            }
            LifeQuestTheme(settings) {
                val fx = hu.voxbenedicta.lifequest.ui.theme.Rt.fx
                LaunchedEffect(fx.highRefresh, fx.lowRefresh) {
                    runCatching { hu.voxbenedicta.lifequest.util.perf.RefreshRate.apply(this@MainActivity, fx.highRefresh, fx.lowRefresh) }
                }
                CompositionLocalProvider(LocalAppContainer provides container) {
                    androidx.compose.foundation.layout.Box(androidx.compose.ui.Modifier.fillMaxSize()) {
                        AppRoot()
                        hu.voxbenedicta.lifequest.ui.components.CrashReportDialog()
                        if (settings.perfOverlay) {
                            hu.voxbenedicta.lifequest.util.perf.PerfHud(this@MainActivity, androidx.compose.ui.Modifier.align(androidx.compose.ui.Alignment.TopEnd))
                        }
                    }
                }
            }
        }
    }

    override fun onStart() {
        super.onStart()
        hu.voxbenedicta.lifequest.util.Ambience.setForeground(true)
    }

    override fun onStop() {
        hu.voxbenedicta.lifequest.util.Ambience.setForeground(false)
        super.onStop()
    }

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        noteNotificationOpen(intent)
    }

    /** Activities started within 30 minutes of opening an invitation are attributed to it (analytics only). */
    private fun noteNotificationOpen(intent: android.content.Intent?) {
        if (intent?.getBooleanExtra(hu.voxbenedicta.lifequest.notify.Reminders.EXTRA_FROM_NOTIFICATION, false) == true) {
            val c = (application as LifeQuestApp).container
            c.notificationOriginUntil = c.time.now() + 30 * 60_000L
            intent.removeExtra(hu.voxbenedicta.lifequest.notify.Reminders.EXTRA_FROM_NOTIFICATION)
        }
    }
}
