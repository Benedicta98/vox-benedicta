package hu.voxbenedicta.repertoire.feature.universe

import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.ZoomOutMap
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PointMode
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.engage.Collections
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.cosmos.heroFlare
import hu.voxbenedicta.repertoire.ui.cosmos.metalBrush
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.MonumentalStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.universe.ConstellationPanel
import hu.voxbenedicta.repertoire.ui.universe.ConstellationPorthole
import hu.voxbenedicta.repertoire.ui.universe.ExplorerCamera
import hu.voxbenedicta.repertoire.ui.universe.UStar
import hu.voxbenedicta.repertoire.ui.universe.UniverseCanvas
import hu.voxbenedicta.repertoire.ui.universe.UniversePalette
import hu.voxbenedicta.repertoire.ui.universe.explorerGestures
import hu.voxbenedicta.repertoire.ui.universe.glassRelic
import hu.voxbenedicta.repertoire.ui.universe.rememberUniverseLayout
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

/**
 * The whole musical universe, full screen: pan, pinch, fling, double-tap to dive in, tap a
 * constellation to open it, tap a star (zoomed in) to read its bars. [focusPieceId] flies
 * straight to that constellation.
 */
@Composable
fun UniverseExplorerScreen(navigator: Navigator, focusPieceId: Long?) {
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    val irz by container.irzData.collectAsStateWithLifecycle()
    val ties = hu.voxbenedicta.repertoire.ui.universe.rememberTies(irz.net)
    val performed by container.engage.performedPieces.collectAsStateWithLifecycle(emptySet())
    val c = Rt.colors
    val fx = Rt.fx
    val world = Rt.world
    val density = LocalDensity.current.density
    val scope = rememberCoroutineScope()
    val bridging = overview.settings.bridgingEnabled
    val todayStart = remember(overview.todayDate) { overview.todayDate.atStartOfDay(container.time.zone()).toInstant().toEpochMilli() }
    val layout = rememberUniverseLayout(overview.pieces, overview.level.level, todayStart, performed, bridging)
    val cam = remember { ExplorerCamera(rest = LEAN, fill = 1.2f) }
    val clock = LocalCosmicClock.current
    var selected by rememberSaveable { mutableStateOf(focusPieceId) }
    var star by remember { mutableStateOf<UStar?>(null) }
    var showSearch by remember { mutableStateOf(false) }
    var showLegend by remember { mutableStateOf(false) }

    fun flyToPiece(id: Long) {
        val l = layout ?: return
        val k = l.constellations.firstOrNull { it.pieceId == id } ?: return
        scope.launch {
            snapshotFlow { cam.scale }.first { it > 0f }
            // The camera swings around the work while it comes down to it.
            cam.flyTo(k.cx, k.cy, cam.fitScale * (l.radius / (k.radius * 2.3f)), fx.motion, tz = l.lift(k) - k.radius * 0.35f, lean = if (cam.pitch > 0.1f) 0.5f else 0f, sweep = 0.45f)
        }
    }

    LaunchedEffect(layout != null, focusPieceId) {
        if (layout != null && focusPieceId != null) flyToPiece(focusPieceId)
    }

    // Left alone the galaxy slowly turns: one lap in about eight minutes.
    if (fx.motion) LaunchedEffect(cam) {
        var last = clock.time.value
        var still = 0f
        snapshotFlow { clock.time.value }.collect { now ->
            val dt = (now - last).coerceIn(0f, 0.1f)
            last = now
            still = if (cam.touched) 0f else still + dt
            if (cam.scale > 0f) cam.yaw += dt * 0.013f * ((still - 1.5f) / 3f).coerceIn(0f, 1f)
        }
    }

    Box(
        Modifier
            .fillMaxSize()
            .background(Brush.verticalGradient(world.sky.map { it.copy(alpha = if (c.isDark) 0.55f else 1f) })),
    ) {
        val l = layout
        if (l != null) {
            UniverseCanvas(
                l,
                Modifier.fillMaxSize().explorerGestures(cam, orbit = true).testTag("universe_canvas"),
                camera = { w, h, _ -> cam.camera(w, h, l.radius) },
                selected = selected,
                ties = ties,
                labels = { camera, fit -> ((camera.scale / fit - 1.15f) / 0.4f).coerceIn(0f, 1f) },
                description = stringResource(R.string.universe_a11y, l.constellations.size, l.litStars),
                onTap = { tap ->
                    val zoomed = tap.camera.scale / cam.fitScale >= 2.2f
                    val s = if (zoomed) tap.star(16f * density) else null
                    if (s != null) {
                        star = s
                        selected = l.constellations[s.constellation].pieceId
                    } else {
                        star = null
                        selected = tap.constellation(26f * density)?.pieceId
                    }
                },
                onDoubleTap = { tap ->
                    val pt = tap.world
                    scope.launch {
                        if (cam.zoom < 2.6f) cam.flyTo(pt.x, pt.y, cam.scale * 2.4f, fx.motion, tz = cam.z) else cam.flyTo(0f, 0f, cam.fitScale, fx.motion, lean = if (cam.pitch > 0.1f) LEAN else 0f)
                    }
                },
            )
        }

        // ---- top bar ----
        Row(Modifier.fillMaxWidth().padding(start = 8.dp, end = 8.dp, top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            IconCircleButton(RtIcons.Back, stringResource(R.string.universe_back), onClick = { navigator.back() }, size = 42.dp)
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                FitText(stringResource(R.string.universe_title), MonumentalStyle.copy(brush = metalBrush(), fontSize = MaterialTheme.typography.titleLarge.fontSize), c.textPrimary, maxLines = 1, minScale = 0.6f)
                if (l != null) {
                    FitText(
                        pluralStringResource(R.plurals.world_summary, l.constellations.size, l.constellations.size, l.litStars),
                        MaterialTheme.typography.labelSmall, c.textSecondary, maxLines = 1, minScale = 0.7f,
                    )
                }
            }
            IconCircleButton(RtIcons.Search, stringResource(R.string.universe_search), onClick = { showSearch = true }, size = 40.dp, filled = false, modifier = Modifier.testTag("universe_search"))
            IconCircleButton(Icons.Rounded.ZoomOutMap, stringResource(R.string.universe_fit), onClick = {
                selected = null; star = null
                scope.launch { cam.flyTo(0f, 0f, cam.fitScale, fx.motion, lean = LEAN) }
            }, size = 40.dp, filled = false)
            IconCircleButton(Icons.Rounded.Info, stringResource(R.string.universe_legend), onClick = { showLegend = !showLegend }, size = 40.dp, filled = false, tint = if (showLegend) c.gold else c.textPrimary, modifier = Modifier.testTag("universe_legend_toggle"))
        }

        AnimatedVisibility(showLegend, Modifier.align(Alignment.TopEnd).padding(top = 64.dp, end = 12.dp, start = 40.dp), enter = fadeIn(), exit = fadeOut()) {
            Legend(bridging, ties.isNotEmpty())
        }

        // Leaning is a two-finger gesture; this button does the same with one touch.
        val flat by remember { derivedStateOf { cam.pitch < 0.1f } }
        IconCircleButton(
            RtIcons.Astrolabe, stringResource(if (flat) R.string.universe_lean else R.string.universe_flat),
            onClick = { scope.launch { cam.flyTo(cam.x, cam.y, cam.scale, fx.motion, tz = cam.z, lean = if (flat) LEAN else 0f) } },
            size = 42.dp, tint = if (flat) c.textPrimary else c.gold,
            modifier = Modifier.align(Alignment.CenterEnd).padding(end = 10.dp).testTag("universe_lean"),
        )

        // ---- bottom: star, constellation or hint ----
        val piece = selected?.let { id -> overview.pieces.firstOrNull { it.id == id } }
        Column(Modifier.align(Alignment.BottomCenter).fillMaxWidth().navigationBarsPadding().padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            star?.let { s -> StarChip(s) }
            AnimatedContent(
                targetState = piece,
                transitionSpec = { (fadeIn(tween(240)) + slideInVertically(tween(300)) { it / 3 }).togetherWith(fadeOut(tween(160))) },
                contentKey = { it?.id },
                label = "explorerPanel",
            ) { p ->
                if (p != null) {
                    ConstellationPanel(
                        piece = p,
                        rarity = Collections.cardRarity(p, p.id in performed, bridging),
                        onPractice = { navigator.openPiece(p.id, practice = true) },
                        onOpen = { navigator.openPiece(p.id) },
                        onCard = { navigator.card(p.id) },
                        onClose = { selected = null; star = null },
                        bridging = bridging,
                    )
                } else {
                    Text(
                        stringResource(R.string.universe_hint), style = MaterialTheme.typography.labelMedium, color = c.textSecondary,
                        textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().glassRelic(14.dp, alpha = 0.6f).padding(horizontal = 14.dp, vertical = 10.dp),
                    )
                }
            }
        }
    }

    if (showSearch) {
        SearchSheet(
            pieces = overview.pieces.sortedWith(compareBy({ it.archived }, { it.composer }, { it.title })),
            bridging = bridging,
            onPick = { id ->
                showSearch = false
                selected = id
                star = null
                flyToPiece(id)
            },
            onDismiss = { showSearch = false },
        )
    }
}

