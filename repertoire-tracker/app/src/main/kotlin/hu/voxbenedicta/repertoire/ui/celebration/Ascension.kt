package hu.voxbenedicta.repertoire.ui.celebration

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.xp.Ascension
import hu.voxbenedicta.repertoire.domain.xp.LevelTier
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.cosmos.LocalFx
import hu.voxbenedicta.repertoire.ui.cosmos.LocalWorld
import hu.voxbenedicta.repertoire.ui.theme.MonumentalStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.titleRes
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.sin

/**
 * The level-up ceremony, in three degrees. A new level: the crest forms and the numeral
 * rolls over. A new rank: the camera moves in, a ring of rank gems lights one by one
 * around the crest, a second fan of light turns against the first and a shock of light
 * runs out. A legendary rank: all of that, a golden flood of light and a crown of stars
 * orbiting the crest.
 */
@Composable
internal fun AscensionContent(e: Celebration.LevelUp, form: Float, f: () -> Float) {
    val c = Rt.colors
    val world = LocalWorld.current
    val metal = if (c.isDark) world.metal else world.metalLight
    val ascension = e.ascension
    val tier = LevelTier.forLevel(e.level)
    val grand = ascension != Ascension.LEVEL
    EyebrowLine(
        stringResource(
            when (ascension) {
                Ascension.LEVEL -> R.string.level_up
                Ascension.RANK -> R.string.ascend_rank
                Ascension.LEGENDARY -> R.string.ascend_legendary
            },
        ),
        color = c.gold, centered = true, modifier = Modifier.testTag("ascension_${ascension.name.lowercase()}"),
    )
    Spacer(Modifier.height(10.dp))
    Box(contentAlignment = Alignment.Center) {
        if (grand) RankCrown(tier, ascension == Ascension.LEGENDARY, form, Modifier.size(244.dp))
        LevelCrest(e.level, size = 184.dp, forming = form)
    }
    Spacer(Modifier.height(10.dp))
    RollingLevel(e.from, e.level, span(form, 0.5f, 0.82f))
    if (grand) {
        FitText(
            stringResource(tier.titleRes),
            MonumentalStyle.copy(fontSize = if (ascension == Ascension.LEGENDARY) 30.sp else 26.sp, lineHeight = 34.sp, brush = Brush.linearGradient(metal)),
            c.gold, Modifier.graphicsLayer { val k = span(f(), 0.68f, 0.92f); alpha = k; translationY = (1f - k) * 10.dp.toPx() },
            maxLines = 1, minScale = 0.6f, textAlign = TextAlign.Center,
        )
        Text(
            stringResource(R.string.ascend_from_rank, stringResource(LevelTier.forLevel(e.from).titleRes)),
            style = MaterialTheme.typography.labelMedium, color = c.textTertiary, textAlign = TextAlign.Center,
            modifier = Modifier.graphicsLayer { alpha = span(f(), 0.75f, 0.95f) },
        )
    } else {
        Text(
            stringResource(tier.titleRes), style = MaterialTheme.typography.titleMedium, color = c.gold,
            textAlign = TextAlign.Center, modifier = Modifier.graphicsLayer { alpha = span(f(), 0.7f, 0.92f) },
        )
    }
    Spacer(Modifier.height(8.dp))
    Text(
        stringResource(R.string.level_disclaimer), style = MaterialTheme.typography.bodySmall,
        color = c.textTertiary, textAlign = TextAlign.Center, modifier = Modifier.graphicsLayer { alpha = span(f(), 0.8f, 1f) },
    )
}

/** "Level 9" rolling over into "Level 10": the old numeral rises away as the new one arrives. */
@Composable
private fun RollingLevel(from: Int, to: Int, k: Float) {
    val c = Rt.colors
    val style = MonumentalStyle.copy(fontSize = 28.sp, lineHeight = 34.sp)
    Box(Modifier.clipToBounds().testTag("rolling_level"), contentAlignment = Alignment.Center) {
        if (k < 1f && from in 1 until to) {
            Text(
                stringResource(R.string.level_n, from), style = style, color = c.textSecondary,
                modifier = Modifier.graphicsLayer { alpha = 1f - k; translationY = -k * 34.dp.toPx() },
            )
        }
        Text(
            stringResource(R.string.level_n, to), style = style, color = c.textPrimary,
            modifier = Modifier.graphicsLayer { alpha = k; translationY = (1f - k) * 34.dp.toPx() },
        )
    }
}

