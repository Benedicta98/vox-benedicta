package hu.voxbenedicta.lifequest.ui.celebration

import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.feature.engage.descriptionRes
import hu.voxbenedicta.lifequest.feature.engage.labelRes
import hu.voxbenedicta.lifequest.ui.components.EyebrowLine
import hu.voxbenedicta.lifequest.ui.components.FitText
import hu.voxbenedicta.lifequest.ui.components.GhostButton
import hu.voxbenedicta.lifequest.ui.components.GlowButton
import hu.voxbenedicta.lifequest.ui.cosmos.CosmosBackdrop
import hu.voxbenedicta.lifequest.ui.cosmos.LocalWorld
import hu.voxbenedicta.lifequest.ui.cosmos.ParticleKind
import hu.voxbenedicta.lifequest.ui.cosmos.SceneKind
import hu.voxbenedicta.lifequest.ui.cosmos.Staging
import hu.voxbenedicta.lifequest.ui.cosmos.WorldStyle
import hu.voxbenedicta.lifequest.ui.cosmos.Worlds
import hu.voxbenedicta.lifequest.ui.cosmos.emblemGlyph
import hu.voxbenedicta.lifequest.ui.theme.LocalRtColors
import hu.voxbenedicta.lifequest.ui.theme.MonumentalStyle
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.achievementView
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.compose.runtime.getValue
import hu.voxbenedicta.lifequest.util.SoundFx
import hu.voxbenedicta.lifequest.util.rememberHaptics
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random

/**
 * The seven beats of a world's entrance, on a timeline in milliseconds. Every beat can be
 * skipped: a tap (or the Skip button, or Back) jumps to the name and the way in.
 */
internal object WorldGate {
    /** 1 · the present world darkens. */
    const val DARK_END = 700f
    /** 2 · the new world's symbol appears. */
    const val SYMBOL_START = 450f
    const val SYMBOL_END = 1400f
    /** 3 · the gate builds itself from the world's own particles. */
    const val PORTAL_START = 1150f
    const val PORTAL_END = 3000f
    /** 4 · the camera passes through. */
    const val PASS_END = 3800f
    /** 5 · the new world is revealed. */
    const val REVEAL_END = 4500f
    /** 6 · its name and what earned it. */
    const val NAME_START = 4300f
    const val NAME_END = 5300f
    /** 7 · the way in. */
    const val DOOR = 5200f
    const val TOTAL = 5800f

    fun span(t: Float, a: Float, b: Float): Float = ((t - a) / (b - a)).coerceIn(0f, 1f)
    fun smooth(x: Float): Float = x * x * (3 - 2 * x)
    fun easeIn(x: Float): Float = x * x * x
    fun easeOut(x: Float): Float = 1f - (1f - x) * (1f - x) * (1f - x)

    /** Which of the seven beats is playing at [t] (1–7). */
    fun beat(t: Float): Int = when {
        t < SYMBOL_START -> 1
        t < PORTAL_START -> 2
        t < PORTAL_END -> 3
        t < PASS_END -> 4
        t < NAME_START -> 5
        t < DOOR -> 6
        else -> 7
    }
}

/**
 * A new world's entrance: the present darkens, the world's symbol appears, a gate builds
 * itself out of the world's own particles (pages and gold dust in the Archive, meteors
 * around a star map in the Observatory, fireflies in the Forest, spiral arms in the
 * Symphony, ink in the Manuscript, a rose window in the Cathedral, resonance rings and
 * organ pipes in the Sacred Resonance), the camera passes through and the new world opens
 * with its name and what earned it. Simple staging: a gentle fade to the last beat; no
 * motion: shown at once.
 */
