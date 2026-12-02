package hu.voxbenedicta.repertoire.ui.cards

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.Shader
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.SweepGradientShader
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.drawText
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import hu.voxbenedicta.repertoire.domain.engage.Rarity
import hu.voxbenedicta.repertoire.ui.cosmos.relicPath
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random

/** Proportions of a card, in units of its width (height = 1.4 × width). */
object CardLayout {
    const val ASPECT = 1.4f
    const val BAND = 0.05f
    const val PAD = 0.035f
    const val CREST = 0.085f
    const val SIDE = 0.11f
    fun artTop(): Float = BAND + PAD
    fun artBottom(size: CardSize): Float = if (size == CardSize.MINI) 1.1f else 0.84f
    fun plaqueTop(size: CardSize): Float = artBottom(size) + CREST * 0.95f + 0.012f
    const val ROW_Y = ASPECT - BAND - 0.068f
    const val PROGRESS_Y = ROW_Y - 0.052f
}

/** Pixel geometry of one card (cached per size). */
internal class CardGeometry(val w: Float, val detail: CardSize) {
    val h = w * CardLayout.ASPECT
    val band = w * CardLayout.BAND
    val outerR = w * 0.075f
    val outer: Path = relicPath(Size(w, h), outerR)
    val inner: Path = relicPath(Size(w, h), outerR * 0.72f, inset = band)
    val bandPath: Path = Path().apply { fillType = PathFillType.EvenOdd; addPath(outer); addPath(inner) }
    val mid: Path = relicPath(Size(w, h), outerR * 0.86f, inset = band * 0.5f)
    val art = Rect(w * CardLayout.artTop(), w * CardLayout.artTop(), w - w * CardLayout.artTop(), w * CardLayout.artBottom(detail))
    val artPath: Path = relicPath(Size(art.width, art.height), w * 0.03f).apply { translate(art.topLeft) }
    val crestR = if (detail == CardSize.MINI) 0f else w * CardLayout.CREST
    val crest = Offset(w / 2, art.bottom)
    val rowY = w * CardLayout.ROW_Y
    val progressY = w * CardLayout.PROGRESS_Y
    val left = w * CardLayout.SIDE
    val right = w - w * CardLayout.SIDE
    val sigil = Offset(w / 2, band * 0.55f)
    val center = Offset(w / 2, h / 2)
    val diag = sqrt(w * w + h * h)

    /** Points around the middle of the frame band, with their direction (degrees). */
    val ring: List<Pair<Offset, Float>> by lazy {
        val pm = PathMeasure()
        pm.setPath(mid, true)
        val len = pm.length
        val n = 72
        List(n) { i ->
            val d = len * i / n
            val p = pm.getPosition(d)
            val tg = pm.getTangent(d)
            p to Math.toDegrees(atan2(tg.y, tg.x).toDouble()).toFloat()
        }
    }

    val corners: List<Offset> by lazy {
        val d = (outerR + band * 0.55f) / sqrt(2f)
        listOf(Offset(d, d), Offset(w - d, d), Offset(d, h - d), Offset(w - d, h - d))
    }
}

private val SEALED_FILTER = ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(0.12f) })

private fun DrawScope.soft(c: Offset, radius: Float, color: Color, alpha: Float) {
    if (radius <= 0f || alpha <= 0f) return
    drawCircle(Brush.radialGradient(listOf(color.copy(alpha = alpha), color.copy(alpha = alpha * 0.3f), Color.Transparent), c, radius), radius, c)
}

/** A sweep gradient turned by [degrees] (iridescent rims). */
internal fun rotatingSweep(center: Offset, colors: List<Color>, degrees: Float): Brush = object : ShaderBrush() {
    override fun createShader(size: Size): Shader {
        val s = SweepGradientShader(center, colors)
        s.setLocalMatrix(android.graphics.Matrix().apply { setRotate(degrees, center.x, center.y) })
        return s
    }
}

private fun metal(st: RarityStyle, g: CardGeometry): Brush =
    Brush.linearGradient(listOf(st.metal[0], st.metal[1], st.metal[2], st.metal[1], st.metal[0], st.metal[2]), Offset.Zero, Offset(g.w, g.h))

// ───────────────────────────────── Body & art ─────────────────────────────────