/**
 * Around the crest of a new rank: one gem for each rank reached, lighting one by one along
 * the upper arc; for a legendary rank also a crown of twelve stars turning around it.
 */
@Composable
private fun RankCrown(tier: LevelTier, legendary: Boolean, form: Float, modifier: Modifier) {
    val c = Rt.colors
    val clock = LocalCosmicClock.current
    val motion = LocalFx.current.motion
    val world = LocalWorld.current
    val metal = if (c.isDark) world.metal else world.metalLight
    Canvas(modifier) {
        val r = size.minDimension / 2
        val gems = tier.ordinal + 1
        val total = LevelTier.entries.size
        // The rank's arc: every rank has a seat, the ones reached are lit.
        for (k in 0 until total) {
            val a = (PI + PI * (k + 0.5) / total).toFloat()
            val p = Offset(center.x + cos(a) * r * 0.93f, center.y + sin(a) * r * 0.93f)
            val lit = k < gems
            val appear = span(form, 0.35f + 0.05f * k, 0.5f + 0.05f * k)
            if (lit) {
                drawCircle(Brush.radialGradient(listOf(c.gold.copy(alpha = 0.55f * appear), Color.Transparent), p, r * 0.12f), r * 0.12f, p, blendMode = if (c.isDark) BlendMode.Plus else BlendMode.SrcOver)
                starGlyph(p, r * 0.05f * (0.6f + 0.4f * appear), lerp(metal[1], Color.White, if (k == gems - 1) 0.5f else 0f).copy(alpha = appear), glow = 0.4f)
            } else {
                drawCircle(metal[2].copy(alpha = 0.35f * appear), r * 0.022f, p, style = Stroke(1.2f))
            }
        }
        if (legendary) {
            val turn = if (motion) clock.time.value * 0.35f else 0f
            val crown = span(form, 0.55f, 0.95f)
            for (k in 0 until 12) {
                val a = (2 * PI * k / 12).toFloat() + turn
                val p = Offset(center.x + cos(a) * r * 1.02f, center.y + sin(a) * r * 1.02f)
                starGlyph(p, r * (if (k % 3 == 0) 0.045f else 0.03f) * crown, c.gold.copy(alpha = crown), glow = 0.5f)
            }
        }
    }
}

/**
 * Behind a new rank: a second fan of light turning against the first and a shock of light
 * running out; behind a legendary rank also a golden flood of light and a vast sunburst.
 */
@Composable
internal fun AscensionSky(ascension: Ascension, form: () -> Float, ceremonial: Boolean, modifier: Modifier) {
    val c = Rt.colors
    val clock = LocalCosmicClock.current
    val motion = LocalFx.current.motion
    val accent = lerp(c.worldAccent, c.teal, 0.3f)
    Canvas(modifier.testTag("ascension_sky")) {
        val t = form()
        val center = Offset(size.width / 2, size.height / 2)
        val far = max(size.width, size.height)
        val turn = if (motion) clock.time.value * 6f else 20f
        val legendary = ascension == Ascension.LEGENDARY
        if (legendary) {
            ceremonyRays(center, far * 0.9f, c.gold, turn * 0.5f, span(t, 0.2f, 0.7f) * 0.9f, count = 28)
        }
        ceremonyRays(center, far * 0.62f, accent, -turn, span(t, 0.3f, 0.8f) * 0.8f, count = 10)
        if (!ceremonial) return@Canvas
        // Shock of light as the crest completes (two for a legendary rank).
        for (w in 0 until (if (legendary) 2 else 1)) {
            val u = span(t, 0.55f + w * 0.12f, 1f)
            if (u > 0f && u < 1f) {
                drawCircle((if (w == 0) c.gold else accent).copy(alpha = 0.6f * (1f - u)), size.minDimension * 0.2f + far * 0.7f * u, center, style = Stroke((10f * (1f - u) + 2f) * density))
            }
        }
        if (legendary) {
            val flood = bell(t, 0.45f, 0.8f)
            if (flood > 0f) {
                drawRect(Brush.radialGradient(listOf(lerp(c.gold, Color.White, 0.5f).copy(alpha = 0.55f * flood), c.gold.copy(alpha = 0.18f * flood), Color.Transparent), center, far * 0.8f))
            }
        }
    }
}

private fun bell(t: Float, a: Float, b: Float): Float = if (t <= a || t >= b) 0f else sin(PI.toFloat() * (t - a) / (b - a))
