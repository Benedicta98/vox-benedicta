package hu.voxbenedicta.lifequest.ui.quest

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.ui.cosmos.Staging
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.RtColors
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import java.util.concurrent.atomic.AtomicLong
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.pow
import kotlin.math.sin

/**
 * The micro-moments of a logged quest — the LifeQuest counterpart of the bar map's events.
 * Each one has its own short animation, sound and haptic; when one log brings several, only
 * the most significant one speaks. All are short (the longest about a second and a half) and
 * never block a tap.
 */
enum class QuestMoment(val rank: Int, val durationMs: Long) {
    /** A quest or habit logged: the badge pops, a wave of light runs across the card, gold dust rises. */
    DONE(1, 980),

    /** A habit logged after the habit it is anchored to: light runs along the chain into this link. */
    CHAIN(2, 1050),

    /** An extended or hard quest: light converges and the badge sets like a cut crystal. */
    GREAT(3, 1150),

    /** A life area grew a level or a habit reached a milestone: rays, a pillar of light and a star crown. */
    ASCEND(4, 1550),
}

object QuestMoments {
    /** The single moment of one log. */
    fun of(tier: Tier?, difficulty: Int, chainLinked: Boolean, ascended: Boolean): QuestMoment = when {
        ascended -> QuestMoment.ASCEND
        tier == Tier.EXTENDED || difficulty >= 4 -> QuestMoment.GREAT
        chainLinked -> QuestMoment.CHAIN
        else -> QuestMoment.DONE
    }

    /** One moment playing on the card of [questId]. */
    class Play(val id: Long, val questId: Long, val moment: QuestMoment)

    private val ids = AtomicLong()
    private val _plays = MutableSharedFlow<Play>(extraBufferCapacity = 16)
    val plays: SharedFlow<Play> = _plays.asSharedFlow()

    fun fire(questId: Long, moment: QuestMoment) {
        _plays.tryEmit(Play(ids.incrementAndGet(), questId, moment))
    }
}

/** The moment a quest card is playing and how far it is. Read only while drawing. */
@Stable
class QuestMomentState {
    var moment by mutableStateOf<QuestMoment?>(null)
        internal set
    internal val clock = Animatable(0f)

    /** Progress 0..1 of the current moment (read in the draw phase). */
    val t: Float get() = clock.value

    /** The badge's scale: each moment moves differently (a pop, a press-and-set, a lift). */
    fun badgeScale(): Float {
        val m = moment ?: return 1f
        val t = clock.value
        return when (m) {
            QuestMoment.DONE -> 1f + spring(t, 0.16f)
            QuestMoment.CHAIN -> 1f + spring(span(t, 0.35f, 1f), 0.12f)
            QuestMoment.GREAT -> if (t < 0.4f) {
                1f - 0.08f * easeOut(t / 0.4f)
            } else {
                val u = (t - 0.4f) / 0.6f
                1f - 0.08f * (1f - (u * 5f).coerceAtMost(1f)) + spring(u, 0.12f)
            }
            QuestMoment.ASCEND -> 1f + spring(t * 0.75f, 0.22f)
        }
    }
}

/**
 * Listens for the moments of [questId] and plays them. Nothing plays while animations are off,
 * under reduced motion, or for a log that happened before the card was on screen.
 */
@Composable
fun rememberQuestMoment(questId: Long): QuestMomentState {
    val state = remember(questId) { QuestMomentState() }
    val prefs = Rt.prefs
    val staging = Rt.fx.staging
    LaunchedEffect(questId, prefs.animations, staging) {
        if (!prefs.animations || staging == Staging.STILL) return@LaunchedEffect
        QuestMoments.plays.collect { p ->
            if (p.questId != questId) return@collect
            state.moment = p.moment
            state.clock.snapTo(0f)
            state.clock.animateTo(1f, tween(p.moment.durationMs.toInt(), easing = LinearEasing))
            state.moment = null
        }
    }
    return state
}

/** The badge of a quest card follows its moment. */
fun Modifier.momentPop(state: QuestMomentState): Modifier = graphicsLayer {
    val s = state.badgeScale()
    scaleX = s
    scaleY = s
}

