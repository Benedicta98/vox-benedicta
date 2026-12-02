package hu.voxbenedicta.repertoire.ui.components

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.cosmos.LocalFx
import hu.voxbenedicta.repertoire.ui.cosmos.OrnateDivider
import hu.voxbenedicta.repertoire.ui.cosmos.RelicShape
import hu.voxbenedicta.repertoire.ui.cosmos.emblemGlyph
import hu.voxbenedicta.repertoire.ui.cosmos.engravedBrush
import hu.voxbenedicta.repertoire.ui.cosmos.metalColor
import hu.voxbenedicta.repertoire.ui.cosmos.ornateFrame
import hu.voxbenedicta.repertoire.ui.theme.EngravedEyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.MonumentalStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.theme.RtColors
import kotlin.math.PI
import kotlin.math.sin

/*
 * Astral Resonance — the 3.0 building blocks.
 *
 *  RelicPanel        deep-glass panel with jewel-cut corners and a gilded, ornamented frame
 *  MonumentalHeader  hero title (engraved metal), eyebrow, flourish and subtitle
 *  MetalText         any text in the world's engraved metal
 *  EyebrowLine       engraved small-caps label with the world's emblem
 *  TitleFlourish     the short gilded rule under titles
 *  OrnateTabRow      segmented selector with a gliding gilded plate
 *  DifficultyGems    1–5 cut gems (hollow when the value is an estimate)
 *  MedallionIcon     an icon set in a gem medallion
 *  Modifier.shimmerSweep / Modifier.glowPulse — clock-driven light, static on CALM
 *
 * Every moving effect reads the shared cosmic clock inside a draw lambda, so motion never
 * recomposes anything, and it stops entirely when Rt.fx says so.
 */

/** The glass of panels: the cosmos shows through faintly, text stays crisp. */
internal fun panelGlass(c: RtColors): Brush = if (c.isDark) {
    Brush.verticalGradient(
        0f to c.surfaceRaised.copy(alpha = 0.86f),
        0.55f to c.surface.copy(alpha = 0.9f),
        1f to lerp(c.surface, c.backgroundDeep, 0.5f).copy(alpha = 0.93f),
    )
} else {
    Brush.verticalGradient(listOf(c.surface.copy(alpha = 0.95f), c.surfaceRaised.copy(alpha = 0.93f)))
}

/**
 * A deep-glass relic panel: jewel-cut corners, a gilded double frame, optional world
 * corner ornaments and an accent light. [emphasis] scales the frame (0.4 quiet … 1.2 hero).
 */
@Composable
fun RelicPanel(
    modifier: Modifier = Modifier,
    accent: Color? = null,
    emphasis: Float = 1f,
    ornaments: Boolean = true,
    corner: Dp = 16.dp,
    onClick: (() -> Unit)? = null,
    contentPadding: PaddingValues = PaddingValues(18.dp),
    elevation: Dp = 10.dp,
    content: @Composable ColumnScope.() -> Unit,
) {
    val c = Rt.colors
    val world = Rt.world
    val shape = remember(corner) { RelicShape(corner) }
    val glass = remember(c) { panelGlass(c) }
    Column(
        modifier
            .then(
                if (elevation > 0.dp) {
                    Modifier.shadow(
                        elevation * 0.7f, shape,
                        ambientColor = if (c.isDark) Color.Black else (accent ?: c.goldDeep).copy(alpha = 0.18f),
                        spotColor = if (c.isDark) (accent?.copy(alpha = 0.4f) ?: Color.Black.copy(alpha = 0.7f)) else Color(0x22101828),
                    )
                } else {
                    Modifier
                },
            )
            .clip(shape)
            .background(glass)
            .drawBehind {
                // Light falling on the glass from above.
                drawRect(
                    Brush.verticalGradient(listOf(Color.White.copy(alpha = if (c.isDark) 0.05f else 0.25f), Color.Transparent), endY = 46.dp.toPx()),
                )
            }
            .ornateFrame(world, c.isDark, corner, accent, emphasis, ornaments)
            .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier)
            .padding(contentPadding),
        content = content,
    )
}

/** Text filled with the world's engraved metal (falls back to [color] for accessibility tools). */
@Composable
fun MetalText(
    text: String,
    style: TextStyle,
    modifier: Modifier = Modifier,
    maxLines: Int = 1,
    minScale: Float = 0.7f,
    textAlign: TextAlign = TextAlign.Start,
    color: Color = Rt.colors.gold,
) {
    FitText(text, style, color, modifier, maxLines = maxLines, minScale = minScale, textAlign = textAlign, brush = engravedBrush())
}

