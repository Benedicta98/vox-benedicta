package hu.voxbenedicta.repertoire.feature.practice

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.EditCalendar
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.data.session.ActiveSession
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.domain.model.PracticeSession
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.stats.TodaySummary
import hu.voxbenedicta.repertoire.feature.engage.PracticeModesCard
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.GemDot
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.MedallionIcon
import hu.voxbenedicta.repertoire.ui.components.MonumentalHeader
import hu.voxbenedicta.repertoire.ui.components.ProgressRing
import hu.voxbenedicta.repertoire.ui.components.RelicPanel
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.components.SectionHeader
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.cosmos.metalColor
import hu.voxbenedicta.repertoire.ui.theme.NumeralStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.formatClock
import hu.voxbenedicta.repertoire.util.formatDateMillis
import hu.voxbenedicta.repertoire.util.formatDuration
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun PracticeScreen(navigator: Navigator) {
    hu.voxbenedicta.repertoire.util.SilenceAmbience() // practice is for the music alone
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
            .sortedWith(compareBy<Piece> { it.category.ordinal }.thenByDescending { it.lastPracticedAt ?: 0L })
    }

    LazyColumn(
        Modifier.fillMaxSize().testTag("practice_list"),
        contentPadding = PaddingValues(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            MonumentalHeader(
                stringResource(R.string.nav_practice),
                Modifier.statusBarsPadding().padding(start = 20.dp, end = 20.dp, top = 18.dp, bottom = 2.dp),
                eyebrow = stringResource(R.string.practice_eyebrow),
            )
        }
        item { TodayPanel(overview.today, Modifier.padding(horizontal = 16.dp)) }

        session?.let { s ->
            item { ActiveSessionPanel(s, overview.pieces, navigator, Modifier.padding(horizontal = 16.dp)) }
        }

        item(key = "thread") { hu.voxbenedicta.repertoire.feature.weave.ThreadCard(navigator, Modifier.padding(horizontal = 16.dp)) }

        item {
            PracticeModesCard(
                onFlow = { practiceTarget(overview.pieces)?.let { navigator.flow(it.id) } },
                onDiscovery = { navigator.discovery() },
                onSurprise = { navigator.discovery(surprise = true) },
                onInterleave = navigator::interleaveSetup,
                onChain = { practiceTarget(overview.pieces)?.let { navigator.chain(it.id) } },
                onRestPause = { navigator.restPause() },
                enabled = overview.pieces.any { !it.archived },
                interleaveEnabled = candidates.isNotEmpty(),
                starters = session == null,
                modifier = Modifier.padding(horizontal = 16.dp),
            )
        }

        item {
            SectionHeader(
                stringResource(R.string.focus_title), eyebrow = stringResource(R.string.focus_eyebrow),
                modifier = Modifier.padding(horizontal = 20.dp).padding(top = 6.dp),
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

        item(key = "recent_header") {
            SectionHeader(
                stringResource(R.string.recent_sessions), eyebrow = stringResource(R.string.practice_log),
                modifier = Modifier.padding(horizontal = 20.dp).padding(top = 6.dp),
            ) {
                GhostButton(stringResource(R.string.action_log_time), onClick = { showManual = true }, icon = Icons.Rounded.EditCalendar, compact = true, enabled = candidates.isNotEmpty() || overview.pieces.isNotEmpty(), modifier = Modifier.testTag("practice_log_time"))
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

/**
 * The piece the practice modes start with: the one still being learned that was practised
 * most recently (a piece never practised counts as the oldest), else any piece in use.
 */
internal fun practiceTarget(pieces: List<Piece>): Piece? =
    pieces.filter { !it.archived && !it.stats.isFullyLearned }.maxByOrNull { it.lastPracticedAt ?: 0L }
        ?: pieces.firstOrNull { !it.archived }

/** The manual log's default piece: the one practised last (a piece never practised counts as the oldest). */
internal fun lastPractised(pieces: List<Piece>): Piece? = pieces.maxByOrNull { it.lastPracticedAt ?: 0L }

/** Today's practice as a relic: time with the music, newly learned and newly stable bars (real results only). */
@Composable
private fun TodayPanel(today: TodaySummary, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val world = Rt.world
    val hairline = metalColor(world, c.isDark).copy(alpha = 0.35f)
    RelicPanel(modifier.fillMaxWidth(), accent = c.gold, emphasis = 0.9f, contentPadding = PaddingValues(horizontal = 14.dp, vertical = 14.dp)) {
        EyebrowLine(stringResource(R.string.practice_today), centered = true, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(10.dp))
        Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), verticalAlignment = Alignment.Top) {
            TodayFigure(formatDuration(today.practiceSecondsToday), stringResource(R.string.stat_practice_time), c.gold, Modifier.weight(1.15f))
            Box(Modifier.width(1.dp).fillMaxHeight().padding(vertical = 4.dp).background(hairline))
            TodayFigure(signed(today.newLearnedToday), stringResource(R.string.state_learned), c.stateLearned, Modifier.weight(1f))
            Box(Modifier.width(1.dp).fillMaxHeight().padding(vertical = 4.dp).background(hairline))
            TodayFigure(signed(today.newStableToday), stringResource(R.string.state_stable), c.stateStable, Modifier.weight(1f))
        }
    }
}

private fun signed(n: Int): String = if (n > 0) "+$n" else "$n"

@Composable
private fun TodayFigure(value: String, label: String, color: Color, modifier: Modifier = Modifier) {
    val c = Rt.colors
    Column(modifier.padding(horizontal = 6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            GemDot(color, size = 8.dp)
            Spacer(Modifier.width(6.dp))
            FitText(value, NumeralStyle, c.textPrimary, maxLines = 1, minScale = 0.6f, textAlign = TextAlign.Center)
        }
        Spacer(Modifier.height(2.dp))
        FitText(label, MaterialTheme.typography.labelMedium, c.textSecondary, maxLines = 2, minScale = 0.8f, textAlign = TextAlign.Center)
    }
}

@Composable
private fun ActiveSessionPanel(s: ActiveSession, pieces: List<Piece>, navigator: Navigator, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val scope = rememberCoroutineScope()
    var now by remember { mutableLongStateOf(container.time.elapsed()) }
    LaunchedEffect(s.running) {
        while (s.running) {
            now = container.time.elapsed(); delay(500)
        }
        now = container.time.elapsed()
    }
    RelicPanel(modifier.fillMaxWidth(), accent = c.teal, emphasis = 1.05f) {
        EyebrowLine(stringResource(R.string.session_active), color = c.teal)
        Spacer(Modifier.height(6.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                FitText(formatClock(s.totalMs(now)), NumeralStyle.copy(fontSize = 34.sp, lineHeight = 40.sp), c.textPrimary, maxLines = 1, minScale = 0.6f)
                Text(
                    pieces.firstOrNull { it.id == s.currentPieceId }?.fullTitle ?: "",
                    style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis,
                )
            }
            IconCircleButton(
                if (s.running) RtIcons.Pause else RtIcons.Play,
                stringResource(if (s.running) R.string.action_pause else R.string.action_resume),
                { scope.launch { if (s.running) container.sessions.pause() else container.sessions.resume() } },
                size = 50.dp, tint = c.teal,
            )
            Spacer(Modifier.width(10.dp))
            IconCircleButton(RtIcons.Stop, stringResource(R.string.action_finish), { scope.launch { container.finishSession() } }, size = 50.dp)
        }
        Spacer(Modifier.height(12.dp))
        GhostButton(
            stringResource(R.string.action_open), onClick = {
                when {
                    s.mode == SessionMode.INTERLEAVING && s.interleaving != null -> navigator.interleaveRun()
                    s.mode == SessionMode.FLOW -> navigator.flow(s.currentPieceId, s.focusRange, s.origin)
                    else -> navigator.barMap(s.currentPieceId)
                }
            },
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

@Composable
private fun FocusRow(piece: Piece, onStart: () -> Unit, modifier: Modifier = Modifier) {
    val c = Rt.colors
    LayeredCard(modifier.fillMaxWidth(), contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp), elevation = 4.dp, onClick = onStart) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            ProgressRing(piece.stats.learnedFraction, size = 46.dp, stroke = 4.dp) {
                Text("${piece.stats.learnedPercent}", style = NumeralStyle.copy(fontSize = 14.sp, lineHeight = 16.sp), color = c.textPrimary)
            }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(piece.composer, style = MaterialTheme.typography.labelMedium, color = c.textSecondary, maxLines = 1)
                Text(piece.fullTitle, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Spacer(Modifier.width(8.dp))
            MedallionIcon(RtIcons.Metronome, c.gold, size = 38.dp, contentDescription = stringResource(R.string.action_practice))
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
                                SessionMode.CHAINING -> R.string.chain_title
                                SessionMode.REST_PAUSE -> R.string.rp_title
                            },
                        ),
                        style = MaterialTheme.typography.labelSmall,
                        color = when (s.mode) {
                            SessionMode.INTERLEAVING -> c.violet
                            SessionMode.REST_PAUSE -> c.gold
                            else -> c.teal
                        },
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
    var piece by remember { mutableStateOf(lastPractised(pieces)) }
    var minutes by remember { mutableStateOf("30") }
    var daysAgo by remember { mutableStateOf(0) }
    var menu by remember { mutableStateOf(false) }
    val m = minutes.toIntOrNull()
    AlertDialog(
        onDismissRequest = onDismiss,
        modifier = Modifier.testTag("manual_log"),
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
