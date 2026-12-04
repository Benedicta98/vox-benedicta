package hu.voxbenedicta.lifequest.feature.focus

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Coffee
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material.icons.rounded.Shuffle
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.Icon
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.testTag
import hu.voxbenedicta.lifequest.domain.settings.FlowTimerMode
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.data.session.FocusSession
import hu.voxbenedicta.lifequest.data.session.InterleaveStep
import hu.voxbenedicta.lifequest.domain.model.LogSource
import hu.voxbenedicta.lifequest.domain.model.QuantityUnit
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.feature.quests.fmtAmount
import hu.voxbenedicta.lifequest.feature.quests.tierText
import hu.voxbenedicta.lifequest.feature.quests.unitText
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.ui.components.DetailTopBar
import hu.voxbenedicta.lifequest.ui.components.EmptyState
import hu.voxbenedicta.lifequest.ui.components.GhostButton
import hu.voxbenedicta.lifequest.ui.components.GlowButton
import hu.voxbenedicta.lifequest.ui.components.HexBadge
import hu.voxbenedicta.lifequest.ui.components.IconCircleButton
import hu.voxbenedicta.lifequest.ui.components.LayeredCard
import hu.voxbenedicta.lifequest.ui.components.ProgressRing
import hu.voxbenedicta.lifequest.ui.components.RtChip
import hu.voxbenedicta.lifequest.ui.components.Segmented
import hu.voxbenedicta.lifequest.ui.theme.EyebrowStyle
import hu.voxbenedicta.lifequest.ui.theme.IconCatalog
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.ui.theme.labelRes
import hu.voxbenedicta.lifequest.util.formatClock
import hu.voxbenedicta.lifequest.util.rememberHaptics
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private fun stepFor(unit: QuantityUnit): Double = when (unit) {
    QuantityUnit.WORDS -> 50.0
    QuantityUnit.KM -> 0.5
    QuantityUnit.MINUTES -> 5.0
    else -> 1.0
}

