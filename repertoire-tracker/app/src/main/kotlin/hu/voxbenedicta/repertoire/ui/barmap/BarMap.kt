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
import hu.voxbenedicta.repertoire.ui.cosmos.Staging
import hu.voxbenedicta.repertoire.util.SoundFx
import hu.voxbenedicta.repertoire.ui.celebration.XpFlights
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.layout.onGloballyPositioned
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
import kotlin.math.pow
import kotlin.math.floor
import kotlin.math.exp
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.geometry.RoundRect
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

enum class SelectionTarget { BARS, TRANSITIONS }

/** Request to scroll a bar into view; [nonce] makes repeated requests distinct. */
data class RevealRequest(val bar: Int, val nonce: Long = System.nanoTime())

private const val ANIM_MS = BarEvents.BASE_MS

/** Colour change of a tile (the first part of every animation). */
private const val COLOR_MS = 440f

/** Per-tile animation bookkeeping (kept outside composition state for speed). */
private class TileAnimations(initial: LevelArray) {
    val size = initial.size
    val levels: IntArray = initial.toIntArray()
    val previous: IntArray = initial.toIntArray()
    val start = LongArray(size) { Long.MIN_VALUE / 2 }
    /** How long each tile's current animation lasts: each kind of event has its own length. */
    val dur = LongArray(size) { ANIM_MS }
    var activeUntil = 0L

    /** Returns true when something changed. */
    fun update(next: LevelArray, now: Long, animate: Boolean, duration: (Int, Int) -> Long): Boolean {
        var changed = 0
        for (i in 0 until min(size, next.size)) if (next[i] != levels[i]) changed++
        if (changed == 0) return false
        val stagger = if (animate) min(28L, 700L / changed) else 0L
        var order = 0
        for (i in 0 until min(size, next.size)) {
            val n = next[i]
            if (n != levels[i]) {
                previous[i] = levels[i]
                dur[i] = duration(levels[i], n)
                levels[i] = n
                start[i] = if (animate) now + order * stagger else Long.MIN_VALUE / 2
                if (animate) activeUntil = max(activeUntil, start[i] + dur[i])
                order++
            }
        }
        return true
    }

