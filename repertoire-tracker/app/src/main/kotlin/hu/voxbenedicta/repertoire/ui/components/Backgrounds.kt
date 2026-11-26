package hu.voxbenedicta.repertoire.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import hu.voxbenedicta.repertoire.ui.theme.Rt
import kotlin.math.PI
import kotlin.math.sin
import kotlin.random.Random

/**
 * Deep layered backdrop: dark gradient, two soft light sources and slowly drifting
 * motes of light (the motes only when animations are enabled).
 */
@Composable
fun GameBackground(modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    val c = Rt.colors
    Box(
        modifier
            .fillMaxSize()
            .background(Brush.verticalGradient(listOf(c.background, c.backgroundDeep)))
            .drawBehind {
                val g = c.glow
                drawRect(
                    Brush.radialGradient(
                        listOf(c.worldAccent.copy(alpha = 0.16f * g), Color.Transparent),
                        center = Offset(size.width * 0.95f, size.height * 0.08f),
                        radius = size.width * 0.9f,
                    ),
                )
                drawRect(
                    Brush.radialGradient(
                        listOf(c.teal.copy(alpha = 0.08f * g), Color.Transparent),
                        center = Offset(size.width * 0.05f, size.height * 0.55f),
                        radius = size.width * 0.85f,
                    ),
                )
                drawRect(
                    Brush.radialGradient(
                        listOf(c.gold.copy(alpha = 0.06f * g), Color.Transparent),
                        center = Offset(size.width * 0.5f, size.height * 1.05f),
                        radius = size.width,
                    ),
                )
            },
    ) {
        if (Rt.prefs.particles && c.isDark) DriftingMotes(Modifier.fillMaxSize())
        content()
    }
}

private class Mote(val x: Float, val y: Float, val r: Float, val speed: Float, val phase: Float, val alpha: Float, val hue: Int)

@Composable
private fun DriftingMotes(modifier: Modifier) {
    val c = Rt.colors
    val motes = remember {
        val rnd = Random(7)
        List(26) {
            Mote(
                x = rnd.nextFloat(), y = rnd.nextFloat(), r = 0.6f + rnd.nextFloat() * 1.6f,
                speed = 0.15f + rnd.nextFloat() * 0.5f, phase = rnd.nextFloat() * 6.28f,
                alpha = 0.15f + rnd.nextFloat() * 0.35f, hue = rnd.nextInt(3),
            )
        }
    }
    val t by rememberInfiniteTransition(label = "motes").animateFloat(
        initialValue = 0f, targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(60_000, easing = LinearEasing), RepeatMode.Restart),
        label = "motesT",
    )
    Canvas(modifier) {
        val colors = listOf(c.gold, c.teal, c.violet)
        for (m in motes) {
            val y = ((m.y - t * m.speed * 2f) % 1f + 1f) % 1f
            val x = m.x + 0.02f * sin(2 * PI.toFloat() * t * 6 + m.phase)
            val twinkle = 0.6f + 0.4f * sin(2 * PI.toFloat() * t * 20 * m.speed + m.phase)
            val col = colors[m.hue]
            val center = Offset(x * size.width, y * size.height)
            drawCircle(col.copy(alpha = m.alpha * twinkle * 0.35f), radius = m.r * 4f * density, center = center)
            drawCircle(col.copy(alpha = m.alpha * twinkle), radius = m.r * density, center = center)
        }
    }
}
