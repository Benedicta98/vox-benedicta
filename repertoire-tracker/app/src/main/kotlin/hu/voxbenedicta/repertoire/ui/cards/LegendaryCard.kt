package hu.voxbenedicta.repertoire.ui.cards

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.State
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ClipOp
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.res.ResourcesCompat
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.domain.engage.Rarity
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.labelRes
import hu.voxbenedicta.repertoire.ui.theme.Cinzel
import hu.voxbenedicta.repertoire.ui.theme.Manrope
import hu.voxbenedicta.repertoire.ui.theme.Rt
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.sin
import kotlin.random.Random

/*
 * CONTRACT (stable API used by other screens — keep these signatures):
 *   CardSpec, Piece.cardSpec(), CardSize, LegendaryCard(...), CardRarityTransition(...)
 */

/** Everything a piece's art card needs; [seed] makes each card's illustration unique. */
data class CardSpec(
    val pieceId: Long,
    /** The work's title (without the movement — see [subtitle]). */
    val title: String,
    val composer: String,
    val era: Era?,
    /** Difficulty 1–5 (null = unknown). */
    val stars: Int?,
    /** Learned share 0–1. */
    val progress: Float,
    val totalBars: Int,
    val seed: Int,
    /** Movement / catalogue number, shown under the title. */
    val subtitle: String = "",
)

fun Piece.cardSpec(): CardSpec = CardSpec(
    pieceId = id,
    title = title,
    composer = composer,
    era = era ?: Era.suggestFor(composer),
    stars = difficulty,
    progress = stats.learnedFraction,
    totalBars = totalBars,
    seed = cardSeed(composer, title),
    subtitle = movement,
)

/** Stable per-work seed (composer + title, case-insensitive). */
fun cardSeed(composer: String, title: String): Int = composer.trim().lowercase().hashCode() * 31 + title.trim().lowercase().hashCode()

/** Card sizes (width; height = width × 1.4). */
enum class CardSize(val width: Dp) { MINI(64.dp), SMALL(150.dp), LARGE(240.dp), HERO(300.dp) }

/** Live tilt of an interactive card, in degrees. */
@Stable
class CardTilt {
    val x = Animatable(0f)
    val y = Animatable(0f)
}

/**
 * A piece's collectible art card. [rarity] null = not yet earned (a sealed, dim card).
 * [interactive] enables 3D tilt under the finger, depth parallax and the idle sway.
 * [width] overrides the size's width; [fillWidth] makes the card as wide as its slot.
 * [trim] is the musician's chosen collectible frame, drawn as a hairline around the card.
 */
@Composable
fun LegendaryCard(
    spec: CardSpec,
    rarity: Rarity?,
    modifier: Modifier = Modifier,
    size: CardSize = CardSize.SMALL,
    interactive: Boolean = false,
    onClick: (() -> Unit)? = null,
    width: Dp? = null,
    fillWidth: Boolean = false,
    trim: List<Color>? = null,
) {
    CardShell(modifier, size, width, fillWidth, interactive, onClick) { tilt, sway ->
        CardFace(spec, rarity, size, tilt, sway, layered = interactive && Rt.fx.tilt, trim = trim)
    }
}