    fun animating(i: Int, now: Long): Boolean = now - start[i] in 0 until dur[i]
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
    /** Play the haptic and sound of each micro-event (off where the screen gives its own). */
    feedback: Boolean = true,
    header: @Composable () -> Unit = {},
) {
    val c = Rt.colors
    val prefs = Rt.prefs
    val fx = Rt.fx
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

        // Where the canvas sits on screen (for light flying to the "+XP" ribbon); not state.
        val origin = remember { floatArrayOf(0f, 0f) }
        LaunchedEffect(progress.bars, progress.transitions) {
            val now = withFrameMillis { it }
            frame = now
            val events = BarEvents.classify(anims.levels, progress.bars, bridgeAnims.levels, progress.transitions)
            val a = anims.update(progress.bars, now, prefs.animations, BarEvents::barDuration)
            val b = bridgeAnims.update(progress.transitions, now, prefs.animations, BarEvents::bridgeDuration)
            if (feedback && (a || b)) {
                // One voice for the whole change: the most significant event speaks.
                when (events.top) {
                    BarEvent.PERFORMANCE_READY -> { haptics.performanceReady(); SoundFx.play(SoundFx.Kind.PERFORMANCE_READY) }
                    BarEvent.STABLE -> { haptics.barStable(); SoundFx.play(SoundFx.Kind.BAR_STABLE) }
                    BarEvent.BRIDGE -> { haptics.bridge(); SoundFx.play(SoundFx.Kind.BRIDGE) }
                    BarEvent.LEARNED -> { haptics.barLearned(); SoundFx.play(SoundFx.Kind.BAR_LEARNED) }
                    BarEvent.LEARNING, null -> haptics.tick()
                }
                if (fx.bursts && prefs.animations) {
                    // Light from the learned bars that are on screen flies into the "+XP" ribbon.
                    val top = scrollState.value - headerHeight.toFloat()
                    val bottom = top + scrollState.viewportSize - bottomPx
                    val points = events.gainBars(48).asSequence()
                        .map { geometry.tileRect(it).center }
                        .filter { it.y in top..bottom }
                        .take(XpFlights.MAX_MOTES)
                        .map { Offset(origin[0] + it.x, origin[1] - scrollState.value + it.y) }
                        .toList()
                    val tone = when (events.top) {
                        BarEvent.PERFORMANCE_READY -> c.statePerformance
                        BarEvent.STABLE -> c.stateStable
                        else -> c.stateLearned
                    }
                    XpFlights.fromBars(points, tone)
                }
            }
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
                    .onGloballyPositioned {
                        val p = it.positionInRoot()
                        origin[0] = p.x; origin[1] = p.y + scrollState.value
                    }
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

                val lights = fx.lights
                val bursts = fx.bursts && prefs.particles
                val grand = fx.staging >= Staging.CINEMATIC
                fun isSelected(i: Int) = i in selection && target == SelectionTarget.BARS ||
                    (target == SelectionTarget.TRANSITIONS && i in selection)
                val live = anims.activeUntil > now

                if (showBridges && geometry.totalBars > 1) {
                    for (i in max(0, first - 1)..min(last, geometry.totalBars - 2)) {
                        drawBridge(i, geometry, bridgeAnims, now, c, target == SelectionTarget.TRANSITIONS && i in selectedTransitions, lights, bursts)
                    }
                }
                // Light behind the tiles that are celebrating (halos, rays, pillars).
                if (live && lights) {
                    for (i in first..last) if (anims.animating(i, now)) drawEventBack(i, geometry, anims, now, c, isSelected(i))
                }
                for (i in first..last) {
                    drawTile(
                        index = i, geometry = geometry, anims = anims, now = now, c = c, metal = metal,
                        selected = isSelected(i),
                        highlighted = highlight != null && i in highlight,
                        showIcons = showIcons,
                        layout = textCache.getOrPut(i) {
                            measurer.measure((i + 1).toString(), if (i + 1 >= 1000) smallNumberStyle else numberStyle)
                        },
                    )
                }
                // Waves, rings and dust in front, so they pass over the neighbouring tiles.
                if (live) {
                    for (i in first..last) if (anims.animating(i, now)) drawEventFront(i, geometry, anims, now, c, isSelected(i), lights, bursts, grand)
                }
            }
        }
    }
}

private fun easeOut(t: Float): Float = 1f - (1f - t) * (1f - t) * (1f - t)

/** A damped spring: a quick overshoot that settles (peak ≈ [amp] at about a sixth of the time). */
private fun spring(t: Float, amp: Float): Float = amp * 2.4f * exp(-5f * t) * sin(9f * t)

/** Where [t] is between [a] and [b], clamped to 0..1. */
private fun span(t: Float, a: Float, b: Float): Float = ((t - a) / (b - a)).coerceIn(0f, 1f)

/** 0 → 1 → 0 between [a] and [b]. */
private fun bell(t: Float, a: Float, b: Float): Float = if (t <= a || t >= b) 0f else sin(PI.toFloat() * (t - a) / (b - a))

/** A stable pseudo-random number 0..1 for particle [k] of tile [i] (no allocation, same every frame). */
private fun noise(i: Int, k: Int, salt: Int): Float {
    val v = sin(i * 12.9898f + k * 78.233f + salt * 37.719f) * 43758.547f
    return v - floor(v)
}

/** The event a tile is playing at [now] and how far it is (0..1), or null. */
private fun eventOf(i: Int, anims: TileAnimations, now: Long): BarEvent? =
    if (anims.animating(i, now)) BarEvents.forBar(anims.previous[i], anims.levels[i]) else null

private fun progressOf(i: Int, anims: TileAnimations, now: Long): Float =
    ((now - anims.start[i]).toFloat() / anims.dur[i]).coerceIn(0f, 1f)

