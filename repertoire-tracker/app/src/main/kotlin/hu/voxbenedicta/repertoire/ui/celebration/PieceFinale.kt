package hu.voxbenedicta.repertoire.ui.celebration

import androidx.activity.compose.BackHandler
import androidx.annotation.StringRes
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.isSpecified
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.PathOperation
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.ui.cards.CardRarityTransition
import hu.voxbenedicta.repertoire.ui.cards.CardSize
import hu.voxbenedicta.repertoire.ui.cards.cardSpec
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.StarNode
import hu.voxbenedicta.repertoire.ui.components.constellationOf
import hu.voxbenedicta.repertoire.ui.cosmos.Staging
import hu.voxbenedicta.repertoire.ui.theme.Cinzel
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.theme.stateColor
import hu.voxbenedicta.repertoire.util.SoundFx
import hu.voxbenedicta.repertoire.util.rememberHaptics
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random
import androidx.compose.ui.geometry.lerp as lerpOffset

/**
 * How a finished piece is staged, chosen by its era: the same choice as its fanfare
 * ([SoundFx.completionKind]), so what is seen and what is heard belong together.
 */
enum class CompletionStyle(@StringRes val labelRes: Int) {
    /** A fugue: four voices enter one after another; organ pipes of light and gold. */
    BAROQUE(R.string.finale_style_baroque),

    /** Balance: the bars light from both ends and meet in the middle; a level beam, silver. */
    CLASSICAL(R.string.finale_style_classical),

    /** A swell with rubato: the bars rise like a wave; a moonlit bloom in rose and violet. */
    ROMANTIC(R.string.finale_style_romantic),

    /** Chance: the bars light in a scattered order; prismatic shards around a crystal. */
    MODERN(R.string.finale_style_modern),

    /** A film score: a scanner beam, letterbox bars and an anamorphic flare. */
    FILM(R.string.finale_style_film);

    companion object {
        fun of(era: Era?): CompletionStyle = when (era) {
            Era.MEDIEVAL, Era.RENAISSANCE, Era.BAROQUE -> BAROQUE
            Era.CLASSICAL -> CLASSICAL
            Era.ROMANTIC, Era.OTHER, null -> ROMANTIC
            Era.MODERN -> MODERN
            Era.CONTEMPORARY -> FILM
        }
    }
}

/**
 * The eight moments of a finale, on a timeline in milliseconds. A tap, the Skip button or
 * Back jumps to the finished picture; a second tap closes it.
 */
internal object Finale {
    const val DARK_END = 450f

    /** 1 · every bar of the piece lights, in the era's order. */
    const val BARS_START = 250f
    const val BARS_END = 2100f

    /** 2 · the bars rise into the piece's constellation. */
    const val STARS_START = 1700f
    const val STARS_END = 2900f

    /** 3 · a wave of light runs out (and the fanfare sounds). */
    const val WAVE_START = 2800f
    const val WAVE_END = 3800f

    /** The constellation condenses into the trophy. */
    const val CONDENSE_START = 3300f
    const val CONDENSE_END = 3750f

    /** 4 · the era's trophy appears. */
    const val TROPHY_START = 3500f
    const val TROPHY_END = 4400f

    /** 5 · the card arrives and transforms; the trophy becomes its seal. */
    const val CARD_START = 4300f
    const val SEAL_END = 5000f

    /** 6 · the composer's name, as a film's title card. */
    const val NAME_START = 4700f
    const val NAME_END = 5800f

    /** 7 · the date rolls into place. */
    const val DATE_START = 5400f
    const val DATE_END = 6300f

    /** 8 · the card takes its place in the gallery. */
    const val GALLERY_START = 5900f
    const val GALLERY_END = 7000f
    const val TOTAL = 7300f

    /** Bars a long piece is drawn with at most (a cell then stands for a few bars). */
    const val MAX_CELLS = 144

    /** Which of the eight moments is playing at [t] (1–8). */
    fun stage(t: Float): Int = when {
        t < STARS_START -> 1
        t < WAVE_START -> 2
        t < TROPHY_START -> 3
        t < CARD_START -> 4
        t < NAME_START -> 5
        t < DATE_START -> 6
        t < GALLERY_START -> 7
        else -> 8
    }

    /** The bars as the stage shows them: their real states, one cell per bar or per a few bars. */
    fun cells(piece: Piece): IntArray {
        val bars = piece.progress.bars
        val n = bars.size
        if (n <= 0) return IntArray(0)
        val m = min(n, MAX_CELLS)
        return IntArray(m) { k ->
            val a = n * k / m
            val b = max(a + 1, n * (k + 1) / m)
            var lo = 4
            for (i in a until b) lo = min(lo, bars[i])
            lo
        }
    }

    fun columns(cells: Int): Int = if (cells <= 0) 1 else ceil(sqrt(cells * 2.4f)).toInt().coerceIn(4, 16).coerceAtMost(cells)

    /**
     * When each of [cells] bars lights, as a fraction (0 until 1) of the bars' moment:
     * four fugal entries, both ends meeting in the middle, a swell with rubato, a chance
     * order or a scanner passing column by column.
     */
    fun order(style: CompletionStyle, cells: Int, cols: Int, seed: Int): FloatArray {
        val out = FloatArray(cells)
        if (cells <= 1) return out
        when (style) {
            CompletionStyle.BAROQUE -> {
                val voices = min(4, cells)
                for (i in 0 until cells) {
                    val v = i * voices / cells
                    val a = (v * cells + voices - 1) / voices
                    val b = ((v + 1) * cells + voices - 1) / voices
                    val pos = if (b - a <= 1) 0f else (i - a).toFloat() / (b - a - 1)
                    out[i] = v * 0.18f + pos * 0.4f
                }
            }
            CompletionStyle.CLASSICAL -> {
                val half = (cells - 1) / 2f
                for (i in 0 until cells) out[i] = min(i, cells - 1 - i) / half * 0.92f
            }
            CompletionStyle.ROMANTIC -> for (i in 0 until cells) {
                val x = i / (cells - 1f)
                out[i] = x * x * (3 - 2 * x) * 0.94f
            }
            CompletionStyle.MODERN -> (0 until cells).shuffled(Random(seed)).forEachIndexed { rank, i -> out[i] = rank.toFloat() / cells * 0.94f }
            CompletionStyle.FILM -> {
                val c = cols.coerceAtLeast(1)
                for (i in 0 until cells) out[i] = if (c <= 1) 0f else (i % c) / (c - 1f) * 0.86f
            }
        }
        return out
    }

