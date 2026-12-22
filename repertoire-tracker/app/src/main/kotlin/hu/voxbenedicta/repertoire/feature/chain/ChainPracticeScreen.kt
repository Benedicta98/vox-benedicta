package hu.voxbenedicta.repertoire.feature.chain

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Canvas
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Replay
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import hu.voxbenedicta.repertoire.domain.practice.ChainPlanner
import hu.voxbenedicta.repertoire.domain.practice.ChainStep
import hu.voxbenedicta.repertoire.domain.practice.ChainStepKind
import hu.voxbenedicta.repertoire.domain.practice.Consolidation
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.RelicPanel
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.cosmos.CosmosBackdrop
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.theme.DetailTitleStyle
import hu.voxbenedicta.repertoire.ui.theme.LocalRtColors
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.theme.stateColor
import hu.voxbenedicta.repertoire.ui.theme.transitionColor
import hu.voxbenedicta.repertoire.util.rememberHaptics
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * Guided chaining practice: two-note transitions, anticipation and overlapping links,
 * growing runs. The musician only answers "clean" or "again"; the bar map is updated from
 * completed steps (see [ChainPlanner.effect]).
 */
@Composable
fun ChainPracticeScreen(pieceId: Long, initialRange: IntRange?, navigator: Navigator) {
    hu.voxbenedicta.repertoire.util.SilenceAmbience() // practice is for the music alone
    CompositionLocalProvider(LocalRtColors provides Rt.world.dark) {
        ChainSanctum(pieceId, initialRange, navigator)
    }
}

@Composable
private fun ChainSanctum(pieceId: Long, initialRange: IntRange?, navigator: Navigator) {
    val container = LocalAppContainer.current
    val piece by remember(pieceId) { container.repertoire.piece(pieceId) }.collectAsStateWithLifecycle(null)
    val session by container.sessions.active.collectAsStateWithLifecycle()
    var from by rememberSaveable { mutableIntStateOf(initialRange?.first ?: -1) }
    var to by rememberSaveable { mutableIntStateOf(initialRange?.last ?: -1) }
    var started by rememberSaveable { mutableStateOf(false) }

    DisposableEffect(Unit) {
        container.celebrations.deferred = true
        onDispose { container.celebrations.deferred = false }
    }
    val p = piece
    // Without an explicit range: the piece's return point.
    LaunchedEffect(p?.id) {
        if (p != null && (from < 0 || to < from || to >= p.totalBars)) {
            val r = container.insights.returnPoint(p)?.suggested ?: (0..minOf(3, p.totalBars - 1))
            from = r.first
            to = r.last
        }
    }
    LaunchedEffect(p?.id, from) {
        if (p != null && from >= 0 && !started) {
            val s = container.sessions.active.value
            if (s == null || s.currentPieceId != pieceId || s.mode != SessionMode.CHAINING) {
                container.startPractice(pieceId, SessionMode.CHAINING, range = from..to)
            } else if (!s.running) {
                container.sessions.resume()
            }
            started = true
        }
    }
    // A finished session leaves the screen (the reward screen takes over).
    val wrappingUp by container.wrappingUp.collectAsStateWithLifecycle()
    LaunchedEffect(session, started, wrappingUp) {
        if (started && session == null && !container.wrappingUp.value && container.pendingReport.value == null) navigator.back()
    }
    CosmosBackdrop(Modifier.fillMaxSize(), intensity = 0.45f, scene = false) {
        if (p == null || from < 0) return@CosmosBackdrop
        ChainBody(p, from..to, onRange = { r -> from = r.first; to = r.last }, navigator)
    }
}