internal fun DrawScope.drawCardBody(g: CardGeometry, st: RarityStyle) {
    drawPath(g.outer, Brush.verticalGradient(st.enamel, 0f, g.h))
    clipPath(g.inner) {
        val c = Offset(g.w / 2, g.h * 1.08f)
        for (i in 1..16) drawCircle(st.metal[1].copy(alpha = 0.04f), g.w * 0.055f * i, c, style = Stroke(g.w * 0.0025f))
        soft(Offset(g.w / 2, g.art.bottom + g.w * 0.08f), g.w * 0.7f, st.glow, 0.10f)
    }
}

internal fun DrawScope.drawArtWindow(
    g: CardGeometry,
    st: RarityStyle,
    art: CardArtImages?,
    placeholder: List<Color>,
    tiltX: Float,
    tiltY: Float,
    sealed: Boolean,
) {
    clipPath(g.artPath) {
        drawRect(Brush.verticalGradient(placeholder, g.art.top, g.art.bottom), g.art.topLeft, g.art.size)
        if (art != null) {
            val ov = ART_OVERSCAN
            val ow = (g.art.width * (1 + 2 * ov)).roundToInt()
            val oh = (g.art.height * (1 + 2 * ov)).roundToInt()
            val bx = g.art.left - g.art.width * ov
            val by = g.art.top - g.art.height * ov
            val ux = g.art.width * ov / 24f
            val uy = g.art.height * ov / 24f
            val filter = if (sealed) SEALED_FILTER else null
            val alpha = if (sealed) 0.55f else 1f
            fun layer(img: ImageBitmap, f: Float) = drawImage(
                img, IntOffset.Zero, IntSize(img.width, img.height),
                IntOffset((bx + tiltY * ux * f).roundToInt(), (by - tiltX * uy * f).roundToInt()), IntSize(ow, oh),
                alpha = alpha, colorFilter = filter, filterQuality = FilterQuality.Medium,
            )
            if (art.flat != null) {
                layer(art.flat, 0f)
            } else {
                art.back?.let { layer(it, -0.45f) }
                art.mid?.let { layer(it, 0.3f) }
                art.front?.let { layer(it, 1f) }
            }
        }
        drawRect(Brush.verticalGradient(listOf(Color.Transparent, Color.Black.copy(alpha = 0.55f)), g.art.top + g.art.height * 0.62f, g.art.bottom), g.art.topLeft, g.art.size)
        drawRect(Brush.radialGradient(listOf(Color.Transparent, Color.Transparent, Color.Black.copy(alpha = 0.38f)), g.art.center, max(g.art.width, g.art.height) * 0.78f), g.art.topLeft, g.art.size)
        if (sealed) drawRect(Color(0xFF0B0812).copy(alpha = 0.42f), g.art.topLeft, g.art.size)
    }
    drawPath(g.artPath, metal(st, g), style = Stroke(g.w * 0.011f))
    drawPath(g.artPath, Color.Black.copy(alpha = 0.45f), style = Stroke(g.w * 0.003f))
}

// ───────────────────────────────── Frame ─────────────────────────────────

