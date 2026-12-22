package hu.voxbenedicta.repertoire.feature.worlds

import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.engage.UnlockKind
import hu.voxbenedicta.repertoire.domain.engage.Unlockable
import hu.voxbenedicta.repertoire.feature.engage.descriptionRes
import hu.voxbenedicta.repertoire.feature.engage.labelRes
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.Pill
import hu.voxbenedicta.repertoire.ui.cosmos.CosmicClock
import hu.voxbenedicta.repertoire.ui.cosmos.CosmosBackdrop
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.cosmos.LocalFx
import hu.voxbenedicta.repertoire.ui.cosmos.LocalParallax
import hu.voxbenedicta.repertoire.ui.cosmos.LocalWorld
import hu.voxbenedicta.repertoire.ui.cosmos.Parallax
import hu.voxbenedicta.repertoire.ui.cosmos.RelicShape
import hu.voxbenedicta.repertoire.ui.cosmos.WorldStyle
import hu.voxbenedicta.repertoire.ui.cosmos.Worlds
import hu.voxbenedicta.repertoire.ui.cosmos.emblemGlyph
import hu.voxbenedicta.repertoire.ui.cosmos.ornateFrame
import hu.voxbenedicta.repertoire.ui.space.spacePossible
import hu.voxbenedicta.repertoire.ui.theme.LocalRtColors
import hu.voxbenedicta.repertoire.ui.theme.MonumentalStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.titleRes
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.abs

/**
 * The seven worlds as living windows. Only the world in the middle of the screen moves;
 * locked worlds show exactly what opens them. Entering a world crossfades the whole app.
 */