    /** "2026. december 3." with its digits still rolling at [k] (0..1); settled at 1. */
    fun roll(text: String, k: Float): String {
        val digits = text.count { it.isDigit() }
        if (digits == 0 || k >= 1f) return text
        var j = 0
        val sb = StringBuilder(text.length)
        for (ch in text) {
            if (!ch.isDigit()) {
                sb.append(ch)
                continue
            }
            val d0 = j * 0.55f / digits
            val local = lin(k, d0, d0 + 0.45f)
            sb.append(if (local >= 1f) ch else '0' + (ch - '0' + 1 + ((1f - local) * 23f).toInt()) % 10)
            j++
        }
        return sb.toString()
    }
}

/** The light of one era: its main tone, a second tone, the flash, the dark and the trophy's metal. */
internal class FinalePalette(val main: Color, val accent: Color, val glow: Color, val deep: Color, val metal: List<Color>, val text: Color)

internal fun finalePalette(style: CompletionStyle): FinalePalette = when (style) {
    CompletionStyle.BAROQUE -> FinalePalette(
        Color(0xFFF3C76E), Color(0xFFE0784A), Color(0xFFFFE6A8), Color(0xFF160903),
        listOf(Color(0xFFFFF4C9), Color(0xFFE9B44C), Color(0xFF9A6A1C), Color(0xFFFFE7A3)), Color(0xFFFFF3DC),
    )
    CompletionStyle.CLASSICAL -> FinalePalette(
        Color(0xFFDCE7F3), Color(0xFF8FB8E0), Color(0xFFFFFFFF), Color(0xFF0A1120),
        listOf(Color(0xFFFFFFFF), Color(0xFFC9D3DE), Color(0xFF7D8896), Color(0xFFEEF2F7)), Color(0xFFF2F6FB),
    )
    CompletionStyle.ROMANTIC -> FinalePalette(
        Color(0xFFF2A0BE), Color(0xFF9A7BF4), Color(0xFFFFD9E6), Color(0xFF110920),
        listOf(Color(0xFFFFE3EC), Color(0xFFE6A2B6), Color(0xFF8E4E6A), Color(0xFFFBD0DD)), Color(0xFFFBEFF6),
    )
    CompletionStyle.MODERN -> FinalePalette(
        Color(0xFF6FF0E2), Color(0xFFB58CFF), Color(0xFFDFFFFB), Color(0xFF051315),
        listOf(Color(0xFFF2FFFE), Color(0xFF9FE7E1), Color(0xFF3D8C88), Color(0xFFD6FFFB)), Color(0xFFEFFFFD),
    )
    CompletionStyle.FILM -> FinalePalette(
        Color(0xFFFFB347), Color(0xFF46B8E8), Color(0xFFFFF0D2), Color(0xFF04070B),
        listOf(Color(0xFFFFF0D6), Color(0xFFF0B062), Color(0xFF8A5A1E), Color(0xFFFFE1B0)), Color(0xFFFFF6E8),
    )
}

/**
 * The finale of a finished piece, staged in the style of its era: every bar lights in the
 * era's order, the bars rise into the piece's constellation, a wave of light runs out with
 * the era's fanfare, the constellation condenses into the era's trophy, the card arrives
 * and transforms while the trophy becomes its seal, the composer's name appears as a
 * film's title card, the date rolls into place and the card takes its place in the
 * gallery. A tap skips to the finished picture, a second tap closes it. Simple staging: the
 * finished picture fades in; no motion: it is shown at once.
 */
@Composable
fun PieceFinale(e: Celebration.PieceCompleted, onClose: () -> Unit) {
    val style = CompletionStyle.of(e.piece.era)
    val pal = remember(style) { finalePalette(style) }
    val fx = Rt.fx
    val animations = Rt.prefs.animations
    val cinematic = animations && fx.staging >= Staging.FULL
    val clock = remember(e.id) { Animatable(if (cinematic) 0f else Finale.TOTAL) }
    val fade = remember(e.id) { Animatable(if (animations) 0f else 1f) }
    var skipped by remember(e.id) { mutableStateOf(false) }
    val sounded = remember(e.id) { booleanArrayOf(false) }
    val scope = rememberCoroutineScope()
    val haptics = rememberHaptics()
    fun fanfare() {
        if (sounded[0]) return
        sounded[0] = true
        SoundFx.playCompletion(e.piece.era)
        haptics.pieceCompleted()
    }
    LaunchedEffect(e.id) {
        if (!cinematic) {
            fanfare()
            if (animations) fade.animateTo(1f, tween(600))
            return@LaunchedEffect
        }
        fade.snapTo(1f)
        launch {
            delay(Finale.WAVE_START.toLong())
            fanfare()
        }
        clock.animateTo(Finale.TOTAL, tween((Finale.TOTAL - clock.value).toInt().coerceAtLeast(1), easing = LinearEasing))
    }
    fun skip() {
        if (clock.value >= Finale.TOTAL) return
        skipped = true
        fanfare()
        scope.launch { clock.snapTo(Finale.TOTAL) }
    }
    BackHandler { if (clock.value < Finale.TOTAL) skip() else onClose() }

    val running by remember(e.id) { derivedStateOf { clock.value < Finale.TOTAL } }
    val cardPlays by remember(e.id) { derivedStateOf { clock.value >= Finale.CARD_START + 250f } }
    val cells = remember(e.piece.id, e.piece.progress) { Finale.cells(e.piece) }
    val cols = Finale.columns(cells.size)
    val seed = remember(e.piece.id) { (e.piece.id * 7919L).toInt() xor e.piece.composer.hashCode() }
    val order = remember(style, cells.size, cols, seed) { Finale.order(style, cells.size, cols, seed) }
    val stars = remember(e.piece.id, e.piece.progress) { constellationOf(e.piece, 16) }
    val c = Rt.colors
    val states = remember(c) { List(5) { c.stateColor(it) } }
    var origin by remember { mutableStateOf(Offset.Zero) }
    var card by remember { mutableStateOf(Rect.Zero) }
    var slot by remember { mutableStateOf(Offset.Unspecified) }
    val t = { clock.value }
    val a11y = stringResource(R.string.finale_a11y, e.piece.composer, e.piece.fullTitle)

    Box(
        Modifier
            .fillMaxSize()
            .testTag("piece_finale")
            .semantics { contentDescription = a11y }
            .graphicsLayer { alpha = fade.value }
            .onGloballyPositioned { origin = it.positionInRoot() }
            .clickable(remember { MutableInteractionSource() }, indication = null) { if (clock.value < Finale.TOTAL) skip() else onClose() },
    ) {
        // 1–3 · The dark stage: the bars, the constellation, the wave of light.
        Canvas(Modifier.fillMaxSize()) {
            finaleStage(style, pal, cells, cols, order, stars, e.piece.totalBars, states, t())
        }
        // 5–8 · The card, the name, the date and the gallery.
        FinaleContent(
            e, style, pal, t,
            cardFrom = if (skipped || !animations) e.to else e.from,
            cardPlays = cardPlays,
            onCard = { card = it },
            onSlot = { slot = it },
        )
        // 4 · The trophy, which becomes the card's seal; the card's light flying to the gallery.
        Canvas(Modifier.fillMaxSize()) {
            val now = t()
            val seal = if (card == Rect.Zero) Offset.Unspecified else Offset(card.center.x - origin.x, card.bottom - origin.y)
            finaleTrophy(style, pal, now, seal)
            if (slot.isSpecified && card != Rect.Zero) galleryFlight(pal, now, card.center - origin, slot - origin)
        }
        if (running && cinematic) {
            Box(Modifier.align(Alignment.TopEnd).statusBarsPadding().padding(12.dp)) {
                GhostButton(stringResource(R.string.world_unlock_skip), onClick = { skip() }, compact = true, modifier = Modifier.testTag("finale_skip"))
            }
        }
    }
}

