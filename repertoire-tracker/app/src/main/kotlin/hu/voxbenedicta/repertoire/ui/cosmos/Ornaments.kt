package hu.voxbenedicta.repertoire.ui.cosmos

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.ui.theme.Rt
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/** Panel outline with concave, jewel-cut corners — the signature silhouette of the UI. */
class RelicShape(private val corner: Dp = 14.dp) : Shape {
    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density): Outline {
        val r = with(density) { corner.toPx() }.coerceAtMost(min(size.width, size.height) / 2.2f)
        return Outline.Generic(relicPath(size, r))
    }
}

fun relicPath(size: Size, r: Float, inset: Float = 0f): Path {
    val w = size.width - inset
    val h = size.height - inset
    val o = inset
    return Path().apply {
        moveTo(o + r, o)
        lineTo(w - r, o)
        arcTo(Rect(Offset(w, o), r), 180f, -90f, false)
        lineTo(w, h - r)
        arcTo(Rect(Offset(w, h), r), 270f, -90f, false)
        lineTo(o + r, h)
        arcTo(Rect(Offset(o, h), r), 0f, -90f, false)
        lineTo(o, o + r)
        arcTo(Rect(Offset(o, o), r), 90f, -90f, false)
        close()
    }
}

/** Elongated hexagon used by primary buttons and plaques. */
class CrestShape(private val point: Dp = 12.dp) : Shape {
    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density): Outline {
        val p = with(density) { point.toPx() }.coerceAtMost(size.height / 2)
        return Outline.Generic(
            Path().apply {
                moveTo(p, 0f); lineTo(size.width - p, 0f); lineTo(size.width, size.height / 2)
                lineTo(size.width - p, size.height); lineTo(p, size.height); lineTo(0f, size.height / 2); close()
            },
        )
    }
}

/**
 * Engraved-metal fill for monumental text: light catches the top of the letters and the
 * bottom sinks into the metal. Dark enough in light mode to keep titles readable.
 */
@Composable
@ReadOnlyComposable
fun engravedBrush(): Brush = engravedBrush(LocalWorld.current, Rt.colors.isDark)

fun engravedBrush(world: WorldStyle, dark: Boolean): Brush = if (dark) {
    Brush.verticalGradient(
        0f to androidx.compose.ui.graphics.lerp(world.metal[0], Color.White, 0.25f),
        0.5f to world.metal[1],
        1f to androidx.compose.ui.graphics.lerp(world.metal[1], world.metal[2], 0.5f),
    )
} else {
    Brush.verticalGradient(
        0f to androidx.compose.ui.graphics.lerp(world.metal[2], Color.Black, 0.32f),
        1f to androidx.compose.ui.graphics.lerp(world.metal[3], Color.Black, 0.35f),
    )
}

/** The world's metal as one colour (icons, hairlines, eyebrows), readable in both modes. */
fun metalColor(world: WorldStyle, dark: Boolean): Color =
    if (dark) world.metal[1] else androidx.compose.ui.graphics.lerp(world.metal[2], Color.Black, 0.35f)

/** The world's metal as a brush (gilded borders, titles, emblems). */
@Composable
@ReadOnlyComposable
fun metalBrush(): Brush {
    val world = LocalWorld.current
    val stops = if (Rt.colors.isDark) world.metal else world.metalLight
    return Brush.linearGradient(stops)
}

fun metalBrush(world: WorldStyle, dark: Boolean, start: Offset = Offset.Zero, end: Offset = Offset.Infinite): Brush =
    Brush.linearGradient(if (dark) world.metal else world.metalLight, start, end)

/**
 * The world's corner ornament, drawn at [corner] pointing inward along ([dx], [dy]).
 * [s] is its size in px.
 */