/**
 * The light of a moment over a quest card: drawn above it, never takes a touch. [badge] is the
 * centre of the card's badge in root coordinates, [tile] its size; [accent] the realm's colour.
 */
@Composable
fun QuestMomentGlow(state: QuestMomentState, badge: () -> Offset, accent: Color, modifier: Modifier = Modifier, tile: Dp = 42.dp, corner: Dp = 20.dp) {
    val moment = state.moment ?: return
    val c = Rt.colors
    val fx = Rt.fx
    val lights = fx.lights
    val bursts = fx.bursts
    val grand = fx.staging == Staging.CINEMATIC
    val origin = remember { floatArrayOf(0f, 0f) }
    Canvas(
        modifier.testTag("quest_moment_${moment.name.lowercase()}").onGloballyPositioned {
            val p = it.positionInRoot()
            origin[0] = p.x
            origin[1] = p.y
        },
    ) {
        val t = state.t
        val b = badge()
        val center = Offset(b.x - origin[0], b.y - origin[1])
        val tilePx = tile.toPx()
        val card = Rect(Offset.Zero, size)
        val r = corner.toPx()
        val badgeRect = Rect(center, tilePx / 2).let { if (it.isEmpty) Rect(Offset(r, r), tilePx / 2) else it }
        when (moment) {
            QuestMoment.DONE -> done(t, card, r, badgeRect, accent, c, lights, bursts)
            QuestMoment.CHAIN -> chain(t, card, r, badgeRect, accent, c, lights, bursts)
            QuestMoment.GREAT -> great(t, card, r, badgeRect, c, lights, bursts)
            QuestMoment.ASCEND -> ascend(t, card, r, badgeRect, c, lights, bursts, grand)
        }
    }
}

private fun DrawScope.done(t: Float, card: Rect, r: Float, badge: Rect, accent: Color, c: RtColors, lights: Boolean, bursts: Boolean) {
    val tile = badge.width
    if (lights) {
        val s = span(t, 0.05f, 0.55f)
        if (s > 0f && s < 1f) sweep(card, r, s, diagonal = true, Color.White.copy(alpha = if (c.isDark) 0.34f else 0.5f), card.height * 0.5f)
    }
    val rim = bell(t, 0.08f, 0.7f)
    if (rim > 0f) drawRoundRect(c.gold.copy(alpha = 0.85f * rim), card.topLeft, card.size, CornerRadius(r), style = Stroke(1.6.dp.toPx() + 1.2.dp.toPx() * rim))
    val ringR = tile * (0.6f + 0.7f * easeOut(t))
    drawCircle(lerp(accent, c.gold, 0.45f).copy(alpha = (1f - t) * 0.7f), radius = ringR, center = badge.center, style = Stroke(tile * 0.05f * (1f - t) + 1f))
    if (bursts) goldDust(1, badge, t, c, count = 9, reach = 1f)
}

/** A habit chain gains a link: light runs from the top of the card (the anchor) into the badge. */
private fun DrawScope.chain(t: Float, card: Rect, r: Float, badge: Rect, accent: Color, c: RtColors, lights: Boolean, bursts: Boolean) {
    val tile = badge.width
    val mode = if (c.isDark) BlendMode.Plus else BlendMode.SrcOver
    val tone = lerp(c.teal, Color.White, 0.25f)
    val from = Offset(badge.center.x, card.top - tile * 0.2f)
    val run = easeOut(span(t, 0f, 0.45f))
    if (run > 0f) {
        val head = Offset(from.x, from.y + (badge.center.y - from.y) * run)
        val fade = 1f - span(t, 0.55f, 1f)
        drawLine(Brush.verticalGradient(listOf(Color.Transparent, tone.copy(alpha = 0.8f * fade)), from.y, head.y), from, head, strokeWidth = tile * 0.12f, cap = StrokeCap.Round, blendMode = mode)
        drawCircle(Color.White.copy(alpha = 0.9f * fade), radius = tile * 0.09f, center = head)
        // Two small links of the chain on the way down.
        for (k in 0 until 2) {
            val u = span(run, 0.3f + k * 0.3f, 0.5f + k * 0.3f)
            if (u <= 0f) continue
            val y = from.y + (badge.center.y - from.y) * (0.35f + 0.3f * k)
            drawOval(tone.copy(alpha = 0.7f * u * fade), Offset(from.x - tile * 0.09f, y - tile * 0.14f), Size(tile * 0.18f, tile * 0.28f), style = Stroke(tile * 0.035f + 0.6f))
        }
    }
    val land = span(t, 0.4f, 0.95f)
    if (land > 0f && land < 1f) {
        drawCircle(tone.copy(alpha = (1f - land) * 0.8f), radius = tile * (0.55f + 0.8f * easeOut(land)), center = badge.center, style = Stroke(tile * 0.05f * (1f - land) + 1f))
        if (lights) sweep(card, r, land, diagonal = false, tone.copy(alpha = 0.32f), card.height * 0.45f)
    }
    if (bursts) goldDust(2, badge, span(t, 0.4f, 1f), c, count = 6, reach = 0.8f)
}