/** The rarity frame: metal band, its ornamentation, corner gems and the top sigil. */
internal fun DrawScope.drawCardFrame(g: CardGeometry, rarity: Rarity?, st: RarityStyle, t: Float, animate: Boolean, trim: List<Color>?) {
    if (st.kind == FrameKind.COSMIC) {
        drawPath(g.bandPath, Brush.linearGradient(listOf(Color(0xFF1B0F45), Color(0xFF34187A), Color(0xFF0E0828), Color(0xFF2A1466)), Offset.Zero, Offset(g.w, g.h)))
        clipPath(g.bandPath) {
            val neb = listOf(Color(0xFF7C3AED), Color(0xFF14B8A6), Color(0xFFF472B6), Color(0xFF3B82F6))
            for ((i, p) in g.ring.withIndex()) {
                if (i % 6 != 0) continue
                val k = if (animate) 0.6f + 0.4f * sin(t * 0.7f + i) else 0.8f
                soft(p.first, g.band * 2.2f, neb[(i / 6) % neb.size], 0.45f * k)
            }
        }
        val deg = if (animate) t * 26f else 35f
        drawPath(g.outer, rotatingSweep(g.center, RarityStyles.IRIDESCENT, deg), style = Stroke(g.band * 0.36f))
        drawPath(g.inner, rotatingSweep(g.center, RarityStyles.IRIDESCENT, 120f - deg * 0.7f), style = Stroke(g.band * 0.22f))
        val ringSize = g.ring.size
        for (m in 0 until 14) {
            val f = ((m / 14f) + (if (animate) t * 0.025f else 0f)) % 1f
            val p = g.ring[(f * ringSize).toInt().coerceIn(0, ringSize - 1)].first
            val tw = if (animate) 0.5f + 0.5f * sin(t * 2.1f + m * 1.7f) else 0.8f
            soft(p, g.band * 0.7f, Color.White, 0.5f * tw)
            drawCircle(Color.White.copy(alpha = 0.9f * tw), g.w * 0.004f, p)
        }
    } else {
        drawPath(g.bandPath, metal(st, g))
        drawPath(g.outer, st.metal[0].copy(alpha = 0.9f), style = Stroke(g.w * 0.006f))
        drawPath(g.inner, st.metal[3].copy(alpha = 0.9f), style = Stroke(g.w * 0.006f))
        when (st.kind) {
            FrameKind.SEALED, FrameKind.STEEL -> {
                for ((i, pt) in g.ring.withIndex()) {
                    if (i % 2 == 1) continue
                    val (p, a) = pt
                    rotate(a + 45f, p) { drawLine(st.metal[3].copy(alpha = 0.45f), Offset(p.x - g.band * 0.18f, p.y), Offset(p.x + g.band * 0.18f, p.y), strokeWidth = g.w * 0.003f) }
                }
                for (i in listOf(9, 27, 45, 63)) {
                    val p = g.ring[i % g.ring.size].first
                    drawCircle(st.metal[3], g.band * 0.26f, p)
                    drawCircle(st.metal[0], g.band * 0.18f, p)
                }
            }
            FrameKind.SAPPHIRE -> {
                drawPath(g.mid, Brush.linearGradient(listOf(lerp(st.gem, Color.White, 0.4f), st.gem, lerp(st.gem, Color.Black, 0.45f), st.gem), Offset.Zero, Offset(g.w, g.h)), style = Stroke(g.band * 0.26f))
                drawPath(g.mid, Color.White.copy(alpha = 0.35f), style = Stroke(g.band * 0.06f))
            }
            FrameKind.AMETHYST -> {
                val rune = Color(0xFFEBD5FF)
                for ((i, pt) in g.ring.withIndex()) {
                    if (i % 4 != 2) continue
                    val (p, a) = pt
                    rotate(a, p) {
                        val s = g.band * 0.32f
                        val glyph = Path().apply {
                            when ((i / 4) % 3) {
                                0 -> { moveTo(p.x - s, p.y + s * 0.6f); lineTo(p.x, p.y - s * 0.6f); lineTo(p.x + s, p.y + s * 0.6f) }
                                1 -> { moveTo(p.x - s, p.y); lineTo(p.x + s, p.y); moveTo(p.x, p.y - s * 0.6f); lineTo(p.x, p.y + s * 0.6f) }
                                else -> { moveTo(p.x - s, p.y - s * 0.5f); lineTo(p.x + s, p.y + s * 0.5f); moveTo(p.x - s, p.y + s * 0.5f); lineTo(p.x - s * 0.2f, p.y) }
                            }
                        }
                        drawPath(glyph, rune.copy(alpha = 0.22f), style = Stroke(g.w * 0.009f, cap = StrokeCap.Round))
                        drawPath(glyph, rune.copy(alpha = 0.85f), style = Stroke(g.w * 0.0035f, cap = StrokeCap.Round))
                    }
                }
            }
            FrameKind.GOLD -> {
                for ((i, pt) in g.ring.withIndex()) {
                    if (i % 3 != 0) continue
                    val (p, a) = pt
                    rotate(a, p) {
                        val s = g.band * 0.26f
                        val up = (i / 3) % 2 == 0
                        drawArc(st.metal[3].copy(alpha = 0.7f), if (up) 180f else 0f, 220f, false, Offset(p.x - s, p.y - s), Size(s * 2, s * 2), style = Stroke(g.w * 0.0045f, cap = StrokeCap.Round))
                        drawArc(st.metal[0].copy(alpha = 0.45f), if (up) 190f else 10f, 120f, false, Offset(p.x - s * 0.8f, p.y - s * 0.8f), Size(s * 1.6f, s * 1.6f), style = Stroke(g.w * 0.002f))
                    }
                }
                val pulse = if (animate) 0.75f + 0.25f * sin(t * 1.3f) else 1f
                for (c in g.corners) {
                    val dir = atan2(c.y - g.center.y, c.x - g.center.x)
                    for (k in -3..3) {
                        val a = dir + k * 0.22f
                        val len = g.w * (if (k == 0) 0.11f else 0.07f) * pulse
                        val e = Offset(c.x + cos(a) * len, c.y + sin(a) * len)
                        drawLine(Brush.linearGradient(listOf(st.metal[0].copy(alpha = 0.75f), Color.Transparent), c, e), c, e, strokeWidth = g.w * 0.004f, cap = StrokeCap.Round)
                    }
                }
            }
            FrameKind.COSMIC -> Unit
        }
    }
    // Corner gems + sigil
    val gemR = g.w * (if (rarity == null) 0.018f else 0.022f)
    for (c in g.corners) {
        when (st.kind) {
            FrameKind.AMETHYST -> gem(c, gemR * 1.25f, st.gem, 6, rotation = Math.toDegrees(atan2(c.y - g.center.y, c.x - g.center.x).toDouble()).toFloat(), stretch = 1.6f)
            FrameKind.SEALED -> drawCircle(st.metal[3], gemR, c)
            FrameKind.STEEL -> gem(c, gemR, st.gem, 0)
            else -> gem(c, gemR, st.gem, if (st.kind == FrameKind.SAPPHIRE) 4 else 8)
        }
    }
    val sigR = g.w * 0.036f
    when (st.kind) {
        FrameKind.SEALED -> Unit
        FrameKind.STEEL -> gem(g.sigil, sigR * 0.8f, st.gem, 0)
        FrameKind.SAPPHIRE -> gem(g.sigil, sigR, st.gem, 4, stretch = 1.25f)
        FrameKind.AMETHYST -> gem(g.sigil, sigR, st.gem, 6, rotation = 90f, stretch = 1.3f)
        FrameKind.GOLD -> { soft(g.sigil, sigR * 3f, st.glow, 0.5f); gem(g.sigil, sigR * 1.1f, st.gem, 8, star = true) }
        FrameKind.COSMIC -> {
            soft(g.sigil, sigR * 3.4f, RarityStyles.IRIDESCENT[(if (animate) (t * 0.5f).toInt() else 1) % 5], 0.45f)
            gem(g.sigil, sigR * 1.15f, st.gem, 8, star = true)
        }
    }
    trim?.takeIf { it.size >= 2 }?.let { drawPath(g.outer, Brush.linearGradient(it, Offset.Zero, Offset(g.w, g.h)), style = Stroke(g.w * 0.009f)) }
}