@Composable
private fun BoxScope.FinaleContent(
    e: Celebration.PieceCompleted,
    style: CompletionStyle,
    pal: FinalePalette,
    t: () -> Float,
    cardFrom: hu.voxbenedicta.repertoire.domain.engage.Rarity?,
    cardPlays: Boolean,
    onCard: (Rect) -> Unit,
    onSlot: (Offset) -> Unit,
) {
    Column(
        Modifier
            .align(Alignment.Center)
            .fillMaxWidth()
            .widthIn(max = 420.dp)
            .verticalScroll(rememberScrollState())
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(horizontal = 24.dp, vertical = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(Modifier.finaleRise(t, Finale.CARD_START - 100f, Finale.CARD_START + 500f)) {
            EyebrowLine(stringResource(R.string.finale_eyebrow), color = pal.main, centered = true)
        }
        Text(
            stringResource(style.labelRes), style = MaterialTheme.typography.labelMedium, color = pal.text.copy(alpha = 0.72f),
            textAlign = TextAlign.Center,
            modifier = Modifier.finaleRise(t, Finale.CARD_START, Finale.CARD_START + 600f).testTag("finale_style_${style.name.lowercase()}"),
        )
        Spacer(Modifier.height(12.dp))
        Box(
            Modifier
                .graphicsLayer {
                    val k = fSmooth(lin(t(), Finale.CARD_START, Finale.CARD_START + 600f))
                    alpha = k
                    val s = 0.86f + 0.14f * k
                    scaleX = s
                    scaleY = s
                    translationY = (1f - k) * 24.dp.toPx()
                }
                .onGloballyPositioned { onCard(it.boundsInRoot()) },
        ) {
            CardRarityTransition(e.piece.cardSpec(), cardFrom, e.to, size = CardSize.SMALL, play = cardPlays, modifier = Modifier.testTag("finale_card"))
        }
        // Room for the seal on the card's lower edge.
        Spacer(Modifier.height(28.dp))
        ComposerName(e.piece.composer, style, pal, t)
        FitText(
            e.piece.fullTitle, MaterialTheme.typography.titleMedium.copy(fontFamily = Cinzel), pal.text,
            Modifier.fillMaxWidth().finaleRise(t, Finale.NAME_START + 350f, Finale.NAME_END), maxLines = 2, textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(4.dp))
        if (e.piece.totalBars > 0) {
            Text(
                stringResource(R.string.finale_bars, e.piece.totalBars), style = MaterialTheme.typography.labelMedium, color = pal.main,
                modifier = Modifier.finaleRise(t, Finale.NAME_START + 500f, Finale.NAME_END),
            )
        }
        Spacer(Modifier.height(10.dp))
        RollingDate(e.completedAt, pal, t)
        if (e.place > 0) {
            Spacer(Modifier.height(12.dp))
            GalleryStrip(e.place, pal, t, onSlot)
        }
        Spacer(Modifier.height(14.dp))
        Text(
            stringResource(R.string.tap_to_continue), style = MaterialTheme.typography.labelSmall, color = pal.text.copy(alpha = 0.55f),
            modifier = Modifier.finaleRise(t, Finale.TOTAL - 400f, Finale.TOTAL).testTag("finale_continue"),
        )
    }
}

private fun Modifier.finaleRise(t: () -> Float, a: Float, b: Float): Modifier = graphicsLayer {
    val k = fSmooth(lin(t(), a, b))
    alpha = k
    translationY = (1f - k) * 10.dp.toPx()
}

/** The composer's name as a film's title card, in the lettering of the era. */
@Composable
private fun ComposerName(name: String, style: CompletionStyle, pal: FinalePalette, t: () -> Float) {
    val text = if (style == CompletionStyle.ROMANTIC) name else name.uppercase()
    val ts = when (style) {
        CompletionStyle.BAROQUE -> TextStyle(fontFamily = Cinzel, fontWeight = FontWeight.Bold, fontSize = 28.sp, lineHeight = 34.sp, letterSpacing = 0.04.em)
        CompletionStyle.CLASSICAL -> TextStyle(fontFamily = Cinzel, fontWeight = FontWeight.Normal, fontSize = 26.sp, lineHeight = 32.sp, letterSpacing = 0.16.em)
        CompletionStyle.ROMANTIC -> TextStyle(fontFamily = FontFamily.Serif, fontStyle = FontStyle.Italic, fontWeight = FontWeight.Medium, fontSize = 30.sp, lineHeight = 36.sp)
        CompletionStyle.MODERN -> TextStyle(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.Light, fontSize = 24.sp, lineHeight = 30.sp, letterSpacing = 0.26.em)
        CompletionStyle.FILM -> TextStyle(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.Medium, fontSize = 22.sp, lineHeight = 28.sp, letterSpacing = 0.38.em)
    }
    FitText(
        text, ts, pal.text,
        Modifier.fillMaxWidth().titleCard(style, pal, t).testTag("finale_composer"),
        maxLines = 1, minScale = 0.5f, textAlign = TextAlign.Center, brush = Brush.linearGradient(pal.metal),
    )
}

/**
 * The title card's entrance: a slow push-in (Baroque), an opening from the centre
 * (Classical), a rise (Romantic), a flicker settling (Modern) or a beam of light writing it
 * from left to right (Film).
 */
private fun Modifier.titleCard(style: CompletionStyle, pal: FinalePalette, t: () -> Float): Modifier = this
    .graphicsLayer {
        val k = lin(t(), Finale.NAME_START, Finale.NAME_START + 900f)
        val s = fSmooth(k)
        alpha = s
        when (style) {
            CompletionStyle.BAROQUE -> {
                val z = 1.14f - 0.14f * fEaseOut(k)
                scaleX = z
                scaleY = z
            }
            CompletionStyle.CLASSICAL -> {}
            CompletionStyle.ROMANTIC -> translationY = (1f - s) * 14.dp.toPx()
            CompletionStyle.MODERN -> if (k < 1f) {
                translationX = sin(k * 40f) * (1f - k) * 10.dp.toPx()
                alpha = s * (0.55f + 0.45f * abs(sin(k * 31f)))
            }
            CompletionStyle.FILM -> {
                val z = 1.06f - 0.06f * fEaseOut(k)
                scaleX = z
                scaleY = z
            }
        }
    }
    .drawWithContent {
        val k = lin(t(), Finale.NAME_START, Finale.NAME_START + 900f)
        when {
            k >= 1f -> drawContent()
            style == CompletionStyle.CLASSICAL -> {
                val half = size.width / 2 * fSmooth(k)
                clipRect(size.width / 2 - half, 0f, size.width / 2 + half, size.height) { this@drawWithContent.drawContent() }
            }
            style == CompletionStyle.FILM -> {
                val x = size.width * fSmooth(k)
                clipRect(0f, 0f, x, size.height) { this@drawWithContent.drawContent() }
                val w = 6.dp.toPx()
                drawRect(
                    Brush.horizontalGradient(listOf(Color.Transparent, pal.glow.copy(alpha = 0.9f), Color.Transparent), x - w, x + w),
                    Offset(x - w, -size.height * 0.2f), Size(2 * w, size.height * 1.4f),
                )
            }
            else -> drawContent()
        }
    }

/** "Completed on 3 December 2026", its digits rolling into place like a mechanical counter. */
@Composable
private fun RollingDate(epochMs: Long, pal: FinalePalette, t: () -> Float) {
    val locale = LocalConfiguration.current.locales[0]
    val date = remember(epochMs, locale) {
        DateTimeFormatter.ofLocalizedDate(FormatStyle.LONG).withLocale(locale)
            .format(Instant.ofEpochMilli(epochMs).atZone(ZoneId.systemDefault()).toLocalDate())
    }
    val full = stringResource(R.string.finale_completed_on, date)
    // Only the date's own moment recomposes, about 50 times.
    val step by remember { derivedStateOf { (lin(t(), Finale.DATE_START, Finale.DATE_END) * 48f).toInt() } }
    val shown = remember(full, step) { Finale.roll(full, step / 48f) }
    Text(
        shown,
        style = MaterialTheme.typography.labelLarge.copy(fontFeatureSettings = "tnum"),
        color = pal.text.copy(alpha = 0.86f),
        modifier = Modifier.graphicsLayer { alpha = fSmooth(lin(t(), Finale.DATE_START, Finale.DATE_START + 250f)) }.testTag("finale_date"),
    )
}

/** The gallery's row of finished pieces: the ones before, the new card's place, the ones to come. */
@Composable
private fun GalleryStrip(place: Int, pal: FinalePalette, t: () -> Float, onSlot: (Offset) -> Unit) {
    val first = max(1, place - 4)
    val count = place + 2 - first + 1
    val mine = place - first
    val density = LocalDensity.current
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = Modifier.finaleRise(t, Finale.GALLERY_START - 200f, Finale.GALLERY_START + 300f).testTag("finale_gallery"),
    ) {
        Canvas(
            Modifier
                .size(width = (count * 24).dp, height = 30.dp)
                .onGloballyPositioned { lc ->
                    val p = lc.positionInRoot()
                    val x = with(density) { (24.dp * mine + 12.dp).toPx() }
                    onSlot(Offset(p.x + x, p.y + lc.size.height / 2f))
                },
        ) {
            val sw = 16.dp.toPx()
            val sh = 22.dp.toPx()
            val step = 24.dp.toPx()
            val corner = CornerRadius(2.dp.toPx())
            val land = lin(t(), Finale.GALLERY_START + 650f, Finale.GALLERY_START + 1000f)
            for (i in 0 until count) {
                val topLeft = Offset(step * i + (step - sw) / 2, (size.height - sh) / 2)
                when {
                    i < mine -> drawRoundRect(Brush.verticalGradient(pal.metal.take(3), topLeft.y, topLeft.y + sh), topLeft, Size(sw, sh), corner, alpha = 0.55f)
                    i == mine -> {
                        drawRoundRect(
                            pal.main.copy(alpha = 0.7f), topLeft, Size(sw, sh), corner,
                            style = Stroke(1.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(), 2.dp.toPx()))),
                        )
                        if (land > 0f) {
                            drawRoundRect(lerp(pal.glow, pal.main, land), topLeft, Size(sw, sh), corner, alpha = land)
                            val p = Offset(topLeft.x + sw / 2, topLeft.y + sh / 2)
                            if (land < 1f) drawCircle(pal.glow.copy(alpha = 0.7f * (1f - land)), sw * (0.6f + 1.4f * land), p, style = Stroke(1.5.dp.toPx()))
                            starGlyph(Offset(p.x, topLeft.y + sh * 0.42f), sw * 0.22f, pal.deep.copy(alpha = 0.8f * land), glow = 0f)
                        }
                    }
                    else -> drawRoundRect(Color.White.copy(alpha = 0.16f), topLeft, Size(sw, sh), corner, style = Stroke(1.dp.toPx()))
                }
            }
        }
        Text(stringResource(R.string.finale_gallery_place, place), style = MaterialTheme.typography.labelMedium, color = pal.main)
    }
}

