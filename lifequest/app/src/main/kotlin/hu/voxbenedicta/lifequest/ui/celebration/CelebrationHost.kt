package hu.voxbenedicta.lifequest.ui.celebration

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.isSpecified
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringArrayResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.xp.Ascension
import hu.voxbenedicta.lifequest.ui.achievementView
import hu.voxbenedicta.lifequest.ui.components.EyebrowLine
import hu.voxbenedicta.lifequest.ui.components.FitText
import hu.voxbenedicta.lifequest.ui.components.HexBadge
import hu.voxbenedicta.lifequest.ui.cosmos.RelicShape
import hu.voxbenedicta.lifequest.ui.cosmos.RtIcons
import hu.voxbenedicta.lifequest.ui.cosmos.Staging
import hu.voxbenedicta.lifequest.ui.cosmos.ornateFrame
import hu.voxbenedicta.lifequest.ui.quest.QuestMoment
import hu.voxbenedicta.lifequest.ui.theme.Cinzel
import hu.voxbenedicta.lifequest.ui.theme.EngravedEyebrowStyle
import hu.voxbenedicta.lifequest.ui.theme.IconCatalog
import hu.voxbenedicta.lifequest.ui.theme.MonumentalStyle
import hu.voxbenedicta.lifequest.ui.theme.NumeralStyle
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.ui.theme.labelRes
import hu.voxbenedicta.lifequest.util.Haptics
import hu.voxbenedicta.lifequest.util.SoundFx
import hu.voxbenedicta.lifequest.util.rememberHaptics
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import kotlin.random.Random

/**
 * Hosts all reward feedback: the "+XP" ribbon (with the realm that grew and, after a break, a
 * warm welcome back), light flying into it from the button a quest was logged with, and a
 * queue of ceremonies (level-ups, realm levels, habit milestones, trophies, new worlds).
 * The quest card plays its own micro-moment first; a ceremony waits until that moment and
 * the flying light have landed. Nothing here ever scolds.
 */
