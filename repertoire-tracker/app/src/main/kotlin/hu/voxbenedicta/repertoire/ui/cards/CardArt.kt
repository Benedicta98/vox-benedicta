package hu.voxbenedicta.repertoire.ui.cards

import android.graphics.Paint
import android.graphics.Typeface
import android.util.LruCache
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Canvas
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.CanvasDrawScope
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.ui.cosmos.heroFlare
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.random.Random

/** The illustration language of a card, chosen by the piece's era. */
enum class ArtStyle {
    MEDIEVAL, RENAISSANCE, BAROQUE, CLASSICAL, ROMANTIC, MODERN, CONTEMPORARY, COSMIC;

    companion object {
        fun of(era: Era?): ArtStyle = when (era) {
            Era.MEDIEVAL -> MEDIEVAL
            Era.RENAISSANCE -> RENAISSANCE
            Era.BAROQUE -> BAROQUE
            Era.CLASSICAL -> CLASSICAL
            Era.ROMANTIC -> ROMANTIC
            Era.MODERN -> MODERN
            Era.CONTEMPORARY -> CONTEMPORARY
            Era.OTHER, null -> COSMIC
        }
    }
}

/** Depth layers of an illustration; interactive cards move them apart under the finger. */
enum class ArtLayer { BACK, MID, FRONT }

/**
 * Everything that makes one card's illustration unique. Derived deterministically from
 * the piece (composer + title), so a card always looks the same — and no two look alike.
 */
@Immutable
data class ArtRecipe(
    val style: ArtStyle,
    val seed: Int,
    /** Composition variant within the style (0–2). */
    val variant: Int,
    /** Hue shift in degrees (±18). */
    val hue: Float,
    /** Letter of the illuminated initial (medieval) — the composer's surname. */
    val initial: Char,
) {
    companion object {
        fun of(spec: CardSpec): ArtRecipe = of(ArtStyle.of(spec.era), spec.seed, spec.composer)

        fun of(style: ArtStyle, seed: Int, composer: String = ""): ArtRecipe {
            val rnd = Random(seed)
            val variant = rnd.nextInt(3)
            val hue = (rnd.nextFloat() - 0.5f) * 36f
            val initial = surnameInitial(composer)
            return ArtRecipe(style, seed, variant, hue, initial)
        }

        fun surnameInitial(composer: String): Char =
            composer.trim().split(' ', ',').lastOrNull { it.isNotBlank() && it.first().isLetter() }?.first()?.uppercaseChar() ?: 'M'
    }
}

/** Monogram of a composer: initials of the (at most three) last name parts, e.g. "JSB", "CF". */
fun monogramOf(composer: String): String {
    val parts = composer.trim().split(' ', '-', '.').filter { it.isNotBlank() && it.first().isLetter() }
    if (parts.isEmpty()) return "♪"
    return parts.takeLast(3).joinToString("") { it.first().uppercaseChar().toString() }
}

/** Art is painted larger than its window so the depth layers can shift without showing edges. */
const val ART_OVERSCAN = 0.06f

/** Largest side of a painted card-art bitmap, in px. */
const val MAX_ART_PX = 1600

private const val TAU = (2 * PI).toFloat()

/** The serif used for illuminated initials (set once from the UI; falls back to the system serif). */
object CardTypeface {
    @Volatile var serif: Typeface? = null
}

// ───────────────────────────────── Colour helpers ─────────────────────────────────

/** Rotates the hue of a colour by [deg] degrees. */
internal fun Color.shiftHue(deg: Float): Color {
    if (deg == 0f) return this
    val r = red; val g = green; val b = blue
    val mx = max(r, max(g, b)); val mn = min(r, min(g, b))
    val d = mx - mn
    var h = when {
        d == 0f -> 0f
        mx == r -> 60f * (((g - b) / d) % 6f)
        mx == g -> 60f * (((b - r) / d) + 2f)
        else -> 60f * (((r - g) / d) + 4f)
    }
    val s = if (mx == 0f) 0f else d / mx
    val v = mx
    h = ((h + deg) % 360f + 360f) % 360f
    val c = v * s
    val x = c * (1 - abs((h / 60f) % 2f - 1))
    val m = v - c
    val (r1, g1, b1) = when {
        h < 60 -> Triple(c, x, 0f)
        h < 120 -> Triple(x, c, 0f)
        h < 180 -> Triple(0f, c, x)
        h < 240 -> Triple(0f, x, c)
        h < 300 -> Triple(x, 0f, c)
        else -> Triple(c, 0f, x)
    }
    return Color(r1 + m, g1 + m, b1 + m, alpha)
}

private fun DrawScope.glow(c: Offset, radius: Float, color: Color, alpha: Float) {
    if (radius <= 0f) return
    drawCircle(Brush.radialGradient(listOf(color.copy(alpha = alpha), color.copy(alpha = alpha * 0.35f), Color.Transparent), c, radius), radius, c)
}

private fun DrawScope.sparkle(c: Offset, r: Float, color: Color, alpha: Float) {
    glow(c, r * 1.6f, color, alpha * 0.5f)
    drawLine(color.copy(alpha = alpha), Offset(c.x - r, c.y), Offset(c.x + r, c.y), strokeWidth = r * 0.12f, cap = StrokeCap.Round)
    drawLine(color.copy(alpha = alpha), Offset(c.x, c.y - r), Offset(c.x, c.y + r), strokeWidth = r * 0.12f, cap = StrokeCap.Round)
    drawCircle(Color.White.copy(alpha = alpha), r * 0.16f, c)
}

private fun DrawScope.stars(rnd: Random, count: Int, area: Rect, color: Color, maxR: Float) {
    repeat(count) {
        val p = Offset(area.left + rnd.nextFloat() * area.width, area.top + rnd.nextFloat() * area.height)
        val r = maxR * (0.25f + rnd.nextFloat() * rnd.nextFloat())
        drawCircle(color.copy(alpha = 0.35f + rnd.nextFloat() * 0.6f), r, p)
    }
}

private fun diamondPath(c: Offset, rx: Float, ry: Float) = Path().apply {
    moveTo(c.x, c.y - ry); lineTo(c.x + rx, c.y); lineTo(c.x, c.y + ry); lineTo(c.x - rx, c.y); close()
}

// ───────────────────────────────── Entry point ─────────────────────────────────

/** Paints one depth layer of the recipe's illustration over the whole draw area. */
fun DrawScope.drawArtLayer(r: ArtRecipe, layer: ArtLayer) {
    val rnd = Random(r.seed * 31 + layer.ordinal * 977 + r.style.ordinal * 7)
    when (r.style) {
        ArtStyle.MEDIEVAL -> medieval(r, layer, rnd)
        ArtStyle.RENAISSANCE -> renaissance(r, layer, rnd)
        ArtStyle.BAROQUE -> baroque(r, layer, rnd)
        ArtStyle.CLASSICAL -> classical(r, layer, rnd)
        ArtStyle.ROMANTIC -> romantic(r, layer, rnd)
        ArtStyle.MODERN -> modern(r, layer, rnd)
        ArtStyle.CONTEMPORARY -> contemporary(r, layer, rnd)
        ArtStyle.COSMIC -> cosmic(r, layer, rnd)
    }
}

/** A cheap stand-in while the art is being painted (the style's sky). */
fun artPlaceholder(style: ArtStyle): List<Color> = when (style) {
    ArtStyle.MEDIEVAL -> listOf(Color(0xFFEADCB8), Color(0xFFC6A770))
    ArtStyle.RENAISSANCE -> listOf(Color(0xFF13304E), Color(0xFFC9A56A))
    ArtStyle.BAROQUE -> listOf(Color(0xFF3A1210), Color(0xFF150706))
    ArtStyle.CLASSICAL -> listOf(Color(0xFF1C2C4C), Color(0xFFE2B985))
    ArtStyle.ROMANTIC -> listOf(Color(0xFF0B0F27), Color(0xFF5A3460))
    ArtStyle.MODERN -> listOf(Color(0xFF0E0C16), Color(0xFF2A1F38))
    ArtStyle.CONTEMPORARY -> listOf(Color(0xFF05060D), Color(0xFF151030))
    ArtStyle.COSMIC -> listOf(Color(0xFF05030F), Color(0xFF1A0F33))
}

// ───────────────────────────────── Medieval ─────────────────────────────────
// Vellum, an illuminated initial in gold leaf, square neumes on red four-line staves.