/** How far the camera leans over the disc when it rests (radians). */
private const val LEAN = 0.74f

@Composable
private fun StarChip(s: UStar) {
    val c = Rt.colors
    val states = listOf(R.string.state_not_started, R.string.state_learning, R.string.state_learned, R.string.state_stable, R.string.state_performance)
    val colors = listOf(c.textTertiary, c.stateLearning, c.stateLearned, c.stateStable, c.statePerformance)
    val text = if (s.firstBar == s.lastBar) stringResource(R.string.universe_star_bar, s.firstBar + 1) else stringResource(R.string.universe_star_bars, s.firstBar + 1, s.lastBar + 1)
    Row(Modifier.glassRelic(14.dp, accent = colors[s.state]).padding(horizontal = 14.dp, vertical = 10.dp).testTag("universe_star"), verticalAlignment = Alignment.CenterVertically) {
        Canvas(Modifier.size(18.dp)) { heroFlare(center, 3.dp.toPx(), colors[s.state], 0.9f) }
        Spacer(Modifier.width(10.dp))
        Text(text, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
        Spacer(Modifier.width(10.dp))
        Text(stringResource(states[s.state]), style = MaterialTheme.typography.labelMedium, color = colors[s.state])
    }
}

@Composable
private fun Legend(bridging: Boolean, ties: Boolean) {
    val c = Rt.colors
    val world = Rt.world
    val palette = remember(world) { UniversePalette.of(world) }
    Column(Modifier.width(280.dp).glassRelic(16.dp, alpha = 0.92f).padding(14.dp).testTag("universe_legend"), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(stringResource(R.string.universe_legend).uppercase(), style = EyebrowStyle, color = c.gold)
        val states = listOf(R.string.state_not_started, R.string.state_learning, R.string.state_learned, R.string.state_stable, R.string.state_performance)
        states.forEachIndexed { i, res ->
            LegendRow(stringResource(res)) {
                drawCircle(palette.state[i].copy(alpha = 0.3f), size.minDimension / 2)
                drawCircle(palette.core[i], size.minDimension * (0.14f + i * 0.03f))
                if (i == 4) heroFlare(center, size.minDimension * 0.18f, palette.state[4], 0.8f)
            }
        }
        if (bridging) {
            LegendRow(stringResource(R.string.world_bridge)) {
                drawPoints(listOf(Offset(0f, size.height / 2), Offset(size.width, size.height / 2)), PointMode.Lines, palette.bridge[2], 2.dp.toPx(), StrokeCap.Round)
            }
        }
        if (ties) LegendRow(stringResource(R.string.universe_legend_tie)) {
            drawArc(c.teal, 200f, 140f, false, Offset(0f, size.height * 0.3f), androidx.compose.ui.geometry.Size(size.width, size.height), style = androidx.compose.ui.graphics.drawscope.Stroke(1.6.dp.toPx(), cap = StrokeCap.Round))
            drawCircle(Color.White, 1.6.dp.toPx(), Offset(size.width / 2, size.height * 0.3f))
        }
        LegendRow(stringResource(R.string.universe_legend_aura)) {
            drawCircle(Brush.radialGradient(listOf(Color(0xFFF2C14E).copy(alpha = 0.6f), Color.Transparent)), size.minDimension / 2)
        }
        LegendRow(stringResource(R.string.universe_legend_comet)) {
            for (i in 0 until 6) drawCircle(Color.White.copy(alpha = 0.15f * (6 - i)), (3f - i * 0.4f).dp.toPx(), Offset(size.width * (0.8f - i * 0.12f), size.height / 2))
        }
        Text(stringResource(R.string.universe_legend_height), style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
        Text(stringResource(R.string.universe_legend_star), style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
        Text(stringResource(R.string.universe_legend_core), style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
        Text(stringResource(R.string.universe_legend_dim), style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
    }
}

@Composable
private fun LegendRow(label: String, glyph: androidx.compose.ui.graphics.drawscope.DrawScope.() -> Unit) {
    val c = Rt.colors
    Row(verticalAlignment = Alignment.CenterVertically) {
        Canvas(Modifier.size(22.dp), onDraw = glyph)
        Spacer(Modifier.width(10.dp))
        Text(label, style = MaterialTheme.typography.labelMedium, color = c.textPrimary)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SearchSheet(pieces: List<hu.voxbenedicta.repertoire.domain.model.Piece>, bridging: Boolean, onPick: (Long) -> Unit, onDismiss: () -> Unit) {
    val c = Rt.colors
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = c.surface) {
        Text(stringResource(R.string.universe_search), style = MaterialTheme.typography.titleLarge, color = c.textPrimary, modifier = Modifier.padding(horizontal = 20.dp))
        LazyColumn(Modifier.navigationBarsPadding(), contentPadding = androidx.compose.foundation.layout.PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            items(pieces, key = { it.id }) { p ->
                Row(
                    Modifier.fillMaxWidth().clickable { onPick(p.id) }.padding(horizontal = 8.dp, vertical = 6.dp).testTag("universe_pick_${p.id}"),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    ConstellationPorthole(p, Modifier.size(44.dp), bridging)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(p.composer, style = MaterialTheme.typography.labelMedium, color = if (p.archived) c.textTertiary else c.gold, maxLines = 1)
                        Text(p.fullTitle, style = MaterialTheme.typography.titleSmall, color = if (p.archived) c.textSecondary else c.textPrimary, maxLines = 2)
                    }
                    Text(stringResource(R.string.world_percent, p.stats.learnedPercent), style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
                }
            }
        }
    }
}
