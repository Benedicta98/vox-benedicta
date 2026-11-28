package hu.voxbenedicta.repertoire.feature.musicdiscovery

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.RestartAlt
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.discovery.LevelSource
import hu.voxbenedicta.repertoire.domain.discovery.TasteProfile
import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.cosmos.emblemGlyph
import hu.voxbenedicta.repertoire.ui.discovery.discoveryLabel
import hu.voxbenedicta.repertoire.ui.discovery.eraColor
import hu.voxbenedicta.repertoire.ui.discovery.label
import hu.voxbenedicta.repertoire.ui.discovery.levelText
import hu.voxbenedicta.repertoire.ui.discovery.relicPanel
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.NumeralStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

private val RADAR_ERAS = Era.entries.filter { it != Era.OTHER }

/**
 * The musical compass: what the recommender believes about the musician, in the open —
 * eras as a star chart, favourite composers and forms, the technical level (pinnable) and
 * two appetites. Everything can be reset.
 */
@Composable
fun CompassPanel(taste: TasteProfile, onSetLevel: (Float?) -> Unit, onReset: () -> Unit, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val empty = taste.composers.isEmpty() && taste.eras.isEmpty() && taste.genres.isEmpty()
    Column(modifier.fillMaxWidth().testTag("compass"), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Column(Modifier.fillMaxWidth().relicPanel(accent = c.gold, corner = 16.dp, emphasis = 1f).padding(16.dp)) {
            Text(stringResource(R.string.md_compass_title), style = MaterialTheme.typography.headlineSmall, color = c.textPrimary)
            Spacer(Modifier.height(4.dp))
            Text(stringResource(R.string.md_compass_text), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
            Spacer(Modifier.height(10.dp))
            Text(stringResource(R.string.md_compass_eras).uppercase(), style = EyebrowStyle, color = c.gold)
            EraRadar(taste.eras, Modifier.fillMaxWidth().aspectRatio(1.25f))
            if (empty) {
                Text(stringResource(R.string.md_compass_empty), style = MaterialTheme.typography.bodyMedium, color = c.textTertiary)
            }
            if (taste.composers.isNotEmpty()) {
                Spacer(Modifier.height(10.dp))
                StarBars(stringResource(R.string.md_compass_composers), taste.composers.entries.sortedByDescending { it.value }.take(5).map { shortComposer(it.key) to it.value }, c.gold)
            }
            if (taste.genres.isNotEmpty()) {
                Spacer(Modifier.height(10.dp))
                StarBars(stringResource(R.string.md_compass_genres), taste.genres.entries.sortedByDescending { it.value }.take(5).map { stringResource(it.key.label) to it.value }, c.teal)
            }
        }
        LevelPanel(taste, onSetLevel)
        Column(Modifier.fillMaxWidth().relicPanel(corner = 16.dp, emphasis = 0.8f).padding(16.dp)) {
            Meter(stringResource(R.string.md_openness), stringResource(R.string.md_openness_low), stringResource(R.string.md_openness_high), taste.transcriptionOpenness.toFloat(), c.teal)
            Spacer(Modifier.height(14.dp))
            Meter(stringResource(R.string.md_rarity), stringResource(R.string.md_rarity_low), stringResource(R.string.md_rarity_high), taste.rarityAppetite.toFloat(), c.violet)
        }
        ResetRow(onReset)
    }
}

/** Eras as a radar star chart: the polygon of the musician's taste. */
@Composable
private fun EraRadar(eras: Map<Era, Double>, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val world = Rt.world
    val measurer = rememberTextMeasurer(cacheSize = 16)
    val labels = RADAR_ERAS.map { stringResource(it.discoveryLabel) }
    val style = MaterialTheme.typography.labelSmall.copy(color = c.textSecondary)
    val max = (eras.values.maxOrNull() ?: 0.0).coerceAtLeast(1e-6)
    val values = RADAR_ERAS.map { ((eras[it] ?: 0.0) / max).toFloat().coerceIn(0f, 1f) }
    val gold = c.gold
    val dark = c.isDark
    Box(
        modifier.testTag("eraRadar").drawWithCache {
            val center = Offset(size.width / 2, size.height / 2 + 4.dp.toPx())
            val r = size.height * 0.34f
            val n = RADAR_ERAS.size
            fun at(i: Int, k: Float) = (-PI / 2 + 2 * PI * i / n).toFloat().let { a -> Offset(center.x + cos(a) * r * k, center.y + sin(a) * r * k) }
            val layouts = labels.map { measurer.measure(it, TextStyle.Default.merge(style)) }
            val shape = Path().apply {
                values.forEachIndexed { i, v -> val p = at(i, 0.08f + 0.92f * v); if (i == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y) }
                close()
            }
            onDrawBehind {
                for (k in 1..4) {
                    val ring = Path().apply { for (i in 0 until n) { val p = at(i, k / 4f); if (i == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y) }; close() }
                    drawPath(ring, gold.copy(alpha = 0.12f + 0.04f * k), style = Stroke(0.8f * density))
                }
                for (i in 0 until n) drawLine(gold.copy(alpha = 0.18f), center, at(i, 1f), strokeWidth = 0.8f * density)
                if (values.any { it > 0f }) {
                    drawPath(shape, Brush.radialGradient(listOf(gold.copy(alpha = 0.42f), gold.copy(alpha = 0.12f)), center, r))
                    drawPath(shape, gold, style = Stroke(1.6f * density))
                    values.forEachIndexed { i, v ->
                        if (v > 0f) {
                            val p = at(i, 0.08f + 0.92f * v)
                            val col = eraColor(RADAR_ERAS[i])
                            drawCircle(col.copy(alpha = 0.35f), 7f * density, p, blendMode = if (dark) BlendMode.Plus else BlendMode.SrcOver)
                            drawCircle(col, 3f * density, p)
                        }
                    }
                }
                emblemGlyph(world.ornament, center, 6f * density, gold)
                layouts.forEachIndexed { i, l ->
                    val p = at(i, 1.22f)
                    drawText(l, topLeft = Offset((p.x - l.size.width / 2f).coerceIn(0f, size.width - l.size.width), p.y - l.size.height / 2f))
                }
            }
        },
    )
}

@Composable
private fun StarBars(title: String, rows: List<Pair<String, Double>>, color: Color) {
    val c = Rt.colors
    val max = rows.maxOfOrNull { it.second }?.coerceAtLeast(1e-6) ?: 1.0
    Text(title.uppercase(), style = EyebrowStyle, color = color)
    Spacer(Modifier.height(6.dp))
    rows.forEach { (name, v) ->
        val k = (v / max).toFloat().coerceIn(0f, 1f)
        Row(Modifier.fillMaxWidth().padding(vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(14.dp).drawBehind {
                drawCircle(color.copy(alpha = 0.25f * k + 0.05f), size.width / 2)
                drawCircle(color, size.width * (0.14f + 0.2f * k))
            })
            Spacer(Modifier.width(8.dp))
            Text(name, style = MaterialTheme.typography.labelLarge, color = c.textPrimary, modifier = Modifier.weight(0.55f), maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis)
            Box(Modifier.weight(0.45f).height(6.dp).clip(RoundedCornerShape(50)).background(c.outline.copy(alpha = 0.5f))) {
                Box(Modifier.fillMaxWidth(k.coerceAtLeast(0.04f)).height(6.dp).background(Brush.horizontalGradient(listOf(color.copy(alpha = 0.55f), color))))
            }
        }
    }
}

@Composable
private fun LevelPanel(taste: TasteProfile, onSetLevel: (Float?) -> Unit) {
    val c = Rt.colors
    var dragging by remember { mutableStateOf(false) }
    var value by remember { mutableFloatStateOf(taste.level) }
    val shown = if (dragging) value else taste.level
    Column(Modifier.fillMaxWidth().relicPanel(accent = c.teal, corner = 16.dp, emphasis = 0.9f).padding(16.dp).testTag("levelPanel")) {
        Text(stringResource(R.string.md_level_title).uppercase(), style = EyebrowStyle, color = c.teal)
        Row(verticalAlignment = Alignment.Bottom) {
            Text(shown.levelText(), style = NumeralStyle.copy(fontSize = NumeralStyle.fontSize * 1.6f), color = c.textPrimary)
            Text(" / 15", style = MaterialTheme.typography.titleMedium, color = c.textSecondary, modifier = Modifier.padding(bottom = 6.dp))
        }
        Text(stringResource(taste.levelSource.label), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
        Slider(
            value = shown,
            onValueChange = { dragging = true; value = it },
            onValueChangeFinished = { dragging = false; onSetLevel(value.roundToInt().toFloat()) },
            valueRange = 1f..15f,
            steps = 13,
            colors = SliderDefaults.colors(thumbColor = c.teal, activeTrackColor = c.teal, inactiveTrackColor = c.outline, activeTickColor = Color.Transparent, inactiveTickColor = Color.Transparent),
            modifier = Modifier.testTag("levelSlider"),
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            RtChip(stringResource(R.string.md_level_auto), taste.levelSource != LevelSource.USER, { onSetLevel(null) }, Modifier.testTag("levelAuto"), color = c.teal)
        }
    }
}

/** A line between two poles with a jewel at the musician's place on it. */
@Composable
private fun Meter(title: String, low: String, high: String, value: Float, color: Color) {
    val c = Rt.colors
    Text(title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
    Spacer(Modifier.height(8.dp))
    Box(
        Modifier.fillMaxWidth().height(16.dp).drawBehind {
            val y = size.height / 2
            drawLine(Brush.horizontalGradient(listOf(c.outline, color)), Offset(0f, y), Offset(size.width, y), strokeWidth = 3f * density)
            for (k in 0..4) drawCircle(c.outlineStrong, 1.6f * density, Offset(size.width * k / 4f, y))
            val x = size.width * value.coerceIn(0f, 1f)
            drawCircle(color.copy(alpha = 0.3f), 8f * density, Offset(x, y))
            val gem = Path().apply { moveTo(x, y - 6f * density); lineTo(x + 5f * density, y); lineTo(x, y + 6f * density); lineTo(x - 5f * density, y); close() }
            drawPath(gem, color)
        },
    )
    Spacer(Modifier.height(4.dp))
    Row(Modifier.fillMaxWidth()) {
        Text(low, style = MaterialTheme.typography.labelSmall, color = c.textTertiary, modifier = Modifier.weight(1f))
        Text(high, style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
    }
}

@Composable
private fun ResetRow(onReset: () -> Unit) {
    val c = Rt.colors
    var confirm by remember { mutableStateOf(false) }
    var done by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth().padding(horizontal = 4.dp)) {
        if (confirm) {
            Text(stringResource(R.string.md_reset_confirm), style = MaterialTheme.typography.bodyMedium, color = c.textPrimary)
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                GlowButton(stringResource(R.string.md_reset_yes), { confirm = false; done = true; onReset() }, Modifier.testTag("resetYes"), color = c.danger, compact = true)
                GhostButton(stringResource(R.string.md_cancel), { confirm = false }, compact = true)
            }
        } else {
            GhostButton(stringResource(R.string.md_reset), { confirm = true; done = false }, Modifier.fillMaxWidth().testTag("reset"), icon = Icons.Rounded.RestartAlt, color = c.textSecondary)
            if (done) {
                Spacer(Modifier.height(6.dp))
                Text(stringResource(R.string.md_reset_done), style = MaterialTheme.typography.labelMedium, color = c.teal)
            }
        }
    }
}
