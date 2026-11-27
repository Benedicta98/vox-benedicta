package hu.voxbenedicta.repertoire.feature.universe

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
fun UniverseExplorerScreen(navigator: Navigator, focusPieceId: Long?) {
    Column(Modifier.fillMaxSize()) {
        DetailTopBar(stringResource(R.string.universe_title), onBack = { navigator.back() })
    }
}
