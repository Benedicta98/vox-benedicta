package hu.voxbenedicta.repertoire.ui.celebration

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import hu.voxbenedicta.repertoire.domain.engage.Rarity
import hu.voxbenedicta.repertoire.domain.milestone.Achievement
import hu.voxbenedicta.repertoire.ui.AchievementMedallion
import hu.voxbenedicta.repertoire.ui.color
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.cosmos.LocalFx
import hu.voxbenedicta.repertoire.ui.cosmos.LocalWorld
import hu.voxbenedicta.repertoire.ui.cosmos.heroFlare
import hu.voxbenedicta.repertoire.ui.theme.Cinzel
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.theme.RtColors
import hu.voxbenedicta.repertoire.ui.medalsInSpace
import hu.voxbenedicta.repertoire.ui.space.rememberMedalTurn
import hu.voxbenedicta.repertoire.ui.space.turnedBy
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/*
 * Ceremonial building blocks shared by the session reward and the in-app celebrations:
 * slowly turning light rays, a crest medallion that forms piece by piece, a trophy rising
 * on a pedestal in a beam of light and a gilded milestone seal. Every one of them takes an
 * explicit progress (0–1), so the same drawing serves the cinematic sequence, the calm
 * static mode and the screenshot tests. Only the slow ray rotation reads the shared clock,
 * and only inside the draw phase.
 */

internal const val TAU = (2 * PI).toFloat()

internal fun ease(t: Float): Float = (1f - (1f - t.coerceIn(0f, 1f)).let { it * it * it })

/** 0 before [a], 1 after [b], smooth in between. */
internal fun span(t: Float, a: Float, b: Float): Float = ((t - a) / (b - a)).coerceIn(0f, 1f).let { it * it * (3 - 2 * it) }

/** The glow colour of a rarity; Mythic shifts through the iridescent spectrum over [phase]. */
fun rarityGlow(rarity: Rarity?, c: RtColors, phase: Float = 0f): Color = when (rarity) {
    null -> c.textTertiary
    Rarity.MYTHIC -> {
        val spectrum = listOf(Color(0xFF7DF9FF), Color(0xFFB79CFF), Color(0xFFFF9BD8), Color(0xFFFFE08A))
        val p = ((phase % 1f) + 1f) % 1f * spectrum.size
        val i = p.toInt() % spectrum.size
        lerp(spectrum[i], spectrum[(i + 1) % spectrum.size], p - p.toInt())
    }
    else -> rarity.color(c)
}

/** Light rays fanning out of [center]; [turn] in degrees. */
fun DrawScope.ceremonyRays(center: Offset, radius: Float, color: Color, turn: Float, strength: Float, count: Int = 14) {
    if (strength <= 0.01f) return
    rotate(turn, center) {
        for (i in 0 until count) {
            val a = TAU * i / count
            val w = if (i % 2 == 0) 0.075f else 0.04f
            val len = radius * (if (i % 2 == 0) 1f else 0.72f)
            val p = Path().apply {
                moveTo(center.x, center.y)
                lineTo(center.x + cos(a - w) * len, center.y + sin(a - w) * len)
                lineTo(center.x + cos(a + w) * len, center.y + sin(a + w) * len)
                close()
            }
            drawPath(p, Brush.radialGradient(listOf(color.copy(alpha = 0.30f * strength), Color.Transparent), center, len))
        }
    }
    drawCircle(Brush.radialGradient(listOf(color.copy(alpha = 0.42f * strength), color.copy(alpha = 0.08f * strength), Color.Transparent), center, radius * 0.55f), radius * 0.55f, center)
}

/** Rays and glow behind a ceremonial object; turns slowly when motion is allowed. */
@Composable
fun CeremonyHalo(color: Color, modifier: Modifier = Modifier, strength: Float = 1f, rays: Boolean = true) {
    val clock = LocalCosmicClock.current
    val motion = LocalFx.current.motion
    Canvas(modifier) {
        val turn = if (motion) clock.time.value * 4f else 8f
        val r = size.minDimension / 2
        if (rays) ceremonyRays(center, r, color, turn, strength)
        else drawCircle(Brush.radialGradient(listOf(color.copy(alpha = 0.38f * strength), Color.Transparent), center, r * 0.6f), r * 0.6f, center)
    }
}

