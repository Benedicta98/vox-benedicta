package hu.voxbenedicta.repertoire.ui.barmap

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.LevelArray
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import hu.voxbenedicta.repertoire.domain.settings.MapLayout
import androidx.compose.ui.graphics.BlendMode
import hu.voxbenedicta.repertoire.ui.charts.metalTone
import hu.voxbenedicta.repertoire.ui.cosmos.LocalWorld
import hu.voxbenedicta.repertoire.ui.theme.Manrope
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.theme.RtColors
import hu.voxbenedicta.repertoire.ui.theme.onState
import hu.voxbenedicta.repertoire.ui.theme.stateColor
import hu.voxbenedicta.repertoire.ui.theme.transitionColor
import hu.voxbenedicta.repertoire.util.rememberHaptics
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

enum class SelectionTarget { BARS, TRANSITIONS }

/** Request to scroll a bar into view; [nonce] makes repeated requests distinct. */
data class RevealRequest(val bar: Int, val nonce: Long = System.nanoTime())

private const val ANIM_MS = 700L

/** Per-tile color-change animation bookkeeping (kept outside composition state for speed). */
private class TileAnimations(initial: LevelArray) {
    val size = initial.size
    val levels: IntArray = initial.toIntArray()
    val previous: IntArray = initial.toIntArray()
    val start = LongArray(size) { Long.MIN_VALUE / 2 }
    var activeUntil = 0L

    /** Returns true when something changed. */
    fun update(next: LevelArray, now: Long, animate: Boolean): Boolean {
        var changed = 0
        for (i in 0 until min(size, next.size)) if (next[i] != levels[i]) changed++
        if (changed == 0) return false
        val stagger = if (animate) min(28L, 700L / changed) else 0L
        var order = 0
        for (i in 0 until min(size, next.size)) {
            val n = next[i]
            if (n != levels[i]) {
                previous[i] = levels[i]
                levels[i] = n
                start[i] = if (animate) now + order * stagger else Long.MIN_VALUE / 2
                order++
            }
        }
        if (animate) activeUntil = max(activeUntil, now + order * stagger + ANIM_MS)
        return true
    }
}

/**
 * The interactive bar map: every bar is a numbered tile on a "level path", consecutive
 * bars are joined by bridges showing the transition state.
 *
 * Gestures: tap toggles a bar, long-press + drag selects a range (auto-scrolling at the
 * edges). In [SelectionTarget.TRANSITIONS] mode tapping a bridge selects its two bars.
 */