@Composable
private fun ChainBody(p: Piece, range: IntRange, onRange: (IntRange) -> Unit, navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val scope = rememberCoroutineScope()
    val haptics = rememberHaptics()
    val settings by container.settings.settings.collectAsStateWithLifecycle()
    var unit by rememberSaveable { mutableIntStateOf(ChainPlanner.suggestedUnit(range)) }
    var planVersion by rememberSaveable { mutableIntStateOf(0) }
    val twoNotes = settings.chainTwoNotes
    // The plan is frozen when it is made, so steps do not vanish while progress is written.
    val plan = remember(p.id, range, unit, twoNotes, planVersion) { ChainPlanner.plan(p.progress, range, unit, twoNotes) }
    var stepIndex by rememberSaveable(p.id, range.first, range.last, unit, twoNotes, planVersion) { mutableIntStateOf(0) }
    var clean by rememberSaveable(stepIndex, planVersion) { mutableIntStateOf(0) }
    var totalClean by rememberSaveable { mutableIntStateOf(0) }
    var stepsDone by rememberSaveable { mutableIntStateOf(0) }
    var saved by remember { mutableStateOf(0) }
    var consolidation by remember(p.id, planVersion) { mutableStateOf(Consolidation()) }
    LaunchedEffect(p.id, planVersion) { consolidation = container.insights.consolidation(p) }
    LaunchedEffect(saved) { if (saved > 0) { delay(1800); saved = 0 } }

    val step = plan.steps.getOrNull(stepIndex)
    val untouched = stepIndex == 0 && clean == 0

    fun complete(s: ChainStep) {
        val commands = ChainPlanner.effect(s, p.progress, consolidation)
        stepsDone++
        if (commands.isNotEmpty()) {
            saved++
            scope.launch { commands.forEach { container.applyProgress(p.id, it) } }
        }
        stepIndex++
    }

    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
        DetailTopBar(
            title = p.fullTitle,
            subtitle = "${p.composer} · ${stringResource(R.string.chain_range, range.first + 1, range.last + 1)}",
            onBack = { navigator.back() },
        )
        Column(
            Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            EyebrowLine(stringResource(R.string.chain_eyebrow), Modifier.padding(top = 4.dp))
            ChainLane(p, range, step, Modifier.fillMaxWidth().height(132.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    stringResource(R.string.chain_step_of, (stepIndex + 1).coerceAtMost(plan.steps.size), plan.steps.size),
                    color = c.textSecondary, fontSize = 13.sp, modifier = Modifier.weight(1f),
                )
                AnimatedVisibility(saved > 0, enter = fadeIn(), exit = fadeOut()) {
                    Text("✓ " + stringResource(R.string.chain_saved), color = c.teal, fontSize = 13.sp)
                }
            }
            StepProgress(stepIndex, plan.steps.size)
            if (untouched) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    RtChip(stringResource(R.string.chain_unit_one), unit == 1, onClick = { unit = 1 })
                    RtChip(stringResource(R.string.chain_unit_two), unit == 2, onClick = { unit = 2 })
                }
                RtChip(
                    stringResource(R.string.chain_two_notes_toggle), twoNotes,
                    onClick = { container.settings.update { it.copy(chainTwoNotes = !it.chainTwoNotes) } },
                )
            }
            if (step != null) {
                StepCard(p, step, clean)
            } else {
                DonePanel(
                    steps = stepsDone, reps = totalClean,
                    // The next bars still to learn, starting one known bar early so they chain on.
                    next = ((range.last + 1) until p.totalBars).firstOrNull { p.progress.bars[it] < BarState.LEARNED.level }
                        ?.let { s -> (if (s > 0) s - 1 else s)..minOf(p.totalBars - 1, s + 3) },
                    onNext = { r -> onRange(r); planVersion++ },
                    onFinish = { scope.launch { container.finishSession() } },
                )
            }
            Spacer(Modifier.height(4.dp))
        }
        if (step != null) {
            Column(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    GhostButton(
                        stringResource(R.string.chain_again),
                        onClick = { clean = 0; haptics.tick() },
                        icon = Icons.Rounded.Replay,
                        modifier = Modifier.weight(1f).testTag("chain_again"),
                    )
                    GlowButton(
                        stringResource(R.string.chain_clean),
                        onClick = {
                            haptics.tick()
                            totalClean++
                            if (clean + 1 >= step.cleanReps) {
                                clean = 0
                                complete(step)
                            } else {
                                clean++
                            }
                        },
                        icon = RtIcons.Check,
                        modifier = Modifier.weight(1.3f).testTag("chain_clean"),
                    )
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    TextButton(onClick = { clean = 0; stepIndex++ }, modifier = Modifier.testTag("chain_skip")) {
                        Text(stringResource(R.string.chain_skip), color = c.textTertiary)
                    }
                    Spacer(Modifier.weight(1f))
                    TextButton(
                        onClick = { scope.launch { container.finishSession() } },
                        modifier = Modifier.testTag("chain_finish"),
                    ) { Text(stringResource(R.string.flow_finish), color = c.gold) }
                }
            }
        }
    }
}

