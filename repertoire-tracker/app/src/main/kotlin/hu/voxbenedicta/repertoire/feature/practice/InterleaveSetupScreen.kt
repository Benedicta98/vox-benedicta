package hu.voxbenedicta.repertoire.feature.practice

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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.practice.InterleavingConfig
import hu.voxbenedicta.repertoire.domain.practice.InterleavingPlanner
import hu.voxbenedicta.repertoire.domain.practice.InterleavingSlot
import hu.voxbenedicta.repertoire.domain.practice.SwitchMode
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.GemDot
import hu.voxbenedicta.repertoire.ui.components.RelicPanel
import hu.voxbenedicta.repertoire.ui.components.drawGem
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.cosmos.metalColor
import hu.voxbenedicta.repertoire.ui.theme.DetailTitleStyle
import hu.voxbenedicta.repertoire.ui.theme.NumeralStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.launch

@Composable
fun InterleaveSetupScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val candidates = remember(overview.pieces) {
        overview.pieces.filter { !it.archived && !it.stats.isFullyLearned }
            .sortedWith(compareBy<Piece> { if (it.category == PieceCategory.ACTIVE) 0 else 1 }.thenByDescending { it.lastPracticedAt ?: 0L })
    }
    val selected = remember { mutableStateListOf<Long>() }
    val barsPer = remember { mutableStateOf(mapOf<Long, Int>()) }
    var defaultBars by remember { mutableStateOf(2) }
    var mode by remember { mutableStateOf(SwitchMode.BARS) }
    var minutes by remember { mutableStateOf(5) }
    var review by remember { mutableStateOf(true) }
    var reviewEvery by remember { mutableStateOf(1) }
    var reviewBars by remember { mutableStateOf(4) }

    var initialized by remember { mutableStateOf(false) }
    LaunchedEffect(candidates) {
        if (!initialized && candidates.isNotEmpty()) {
            candidates.filter { it.category == PieceCategory.ACTIVE }.take(3).ifEmpty { candidates.take(3) }.forEach { selected += it.id }
            initialized = true
        }
    }

    Column(Modifier.fillMaxSize()) {
        DetailTopBar(stringResource(R.string.interleave_title), onBack = { navigator.back() }, subtitle = stringResource(R.string.interleave_setup))
        LazyColumn(
            Modifier.weight(1f),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                Text(stringResource(R.string.interleave_explain), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary)
            }
            item {
                RelicPanel(Modifier.fillMaxWidth(), accent = c.gold, emphasis = 0.9f) {
                    EyebrowLine(stringResource(R.string.interleave_rhythm), color = c.gold)
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        RtChip(stringResource(R.string.switch_by_bars), mode == SwitchMode.BARS, { mode = SwitchMode.BARS })
                        RtChip(stringResource(R.string.switch_by_time), mode == SwitchMode.TIME, { mode = SwitchMode.TIME })
                    }
                    Spacer(Modifier.height(12.dp))
                    Stepper(stringResource(R.string.bars_per_block), defaultBars, 1..16) { v ->
                        defaultBars = v
                        barsPer.value = emptyMap()
                    }
                    if (mode == SwitchMode.TIME) {
                        Stepper(stringResource(R.string.minutes_per_block), minutes, 1..30) { minutes = it }
                    }
                    Text(stringResource(R.string.switch_note), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
                }
            }
            item {
                RelicPanel(Modifier.fillMaxWidth(), accent = c.teal, emphasis = 0.9f) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            FitText(stringResource(R.string.review_title), DetailTitleStyle.copy(fontSize = 17.sp, lineHeight = 22.sp), c.textPrimary, maxLines = 3)
                            Text(stringResource(R.string.review_text), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                        }
                        Switch(review, { review = it }, colors = SwitchDefaults.colors(checkedTrackColor = c.teal))
                    }
                    if (review) {
                        Spacer(Modifier.height(8.dp))
                        Stepper(stringResource(R.string.review_every_rounds), reviewEvery, 1..5) { reviewEvery = it }
                        Stepper(stringResource(R.string.review_bars), reviewBars, 2..16) { reviewBars = it }
                    }
                }
            }
            item {
                EyebrowLine(stringResource(R.string.interleave_choose_pieces), Modifier.padding(top = 6.dp, start = 4.dp), color = c.violet)
            }
            if (candidates.isEmpty()) {
                item { Text(stringResource(R.string.practice_no_pieces), color = c.textSecondary) }
            }
            items(candidates, key = { it.id }) { piece ->
                val index = selected.indexOf(piece.id)
                val bars = barsPer.value[piece.id] ?: defaultBars
                PieceSlotRow(
                    piece = piece,
                    order = if (index >= 0) index + 1 else null,
                    bars = bars,
                    onToggle = { if (index >= 0) selected.remove(piece.id) else selected.add(piece.id) },
                    onBars = { v -> barsPer.value = barsPer.value + (piece.id to v) },
                    onUp = { if (index > 0) { selected.removeAt(index); selected.add(index - 1, piece.id) } },
                    onDown = { if (index in 0 until selected.lastIndex) { selected.removeAt(index); selected.add(index + 1, piece.id) } },
                )
            }
        }
        Column(Modifier.fillMaxWidth().navigationBarsPadding().padding(16.dp)) {
            val preview = selected.mapNotNull { id -> candidates.firstOrNull { it.id == id } }
            if (preview.isNotEmpty()) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    GemDot(c.violet, size = 9.dp)
                    Spacer(Modifier.width(8.dp))
                    Text(
                        preview.joinToString("  →  ") { "${it.composer.substringAfterLast(' ')} (${barsPer.value[it.id] ?: defaultBars})" } + "  ↺",
                        style = MaterialTheme.typography.labelMedium, color = c.textSecondary, maxLines = 2, overflow = TextOverflow.Ellipsis,
                    )
                }
                Spacer(Modifier.height(10.dp))
            }
            GlowButton(
                stringResource(R.string.action_start_interleave), icon = RtIcons.Play, color = c.violet,
                enabled = selected.isNotEmpty(), modifier = Modifier.fillMaxWidth(),
                onClick = {
                    val config = InterleavingConfig(
                        slots = selected.map { InterleavingSlot(it, barsPer.value[it] ?: defaultBars) },
                        switchMode = mode,
                        minutesPerBlock = minutes,
                        reviewEveryRounds = if (review) reviewEvery else 0,
                        reviewBars = reviewBars,
                    )
                    val progress = overview.pieces.associate { it.id to it.progress }
                    val state = InterleavingPlanner.start(config, { progress[it] })
                    val first = state.current ?: return@GlowButton
                    scope.launch {
                        container.sessions.start(first.pieceId, SessionMode.INTERLEAVING, state)
                        withContext(Dispatchers.Main.immediate) { navigator.interleaveRun() }
                    }
                },
            )
        }
    }
}