// ── The stage ──

private fun stageCenter(size: Size) = Offset(size.width / 2, size.height * 0.42f)

/** Where the bars stand: a field of cells, as wide as the screen allows. */
private class BarField(val left: Float, val top: Float, val cell: Float, val rowH: Float, val gap: Float, val cols: Int, val rows: Int) {
    val width: Float get() = cell * cols
    val height: Float get() = rowH * rows

    fun rectOf(i: Int): Rect {
        val col = i % cols
        val row = i / cols
        val x = left + col * cell + gap / 2
        val y = top + row * rowH + gap / 2
        return Rect(x, y, x + cell - gap, y + rowH - gap)
    }

    fun centerOf(i: Int): Offset = rectOf(i).center
}

private fun DrawScope.barField(cells: Int, cols: Int): BarField {
    val center = stageCenter(size)
    val fieldW = min(size.width * 0.84f, 340.dp.toPx())
    val cell = fieldW / cols
    val rows = ceil(cells / cols.toFloat()).toInt().coerceAtLeast(1)
    val rowH = min(cell * 0.62f, size.height * 0.34f / rows)
    return BarField(center.x - fieldW / 2, center.y - rowH * rows / 2, cell, rowH, min(cell, rowH) * 0.18f, cols, rows)
}

private fun DrawScope.finaleStage(
    style: CompletionStyle,
    pal: FinalePalette,
    cells: IntArray,
    cols: Int,
    order: FloatArray,
    stars: List<StarNode>,
    totalBars: Int,
    states: List<Color>,
    now: Float,
) {
    val dark = fSmooth(lin(now, 0f, Finale.DARK_END))
    drawRect(pal.deep.copy(alpha = 0.94f * dark))
    val center = stageCenter(size)
    val unit = min(size.width, size.height)
    drawCircle(Brush.radialGradient(listOf(pal.main.copy(alpha = 0.12f * dark), Color.Transparent), center, unit * 0.9f), unit * 0.9f, center)
    if (style == CompletionStyle.FILM) letterbox(now)
    if (cells.isNotEmpty()) {
        val field = barField(cells.size, cols)
        // The bars step back while their light rises into the constellation, and again
        // once it has condensed into the trophy.
        val rising = fSmooth(lin(now, Finale.STARS_START, Finale.STARS_END))
        val gone = fSmooth(lin(now, Finale.CONDENSE_START, Finale.CARD_START + 400f))
        val dim = (1f - 0.6f * rising) * (1f - gone) + 0.15f * gone
        finaleBars(style, pal, cells, order, field, states, now, dim)
        finaleStars(style, pal, stars, totalBars, cells.size, field, now)
    }
    finaleWave(style, pal, now)
}

