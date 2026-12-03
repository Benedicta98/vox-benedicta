package hu.voxbenedicta.repertoire.feature.engage

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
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
import androidx.compose.material.icons.rounded.ChevronLeft
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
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
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.pointerInput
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
import hu.voxbenedicta.repertoire.domain.settings.VisualQuality
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.AdaptiveRow
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.cosmos.RelicShape
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.cosmos.metalColor
import hu.voxbenedicta.repertoire.ui.theme.DetailTitleStyle
import hu.voxbenedicta.repertoire.ui.theme.EngravedEyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.LocalRtColors
import hu.voxbenedicta.repertoire.ui.theme.MonumentalStyle
import hu.voxbenedicta.repertoire.ui.theme.NumeralStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.theme.onState
import hu.voxbenedicta.repertoire.ui.theme.stateColor
import hu.voxbenedicta.repertoire.ui.theme.transitionColor
import hu.voxbenedicta.repertoire.util.formatClock
import hu.voxbenedicta.repertoire.util.rememberHaptics
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin

private const val FLOW_TAU = (2 * PI).toFloat()

/** Seconds of one breath of the Flow light. */
private const val BREATH_SEC = 6f

/**
 * How brightly the Flow light burns after [gained] documented steps in this session (a bar
 * or bridge raised by one state). 0.35 at the start, approaching 1; monotonic, so the light
 * only ever reflects what was really marked.
 */
internal fun flowLightLevel(gained: Int): Float = 0.35f + 0.65f * (1f - exp(-gained.coerceAtLeast(0) / 10f))

/** Sum of every documented level of a piece (bars and bridges). */
private fun Piece.levelSum(): Int =
    progress.bars.indices.sumOf { progress.bars[it] } + progress.transitions.indices.sumOf { progress.transitions[it] }

/**
 * Flow mode — a quiet sanctuary for deep practice. The world sinks into near-black; a single
 * light breathes slowly (≈ 6 s) and grows a little brighter with every bar marked in this
 * session. The clock shows accumulated practice by default (never a demand), bars are marked
 * with one tap, controls recede until touched, and every reward waits for the end.
 * Flow is always night: it uses the world's dark palette even when the app is light.
 */
@Composable
fun FlowScreen(pieceId: Long, initialRange: IntRange?, origin: SessionOrigin, navigator: Navigator) {
    hu.voxbenedicta.repertoire.util.SilenceAmbience() // practice is for the music alone
    CompositionLocalProvider(LocalRtColors provides Rt.world.dark) {
        FlowSanctum(pieceId, initialRange, origin, navigator)
    }
}

@Composable
private fun FlowSanctum(pieceId: Long, initialRange: IntRange?, origin: SessionOrigin, navigator: Navigator) {
    val container = LocalAppContainer.current
    val piece by remember(pieceId) { container.repertoire.piece(pieceId) }.collectAsStateWithLifecycle(null)
    val session by container.sessions.active.collectAsStateWithLifecycle()
    var started by rememberSaveable { mutableStateOf(false) }
    var startLearned by rememberSaveable { mutableIntStateOf(-1) }
    var startStable by rememberSaveable { mutableIntStateOf(-1) }
    var startLevels by rememberSaveable { mutableIntStateOf(-1) }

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
    val p = piece
    LaunchedEffect(p?.id) {
        if (p != null && startLearned < 0) {
            startLearned = p.stats.learned
            startStable = p.stats.stable
            startLevels = p.levelSum()
        }
    }
    val gainedSteps = if (p != null && startLevels >= 0) (p.levelSum() - startLevels).coerceAtLeast(0) else 0

    // Controls recede to low contrast until the musician touches the screen (or pauses).
    var touches by remember { mutableIntStateOf(0) }
    var awake by remember { mutableStateOf(false) }
    LaunchedEffect(touches) {
        if (touches > 0) {
            awake = true
            delay(6_000)
            awake = false
        }
    }
    val animations = Rt.prefs.animations
    val wake = animateFloatAsState(
        if (awake || session?.running == false) 1f else 0f,
        if (animations) tween(if (awake) 220 else 1600) else snap(),
        label = "flowWake",
    )

    Box(
        Modifier
            .fillMaxSize()
            .pointerInput(Unit) {
                // Observe only (nothing is consumed): the touch still reaches the controls.
                awaitPointerEventScope {
                    while (true) {
                        if (awaitPointerEvent(PointerEventPass.Initial).type == PointerEventType.Press) touches++
                    }
                }
            },
    ) {
        FlowBackdrop(flowLightLevel(gainedSteps))
        if (p != null) {
            FlowBody(
                p = p,
                initialRange = initialRange,
                gainedLearned = if (startLearned >= 0) (p.stats.learned - startLearned).coerceAtLeast(0) else 0,
                gainedStable = if (startStable >= 0) (p.stats.stable - startStable).coerceAtLeast(0) else 0,
                wake = wake,
                navigator = navigator,
            )
        }
    }
}

