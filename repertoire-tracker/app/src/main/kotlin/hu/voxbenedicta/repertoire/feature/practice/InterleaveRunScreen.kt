package hu.voxbenedicta.repertoire.feature.practice

import androidx.compose.ui.draw.drawBehind
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.Replay
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.practice.BlockKind
import hu.voxbenedicta.repertoire.domain.practice.InterleavingPlanner
import hu.voxbenedicta.repertoire.domain.practice.PracticeBlock
import hu.voxbenedicta.repertoire.domain.practice.SwitchMode
import hu.voxbenedicta.repertoire.domain.progress.ProgressCommand
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.barmap.BarMap
import hu.voxbenedicta.repertoire.ui.barmap.RevealRequest
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.EmptyState
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.Pill
import hu.voxbenedicta.repertoire.ui.components.ProgressRing
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.RelicPanel
import hu.voxbenedicta.repertoire.ui.components.drawGem
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.cosmos.metalColor
import hu.voxbenedicta.repertoire.ui.theme.DetailTitleStyle
import hu.voxbenedicta.repertoire.ui.theme.EngravedEyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.formatClock
import hu.voxbenedicta.repertoire.util.rememberHaptics
import hu.voxbenedicta.repertoire.util.rtViewModel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

class InterleaveRunViewModel(private val container: AppContainer) : ViewModel() {
    private val _selection = MutableStateFlow<Set<Int>>(emptySet())
    val selection: StateFlow<Set<Int>> = _selection.asStateFlow()
    private val _reviewed = MutableStateFlow<Int?>(null)
    /** Sequence number of the review block that has been checked off. */
    val reviewed: StateFlow<Int?> = _reviewed.asStateFlow()
    private var lastBlockSeq = -1

    fun onBlock(block: PracticeBlock) {
        if (block.sequence != lastBlockSeq) {
            lastBlockSeq = block.sequence
            _selection.value = block.bars.toSet()
        }
    }

    fun setSelection(s: Set<Int>) {
        _selection.value = s
    }

    private fun progressOf(id: Long): PieceProgress? = container.overview.value.pieces.firstOrNull { it.id == id }?.progress

    fun raise(pieceId: Long, state: BarState) {
        val bars = _selection.value
        if (bars.isEmpty()) return
        viewModelScope.launch { container.applyProgress(pieceId, ProgressCommand.RaiseBarsTo(bars, state)) }
    }

    fun reviewOk(block: PracticeBlock, stabilize: Boolean) {
        _reviewed.value = block.sequence
        if (stabilize) raise(block.pieceId, BarState.STABLE)
    }

    fun next() {
        val s = container.sessions.active.value?.interleaving ?: return
        viewModelScope.launch {
            container.sessions.updateInterleaving(InterleavingPlanner.advance(s, ::progressOf), newBlock = true)
        }
    }

    /** "Stay": another block on the same piece. */
    fun stay() {
        val s = container.sessions.active.value?.interleaving ?: return
        val slot = s.current?.slotIndex ?: return
        viewModelScope.launch {
            val next = InterleavingPlanner.jumpTo(s, slot, ::progressOf)
            container.sessions.updateInterleaving(next, newBlock = true)
        }
    }

    fun jumpTo(slot: Int) {
        val s = container.sessions.active.value?.interleaving ?: return
        viewModelScope.launch { container.sessions.updateInterleaving(InterleavingPlanner.jumpTo(s, slot, ::progressOf), newBlock = true) }
    }

    fun pause() = viewModelScope.launch { container.sessions.pause() }
    fun resume() = viewModelScope.launch { container.sessions.resume() }
    fun finish(onDone: () -> Unit) = viewModelScope.launch {
        container.finishSession()
        withContext(Dispatchers.Main.immediate) { onDone() }
    }
}

