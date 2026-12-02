package hu.voxbenedicta.repertoire.ui.discovery

import androidx.compose.foundation.layout.Spacer
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawWithCache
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
import hu.voxbenedicta.repertoire.domain.engage.Era
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.random.Random

/** The colours of an era's illustration (always a night painting, in both themes). */
@Immutable
data class EraPalette(val top: Color, val bottom: Color, val accent: Color, val second: Color)

fun eraPalette(era: Era?): EraPalette = when (era) {
    Era.MEDIEVAL -> EraPalette(Color(0xFF3A0F18), Color(0xFF1A060B), Color(0xFFEAC46C), Color(0xFFC2414E))
    Era.RENAISSANCE -> EraPalette(Color(0xFF132A66), Color(0xFF070F2A), Color(0xFFE9C873), Color(0xFF5B8BEA))
    Era.BAROQUE -> EraPalette(Color(0xFF4A1C0E), Color(0xFF170805), Color(0xFFF3C76E), Color(0xFFD25A3A))
    Era.CLASSICAL -> EraPalette(Color(0xFF173A42), Color(0xFF06161B), Color(0xFFEDE6D4), Color(0xFF79D3C5))
    Era.ROMANTIC -> EraPalette(Color(0xFF2A1F63), Color(0xFF0B0820), Color(0xFFD9CBFF), Color(0xFF9479F2))
    Era.MODERN -> EraPalette(Color(0xFF0F2F47), Color(0xFF040E17), Color(0xFFFF9A62), Color(0xFF55B9F0))
    Era.CONTEMPORARY -> EraPalette(Color(0xFF0B3A40), Color(0xFF02100F), Color(0xFF63F0D9), Color(0xFFB194FF))
    Era.OTHER, null -> EraPalette(Color(0xFF16203E), Color(0xFF060A16), Color(0xFFE9C873), Color(0xFF7FA8F0))
}

/** The accent colour that stands for an era (chips, card edges). */
fun eraColor(era: Era?): Color = eraPalette(era).accent

/**
 * A small painting of the work's era: an organ façade for the Baroque, a temple for the
 * Classical era, a moonlit cathedral for the Romantics, a rose window for the 20th century,
 * standing waves for today, sacred geometry for the Renaissance and chant for the Middle Ages.
 * [seed] varies the composition per work. Drawn once per size (no animation).
 * [fadeTo] dissolves the lower part into the panel below.
 */
@Composable
fun EraArt(era: Era?, seed: Int, modifier: Modifier = Modifier, fadeTo: Color? = null) {
    Spacer(
        // Clipped: some scenes (the rose window, glows) reach past the art and would bleed into the title.
        modifier.clipToBounds().drawWithCache {
            val pal = eraPalette(era)
            val w = size.width
            val h = size.height
            val bg = Brush.verticalGradient(listOf(pal.top, pal.bottom))
            val rnd = Random(seed)
            val stars = List(18) { Offset(rnd.nextFloat() * w, rnd.nextFloat() * h * 0.7f) to (0.4f + rnd.nextFloat() * 1.1f) }
            val fade = fadeTo?.let { Brush.verticalGradient(listOf(Color.Transparent, it.copy(alpha = 0.92f), it), startY = h * 0.5f, endY = h) }
            onDrawBehind {
                drawRect(bg)
                stars.forEach { (p, r) -> drawCircle(Color.White.copy(alpha = 0.55f), r * density, p) }
                when (era) {
                    Era.BAROQUE -> organFacade(pal, seed)
                    Era.CLASSICAL -> temple(pal, seed)
                    Era.ROMANTIC -> moonlitCathedral(pal, seed)
                    Era.MODERN -> roseWindow(pal, seed)
                    Era.CONTEMPORARY -> standingWaves(pal, seed)
                    Era.RENAISSANCE -> sacredGeometry(pal, seed)
                    Era.MEDIEVAL -> chant(pal, seed)
                    Era.OTHER, null -> starChart(pal, seed)
                }
                if (fade != null) drawRect(fade)
            }
        },
    )
}