fun DrawScope.cornerOrnament(kind: OrnamentKind, corner: Offset, dx: Float, dy: Float, s: Float, color: Color, glow: Color) {
    val stroke = Stroke(s * 0.075f, cap = StrokeCap.Round)
    when (kind) {
        OrnamentKind.STAR_FILIGREE -> {
            val c = Offset(corner.x + dx * s * 0.5f, corner.y + dy * s * 0.5f)
            star4(c, s * 0.32f, color, glow)
            drawLine(color, Offset(c.x + dx * s * 0.42f, c.y), Offset(c.x + dx * s * 1.3f, c.y), strokeWidth = s * 0.06f, cap = StrokeCap.Round)
            drawLine(color, Offset(c.x, c.y + dy * s * 0.42f), Offset(c.x, c.y + dy * s * 1.3f), strokeWidth = s * 0.06f, cap = StrokeCap.Round)
            drawCircle(color, s * 0.07f, Offset(c.x + dx * s * 1.55f, c.y))
            drawCircle(color, s * 0.07f, Offset(c.x, c.y + dy * s * 1.55f))
        }
        OrnamentKind.BRASS -> {
            for (k in 1..2) {
                val p1 = Offset(corner.x + dx * s * (0.45f + k * 0.55f), corner.y + dy * s * 0.42f)
                val p2 = Offset(corner.x + dx * s * 0.42f, corner.y + dy * s * (0.45f + k * 0.55f))
                drawCircle(color, s * 0.13f, p1, style = stroke)
                drawCircle(color, s * 0.05f, p1)
                drawCircle(color, s * 0.13f, p2, style = stroke)
                drawCircle(color, s * 0.05f, p2)
            }
            drawCircle(glow, s * 0.18f, Offset(corner.x + dx * s * 0.42f, corner.y + dy * s * 0.42f))
        }
        OrnamentKind.VINE -> {
            val path = Path().apply {
                moveTo(corner.x + dx * s * 0.3f, corner.y + dy * s * 1.6f)
                quadraticTo(corner.x + dx * s * 0.3f, corner.y + dy * s * 0.3f, corner.x + dx * s * 1.6f, corner.y + dy * s * 0.3f)
            }
            drawPath(path, color, style = stroke)
            leaf(Offset(corner.x + dx * s * 0.75f, corner.y + dy * s * 0.55f), s * 0.42f, if (dx * dy > 0) -45f else 45f, color)
            leaf(Offset(corner.x + dx * s * 1.25f, corner.y + dy * s * 0.18f), s * 0.3f, if (dx > 0) 20f else 160f, color)
            drawCircle(glow, s * 0.12f, Offset(corner.x + dx * s * 0.45f, corner.y + dy * s * 0.45f))
        }
        OrnamentKind.ORBIT -> {
            val c = Offset(corner.x + dx * s * 0.62f, corner.y + dy * s * 0.62f)
            rotate(if (dx * dy > 0) 35f else -35f, c) {
                drawOval(color, Offset(c.x - s * 0.6f, c.y - s * 0.22f), Size(s * 1.2f, s * 0.44f), style = stroke)
            }
            drawCircle(glow, s * 0.22f, c)
            drawCircle(color, s * 0.11f, c)
            drawCircle(color, s * 0.06f, Offset(c.x + dx * s * 0.55f, c.y - dy * s * 0.2f))
        }
        OrnamentKind.INK_FLOURISH -> {
            val c = Offset(corner.x + dx * s * 0.7f, corner.y + dy * s * 0.7f)
            val path = Path()
            var first = true
            for (i in 0..36) {
                val tt = i / 36f
                val ang = tt * 3.2f * PI.toFloat()
                val rr = s * 0.55f * (1 - tt * 0.8f)
                val p = Offset(c.x + cos(ang) * rr * dx, c.y + sin(ang) * rr * dy)
                if (first) { path.moveTo(p.x, p.y); first = false } else path.lineTo(p.x, p.y)
            }
            drawPath(path, color, style = stroke)
            drawLine(color, Offset(c.x + dx * s * 0.55f, c.y), Offset(c.x + dx * s * 1.5f, c.y - dy * s * 0.2f), strokeWidth = s * 0.06f, cap = StrokeCap.Round)
            drawCircle(glow, s * 0.1f, c)
        }
        OrnamentKind.GOTHIC -> {
            val c = Offset(corner.x + dx * s * 0.6f, corner.y + dy * s * 0.6f)
            for (k in 0 until 4) {
                val ang = k * PI.toFloat() / 2 + PI.toFloat() / 4
                drawCircle(color, s * 0.2f, Offset(c.x + cos(ang) * s * 0.2f, c.y + sin(ang) * s * 0.2f), style = stroke)
            }
            drawCircle(glow, s * 0.12f, c)
            drawLine(color, Offset(c.x + dx * s * 0.45f, c.y), Offset(c.x + dx * s * 1.4f, c.y), strokeWidth = s * 0.06f, cap = StrokeCap.Round)
            drawLine(color, Offset(c.x, c.y + dy * s * 0.45f), Offset(c.x, c.y + dy * s * 1.4f), strokeWidth = s * 0.06f, cap = StrokeCap.Round)
        }
        OrnamentKind.LANCET -> {
            val c = Offset(corner.x + dx * s * 0.6f, corner.y + dy * s * 0.6f)
            val path = Path().apply {
                moveTo(c.x, c.y - s * 0.36f); lineTo(c.x + s * 0.2f, c.y); lineTo(c.x, c.y + s * 0.36f); lineTo(c.x - s * 0.2f, c.y); close()
            }
            drawCircle(glow, s * 0.3f, c)
            drawPath(path, color)
            for (k in -1..1) {
                val ang = (if (dy > 0) PI.toFloat() / 2 else -PI.toFloat() / 2) + k * 0.5f
                drawLine(color.copy(alpha = color.alpha * 0.6f), Offset(c.x + cos(ang) * s * 0.45f, c.y + sin(ang) * s * 0.45f), Offset(c.x + cos(ang) * s * 0.85f, c.y + sin(ang) * s * 0.85f), strokeWidth = s * 0.05f)
            }
        }
    }
}

