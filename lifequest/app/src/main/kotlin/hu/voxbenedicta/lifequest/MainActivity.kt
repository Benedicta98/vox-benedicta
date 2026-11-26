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
        setContent {
            val settings by container.settings.settings.collectAsStateWithLifecycle()
            val dark = isAppDark(settings.themeMode)
            LaunchedEffect(dark) {
                val style = if (dark) SystemBarStyle.dark(Color.TRANSPARENT) else SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
                enableEdgeToEdge(statusBarStyle = style, navigationBarStyle = style)
            }
            LifeQuestTheme(settings) {
                CompositionLocalProvider(LocalAppContainer provides container) { AppRoot() }
            }
        }
    }
}