private fun glow(center: Offset, radius: Float, color: Color, alpha: Float) =
    Brush.radialGradient(listOf(color.copy(alpha = alpha), Color.Transparent), center, radius)

private fun peak(u: Float, c: Float, width: Float): Float = exp(-((u - c) / width).let { it * it })

/** Baroque: a gilded organ façade with three towers and two flats. */
private fun DrawScope.organFacade(p: EraPalette, seed: Int) {
    val w = size.width
    val h = size.height
    val rnd = Random(seed)
    drawRect(glow(Offset(w * 0.5f, h * 0.55f), w * 0.55f, p.accent, 0.28f))
    val n = 19 + rnd.nextInt(3) * 2
    val margin = w * 0.07f
    val step = (w - margin * 2) / (n - 1)
    val pw = step * 0.7f
    val base = h * 0.97f
    val towerW = 0.05f + rnd.nextFloat() * 0.02f
    // The case: a dark arch behind the pipes.
    val arch = Path().apply {
        moveTo(w * 0.03f, base); lineTo(w * 0.03f, h * 0.42f)
        quadraticTo(w * 0.5f, -h * 0.12f, w * 0.97f, h * 0.42f); lineTo(w * 0.97f, base); close()
    }
    drawPath(arch, p.bottom.copy(alpha = 0.55f))
    drawPath(arch, p.accent.copy(alpha = 0.35f), style = Stroke(1.2f * density))
    for (i in 0 until n) {
        val u = i / (n - 1f)
        val prof = max(peak(u, 0.5f, towerW * 1.6f), max(0.82f * peak(u, 0.1f, towerW), 0.82f * peak(u, 0.9f, towerW)))
        val ph = h * (0.3f + 0.52f * prof)
        val x = margin + i * step
        val foot = pw * 1.5f
        val top = base - ph
        val body = Brush.horizontalGradient(
            listOf(lerp(p.accent, Color.Black, 0.55f), p.accent, lerp(p.accent, Color.White, 0.35f), lerp(p.accent, Color.Black, 0.4f)),
            startX = x - pw / 2, endX = x + pw / 2,
        )
        drawRect(body, Offset(x - pw / 2, top), Size(pw, ph - foot))
        val f = Path().apply {
            moveTo(x - pw / 2, base - foot); lineTo(x + pw / 2, base - foot); lineTo(x + pw * 0.12f, base); lineTo(x - pw * 0.12f, base); close()
        }
        drawPath(f, body)
        // The mouth.
        val my = base - foot - pw * 0.9f
        val mouth = Path().apply { moveTo(x - pw * 0.36f, my + pw * 0.6f); lineTo(x - pw * 0.28f, my); lineTo(x + pw * 0.28f, my); lineTo(x + pw * 0.36f, my + pw * 0.6f); close() }
        drawPath(mouth, Color.Black.copy(alpha = 0.55f))
        drawCircle(Color.White.copy(alpha = 0.35f), pw * 0.18f, Offset(x - pw * 0.12f, top + pw * 0.4f))
    }
    // Gilded crowns on the towers.
    for (cx in listOf(0.1f, 0.5f, 0.9f)) {
        val x = margin + (w - margin * 2) * cx
        val prof = if (cx == 0.5f) 1f else 0.82f
        val y = base - h * (0.3f + 0.52f * prof) - h * 0.07f
        drawArc(p.accent.copy(alpha = 0.8f), 200f, 140f, false, Offset(x - pw * 2.2f, y), Size(pw * 4.4f, h * 0.1f), style = Stroke(1.4f * density, cap = StrokeCap.Round))
        drawCircle(p.accent, 1.8f * density, Offset(x, y - 2f * density))
    }
}