/** The tile's scale: each event moves differently (a pop, a press-and-set, a lift). */
private fun tileScale(event: BarEvent?, t: Float, selected: Boolean): Float {
    val base = if (selected) 1.06f else 1f
    return base * when (event) {
        BarEvent.LEARNING -> 1f + 0.1f * sin(PI.toFloat() * t)
        BarEvent.LEARNED -> 1f + spring(t, 0.16f)
        BarEvent.STABLE -> if (t < 0.4f) {
            1f - 0.08f * easeOut(t / 0.4f)
        } else {
            val u = (t - 0.4f) / 0.6f
            1f - 0.08f * (1f - (u * 5f).coerceAtMost(1f)) + spring(u, 0.12f)
        }
        BarEvent.PERFORMANCE_READY -> 1f + spring(t * 0.75f, 0.22f)
        BarEvent.BRIDGE, null -> 1f
    }
}

private fun DrawScope.drawBridge(
    i: Int,
    g: BarMapGeometry,
    anims: TileAnimations,
    now: Long,
    c: RtColors,
    selected: Boolean,
    lights: Boolean,
    bursts: Boolean,
) {
    val level = anims.levels[i]
    val state = TransitionState.fromLevel(level)
    val animating = anims.animating(i, now)
    val t = progressOf(i, anims, now)
    val prevState = TransitionState.fromLevel(anims.previous[i])
    if (animating && lights && BarEvents.forBridge(anims.previous[i], level) == BarEvent.BRIDGE) {
        drawBuildingBridge(i, g, t, c, prevState, selected, bursts)
        return
    }
    val colorT = easeOut((now - anims.start[i]) / COLOR_MS)
    val color = if (animating) lerp(c.transitionColor(prevState), c.transitionColor(state), colorT.coerceIn(0f, 1f)) else c.transitionColor(state)
    val thickness = bridgeThickness(g, state) * (if (animating) 1f + 0.5f * sin(PI.toFloat() * t) else 1f)
    val luminous = state == TransitionState.STABLE || animating
    for (r in g.bridgeRects(i, thickness)) {
        if (selected) drawBridgeSelection(r, thickness, c)
        if (luminous) drawLightBeam(r, thickness, color, c, 0f) else drawRoundRect(color, r.topLeft, r.size, CornerRadius(thickness / 2))
    }
}

private fun bridgeThickness(g: BarMapGeometry, state: TransitionState): Float = g.tile * when (state) {
    TransitionState.NONE -> 0.12f
    TransitionState.PRACTICING -> 0.16f
    TransitionState.STABLE -> 0.2f
}

private fun DrawScope.drawBridgeSelection(r: Rect, thickness: Float, c: RtColors) {
    val o = r.inflate(thickness * 0.7f)
    drawRoundRect(c.gold.copy(alpha = 0.55f), o.topLeft, o.size, CornerRadius(o.minDimension / 2))
}

/** A bridge of light: soft halo, the beam and a white-hot core ([flash] 0..1 brightens the halo). */
private fun DrawScope.drawLightBeam(r: Rect, thickness: Float, color: Color, c: RtColors, flash: Float) {
    val halo = r.inflate(thickness * (0.85f + 0.6f * flash))
    drawRoundRect(
        color.copy(alpha = (0.26f * c.glow + 0.04f + 0.35f * flash).coerceAtMost(1f)), halo.topLeft, halo.size, CornerRadius(halo.minDimension / 2),
        blendMode = if (c.isDark) BlendMode.Plus else BlendMode.SrcOver,
    )
    drawRoundRect(color, r.topLeft, r.size, CornerRadius(thickness / 2))
    val core = if (r.width >= r.height) {
        Rect(r.left + thickness * 0.2f, r.center.y - r.height * 0.17f, r.right - thickness * 0.2f, r.center.y + r.height * 0.17f)
    } else {
        Rect(r.center.x - r.width * 0.17f, r.top + thickness * 0.2f, r.center.x + r.width * 0.17f, r.bottom - thickness * 0.2f)
    }
    if (core.width > 0f && core.height > 0f) {
        drawRoundRect(lerp(color, Color.White, 0.75f).copy(alpha = if (c.isDark) 0.9f else 0.7f), core.topLeft, core.size, CornerRadius(core.minDimension / 2))
    }
}

/**
 * A transition becoming stable: light runs from the first bar to the second and builds the
 * bridge as it goes, its bright head leading; when it lands the whole bridge flashes once.
 */
