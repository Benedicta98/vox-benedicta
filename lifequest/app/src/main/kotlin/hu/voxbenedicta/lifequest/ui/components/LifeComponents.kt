package hu.voxbenedicta.lifequest.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import hu.voxbenedicta.lifequest.domain.model.Profile
import hu.voxbenedicta.lifequest.domain.model.SkillBranch
import hu.voxbenedicta.lifequest.domain.model.XpPart
import hu.voxbenedicta.lifequest.domain.model.XpPartKind
import hu.voxbenedicta.lifequest.ui.theme.Cinzel
import hu.voxbenedicta.lifequest.ui.theme.IconCatalog
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.ui.theme.hsv

/** Hexagonal badge with an icon — rank / area emblem. */
@Composable
fun HexBadge(icon: ImageVector, color: Color, modifier: Modifier = Modifier, size: Dp = 48.dp, dim: Boolean = false) {
    val c = Rt.colors
    Box(modifier.size(size).alpha(if (dim) 0.45f else 1f), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(size)) {
            val r = this.size.minDimension / 2
            val hex = hexPath(center, r * 0.92f)
            drawCircle(Brush.radialGradient(listOf(color.copy(alpha = 0.3f * c.glow), Color.Transparent)), radius = r)
            drawPath(hex, Brush.linearGradient(listOf(lerp(color, Color.Black, if (c.isDark) 0.55f else 0.1f), lerp(color, Color.Black, if (c.isDark) 0.8f else 0.35f)), start = Offset.Zero, end = Offset(0f, this.size.height)))
            drawPath(hex, Brush.linearGradient(listOf(lerp(color, Color.White, 0.45f), color, lerp(color, Color.Black, 0.3f))), style = Stroke(r * 0.09f))
        }
        Icon(icon, null, tint = Color.White, modifier = Modifier.size(size * 0.46f))
    }
}

@Composable
fun BranchBadge(branch: SkillBranch?, modifier: Modifier = Modifier, size: Dp = 40.dp) {
    val c = Rt.colors
    HexBadge(IconCatalog.of(branch?.iconKey), branch?.let { c.branchColor(it.hue) } ?: c.textTertiary, modifier, size)
}

/** Small area label: colored icon + name (identity never by color alone). */
@Composable
fun BranchChip(branch: SkillBranch?, modifier: Modifier = Modifier) {
    if (branch == null) return
    val c = Rt.colors
    val col = c.branchColor(branch.hue)
    Row(
        modifier.clip(RoundedCornerShape(50)).background(col.copy(alpha = 0.14f)).border(1.dp, col.copy(alpha = 0.45f), RoundedCornerShape(50))
            .padding(horizontal = 8.dp, vertical = 3.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(IconCatalog.of(branch.iconKey), null, tint = col, modifier = Modifier.size(13.dp))
        Spacer(Modifier.width(4.dp))
        Text(branch.name, style = MaterialTheme.typography.labelSmall, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/** Round avatar: photo if set, otherwise a monogram on the chosen hue. */
@Composable
fun Avatar(profile: Profile, modifier: Modifier = Modifier, size: Dp = 48.dp, onClick: (() -> Unit)? = null) {
    val c = Rt.colors
    val bmp = rememberCoverBitmap(profile.avatarPath, 256)
    Box(
        modifier.size(size).clip(CircleShape)
            .background(Brush.linearGradient(listOf(hsv(profile.avatarHue, 0.55f, 0.75f), hsv(profile.avatarHue + 30, 0.7f, 0.35f))))
            .border(2.dp, Brush.linearGradient(listOf(Color(0xFFFFE6A3), c.gold, c.goldDeep)), CircleShape)
            .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier),
        contentAlignment = Alignment.Center,
    ) {
        if (bmp != null) {
            Image(bmp, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
        } else {
            Text(
                profile.name.trim().take(1).uppercase().ifBlank { "✦" },
                style = MaterialTheme.typography.titleLarge.copy(fontFamily = Cinzel, fontSize = (size.value * 0.42f).sp),
                color = Color.White,
            )
        }
    }
}

/** Transparent XP math, e.g. "Normal 15 + 200×0.05 = 10 + difficulty ×1.2 = 5". */
@Composable
fun XpBreakdownRow(parts: List<XpPart>, total: Int, labels: @Composable (XpPartKind) -> String, modifier: Modifier = Modifier) {
    val c = Rt.colors
    Column(modifier, verticalArrangement = Arrangement.spacedBy(2.dp)) {
        parts.forEach { p ->
            Row {
                Text(labels(p.kind) + if (p.detail.isNotBlank() && p.kind != XpPartKind.TIER) "  (${p.detail})" else "", style = MaterialTheme.typography.bodySmall, color = c.textSecondary, modifier = Modifier.weight(1f))
                Text("+${p.xp}", style = MaterialTheme.typography.labelMedium, color = c.textPrimary)
            }
        }
        Row {
            Text("=", style = MaterialTheme.typography.bodySmall, color = c.textTertiary, modifier = Modifier.weight(1f))
            Text("$total XP", style = MaterialTheme.typography.titleSmall, color = c.gold)
        }
    }
}

/** Compact segmented selector (wraps nothing, fills width equally). */
@Composable
fun <T> Segmented(options: List<T>, selected: T, label: @Composable (T) -> String, onSelect: (T) -> Unit, modifier: Modifier = Modifier, color: (T) -> Color = { Color.Unspecified }) {
    val c = Rt.colors
    Row(
        modifier.clip(RoundedCornerShape(16.dp)).background(c.surfaceHighest.copy(alpha = 0.7f)).border(1.dp, c.outline, RoundedCornerShape(16.dp)).padding(3.dp),
        horizontalArrangement = Arrangement.spacedBy(3.dp),
    ) {
        options.forEach { o ->
            val sel = o == selected
            val accent = color(o).takeIf { it != Color.Unspecified } ?: c.gold
            Box(
                Modifier.weight(1f).clip(RoundedCornerShape(13.dp))
                    .background(if (sel) accent.copy(alpha = 0.22f) else Color.Transparent)
                    .then(if (sel) Modifier.border(1.dp, accent.copy(alpha = 0.8f), RoundedCornerShape(13.dp)) else Modifier)
                    .clickable(role = Role.Tab) { onSelect(o) }
                    .defaultMinSize(minHeight = 40.dp).padding(horizontal = 4.dp, vertical = 6.dp),
                contentAlignment = Alignment.Center,
            ) {
                FitText(label(o), MaterialTheme.typography.labelMedium, if (sel) c.textPrimary else c.textSecondary, maxLines = 2, textAlign = TextAlign.Center)
            }
        }
    }
}