/** Classical: a moonlit temple front. */
private fun DrawScope.temple(p: EraPalette, seed: Int) {
    val w = size.width
    val h = size.height
    val rnd = Random(seed)
    drawRect(glow(Offset(w * 0.82f, h * 0.15f), h * 0.9f, p.second, 0.35f))
    val cx = w * (0.46f + rnd.nextFloat() * 0.1f)
    val span = min(w * 0.62f, h * 1.6f)
    val marble = Brush.verticalGradient(listOf(p.accent, lerp(p.accent, p.bottom, 0.55f)))
    // Steps.
    for (k in 0 until 3) {
        val sw = span * (1.12f - k * 0.05f)
        drawRect(marble, Offset(cx - sw / 2, h * (0.9f - k * 0.045f)), Size(sw, h * 0.045f), alpha = 0.85f - k * 0.1f)
    }
    val cols = 4 + rnd.nextInt(3)
    val colTop = h * 0.42f
    val colBottom = h * 0.81f
    val cw = span / (cols * 2.1f)
    for (i in 0 until cols) {
        val x = cx - span / 2 + cw + i * (span - cw * 2) / (cols - 1) - cw / 2
        drawRect(marble, Offset(x, colTop), Size(cw, colBottom - colTop))
        drawLine(p.bottom.copy(alpha = 0.35f), Offset(x + cw * 0.35f, colTop), Offset(x + cw * 0.35f, colBottom), strokeWidth = 0.8f * density)
        drawLine(p.bottom.copy(alpha = 0.35f), Offset(x + cw * 0.68f, colTop), Offset(x + cw * 0.68f, colBottom), strokeWidth = 0.8f * density)
        drawRect(marble, Offset(x - cw * 0.2f, colTop - h * 0.025f), Size(cw * 1.4f, h * 0.03f))
    }
    drawRect(marble, Offset(cx - span / 2, h * 0.33f), Size(span, h * 0.07f))
    val ped = Path().apply { moveTo(cx - span / 2 - span * 0.02f, h * 0.33f); lineTo(cx, h * 0.12f); lineTo(cx + span / 2 + span * 0.02f, h * 0.33f); close() }
    drawPath(ped, marble)
    drawPath(ped, p.second.copy(alpha = 0.5f), style = Stroke(1f * density))
    drawCircle(p.second.copy(alpha = 0.8f), h * 0.03f, Offset(cx, h * 0.25f))
}

