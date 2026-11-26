package hu.voxbenedicta.repertoire.ui.celebration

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
import androidx.compose.runtime.mutableIntStateOf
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
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.xp.LevelTier
import hu.voxbenedicta.repertoire.ui.color
import hu.voxbenedicta.repertoire.ui.components.LevelEmblem
import hu.voxbenedicta.repertoire.ui.components.ProgressRing
import hu.voxbenedicta.repertoire.ui.description
import hu.voxbenedicta.repertoire.ui.icon
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.titleRes
import hu.voxbenedicta.repertoire.ui.labelRes
import hu.voxbenedicta.repertoire.util.rememberHaptics
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import kotlin.random.Random

/**
 * Hosts all reward feedback: a floating "+XP" toast and a queue of full-screen
 * celebrations (milestones, achievements, level-ups). Nothing here ever scolds.
 */
@Composable
fun BoxScope.CelebrationHost(events: SharedFlow<Celebration>) {
    val queue = remember { mutableStateListOf<Celebration>() }
    var xpToast by remember { mutableStateOf<Pair<Long, Int>?>(null) }
    var xpAccumulated by remember { mutableIntStateOf(0) }
    val haptics = rememberHaptics()

    LaunchedEffect(events) {
        events.collect { e ->
            when (e) {
                is Celebration.XpGain -> {
                    xpAccumulated = if (xpToast != null) xpAccumulated + e.xp else e.xp
                    xpToast = e.id to xpAccumulated
                }
                else -> queue.add(e)
            }
        }
    }
    LaunchedEffect(xpToast?.first) {
        if (xpToast != null) {
            delay(1600)
            xpToast = null
            xpAccumulated = 0
        }
    }

    AnimatedVisibility(
        visible = xpToast != null,
        modifier = Modifier.align(Alignment.TopCenter).statusBarsPadding().padding(top = 12.dp),
        enter = slideInVertically { -it } + fadeIn(),
        exit = slideOutVertically { -it } + fadeOut(),
    ) {
        XpToast(xpAccumulated)
    }

    val current = queue.firstOrNull()
    val sounds = hu.voxbenedicta.repertoire.ui.theme.Rt.prefs.sounds
    if (current != null) {
        LaunchedEffect(current.id) {
            haptics.confirm()
            if (sounds) {
                hu.voxbenedicta.repertoire.util.SoundFx.play(
                    if (current is Celebration.LevelUp) hu.voxbenedicta.repertoire.util.SoundFx.Kind.LEVEL_UP else hu.voxbenedicta.repertoire.util.SoundFx.Kind.MILESTONE,
                )
            }
            delay(if (current is Celebration.LevelUp) 4200 else 3400)
            queue.remove(current)
        }
        CelebrationOverlay(current, onDismiss = { queue.remove(current) })
    }
}

@Composable
private fun XpToast(xp: Int) {
    val c = Rt.colors
    Row(
        Modifier
            .clip(RoundedCornerShape(50))
            .background(Brush.horizontalGradient(listOf(c.surfaceHighest, c.surfaceRaised)))
            .border(1.dp, c.gold.copy(alpha = 0.7f), RoundedCornerShape(50))
            .padding(horizontal = 16.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Icons.Rounded.AutoAwesome, null, tint = c.gold, modifier = Modifier.size(18.dp))
        Spacer(Modifier.size(8.dp))
        Text(stringResource(R.string.xp_gain, xp), style = MaterialTheme.typography.titleSmall, color = c.gold)
    }
}

@Composable
private fun CelebrationOverlay(e: Celebration, onDismiss: () -> Unit) {
    val c = Rt.colors
    val animations = Rt.prefs.animations
    val appear = remember(e.id) { Animatable(if (animations) 0f else 1f) }
    LaunchedEffect(e.id) { if (animations) appear.animateTo(1f, spring(dampingRatio = 0.55f, stiffness = Spring.StiffnessLow)) }
    Box(
        Modifier
            .fillMaxSize()
            .background(c.backgroundDeep.copy(alpha = 0.94f * appear.value.coerceIn(0f, 1f)))
            .clickable(remember { MutableInteractionSource() }, indication = null, onClick = onDismiss),
        contentAlignment = Alignment.Center,
    ) {
        val accent = when (e) {
            is Celebration.LevelUp -> c.gold
            is Celebration.Milestone -> if (e.threshold == 100) c.stateStable else c.teal
            is Celebration.AchievementUnlocked -> e.achievement.color(c)
            is Celebration.XpGain -> c.gold
        }
        if (animations) LightRays(accent, Modifier.size(420.dp))
        if (Rt.prefs.particles) ParticleBurst(e.id, listOf(accent, c.gold, c.violet, c.teal), Modifier.fillMaxSize())
        Column(
            Modifier
                .widthIn(max = 360.dp)
                .padding(32.dp)
                .scale(0.6f + 0.4f * appear.value),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            when (e) {
                is Celebration.LevelUp -> {
                    Text(stringResource(R.string.level_up).uppercase(), style = EyebrowStyle, color = c.gold)
                    LevelEmblem(e.level, size = 132.dp)
                    Text(stringResource(R.string.level_n, e.level), style = MaterialTheme.typography.headlineLarge, color = c.textPrimary)
                    Text(stringResource(LevelTier.forLevel(e.level).titleRes), style = MaterialTheme.typography.titleMedium, color = c.gold)
                    Text(
                        stringResource(R.string.level_disclaimer), style = MaterialTheme.typography.bodySmall,
                        color = c.textTertiary, textAlign = TextAlign.Center,
                    )
                }
                is Celebration.Milestone -> {
                    Text(stringResource(R.string.milestone_reached).uppercase(), style = EyebrowStyle, color = accent)
                    ProgressRing(e.threshold / 100f, size = 132.dp, stroke = 10.dp, color = accent) {
                        Text("${e.threshold}%", style = MaterialTheme.typography.displaySmall, color = c.textPrimary)
                    }
                    Text(e.composer, style = MaterialTheme.typography.titleMedium, color = accent, textAlign = TextAlign.Center)
                    Text(e.title, style = MaterialTheme.typography.headlineSmall, color = c.textPrimary, textAlign = TextAlign.Center)
                    Text(
                        stringResource(if (e.threshold == 100) R.string.milestone_complete_text else R.string.milestone_text),
                        style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center,
                    )
                }
                is Celebration.AchievementUnlocked -> {
                    Text(stringResource(R.string.achievement_unlocked).uppercase(), style = EyebrowStyle, color = accent)
                    hu.voxbenedicta.repertoire.ui.AchievementMedallion(e.achievement, unlocked = true, size = 132.dp)
                    Text(stringResource(e.achievement.rarity.labelRes).uppercase(), style = EyebrowStyle, color = e.achievement.rarity.color(c))
                    Text(stringResource(e.achievement.titleRes), style = MaterialTheme.typography.headlineMedium, color = c.textPrimary, textAlign = TextAlign.Center)
                    Text(e.achievement.description(), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center)
                }
                is Celebration.XpGain -> {}
            }
            Spacer(Modifier.height(6.dp))
            Text(stringResource(R.string.tap_to_continue), style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
        }
    }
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
                    drawPath(hu.voxbenedicta.repertoire.ui.barmap.starPath(Offset(x, y), s * 1.4f, s * 0.6f, 4), p.color.copy(alpha = alpha))
                }
            } else {
                drawCircle(p.color.copy(alpha = alpha), radius = s * 0.6f, center = Offset(x, y))
            }
        }
    }
}