@Composable
private fun PieceSlotRow(
    piece: Piece,
    order: Int?,
    bars: Int,
    onToggle: () -> Unit,
    onBars: (Int) -> Unit,
    onUp: () -> Unit,
    onDown: () -> Unit,
) {
    val c = Rt.colors
    val selected = order != null
    LayeredCard(
        Modifier.fillMaxWidth(),
        accent = if (selected) c.violet else null,
        onClick = onToggle,
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
        elevation = if (selected) 8.dp else 2.dp,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            OrderGem(order)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(piece.composer, style = MaterialTheme.typography.labelMedium, color = c.textSecondary, maxLines = 1)
                Text(piece.fullTitle, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Spacer(Modifier.height(5.dp))
                MiniProgress(piece, Modifier.fillMaxWidth(0.92f).height(4.dp))
                Spacer(Modifier.height(3.dp))
                Text(stringResource(R.string.bars_of_total, piece.stats.learned, piece.totalBars), style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
            }
            if (selected) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconCircleButton(Icons.Rounded.Remove, stringResource(R.string.decrease), { onBars((bars - 1).coerceAtLeast(1)) }, size = 30.dp)
                        Text("$bars", style = NumeralStyle.copy(fontSize = 18.sp), color = c.gold, modifier = Modifier.padding(horizontal = 8.dp))
                        IconCircleButton(Icons.Rounded.Add, stringResource(R.string.increase), { onBars((bars + 1).coerceAtMost(32)) }, size = 30.dp)
                    }
                    Text(stringResource(R.string.bars_label), style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
                }
                Spacer(Modifier.width(4.dp))
                Column {
                    IconCircleButton(Icons.Rounded.KeyboardArrowUp, stringResource(R.string.move_up), onUp, size = 28.dp, filled = false)
                    IconCircleButton(Icons.Rounded.KeyboardArrowDown, stringResource(R.string.move_down), onDown, size = 28.dp, filled = false)
                }
            }
        }
    }
}

@Composable
fun Stepper(label: String, value: Int, range: IntRange, onChange: (Int) -> Unit) {
    val c = Rt.colors
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = c.textPrimary, modifier = Modifier.weight(1f))
        IconCircleButton(Icons.Rounded.Remove, stringResource(R.string.decrease), { onChange((value - 1).coerceIn(range)) }, size = 36.dp, enabled = value > range.first)
        Text("$value", style = NumeralStyle, color = c.gold, modifier = Modifier.padding(horizontal = 14.dp))
        IconCircleButton(Icons.Rounded.Add, stringResource(R.string.increase), { onChange((value + 1).coerceIn(range)) }, size = 36.dp, enabled = value < range.last)
    }
}

/** The place of a piece in the round: a cut gem with its number; an empty setting when not chosen. */
@Composable
private fun OrderGem(order: Int?) {
    val c = Rt.colors
    val world = Rt.world
    val metal = metalColor(world, c.isDark)
    Box(Modifier.size(34.dp), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(34.dp)) {
            val r = size.minDimension / 2
            if (order != null) {
                drawCircle(Brush.radialGradient(listOf(c.violet.copy(alpha = 0.35f * c.glow + 0.05f), Color.Transparent), center, r), r, center)
                drawGem(center, r * 0.96f, lerp(c.violet, Color.Black, 0.15f))
            } else {
                drawGem(center, r * 0.7f, metal, filled = false, alpha = 0.55f)
            }
        }
        if (order != null) Text("$order", style = NumeralStyle.copy(fontSize = 15.sp, lineHeight = 17.sp, shadow = Shadow(Color.Black.copy(alpha = 0.7f), Offset(0f, 1.5f), 4f)), color = Color.White)
    }
}

/** Learned, stable and stage-ready bars of a piece as one slim, layered line. */
@Composable
private fun MiniProgress(piece: Piece, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val s = piece.stats
    val total = piece.totalBars.coerceAtLeast(1)
    Canvas(modifier) {
        val h = size.height
        val cap = StrokeCap.Round
        val y = h / 2
        drawLine(c.surfaceHighest.copy(alpha = 0.8f), Offset(h / 2, y), Offset(size.width - h / 2, y), strokeWidth = h, cap = cap)
        fun seg(n: Int, col: Color) {
            if (n <= 0) return
            val x = (size.width - h) * n / total + h / 2
            drawLine(col, Offset(h / 2, y), Offset(x, y), strokeWidth = h, cap = cap)
        }
        seg(s.learned, c.stateLearned)
        seg(s.stable, c.stateStable)
        seg(s.performanceReady, c.statePerformance)
    }
}
