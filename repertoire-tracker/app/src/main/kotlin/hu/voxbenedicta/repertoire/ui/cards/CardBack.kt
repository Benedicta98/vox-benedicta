package hu.voxbenedicta.repertoire.ui.cards

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import hu.voxbenedicta.repertoire.domain.engage.Rarity
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.theme.Cinzel
import hu.voxbenedicta.repertoire.ui.theme.Manrope
import hu.voxbenedicta.repertoire.ui.theme.Rt
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/**
 * The back of a card: the same frame, an engraved astral emblem and the documented facts
 * of the piece ([rows] = label → value).
 */
@Composable
fun CardBack(
    spec: CardSpec,
    rarity: Rarity?,
    rows: List<Pair<String, String>>,
    modifier: Modifier = Modifier,
    width: Dp = CardSize.HERO.width,
    footer: String? = null,
    onClick: (() -> Unit)? = null,
) {
    val st = RarityStyles.of(rarity)
    val fx = Rt.fx
    val clock = LocalCosmicClock.current
    val animate = fx.shimmer && fx.motion
    val k = width.value / 300f
    Box(
        modifier.size(width, width * CardLayout.ASPECT)
            .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier)
            .drawWithCache {
                val g = CardGeometry(size.width, CardSize.HERO)
                onDrawBehind {
                    val t = clock.time.value
                    drawCardBody(g, st)
                    drawBackEmblem(g, st)
                    drawCardFrame(g, rarity, st, t, animate, null)
                }
            },
    ) {
        Column(
            Modifier.fillMaxSize().padding(horizontal = width * 0.13f, vertical = width * 0.13f),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            FitText(spec.composer.uppercase(), TextStyle(fontFamily = Manrope, fontWeight = FontWeight.ExtraBold, fontSize = (10f * k).sp, letterSpacing = (1.4f * k).sp), st.label, maxLines = 1, textAlign = TextAlign.Center)
            FitText(spec.title, TextStyle(fontFamily = Cinzel, fontWeight = FontWeight.Bold, fontSize = (18f * k).sp, lineHeight = (21f * k).sp), CardInk.title, maxLines = 2, minScale = 0.6f, textAlign = TextAlign.Center)
            Spacer(Modifier.height(10.dp * k))
            rows.forEach { (label, value) ->
                Row(Modifier.fillMaxWidth().padding(vertical = 4.dp * k), verticalAlignment = Alignment.CenterVertically) {
                    Text(label, style = TextStyle(fontFamily = Manrope, fontWeight = FontWeight.SemiBold, fontSize = (11.5f * k).sp), color = CardInk.body, modifier = Modifier.weight(1f), maxLines = 1)
                    Text(value, style = TextStyle(fontFamily = Cinzel, fontWeight = FontWeight.Bold, fontSize = (13f * k).sp), color = CardInk.title, maxLines = 1)
                }
                Box(Modifier.fillMaxWidth().height(1.dp).drawWithCache { onDrawBehind { drawRect(Brush.horizontalGradient(listOf(Color.Transparent, st.metal[2].copy(alpha = 0.6f), Color.Transparent))) } })
            }
            if (footer != null) {
                Spacer(Modifier.height(10.dp * k))
                Text(footer, style = TextStyle(fontFamily = Manrope, fontWeight = FontWeight.Medium, fontSize = (11f * k).sp, lineHeight = (15f * k).sp), color = st.label, textAlign = TextAlign.Center)
            }
        }
    }
}

private fun DrawScope.drawBackEmblem(g: CardGeometry, st: RarityStyle) {
    val c = g.center
    val col = st.metal[1]
    for (i in 1..5) drawCircle(col.copy(alpha = 0.06f + i * 0.008f), g.w * 0.07f * i, c, style = Stroke(g.w * 0.003f))
    val r = g.w * 0.34f
    val star = Path().apply {
        for (i in 0 until 16) {
            val a = i * PI.toFloat() / 8 - PI.toFloat() / 2
            val rr = if (i % 2 == 0) r else r * 0.22f
            val p = Offset(c.x + cos(a) * rr, c.y + sin(a) * rr)
            if (i == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y)
        }
        close()
    }
    drawPath(star, col.copy(alpha = 0.07f))
    drawPath(star, col.copy(alpha = 0.14f), style = Stroke(g.w * 0.003f))
}