@Composable
private fun StepProgress(index: Int, total: Int) {
    val c = Rt.colors
    Canvas(Modifier.fillMaxWidth().height(4.dp)) {
        drawRoundRect(c.outline.copy(alpha = 0.5f), cornerRadius = CornerRadius(size.height / 2))
        val f = if (total == 0) 1f else (index.toFloat() / total).coerceIn(0f, 1f)
        drawRoundRect(Brush.horizontalGradient(listOf(c.goldDeep, c.gold)), size = Size(size.width * f, size.height), cornerRadius = CornerRadius(size.height / 2))
    }
}

@Composable
private fun stepLabel(step: ChainStep): String = when (step.kind) {
    ChainStepKind.UNIT -> unitLabel(step.from, step.to)
    ChainStepKind.TWO_NOTES -> stringResource(R.string.chain_two_notes_title, step.from + 1, step.to + 1)
    ChainStepKind.ANTICIPATE -> stringResource(R.string.chain_anticipate_title, unitLabel(step.from, step.to), step.to + 2)
    ChainStepKind.LINK, ChainStepKind.RUN -> unitLabel(step.from, step.to)
}

@Composable
private fun unitLabel(from: Int, to: Int): String =
    if (from == to) stringResource(R.string.chain_bar, from + 1) else stringResource(R.string.chain_bars, from + 1, to + 1)

@Composable
private fun StepCard(p: Piece, step: ChainStep, clean: Int) {
    val c = Rt.colors
    val (eyebrow, hint) = when (step.kind) {
        ChainStepKind.UNIT -> R.string.chain_kind_unit_label to R.string.chain_hint_unit
        ChainStepKind.TWO_NOTES -> R.string.chain_kind_two_notes_label to R.string.chain_hint_two_notes
        ChainStepKind.ANTICIPATE -> R.string.chain_kind_anticipate_label to R.string.chain_hint_anticipate
        ChainStepKind.LINK -> R.string.chain_kind_link_label to R.string.chain_hint_link
        ChainStepKind.RUN -> R.string.chain_kind_run_label to R.string.chain_hint_run
    }
    RelicPanel(Modifier.fillMaxWidth().testTag("chain_step"), accent = c.gold, emphasis = 1.4f) {
        EyebrowLine(stringResource(eyebrow))
        Spacer(Modifier.height(6.dp))
        FitText(stepLabel(step), DetailTitleStyle, c.textPrimary, maxLines = 3, minScale = 0.8f)
        Spacer(Modifier.height(8.dp))
        Text(stringResource(hint), color = c.textSecondary, fontSize = 15.sp, lineHeight = 21.sp)
        val tempo = p.targetTempo
        if (tempo != null && (step.kind == ChainStepKind.TWO_NOTES || step.kind == ChainStepKind.UNIT)) {
            Spacer(Modifier.height(6.dp))
            Text(stringResource(R.string.chain_tempo, (tempo * 0.6f).roundToInt().coerceAtLeast(30)), color = c.teal, fontSize = 14.sp)
        }
        Spacer(Modifier.height(14.dp))
        val desc = stringResource(R.string.chain_reps, clean, step.cleanReps)
        Row(Modifier.semantics { contentDescription = desc }, horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            repeat(step.cleanReps) { i ->
                val on = i < clean
                Canvas(Modifier.size(16.dp)) {
                    val r = size.minDimension / 2
                    if (on) {
                        drawCircle(c.gold.copy(alpha = 0.3f), r * 1.0f)
                        drawCircle(c.gold, r * 0.62f)
                    } else {
                        drawCircle(c.outlineStrong, r * 0.6f, style = Stroke(1.4.dp.toPx()))
                    }
                }
            }
            Spacer(Modifier.size(6.dp))
            Text(desc, color = c.textTertiary, fontSize = 13.sp)
        }
    }
}

