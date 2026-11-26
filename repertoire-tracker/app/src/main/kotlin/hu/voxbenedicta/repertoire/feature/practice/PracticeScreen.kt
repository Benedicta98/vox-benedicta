package hu.voxbenedicta.repertoire.feature.practice

import hu.voxbenedicta.repertoire.feature.engage.PracticeModesCard
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.EditCalendar
import androidx.compose.material.icons.rounded.MyLocation
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Shuffle
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.domain.model.PracticeSession
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.ProgressRing
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.components.ScreenTitle
import hu.voxbenedicta.repertoire.ui.components.SectionHeader
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.formatClock
import hu.voxbenedicta.repertoire.util.formatDateMillis
import hu.voxbenedicta.repertoire.util.formatDuration
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun PracticeScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    val session by container.sessions.active.collectAsStateWithLifecycle()
    val recent by remember { container.activity.recentSessions(20) }.collectAsStateWithLifecycle(emptyList())
    val scope = rememberCoroutineScope()
    var showManual by remember { mutableStateOf(false) }
    var deleteSession by remember { mutableStateOf<PracticeSession?>(null) }
    val pieceNames = remember(overview.pieces) { overview.pieces.associate { it.id to it.title } }
    val candidates = remember(overview.pieces) {
        overview.pieces.filter { !it.archived && it.category != PieceCategory.LATER }
            .sortedWith(compareBy<Piece> { it.category.ordinal }.thenByDescending { it.lastPracticedAt ?: 0 })
    }

    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item { ScreenTitle(stringResource(R.string.nav_practice), eyebrow = stringResource(R.string.practice_eyebrow)) }
        if (session == null) {
            item {
                PracticeModesCard(
                    onFlow = {
                        val target = overview.pieces.filter { !it.archived && !it.stats.isFullyLearned }.maxByOrNull { it.lastPracticedAt ?: 0 }
                            ?: overview.pieces.firstOrNull { !it.archived }
                        if (target != null) navigator.flow(target.id)
                    },
                    onDiscovery = { navigator.discovery() },
                    onSurprise = { navigator.discovery(surprise = true) },
                    enabled = overview.pieces.any { !it.archived },
                    modifier = Modifier.padding(horizontal = 16.dp),
                )
            }
        }

        session?.let { s ->
            item {
                var now by remember { mutableLongStateOf(container.time.elapsed()) }
                LaunchedEffect(s.running) {
                    while (s.running) {
                        now = container.time.elapsed(); delay(500)
                    }
                    now = container.time.elapsed()
                }
                LayeredCard(Modifier.fillMaxWidth().padding(horizontal = 16.dp), accent = c.teal) {
                    Text(stringResource(R.string.session_active).uppercase(), style = EyebrowStyle, color = c.teal)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(formatClock(s.totalMs(now)), style = MaterialTheme.typography.displayMedium, color = c.textPrimary)
                            Text(
                                overview.pieces.firstOrNull { it.id == s.currentPieceId }?.fullTitle ?: "",
                                style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis,
                            )
                        }
                        IconCircleButton(
                            if (s.running) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                            stringResource(if (s.running) R.string.action_pause else R.string.action_resume),
                            { scope.launch { if (s.running) container.sessions.pause() else container.sessions.resume() } },
                            size = 52.dp, tint = c.teal,
                        )
                        Spacer(Modifier.width(10.dp))
                        IconCircleButton(Icons.Rounded.Stop, stringResource(R.string.action_finish), { scope.launch { container.finishSession() } }, size = 52.dp)
                    }
                    Spacer(Modifier.height(10.dp))
                    GhostButton(
                        stringResource(R.string.action_open), onClick = {
                            if (s.mode == SessionMode.INTERLEAVING && s.interleaving != null) navigator.interleaveRun() else navigator.openPiece(s.currentPieceId)
                        },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }

        item {
            LayeredCard(Modifier.fillMaxWidth().padding(horizontal = 16.dp), accent = c.violet) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(48.dp).clip(CircleShape).background(c.violet.copy(alpha = 0.18f)), contentAlignment = Alignment.Center) {
                        Icon(Icons.Rounded.Shuffle, null, tint = c.violet)
                    }
                    Spacer(Modifier.width(14.dp))
                    Column(Modifier.weight(1f)) {
                        Text(stringResource(R.string.interleave_title), style = MaterialTheme.typography.headlineSmall, color = c.textPrimary)
                        Text(stringResource(R.string.interleave_text), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                    }
                }
                Spacer(Modifier.height(14.dp))
                GlowButton(
                    stringResource(R.string.action_setup_interleave), onClick = navigator::interleaveSetup,
                    color = c.violet, icon = Icons.Rounded.Shuffle, modifier = Modifier.fillMaxWidth(),
                    enabled = candidates.size >= 1,
                )
            }
        }

        item {
            SectionHeader(
                stringResource(R.string.focus_title), eyebrow = stringResource(R.string.focus_eyebrow),
                modifier = Modifier.padding(horizontal = 20.dp),
            )
        }
        if (candidates.isEmpty()) {
            item {
                Text(
                    stringResource(R.string.practice_no_pieces), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary,
                    modifier = Modifier.padding(horizontal = 20.dp),
                )
            }
        }
        items(candidates, key = { it.id }) { piece ->
            FocusRow(piece, onStart = { navigator.openPiece(piece.id, practice = true) }, modifier = Modifier.padding(horizontal = 16.dp))
        }

        item {
            SectionHeader(
                stringResource(R.string.recent_sessions), eyebrow = stringResource(R.string.practice_log),
                modifier = Modifier.padding(horizontal = 20.dp).padding(top = 6.dp),
            ) {
                GhostButton(stringResource(R.string.action_log_time), onClick = { showManual = true }, icon = Icons.Rounded.EditCalendar, compact = true, enabled = candidates.isNotEmpty() || overview.pieces.isNotEmpty())
            }
        }
        if (recent.isEmpty()) {
            item {
                Text(stringResource(R.string.no_sessions), style = MaterialTheme.typography.bodyMedium, color = c.textTertiary, modifier = Modifier.padding(horizontal = 20.dp))
            }
        }
        items(recent, key = { "s${it.id}" }) { s ->
            SessionRow(s, pieceNames, onDelete = { deleteSession = s }, modifier = Modifier.padding(horizontal = 16.dp))
        }
    }

    if (showManual) {
        ManualLogDialog(
            pieces = overview.pieces.filter { !it.archived },
            onDismiss = { showManual = false },
            onSave = { pieceId, minutes, daysAgo ->
                showManual = false
                scope.launch { container.activity.logManualPractice(pieceId, minutes, container.time.today().minusDays(daysAgo.toLong())) }
            },
        )
    }
    deleteSession?.let { s ->
        AlertDialog(
            onDismissRequest = { deleteSession = null },
            title = { Text(stringResource(R.string.delete_session_title)) },
            text = { Text(stringResource(R.string.delete_session_text)) },
            confirmButton = {
                TextButton(onClick = { scope.launch { container.activity.deleteSession(s.id) }; deleteSession = null }) {
                    Text(stringResource(R.string.action_delete), color = c.danger)
                }
            },
            dismissButton = { TextButton(onClick = { deleteSession = null }) { Text(stringResource(R.string.cancel)) } },
        )
    }
}

