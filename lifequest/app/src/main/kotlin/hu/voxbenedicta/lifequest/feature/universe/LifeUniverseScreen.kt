package hu.voxbenedicta.lifequest.feature.universe

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material.icons.rounded.ZoomOutMap
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.lifequest.LifeState
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.engage.LifeCollections
import hu.voxbenedicta.lifequest.domain.model.Rarity
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.ui.components.DetailTopBar
import hu.voxbenedicta.lifequest.ui.components.EmptyState
import hu.voxbenedicta.lifequest.ui.components.EyebrowLine
import hu.voxbenedicta.lifequest.ui.components.FitText
import hu.voxbenedicta.lifequest.ui.components.GhostButton
import hu.voxbenedicta.lifequest.ui.components.GlowButton
import hu.voxbenedicta.lifequest.ui.components.IconCircleButton
import hu.voxbenedicta.lifequest.ui.components.RelicPanel
import hu.voxbenedicta.lifequest.ui.components.RtChip
import hu.voxbenedicta.lifequest.ui.cosmos.RtIcons
import hu.voxbenedicta.lifequest.ui.cosmos.heroFlare
import hu.voxbenedicta.lifequest.ui.theme.EyebrowStyle
import hu.voxbenedicta.lifequest.ui.theme.LocalRtColors
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.ui.theme.labelRes
import hu.voxbenedicta.lifequest.ui.theme.rarityColor
import hu.voxbenedicta.lifequest.ui.universe.ExplorerCamera
import hu.voxbenedicta.lifequest.ui.universe.LGalaxy
import hu.voxbenedicta.lifequest.ui.universe.LStar
import hu.voxbenedicta.lifequest.ui.universe.LifeUniverseCanvas
import hu.voxbenedicta.lifequest.ui.universe.LifeUniverseIntro
import hu.voxbenedicta.lifequest.ui.universe.LifeUniverseLayout
import hu.voxbenedicta.lifequest.ui.universe.explorerGestures
import hu.voxbenedicta.lifequest.ui.universe.rememberLifeUniverse
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlin.math.hypot

/** How long the opening ignition takes: the core, then every realm round the ring. */
const val UNIVERSE_INTRO_MS = 2600

private const val CORE = "core"
private fun keyOf(g: LGalaxy): String = g.realmId?.toString() ?: "none"

/**
 * The whole life as a universe you can fly through: the core is you, every life area is a
 * galaxy, every quest and habit a star lit by its real completions, main quests are
 * constellations with golden monuments, habit chains are threads of light. Pinch, drag and
 * fling; tap a realm or a star; double-tap to dive in. Always on the night sky of the world.
 */
@Composable
fun LifeUniverseScreen(navigator: Navigator) {
    CompositionLocalProvider(LocalRtColors provides Rt.world.dark) { UniverseBody(navigator) }
}