@Composable
fun BarMap(
    progress: PieceProgress,
    selection: Set<Int>,
    onSelectionChange: (Set<Int>) -> Unit,
    modifier: Modifier = Modifier,
    layout: MapLayout = MapLayout.ROWS,
    tileSize: Dp = 34.dp,
    showBridges: Boolean = true,
    showIcons: Boolean = true,
    target: SelectionTarget = SelectionTarget.BARS,
    selectedTransitions: Set<Int> = emptySet(),
    highlight: IntRange? = null,
    scrollState: ScrollState = rememberScrollState(),
    bottomInset: Dp = 0.dp,
    reveal: RevealRequest? = null,
    contentDescription: String = "",
    header: @Composable () -> Unit = {},
) {
    val c = Rt.colors
    val prefs = Rt.prefs
    val metal = metalTone(LocalWorld.current, c)
    val density = LocalDensity.current
    val haptics = rememberHaptics()
    val measurer = rememberTextMeasurer(cacheSize = 0)
    val currentSelection by rememberUpdatedState(selection)
    val currentOnChange by rememberUpdatedState(onSelectionChange)

    BoxWithConstraints(modifier) {
        val widthPx = constraints.maxWidth.toFloat()
        val tilePx = with(density) { tileSize.toPx() }
        val padPx = with(density) { 14.dp.toPx() }
        val bottomPx = with(density) { bottomInset.toPx() }
        val geometry = remember(progress.totalBars, widthPx, tilePx, layout) {
            BarMapGeometry(progress.totalBars, widthPx, tilePx, layout, padPx)
        }
        val anims = remember(progress.totalBars) { TileAnimations(progress.bars) }
        val bridgeAnims = remember(progress.totalBars) { TileAnimations(progress.transitions) }
        var frame by remember { mutableLongStateOf(0L) }
        var headerHeight by remember { mutableIntStateOf(0) }

        LaunchedEffect(progress.bars, progress.transitions) {
            val now = withFrameMillis { it }
            frame = now
            val a = anims.update(progress.bars, now, prefs.animations)
            val b = bridgeAnims.update(progress.transitions, now, prefs.animations)
            if ((a || b) && prefs.animations) {
                val until = max(anims.activeUntil, bridgeAnims.activeUntil)
                while (frame < until) frame = withFrameMillis { it }
            }
        }

        LaunchedEffect(reveal, geometry, headerHeight) {
            val r = reveal ?: return@LaunchedEffect
            if (r.bar !in 0 until geometry.totalBars) return@LaunchedEffect
            val rect = geometry.tileRect(r.bar)
            val viewport = scrollState.viewportSize.toFloat()
            if (viewport <= 0f) return@LaunchedEffect
            val top = headerHeight + rect.top
            val bottom = headerHeight + rect.bottom
            val visibleTop = scrollState.value.toFloat()
            val visibleBottom = visibleTop + viewport - bottomPx
            val targetScroll = when {
                top < visibleTop + padPx -> top - padPx * 3
                bottom > visibleBottom - padPx -> bottom - viewport + bottomPx + padPx * 3
                else -> return@LaunchedEffect
            }
            scrollState.animateScrollTo(targetScroll.toInt().coerceAtLeast(0))
        }

        val numberStyle = remember(geometry.tile, density) {
            TextStyle(fontFamily = Manrope, fontWeight = FontWeight.ExtraBold, fontSize = with(density) { (geometry.tile * 0.34f).toSp() })
        }
        val smallNumberStyle = remember(geometry.tile, density) {
            numberStyle.copy(fontSize = with(density) { (geometry.tile * 0.27f).toSp() })
        }
        val textCache = remember(numberStyle) { HashMap<Int, TextLayoutResult>() }

        Column(
            Modifier
                .fillMaxSize()
                .verticalScroll(scrollState),
        ) {
            Box(Modifier.onSizeChanged { headerHeight = it.height }) { header() }
            val heightDp = with(density) { (geometry.height + bottomPx).toDp() }
            Canvas(
                Modifier
                    .fillMaxWidth()
                    .height(heightDp)
                    .semantics { this.contentDescription = contentDescription }
                    .pointerInput(geometry, target, showBridges) {
                        coroutineScope {
                            awaitEachGesture {
                                val down = awaitFirstDown(requireUnconsumed = false)
                                var up: androidx.compose.ui.input.pointer.PointerInputChange? = null
                                val finished = withTimeoutOrNull(viewConfiguration.longPressTimeoutMillis) {
                                    up = waitForUpOrCancellation()
                                    true
                                }
                                if (finished == true) {
                                    val u = up ?: return@awaitEachGesture
                                    // Tap
                                    if (target == SelectionTarget.TRANSITIONS && showBridges) {
                                        val bridge = geometry.hitBridge(u.position, geometry.gapX * 2.2f)
                                        if (bridge != null) {
                                            val pair = setOf(bridge, bridge + 1)
                                            val sel = currentSelection
                                            currentOnChange(if (sel.containsAll(pair) && sel.size == 2) emptySet() else pair)
                                            haptics.tick()
                                            return@awaitEachGesture
                                        }
                                    }
                                    val bar = geometry.hit(u.position, slop = geometry.gapX / 2) ?: return@awaitEachGesture
                                    val sel = currentSelection
                                    currentOnChange(if (bar in sel) sel - bar else sel + bar)
                                    haptics.tick()
                                    return@awaitEachGesture
                                }
                                // Long press → range drag selection
                                val anchor = geometry.nearest(down.position) ?: return@awaitEachGesture
                                val base = currentSelection
                                var pos = down.position
                                var lastBar = anchor
                                fun applyRange(to: Int) {
                                    val range = if (to >= anchor) anchor..to else to..anchor
                                    currentOnChange(base + range.toSet())
                                }
                                haptics.heavy()
                                applyRange(anchor)
                                val auto = launch {
                                    while (isActive) {
                                        val viewport = scrollState.viewportSize.toFloat()
                                        val yInViewport = headerHeight + pos.y - scrollState.value
                                        val edge = geometry.tile * 1.6f
                                        val speed = when {
                                            yInViewport < edge -> -(edge - yInViewport) / edge * geometry.tile * 0.5f
                                            yInViewport > viewport - bottomPx - edge -> (yInViewport - (viewport - bottomPx - edge)) / edge * geometry.tile * 0.5f
                                            else -> 0f
                                        }
                                        if (speed != 0f) {
                                            val consumed = scrollState.scrollBy(speed)
                                            if (consumed != 0f) {
                                                pos = pos.copy(y = pos.y + consumed)
                                                val b = geometry.nearest(pos)
                                                if (b != null && b != lastBar) {
                                                    lastBar = b; applyRange(b)
                                                }
                                            }
                                        }
                                        delay(16)
                                    }
                                }
                                try {
                                    while (true) {
                                        val event = awaitPointerEvent()
                                        val change = event.changes.firstOrNull { it.id == down.id } ?: break
                                        if (!change.pressed) {
                                            change.consume(); break
                                        }
                                        pos = change.position
                                        val b = geometry.nearest(pos)
                                        if (b != null && b != lastBar) {
                                            lastBar = b
                                            applyRange(b)
                                            haptics.tick()
                                        }
                                        change.consume()
                                    }
                                } finally {
                                    auto.cancel()
                                }
                            }
                        }
                    },
            ) {
                val now = frame
                val viewTop = scrollState.value - headerHeight.toFloat()
                val viewBottom = viewTop + scrollState.viewportSize.toFloat().let { if (it <= 0f) size.height else it }
                val rows = geometry.visibleRows(viewTop - geometry.tile, viewBottom + geometry.tile)
                if (rows.isEmpty()) return@Canvas
                val first = rows.first * geometry.columns
                val last = min(geometry.totalBars - 1, (rows.last + 1) * geometry.columns - 1)

                // Faint gilded rules between the rows, like the staves of an illuminated page.
                if (geometry.rows > 1) {
                    val x0 = geometry.padding
                    val x1 = size.width - geometry.padding
                    val rule = Brush.horizontalGradient(listOf(Color.Transparent, metal.copy(alpha = 0.16f), metal.copy(alpha = 0.16f), Color.Transparent), x0, x1)
                    for (r in rows) {
                        if (r >= geometry.rows - 1) continue
                        val y = geometry.tileRect(r * geometry.columns).bottom + geometry.gapY / 2
                        drawLine(rule, Offset(x0, y), Offset(x1, y), strokeWidth = 1f)
                    }
                }

                if (showBridges && geometry.totalBars > 1) {
                    for (i in max(0, first - 1)..min(last, geometry.totalBars - 2)) {
                        drawBridge(i, geometry, bridgeAnims, now, c, target == SelectionTarget.TRANSITIONS && i in selectedTransitions)
                    }
                }
                for (i in first..last) {
                    drawTile(
                        index = i, geometry = geometry, anims = anims, now = now, c = c, metal = metal,
                        selected = i in selection && target == SelectionTarget.BARS ||
                            (target == SelectionTarget.TRANSITIONS && i in selection),
                        highlighted = highlight != null && i in highlight,
                        showIcons = showIcons,
                        particles = prefs.particles,
                        layout = textCache.getOrPut(i) {
                            measurer.measure((i + 1).toString(), if (i + 1 >= 1000) smallNumberStyle else numberStyle)
                        },
                    )
                }
            }
        }
    }
}

