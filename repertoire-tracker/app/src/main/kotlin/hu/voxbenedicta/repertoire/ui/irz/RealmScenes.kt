package hu.voxbenedicta.repertoire.ui.irz

import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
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
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.domain.irz.Perspective
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.theme.Rt
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.sin
import kotlin.random.Random

/**
 * The four IRZ worlds. Each has a scene of its own — light rising through organ pipes, ink on
 * staves, drifting ribbons of air, rings on still water — lit by how much of that side of the
 * work has been explored ([light] 0–1). They share one clock and one horizon, so moving between
 * them feels like turning around in the same place.
 */
@Composable
fun RealmScene(perspective: Perspective, light: Float, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val color = perspective.color(c)
    val clock = LocalCosmicClock.current
    val motion = Rt.fx.motion
    val art = remember(perspective) { Random(perspective.ordinal * 977 + 5).let { r -> FloatArray(64) { r.nextFloat() } } }
    val ribbon = remember { Path() }
    val strength = 0.35f + 0.65f * light.coerceIn(0f, 1f)
    Canvas(modifier) {
        val t = if (motion) clock.time.value else 4f
        clipRect {
            // The common horizon.
            drawRect(Brush.radialGradient(listOf(color.copy(alpha = (0.10f + 0.16f * strength) * (0.6f + 0.4f * c.glow)), Color.Transparent), Offset(size.width * 0.72f, size.height * 0.9f), size.width * 0.75f))
            when (perspective) {
                Perspective.PLAY -> pipes(color, art, t, strength, c.isDark)
                Perspective.COMPOSE -> staves(color, art, t, strength, c.isDark)
                Perspective.IMPROVISE -> ribbons(color, art, t, strength, ribbon, c.isDark)
                Perspective.LISTEN -> rings(color, art, t, strength)
            }
        }
    }
}

private fun DrawScope.pipes(color: Color, art: FloatArray, t: Float, a: Float, dark: Boolean) {
    val n = 19
    val w = size.width / (n + 3)
    for (i in 0 until n) {
        val x = (i + 1.6f) * w
        val arch = 1f - abs(i - (n - 1) / 2f) / (n / 2f)
        val breath = 0.85f + 0.15f * sin(t * (0.5f + art[i]) + art[i + 20] * 6.28f)
        val h = size.height * (0.24f + 0.56f * arch * (0.8f + 0.2f * art[i]))
        val top = size.height - h
        val body = Brush.verticalGradient(listOf(lerp(color, Color.White, if (dark) 0.35f else 0f).copy(alpha = 0.34f * a * breath), color.copy(alpha = 0.03f)), top, size.height)
        drawRect(body, Offset(x, top), Size(w * 0.62f, h))
        drawLine(lerp(color, Color.White, 0.5f).copy(alpha = 0.5f * a * breath), Offset(x + w * 0.16f, top), Offset(x + w * 0.16f, size.height), 1.dp.toPx())
        // The mouth of the pipe.
        drawLine(color.copy(alpha = 0.6f * a), Offset(x, size.height * 0.93f - arch * 6.dp.toPx()), Offset(x + w * 0.62f, size.height * 0.93f - arch * 6.dp.toPx()), 1.4.dp.toPx())
        // Sound rising as a mote of light.
        val rise = (t * (0.05f + 0.05f * art[i + 21]) + art[i + 40]) % 1f
        drawCircle(color.copy(alpha = 0.7f * a * (1f - rise)), 1.6.dp.toPx(), Offset(x + w * 0.31f, top - rise * size.height * 0.3f))
    }
}