/** A faceted gem: 0 = cabochon, 4 = diamond, 6 = hexagon, 8 = octagon. */
internal fun DrawScope.gem(c: Offset, r: Float, color: Color, facets: Int, rotation: Float = 0f, stretch: Float = 1f, star: Boolean = false) {
    soft(c, r * 2.4f, color, 0.4f)
    val dark = lerp(color, Color.Black, 0.55f)
    val fill = Brush.linearGradient(listOf(lerp(color, Color.White, 0.6f), color, dark), Offset(c.x - r, c.y - r), Offset(c.x + r, c.y + r))
    if (facets == 0) {
        drawCircle(fill, r, c)
        drawCircle(dark, r, c, style = Stroke(r * 0.14f))
    } else {
        val n = if (star) 16 else facets
        val pts = List(n) { i ->
            val a = (rotation / 180f * PI.toFloat()) + i * 2 * PI.toFloat() / n - PI.toFloat() / 2
            val rr = if (star && i % 2 == 1) r * 0.48f else r
            Offset(c.x + cos(a) * rr * (if (stretch != 1f) 1f else 1f), c.y + sin(a) * rr * stretch)
        }
        val path = Path().apply { pts.forEachIndexed { i, p -> if (i == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y) }; close() }
        drawPath(path, fill)
        for (p in pts) drawLine(Color.White.copy(alpha = 0.22f), c, p, strokeWidth = r * 0.06f)
        drawPath(path, dark, style = Stroke(r * 0.12f))
    }
    drawCircle(Color.White.copy(alpha = 0.85f), r * 0.2f, Offset(c.x - r * 0.3f, c.y - r * 0.35f))
}

// ───────────────────────────────── Crest, plaque, seal ─────────────────────────────────

