package hu.voxbenedicta.repertoire.ui.components

import androidx.compose.ui.text.style.TextOverflow
import android.graphics.BitmapFactory
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.ui.cosmos.CrestShape
import hu.voxbenedicta.repertoire.ui.cosmos.RelicShape
import hu.voxbenedicta.repertoire.ui.cosmos.metalColor
import hu.voxbenedicta.repertoire.ui.cosmos.relicPath
import hu.voxbenedicta.repertoire.ui.theme.ButtonStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** The outline of a [CrestShape] as a path (for strokes). */
private fun crestPath(size: Size, point: Float, inset: Float = 0f): Path {
    val p = point.coerceAtMost(size.height / 2)
    val l = inset
    val t = inset
    val r = size.width - inset
    val b = size.height - inset
    return Path().apply {
        moveTo(l + p, t); lineTo(r - p, t); lineTo(r, size.height / 2); lineTo(r - p, b); lineTo(l + p, b); lineTo(l, size.height / 2); close()
    }
}

/** Press feedback shared by the buttons: a quick, bounded spring of light. */
@Composable
private fun pressFraction(source: MutableInteractionSource): Float {
    val pressed by source.collectIsPressedAsState()
    val v by animateFloatAsState(if (pressed) 1f else 0f, if (Rt.prefs.animations) tween(140) else tween(0), label = "press")
    return v
}

/**
 * Primary call to action: a gilded crest. The world's metal (or [color]) with an inner light,
 * an engraved double edge and a glow; a slow sweep of light passes over it when shimmer is on.
 */