private fun DrawScope.medieval(r: ArtRecipe, layer: ArtLayer, rnd: Random) {
    val w = size.width
    val h = size.height
    val red = Color(0xFFB3261E).shiftHue(r.hue * 0.3f)
    val blue = Color(0xFF1F3C91).shiftHue(r.hue)
    val gold = Color(0xFFE6B14A)
    when (layer) {
        ArtLayer.BACK -> {
            drawRect(Brush.verticalGradient(listOf(Color(0xFFF1E5C6), Color(0xFFDDC696), Color(0xFFC4A46A))))
            repeat(7) { glow(Offset(rnd.nextFloat() * w, rnd.nextFloat() * h), w * (0.15f + rnd.nextFloat() * 0.25f), Color(0xFF9C7A45), 0.10f) }
            repeat(280) {
                drawCircle(Color(0xFF6B4E26).copy(alpha = 0.04f + rnd.nextFloat() * 0.1f), w * 0.0015f * (1 + rnd.nextFloat() * 2), Offset(rnd.nextFloat() * w, rnd.nextFloat() * h))
            }
            var y = h * 0.1f
            while (y < h) {
                drawLine(Color(0xFF8A6A3A).copy(alpha = 0.08f), Offset(w * 0.06f, y), Offset(w * 0.94f, y), strokeWidth = w * 0.002f)
                y += h * 0.055f
            }
            drawRect(Brush.radialGradient(listOf(Color.Transparent, Color.Transparent, Color(0xFF5A3A14).copy(alpha = 0.55f)), Offset(w / 2, h / 2), max(w, h) * 0.78f))
        }
        ArtLayer.MID -> {
            val s = min(w * 0.42f, h * 0.42f)
            val x0 = if (r.variant == 2) w * 0.5f - s / 2 else w * 0.12f
            val y0 = h * 0.12f
            val box = Rect(x0, y0, x0 + s, y0 + s)
            val field = if (r.variant % 2 == 0) blue else red
            drawRect(field, box.topLeft, box.size)
            clipRect(box.left, box.top, box.right, box.bottom) {
                val cell = s / 6f
                for (i in 0..6) for (j in 0..6) {
                    drawPath(diamondPath(Offset(box.left + i * cell, box.top + j * cell), cell * 0.32f, cell * 0.32f), lerp(field, Color.White, 0.3f).copy(alpha = 0.45f))
                    drawCircle(gold.copy(alpha = 0.55f), cell * 0.06f, Offset(box.left + (i + 0.5f) * cell, box.top + (j + 0.5f) * cell))
                }
                // A quatrefoil of the other colour behind the letter.
                val other = if (field == blue) red else blue
                for (k in 0 until 4) {
                    val a = k * PI.toFloat() / 2
                    drawCircle(other.copy(alpha = 0.85f), s * 0.2f, Offset(box.center.x + cos(a) * s * 0.17f, box.center.y + sin(a) * s * 0.17f))
                }
                drawCircle(other, s * 0.24f, box.center)
            }
            drawRect(Brush.linearGradient(listOf(Color(0xFFFFF1B8), gold, Color(0xFF8E5F0E), gold), box.topLeft, box.bottomRight), box.topLeft, box.size, style = Stroke(s * 0.075f))
            drawLetter(r.initial, box.center, s * 0.78f)
            // Ivy tendril falling from the initial.
            val vine = Path().apply {
                moveTo(box.left + s * 0.2f, box.bottom)
                cubicTo(box.left - s * 0.1f, box.bottom + h * 0.15f, box.left + s * 0.35f, box.bottom + h * 0.22f, box.left, h * 0.96f)
            }
            drawPath(vine, Color(0xFF2F6B3A), style = Stroke(w * 0.01f, cap = StrokeCap.Round))
            for (k in 0 until 6) {
                val p = Offset(box.left + (rnd.nextFloat() - 0.2f) * s * 0.5f, box.bottom + h * (0.05f + k * 0.07f))
                drawPath(diamondPath(p, w * 0.018f, w * 0.03f), if (k % 2 == 0) Color(0xFF2F6B3A) else gold)
            }
            val gap = h * 0.052f
            val staffLeft = if (r.variant == 2) w * 0.1f else box.right + w * 0.05f
            if (r.variant != 2) chantStaff(staffLeft, w * 0.93f, y0 + s * 0.08f, gap, rnd, red)
            chantStaff(w * 0.1f + (if (r.variant == 2) 0f else s * 0.45f), w * 0.93f, y0 + s + h * 0.1f, gap, rnd, red)
            if (h > w * 1.05f) chantStaff(w * 0.1f, w * 0.93f, y0 + s + h * 0.36f, gap, rnd, red)
        }
        ArtLayer.FRONT -> {
            repeat(14) {
                val p = Offset(rnd.nextFloat() * w, rnd.nextFloat() * h * 0.85f)
                val rr = w * (0.008f + rnd.nextFloat() * 0.012f)
                val flake = Path().apply {
                    moveTo(p.x, p.y - rr); lineTo(p.x + rr * 1.2f, p.y - rr * 0.2f); lineTo(p.x + rr * 0.4f, p.y + rr); lineTo(p.x - rr, p.y + rr * 0.3f); close()
                }
                drawPath(flake, Brush.linearGradient(listOf(Color(0xFFFFF3C2), gold, Color(0xFF9A6A12)), Offset(p.x - rr, p.y - rr), Offset(p.x + rr, p.y + rr)))
            }
            repeat(5) { sparkle(Offset(rnd.nextFloat() * w, rnd.nextFloat() * h * 0.7f), w * 0.03f, Color(0xFFFFF4CF), 0.8f) }
            val bandTop = h * 0.93f
            val n = 14
            for (i in 0 until n) {
                val x = w * i / n
                drawRect(if (i % 2 == 0) red else blue, Offset(x, bandTop), Size(w / n, h - bandTop))
                drawLine(gold, Offset(x, bandTop), Offset(x, h), strokeWidth = w * 0.006f)
            }
            drawLine(gold, Offset(0f, bandTop), Offset(w, bandTop), strokeWidth = w * 0.008f)
        }
    }
}

private fun DrawScope.drawLetter(letter: Char, center: Offset, sizePx: Float) {
    drawIntoCanvas { canvas ->
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            typeface = CardTypeface.serif ?: Typeface.SERIF
            textSize = sizePx
            textAlign = Paint.Align.CENTER
            isFakeBoldText = true
            shader = android.graphics.LinearGradient(
                center.x, center.y - sizePx / 2, center.x, center.y + sizePx / 2,
                intArrayOf(Color(0xFFFFF4C8).toArgb(), Color(0xFFF2C14E).toArgb(), Color(0xFFA8700F).toArgb()), null,
                android.graphics.Shader.TileMode.CLAMP,
            )
        }
        val fm = paint.fontMetrics
        val shadow = Paint(paint).apply { shader = null; color = Color(0xCC1A0E04).toArgb() }
        val baseY = center.y - (fm.ascent + fm.descent) / 2
        canvas.nativeCanvas.drawText(letter.toString(), center.x + sizePx * 0.03f, baseY + sizePx * 0.03f, shadow)
        canvas.nativeCanvas.drawText(letter.toString(), center.x, baseY, paint)
    }
}

private fun DrawScope.chantStaff(left: Float, right: Float, top: Float, gap: Float, rnd: Random, red: Color) {
    for (i in 0 until 4) drawLine(red.copy(alpha = 0.85f), Offset(left, top + i * gap), Offset(right, top + i * gap), strokeWidth = gap * 0.09f)
    val ink = Color(0xFF1A140C)
    // C clef
    drawRect(ink, Offset(left + gap * 0.2f, top + gap * 0.75f), Size(gap * 0.32f, gap * 0.5f))
    drawRect(ink, Offset(left + gap * 0.2f, top + gap * 1.75f), Size(gap * 0.32f, gap * 0.5f))
    var x = left + gap * 1.5f
    val sq = gap * 0.62f
    while (x < right - gap * 0.8f) {
        val pos = rnd.nextInt(0, 7)
        val y = top + pos * gap / 2f
        when (rnd.nextInt(4)) {
            0 -> drawRect(ink, Offset(x - sq / 2, y - sq / 2), Size(sq, sq * 0.88f))
            1 -> {
                drawRect(ink, Offset(x - sq / 2, y - sq / 2), Size(sq, sq * 0.88f))
                drawLine(ink, Offset(x + sq / 2 - gap * 0.05f, y), Offset(x + sq / 2 - gap * 0.05f, y + gap * 1.3f), strokeWidth = gap * 0.1f)
            }
            2 -> {
                val y2 = (y + gap).coerceAtMost(top + 3 * gap)
                drawRect(ink, Offset(x - sq / 2, y2 - sq / 2), Size(sq, sq * 0.88f))
                drawRect(ink, Offset(x - sq / 2, y - sq / 2), Size(sq, sq * 0.88f))
                drawLine(ink, Offset(x + sq / 2 - gap * 0.05f, y), Offset(x + sq / 2 - gap * 0.05f, y2), strokeWidth = gap * 0.1f)
            }
            else -> for (k in 0 until 3) {
                val yy = y + k * gap * 0.5f
                drawPath(diamondPath(Offset(x + k * sq * 0.75f, yy), sq * 0.36f, sq * 0.44f), ink)
            }
        }
        x += gap * (1.3f + rnd.nextFloat() * 0.9f)
    }
    var lx = left
    val ly = top + 3 * gap + gap * 1.05f
    while (lx < right - gap) {
        val len = gap * (0.8f + rnd.nextFloat() * 1.8f)
        drawLine(Color(0xFF3B2A16).copy(alpha = 0.55f), Offset(lx, ly), Offset(min(lx + len, right), ly), strokeWidth = gap * 0.26f, cap = StrokeCap.Round)
        lx += len + gap * 0.45f
    }
}