private fun DrawScope.letterbox(now: Float) {
    val k = fSmooth(lin(now, 0f, 600f)) * (1f - fSmooth(lin(now, Finale.CARD_START - 200f, Finale.CARD_START + 400f)))
    if (k <= 0f) return
    val h = size.height * 0.08f * k
    drawRect(Color.Black, Offset.Zero, Size(size.width, h))
    drawRect(Color.Black, Offset(0f, size.height - h), Size(size.width, h))
}

/** 1 · Every bar lights in the era's order, in the colour of its real state. */
private fun DrawScope.finaleBars(
    style: CompletionStyle,
    pal: FinalePalette,
    cells: IntArray,
    order: FloatArray,
    field: BarField,
    states: List<Color>,
    now: Float,
    dim: Float,
) {
    val k0 = lin(now, Finale.BARS_START, Finale.BARS_END)
    val appear = fSmooth(lin(now, 0f, Finale.BARS_START + 200f))
    val dur = 0.07f
    val corner = CornerRadius(field.rowH * 0.16f)
    val outline = Stroke(1.dp.toPx())
    val tints = listOf(pal.main, pal.accent, pal.glow)
    for (i in cells.indices) {
        val r = field.rectOf(i)
        val li = lin(k0, order[i], order[i] + dur)
        if (li <= 0f) {
            drawRoundRect(Color.White.copy(alpha = 0.12f * appear * dim), r.topLeft, r.size, corner, style = outline)
            continue
        }
        val tint = if (style == CompletionStyle.MODERN) tints[i % 3] else pal.main
        val base = lerp(tint, states[cells[i].coerceIn(0, 4)], 0.3f)
        val flash = 1f - li
        val lift = if (style == CompletionStyle.ROMANTIC) -sin(li * PI.toFloat()) * field.rowH * 0.5f else 0f
        val rr = r.translate(0f, lift)
        drawRoundRect(lerp(base, Color.White, flash * 0.7f).copy(alpha = (0.45f + 0.55f * li) * dim), rr.topLeft, rr.size, corner)
        if (flash > 0f) {
            val g = field.cell * 0.9f
            drawCircle(Brush.radialGradient(listOf(pal.glow.copy(alpha = 0.55f * flash * dim), Color.Transparent), rr.center, g), g, rr.center, blendMode = BlendMode.Plus)
        }
    }
    when (style) {
        CompletionStyle.BAROQUE -> {
            // Each voice's entry sends a column of light upward, like a pipe speaking.
            val voices = min(4, cells.size)
            for (v in 0 until voices) {
                val i0 = (v * cells.size + voices - 1) / voices
                if (i0 >= cells.size) continue
                val li = lin(k0, order[i0], order[i0] + 0.14f)
                if (li <= 0f || li >= 1f) continue
                val r = field.rectOf(i0)
                val h = field.rowH * 6f * fEaseOut(li)
                val w = field.cell * 0.5f
                drawRect(
                    Brush.verticalGradient(listOf(Color.Transparent, pal.glow.copy(alpha = 0.7f * (1f - li) * dim)), r.top - h, r.top),
                    Offset(r.center.x - w / 2, r.top - h), Size(w, h), blendMode = BlendMode.Plus,
                )
            }
        }
        CompletionStyle.CLASSICAL -> {
            // Where both ends meet, the centre flashes.
            val m = lin(k0, 0.88f, 1f)
            val bell = sin(PI.toFloat() * m)
            if (bell > 0f) {
                val cx = field.left + field.width / 2
                val h = field.height * 1.8f
                drawRect(
                    Brush.horizontalGradient(listOf(Color.Transparent, pal.glow.copy(alpha = 0.8f * bell * dim), Color.Transparent), cx - field.cell, cx + field.cell),
                    Offset(cx - field.cell, field.top + field.height / 2 - h / 2), Size(field.cell * 2, h),
                )
            }
        }
        CompletionStyle.FILM -> {
            // The scanner: a beam of light passing over the bars column by column.
            if (k0 > 0f && k0 < 0.95f) {
                val x = field.left + field.width * (k0 / 0.86f).coerceAtMost(1f)
                val w = field.cell * 1.2f
                drawRect(
                    Brush.horizontalGradient(listOf(Color.Transparent, pal.glow.copy(alpha = 0.75f), Color.Transparent), x - w, x + w),
                    Offset(x - w, field.top - field.rowH), Size(2 * w, field.height + 2 * field.rowH), blendMode = BlendMode.Plus,
                )
            }
        }
        else -> {}
    }
}

