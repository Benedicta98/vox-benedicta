package hu.voxbenedicta.lifequest.ui.celebration

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.res.stringArrayResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.xp.Rank
import hu.voxbenedicta.lifequest.ui.AchievementView
import hu.voxbenedicta.lifequest.ui.achievementView
import hu.voxbenedicta.lifequest.ui.components.HexBadge
import hu.voxbenedicta.lifequest.ui.components.LevelEmblem
import hu.voxbenedicta.lifequest.ui.components.ProgressRing
import hu.voxbenedicta.lifequest.ui.rankRes
import hu.voxbenedicta.lifequest.ui.theme.EyebrowStyle
import hu.voxbenedicta.lifequest.ui.theme.IconCatalog
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.ui.theme.labelRes
import hu.voxbenedicta.lifequest.ui.theme.pips
import hu.voxbenedicta.lifequest.ui.theme.rarityColor
import hu.voxbenedicta.lifequest.util.SoundFx
import hu.voxbenedicta.lifequest.util.rememberHaptics
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import kotlin.random.Random

/**
 * All reward feedback: a floating XP toast (with a warm welcome-back line after a break)
 * and a queue of full-screen moments. Nothing here ever scolds.
 */
@Composable
fun BoxScope.CelebrationHost(events: SharedFlow<Celebration>) {
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    val queue = remember { mutableStateListOf<Celebration>() }
    var toast by remember { mutableStateOf<Celebration.XpGain?>(null) }
    var comebackLine by remember { mutableStateOf(0) }
    val haptics = rememberHaptics()
    val sounds = Rt.prefs.sounds
    val comebackLines = stringArrayResource(R.array.comeback_messages)

    LaunchedEffect(events, sounds) {
        events.collect { e ->
            when (e) {
                is Celebration.XpGain -> {
                    toast = e
                    if (e.comeback) comebackLine = Random.nextInt(comebackLines.size)
                    haptics.tick()
                    if (sounds) SoundFx.play(SoundFx.Kind.COMPLETE)
                }
                else -> queue.add(e)
            }
        }
    }
    LaunchedEffect(toast?.id) {
        if (toast != null) {
            delay(if (toast?.comeback == true) 3200 else 1800)
            toast = null
        }
    }

    AnimatedVisibility(
        visible = toast != null,
        modifier = Modifier.align(Alignment.TopCenter).statusBarsPadding().padding(top = 12.dp, start = 16.dp, end = 16.dp),
        enter = slideInVertically { -it } + fadeIn(),
        exit = slideOutVertically { -it } + fadeOut(),
    ) {
        val t = toast
        if (t != null) {
            val c = Rt.colors
            val branch = t.branchId?.let { state.branchById[it] }
            Column(
                Modifier
                    .clip(RoundedCornerShape(22.dp))
                    .background(Brush.horizontalGradient(listOf(c.surfaceHighest, c.surfaceRaised)))
                    .border(1.dp, c.gold.copy(alpha = 0.7f), RoundedCornerShape(22.dp))
                    .padding(horizontal = 16.dp, vertical = 9.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Rounded.AutoAwesome, null, tint = c.gold, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.size(8.dp))
                    Text(stringResource(R.string.xp_gain, t.xp), style = MaterialTheme.typography.titleSmall, color = c.gold)
                    if (branch != null) {
                        Spacer(Modifier.size(8.dp))
                        Icon(IconCatalog.of(branch.iconKey), null, tint = c.branchColor(branch.hue), modifier = Modifier.size(16.dp))
                        Spacer(Modifier.size(4.dp))
                        Text(branch.name, style = MaterialTheme.typography.labelMedium, color = c.textSecondary, maxLines = 1)
                    }
                }
                if (t.comeback) {
                    Text(comebackLines[comebackLine % comebackLines.size], style = MaterialTheme.typography.titleSmall, color = c.teal, textAlign = TextAlign.Center)
                }
            }
        }
    }

    val current = queue.firstOrNull()
    if (current != null) {
        LaunchedEffect(current.id) {
            haptics.confirm()
            if (sounds) SoundFx.play(if (current is Celebration.LevelUp) SoundFx.Kind.LEVEL_UP else SoundFx.Kind.MILESTONE)
            delay(if (current is Celebration.LevelUp) 4200 else 3400)
            queue.remove(current)
        }
        Overlay(current, onDismiss = { queue.remove(current) })
    }
}