// ───────────────────────────────── Renaissance ─────────────────────────────────
// Twilight over an arcade, sacred geometry in the sky, interlacing polyphonic voices.

private fun DrawScope.renaissance(r: ArtRecipe, layer: ArtLayer, rnd: Random) {
    val w = size.width
    val h = size.height
    val gold = Color(0xFFE9C46A)
    when (layer) {
        ArtLayer.BACK -> {
            drawRect(Brush.verticalGradient(listOf(Color(0xFF0C1E3A).shiftHue(r.hue), Color(0xFF1C4763).shiftHue(r.hue), Color(0xFF7A7A6A), Color(0xFFDDB878))))
            glow(Offset(w / 2, h * 0.74f), w * 0.7f, Color(0xFFFFD58A), 0.55f)
            stars(rnd, 50, Rect(0f, 0f, w, h * 0.4f), Color(0xFFFFF6DC), w * 0.006f)
            val c = Offset(w / 2, h * 0.32f)
            val rr = min(w, h) * 0.12f
            val st = Stroke(w * 0.004f)
            if (r.variant == 1) {
                drawCircle(gold.copy(alpha = 0.45f), rr * 2f, c, style = st)
                drawRect(gold.copy(alpha = 0.45f), Offset(c.x - rr * 1.41f, c.y - rr * 1.41f), Size(rr * 2.82f, rr * 2.82f), style = st)
                for (k in 0 until 8) {
                    val a = k * TAU / 8
                    drawLine(gold.copy(alpha = 0.3f), c, Offset(c.x + cos(a) * rr * 2f, c.y + sin(a) * rr * 2f), strokeWidth = w * 0.003f)
                }
            } else {
                drawCircle(gold.copy(alpha = 0.45f), rr, c, style = st)
                for (k in 0 until 6) {
                    val a = k * TAU / 6
                    drawCircle(gold.copy(alpha = 0.4f), rr, Offset(c.x + cos(a) * rr, c.y + sin(a) * rr), style = st)
                }
                drawCircle(gold.copy(alpha = 0.5f), rr * 2f, c, style = Stroke(w * 0.006f))
            }
            glow(c, rr * 1.2f, Color(0xFFFFF0C0), 0.35f)
        }
        ArtLayer.MID -> {
            val n = if (r.variant == 2) 5 else 3
            val top = h * 0.52f
            val aw = w / (n + (n + 1) * 0.42f)
            val pier = aw * 0.42f
            val openTop = h * 0.7f
            val wall = Path().apply {
                fillType = PathFillType.EvenOdd
                addRect(Rect(0f, top, w, h))
                for (i in 0 until n) {
                    val x = pier + i * (aw + pier)
                    moveTo(x, h + 2f)
                    lineTo(x, openTop)
                    arcTo(Rect(x, openTop - aw / 2, x + aw, openTop + aw / 2), 180f, 180f, false)
                    lineTo(x + aw, h + 2f)
                    close()
                }
            }
            drawPath(wall, Brush.verticalGradient(listOf(Color(0xFFEADCBE), Color(0xFFC6AE82), Color(0xFF8E7650)), top, h))
            drawRect(Color(0xFFF6ECD6), Offset(0f, top - h * 0.012f), Size(w, h * 0.028f))
            drawRect(Color(0xFF8E7650).copy(alpha = 0.6f), Offset(0f, top + h * 0.016f), Size(w, h * 0.006f))
            for (i in 0 until n) {
                val x = pier + i * (aw + pier)
                drawArc(Color(0xFF6A5534).copy(alpha = 0.55f), 180f, 180f, false, Offset(x, openTop - aw / 2), Size(aw, aw), style = Stroke(aw * 0.08f))
                // Keystone
                drawRect(Color(0xFFF6ECD6), Offset(x + aw / 2 - aw * 0.06f, openTop - aw / 2 - aw * 0.08f), Size(aw * 0.12f, aw * 0.14f))
                // Pilaster shading
                drawRect(Color(0xFF6A5534).copy(alpha = 0.25f), Offset(x - pier * 0.18f, openTop), Size(pier * 0.12f, h - openTop))
            }
        }
        ArtLayer.FRONT -> {
            val colors = listOf(gold, Color(0xFF46C2B5), Color(0xFFD0505E), Color(0xFFF4EAD3))
            for (v in 0 until 4) {
                val baseY = h * (0.16f + v * 0.075f)
                val amp = h * (0.035f + rnd.nextFloat() * 0.03f)
                val k = TAU * (1.1f + v * 0.22f) / w
                val ph = rnd.nextFloat() * TAU
                val path = Path()
                for (i in 0..56) {
                    val x = w * i / 56f
                    val y = baseY + amp * sin(x * k + ph) + h * 0.02f * sin(x * k * 0.37f + v)
                    if (i == 0) path.moveTo(x, y) else path.lineTo(x, y)
                }
                drawPath(path, colors[v].copy(alpha = 0.25f), style = Stroke(w * 0.022f, cap = StrokeCap.Round))
                drawPath(path, colors[v].copy(alpha = 0.85f), style = Stroke(w * 0.008f, cap = StrokeCap.Round))
                var x = w * (0.08f + rnd.nextFloat() * 0.1f)
                while (x < w * 0.95f) {
                    val y = baseY + amp * sin(x * k + ph) + h * 0.02f * sin(x * k * 0.37f + v)
                    drawPath(diamondPath(Offset(x, y), w * 0.016f, w * 0.022f), colors[v], style = Stroke(w * 0.005f))
                    x += w * (0.18f + rnd.nextFloat() * 0.12f)
                }
            }
        }
    }
}

// ───────────────────────────────── Baroque ─────────────────────────────────
// Candlelit organ façade, sunburst, counterpoint lattice and a golden fugue spiral.

