package hu.voxbenedicta.repertoire.ui.components

import androidx.compose.foundation.layout.BoxScope
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import hu.voxbenedicta.repertoire.ui.cosmos.CosmosBackdrop
import hu.voxbenedicta.repertoire.ui.space.LocalSpaceRig

/**
 * The backdrop of the whole app: the active world's living cosmos (sky, nebula, depth-layered
 * stars, painted scene, light and atmosphere). Kept under its 2.0 name so every screen that
 * draws on it moves into the active world automatically.
 */
@Composable
fun GameBackground(modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    CosmosBackdrop(modifier, rig = LocalSpaceRig.current, content = content)
}
