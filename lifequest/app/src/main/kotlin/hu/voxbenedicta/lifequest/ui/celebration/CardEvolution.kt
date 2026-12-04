package hu.voxbenedicta.lifequest.ui.celebration

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.model.Rarity
import hu.voxbenedicta.lifequest.ui.components.FitText
import hu.voxbenedicta.lifequest.ui.components.HexBadge
import hu.voxbenedicta.lifequest.ui.theme.Cinzel
import hu.voxbenedicta.lifequest.ui.theme.IconCatalog
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.labelRes
import hu.voxbenedicta.lifequest.ui.theme.pips
import hu.voxbenedicta.lifequest.ui.theme.rarityColor
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random

/** The beats of a card's rise, as fractions of its ceremony. */
internal object CardRise {
    /** Light gathers into the old card and it trembles. */
    const val CHARGE_END = 0.34f

    /** The flash: the old frame breaks. */
    const val FLASH = 0.38f

    /** The new frame flows round the card from the top. */
    const val REVEAL_END = 0.72f

    /** The pips of the new rarity light one after another. */
    const val PIPS_START = 0.7f
}

/**
 * A quest card rising to a rarer kind: light gathers into the old card, the old frame breaks
 * into shards in a flash, the new metal flows round the card and its colour floods the
 * badge, then the new rarity's pips light one by one. [form] runs 0..1 (already 1 for simple
 * staging and without motion: the new card shown at once).
 */