/**
 * The room: the world sunk into near-black, one slow breathing light (brighter with
 * [level]) and, on Cinematic only, a few very faint motes. Everything reads the cosmic
 * clock inside the draw phase; without motion the light is a static soft glow.
 */
@Composable
private fun FlowBackdrop(level: Float) {
    val world = Rt.world
    val fx = Rt.fx
    val clock = LocalCosmicClock.current
    val glow = animateFloatAsState(level, if (Rt.prefs.animations) tween(2600, easing = FastOutSlowInEasing) else snap(), label = "flowLight")
    val motes = fx.motion && fx.detail >= 3 && fx.particles > 0
    Spacer(
        Modifier.fillMaxSize().drawWithCache {
            val w = size.width
            val h = size.height
            val center = Offset(w / 2, h * 0.3f)
            val tint = Brush.verticalGradient(
                listOf(lerp(world.sky[0], Color.Black, 0.62f), lerp(world.sky[1], Color.Black, 0.74f), lerp(world.sky[2], Color.Black, 0.5f)),
            )
            val haloR = w * 0.95f
            val halo = Brush.radialGradient(
                listOf(world.dark.worldAccent.copy(alpha = 0.26f), world.dark.worldAccent.copy(alpha = 0.08f), Color.Transparent),
                center, haloR,
            )
            val coreR = w * 0.42f
            val core = Brush.radialGradient(
                listOf(lerp(world.sceneLight, Color.White, 0.25f).copy(alpha = 0.42f), world.sceneLight.copy(alpha = 0.14f), Color.Transparent),
                center, coreR,
            )
            val vignette = Brush.radialGradient(listOf(Color.Transparent, Color.Black.copy(alpha = 0.5f)), Offset(w / 2, h * 0.42f), maxOf(w, h) * 0.78f)
            val moteColor = lerp(world.sceneLight, Color.White, 0.5f)
            val moteR = 1.3.dp.toPx()
            onDrawBehind {
                drawRect(tint, alpha = 0.95f)
                val t = if (fx.motion) clock.time.value else 0f
                val breath = if (fx.motion) 0.5f + 0.5f * sin(t * FLOW_TAU / BREATH_SEC) else 0.55f
                val l = glow.value
                scale(0.62f + 0.38f * l + 0.04f * breath, center) {
                    drawCircle(halo, haloR, center, alpha = (0.3f + 0.7f * l) * (0.78f + 0.22f * breath))
                }
                scale(0.5f + 0.5f * l + 0.06f * breath, center) {
                    drawCircle(core, coreR, center, alpha = (0.25f + 0.75f * l) * (0.66f + 0.34f * breath))
                }
                if (motes) {
                    // Seven motes rising slowly through the light; barely there.
                    for (i in 0 until 7) {
                        val ph = ((t * (0.018f + 0.004f * (i % 3)) + i * 0.143f) % 1f)
                        val x = center.x + ((i * 37 % 100) / 100f - 0.5f) * w * 0.7f + sin(t * 0.21f + i) * 10.dp.toPx()
                        val y = h * 0.62f - ph * h * 0.55f
                        drawCircle(moteColor, moteR * (0.8f + 0.2f * (i % 3)), Offset(x, y), alpha = 0.16f * sin(ph * PI.toFloat()))
                    }
                }
                drawRect(vignette)
            }
        },
    )
}