private fun DrawScope.baroque(r: ArtRecipe, layer: ArtLayer, rnd: Random) {
    val w = size.width
    val h = size.height
    val gold = Color(0xFFF2B84B)
    when (layer) {
        ArtLayer.BACK -> {
            drawRect(Brush.verticalGradient(listOf(Color(0xFF2C0D11).shiftHue(r.hue * 0.5f), Color(0xFF4E1B13), Color(0xFF170806))))
            val c = Offset(w / 2, h * 0.3f)
            for (k in 0 until 28) {
                if (k % 2 == 1) continue
                val a0 = k * TAU / 28
                val a1 = (k + 1) * TAU / 28
                val ray = Path().apply {
                    moveTo(c.x, c.y)
                    lineTo(c.x + cos(a0) * w * 1.4f, c.y + sin(a0) * w * 1.4f)
                    lineTo(c.x + cos(a1) * w * 1.4f, c.y + sin(a1) * w * 1.4f)
                    close()
                }
                drawPath(ray, gold.copy(alpha = 0.06f))
            }
            glow(c, w * 0.75f, Color(0xFFFFB347), 0.5f)
            val step = w * 0.09f
            var x = -h
            while (x < w + h) {
                drawLine(gold.copy(alpha = 0.05f), Offset(x, 0f), Offset(x + h, h), strokeWidth = w * 0.003f)
                drawLine(gold.copy(alpha = 0.05f), Offset(x + h, 0f), Offset(x, h), strokeWidth = w * 0.003f)
                x += step
            }
        }
        ArtLayer.MID -> {
            val baseY = h * 0.7f
            // Fields: centre x (0..1), width (0..1), pipes, shape (1 = rising to the middle, -1 = V, 0 = tower)
            data class Field(val cx: Float, val fw: Float, val pipes: Int, val shape: Int, val tall: Float)
            val fields = when (r.variant) {
                0 -> listOf(Field(0.5f, 0.24f, 5, 0, 0.56f), Field(0.27f, 0.17f, 5, 1, 0.38f), Field(0.73f, 0.17f, 5, 1, 0.38f), Field(0.09f, 0.14f, 3, 0, 0.44f), Field(0.91f, 0.14f, 3, 0, 0.44f))
                1 -> listOf(Field(0.5f, 0.3f, 7, -1, 0.5f), Field(0.18f, 0.22f, 5, 0, 0.55f), Field(0.82f, 0.22f, 5, 0, 0.55f))
                else -> listOf(Field(0.5f, 0.2f, 5, 0, 0.6f), Field(0.32f, 0.14f, 4, 1, 0.42f), Field(0.68f, 0.14f, 4, 1, 0.42f), Field(0.13f, 0.18f, 5, -1, 0.36f), Field(0.87f, 0.18f, 5, -1, 0.36f))
            }
            // Case
            val wood = Color(0xFF1E0E07)
            for (f in fields) {
                val left = (f.cx - f.fw / 2) * w
                val right = (f.cx + f.fw / 2) * w
                val topY = baseY - f.tall * h - h * 0.05f
                drawRect(Brush.verticalGradient(listOf(Color(0xFF2E170B), wood)), Offset(left - w * 0.012f, topY), Size(right - left + w * 0.024f, h - topY))
                drawRect(gold.copy(alpha = 0.85f), Offset(left - w * 0.018f, topY - h * 0.015f), Size(right - left + w * 0.036f, h * 0.016f))
                // finial
                val fc = Offset((left + right) / 2, topY - h * 0.04f)
                glow(fc, w * 0.05f, Color(0xFFFFD27A), 0.6f)
                drawPath(Path().apply { moveTo(fc.x, fc.y - h * 0.03f); quadraticTo(fc.x + w * 0.018f, fc.y, fc.x, fc.y + h * 0.02f); quadraticTo(fc.x - w * 0.018f, fc.y, fc.x, fc.y - h * 0.03f); close() }, gold)
                // carved scrolls
                for (s in listOf(-1f, 1f)) {
                    val sc = Offset(if (s < 0) left else right, topY + h * 0.01f)
                    drawArc(gold.copy(alpha = 0.8f), 0f, 300f, false, Offset(sc.x - w * 0.015f, sc.y - w * 0.015f), Size(w * 0.03f, w * 0.03f), style = Stroke(w * 0.005f))
                }
            }
            // Pipes
            for (f in fields) {
                val left = (f.cx - f.fw / 2) * w
                val pw = f.fw * w / f.pipes
                for (i in 0 until f.pipes) {
                    val t = if (f.pipes == 1) 0.5f else i / (f.pipes - 1f)
                    val k = when (f.shape) {
                        1 -> 1f - abs(t - 0.5f) * 0.9f
                        -1 -> 0.55f + abs(t - 0.5f) * 0.9f
                        else -> 1f - abs(t - 0.5f) * 0.35f
                    }
                    val ph = f.tall * h * k
                    val x = left + i * pw + pw * 0.1f
                    val bw = pw * 0.8f
                    val top = baseY - ph
                    drawRect(
                        Brush.horizontalGradient(listOf(Color(0xFF4D525B), Color(0xFFDDE2EA), Color(0xFFF7F9FC), Color(0xFF9AA0AA), Color(0xFF3E424A)), x, x + bw),
                        Offset(x, top), Size(bw, ph),
                    )
                    drawOval(Color(0xFF15171B), Offset(x, top - bw * 0.12f), Size(bw, bw * 0.24f))
                    drawPath(Path().apply { moveTo(x, baseY); lineTo(x + bw, baseY); lineTo(x + bw * 0.62f, baseY + h * 0.06f); lineTo(x + bw * 0.38f, baseY + h * 0.06f); close() },
                        Brush.horizontalGradient(listOf(Color(0xFF55595F), Color(0xFFC9CED6), Color(0xFF55595F)), x, x + bw))
                    val my = baseY - bw * 1.2f
                    drawPath(Path().apply { moveTo(x + bw * 0.22f, my); lineTo(x + bw * 0.78f, my); lineTo(x + bw * 0.78f, my - bw * 0.22f); quadraticTo(x + bw / 2, my - bw * 0.6f, x + bw * 0.22f, my - bw * 0.22f); close() }, Color(0xFF101114))
                }
            }
            // Gallery rail
            drawRect(Brush.verticalGradient(listOf(Color(0xFF3A1E0E), wood)), Offset(0f, baseY + h * 0.06f), Size(w, h - baseY))
            drawLine(gold, Offset(0f, baseY + h * 0.06f), Offset(w, baseY + h * 0.06f), strokeWidth = h * 0.008f)
            for (i in 0..10) drawLine(gold.copy(alpha = 0.5f), Offset(w * i / 10f, baseY + h * 0.08f), Offset(w * i / 10f, h), strokeWidth = w * 0.004f)
        }
        ArtLayer.FRONT -> {
            val c = Offset(if (r.variant == 1) w * 0.15f else w * 0.85f, h * 0.14f)
            val dir = if (r.variant == 1) 1f else -1f
            var th = 0f
            while (th < 3.4f * PI.toFloat()) {
                val rr = w * 0.012f * exp(0.24f * th)
                val p = Offset(c.x + dir * cos(th) * rr, c.y + sin(th) * rr)
                if (p.y > h * 0.62f) break
                val nr = w * (0.008f + th * 0.0016f)
                rotate(-20f, p) { drawOval(gold.copy(alpha = 0.9f), Offset(p.x - nr * 1.3f, p.y - nr), Size(nr * 2.6f, nr * 2f)) }
                drawLine(gold.copy(alpha = 0.75f), Offset(p.x + nr * 1.15f, p.y), Offset(p.x + nr * 1.15f, p.y - nr * 5f), strokeWidth = nr * 0.3f)
                th += 0.55f
            }
            val candles = if (r.variant == 2) 5 else 3
            for (i in 0 until candles) {
                val x = w * (i + 1f) / (candles + 1f)
                val cy = h * 0.9f
                drawRect(Brush.horizontalGradient(listOf(Color(0xFFD9CFB8), Color(0xFFFFF8E6), Color(0xFFBFB49B)), x - w * 0.014f, x + w * 0.014f), Offset(x - w * 0.014f, cy), Size(w * 0.028f, h * 0.1f))
                glow(Offset(x, cy - h * 0.03f), w * 0.09f, Color(0xFFFFC46B), 0.55f)
                drawPath(Path().apply { moveTo(x, cy - h * 0.06f); quadraticTo(x + w * 0.015f, cy - h * 0.02f, x, cy - h * 0.005f); quadraticTo(x - w * 0.015f, cy - h * 0.02f, x, cy - h * 0.06f); close() }, Brush.verticalGradient(listOf(Color(0xFFFFFFF0), Color(0xFFFFC14D)), cy - h * 0.06f, cy))
            }
        }
    }
}

// ───────────────────────────────── Classical ─────────────────────────────────
// A temple at dusk in perfect symmetry, framed by a laurel wreath.