internal fun DrawScope.drawCrest(g: CardGeometry, rarity: Rarity?, st: RarityStyle, mono: TextLayoutResult?, t: Float, animate: Boolean) {
    if (g.crestR <= 0f) return
    val c = g.crest
    val r = g.crestR
    soft(c, r * 1.9f, st.glow, 0.32f)
    drawCircle(Brush.radialGradient(listOf(lerp(st.enamel[0], st.glow, 0.18f), st.enamel[1]), c, r), r, c)
    val ring = if (st.kind == FrameKind.COSMIC) rotatingSweep(c, RarityStyles.IRIDESCENT, if (animate) t * 40f else 0f) else metal(st, g)
    drawCircle(ring, r, c, style = Stroke(r * 0.2f))
    drawCircle(st.metal[3].copy(alpha = 0.8f), r * 0.76f, c, style = Stroke(r * 0.035f))
    if (rarity != null && rarity >= Rarity.LEGENDARY) {
        for (k in 0 until 16) {
            val a = k * 2 * PI.toFloat() / 16
            drawCircle(st.metal[0].copy(alpha = 0.9f), r * 0.045f, Offset(c.x + cos(a) * r * 1.0f, c.y + sin(a) * r * 1.0f))
        }
    }
    mono?.let { drawText(it, brush = Brush.verticalGradient(listOf(st.metal[0], st.metal[1], st.metal[2])), topLeft = Offset(c.x - it.size.width / 2f, c.y - it.size.height / 2f)) }
}

/** Difficulty gems and the engraved progress line. */
internal fun DrawScope.drawPlaque(g: CardGeometry, st: RarityStyle, stars: Int?, progress: Float, showProgress: Boolean) {
    if (showProgress) {
        val y = g.progressY
        drawLine(Color.Black.copy(alpha = 0.55f), Offset(g.left, y), Offset(g.right, y), strokeWidth = g.w * 0.012f, cap = StrokeCap.Round)
        drawLine(st.metal[3].copy(alpha = 0.9f), Offset(g.left, y), Offset(g.right, y), strokeWidth = g.w * 0.006f, cap = StrokeCap.Round)
        val p = progress.coerceIn(0f, 1f)
        if (p > 0f) {
            val end = g.left + (g.right - g.left) * p
            drawLine(Brush.horizontalGradient(listOf(st.metal[2], st.metal[0]), g.left, end), Offset(g.left, y), Offset(end, y), strokeWidth = g.w * 0.007f, cap = StrokeCap.Round)
            soft(Offset(end, y), g.w * 0.02f, st.glow, 0.7f)
        }
        // Engraved ticks every 25 %
        for (k in 1..3) {
            val x = g.left + (g.right - g.left) * k / 4f
            drawLine(st.metal[1].copy(alpha = 0.5f), Offset(x, y - g.w * 0.008f), Offset(x, y + g.w * 0.008f), strokeWidth = g.w * 0.002f)
        }
    }
    if (stars != null) {
        val r = g.w * 0.016f
        val step = g.w * 0.046f
        val x0 = if (g.detail == CardSize.MINI) g.w / 2 - step * 2 else g.left + r
        for (i in 0 until 5) {
            val c = Offset(x0 + i * step, g.rowY)
            val pth = Path().apply { moveTo(c.x, c.y - r * 1.3f); lineTo(c.x + r, c.y); lineTo(c.x, c.y + r * 1.3f); lineTo(c.x - r, c.y); close() }
            if (i < stars) {
                drawPath(pth, Brush.linearGradient(listOf(lerp(st.gem, Color.White, 0.55f), st.gem, lerp(st.gem, Color.Black, 0.4f)), Offset(c.x - r, c.y - r), Offset(c.x + r, c.y + r)))
            } else {
                drawPath(pth, st.metal[2].copy(alpha = 0.7f), style = Stroke(g.w * 0.004f))
            }
        }
    }
}