/** 2 · The bars rise into the piece's constellation, which then condenses into the trophy. */
private fun DrawScope.finaleStars(
    style: CompletionStyle,
    pal: FinalePalette,
    stars: List<StarNode>,
    totalBars: Int,
    cells: Int,
    field: BarField,
    now: Float,
) {
    if (stars.isEmpty() || now < Finale.STARS_START) return
    val cz = fEaseIn(lin(now, Finale.CONDENSE_START, Finale.CONDENSE_END))
    if (cz >= 1f) return
    val center = stageCenter(size)
    val s = min(size.width, size.height) * 0.66f
    val n = stars.size
    val pos = Array(n) { Offset.Zero }
    val arrived = FloatArray(n)
    val stagger = 700f / n
    val bend = 26.dp.toPx()
    for (k in 0 until n) {
        val node = stars[k]
        val start = Finale.STARS_START + k * stagger
        val pk = fEaseOut(lin(now, start, start + 600f))
        val mid = (node.first + node.last) / 2
        val idx = if (totalBars <= 0) 0 else (mid.toLong() * cells / totalBars).toInt().coerceIn(0, cells - 1)
        val from = field.centerOf(idx)
        val to = Offset(center.x + (node.x - 0.5f) * s, center.y + (node.y - 0.5f) * s * 0.9f)
        var p = lerpOffset(from, to, pk)
        val arc = sin(pk * PI.toFloat()) * bend
        when (style) {
            CompletionStyle.ROMANTIC -> p += Offset(arc, 0f)
            CompletionStyle.BAROQUE -> p += Offset(0f, -arc)
            else -> {}
        }
        pos[k] = lerpOffset(p, center, cz)
        arrived[k] = pk
    }
    val a = 1f - cz
    for (k in 1 until n) {
        val start = Finale.STARS_START + k * stagger + 600f
        val lk = lin(now, start, start + 250f)
        if (lk <= 0f) continue
        val end = lerpOffset(pos[k - 1], pos[k], lk)
        when (style) {
            CompletionStyle.MODERN -> drawLine(
                pal.main.copy(alpha = 0.75f * a), pos[k - 1], end, strokeWidth = 1.2.dp.toPx(),
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(6.dp.toPx(), 4.dp.toPx())),
            )
            CompletionStyle.CLASSICAL -> drawLine(Color.White.copy(alpha = 0.6f * a), pos[k - 1], end, strokeWidth = 1.dp.toPx())
            else -> drawLine(pal.main.copy(alpha = 0.65f * a), pos[k - 1], end, strokeWidth = 1.6.dp.toPx(), cap = StrokeCap.Round)
        }
    }
    val streak = 28.dp.toPx()
    for (k in 0 until n) {
        if (arrived[k] <= 0f) continue
        val p = pos[k]
        val rr = (2.2f + 1.8f * stars[k].level / 4f).dp.toPx()
        if (style == CompletionStyle.FILM) {
            drawLine(
                Brush.horizontalGradient(listOf(Color.Transparent, pal.accent.copy(alpha = 0.55f * a), Color.Transparent), p.x - streak, p.x + streak),
                Offset(p.x - streak, p.y), Offset(p.x + streak, p.y), strokeWidth = 1.5.dp.toPx(),
            )
        }
        if (style == CompletionStyle.CLASSICAL) drawCircle(Color.White.copy(alpha = 0.5f * a), rr * 2.2f, p, style = Stroke(0.8.dp.toPx()))
        starGlyph(p, rr * 1.6f, lerp(pal.glow, Color.White, 0.3f).copy(alpha = a * min(1f, arrived[k] * 2f)), glow = 0.45f)
    }
}

/** 3 · The wave of light, in the era's shape. */
private fun DrawScope.finaleWave(style: CompletionStyle, pal: FinalePalette, now: Float) {
    val wk = lin(now, Finale.WAVE_START, Finale.WAVE_END)
    if (wk <= 0f || wk >= 1f) return
    val center = stageCenter(size)
    val unit = min(size.width, size.height)
    val far = max(size.width, size.height)
    val out = 1f - wk
    when (style) {
        CompletionStyle.BAROQUE -> {
            // Rings of sound, one after another, and organ pipes of light rising behind.
            for (j in 0 until 3) {
                val u = lin(wk, j * 0.16f, 0.7f + j * 0.1f)
                if (u <= 0f || u >= 1f) continue
                drawCircle(pal.main.copy(alpha = 0.7f * (1f - u)), unit * 0.1f + far * 0.55f * fEaseOut(u), center, style = Stroke((7f * (1f - u) + 1.5f).dp.toPx()))
            }
            val rise = fEaseOut(lin(wk, 0f, 0.45f))
            val fall = 1f - lin(wk, 0.55f, 1f)
            val pipes = 11
            val span = size.width * 0.8f
            val pw = span / pipes * 0.5f
            val base = center.y + unit * 0.5f
            for (i in 0 until pipes) {
                val d = abs(i - (pipes - 1) / 2f) / ((pipes - 1) / 2f)
                val h = unit * (0.75f - 0.4f * d) * rise
                if (h <= 0f) continue
                val x = center.x - span / 2 + span * (i + 0.5f) / pipes - pw / 2
                drawRect(
                    Brush.verticalGradient(listOf(Color.Transparent, pal.main.copy(alpha = 0.32f * fall), pal.glow.copy(alpha = 0.18f * fall)), base - h, base),
                    Offset(x, base - h), Size(pw, h), blendMode = BlendMode.Plus,
                )
            }
        }
        CompletionStyle.CLASSICAL -> {
            // A level beam opening symmetrically, and one even ring.
            val e = fEaseOut(wk)
            val half = size.width * 0.62f * e
            val th = 3.dp.toPx() * out + 1f
            drawRect(
                Brush.verticalGradient(listOf(Color.Transparent, pal.glow.copy(alpha = 0.85f * out), Color.Transparent), center.y - th * 4, center.y + th * 4),
                Offset(center.x - half, center.y - th * 4), Size(half * 2, th * 8),
            )
            drawCircle(pal.main.copy(alpha = 0.55f * out), unit * 0.12f + far * 0.42f * e, center, style = Stroke(2.dp.toPx()))
        }
        CompletionStyle.ROMANTIC -> {
            // A swelling bloom and a breathing, wavy ring.
            val e = fEaseOut(wk)
            val rad = unit * (0.25f + 0.85f * e)
            drawCircle(
                Brush.radialGradient(listOf(pal.glow.copy(alpha = 0.45f * out), pal.accent.copy(alpha = 0.22f * out), Color.Transparent), center, rad),
                rad, center, blendMode = BlendMode.Plus,
            )
            val ring = Path()
            val radius = unit * 0.15f + far * 0.42f * e
            for (i in 0..120) {
                val a = TAU * i / 120
                val rr = radius * (1f + 0.045f * sin(a * 7f + wk * 9f))
                val x = center.x + cos(a) * rr
                val y = center.y + sin(a) * rr
                if (i == 0) ring.moveTo(x, y) else ring.lineTo(x, y)
            }
            ring.close()
            drawPath(ring, pal.main.copy(alpha = 0.7f * out), style = Stroke(2.5.dp.toPx()))
        }
        CompletionStyle.MODERN -> {
            // A prismatic hexagonal shock, split into red, green and blue, and flying shards.
            val e = fEaseOut(wk)
            val radius = unit * 0.12f + far * 0.45f * e
            val rgb = listOf(Color(0xFFFF4D6D), Color(0xFF4DFF9A), Color(0xFF4DA6FF))
            rgb.forEachIndexed { j, col ->
                val off = (j - 1) * 4.dp.toPx() * out
                drawPath(polygon(center + Offset(off, 0f), radius, 6, wk * 40f), col.copy(alpha = 0.6f * out), style = Stroke(2.dp.toPx()), blendMode = BlendMode.Plus)
            }
            val rnd = Random(91)
            for (i in 0 until 16) {
                val a = rnd.nextFloat() * TAU
                val d = far * (0.1f + 0.5f * e) * (0.6f + rnd.nextFloat() * 0.6f)
                val p = center + Offset(cos(a) * d, sin(a) * d)
                val sz = (4f + rnd.nextFloat() * 6f).dp.toPx() * out
                rotate(a * 57.3f + wk * 200f, p) { drawPath(polygon(p, sz, 3, 0f), pal.main.copy(alpha = 0.8f * out)) }
            }
        }
        CompletionStyle.FILM -> {
            // An anamorphic flare across the whole frame, lens ghosts and a ring.
            val bell = sin(PI.toFloat() * wk)
            val th = (2.5f + 4f * bell).dp.toPx()
            drawRect(
                Brush.horizontalGradient(listOf(Color.Transparent, pal.accent.copy(alpha = 0.6f * bell), pal.glow.copy(alpha = 0.95f * bell), pal.accent.copy(alpha = 0.6f * bell), Color.Transparent)),
                Offset(0f, center.y - th / 2), Size(size.width, th), blendMode = BlendMode.Plus,
            )
            drawCircle(Brush.radialGradient(listOf(pal.glow.copy(alpha = 0.7f * bell), Color.Transparent), center, unit * 0.2f), unit * 0.2f, center, blendMode = BlendMode.Plus)
            for (g in 1..4) {
                val f = g * 0.32f * (if (g % 2 == 0) -1f else 1f)
                val p = center + Offset(size.width * 0.3f * f, size.height * 0.12f * f)
                drawCircle(pal.accent.copy(alpha = 0.16f * bell), (10 + g * 7).dp.toPx(), p, blendMode = BlendMode.Plus)
            }
            drawCircle(pal.main.copy(alpha = 0.5f * out), unit * 0.1f + far * 0.4f * fEaseOut(wk), center, style = Stroke(1.5.dp.toPx()))
        }
    }
}

