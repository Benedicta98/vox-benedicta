package hu.voxbenedicta.repertoire.feature.engage

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.ChevronLeft
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.engage.Recommender
import hu.voxbenedicta.repertoire.domain.engage.SessionOrigin
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import hu.voxbenedicta.repertoire.domain.progress.ProgressCommand
import hu.voxbenedicta.repertoire.domain.settings.FlowTimerMode
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.AdaptiveRow
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.theme.onState
import hu.voxbenedicta.repertoire.ui.theme.stateColor
import hu.voxbenedicta.repertoire.ui.theme.transitionColor
import hu.voxbenedicta.repertoire.util.formatClock
import hu.voxbenedicta.repertoire.util.rememberHaptics
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Flow mode: as little on screen as possible. The clock shows accumulated practice by
 * default (never a demand), bars are marked with one tap, and every reward waits for
 * the end of the session.
 */
@Composable
fun FlowScreen(pieceId: Long, initialRange: IntRange?, origin: SessionOrigin, navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val scope = rememberCoroutineScope()
    val haptics = rememberHaptics()
    val settings by container.settings.settings.collectAsStateWithLifecycle()
    val piece by remember(pieceId) { container.repertoire.piece(pieceId) }.collectAsStateWithLifecycle(null)
    val session by container.sessions.active.collectAsStateWithLifecycle()
    var started by rememberSaveable { mutableStateOf(false) }
    var startLearned by rememberSaveable { mutableIntStateOf(-1) }
    var startStable by rememberSaveable { mutableIntStateOf(-1) }

    DisposableEffect(Unit) {
        container.celebrations.deferred = true
        onDispose { container.celebrations.deferred = false }
    }
    LaunchedEffect(pieceId) {
        if (!started) {
            val s = container.sessions.active.value
            if (s == null || s.currentPieceId != pieceId || s.mode != SessionMode.FLOW) {
                container.startPractice(pieceId, SessionMode.FLOW, origin, initialRange)
            } else if (!s.running) {
                container.sessions.resume()
            }
            started = true
        }
    }
    // A finished session leaves the screen (the reward screen takes over).
    LaunchedEffect(session, started) {
        if (started && session == null && container.pendingReport.value == null) navigator.back()
    }

    val p = piece ?: return
    LaunchedEffect(p.id) {
        if (startLearned < 0) {
            startLearned = p.stats.learned
            startStable = p.stats.stable
        }
    }
    var fromBar by rememberSaveable { mutableIntStateOf(initialRange?.first ?: -1) }
    var toBar by rememberSaveable { mutableIntStateOf(initialRange?.last ?: -1) }
    if (fromBar < 0 || toBar < fromBar || toBar >= p.totalBars) {
        val frontier = Recommender.firstIndex(p.progress) { it < BarState.LEARNED.level } ?: 0
        val r = session?.focusRange?.takeIf { it.last < p.totalBars } ?: Recommender.window(frontier, 4, p.totalBars)
        fromBar = r.first
        toBar = r.last
    }
    val range = fromBar..toBar
    val size = range.count()

    fun apply(cmd: ProgressCommand) {
        haptics.tick()
        scope.launch { container.applyProgress(p.id, cmd) }
    }

    Column(
        Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconCircleButton(Icons.AutoMirrored.Rounded.ArrowBack, stringResource(R.string.action_back), { navigator.back() }, size = 40.dp, filled = false)
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.flow_title).uppercase(), style = EyebrowStyle, color = c.teal)
                FitText(p.composer, MaterialTheme.typography.labelMedium, c.textSecondary, maxLines = 1)
                FitText(p.fullTitle, MaterialTheme.typography.titleMedium, c.textPrimary, maxLines = 2, minScale = 0.8f)
            }
            TimerModeMenu(settings.flowTimerMode, settings.flowMinutes) { mode, minutes ->
                container.settings.update { it.copy(flowTimerMode = mode, flowMinutes = minutes) }
            }
        }

        FlowClock(settings.flowTimerMode, settings.flowMinutes, running = session?.running == true)

        // Focus range
        Column(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(c.surface.copy(alpha = 0.7f))
                .border(1.dp, c.outline, RoundedCornerShape(22.dp)).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconCircleButton(Icons.Rounded.ChevronLeft, stringResource(R.string.flow_prev), {
                    val n = size
                    fromBar = (fromBar - n).coerceAtLeast(0)
                    toBar = (fromBar + n - 1).coerceAtMost(p.totalBars - 1)
                }, size = 36.dp, filled = false)
                FitText(rangeText(range), MaterialTheme.typography.titleLarge, c.textPrimary, Modifier.weight(1f), maxLines = 1, textAlign = TextAlign.Center)
                IconCircleButton(Icons.Rounded.ChevronRight, stringResource(R.string.flow_next), {
                    val n = size
                    val start = (toBar + 1).coerceAtMost(p.totalBars - 1)
                    fromBar = start
                    toBar = (start + n - 1).coerceAtMost(p.totalBars - 1)
                }, size = 36.dp, filled = false)
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center, modifier = Modifier.fillMaxWidth()) {
                IconCircleButton(Icons.Rounded.Remove, stringResource(R.string.flow_fewer), { if (size > 1) toBar -= 1 }, size = 32.dp, filled = false)
                Text(stringResource(R.string.flow_bar_count, size), style = MaterialTheme.typography.labelMedium, color = c.textSecondary, modifier = Modifier.padding(horizontal = 10.dp))
                IconCircleButton(Icons.Rounded.Add, stringResource(R.string.flow_more), { if (size < 8 && toBar < p.totalBars - 1) toBar += 1 }, size = 32.dp, filled = false)
            }
            FlowBars(p, range, settings.bridgingEnabled, onBar = { apply(ProgressCommand.PromoteBars(listOf(it))) }, onBridge = { t ->
                val next = when (p.progress.transitionState(t)) {
                    TransitionState.NONE -> TransitionState.PRACTICING
                    TransitionState.PRACTICING -> TransitionState.STABLE
                    TransitionState.STABLE -> TransitionState.NONE
                }
                apply(ProgressCommand.SetTransitions(listOf(t), next))
            })
            Text(stringResource(R.string.flow_tap_hint), style = MaterialTheme.typography.bodySmall, color = c.textTertiary, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
            AdaptiveRow(Modifier.fillMaxWidth(), spacing = 8.dp, fitByWords = true) {
                GhostButton(stringResource(R.string.state_learned), onClick = { apply(ProgressCommand.RaiseBarsTo(range.toList(), BarState.LEARNED)) }, color = c.stateLearned, compact = true)
                GhostButton(stringResource(R.string.state_stable), onClick = { apply(ProgressCommand.RaiseBarsTo(range.toList(), BarState.STABLE)) }, color = c.stateStable, compact = true)
                GhostButton(stringResource(R.string.state_performance), onClick = { apply(ProgressCommand.RaiseBarsTo(range.toList(), BarState.PERFORMANCE_READY)) }, color = c.statePerformance, compact = true)
            }
        }

        // Documented progress in this session — quiet, no popups.
        val gainedLearned = (p.stats.learned - startLearned).coerceAtLeast(0)
        val gainedStable = (p.stats.stable - startStable).coerceAtLeast(0)
        Text(
            if (startLearned >= 0 && gainedLearned + gainedStable > 0) stringResource(R.string.flow_documented, gainedLearned, gainedStable)
            else stringResource(R.string.flow_documented_none),
            style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth(),
        )

        AdaptiveRow(Modifier.fillMaxWidth(), spacing = 10.dp) {
            val running = session?.running == true
            GhostButton(
                stringResource(if (running) R.string.action_pause else R.string.action_resume),
                onClick = { scope.launch { if (running) container.sessions.pause() else container.sessions.resume() } },
                icon = if (running) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
            )
            GlowButton(
                stringResource(R.string.flow_finish),
                onClick = {
                    scope.launch {
                        val report = container.finishSession()
                        // Navigation must happen on the main thread (the repository resumes elsewhere).
                        if (report == null) kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Main.immediate) { navigator.back() }
                    }
                },
                icon = Icons.Rounded.Check,
                modifier = Modifier.testTag("flow_finish"),
            )
        }
        Spacer(Modifier.height(8.dp))
    }
}