private fun DrawScope.staves(color: Color, art: FloatArray, t: Float, a: Float, dark: Boolean) {
    val gap = size.height / 11f
    val lift = { x: Float, row: Int -> sin(x / size.width * PI.toFloat() * 1.3f + row * 0.9f + t * 0.08f) * gap * 0.9f }
    for (row in 0 until 2) {
        val y0 = size.height * (0.16f + row * 0.46f)
        for (l in 0 until 5) {
            var px = 0f
            var py = y0 + l * gap * 0.62f + lift(0f, row)
            for (k in 1..24) {
                val x = size.width * k / 24f
                val y = y0 + l * gap * 0.62f + lift(x, row)
                drawLine(color.copy(alpha = 0.26f * a + 0.05f), Offset(px, py), Offset(x, y), 1.dp.toPx())
                px = x; py = y
            }
        }
        // Notes appear as if a pen were passing.
        val pen = (t * 0.045f + row * 0.5f) % 1.25f
        for (k in 0 until 13) {
            val u = (k + 0.7f) / 13f
            val fresh = (1f - abs(pen - u) * 5f).coerceIn(0f, 1f)
            val x = size.width * u
            val y = y0 + (art[row * 13 + k] * 4f) * gap * 0.62f + lift(x, row)
            val ink = lerp(color, if (dark) Color.White else Color.Black, 0.25f * fresh).copy(alpha = (0.3f + 0.6f * fresh) * a)
            drawOval(ink, Offset(x - gap * 0.36f, y - gap * 0.26f), Size(gap * 0.72f, gap * 0.52f))
            val up = art[row * 13 + k] > 0.5f
            drawLine(ink, Offset(x + if (up) gap * 0.33f else -gap * 0.33f, y), Offset(x + if (up) gap * 0.33f else -gap * 0.33f, y + (if (up) -1 else 1) * gap * 1.7f), 1.2.dp.toPx(), StrokeCap.Round)
        }
    }
}

private fun DrawScope.ribbons(color: Color, art: FloatArray, t: Float, a: Float, path: Path, dark: Boolean) {
    val tint = listOf(color, lerp(color, Color(0xFFF2C14E), 0.5f), lerp(color, Color(0xFFE879F9), 0.45f))
    for (r in 0 until 3) {
        path.rewind()
        val base = size.height * (0.3f + 0.2f * r)
        val amp = size.height * (0.16f + 0.05f * art[r])
        fun y(u: Float, shift: Float) = base + amp * sin(u * (4.2f + art[r + 3] * 2f) + t * (0.22f + 0.09f * r) + art[r + 6] * 6f + shift) + amp * 0.4f * sin(u * 9f - t * 0.31f + r)
        val steps = 36
        for (k in 0..steps) { val u = k / steps.toFloat(); val p = Offset(u * size.width, y(u, 0f)); if (k == 0) path.moveTo(p.x, p.y) else path.lineTo(p.x, p.y) }
        for (k in steps downTo 0) { val u = k / steps.toFloat(); path.lineTo(u * size.width, y(u, 0.55f) + size.height * 0.05f) }
        path.close()
        drawPath(path, Brush.horizontalGradient(listOf(Color.Transparent, tint[r].copy(alpha = 0.34f * a), tint[(r + 1) % 3].copy(alpha = 0.22f * a), Color.Transparent)), blendMode = if (dark) BlendMode.Plus else BlendMode.SrcOver)
        for (k in 0 until 5) {
            val u = (art[r * 5 + k + 10] + t * 0.018f * (1 + r)) % 1f
            drawCircle(tint[r].copy(alpha = 0.75f * a), (1f + art[k + 30] * 1.6f).dp.toPx(), Offset(u * size.width, y(u, 0.2f)))
        }
    }
}

private fun DrawScope.rings(color: Color, art: FloatArray, t: Float, a: Float) {
    for (s in 0 until 4) {
        val at = Offset(size.width * (0.14f + 0.25f * s + 0.08f * art[s]), size.height * (0.38f + 0.34f * art[s + 4]))
        for (k in 0 until 4) {
            val u = ((t * 0.07f + art[s + 8] + k / 4f) % 1f)
            val r = u * size.width * 0.24f
            drawOval(color.copy(alpha = 0.55f * a * (1f - u)), Offset(at.x - r, at.y - r * 0.42f), Size(r * 2, r * 0.84f), style = Stroke((1.8f - u).dp.toPx()))
        }
        drawCircle(color.copy(alpha = 0.9f * a), 2.dp.toPx(), at)
    }
}
