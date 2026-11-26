package hu.voxbenedicta.repertoire.ui.components

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt

val CardShape = RoundedCornerShape(22.dp)

/**
 * Layered "glass" card: gradient body, a gradient hairline border, a faint top highlight
 * and an optional accent glow along the top edge.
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
    val c = Rt.colors
    val glowColor = accent ?: c.outlineStrong
    Column(
        modifier
            .shadow(
                elevation, shape,
                ambientColor = if (c.isDark) Color.Black else glowColor.copy(alpha = 0.25f),
                spotColor = if (c.isDark) glowColor.copy(alpha = 0.35f) else Color(0x33223355),
            )
            .clip(shape)
            .background(Brush.verticalGradient(listOf(c.surfaceRaised, c.surface)))
            .border(
                BorderStroke(
                    1.dp,
                    Brush.verticalGradient(
                        listOf(
                            (accent ?: c.outlineStrong).copy(alpha = if (accent != null) 0.55f else 0.9f),
                            c.outline.copy(alpha = 0.5f),
                        ),
                    ),
                ),
                shape,
            )
            .drawWithContent {
                if (accent != null) {
                    drawRect(
                        Brush.radialGradient(
                            listOf(accent.copy(alpha = 0.16f * c.glow + 0.04f), Color.Transparent),
                            center = Offset(size.width * 0.15f, 0f),
                            radius = size.width * 0.8f,
                        ),
                    )
                }
                drawContent()
            }
            .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier)
            .padding(contentPadding),
        content = content,
    )
}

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
                Text(eyebrow.uppercase(), style = EyebrowStyle, color = c.gold)
                Spacer(Modifier.height(2.dp))
            }
            Text(title, style = androidx.compose.material3.MaterialTheme.typography.headlineSmall, color = c.textPrimary)
        }
        if (action != null) Row(verticalAlignment = Alignment.CenterVertically, content = action)
    }
}

/** Compact value tile: big number, small label, optional icon. */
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
    Column(
        modifier
            .clip(RoundedCornerShape(18.dp))
            .background(Brush.verticalGradient(listOf(c.surfaceHighest.copy(alpha = 0.85f), c.surfaceRaised.copy(alpha = 0.6f))))
            .border(1.dp, c.outline.copy(alpha = 0.7f), RoundedCornerShape(18.dp))
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (icon != null) {
                Icon(icon, null, tint = accent, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
            }
            Text(value, style = androidx.compose.material3.MaterialTheme.typography.titleLarge, color = c.textPrimary, maxLines = 1)
        }
        Text(
            label, style = androidx.compose.material3.MaterialTheme.typography.labelMedium, color = c.textSecondary,
            maxLines = 2, overflow = TextOverflow.Ellipsis,
        )
        if (sub != null) {
            Text(sub, style = androidx.compose.material3.MaterialTheme.typography.bodySmall, color = c.textTertiary, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

@Composable
fun DividerLine(modifier: Modifier = Modifier) {
    val c = Rt.colors
    Box(
        modifier
            .fillMaxWidth()
            .height(1.dp)
            .background(Brush.horizontalGradient(listOf(Color.Transparent, c.outlineStrong, Color.Transparent))),
    )
}