@Composable
fun WorldUnlockCinematic(e: Celebration.WorldUnlocked, onEnter: () -> Unit, onLater: () -> Unit) {
    val world = Worlds.of(e.world)
    val fx = Rt.fx
    val animations = Rt.prefs.animations
    val cinematic = animations && fx.staging >= Staging.FULL
    val clock = remember(e.id) { Animatable(if (cinematic) 0f else WorldGate.DOOR) }
    val fade = remember(e.id) { Animatable(if (animations) 0f else 1f) }
    val scope = rememberCoroutineScope()
    val haptics = rememberHaptics()
    LaunchedEffect(e.id) {
        if (!cinematic) {
            if (animations) fade.animateTo(1f, tween(600))
            SoundFx.play(SoundFx.Kind.WORLD_UNLOCK)
            haptics.worldUnlock()
            return@LaunchedEffect
        }
        fade.snapTo(1f)
        launch {
            kotlinx.coroutines.delay(WorldGate.PORTAL_START.toLong())
            if (clock.value < WorldGate.PASS_END) SoundFx.play(SoundFx.Kind.WORLD_UNLOCK)
            kotlinx.coroutines.delay((WorldGate.PORTAL_END - WorldGate.PORTAL_START).toLong())
            if (clock.value < WorldGate.PASS_END) haptics.worldUnlock()
        }
        clock.animateTo(WorldGate.TOTAL, tween((WorldGate.TOTAL - clock.value).toInt().coerceAtLeast(1), easing = LinearEasing))
    }
    fun skip() {
        if (clock.value < WorldGate.NAME_START) scope.launch { clock.snapTo(WorldGate.NAME_START); clock.animateTo(WorldGate.TOTAL, tween(900, easing = LinearEasing)) }
    }
    BackHandler { if (clock.value < WorldGate.DOOR) skip() else onLater() }

    val c = Rt.colors
    val dark = c.isDark
    val colors = if (dark) world.dark else world.light()
    val particleBudget = if (fx.staging >= Staging.CINEMATIC) 150 else 90
    val motes = remember(world.theme, particleBudget) { portalMotes(world, particleBudget) }
    val t = { clock.value }

    Box(
        Modifier
            .fillMaxSize()
            .testTag("world_unlock")
            .graphicsLayer { alpha = fade.value }
            .clickable(remember { MutableInteractionSource() }, indication = null) { if (clock.value < WorldGate.DOOR) skip() },
    ) {
        // 1 · The present world darkens.
        Canvas(Modifier.fillMaxSize()) {
            val k = WorldGate.span(t(), 0f, WorldGate.DARK_END)
            drawRect(Color.Black.copy(alpha = 0.88f * WorldGate.smooth(k)))
        }
        // 5 · The new world, seen through the gate and then all around.
        CompositionLocalProvider(LocalWorld provides world, LocalRtColors provides colors) {
            CosmosBackdrop(
                Modifier.fillMaxSize().drawWithContent {
                    val now = t()
                    if (now < WorldGate.PORTAL_END - 300f) return@drawWithContent
                    val center = gateCenter(size)
                    val ring = gateRadius(size)
                    val pass = WorldGate.easeIn(WorldGate.span(now, WorldGate.PORTAL_END, WorldGate.PASS_END))
                    val reveal = WorldGate.easeOut(WorldGate.span(now, WorldGate.PASS_END - 200f, WorldGate.REVEAL_END))
                    val far = sqrt(size.width * size.width + size.height * size.height)
                    val r = (ring * 0.92f * (1f + 7f * pass)).coerceAtMost(far) + far * reveal
                    val appear = WorldGate.span(now, WorldGate.PORTAL_END - 300f, WorldGate.PORTAL_END + 200f)
                    if (r >= far) {
                        drawContent()
                    } else {
                        val circle = Path().apply { addOval(Rect(center, r)) }
                        clipPath(circle) { this@drawWithContent.drawContent() }
                        // The rim of the gate glows where the new light meets the dark.
                        drawCircle(colors.gold.copy(alpha = 0.35f * appear * (1f - reveal)), r, center, style = Stroke(6.dp.toPx()))
                    }
                },
            )
        }
        // 2–4 · Symbol, gate and passage.
        Canvas(Modifier.fillMaxSize()) {
            val now = t()
            if (now >= WorldGate.REVEAL_END) return@Canvas
            val center = gateCenter(size)
            val ring = gateRadius(size)
            val pass = WorldGate.easeIn(WorldGate.span(now, WorldGate.PORTAL_END, WorldGate.PASS_END))
            val zoom = 1f + 7f * pass
            val vanish = 1f - WorldGate.span(now, WorldGate.PASS_END - 300f, WorldGate.REVEAL_END)
            scale(zoom, zoom, center) {
                drawGate(world, motes, now, center, ring, vanish, dark)
            }
            // The passage: streaks of light rushing past.
            if (pass > 0f) warpStreaks(center, size, pass, vanish, world)
        }
        // 6 & 7 · The name, what earned it, and the way in.
        GateTexts(e, world, t, Modifier.align(Alignment.BottomCenter), onEnter, onLater)
        val showSkip = { clock.value < WorldGate.NAME_START && cinematic }
        Box(Modifier.align(Alignment.TopEnd).statusBarsPadding().padding(12.dp).graphicsLayer { alpha = if (showSkip()) 1f else 0f }) {
            if (cinematic) {
                GhostButton(stringResource(R.string.world_unlock_skip), onClick = { skip() }, compact = true, modifier = Modifier.testTag("world_unlock_skip"))
            }
        }
    }
}