private fun star4Path(c: Offset, r: Float, inner: Float = 0.22f): Path = Path().apply {
    moveTo(c.x, c.y - r)
    lineTo(c.x + r * inner, c.y - r * inner); lineTo(c.x + r, c.y); lineTo(c.x + r * inner, c.y + r * inner)
    lineTo(c.x, c.y + r); lineTo(c.x - r * inner, c.y + r * inner); lineTo(c.x - r, c.y); lineTo(c.x - r * inner, c.y - r * inner)
    close()
}

/** A small four-pointed star (constellations, bullets, crowns). */
fun DrawScope.starGlyph(c: Offset, r: Float, color: Color, glow: Float = 0.35f) {
    // A star that has not begun to form draws nothing (a radial gradient needs a radius > 0).
    if (r <= 0f || color.alpha <= 0f) return
    if (glow > 0f) drawCircle(Brush.radialGradient(listOf(color.copy(alpha = glow * color.alpha), Color.Transparent), c, r * 2.4f), r * 2.4f, c)
    drawPath(star4Path(c, r), color)
}

/**
 * The level crest: a gilded ring that assembles segment by segment, a jewelled plate,
 * laurels and a crown star, with the level numeral in the world's metal. [forming] 0–1.
 */
@Composable
fun LevelCrest(level: Int, modifier: Modifier = Modifier, size: Dp = 168.dp, forming: Float = 1f) {
    val c = Rt.colors
    val world = LocalWorld.current
    val metal = if (c.isDark) world.metal else world.metalLight
    Box(modifier.size(size), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(size)) {
            val r = this.size.minDimension / 2
            val f = forming.coerceIn(0f, 1f)
            drawCircle(Brush.radialGradient(listOf(c.gold.copy(alpha = 0.38f * f * c.glow), Color.Transparent), center, r), r, center)
            // Ring of 24 segments appearing clockwise from the top.
            val segs = 24
            val shown = f * 1.35f * segs
            val ringR = r * 0.80f
            val metalBrush = Brush.linearGradient(metal, Offset(center.x - r, center.y - r), Offset(center.x + r, center.y + r))
            for (i in 0 until segs) {
                val k = (shown - i).coerceIn(0f, 1f)
                if (k <= 0f) break
                val start = -90f + i * 360f / segs + 2.2f
                val sweep = (360f / segs - 4.4f) * k
                drawArc(metalBrush, start, sweep, false, Offset(center.x - ringR, center.y - ringR), Size(ringR * 2, ringR * 2), style = Stroke(r * 0.07f, cap = StrokeCap.Butt))
            }
            drawCircle(metalBrush, r * 0.9f, center, alpha = 0.35f * span(f, 0.2f, 0.6f), style = Stroke(r * 0.012f))
            // Cardinal diamonds.
            val d = span(f, 0.45f, 0.75f)
            if (d > 0f) {
                for (k in 0 until 4) {
                    val a = TAU * k / 4 - PI.toFloat() / 2
                    val p = Offset(center.x + cos(a) * ringR, center.y + sin(a) * ringR)
                    drawPath(star4Path(p, r * 0.1f * d, 0.35f), metal[1])
                }
            }
            // Jewelled hexagon plate.
            val plate = span(f, 0.25f, 0.65f)
            if (plate > 0f) {
                val hr = r * 0.58f * (0.85f + 0.15f * plate)
                val hex = Path().apply {
                    for (k in 0 until 6) {
                        val a = TAU * k / 6 - PI.toFloat() / 2
                        val p = Offset(center.x + cos(a) * hr, center.y + sin(a) * hr)
                        if (k == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y)
                    }
                    close()
                }
                drawPath(hex, Brush.verticalGradient(listOf(lerp(c.surfaceHighest, c.gold, 0.12f), c.backgroundDeep), center.y - hr, center.y + hr), alpha = plate)
                drawPath(hex, metalBrush, alpha = plate, style = Stroke(r * 0.03f))
                drawPath(hex, Brush.radialGradient(listOf(c.gold.copy(alpha = 0.25f), Color.Transparent), Offset(center.x - hr * 0.3f, center.y - hr * 0.4f), hr), alpha = plate)
            }
            // Laurels rising on both sides.
            val laurel = span(f, 0.5f, 0.95f)
            if (laurel > 0f) {
                val leaves = 7
                for (side in listOf(-1f, 1f)) {
                    for (i in 0 until leaves) {
                        val k = (laurel * leaves - i).coerceIn(0f, 1f)
                        if (k <= 0f) break
                        val a = PI.toFloat() / 2 + side * (0.35f + i * 0.2f)
                        val p = Offset(center.x + cos(a) * r * 0.97f, center.y + sin(a) * r * 0.97f)
                        rotate((a * 180f / PI.toFloat()) + 90f * side, p) {
                            drawOval(metal[1].copy(alpha = 0.9f * k), Offset(p.x - r * 0.05f, p.y - r * 0.11f), Size(r * 0.1f, r * 0.22f))
                        }
                    }
                }
            }
            val crown = span(f, 0.8f, 1f)
            if (crown > 0f) {
                val p = Offset(center.x, center.y - r * 0.99f)
                starGlyph(p, r * 0.14f * crown, lerp(metal[0], Color.White, 0.3f), 0.6f)
            }
        }
        val numeral = span(forming, 0.55f, 0.95f)
        Text(
            "$level",
            style = TextStyle(
                fontFamily = Cinzel, fontWeight = FontWeight.ExtraBold, fontSize = (size.value * 0.26f).sp,
                brush = Brush.verticalGradient(metal),
            ),
            modifier = Modifier.graphicsLayer {
                alpha = numeral
                scaleX = 0.8f + 0.2f * numeral
                scaleY = 0.8f + 0.2f * numeral
            },
        )
    }
}

