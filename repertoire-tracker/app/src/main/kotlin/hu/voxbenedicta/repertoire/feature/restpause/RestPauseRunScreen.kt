package hu.voxbenedicta.repertoire.feature.restpause

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.FastForward
import androidx.compose.material.icons.rounded.SkipNext
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.data.restpause.RpLive
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.restpause.RpBlockTally
import hu.voxbenedicta.repertoire.domain.restpause.RpFormat
import hu.voxbenedicta.repertoire.domain.restpause.RpRating
import hu.voxbenedicta.repertoire.domain.restpause.RpStepKind
import hu.voxbenedicta.repertoire.domain.restpause.RpView
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.RelicPanel
import hu.voxbenedicta.repertoire.ui.components.StatTile
import hu.voxbenedicta.repertoire.ui.components.drawGem
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.theme.DetailTitleStyle
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.LocalRtColors
import hu.voxbenedicta.repertoire.ui.theme.NumeralStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.formatDuration
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

private const val RP_TAU = (2 * PI).toFloat()

/**
 * The Rest-Pause timer: one piece, one block, one large ring. Practice burns gold, a micro-rest
 * breathes teal, the rest between pieces glows violet — the phase is clear from across the
 * room. Everything the musician might want (the next step, the whole cycle, today's net time,
 * the XP) is there, quietly, below the ring. It always uses the world's night palette.
 */
@Composable
fun RestPauseRunScreen(navigator: Navigator) {
    hu.voxbenedicta.repertoire.util.SilenceAmbience() // practice is for the music alone
    CompositionLocalProvider(LocalRtColors provides Rt.world.dark) {
        RunRoom(navigator)
    }
}