@Composable
fun BoxScope.CelebrationHost(events: SharedFlow<Celebration>) {
    val container = LocalAppContainer.current
    val queue = remember { mutableStateListOf<Celebration>() }
    var ribbon by remember { mutableStateOf<XpRibbonState?>(null) }
    var lastRibbon by remember { mutableStateOf<XpRibbonState?>(null) }
    // A ceremony waits while a card's micro-moment and its flying light play.
    var stageOpen by remember { mutableStateOf(true) }
    var stageJob by remember { mutableStateOf<Job?>(null) }
    val arrival = remember { Animatable(0f) }
    val scope = rememberCoroutineScope()
    val haptics = rememberHaptics()
    val prefs = Rt.prefs
    val moving = prefs.animations && Rt.fx.staging != Staging.STILL
    val flying = Rt.fx.bursts && prefs.animations
    val comebackLines = stringArrayResource(R.array.comeback_messages)

    LaunchedEffect(events, moving) {
        events.collect { e ->
            when (e) {
                is Celebration.XpGain -> {
                    val prev = ribbon
                    ribbon = XpRibbonState(
                        key = e.id,
                        started = prev?.started ?: e.id,
                        xp = (prev?.xp ?: 0) + e.xp,
                        levelFrom = if (prev != null && prev.levelFrom >= 0f && e.levelFrom >= prev.levelFrom) prev.levelFrom else e.levelFrom,
                        levelTo = e.levelTo,
                        branchId = e.branchId ?: prev?.branchId,
                        comeback = e.comeback || prev?.comeback == true,
                        comebackLine = if (e.comeback && prev?.comeback != true) Random.nextInt(comebackLines.size.coerceAtLeast(1)) else prev?.comebackLine ?: 0,
                        moment = if (prev != null && prev.moment.rank > e.moment.rank) prev.moment else e.moment,
                    ).also { lastRibbon = it }
                    playMoment(e.moment, haptics)
                    XpFlights.xpEarned()
                    if (moving) {
                        stageOpen = false
                        stageJob?.cancel()
                        stageJob = scope.launch {
                            delay(stageDelayMillis(e.moment))
                            stageOpen = true
                        }
                    }
                }
                else -> queue.add(e)
            }
        }
    }
    LaunchedEffect(ribbon?.key) {
        val r = ribbon ?: return@LaunchedEffect
        delay(if (r.comeback) 3200 else 1900)
        ribbon = null
    }

    var anchor by remember { mutableStateOf(Offset.Unspecified) }
    AnimatedVisibility(
        visible = ribbon != null,
        modifier = Modifier.align(Alignment.TopCenter).statusBarsPadding().padding(top = 12.dp, start = 16.dp, end = 16.dp),
        enter = slideInVertically { -it } + fadeIn(),
        exit = slideOutVertically { -it } + fadeOut(),
    ) {
        lastRibbon?.let { XpRibbon(it, flying, { arrival.value }, comebackLines, onAnchor = { a -> anchor = a }) }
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

    val current = queue.firstOrNull()?.takeIf { stageOpen }
    if (current != null) {
        LaunchedEffect(current.id) {
            when (current) {
                is Celebration.LevelUp -> when (current.ascension) {
                    Ascension.LEVEL -> { haptics.levelUp(0); SoundFx.play(SoundFx.Kind.LEVEL_UP) }
                    Ascension.RANK -> { haptics.levelUp(1); SoundFx.play(SoundFx.Kind.RANK_UP) }
                    Ascension.LEGENDARY -> { haptics.levelUp(2); SoundFx.play(SoundFx.Kind.LEGENDARY) }
                }
                is Celebration.BranchLevelUp -> { haptics.branchUp(); SoundFx.play(SoundFx.Kind.BRANCH_UP) }
                is Celebration.HabitMilestone -> { haptics.ceremony(); SoundFx.play(SoundFx.Kind.MILESTONE) }
                is Celebration.CardEvolved -> { haptics.cardEvolve(); SoundFx.play(SoundFx.Kind.RARITY) }
                is Celebration.AchievementUnlocked -> { haptics.confirm(); SoundFx.play(SoundFx.Kind.TROPHY) }
                // The world's entrance and a main quest's finale play their own sound and haptic at
                // their climax and wait for the person.
                is Celebration.WorldUnlocked, is Celebration.MainQuestCompleted -> return@LaunchedEffect
                is Celebration.XpGain -> {}
            }
            delay(ceremonyMillis(current))
            queue.remove(current)
        }
        if (current is Celebration.WorldUnlocked) {
            WorldUnlockCinematic(
                current,
                onEnter = {
                    container.settings.update { it.copy(themeKey = current.world.key) }
                    queue.remove(current)
                },
                onLater = { queue.remove(current) },
            )
        } else if (current is Celebration.MainQuestCompleted) {
            QuestFinale(current, onClose = { queue.remove(current) })
        } else {
            CelebrationOverlay(current, onDismiss = { queue.remove(current) })
        }
    }
}

/** A log's micro-moment speaks once: its haptic and its sound. */
private fun playMoment(m: QuestMoment, haptics: Haptics) {
    when (m) {
        QuestMoment.DONE -> { haptics.questDone(); SoundFx.play(SoundFx.Kind.QUEST_DONE) }
        QuestMoment.CHAIN -> { haptics.chainLink(); SoundFx.play(SoundFx.Kind.CHAIN) }
        QuestMoment.GREAT -> { haptics.questGreat(); SoundFx.play(SoundFx.Kind.QUEST_GREAT) }
        // The ceremony that follows brings the fanfare; the card's moment rises into it quietly.
        QuestMoment.ASCEND -> { haptics.questGreat(); SoundFx.play(SoundFx.Kind.QUEST_GREAT) }
    }
}

/** How long a ceremony waits after a log, so the card's moment and the flying light are seen. */
internal fun stageDelayMillis(m: QuestMoment): Long = (m.durationMs * 0.8f).toLong().coerceAtLeast(700L)

/** How long a ceremony stays when it is not dismissed (a tap always ends it at once). */
internal fun ceremonyMillis(e: Celebration): Long = when (e) {
    is Celebration.LevelUp -> when (e.ascension) {
        Ascension.LEVEL -> 3800
        Ascension.RANK -> 4800
        Ascension.LEGENDARY -> 5800
    }
    is Celebration.BranchLevelUp -> 3400
    is Celebration.HabitMilestone -> 3400
    is Celebration.CardEvolved -> 4800
    is Celebration.WorldUnlocked, is Celebration.MainQuestCompleted -> Long.MAX_VALUE
    else -> 3000
}

/** What the "+XP" ribbon shows; several quick logs add up into one ribbon. */
internal class XpRibbonState(
    val key: Long,
    val started: Long,
    val xp: Int,
    val levelFrom: Float,
    val levelTo: Float,
    val branchId: Long?,
    val comeback: Boolean,
    val comebackLine: Int,
    val moment: QuestMoment,
)

/**
 * The "+XP" ribbon: the realm's emblem, the XP, the realm's name and the level bar. When light
 * flies in from the logged button, the bar fills as it lands and the emblem flares.
 */
@Composable
private fun XpRibbon(state: XpRibbonState, flying: Boolean, arrival: () -> Float, comebackLines: Array<String>, onAnchor: (Offset) -> Unit) {
    val c = Rt.colors
    val world = Rt.world
    val container = LocalAppContainer.current
    val lifeState by container.state.collectAsStateWithLifecycle()
    val branch = state.branchId?.let { lifeState.branchById[it] }
    val accent = branch?.let { c.branchColor(it.hue) } ?: c.gold
    val shape = remember { RelicShape(12.dp) }
    val animations = Rt.prefs.animations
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
    Column(
        Modifier
            .testTag("xp_ribbon")
            .clip(shape)
            .background(Brush.verticalGradient(listOf(c.surfaceHighest.copy(alpha = 0.96f), c.surface.copy(alpha = 0.96f))))
            .ornateFrame(world, c.isDark, 12.dp, accent = c.gold, emphasis = 0.9f, ornaments = false)
            .padding(start = 12.dp, end = 18.dp, top = 7.dp, bottom = 7.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(34.dp).onGloballyPositioned { onAnchor(it.boundsInRoot().center) },
                contentAlignment = Alignment.Center,
            ) {
                EmblemFlare(accent, { grow.value }, arrival, state.moment, Modifier.fillMaxSize())
                if (branch != null) {
                    HexBadge(IconCatalog.of(branch.iconKey), accent, size = 26.dp)
                } else {
                    Icon(RtIcons.Sparkle, null, tint = c.gold, modifier = Modifier.size(18.dp))
                }
            }
            Spacer(Modifier.size(10.dp))
            Column {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(stringResource(R.string.xp_gain, state.xp), style = NumeralStyle.copy(fontSize = 17.sp, lineHeight = 20.sp), color = c.gold)
                    if (branch != null) {
                        Spacer(Modifier.size(8.dp))
                        Text(branch.name, style = MaterialTheme.typography.labelMedium, color = c.textSecondary, maxLines = 1)
                    }
                }
                if (state.levelTo >= 0f) {
                    Spacer(Modifier.height(4.dp))
                    LevelBar({ fill.value }, arrival, Modifier.width(112.dp).height(5.dp))
                }
            }
        }
        if (state.comeback && comebackLines.isNotEmpty()) {
            Spacer(Modifier.height(4.dp))
            Text(
                comebackLines[state.comebackLine % comebackLines.size],
                style = MaterialTheme.typography.titleSmall, color = c.teal, textAlign = TextAlign.Center,
                modifier = Modifier.testTag("xp_ribbon_comeback"),
            )
        }
    }
}

