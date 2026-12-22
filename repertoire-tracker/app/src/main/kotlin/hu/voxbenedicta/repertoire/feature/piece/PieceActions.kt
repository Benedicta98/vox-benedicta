package hu.voxbenedicta.repertoire.feature.piece

import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.ShareCard
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** The "more" menu of a work with everything behind it, the same wherever a work is open. */
@Composable
fun PieceActions(piece: Piece, navigator: Navigator, onDeleted: () -> Unit) {
    val container = LocalAppContainer.current
    val context = LocalContext.current
    var confirmDelete by remember { mutableStateOf(false) }
    PieceMenu(
        piece = piece,
        onJournal = { navigator.journal(piece.id) },
        onShare = { ShareCard.share(context, piece) },
        onEdit = { navigator.editPiece(piece.id) },
        onCategory = { cat -> container.appScope.launch { container.repertoire.setCategory(piece.id, cat) } },
        onArchive = { container.appScope.launch { container.repertoire.setArchived(piece.id, !piece.archived) } },
        onDelete = { confirmDelete = true },
    )
    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text(stringResource(R.string.delete_piece_title)) },
            text = { Text(stringResource(R.string.delete_piece_text, piece.title)) },
            confirmButton = {
                TextButton(onClick = {
                    confirmDelete = false
                    container.appScope.launch {
                        val s = container.sessions.active.value
                        if (s != null && s.accumulatedMs.keys.any { it == piece.id }) container.finishSession(discard = s.accumulatedMs.size == 1)
                        val cover = container.repertoire.deletePiece(piece.id)
                        container.covers.delete(cover)
                        withContext(Dispatchers.Main) { onDeleted() }
                    }
                }) { Text(stringResource(R.string.action_delete), color = Rt.colors.danger) }
            },
            dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text(stringResource(R.string.cancel)) } },
        )
    }
}
