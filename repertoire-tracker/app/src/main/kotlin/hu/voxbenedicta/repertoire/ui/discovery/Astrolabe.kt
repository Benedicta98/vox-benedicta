package hu.voxbenedicta.repertoire.ui.discovery

import androidx.compose.foundation.layout.Spacer
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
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
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.sp
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.cosmos.heroFlare
import hu.voxbenedicta.repertoire.ui.theme.Cinzel
import hu.voxbenedicta.repertoire.ui.theme.Rt
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

private val FIFTHS_EN = listOf("C", "G", "D", "A", "E", "B", "F♯", "D♭", "A♭", "E♭", "B♭", "F")
private val FIFTHS_HU = listOf("C", "G", "D", "A", "E", "H", "F♯", "D♭", "A♭", "E♭", "B", "F")

/**
 * The emblem of Music Discovery: a gilded astrolabe whose zodiac is the circle of fifths.
 * Its limb, rete and alidade turn slowly with the cosmic clock (draw-only; still when the
 * visual budget has no motion).
 */
@Composable
fun Astrolabe(modifier: Modifier = Modifier, emphasis: Float = 1f) {
    val clock = LocalCosmicClock.current
    val fx = Rt.fx
    val c = Rt.colors
    val world = Rt.world
    val dark = c.isDark
    val metal = if (dark) world.metal else world.metalLight
    val gold = if (dark) world.dark.gold else c.goldDeep
    val jewels = listOf(world.dark.teal, world.dark.violet, world.dark.gold, Color(0xFFF4A3C8))
    val measurer = rememberTextMeasurer(cacheSize = 16)
    val hu = LocalConfiguration.current.locales[0]?.language == "hu"
    val names = if (hu) FIFTHS_HU else FIFTHS_EN
    Spacer(
        modifier.drawWithCache {
            val r = min(size.width, size.height) / 2f * 0.96f
            val center = Offset(size.width / 2, size.height / 2)
            val labelStyle = TextStyle(fontFamily = Cinzel, fontWeight = FontWeight.Bold, fontSize = (r * 0.085f / density / fontScale).sp, color = metal[1])
            val labels = names.map { measurer.measure(it, labelStyle) }
            val ring = Brush.sweepGradient(metal + metal.first(), center)
            val ticks = Path().apply {
                for (i in 0 until 72) {
                    val a = (i * 5f) * PI.toFloat() / 180f
                    val inner = if (i % 6 == 0) r * 0.9f else if (i % 2 == 0) r * 0.935f else r * 0.955f
                    moveTo(center.x + cos(a) * inner, center.y + sin(a) * inner)
                    lineTo(center.x + cos(a) * r * 0.985f, center.y + sin(a) * r * 0.985f)
                }
            }
            val plate = Brush.radialGradient(
                listOf(lerp(c.surfaceRaised, gold, 0.08f).copy(alpha = if (dark) 0.75f else 0.55f), c.backgroundDeep.copy(alpha = if (dark) 0.85f else 0.3f)),
                center, r * 0.75f,
            )
            val rete = retePath(center, r)
            val pointers = List(7) { k ->
                val a = (k * 51.4f + 17f) * PI.toFloat() / 180f
                val rr = r * (0.34f + (k % 3) * 0.1f)
                Offset(center.x + cos(a) * rr, center.y + sin(a) * rr) to jewels[k % jewels.size]
            }
            val rose = rosePath(center, r * 0.2f)
            onDrawBehind {
                val t = if (fx.motion) clock.time.value else 0f
                val glowA = (if (dark) 0.38f else 0.16f) * emphasis
                drawCircle(Brush.radialGradient(listOf(gold.copy(alpha = glowA), Color.Transparent), center, r * 1.35f), r * 1.35f, center)
                // Plate with engraved almucantars and the horizon.
                drawCircle(plate, r * 0.74f, center)
                for (k in 1..4) {
                    val rr = r * (0.18f + k * 0.12f)
                    drawCircle(gold.copy(alpha = 0.16f * emphasis), rr, Offset(center.x, center.y + r * 0.05f * k), style = Stroke(0.8f * density))
                }
                drawLine(gold.copy(alpha = 0.25f * emphasis), Offset(center.x - r * 0.72f, center.y + r * 0.1f), Offset(center.x + r * 0.72f, center.y + r * 0.1f), strokeWidth = 0.9f * density)
                // Limb: double ring, ticks and the circle of fifths.
                val limb = 12f + t * 1.6f
                drawCircle(ring, r, center, style = Stroke(2.2f * density), alpha = emphasis)
                drawCircle(ring, r * 0.76f, center, style = Stroke(1.4f * density), alpha = emphasis)
                rotate(limb, center) { drawPath(ticks, ring, alpha = 0.85f * emphasis, style = Stroke(1f * density, cap = StrokeCap.Round)) }
                labels.forEachIndexed { i, l ->
                    val a = (limb + i * 30f - 90f) * PI.toFloat() / 180f
                    val p = Offset(center.x + cos(a) * r * 0.83f, center.y + sin(a) * r * 0.83f)
                    drawText(l, topLeft = Offset(p.x - l.size.width / 2f, p.y - l.size.height / 2f), alpha = 0.9f * emphasis)
                }
                // Rete: the ecliptic with jewelled star pointers, turning the other way.
                rotate(-t * 2.4f - 25f, center) {
                    drawPath(rete, ring, alpha = 0.9f * emphasis, style = Stroke(1.3f * density))
                    pointers.forEach { (p, col) ->
                        val dir = Offset(p.x - center.x, p.y - center.y)
                        drawPointer(center, p, dir, r * 0.06f, metal[1].copy(alpha = 0.85f * emphasis))
                        drawCircle(col.copy(alpha = 0.35f * emphasis), r * 0.045f, p, blendMode = if (dark) BlendMode.Plus else BlendMode.SrcOver)
                        drawCircle(col.copy(alpha = emphasis), r * 0.018f, p)
                    }
                }
                // Alidade: the sighting rule.
                rotate(38f + t * 0.9f, center) {
                    drawLine(ring, Offset(center.x - r * 0.98f, center.y), Offset(center.x + r * 0.98f, center.y), strokeWidth = r * 0.03f, alpha = 0.75f * emphasis, cap = StrokeCap.Round)
                    for (s in listOf(-1f, 1f)) {
                        translate(center.x + s * r * 0.86f - r * 0.025f, center.y - r * 0.05f) {
                            drawRect(ring, Offset.Zero, Size(r * 0.05f, r * 0.1f), alpha = 0.8f * emphasis)
                        }
                    }
                }
                // Compass rose and the polar jewel.
                rotate(-t * 0.6f, center) { drawPath(rose, ring, alpha = emphasis) }
                drawPath(rose, Color.Black.copy(alpha = 0.25f), style = Stroke(0.8f * density))
                heroFlare(center, r * 0.05f, gold, (if (fx.motion) 0.85f + 0.15f * sin(t * 0.9f) else 0.9f) * emphasis)
            }
        },
    )
}