@Composable
private fun FocusRow(piece: Piece, onStart: () -> Unit, modifier: Modifier = Modifier) {
    val c = Rt.colors
    LayeredCard(modifier.fillMaxWidth(), contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp), elevation = 4.dp, onClick = onStart) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            ProgressRing(piece.stats.learnedFraction, size = 46.dp, stroke = 4.dp) {
                Text("${piece.stats.learnedPercent}", style = MaterialTheme.typography.labelLarge, color = c.textPrimary)
            }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(piece.composer, style = MaterialTheme.typography.labelMedium, color = c.textSecondary, maxLines = 1)
                Text(piece.fullTitle, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Icon(Icons.Rounded.MyLocation, stringResource(R.string.action_practice), tint = c.gold)
        }
    }
}

@Composable
private fun SessionRow(s: PracticeSession, names: Map<Long, String>, onDelete: () -> Unit, modifier: Modifier = Modifier) {
    val c = Rt.colors
    LayeredCard(modifier.fillMaxWidth(), contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp), elevation = 2.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(formatDateMillis(s.startedAt), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                    Spacer(Modifier.width(8.dp))
                    Text(
                        stringResource(
                            when (s.mode) {
                                SessionMode.FOCUS -> R.string.session_focus
                                SessionMode.INTERLEAVING -> R.string.session_interleaving
                                SessionMode.MANUAL -> R.string.session_manual
                                SessionMode.FLOW -> R.string.session_flow
                            },
                        ),
                        style = MaterialTheme.typography.labelSmall, color = if (s.mode == SessionMode.INTERLEAVING) c.violet else c.teal,
                    )
                }
                Text(formatDuration(s.totalSeconds), style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                Text(
                    s.pieces.sortedByDescending { it.seconds }.joinToString(" · ") { names[it.pieceId] ?: "?" },
                    style = MaterialTheme.typography.bodySmall, color = c.textTertiary, maxLines = 1, overflow = TextOverflow.Ellipsis,
                )
            }
            IconCircleButton(Icons.Rounded.Delete, stringResource(R.string.action_delete), onDelete, size = 36.dp, filled = false, tint = c.textTertiary)
        }
    }
}

@Composable
private fun ManualLogDialog(pieces: List<Piece>, onDismiss: () -> Unit, onSave: (Long, Int, Int) -> Unit) {
    val c = Rt.colors
    var piece by remember { mutableStateOf(pieces.maxByOrNull { it.lastPracticedAt ?: 0 }) }
    var minutes by remember { mutableStateOf("30") }
    var daysAgo by remember { mutableStateOf(0) }
    var menu by remember { mutableStateOf(false) }
    val m = minutes.toIntOrNull()
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.log_time_title)) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Box {
                    GhostButton(piece?.title ?: stringResource(R.string.choose_piece), onClick = { menu = true }, modifier = Modifier.fillMaxWidth())
                    DropdownMenu(menu, onDismissRequest = { menu = false }) {
                        pieces.forEach { p -> DropdownMenuItem(text = { Text("${p.composer}: ${p.fullTitle}") }, onClick = { piece = p; menu = false }) }
                    }
                }
                OutlinedTextField(
                    minutes, { minutes = it.filter(Char::isDigit).take(3) }, label = { Text(stringResource(R.string.minutes)) },
                    singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    RtChip(stringResource(R.string.time_today), daysAgo == 0, { daysAgo = 0 })
                    RtChip(stringResource(R.string.time_yesterday), daysAgo == 1, { daysAgo = 1 })
                    RtChip(stringResource(R.string.time_days_ago, 2), daysAgo == 2, { daysAgo = 2 })
                }
                Text(stringResource(R.string.log_time_hint), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
            }
        },
        confirmButton = {
            TextButton(enabled = piece != null && m != null && m in 1..1440, onClick = { onSave(piece!!.id, m!!, daysAgo) }) {
                Text(stringResource(R.string.action_save))
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.cancel)) } },
    )
}