@Composable
fun InterleaveRunScreen(navigator: Navigator) {
    hu.voxbenedicta.repertoire.util.SilenceAmbience() // practice is for the music alone
    val c = Rt.colors
    val container = LocalAppContainer.current
    val vm = rtViewModel { InterleaveRunViewModel(it) }
    val session by container.sessions.active.collectAsStateWithLifecycle()
    val overview by container.overview.collectAsStateWithLifecycle()
    val settings by container.settings.settings.collectAsStateWithLifecycle()
    val selection by vm.selection.collectAsStateWithLifecycle()
    val reviewed by vm.reviewed.collectAsStateWithLifecycle()
    val haptics = rememberHaptics()

    val s = session
    val plan = s?.interleaving
    val block = plan?.current
    Column(Modifier.fillMaxSize()) {
        DetailTopBar(
            title = stringResource(R.string.interleave_title),
            onBack = { navigator.back() },
        ) {
            if (s != null) {
                IconCircleButton(
                    if (s.running) RtIcons.Pause else RtIcons.Play,
                    stringResource(if (s.running) R.string.action_pause else R.string.action_resume),
                    { if (s.running) vm.pause() else vm.resume() }, tint = c.teal,
                )
                IconCircleButton(RtIcons.Stop, stringResource(R.string.action_finish), { vm.finish { navigator.back() } })
            }
        }
        if (s == null || plan == null || block == null) {
            EmptyState(
                icon = Icons.Rounded.Replay,
                title = stringResource(R.string.interleave_nothing_title),
                text = stringResource(R.string.interleave_nothing_text),
                modifier = Modifier.padding(16.dp),
            ) {
                if (s != null) GlowButton(stringResource(R.string.action_finish), onClick = { vm.finish { navigator.back() } })
            }
            return@Column
        }
        LaunchedEffect(block.sequence) { vm.onBlock(block) }
        val piece = overview.pieces.firstOrNull { it.id == block.pieceId }
        var now by remember { mutableLongStateOf(container.time.elapsed()) }
        LaunchedEffect(s.running) {
            while (s.running) {
                now = container.time.elapsed(); delay(250)
            }
            now = container.time.elapsed()
        }
        val blockMs = s.blockMs(now)
        val config = plan.config
        val blockTarget = config.minutesPerBlock * 60_000L
        val learnedInBlock = piece?.let { p -> block.bars.count { it < p.totalBars && p.progress.bars[it] >= BarState.LEARNED.level } } ?: 0
        val complete = when {
            block.kind == BlockKind.REVIEW -> reviewed == block.sequence
            config.switchMode == SwitchMode.TIME -> blockMs >= blockTarget
            else -> learnedInBlock >= block.barCount
        }
        var announced by remember { mutableStateOf(-1) }
        LaunchedEffect(complete, block.sequence) {
            if (complete && announced != block.sequence) {
                announced = block.sequence
                haptics.confirm()
            }
        }
        val upcoming = InterleavingPlanner.upcomingPieces(plan, config.slots.size)
        val nextPiece = overview.pieces.firstOrNull { it.id == upcoming.firstOrNull() }
        val accent = if (block.kind == BlockKind.REVIEW) c.teal else c.violet

        Column(
            Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            RelicPanel(Modifier.fillMaxWidth(), accent = accent, emphasis = 1.05f) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    val ringProgress = if (config.switchMode == SwitchMode.TIME) blockMs.toFloat() / blockTarget else learnedInBlock.toFloat() / block.barCount
                    ProgressRing(ringProgress, size = 84.dp, stroke = 7.dp, color = accent) {
                        Text(
                            if (config.switchMode == SwitchMode.TIME) formatClock((blockTarget - blockMs).coerceAtLeast(0)) else "$learnedInBlock/${block.barCount}",
                            style = MaterialTheme.typography.titleSmall, color = c.textPrimary,
                        )
                    }
                    Spacer(Modifier.width(14.dp))
                    Column(Modifier.weight(1f)) {
                        Pill(
                            stringResource(if (block.kind == BlockKind.REVIEW) R.string.block_review else R.string.block_learn), accent,
                            icon = if (block.kind == BlockKind.REVIEW) Icons.Rounded.Replay else RtIcons.Hourglass,
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(piece?.composer ?: "", style = MaterialTheme.typography.labelMedium, color = c.textSecondary, maxLines = 1)
                        FitText(piece?.fullTitle ?: "", DetailTitleStyle.copy(fontSize = 18.sp, lineHeight = 23.sp), c.textPrimary, maxLines = 2, minScale = 0.8f)
                        Text(
                            stringResource(R.string.block_bars, block.firstBar + 1, block.lastBar + 1),
                            style = MaterialTheme.typography.titleSmall, color = accent,
                        )
                    }
                }
                Spacer(Modifier.height(10.dp))
                val roundText = stringResource(R.string.round_block, block.round + 1, plan.completedBlocks + 1)
                RoundOrbit(
                    count = config.slots.size, current = block.slotIndex, accent = accent, label = roundText,
                    modifier = Modifier.fillMaxWidth().height(78.dp).semantics { contentDescription = roundText },
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    stringResource(R.string.session_total_time, formatClock(s.totalMs(now))), style = MaterialTheme.typography.labelMedium, color = c.textTertiary,
                    textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth(),
                )
            }

            AnimatedVisibility(complete, enter = expandVertically() + fadeIn(), exit = shrinkVertically() + fadeOut()) {
                RelicPanel(Modifier.fillMaxWidth(), accent = c.gold, emphasis = 1.1f) {
                    EyebrowLine(stringResource(R.string.block_done), color = c.gold)
                    Spacer(Modifier.height(4.dp))
                    Text(
                        if (nextPiece != null) stringResource(R.string.block_next_suggestion, nextPiece.title) else stringResource(R.string.block_next_generic),
                        style = DetailTitleStyle.copy(fontSize = 17.sp, lineHeight = 22.sp), color = c.textPrimary,
                    )
                    Text(stringResource(R.string.block_choice_note), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        GlowButton(stringResource(R.string.action_switch), onClick = vm::next, icon = Icons.AutoMirrored.Rounded.ArrowForward, modifier = Modifier.weight(1f), compact = true)
                        GhostButton(stringResource(R.string.action_stay), onClick = vm::stay, modifier = Modifier.weight(1f), compact = true)
                    }
                }
            }

            if (piece != null) {
                // Sized to the screen so the Learning / Learned buttons below stay in view on a phone.
                val mapHeight = (androidx.compose.ui.platform.LocalConfiguration.current.screenHeightDp * 0.34f).coerceIn(220f, 320f).dp
                LayeredCard(Modifier.fillMaxWidth().height(mapHeight), contentPadding = PaddingValues(0.dp), elevation = 4.dp) {
                    BarMap(
                        progress = piece.progress,
                        selection = selection,
                        onSelectionChange = vm::setSelection,
                        modifier = Modifier.fillMaxSize(),
                        layout = settings.mapLayout,
                        tileSize = settings.tileSize.dp.dp,
                        showBridges = settings.bridgingEnabled,
                        showIcons = settings.stateIconsEnabled,
                        highlight = block.bars,
                        reveal = remember(block.sequence) { RevealRequest(block.firstBar) },
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (block.kind == BlockKind.LEARN) {
                        GhostButton(stringResource(R.string.state_learning), onClick = { haptics.tick(); vm.raise(piece.id, BarState.LEARNING) }, icon = RtIcons.Hourglass, color = c.stateLearning, modifier = Modifier.weight(1f))
                        GlowButton(stringResource(R.string.state_learned), onClick = { haptics.confirm(); vm.raise(piece.id, BarState.LEARNED) }, icon = RtIcons.Check, modifier = Modifier.weight(1f))
                    } else {
                        GhostButton(stringResource(R.string.review_ok), onClick = { vm.reviewOk(block, false) }, icon = RtIcons.Check, modifier = Modifier.weight(1f))
                        GlowButton(stringResource(R.string.review_stable), onClick = { haptics.confirm(); vm.reviewOk(block, true) }, icon = Icons.Rounded.Shield, color = c.stateStable, modifier = Modifier.weight(1f))
                    }
                }
            }

            EyebrowLine(stringResource(R.string.up_next), Modifier.padding(top = 4.dp))
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                itemsIndexed(config.slots) { index, slot ->
                    val p = overview.pieces.firstOrNull { it.id == slot.pieceId }
                    RtChip(
                        label = p?.title ?: "?",
                        selected = index == block.slotIndex,
                        onClick = { vm.jumpTo(index) },
                        color = c.violet,
                    )
                }
            }
            Text(stringResource(R.string.jump_hint), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
            Spacer(Modifier.height(8.dp))
        }
        // The action bar sits on its own glass shelf: the scrolling content ends above it, never under it.
        val shelfLine = metalColor(Rt.world, c.isDark)
        Row(
            Modifier
                .fillMaxWidth()
                .drawBehind {
                    drawRect(androidx.compose.ui.graphics.Brush.verticalGradient(listOf(c.background.copy(alpha = 0.55f), c.backgroundDeep.copy(alpha = 0.92f))))
                    drawLine(
                        androidx.compose.ui.graphics.Brush.horizontalGradient(listOf(Color.Transparent, shelfLine.copy(alpha = 0.45f), Color.Transparent)),
                        androidx.compose.ui.geometry.Offset(0f, 0f), androidx.compose.ui.geometry.Offset(size.width, 0f), strokeWidth = 1.dp.toPx(),
                    )
                }
                .navigationBarsPadding()
                .padding(horizontal = 16.dp, vertical = 12.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconCircleButton(RtIcons.Stop, stringResource(R.string.action_finish), { vm.finish { navigator.back() } }, size = 52.dp)
            GlowButton(stringResource(R.string.action_next_block), onClick = vm::next, icon = Icons.AutoMirrored.Rounded.ArrowForward, color = c.violet, modifier = Modifier.weight(1f))
        }
    }
}

/**
 * The round as an orbit of gems: one gem per piece, the current one at the front, large and
 * lit in the block's colour. The gems glide along the orbit when the round moves on.
 */
@Composable
private fun RoundOrbit(count: Int, current: Int, accent: Color, label: String, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val world = Rt.world
    val metal = metalColor(world, c.isDark)
    val n = count.coerceAtLeast(1)
    // Unwrapped position, so the orbit always turns the short way round.
    val turn = remember { mutableFloatStateOf(current.toFloat()) }
    LaunchedEffect(current, n) {
        val base = turn.floatValue.roundToInt()
        val d = ((current - base) % n + n) % n
        turn.floatValue = (base + if (d > n / 2) d - n else d).toFloat()
    }
    val pos = animateFloatAsState(turn.floatValue, if (Rt.prefs.animations) tween(900) else snap(), label = "orbit")
    Box(modifier, contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val cx = size.width / 2
            val cy = size.height / 2
            val rx = size.width * 0.44f
            val ry = size.height * 0.36f
            drawOval(metal.copy(alpha = 0.32f), Offset(cx - rx, cy - ry), Size(rx * 2, ry * 2), style = Stroke(1.dp.toPx()))
            drawOval(metal.copy(alpha = 0.10f), Offset(cx - rx * 0.9f, cy - ry * 0.78f), Size(rx * 1.8f, ry * 1.56f), style = Stroke(0.7.dp.toPx()))
            val a = pos.value
            // Back to front, so nearer gems cover farther ones.
            val order = (0 until n).map { i ->
                val th = (PI / 2).toFloat() + (i - a) * 2f * PI.toFloat() / n
                Triple(i, th, (sin(th) + 1f) / 2f)
            }.sortedBy { it.third }
            for ((i, th, depth) in order) {
                val p = Offset(cx + cos(th) * rx, cy + sin(th) * ry)
                val isCurrent = i == current
                val r = (if (isCurrent) 10f else 5f + 3.5f * depth).dp.toPx()
                if (isCurrent) {
                    drawCircle(Brush.radialGradient(listOf(accent.copy(alpha = 0.5f * c.glow + 0.1f), Color.Transparent), p, r * 2.6f), r * 2.6f, p)
                    drawGem(p, r, accent)
                } else {
                    drawGem(p, r, lerp(c.violet, metal, 0.25f), alpha = 0.5f + 0.45f * depth)
                }
            }
        }
        FitText(
            label.uppercase(), EngravedEyebrowStyle, metal, Modifier.padding(horizontal = 52.dp), maxLines = 1, minScale = 0.7f, textAlign = TextAlign.Center,
        )
    }
}