private fun DrawScope.drawBuildingBridge(i: Int, g: BarMapGeometry, t: Float, c: RtColors, prev: TransitionState, selected: Boolean, bursts: Boolean) {
    val beamColor = c.transitionColor(TransitionState.STABLE)
    val thin = bridgeThickness(g, prev)
    val thick = bridgeThickness(g, TransitionState.STABLE)
    // Which way the light travels: towards the next bar.
    val a = g.tileRect(i)
    val b = g.tileRect(i + 1)
    val vertical = !g.sameRow(i) && g.layout == MapLayout.SNAKE
    val forward = if (g.sameRow(i)) b.left >= a.left else true
    for (r in g.bridgeRects(i, thin)) {
        if (selected) drawBridgeSelection(r, thin, c)
        drawRoundRect(c.transitionColor(prev), r.topLeft, r.size, CornerRadius(thin / 2))
    }
    val rects = g.bridgeRects(i, thick)
    val total = rects.sumOf { (if (vertical) it.height else it.width).toDouble() }.toFloat()
    val build = easeOut(span(t, 0f, 0.55f))
    val flash = bell(t, 0.5f, 1f)
    var remaining = build * total
    var head: Offset? = null
    for (r in rects) {
        if (remaining <= 0f) break
        val len = if (vertical) r.height else r.width
        val part = min(len, remaining)
        remaining -= part
        val sub = when {
            vertical -> Rect(r.left, r.top, r.right, r.top + part)
            forward -> Rect(r.left, r.top, r.left + part, r.bottom)
            else -> Rect(r.right - part, r.top, r.right, r.bottom)
        }
        drawLightBeam(sub, thick, beamColor, c, flash)
        head = when {
            vertical -> Offset(sub.center.x, sub.bottom)
            forward -> Offset(sub.right, sub.center.y)
            else -> Offset(sub.left, sub.center.y)
        }
    }
    val h = head
    if (h != null && build < 1f) {
        drawCircle(c.gold.copy(alpha = 0.45f), radius = thick * 2.2f, center = h, blendMode = if (c.isDark) BlendMode.Plus else BlendMode.SrcOver)
        drawCircle(Color.White, radius = thick * 0.8f, center = h)
    }
    if (bursts && t > 0.5f) {
        // A few sparks leave both ends as the bridge closes.
        val u = span(t, 0.5f, 1f)
        val ends = listOf(rects.first().let { if (vertical) Offset(it.center.x, it.top) else if (forward) Offset(it.left, it.center.y) else Offset(it.right, it.center.y) }, h ?: rects.last().center)
        for ((e, p) in ends.withIndex()) {
            for (k in 0 until 3) {
                val ang = (PI / 2 * (if (k % 2 == 0) -1 else 1) + (noise(i, k + e * 3, 5) - 0.5f) * 1.6f).toFloat()
                val d = g.tile * (0.15f + 0.5f * easeOut(u))
                drawCircle(lerp(beamColor, Color.White, 0.5f).copy(alpha = 1f - u), radius = g.tile * 0.035f, center = Offset(p.x + cos(ang) * d, p.y + sin(ang) * d))
            }
        }
    }
}