/** Sizing, 3D tilt (drag + idle sway) and click handling shared by every card face. */
@Composable
internal fun CardShell(
    modifier: Modifier,
    size: CardSize,
    width: Dp?,
    fillWidth: Boolean,
    interactive: Boolean,
    onClick: (() -> Unit)?,
    content: @Composable (tilt: CardTilt, sway: Boolean) -> Unit,
) {
    val fx = Rt.fx
    val tilt = remember { CardTilt() }
    val scope = rememberCoroutineScope()
    val clock = LocalCosmicClock.current
    val canTilt = interactive && fx.tilt
    val sway = canTilt && fx.motion
    val sizing = if (fillWidth) Modifier.fillMaxWidth().aspectRatio(1f / CardLayout.ASPECT) else (width ?: size.width).let { Modifier.size(it, it * CardLayout.ASPECT) }
    var m = modifier.then(sizing)
    if (interactive) {
        m = m.graphicsLayer {
            val t = if (sway) clock.time.value else 0f
            rotationX = tilt.x.value + (if (sway) swayX(t) else 0f)
            rotationY = tilt.y.value + (if (sway) swayY(t) else 0f)
            cameraDistance = 14f * density
        }
    }
    // Optional: the card follows the phone's tilt (its rotation, holographic light and depth).
    val gyro = rememberGyroTilt(canTilt && fx.gyro)
    val dragging = remember { booleanArrayOf(false) }
    if (gyro != null) {
        LaunchedEffect(gyro) {
            snapshotFlow { gyro.value }.collect { g ->
                if (!dragging[0]) {
                    tilt.x.snapTo(g.x)
                    tilt.y.snapTo(g.y)
                }
            }
        }
    }
    if (canTilt) {
        m = m.pointerInput(Unit) {
            val back = spring<Float>(dampingRatio = 0.42f, stiffness = Spring.StiffnessLow)
            detectDragGestures(
                onDragStart = { dragging[0] = true },
                onDragEnd = { dragging[0] = false; scope.launch { tilt.x.animateTo(0f, back) }; scope.launch { tilt.y.animateTo(0f, back) } },
                onDragCancel = { dragging[0] = false; scope.launch { tilt.x.animateTo(0f, back) }; scope.launch { tilt.y.animateTo(0f, back) } },
            ) { change, drag ->
                change.consume()
                scope.launch {
                    tilt.x.snapTo((tilt.x.value - drag.y * 0.16f).coerceIn(-22f, 22f))
                    tilt.y.snapTo((tilt.y.value + drag.x * 0.16f).coerceIn(-22f, 22f))
                }
            }
        }
    }
    if (onClick != null) m = m.clickable(role = Role.Button, onClick = onClick)
    Box(m) { content(tilt, sway) }
}

internal fun swayX(t: Float) = sin(t * 0.55f) * 2.2f
internal fun swayY(t: Float) = cos(t * 0.42f) * 3.4f

/** Morph state of a rarity ceremony: the old frame, and the timeline 0–1. */
internal class CardMorph(val from: Rarity?, val progress: State<Float>)

/** Ceremony phases on the 0–1 timeline. */
internal object Ceremony {
    const val CHARGE_END = 0.36f
    const val FLASH = 0.42f
    const val REVEAL_END = 0.78f
    fun reveal(p: Float): Float = ((p - CHARGE_END) / (REVEAL_END - CHARGE_END)).coerceIn(0f, 1f).let { 1f - (1f - it) * (1f - it) }
}

