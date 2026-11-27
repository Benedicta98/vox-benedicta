package hu.voxbenedicta.repertoire.feature.musicdiscovery

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar

/** Music Discovery (IMSLP catalog + personal recommendations). Placeholder until the module lands. */
@Composable
fun MusicDiscoveryScreen(navigator: Navigator, shelf: String? = null) {
    Column(Modifier.fillMaxSize()) {
        DetailTopBar(stringResource(R.string.music_discovery_title), onBack = { navigator.back() })
    }
}