private fun DrawScope.classical(r: ArtRecipe, layer: ArtLayer, rnd: Random) {
    val w = size.width
    val h = size.height
    when (layer) {
        ArtLayer.BACK -> {
            drawRect(Brush.verticalGradient(listOf(Color(0xFF15223F).shiftHue(r.hue), Color(0xFF34537F).shiftHue(r.hue), Color(0xFFD9AE7E), Color(0xFFF3D7A8))))
            glow(Offset(w / 2, h * 0.68f), w * 0.55f, Color(0xFFFFE3A3), 0.75f)
            drawCircle(Color(0xFFFFF1CF), w * 0.07f, Offset(w / 2, h * 0.66f))
            stars(rnd, 30, Rect(0f, 0f, w, h * 0.3f), Color(0xFFFFF7E8), w * 0.005f)
            val hills = Path().apply {
                moveTo(0f, h * 0.8f)
                quadraticTo(w * 0.25f, h * 0.72f, w * 0.5f, h * 0.79f)
                quadraticTo(w * 0.78f, h * 0.7f, w, h * 0.78f)
                lineTo(w, h); lineTo(0f, h); close()
            }
            drawPath(hills, Color(0xFF2D3552).copy(alpha = 0.7f))
        }
        ArtLayer.MID -> {
            val n = if (r.variant == 0) 4 else 6
            val tw = w * 0.74f
            val left = (w - tw) / 2
            val yS = h * 0.84f
            val ch = h * 0.34f
            val yC = yS - ch
            val yE = yC - h * 0.065f
            val marble = listOf(Color(0xFFF6EFDF), Color(0xFFD4C6A6), Color(0xFF9E8F70))
            // Cella (dark interior with lamp glow)
            drawRect(Color(0xFF2A2218), Offset(left + tw * 0.04f, yC), Size(tw * 0.92f, ch))
            glow(Offset(w / 2, yC + ch * 0.6f), tw * 0.3f, Color(0xFFFFC46B), 0.45f)
            // Steps
            for (i in 0 until 3) {
                val ext = w * 0.025f * (i + 1)
                drawRect(Brush.verticalGradient(marble, yS + i * h * 0.03f, yS + (i + 1) * h * 0.03f), Offset(left - ext, yS + i * h * 0.03f), Size(tw + ext * 2, h * 0.03f))
            }
            // Columns
            val colW = tw / (n * 1.9f)
            for (i in 0 until n) {
                val cx = left + colW * 0.6f + i * (tw - colW * 1.2f) / (n - 1)
                val x = cx - colW / 2
                drawRect(Brush.horizontalGradient(marble + marble.first(), x, x + colW), Offset(x, yC), Size(colW, ch))
                for (f in 1..3) drawLine(Color(0xFF8C7D60).copy(alpha = 0.5f), Offset(x + colW * f / 4f, yC + h * 0.01f), Offset(x + colW * f / 4f, yS - h * 0.005f), strokeWidth = colW * 0.05f)
                drawRect(marble[0], Offset(x - colW * 0.18f, yC - h * 0.012f), Size(colW * 1.36f, h * 0.014f))
                drawCircle(marble[1], colW * 0.14f, Offset(x - colW * 0.1f, yC - h * 0.005f))
                drawCircle(marble[1], colW * 0.14f, Offset(x + colW * 1.1f, yC - h * 0.005f))
                drawRect(marble[1], Offset(x - colW * 0.1f, yS - h * 0.012f), Size(colW * 1.2f, h * 0.012f))
            }
            // Entablature + pediment
            drawRect(Brush.verticalGradient(marble, yE, yC), Offset(left - w * 0.02f, yE), Size(tw + w * 0.04f, yC - yE))
            for (k in 0 until 9) drawRect(Color(0xFF9E8F70).copy(alpha = 0.6f), Offset(left + tw * (k + 0.3f) / 9f, yE + (yC - yE) * 0.25f), Size(tw * 0.025f, (yC - yE) * 0.4f))
            val apex = yE - h * 0.12f
            val ped = Path().apply { moveTo(left - w * 0.03f, yE); lineTo(w / 2, apex); lineTo(left + tw + w * 0.03f, yE); close() }
            drawPath(ped, Brush.verticalGradient(marble, apex, yE))
            val inner = Path().apply { moveTo(left + w * 0.04f, yE - h * 0.012f); lineTo(w / 2, apex + h * 0.03f); lineTo(left + tw - w * 0.04f, yE - h * 0.012f); close() }
            drawPath(inner, Color(0xFF8C7D60).copy(alpha = 0.35f))
            drawPath(inner, Color(0xFF8C7D60).copy(alpha = 0.7f), style = Stroke(w * 0.004f))
            glow(Offset(w / 2, apex + h * 0.07f), w * 0.06f, Color(0xFFFFE6A8), 0.6f)
        }
        ArtLayer.FRONT -> {
            val leaf = listOf(Color(0xFFDCCB6A), Color(0xFF8DA34A), Color(0xFF4F6A2A))
            for (side in listOf(-1f, 1f)) {
                val pts = 13
                for (i in 0 until pts) {
                    val t = i / (pts - 1f)
                    val ang = PI.toFloat() * (0.5f + side * (0.08f + t * 0.42f))
                    val rad = w * 0.48f
                    val c = Offset(w / 2 + cos(ang) * rad, h * 0.5f + sin(ang) * h * 0.47f)
                    val deg = Math.toDegrees(ang.toDouble()).toFloat() + 90f + side * 35f
                    val lw = w * (0.05f - t * 0.018f)
                    rotate(deg, c) {
                        drawOval(Brush.linearGradient(leaf, Offset(c.x - lw, c.y), Offset(c.x + lw, c.y)), Offset(c.x - lw, c.y - lw * 0.36f), Size(lw * 2, lw * 0.72f))
                    }
                    if (i % 3 == 1) drawCircle(Color(0xFFE9C46A), w * 0.008f, Offset(c.x - side * w * 0.02f, c.y))
                }
            }
            val bow = Offset(w / 2, h * 0.965f)
            drawPath(diamondPath(Offset(bow.x - w * 0.03f, bow.y), w * 0.03f, w * 0.015f), Color(0xFFB4323A))
            drawPath(diamondPath(Offset(bow.x + w * 0.03f, bow.y), w * 0.03f, w * 0.015f), Color(0xFFB4323A))
            drawCircle(Color(0xFFD9484F), w * 0.012f, bow)
        }
    }
}

// ───────────────────────────────── Romantic ─────────────────────────────────
// Moonlit drama: a cathedral on its hill, the sea with a lighthouse, or a deep forest.