/**
 * The flare behind the realm's emblem: a soft ring that opens once per ribbon and a four-point
 * glint that flashes as the light lands — larger for a great effort or a realm that grew.
 */
@Composable
private fun EmblemFlare(accent: Color, grow: () -> Float, arrival: () -> Float, moment: QuestMoment, modifier: Modifier) {
    val c = Rt.colors
    val strong = moment.rank >= QuestMoment.GREAT.rank
    Canvas(modifier) {
        val g = grow()
        val a = arrival()
        val r = size.minDimension / 2
        val mode = if (c.isDark) BlendMode.Plus else BlendMode.SrcOver
        drawCircle(Brush.radialGradient(listOf(accent.copy(alpha = 0.34f * g + 0.3f * a), Color.Transparent), center, r * (1.05f + 0.25f * a)), radius = r * (1.05f + 0.25f * a), blendMode = mode)
        if (g in 0.01f..0.99f) {
            drawCircle(lerp(accent, c.gold, 0.5f).copy(alpha = 0.7f * (1f - g)), radius = r * (0.6f + 0.55f * g), style = Stroke(1.2.dp.toPx()), blendMode = mode)
        }
        if (a > 0f) {
            val len = r * (if (strong) 1.25f else 0.9f) * (0.5f + 0.5f * a)
            val col = Color.White.copy(alpha = 0.8f * a)
            drawLine(col, Offset(center.x - len, center.y), Offset(center.x + len, center.y), strokeWidth = 1.1f, blendMode = mode)
            drawLine(col, Offset(center.x, center.y - len), Offset(center.x, center.y + len), strokeWidth = 1.1f, blendMode = mode)
        }
    }
}