private fun retePath(c: Offset, r: Float): Path = Path().apply {
    // The ecliptic: an eccentric circle.
    addOval(androidx.compose.ui.geometry.Rect(Offset(c.x - r * 0.24f, c.y - r * 0.5f + r * 0.14f), r * 0.5f))
    // The rete's frame: an inner circle and four struts.
    addOval(androidx.compose.ui.geometry.Rect(c, r * 0.66f))
    for (k in 0 until 4) {
        val a = k * PI.toFloat() / 2 + PI.toFloat() / 4
        moveTo(c.x + cos(a) * r * 0.22f, c.y + sin(a) * r * 0.22f)
        quadraticTo(c.x + cos(a + 0.35f) * r * 0.45f, c.y + sin(a + 0.35f) * r * 0.45f, c.x + cos(a) * r * 0.66f, c.y + sin(a) * r * 0.66f)
    }
}

/** A flame-shaped star pointer ending at [tip]. */
private fun DrawScope.drawPointer(c: Offset, tip: Offset, dir: Offset, w: Float, color: Color) {
    val len = kotlin.math.sqrt(dir.x * dir.x + dir.y * dir.y).coerceAtLeast(1f)
    val ux = dir.x / len
    val uy = dir.y / len
    val base = Offset(tip.x - ux * w * 2.6f, tip.y - uy * w * 2.6f)
    val p = Path().apply {
        moveTo(tip.x, tip.y)
        quadraticTo(base.x - uy * w, base.y + ux * w, base.x - ux * w * 0.6f, base.y - uy * w * 0.6f)
        quadraticTo(base.x + uy * w, base.y - ux * w, tip.x, tip.y)
        close()
    }
    drawPath(p, color)
}

/** An eight-pointed compass rose. */
private fun rosePath(c: Offset, r: Float): Path = Path().apply {
    for (k in 0 until 8) {
        val a = k * PI.toFloat() / 4 - PI.toFloat() / 2
        val len = if (k % 2 == 0) r else r * 0.55f
        val side = r * 0.16f
        val tip = Offset(c.x + cos(a) * len, c.y + sin(a) * len)
        val l = Offset(c.x + cos(a - PI.toFloat() / 2) * side, c.y + sin(a - PI.toFloat() / 2) * side)
        val rr = Offset(c.x + cos(a + PI.toFloat() / 2) * side, c.y + sin(a + PI.toFloat() / 2) * side)
        moveTo(l.x, l.y); lineTo(tip.x, tip.y); lineTo(rr.x, rr.y); lineTo(c.x, c.y); close()
    }
}

/** A tiny turning astrolabe for loading states. */
@Composable
fun AstrolabeGlyph(modifier: Modifier = Modifier) {
    val clock = LocalCosmicClock.current
    val fx = Rt.fx
    val c = Rt.colors
    val gold = c.gold
    Spacer(
        modifier.drawWithCache {
            val r = min(size.width, size.height) / 2f * 0.9f
            val center = Offset(size.width / 2, size.height / 2)
            onDrawBehind {
                val t = if (fx.motion) clock.time.value else 0f
                drawCircle(gold.copy(alpha = 0.8f), r, center, style = Stroke(1.4f * density))
                drawCircle(gold.copy(alpha = 0.45f), r * 0.6f, center, style = Stroke(1f * density))
                rotate(t * 90f, center) {
                    drawLine(gold, Offset(center.x - r * 0.9f, center.y), Offset(center.x + r * 0.9f, center.y), strokeWidth = 1.6f * density, cap = StrokeCap.Round)
                }
                rotate(-t * 40f, center) { drawCircle(c.teal, r * 0.16f, Offset(center.x, center.y - r * 0.6f)) }
                drawCircle(gold, r * 0.14f, center)
            }
        },
    )
}
