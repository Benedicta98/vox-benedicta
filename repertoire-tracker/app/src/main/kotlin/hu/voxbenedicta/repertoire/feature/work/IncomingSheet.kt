package hu.voxbenedicta.repertoire.feature.work

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.irz.IrzField
import hu.voxbenedicta.repertoire.ui.irz.IrzSheet
import hu.voxbenedicta.repertoire.ui.irz.QuietNote
import hu.voxbenedicta.repertoire.ui.theme.Rt

/** Something was shared from another app (a score, a recording, an AI answer): which work does it belong to? */
@Composable
fun IncomingHost(navigator: Navigator) {
    val container = LocalAppContainer.current
    val c = Rt.colors
    val incoming by container.incoming.collectAsStateWithLifecycle()
    val overview by container.overview.collectAsStateWithLifecycle()
    val works = rememberWorks()
    val item = incoming ?: return
    var chosen by remember(item) { mutableStateOf<Long?>(null) }
    var search by remember(item) { mutableStateOf("") }
    val work = works.firstOrNull { it.id == chosen }
    if (work != null) {
        ImportSheet(work, { container.incoming.value = null }, incoming = item) { navigator.openPiece(work.id) }
        return
    }
    val what = if (item.uris.isNotEmpty()) pluralStringResource(R.plurals.incoming_files, item.uris.size, item.uris.size) else stringResource(R.string.incoming_text)
    IrzSheet(stringResource(R.string.incoming_title), { container.incoming.value = null }, eyebrow = what) {
        if (overview.loaded && overview.activePieces.isEmpty()) {
            QuietNote(stringResource(R.string.incoming_no_work))
            GlowButton(stringResource(R.string.ok), { container.incoming.value = null }, Modifier.fillMaxWidth())
        }
        if (works.size > 8) IrzField(search, { search = it }, stringResource(R.string.action_search))
        works.filter { w -> search.isBlank() || (w.piece.composer + " " + w.piece.fullTitle).contains(search.trim(), ignoreCase = true) }
            .sortedByDescending { it.piece.lastPracticedAt ?: 0L }.forEach { w ->
                LayeredCard(Modifier.fillMaxWidth().testTag("incoming_${w.id}"), onClick = { chosen = w.id }) {
                    Text(w.piece.composer, style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                    Text(w.piece.title, style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                }
            }
    }
}
