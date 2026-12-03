package hu.voxbenedicta.repertoire.ui.celebration

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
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
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import hu.voxbenedicta.repertoire.domain.settings.VisualQuality
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.cosmos.RelicShape
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.cosmos.ornateFrame
import hu.voxbenedicta.repertoire.ui.theme.Cinzel
import hu.voxbenedicta.repertoire.ui.theme.EngravedEyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.MonumentalStyle
import hu.voxbenedicta.repertoire.ui.theme.NumeralStyle
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.xp.LevelTier
import hu.voxbenedicta.repertoire.ui.description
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
            if (current is Celebration.LevelUp) haptics.ceremony() else haptics.confirm()
            if (sounds) {
                hu.voxbenedicta.repertoire.util.SoundFx.play(
                    if (current is Celebration.LevelUp) hu.voxbenedicta.repertoire.util.SoundFx.Kind.LEVEL_UP else hu.voxbenedicta.repertoire.util.SoundFx.Kind.MILESTONE,
                )
            }
            delay(if (current is Celebration.LevelUp) 3800 else 3000)
            queue.remove(current)
        }
        CelebrationOverlay(current, onDismiss = { queue.remove(current) })
    }
}

@Composable
private fun XpToast(xp: Int) {
    val c = Rt.colors
    val world = Rt.world
    val shape = remember { RelicShape(12.dp) }
    Row(
        Modifier
            .clip(shape)
            .background(Brush.verticalGradient(listOf(c.surfaceHighest.copy(alpha = 0.96f), c.surface.copy(alpha = 0.96f))))
            .ornateFrame(world, c.isDark, 12.dp, accent = c.gold, emphasis = 0.9f, ornaments = false)
            .padding(horizontal = 18.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(RtIcons.Sparkle, null, tint = c.gold, modifier = Modifier.size(18.dp))
        Spacer(Modifier.size(8.dp))
        Text(stringResource(R.string.xp_gain, xp), style = NumeralStyle.copy(fontSize = 17.sp, lineHeight = 20.sp), color = c.gold)
    }
}

/** Staged appearance of a line of the ceremony: fades and rises in between [a] and [b] of [f]. */
private fun Modifier.reveal(f: () -> Float, a: Float, b: Float): Modifier = graphicsLayer {
    val k = span(f(), a, b)
    alpha = k
    translationY = (1f - k) * 8.dp.toPx()
}

/**
 * A short ceremonial moment over the app: the level crest forming, a milestone seal filling
 * or a trophy rising in its beam, inside slowly turning rays. Any tap dismisses it at once
 * and it leaves on its own after a few seconds. Calm quality: a simple fade, fully formed;
 * no motion at all: shown at once.
 */
@Composable
internal fun CelebrationOverlay(e: Celebration, onDismiss: () -> Unit) {
    val c = Rt.colors
    val animations = Rt.prefs.animations
    val ceremonial = animations && Rt.fx.staging >= hu.voxbenedicta.repertoire.ui.cosmos.Staging.FULL
    val appear = remember(e.id) { Animatable(if (animations) 0f else 1f) }
    val form = remember(e.id) { Animatable(if (ceremonial) 0f else 1f) }
    LaunchedEffect(e.id) {
        if (animations) {
            launch { appear.animateTo(1f, tween(if (ceremonial) 320 else 480)) }
            if (ceremonial) form.animateTo(1f, tween(1600, easing = LinearOutSlowInEasing))
        }
    }
    val f = { form.value }
    val accent = when (e) {
        is Celebration.LevelUp -> c.gold
        is Celebration.Milestone -> if (e.threshold == 100) c.stateStable else c.teal
        is Celebration.AchievementUnlocked -> rarityGlow(e.achievement.rarity, c, 0.2f)
        is Celebration.XpGain -> c.gold
    }
    Box(
        Modifier
            .fillMaxSize()
            .testTag("celebration")
            .graphicsLayer { alpha = appear.value }
            .drawBehind {
                drawRect(c.backgroundDeep.copy(alpha = 0.8f))
                drawRect(Brush.radialGradient(listOf(Color.Transparent, c.backgroundDeep.copy(alpha = 0.55f)), Offset(size.width / 2, size.height * 0.45f), size.maxDimension * 0.7f))
            }
            .clickable(remember { MutableInteractionSource() }, indication = null, onClick = onDismiss),
        contentAlignment = Alignment.Center,
    ) {
        CeremonyHalo(accent, Modifier.size(440.dp), strength = if (ceremonial) span(form.value, 0.05f, 0.6f) else 0.75f, rays = e !is Celebration.Milestone || e.threshold == 100)
        if (ceremonial && Rt.prefs.particles) ParticleBurst(e.id, listOf(accent, c.gold, lerp(accent, Color.White, 0.5f)), Modifier.fillMaxSize())
        Column(
            Modifier.widthIn(max = 360.dp).padding(horizontal = 28.dp, vertical = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            when (e) {
                is Celebration.LevelUp -> {
                    EyebrowLine(stringResource(R.string.level_up), color = c.gold, centered = true)
                    Spacer(Modifier.height(10.dp))
                    LevelCrest(e.level, size = 184.dp, forming = form.value)
                    Spacer(Modifier.height(10.dp))
                    FitText(stringResource(R.string.level_n, e.level), MonumentalStyle.copy(fontSize = 28.sp), c.textPrimary, Modifier.reveal(f, 0.6f, 0.85f), maxLines = 1, textAlign = TextAlign.Center)
                    Text(
                        stringResource(LevelTier.forLevel(e.level).titleRes), style = MaterialTheme.typography.titleMedium, color = c.gold,
                        textAlign = TextAlign.Center, modifier = Modifier.reveal(f, 0.7f, 0.92f),
                    )
                    Spacer(Modifier.height(8.dp))
                    Text(
                        stringResource(R.string.level_disclaimer), style = MaterialTheme.typography.bodySmall,
                        color = c.textTertiary, textAlign = TextAlign.Center, modifier = Modifier.reveal(f, 0.8f, 1f),
                    )
                }
                is Celebration.Milestone -> {
                    EyebrowLine(stringResource(R.string.milestone_reached), color = accent, centered = true)
                    Spacer(Modifier.height(12.dp))
                    MilestoneSeal(e.threshold, accent, size = 160.dp, forming = form.value)
                    Spacer(Modifier.height(12.dp))
                    Text(e.composer, style = MaterialTheme.typography.titleSmall, color = accent, textAlign = TextAlign.Center, modifier = Modifier.reveal(f, 0.45f, 0.75f))
                    FitText(e.title, MaterialTheme.typography.titleLarge.copy(fontFamily = Cinzel), c.textPrimary, Modifier.reveal(f, 0.5f, 0.8f), maxLines = 2, textAlign = TextAlign.Center)
                    Spacer(Modifier.height(6.dp))
                    Text(
                        stringResource(if (e.threshold == 100) R.string.milestone_complete_text else R.string.milestone_text),
                        style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center, modifier = Modifier.reveal(f, 0.65f, 0.95f),
                    )
                }
                is Celebration.AchievementUnlocked -> {
                    EyebrowLine(stringResource(R.string.achievement_unlocked), color = c.textSecondary, centered = true)
                    Spacer(Modifier.height(2.dp))
                    Text(stringResource(e.achievement.rarity.labelRes).uppercase(), style = EngravedEyebrowStyle, color = accent, textAlign = TextAlign.Center)
                    TrophyPedestal(e.achievement, size = 204.dp, reveal = span(form.value, 0f, 0.9f))
                    FitText(stringResource(e.achievement.titleRes), MonumentalStyle.copy(fontSize = 24.sp, lineHeight = 30.sp), c.textPrimary, Modifier.reveal(f, 0.55f, 0.8f), maxLines = 2, textAlign = TextAlign.Center)
                    Spacer(Modifier.height(6.dp))
                    Text(e.achievement.description(), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center, modifier = Modifier.reveal(f, 0.65f, 0.95f))
                }
                is Celebration.XpGain -> {}
            }
            Spacer(Modifier.height(16.dp))
            Text(stringResource(R.string.tap_to_continue), style = MaterialTheme.typography.labelSmall, color = c.textTertiary, modifier = Modifier.reveal(f, 0.85f, 1f))
        }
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