/** 4 · The era's trophy: it forms where the constellation condensed, then becomes the card's seal. */
private fun DrawScope.finaleTrophy(style: CompletionStyle, pal: FinalePalette, now: Float, seal: Offset) {
    val appear = lin(now, Finale.TROPHY_START, Finale.TROPHY_START + 650f)
    if (appear <= 0f) return
    val center = stageCenter(size)
    val unit = min(size.width, size.height)
    val travel = fSmooth(lin(now, Finale.CARD_START, Finale.SEAL_END))
    val hasSeal = seal.isSpecified
    val pos = if (hasSeal) lerpOffset(center, seal, travel) else center
    val big = unit * 0.17f
    val small = 22.dp.toPx()
    val r = (big + (small - big) * travel) * (0.5f + 0.5f * fBackOut(appear))
    val alpha = fSmooth(appear) * (if (hasSeal) 1f else 1f - travel)
    if (alpha <= 0f) return
    val alone = 1f - travel
    if (alone > 0f) {
        ceremonyRays(pos, unit * 0.55f, pal.main, now / 1000f * 8f, 0.7f * alpha * alone, count = 16)
        drawCircle(Brush.radialGradient(listOf(pal.glow.copy(alpha = 0.45f * alpha * alone), Color.Transparent), pos, r * 2.6f), r * 2.6f, pos, blendMode = BlendMode.Plus)
    }
    medallion(style, pal, pos, r, alpha, shine = lin(now, Finale.TROPHY_START + 400f, Finale.TROPHY_END + 200f))
    // The seal lands on the card with a ring of light.
    val land = lin(now, Finale.SEAL_END - 120f, Finale.SEAL_END + 380f)
    if (hasSeal && land > 0f && land < 1f) {
        drawCircle(pal.glow.copy(alpha = 0.6f * (1f - land)), small * (1f + 2.5f * land), pos, style = Stroke(2.dp.toPx() * (1f - land) + 0.5f))
    }
}

/** A round medallion of the era's metal with its emblem, a shine passing over it. */
private fun DrawScope.medallion(style: CompletionStyle, pal: FinalePalette, c: Offset, r: Float, alpha: Float, shine: Float) {
    val metal = Brush.linearGradient(pal.metal, Offset(c.x - r, c.y - r), Offset(c.x + r, c.y + r))
    drawCircle(Brush.radialGradient(listOf(lerp(pal.deep, pal.main, 0.32f), pal.deep), c, r), r, c, alpha = alpha)
    drawCircle(metal, r * 0.94f, c, alpha = alpha, style = Stroke(r * 0.12f))
    drawCircle(pal.metal[2], r * 0.78f, c, alpha = 0.8f * alpha, style = Stroke(max(1f, r * 0.025f)))
    emblem(style, pal, c, r * 0.6f, metal, alpha)
    if (shine > 0f && shine < 1f) {
        clipPath(Path().apply { addOval(Rect(c, r)) }) {
            val x = c.x - 2 * r + 4 * r * shine
            drawRect(
                Brush.linearGradient(listOf(Color.Transparent, Color.White.copy(alpha = 0.55f * alpha), Color.Transparent), Offset(x - r * 0.35f, c.y - r), Offset(x + r * 0.35f, c.y + r)),
                Offset(c.x - r, c.y - r), Size(2 * r, 2 * r),
            )
        }
    }
}

