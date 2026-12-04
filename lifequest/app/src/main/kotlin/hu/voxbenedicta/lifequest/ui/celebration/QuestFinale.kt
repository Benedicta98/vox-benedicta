package hu.voxbenedicta.lifequest.ui.celebration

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
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.engage.FinaleStyle
import hu.voxbenedicta.lifequest.ui.components.EyebrowLine
import hu.voxbenedicta.lifequest.ui.components.FitText
import hu.voxbenedicta.lifequest.ui.components.GhostButton
import hu.voxbenedicta.lifequest.ui.components.HexBadge
import hu.voxbenedicta.lifequest.ui.cosmos.Staging
import hu.voxbenedicta.lifequest.ui.theme.Cinzel
import hu.voxbenedicta.lifequest.ui.theme.IconCatalog
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.util.SoundFx
import hu.voxbenedicta.lifequest.util.rememberHaptics
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random
import androidx.compose.ui.geometry.lerp as lerpOffset

@get:StringRes
val FinaleStyle.labelRes: Int
    get() = when (this) {
        FinaleStyle.VITALITY -> R.string.finale_style_vitality
        FinaleStyle.SCHOLAR -> R.string.finale_style_scholar
        FinaleStyle.HEARTH -> R.string.finale_style_hearth
        FinaleStyle.ARTISAN -> R.string.finale_style_artisan
        FinaleStyle.VOYAGE -> R.string.finale_style_voyage
    }

/**
 * The eight moments of a main quest's finale, on a timeline in milliseconds. A tap, the Skip
 * button or Back jumps to the finished picture; a second tap closes it.
 */
internal object Finale {
    const val DARK_END = 450f

    /** 1 · every step of the way lights, in the realm's rhythm. */
    const val STEPS_START = 250f
    const val STEPS_END = 2100f

    /** 2 · the steps rise into the quest's constellation. */
    const val STARS_START = 1700f
    const val STARS_END = 2900f

    /** 3 · a wave of light runs out (and the fanfare sounds). */
    const val WAVE_START = 2800f
    const val WAVE_END = 3800f

    /** The constellation condenses into the trophy. */
    const val CONDENSE_START = 3300f
    const val CONDENSE_END = 3750f

    /** 4 · the realm's trophy appears. */
    const val TROPHY_START = 3500f
    const val TROPHY_END = 4400f

    /** 5 · the monument card arrives; the trophy becomes its seal. */
    const val CARD_START = 4300f
    const val SEAL_END = 5000f

    /** 6 · the quest's name, as a film's title card. */
    const val NAME_START = 4700f
    const val NAME_END = 5800f

    /** 7 · the date rolls into place. */
    const val DATE_START = 5400f
    const val DATE_END = 6300f

    /** 8 · the monument takes its place in the gallery. */
    const val GALLERY_START = 5900f
    const val GALLERY_END = 7000f
    const val TOTAL = 7300f

    /** Steps a long quest is drawn with at most (a cell then stands for a few steps). */
    const val MAX_CELLS = 144

    /** The fewest cells the stage shows, so even a quest done in one go has its moment. */
    const val MIN_CELLS = 12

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

    /**
     * The way as the stage shows it: one cell per logged step (0) with the quest's milestones
     * (1) spread evenly among them; at least [MIN_CELLS], at most [MAX_CELLS].
     */
    fun cells(steps: Int, milestones: Int): IntArray {
        val total = (steps + milestones).coerceAtLeast(0)
        val n = total.coerceIn(MIN_CELLS, MAX_CELLS)
        val out = IntArray(n)
        val ms = min(milestones, n)
        for (k in 0 until ms) out[((k + 1) * n / (ms + 1)).coerceIn(0, n - 1)] = 1
        return out
    }

    fun columns(cells: Int): Int = if (cells <= 0) 1 else ceil(sqrt(cells * 2.4f)).toInt().coerceIn(4, 16).coerceAtMost(cells)

    /**
     * When each of [cells] steps lights, as a fraction (0 until 1) of the steps' moment: in
     * heartbeats, from both ends meeting in the middle, in a warm swell, in a chance order or
     * under a horizon beam passing column by column.
     */
    fun order(style: FinaleStyle, cells: Int, cols: Int, seed: Int): FloatArray {
        val out = FloatArray(cells)
        if (cells <= 1) return out
        when (style) {
            FinaleStyle.VITALITY -> {
                // Six heartbeats: each lights its group quickly, then a pause.
                val beats = min(6, cells)
                for (i in 0 until cells) {
                    val b = i * beats / cells
                    val a = (b * cells + beats - 1) / beats
                    val e = ((b + 1) * cells + beats - 1) / beats
                    val pos = if (e - a <= 1) 0f else (i - a).toFloat() / (e - a - 1)
                    out[i] = b * 0.15f + pos * 0.06f
                }
            }
            FinaleStyle.SCHOLAR -> {
                val half = (cells - 1) / 2f
                for (i in 0 until cells) out[i] = min(i, cells - 1 - i) / half * 0.92f
            }
            FinaleStyle.HEARTH -> for (i in 0 until cells) {
                val x = i / (cells - 1f)
                out[i] = x * x * (3 - 2 * x) * 0.94f
            }
            FinaleStyle.ARTISAN -> (0 until cells).shuffled(Random(seed)).forEachIndexed { rank, i -> out[i] = rank.toFloat() / cells * 0.94f }
            FinaleStyle.VOYAGE -> {
                val c = cols.coerceAtLeast(1)
                for (i in 0 until cells) out[i] = if (c <= 1) 0f else (i % c) / (c - 1f) * 0.86f
            }
        }
        return out
    }