private fun DrawScope.star4(c: Offset, r: Float, color: Color, glow: Color) {
    drawCircle(glow, r * 1.5f, c)
    val p = Path().apply {
        moveTo(c.x, c.y - r); quadraticTo(c.x, c.y, c.x + r, c.y); quadraticTo(c.x, c.y, c.x, c.y + r)
        quadraticTo(c.x, c.y, c.x - r, c.y); quadraticTo(c.x, c.y, c.x, c.y - r); close()
    }
    drawPath(p, color)
}

private fun DrawScope.leaf(c: Offset, len: Float, angle: Float, color: Color) {
    rotate(angle, c) {
        val p = Path().apply {
            moveTo(c.x - len / 2, c.y)
            quadraticTo(c.x, c.y - len * 0.42f, c.x + len / 2, c.y)
            quadraticTo(c.x, c.y + len * 0.42f, c.x - len / 2, c.y)
            close()
        }
        drawPath(p, color)
    }
}

/**
 * Draws the ornate frame of a panel: gilded outer edge, a fine inner line, corner
 * ornaments and an optional accent glow. Geometry is cached per size.
 */
fun Modifier.ornateFrame(
    world: WorldStyle,
    dark: Boolean,
    corner: Dp = 14.dp,
    accent: Color? = null,
    emphasis: Float = 1f,
    ornaments: Boolean = true,
): Modifier = this.drawWithCache {
    val r = corner.toPx().coerceAtMost(min(size.width, size.height) / 2.2f)
    val outer = relicPath(size, r, inset = 0.6.dp.toPx())
    val innerInset = 4.dp.toPx()
    // Symmetric inset: relicPath insets the left/top by [inset] and the right/bottom too.
    val inner = relicPath(size, r * 0.8f, inset = innerInset)
    val metal = metalBrush(world, dark, Offset.Zero, Offset(size.width, size.height))
    val glowCol = (accent ?: world.dark.gold).copy(alpha = (if (dark) 0.22f else 0.12f) * emphasis)
    val ornamentSize = 11.dp.toPx()
    val ornamentColor = (if (dark) world.metal[1] else world.metalLight[1]).copy(alpha = 0.85f * emphasis.coerceAtMost(1f))
    val accentGlow = accent?.let {
        Brush.radialGradient(listOf(it.copy(alpha = (if (dark) 0.14f else 0.07f) * emphasis), Color.Transparent), Offset(size.width * 0.18f, 0f), size.width * 0.85f)
    }
    // A faint sheen along the top edge: light catching the rim of the frame.
    val rim = Brush.horizontalGradient(
        listOf(Color.Transparent, (if (dark) world.metal[0] else world.metal[1]).copy(alpha = if (dark) 0.5f else 0.35f), Color.Transparent),
        startX = size.width * 0.1f, endX = size.width * 0.9f,
    )
    onDrawWithContent {
        // The accent light sits behind the content, never over the text.
        if (accentGlow != null) drawRect(accentGlow)
        drawContent()
        drawPath(outer, metal, alpha = (0.75f * emphasis).coerceAtMost(1f), style = Stroke(1.3.dp.toPx()))
        drawPath(inner, metal, alpha = 0.28f * emphasis.coerceAtMost(1f), style = Stroke(0.8.dp.toPx()))
        if (emphasis >= 0.6f) drawLine(rim, Offset(r, 0.9.dp.toPx()), Offset(size.width - r, 0.9.dp.toPx()), strokeWidth = 1.dp.toPx() * emphasis.coerceAtMost(1f))
        if (ornaments && size.width > ornamentSize * 6 && size.height > ornamentSize * 3.2f) {
            cornerOrnament(world.ornament, Offset(0f, 0f), 1f, 1f, ornamentSize, ornamentColor, glowCol)
            cornerOrnament(world.ornament, Offset(size.width, 0f), -1f, 1f, ornamentSize, ornamentColor, glowCol)
            cornerOrnament(world.ornament, Offset(0f, size.height), 1f, -1f, ornamentSize, ornamentColor, glowCol)
            cornerOrnament(world.ornament, Offset(size.width, size.height), -1f, -1f, ornamentSize, ornamentColor, glowCol)
        }
    }
}