/**
 * An achievement rising on a pedestal inside a beam of light coloured by its rarity.
 * [reveal] 0–1.
 */
@Composable
fun TrophyPedestal(achievement: Achievement, modifier: Modifier = Modifier, size: Dp = 220.dp, reveal: Float = 1f) {
    val c = Rt.colors
    val world = LocalWorld.current
    val metal = if (c.isDark) world.metal else world.metalLight
    val tint = rarityGlow(achievement.rarity, c, 0.2f)
    val clock = LocalCosmicClock.current
    val motion = LocalFx.current.motion
    val turn = rememberMedalTurn()
    val space = medalsInSpace()
    Box(modifier.size(size, size * 1.15f).then(if (space) Modifier.turnedBy(turn) else Modifier), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(size, size * 1.15f)) {
            val w = this.size.width
            val h = this.size.height
            val beam = span(reveal, 0f, 0.45f)
            val pedestalY = h * 0.84f
            // Beam from above.
            val top = w * 0.08f
            val bottom = w * 0.42f * (0.4f + 0.6f * beam)
            val beamPath = Path().apply {
                moveTo(w / 2 - top, 0f); lineTo(w / 2 + top, 0f)
                lineTo(w / 2 + bottom, pedestalY); lineTo(w / 2 - bottom, pedestalY); close()
            }
            drawPath(beamPath, Brush.verticalGradient(listOf(tint.copy(alpha = 0.05f * beam), tint.copy(alpha = 0.32f * beam)), 0f, pedestalY), blendMode = if (c.isDark) BlendMode.Plus else BlendMode.SrcOver)
            // Motes drifting down the beam.
            val t = if (motion) clock.time.value else 0f
            for (i in 0 until 9) {
                val ph = ((i * 0.37f + t * 0.06f * (1 + i % 3)) % 1f)
                val x = w / 2 + (((i * 73) % 100) / 100f - 0.5f) * bottom * 1.4f * ph
                drawCircle(tint.copy(alpha = 0.55f * beam * sin(ph * PI.toFloat())), (1.2f + i % 3).dp.toPx() * 0.6f, Offset(x, ph * pedestalY))
            }
            // Pedestal: two stacked ellipses with a metal rim.
            val pw = w * 0.56f
            val ph2 = h * 0.07f
            val rise = span(reveal, 0.1f, 0.5f)
            drawOval(Brush.verticalGradient(listOf(c.surfaceHighest, c.backgroundDeep), pedestalY, pedestalY + ph2 * 1.6f), Offset(w / 2 - pw / 2, pedestalY), Size(pw, ph2 * 1.6f), alpha = rise)
            drawOval(Brush.linearGradient(metal), Offset(w / 2 - pw / 2, pedestalY - ph2 / 2), Size(pw, ph2), alpha = rise, style = Stroke(1.4.dp.toPx()))
            drawOval(Brush.radialGradient(listOf(tint.copy(alpha = 0.45f * beam), Color.Transparent), Offset(w / 2, pedestalY), pw / 2), Offset(w / 2 - pw / 2, pedestalY - ph2 / 2), Size(pw, ph2))
            // Halo behind the medallion.
            val medY = h * 0.48f
            drawCircle(Brush.radialGradient(listOf(tint.copy(alpha = 0.5f * beam), Color.Transparent), Offset(w / 2, medY), w * 0.38f), w * 0.38f, Offset(w / 2, medY))
            if (reveal > 0.85f) heroFlare(Offset(w / 2 + w * 0.2f, medY - w * 0.2f), 4.dp.toPx(), tint, span(reveal, 0.85f, 1f))
        }
        val m = span(reveal, 0.25f, 0.85f)
        AchievementMedallion(
            achievement, unlocked = true, size = size * (if (space) 0.58f else 0.5f),
            // It rises spinning and slows down before the eyes; a finger can turn it on.
            turn = { (1f - ease(m)) * -2.5f * TAU + turn.yaw.floatValue },
            modifier = Modifier.graphicsLayer {
                alpha = m
                scaleX = 0.6f + 0.4f * ease(m)
                scaleY = 0.6f + 0.4f * ease(m)
                translationY = (1f - ease(m)) * 40.dp.toPx() - size.toPx() * 0.04f
            },
        )
    }
}

