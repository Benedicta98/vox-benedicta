package hu.voxbenedicta.repertoire.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.cosmos.engravedBrush
import hu.voxbenedicta.repertoire.ui.cosmos.heroFlare
import hu.voxbenedicta.repertoire.ui.cosmos.metalColor
import hu.voxbenedicta.repertoire.ui.theme.DetailTitleStyle
import hu.voxbenedicta.repertoire.ui.theme.MonumentalStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import kotlin.math.sin

/** Title row of top-level screens: engraved eyebrow, a monumental title in the world's metal, a flourish, actions. */
@Composable
fun ScreenTitle(
    title: String,
    modifier: Modifier = Modifier,
    eyebrow: String? = null,
    contentPadding: PaddingValues = PaddingValues(start = 20.dp, end = 12.dp, top = 12.dp, bottom = 8.dp),
    onBack: (() -> Unit)? = null,
    actions: @Composable RowScope.() -> Unit = {},
) {
    val c = Rt.colors
    Row(
        modifier
            .fillMaxWidth()
            .statusBarsPadding()
            .padding(contentPadding),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (onBack != null) {
            IconCircleButton(hu.voxbenedicta.repertoire.ui.cosmos.RtIcons.Back, androidx.compose.ui.res.stringResource(hu.voxbenedicta.repertoire.R.string.action_back), onBack)
            Spacer(Modifier.width(12.dp))
        }
        Column(Modifier.weight(1f)) {
            if (eyebrow != null) {
                EyebrowLine(eyebrow)
                Spacer(Modifier.height(2.dp))
            }
            FitText(title, MonumentalStyle, c.textPrimary, maxLines = 1, minScale = 0.55f, brush = engravedBrush())
            Spacer(Modifier.height(3.dp))
            TitleFlourish(Modifier.width(110.dp))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically, content = actions)
    }
}

/** Top bar of detail screens: a medallion back button, an engraved title and a fading gilded rule. */
@Composable
fun DetailTopBar(
    title: String,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    actions: @Composable RowScope.() -> Unit = {},
) {
    val c = Rt.colors
    val rule = metalColor(Rt.world, c.isDark)
    Row(
        modifier
            .fillMaxWidth()
            .statusBarsPadding()
            .drawBehind {
                val y = size.height - 0.5.dp.toPx()
                drawLine(
                    Brush.horizontalGradient(listOf(Color.Transparent, rule.copy(alpha = 0.4f), Color.Transparent)),
                    Offset(0f, y), Offset(size.width, y), strokeWidth = 1.dp.toPx(),
                )
            }
            .padding(horizontal = 12.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconCircleButton(RtIcons.Back, stringResource(R.string.action_back), onBack)
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            if (subtitle != null) {
                EyebrowLine(subtitle, maxLines = 1)
                Spacer(Modifier.height(2.dp))
            }
            FitText(title, DetailTitleStyle, c.textPrimary, maxLines = 2, minScale = 0.75f)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically, content = actions)
    }
}

/** Fixed star chart around the empty-state medallion (unit coordinates, −1…1). */
private val EmptyStars = listOf(
    Offset(-0.92f, -0.35f), Offset(-0.62f, -0.82f), Offset(-0.08f, -0.98f), Offset(0.55f, -0.8f),
    Offset(0.95f, -0.2f), Offset(0.78f, 0.55f), Offset(0.25f, 0.95f), Offset(-0.5f, 0.82f), Offset(-0.95f, 0.38f),
)

/** An unlit constellation around a medallion — the first stars are still to be lit. */
@Composable
private fun EmptyConstellation(icon: ImageVector, color: Color, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val clock = LocalCosmicClock.current
    val motion = Rt.fx.motion
    val desc = stringResource(R.string.empty_constellation)
    Box(modifier.size(width = 168.dp, height = 112.dp).semantics { contentDescription = desc }, contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val cx = size.width / 2
            val cy = size.height / 2
            val rx = size.width * 0.46f
            val ry = size.height * 0.44f
            val t = if (motion) clock.time.value else 0f
            val pts = EmptyStars.map { Offset(cx + it.x * rx, cy + it.y * ry) }
            for (i in pts.indices) {
                val a = pts[i]
                val b = pts[(i + 1) % pts.size]
                drawLine(c.outlineStrong.copy(alpha = 0.55f), a, b, strokeWidth = 1.dp.toPx(), cap = StrokeCap.Round)
            }
            pts.forEachIndexed { i, p ->
                val tw = if (motion) 0.55f + 0.45f * sin(t * (0.7f + i * 0.13f) + i) else 0.75f
                if (i % 3 == 0) {
                    heroFlare(p, 2.6.dp.toPx(), color, 0.55f * tw)
                } else {
                    drawCircle(lerp(c.outlineStrong, Color.White, 0.3f).copy(alpha = 0.5f + 0.4f * tw), 1.6.dp.toPx(), p)
                }
            }
        }
        MedallionIcon(icon, color, size = 56.dp)
    }
}

@Composable
fun EmptyState(
    icon: ImageVector,
    title: String,
    text: String,
    modifier: Modifier = Modifier,
    action: (@Composable () -> Unit)? = null,
) {
    val c = Rt.colors
    LayeredCard(modifier.fillMaxWidth(), accent = c.violet) {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
            EmptyConstellation(icon, c.violet)
            Spacer(Modifier.height(10.dp))
            Text(title, style = MaterialTheme.typography.headlineSmall, color = c.textPrimary, textAlign = TextAlign.Center)
            Spacer(Modifier.height(6.dp))
            TitleFlourish(Modifier.width(120.dp), centered = true)
            Spacer(Modifier.height(8.dp))
            Text(text, style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center)
            if (action != null) {
                Spacer(Modifier.height(16.dp))
                action()
            }
        }
    }
}
