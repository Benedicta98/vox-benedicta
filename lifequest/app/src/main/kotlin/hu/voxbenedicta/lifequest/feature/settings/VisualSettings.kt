package hu.voxbenedicta.lifequest.feature.settings

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.settings.AppSettings
import hu.voxbenedicta.lifequest.domain.settings.VisualQuality
import hu.voxbenedicta.lifequest.feature.engage.labelRes
import hu.voxbenedicta.lifequest.ui.cosmos.engravedBrush
import hu.voxbenedicta.lifequest.ui.charts.metalTone
import hu.voxbenedicta.lifequest.ui.charts.starPoint
import hu.voxbenedicta.lifequest.ui.cosmos.CosmosBackdrop
import hu.voxbenedicta.lifequest.ui.cosmos.RelicShape
import hu.voxbenedicta.lifequest.ui.cosmos.emblemGlyph
import hu.voxbenedicta.lifequest.ui.cosmos.ornateFrame
import hu.voxbenedicta.lifequest.ui.theme.EyebrowStyle
import hu.voxbenedicta.lifequest.ui.theme.Rt

internal val VisualQuality.titleRes: Int
    get() = when (this) {
        VisualQuality.CINEMATIC -> R.string.vq_cinematic
        VisualQuality.ULTRA -> R.string.vq_ultra
        VisualQuality.HIGH -> R.string.vq_high
        VisualQuality.BALANCED -> R.string.vq_balanced
        VisualQuality.CALM -> R.string.vq_calm
    }

private val VisualQuality.subRes: Int
    get() = when (this) {
        VisualQuality.CINEMATIC -> R.string.vq_cinematic_sub
        VisualQuality.ULTRA -> R.string.vq_ultra_sub
        VisualQuality.HIGH -> R.string.vq_high_sub
        VisualQuality.BALANCED -> R.string.vq_balanced_sub
        VisualQuality.CALM -> R.string.vq_calm_sub
    }

/** Visual quality, depth, battery behaviour, motion and the world — with a live preview. */
@Composable
internal fun VisualExperienceContent(
    settings: AppSettings,
    update: ((AppSettings) -> AppSettings) -> Unit,
    onWorlds: () -> Unit,
) {
    val c = Rt.colors
    val world = Rt.world
    val fx = Rt.fx
    // The live sky of the current world, at the effective quality.
    Box(
        Modifier
            .fillMaxWidth()
            .height(136.dp)
            .clip(RelicShape(14.dp))
            .ornateFrame(world, c.isDark, 14.dp, accent = c.gold)
            .testTag("vq_preview"),
    ) {
        CosmosBackdrop(Modifier.fillMaxSize(), intensity = 0.9f)
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color.Transparent, c.backgroundDeep.copy(alpha = 0.55f)))))
        Column(Modifier.align(Alignment.BottomStart).padding(horizontal = 16.dp, vertical = 12.dp)) {
            Text(stringResource(R.string.vq_preview).uppercase(), style = EyebrowStyle, color = c.gold)
            Text(
                stringResource(world.theme.labelRes),
                style = MaterialTheme.typography.headlineSmall.copy(brush = engravedBrush()), maxLines = 1,
            )
        }
    }
    Label(stringResource(R.string.visual_quality))
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        VisualQuality.ORDERED.forEach { q ->
            QualityPlate(q, settings.visualQuality == q) { update { it.copy(visualQuality = q) } }
        }
    }
    if (fx.batteryReduced) {
        Text(stringResource(R.string.vq_battery_note), style = MaterialTheme.typography.bodySmall, color = c.teal)
    }
    Toggle(stringResource(R.string.setting_reduced_motion), stringResource(R.string.setting_reduced_motion_sub), settings.reducedMotion) { v -> update { it.copy(reducedMotion = v) } }
    Toggle(stringResource(R.string.setting_animations), stringResource(R.string.setting_animations_sub), settings.animationsEnabled, enabled = !settings.reducedMotion) { v -> update { it.copy(animationsEnabled = v) } }
    val moving = settings.animationsEnabled && !settings.reducedMotion
    Toggle(stringResource(R.string.setting_particles), null, settings.particlesEnabled, enabled = moving) { v -> update { it.copy(particlesEnabled = v) } }
    Toggle(stringResource(R.string.setting_light_effects), stringResource(R.string.setting_light_effects_sub), settings.lightEffects) { v -> update { it.copy(lightEffects = v) } }
    Toggle(stringResource(R.string.setting_parallax), stringResource(R.string.setting_parallax_sub), settings.parallaxEnabled, enabled = moving) { v -> update { it.copy(parallaxEnabled = v) } }
    Toggle(stringResource(R.string.setting_gyro), stringResource(R.string.setting_gyro_sub), settings.gyroParallax, enabled = moving) { v -> update { it.copy(gyroParallax = v) } }
    Toggle(stringResource(R.string.setting_battery), stringResource(R.string.setting_battery_sub), settings.reduceOnBatterySaver) { v -> update { it.copy(reduceOnBatterySaver = v) } }
    WorldEntry(onWorlds)
}