/** Romantic: a cathedral silhouette under a great moon, mist in the valley. */
private fun DrawScope.moonlitCathedral(p: EraPalette, seed: Int) {
    val w = size.width
    val h = size.height
    val rnd = Random(seed)
    val moon = Offset(w * (0.62f + rnd.nextFloat() * 0.22f), h * 0.3f)
    val mr = h * 0.16f
    drawCircle(glow(moon, mr * 4.5f, p.accent, 0.45f), mr * 4.5f, moon)
    drawCircle(p.accent, mr, moon)
    drawCircle(lerp(p.accent, p.top, 0.25f), mr * 0.22f, Offset(moon.x - mr * 0.3f, moon.y - mr * 0.2f))
    drawCircle(lerp(p.accent, p.top, 0.2f), mr * 0.14f, Offset(moon.x + mr * 0.35f, moon.y + mr * 0.3f))
    val sil = lerp(p.bottom, Color.Black, 0.35f)
    val x0 = w * (0.08f + rnd.nextFloat() * 0.12f)
    val unit = h * 0.11f
    val c = Path().apply {
        moveTo(0f, h)
        lineTo(0f, h * 0.82f)
        lineTo(x0, h * 0.8f)
        // West front with two spires.
        lineTo(x0, h * 0.46f); lineTo(x0 + unit * 0.4f, h * 0.06f); lineTo(x0 + unit * 0.8f, h * 0.46f)
        lineTo(x0 + unit * 0.8f, h * 0.55f); lineTo(x0 + unit * 1.6f, h * 0.55f)
        lineTo(x0 + unit * 1.6f, h * 0.46f); lineTo(x0 + unit * 2.0f, h * 0.1f); lineTo(x0 + unit * 2.4f, h * 0.46f)
        // Nave and crossing tower.
        lineTo(x0 + unit * 2.4f, h * 0.62f); lineTo(x0 + unit * 4.6f, h * 0.62f)
        lineTo(x0 + unit * 4.6f, h * 0.44f); lineTo(x0 + unit * 5.0f, h * 0.28f); lineTo(x0 + unit * 5.4f, h * 0.44f)
        lineTo(x0 + unit * 5.4f, h * 0.66f); lineTo(x0 + unit * 7.2f, h * 0.7f)
        lineTo(w, h * 0.84f); lineTo(w, h); close()
    }
    drawPath(c, sil)
    // A glowing rose window and lancets.
    val rose = Offset(x0 + unit * 1.2f, h * 0.64f)
    drawCircle(glow(rose, unit * 1.2f, p.second, 0.7f), unit * 1.2f, rose)
    drawCircle(p.second.copy(alpha = 0.85f), unit * 0.22f, rose)
    for (k in 0..2) {
        val lx = x0 + unit * (2.9f + k * 0.55f)
        drawRect(p.accent.copy(alpha = 0.35f), Offset(lx, h * 0.68f), Size(unit * 0.14f, h * 0.12f))
    }
    // Mist.
    drawRect(Brush.verticalGradient(listOf(Color.Transparent, p.second.copy(alpha = 0.22f), Color.Transparent), startY = h * 0.72f, endY = h * 0.98f))
}

/** 20th century: a jewelled rose window with light streaming out. */
private fun DrawScope.roseWindow(p: EraPalette, seed: Int) {
    val w = size.width
    val h = size.height
    val rnd = Random(seed)
    val c = Offset(w * (0.66f + rnd.nextFloat() * 0.12f), h * 0.52f)
    val r = h * 0.62f
    val jewels = listOf(Color(0xFFE0485A), Color(0xFF3F6FE0), Color(0xFF2FB89A), Color(0xFFF0B24A), Color(0xFF9A5BE0), p.second)
    for (k in 0 until 9) {
        val a = (PI * (0.7 + k * 0.07)).toFloat()
        drawLine(
            Brush.linearGradient(listOf(p.accent.copy(alpha = 0.22f), Color.Transparent), c, Offset(c.x + cos(a) * w, c.y + sin(a) * w)),
            c, Offset(c.x + cos(a) * w, c.y + sin(a) * w), strokeWidth = h * 0.05f,
        )
    }
    val segs = 12
    val lead = Color(0xFF0A0C12)
    for (ring in 0 until 2) {
        val r0 = r * (0.3f + ring * 0.35f)
        val r1 = r * (0.65f + ring * 0.35f)
        for (s in 0 until segs) {
            val a0 = 360f / segs * s + ring * 15f
            val col = jewels[(s + ring * 3 + seed.mod(5)) % jewels.size]
            val path = Path().apply {
                val a0r = Math.toRadians(a0.toDouble()).toFloat()
                val a1r = Math.toRadians((a0 + 360f / segs).toDouble()).toFloat()
                moveTo(c.x + cos(a0r) * r0, c.y + sin(a0r) * r0)
                lineTo(c.x + cos(a0r) * r1, c.y + sin(a0r) * r1)
                lineTo(c.x + cos(a1r) * r1, c.y + sin(a1r) * r1)
                lineTo(c.x + cos(a1r) * r0, c.y + sin(a1r) * r0)
                close()
            }
            drawPath(path, col.copy(alpha = 0.78f))
            drawPath(path, lead, style = Stroke(1.6f * density))
        }
    }
    drawCircle(lead, r * 0.3f, c, style = Stroke(1.6f * density))
    drawCircle(p.accent, r * 0.16f, c)
    drawCircle(lead, r * 1.0f, c, style = Stroke(3f * density))
    drawCircle(p.accent.copy(alpha = 0.6f), r * 1.03f, c, style = Stroke(1.2f * density))
}