@Composable
fun GlowButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
    color: Color = Rt.colors.gold,
    enabled: Boolean = true,
    compact: Boolean = false,
) {
    val c = Rt.colors
    val world = Rt.world
    val dark = c.isDark
    val source = remember { MutableInteractionSource() }
    val press = pressFraction(source)
    val point = if (compact) 10.dp else 13.dp
    val shape = remember(point) { CrestShape(point) }
    val metal = color == c.gold
    val stops = when {
        metal && dark -> listOf(lerp(world.metal[0], world.metal[1], 0.35f), world.metal[1], lerp(world.metal[1], world.metal[2], 0.7f))
        else -> listOf(lerp(color, Color.White, 0.2f), color, lerp(color, Color.Black, 0.18f))
    }
    val textColor = c.onAccent
    Row(
        modifier
            .alpha(if (enabled) 1f else 0.45f)
            .graphicsLayer { val s = 1f - 0.025f * press; scaleX = s; scaleY = s }
            .shadow(if (enabled) (10 + 8 * press).dp else 0.dp, shape, ambientColor = color, spotColor = color.copy(alpha = 0.65f))
            .clip(shape)
            .drawWithCache {
                val pt = point.toPx()
                val outer = crestPath(size, pt, 0.6.dp.toPx())
                val inner = crestPath(size, pt * 0.86f, 3.dp.toPx())
                val body = Brush.verticalGradient(stops)
                val shine = Brush.verticalGradient(listOf(Color.White.copy(alpha = 0.32f), Color.White.copy(alpha = 0.04f), Color.Transparent), 0f, size.height * 0.55f)
                val edge = Brush.verticalGradient(listOf(lerp(stops[0], Color.White, 0.55f), lerp(stops[2], Color.Black, 0.35f)))
                val core = Brush.radialGradient(listOf(Color.White.copy(alpha = 0.22f), Color.Transparent), Offset(size.width / 2, size.height * 0.15f), size.width * 0.45f)
                onDrawWithContent {
                    drawRect(body)
                    drawRect(core)
                    drawRect(shine)
                    if (press > 0f) drawRect(Color.White.copy(alpha = 0.16f * press))
                    drawPath(inner, Color.White.copy(alpha = 0.32f), style = Stroke(0.8.dp.toPx()))
                    drawPath(outer, edge, style = Stroke(1.3.dp.toPx()))
                    drawContent()
                }
            }
            .then(if (enabled) Modifier.shimmerSweep(strength = 0.38f) else Modifier)
            .clickable(source, LocalIndication.current, enabled = enabled, role = Role.Button, onClick = onClick)
            .defaultMinSize(minHeight = if (compact) 40.dp else 50.dp)
            .padding(horizontal = if (compact) 18.dp else 26.dp, vertical = if (compact) 8.dp else 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.Center,
    ) {
        if (icon != null) {
            Icon(icon, null, tint = textColor, modifier = Modifier.size(if (compact) 18.dp else 20.dp))
            Spacer(Modifier.width(8.dp))
        }
        FitText(text, if (compact) ButtonStyle.copy(fontSize = ButtonStyle.fontSize * 0.92f) else ButtonStyle, textColor, maxLines = 2, minScale = 0.75f, textAlign = TextAlign.Center)
    }
}

/** Secondary action: a glass plate with a gilded hairline. */
@Composable
fun GhostButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
    color: Color = Rt.colors.textPrimary,
    enabled: Boolean = true,
    compact: Boolean = false,
) {
    val c = Rt.colors
    val world = Rt.world
    val source = remember { MutableInteractionSource() }
    val press = pressFraction(source)
    val corner = 9.dp
    val shape = remember { RelicShape(corner) }
    val metal = metalColor(world, c.isDark)
    Row(
        modifier
            .alpha(if (enabled) 1f else 0.4f)
            .clip(shape)
            .background(panelGlass(c))
            .drawWithCache {
                val r = corner.toPx().coerceAtMost(size.minDimension / 2.2f)
                val outline = relicPath(size, r, 0.5.dp.toPx())
                val edge = Brush.verticalGradient(listOf(metal.copy(alpha = 0.85f), metal.copy(alpha = 0.4f)))
                onDrawWithContent {
                    if (press > 0f) drawRect(Brush.radialGradient(listOf(metal.copy(alpha = 0.25f * press), Color.Transparent), center, size.maxDimension * 0.6f))
                    drawContent()
                    drawPath(outline, edge, style = Stroke(1.dp.toPx()))
                }
            }
            .clickable(source, LocalIndication.current, enabled = enabled, role = Role.Button, onClick = onClick)
            .defaultMinSize(minHeight = if (compact) 40.dp else 48.dp)
            .padding(horizontal = if (compact) 14.dp else 18.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.Center,
    ) {
        if (icon != null) {
            Icon(icon, null, tint = color, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
        }
        FitText(text, MaterialTheme.typography.labelLarge, color, maxLines = 2, minScale = 0.8f, textAlign = TextAlign.Center)
    }
}

/** A jewel-cut chip; selected chips glow in their colour with tiny gems at the points. */
@Composable
fun RtChip(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    color: Color = Rt.colors.gold,
    icon: ImageVector? = null,
) {
    val c = Rt.colors
    val point = 9.dp
    val shape = remember { CrestShape(point) }
    Row(
        modifier
            .clip(shape)
            .drawWithCache {
                val pt = point.toPx()
                val outline = crestPath(size, pt, 0.5.dp.toPx())
                val fill = if (selected) {
                    Brush.verticalGradient(listOf(color.copy(alpha = 0.32f), color.copy(alpha = 0.14f)))
                } else {
                    panelGlass(c)
                }
                val edge = if (selected) {
                    Brush.verticalGradient(listOf(lerp(color, Color.White, 0.35f), color.copy(alpha = 0.7f)))
                } else {
                    Brush.verticalGradient(listOf(c.outlineStrong, c.outline))
                }
                val gemR = 2.6.dp.toPx()
                onDrawWithContent {
                    drawRect(fill)
                    if (selected) drawRect(Brush.radialGradient(listOf(color.copy(alpha = 0.22f * c.glow), Color.Transparent), center, size.width * 0.6f))
                    drawContent()
                    drawPath(outline, edge, style = Stroke(1.dp.toPx()))
                    if (selected) {
                        drawPath(gemPath(Offset(pt * 0.55f, size.height / 2), gemR), lerp(color, Color.White, 0.3f))
                        drawPath(gemPath(Offset(size.width - pt * 0.55f, size.height / 2), gemR), lerp(color, Color.White, 0.3f))
                    }
                }
            }
            .clickable(role = Role.Tab, onClick = onClick)
            .defaultMinSize(minHeight = 38.dp)
            .padding(horizontal = 17.dp, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icon != null) {
            Icon(icon, null, tint = if (selected) color else c.textSecondary, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(6.dp))
        }
        Text(label, style = MaterialTheme.typography.labelMedium, color = if (selected) c.textPrimary else c.textSecondary, maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
}

/** A round medallion button: glass body, a ring of the world's metal and a soft glow when pressed. */
@Composable
fun IconCircleButton(
    icon: ImageVector,
    contentDescription: String?,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    tint: Color = Rt.colors.textPrimary,
    size: Dp = 44.dp,
    enabled: Boolean = true,
    filled: Boolean = true,
) {
    val c = Rt.colors
    val world = Rt.world
    val dark = c.isDark
    val source = remember { MutableInteractionSource() }
    val press = pressFraction(source)
    Box(
        modifier
            .size(size)
            .alpha(if (enabled) 1f else 0.35f)
            .drawWithCache {
                val r = this.size.minDimension / 2
                val ctr = Offset(this.size.width / 2, this.size.height / 2)
                val body = Brush.radialGradient(
                    listOf(lerp(c.surfaceHighest, Color.White, if (dark) 0.04f else 0.3f).copy(alpha = 0.92f), c.surface.copy(alpha = 0.94f)),
                    Offset(ctr.x - r * 0.3f, ctr.y - r * 0.4f), r * 1.5f,
                )
                val ring = Brush.sweepGradient(
                    if (dark) listOf(world.metal[0], world.metal[1], world.metal[2], world.metal[1], world.metal[0]) else
                        listOf(world.metal[2], lerp(world.metal[3], Color.Black, 0.1f), world.metal[2]),
                    ctr,
                )
                val glow = metalColor(world, dark)
                onDrawBehind {
                    if (press > 0f) drawCircle(Brush.radialGradient(listOf(glow.copy(alpha = 0.4f * press), Color.Transparent), ctr, r * 1.3f), r * 1.3f, ctr)
                    if (filled) {
                        drawCircle(body, r - 0.5.dp.toPx(), ctr)
                        drawCircle(ring, r - 0.8.dp.toPx(), ctr, alpha = 0.85f, style = Stroke(1.2.dp.toPx()))
                        drawCircle(glow.copy(alpha = 0.18f), r - 3.2.dp.toPx(), ctr, style = Stroke(0.7.dp.toPx()))
                    }
                }
            }
            .clip(CircleShape)
            .clickable(source, LocalIndication.current, enabled = enabled, role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icon, contentDescription, tint = tint, modifier = Modifier.size(size * 0.48f))
    }
}

/** Small label led by a glowing gem. */
@Composable
fun DotLabel(text: String, color: Color, modifier: Modifier = Modifier, textColor: Color = Rt.colors.textSecondary) {
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        GemDot(color, size = 10.dp)
        Spacer(Modifier.width(6.dp))
        Text(text, style = MaterialTheme.typography.labelMedium, color = textColor, maxLines = 1)
    }
}

/** A small jewel-cut tag. */
@Composable
fun Pill(text: String, color: Color, modifier: Modifier = Modifier, icon: ImageVector? = null) {
    val point = 6.dp
    val shape = remember { CrestShape(point) }
    Row(
        modifier
            .clip(shape)
            .drawWithCache {
                val outline = crestPath(size, point.toPx(), 0.5.dp.toPx())
                onDrawBehind {
                    drawRect(Brush.verticalGradient(listOf(color.copy(alpha = 0.2f), color.copy(alpha = 0.1f))))
                    drawPath(outline, color.copy(alpha = 0.55f), style = Stroke(1.dp.toPx()))
                }
            }
            .padding(horizontal = 11.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icon != null) {
            Icon(icon, null, tint = color, modifier = Modifier.size(13.dp))
            Spacer(Modifier.width(4.dp))
        }
        Text(text, style = MaterialTheme.typography.labelSmall, color = color, maxLines = 1)
    }
}

/** Decodes a stored cover image off the main thread (downsampled). */
@Composable
fun rememberCoverBitmap(path: String?, maxSize: Int = 640): ImageBitmap? {
    val bitmap by produceState<ImageBitmap?>(null, path) {
        value = if (path == null) {
            null
        } else {
            withContext(Dispatchers.IO) {
                runCatching {
                    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                    BitmapFactory.decodeFile(path, bounds)
                    var sample = 1
                    while (bounds.outWidth / (sample * 2) >= maxSize) sample *= 2
                    BitmapFactory.decodeFile(path, BitmapFactory.Options().apply { inSampleSize = sample })?.asImageBitmap()
                }.getOrNull()
            }
        }
    }
    return bitmap
}