/** The level bar of the ribbon at [fill] of the level; a bright head rides its edge and flares as light lands. */
@Composable
private fun LevelBar(fill: () -> Float, arrival: () -> Float, modifier: Modifier) {
    val c = Rt.colors
    Canvas(modifier) {
        val h = size.height
        val r = CornerRadius(h / 2)
        drawRoundRect(c.textTertiary.copy(alpha = 0.22f), cornerRadius = r)
        val f = fill().coerceIn(0f, 1f)
        if (f > 0f) {
            val w = (size.width * f).coerceAtLeast(h)
            drawRoundRect(
                Brush.horizontalGradient(listOf(lerp(c.gold, Color.Black, 0.15f), c.gold, lerp(c.gold, Color.White, 0.45f)), 0f, w),
                size = Size(w, h), cornerRadius = r,
            )
            val a = arrival()
            val head = Offset(w - h / 2, h / 2)
            drawCircle(Color.White.copy(alpha = 0.55f + 0.45f * a), radius = h * (0.55f + 0.6f * a), center = head)
            if (a > 0f) drawCircle(c.gold.copy(alpha = 0.35f * a), radius = h * 2.4f * a + h, center = head)
        }
    }
}

/**
 * Motes of light flying along gentle arcs from the button a quest was logged with into the
 * ribbon. Drawn above the screen but never takes a touch.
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
        clock.animateTo(total.toFloat(), tween(total, easing = LinearEasing))
        onDone()
    }
    var origin by remember { mutableStateOf(Offset.Zero) }
    val c = Rt.colors
    Canvas(Modifier.fillMaxSize().testTag("xp_flight").onGloballyPositioned { origin = it.positionInRoot() }) {
        val ms = clock.value
        val t0 = target()
        val tgt = if (t0.isSpecified) t0 - origin else Offset(size.width / 2, 52.dp.toPx())
        val mode = if (c.isDark) BlendMode.Plus else BlendMode.SrcOver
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
 * A short ceremonial moment over the app: the level crest forming, a realm's emblem rising,
 * a habit's seal closing or a trophy rising in its beam, inside slowly turning rays. Any tap
 * (or Back) dismisses it at once and it leaves on its own after a few seconds. Simple
 * staging: a fade, fully formed; no motion at all: shown at once.
 */
