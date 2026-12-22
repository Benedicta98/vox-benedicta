package hu.voxbenedicta.repertoire.navigation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner

/**
 * Steps back once when what this screen shows no longer exists. A screen that is already on its
 * way out (it is still composed during its exit transition) must not pop the one below it.
 */
@Composable
fun LeaveWhenGone(gone: Boolean, navigator: Navigator) {
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(gone) { if (gone && lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)) navigator.back() }
}