private fun DrawScope.great(t: Float, card: Rect, r: Float, badge: Rect, c: RtColors, lights: Boolean, bursts: Boolean) {
    val tile = badge.width
    val center = badge.center
    val mode = if (c.isDark) BlendMode.Plus else BlendMode.SrcOver
    val tone = lerp(c.stateStable, Color.White, 0.3f)
    // Glow gathering behind the badge.
    val g = span(t, 0f, 0.45f)
    val a = if (t < 0.45f) 0.15f + 0.35f * g else 0.5f * (1f - span(t, 0.45f, 0.9f))
    if (a > 0f) {
        val rr = tile * (1.5f - 0.75f * easeOut(g))
        drawCircle(Brush.radialGradient(listOf(c.stateStable.copy(alpha = a * c.glow + 0.05f), Color.Transparent), center, rr), radius = rr, center = center, blendMode = mode)
    }
    val s = span(t, 0f, 0.42f)
    if (s < 1f) {
        // Light converges on the badge…
        drawCircle(tone.copy(alpha = 0.25f + 0.6f * s), radius = tile * (1.35f - 0.7f * easeOut(s)), center = center, style = Stroke(tile * 0.04f + 0.6f))
        if (bursts) {
            for (k in 0 until 6) {
                val ang = (PI / 3 * k + PI / 6).toFloat()
                val d = tile * (1.3f - 0.75f * easeOut(s))
                val len = tile * 0.2f * (1f - s * 0.5f)
                val from = Offset(center.x + cos(ang) * d, center.y + sin(ang) * d)
                val to = Offset(center.x + cos(ang) * (d - len), center.y + sin(ang) * (d - len))
                drawLine(tone.copy(alpha = 0.3f + 0.7f * s), from, to, strokeWidth = tile * 0.045f, cap = StrokeCap.Round)
            }
        }
    }
    // …and it sets like a cut crystal.
    val set = span(t, 0.4f, 0.85f)
    if (set > 0f && set < 1f) {
        drawRoundRect(Color.White.copy(alpha = 0.75f * (1f - set)), card.topLeft, card.size, CornerRadius(r), style = Stroke(2.dp.toPx()))
        if (lights) {
            drawPath(hexagon(center, tile * (0.64f + 0.4f * easeOut(set))), tone.copy(alpha = 0.75f * (1f - set)), style = Stroke(tile * 0.03f + 0.5f, join = StrokeJoin.Round))
            sweep(card, r, set, diagonal = false, Color.White.copy(alpha = if (c.isDark) 0.28f else 0.42f), card.height * 0.45f)
        }
    }
}