/** Focus mode (one activity) and interleaving mode (rotating activities). */
@Composable
fun FocusScreen(navigator: Navigator) {
    // Focus time is quiet: the world's ambience never plays here.
    hu.voxbenedicta.lifequest.util.SilenceAmbience()
    val c = Rt.colors
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    val s by container.focus.state.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val haptics = rememberHaptics()
    var summary by remember { mutableStateOf<FocusSession?>(null) }
    var now by remember { mutableLongStateOf(container.time.elapsed()) }
    val session = s
    LaunchedEffect(session?.running) {
        while (session?.running == true) { now = container.time.elapsed(); delay(250) }
        now = container.time.elapsed()
    }

    val settings = state.settings
    var minimal by rememberSaveable { mutableStateOf(false) }
    Column(Modifier.fillMaxSize()) {
        DetailTopBar(
            stringResource(if (session?.isInterleaving == true) R.string.interleave_title else R.string.flow_title), onBack = { navigator.back() },
            subtitle = if (session != null && !session.isInterleaving) stringResource(R.string.flow_subtitle) else null,
        ) {
            if (session != null && !session.isInterleaving) {
                TimerModeMenu(settings.flowTimerMode, settings.flowMinutes) { m, min -> container.settings.update { it.copy(flowTimerMode = m, flowMinutes = min) } }
                IconCircleButton(
                    if (minimal) Icons.Rounded.Visibility else Icons.Rounded.VisibilityOff,
                    stringResource(if (minimal) R.string.flow_show_controls else R.string.flow_minimal), { minimal = !minimal }, size = 40.dp, filled = false,
                )
            }
        }
        if (session == null) {
            if (summary == null) EmptyState(Icons.Rounded.PlayArrow, stringResource(R.string.focus_none_title), stringResource(R.string.focus_none_text), Modifier.padding(16.dp))
        } else {
            val quest = session.currentQuestId?.let { state.questById[it] }
            val branch = quest?.branchId?.let { state.branchById[it] }
            val col = branch?.let { c.branchColor(it.hue) } ?: c.teal
            val step = session.currentStep
            val stepTarget = (step?.minutes ?: 0) * 60_000L
            val stepElapsed = session.stepElapsedMs(now)
            val timeUp = session.isInterleaving && stepTarget > 0 && stepElapsed >= stepTarget
            var announced by remember { mutableStateOf(-1) }
            LaunchedEffect(timeUp, session.stepIndex) { if (timeUp && announced != session.stepIndex) { announced = session.stepIndex; haptics.confirm() } }

            Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(14.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                if (session.isInterleaving) {
                    val ringFraction = if (stepTarget > 0) stepElapsed.toFloat() / stepTarget else ((session.totalMs(now) / 1000) % 60) / 60f
                    ProgressRing(ringFraction, size = 220.dp, stroke = 12.dp, color = col) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text(
                                if (stepTarget > 0) formatClock((stepTarget - stepElapsed).coerceAtLeast(0)) else formatClock(quest?.let { session.questTotalMs(it.id, now) } ?: session.totalMs(now)),
                                style = MaterialTheme.typography.displayMedium, color = c.textPrimary,
                            )
                            Text(stringResource(R.string.session_total, formatClock(session.totalMs(now))), style = MaterialTheme.typography.labelMedium, color = c.textTertiary)
                        }
                    }
                } else {
                    FlowClock(settings.flowTimerMode, settings.flowMinutes, session.totalMs(now), session.running, col)
                }
                if (quest != null) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        HexBadge(IconCatalog.of(quest.iconKey), col, size = 44.dp)
                        Spacer(Modifier.width(10.dp))
                        Column {
                            Text(quest.title, style = MaterialTheme.typography.titleLarge, color = c.textPrimary, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            branch?.let { Text(it.name, style = MaterialTheme.typography.labelMedium, color = c.textSecondary) }
                        }
                    }
                    val tier = session.tiers[quest.id] ?: Tier.NORMAL
                    if (!minimal) {
                    Text(stringResource(R.string.size_now), style = MaterialTheme.typography.labelLarge, color = c.textSecondary)
                    Segmented(Tier.entries, tier, label = { "${stringResource(it.labelRes)}\n${tierText(quest, it)}" }, onSelect = { container.focus.setTier(quest.id, it) }, modifier = Modifier.fillMaxWidth())
                    if (quest.unit != QuantityUnit.NONE) {
                        val amount = session.amounts[quest.id] ?: 0.0
                        LayeredCard(Modifier.fillMaxWidth(), elevation = 2.dp) {
                            Text(stringResource(R.string.amount_tracker).uppercase(), style = EyebrowStyle, color = col)
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                IconCircleButton(Icons.Rounded.Remove, stringResource(R.string.decrease), { container.focus.addAmount(quest.id, -stepFor(quest.unit)) }, size = 52.dp)
                                Text("${fmtAmount(amount)} ${unitText(quest.unit, quest.customUnit, amount)}", style = MaterialTheme.typography.headlineMedium, color = c.textPrimary, textAlign = TextAlign.Center, modifier = Modifier.weight(1f))
                                IconCircleButton(Icons.Rounded.Add, stringResource(R.string.increase), { container.focus.addAmount(quest.id, stepFor(quest.unit)) }, size = 52.dp, tint = col)
                            }
                        }
                    }
                    }
                    if (!session.isInterleaving) Text(stringResource(R.string.flow_note), style = MaterialTheme.typography.labelSmall, color = c.textTertiary, textAlign = TextAlign.Center)
                } else if (session.isInterleaving) {
                    HexBadge(Icons.Rounded.Coffee, c.teal, size = 64.dp)
                    Text(stringResource(R.string.focus_break), style = MaterialTheme.typography.titleLarge, color = c.textPrimary)
                    Text(stringResource(R.string.focus_break_text), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center)
                }

                AnimatedVisibility(timeUp) {
                    LayeredCard(Modifier.fillMaxWidth(), accent = c.gold) {
                        Text(stringResource(R.string.step_done).uppercase(), style = EyebrowStyle, color = c.gold)
                        val next = session.interleave.getOrNull((session.stepIndex + 1) % session.interleave.size)
                        val nextName = next?.questId?.let { state.questById[it]?.title } ?: stringResource(R.string.focus_break)
                        Text(stringResource(R.string.step_next, nextName), style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                        Text(stringResource(R.string.step_choice), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            GlowButton(stringResource(R.string.action_switch), onClick = { container.focus.next() }, icon = Icons.AutoMirrored.Rounded.ArrowForward, compact = true, modifier = Modifier.weight(1f))
                            GhostButton(stringResource(R.string.action_keep_going), onClick = { container.focus.extendStep() }, compact = true, modifier = Modifier.weight(1f))
                        }
                    }
                }
                if (session.isInterleaving) {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        itemsIndexed(session.interleave) { i, st ->
                            val name = st.questId?.let { state.questById[it]?.title } ?: stringResource(R.string.focus_break)
                            RtChip("$name · ${st.minutes}′", i == session.stepIndex, { container.focus.jumpTo(i) }, color = c.violet)
                        }
                    }
                }
            }
            Row(Modifier.fillMaxWidth().navigationBarsPadding().padding(16.dp), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                IconCircleButton(if (session.running) Icons.Rounded.Pause else Icons.Rounded.PlayArrow, stringResource(if (session.running) R.string.action_pause else R.string.action_resume),
                    { if (session.running) container.focus.pause() else container.focus.resume() }, size = 56.dp, tint = c.teal)
                if (session.isInterleaving) IconCircleButton(Icons.AutoMirrored.Rounded.ArrowForward, stringResource(R.string.action_switch), { container.focus.next() }, size = 56.dp)
                GlowButton(stringResource(R.string.action_finish_log), onClick = { summary = container.focus.finish() }, icon = Icons.Rounded.Stop, modifier = Modifier.weight(1f).testTag("flow_finish"))
            }
        }
    }

    summary?.let { fin ->
        val questTimes = fin.questMs.filterValues { it >= 30_000 }.ifEmpty { fin.currentQuestId?.let { mapOf(it to 0L) } ?: emptyMap() }
        val tiers = remember(fin) { mutableStateMapOf<Long, Tier>().apply { questTimes.keys.forEach { put(it, fin.tiers[it] ?: Tier.NORMAL) } } }
        AlertDialog(
            onDismissRequest = { },
            title = { Text(stringResource(R.string.focus_summary)) },
            text = {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (questTimes.isEmpty()) item { Text(stringResource(R.string.focus_nothing)) }
                    questTimes.forEach { (qid, ms) ->
                        val q = state.questById[qid] ?: return@forEach
                        item {
                            Column {
                                Text(q.title, style = MaterialTheme.typography.titleSmall)
                                Text(formatClock(ms) + (fin.amounts[qid]?.let { " · ${fmtAmount(it)} ${unitText(q.unit, q.customUnit, it)}" } ?: ""), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                                Segmented(Tier.entries, tiers[qid] ?: Tier.NORMAL, label = { stringResource(it.labelRes) }, onSelect = { tiers[qid] = it })
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(modifier = Modifier.testTag("flow_log"), onClick = {
                    val chosen = questTimes.keys.associateWith { tiers[it] ?: Tier.NORMAL }
                    summary = null
                    // App scope: logging must finish even if this screen goes away.
                    container.appScope.launch {
                        val report = container.finishFocus(fin, chosen)
                        // Navigation must happen on the main thread; the reward screen opens from the app shell.
                        if (report == null) kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Main.immediate) { navigator.back() }
                    }
                }) { Text(stringResource(R.string.action_log)) }
            },
            dismissButton = { TextButton(onClick = { summary = null; navigator.back() }) { Text(stringResource(R.string.action_discard)) } },
        )
    }
}

/** The Flow clock: accumulated time by default, a chosen time frame, or no numbers at all. */
@Composable
private fun FlowClock(mode: FlowTimerMode, minutes: Int, totalMs: Long, running: Boolean, color: Color) {
    val c = Rt.colors
    val pulse = if (Rt.prefs.animations && running) {
        rememberInfiniteTransition(label = "breath").animateFloat(0.55f, 1f, infiniteRepeatable(tween(4000), RepeatMode.Reverse), label = "breathT").value
    } else {
        0.8f
    }
    Box(Modifier.fillMaxWidth().height(220.dp).testTag("flow_clock"), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(210.dp)) {
            val r = size.minDimension / 2
            drawCircle(Brush.radialGradient(listOf(color.copy(alpha = 0.24f * pulse * c.glow + 0.04f), Color.Transparent), center, r), r, center)
            drawCircle(color.copy(alpha = 0.35f * pulse), r * 0.86f, center, style = Stroke(1.5.dp.toPx()))
            if (mode == FlowTimerMode.REMAINING) {
                val frac = (totalMs / (minutes * 60_000f)).coerceIn(0f, 1f)
                drawArc(color, -90f, 360f * frac, false, androidx.compose.ui.geometry.Offset(center.x - r * 0.86f, center.y - r * 0.86f), androidx.compose.ui.geometry.Size(r * 1.72f, r * 1.72f), style = Stroke(5.dp.toPx(), cap = androidx.compose.ui.graphics.StrokeCap.Round))
            }
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            when (mode) {
                FlowTimerMode.ELAPSED -> {
                    Text(formatClock(totalMs), style = MaterialTheme.typography.displayMedium, color = c.textPrimary)
                    Text(stringResource(R.string.flow_elapsed_label), style = MaterialTheme.typography.labelMedium, color = c.textSecondary, textAlign = TextAlign.Center)
                }
                FlowTimerMode.REMAINING -> {
                    val left = (minutes * 60_000L - totalMs).coerceAtLeast(0)
                    Text(formatClock(left), style = MaterialTheme.typography.displayMedium, color = c.textPrimary)
                    Text(
                        stringResource(if (left == 0L) R.string.flow_time_up else R.string.flow_remaining_label),
                        style = MaterialTheme.typography.labelMedium, color = c.textSecondary, textAlign = TextAlign.Center, modifier = Modifier.width(170.dp),
                    )
                }
                FlowTimerMode.HIDDEN -> Text(stringResource(R.string.flow_hidden_label), style = MaterialTheme.typography.titleMedium, color = c.textSecondary, textAlign = TextAlign.Center, modifier = Modifier.width(160.dp))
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
            listOf(10, 25, 45, 60).forEach { m ->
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

@Composable
fun InterleaveSetupScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    val candidates = state.quests.filter { !it.archived }
    val steps = remember { mutableStateListOf<InterleaveStep>() }
    var menuFor by remember { mutableStateOf<Int?>(null) }
    LaunchedEffect(candidates.size) {
        if (steps.isEmpty() && candidates.isNotEmpty()) {
            candidates.filter { it.isHabit || it.projectId != null }.take(3).ifEmpty { candidates.take(3) }.forEach { steps += InterleaveStep(it.id, 5) }
            steps += InterleaveStep(null, 2)
        }
    }
    Column(Modifier.fillMaxSize()) {
        DetailTopBar(stringResource(R.string.interleave_title), onBack = { navigator.back() }, subtitle = stringResource(R.string.interleave_setup))
        LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            item { Text(stringResource(R.string.interleave_explain), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary) }
            itemsIndexed(steps) { i, st ->
                val q = st.questId?.let { state.questById[it] }
                LayeredCard(Modifier.fillMaxWidth(), contentPadding = PaddingValues(12.dp), elevation = 3.dp) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("${i + 1}.", style = MaterialTheme.typography.titleMedium, color = c.gold)
                        Spacer(Modifier.width(8.dp))
                        Box(Modifier.weight(1f)) {
                            TextButton(onClick = { menuFor = i }) {
                                Text(q?.title ?: stringResource(R.string.focus_break), maxLines = 1, overflow = TextOverflow.Ellipsis, color = if (q == null) c.teal else c.textPrimary)
                            }
                            DropdownMenu(menuFor == i, onDismissRequest = { menuFor = null }) {
                                DropdownMenuItem(text = { Text(stringResource(R.string.focus_break)) }, onClick = { steps[i] = st.copy(questId = null); menuFor = null })
                                candidates.forEach { cq -> DropdownMenuItem(text = { Text(cq.title) }, onClick = { steps[i] = st.copy(questId = cq.id); menuFor = null }) }
                            }
                        }
                        IconCircleButton(Icons.Rounded.Remove, stringResource(R.string.decrease), { steps[i] = st.copy(minutes = (st.minutes - 1).coerceAtLeast(1)) }, size = 34.dp)
                        Text("${st.minutes}′", style = MaterialTheme.typography.titleMedium, color = c.gold, modifier = Modifier.padding(horizontal = 8.dp))
                        IconCircleButton(Icons.Rounded.Add, stringResource(R.string.increase), { steps[i] = st.copy(minutes = (st.minutes + 1).coerceAtMost(120)) }, size = 34.dp)
                        IconCircleButton(Icons.Rounded.Delete, stringResource(R.string.action_delete), { steps.removeAt(i) }, size = 34.dp, filled = false, tint = c.textTertiary)
                    }
                }
            }
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    GhostButton(stringResource(R.string.add_step), onClick = { steps += InterleaveStep(candidates.firstOrNull()?.id, 5) }, icon = Icons.Rounded.Add, compact = true, enabled = candidates.isNotEmpty())
                    GhostButton(stringResource(R.string.add_break), onClick = { steps += InterleaveStep(null, 2) }, icon = Icons.Rounded.Coffee, compact = true)
                }
            }
            item { Text(stringResource(R.string.interleave_note), style = MaterialTheme.typography.bodySmall, color = c.textTertiary) }
        }
        Row(Modifier.fillMaxWidth().navigationBarsPadding().padding(16.dp)) {
            GlowButton(
                stringResource(R.string.start_interleave), icon = Icons.Rounded.Shuffle, color = c.violet, enabled = steps.any { it.questId != null }, modifier = Modifier.fillMaxWidth(),
                onClick = { container.focus.startInterleave(steps.toList()); navigator.back(); navigator.focus() },
            )
        }
    }
}
