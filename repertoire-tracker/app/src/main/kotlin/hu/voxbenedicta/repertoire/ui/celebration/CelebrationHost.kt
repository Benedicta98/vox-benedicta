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
import androidx.compose.foundation.layout.width
import androidx.compose.ui.geometry.isSpecified
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.collectAsState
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
import hu.voxbenedicta.repertoire.ui.cards.cardSpec
import hu.voxbenedicta.repertoire.util.SoundFx
import hu.voxbenedicta.repertoire.domain.xp.Ascension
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
    var ribbon by remember { mutableStateOf<XpRibbonState?>(null) }
    var lastRibbon by remember { mutableStateOf<XpRibbonState?>(null) }
    val arrival = remember { Animatable(0f) }
    val scope = rememberCoroutineScope()
    val haptics = rememberHaptics()
    val flying = Rt.fx.bursts && Rt.prefs.animations

    LaunchedEffect(events) {
        events.collect { e ->
            when (e) {
                is Celebration.XpGain -> {
                    val prev = ribbon
                    val next = XpRibbonState(
                        key = e.id,
                        started = prev?.started ?: e.id,
                        xp = (prev?.xp ?: 0) + e.xp,
                        levelFrom = if (prev != null && prev.levelFrom >= 0f && e.levelFrom >= prev.levelFrom) prev.levelFrom else e.levelFrom,
                        levelTo = e.levelTo,
                        glint = PieceGlint.merge(prev?.glint, e.glint),
                    )
                    ribbon = next
                    lastRibbon = next
                    XpFlights.xpEarned()
                }
                else -> queue.add(e)
            }
        }
    }
    LaunchedEffect(ribbon?.key) {
        if (ribbon != null) {
            delay(1900)
            ribbon = null
        }
    }

    var anchor by remember { mutableStateOf(Offset.Unspecified) }
    AnimatedVisibility(
        visible = ribbon != null,
        modifier = Modifier.align(Alignment.TopCenter).statusBarsPadding().padding(top = 12.dp),
        enter = slideInVertically { -it } + fadeIn(),
        exit = slideOutVertically { -it } + fadeOut(),
    ) {
        lastRibbon?.let { XpRibbon(it, flying, { arrival.value }, onAnchor = { a -> anchor = a }) }
    }

    if (flying) {
        val flight by XpFlights.flights.collectAsState()
        flight?.let { f ->
            XpFlightLayer(
                f, target = { anchor },
                onArrive = {
                    scope.launch {
                        arrival.snapTo(1f)
                        arrival.animateTo(0f, tween(900, easing = LinearOutSlowInEasing))
                    }
                },
                onDone = { XpFlights.clear() },
            )
        }
    }

    val current = queue.firstOrNull()
    val container = hu.voxbenedicta.repertoire.LocalAppContainer.current
    if (current != null) {
        LaunchedEffect(current.id) {
            when (current) {
                is Celebration.LevelUp -> when (current.ascension) {
                    Ascension.LEVEL -> { haptics.levelUp(0); SoundFx.play(SoundFx.Kind.LEVEL_UP) }
                    Ascension.RANK -> { haptics.levelUp(1); SoundFx.play(SoundFx.Kind.RANK_UP) }
                    Ascension.LEGENDARY -> { haptics.levelUp(2); SoundFx.play(SoundFx.Kind.LEGENDARY) }
                }
                is Celebration.CardEvolved -> { haptics.cardEvolve(); SoundFx.play(SoundFx.Kind.RARITY) }
                // The world's entrance and a piece's finale play their own sound and haptic at
                // their climax, and wait for the musician.
                is Celebration.WorldUnlocked, is Celebration.PieceCompleted -> return@LaunchedEffect
                is Celebration.AchievementUnlocked -> { haptics.confirm(); SoundFx.play(SoundFx.Kind.TROPHY) }
                else -> { haptics.confirm(); SoundFx.play(SoundFx.Kind.MILESTONE) }
            }
            delay(ceremonyMillis(current))
            queue.remove(current)
        }
        if (current is Celebration.WorldUnlocked) {
            WorldUnlockCinematic(
                current,
                onEnter = {
                    container.appScope.launch { container.settings.update { it.copy(themeKey = current.world.key) } }
                    queue.remove(current)
                },
                onLater = { queue.remove(current) },
            )
        } else if (current is Celebration.PieceCompleted) {
            PieceFinale(current, onClose = { queue.remove(current) })
        } else {
            CelebrationOverlay(current, onDismiss = { queue.remove(current) })
        }
    }
}