private fun DrawScope.ascend(t: Float, card: Rect, r: Float, badge: Rect, c: RtColors, lights: Boolean, bursts: Boolean, grand: Boolean) {
    val tile = badge.width
    val center = badge.center
    val mode = if (c.isDark) BlendMode.Plus else BlendMode.SrcOver
    val gold = c.gold
    val perf = c.statePerformance
    val env = sin(PI.toFloat() * t.pow(0.6f))
    if (env > 0f && lights) {
        val tone = lerp(perf, gold, 0.5f)
        // Pillar of light standing on the badge.
        val pw = tile * 0.62f
        val top = card.top - tile * 0.4f
        val bottom = card.bottom
        drawRect(
            Brush.verticalGradient(listOf(Color.Transparent, tone.copy(alpha = 0.36f * env), tone.copy(alpha = 0.26f * env), Color.Transparent), top, bottom),
            Offset(center.x - pw / 2, top), Size(pw, bottom - top), blendMode = mode,
        )
        // Slowly turning rays, long and short.
        val rays = Path()
        val n = 10
        val turn = t * 0.7f
        for (k in 0 until n) {
            val ang = (2 * PI * k / n).toFloat() + turn
            val len = tile * (0.8f + 0.95f * env) * (if (k % 2 == 0) 1f else 0.62f)
            val w = 0.075f
            rays.moveTo(center.x, center.y)
            rays.lineTo(center.x + cos(ang - w) * len, center.y + sin(ang - w) * len)
            rays.lineTo(center.x + cos(ang + w) * len, center.y + sin(ang + w) * len)
            rays.close()
        }
        drawPath(rays, Brush.radialGradient(listOf(tone.copy(alpha = 0.5f * env), tone.copy(alpha = 0.16f * env), Color.Transparent), center, tile * 1.8f), blendMode = mode)
    }
    val r1 = span(t, 0.08f, 0.7f)
    if (r1 > 0f && r1 < 1f) drawCircle(gold.copy(alpha = (1f - r1) * 0.85f), radius = tile * (0.6f + 0.95f * easeOut(r1)), center = center, style = Stroke(tile * 0.06f * (1f - r1) + 1f))
    val r2 = span(t, 0.22f, 0.92f)
    if (r2 > 0f && r2 < 1f) drawCircle(perf.copy(alpha = (1f - r2) * 0.7f), radius = tile * (0.6f + 1.2f * easeOut(r2)), center = center, style = Stroke(tile * 0.045f * (1f - r2) + 0.8f))
    val rim = bell(t, 0.1f, 0.6f)
    if (rim > 0f) drawRoundRect(gold.copy(alpha = rim), card.topLeft, card.size, CornerRadius(r), style = Stroke(2.2.dp.toPx()))
    if (lights) {
        val s = span(t, 0.12f, 0.55f)
        if (s > 0f && s < 1f) sweep(card, r, s, diagonal = true, lerp(gold, Color.White, 0.6f).copy(alpha = 0.5f), card.height * 0.55f)
    }
    if (bursts) {
        val u = span(t, 0.12f, 0.9f)
        if (u > 0f && u < 1f) {
            for (k in 0 until 12) {
                val ang = (PI / 6 * k).toFloat()
                val d = tile * (0.5f + (if (k % 2 == 0) 1.15f else 0.8f) * easeOut(u))
                val p = Offset(center.x + cos(ang) * d, center.y + sin(ang) * d + tile * 0.35f * u * u)
                glint(p, tile * 0.08f * (1f - u * 0.7f), (if (k % 2 == 0) gold else lerp(perf, Color.White, 0.4f)).copy(alpha = 1f - u))
            }
        }
        // The star crown settling above the badge.
        val crown = span(t, 0.35f, 0.8f)
        if (crown > 0f) {
            val a = 1f - span(t, 0.85f, 1f)
            for (k in -2..2) {
                val p = Offset(center.x + k * tile * 0.22f, center.y - tile * (0.75f + 0.06f * (2 - kotlin.math.abs(k))) - tile * 0.2f * (1f - easeOut(crown)))
                glint(p, tile * (if (k == 0) 0.11f else 0.075f) * easeOut(crown), gold.copy(alpha = a))
            }
        }
        if (grand) goldDust(4, badge, span(t, 0.3f, 1f), c, count = 7, reach = 1.5f)
    }
}