@Composable
private fun FlowBody(
    p: Piece,
    initialRange: IntRange?,
    gainedLearned: Int,
    gainedStable: Int,
    wake: State<Float>,
    navigator: Navigator,
) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val scope = rememberCoroutineScope()
    val haptics = rememberHaptics()
    val settings by container.settings.settings.collectAsStateWithLifecycle()
    val session by container.sessions.active.collectAsStateWithLifecycle()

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

    /** Low contrast at rest ([min]), full contrast while the screen is being touched. */
    fun Modifier.recede(min: Float): Modifier = this.graphicsLayer { alpha = min + (1f - min) * wake.value }

    // Pause / Finish stay pinned at the bottom: with large text the calm content may scroll,
    // but the way out of the session is always within reach.
    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
        Column(
            Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(Modifier.fillMaxWidth().recede(0.45f), verticalAlignment = Alignment.CenterVertically) {
                IconCircleButton(RtIcons.Back, stringResource(R.string.action_back), { navigator.back() }, size = 40.dp, filled = false, tint = c.textSecondary)
                Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                    EyebrowLine(stringResource(R.string.flow_title), centered = true, color = c.textTertiary)
                }
                TimerModeMenu(settings.flowTimerMode, settings.flowMinutes) { mode, minutes ->
                    container.settings.update { it.copy(flowTimerMode = mode, flowMinutes = minutes) }
                }
            }

            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                FitText(p.composer.uppercase(), EngravedEyebrowStyle, c.textTertiary, maxLines = 1, textAlign = TextAlign.Center)
                Spacer(Modifier.height(4.dp))
                FitText(
                    p.fullTitle, MonumentalStyle.copy(fontSize = 21.sp, lineHeight = 27.sp, letterSpacing = 0.6.sp), c.textPrimary.copy(alpha = 0.92f),
                    maxLines = 2, minScale = 0.72f, textAlign = TextAlign.Center,
                )
            }

            FlowClock(settings.flowTimerMode, settings.flowMinutes, running = session?.running == true)

            // The focus: where in the piece we are, and the bars to mark.
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                IconCircleButton(Icons.Rounded.ChevronLeft, stringResource(R.string.flow_prev), {
                    val n = size
                    fromBar = (fromBar - n).coerceAtLeast(0)
                    toBar = (fromBar + n - 1).coerceAtMost(p.totalBars - 1)
                }, Modifier.recede(0.45f), size = 38.dp, filled = false, tint = c.textSecondary)
                Column(Modifier.weight(1f).padding(horizontal = 6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    FitText(rangeText(range), DetailTitleStyle, c.textPrimary, maxLines = 1, textAlign = TextAlign.Center)
                    Spacer(Modifier.height(8.dp))
                    val focusCd = stringResource(R.string.flow_focus_cd, range.first + 1, range.last + 1, p.totalBars)
                    RangeLine(p.totalBars, range, Modifier.fillMaxWidth().height(10.dp).semantics { contentDescription = focusCd })
                }
                IconCircleButton(Icons.Rounded.ChevronRight, stringResource(R.string.flow_next), {
                    val n = size
                    val start = (toBar + 1).coerceAtMost(p.totalBars - 1)
                    fromBar = start
                    toBar = (start + n - 1).coerceAtMost(p.totalBars - 1)
                }, Modifier.recede(0.45f), size = 38.dp, filled = false, tint = c.textSecondary)
            }

            FlowBars(p, range, settings.bridgingEnabled, onBar = { apply(ProgressCommand.PromoteBars(listOf(it))) }, onBridge = { t ->
                val next = when (p.progress.transitionState(t)) {
                    TransitionState.NONE -> TransitionState.PRACTICING
                    TransitionState.PRACTICING -> TransitionState.STABLE
                    TransitionState.STABLE -> TransitionState.NONE
                }
                apply(ProgressCommand.SetTransitions(listOf(t), next))
            })

            Row(Modifier.recede(0.45f), verticalAlignment = Alignment.CenterVertically) {
                IconCircleButton(Icons.Rounded.Remove, stringResource(R.string.flow_fewer), { if (size > 1) toBar -= 1 }, size = 32.dp, filled = false, tint = c.textSecondary)
                Text(stringResource(R.string.flow_bar_count, size), style = MaterialTheme.typography.labelMedium, color = c.textSecondary, modifier = Modifier.padding(horizontal = 10.dp))
                IconCircleButton(RtIcons.Add, stringResource(R.string.flow_more), { if (size < 8 && toBar < p.totalBars - 1) toBar += 1 }, size = 32.dp, filled = false, tint = c.textSecondary)
            }

            AdaptiveRow(Modifier.fillMaxWidth().recede(0.6f), spacing = 8.dp, fitByWords = true) {
                GhostButton(stringResource(R.string.state_learned), onClick = { apply(ProgressCommand.RaiseBarsTo(range.toList(), BarState.LEARNED)) }, color = c.stateLearned, compact = true)
                GhostButton(stringResource(R.string.state_stable), onClick = { apply(ProgressCommand.RaiseBarsTo(range.toList(), BarState.STABLE)) }, color = c.stateStable, compact = true)
                GhostButton(stringResource(R.string.state_performance), onClick = { apply(ProgressCommand.RaiseBarsTo(range.toList(), BarState.PERFORMANCE_READY)) }, color = c.statePerformance, compact = true)
            }
            Text(
                stringResource(R.string.flow_tap_hint), style = MaterialTheme.typography.bodySmall, color = c.textTertiary, textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth().recede(0.5f),
            )

            // Documented progress in this session — quiet, no popups.
            Text(
                if (gainedLearned + gainedStable > 0) stringResource(R.string.flow_documented, gainedLearned, gainedStable)
                else stringResource(R.string.flow_documented_none),
                style = MaterialTheme.typography.bodyMedium, color = if (gainedLearned + gainedStable > 0) c.textPrimary.copy(alpha = 0.85f) else c.textSecondary,
                textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth(),
            )
        }
        AdaptiveRow(Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = 6.dp, bottom = 10.dp), spacing = 10.dp) {
            val running = session?.running == true
            GhostButton(
                stringResource(if (running) R.string.action_pause else R.string.action_resume),
                onClick = { scope.launch { if (running) container.sessions.pause() else container.sessions.resume() } },
                icon = if (running) RtIcons.Pause else RtIcons.Play,
                color = c.textSecondary,
                modifier = Modifier.recede(0.5f),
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
                icon = RtIcons.Check,
                modifier = Modifier.recede(0.72f).testTag("flow_finish"),
            )
        }
    }
}

