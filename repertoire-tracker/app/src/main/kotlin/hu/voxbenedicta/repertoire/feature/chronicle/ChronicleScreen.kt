package hu.voxbenedicta.repertoire.feature.chronicle

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar

@Composable
fun ChronicleScreen(navigator: Navigator) {
    DetailTopBar(stringResource(R.string.chronicle_title), onBack = { navigator.back() })
}