@Composable
private fun FlowClock(mode: FlowTimerMode, minutes: Int, running: Boolean) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val session by container.sessions.active.collectAsStateWithLifecycle()
    var now by remember { mutableLongStateOf(container.time.elapsed()) }
    LaunchedEffect(running) {
        while (true) {
            now = container.time.elapsed()
            delay(500)
        }
    }
    val total = session?.totalMs(now) ?: 0L
    val pulse = if (Rt.prefs.animations && running) {
        rememberInfiniteTransition(label = "breath").animateFloat(0.55f, 1f, infiniteRepeatable(tween(4000), RepeatMode.Reverse), label = "breathT").value
    } else {
        0.8f
    }
    Box(Modifier.fillMaxWidth().height(190.dp), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(180.dp)) {
            val r = this.size.minDimension / 2
            drawCircle(Brush.radialGradient(listOf(c.teal.copy(alpha = 0.22f * pulse * c.glow), Color.Transparent), center, r), r, center)
            drawCircle(c.teal.copy(alpha = 0.35f * pulse), r * 0.86f, center, style = Stroke(1.5.dp.toPx()))
            if (mode == FlowTimerMode.REMAINING) {
                val frac = (total / (minutes * 60_000f)).coerceIn(0f, 1f)
                drawArc(c.teal, -90f, 360f * frac, false, Offset(center.x - r * 0.86f, center.y - r * 0.86f), androidx.compose.ui.geometry.Size(r * 1.72f, r * 1.72f), style = Stroke(4.dp.toPx(), cap = androidx.compose.ui.graphics.StrokeCap.Round))
            }
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            when (mode) {
                FlowTimerMode.ELAPSED -> {
                    Text(formatClock(total), style = MaterialTheme.typography.displaySmall.copy(fontSize = 40.sp), color = c.textPrimary)
                    Text(stringResource(R.string.flow_elapsed_label), style = MaterialTheme.typography.labelMedium, color = c.textSecondary, textAlign = TextAlign.Center)
                }
                FlowTimerMode.REMAINING -> {
                    val left = (minutes * 60_000L - total).coerceAtLeast(0)
                    Text(formatClock(left), style = MaterialTheme.typography.displaySmall.copy(fontSize = 40.sp), color = c.textPrimary)
                    Text(
                        stringResource(if (left == 0L) R.string.flow_time_up else R.string.flow_remaining_label),
                        style = MaterialTheme.typography.labelMedium, color = c.textSecondary, textAlign = TextAlign.Center,
                        modifier = Modifier.width(150.dp),
                    )
                }
                FlowTimerMode.HIDDEN -> {
                    Text(stringResource(R.string.flow_hidden_label), style = MaterialTheme.typography.titleMedium, color = c.textSecondary, textAlign = TextAlign.Center, modifier = Modifier.width(140.dp))
                }
            }
            if (!running) Text(stringResource(R.string.flow_paused), style = MaterialTheme.typography.labelSmall, color = c.gold)
        }
    }
}

