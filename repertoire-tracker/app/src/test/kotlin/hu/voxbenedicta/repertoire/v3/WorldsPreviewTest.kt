package hu.voxbenedicta.repertoire.v3

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.ui.Modifier
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.ui.cosmos.CosmosBackdrop
import hu.voxbenedicta.repertoire.ui.cosmos.Worlds
import hu.voxbenedicta.repertoire.ui.cosmos.ornateFrame
import hu.voxbenedicta.repertoire.ui.cosmos.RelicShape
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import hu.voxbenedicta.repertoire.ui.theme.Rt
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w360dp-h740dp-xxhdpi")
class WorldsPreviewTest {
    @get:Rule val rule = createAndroidComposeRule<ComponentActivity>()

    @Test fun worlds() {
        var key by androidx.compose.runtime.mutableStateOf("celestial_archive")
        rule.setContent {
            RepertoireTheme(AppSettings(themeKey = key, animationsEnabled = false)) {
                CosmosBackdrop(Modifier.fillMaxSize()) {
                    Column(Modifier.padding(24.dp)) {
                        Text(key, style = hu.voxbenedicta.repertoire.ui.theme.MonumentalStyle, color = Rt.colors.textPrimary)
                        Box(Modifier.padding(top = 24.dp).size(300.dp, 160.dp).ornateFrame(Rt.world, true, 18.dp))
                    }
                }
            }
        }
        for (w in Worlds.ALL) {
            key = w.theme.key
            rule.waitForIdle(); Thread.sleep(800); org.robolectric.Shadows.shadowOf(android.os.Looper.getMainLooper()).idle(); rule.waitForIdle()
            rule.onRoot().captureRoboImage("build/screenshots/v3/world_${w.theme.key}.png")
        }
    }
}