private fun DrawScope.romantic(r: ArtRecipe, layer: ArtLayer, rnd: Random) {
    val w = size.width
    val h = size.height
    val moon = Offset(if (r.seed % 2 == 0) w * 0.28f else w * 0.72f, h * 0.22f)
    val sil = Color(0xFF0A0918)
    val warm = Color(0xFFFFB866)
    when (layer) {
        ArtLayer.BACK -> {
            drawRect(Brush.verticalGradient(listOf(Color(0xFF070B1F), Color(0xFF1C1A45).shiftHue(r.hue), Color(0xFF4A2C5C).shiftHue(r.hue), Color(0xFF8A4E6B))))
            stars(rnd, 70, Rect(0f, 0f, w, h * 0.55f), Color(0xFFEFF2FF), w * 0.006f)
            glow(moon, w * 0.5f, Color(0xFFF5E9C8), 0.42f)
            drawCircle(Brush.radialGradient(listOf(Color(0xFFFFFBEE), Color(0xFFE6D9B5)), Offset(moon.x - w * 0.03f, moon.y - w * 0.03f), w * 0.14f), w * 0.105f, moon)
            repeat(5) { drawCircle(Color(0xFF9C8F6A).copy(alpha = 0.16f), w * (0.01f + rnd.nextFloat() * 0.02f), Offset(moon.x + (rnd.nextFloat() - 0.5f) * w * 0.12f, moon.y + (rnd.nextFloat() - 0.5f) * w * 0.12f)) }
            repeat(6) {
                val cy = h * (0.12f + rnd.nextFloat() * 0.4f)
                val cx = rnd.nextFloat() * w
                val cw = w * (0.4f + rnd.nextFloat() * 0.5f)
                val near = 1f - (abs(cx - moon.x) / w).coerceIn(0f, 1f)
                drawOval(Brush.radialGradient(listOf(Color(0xFFC9B6E0).copy(alpha = 0.18f + 0.22f * near), Color.Transparent), Offset(cx, cy), cw / 2), Offset(cx - cw / 2, cy - h * 0.035f), Size(cw, h * 0.07f))
            }
        }
        ArtLayer.MID -> when (r.variant) {
            0 -> {
                val hill = Path().apply { moveTo(0f, h * 0.8f); quadraticTo(w * 0.5f, h * 0.66f, w, h * 0.82f); lineTo(w, h); lineTo(0f, h); close() }
                drawPath(hill, sil)
                val cx = w * 0.5f
                val base = h * 0.72f
                val nave = Path().apply {
                    moveTo(cx - w * 0.22f, base); lineTo(cx - w * 0.22f, base - h * 0.14f); lineTo(cx, base - h * 0.22f)
                    lineTo(cx + w * 0.22f, base - h * 0.14f); lineTo(cx + w * 0.22f, base); close()
                }
                drawPath(nave, sil)
                for (s in listOf(-1f, 1f)) {
                    val tx = cx + s * w * 0.15f
                    drawRect(sil, Offset(tx - w * 0.055f, base - h * 0.32f), Size(w * 0.11f, h * 0.32f))
                    drawPath(Path().apply { moveTo(tx - w * 0.055f, base - h * 0.32f); lineTo(tx, base - h * 0.5f); lineTo(tx + w * 0.055f, base - h * 0.32f); close() }, sil)
                    drawLine(sil, Offset(tx, base - h * 0.5f), Offset(tx, base - h * 0.54f), strokeWidth = w * 0.006f)
                    for (k in 0 until 2) lancet(Offset(tx, base - h * (0.24f - k * 0.1f)), w * 0.018f, h * 0.05f, warm)
                    drawLine(sil, Offset(tx + s * w * 0.055f, base - h * 0.08f), Offset(tx + s * w * 0.14f, base), strokeWidth = w * 0.012f)
                }
                glow(Offset(cx, base - h * 0.12f), w * 0.07f, warm, 0.7f)
                drawCircle(warm.copy(alpha = 0.9f), w * 0.03f, Offset(cx, base - h * 0.12f))
                for (k in 0 until 8) {
                    val a = k * TAU / 8
                    drawLine(sil, Offset(cx, base - h * 0.12f), Offset(cx + cos(a) * w * 0.03f, base - h * 0.12f + sin(a) * w * 0.03f), strokeWidth = w * 0.003f)
                }
                for (k in 0 until 5) lancet(Offset(cx - w * 0.16f + k * w * 0.08f, base - h * 0.05f), w * 0.012f, h * 0.035f, warm)
                for (k in 0 until 4) {
                    val hx = if (k < 2) w * (0.04f + k * 0.09f) else w * (0.78f + (k - 2) * 0.1f)
                    drawRect(sil, Offset(hx, h * 0.79f - h * 0.05f), Size(w * 0.07f, h * 0.08f))
                    drawPath(Path().apply { moveTo(hx - w * 0.01f, h * 0.74f); lineTo(hx + w * 0.035f, h * 0.7f); lineTo(hx + w * 0.08f, h * 0.74f); close() }, sil)
                    drawRect(warm.copy(alpha = 0.8f), Offset(hx + w * 0.025f, h * 0.76f), Size(w * 0.015f, h * 0.015f))
                }
            }
            1 -> {
                val horizon = h * 0.6f
                drawRect(Brush.verticalGradient(listOf(Color(0xFF242B57), Color(0xFF0A0F24)), horizon, h), Offset(0f, horizon), Size(w, h - horizon))
                var y = horizon + h * 0.01f
                var k = 0
                while (y < h) {
                    val spread = w * (0.03f + (y - horizon) / h * 0.4f)
                    repeat(3) {
                        val x = moon.x + (rnd.nextFloat() - 0.5f) * spread * 2
                        val len = w * (0.02f + rnd.nextFloat() * 0.05f)
                        drawLine(Color(0xFFFFF4D6).copy(alpha = 0.75f - (y - horizon) / h), Offset(x - len / 2, y), Offset(x + len / 2, y), strokeWidth = h * 0.004f, cap = StrokeCap.Round)
                    }
                    drawLine(Color(0xFF8C9BD9).copy(alpha = 0.12f), Offset(0f, y), Offset(w, y + (if (k % 2 == 0) 1f else -1f) * h * 0.004f), strokeWidth = h * 0.002f)
                    y += h * (0.012f + (y - horizon) / h * 0.05f)
                    k++
                }
                val cliffRight = moon.x < w / 2
                val cliff = Path().apply {
                    if (cliffRight) {
                        moveTo(w, h * 0.4f); lineTo(w * 0.8f, h * 0.44f); lineTo(w * 0.72f, h * 0.52f); lineTo(w * 0.66f, h * 0.62f); lineTo(w * 0.6f, h * 0.74f); lineTo(w * 0.62f, h); lineTo(w, h); close()
                    } else {
                        moveTo(0f, h * 0.4f); lineTo(w * 0.2f, h * 0.44f); lineTo(w * 0.28f, h * 0.52f); lineTo(w * 0.34f, h * 0.62f); lineTo(w * 0.4f, h * 0.74f); lineTo(w * 0.38f, h); lineTo(0f, h); close()
                    }
                }
                drawPath(cliff, sil)
                val lx = if (cliffRight) w * 0.86f else w * 0.14f
                val ly = h * 0.42f
                drawPath(Path().apply { moveTo(lx - w * 0.03f, ly); lineTo(lx - w * 0.02f, ly - h * 0.16f); lineTo(lx + w * 0.02f, ly - h * 0.16f); lineTo(lx + w * 0.03f, ly); close() }, Color(0xFF1A1830))
                val lamp = Offset(lx, ly - h * 0.18f)
                val dir = if (cliffRight) -1f else 1f
                drawPath(Path().apply { moveTo(lamp.x, lamp.y); lineTo(lamp.x + dir * w * 0.9f, lamp.y - h * 0.1f); lineTo(lamp.x + dir * w * 0.9f, lamp.y + h * 0.06f); close() }, Brush.horizontalGradient(listOf(Color(0xFFFFE7A8).copy(alpha = 0.35f), Color.Transparent), lamp.x, lamp.x + dir * w * 0.9f))
                glow(lamp, w * 0.08f, Color(0xFFFFE7A8), 0.8f)
            }
            else -> {
                val m = Path().apply { moveTo(0f, h * 0.6f); lineTo(w * 0.22f, h * 0.42f); lineTo(w * 0.4f, h * 0.55f); lineTo(w * 0.62f, h * 0.38f); lineTo(w * 0.85f, h * 0.52f); lineTo(w, h * 0.46f); lineTo(w, h); lineTo(0f, h); close() }
                drawPath(m, Color(0xFF2A2850).copy(alpha = 0.85f))
                val layers = listOf(Color(0xFF26254A), Color(0xFF17162F), Color(0xFF0B0A19))
                for ((li, col) in layers.withIndex()) {
                    val ground = h * (0.68f + li * 0.1f)
                    drawRect(Brush.verticalGradient(listOf(Color(0xFFD6CCF0).copy(alpha = 0.10f), Color.Transparent), ground - h * 0.06f, ground), Offset(0f, ground - h * 0.06f), Size(w, h * 0.06f))
                    var x = -w * 0.05f
                    while (x < w * 1.05f) {
                        val th = h * (0.16f + rnd.nextFloat() * 0.12f + li * 0.05f)
                        val tw = th * 0.42f
                        val pine = Path().apply {
                            for (tier in 0 until 3) {
                                val ty = ground - th * (tier * 0.28f)
                                val half = tw * (1f - tier * 0.25f) / 2
                                moveTo(x - half, ty); lineTo(x, ty - th * 0.48f); lineTo(x + half, ty); close()
                            }
                        }
                        drawPath(pine, col)
                        x += tw * (0.55f + rnd.nextFloat() * 0.5f)
                    }
                    drawRect(col, Offset(0f, ground), Size(w, h - ground))
                }
            }
        }
        ArtLayer.FRONT -> {
            val bx = if (moon.x < w / 2) w else 0f
            val s = if (bx > 0f) -1f else 1f
            val branch = Path().apply {
                moveTo(bx, h * 0.04f)
                cubicTo(bx + s * w * 0.18f, h * 0.06f, bx + s * w * 0.3f, h * 0.02f, bx + s * w * 0.44f, h * 0.1f)
            }
            drawPath(branch, Color(0xFF05040C), style = Stroke(w * 0.016f, cap = StrokeCap.Round))
            for (k in 0 until 9) {
                val t = 0.2f + k * 0.09f
                val p = Offset(bx + s * w * 0.44f * t, h * (0.04f + 0.05f * sin(t * PI.toFloat())))
                val lw = w * 0.03f
                rotate(if (k % 2 == 0) 35f else -25f, p) { drawOval(Color(0xFF05040C), Offset(p.x - lw, p.y), Size(lw * 2, lw * 0.7f)) }
            }
            if (r.variant != 2) {
                repeat(3) {
                    val p = Offset(w * (0.3f + rnd.nextFloat() * 0.4f), h * (0.3f + rnd.nextFloat() * 0.12f))
                    val bw = w * 0.025f
                    drawPath(Path().apply { moveTo(p.x - bw, p.y - bw * 0.4f); quadraticTo(p.x - bw * 0.4f, p.y - bw * 0.5f, p.x, p.y); quadraticTo(p.x + bw * 0.4f, p.y - bw * 0.5f, p.x + bw, p.y - bw * 0.4f) }, Color(0xFF0B0A18), style = Stroke(w * 0.005f, cap = StrokeCap.Round))
                }
            }
            drawRect(Brush.verticalGradient(listOf(Color.Transparent, Color(0xFFCFC4EA).copy(alpha = 0.18f)), h * 0.82f, h), Offset(0f, h * 0.82f), Size(w, h * 0.18f))
        }
    }
}

private fun DrawScope.lancet(c: Offset, hw: Float, hh: Float, color: Color) {
    val p = Path().apply {
        moveTo(c.x - hw, c.y + hh / 2); lineTo(c.x - hw, c.y - hh / 4); quadraticTo(c.x - hw, c.y - hh / 2, c.x, c.y - hh * 0.7f)
        quadraticTo(c.x + hw, c.y - hh / 2, c.x + hw, c.y - hh / 4); lineTo(c.x + hw, c.y + hh / 2); close()
    }
    drawPath(p, color.copy(alpha = 0.85f))
}

// ───────────────────────────────── Modern ─────────────────────────────────
// Stained-glass geometry over an art-deco sunburst.

private val JEWELS = listOf(Color(0xFFC81D4E), Color(0xFF1D4ED8), Color(0xFF059669), Color(0xFFF59E0B), Color(0xFF7C3AED), Color(0xFF0EA5E9))