/** A horizontal divider with the world's emblem in the middle. */
@Composable
fun OrnateDivider(modifier: Modifier = Modifier, color: Color? = null) {
    val world = LocalWorld.current
    val dark = Rt.colors.isDark
    val col = color ?: (if (dark) world.metal[1] else world.metalLight[1])
    Row(modifier.fillMaxWidth().height(14.dp), verticalAlignment = Alignment.CenterVertically) {
        Canvas(Modifier.fillMaxWidth().height(14.dp)) {
            val cy = size.height / 2
            val cx = size.width / 2
            val gap = 14.dp.toPx()
            drawLine(Brush.horizontalGradient(listOf(Color.Transparent, col.copy(alpha = 0.7f)), 0f, cx - gap), Offset(0f, cy), Offset(cx - gap, cy), strokeWidth = 1.dp.toPx())
            drawLine(Brush.horizontalGradient(listOf(col.copy(alpha = 0.7f), Color.Transparent), cx + gap, size.width), Offset(cx + gap, cy), Offset(size.width, cy), strokeWidth = 1.dp.toPx())
            emblemGlyph(world.ornament, Offset(cx, cy), 7.dp.toPx(), col)
        }
    }
}

/** The world's small emblem (dividers, bullets, dock). */
fun DrawScope.emblemGlyph(kind: OrnamentKind, c: Offset, r: Float, color: Color) {
    val glow = color.copy(alpha = color.alpha * 0.25f)
    when (kind) {
        OrnamentKind.STAR_FILIGREE -> star4(c, r, color, glow)
        OrnamentKind.BRASS -> { drawCircle(color, r * 0.75f, c, style = Stroke(r * 0.22f)); drawCircle(color, r * 0.28f, c) }
        OrnamentKind.VINE -> { leaf(Offset(c.x - r * 0.45f, c.y), r * 1.1f, -25f, color); leaf(Offset(c.x + r * 0.45f, c.y), r * 1.1f, 205f, color) }
        OrnamentKind.ORBIT -> { drawOval(color, Offset(c.x - r, c.y - r * 0.38f), Size(r * 2, r * 0.76f), style = Stroke(r * 0.16f)); drawCircle(color, r * 0.32f, c) }
        OrnamentKind.INK_FLOURISH -> { drawCircle(color, r * 0.3f, c); drawArc(color, 200f, 260f, false, Offset(c.x - r, c.y - r * 0.7f), Size(r * 2, r * 1.4f), style = Stroke(r * 0.16f, cap = StrokeCap.Round)) }
        OrnamentKind.GOTHIC -> for (k in 0 until 4) { val ang = k * PI.toFloat() / 2; drawCircle(color, r * 0.36f, Offset(c.x + cos(ang) * r * 0.42f, c.y + sin(ang) * r * 0.42f), style = Stroke(r * 0.14f)) }
        OrnamentKind.LANCET -> {
            drawCircle(glow, r * 1.2f, c)
            drawPath(Path().apply { moveTo(c.x, c.y - r); lineTo(c.x + r * 0.5f, c.y); lineTo(c.x, c.y + r); lineTo(c.x - r * 0.5f, c.y); close() }, color)
        }
    }
}
