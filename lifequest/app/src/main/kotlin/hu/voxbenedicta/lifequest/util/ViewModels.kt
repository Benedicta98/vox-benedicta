package hu.voxbenedicta.lifequest.util

import androidx.compose.runtime.Composable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewmodel.compose.viewModel
import hu.voxbenedicta.lifequest.AppContainer
import hu.voxbenedicta.lifequest.LocalAppContainer

/** ViewModel bound to the current back-stack entry, built from the app container. */
@Composable
inline fun <reified VM : ViewModel> rtViewModel(key: String? = null, crossinline create: (AppContainer) -> VM): VM {
    val container = LocalAppContainer.current
    return viewModel(key = key) { create(container) }
}