@Composable
private fun Overlay(e: Celebration, onDismiss: () -> Unit) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    val animations = Rt.prefs.animations
    val appear = remember(e.id) { Animatable(if (animations) 0f else 1f) }
    LaunchedEffect(e.id) { if (animations) appear.animateTo(1f, spring(dampingRatio = 0.55f, stiffness = Spring.StiffnessLow)) }
    val ach: AchievementView? = (e as? Celebration.AchievementUnlocked)?.let { achievementView(it.key, state.custom) }
    val branch = (e as? Celebration.BranchLevelUp)?.let { state.branchById[it.branchId] }
    val accent = when (e) {
        is Celebration.LevelUp -> c.gold
        is Celebration.BranchLevelUp -> branch?.let { c.branchColor(it.hue) } ?: c.teal
        is Celebration.HabitMilestone -> c.teal
        is Celebration.AchievementUnlocked -> ach?.let { c.rarityColor(it.rarity) } ?: c.violet
        is Celebration.XpGain -> c.gold
    }
    Box(
        Modifier
            .fillMaxSize()
            .background(c.backgroundDeep.copy(alpha = 0.94f * appear.value.coerceIn(0f, 1f)))
            .clickable(remember { MutableInteractionSource() }, indication = null, onClick = onDismiss),
        contentAlignment = Alignment.Center,
    ) {
        if (animations) LightRays(accent, Modifier.size(420.dp))
        if (Rt.prefs.particles) ParticleBurst(e.id, listOf(accent, c.gold, c.violet, c.teal), Modifier.fillMaxSize())
        Column(
            Modifier.widthIn(max = 360.dp).padding(32.dp).scale(0.6f + 0.4f * appear.value),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            when (e) {
                is Celebration.LevelUp -> {
                    Text(stringResource(R.string.level_up).uppercase(), style = EyebrowStyle, color = c.gold)
                    LevelEmblem(e.level, size = 132.dp)
                    Text(stringResource(R.string.level_n, e.level), style = MaterialTheme.typography.headlineLarge, color = c.textPrimary, textAlign = TextAlign.Center)
                    Text(stringResource(Rank.forLevel(e.level).rankRes), style = MaterialTheme.typography.titleMedium, color = c.gold, textAlign = TextAlign.Center)
                    Text(stringResource(R.string.level_disclaimer), style = MaterialTheme.typography.bodySmall, color = c.textTertiary, textAlign = TextAlign.Center)
                }
                is Celebration.BranchLevelUp -> {
                    Text(stringResource(R.string.branch_level_up).uppercase(), style = EyebrowStyle, color = accent, textAlign = TextAlign.Center)
                    HexBadge(IconCatalog.of(branch?.iconKey), accent, size = 120.dp)
                    Text(branch?.name ?: "", style = MaterialTheme.typography.headlineMedium, color = c.textPrimary, textAlign = TextAlign.Center)
                    Text(stringResource(R.string.level_n, e.level), style = MaterialTheme.typography.titleMedium, color = accent)
                }
                is Celebration.HabitMilestone -> {
                    Text(stringResource(R.string.habit_milestone).uppercase(), style = EyebrowStyle, color = accent, textAlign = TextAlign.Center)
                    ProgressRing(1f, size = 132.dp, stroke = 10.dp, color = accent) {
                        Text("${e.count}", style = MaterialTheme.typography.displaySmall, color = c.textPrimary)
                    }
                    Text(e.title, style = MaterialTheme.typography.headlineSmall, color = c.textPrimary, textAlign = TextAlign.Center)
                    Text(stringResource(R.string.habit_milestone_text, e.count), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center)
                }
                is Celebration.AchievementUnlocked -> if (ach != null) {
                    Text(stringResource(R.string.achievement_unlocked).uppercase(), style = EyebrowStyle, color = accent)
                    Box(
                        Modifier.size(120.dp).clip(CircleShape)
                            .background(Brush.radialGradient(listOf(accent.copy(alpha = 0.45f), c.surfaceHighest)))
                            .border(3.dp, accent, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) { Icon(ach.icon, null, tint = Color.White, modifier = Modifier.size(56.dp)) }
                    Text(ach.title, style = MaterialTheme.typography.headlineMedium, color = c.textPrimary, textAlign = TextAlign.Center)
                    Text("${"◆".repeat(ach.rarity.pips)}  ${stringResource(ach.rarity.labelRes)}", style = MaterialTheme.typography.labelLarge, color = accent)
                    Text(ach.description, style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center)
                }
                is Celebration.XpGain -> {}
            }
            Spacer(Modifier.height(6.dp))
            Text(stringResource(R.string.tap_to_continue), style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
        }
    }
}

fun starPath(center: Offset, outer: Float, inner: Float, points: Int = 5): Path = Path().apply {
    for (k in 0 until points * 2) {
        val rad = if (k % 2 == 0) outer else inner
        val a = (PI / points * k - PI / 2).toFloat()
        val x = center.x + cos(a) * rad
        val y = center.y + sin(a) * rad
        if (k == 0) moveTo(x, y) else lineTo(x, y)
    }
    close()
}

@Composable
private fun LightRays(color: Color, modifier: Modifier) {
    val spin = remember { Animatable(0f) }
    LaunchedEffect(Unit) { spin.animateTo(360f, tween(14_000, easing = LinearEasing)) }
    Canvas(modifier) {
        rotate(spin.value) {
            val rays = 12
            for (i in 0 until rays) {
                val a = (2 * PI * i / rays).toFloat()
                val w = 0.11f
                val p = androidx.compose.ui.graphics.Path().apply {
                    moveTo(center.x, center.y)
                    lineTo(center.x + cos(a - w) * size.minDimension, center.y + sin(a - w) * size.minDimension)
                    lineTo(center.x + cos(a + w) * size.minDimension, center.y + sin(a + w) * size.minDimension)
                    close()
                }
                drawPath(p, Brush.radialGradient(listOf(color.copy(alpha = 0.22f), Color.Transparent), center = center, radius = size.minDimension / 2))
            }
        }
        drawCircle(Brush.radialGradient(listOf(color.copy(alpha = 0.35f), Color.Transparent)), radius = size.minDimension / 2.4f)
    }
}

private class Particle(val angle: Float, val speed: Float, val size: Float, val color: Color, val spin: Float, val star: Boolean)

/** Confetti-like burst of sparks: physics in closed form (no per-frame allocation). */
@Composable
fun ParticleBurst(key: Any, colors: List<Color>, modifier: Modifier) {
    val progress = remember(key) { Animatable(0f) }
    val particles = remember(key) {
        val rnd = Random(key.hashCode())
        List(70) {
            Particle(
                angle = rnd.nextFloat() * 2 * PI.toFloat(),
                speed = 0.35f + rnd.nextFloat() * 0.75f,
                size = 2.5f + rnd.nextFloat() * 5f,
                color = colors[rnd.nextInt(colors.size)],
                spin = rnd.nextFloat() * 6f,
                star = rnd.nextFloat() < 0.35f,
            )
        }
    }
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    LaunchedEffect(key) { scope.launch { progress.animateTo(1f, tween(1900, easing = FastOutSlowInEasing)) } }
    Canvas(modifier) {
        val t = progress.value
        if (t >= 1f) return@Canvas
        val origin = Offset(size.width / 2, size.height * 0.42f)
        val reach = size.minDimension * 0.75f
        for (p in particles) {
            val d = reach * p.speed * t
            val x = origin.x + cos(p.angle) * d
            val y = origin.y + sin(p.angle) * d + 0.5f * 900f * t * t * p.speed
            val alpha = (1f - t).coerceIn(0f, 1f)
            val s = p.size * density * (1f - 0.5f * t)
            if (p.star) {
                rotate(p.spin * 180f * t, Offset(x, y)) {
                    drawPath(starPath(Offset(x, y), s * 1.4f, s * 0.6f, 4), p.color.copy(alpha = alpha))
                }
            } else {
                drawCircle(p.color.copy(alpha = alpha), radius = s * 0.6f, center = Offset(x, y))
            }
        }
    }
}
