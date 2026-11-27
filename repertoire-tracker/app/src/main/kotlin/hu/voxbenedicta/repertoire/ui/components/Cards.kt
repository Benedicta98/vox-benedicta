package hu.voxbenedicta.repertoire.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.ui.cosmos.RelicShape
import hu.voxbenedicta.repertoire.ui.cosmos.metalBrush
import hu.voxbenedicta.repertoire.ui.cosmos.metalColor
import hu.voxbenedicta.repertoire.ui.cosmos.relicPath
import hu.voxbenedicta.repertoire.ui.theme.NumeralStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt

/** The signature panel outline (jewel-cut corners). */
val CardShape: Shape = RelicShape(16.dp)

/**
 * The standard panel of every screen — a deep-glass relic (see [RelicPanel]). Large panels
 * (elevation ≥ 6.dp) wear the world's corner ornaments; compact list rows stay quiet.
 * A custom [shape] keeps the 2.0 glass look with a gilded hairline in that shape.
 */
@Composable
fun LayeredCard(
    modifier: Modifier = Modifier,
    accent: Color? = null,
    shape: Shape = CardShape,
    onClick: (() -> Unit)? = null,
    contentPadding: PaddingValues = PaddingValues(18.dp),
    elevation: Dp = 10.dp,
    content: @Composable ColumnScope.() -> Unit,
) {
    if (shape === CardShape) {
        val prominent = elevation >= 6.dp
        RelicPanel(
            modifier = modifier,
            accent = accent,
            emphasis = if (prominent) (if (accent != null) 1f else 0.85f) else (if (accent != null) 0.75f else 0.55f),
            ornaments = prominent,
            corner = if (prominent) 16.dp else 12.dp,
            onClick = onClick,
            contentPadding = contentPadding,
            elevation = elevation,
            content = content,
        )
        return
    }
    val c = Rt.colors
    Column(
        modifier
            .shadow(elevation * 0.7f, shape, ambientColor = Color.Black, spotColor = (accent ?: Color.Black).copy(alpha = 0.4f))
            .clip(shape)
            .background(panelGlass(c))
            .border(BorderStroke(1.dp, metalBrush()), shape)
            .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier)
            .padding(contentPadding),
        content = content,
    )
}

/** Section title: an engraved eyebrow with the world's emblem, a Cinzel title and a gilded flourish. */
@Composable
fun SectionHeader(
    title: String,
    modifier: Modifier = Modifier,
    eyebrow: String? = null,
    action: (@Composable RowScope.() -> Unit)? = null,
) {
    val c = Rt.colors
    Row(modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom) {
        Column(Modifier.weight(1f)) {
            if (eyebrow != null) {
                EyebrowLine(eyebrow)
                Spacer(Modifier.height(3.dp))
            }
            Text(title, style = MaterialTheme.typography.headlineSmall, color = c.textPrimary)
            Spacer(Modifier.height(4.dp))
            TitleFlourish(Modifier.width(72.dp))
        }
        if (action != null) Row(verticalAlignment = Alignment.CenterVertically, content = action)
    }
}

/**
 * Compact value tile: an engraved numeral, its label and an optional icon set in a small
 * gem — a medallion of the musician's journey.
 */
@Composable
fun StatTile(
    value: String,
    label: String,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
    accent: Color = Rt.colors.gold,
    sub: String? = null,
) {
    val c = Rt.colors
    val world = Rt.world
    val shape = remember { RelicShape(10.dp) }
    Column(
        modifier
            .clip(shape)
            .background(panelGlass(c))
            .drawWithCache {
                val r = 10.dp.toPx().coerceAtMost(size.minDimension / 2.2f)
                val outline = relicPath(size, r, 0.5.dp.toPx())
                val edge = Brush.verticalGradient(listOf(lerp(accent, Color.White, 0.2f).copy(alpha = 0.75f), metalColor(world, c.isDark).copy(alpha = 0.35f)))
                val glow = Brush.radialGradient(listOf(accent.copy(alpha = 0.16f * c.glow + 0.03f), Color.Transparent), Offset(size.width * 0.2f, 0f), size.width * 0.9f)
                onDrawWithContent {
                    drawRect(glow)
                    drawContent()
                    drawPath(outline, edge, style = Stroke(1.dp.toPx()))
                }
            }
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (icon != null) {
                Box(Modifier.size(24.dp), contentAlignment = Alignment.Center) {
                    Canvas(Modifier.size(24.dp)) {
                        drawCircle(Brush.radialGradient(listOf(accent.copy(alpha = 0.3f * c.glow + 0.05f), Color.Transparent), center, size.minDimension / 2), size.minDimension / 2, center)
                        drawPath(gemPath(center, size.minDimension * 0.46f), accent.copy(alpha = 0.55f), style = Stroke(1.dp.toPx()))
                    }
                    Icon(icon, null, tint = accent, modifier = Modifier.size(15.dp))
                }
                Spacer(Modifier.width(8.dp))
            }
            FitText(value, NumeralStyle, c.textPrimary, maxLines = 1, minScale = 0.55f)
        }
        FitText(label, MaterialTheme.typography.labelMedium, c.textSecondary, maxLines = 2)
        if (sub != null) {
            Text(sub, style = MaterialTheme.typography.bodySmall, color = c.textTertiary, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

/** A gilded hairline with a small gem at its centre. */
@Composable
fun DividerLine(modifier: Modifier = Modifier) {
    val col = metalColor(Rt.world, Rt.colors.isDark)
    Canvas(modifier.fillMaxWidth().height(7.dp)) {
        val cy = size.height / 2
        val cx = size.width / 2
        val g = 3.dp.toPx()
        drawLine(Brush.horizontalGradient(listOf(Color.Transparent, col.copy(alpha = 0.7f)), 0f, cx - g * 2), Offset(0f, cy), Offset(cx - g * 2, cy), strokeWidth = 1.dp.toPx())
        drawLine(Brush.horizontalGradient(listOf(col.copy(alpha = 0.7f), Color.Transparent), cx + g * 2, size.width), Offset(cx + g * 2, cy), Offset(size.width, cy), strokeWidth = 1.dp.toPx())
        drawPath(gemPath(Offset(cx, cy), g), col)
    }
}