@Composable
private fun DonePanel(steps: Int, reps: Int, next: IntRange?, onNext: (IntRange) -> Unit, onFinish: () -> Unit) {
    val c = Rt.colors
    RelicPanel(Modifier.fillMaxWidth().testTag("chain_done"), accent = c.teal, emphasis = 1.6f) {
        EyebrowLine(stringResource(R.string.chain_eyebrow))
        Spacer(Modifier.height(6.dp))
        FitText(stringResource(R.string.chain_done_title), DetailTitleStyle, c.textPrimary, maxLines = 2)
        Spacer(Modifier.height(8.dp))
        Text(stringResource(R.string.chain_done_body, steps, reps), color = c.textSecondary, fontSize = 15.sp, lineHeight = 21.sp)
        Spacer(Modifier.height(14.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            if (next != null) {
                GhostButton(stringResource(R.string.chain_next_section), onClick = { onNext(next) }, icon = RtIcons.Constellation, modifier = Modifier.weight(1f).testTag("chain_next"))
            }
            GlowButton(stringResource(R.string.flow_finish), onClick = onFinish, icon = RtIcons.Check, modifier = Modifier.weight(1f).testTag("chain_done_finish"))
        }
    }
}

/**
 * The passage as a row of gems (bars) joined by threads (transitions); the current step is lit:
 * a ring around the unit, the two notes across a bar line, the anticipated first note, the
 * overlapping link or the growing run.
 */
@Composable
private fun ChainLane(p: Piece, range: IntRange, step: ChainStep?, modifier: Modifier) {
    val c = Rt.colors
    val fx = Rt.fx
    val clock = LocalCosmicClock.current
    val measurer = rememberTextMeasurer(cacheSize = 32)
    val labelStyle = androidx.compose.ui.text.TextStyle(color = c.textTertiary, fontSize = 11.sp, textAlign = TextAlign.Center)
    val bars = p.progress.bars
    val seams = p.progress.transitions
    val desc = stringResource(R.string.chain_range, range.first + 1, range.last + 1) + ": " +
        range.joinToString(", ") { "${it + 1}" + "★".repeat(bars[it].coerceIn(0, 4)) }
    Canvas(modifier.semantics { contentDescription = desc }) {
        val n = range.count()
        val gap = 6.dp.toPx()
        val w = ((size.width - gap * (n - 1)) / n).coerceIn(10.dp.toPx(), 46.dp.toPx())
        val total = w * n + gap * (n - 1)
        val x0 = (size.width - total) / 2
        val cy = size.height * 0.42f
        fun cx(i: Int) = x0 + (i - range.first) * (w + gap) + w / 2
        val t = clock.time.value
        val pulse = if (fx.motion) 0.75f + 0.25f * sin(t * 2.4f) else 1f

        // Threads between bars.
        for (i in range.first until range.last) {
            val lvl = if (i < p.progress.totalTransitions) seams[i] else 0
            val col = c.transitionColor(TransitionState.fromLevel(lvl))
            val a = Offset(cx(i) + w / 2, cy)
            val b = Offset(cx(i + 1) - w / 2, cy)
            if (lvl >= TransitionState.STABLE.level) drawLine(col.copy(alpha = 0.35f), a, b, strokeWidth = 7.dp.toPx(), cap = StrokeCap.Round, blendMode = BlendMode.Plus)
            drawLine(if (lvl == 0) c.outline else col, a, b, strokeWidth = if (lvl == 0) 1.dp.toPx() else 2.4.dp.toPx(), cap = StrokeCap.Round)
        }
        // Current step highlight (behind the gems).
        val glow = lerp(c.gold, Color.White, 0.25f)
        if (step != null) {
            fun ringAround(fromBar: Int, toBar: Int, alpha: Float) {
                val l = cx(fromBar) - w / 2 - 4.dp.toPx()
                val r = cx(toBar) + w / 2 + 4.dp.toPx()
                val h = w + 10.dp.toPx()
                drawRoundRect(glow.copy(alpha = 0.16f * alpha), Offset(l, cy - h / 2), Size(r - l, h), CornerRadius(h / 2))
                drawRoundRect(glow.copy(alpha = 0.9f * alpha), Offset(l, cy - h / 2), Size(r - l, h), CornerRadius(h / 2), style = Stroke(1.6.dp.toPx()))
            }
            when (step.kind) {
                ChainStepKind.UNIT -> ringAround(step.from, step.to, pulse)
                ChainStepKind.LINK -> ringAround(step.from, step.to, pulse)
                ChainStepKind.ANTICIPATE -> {
                    ringAround(step.from, step.to, pulse)
                    if (step.to + 1 <= range.last) {
                        val nx = cx(step.to + 1) - w / 2
                        drawRoundRect(glow.copy(alpha = 0.55f * pulse), Offset(nx, cy - w / 2), Size(w * 0.28f, w), CornerRadius(4.dp.toPx()))
                    }
                }
                ChainStepKind.TWO_NOTES -> {
                    val a = Offset(cx(step.from) + w * 0.32f, cy)
                    val b = Offset(cx(step.to) - w * 0.32f, cy)
                    val arc = Path().apply {
                        moveTo(a.x, a.y - w * 0.55f)
                        quadraticTo((a.x + b.x) / 2, cy - w * 1.25f, b.x, b.y - w * 0.55f)
                    }
                    drawPath(arc, glow.copy(alpha = 0.9f * pulse), style = Stroke(1.8.dp.toPx(), cap = StrokeCap.Round))
                    drawCircle(glow.copy(alpha = 0.3f * pulse), 7.dp.toPx(), Offset(a.x, a.y - w * 0.55f))
                    drawCircle(glow, 3.dp.toPx(), Offset(a.x, a.y - w * 0.55f))
                    drawCircle(glow.copy(alpha = 0.3f * pulse), 7.dp.toPx(), Offset(b.x, b.y - w * 0.55f))
                    drawCircle(glow, 3.dp.toPx(), Offset(b.x, b.y - w * 0.55f))
                }
                ChainStepKind.RUN -> {
                    val l = cx(step.from) - w / 2
                    val r = cx(step.to) + w / 2
                    val y = cy + w / 2 + 9.dp.toPx()
                    drawLine(glow.copy(alpha = 0.9f * pulse), Offset(l, y), Offset(r, y), strokeWidth = 2.dp.toPx(), cap = StrokeCap.Round)
                    drawLine(glow.copy(alpha = 0.9f * pulse), Offset(l, y), Offset(l, y - 6.dp.toPx()), strokeWidth = 2.dp.toPx(), cap = StrokeCap.Round)
                    drawLine(glow.copy(alpha = 0.9f * pulse), Offset(r, y), Offset(r, y - 6.dp.toPx()), strokeWidth = 2.dp.toPx(), cap = StrokeCap.Round)
                }
            }
        }
        // Bars as gems.
        for (i in range) {
            val lvl = bars[i]
            val col = c.stateColor(lvl)
            gem(Offset(cx(i), cy), w, col, lvl >= BarState.LEARNED.level, c.outlineStrong)
            if (n <= 12 || (i - range.first) % 2 == 0) {
                val label = measurer.measure((i + 1).toString(), labelStyle)
                drawText(label, topLeft = Offset(cx(i) - label.size.width / 2f, cy + w / 2 + 14.dp.toPx()))
            }
        }
    }
}

private fun DrawScope.gem(center: Offset, w: Float, col: Color, lit: Boolean, edge: Color) {
    val h = w
    val path = Path().apply {
        moveTo(center.x, center.y - h / 2)
        lineTo(center.x + w / 2, center.y - h * 0.18f)
        lineTo(center.x + w * 0.36f, center.y + h / 2)
        lineTo(center.x - w * 0.36f, center.y + h / 2)
        lineTo(center.x - w / 2, center.y - h * 0.18f)
        close()
    }
    if (lit) drawCircle(col.copy(alpha = 0.22f), w * 0.8f, center, blendMode = BlendMode.Plus)
    drawPath(path, Brush.verticalGradient(listOf(lerp(col, Color.White, 0.35f), col, lerp(col, Color.Black, 0.3f)), center.y - h / 2, center.y + h / 2))
    drawPath(path, if (lit) lerp(col, Color.White, 0.5f).copy(alpha = 0.8f) else edge, style = Stroke(1.dp.toPx()))
}