/** Today: standing waves and a spectrum. */
private fun DrawScope.standingWaves(p: EraPalette, seed: Int) {
    val w = size.width
    val h = size.height
    val rnd = Random(seed)
    drawRect(glow(Offset(w * 0.3f, h * 0.4f), w * 0.6f, p.second, 0.22f))
    val lines = 9
    for (k in 0 until lines) {
        val path = Path()
        val amp = h * (0.05f + 0.1f * rnd.nextFloat())
        val freq = (2.2f + rnd.nextFloat() * 3f) * 2 * PI.toFloat() / w
        val ph = rnd.nextFloat() * 6f
        val y0 = h * (0.22f + k * 0.055f)
        var x = 0f
        while (x <= w) {
            val env = sin(PI.toFloat() * x / w)
            val y = y0 + amp * env * sin(x * freq + ph)
            if (x == 0f) path.moveTo(x, y) else path.lineTo(x, y)
            x += 4f * density
        }
        val col = lerp(p.accent, p.second, k / (lines - 1f))
        drawPath(path, col.copy(alpha = 0.75f - k * 0.05f), style = Stroke(1.3f * density), blendMode = BlendMode.Plus)
    }
    val bars = 42
    val bw = w / bars
    for (i in 0 until bars) {
        val v = (0.15f + 0.85f * (0.5f + 0.5f * sin(i * 0.45f + seed % 7)) * rnd.nextFloat())
        drawRect(p.accent.copy(alpha = 0.32f), Offset(i * bw + bw * 0.2f, h - h * 0.22f * v), Size(bw * 0.6f, h * 0.22f * v))
    }
}

/** Renaissance: compass-drawn sacred geometry. */
private fun DrawScope.sacredGeometry(p: EraPalette, seed: Int) {
    val w = size.width
    val h = size.height
    val rnd = Random(seed)
    val c = Offset(w * (0.62f + rnd.nextFloat() * 0.16f), h * 0.5f)
    val r = h * 0.24f
    drawCircle(glow(c, r * 4f, p.accent, 0.25f), r * 4f, c)
    val stroke = Stroke(1.1f * density)
    drawCircle(p.accent.copy(alpha = 0.8f), r, c, style = stroke)
    for (k in 0 until 6) {
        val a = PI.toFloat() / 3 * k
        val o = Offset(c.x + cos(a) * r, c.y + sin(a) * r)
        drawCircle(p.accent.copy(alpha = 0.65f), r, o, style = stroke)
        val o2 = Offset(c.x + cos(a) * r * 2, c.y + sin(a) * r * 2)
        drawCircle(p.second.copy(alpha = 0.35f), r, o2, style = stroke)
    }
    drawCircle(p.accent.copy(alpha = 0.9f), r * 2f, c, style = Stroke(1.6f * density))
    drawCircle(p.accent, 2.4f * density, c)
    // Compass legs.
    drawLine(p.accent.copy(alpha = 0.5f), Offset(w * 0.08f, h * 0.95f), Offset(w * 0.22f, h * 0.1f), strokeWidth = 1.4f * density)
    drawLine(p.accent.copy(alpha = 0.5f), Offset(w * 0.36f, h * 0.95f), Offset(w * 0.22f, h * 0.1f), strokeWidth = 1.4f * density)
    drawCircle(p.accent.copy(alpha = 0.7f), 3f * density, Offset(w * 0.22f, h * 0.1f))
}