/** The whole piece as a hairline; the bars in focus glow on it — where am I, at a glance. */
@Composable
private fun RangeLine(totalBars: Int, range: IntRange, modifier: Modifier) {
    val world = Rt.world
    val metal = metalColor(world, true)
    val accent = lerp(world.sceneLight, Color.White, 0.2f)
    Canvas(modifier) {
        val cy = size.height / 2
        val w = size.width
        drawLine(
            Brush.horizontalGradient(listOf(Color.Transparent, metal.copy(alpha = 0.35f), metal.copy(alpha = 0.35f), Color.Transparent)),
            Offset(0f, cy), Offset(w, cy), strokeWidth = 1.dp.toPx(),
        )
        if (totalBars <= 0) return@Canvas
        val x0 = w * range.first / totalBars
        val x1 = (w * (range.last + 1) / totalBars).coerceAtLeast(x0 + 6.dp.toPx())
        val mid = Offset((x0 + x1) / 2, cy)
        drawCircle(Brush.radialGradient(listOf(accent.copy(alpha = 0.35f), Color.Transparent), mid, 14.dp.toPx()), 14.dp.toPx(), mid)
        drawLine(accent, Offset(x0, cy), Offset(x1, cy), strokeWidth = 3.dp.toPx(), cap = StrokeCap.Round)
    }
}

@Composable
private fun FlowClock(mode: FlowTimerMode, minutes: Int, running: Boolean) {
    val c = Rt.colors
    val world = Rt.world
    val container = LocalAppContainer.current
    val session by container.sessions.active.collectAsStateWithLifecycle()
    var now by remember { mutableLongStateOf(container.time.elapsed()) }
    LaunchedEffect(running) {
        // A plain clock tick (not ambient motion), and only while the session runs.
        now = container.time.elapsed()
        while (running) {
            delay(500)
            now = container.time.elapsed()
        }
    }
    val total = session?.totalMs(now) ?: 0L
    val metal = metalColor(world, true)
    val frac = if (mode == FlowTimerMode.REMAINING) (total / (minutes * 60_000f)).coerceIn(0f, 1f) else 0f
    Box(Modifier.fillMaxWidth().height(172.dp), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(166.dp)) {
            val r = this.size.minDimension / 2
            val ringR = r * 0.94f
            drawCircle(metal.copy(alpha = 0.16f), ringR, center, style = Stroke(1.dp.toPx()))
            drawCircle(metal.copy(alpha = 0.07f), ringR - 6.dp.toPx(), center, style = Stroke(0.7.dp.toPx()))
            if (mode == FlowTimerMode.REMAINING && frac > 0f) {
                drawArc(
                    Brush.sweepGradient(listOf(world.metal[1], world.metal[0], world.metal[1]), center), -90f, 360f * frac, false,
                    Offset(center.x - ringR, center.y - ringR), Size(ringR * 2, ringR * 2), alpha = 0.75f,
                    style = Stroke(2.5.dp.toPx(), cap = StrokeCap.Round),
                )
            }
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.width(158.dp)) {
            val numeral = NumeralStyle.copy(fontSize = 46.sp, lineHeight = 52.sp, letterSpacing = 1.sp)
            when (mode) {
                FlowTimerMode.ELAPSED -> {
                    FitText(formatClock(total), numeral, c.textPrimary, maxLines = 1, minScale = 0.6f, textAlign = TextAlign.Center)
                    Text(stringResource(R.string.flow_elapsed_label), style = MaterialTheme.typography.labelMedium, color = c.textTertiary, textAlign = TextAlign.Center)
                }
                FlowTimerMode.REMAINING -> {
                    val left = (minutes * 60_000L - total).coerceAtLeast(0)
                    FitText(formatClock(left), numeral, c.textPrimary, maxLines = 1, minScale = 0.6f, textAlign = TextAlign.Center)
                    Text(
                        stringResource(if (left == 0L) R.string.flow_time_up else R.string.flow_remaining_label),
                        style = MaterialTheme.typography.labelSmall, color = c.textTertiary, textAlign = TextAlign.Center,
                        modifier = Modifier.width(140.dp),
                    )
                }
                FlowTimerMode.HIDDEN -> {
                    Text(
                        stringResource(R.string.flow_hidden_label), style = MaterialTheme.typography.titleMedium, color = c.textSecondary,
                        textAlign = TextAlign.Center, modifier = Modifier.width(140.dp),
                    )
                }
            }
            if (!running) {
                Spacer(Modifier.height(4.dp))
                Text(stringResource(R.string.flow_paused).uppercase(), style = EngravedEyebrowStyle, color = c.gold)
            }
        }
    }
}

