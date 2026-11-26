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
            RepertoireTheme(settings) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    AppRoot()
                }
            }
        }
    }

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        handleInvitation(intent)
    }

    /** A session started within 30 minutes of opening an invitation is attributed to it (analytics only). */
    private fun handleInvitation(intent: android.content.Intent?) {
        if (intent?.getBooleanExtra(hu.voxbenedicta.repertoire.notify.Invitations.EXTRA_FROM_NOTIFICATION, false) == true) {
            val container = (application as RepertoireApp).container
            container.notificationOriginUntil = container.time.now() + 30 * 60_000L
            intent.removeExtra(hu.voxbenedicta.repertoire.notify.Invitations.EXTRA_FROM_NOTIFICATION)
        }
    }
}