@Composable
private fun RunRoom(navigator: Navigator) {
    val container = LocalAppContainer.current
    val live by container.restPause.live.collectAsStateWithLifecycle()
    val settings by container.settings.settings.collectAsStateWithLifecycle()
    val prefs = settings.restPause

    // No open sitting (ended here, from the notification, or never started): back to the hall.
    val hasSitting = live?.sitting != null
    val wrappingUp by container.wrappingUp.collectAsStateWithLifecycle()
    LaunchedEffect(hasSitting, wrappingUp) {
        if (!hasSitting && !container.wrappingUp.value && container.pendingReport.value == null) navigator.back()
    }
    val view = LocalView.current
    DisposableEffect(prefs.keepScreenOn) {
        view.keepScreenOn = prefs.keepScreenOn
        onDispose { view.keepScreenOn = false }
    }
    val l = live ?: return
    if (l.sitting == null) return
    RunBody(l, navigator)
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun RunBody(l: RpLive, navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val scope = rememberCoroutineScope()
    val settings by container.settings.settings.collectAsStateWithLifecycle()
    val overview by container.overview.collectAsStateWithLifecycle()
    val prefs = settings.restPause
    val run = l.run
    val pieces = remember(overview.pieces) { overview.pieces.associateBy { it.id } }

    // The clock: every frame while running (smooth ring), four times a second in Eco. The
    // engine owns the boundaries; if it was held up (deep sleep), the screen nudges it.
    val clock = remember { mutableLongStateOf(container.time.elapsed()) }
    val smooth = Rt.prefs.animations && Rt.fx.motion
    LaunchedEffect(run) {
        clock.longValue = container.time.elapsed()
        var nudged = false
        while (run.running) {
            if (smooth) withFrameMillis { } else delay(250)
            val now = container.time.elapsed()
            clock.longValue = now
            val boundary = run.nextBoundary()
            if (!nudged && boundary != null && now >= boundary + 400) {
                nudged = true
                container.restPause.tick()
            }
        }
    }
    val quarter by remember { derivedStateOf { clock.longValue / 250 } }
    val now = maxOf(quarter * 250, run.since ?: 0L)
    val v = remember(run, now) { run.view(now) }
    val step = v.step
    val phase = when {
        step == null -> RpPalette.practice()
        step.kind == RpStepKind.PRACTICE -> RpPalette.practice()
        step.kind == RpStepKind.REST -> RpPalette.rest()
        else -> RpPalette.pieceRest()
    }
    val animations = Rt.prefs.animations
    val phaseColor by animateColorAsState(phase, if (animations) tween(900, easing = FastOutSlowInEasing) else snap(), label = "rpPhase")
    val piece = v.pieceId?.let { pieces[it] }
    val block = step?.let { run.plan.blocks[it.block] }

    // Today's net practice, live: what is already saved today, minus this sitting's saved part, plus this sitting so far.
    val persisted = l.sitting?.let { container.restPause.sittingNetSec(l, it.persistElapsed) } ?: 0L
    val sittingSec = container.restPause.sittingNetSec(l, now)
    val todayMax = remember { LongArray(1) }
    val todaySec = maxOf(todayMax[0], (overview.today.practiceSecondsToday - persisted).coerceAtLeast(0) + sittingSec).also { todayMax[0] = it }
    val xp = remember(run, now / 5000) { container.restPause.cycleXp(run, now) }

    Box(Modifier.fillMaxSize().testTag("rp_run")) {
        RunBackdrop(phaseColor, breathe = v.isRest && v.running)
        Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
            TopRow(l, v, navigator)
            Column(
                Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Spacer(Modifier.height(4.dp))
                PhaseLabel(v, block?.config?.segments ?: 0, phaseColor)
                Spacer(Modifier.height(6.dp))
                if (step?.kind == RpStepKind.PIECE_REST) {
                    Text(stringResource(R.string.rp_up_next), style = EyebrowStyle, color = c.textTertiary)
                }
                Text(
                    piece?.title ?: stringResource(R.string.rp_done_title), style = DetailTitleStyle.copy(fontSize = 24.sp, lineHeight = 29.sp),
                    color = c.textPrimary, textAlign = TextAlign.Center, maxLines = 2, overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.testTag("rp_piece_title"),
                )
                if (piece != null && piece.composer.isNotBlank()) {
                    Text(piece.composer, style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                Spacer(Modifier.height(14.dp))
                BoxWithConstraints(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                    val ring = minOf(maxWidth * 0.82f, 320.dp)
                    TimerRing(l, v, phaseColor, clock, Modifier.size(ring))
                }
                Spacer(Modifier.height(14.dp))
                if (block != null && step != null) {
                    BlockTrack(v, step.block, block.config.segments, Modifier.fillMaxWidth().widthIn(max = 480.dp))
                    Spacer(Modifier.height(8.dp))
                }
                NextLine(v, pieces)
                if (v.finished) {
                    Spacer(Modifier.height(14.dp))
                    DonePanel(v, xp)
                }
                RatingsFor(l, v, pieces)
                Spacer(Modifier.height(14.dp))
                CyclePanel(l, v, pieces)
                Spacer(Modifier.height(12.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    StatTile(formatDuration(todaySec), stringResource(R.string.rp_today_net), Modifier.weight(1f).testTag("rp_today_net"), icon = RtIcons.Hourglass, accent = c.teal)
                    StatTile(formatDuration(v.netPracticeMs / 1000), stringResource(R.string.rp_cycle_net), Modifier.weight(1f), icon = RtIcons.RestPause, accent = c.gold)
                    StatTile("+$xp", stringResource(R.string.rp_cycle_xp), Modifier.weight(1f).testTag("rp_cycle_xp"), icon = RtIcons.Sparkle, accent = c.violet)
                }
                Spacer(Modifier.height(16.dp))
            }
            Controls(l, v, scope)
        }
    }
}

/** Night room; a broad light behind the ring in the phase colour. During a rest it breathes slowly (≈ 5 s) — breathe with it. */
@Composable
private fun RunBackdrop(color: Color, breathe: Boolean) {
    val world = Rt.world
    val fx = Rt.fx
    val clock = LocalCosmicClock.current
    Spacer(
        Modifier.fillMaxSize().drawWithCache {
            val w = size.width
            val h = size.height
            val center = Offset(w / 2, h * 0.36f)
            val tint = Brush.verticalGradient(
                listOf(lerp(world.sky[0], Color.Black, 0.66f), lerp(world.sky[1], Color.Black, 0.78f), lerp(world.sky[2], Color.Black, 0.6f)),
            )
            val haloR = w * 0.9f
            val halo = Brush.radialGradient(listOf(color.copy(alpha = 0.30f), color.copy(alpha = 0.08f), Color.Transparent), center, haloR)
            val vignette = Brush.radialGradient(listOf(Color.Transparent, Color.Black.copy(alpha = 0.55f)), Offset(w / 2, h * 0.45f), maxOf(w, h) * 0.8f)
            onDrawBehind {
                drawRect(tint, alpha = 0.96f)
                val t = if (fx.motion && breathe) clock.time.value else 0f
                val b = if (fx.motion && breathe) 0.5f + 0.5f * sin(t * RP_TAU / 5f) else 0.6f
                drawCircle(halo, haloR * (0.86f + 0.14f * b), center, alpha = 0.55f + 0.45f * b)
                drawRect(vignette)
            }
        },
    )
}

@Composable
private fun TopRow(l: RpLive, v: RpView, navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val scope = rememberCoroutineScope()
    val settings by container.settings.settings.collectAsStateWithLifecycle()
    var menu by remember { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        IconCircleButton(RtIcons.Back, stringResource(R.string.rp_back_keep_running), { navigator.back() }, filled = false)
        Column(Modifier.weight(1f).padding(horizontal = 6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(stringResource(R.string.rp_cycle_title, slotName(l.slot)).uppercase(), style = EyebrowStyle, color = c.textSecondary, maxLines = 1)
            Text(
                stringResource(R.string.rp_block_of, (v.step?.let { if (it.kind == RpStepKind.PIECE_REST) it.block + 1 else it.block } ?: (l.run.plan.blocks.size - 1)) + 1, l.run.plan.blocks.size),
                style = MaterialTheme.typography.labelMedium, color = c.textTertiary, maxLines = 1,
            )
        }
        Box {
            IconCircleButton(RtIcons.More, stringResource(R.string.rp_menu), { menu = true }, filled = false, modifier = Modifier.testTag("rp_menu"))
            DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                val auto = settings.restPause.autoAdvance
                DropdownMenuItem(
                    text = { Text(stringResource(if (auto) R.string.rp_switch_manual else R.string.rp_switch_auto)) },
                    onClick = { menu = false; scope.launch { container.restPause.setAutoAdvance(!auto) } },
                    modifier = Modifier.testTag("rp_toggle_auto"),
                )
                DropdownMenuItem(
                    text = { Text(stringResource(R.string.rp_continue_later)) },
                    onClick = { menu = false; container.appScope.launch { container.endRestPause(keepOpen = true) } },
                    modifier = Modifier.testTag("rp_later"),
                )
                DropdownMenuItem(
                    text = { Text(stringResource(R.string.rp_end_cycle)) },
                    onClick = { menu = false; container.appScope.launch { container.endRestPause(keepOpen = false) } },
                    modifier = Modifier.testTag("rp_end"),
                )
            }
        }
    }
}

@Composable
private fun PhaseLabel(v: RpView, segments: Int, color: Color) {
    val c = Rt.colors
    val step = v.step
    val text = when {
        step == null -> stringResource(R.string.rp_phase_done)
        v.waiting -> stringResource(R.string.rp_phase_waiting)
        !v.running -> stringResource(R.string.rp_phase_paused)
        step.kind == RpStepKind.PRACTICE -> stringResource(R.string.rp_phase_practice, step.segment + 1, segments)
        step.kind == RpStepKind.REST -> stringResource(R.string.rp_phase_rest)
        else -> stringResource(R.string.rp_phase_piece_rest)
    }
    Row(
        Modifier.semantics { liveRegion = LiveRegionMode.Polite }.testTag("rp_phase"),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Canvas(Modifier.size(12.dp)) { drawGem(center, size.minDimension * 0.45f, color, filled = v.running || v.finished) }
        Spacer(Modifier.width(8.dp))
        Text(text.uppercase(), style = EyebrowStyle.copy(fontSize = 13.sp), color = if (!v.running && !v.finished && !v.waiting) c.textSecondary else color)
    }
}

/**
 * The ring counts the step down: the arc in the phase colour is what is left; the faint ring
 * is the whole step. Thin tick marks show minutes of practice; the ring is redrawn every frame
 * from the clock alone (nothing recomposes).
 */
@Composable
private fun TimerRing(l: RpLive, v: RpView, color: Color, clock: androidx.compose.runtime.MutableLongState, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val run = l.run
    val step = v.step
    val track = c.surfaceHighest
    val described = if (step == null) stringResource(R.string.rp_phase_done) else stringResource(R.string.rp_remaining_cd, RpFormat.clock(v.remainingMs))
    Box(modifier.semantics { contentDescription = described }, contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val stroke = size.minDimension * 0.055f
            val r = size.minDimension / 2 - stroke
            val ctr = Offset(size.width / 2, size.height / 2)
            val total = step?.ms ?: 1L
            // Per frame from the clock while the engine's step is the one shown; otherwise the view's value.
            val done = if (run.running && run.index == v.index) run.stepElapsed(clock.longValue).toFloat() / total else v.fraction
            val left = if (step == null) 0f else (1f - done).coerceIn(0f, 1f)
            drawCircle(color.copy(alpha = 0.10f), r + stroke * 1.6f, ctr)
            drawCircle(track.copy(alpha = 0.55f), r, ctr, style = Stroke(stroke))
            // Minute ticks for practice steps; a few soft beads for rests.
            val ticks = if (step?.kind == RpStepKind.PRACTICE) (total / 60_000L).toInt().coerceIn(0, 60) else 0
            for (i in 0 until ticks) {
                val a = -PI.toFloat() / 2 + RP_TAU * i / ticks
                val p1 = Offset(ctr.x + cos(a) * (r - stroke * 1.2f), ctr.y + sin(a) * (r - stroke * 1.2f))
                val p2 = Offset(ctr.x + cos(a) * (r - stroke * 2.0f), ctr.y + sin(a) * (r - stroke * 2.0f))
                drawLine(c.textTertiary.copy(alpha = 0.6f), p1, p2, strokeWidth = stroke * 0.18f, cap = StrokeCap.Round)
            }
            if (left > 0f) {
                rotate(-90f, ctr) {
                    drawArc(
                        Brush.sweepGradient(listOf(color.copy(alpha = 0.55f), color, color), ctr),
                        startAngle = 0f, sweepAngle = 360f * left, useCenter = false,
                        topLeft = Offset(ctr.x - r, ctr.y - r), size = Size(r * 2, r * 2), style = Stroke(stroke, cap = StrokeCap.Round),
                    )
                }
                val a = -PI.toFloat() / 2 + RP_TAU * left
                val head = Offset(ctr.x + cos(a) * r, ctr.y + sin(a) * r)
                drawCircle(color.copy(alpha = 0.35f), stroke * 1.3f, head)
                drawCircle(lerp(color, Color.White, 0.5f), stroke * 0.45f, head)
            }
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(
                if (step == null) "✓" else RpFormat.clock(v.remainingMs),
                style = NumeralStyle.copy(fontSize = 64.sp, lineHeight = 68.sp), color = c.textPrimary,
                modifier = Modifier.testTag("rp_clock"),
            )
            val sub = when {
                step == null -> stringResource(R.string.rp_well_done)
                step.kind == RpStepKind.PRACTICE -> stringResource(R.string.rp_of_total, RpFormat.short((step.ms / 1000).toInt()))
                step.kind == RpStepKind.REST -> stringResource(R.string.rp_rest_hint)
                else -> stringResource(R.string.rp_piece_rest_hint)
            }
            Text(sub, style = MaterialTheme.typography.labelLarge, color = c.textSecondary, textAlign = TextAlign.Center, modifier = Modifier.widthIn(max = 200.dp))
        }
    }
}

/** This piece's block: each practice segment as a bar (as long as it lasts), done ones filled, the current one lit; micro-rests as beads. */
@Composable
private fun BlockTrack(v: RpView, blockIndex: Int, segments: Int, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val tally = v.blocks.getOrNull(blockIndex)
    val step = v.step
    val current = if (step?.kind == RpStepKind.PRACTICE && step.block == blockIndex) step.segment else null
    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        val config = LocalAppContainer.current.restPause.live.value?.run?.plan?.blocks?.getOrNull(blockIndex)?.config
        if (config != null) ShapeStrip(config, height = 12.dp, done = tally?.segmentsDone ?: 0, current = current, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(4.dp))
        Text(
            stringResource(R.string.rp_block_progress, tally?.segmentsDone ?: 0, segments, formatDuration((tally?.netMs ?: 0) / 1000)),
            style = MaterialTheme.typography.labelMedium, color = c.textTertiary,
        )
    }
}

@Composable
private fun NextLine(v: RpView, pieces: Map<Long, Piece>) {
    val c = Rt.colors
    val next = v.next
    val step = v.step ?: return
    val line = when {
        next == null -> stringResource(R.string.rp_next_end)
        // Between pieces the title already names the next piece: say what it starts with.
        next.kind == RpStepKind.PRACTICE && step.kind == RpStepKind.PIECE_REST -> stringResource(R.string.rp_next_practice, RpFormat.short((next.ms / 1000).toInt()))
        next.kind == RpStepKind.PRACTICE && next.block != step.block -> stringResource(R.string.rp_next_piece, pieces[v.nextPieceId]?.title ?: "")
        next.kind == RpStepKind.PRACTICE -> stringResource(R.string.rp_next_practice, RpFormat.short((next.ms / 1000).toInt()))
        next.kind == RpStepKind.REST -> stringResource(R.string.rp_next_rest, RpFormat.short((next.ms / 1000).toInt()))
        else -> stringResource(R.string.rp_next_piece_rest, RpFormat.short((next.ms / 1000).toInt()))
    }
    val nextColor = when (next?.kind) {
        RpStepKind.PRACTICE -> RpPalette.practice()
        RpStepKind.REST -> RpPalette.rest()
        RpStepKind.PIECE_REST -> RpPalette.pieceRest()
        null -> c.textSecondary
    }
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.testTag("rp_next")) {
        Canvas(Modifier.size(10.dp)) { drawGem(center, size.minDimension * 0.45f, nextColor, filled = false) }
        Spacer(Modifier.width(8.dp))
        Text(line, style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
    // "Then: the next piece", unless the line above (or the title, between pieces) already says it.
    val announcesPiece = next?.kind == RpStepKind.PRACTICE && next.block != step.block
    val upcoming = v.nextPieceId?.takeIf { step.kind != RpStepKind.PIECE_REST && !announcesPiece }
    if (upcoming != null) {
        Spacer(Modifier.height(2.dp))
        Text(
            stringResource(R.string.rp_then_piece, pieces[upcoming]?.title ?: ""),
            style = MaterialTheme.typography.bodySmall, color = c.textTertiary, maxLines = 1, overflow = TextOverflow.Ellipsis,
        )
    }
}

/**
 * Optional ratings, asked only at natural pauses: during the rest after a piece (for that
 * piece's block) and when the cycle is done (for the last block). Never required.
 */
@Composable
private fun RatingsFor(l: RpLive, v: RpView, pieces: Map<Long, Piece>) {
    val container = LocalAppContainer.current
    val settings by container.settings.settings.collectAsStateWithLifecycle()
    if (!settings.restPause.askRatings) return
    val scope = rememberCoroutineScope()
    val step = v.step
    val blockIndex = when {
        step?.kind == RpStepKind.PIECE_REST -> step.block
        v.finished -> v.blocks.lastOrNull { it.started }?.block
        else -> null
    } ?: return
    val tally: RpBlockTally = v.blocks.getOrNull(blockIndex) ?: return
    if (!tally.started) return
    val c = Rt.colors
    val rating = l.run.ratings[blockIndex] ?: RpRating()
    Spacer(Modifier.height(14.dp))
    RelicPanel(Modifier.fillMaxWidth().widthIn(max = 520.dp).testTag("rp_ratings"), accent = c.violet, emphasis = 0.7f, ornaments = false, elevation = 4.dp) {
        EyebrowLine(stringResource(R.string.rp_rate_eyebrow))
        Text(pieces[tally.pieceId]?.title ?: "", style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Spacer(Modifier.height(8.dp))
        RatingRow(
            stringResource(R.string.rp_concentration), stringResource(R.string.rp_concentration_low), stringResource(R.string.rp_concentration_high),
            rating.concentration, c.gold, onChange = { x -> scope.launch { container.restPause.rate(blockIndex, rating.copy(concentration = x)) } }, tag = "rp_conc",
        )
        Spacer(Modifier.height(8.dp))
        RatingRow(
            stringResource(R.string.rp_fatigue), stringResource(R.string.rp_fatigue_low), stringResource(R.string.rp_fatigue_high),
            rating.fatigue, c.teal, onChange = { x -> scope.launch { container.restPause.rate(blockIndex, rating.copy(fatigue = x)) } }, tag = "rp_fatigue",
        )
        Text(stringResource(R.string.rp_rate_optional), style = MaterialTheme.typography.bodySmall, color = c.textTertiary, modifier = Modifier.padding(top = 6.dp))
    }
}

@Composable
private fun DonePanel(v: RpView, xp: Long) {
    val c = Rt.colors
    RelicPanel(Modifier.fillMaxWidth().widthIn(max = 520.dp).testTag("rp_done"), accent = c.gold, emphasis = 1.2f) {
        EyebrowLine(stringResource(R.string.rp_done_eyebrow), centered = true)
        Text(
            stringResource(R.string.rp_done_body, formatDuration(v.netPracticeMs / 1000), v.completedBlocks, v.blocks.size, xp),
            style = MaterialTheme.typography.bodyMedium, color = c.textPrimary, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(6.dp))
        Text(stringResource(R.string.rp_done_note), style = MaterialTheme.typography.bodySmall, color = c.textTertiary, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
    }
}

/** The whole cycle: one gem per piece (done, current, ahead) and the bar of the cycle's time. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CyclePanel(l: RpLive, v: RpView, pieces: Map<Long, Piece>) {
    val c = Rt.colors
    val currentBlock = v.step?.let { if (it.kind == RpStepKind.PIECE_REST) it.block + 1 else it.block }
    RelicPanel(
        Modifier.fillMaxWidth().widthIn(max = 520.dp).testTag("rp_cycle"), accent = c.gold, emphasis = 0.6f, ornaments = false, elevation = 3.dp,
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            EyebrowLine(stringResource(R.string.rp_cycle_eyebrow), modifier = Modifier.weight(1f))
            Text("${(v.cycleFraction * 100).toInt()}%", style = NumeralStyle.copy(fontSize = 16.sp, lineHeight = 18.sp), color = c.gold)
        }
        Spacer(Modifier.height(8.dp))
        CycleBar(v.cycleFraction, Modifier.fillMaxWidth().height(6.dp))
        Spacer(Modifier.height(10.dp))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            l.run.plan.blocks.forEachIndexed { i, b ->
                val t = v.blocks.getOrNull(i)
                val done = t != null && t.segmentsDone >= t.segmentsTotal
                val current = i == currentBlock && !v.finished
                val color = when {
                    current -> c.gold
                    done && t?.completed == true -> c.gold
                    done -> c.textSecondary
                    else -> c.textTertiary
                }
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.widthIn(max = 240.dp)) {
                    Canvas(Modifier.size(14.dp)) { drawGem(center, size.minDimension * 0.45f, color, filled = done || current, alpha = if (current || done) 1f else 0.6f) }
                    Spacer(Modifier.width(5.dp))
                    Text(
                        "${i + 1}. ${pieces[b.pieceId]?.title ?: ""}", style = MaterialTheme.typography.labelMedium,
                        color = if (current) c.textPrimary else c.textTertiary, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
        Spacer(Modifier.height(8.dp))
        Text(
            stringResource(R.string.rp_cycle_left, formatDuration(v.remainingCycleMs / 1000)),
            style = MaterialTheme.typography.bodySmall, color = c.textTertiary,
        )
    }
}

@Composable
private fun Controls(l: RpLive, v: RpView, scope: kotlinx.coroutines.CoroutineScope) {
    val container = LocalAppContainer.current
    val c = Rt.colors
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (v.finished) {
            GlowButton(
                stringResource(R.string.rp_finish_collect), onClick = { container.appScope.launch { container.endRestPause(keepOpen = false) } },
                icon = RtIcons.Check, modifier = Modifier.weight(1f).testTag("rp_finish"),
            )
            return@Row
        }
        IconCircleButton(Icons.Rounded.SkipNext, stringResource(R.string.rp_skip_segment), { scope.launch { container.restPause.skip() } }, size = 52.dp, filled = false, modifier = Modifier.testTag("rp_skip"))
        when {
            v.waiting -> GlowButton(stringResource(R.string.rp_next), onClick = { scope.launch { container.restPause.next() } }, icon = RtIcons.Play, modifier = Modifier.weight(1f).testTag("rp_primary"))
            v.running -> GhostButton(stringResource(R.string.rp_pause), onClick = { scope.launch { container.restPause.pause() } }, icon = RtIcons.Pause, color = c.textPrimary, modifier = Modifier.weight(1f).testTag("rp_primary"))
            else -> GlowButton(stringResource(R.string.rp_resume), onClick = { scope.launch { container.resumeRestPause() } }, icon = RtIcons.Play, modifier = Modifier.weight(1f).testTag("rp_primary"))
        }
        IconCircleButton(
            Icons.Rounded.FastForward, stringResource(R.string.rp_skip_piece), { scope.launch { container.restPause.skipBlock() } },
            size = 52.dp, filled = false, enabled = v.step?.kind != RpStepKind.PIECE_REST, modifier = Modifier.testTag("rp_skip_block"),
        )
    }
}