private fun easeOut(t: Float): Float = 1f - (1f - t) * (1f - t) * (1f - t)

private fun DrawScope.drawBridge(
    i: Int,
    g: BarMapGeometry,
    anims: TileAnimations,
    now: Long,
    c: RtColors,
    selected: Boolean,
) {
    val level = anims.levels[i]
    val state = TransitionState.fromLevel(level)
    val t = ((now - anims.start[i]).toFloat() / ANIM_MS).coerceIn(0f, 1f)
    val animating = now - anims.start[i] in 0 until ANIM_MS
    val color = if (animating) lerp(c.transitionColor(TransitionState.fromLevel(anims.previous[i])), c.transitionColor(state), easeOut(t)) else c.transitionColor(state)
    val thickness = g.tile * when (state) {
        TransitionState.NONE -> 0.12f
        TransitionState.PRACTICING -> 0.16f
        TransitionState.STABLE -> 0.2f
    } * (if (animating) 1f + 0.5f * sin(PI.toFloat() * t) else 1f)
    val luminous = state == TransitionState.STABLE || animating
    for (r in g.bridgeRects(i, thickness)) {
        if (selected) {
            val o = r.inflate(thickness * 0.7f)
            drawRoundRect(c.gold.copy(alpha = 0.55f), o.topLeft, o.size, CornerRadius(o.minDimension / 2))
        }
        if (luminous) {
            // A bridge of light: soft halo, the beam and a white-hot core.
            val halo = r.inflate(thickness * 0.85f)
            drawRoundRect(
                color.copy(alpha = 0.26f * c.glow + 0.04f), halo.topLeft, halo.size, CornerRadius(halo.minDimension / 2),
                blendMode = if (c.isDark) BlendMode.Plus else BlendMode.SrcOver,
            )
            drawRoundRect(color, r.topLeft, r.size, CornerRadius(thickness / 2))
            val core = if (r.width >= r.height) {
                Rect(r.left + thickness * 0.2f, r.center.y - r.height * 0.17f, r.right - thickness * 0.2f, r.center.y + r.height * 0.17f)
            } else {
                Rect(r.center.x - r.width * 0.17f, r.top + thickness * 0.2f, r.center.x + r.width * 0.17f, r.bottom - thickness * 0.2f)
            }
            drawRoundRect(lerp(color, Color.White, 0.75f).copy(alpha = if (c.isDark) 0.9f else 0.7f), core.topLeft, core.size, CornerRadius(core.minDimension / 2))
        } else {
            drawRoundRect(color, r.topLeft, r.size, CornerRadius(thickness / 2))
        }
    }
}