/** The face of a card: painted art, rarity frame, crest, plaque and texts. */
@Composable
internal fun CardFace(
    spec: CardSpec,
    rarity: Rarity?,
    kind: CardSize,
    tilt: CardTilt,
    sway: Boolean,
    layered: Boolean,
    trim: List<Color>? = null,
    morph: CardMorph? = null,
) {
    val context = LocalContext.current
    remember { if (CardTypeface.serif == null) CardTypeface.serif = runCatching { ResourcesCompat.getFont(context, R.font.cinzel) }.getOrNull() }
    val fx = Rt.fx
    val clock = LocalCosmicClock.current
    val animate = fx.shimmer && fx.motion
    val st = RarityStyles.of(rarity)
    val recipe = remember(spec.seed, spec.era, spec.composer) { ArtRecipe.of(spec) }
    val measurer = rememberTextMeasurer(cacheSize = 4)
    val mono = remember(spec.composer) { monogramOf(spec.composer) }
    val shown by rememberUpdatedState(rarity)
    BoxWithConstraints(Modifier.fillMaxSize()) {
        val density = LocalDensity.current
        // An unbounded measurement (e.g. inside a horizontally scrolling row) falls back to the card's own size.
        val wPx = if (constraints.hasBoundedWidth) constraints.maxWidth.toFloat() else with(density) { kind.width.toPx() }
        val wDp = if (constraints.hasBoundedWidth) maxWidth else kind.width
        val (aw, ah) = CardArtRenderer.canvasSize(
            wPx * (1 - 2 * CardLayout.artTop()),
            wPx * (CardLayout.artBottom(kind) - CardLayout.artTop()),
        )
        val art = rememberCardArt(recipe, aw, ah, layered)
        val placeholder = remember(recipe.style) { artPlaceholder(recipe.style) }
        Box(
            Modifier.fillMaxSize().drawWithCache {
                val g = CardGeometry(size.width, kind)
                val monoLayout = if (g.crestR > 0f) {
                    val px = g.crestR * (if (mono.length >= 3) 0.62f else 0.8f)
                    measurer.measure(mono, TextStyle(fontFamily = Cinzel, fontWeight = FontWeight.Bold, fontSize = (px / density.density / density.fontScale).sp))
                } else null
                val fromSt = morph?.let { RarityStyles.of(it.from) }
                onDrawBehind {
                    val t = clock.time.value
                    val tx = tilt.x.value + (if (sway) swayX(t) else 0f)
                    val ty = tilt.y.value + (if (sway) swayY(t) else 0f)
                    val p = morph?.progress?.value ?: 1f
                    val reveal = if (morph == null) 1f else Ceremony.reveal(p)
                    val sealedNow = shown == null || (morph != null && morph.from == null && reveal < 1f)
                    drawCardBody(g, st)
                    drawArtWindow(g, st, art, placeholder, tx, ty, sealed = shown == null || (morph != null && morph.from == null && reveal < 0.5f))
                    if (morph == null || fromSt == null) {
                        drawCardFrame(g, shown, st, t, animate, trim)
                        drawCrest(g, shown, st, monoLayout, t, animate)
                        drawPlaque(g, st, spec.stars, spec.progress, true)
                    } else {
                        val radius = reveal * g.diag * 0.62f
                        val circle = Path().apply { addOval(androidx.compose.ui.geometry.Rect(g.center, radius)) }
                        clipPath(circle, ClipOp.Difference) {
                            drawCardFrame(g, morph.from, fromSt, t, false, trim)
                            drawCrest(g, morph.from, fromSt, monoLayout, t, false)
                            drawPlaque(g, fromSt, spec.stars, spec.progress, true)
                        }
                        clipPath(circle) {
                            drawCardFrame(g, shown, st, t, animate, trim)
                            drawCrest(g, shown, st, monoLayout, t, animate)
                            drawPlaque(g, st, spec.stars, spec.progress, true)
                        }
                    }
                    if (sealedNow) {
                        val sealAlpha = if (morph == null) 1f else (1f - reveal * 2f).coerceIn(0f, 1f)
                        drawSeal(g, sealAlpha, crack = if (morph != null) (p / Ceremony.CHARGE_END).coerceIn(0f, 1f) else 0f)
                    }
                    if (!sealedNow || morph != null) drawHolo(g, shown, tx, ty, t, animate)
                }
            },
        )
        if (kind != CardSize.MINI) {
            CardTexts(spec, rarity, kind, wDp, morph)
        }
    }
}