@Composable
internal fun CelebrationOverlay(e: Celebration, onDismiss: () -> Unit) {
    // Back closes the ceremony first, never the screen beneath it.
    BackHandler(onBack = onDismiss)
    val c = Rt.colors
    val container = LocalAppContainer.current
    val lifeState by container.state.collectAsStateWithLifecycle()
    val animations = Rt.prefs.animations
    val ceremonial = animations && Rt.fx.staging >= Staging.FULL
    val appear = remember(e.id) { Animatable(if (animations) 0f else 1f) }
    val form = remember(e.id) { Animatable(if (ceremonial) 0f else 1f) }
    LaunchedEffect(e.id) {
        if (animations) {
            launch { appear.animateTo(1f, tween(if (ceremonial) 320 else 480)) }
            if (ceremonial) {
                // A card's rise has its own beats on a linear clock; the others ease into place.
                if (e is Celebration.CardEvolved) form.animateTo(1f, tween(2600, easing = LinearEasing))
                else form.animateTo(1f, tween(1600, easing = LinearOutSlowInEasing))
            }
        }
    }
    val f = { form.value }
    val ach = (e as? Celebration.AchievementUnlocked)?.let { achievementView(it.key, lifeState.custom) }
    val branch = (e as? Celebration.BranchLevelUp)?.let { lifeState.branchById[it.branchId] }
    val accent = when (e) {
        is Celebration.LevelUp -> c.gold
        is Celebration.BranchLevelUp -> branch?.let { c.branchColor(it.hue) } ?: c.teal
        is Celebration.HabitMilestone -> c.teal
        is Celebration.CardEvolved -> rarityGlow(e.to, c, 0.2f)
        is Celebration.AchievementUnlocked -> rarityGlow(ach?.rarity, c, 0.2f)
        is Celebration.XpGain, is Celebration.WorldUnlocked, is Celebration.MainQuestCompleted -> c.gold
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
        CeremonyHalo(accent, Modifier.size(440.dp), strength = if (ceremonial) span(form.value, 0.05f, 0.6f) else 0.75f, rays = e !is Celebration.HabitMilestone)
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
                is Celebration.BranchLevelUp -> {
                    EyebrowLine(stringResource(R.string.branch_level_up), color = accent, centered = true)
                    Spacer(Modifier.height(14.dp))
                    Box(Modifier.size(150.dp).testTag("realm_crest"), contentAlignment = Alignment.Center) {
                        RealmRings(accent, form.value, Modifier.fillMaxSize())
                        Box(Modifier.graphicsLayer {
                            val k = ease(span(form.value, 0.1f, 0.6f))
                            scaleX = 0.6f + 0.4f * k; scaleY = 0.6f + 0.4f * k
                            alpha = k
                            translationY = (1f - k) * 18.dp.toPx()
                        }) {
                            HexBadge(IconCatalog.of(branch?.iconKey), accent, size = 104.dp)
                        }
                    }
                    Spacer(Modifier.height(12.dp))
                    FitText(branch?.name ?: "", MonumentalStyle.copy(fontSize = 24.sp, lineHeight = 30.sp), c.textPrimary, Modifier.reveal(f, 0.5f, 0.8f), maxLines = 2, textAlign = TextAlign.Center)
                    Text(stringResource(R.string.level_n, e.level), style = MaterialTheme.typography.titleMedium.copy(fontFamily = Cinzel), color = accent, modifier = Modifier.reveal(f, 0.6f, 0.9f))
                }
                is Celebration.HabitMilestone -> {
                    EyebrowLine(stringResource(R.string.habit_milestone), color = accent, centered = true)
                    Spacer(Modifier.height(12.dp))
                    MilestoneSeal(e.count, accent, size = 160.dp, forming = form.value)
                    Spacer(Modifier.height(12.dp))
                    FitText(e.title, MaterialTheme.typography.titleLarge.copy(fontFamily = Cinzel), c.textPrimary, Modifier.reveal(f, 0.5f, 0.8f), maxLines = 2, textAlign = TextAlign.Center)
                    Spacer(Modifier.height(6.dp))
                    Text(
                        stringResource(R.string.habit_milestone_text, e.count),
                        style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center, modifier = Modifier.reveal(f, 0.65f, 0.95f),
                    )
                }
                is Celebration.CardEvolved -> {
                    EyebrowLine(stringResource(R.string.card_evolved_eyebrow), color = accent, centered = true)
                    Spacer(Modifier.height(12.dp))
                    QuestCardRise(e, form.value, effects = ceremonial)
                    Spacer(Modifier.height(14.dp))
                    Text(
                        stringResource(
                            R.string.card_evolved_text,
                            e.from?.let { stringResource(it.labelRes) } ?: stringResource(R.string.card_evolved_none),
                            stringResource(e.to.labelRes),
                        ),
                        style = MaterialTheme.typography.titleMedium.copy(fontFamily = Cinzel), color = accent,
                        textAlign = TextAlign.Center, modifier = Modifier.reveal(f, 0.72f, 0.9f),
                    )
                }
                is Celebration.AchievementUnlocked -> if (ach != null) {
                    EyebrowLine(stringResource(R.string.achievement_unlocked), color = c.textSecondary, centered = true)
                    Spacer(Modifier.height(2.dp))
                    Text(stringResource(ach.rarity.labelRes).uppercase(), style = EngravedEyebrowStyle, color = accent, textAlign = TextAlign.Center)
                    TrophyPedestal(ach, size = 204.dp, reveal = span(form.value, 0f, 0.9f))
                    FitText(ach.title, MonumentalStyle.copy(fontSize = 24.sp, lineHeight = 30.sp), c.textPrimary, Modifier.reveal(f, 0.55f, 0.8f), maxLines = 2, textAlign = TextAlign.Center)
                    Spacer(Modifier.height(6.dp))
                    Text(ach.description, style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center, modifier = Modifier.reveal(f, 0.65f, 0.95f))
                }
                is Celebration.XpGain, is Celebration.WorldUnlocked, is Celebration.MainQuestCompleted -> {}
            }
            Spacer(Modifier.height(16.dp))
            Text(stringResource(R.string.tap_to_continue), style = MaterialTheme.typography.labelSmall, color = c.textTertiary, modifier = Modifier.reveal(f, 0.85f, 1f))
        }
    }
}