/** An organ facade, a lyre, a crescent moon with stars, a prism or a film reel. */
private fun DrawScope.emblem(style: CompletionStyle, pal: FinalePalette, c: Offset, e: Float, metal: Brush, alpha: Float) {
    when (style) {
        CompletionStyle.BAROQUE -> {
            val heights = floatArrayOf(0.55f, 0.75f, 0.92f, 1.08f, 0.92f, 0.75f, 0.55f)
            val pw = e * 0.17f
            val gap = e * 0.06f
            val total = 7 * pw + 6 * gap
            val base = c.y + e * 0.72f
            for (i in 0 until 7) {
                val x = c.x - total / 2 + i * (pw + gap)
                val h = heights[i] * e * 1.15f
                drawRoundRect(metal, Offset(x, base - h), Size(pw, h), CornerRadius(pw * 0.5f, pw * 0.5f), alpha = alpha)
                drawRect(pal.deep, Offset(x + pw * 0.2f, base - h * 0.3f), Size(pw * 0.6f, pw * 0.5f), alpha = 0.8f * alpha)
            }
            drawRect(metal, Offset(c.x - total / 2 - gap, base), Size(total + 2 * gap, e * 0.12f), alpha = alpha)
            drawArc(metal, 200f, 140f, false, Offset(c.x - e * 0.95f, c.y - e * 0.95f), Size(e * 1.9f, e * 1.9f), alpha = alpha, style = Stroke(e * 0.06f))
        }
        CompletionStyle.CLASSICAL -> {
            val sw = e * 0.08f
            for (side in floatArrayOf(-1f, 1f)) {
                val arm = Path().apply {
                    moveTo(c.x + side * e * 0.18f, c.y + e * 0.7f)
                    cubicTo(c.x + side * e * 0.95f, c.y + e * 0.45f, c.x + side * e * 0.95f, c.y - e * 0.35f, c.x + side * e * 0.5f, c.y - e * 0.62f)
                    quadraticTo(c.x + side * e * 0.38f, c.y - e * 0.78f, c.x + side * e * 0.55f, c.y - e * 0.9f)
                }
                drawPath(arm, metal, alpha = alpha, style = Stroke(sw, cap = StrokeCap.Round))
            }
            drawLine(metal, Offset(c.x - e * 0.62f, c.y - e * 0.5f), Offset(c.x + e * 0.62f, c.y - e * 0.5f), strokeWidth = sw, cap = StrokeCap.Round, alpha = alpha)
            drawLine(metal, Offset(c.x - e * 0.3f, c.y + e * 0.66f), Offset(c.x + e * 0.3f, c.y + e * 0.66f), strokeWidth = sw * 1.2f, cap = StrokeCap.Round, alpha = alpha)
            for (k in -2..2) {
                val x = c.x + k * e * 0.11f
                drawLine(pal.glow, Offset(x, c.y - e * 0.5f), Offset(x, c.y + e * 0.64f), strokeWidth = max(1f, sw * 0.25f), alpha = 0.85f * alpha)
            }
        }
        CompletionStyle.ROMANTIC -> {
            val moon = Path().apply { addOval(Rect(Offset(c.x - e * 0.08f, c.y), e * 0.78f)) }
            val bite = Path().apply { addOval(Rect(Offset(c.x + e * 0.28f, c.y - e * 0.18f), e * 0.66f)) }
            val crescent = Path().apply { op(moon, bite, PathOperation.Difference) }
            drawPath(crescent, metal, alpha = alpha)
            starGlyph(Offset(c.x + e * 0.48f, c.y - e * 0.42f), e * 0.2f, pal.glow.copy(alpha = alpha), glow = 0.5f)
            starGlyph(Offset(c.x + e * 0.62f, c.y + e * 0.12f), e * 0.1f, pal.glow.copy(alpha = alpha * 0.8f), glow = 0.3f)
        }
        CompletionStyle.MODERN -> {
            val tri = Path().apply {
                moveTo(c.x, c.y - e * 0.72f)
                lineTo(c.x + e * 0.66f, c.y + e * 0.5f)
                lineTo(c.x - e * 0.66f, c.y + e * 0.5f)
                close()
            }
            drawLine(Color.White.copy(alpha = alpha), Offset(c.x - e * 1.05f, c.y + e * 0.05f), Offset(c.x - e * 0.3f, c.y - e * 0.05f), strokeWidth = e * 0.06f)
            val spectrum = listOf(Color(0xFFFF5A6E), Color(0xFFFFB347), Color(0xFFFFF06A), Color(0xFF5AF0A0), Color(0xFF5AB4FF), Color(0xFFB07CFF))
            spectrum.forEachIndexed { i, col ->
                drawLine(col.copy(alpha = alpha), Offset(c.x + e * 0.28f, c.y + e * 0.02f), Offset(c.x + e * 1.0f, c.y - e * 0.2f + i * e * 0.12f), strokeWidth = e * 0.05f)
            }
            drawPath(tri, pal.deep.copy(alpha = 0.6f * alpha))
            drawPath(tri, metal, alpha = alpha, style = Stroke(e * 0.08f, join = StrokeJoin.Round))
        }
        CompletionStyle.FILM -> {
            drawCircle(metal, e * 0.86f, c, alpha = alpha)
            for (k in 0 until 6) {
                val a = TAU * k / 6 - PI.toFloat() / 2
                drawCircle(pal.deep, e * 0.2f, Offset(c.x + cos(a) * e * 0.5f, c.y + sin(a) * e * 0.5f), alpha = alpha)
            }
            drawCircle(pal.deep, e * 0.11f, c, alpha = alpha)
            drawCircle(metal, e * 0.86f, c, alpha = alpha, style = Stroke(e * 0.05f))
        }
    }
}

/** 8 · The card's light flies down into its slot in the gallery, leaving a short trail. */
private fun DrawScope.galleryFlight(pal: FinalePalette, now: Float, from: Offset, to: Offset) {
    val mk = lin(now, Finale.GALLERY_START, Finale.GALLERY_START + 700f)
    if (mk <= 0f || mk >= 1f) return
    val ctrl = Offset(max(from.x, to.x) + 70.dp.toPx(), (from.y + to.y) / 2)
    val eased = fSmooth(mk)
    for (trail in 0 until 4) {
        val u = (eased - trail * 0.05f).coerceIn(0f, 1f)
        val v = 1f - u
        val p = Offset(v * v * from.x + 2 * v * u * ctrl.x + u * u * to.x, v * v * from.y + 2 * v * u * ctrl.y + u * u * to.y)
        val sc = 1f - 0.55f * u
        val w = 14.dp.toPx() * sc
        val h = 20.dp.toPx() * sc
        val a = 1f - trail * 0.28f
        drawRoundRect(lerp(pal.glow, pal.main, u).copy(alpha = 0.9f * a), Offset(p.x - w / 2, p.y - h / 2), Size(w, h), CornerRadius(2.dp.toPx()))
        if (trail == 0) drawCircle(Brush.radialGradient(listOf(pal.glow.copy(alpha = 0.5f), Color.Transparent), p, w * 1.6f), w * 1.6f, p, blendMode = BlendMode.Plus)
    }
}

private fun polygon(c: Offset, r: Float, sides: Int, turnDeg: Float): Path = Path().apply {
    for (i in 0 until sides) {
        val a = TAU * i / sides - PI.toFloat() / 2 + turnDeg / 57.29578f
        val x = c.x + cos(a) * r
        val y = c.y + sin(a) * r
        if (i == 0) moveTo(x, y) else lineTo(x, y)
    }
    close()
}

private fun lin(t: Float, a: Float, b: Float): Float = ((t - a) / (b - a)).coerceIn(0f, 1f)
private fun fSmooth(x: Float): Float = x * x * (3 - 2 * x)
private fun fEaseIn(x: Float): Float = x * x * x
private fun fEaseOut(x: Float): Float = 1f - (1f - x) * (1f - x) * (1f - x)

/** Ease out with a slight overshoot: the trophy lands a little larger and settles. */
private fun fBackOut(x: Float): Float {
    val s = 1.70158f
    val y = x - 1f
    return 1f + y * y * ((s + 1f) * y + s)
}
