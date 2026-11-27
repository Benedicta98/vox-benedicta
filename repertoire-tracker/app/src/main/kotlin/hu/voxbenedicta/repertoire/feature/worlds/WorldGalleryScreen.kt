package hu.voxbenedicta.repertoire.feature.worlds

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar

/** Placeholder — replaced by the 3.0 implementation. */
@Composable
fun WorldGalleryScreen(navigator: Navigator) {
    Column(Modifier.fillMaxSize()) {
        DetailTopBar(stringResource(R.string.worlds_title), onBack = { navigator.back() })
    }
}