/** Engraved small-caps label led by the world's emblem. */
@Composable
fun EyebrowLine(text: String, modifier: Modifier = Modifier, color: Color? = null, centered: Boolean = false, maxLines: Int = 2) {
    val world = Rt.world
    val c = Rt.colors
    val col = color ?: metalColor(world, c.isDark)
    Row(modifier, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = if (centered) Arrangement.Center else Arrangement.Start) {
        Canvas(Modifier.size(10.dp)) { emblemGlyph(world.ornament, center, size.minDimension * 0.42f, col) }
        Spacer(Modifier.width(6.dp))
        FitText(text.uppercase(), EngravedEyebrowStyle, col, maxLines = maxLines, minScale = if (maxLines == 1) 0.7f else 0.8f, textAlign = if (centered) TextAlign.Center else TextAlign.Start)
        if (centered) {
            Spacer(Modifier.width(6.dp))
            Canvas(Modifier.size(10.dp)) { emblemGlyph(world.ornament, center, size.minDimension * 0.42f, col) }
        }
    }
}

/** A short gilded rule that fades out, with a small gem at its start — under titles. */
@Composable
fun TitleFlourish(modifier: Modifier = Modifier, centered: Boolean = false) {
    val world = Rt.world
    val col = metalColor(world, Rt.colors.isDark)
    Canvas(modifier.height(8.dp)) {
        val cy = size.height / 2
        val gem = 3.dp.toPx()
        if (centered) {
            val cx = size.width / 2
            drawLine(Brush.horizontalGradient(listOf(Color.Transparent, col), 0f, cx - gem * 2), Offset(0f, cy), Offset(cx - gem * 2, cy), strokeWidth = 1.dp.toPx())
            drawLine(Brush.horizontalGradient(listOf(col, Color.Transparent), cx + gem * 2, size.width), Offset(cx + gem * 2, cy), Offset(size.width, cy), strokeWidth = 1.dp.toPx())
            gemPath(Offset(cx, cy), gem).let { drawPath(it, col) }
        } else {
            gemPath(Offset(gem, cy), gem).let { drawPath(it, col) }
            drawLine(Brush.horizontalGradient(listOf(col, Color.Transparent), gem * 3, size.width), Offset(gem * 3, cy), Offset(size.width, cy), strokeWidth = 1.dp.toPx())
        }
    }
}

/**
 * The hero title of a screen or great moment: an engraved eyebrow, the title in the world's
 * metal, an ornate divider and an optional subtitle.
 */
@Composable
fun MonumentalHeader(
    title: String,
    modifier: Modifier = Modifier,
    eyebrow: String? = null,
    subtitle: String? = null,
    centered: Boolean = true,
    style: TextStyle = MonumentalStyle,
) {
    val c = Rt.colors
    Column(modifier.fillMaxWidth(), horizontalAlignment = if (centered) Alignment.CenterHorizontally else Alignment.Start) {
        if (eyebrow != null) {
            EyebrowLine(eyebrow, centered = centered)
            Spacer(Modifier.height(6.dp))
        }
        MetalText(title, style, maxLines = 2, minScale = 0.6f, textAlign = if (centered) TextAlign.Center else TextAlign.Start)
        Spacer(Modifier.height(6.dp))
        if (centered) OrnateDivider(Modifier.width(200.dp)) else TitleFlourish(Modifier.width(140.dp))
        if (subtitle != null) {
            Spacer(Modifier.height(8.dp))
            Text(
                subtitle, style = MaterialTheme.typography.bodyMedium, color = c.textSecondary,
                textAlign = if (centered) TextAlign.Center else TextAlign.Start,
            )
        }
    }
}

/**
 * Segmented selector: the selected segment wears a gilded plate that glides between the
 * options (no gliding when animations are off).
 */