/** Light behind a celebrating tile: a converging halo (stable), rays and a pillar (stage-ready). */
private fun DrawScope.drawEventBack(i: Int, g: BarMapGeometry, anims: TileAnimations, now: Long, c: RtColors, selected: Boolean) {
    val event = eventOf(i, anims, now) ?: return
    val t = progressOf(i, anims, now)
    val rect = g.tileRect(i).scaled(tileScale(event, t, selected))
    val tile = rect.width
    val center = rect.center
    val mode = if (c.isDark) BlendMode.Plus else BlendMode.SrcOver
    when (event) {
        BarEvent.STABLE -> {
            val s = span(t, 0f, 0.45f)
            val a = if (t < 0.45f) 0.15f + 0.35f * s else 0.5f * (1f - span(t, 0.45f, 0.9f))
            if (a > 0f) {
                val r = tile * (1.5f - 0.75f * easeOut(s))
                drawCircle(Brush.radialGradient(listOf(c.stateStable.copy(alpha = a * c.glow + 0.05f), Color.Transparent), center, r), radius = r, center = center, blendMode = mode)
            }
        }
        BarEvent.PERFORMANCE_READY -> {
            val env = sin(PI.toFloat() * t.pow(0.6f))
            if (env <= 0f) return
            val tone = lerp(c.statePerformance, c.gold, 0.5f)
            // Pillar of light standing on the tile.
            val pw = tile * 0.62f
            val top = center.y - tile * 2.6f
            val bottom = center.y + tile * 1.1f
            drawRect(
                Brush.verticalGradient(listOf(Color.Transparent, tone.copy(alpha = 0.42f * env), tone.copy(alpha = 0.3f * env), Color.Transparent), top, bottom),
                Offset(center.x - pw / 2, top), Size(pw, bottom - top), blendMode = mode,
            )
            drawRect(
                Brush.verticalGradient(listOf(Color.Transparent, Color.White.copy(alpha = 0.45f * env), Color.Transparent), top + tile * 0.6f, bottom - tile * 0.2f),
                Offset(center.x - tile * 0.05f, top + tile * 0.6f), Size(tile * 0.1f, bottom - top - tile * 0.8f), blendMode = mode,
            )
            // Slowly turning rays, long and short.
            val rays = Path()
            val n = 10
            val turn = t * 0.7f
            for (k in 0 until n) {
                val ang = (2 * PI * k / n).toFloat() + turn
                val len = tile * (0.8f + 0.95f * env) * (if (k % 2 == 0) 1f else 0.62f)
                val w = 0.075f
                rays.moveTo(center.x, center.y)
                rays.lineTo(center.x + cos(ang - w) * len, center.y + sin(ang - w) * len)
                rays.lineTo(center.x + cos(ang + w) * len, center.y + sin(ang + w) * len)
                rays.close()
            }
            val reach = tile * 1.8f
            drawPath(rays, Brush.radialGradient(listOf(tone.copy(alpha = 0.55f * env), tone.copy(alpha = 0.18f * env), Color.Transparent), center, reach), blendMode = mode)
            drawCircle(Brush.radialGradient(listOf(Color.White.copy(alpha = 0.35f * env), Color.Transparent), center, tile * 0.9f), radius = tile * 0.9f, center = center, blendMode = mode)
        }
        else -> Unit
    }
}