private fun gateCenter(size: Size) = Offset(size.width / 2, size.height * 0.4f)
private fun gateRadius(size: Size) = min(size.width, size.height) * 0.3f

@Composable
private fun GateTexts(e: Celebration.WorldUnlocked, world: WorldStyle, t: () -> Float, modifier: Modifier, onEnter: () -> Unit, onLater: () -> Unit) {
    val dark = Rt.colors.isDark
    val colors = if (dark) world.dark else world.light()
    val metal = if (dark) world.metal else world.metalLight
    fun Modifier.rise(a: Float, b: Float) = graphicsLayer {
        val k = WorldGate.smooth(WorldGate.span(t(), a, b))
        alpha = k
        translationY = (1f - k) * 18.dp.toPx()
    }
    Column(
        modifier
            .fillMaxWidth()
            .background(Brush.verticalGradient(listOf(Color.Transparent, colors.background.copy(alpha = 0.78f), colors.background.copy(alpha = 0.92f))))
            .navigationBarsPadding()
            .padding(start = 28.dp, end = 28.dp, top = 56.dp, bottom = 28.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(Modifier.rise(WorldGate.NAME_START, WorldGate.NAME_START + 500f)) {
            EyebrowLine(stringResource(R.string.world_unlock_eyebrow), color = colors.gold, centered = true)
        }
        Spacer(Modifier.height(8.dp))
        FitText(
            stringResource(e.world.labelRes),
            MonumentalStyle.copy(fontSize = 32.sp, lineHeight = 38.sp, brush = Brush.linearGradient(metal)),
            colors.textPrimary, Modifier.widthIn(max = 420.dp).rise(WorldGate.NAME_START + 150f, WorldGate.NAME_START + 750f).testTag("world_unlock_name"),
            maxLines = 2, minScale = 0.6f, textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(8.dp))
        Text(
            stringResource(e.world.descriptionRes), style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary,
            textAlign = TextAlign.Center, modifier = Modifier.widthIn(max = 420.dp).rise(WorldGate.NAME_START + 300f, WorldGate.NAME_END - 100f),
        )
        Spacer(Modifier.height(10.dp))
        val reason = when {
            e.achievementKey != null -> achievementTitle(e.achievementKey)?.let { stringResource(R.string.world_unlock_by_achievement, it) }
            e.level != null && e.level > 1 -> stringResource(R.string.world_unlock_by_level, e.level)
            else -> null
        }
        if (reason != null) {
            Text(
                reason, style = MaterialTheme.typography.labelLarge, color = colors.gold, textAlign = TextAlign.Center,
                modifier = Modifier.rise(WorldGate.NAME_START + 450f, WorldGate.NAME_END).testTag("world_unlock_reason"),
            )
        }
        Spacer(Modifier.height(20.dp))
        Row(
            Modifier.rise(WorldGate.DOOR, WorldGate.TOTAL),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            GhostButton(stringResource(R.string.world_unlock_later), onClick = { if (t() >= WorldGate.DOOR) onLater() }, compact = true, modifier = Modifier.testTag("world_unlock_later"))
            GlowButton(stringResource(R.string.world_unlock_enter), onClick = { if (t() >= WorldGate.DOOR) onEnter() }, color = colors.gold, modifier = Modifier.testTag("world_unlock_enter"))
        }
    }
}

/** One mote of the gate: where it starts, where on the ring it lands, when, and its size. */
private class Mote(val x: Float, val y: Float, val slot: Float, val delay: Float, val size: Float, val tone: Int, val swirl: Float)

private fun portalMotes(world: WorldStyle, n: Int): List<Mote> {
    val rnd = Random(world.seed + 77)
    return List(n) { i ->
        // They come in from all around the screen (in units of the gate radius).
        val a = rnd.nextFloat() * 2 * PI.toFloat()
        val d = 1.8f + rnd.nextFloat() * 1.6f
        Mote(
            x = cos(a) * d, y = sin(a) * d * 1.4f,
            slot = i.toFloat() / n,
            delay = rnd.nextFloat() * 0.45f,
            size = 0.6f + rnd.nextFloat() * 0.9f,
            tone = rnd.nextInt(3),
            swirl = (if (rnd.nextBoolean()) 1f else -1f) * (0.6f + rnd.nextFloat() * 1.2f),
        )
    }
}

/** The world's symbol, its gate and the particles that build it. */
private fun DrawScope.drawGate(world: WorldStyle, motes: List<Mote>, now: Float, center: Offset, ring: Float, vanish: Float, dark: Boolean) {
    val metal = if (dark) world.metal else world.metalLight
    val gold = world.dark.gold
    val accent = world.dark.worldAccent
    val tones = listOf(gold, accent, world.nebula.last())
    val mode = BlendMode.Plus
    val build = WorldGate.span(now, WorldGate.PORTAL_START, WorldGate.PORTAL_END)
    val formed = WorldGate.smooth(WorldGate.span(now, WorldGate.PORTAL_START + 500f, WorldGate.PORTAL_END))
    val turn = now / 1000f

    // 2 · The symbol, rising out of the dark with a soft bloom.
    val sym = WorldGate.easeOut(WorldGate.span(now, WorldGate.SYMBOL_START, WorldGate.SYMBOL_END))
    if (sym > 0f) {
        val r = ring * 0.34f * (0.7f + 0.3f * sym)
        drawCircle(Brush.radialGradient(listOf(gold.copy(alpha = 0.45f * sym * vanish), Color.Transparent), center, r * 3f), r * 3f, center, blendMode = mode)
        emblemGlyph(world.ornament, center, r, metal[1].copy(alpha = sym * vanish))
    }
    if (build <= 0f) return

    // 3 · The gate, in the world's own architecture.
    val a = formed * vanish
    when (world.scene) {
        SceneKind.ARCHIVE -> {
            gildedRing(center, ring, metal, a, ticks = 36, turn = turn * 6f)
            gildedRing(center, ring * 0.84f, metal, a * 0.7f, ticks = 0, turn = 0f)
        }
        SceneKind.OBSERVATORY -> {
            // A star map: rings with degree marks turning against each other.
            for ((k, rr) in listOf(1f, 0.86f, 0.72f).withIndex()) {
                gildedRing(center, ring * rr, metal, a * (1f - k * 0.2f), ticks = 24 + k * 12, turn = turn * (if (k % 2 == 0) 9f else -13f))
            }
            rotate(turn * 20f, center) {
                drawLine(metal[0].copy(alpha = 0.6f * a), Offset(center.x - ring, center.y), Offset(center.x + ring, center.y), strokeWidth = 1.2f)
                drawLine(metal[0].copy(alpha = 0.6f * a), Offset(center.x, center.y - ring), Offset(center.x, center.y + ring), strokeWidth = 1.2f)
            }
        }
        SceneKind.FOREST -> {
            // A wreath of leaves around a ring of moonlight.
            drawCircle(world.sceneLight.copy(alpha = 0.5f * a), ring, center, style = Stroke(ring * 0.03f))
            val leaves = 28
            for (k in 0 until leaves) {
                val ang = 2 * PI.toFloat() * k / leaves + turn * 0.2f
                val p = Offset(center.x + cos(ang) * ring, center.y + sin(ang) * ring)
                rotate(ang * 180f / PI.toFloat() + 45f, p) {
                    drawOval(lerp(world.silhouette, accent, 0.5f).copy(alpha = 0.85f * a), Offset(p.x - ring * 0.09f, p.y - ring * 0.04f), Size(ring * 0.18f, ring * 0.08f))
                }
            }
        }
        SceneKind.SYMPHONY -> {
            // Spiral arms settle into a glowing ring.
            for (arm in 0 until 3) {
                for (k in 0 until 40) {
                    val u = k / 40f
                    val ang = arm * 2 * PI.toFloat() / 3 + u * 4f + turn * 0.6f
                    val rr = ring * (0.25f + 0.75f * u)
                    drawCircle(tones[arm % 3].copy(alpha = 0.6f * a * (1f - u * 0.4f)), ring * 0.012f * (1f + u), Offset(center.x + cos(ang) * rr, center.y + sin(ang) * rr), blendMode = mode)
                }
            }
            drawCircle(accent.copy(alpha = 0.55f * a), ring, center, style = Stroke(ring * 0.025f), blendMode = mode)
        }
        SceneKind.MANUSCRIPT -> {
            // A calligraphic stroke drawn round, thick and thin like a quill's.
            val segs = 60
            val drawn = (segs * formed).toInt()
            for (k in 0 until drawn) {
                val a0 = -PI.toFloat() / 2 + 2 * PI.toFloat() * k / segs
                val a1 = a0 + 2 * PI.toFloat() / segs
                val w = ring * (0.015f + 0.05f * (0.5f + 0.5f * sin(a0 * 2f + 0.6f)))
                drawLine(
                    lerp(world.silhouette, gold, 0.35f).copy(alpha = 0.95f * vanish),
                    Offset(center.x + cos(a0) * ring, center.y + sin(a0) * ring), Offset(center.x + cos(a1) * ring, center.y + sin(a1) * ring),
                    strokeWidth = w, cap = StrokeCap.Round,
                )
            }
        }
        SceneKind.CATHEDRAL -> {
            // A rose window: panes of stained glass between gilded tracery.
            val panes = 12
            val glass = listOf(world.nebula[1], accent, gold, world.nebula.last())
            for (k in 0 until panes) {
                val start = -90f + 360f * k / panes + turn * 2f
                drawArc(glass[k % glass.size].copy(alpha = 0.42f * a), start, 360f / panes - 2f, true, Offset(center.x - ring, center.y - ring), Size(ring * 2, ring * 2), blendMode = mode)
            }
            for (k in 0 until panes) {
                val ang = (2 * PI * k / panes).toFloat() + turn * 2f * PI.toFloat() / 180f
                drawLine(metal[1].copy(alpha = a), center, Offset(center.x + cos(ang) * ring, center.y + sin(ang) * ring), strokeWidth = ring * 0.02f)
            }
            gildedRing(center, ring, metal, a, ticks = 0, turn = 0f)
            gildedRing(center, ring * 0.38f, metal, a, ticks = 0, turn = 0f)
        }
        SceneKind.SACRED -> {
            // Resonance: rings that breathe, and a crown of organ pipes.
            for (k in 0 until 4) {
                val ph = ((turn * 0.8f + k / 4f) % 1f)
                drawCircle(world.sceneLight.copy(alpha = 0.5f * a * (1f - ph)), ring * (0.5f + 0.6f * ph), center, style = Stroke(ring * 0.012f), blendMode = mode)
            }
            val pipes = 24
            for (k in 0 until pipes) {
                val ang = 2 * PI.toFloat() * k / pipes - PI.toFloat() / 2
                val len = ring * (0.16f + 0.14f * (0.5f + 0.5f * cos(k * 0.9f)))
                val p0 = Offset(center.x + cos(ang) * ring, center.y + sin(ang) * ring)
                val p1 = Offset(center.x + cos(ang) * (ring + len), center.y + sin(ang) * (ring + len))
                drawLine(Brush.linearGradient(listOf(metal[0].copy(alpha = a), metal[2].copy(alpha = a)), p0, p1), p0, p1, strokeWidth = ring * 0.035f, cap = StrokeCap.Round)
            }
            gildedRing(center, ring, metal, a, ticks = 0, turn = 0f)
        }
        SceneKind.ATLANTIS -> {
            // A ring of water: waves running round it, bubbles rising through.
            val segs = 72
            for (k in 0 until segs) {
                val a0 = 2 * PI.toFloat() * k / segs
                val a1 = a0 + 2 * PI.toFloat() / segs
                val r0 = ring * (1f + 0.035f * sin(a0 * 9f + turn * 2.4f))
                val r1 = ring * (1f + 0.035f * sin(a1 * 9f + turn * 2.4f))
                drawLine(lerp(accent, Color.White, 0.25f).copy(alpha = 0.7f * a), Offset(center.x + cos(a0) * r0, center.y + sin(a0) * r0), Offset(center.x + cos(a1) * r1, center.y + sin(a1) * r1), strokeWidth = ring * 0.03f, cap = StrokeCap.Round, blendMode = mode)
            }
            for (k in 0 until 14) {
                val ph = ((turn * 0.25f + k * 0.137f) % 1f)
                val x = center.x + (((k * 37) % 100) / 100f - 0.5f) * ring * 1.4f
                val y = center.y + ring * (0.9f - 1.8f * ph)
                drawCircle(Color.White.copy(alpha = 0.45f * a * sin(PI.toFloat() * ph)), ring * (0.012f + 0.01f * (k % 3)), Offset(x, y), style = Stroke(ring * 0.006f + 0.6f))
            }
            gildedRing(center, ring * 0.86f, metal, a * 0.6f, ticks = 0, turn = 0f)
        }
        SceneKind.METROPOLIS -> {
            // A neon frame: a tall portal of light segments switching on in sequence.
            val w = ring * 1.2f
            val h = ring * 1.7f
            val left = center.x - w / 2
            val top = center.y - h / 2
            val segs = 24
            val on = (segs * formed).toInt()
            for (k in 0 until segs) {
                if (k >= on) break
                val u0 = k / segs.toFloat()
                val u1 = (k + 0.7f) / segs
                fun at(u: Float): Offset {
                    val per = 2 * (w + h)
                    var d = u * per
                    return when {
                        d < w -> Offset(left + d, top)
                        d < w + h -> { d -= w; Offset(left + w, top + d) }
                        d < 2 * w + h -> { d -= w + h; Offset(left + w - d, top + h) }
                        else -> { d -= 2 * w + h; Offset(left, top + h - d) }
                    }
                }
                val col = if (k % 3 == 0) gold else accent
                drawLine(col.copy(alpha = 0.9f * vanish), at(u0), at(u1), strokeWidth = ring * 0.035f, cap = StrokeCap.Round, blendMode = mode)
            }
            // Skyline lines under the portal.
            for (k in 0 until 9) {
                val x = left - w * 0.25f + w * 1.5f * k / 8f
                val hh = ring * (0.18f + 0.22f * (((k * 53) % 100) / 100f))
                drawLine(accent.copy(alpha = 0.35f * a), Offset(x, top + h + ring * 0.12f), Offset(x, top + h + ring * 0.12f - hh), strokeWidth = ring * 0.05f)
            }
        }
        SceneKind.SKY_PALACE -> {
            // A domed arch standing on clouds.
            val archW = ring * 1.3f
            val base = center.y + ring * 0.75f
            val path = androidx.compose.ui.graphics.Path().apply {
                moveTo(center.x - archW / 2, base)
                lineTo(center.x - archW / 2, center.y - ring * 0.1f)
                cubicTo(center.x - archW / 2, center.y - ring * 1.05f, center.x + archW / 2, center.y - ring * 1.05f, center.x + archW / 2, center.y - ring * 0.1f)
                lineTo(center.x + archW / 2, base)
            }
            drawPath(path, Brush.verticalGradient(listOf(metal[0], metal[1], metal[2])), alpha = a, style = Stroke(ring * 0.045f, cap = StrokeCap.Round))
            drawCircle(gold.copy(alpha = 0.8f * a), ring * 0.05f, Offset(center.x, center.y - ring * 0.82f))
            for (k in 0 until 7) {
                val x = center.x - ring * 1.1f + ring * 2.2f * k / 6f + sin(turn * 0.5f + k) * ring * 0.04f
                val r = ring * (0.2f + 0.08f * ((k * 7) % 3))
                val cp = Offset(x, base + ring * 0.05f)
                drawCircle(Brush.radialGradient(listOf(Color.White.copy(alpha = 0.34f * a), lerp(Color.White, accent, 0.4f).copy(alpha = 0.12f * a), Color.Transparent), cp, r), r, cp)
            }
        }
        SceneKind.ANCIENT -> {
            // A stone gate: two pillars and a lintel, with glyphs lighting up one by one.
            val pw = ring * 0.22f
            val gap = ring * 0.95f
            val h = ring * 1.55f
            val top = center.y - h / 2
            val stone = lerp(world.silhouette, metal[2], 0.45f)
            for (side in listOf(-1f, 1f)) {
                val x = center.x + side * (gap / 2 + pw / 2)
                drawRect(stone.copy(alpha = a), Offset(x - pw / 2, top + ring * 0.2f), Size(pw, h - ring * 0.2f))
                drawRect(metal[1].copy(alpha = 0.5f * a), Offset(x - pw / 2, top + ring * 0.2f), Size(pw, h - ring * 0.2f), style = Stroke(ring * 0.01f + 0.5f))
            }
            drawRect(stone.copy(alpha = a), Offset(center.x - gap / 2 - pw * 1.3f, top), Size(gap + pw * 2.6f, ring * 0.22f))
            val glyphs = 8
            val lit = (glyphs * formed).toInt()
            for (k in 0 until lit) {
                val side = if (k % 2 == 0) -1f else 1f
                val y = top + ring * 0.42f + (k / 2) * (h - ring * 0.6f) / 4f
                val p = Offset(center.x + side * (gap / 2 + pw / 2), y)
                drawCircle(gold.copy(alpha = 0.85f * vanish), ring * 0.03f, p, blendMode = mode)
                drawCircle(gold.copy(alpha = 0.25f * vanish), ring * 0.08f, p, blendMode = mode)
            }
        }
        SceneKind.INFINITE -> {
            // A slowly turning spiral galaxy that becomes the gate.
            for (arm in 0 until 2) {
                for (k in 0 until 70) {
                    val u = k / 70f
                    val ang = arm * PI.toFloat() + u * 5.5f + turn * 0.35f
                    val rr = ring * (0.12f + 0.95f * u)
                    val col = lerp(Color.White, tones[(k / 6) % 3], 0.35f + 0.5f * u)
                    val sp = Offset(center.x + cos(ang) * rr, center.y + sin(ang) * rr * 0.62f)
                    drawCircle(col.copy(alpha = 0.22f * a * (1f - u * 0.5f)), ring * 0.045f * (1.3f - u * 0.6f), sp, blendMode = mode)
                    drawCircle(col.copy(alpha = 0.8f * a * (1f - u * 0.5f)), ring * 0.016f * (1.4f - u * 0.6f), sp, blendMode = mode)
                }
            }
            drawOval(Brush.radialGradient(listOf(Color.White.copy(alpha = 0.6f * a), gold.copy(alpha = 0.2f * a), Color.Transparent), center, ring * 0.35f), Offset(center.x - ring * 0.35f, center.y - ring * 0.22f), Size(ring * 0.7f, ring * 0.44f), blendMode = mode)
        }
    }

    // 3 · The particles that build it: they swirl in from everywhere and settle on the ring.
    for (m in motes) {
        val u = WorldGate.span(build, m.delay, m.delay + 0.55f)
        if (u <= 0f) continue
        val e = WorldGate.easeOut(u)
        val slotA = 2 * PI.toFloat() * m.slot + turn * 0.3f
        val target = Offset(center.x + cos(slotA) * ring, center.y + sin(slotA) * ring)
        val start = Offset(center.x + m.x * ring, center.y + m.y * ring)
        // Spiral in: rotate the approach around the centre as it closes.
        val ang = m.swirl * (1f - e) * 1.6f
        val px = start.x + (target.x - start.x) * e - center.x
        val py = start.y + (target.y - start.y) * e - center.y
        val p = Offset(center.x + px * cos(ang) - py * sin(ang), center.y + px * sin(ang) + py * cos(ang))
        val col = tones[m.tone].copy(alpha = (0.35f + 0.65f * e) * vanish)
        val r = ring * 0.012f * m.size
        when (world.particles) {
            ParticleKind.METEORS -> {
                val back = Offset(p.x - (target.x - start.x) * 0.06f, p.y - (target.y - start.y) * 0.06f)
                drawLine(Brush.linearGradient(listOf(Color.Transparent, col), back, p), back, p, strokeWidth = r * 0.9f, cap = StrokeCap.Round)
                drawCircle(Color.White.copy(alpha = col.alpha), r * 0.7f, p)
            }
            ParticleKind.FIREFLIES, ParticleKind.LIGHT_MOTES -> {
                drawCircle(col.copy(alpha = col.alpha * 0.35f), r * 3.2f, p, blendMode = mode)
                drawCircle(lerp(col, Color.White, 0.5f), r * 0.9f, p)
            }
            ParticleKind.INK -> drawCircle(lerp(world.silhouette, col, 0.3f).copy(alpha = col.alpha), r * 1.3f, p)
            ParticleKind.GOLD_DUST, ParticleKind.STARDUST -> {
                if (m.tone == 0 && world.scene == SceneKind.ARCHIVE) {
                    // Floating pages of the Archive.
                    rotate((1f - e) * 300f * m.swirl, p) {
                        drawRect(Color(0xFFF3E6C4).copy(alpha = col.alpha * 0.85f), Offset(p.x - r * 2f, p.y - r * 1.4f), Size(r * 4f, r * 2.8f))
                    }
                } else {
                    starGlyph(p, r * 1.6f, col, glow = 0.3f)
                }
            }
            ParticleKind.NEBULA_SPARKS -> drawCircle(col, r, p, blendMode = mode)
        }
    }
    // The ring ignites as the last motes land.
    val ignite = WorldGate.span(now, WorldGate.PORTAL_END - 350f, WorldGate.PORTAL_END)
    if (ignite > 0f) {
        drawCircle(Brush.radialGradient(listOf(Color.Transparent, gold.copy(alpha = 0.5f * ignite * vanish), Color.Transparent), center, ring * 1.25f), ring * 1.25f, center, blendMode = mode)
    }
}

/** The title of the achievement that opened a world (built-in or the person's own). */
@Composable
private fun achievementTitle(key: String): String? {
    val container = hu.voxbenedicta.lifequest.LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    return achievementView(key, state.custom)?.title
}

private fun DrawScope.gildedRing(center: Offset, r: Float, metal: List<Color>, alpha: Float, ticks: Int, turn: Float) {
    if (alpha <= 0f) return
    val brush = Brush.sweepGradient(listOf(metal[0], metal[1], metal[2], metal[1], metal[0]), center)
    drawCircle(brush, r, center, alpha = alpha, style = Stroke(r * 0.03f))
    if (ticks > 0) {
        rotate(turn, center) {
            for (k in 0 until ticks) {
                val ang = 2 * PI.toFloat() * k / ticks
                val inner = r * (if (k % 3 == 0) 0.9f else 0.94f)
                drawLine(metal[1].copy(alpha = alpha * 0.8f), Offset(center.x + cos(ang) * inner, center.y + sin(ang) * inner), Offset(center.x + cos(ang) * r, center.y + sin(ang) * r), strokeWidth = r * 0.012f)
            }
        }
    }
}

/** Light rushing past as the camera goes through the gate. */
private fun DrawScope.warpStreaks(center: Offset, size: Size, pass: Float, vanish: Float, world: WorldStyle) {
    val far = max(size.width, size.height)
    val rnd = Random(world.seed)
    for (k in 0 until 48) {
        val ang = rnd.nextFloat() * 2 * PI.toFloat()
        val base = far * (0.1f + rnd.nextFloat() * 0.5f)
        val r0 = base * (1f + pass * 2.2f)
        val r1 = r0 + far * 0.25f * pass
        val col = (if (k % 3 == 0) world.dark.gold else lerp(world.dark.worldAccent, Color.White, 0.4f)).copy(alpha = 0.55f * pass * vanish)
        drawLine(
            Brush.linearGradient(listOf(Color.Transparent, col), Offset(center.x + cos(ang) * r0, center.y + sin(ang) * r0), Offset(center.x + cos(ang) * r1, center.y + sin(ang) * r1)),
            Offset(center.x + cos(ang) * r0, center.y + sin(ang) * r0), Offset(center.x + cos(ang) * r1, center.y + sin(ang) * r1),
            strokeWidth = 2.5f, cap = StrokeCap.Round,
        )
    }
}