@Composable
private fun TimerModeMenu(mode: FlowTimerMode, minutes: Int, onChange: (FlowTimerMode, Int) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        IconCircleButton(Icons.Rounded.Schedule, stringResource(R.string.flow_clock_mode), { open = true }, size = 40.dp, filled = false)
        DropdownMenu(open, onDismissRequest = { open = false }) {
            DropdownMenuItem(text = { Text(stringResource(R.string.flow_mode_elapsed)) }, onClick = { open = false; onChange(FlowTimerMode.ELAPSED, minutes) }, trailingIcon = { if (mode == FlowTimerMode.ELAPSED) Icon(Icons.Rounded.Check, null) })
            listOf(10, 20, 30, 45).forEach { m ->
                DropdownMenuItem(
                    text = { Text(stringResource(R.string.flow_mode_remaining, m)) },
                    onClick = { open = false; onChange(FlowTimerMode.REMAINING, m) },
                    trailingIcon = { if (mode == FlowTimerMode.REMAINING && minutes == m) Icon(Icons.Rounded.Check, null) },
                )
            }
            DropdownMenuItem(text = { Text(stringResource(R.string.flow_mode_hidden)) }, onClick = { open = false; onChange(FlowTimerMode.HIDDEN, minutes) }, trailingIcon = { if (mode == FlowTimerMode.HIDDEN) Icon(Icons.Rounded.Check, null) })
        }
    }
}

/** Large tiles for the focus range; tap = one state up. Bridges between them when enabled. */
@Composable
private fun FlowBars(p: Piece, range: IntRange, bridging: Boolean, onBar: (Int) -> Unit, onBridge: (Int) -> Unit) {
    val c = Rt.colors
    val stateDesc = BarState.entries.associateWith { stringResource(it.labelRes()) }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
        range.forEachIndexed { k, i ->
            if (k > 0 && bridging) {
                val t = i - 1
                val ts = p.progress.transitionState(t)
                Box(
                    Modifier.size(width = 14.dp, height = 36.dp).clickable(role = Role.Button) { onBridge(t) }
                        .semantics { contentDescription = "bridge ${t + 1}" },
                    contentAlignment = Alignment.Center,
                ) {
                    Box(Modifier.size(width = 12.dp, height = 5.dp).clip(RoundedCornerShape(3.dp)).background(c.transitionColor(ts)).alpha(if (ts == TransitionState.NONE) 0.6f else 1f))
                }
            } else if (k > 0) {
                Spacer(Modifier.width(6.dp))
            }
            val st = p.progress.barState(i)
            Box(
                Modifier.weight(1f, fill = false).size(width = 46.dp, height = 56.dp).clip(RoundedCornerShape(12.dp))
                    .background(c.stateColor(st))
                    .border(1.dp, if (st == BarState.NOT_STARTED) c.stateNotStartedBorder else Color.White.copy(alpha = 0.25f), RoundedCornerShape(12.dp))
                    .clickable(role = Role.Button) { onBar(i) }
                    .semantics { contentDescription = "${i + 1}: ${stateDesc.getValue(st)}" },
                contentAlignment = Alignment.Center,
            ) {
                Text("${i + 1}", style = MaterialTheme.typography.titleMedium, color = c.onState(st))
            }
        }
    }
}

private fun BarState.labelRes(): Int = when (this) {
    BarState.NOT_STARTED -> R.string.state_not_started
    BarState.LEARNING -> R.string.state_learning
    BarState.LEARNED -> R.string.state_learned
    BarState.STABLE -> R.string.state_stable
    BarState.PERFORMANCE_READY -> R.string.state_performance
}