/** A gilded seal for piece milestones: the ring fills to [threshold] % as [forming] grows. */
@Composable
fun MilestoneSeal(threshold: Int, color: Color, modifier: Modifier = Modifier, size: Dp = 150.dp, forming: Float = 1f) {
    val c = Rt.colors
    val world = LocalWorld.current
    val metal = if (c.isDark) world.metal else world.metalLight
    Box(modifier.size(size), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(size)) {
            val r = this.size.minDimension / 2
            val f = ease(forming)
            drawCircle(Brush.radialGradient(listOf(color.copy(alpha = 0.3f * c.glow * f), Color.Transparent), center, r), r, center)
            val ringR = r * 0.78f
            val tl = Offset(center.x - ringR, center.y - ringR)
            drawCircle(c.surfaceHighest.copy(alpha = 0.6f), ringR, center, style = Stroke(r * 0.1f))
            drawArc(Brush.sweepGradient(listOf(lerp(color, Color.White, 0.2f), color, lerp(color, Color.White, 0.35f)), center), -90f, 360f * threshold / 100f * f, false, tl, Size(ringR * 2, ringR * 2), style = Stroke(r * 0.1f, cap = StrokeCap.Round))
            for (k in 0 until 20) {
                val a = TAU * k / 20 - PI.toFloat() / 2
                val inner = if (k % 5 == 0) r * 0.9f else r * 0.93f
                drawLine(Brush.linearGradient(metal), Offset(center.x + cos(a) * inner, center.y + sin(a) * inner), Offset(center.x + cos(a) * r * 0.98f, center.y + sin(a) * r * 0.98f), strokeWidth = r * 0.018f, alpha = 0.8f)
            }
            drawCircle(Brush.linearGradient(metal), r * 0.64f, center, alpha = 0.7f, style = Stroke(r * 0.015f))
        }
        Text(
            "${(threshold * ease(forming)).toInt()}%",
            style = TextStyle(fontFamily = Cinzel, fontWeight = FontWeight.Bold, fontSize = (size.value * 0.2f).sp, brush = Brush.verticalGradient(metal)),
        )
    }
}