private fun DrawScope.drawTile(
    index: Int,
    geometry: BarMapGeometry,
    anims: TileAnimations,
    now: Long,
    c: RtColors,
    metal: Color,
    selected: Boolean,
    highlighted: Boolean,
    showIcons: Boolean,
    particles: Boolean,
    layout: TextLayoutResult,
) {
    val base = geometry.tileRect(index)
    val level = anims.levels[index]
    val state = BarState.fromLevel(level)
    val elapsed = now - anims.start[index]
    val pending = elapsed < 0
    val animating = elapsed in 0 until ANIM_MS
    val t = (elapsed.toFloat() / ANIM_MS).coerceIn(0f, 1f)
    val rising = level > anims.previous[index]
    val shownState = if (pending) BarState.fromLevel(anims.previous[index]) else state
    val fill = when {
        animating -> lerp(c.stateColor(anims.previous[index]), c.stateColor(state), easeOut((t * 1.6f).coerceAtMost(1f)))
        else -> c.stateColor(shownState)
    }
    var scale = if (selected) 1.06f else 1f
    if (animating && rising) scale *= 1f + 0.18f * sin(PI.toFloat() * t)
    val rect = base.scaled(scale)
    val radius = CornerRadius(rect.width * 0.26f)
    val tile = rect.width

    // Consolidated bars glow like set gems (two soft layers of light).
    if ((shownState.level >= BarState.STABLE.level) || (animating && rising)) {
        val glowAlpha = (if (animating) 0.55f * (1f - t) + 0.2f else 0.2f) * c.glow
        val mode = if (c.isDark) BlendMode.Plus else BlendMode.SrcOver
        val g2 = rect.inflate(tile * 0.26f)
        drawRoundRect(fill.copy(alpha = glowAlpha * 0.45f), g2.topLeft, g2.size, CornerRadius(g2.width * 0.4f), blendMode = mode)
        val g = rect.inflate(tile * 0.12f)
        drawRoundRect(fill.copy(alpha = glowAlpha), g.topLeft, g.size, CornerRadius(g.width * 0.32f), blendMode = mode)
    }
    if (selected) {
        val halo = rect.inflate(tile * 0.2f)
        drawRoundRect(c.gold.copy(alpha = 0.3f * c.glow + 0.08f), halo.topLeft, halo.size, CornerRadius(halo.width * 0.36f))
    }

    if (shownState == BarState.NOT_STARTED && !animating) {
        // An engraved, empty setting waiting for its gem.
        drawRoundRect(fill, rect.topLeft, rect.size, radius)
        drawRoundRect(
            Brush.verticalGradient(listOf(Color.Black.copy(alpha = if (c.isDark) 0.32f else 0.07f), Color.Transparent), startY = rect.top, endY = rect.top + rect.height * 0.5f),
            rect.topLeft, rect.size, radius,
        )
        drawRoundRect(c.stateNotStartedBorder, rect.topLeft, rect.size, radius, style = Stroke(1.2f))
        drawRoundRect(metal.copy(alpha = 0.18f), rect.topLeft + Offset(0.6f, 0.6f), Size(rect.width - 1.2f, rect.height - 1.2f), radius, style = Stroke(0.8f))
    } else {
        drawRoundRect(
            Brush.verticalGradient(
                listOf(lerp(fill, Color.White, 0.22f), fill, lerp(fill, Color.Black, 0.16f)),
                startY = rect.top, endY = rect.bottom,
            ),
            rect.topLeft, rect.size, radius,
        )
        // glassy top highlight
        drawRoundRect(
            Brush.verticalGradient(listOf(Color.White.copy(alpha = 0.28f), Color.Transparent), startY = rect.top, endY = rect.top + rect.height * 0.5f),
            Offset(rect.left + 1.5f, rect.top + 1.5f), Size(rect.width - 3f, rect.height * 0.5f), CornerRadius(radius.x * 0.9f),
        )
        // A cut facet catching the light from the upper left.
        val facet = Path().apply {
            moveTo(rect.left + tile * 0.12f, rect.top + tile * 0.5f)
            lineTo(rect.left + tile * 0.12f, rect.top + tile * 0.2f)
            lineTo(rect.left + tile * 0.2f, rect.top + tile * 0.12f)
            lineTo(rect.left + tile * 0.5f, rect.top + tile * 0.12f)
            close()
        }
        drawPath(facet, Color.White.copy(alpha = 0.14f))
        // The gilded setting.
        val rimAlpha = when {
            shownState.level >= BarState.LEARNED.level -> 0.75f
            else -> 0.35f
        }
        drawRoundRect(
            Brush.linearGradient(listOf(lerp(metal, Color.White, 0.35f).copy(alpha = rimAlpha), metal.copy(alpha = rimAlpha * 0.55f)), rect.topLeft, rect.bottomRight),
            rect.topLeft, rect.size, radius, style = Stroke(tile * 0.035f + 0.6f),
        )
        if (shownState == BarState.PERFORMANCE_READY) {
            // A tiny star of light on the lower left of stage-ready bars.
            val sc = Offset(rect.left + tile * 0.2f, rect.bottom - tile * 0.2f)
            val sr = tile * 0.09f
            val spark = Path().apply {
                moveTo(sc.x, sc.y - sr * 1.6f); quadraticTo(sc.x, sc.y, sc.x + sr * 1.6f, sc.y)
                quadraticTo(sc.x, sc.y, sc.x, sc.y + sr * 1.6f); quadraticTo(sc.x, sc.y, sc.x - sr * 1.6f, sc.y)
                quadraticTo(sc.x, sc.y, sc.x, sc.y - sr * 1.6f); close()
            }
            drawPath(spark, Color.White.copy(alpha = 0.85f))
        }
    }

    if (highlighted) {
        val h = rect.inflate(tile * 0.08f)
        drawRoundRect(
            c.teal, h.topLeft, h.size, CornerRadius(h.width * 0.3f),
            style = Stroke(width = tile * 0.06f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(tile * 0.14f, tile * 0.1f))),
        )
    }
    if (selected) {
        val s = rect.inflate(tile * 0.08f)
        drawRoundRect(c.gold.copy(alpha = 0.7f), s.topLeft, s.size, CornerRadius(s.width * 0.3f), style = Stroke(tile * 0.07f))
        drawRoundRect(if (c.isDark) Color.White else c.textPrimary, rect.topLeft, rect.size, radius, style = Stroke(tile * 0.055f))
    }

    // Number
    val textColor = c.onState(shownState)
    drawText(
        layout,
        color = textColor,
        topLeft = Offset(rect.center.x - layout.size.width / 2f, rect.center.y - layout.size.height / 2f + (if (showIcons && shownState != BarState.NOT_STARTED) tile * 0.04f else 0f)),
    )

    if (showIcons && shownState != BarState.NOT_STARTED) {
        val s = tile * 0.2f
        val center = Offset(rect.right - s * 0.95f, rect.top + s * 0.95f)
        drawGlyph(shownState, center, s, textColor.copy(alpha = 0.9f))
    }

    // Burst ring + sparks when a bar rises to a new state
    if (animating && rising) {
        val ringR = tile * (0.55f + 0.6f * easeOut(t))
        drawCircle(fill.copy(alpha = (1f - t) * 0.75f), radius = ringR, center = rect.center, style = Stroke(tile * 0.06f * (1f - t) + 1f))
        if (particles) {
            val n = 7
            for (k in 0 until n) {
                val a = (2 * PI * k / n + index * 0.7).toFloat()
                val d = tile * (0.45f + 0.75f * easeOut(t))
                val p = Offset(rect.center.x + cos(a) * d, rect.center.y + sin(a) * d)
                drawCircle(lerp(fill, Color.White, 0.4f).copy(alpha = (1f - t)), radius = tile * 0.05f * (1f - t * 0.6f), center = p)
            }
        }
    }
}