private fun DrawScope.modern(r: ArtRecipe, layer: ArtLayer, rnd: Random) {
    val w = size.width
    val h = size.height
    val gold = Color(0xFFD9A84E)
    val jewels = JEWELS.map { it.shiftHue(r.hue) }
    when (layer) {
        ArtLayer.BACK -> {
            drawRect(Brush.verticalGradient(listOf(Color(0xFF0E0C16), Color(0xFF1C1628), Color(0xFF0A0810))))
            val c = Offset(w / 2, h * 1.02f)
            for (k in 0 until 22) {
                if (k % 2 == 0) continue
                val a0 = PI.toFloat() + k * PI.toFloat() / 22
                val a1 = PI.toFloat() + (k + 1) * PI.toFloat() / 22
                drawPath(Path().apply { moveTo(c.x, c.y); lineTo(c.x + cos(a0) * h * 1.3f, c.y + sin(a0) * h * 1.3f); lineTo(c.x + cos(a1) * h * 1.3f, c.y + sin(a1) * h * 1.3f); close() }, gold.copy(alpha = 0.14f))
            }
            for (k in 1..5) drawArc(gold.copy(alpha = 0.3f), 180f, 180f, false, Offset(c.x - w * 0.14f * k, c.y - w * 0.14f * k), Size(w * 0.28f * k, w * 0.28f * k), style = Stroke(w * 0.004f))
        }
        ArtLayer.MID -> {
            val lead = Color(0xFF0B0A0E)
            if (r.variant == 1) {
                val win = Rect(w * 0.14f, h * 0.08f, w * 0.86f, h * 0.92f)
                val arch = Path().apply {
                    moveTo(win.left, win.bottom); lineTo(win.left, win.top + win.width * 0.45f)
                    quadraticTo(win.left, win.top, win.center.x, win.top)
                    quadraticTo(win.right, win.top, win.right, win.top + win.width * 0.45f)
                    lineTo(win.right, win.bottom); close()
                }
                glow(win.center, w * 0.6f, Color(0xFFFFE2A8), 0.25f)
                clipPath(arch) {
                    val cols = 4
                    val rows = 6
                    val cw = win.width / cols
                    val rh = win.height / rows
                    for (i in 0 until cols) for (j in 0 until rows) {
                        val x = win.left + i * cw
                        val y = win.top + j * rh
                        val d = rnd.nextBoolean()
                        val t1 = Path().apply { if (d) { moveTo(x, y); lineTo(x + cw, y); lineTo(x, y + rh) } else { moveTo(x, y); lineTo(x + cw, y); lineTo(x + cw, y + rh) }; close() }
                        val t2 = Path().apply { if (d) { moveTo(x + cw, y); lineTo(x + cw, y + rh); lineTo(x, y + rh) } else { moveTo(x, y); lineTo(x + cw, y + rh); lineTo(x, y + rh) }; close() }
                        for (t in listOf(t1, t2)) {
                            val j0 = jewels[rnd.nextInt(jewels.size)]
                            val col = lerp(j0, Color.White, rnd.nextFloat() * 0.25f)
                            drawPath(t, Brush.linearGradient(listOf(lerp(col, Color.White, 0.35f), col, lerp(col, Color.Black, 0.35f)), Offset(x, y), Offset(x + cw, y + rh)))
                            drawPath(t, lead, style = Stroke(w * 0.011f))
                        }
                    }
                }
                drawPath(arch, gold, style = Stroke(w * 0.016f))
            } else {
                val c = Offset(w / 2, h * 0.46f)
                val big = min(w, h) * 0.4f
                glow(c, big * 1.5f, Color(0xFFFFE2A8), 0.3f)
                val rings = listOf(Triple(big, big * 0.66f, 12), Triple(big * 0.66f, big * 0.34f, 8))
                for ((ri, ring) in rings.withIndex()) {
                    val (ro, rin, n) = ring
                    for (k in 0 until n) {
                        val a0 = k * 360f / n + ri * 11f
                        val seg = Path().apply {
                            arcTo(Rect(c, ro), a0, 360f / n, true)
                            arcTo(Rect(c, rin), a0 + 360f / n, -360f / n, false)
                            close()
                        }
                        val col = jewels[(k + ri * 2 + r.variant) % jewels.size]
                        drawPath(seg, Brush.radialGradient(listOf(lerp(col, Color.White, 0.45f), col, lerp(col, Color.Black, 0.3f)), c, ro))
                        drawPath(seg, lead, style = Stroke(w * 0.012f))
                    }
                }
                drawCircle(Brush.radialGradient(listOf(Color(0xFFFFF5D0), Color(0xFFF2B84B)), c, big * 0.34f), big * 0.34f, c)
                for (k in 0 until 8) {
                    val a = k * TAU / 8
                    drawLine(lead, c, Offset(c.x + cos(a) * big * 0.34f, c.y + sin(a) * big * 0.34f), strokeWidth = w * 0.008f)
                }
                drawCircle(gold, big, c, style = Stroke(w * 0.018f))
                drawCircle(lead, big * 0.34f, c, style = Stroke(w * 0.01f))
            }
        }
        ArtLayer.FRONT -> {
            for (edge in listOf(h * 0.03f, h * 0.97f)) {
                val zig = Path()
                val n = 16
                for (i in 0..n) {
                    val x = w * i / n
                    val y = edge + (if (i % 2 == 0) -1f else 1f) * h * 0.012f
                    if (i == 0) zig.moveTo(x, y) else zig.lineTo(x, y)
                }
                drawPath(zig, gold, style = Stroke(w * 0.006f))
            }
            repeat(8) { sparkle(Offset(rnd.nextFloat() * w, h * (0.1f + rnd.nextFloat() * 0.8f)), w * (0.02f + rnd.nextFloat() * 0.025f), Color(0xFFFFF4D8), 0.75f) }
        }
    }
}

// ───────────────────────────────── Contemporary ─────────────────────────────────
// A field of interfering waves and a prism splitting white light.

private fun DrawScope.contemporary(r: ArtRecipe, layer: ArtLayer, rnd: Random) {
    val w = size.width
    val h = size.height
    when (layer) {
        ArtLayer.BACK -> {
            drawRect(Brush.verticalGradient(listOf(Color(0xFF05060D), Color(0xFF0C1024), Color(0xFF150A26))))
            val step = w * 0.06f
            var y = step / 2
            while (y < h) {
                var x = step / 2
                while (x < w) { drawCircle(Color(0xFF8FA7FF).copy(alpha = 0.07f), w * 0.003f, Offset(x, y)); x += step }
                y += step
            }
        }
        ArtLayer.MID -> {
            val cx = w * (0.3f + rnd.nextFloat() * 0.4f)
            val n = 26
            val cols = listOf(Color(0xFF22D3EE), Color(0xFFA78BFA), Color(0xFFF472B6)).map { it.shiftHue(r.hue) }
            val ph = rnd.nextFloat() * TAU
            for (i in 0 until n) {
                val y0 = h * (0.08f + i * 0.032f)
                val t = i / (n - 1f)
                val col = if (t < 0.5f) lerp(cols[0], cols[1], t * 2) else lerp(cols[1], cols[2], (t - 0.5f) * 2)
                val path = Path()
                for (s in 0..70) {
                    val x = w * s / 70f
                    val env = exp(-((x - cx) / (w * 0.32f)).let { it * it })
                    val y = y0 + h * 0.055f * env * (1f + 0.5f * sin(i * 0.4f)) * sin(x / w * 9f + i * 0.35f + ph)
                    if (s == 0) path.moveTo(x, y) else path.lineTo(x, y)
                }
                drawPath(path, col.copy(alpha = 0.55f + 0.3f * sin(i * 0.5f).coerceAtLeast(0f)), style = Stroke(w * 0.0035f))
            }
        }
        ArtLayer.FRONT -> {
            val c = Offset(w * 0.46f, h * 0.6f)
            val s = w * 0.17f
            val a = Offset(c.x, c.y - s)
            val b = Offset(c.x + s * 0.92f, c.y + s * 0.6f)
            val d = Offset(c.x - s * 0.92f, c.y + s * 0.6f)
            val prism = Path().apply { moveTo(a.x, a.y); lineTo(b.x, b.y); lineTo(d.x, d.y); close() }
            val inPt = Offset((a.x + d.x) / 2, (a.y + d.y) / 2)
            drawLine(Color.White.copy(alpha = 0.25f), Offset(0f, inPt.y + h * 0.06f), inPt, strokeWidth = w * 0.02f)
            drawLine(Color.White.copy(alpha = 0.95f), Offset(0f, inPt.y + h * 0.06f), inPt, strokeWidth = w * 0.006f)
            val outPt = Offset((a.x + b.x) / 2, (a.y + b.y) / 2)
            val spec = listOf(Color(0xFFFF3B3B), Color(0xFFFF9F1C), Color(0xFFFFE93B), Color(0xFF3BFF7A), Color(0xFF3BB2FF), Color(0xFF8A3BFF))
            for ((i, col) in spec.withIndex()) {
                val y0 = outPt.y - h * 0.01f + i * h * 0.006f
                val y1 = h * (0.24f + i * 0.055f)
                drawPath(Path().apply { moveTo(outPt.x, y0); lineTo(w, y1); lineTo(w, y1 + h * 0.05f); lineTo(outPt.x, y0 + h * 0.006f); close() },
                    Brush.horizontalGradient(listOf(col.copy(alpha = 0.75f), col.copy(alpha = 0.25f)), outPt.x, w))
            }
            drawPath(prism, Brush.linearGradient(listOf(Color.White.copy(alpha = 0.22f), Color(0xFF9FB8FF).copy(alpha = 0.08f)), a, b))
            drawPath(prism, Color.White.copy(alpha = 0.85f), style = Stroke(w * 0.006f))
            repeat(7) {
                val p = Offset(rnd.nextFloat() * w, rnd.nextFloat() * h)
                val k = w * (0.01f + rnd.nextFloat() * 0.02f)
                drawPath(Path().apply { moveTo(p.x, p.y - k); lineTo(p.x + k, p.y + k * 0.6f); lineTo(p.x - k * 0.8f, p.y + k * 0.4f); close() }, Color.White.copy(alpha = 0.18f))
            }
        }
    }
}