/** What plays over a celebrating tile: the wave of light, rings, converging shards, dust and sparks. */
private fun DrawScope.drawEventFront(
    i: Int,
    g: BarMapGeometry,
    anims: TileAnimations,
    now: Long,
    c: RtColors,
    selected: Boolean,
    lights: Boolean,
    bursts: Boolean,
    grand: Boolean,
) {
    val event = eventOf(i, anims, now) ?: return
    val t = progressOf(i, anims, now)
    val rect = g.tileRect(i).scaled(tileScale(event, t, selected))
    val tile = rect.width
    val center = rect.center
    val fill = c.stateColor(anims.levels[i])
    when (event) {
        BarEvent.LEARNING -> {
            drawCircle(fill.copy(alpha = (1f - t) * 0.5f), radius = tile * (0.55f + 0.4f * easeOut(t)), center = center, style = Stroke(tile * 0.04f + 0.8f))
        }
        BarEvent.LEARNED -> {
            if (lights) {
                val s = span(t, 0.05f, 0.5f)
                if (s > 0f && s < 1f) sweep(rect, s, diagonal = true, Color.White.copy(alpha = 0.78f), tile * 0.3f)
                val rim = bell(t, 0.08f, 0.7f)
                if (rim > 0f) drawRoundRect(c.gold.copy(alpha = 0.9f * rim), rect.topLeft, rect.size, CornerRadius(tile * 0.26f), style = Stroke(tile * 0.06f))
            }
            val ringR = tile * (0.6f + 0.7f * easeOut(t))
            drawCircle(lerp(fill, c.gold, 0.45f).copy(alpha = (1f - t) * 0.7f), radius = ringR, center = center, style = Stroke(tile * 0.05f * (1f - t) + 1f))
            if (bursts) goldDust(i, rect, t, c, count = 9, reach = 1f)
        }
        BarEvent.STABLE -> {
            val s = span(t, 0f, 0.42f)
            val tone = lerp(c.stateStable, Color.White, 0.3f)
            if (s < 1f) {
                // Light converges on the bar…
                drawCircle(tone.copy(alpha = 0.25f + 0.6f * s), radius = tile * (1.35f - 0.7f * easeOut(s)), center = center, style = Stroke(tile * 0.04f + 0.6f))
                if (bursts) {
                    for (k in 0 until 6) {
                        val ang = (PI / 3 * k + PI / 6 + i * 0.23).toFloat()
                        val d = tile * (1.3f - 0.75f * easeOut(s))
                        val len = tile * 0.2f * (1f - s * 0.5f)
                        val from = Offset(center.x + cos(ang) * d, center.y + sin(ang) * d)
                        val to = Offset(center.x + cos(ang) * (d - len), center.y + sin(ang) * (d - len))
                        drawLine(tone.copy(alpha = 0.3f + 0.7f * s), from, to, strokeWidth = tile * 0.045f, cap = StrokeCap.Round)
                    }
                }
            }
            // …and the bar sets like a cut crystal.
            val set = span(t, 0.4f, 0.85f)
            if (set > 0f && set < 1f) {
                drawRoundRect(Color.White.copy(alpha = 0.9f * (1f - set)), rect.topLeft, rect.size, CornerRadius(tile * 0.26f), style = Stroke(tile * 0.07f))
                if (lights) {
                    drawPath(hexagon(center, tile * (0.64f + 0.4f * easeOut(set))), tone.copy(alpha = 0.75f * (1f - set)), style = Stroke(tile * 0.03f + 0.5f, join = StrokeJoin.Round))
                    sweep(rect, set, diagonal = false, Color.White.copy(alpha = 0.6f), tile * 0.22f)
                }
            }
        }
        BarEvent.PERFORMANCE_READY -> {
            val gold = c.gold
            val perf = c.statePerformance
            val r1 = span(t, 0.08f, 0.7f)
            if (r1 > 0f && r1 < 1f) drawCircle(gold.copy(alpha = (1f - r1) * 0.85f), radius = tile * (0.6f + 0.95f * easeOut(r1)), center = center, style = Stroke(tile * 0.06f * (1f - r1) + 1f))
            val r2 = span(t, 0.22f, 0.92f)
            if (r2 > 0f && r2 < 1f) drawCircle(perf.copy(alpha = (1f - r2) * 0.7f), radius = tile * (0.6f + 1.2f * easeOut(r2)), center = center, style = Stroke(tile * 0.045f * (1f - r2) + 0.8f))
            val rim = bell(t, 0.1f, 0.6f)
            if (rim > 0f) drawRoundRect(gold.copy(alpha = rim), rect.topLeft, rect.size, CornerRadius(tile * 0.26f), style = Stroke(tile * 0.07f))
            if (lights) {
                val s = span(t, 0.12f, 0.55f)
                if (s > 0f && s < 1f) sweep(rect, s, diagonal = true, lerp(gold, Color.White, 0.6f).copy(alpha = 0.85f), tile * 0.34f)
            }
            if (bursts) {
                val u = span(t, 0.12f, 0.9f)
                if (u > 0f && u < 1f) {
                    for (k in 0 until 12) {
                        val ang = (PI / 6 * k + i * 0.7).toFloat()
                        val d = tile * (0.5f + (if (k % 2 == 0) 1.15f else 0.8f) * easeOut(u))
                        val p = Offset(center.x + cos(ang) * d, center.y + sin(ang) * d + tile * 0.35f * u * u)
                        glint(p, tile * 0.08f * (1f - u * 0.7f), (if (k % 2 == 0) gold else lerp(perf, Color.White, 0.4f)).copy(alpha = 1f - u))
                    }
                }
                if (grand) goldDust(i, rect, span(t, 0.3f, 1f), c, count = 7, reach = 1.5f)
            }
        }
        BarEvent.BRIDGE -> Unit
    }
}