private fun Rect.scaled(f: Float): Rect {
    if (f == 1f) return this
    val w = width * f
    val h = height * f
    return Rect(center.x - w / 2, center.y - h / 2, center.x + w / 2, center.y + h / 2)
}

/** Tiny state glyphs so states are distinguishable without color. */
fun DrawScope.drawGlyph(state: BarState, center: Offset, size: Float, color: Color) {
    val r = size / 2
    when (state) {
        BarState.NOT_STARTED -> drawCircle(color, r * 0.8f, center, style = Stroke(r * 0.3f))
        BarState.LEARNING -> {
            drawCircle(color, r * 0.8f, center, style = Stroke(r * 0.28f))
            drawArc(color, -90f, 180f, true, Offset(center.x - r * 0.8f, center.y - r * 0.8f), Size(r * 1.6f, r * 1.6f))
        }
        BarState.LEARNED -> {
            val p = Path().apply {
                moveTo(center.x - r * 0.85f, center.y + r * 0.05f)
                lineTo(center.x - r * 0.2f, center.y + r * 0.65f)
                lineTo(center.x + r * 0.9f, center.y - r * 0.6f)
            }
            drawPath(p, color, style = Stroke(r * 0.42f, cap = StrokeCap.Round, join = StrokeJoin.Round))
        }
        BarState.STABLE -> {
            val p = Path().apply {
                moveTo(center.x, center.y - r)
                lineTo(center.x + r * 0.9f, center.y - r * 0.55f)
                lineTo(center.x + r * 0.75f, center.y + r * 0.35f)
                lineTo(center.x, center.y + r)
                lineTo(center.x - r * 0.75f, center.y + r * 0.35f)
                lineTo(center.x - r * 0.9f, center.y - r * 0.55f)
                close()
            }
            drawPath(p, color)
        }
        BarState.PERFORMANCE_READY -> drawPath(starPath(center, r * 1.1f, r * 0.48f), color)
    }
}

fun starPath(center: Offset, outer: Float, inner: Float, points: Int = 5): Path = Path().apply {
    for (k in 0 until points * 2) {
        val rad = if (k % 2 == 0) outer else inner
        val a = (PI / points * k - PI / 2).toFloat()
        val x = center.x + cos(a) * rad
        val y = center.y + sin(a) * rad
        if (k == 0) moveTo(x, y) else lineTo(x, y)
    }
    close()
}