/** The astral wax seal of an unearned card. */
internal fun DrawScope.drawSeal(g: CardGeometry, alpha: Float, crack: Float = 0f) {
    if (alpha <= 0f) return
    val c = g.art.center
    val r = g.w * (if (g.detail == CardSize.MINI) 0.2f else 0.15f)
    soft(c, r * 2.6f, Color(0xFF9B7BFF), 0.45f * alpha)
    val rnd = Random(7)
    val blob = Path().apply {
        val n = 18
        for (i in 0..n) {
            val a = i * 2 * PI.toFloat() / n
            val rr = r * (1f + (if (i % 2 == 0) 0.07f else -0.03f) + rnd.nextFloat() * 0.03f)
            val p = Offset(c.x + cos(a) * rr, c.y + sin(a) * rr)
            if (i == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y)
        }
        close()
    }
    drawPath(blob, Brush.radialGradient(listOf(Color(0xFF8C62D4), Color(0xFF4A2585), Color(0xFF26104A)), Offset(c.x - r * 0.3f, c.y - r * 0.3f), r * 1.4f), alpha = alpha)
    drawCircle(Brush.linearGradient(listOf(Color(0xFFFFF1C4), Color(0xFFE2AE48), Color(0xFF8E5F12)), Offset(c.x - r, c.y - r), Offset(c.x + r, c.y + r)), r * 0.72f, c, alpha = alpha, style = Stroke(r * 0.08f))
    val s = r * 0.48f
    val star = Path().apply {
        moveTo(c.x, c.y - s); quadraticTo(c.x, c.y, c.x + s, c.y); quadraticTo(c.x, c.y, c.x, c.y + s); quadraticTo(c.x, c.y, c.x - s, c.y); quadraticTo(c.x, c.y, c.x, c.y - s); close()
    }
    drawPath(star, Brush.verticalGradient(listOf(Color(0xFFFFF5D6), Color(0xFFE8B54C)), c.y - s, c.y + s), alpha = alpha)
    if (crack > 0f) {
        val cr = Random(3)
        repeat(6) {
            val a = cr.nextFloat() * 2 * PI.toFloat()
            val e = Offset(c.x + cos(a) * r * 1.1f * crack, c.y + sin(a) * r * 1.1f * crack)
            drawLine(Color(0xFFFFF4D0).copy(alpha = alpha), c, e, strokeWidth = g.w * 0.006f)
        }
    }
}

/** Holographic shine and prismatic refraction that follow the tilt (and drift with time). */
internal fun DrawScope.drawHolo(g: CardGeometry, rarity: Rarity?, tiltX: Float, tiltY: Float, t: Float, animate: Boolean) {
    if (rarity == null) return
    val shift = (tiltY - tiltX) / 28f + (if (animate) 0.5f * sin(t * 0.45f) else -0.2f)
    val cx = g.w * (0.5f + shift * 0.7f)
    val cy = g.h * (0.5f + shift * 0.7f)
    val d = g.w * 0.85f
    val strength = when (rarity) {
        Rarity.COMMON -> 0.10f
        Rarity.RARE -> 0.18f
        Rarity.EPIC -> 0.22f
        Rarity.LEGENDARY -> 0.26f
        Rarity.MYTHIC -> 0.3f
    }
    clipPath(g.outer) {
        drawRect(
            Brush.linearGradient(
                0f to Color.Transparent, 0.43f to Color.Transparent, 0.5f to Color.White.copy(alpha = strength), 0.57f to Color.Transparent, 1f to Color.Transparent,
                start = Offset(cx - d, cy - d), end = Offset(cx + d, cy + d),
            ),
            size = Size(g.w, g.h), blendMode = BlendMode.Screen,
        )
        if (rarity >= Rarity.EPIC) {
            val ox = cx + g.w * 0.18f
            val oy = cy + g.w * 0.18f
            val a = if (rarity == Rarity.MYTHIC) 0.2f else 0.13f
            drawRect(
                Brush.linearGradient(
                    0f to Color.Transparent, 0.36f to Color.Transparent,
                    0.40f to Color(0xFFFF4D6D).copy(alpha = a), 0.44f to Color(0xFFFFD166).copy(alpha = a), 0.48f to Color(0xFF6BFFB8).copy(alpha = a),
                    0.52f to Color(0xFF4DA8FF).copy(alpha = a), 0.56f to Color(0xFFB26BFF).copy(alpha = a), 0.6f to Color.Transparent, 1f to Color.Transparent,
                    start = Offset(ox - d, oy - d), end = Offset(ox + d, oy + d),
                ),
                size = Size(g.w, g.h), blendMode = BlendMode.Screen,
            )
        }
        if (rarity == Rarity.MYTHIC) {
            clipPath(g.artPath) {
                drawRect(rotatingSweep(g.art.center, RarityStyles.IRIDESCENT.map { it.copy(alpha = 0.14f) }, (tiltY + tiltX) * 4f + (if (animate) t * 18f else 0f)), g.art.topLeft, g.art.size, blendMode = BlendMode.Screen)
            }
        }
    }
}