// ───────────────────────────────── Cosmic ─────────────────────────────────
// Nebulae, a ringed world and a constellation.

private fun DrawScope.cosmic(r: ArtRecipe, layer: ArtLayer, rnd: Random) {
    val w = size.width
    val h = size.height
    when (layer) {
        ArtLayer.BACK -> {
            drawRect(Brush.verticalGradient(listOf(Color(0xFF05030F), Color(0xFF0E0A26).shiftHue(r.hue), Color(0xFF1A0F33))))
            val neb = listOf(Color(0xFF7C3AED), Color(0xFF14B8A6), Color(0xFFF472B6), Color(0xFF3B82F6)).map { it.shiftHue(r.hue) }
            repeat(7) { glow(Offset(rnd.nextFloat() * w, rnd.nextFloat() * h), w * (0.25f + rnd.nextFloat() * 0.3f), neb[it % neb.size], 0.28f) }
            stars(rnd, 150, Rect(0f, 0f, w, h), Color(0xFFEFF2FF), w * 0.006f)
        }
        ArtLayer.MID -> {
            val pc = Offset(if (r.variant == 1) w * 0.32f else w * 0.66f, h * 0.58f)
            val pr = w * 0.17f
            val ringCol = Color(0xFFE9D8B4)
            drawArc(ringCol.copy(alpha = 0.55f), 180f, 180f, false, Offset(pc.x - pr * 1.9f, pc.y - pr * 0.45f), Size(pr * 3.8f, pr * 0.9f), style = Stroke(pr * 0.12f))
            val body = if (r.variant == 2) listOf(Color(0xFF9FE7F5), Color(0xFF2B6C9E), Color(0xFF0B1C3A)) else listOf(Color(0xFFF7D79A), Color(0xFFB8672E), Color(0xFF3A1A0C))
            drawCircle(Brush.radialGradient(body, Offset(pc.x - pr * 0.4f, pc.y - pr * 0.45f), pr * 1.7f), pr, pc)
            for (k in 0 until 4) drawArc(body[2].copy(alpha = 0.25f), 200f, 140f, false, Offset(pc.x - pr, pc.y - pr * (0.6f - k * 0.3f)), Size(pr * 2, pr * 0.4f), style = Stroke(pr * 0.05f))
            drawArc(ringCol.copy(alpha = 0.85f), 0f, 180f, false, Offset(pc.x - pr * 1.9f, pc.y - pr * 0.45f), Size(pr * 3.8f, pr * 0.9f), style = Stroke(pr * 0.14f))
            val pts = List(6) { Offset(w * (0.1f + rnd.nextFloat() * 0.8f), h * (0.08f + rnd.nextFloat() * 0.32f)) }.sortedBy { it.x }
            for (i in 0 until pts.size - 1) drawLine(Color(0xFFBFD2FF).copy(alpha = 0.45f), pts[i], pts[i + 1], strokeWidth = w * 0.003f)
            pts.forEach { glow(it, w * 0.03f, Color(0xFFDDE7FF), 0.6f); drawCircle(Color.White, w * 0.007f, it) }
        }
        ArtLayer.FRONT -> {
            repeat(3) { heroFlare(Offset(rnd.nextFloat() * w, rnd.nextFloat() * h * 0.9f), w * (0.012f + rnd.nextFloat() * 0.01f), Color(0xFFFFE9B0), 0.9f) }
            val s = Offset(w * (0.55f + rnd.nextFloat() * 0.3f), h * 0.08f)
            val e = Offset(s.x - w * 0.35f, s.y + h * 0.18f)
            drawLine(Brush.linearGradient(listOf(Color.Transparent, Color.White.copy(alpha = 0.9f)), s, e), s, e, strokeWidth = w * 0.006f, cap = StrokeCap.Round)
        }
    }
}

// ───────────────────────────────── Rendering & cache ─────────────────────────────────

/** Painted art of one card: either one flattened image or three depth layers. */
@Immutable
class CardArtImages(val flat: ImageBitmap?, val back: ImageBitmap?, val mid: ImageBitmap?, val front: ImageBitmap?) {
    val layered: Boolean get() = back != null
    internal val bytes: Int get() = listOfNotNull(flat, back, mid, front).sumOf { it.width * it.height * 4 }
}

object CardArtRenderer {
    private val maxBytes = (Runtime.getRuntime().maxMemory() / 7).coerceIn(12L shl 20, 64L shl 20).toInt()

    private val cache = object : LruCache<String, CardArtImages>(maxBytes) {
        override fun sizeOf(key: String, value: CardArtImages): Int = value.bytes.coerceAtLeast(1)
    }

    private fun key(r: ArtRecipe, w: Int, h: Int, layered: Boolean) = "${r.style}:${r.seed}:${r.variant}:$w:$h:$layered"

    fun cached(r: ArtRecipe, w: Int, h: Int, layered: Boolean): CardArtImages? = cache.get(key(r, w, h, layered))

    /** Paints the art synchronously (any thread). [w]×[h] includes the overscan. */
    fun paint(r: ArtRecipe, width: Int, height: Int, layered: Boolean): CardArtImages {
        // Before the first layout a card can report 0 px; a bitmap needs at least 1×1.
        val w = width.coerceAtLeast(1)
        val h = height.coerceAtLeast(1)
        fun image(layers: List<ArtLayer>): ImageBitmap {
            val img = ImageBitmap(w, h)
            CanvasDrawScope().draw(Density(1f), LayoutDirection.Ltr, Canvas(img), Size(w.toFloat(), h.toFloat())) {
                layers.forEach { drawArtLayer(r, it) }
            }
            return img
        }
        return if (layered) {
            CardArtImages(null, image(listOf(ArtLayer.BACK)), image(listOf(ArtLayer.MID)), image(listOf(ArtLayer.FRONT)))
        } else {
            CardArtImages(image(ArtLayer.entries), null, null, null)
        }
    }

    suspend fun render(r: ArtRecipe, w: Int, h: Int, layered: Boolean): CardArtImages {
        val k = key(r, w, h, layered)
        cache.get(k)?.let { return it }
        val art = withContext(Dispatchers.Default) { paint(r, w, h, layered) }
        cache.put(k, art)
        return art
    }

    /** Pixel size of the painted art (with overscan) for an art window of [winW]×[winH] px. */
    fun canvasSize(winW: Float, winH: Float): Pair<Int, Int> {
        // Never larger than MAX_ART_PX on either side (keeps the aspect): the art is a texture,
        // not a print, and an unbounded measurement must not ask for a gigantic bitmap.
        val k = if (winW > MAX_ART_PX || winH > MAX_ART_PX) MAX_ART_PX / maxOf(winW, winH) else 1f
        val w = (winW * k * (1 + 2 * ART_OVERSCAN)).toInt().coerceIn(8, MAX_ART_PX)
        val h = (winH * k * (1 + 2 * ART_OVERSCAN)).toInt().coerceIn(8, MAX_ART_PX)
        // Quantised, so neighbouring sizes share the cache.
        return ((w + 7) / 8 * 8) to ((h + 7) / 8 * 8)
    }
}

/** The art of [recipe] for a canvas of [w]×[h] px; null while it is being painted. */
@Composable
fun rememberCardArt(recipe: ArtRecipe, w: Int, h: Int, layered: Boolean): CardArtImages? {
    val art by produceState(CardArtRenderer.cached(recipe, w, h, layered), recipe, w, h, layered) {
        if (value == null && w > 8 && h > 8 && w <= MAX_ART_PX && h <= MAX_ART_PX) {
            value = try {
                CardArtRenderer.render(recipe, w, h, layered)
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Throwable) {
                // The bitmap could not be allocated (low memory, or a headless renderer):
                // the card keeps its painted placeholder instead of crashing the screen.
                null
            }
        }
    }
    return art
}