@Composable
private fun TimerModeMenu(mode: FlowTimerMode, minutes: Int, onChange: (FlowTimerMode, Int) -> Unit) {
    val c = Rt.colors
    var open by remember { mutableStateOf(false) }
    Box {
        IconCircleButton(RtIcons.Hourglass, stringResource(R.string.flow_clock_mode), { open = true }, size = 40.dp, filled = false, tint = c.textSecondary)
        DropdownMenu(open, onDismissRequest = { open = false }) {
            DropdownMenuItem(text = { Text(stringResource(R.string.flow_mode_elapsed)) }, onClick = { open = false; onChange(FlowTimerMode.ELAPSED, minutes) }, trailingIcon = { if (mode == FlowTimerMode.ELAPSED) Icon(RtIcons.Check, null) })
            listOf(10, 20, 30, 45).forEach { m ->
                DropdownMenuItem(
                    text = { Text(stringResource(R.string.flow_mode_remaining, m)) },
                    onClick = { open = false; onChange(FlowTimerMode.REMAINING, m) },
                    trailingIcon = { if (mode == FlowTimerMode.REMAINING && minutes == m) Icon(RtIcons.Check, null) },
                )
            }
            DropdownMenuItem(text = { Text(stringResource(R.string.flow_mode_hidden)) }, onClick = { open = false; onChange(FlowTimerMode.HIDDEN, minutes) }, trailingIcon = { if (mode == FlowTimerMode.HIDDEN) Icon(RtIcons.Check, null) })
        }
    }
}

/** Large jewel-cut tiles for the focus range; tap = one state up. Bridges between them when enabled. */
@Composable
private fun FlowBars(p: Piece, range: IntRange, bridging: Boolean, onBar: (Int) -> Unit, onBridge: (Int) -> Unit) {
    val c = Rt.colors
    val stateDesc = BarState.entries.associateWith { stringResource(it.labelRes()) }
    val shape = remember { RelicShape(9.dp) }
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
                    Box(Modifier.size(width = 12.dp, height = 4.dp).clip(RoundedCornerShape(2.dp)).background(c.transitionColor(ts)).alpha(if (ts == TransitionState.NONE) 0.55f else 1f))
                }
            } else if (k > 0) {
                Spacer(Modifier.width(6.dp))
            }
            val st = p.progress.barState(i)
            val col = c.stateColor(st)
            Box(
                Modifier.weight(1f, fill = false).size(width = 46.dp, height = 58.dp).clip(shape)
                    .background(if (st == BarState.NOT_STARTED) SolidColor(col) else Brush.verticalGradient(listOf(lerp(col, Color.White, 0.12f), col, lerp(col, Color.Black, 0.18f))))
                    .border(1.dp, if (st == BarState.NOT_STARTED) c.stateNotStartedBorder else Color.White.copy(alpha = 0.28f), shape)
                    .clickable(role = Role.Button) { onBar(i) }
                    .semantics { contentDescription = "${i + 1}: ${stateDesc.getValue(st)}" },
                contentAlignment = Alignment.Center,
            ) {
                Text("${i + 1}", style = NumeralStyle.copy(fontSize = 17.sp), color = c.onState(st))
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