@Composable
private fun UniverseBody(navigator: Navigator) {
    val c = Rt.colors
    val fx = Rt.fx
    val world = Rt.world
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    val density = LocalDensity.current.density
    val scope = rememberCoroutineScope()
    val layout = rememberLifeUniverse(state, stringResource(R.string.universe_unaligned))
    val cam = remember { ExplorerCamera() }
    var selectedQuest by rememberSaveable { mutableStateOf<Long?>(null) }
    var selectedKey by rememberSaveable { mutableStateOf<String?>(null) }
    var showLegend by rememberSaveable { mutableStateOf(false) }
    val intro = remember { Animatable(if (fx.motion && !LifeUniverseIntro.played) 0f else 1f) }

    LaunchedEffect(layout != null) {
        if (layout != null && intro.value < 1f) {
            LifeUniverseIntro.played = true
            intro.animateTo(1f, tween(UNIVERSE_INTRO_MS, easing = LinearEasing))
        }
    }

    fun fly(x: Float, y: Float, zoom: Float) {
        scope.launch {
            snapshotFlow { cam.scale }.first { it > 0f }
            cam.flyTo(x, y, cam.fitScale * zoom, fx.motion)
        }
    }

    fun focusGalaxy(l: LifeUniverseLayout, g: LGalaxy) {
        selectedKey = keyOf(g)
        selectedQuest = null
        // Slightly above centre, so the panel below never covers it.
        fly(g.cx, g.cy + g.radius * 0.35f, realmZoom(l, g))
    }

    fun fitAll() {
        selectedKey = null
        selectedQuest = null
        fly(0f, 0f, 1f)
    }

    Box(Modifier.fillMaxSize().background(Brush.verticalGradient(world.sky))) {
        val l = layout
        if (l != null && !l.isEmpty) {
            val galaxyIndex = l.galaxies.indexOfFirst { keyOf(it) == selectedKey }.takeIf { it >= 0 }
            LifeUniverseCanvas(
                l,
                Modifier.fillMaxSize()
                    .onSizeChanged { cam.viewport(it.width.toFloat(), it.height.toFloat(), l) }
                    .explorerGestures(cam).testTag("universe_canvas"),
                camera = { w, h -> cam.camera(w, h, l) },
                intro = { intro.value },
                selectedQuest = selectedQuest,
                selectedGalaxy = galaxyIndex,
                description = stringResource(R.string.universe_a11y, l.galaxies.size, l.litStars, l.stars.size, l.monuments),
                onTap = { pt, camera ->
                    val zoom = camera.scale / cam.fitScale
                    val star = if (zoom >= 1.7f) l.starAt(pt.x, pt.y, 20f * density / camera.scale) else null
                    when {
                        star != null -> {
                            selectedQuest = star.questId
                            selectedKey = keyOf(l.galaxies[star.galaxy])
                        }
                        hypot(pt.x, pt.y) <= maxOf(70f, 28f * density / camera.scale) -> {
                            selectedKey = CORE
                            selectedQuest = null
                        }
                        else -> {
                            val g = l.galaxyAt(pt.x, pt.y, 1.15f)
                            if (g != null) focusGalaxy(l, g) else { selectedKey = null; selectedQuest = null }
                        }
                    }
                },
                onDoubleTap = { pt, _ ->
                    if (cam.zoom < 5f) fly(pt.x, pt.y, cam.zoom * 2.2f) else fitAll()
                },
            )
        } else if (l != null) {
            EmptyState(
                Icons.Rounded.Public, stringResource(R.string.world_empty_title), stringResource(R.string.world_empty_text),
                Modifier.align(Alignment.Center).padding(horizontal = 24.dp),
            )
        }

        // ---- top: title, tools and the realm chips ----
        Column(Modifier.fillMaxWidth()) {
            DetailTopBar(
                stringResource(R.string.universe_title),
                onBack = { navigator.back() },
                subtitle = l?.let { stringResource(R.string.universe_summary_short, it.galaxies.size, it.litStars) },
                actions = {
                    IconCircleButton(Icons.Rounded.ZoomOutMap, stringResource(R.string.universe_fit), onClick = { fitAll() }, size = 40.dp, filled = false, modifier = Modifier.testTag("universe_fit"))
                    IconCircleButton(
                        Icons.Rounded.Info, stringResource(R.string.universe_legend), onClick = { showLegend = !showLegend }, size = 40.dp, filled = false,
                        tint = if (showLegend) c.gold else c.textPrimary, modifier = Modifier.testTag("universe_legend_toggle"),
                    )
                },
            )
            if (l != null && l.galaxies.size > 1) {
                val chips = rememberLazyListState()
                // A realm chosen on the canvas brings its chip into view.
                LaunchedEffect(selectedKey) {
                    val i = l.galaxies.indexOfFirst { keyOf(it) == selectedKey }
                    if (i >= 0 && chips.layoutInfo.visibleItemsInfo.none { it.index == i + 1 && it.offset >= 0 && it.offset + it.size <= chips.layoutInfo.viewportEndOffset }) {
                        chips.animateScrollToItem(i + 1)
                    }
                }
                LazyRow(Modifier.testTag("universe_chips"), state = chips, contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    item(key = "all") {
                        RtChip(stringResource(R.string.universe_all), selected = selectedKey == null, onClick = { fitAll() }, modifier = Modifier.testTag("universe_chip_all"))
                    }
                    itemsIndexed(l.galaxies, key = { _, g -> keyOf(g) }) { _, g ->
                        RtChip(
                            g.name, selected = selectedKey == keyOf(g), onClick = { focusGalaxy(l, g) },
                            color = c.branchColor(g.hue), modifier = Modifier.widthIn(max = 220.dp).testTag("universe_chip_${keyOf(g)}"),
                        )
                    }
                }
            }
            // The legend flows under the title and chips and scrolls within what is left of the
            // screen, so even large text never runs under anything.
            AnimatedVisibility(showLegend, Modifier.align(Alignment.End), enter = fadeIn(), exit = fadeOut()) {
                Legend(Modifier.navigationBarsPadding().padding(start = 40.dp, end = 12.dp, top = 6.dp, bottom = 12.dp))
            }
        }

        // ---- bottom: the selected star, realm or core, or a hint (hidden under the legend) ----
        if (l != null && !l.isEmpty && !showLegend) {
            val selection: Selection = when {
                selectedQuest != null -> l.starOf(selectedQuest!!).takeIf { it >= 0 }?.let { Selection.Star(l.stars[it]) } ?: Selection.None
                selectedKey == CORE -> Selection.Core
                selectedKey != null -> l.galaxies.firstOrNull { keyOf(it) == selectedKey }?.let { Selection.Realm(it) } ?: Selection.None
                else -> Selection.None
            }
            Column(Modifier.align(Alignment.BottomCenter).fillMaxWidth().navigationBarsPadding().padding(12.dp), horizontalAlignment = Alignment.End) {
                // Zoom buttons: everything works with one finger too.
                Row(Modifier.padding(bottom = 8.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    IconCircleButton(Icons.Rounded.Remove, stringResource(R.string.universe_zoom_out), onClick = { fly(cam.x, cam.y, cam.zoom / 1.8f) }, size = 40.dp, modifier = Modifier.testTag("universe_zoom_out"))
                    IconCircleButton(Icons.Rounded.Add, stringResource(R.string.universe_zoom_in), onClick = { fly(cam.x, cam.y, cam.zoom * 1.8f) }, size = 40.dp, modifier = Modifier.testTag("universe_zoom_in"))
                }
                AnimatedContent(
                    targetState = selection,
                    transitionSpec = { (fadeIn(tween(240)) + slideInVertically(tween(300)) { it / 3 }).togetherWith(fadeOut(tween(160))) },
                    contentKey = { it.key },
                    label = "universePanel",
                ) { sel ->
                    when (sel) {
                        is Selection.Star -> StarPanel(sel.star, l, state, onOpen = { navigator.quest(sel.star.questId) }, onClose = { selectedQuest = null })
                        is Selection.Realm -> RealmPanel(sel.galaxy, l, state, onOpen = sel.galaxy.realmId?.let { id -> { navigator.branch(id) } }, onClose = { selectedKey = null })
                        Selection.Core -> CorePanel(l, state, onClose = { selectedKey = null })
                        Selection.None -> Text(
                            stringResource(R.string.universe_hint), style = MaterialTheme.typography.labelMedium, color = c.textSecondary, textAlign = TextAlign.Center,
                            modifier = Modifier.fillMaxWidth().frosted().padding(horizontal = 14.dp, vertical = 10.dp).testTag("universe_hint"),
                        )
                    }
                }
            }
        }
    }
}

/** How close a realm's flight comes: the galaxy fills most of the view. */
fun realmZoom(l: LifeUniverseLayout, g: LGalaxy): Float =
    (minOf(l.extentX, l.extentY / 1.25f) / (g.radius * 1.45f)).coerceIn(1.4f, ExplorerCamera.MAX_ZOOM)

private sealed class Selection(val key: String) {
    class Star(val star: LStar) : Selection("s${star.questId}")
    class Realm(val galaxy: LGalaxy) : Selection("g${galaxy.realmId}")
    data object Core : Selection(CORE)
    data object None : Selection("none")
}

@Composable
private fun Modifier.frosted(alpha: Float = 0.78f): Modifier {
    val c = Rt.colors
    val shape = RoundedCornerShape(14.dp)
    return this.clip(shape).background(c.surface.copy(alpha = alpha)).border(1.dp, c.outline.copy(alpha = 0.6f), shape)
}

@Composable
private fun PanelHeader(eyebrow: String, title: String, accent: Color, onClose: () -> Unit) {
    val c = Rt.colors
    Row(verticalAlignment = Alignment.Top) {
        Column(Modifier.weight(1f)) {
            EyebrowLine(eyebrow, color = accent, maxLines = 1)
            FitText(title, MaterialTheme.typography.titleLarge, c.textPrimary, maxLines = 2, minScale = 0.75f)
        }
        IconCircleButton(RtIcons.Close, stringResource(R.string.universe_close), onClick = onClose, size = 36.dp, filled = false)
    }
}

@Composable
private fun StarPanel(s: LStar, l: LifeUniverseLayout, state: LifeState, onOpen: () -> Unit, onClose: () -> Unit) {
    val c = Rt.colors
    val g = l.galaxies[s.galaxy]
    val rarity = LifeCollections.cardRarity(s.completions)
    val accent = rarity?.let { c.rarityColor(it) } ?: c.branchColor(g.hue)
    val next = LifeCollections.CARD_THRESHOLDS.firstOrNull { it.first > s.completions }
    val main = l.constellations.firstOrNull { l.starOf(s.questId) in it.stars }
    val chained = l.threads.count { l.stars[it.from].questId == s.questId || l.stars[it.to].questId == s.questId }
    RelicPanel(Modifier.fillMaxWidth().testTag("universe_star_panel"), accent = accent, contentPadding = PaddingValues(16.dp), elevation = 8.dp) {
        PanelHeader(g.name, s.title, c.branchColor(g.hue), onClose)
        Spacer(Modifier.size(6.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Canvas(Modifier.size(22.dp)) { legendStar(this, s.tier, accent) }
            Spacer(Modifier.width(8.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    if (rarity != null) stringResource(R.string.universe_star_lit, s.completions, stringResource(rarity.labelRes)) else stringResource(R.string.universe_star_dark),
                    style = MaterialTheme.typography.bodyMedium, color = c.textPrimary,
                )
                val lines = buildList {
                    add(stringResource(if (s.habit) R.string.universe_kind_habit else R.string.universe_kind_quest))
                    if (s.today) add(stringResource(R.string.universe_today))
                    if (next != null) add(stringResource(R.string.universe_next_light, next.first - s.completions))
                }
                Text(lines.joinToString(" · "), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                if (main != null) Text(stringResource(if (main.completed) R.string.universe_in_monument else R.string.universe_in_constellation, main.title), style = MaterialTheme.typography.labelMedium, color = if (main.completed) c.gold else c.textSecondary, maxLines = 2)
                if (chained > 0) Text(stringResource(R.string.universe_in_chain), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
            }
        }
        Spacer(Modifier.size(10.dp))
        GlowButton(stringResource(R.string.universe_open_quest), onClick = onOpen, compact = true, color = accent, modifier = Modifier.testTag("universe_open_quest"))
    }
}

@Composable
private fun RealmPanel(g: LGalaxy, l: LifeUniverseLayout, state: LifeState, onOpen: (() -> Unit)?, onClose: () -> Unit) {
    val c = Rt.colors
    val col = c.branchColor(g.hue)
    val stars = l.stars.subList(g.starStart, g.starEnd)
    val lit = stars.count { it.tier > 0 }
    val monuments = l.constellations.count { it.galaxy == l.galaxies.indexOf(g) && it.completed }
    val total = stars.sumOf { it.completions }
    RelicPanel(Modifier.fillMaxWidth().testTag("universe_realm_panel"), accent = col, contentPadding = PaddingValues(16.dp), elevation = 8.dp) {
        PanelHeader(if (g.realmId != null) stringResource(R.string.world_level, g.level) else stringResource(R.string.universe_galaxy), g.name, col, onClose)
        Spacer(Modifier.size(4.dp))
        Text(stringResource(R.string.universe_realm_stats, stars.size, lit, total, monuments), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary)
        if (stars.isEmpty()) Text(stringResource(R.string.universe_realm_empty), style = MaterialTheme.typography.labelMedium, color = c.textTertiary)
        else Text(stringResource(R.string.universe_realm_tip), style = MaterialTheme.typography.labelMedium, color = c.textTertiary)
        if (onOpen != null) {
            Spacer(Modifier.size(10.dp))
            GhostButton(stringResource(R.string.universe_open_realm), onClick = onOpen, compact = true, color = col, modifier = Modifier.testTag("universe_open_realm"))
        }
    }
}

@Composable
private fun CorePanel(l: LifeUniverseLayout, state: LifeState, onClose: () -> Unit) {
    val c = Rt.colors
    RelicPanel(Modifier.fillMaxWidth().testTag("universe_core_panel"), accent = c.gold, contentPadding = PaddingValues(16.dp), elevation = 8.dp) {
        PanelHeader(stringResource(R.string.world_level, state.progress.level.level), stringResource(R.string.universe_core_title), c.gold, onClose)
        Spacer(Modifier.size(4.dp))
        Text(stringResource(R.string.universe_core_text), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary)
        Spacer(Modifier.size(4.dp))
        Text(stringResource(R.string.universe_summary, l.galaxies.size, l.litStars, l.monuments), style = MaterialTheme.typography.labelMedium, color = c.gold)
    }
}

/** A star glyph as the universe draws it at [tier] (0 unlit … 5 mythic). */
private fun legendStar(scope: DrawScope, tier: Int, col: Color) = with(scope) {
    val r = size.minDimension / 2
    if (tier == 0) {
        drawCircle(Color(0xFF6E7A9C), r * 0.2f)
        return@with
    }
    drawCircle(Brush.radialGradient(listOf(col.copy(alpha = 0.6f), Color.Transparent), center, r), r)
    drawCircle(lerp(col, Color.White, 0.45f), r * (0.16f + tier * 0.05f))
    if (tier >= 4) heroFlare(center, r * 0.22f, col, 0.6f)
}

@Composable
private fun Legend(modifier: Modifier = Modifier) {
    val c = Rt.colors
    Column(
        modifier.widthIn(max = 320.dp).frosted(alpha = 0.95f).verticalScroll(rememberScrollState()).padding(14.dp).testTag("universe_legend"),
        verticalArrangement = Arrangement.spacedBy(7.dp),
    ) {
        Text(stringResource(R.string.universe_legend).uppercase(), style = EyebrowStyle, color = c.gold)
        LegendRow(stringResource(R.string.world_star_unlit)) { legendStar(this, 0, c.textTertiary) }
        Rarity.entries.forEach { r ->
            LegendRow(stringResource(R.string.world_star_count, LifeCollections.CARD_THRESHOLDS[r.ordinal].first) + " · " + stringResource(r.labelRes)) { legendStar(this, r.ordinal + 1, c.rarityColor(r)) }
        }
        LegendRow(stringResource(R.string.universe_legend_habit)) {
            drawCircle(c.textSecondary, size.minDimension * 0.12f)
            drawCircle(c.textSecondary.copy(alpha = 0.7f), size.minDimension * 0.36f, style = Stroke(1.dp.toPx()))
        }
        LegendRow(stringResource(R.string.universe_legend_today)) {
            drawCircle(c.gold, size.minDimension * 0.12f)
            drawCircle(c.gold.copy(alpha = 0.6f), size.minDimension * 0.42f, style = Stroke(1.2.dp.toPx()))
        }
        LegendRow(stringResource(R.string.universe_legend_constellation)) {
            drawLine(c.textSecondary, Offset(0f, size.height * 0.75f), Offset(size.width * 0.5f, size.height * 0.3f), 1.2.dp.toPx(), StrokeCap.Round)
            drawLine(c.textSecondary, Offset(size.width * 0.5f, size.height * 0.3f), Offset(size.width, size.height * 0.6f), 1.2.dp.toPx(), StrokeCap.Round)
        }
        LegendRow(stringResource(R.string.world_monument)) {
            drawCircle(Brush.radialGradient(listOf(c.gold.copy(alpha = 0.6f), Color.Transparent)), size.minDimension / 2)
            drawCircle(c.gold, size.minDimension * 0.18f)
        }
        LegendRow(stringResource(R.string.universe_legend_thread)) {
            drawLine(c.gold, Offset(0f, size.height / 2), Offset(size.width, size.height / 2), 1.4.dp.toPx(), StrokeCap.Round, PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 3.dp.toPx())))
        }
        Text(stringResource(R.string.universe_legend_core), style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
    }
}

@Composable
private fun LegendRow(label: String, glyph: DrawScope.() -> Unit) {
    val c = Rt.colors
    Row(verticalAlignment = Alignment.CenterVertically) {
        Canvas(Modifier.size(22.dp), onDraw = glyph)
        Spacer(Modifier.width(10.dp))
        Text(label, style = MaterialTheme.typography.labelMedium, color = c.textPrimary)
    }
}
