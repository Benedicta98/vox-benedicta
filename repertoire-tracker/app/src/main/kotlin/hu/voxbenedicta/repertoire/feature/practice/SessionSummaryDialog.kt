package hu.voxbenedicta.repertoire.feature.practice

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.ui.components.StatTile
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.formatDuration

/** Positive wrap-up after a practice session ends. */
@Composable
fun SessionSummaryDialog() {
    val container = LocalAppContainer.current
    val summary by container.lastSummary.collectAsStateWithLifecycle()
    val overview by container.overview.collectAsStateWithLifecycle()
    val s = summary ?: return
    val c = Rt.colors
    AlertDialog(
        onDismissRequest = { container.lastSummary.value = null },
        containerColor = c.surfaceRaised,
        title = { Text(stringResource(R.string.summary_title), style = MaterialTheme.typography.headlineSmall) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StatTile(formatDuration(s.totalSeconds), stringResource(R.string.summary_time), Modifier.weight(1f), accent = c.teal)
                    StatTile("+${s.xpGained}", "XP", Modifier.weight(1f), accent = c.gold)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StatTile("+${s.newLearned}", stringResource(R.string.summary_learned), Modifier.weight(1f), accent = c.stateLearned)
                    StatTile("+${s.newStable}", stringResource(R.string.summary_stable), Modifier.weight(1f), accent = c.stateStable)
                }
                if (s.newPerformance > 0 || s.newStableTransitions > 0) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        StatTile("+${s.newPerformance}", stringResource(R.string.state_performance), Modifier.weight(1f), accent = c.statePerformance)
                        StatTile("+${s.newStableTransitions}", stringResource(R.string.bridges), Modifier.weight(1f), accent = c.bridgeStable)
                    }
                }
                s.pieceSeconds.entries.sortedByDescending { it.value }.forEach { (id, secs) ->
                    Row(Modifier.fillMaxWidth()) {
                        Text(
                            overview.pieces.firstOrNull { it.id == id }?.title ?: "?",
                            style = MaterialTheme.typography.bodySmall, color = c.textSecondary,
                            modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis,
                        )
                        Text(formatDuration(secs), style = MaterialTheme.typography.labelMedium, color = c.textPrimary)
                    }
                }
                Text(stringResource(R.string.summary_note), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
            }
        },
        confirmButton = { TextButton(onClick = { container.lastSummary.value = null }) { Text(stringResource(R.string.ok)) } },
    )
}