@Composable
internal fun QuestCardRise(e: Celebration.CardEvolved, form: Float, effects: Boolean, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val fromCol = e.from?.let { c.rarityColor(it) } ?: c.outlineStrong
    val toCol = c.rarityColor(e.to)
    val reveal = span(form, CardRise.FLASH, CardRise.REVEAL_END)
    val col = lerp(fromCol, toCol, reveal)
    val shards = remember(e.id) {
        val rnd = Random(e.id)
        List(18) { floatArrayOf(rnd.nextFloat(), rnd.nextFloat() * 360f, 0.6f + rnd.nextFloat() * 0.8f) }
    }
    val motes = remember(e.id) {
        val rnd = Random(e.id * 31)
        List(26) { floatArrayOf(rnd.nextFloat() * 2 * PI.toFloat(), 0.8f + rnd.nextFloat() * 0.7f, rnd.nextFloat()) }
    }
    Box(
        modifier
            .size(width = 220.dp, height = 300.dp)
            .testTag("card_evolution")
            .graphicsLayer {
                if (!effects) return@graphicsLayer
                val charge = (form / CardRise.CHARGE_END).coerceIn(0f, 1f)
                val pop = if (form in CardRise.FLASH..CardRise.REVEAL_END) sin(((form - CardRise.FLASH) / (CardRise.REVEAL_END - CardRise.FLASH)) * PI.toFloat()) * 0.05f else 0f
                val s = 1f + (if (form < CardRise.FLASH) charge * 0.03f else 0f) + pop
                scaleX = s; scaleY = s
                rotationZ = if (form < CardRise.CHARGE_END) sin(form * 220f) * charge * charge * 1.6f else 0f
            },
        contentAlignment = Alignment.Center,
    ) {
        Canvas(Modifier.fillMaxSize()) {
            val corner = 22.dp.toPx()
            val cr = CornerRadius(corner)
            val mode = if (c.isDark) BlendMode.Plus else BlendMode.SrcOver
            val outline = Path().apply { addRoundRect(androidx.compose.ui.geometry.RoundRect(0f, 0f, size.width, size.height, cr)) }
            val charge = (form / CardRise.CHARGE_END).coerceIn(0f, 1f)
            // The card's body, tinted by the rarity it is becoming.
            drawRoundRect(Brush.verticalGradient(listOf(lerp(c.surfaceHighest, col, 0.16f), c.surface)), cornerRadius = cr)
            clipPath(outline) {
                drawCircle(Brush.radialGradient(listOf(col.copy(alpha = 0.35f), Color.Transparent), Offset(size.width / 2, size.height * 0.34f), size.width * 0.7f), size.width * 0.7f, Offset(size.width / 2, size.height * 0.34f))
            }
            if (effects && form < CardRise.FLASH + 0.05f) {
                // Charge: a halo builds round the card and light spirals into it.
                val a = charge * (1f - ((form - CardRise.CHARGE_END) / 0.1f).coerceIn(0f, 1f))
                for (k in 1..4) drawRoundRect(toCol.copy(alpha = 0.12f * a), topLeft = Offset(-k * 3f, -k * 3f), size = Size(size.width + k * 6f, size.height + k * 6f), cornerRadius = CornerRadius(corner + k * 3f), style = Stroke(size.width * 0.02f * k), blendMode = mode)
                for (m in motes) {
                    val r = size.width * m[1] * (1f - charge)
                    val ang = m[0] + charge * 3f
                    drawCircle(toCol.copy(alpha = 0.8f * charge), size.width * 0.01f * (1 + m[2]), Offset(center.x + cos(ang) * r, center.y + sin(ang) * r * 1.2f), blendMode = mode)
                }
            }
            // The old frame until the flash; afterwards the new one flowing round from the top.
            val stroke = 3.dp.toPx()
            if (!effects || form >= CardRise.REVEAL_END) {
                drawRoundRect(Brush.linearGradient(listOf(lerp(toCol, Color.White, 0.45f), toCol, lerp(toCol, Color.Black, 0.25f))), cornerRadius = cr, style = Stroke(stroke))
            } else {
                if (form < CardRise.FLASH) drawRoundRect(fromCol, cornerRadius = cr, style = Stroke(stroke))
                if (reveal > 0f) {
                    clipPath(Path().apply {
                        // A wedge opening clockwise from the top.
                        moveTo(center.x, center.y)
                        val steps = 48
                        for (k in 0..steps) {
                            val ang = -PI.toFloat() / 2 + 2 * PI.toFloat() * reveal * k / steps
                            lineTo(center.x + cos(ang) * size.maxDimension, center.y + sin(ang) * size.maxDimension)
                        }
                        close()
                    }) {
                        drawRoundRect(Brush.linearGradient(listOf(lerp(toCol, Color.White, 0.45f), toCol, lerp(toCol, Color.Black, 0.25f))), cornerRadius = cr, style = Stroke(stroke))
                    }
                    // The bright melting front.
                    val ang = -PI.toFloat() / 2 + 2 * PI.toFloat() * reveal
                    val d = sqrt(size.width * size.width + size.height * size.height) / 2
                    val tip = Offset(
                        (center.x + cos(ang) * d).coerceIn(0f, size.width),
                        (center.y + sin(ang) * d).coerceIn(0f, size.height),
                    )
                    drawCircle(Color.White.copy(alpha = 0.85f), 4.dp.toPx(), tip, blendMode = mode)
                    drawCircle(toCol.copy(alpha = 0.4f), 12.dp.toPx(), tip, blendMode = mode)
                }
            }
            if (effects && form in CardRise.FLASH..0.9f) {
                // The old frame breaks into shards flying outward.
                val k = ((form - CardRise.FLASH) / (0.9f - CardRise.FLASH)).coerceIn(0f, 1f)
                for (sh in shards) {
                    val u = sh[0]
                    val per = 2 * (size.width + size.height)
                    var dd = u * per
                    val pos = when {
                        dd < size.width -> Offset(dd, 0f)
                        dd < size.width + size.height -> { dd -= size.width; Offset(size.width, dd) }
                        dd < 2 * size.width + size.height -> { dd -= size.width + size.height; Offset(size.width - dd, size.height) }
                        else -> { dd -= 2 * size.width + size.height; Offset(0f, size.height - dd) }
                    }
                    val dir = Offset(pos.x - center.x, pos.y - center.y)
                    val len = sqrt(dir.x * dir.x + dir.y * dir.y).coerceAtLeast(1f)
                    val q = Offset(pos.x + dir.x / len * size.width * 0.5f * k * sh[2], pos.y + dir.y / len * size.width * 0.5f * k * sh[2])
                    rotate(sh[1] + k * 260f, q) {
                        val s = 7.dp.toPx()
                        val tri = Path().apply { moveTo(q.x, q.y - s); lineTo(q.x + s * 0.8f, q.y + s * 0.5f); lineTo(q.x - s * 0.7f, q.y + s * 0.6f); close() }
                        drawPath(tri, fromCol, alpha = 1f - k)
                    }
                }
                // The flash.
                val flash = 1f - ((form - CardRise.FLASH) / 0.12f).coerceIn(0f, 1f)
                if (flash > 0f) {
                    drawRoundRect(Color.White.copy(alpha = 0.7f * flash), cornerRadius = cr, blendMode = mode)
                    drawCircle(Brush.radialGradient(listOf(Color.White.copy(alpha = 0.6f * flash), toCol.copy(alpha = 0.3f * flash), Color.Transparent), center, size.maxDimension), size.maxDimension, center, blendMode = mode)
                }
            }
        }
        Column(
            Modifier.padding(18.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            HexBadge(IconCatalog.of(e.iconKey), col, size = 92.dp)
            Spacer(Modifier.height(14.dp))
            FitText(e.title, MaterialTheme.typography.titleMedium.copy(fontFamily = Cinzel), c.textPrimary, maxLines = 2, minScale = 0.75f, textAlign = TextAlign.Center)
            Spacer(Modifier.height(6.dp))
            Text(stringResource(R.string.collection_times, e.count), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
            Spacer(Modifier.height(10.dp))
            Pips(e.to, toCol, if (effects) span(form, CardRise.PIPS_START, 0.95f) else 1f)
            Spacer(Modifier.height(4.dp))
            Text(
                stringResource(e.to.labelRes).uppercase(), style = MaterialTheme.typography.labelMedium, color = toCol,
                modifier = Modifier.graphicsLayer { alpha = if (effects) span(form, CardRise.PIPS_START, 0.9f) else 1f },
            )
        }
    }
}

/** The rarity's pips lighting one after another as [lit] runs 0..1. */
@Composable
private fun Pips(r: Rarity, color: Color, lit: Float) {
    Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
        val n = r.pips
        repeat(n) { k ->
            val on = ((lit * n) - k).coerceIn(0f, 1f)
            Box(
                Modifier.size(8.dp).graphicsLayer { scaleX = 0.6f + 0.4f * on; scaleY = 0.6f + 0.4f * on; alpha = 0.25f + 0.75f * on }
                    .clip(CircleShape).background(color),
            )
        }
    }
}