@Composable
fun OrnateTabRow(
    options: List<String>,
    selectedIndex: Int,
    onSelect: (Int) -> Unit,
    modifier: Modifier = Modifier,
    icons: List<ImageVector?>? = null,
) {
    val c = Rt.colors
    val world = Rt.world
    val shape = remember { RelicShape(12.dp) }
    val pos by animateFloatAsState(
        selectedIndex.toFloat(),
        if (Rt.prefs.animations) tween(280, easing = FastOutSlowInEasing) else tween(0),
        label = "tabPlate",
    )
    val metal = metalColor(world, c.isDark)
    val n = options.size.coerceAtLeast(1)
    Row(
        modifier
            .fillMaxWidth()
            .clip(shape)
            .background(panelGlass(c))
            .drawWithCache {
                val segW = size.width / n
                val inset = 4.dp.toPx()
                val plate = Path()
                onDrawBehind {
                    val x = pos * segW
                    val l = x + inset
                    val r = x + segW - inset
                    val t = inset
                    val b = size.height - inset
                    val p = 8.dp.toPx()
                    plate.rewind()
                    plate.moveTo(l + p, t); plate.lineTo(r - p, t); plate.lineTo(r, (t + b) / 2); plate.lineTo(r - p, b); plate.lineTo(l + p, b); plate.lineTo(l, (t + b) / 2); plate.close()
                    drawCircle(
                        Brush.radialGradient(listOf(metal.copy(alpha = if (c.isDark) 0.28f else 0.16f), Color.Transparent), Offset(x + segW / 2, size.height / 2), segW * 0.7f),
                        segW * 0.7f, Offset(x + segW / 2, size.height / 2),
                    )
                    drawPath(plate, Brush.verticalGradient(listOf(metal.copy(alpha = if (c.isDark) 0.32f else 0.2f), metal.copy(alpha = 0.1f)), t, b))
                    drawPath(plate, metal.copy(alpha = 0.85f), style = Stroke(1.dp.toPx()))
                }
            }
            .ornateFrame(world, c.isDark, 12.dp, emphasis = 0.6f, ornaments = false)
            .padding(4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        options.forEachIndexed { i, label ->
            val selected = i == selectedIndex
            Row(
                Modifier
                    .weight(1f)
                    .defaultMinSize(minHeight = 44.dp)
                    .semantics { this.selected = selected }
                    .clickable(role = Role.Tab) { onSelect(i) }
                    .padding(horizontal = 10.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center,
            ) {
                val icon = icons?.getOrNull(i)
                if (icon != null) {
                    Icon(icon, null, tint = if (selected) metal else c.textTertiary, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                }
                FitText(
                    label, MaterialTheme.typography.labelLarge, if (selected) c.textPrimary else c.textSecondary,
                    maxLines = 2, minScale = 0.75f, textAlign = TextAlign.Center,
                )
            }
        }
    }
}

internal fun gemPath(c: Offset, r: Float): Path = Path().apply {
    moveTo(c.x, c.y - r); lineTo(c.x + r * 0.72f, c.y); lineTo(c.x, c.y + r); lineTo(c.x - r * 0.72f, c.y); close()
}

/** A cut gem with a facet highlight. */
internal fun DrawScope.drawGem(c: Offset, r: Float, color: Color, filled: Boolean = true, alpha: Float = 1f) {
    val path = gemPath(c, r)
    if (filled) {
        drawPath(path, Brush.linearGradient(listOf(lerp(color, Color.White, 0.45f), color, lerp(color, Color.Black, 0.35f)), Offset(c.x - r, c.y - r), Offset(c.x + r, c.y + r)), alpha = alpha)
        // upper facet
        drawPath(
            Path().apply { moveTo(c.x, c.y - r); lineTo(c.x + r * 0.72f, c.y); lineTo(c.x, c.y - r * 0.15f); lineTo(c.x - r * 0.72f, c.y); close() },
            Color.White.copy(alpha = 0.28f * alpha),
        )
    } else {
        drawPath(path, color.copy(alpha = 0.9f * alpha), style = Stroke(r * 0.2f))
    }
}

/**
 * Difficulty as 1–5 cut gems. [estimate] draws the earned gems hollow with a dashed rim,
 * so estimated values are always visibly different from known ones.
 */
@Composable
fun DifficultyGems(
    stars: Int?,
    modifier: Modifier = Modifier,
    max: Int = 5,
    estimate: Boolean = false,
    size: Dp = 11.dp,
    color: Color = Rt.colors.gold,
) {
    val c = Rt.colors
    val n = (stars ?: 0).coerceIn(0, max)
    val desc = if (estimate) stringResource(R.string.gems_difficulty_estimate, n, max) else stringResource(R.string.gems_difficulty, n, max)
    Canvas(
        modifier
            .size(width = size * max + 3.dp * (max - 1), height = size * 1.25f)
            .semantics { contentDescription = desc },
    ) {
        val step = this.size.width / max
        val r = this.size.height / 2 * 0.92f
        for (i in 0 until max) {
            val center = Offset(step * i + step / 2, this.size.height / 2)
            if (i < n) {
                if (estimate) {
                    drawPath(gemPath(center, r), color.copy(alpha = 0.22f))
                    drawPath(gemPath(center, r), color, style = Stroke(r * 0.2f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(r * 0.35f, r * 0.25f))))
                } else {
                    drawCircle(Brush.radialGradient(listOf(color.copy(alpha = 0.35f * c.glow), Color.Transparent), center, r * 1.8f), r * 1.8f, center)
                    drawGem(center, r, color)
                }
            } else {
                drawPath(gemPath(center, r * 0.8f), c.outlineStrong.copy(alpha = 0.8f), style = Stroke(r * 0.16f))
            }
        }
    }
}

/** An icon set in a gem medallion with a metal ring. */
@Composable
fun MedallionIcon(icon: ImageVector, color: Color, modifier: Modifier = Modifier, size: Dp = 44.dp, contentDescription: String? = null) {
    val c = Rt.colors
    val world = Rt.world
    Box(
        modifier
            .size(size)
            .drawWithCache {
                val r = this.size.minDimension / 2
                val ctr = Offset(this.size.width / 2, this.size.height / 2)
                // Dark mode: a jewel glowing from within. Light mode: a deep enamel, so the light icon stays legible.
                val body = if (c.isDark) {
                    Brush.radialGradient(listOf(lerp(color, c.surface, 0.55f), lerp(color, c.backgroundDeep, 0.82f)), Offset(ctr.x - r * 0.3f, ctr.y - r * 0.35f), r * 1.4f)
                } else {
                    Brush.radialGradient(listOf(lerp(color, Color.Black, 0.05f), lerp(color, Color.Black, 0.4f)), Offset(ctr.x - r * 0.3f, ctr.y - r * 0.35f), r * 1.4f)
                }
                val ring = Brush.sweepGradient(
                    if (c.isDark) listOf(world.metal[0], world.metal[1], world.metal[2], world.metal[1], world.metal[0]) else
                        listOf(world.metal[2], world.metal[3], world.metal[2]),
                    ctr,
                )
                onDrawBehind {
                    drawCircle(Brush.radialGradient(listOf(color.copy(alpha = 0.28f * c.glow), Color.Transparent), ctr, r * 1.2f), r * 1.2f, ctr)
                    drawCircle(body, r * 0.92f, ctr)
                    drawCircle(ring, r * 0.92f, ctr, style = Stroke(r * 0.09f))
                    drawCircle(color.copy(alpha = 0.35f), r * 0.72f, ctr, style = Stroke(r * 0.03f))
                }
            },
        contentAlignment = Alignment.Center,
    ) {
        Icon(icon, contentDescription, tint = lerp(color, Color.White, if (c.isDark) 0.35f else 0.85f), modifier = Modifier.size(size * 0.46f))
    }
}

/**
 * A slow diagonal sweep of light across the content (gilded buttons, cards). Draws only
 * when Rt.fx.shimmer; reads the cosmic clock in the draw phase. Clip the content first.
 */
fun Modifier.shimmerSweep(periodSec: Float = 5.5f, strength: Float = 0.32f, color: Color = Color.White): Modifier = composed {
    val fx = LocalFx.current
    if (!fx.shimmer) return@composed this
    val clock = LocalCosmicClock.current
    this.drawWithContent {
        drawContent()
        val t = clock.time.value
        val phase = (t % periodSec) / periodSec
        // The sweep runs during the first 35 % of the period; the rest is calm.
        val k = (phase / 0.35f).coerceAtMost(1.2f)
        if (k < 1.2f) {
            val w = size.width
            val x = -w * 0.4f + k * w * 1.6f
            drawRect(
                Brush.linearGradient(
                    listOf(Color.Transparent, color.copy(alpha = strength), Color.Transparent),
                    Offset(x - w * 0.18f, 0f), Offset(x + w * 0.18f, size.height),
                ),
            )
        }
    }
}

/**
 * A soft glow behind the content that breathes with the cosmic clock (static when motion
 * is off). [radius] defaults to the larger half-size of the element.
 */
fun Modifier.glowPulse(color: Color, radius: Dp? = null, periodSec: Float = 4f, strength: Float = 1f): Modifier = composed {
    val fx = LocalFx.current
    val clock = LocalCosmicClock.current
    val glowK = Rt.colors.glow
    this.drawBehind {
        val pulse = if (fx.motion) 0.65f + 0.35f * sin(clock.time.value * 2f * PI.toFloat() / periodSec) else 0.85f
        val r = radius?.toPx() ?: (maxOf(size.width, size.height) * 0.75f)
        drawCircle(
            Brush.radialGradient(listOf(color.copy(alpha = (0.42f * glowK + 0.08f) * pulse * strength), Color.Transparent), center, r),
            r, center,
        )
    }
}

/** A small glowing gem used as a bullet or status dot. */
@Composable
fun GemDot(color: Color, modifier: Modifier = Modifier, size: Dp = 9.dp) {
    val glow = Rt.colors.glow
    Canvas(modifier.size(size)) {
        val r = this.size.minDimension / 2
        drawCircle(Brush.radialGradient(listOf(color.copy(alpha = 0.4f * glow), Color.Transparent), center, r * 1.4f), r * 1.4f, center)
        drawGem(center, r * 0.95f, color)
    }
}

/** Keeps a [Shape] around for gilded plates (exposed so screens can match the dock). */
val PlateShape: Shape = RelicShape(12.dp)