@Composable
private fun QualityPlate(q: VisualQuality, selected: Boolean, onClick: () -> Unit) {
    val c = Rt.colors
    val metal = metalTone(Rt.world, c)
    val shape = RelicShape(10.dp)
    Row(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(if (selected) c.gold.copy(alpha = 0.12f) else c.surfaceRaised.copy(alpha = 0.55f))
            .border(1.dp, if (selected) Brush.linearGradient(listOf(metal, c.gold.copy(alpha = 0.5f))) else Brush.linearGradient(listOf(c.outline, c.outline)), shape)
            .clickable(role = Role.RadioButton, onClick = onClick)
            .semantics { this.selected = selected }
            .padding(horizontal = 12.dp, vertical = 10.dp)
            .testTag("vq_${q.name}"),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Canvas(Modifier.size(34.dp)) {
            val col = if (selected) c.gold else c.textTertiary
            val stars = listOf(
                Offset(0.5f, 0.5f) to 0.13f, Offset(0.2f, 0.26f) to 0.06f, Offset(0.82f, 0.76f) to 0.07f,
                Offset(0.8f, 0.18f) to 0.045f, Offset(0.24f, 0.8f) to 0.05f,
            )
            when (q) {
                VisualQuality.CALM -> {
                    drawCircle(col, size.minDimension * 0.28f, Offset(size.width * 0.5f, size.height * 0.5f))
                    drawCircle(if (selected) c.surface.copy(alpha = 0.95f) else c.surfaceRaised, size.minDimension * 0.25f, Offset(size.width * 0.62f, size.height * 0.4f))
                }
                else -> {
                    val count = when (q) { VisualQuality.BALANCED -> 2; VisualQuality.HIGH -> 3; VisualQuality.ULTRA -> 4; else -> 5 }
                    if (q == VisualQuality.CINEMATIC) {
                        // Light rays behind the main star.
                        for (k in 0 until 6) {
                            val ang = k * Math.PI.toFloat() / 3f
                            drawLine(col.copy(alpha = 0.35f), Offset(size.width / 2, size.height / 2), Offset(size.width / 2 + kotlin.math.cos(ang) * size.width * 0.48f, size.height / 2 + kotlin.math.sin(ang) * size.height * 0.48f), strokeWidth = 1.2f)
                        }
                    }
                    stars.take(count).forEachIndexed { i, (o, r) ->
                        starPoint(Offset(size.width * o.x, size.height * o.y), size.minDimension * r, col, halo = (if (i == 0) 0.5f else 0.3f) * c.glow, spikes = i < 3)
                    }
                }
            }
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(stringResource(q.titleRes), style = MaterialTheme.typography.titleSmall, color = if (selected) c.textPrimary else c.textSecondary)
            Text(stringResource(q.subRes), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
        }
        if (selected) {
            val ornament = Rt.world.ornament
            Canvas(Modifier.size(14.dp)) { emblemGlyph(ornament, center, size.minDimension / 2f, c.gold) }
        }
    }
}

@Composable
private fun WorldEntry(onClick: () -> Unit) {
    val c = Rt.colors
    val world = Rt.world
    val shape = RelicShape(12.dp)
    Row(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(c.surfaceRaised.copy(alpha = 0.7f))
            .border(1.dp, Brush.linearGradient(listOf(metalTone(world, c), c.outline)), shape)
            .clickable(role = Role.Button, onClick = onClick)
            .padding(12.dp)
            .testTag("settings_worlds"),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            Modifier
                .size(46.dp)
                .clip(RelicShape(9.dp))
                .background(Brush.verticalGradient(world.sky))
                .background(Brush.radialGradient(listOf(world.nebula.last().copy(alpha = 0.55f), Color.Transparent))),
            contentAlignment = Alignment.Center,
        ) {
            Canvas(Modifier.size(18.dp)) { emblemGlyph(world.ornament, center, size.minDimension / 2f, world.metal[1]) }
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(stringResource(R.string.setting_world).uppercase(), style = EyebrowStyle, color = c.gold)
            Text(stringResource(world.theme.labelRes), style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
            Text(stringResource(R.string.setting_world_sub), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
        }
        Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, null, tint = c.textSecondary)
    }
}