    /**
     * The quest's constellation: [n] stars in normalised coordinates (0..1), in an order that
     * walks once round the centre, so the lines between them never tangle. Deterministic.
     */
    fun constellation(seed: Int, n: Int): List<Offset> {
        val rnd = Random(seed)
        val pts = List(n.coerceAtLeast(2)) {
            val a = rnd.nextFloat() * 2 * PI.toFloat()
            val r = 0.16f + rnd.nextFloat() * 0.3f
            Offset(0.5f + cos(a) * r, 0.5f + sin(a) * r * 0.85f)
        }
        return pts.sortedBy { atan2(it.y - 0.5f, it.x - 0.5f) }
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

/** The light of one realm style: its main tone, a second tone, the flash, the dark and the trophy's metal. */
internal class FinalePalette(val main: Color, val accent: Color, val glow: Color, val deep: Color, val metal: List<Color>, val text: Color)

internal fun finalePalette(style: FinaleStyle): FinalePalette = when (style) {
    FinaleStyle.VITALITY -> FinalePalette(
        Color(0xFFFF8A5B), Color(0xFFFFC857), Color(0xFFFFE2C6), Color(0xFF1A0704),
        listOf(Color(0xFFFFF1E0), Color(0xFFF2A65A), Color(0xFF9C4A1E), Color(0xFFFFD9B0)), Color(0xFFFFF6EE),
    )
    FinaleStyle.SCHOLAR -> FinalePalette(
        Color(0xFFDCE7F3), Color(0xFF8FB8E0), Color(0xFFFFFFFF), Color(0xFF0A1120),
        listOf(Color(0xFFFFFFFF), Color(0xFFC9D3DE), Color(0xFF7D8896), Color(0xFFEEF2F7)), Color(0xFFF2F6FB),
    )
    FinaleStyle.HEARTH -> FinalePalette(
        Color(0xFFF4A97B), Color(0xFFE58FB0), Color(0xFFFFE4D2), Color(0xFF170A0C),
        listOf(Color(0xFFFFEBDD), Color(0xFFEBB18E), Color(0xFF8E5640), Color(0xFFFFD8C2)), Color(0xFFFFF3EC),
    )
    FinaleStyle.ARTISAN -> FinalePalette(
        Color(0xFF6FF0E2), Color(0xFFB58CFF), Color(0xFFDFFFFB), Color(0xFF051315),
        listOf(Color(0xFFF2FFFE), Color(0xFF9FE7E1), Color(0xFF3D8C88), Color(0xFFD6FFFB)), Color(0xFFEFFFFD),
    )
    FinaleStyle.VOYAGE -> FinalePalette(
        Color(0xFFFFB347), Color(0xFF46B8E8), Color(0xFFFFF0D2), Color(0xFF04070B),
        listOf(Color(0xFFFFF0D6), Color(0xFFF0B062), Color(0xFF8A5A1E), Color(0xFFFFE1B0)), Color(0xFFFFF6E8),
    )
}

/**
 * The finale of a completed main quest, staged in the style of its realm: every step of the
 * way lights in the realm's rhythm, the steps rise into the quest's constellation, a wave of
 * light runs out with the realm's fanfare, the constellation condenses into the realm's
 * trophy, the monument card arrives while the trophy becomes its seal, the quest's name
 * appears as a film's title card, the date rolls into place and the monument takes its place
 * in the gallery. A tap skips to the finished picture, a second tap closes it. Simple
 * staging: the finished picture fades in; no motion: it is shown at once.
 */
@Composable
fun QuestFinale(e: Celebration.MainQuestCompleted, onClose: () -> Unit) {
    val style = e.style
    val pal = remember(style) { finalePalette(style) }
    val fx = Rt.fx
    val animations = Rt.prefs.animations
    val cinematic = animations && fx.staging >= Staging.FULL
    val clock = remember(e.id) { Animatable(if (cinematic) 0f else Finale.TOTAL) }
    val fade = remember(e.id) { Animatable(if (animations) 0f else 1f) }
    val sounded = remember(e.id) { booleanArrayOf(false) }
    val scope = rememberCoroutineScope()
    val haptics = rememberHaptics()
    fun fanfare() {
        if (sounded[0]) return
        sounded[0] = true
        SoundFx.playCompletion(style)
        haptics.questCompleted()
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
        fanfare()
        scope.launch { clock.snapTo(Finale.TOTAL) }
    }
    BackHandler { if (clock.value < Finale.TOTAL) skip() else onClose() }

    val running by remember(e.id) { derivedStateOf { clock.value < Finale.TOTAL } }
    val cells = remember(e.id) { Finale.cells(e.steps, e.milestones) }
    val cols = Finale.columns(cells.size)
    val seed = remember(e.id) { (e.projectId * 7919L).toInt() xor e.title.hashCode() }
    val order = remember(style, cells.size, cols, seed) { Finale.order(style, cells.size, cols, seed) }
    val stars = remember(seed, cells.size) { Finale.constellation(seed, (cells.size / 3).coerceIn(6, 14)) }
    val c = Rt.colors
    val container = LocalAppContainer.current
    val lifeState by container.state.collectAsStateWithLifecycle()
    val branch = e.branchId?.let { lifeState.branchById[it] }
    val realm = branch?.let { c.branchColor(it.hue) } ?: pal.main
    var origin by remember { mutableStateOf(Offset.Zero) }
    var card by remember { mutableStateOf(Rect.Zero) }
    var slot by remember { mutableStateOf(Offset.Unspecified) }
    val t = { clock.value }
    val a11y = stringResource(R.string.finale_a11y, e.title)

    Box(
        Modifier
            .fillMaxSize()
            .testTag("quest_finale")
            .semantics { contentDescription = a11y }
            .graphicsLayer { alpha = fade.value }
            .onGloballyPositioned { origin = it.positionInRoot() }
            .clickable(remember { MutableInteractionSource() }, indication = null) { if (clock.value < Finale.TOTAL) skip() else onClose() },
    ) {
        // 1–3 · The dark stage: the steps, the constellation, the wave of light.
        Canvas(Modifier.fillMaxSize()) {
            finaleStage(style, pal, cells, cols, order, stars, realm, t())
        }
        // 5–8 · The monument, the name, the date and the gallery.
        FinaleContent(e, branch?.name, realm, pal, t, onCard = { card = it }, onSlot = { slot = it })
        // 4 · The trophy, which becomes the monument's seal; the monument's light flying to the gallery.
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
    e: Celebration.MainQuestCompleted,
    realmName: String?,
    realm: Color,
    pal: FinalePalette,
    t: () -> Float,
    onCard: (Rect) -> Unit,
    onSlot: (Offset) -> Unit,
) {
    val style = e.style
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
            MonumentCard(e.iconKey, realmName, realm, pal, t, Modifier.testTag("finale_card"))
        }
        // Room for the seal on the card's lower edge.
        Spacer(Modifier.height(28.dp))
        QuestName(e.title, style, pal, t)
        Spacer(Modifier.height(4.dp))
        Text(
            stringResource(R.string.finale_steps, e.steps, e.milestones), style = MaterialTheme.typography.labelMedium, color = pal.main,
            textAlign = TextAlign.Center,
            modifier = Modifier.finaleRise(t, Finale.NAME_START + 500f, Finale.NAME_END).testTag("finale_steps"),
        )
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

/**
 * The monument: a small upright card in the realm's colour and the style's metal, the quest's
 * emblem at its heart and the realm's name beneath; a shine passes over it as it settles.
 */
@Composable
private fun MonumentCard(iconKey: String, realmName: String?, realm: Color, pal: FinalePalette, t: () -> Float, modifier: Modifier) {
    Box(
        modifier
            .size(width = 132.dp, height = 176.dp)
            .drawWithContent {
                val r = CornerRadius(14.dp.toPx())
                drawRoundRect(Brush.verticalGradient(listOf(lerp(pal.deep, realm, 0.42f), lerp(pal.deep, realm, 0.12f))), cornerRadius = r)
                drawCircle(Brush.radialGradient(listOf(realm.copy(alpha = 0.45f), Color.Transparent), Offset(size.width / 2, size.height * 0.4f), size.width * 0.6f), size.width * 0.6f, Offset(size.width / 2, size.height * 0.4f))
                drawRoundRect(Brush.linearGradient(pal.metal), cornerRadius = r, style = Stroke(2.5.dp.toPx()))
                drawRoundRect(pal.metal[2].copy(alpha = 0.7f), topLeft = Offset(5.dp.toPx(), 5.dp.toPx()), size = Size(size.width - 10.dp.toPx(), size.height - 10.dp.toPx()), cornerRadius = CornerRadius(10.dp.toPx()), style = Stroke(0.8.dp.toPx()))
                drawContent()
                val shine = lin(t(), Finale.CARD_START + 500f, Finale.SEAL_END + 400f)
                if (shine > 0f && shine < 1f) {
                    val x = -size.width + 3 * size.width * shine
                    clipRect {
                        drawRect(
                            Brush.linearGradient(listOf(Color.Transparent, Color.White.copy(alpha = 0.4f), Color.Transparent), Offset(x - size.width * 0.3f, 0f), Offset(x + size.width * 0.3f, size.height)),
                        )
                    }
                }
            },
        contentAlignment = Alignment.Center,
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(10.dp)) {
            HexBadge(IconCatalog.of(iconKey), realm, size = 64.dp)
            if (realmName != null) {
                Spacer(Modifier.height(10.dp))
                FitText(realmName.uppercase(), MaterialTheme.typography.labelSmall.copy(letterSpacing = 0.12.em), pal.text.copy(alpha = 0.85f), maxLines = 2, minScale = 0.7f, textAlign = TextAlign.Center)
            }
        }
    }
}

private fun Modifier.finaleRise(t: () -> Float, a: Float, b: Float): Modifier = graphicsLayer {
    val k = fSmooth(lin(t(), a, b))
    alpha = k
    translationY = (1f - k) * 10.dp.toPx()
}

/** The quest's name as a film's title card, in the lettering of its realm style. */
@Composable
private fun QuestName(name: String, style: FinaleStyle, pal: FinalePalette, t: () -> Float) {
    val text = if (style == FinaleStyle.HEARTH) name else name.uppercase()
    val ts = when (style) {
        FinaleStyle.VITALITY -> TextStyle(fontFamily = Cinzel, fontWeight = FontWeight.ExtraBold, fontSize = 27.sp, lineHeight = 33.sp, letterSpacing = 0.06.em)
        FinaleStyle.SCHOLAR -> TextStyle(fontFamily = Cinzel, fontWeight = FontWeight.Normal, fontSize = 25.sp, lineHeight = 31.sp, letterSpacing = 0.16.em)
        FinaleStyle.HEARTH -> TextStyle(fontFamily = FontFamily.Serif, fontStyle = FontStyle.Italic, fontWeight = FontWeight.Medium, fontSize = 29.sp, lineHeight = 35.sp)
        FinaleStyle.ARTISAN -> TextStyle(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.Light, fontSize = 23.sp, lineHeight = 29.sp, letterSpacing = 0.24.em)
        FinaleStyle.VOYAGE -> TextStyle(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.Medium, fontSize = 22.sp, lineHeight = 28.sp, letterSpacing = 0.34.em)
    }
    // Centred as a block: a one-line title measures only as wide as its words.
    Box(Modifier.fillMaxWidth().titleCard(style, pal, t), contentAlignment = Alignment.Center) {
        FitText(
            text, ts, pal.text, Modifier.testTag("finale_title"),
            maxLines = 2, minScale = 0.5f, textAlign = TextAlign.Center, brush = Brush.linearGradient(pal.metal),
        )
    }
}

/**
 * The title card's entrance: a heartbeat (Vitality), an opening from the centre (Scholar),
 * a rise (Hearth), a flicker settling (Artisan) or a beam of light writing it from left to
 * right (Voyage).
 */
private fun Modifier.titleCard(style: FinaleStyle, pal: FinalePalette, t: () -> Float): Modifier = this
    .graphicsLayer {
        val k = lin(t(), Finale.NAME_START, Finale.NAME_START + 900f)
        val s = fSmooth(k)
        alpha = s
        when (style) {
            FinaleStyle.VITALITY -> {
                val beat = if (k < 1f) 0.06f * (bell(k, 0.15f, 0.35f) + 0.6f * bell(k, 0.42f, 0.6f)) else 0f
                scaleX = 1f + beat
                scaleY = 1f + beat
            }
            FinaleStyle.SCHOLAR -> {}
            FinaleStyle.HEARTH -> translationY = (1f - s) * 14.dp.toPx()
            FinaleStyle.ARTISAN -> if (k < 1f) {
                translationX = sin(k * 40f) * (1f - k) * 10.dp.toPx()
                alpha = s * (0.55f + 0.45f * abs(sin(k * 31f)))
            }
            FinaleStyle.VOYAGE -> {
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
            style == FinaleStyle.SCHOLAR -> {
                val half = size.width / 2 * fSmooth(k)
                clipRect(size.width / 2 - half, 0f, size.width / 2 + half, size.height) { this@drawWithContent.drawContent() }
            }
            style == FinaleStyle.VOYAGE -> {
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

/** The gallery's row of monuments: the ones before, the new one's place, the ones to come. */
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

/** Where the steps stand: a field of cells, as wide as the screen allows. */
private class StepField(val left: Float, val top: Float, val cell: Float, val rowH: Float, val gap: Float, val cols: Int, val rows: Int) {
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

private fun DrawScope.stepField(cells: Int, cols: Int): StepField {
    val center = stageCenter(size)
    val fieldW = min(size.width * 0.84f, 340.dp.toPx())
    val cell = fieldW / cols
    val rows = ceil(cells / cols.toFloat()).toInt().coerceAtLeast(1)
    val rowH = min(cell * 0.62f, size.height * 0.34f / rows)
    return StepField(center.x - fieldW / 2, center.y - rowH * rows / 2, cell, rowH, min(cell, rowH) * 0.18f, cols, rows)
}

private fun DrawScope.finaleStage(
    style: FinaleStyle,
    pal: FinalePalette,
    cells: IntArray,
    cols: Int,
    order: FloatArray,
    stars: List<Offset>,
    realm: Color,
    now: Float,
) {
    val dark = fSmooth(lin(now, 0f, Finale.DARK_END))
    drawRect(pal.deep.copy(alpha = 0.94f * dark))
    val center = stageCenter(size)
    val unit = min(size.width, size.height)
    drawCircle(Brush.radialGradient(listOf(pal.main.copy(alpha = 0.12f * dark), Color.Transparent), center, unit * 0.9f), unit * 0.9f, center)
    if (style == FinaleStyle.VOYAGE) letterbox(now)
    if (cells.isNotEmpty()) {
        val field = stepField(cells.size, cols)
        // The steps step back while their light rises into the constellation, and again
        // once it has condensed into the trophy.
        val rising = fSmooth(lin(now, Finale.STARS_START, Finale.STARS_END))
        val gone = fSmooth(lin(now, Finale.CONDENSE_START, Finale.CARD_START + 400f))
        val dim = (1f - 0.6f * rising) * (1f - gone) + 0.15f * gone
        finaleSteps(style, pal, cells, order, field, realm, now, dim)
        finaleStars(style, pal, stars, cells.size, field, now)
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

/** 1 · Every step lights in the realm's rhythm; a milestone lights in gold and larger. */
private fun DrawScope.finaleSteps(
    style: FinaleStyle,
    pal: FinalePalette,
    cells: IntArray,
    order: FloatArray,
    field: StepField,
    realm: Color,
    now: Float,
    dim: Float,
) {
    val k0 = lin(now, Finale.STEPS_START, Finale.STEPS_END)
    val appear = fSmooth(lin(now, 0f, Finale.STEPS_START + 200f))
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
        val milestone = cells[i] == 1
        val tint = if (style == FinaleStyle.ARTISAN) tints[i % 3] else pal.main
        val base = if (milestone) lerp(pal.metal[1], Color.White, 0.2f) else lerp(tint, realm, 0.3f)
        val flash = 1f - li
        val lift = if (style == FinaleStyle.HEARTH) -sin(li * PI.toFloat()) * field.rowH * 0.5f else 0f
        val rr = r.translate(0f, lift)
        drawRoundRect(lerp(base, Color.White, flash * 0.7f).copy(alpha = (0.45f + 0.55f * li) * dim), rr.topLeft, rr.size, corner)
        if (milestone) starGlyph(rr.center, min(rr.width, rr.height) * 0.42f, pal.deep.copy(alpha = 0.75f * li * dim), glow = 0f)
        if (flash > 0f) {
            val g = field.cell * (if (milestone) 1.4f else 0.9f)
            drawCircle(Brush.radialGradient(listOf(pal.glow.copy(alpha = 0.55f * flash * dim), Color.Transparent), rr.center, g), g, rr.center, blendMode = BlendMode.Plus)
        }
    }
    when (style) {
        FinaleStyle.VITALITY -> {
            // Each heartbeat sends a quick ring out from its first step.
            val beats = min(6, cells.size)
            for (b in 0 until beats) {
                val i0 = (b * cells.size + beats - 1) / beats
                if (i0 >= cells.size) continue
                val li = lin(k0, order[i0], order[i0] + 0.12f)
                if (li <= 0f || li >= 1f) continue
                val r = field.rectOf(i0)
                drawCircle(pal.glow.copy(alpha = 0.7f * (1f - li) * dim), field.cell * (0.5f + 2.6f * fEaseOut(li)), r.center, style = Stroke(2.dp.toPx() * (1f - li) + 0.5f), blendMode = BlendMode.Plus)
            }
        }
        FinaleStyle.SCHOLAR -> {
            // Where both ends meet, the centre flashes.
            val m = lin(k0, 0.88f, 1f)
            val b = sin(PI.toFloat() * m)
            if (b > 0f) {
                val cx = field.left + field.width / 2
                val h = field.height * 1.8f
                drawRect(
                    Brush.horizontalGradient(listOf(Color.Transparent, pal.glow.copy(alpha = 0.8f * b * dim), Color.Transparent), cx - field.cell, cx + field.cell),
                    Offset(cx - field.cell, field.top + field.height / 2 - h / 2), Size(field.cell * 2, h),
                )
            }
        }
        FinaleStyle.VOYAGE -> {
            // The horizon beam: light passing over the steps column by column.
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

/** 2 · The steps rise into the quest's constellation, which then condenses into the trophy. */
private fun DrawScope.finaleStars(
    style: FinaleStyle,
    pal: FinalePalette,
    stars: List<Offset>,
    cells: Int,
    field: StepField,
    now: Float,
) {
    if (stars.isEmpty() || now < Finale.STARS_START) return
    val cz = fEaseIn(lin(now, Finale.CONDENSE_START, Finale.CONDENSE_END))
    if (cz >= 1f) return
    val center = stageCenter(size)
    val s = min(size.width, size.height) * 0.9f
    val n = stars.size
    val pos = Array(n) { Offset.Zero }
    val arrived = FloatArray(n)
    val stagger = 700f / n
    val bend = 26.dp.toPx()
    for (k in 0 until n) {
        val start = Finale.STARS_START + k * stagger
        val pk = fEaseOut(lin(now, start, start + 600f))
        val idx = ((k + 0.5f) * cells / n).toInt().coerceIn(0, cells - 1)
        val from = field.centerOf(idx)
        val to = Offset(center.x + (stars[k].x - 0.5f) * s, center.y + (stars[k].y - 0.5f) * s)
        var p = lerpOffset(from, to, pk)
        val arc = sin(pk * PI.toFloat()) * bend
        when (style) {
            FinaleStyle.HEARTH -> p += Offset(arc, 0f)
            FinaleStyle.VITALITY -> p += Offset(0f, -arc)
            else -> {}
        }
        pos[k] = lerpOffset(p, center, cz)
        arrived[k] = pk
    }
    val a = 1f - cz
    for (k in 1..n) {
        val j = k % n
        if (k == n && arrived[0] < 1f) continue
        val start = Finale.STARS_START + (k - 1) * stagger + 600f
        val lk = lin(now, start, start + 250f)
        if (lk <= 0f) continue
        val end = lerpOffset(pos[k - 1], pos[j], lk)
        when (style) {
            FinaleStyle.ARTISAN -> drawLine(
                pal.main.copy(alpha = 0.75f * a), pos[k - 1], end, strokeWidth = 1.2.dp.toPx(),
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(6.dp.toPx(), 4.dp.toPx())),
            )
            FinaleStyle.SCHOLAR -> drawLine(Color.White.copy(alpha = 0.6f * a), pos[k - 1], end, strokeWidth = 1.dp.toPx())
            else -> drawLine(pal.main.copy(alpha = 0.65f * a), pos[k - 1], end, strokeWidth = 1.6.dp.toPx(), cap = StrokeCap.Round)
        }
    }
    val streak = 28.dp.toPx()
    for (k in 0 until n) {
        if (arrived[k] <= 0f) continue
        val p = pos[k]
        val rr = (2.6f + 1.4f * ((k * 7) % 3)).dp.toPx()
        if (style == FinaleStyle.VOYAGE) {
            drawLine(
                Brush.horizontalGradient(listOf(Color.Transparent, pal.accent.copy(alpha = 0.55f * a), Color.Transparent), p.x - streak, p.x + streak),
                Offset(p.x - streak, p.y), Offset(p.x + streak, p.y), strokeWidth = 1.5.dp.toPx(),
            )
        }
        if (style == FinaleStyle.SCHOLAR) drawCircle(Color.White.copy(alpha = 0.5f * a), rr * 2.2f, p, style = Stroke(0.8.dp.toPx()))
        starGlyph(p, rr * 1.6f, lerp(pal.glow, Color.White, 0.3f).copy(alpha = a * min(1f, arrived[k] * 2f)), glow = 0.45f)
    }
}

/** 3 · The wave of light, in the realm style's shape. */
private fun DrawScope.finaleWave(style: FinaleStyle, pal: FinalePalette, now: Float) {
    val wk = lin(now, Finale.WAVE_START, Finale.WAVE_END)
    if (wk <= 0f || wk >= 1f) return
    val center = stageCenter(size)
    val unit = min(size.width, size.height)
    val far = max(size.width, size.height)
    val out = 1f - wk
    when (style) {
        FinaleStyle.VITALITY -> {
            // A heartbeat: two quick rings (lub-dub) and a pulse line drawn across the screen.
            for ((j, d) in listOf(0f, 0.14f).withIndex()) {
                val u = lin(wk, d, 0.62f + d)
                if (u <= 0f || u >= 1f) continue
                drawCircle(pal.main.copy(alpha = (0.8f - 0.25f * j) * (1f - u)), unit * 0.1f + far * 0.5f * fEaseOut(u), center, style = Stroke((7f * (1f - u) + 1.5f).dp.toPx()), blendMode = BlendMode.Plus)
            }
            val draw = fEaseOut(lin(wk, 0f, 0.55f))
            val fadeOut = 1f - lin(wk, 0.6f, 1f)
            val line = Path()
            val w = size.width
            val steps = 80
            val amp = unit * 0.16f
            for (i in 0..(steps * draw).toInt()) {
                val x = w * i / steps
                val u = abs(x - center.x) / (w * 0.5f)
                val spike = when {
                    u < 0.04f -> -1f
                    u < 0.08f -> 0.55f
                    u < 0.12f -> -0.25f
                    else -> 0f
                }
                val y = center.y + spike * amp * (if (x < center.x) 1f else 0.9f)
                if (i == 0) line.moveTo(x, y) else line.lineTo(x, y)
            }
            drawPath(line, pal.glow.copy(alpha = 0.85f * fadeOut), style = Stroke(2.5.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round), blendMode = BlendMode.Plus)
            drawPath(line, pal.main.copy(alpha = 0.35f * fadeOut), style = Stroke(8.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round), blendMode = BlendMode.Plus)
        }
        FinaleStyle.SCHOLAR -> {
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
        FinaleStyle.HEARTH -> {
            // A warm swelling bloom and a breathing, wavy ring.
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
        FinaleStyle.ARTISAN -> {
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
        FinaleStyle.VOYAGE -> {
            // An anamorphic flare across the horizon, lens ghosts and a ring.
            val b = sin(PI.toFloat() * wk)
            val th = (2.5f + 4f * b).dp.toPx()
            drawRect(
                Brush.horizontalGradient(listOf(Color.Transparent, pal.accent.copy(alpha = 0.6f * b), pal.glow.copy(alpha = 0.95f * b), pal.accent.copy(alpha = 0.6f * b), Color.Transparent)),
                Offset(0f, center.y - th / 2), Size(size.width, th), blendMode = BlendMode.Plus,
            )
            drawCircle(Brush.radialGradient(listOf(pal.glow.copy(alpha = 0.7f * b), Color.Transparent), center, unit * 0.2f), unit * 0.2f, center, blendMode = BlendMode.Plus)
            for (g in 1..4) {
                val f = g * 0.32f * (if (g % 2 == 0) -1f else 1f)
                val p = center + Offset(size.width * 0.3f * f, size.height * 0.12f * f)
                drawCircle(pal.accent.copy(alpha = 0.16f * b), (10 + g * 7).dp.toPx(), p, blendMode = BlendMode.Plus)
            }
            drawCircle(pal.main.copy(alpha = 0.5f * out), unit * 0.1f + far * 0.4f * fEaseOut(wk), center, style = Stroke(1.5.dp.toPx()))
        }
    }
}

/** 4 · The realm's trophy: it forms where the constellation condensed, then becomes the monument's seal. */
private fun DrawScope.finaleTrophy(style: FinaleStyle, pal: FinalePalette, now: Float, seal: Offset) {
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
    // The seal lands on the monument with a ring of light.
    val land = lin(now, Finale.SEAL_END - 120f, Finale.SEAL_END + 380f)
    if (hasSeal && land > 0f && land < 1f) {
        drawCircle(pal.glow.copy(alpha = 0.6f * (1f - land)), small * (1f + 2.5f * land), pos, style = Stroke(2.dp.toPx() * (1f - land) + 0.5f))
    }
}

/** A round medallion of the style's metal with its emblem, a shine passing over it. */
private fun DrawScope.medallion(style: FinaleStyle, pal: FinalePalette, c: Offset, r: Float, alpha: Float, shine: Float) {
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

/** A flame, an open book with rays, a heart, a prism or a compass rose. */
private fun DrawScope.emblem(style: FinaleStyle, pal: FinalePalette, c: Offset, e: Float, metal: Brush, alpha: Float) {
    when (style) {
        FinaleStyle.VITALITY -> {
            val flame = Path().apply {
                moveTo(c.x, c.y - e * 0.95f)
                cubicTo(c.x + e * 0.2f, c.y - e * 0.45f, c.x + e * 0.75f, c.y - e * 0.15f, c.x + e * 0.62f, c.y + e * 0.35f)
                cubicTo(c.x + e * 0.52f, c.y + e * 0.75f, c.x + e * 0.2f, c.y + e * 0.85f, c.x, c.y + e * 0.85f)
                cubicTo(c.x - e * 0.2f, c.y + e * 0.85f, c.x - e * 0.52f, c.y + e * 0.75f, c.x - e * 0.62f, c.y + e * 0.35f)
                cubicTo(c.x - e * 0.72f, c.y - e * 0.05f, c.x - e * 0.3f, c.y - e * 0.25f, c.x - e * 0.25f, c.y - e * 0.55f)
                cubicTo(c.x - e * 0.08f, c.y - e * 0.35f, c.x - e * 0.05f, c.y - e * 0.7f, c.x, c.y - e * 0.95f)
                close()
            }
            drawPath(flame, metal, alpha = alpha)
            val core = Path().apply {
                moveTo(c.x, c.y - e * 0.15f)
                cubicTo(c.x + e * 0.32f, c.y + e * 0.15f, c.x + e * 0.3f, c.y + e * 0.68f, c.x, c.y + e * 0.68f)
                cubicTo(c.x - e * 0.3f, c.y + e * 0.68f, c.x - e * 0.32f, c.y + e * 0.15f, c.x, c.y - e * 0.15f)
                close()
            }
            drawPath(core, pal.deep, alpha = 0.7f * alpha)
            drawPath(core, pal.glow, alpha = 0.5f * alpha, style = Stroke(e * 0.04f))
        }
        FinaleStyle.SCHOLAR -> {
            val sw = e * 0.07f
            for (side in floatArrayOf(-1f, 1f)) {
                val page = Path().apply {
                    moveTo(c.x, c.y + e * 0.45f)
                    cubicTo(c.x + side * e * 0.3f, c.y + e * 0.3f, c.x + side * e * 0.6f, c.y + e * 0.32f, c.x + side * e * 0.9f, c.y + e * 0.42f)
                    lineTo(c.x + side * e * 0.9f, c.y - e * 0.3f)
                    cubicTo(c.x + side * e * 0.6f, c.y - e * 0.4f, c.x + side * e * 0.3f, c.y - e * 0.42f, c.x, c.y - e * 0.25f)
                    close()
                }
                drawPath(page, metal, alpha = alpha)
                for (l in 0 until 3) {
                    val y = c.y - e * 0.16f + l * e * 0.17f
                    drawLine(pal.deep.copy(alpha = 0.6f * alpha), Offset(c.x + side * e * 0.16f, y), Offset(c.x + side * e * 0.74f, y - e * 0.03f), strokeWidth = max(1f, sw * 0.4f))
                }
            }
            for (k in -2..2) {
                val a = -PI.toFloat() / 2 + k * 0.32f
                drawLine(pal.glow.copy(alpha = 0.85f * alpha), Offset(c.x + cos(a) * e * 0.42f, c.y - e * 0.25f + sin(a) * e * 0.42f), Offset(c.x + cos(a) * e * 0.85f, c.y - e * 0.25f + sin(a) * e * 0.85f), strokeWidth = sw * 0.6f, cap = StrokeCap.Round)
            }
        }
        FinaleStyle.HEARTH -> {
            val heart = Path().apply {
                moveTo(c.x, c.y + e * 0.75f)
                cubicTo(c.x - e * 0.95f, c.y + e * 0.1f, c.x - e * 0.75f, c.y - e * 0.8f, c.x, c.y - e * 0.35f)
                cubicTo(c.x + e * 0.75f, c.y - e * 0.8f, c.x + e * 0.95f, c.y + e * 0.1f, c.x, c.y + e * 0.75f)
                close()
            }
            drawPath(heart, metal, alpha = alpha)
            starGlyph(Offset(c.x - e * 0.28f, c.y - e * 0.2f), e * 0.16f, pal.glow.copy(alpha = alpha), glow = 0.4f)
        }
        FinaleStyle.ARTISAN -> {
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
        FinaleStyle.VOYAGE -> {
            // A compass rose: four long points, four short ones and a ring.
            drawCircle(metal, e * 0.72f, c, alpha = alpha, style = Stroke(e * 0.05f))
            for (k in 0 until 8) {
                val a = TAU * k / 8 - PI.toFloat() / 2
                val len = if (k % 2 == 0) e * 0.98f else e * 0.55f
                val w = if (k % 2 == 0) e * 0.17f else e * 0.11f
                val tip = Offset(c.x + cos(a) * len, c.y + sin(a) * len)
                val l = Offset(c.x + cos(a - PI.toFloat() / 2) * w, c.y + sin(a - PI.toFloat() / 2) * w)
                val r = Offset(c.x + cos(a + PI.toFloat() / 2) * w, c.y + sin(a + PI.toFloat() / 2) * w)
                val half1 = Path().apply { moveTo(c.x, c.y); lineTo(l.x, l.y); lineTo(tip.x, tip.y); close() }
                val half2 = Path().apply { moveTo(c.x, c.y); lineTo(r.x, r.y); lineTo(tip.x, tip.y); close() }
                drawPath(half1, metal, alpha = alpha)
                drawPath(half2, pal.metal[2], alpha = alpha)
            }
            drawCircle(pal.glow, e * 0.09f, c, alpha = alpha)
        }
    }
}

/** 8 · The monument's light flies down into its slot in the gallery, leaving a short trail. */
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
private fun bell(t: Float, a: Float, b: Float): Float = if (t <= a || t >= b) 0f else sin(PI.toFloat() * (t - a) / (b - a))
private fun fSmooth(x: Float): Float = x * x * (3 - 2 * x)
private fun fEaseIn(x: Float): Float = x * x * x
private fun fEaseOut(x: Float): Float = 1f - (1f - x) * (1f - x) * (1f - x)

/** Ease out with a slight overshoot: the trophy lands a little larger and settles. */
private fun fBackOut(x: Float): Float {
    val s = 1.70158f
    val y = x - 1f
    return 1f + y * y * ((s + 1f) * y + s)
}