/** A soft band of light sweeping across the tile (diagonally, or top to bottom), clipped to it. */
private fun DrawScope.sweep(rect: Rect, s: Float, diagonal: Boolean, color: Color, width: Float) {
    val clip = Path().apply { addRoundRect(RoundRect(rect, CornerRadius(rect.width * 0.26f))) }
    val dir = if (diagonal) Offset(0.7071f, -0.7071f) else Offset(0f, 1f)
    val from = if (diagonal) rect.bottomLeft - dir * (width * 1.2f) else Offset(rect.center.x, rect.top - width * 1.2f)
    val to = if (diagonal) rect.topRight + dir * (width * 1.2f) else Offset(rect.center.x, rect.bottom + width * 1.2f)
    val p = from + (to - from) * s
    clipPath(clip) {
        drawRect(Brush.linearGradient(listOf(Color.Transparent, color, Color.Transparent), p - dir * width, p + dir * width), rect.topLeft, rect.size)
    }
}

/** Gold dust rising from a tile and drifting as it fades. */
private fun DrawScope.goldDust(i: Int, rect: Rect, t: Float, c: RtColors, count: Int, reach: Float) {
    if (t <= 0f || t >= 1f) return
    val tile = rect.width
    for (k in 0 until count) {
        val delay = noise(i, k, 3) * 0.25f
        val u = span(t, delay, delay + 0.72f)
        if (u <= 0f || u >= 1f) continue
        val x0 = rect.left + tile * (0.15f + 0.7f * noise(i, k, 1))
        val y0 = rect.top + tile * (0.25f + 0.5f * noise(i, k, 2))
        val rise = tile * (0.7f + 0.8f * noise(i, k, 4)) * reach * easeOut(u)
        val drift = sin(u * PI.toFloat() * 1.5f + noise(i, k, 5) * 6f) * tile * 0.12f
        val p = Offset(x0 + drift, y0 - rise)
        val a = (1f - u).pow(1.3f) * (u * 6f).coerceAtMost(1f)
        val col = lerp(c.gold, Color.White, noise(i, k, 6) * 0.5f).copy(alpha = a)
        val size = tile * (0.035f + 0.03f * noise(i, k, 7)) * (1f - 0.5f * u)
        if (k % 3 == 0) glint(p, size * 2.2f, col) else drawCircle(col, radius = size, center = p)
    }
}

/** A four-pointed glint of light. */
private fun DrawScope.glint(p: Offset, r: Float, color: Color) {
    if (r <= 0f) return
    val path = Path().apply {
        moveTo(p.x, p.y - r); quadraticTo(p.x, p.y, p.x + r, p.y)
        quadraticTo(p.x, p.y, p.x, p.y + r); quadraticTo(p.x, p.y, p.x - r, p.y)
        quadraticTo(p.x, p.y, p.x, p.y - r); close()
    }
    drawPath(path, color)
}

private fun hexagon(center: Offset, r: Float): Path = Path().apply {
    for (k in 0 until 6) {
        val a = (PI / 3 * k - PI / 2).toFloat()
        val x = center.x + cos(a) * r
        val y = center.y + sin(a) * r
        if (k == 0) moveTo(x, y) else lineTo(x, y)
    }
    close()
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
    layout: TextLayoutResult,
) {
    val base = geometry.tileRect(index)
    val level = anims.levels[index]
    val state = BarState.fromLevel(level)
    val elapsed = now - anims.start[index]
    val pending = elapsed < 0
    val animating = anims.animating(index, now)
    val t = progressOf(index, anims, now)
    val colorT = (elapsed / COLOR_MS).coerceIn(0f, 1f)
    val rising = level > anims.previous[index]
    val event = eventOf(index, anims, now)
    val shownState = if (pending) BarState.fromLevel(anims.previous[index]) else state
    val fill = when {
        animating -> lerp(c.stateColor(anims.previous[index]), c.stateColor(state), easeOut(colorT))
        else -> c.stateColor(shownState)
    }
    val rect = base.scaled(tileScale(event, t, selected))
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
            // A tiny star of light on the lower left of stage-ready bars (it grows in as the bar is crowned).
            val grow = if (event == BarEvent.PERFORMANCE_READY) easeOut(span(t, 0.45f, 0.85f)) else 1f
            if (grow > 0f) glint(Offset(rect.left + tile * 0.2f, rect.bottom - tile * 0.2f), tile * 0.144f * grow, Color.White.copy(alpha = 0.85f))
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