/** A soft band of light sweeping across the card (diagonally, or top to bottom), clipped to it. */
private fun DrawScope.sweep(rect: Rect, corner: Float, s: Float, diagonal: Boolean, color: Color, width: Float) {
    val clip = Path().apply { addRoundRect(RoundRect(rect, CornerRadius(corner))) }
    val dir = if (diagonal) Offset(0.7071f, -0.7071f) else Offset(0f, 1f)
    val from = if (diagonal) rect.bottomLeft - dir * (width * 1.2f) else Offset(rect.center.x, rect.top - width * 1.2f)
    val to = if (diagonal) rect.topRight + dir * (width * 1.2f) else Offset(rect.center.x, rect.bottom + width * 1.2f)
    val p = from + (to - from) * s
    clipPath(clip) {
        drawRect(Brush.linearGradient(listOf(Color.Transparent, color, Color.Transparent), p - dir * width, p + dir * width), rect.topLeft, rect.size)
    }
}

/** Gold dust rising from the badge and drifting as it fades. */
private fun DrawScope.goldDust(i: Int, rect: Rect, t: Float, c: RtColors, count: Int, reach: Float) {
    if (t <= 0f || t >= 1f) return
    val tile = rect.width
    for (k in 0 until count) {
        val delay = noise(i, k, 3) * 0.25f
        val u = span(t, delay, delay + 0.72f)
        if (u <= 0f || u >= 1f) continue
        val x0 = rect.left + tile * (0.15f + 0.7f * noise(i, k, 1))
        val y0 = rect.top + tile * (0.25f + 0.5f * noise(i, k, 2))
        val rise = tile * (0.7f + 0.8f * noise(i, k, 4)) * reach * easeOut(u)
        val drift = sin(u * PI.toFloat() * 1.5f + noise(i, k, 5) * 6f) * tile * 0.12f
        val p = Offset(x0 + drift, y0 - rise)
        val a = (1f - u).pow(1.3f) * (u * 6f).coerceAtMost(1f)
        val col = lerp(c.gold, Color.White, noise(i, k, 6) * 0.5f).copy(alpha = a)
        val size = tile * (0.035f + 0.03f * noise(i, k, 7)) * (1f - 0.5f * u)
        if (k % 3 == 0) glint(p, size * 2.2f, col) else drawCircle(col, radius = size, center = p)
    }
}

/** A four-pointed glint of light. */
private fun DrawScope.glint(p: Offset, r: Float, color: Color) {
    if (r <= 0f) return
    val path = Path().apply {
        moveTo(p.x, p.y - r); quadraticTo(p.x, p.y, p.x + r, p.y)
        quadraticTo(p.x, p.y, p.x, p.y + r); quadraticTo(p.x, p.y, p.x - r, p.y)
        quadraticTo(p.x, p.y, p.x, p.y - r); close()
    }
    drawPath(path, color)
}

private fun hexagon(center: Offset, r: Float): Path = Path().apply {
    for (k in 0 until 6) {
        val a = (PI / 3 * k - PI / 2).toFloat()
        val x = center.x + cos(a) * r
        val y = center.y + sin(a) * r
        if (k == 0) moveTo(x, y) else lineTo(x, y)
    }
    close()
}

internal fun easeOut(t: Float): Float = 1f - (1f - t) * (1f - t) * (1f - t)

/** A damped spring: a quick overshoot that settles (peak ≈ [amp] at about a sixth of the time). */
internal fun spring(t: Float, amp: Float): Float = amp * 2.4f * exp(-5f * t) * sin(9f * t)

/** Where [t] is between [a] and [b], clamped to 0..1. */
internal fun span(t: Float, a: Float, b: Float): Float = ((t - a) / (b - a)).coerceIn(0f, 1f)

/** 0 → 1 → 0 between [a] and [b]. */
internal fun bell(t: Float, a: Float, b: Float): Float = if (t <= a || t >= b) 0f else sin(PI.toFloat() * (t - a) / (b - a))

/** A stable pseudo-random number 0..1 for particle [k] (no allocation, same every frame). */
private fun noise(i: Int, k: Int, salt: Int): Float {
    val v = sin(i * 12.9898f + k * 78.233f + salt * 37.719f) * 43758.547f
    return v - floor(v)
}