/** Middle Ages: gold-leaf lattice, a four-line staff with square neumes. */
private fun DrawScope.chant(p: EraPalette, seed: Int) {
    val w = size.width
    val h = size.height
    val rnd = Random(seed)
    val lattice = h * 0.18f
    var x = -h
    while (x < w + h) {
        drawLine(p.accent.copy(alpha = 0.12f), Offset(x, 0f), Offset(x + h, h), strokeWidth = 0.8f * density)
        drawLine(p.accent.copy(alpha = 0.12f), Offset(x + h, 0f), Offset(x, h), strokeWidth = 0.8f * density)
        x += lattice
    }
    drawRect(glow(Offset(w * 0.15f, h * 0.5f), h * 0.8f, p.accent, 0.3f))
    // Illuminated initial: a gilded square with a knot.
    val s = h * 0.5f
    val o = Offset(w * 0.06f, h * 0.25f)
    drawRect(p.second.copy(alpha = 0.85f), o, Size(s, s))
    drawRect(p.accent, o, Size(s, s), style = Stroke(1.6f * density))
    drawCircle(p.accent, s * 0.28f, Offset(o.x + s / 2, o.y + s / 2), style = Stroke(1.4f * density))
    drawLine(p.accent, Offset(o.x + s / 2, o.y + s * 0.12f), Offset(o.x + s / 2, o.y + s * 0.88f), strokeWidth = 1.4f * density)
    drawLine(p.accent, Offset(o.x + s * 0.12f, o.y + s / 2), Offset(o.x + s * 0.88f, o.y + s / 2), strokeWidth = 1.4f * density)
    // Staff.
    val left = w * 0.06f + s + w * 0.05f
    val gap = h * 0.11f
    val top = h * 0.32f
    for (k in 0 until 4) drawLine(p.second.copy(alpha = 0.9f), Offset(left, top + k * gap), Offset(w * 0.96f, top + k * gap), strokeWidth = 1f * density)
    val ivory = Color(0xFFF2E6C8)
    var nx = left + gap
    while (nx < w * 0.93f) {
        val pos = rnd.nextInt(7)
        val ny = top + pos * gap / 2
        drawRect(ivory, Offset(nx - gap * 0.38f, ny - gap * 0.38f), Size(gap * 0.76f, gap * 0.76f))
        if (rnd.nextFloat() < 0.35f) {
            val ny2 = ny - gap
            drawRect(ivory, Offset(nx - gap * 0.38f, ny2 - gap * 0.38f), Size(gap * 0.76f, gap * 0.76f))
            drawLine(ivory, Offset(nx + gap * 0.36f, ny2), Offset(nx + gap * 0.36f, ny), strokeWidth = 1.2f * density)
        }
        nx += gap * (1.3f + rnd.nextFloat() * 0.9f)
    }
}

/** Unknown era: an engraved star chart. */
private fun DrawScope.starChart(p: EraPalette, seed: Int) {
    val w = size.width
    val h = size.height
    val rnd = Random(seed)
    val c = Offset(w * 0.7f, h * 0.55f)
    for (k in 1..4) drawCircle(p.accent.copy(alpha = 0.18f + 0.05f * k), h * 0.18f * k, c, style = Stroke(0.9f * density))
    drawLine(p.accent.copy(alpha = 0.3f), Offset(c.x - h, c.y), Offset(c.x + h, c.y), strokeWidth = 0.8f * density)
    drawLine(p.accent.copy(alpha = 0.3f), Offset(c.x, 0f), Offset(c.x, h), strokeWidth = 0.8f * density)
    val pts = List(6) { Offset(w * (0.1f + rnd.nextFloat() * 0.8f), h * (0.15f + rnd.nextFloat() * 0.7f)) }
    for (i in 0 until pts.size - 1) drawLine(p.second.copy(alpha = 0.55f), pts[i], pts[i + 1], strokeWidth = 1f * density)
    pts.forEach { drawCircle(p.accent, 2.2f * density, it) }
    clipRect { drawCircle(glow(c, h * 0.5f, p.accent, 0.35f), h * 0.5f, c) }
}