@Composable
fun WorldGalleryScreen(navigator: Navigator) {
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    val current = Unlockable.parse(UnlockKind.THEME, overview.settings.themeKey)
    val level = overview.level.level
    val state = rememberLazyListState()
    val focused by remember {
        derivedStateOf {
            val info = state.layoutInfo
            val mid = (info.viewportStartOffset + info.viewportEndOffset) / 2
            info.visibleItemsInfo.filter { it.index > 0 }.minByOrNull { abs(it.offset + it.size / 2 - mid) }?.index?.minus(1) ?: 0
        }
    }
    val veil = remember { Animatable(0f) }
    var veilColor by remember { mutableStateOf(Color.Black) }
    val scope = rememberCoroutineScope()
    val animations = Rt.prefs.animations

    Box(Modifier.fillMaxSize()) {
        LazyColumn(Modifier.fillMaxSize(), state = state, contentPadding = PaddingValues(bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            item { DetailTopBar(stringResource(R.string.worlds_title), onBack = { navigator.back() }, subtitle = stringResource(R.string.worlds_eyebrow)) }
            itemsIndexed(Worlds.ALL, key = { _, w -> w.theme.key }) { i, w ->
                val unlocked = w.theme.isUnlocked(level, overview.unlockedKeys)
                WorldPanel(
                    world = w, focused = i == focused, active = w.theme == current, unlocked = unlocked, level = level, onVisit = { navigator.visit() },
                    modifier = Modifier.padding(horizontal = 16.dp).testTag("world_${w.theme.key}"),
                ) {
                    scope.launch {
                        if (animations) {
                            veilColor = w.sky.first()
                            veil.animateTo(1f, tween(280))
                        }
                        container.settings.update { it.copy(themeKey = w.theme.key) }
                        if (animations) {
                            delay(140)
                            veil.animateTo(0f, tween(620))
                        }
                    }
                }
            }
        }
        if (veil.value > 0f) Box(Modifier.fillMaxSize().background(veilColor.copy(alpha = veil.value)))
    }
}

@Composable
private fun WorldPanel(world: WorldStyle, focused: Boolean, active: Boolean, unlocked: Boolean, level: Int, modifier: Modifier = Modifier, onVisit: () -> Unit = {}, onEnter: () -> Unit) {
    val dark = Rt.colors.isDark
    val colors = if (dark) world.dark else world.light()
    val fx = Rt.fx
    val frozen = remember { CosmicClock(mutableFloatStateOf(6f)) }
    val panelFx = if (focused) fx else fx.copy(motion = false, particles = 0, shimmer = false)
    val parallax = remember { Parallax() }
    CompositionLocalProvider(
        LocalWorld provides world,
        LocalRtColors provides colors,
        LocalFx provides panelFx,
        LocalCosmicClock provides (if (focused) LocalCosmicClock.current else frozen),
        LocalParallax provides parallax,
    ) {
        val shape = RelicShape(20.dp)
        Box(
            modifier.fillMaxWidth().height(318.dp).clip(shape)
                .ornateFrame(world, dark, 20.dp, accent = colors.worldAccent, emphasis = if (active) 1.5f else 1f),
        ) {
            CosmosBackdrop(Modifier.fillMaxSize(), intensity = if (unlocked) 0.95f else 0.6f) {
                if (!unlocked) Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = if (dark) 0.35f else 0.2f)))
                Column(
                    Modifier.align(Alignment.BottomStart).fillMaxWidth()
                        .background(Brush.verticalGradient(0f to Color.Transparent, (if (dark) 0.5f else 0.34f) to colors.background.copy(alpha = if (dark) 0.82f else 0.88f), 1f to colors.background.copy(alpha = 0.95f)))
                        .padding(start = 20.dp, end = 20.dp, top = 36.dp, bottom = 18.dp),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        val metal = if (dark) world.metal else world.metalLight
                        Canvas(Modifier.size(18.dp)) { emblemGlyph(world.ornament, Offset(size.width / 2, size.height / 2), size.width * 0.45f, metal[1]) }
                        Spacer(Modifier.width(8.dp))
                        FitText(
                            stringResource(world.theme.labelRes), MonumentalStyle.copy(fontSize = MonumentalStyle.fontSize * 0.8f, brush = Brush.linearGradient(metal)),
                            colors.textPrimary, Modifier.weight(1f), maxLines = 1, minScale = 0.6f,
                        )
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(stringResource(world.theme.descriptionRes), style = MaterialTheme.typography.bodySmall, color = colors.textSecondary)
                    Spacer(Modifier.height(12.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Row(horizontalArrangement = Arrangement.spacedBy(5.dp), modifier = Modifier.weight(1f)) {
                            listOf(world.sky.first(), world.nebula[1], world.nebula[2], world.metal[1], world.dark.worldAccent).forEach { col ->
                                Box(Modifier.size(14.dp).clip(RelicShape(4.dp)).background(col))
                            }
                        }
                        when {
                            // The world the app stands in can be walked through.
                            active && fx.space && spacePossible() -> GlowButton(stringResource(R.string.visit_enter), onClick = onVisit, icon = RtIcons.Compass, color = colors.gold, compact = true, modifier = Modifier.testTag("world_visit"))
                            active -> Pill(stringResource(R.string.world_active), colors.gold, icon = RtIcons.Check)
                            unlocked -> GlowButton(stringResource(R.string.world_enter), onClick = onEnter, color = colors.gold, compact = true)
                            else -> Icon(RtIcons.Lock, null, tint = colors.textSecondary, modifier = Modifier.size(20.dp))
                        }
                    }
                    if (!unlocked) {
                        Spacer(Modifier.height(8.dp))
                        val u = world.theme
                        val ach = u.requiredAchievement
                        Text(
                            if (ach != null) stringResource(R.string.world_locked_achievement, stringResource(ach.titleRes))
                            else stringResource(R.string.world_locked_level, u.requiredLevel, level),
                            style = MaterialTheme.typography.labelMedium, color = colors.textSecondary,
                        )
                        if (ach == null) {
                            Spacer(Modifier.height(6.dp))
                            val f = (level.toFloat() / u.requiredLevel).coerceIn(0f, 1f)
                            Canvas(Modifier.fillMaxWidth().height(6.dp)) {
                                val y = size.height / 2
                                drawLine(colors.outline, Offset(0f, y), Offset(size.width, y), strokeWidth = size.height, cap = StrokeCap.Round)
                                drawLine(colors.gold, Offset(0f, y), Offset(size.width * f.coerceAtLeast(0.03f), y), strokeWidth = size.height, cap = StrokeCap.Round)
                            }
                        }
                    }
                }
            }
        }
    }
}