/** Three rings of the realm's colour closing one after another around its emblem, with glints on the outer one. */
@Composable
private fun RealmRings(accent: Color, form: Float, modifier: Modifier) {
    val c = Rt.colors
    Canvas(modifier) {
        val r = size.minDimension / 2
        val mode = if (c.isDark) BlendMode.Plus else BlendMode.SrcOver
        for (k in 0 until 3) {
            val p = ease(span(form, 0.08f + k * 0.12f, 0.5f + k * 0.12f))
            if (p <= 0f) continue
            val rr = r * (0.72f + 0.13f * k)
            drawArc(
                lerp(accent, c.gold, k / 2f).copy(alpha = 0.75f - 0.18f * k), -90f, 360f * p, false,
                topLeft = Offset(center.x - rr, center.y - rr), size = Size(rr * 2, rr * 2),
                style = Stroke((2.2f - 0.5f * k).dp.toPx()), blendMode = mode,
            )
        }
        val g = span(form, 0.7f, 1f)
        if (g > 0f) {
            for (k in 0 until 6) {
                val a = (2 * PI * k / 6 - PI / 2).toFloat()
                starGlyph(Offset(center.x + cos(a) * r * 0.98f, center.y + sin(a) * r * 0.98f), r * 0.07f * g, c.gold, 0.4f)
            }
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
    LaunchedEffect(key) { progress.animateTo(1f, tween(1900, easing = FastOutSlowInEasing)) }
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