/** How long a ceremony stays when it is not dismissed (a tap always ends it at once). */
internal fun ceremonyMillis(e: Celebration): Long = when (e) {
    is Celebration.LevelUp -> when (e.ascension) {
        Ascension.LEVEL -> 3800
        Ascension.RANK -> 4800
        Ascension.LEGENDARY -> 5800
    }
    is Celebration.CardEvolved -> 4800
    is Celebration.WorldUnlocked, is Celebration.PieceCompleted -> Long.MAX_VALUE
    else -> 3000
}

/** What the "+XP" ribbon shows; several quick gains add up into one ribbon. */
internal class XpRibbonState(
    val key: Long,
    val started: Long,
    val xp: Int,
    val levelFrom: Float,
    val levelTo: Float,
    val glint: PieceGlint?,
)

/**
 * The "+XP" ribbon: the piece's small constellation, the XP and the level bar. When light
 * flies in from the map the bar fills as it lands and the stars that gained light flare.
 */
@Composable
private fun XpRibbon(state: XpRibbonState, flying: Boolean, arrival: () -> Float, onAnchor: (Offset) -> Unit) {
    val c = Rt.colors
    val world = Rt.world
    val shape = remember { RelicShape(12.dp) }
    val animations = Rt.prefs.animations
    // Stars brighten once per ribbon; the level bar follows every further gain from where it is.
    val grow = remember(state.started) { Animatable(if (animations) 0f else 1f) }
    val fill = remember(state.started) { Animatable(if (animations) state.levelFrom.coerceAtLeast(0f) else state.levelTo) }
    LaunchedEffect(state.key) {
        if (animations) {
            delay(if (flying) 520 else 160)
            launch { grow.animateTo(1f, tween(820, easing = FastOutSlowInEasing)) }
            if (state.levelTo >= 0f) fill.animateTo(state.levelTo, tween(820, easing = FastOutSlowInEasing))
        } else {
            grow.snapTo(1f)
            if (state.levelTo >= 0f) fill.snapTo(state.levelTo)
        }
    }
    Row(
        Modifier
            .testTag("xp_ribbon")
            .clip(shape)
            .background(Brush.verticalGradient(listOf(c.surfaceHighest.copy(alpha = 0.96f), c.surface.copy(alpha = 0.96f))))
            .ornateFrame(world, c.isDark, 12.dp, accent = c.gold, emphasis = 0.9f, ornaments = false)
            .padding(start = 12.dp, end = 18.dp, top = 7.dp, bottom = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        val glint = state.glint
        Box(
            Modifier.size(34.dp).onGloballyPositioned { onAnchor(it.boundsInRoot().center) },
            contentAlignment = Alignment.Center,
        ) {
            if (glint != null) {
                GlintConstellation(glint, { grow.value }, arrival, Modifier.fillMaxSize())
            } else {
                Icon(RtIcons.Sparkle, null, tint = c.gold, modifier = Modifier.size(18.dp))
            }
        }
        Spacer(Modifier.size(10.dp))
        Column {
            Text(stringResource(R.string.xp_gain, state.xp), style = NumeralStyle.copy(fontSize = 17.sp, lineHeight = 20.sp), color = c.gold)
            if (state.levelTo >= 0f) {
                Spacer(Modifier.height(4.dp))
                LevelBar({ fill.value }, arrival, Modifier.width(112.dp).height(5.dp))
            }
        }
    }
}

/** The level bar of the ribbon at [fill] of the level; a bright head rides its edge and flares as light lands. */
@Composable
private fun LevelBar(fill: () -> Float, arrival: () -> Float, modifier: Modifier) {
    val c = Rt.colors
    Canvas(modifier) {
        val h = size.height
        val r = androidx.compose.ui.geometry.CornerRadius(h / 2)
        drawRoundRect(c.textTertiary.copy(alpha = 0.22f), cornerRadius = r)
        val f = fill().coerceIn(0f, 1f)
        if (f > 0f) {
            val w = (size.width * f).coerceAtLeast(h)
            drawRoundRect(
                Brush.horizontalGradient(listOf(lerp(c.gold, Color.Black, 0.15f), c.gold, lerp(c.gold, Color.White, 0.45f)), 0f, w),
                size = androidx.compose.ui.geometry.Size(w, h), cornerRadius = r,
            )
            val a = arrival()
            val head = Offset(w - h / 2, h / 2)
            drawCircle(Color.White.copy(alpha = 0.55f + 0.45f * a), radius = h * (0.55f + 0.6f * a), center = head)
            if (a > 0f) drawCircle(c.gold.copy(alpha = 0.35f * a), radius = h * 2.4f * a + h, center = head)
        }
    }
}

/**
 * The piece's small constellation: stars as bright as their stretch of the piece is learned;
 * the ones that just gained light flare when the XP lands.
 */
@Composable
private fun GlintConstellation(glint: PieceGlint, grow: () -> Float, arrival: () -> Float, modifier: Modifier) {
    val c = Rt.colors
    val points = remember(glint.seed, glint.stars) {
        hu.voxbenedicta.repertoire.ui.universe.UniverseLayoutEngine.figure(glint.seed, glint.stars, 1f)
    }
    val ignited = remember(glint) { glint.ignited().toHashSet() }
    Canvas(modifier) {
        val scale = size.minDimension / 2f * 0.98f
        val cx = size.width / 2
        val cy = size.height / 2
        fun at(i: Int) = Offset(cx + points[2 * i] * scale, cy + points[2 * i + 1] * scale)
        val g = grow()
        val a = arrival()
        for (i in 0 until glint.stars - 1) {
            drawLine(c.gold.copy(alpha = 0.22f), at(i), at(i + 1), strokeWidth = 0.8f)
        }
        val base = 1.1.dp.toPx()
        for (i in 0 until glint.stars) {
            val b = glint.before[i] + (glint.after[i] - glint.before[i]) * g
            val p = at(i)
            val star = lerp(c.textTertiary, c.gold, (b * 1.2f).coerceAtMost(1f))
            if (i in ignited) {
                val flare = (0.35f + 0.65f * a) * (0.4f + 0.6f * g)
                drawCircle(c.gold.copy(alpha = 0.28f * flare), radius = base * (2.4f + 3.2f * a), center = p)
                val len = base * (2.2f + 3.8f * a)
                drawLine(Color.White.copy(alpha = 0.7f * flare), Offset(p.x - len, p.y), Offset(p.x + len, p.y), strokeWidth = 0.9f)
                drawLine(Color.White.copy(alpha = 0.7f * flare), Offset(p.x, p.y - len), Offset(p.x, p.y + len), strokeWidth = 0.9f)
            }
            drawCircle(star.copy(alpha = 0.45f + 0.55f * b), radius = base * (0.8f + 1.1f * b), center = p)
            if (b > 0.55f) drawCircle(Color.White.copy(alpha = (b - 0.55f) * 1.6f), radius = base * 0.55f, center = p)
        }
    }
}

/**
 * Motes of light flying along gentle arcs from the bars just learned into the ribbon.
 * Drawn above the screen but never takes a touch.
 */
@Composable
private fun XpFlightLayer(flight: XpFlights.Flight, target: () -> Offset, onArrive: () -> Unit, onDone: () -> Unit) {
    val total = FLY_MS + STAGGER_MS * (flight.from.size - 1) + 120
    val clock = remember(flight.id) { Animatable(0f) }
    LaunchedEffect(flight.id) {
        launch {
            delay(FLY_MS.toLong())
            onArrive()
        }
        clock.animateTo(total.toFloat(), tween(total, easing = androidx.compose.animation.core.LinearEasing))
        onDone()
    }
    var origin by remember { mutableStateOf(Offset.Zero) }
    val c = Rt.colors
    Canvas(Modifier.fillMaxSize().testTag("xp_flight").onGloballyPositioned { origin = it.positionInRoot() }) {
        val ms = clock.value
        val t0 = target()
        val tgt = if (t0.isSpecified) t0 - origin else Offset(size.width / 2, 52.dp.toPx())
        val mode = if (c.isDark) androidx.compose.ui.graphics.BlendMode.Plus else androidx.compose.ui.graphics.BlendMode.SrcOver
        val head = 3.2.dp.toPx()
        flight.from.forEachIndexed { k, src0 ->
            val src = src0 - origin
            val u = ((ms - k * STAGGER_MS) / FLY_MS).coerceIn(0f, 1f)
            if (u <= 0f || u >= 1f) return@forEachIndexed
            val bend = (if (k % 2 == 0) 1f else -1f) * (36 + 14 * k).dp.toPx()
            val ctrl = Offset((src.x + tgt.x) / 2 + bend, minOf(src.y, tgt.y) + (src.y - tgt.y).let { if (it < 0) -it else it } * 0.18f)
            fun at(v: Float): Offset {
                val w = 1 - v
                return Offset(w * w * src.x + 2 * w * v * ctrl.x + v * v * tgt.x, w * w * src.y + 2 * w * v * ctrl.y + v * v * tgt.y)
            }
            val e = u * u * (3 - 2 * u)
            for (j in 6 downTo 1) {
                val v = (e - j * 0.03f).coerceAtLeast(0f)
                drawCircle(lerp(flight.color, c.gold, 0.5f).copy(alpha = 0.5f * (1f - j / 7f)), radius = head * (1f - j * 0.1f), center = at(v), blendMode = mode)
            }
            val p = at(e)
            drawCircle(c.gold.copy(alpha = 0.3f), radius = head * 2.6f, center = p, blendMode = mode)
            drawCircle(lerp(c.gold, Color.White, 0.6f), radius = head, center = p)
        }
    }
}

private const val FLY_MS = 640
private const val STAGGER_MS = 70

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
    // Back closes the ceremony first, never the screen beneath it.
    androidx.activity.compose.BackHandler(onBack = onDismiss)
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
        is Celebration.CardEvolved -> rarityGlow(e.to, c, 0.2f)
        is Celebration.XpGain, is Celebration.WorldUnlocked, is Celebration.PieceCompleted -> c.gold
    }
    val ascension = (e as? Celebration.LevelUp)?.ascension
    // A new rank arrives with the camera moving in; a legendary one from further away.
    val push = when (ascension) {
        Ascension.RANK -> 0.12f
        Ascension.LEGENDARY -> 0.2f
        else -> 0f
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
        if (ascension != null && ascension != Ascension.LEVEL) AscensionSky(ascension, { form.value }, ceremonial, Modifier.fillMaxSize())
        CeremonyHalo(accent, Modifier.size(440.dp), strength = if (ceremonial) span(form.value, 0.05f, 0.6f) else 0.75f, rays = e !is Celebration.Milestone || e.threshold == 100)
        if (ceremonial && Rt.prefs.particles) {
            ParticleBurst(e.id, listOf(accent, c.gold, lerp(accent, Color.White, 0.5f)), Modifier.fillMaxSize())
            if (ascension == Ascension.LEGENDARY) ParticleBurst(e.id + 7_777_777L, listOf(c.gold, Color.White, lerp(c.gold, Color.White, 0.5f)), Modifier.fillMaxSize())
        }
        Column(
            Modifier.widthIn(max = 360.dp).padding(horizontal = 28.dp, vertical = 24.dp).graphicsLayer {
                if (push > 0f && ceremonial) {
                    val k = ease(form.value)
                    val s = 1f + push * (1f - k)
                    scaleX = s; scaleY = s
                    translationY = (1f - k) * 24.dp.toPx()
                }
            },
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            when (e) {
                is Celebration.LevelUp -> AscensionContent(e, form.value, f)
                is Celebration.CardEvolved -> {
                    EyebrowLine(stringResource(if (e.from == null) R.string.reward_card_new else R.string.reward_card_raised), color = accent, centered = true)
                    Spacer(Modifier.height(12.dp))
                    hu.voxbenedicta.repertoire.ui.cards.CardRarityTransition(
                        e.piece.cardSpec(), e.from, e.to,
                        size = hu.voxbenedicta.repertoire.ui.cards.CardSize.LARGE, modifier = Modifier.testTag("card_evolution"),
                    )
                    Spacer(Modifier.height(14.dp))
                    Text(
                        stringResource(
                            R.string.card_evolved_text,
                            e.from?.let { stringResource(it.labelRes) } ?: stringResource(R.string.reward_card_unearned),
                            stringResource(e.to.labelRes),
                        ),
                        style = MaterialTheme.typography.titleMedium.copy(fontFamily = Cinzel), color = accent,
                        textAlign = TextAlign.Center, modifier = Modifier.reveal(f, 0.55f, 0.85f),
                    )
                    Text(e.piece.fullTitle, style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center, maxLines = 2, modifier = Modifier.reveal(f, 0.65f, 0.95f))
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
                is Celebration.XpGain, is Celebration.WorldUnlocked, is Celebration.PieceCompleted -> {}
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