/** The texts on the plaque (real text, so they are accessible and searchable). */
@Composable
private fun CardTexts(spec: CardSpec, rarity: Rarity?, kind: CardSize, wDp: Dp, morph: CardMorph?) {
    // Text follows the card's size; the system font scale is honoured but damped, so the
    // plaque never overflows the engraved progress line.
    val fs = LocalDensity.current.fontScale.coerceAtLeast(1f)
    val k = (wDp.value / 240f).coerceAtLeast(0.6f) / kotlin.math.sqrt(fs)
    val full = kind == CardSize.LARGE || kind == CardSize.HERO
    val labelRarity by remember(morph, rarity) {
        derivedStateOf { if (morph != null && (morph.progress.value < Ceremony.REVEAL_END)) morph.from else rarity }
    }
    val st = RarityStyles.of(labelRarity)
    val top = wDp * CardLayout.plaqueTop(kind)
    val side = wDp * CardLayout.SIDE
    val rowY = wDp * CardLayout.ROW_Y
    val areaH = wDp * (CardLayout.PROGRESS_Y - CardLayout.plaqueTop(kind) - 0.018f)
    Column(
        Modifier.fillMaxWidth().padding(start = side * 0.85f, end = side * 0.85f, top = top).height(areaH).clipToBounds(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        FitText(
            spec.composer.uppercase(),
            TextStyle(fontFamily = Manrope, fontWeight = FontWeight.ExtraBold, fontSize = (9.5f * k).sp, lineHeight = (11.5f * k).sp, letterSpacing = (1.2f * k).sp),
            st.label, maxLines = 1, minScale = 0.7f, textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(2.dp * k))
        FitText(
            spec.title,
            TextStyle(fontFamily = Cinzel, fontWeight = FontWeight.Bold, fontSize = (16.5f * k).sp, lineHeight = (18.5f * k).sp),
            CardInk.title, maxLines = if (wDp < 150.dp) 1 else 2, minScale = 0.6f, textAlign = TextAlign.Center,
        )
        if (full && spec.subtitle.isNotBlank()) {
            FitText(
                spec.subtitle,
                TextStyle(fontFamily = Manrope, fontWeight = FontWeight.SemiBold, fontSize = (11f * k).sp, lineHeight = (13f * k).sp),
                CardInk.body, maxLines = 1, minScale = 0.7f, textAlign = TextAlign.Center,
            )
        }
    }
    val rowStyle = TextStyle(fontFamily = Manrope, fontWeight = FontWeight.ExtraBold, fontSize = (8.5f * k).sp, letterSpacing = (1f * k).sp)
    val rowH = wDp * 0.06f
    Box(Modifier.fillMaxWidth().offset(y = rowY - rowH / 2).height(rowH).padding(start = side, end = side)) {
        val label = labelRarity?.let { stringResource(it.labelRes) } ?: stringResource(R.string.card_sealed)
        val starsWidth = if (spec.stars != null) wDp * 0.25f else 0.dp
        Row(Modifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically) {
            Spacer(Modifier.width(starsWidth))
            FitText(label.uppercase(), rowStyle, st.label, Modifier.weight(1f), maxLines = 1, minScale = 0.6f, textAlign = if (full) TextAlign.Center else TextAlign.End)
            if (full) {
                FitText(stringResource(R.string.card_bars, spec.totalBars), rowStyle.copy(letterSpacing = 0.sp), CardInk.faint, Modifier.width(wDp * 0.25f), maxLines = 1, minScale = 0.6f, textAlign = TextAlign.End)
            }
        }
    }
}

/**
 * The card transforming from [from] to [to] rarity (reward ceremony): charge-up glow,
 * the old frame shatters, the new metal flows in from the centre, a flash and a burst of
 * light, then the new sigil. Calls [onFinished] when the sequence ends (after a short
 * crossfade when motion is reduced, immediately when animations are off).
 */
@Composable
fun CardRarityTransition(
    spec: CardSpec,
    from: Rarity?,
    to: Rarity?,
    modifier: Modifier = Modifier,
    size: CardSize = CardSize.LARGE,
    play: Boolean = true,
    onFinished: () -> Unit = {},
) {
    val fx = Rt.fx
    val prefs = Rt.prefs
    val progress = remember(from, to) { Animatable(if (from == to || to == null) 1f else 0f) }
    val done by rememberUpdatedState(onFinished)
    val full = fx.motion && prefs.animations
    LaunchedEffect(play, from, to) {
        if (!play) return@LaunchedEffect
        if (progress.value < 1f) {
            when {
                full -> progress.animateTo(1f, tween(2600, easing = LinearEasing))
                prefs.animations -> progress.animateTo(1f, tween(600, easing = FastOutSlowInEasing))
                else -> progress.snapTo(1f)
            }
        }
        done()
    }
    val morph = remember(from, to) { CardMorph(from, progress.asState()) }
    val effects = full && from != to && to != null
    val fromSt = RarityStyles.of(from)
    val toSt = RarityStyles.of(to)
    val kind = size
    CardShell(
        modifier.then(
            if (effects) Modifier.graphicsLayer {
                val p = progress.value
                val charge = (p / Ceremony.CHARGE_END).coerceIn(0f, 1f)
                val pop = if (p in Ceremony.FLASH..Ceremony.REVEAL_END) sin(((p - Ceremony.FLASH) / (Ceremony.REVEAL_END - Ceremony.FLASH)) * PI.toFloat()) * 0.05f else 0f
                val shake = if (p < Ceremony.CHARGE_END) sin(p * 220f) * charge * charge * 1.6f else 0f
                scaleX = 1f + charge * 0.03f * (if (p < Ceremony.FLASH) 1f else 0f) + pop
                scaleY = scaleX
                rotationZ = shake
            } else Modifier,
        ).drawWithCache {
            val g = CardGeometry(this.size.width, kind)
            val rnd = Random(11)
            val motes = List(26) { floatArrayOf(rnd.nextFloat() * 2 * PI.toFloat(), 0.8f + rnd.nextFloat() * 0.7f, rnd.nextFloat()) }
            val shards = g.ring.filterIndexed { i, _ -> i % 4 == 0 }.map { (pos, _) -> pos to floatArrayOf(rnd.nextFloat() * 360f, 0.6f + rnd.nextFloat() * 0.8f) }
            onDrawWithContent {
                val p = progress.value
                if (!effects || p >= 1f) { drawContent(); return@onDrawWithContent }
                val charge = (p / Ceremony.CHARGE_END).coerceIn(0f, 1f)
                // Charge-up: a halo builds and light gathers into the card.
                if (p < Ceremony.FLASH + 0.05f) {
                    val a = charge * (1f - ((p - Ceremony.CHARGE_END) / 0.1f).coerceIn(0f, 1f))
                    for (k in 1..4) drawPath(g.outer, toSt.glow.copy(alpha = 0.12f * a), style = Stroke(g.w * 0.025f * k))
                    for (m in motes) {
                        val r = g.w * m[1] * (1f - charge)
                        val ang = m[0] + charge * 3f
                        val pos = Offset(g.center.x + cos(ang) * r, g.center.y + sin(ang) * r * 1.2f)
                        drawCircle(toSt.glow.copy(alpha = 0.8f * charge), g.w * 0.008f * (1 + m[2]), pos, blendMode = BlendMode.Screen)
                    }
                }
                drawContent()
                // The old frame breaks into shards.
                if (p in Ceremony.FLASH..0.9f) {
                    val k = ((p - Ceremony.FLASH) / (0.9f - Ceremony.FLASH)).coerceIn(0f, 1f)
                    for ((pos, d) in shards) {
                        val dir = Offset(pos.x - g.center.x, pos.y - g.center.y)
                        val len = kotlin.math.sqrt(dir.x * dir.x + dir.y * dir.y).coerceAtLeast(1f)
                        val q = Offset(pos.x + dir.x / len * g.w * 0.55f * k * d[1], pos.y + dir.y / len * g.w * 0.55f * k * d[1])
                        rotate(d[0] + k * 260f, q) {
                            val s = g.band * 0.9f
                            val tri = Path().apply { moveTo(q.x, q.y - s); lineTo(q.x + s * 0.8f, q.y + s * 0.5f); lineTo(q.x - s * 0.7f, q.y + s * 0.6f); close() }
                            drawPath(tri, Brush.linearGradient(listOf(fromSt.metal[0], fromSt.metal[2]), Offset(q.x - s, q.y - s), Offset(q.x + s, q.y + s)), alpha = (1f - k))
                        }
                    }
                }
                // The new metal flows in: a bright melting front.
                val reveal = Ceremony.reveal(p)
                if (reveal in 0.001f..0.999f) {
                    clipPath(g.outer) {
                        drawCircle(toSt.glow.copy(alpha = 0.85f * (1f - reveal)), reveal * g.diag * 0.62f, g.center, style = Stroke(g.w * 0.03f))
                        drawCircle(Color.White.copy(alpha = 0.7f * (1f - reveal)), reveal * g.diag * 0.62f, g.center, style = Stroke(g.w * 0.008f))
                    }
                }
                // Flash
                val flash = 1f - (kotlin.math.abs(p - Ceremony.FLASH) / 0.07f).coerceIn(0f, 1f)
                if (flash > 0f) clipPath(g.outer) { drawRect(Color.White.copy(alpha = 0.8f * flash), size = this.size) }
                // Burst of light and the new sigil's rays.
                if (p > Ceremony.REVEAL_END - 0.06f) {
                    val k = ((p - (Ceremony.REVEAL_END - 0.06f)) / (1f - Ceremony.REVEAL_END + 0.06f)).coerceIn(0f, 1f)
                    val fade = 1f - k
                    for ((i, m) in motes.withIndex()) {
                        val ang = m[0]
                        val r = g.w * (0.1f + k * 0.75f * m[1])
                        val pos = Offset(g.sigil.x + cos(ang) * r, g.sigil.y + g.w * 0.1f + sin(ang) * r)
                        drawCircle(lerp(toSt.gem, Color.White, (i % 3) / 3f).copy(alpha = 0.9f * fade), g.w * 0.009f * (1 + m[2]), pos, blendMode = BlendMode.Screen)
                    }
                    for (r in 0 until 12) {
                        val a = r * 2 * PI.toFloat() / 12
                        val len = g.w * 0.28f * k
                        val e = Offset(g.sigil.x + cos(a) * len, g.sigil.y + sin(a) * len)
                        drawLine(Brush.linearGradient(listOf(toSt.glow.copy(alpha = 0.9f * fade), Color.Transparent), g.sigil, e), g.sigil, e, strokeWidth = g.w * 0.007f)
                    }
                }
            }
        },
        size, null, false, false, null,
    ) { tilt, sway ->
        CardFace(spec, to, size, tilt, sway, layered = false, morph = if (from != to && to != null) morph else null)
    }
}
