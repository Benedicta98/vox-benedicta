package hu.voxbenedicta.repertoire.ui.discovery

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.discovery.CatalogWork
import hu.voxbenedicta.repertoire.domain.discovery.Difficulty
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryAction
import hu.voxbenedicta.repertoire.domain.discovery.WorkRecommendation
import hu.voxbenedicta.repertoire.domain.discovery.WorkSource
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.Pill
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.cosmos.RelicShape
import hu.voxbenedicta.repertoire.ui.cosmos.emblemGlyph
import hu.voxbenedicta.repertoire.ui.cosmos.heroFlare
import hu.voxbenedicta.repertoire.ui.cosmos.ornateFrame
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.random.Random

/** Stable per-work seed for the illustrations. */
val CatalogWork.artSeed: Int get() = key.hashCode()

/** Glass body of the discovery panels. */
@Composable
fun Modifier.relicPanel(accent: Color? = null, corner: Dp = 14.dp, emphasis: Float = 0.85f): Modifier {
    val c = Rt.colors
    val world = Rt.world
    val shape = RelicShape(corner)
    return this
        .clip(shape)
        .background(Brush.verticalGradient(listOf(c.surfaceRaised.copy(alpha = if (c.isDark) 0.94f else 0.97f), c.surface.copy(alpha = if (c.isDark) 0.9f else 0.97f))))
        .ornateFrame(world, c.isDark, corner, accent, emphasis)
}

/**
 * Difficulty as five cut gems (each gem = 3 levels of the 1–15 scale), partly filled.
 * Estimates are drawn as dashed, paler gems; IMSLP community levels as solid gold.
 */
@Composable
fun DifficultyGems(difficulty: Difficulty, modifier: Modifier = Modifier, gem: Dp = 11.dp, showLabel: Boolean = true) {
    val c = Rt.colors
    val estimate = difficulty.isEstimate
    val fill = if (estimate) c.gold.copy(alpha = 0.62f) else c.gold
    val edge = if (estimate) c.textTertiary else c.gold
    val level = difficulty.level.coerceIn(0f, 15f)
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        Spacer(
            Modifier.size(gem * 5 + 3.dp * 4, gem).drawWithCache {
                val g = gem.toPx()
                val gap = 3.dp.toPx()
                val dash = if (estimate) PathEffect.dashPathEffect(floatArrayOf(2.2f * density, 1.8f * density)) else null
                val gems = List(5) { i ->
                    val x = i * (g + gap)
                    Path().apply { moveTo(x + g / 2, 0f); lineTo(x + g, g / 2); lineTo(x + g / 2, g); lineTo(x, g / 2); close() } to x
                }
                onDrawBehind {
                    gems.forEachIndexed { i, (p, x) ->
                        val f = ((level - i * 3f) / 3f).coerceIn(0f, 1f)
                        if (f > 0f) clipRect(x, 0f, x + g * f, g) {
                            drawPath(p, Brush.verticalGradient(listOf(lerp(fill, Color.White, 0.35f), fill, lerp(fill, Color.Black, 0.25f)), 0f, g))
                        }
                        drawPath(p, edge.copy(alpha = 0.9f), style = Stroke(1.1f * density, pathEffect = dash))
                    }
                }
            },
        )
        if (showLabel) {
            Spacer(Modifier.width(6.dp))
            val text = if (estimate) stringResource(R.string.md_level_estimate, level.roundToInt()) else stringResource(R.string.md_level_imslp, level.roundToInt())
            Text(text, style = MaterialTheme.typography.labelSmall, color = if (estimate) c.textTertiary else c.teal, maxLines = 1)
        }
    }
}

/** Origin badge: "Original for organ" or the source instrumentation with its feasibility. */
@Composable
fun OriginBadge(work: CatalogWork, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val tr = work.transcription
    if (work.isOrganOriginal || tr == null) {
        val label = when {
            work.instrumentation == hu.voxbenedicta.repertoire.domain.discovery.Instrumentation.ORGAN -> R.string.md_original_organ
            else -> work.instrumentation.label
        }
        Pill(stringResource(label), c.gold, modifier)
    } else {
        Pill("${stringResource(work.instrumentation.label)} · ${stringResource(tr.feasibility.shortLabel)}", tr.feasibility.color(), modifier)
    }
}

/** A small engraved reason label with the world's emblem as bullet. */
@Composable
fun ReasonLine(text: String, modifier: Modifier = Modifier, color: Color = Rt.colors.gold, maxLines: Int = 2) {
    val world = Rt.world
    Row(modifier, verticalAlignment = Alignment.Top) {
        Spacer(
            Modifier.padding(top = 3.dp).size(10.dp).drawBehind { emblemGlyph(world.ornament, Offset(size.width / 2, size.height / 2), size.width / 2, color) },
        )
        Spacer(Modifier.width(6.dp))
        Text(text, style = MaterialTheme.typography.labelMedium, color = color, maxLines = maxLines, overflow = TextOverflow.Ellipsis)
    }
}

/** Popularity as a jewel-coloured label for the art. */
@Composable
private fun ArtTag(text: String, color: Color, modifier: Modifier = Modifier) {
    Text(
        text.uppercase(),
        style = EyebrowStyle.copy(fontSize = EyebrowStyle.fontSize * 0.85f, letterSpacing = EyebrowStyle.letterSpacing * 0.7f),
        color = color,
        maxLines = 1,
        modifier = modifier
            .clip(RoundedCornerShape(50))
            .background(Color.Black.copy(alpha = 0.45f))
            .padding(horizontal = 8.dp, vertical = 3.dp),
    )
}

/**
 * A work on a discovery shelf: era painting, title, composer, difficulty gems, origin and
 * the strongest reason. Dismissed works fade; works in the repertoire carry a seal.
 */
@Composable
fun DiscoveryWorkCard(
    rec: WorkRecommendation,
    state: DiscoveryAction?,
    inRepertoire: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    width: Dp = 210.dp,
) {
    val c = Rt.colors
    val work = rec.work
    val era = eraColor(work.era)
    val fontScale = LocalDensity.current.fontScale
    val height = (186f + 88f * fontScale).dp
    Column(
        modifier
            .width(width)
            .height(height)
            .alpha(if (state == DiscoveryAction.DISMISSED) 0.5f else 1f)
            .relicPanel(accent = era)
            .clickable(role = Role.Button, onClick = onClick)
            .testTag("work:${work.key}"),
    ) {
        Box(Modifier.fillMaxWidth().height(96.dp)) {
            EraArt(work.era, work.artSeed, Modifier.fillMaxSize(), fadeTo = c.surfaceRaised)
            Row(Modifier.fillMaxWidth().padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                work.era?.let { ArtTag(stringResource(it.discoveryLabel), era) }
                Spacer(Modifier.weight(1f))
                when {
                    inRepertoire -> SealBadge(Icons.Rounded.Check, c.teal)
                    state == DiscoveryAction.LIKED -> SealBadge(Icons.Rounded.Favorite, Color(0xFFF4A3C8))
                    else -> ArtTag(stringResource(work.popularity.label), work.popularity.artColor())
                }
            }
            if (work.source == WorkSource.IMSLP_LIVE) {
                ArtTag(stringResource(R.string.md_live), c.teal, Modifier.align(Alignment.BottomEnd).padding(8.dp))
            }
        }
        Column(Modifier.weight(1f).padding(horizontal = 12.dp).padding(bottom = 12.dp)) {
            FitText(work.title, MaterialTheme.typography.titleMedium, c.textPrimary, maxLines = 2, minScale = 0.75f)
            Spacer(Modifier.height(2.dp))
            FitText(
                listOfNotNull(work.composerDisplay, work.composerDates()).joinToString(" · "),
                MaterialTheme.typography.labelMedium, c.textSecondary, maxLines = 1, minScale = 0.8f,
            )
            Spacer(Modifier.height(8.dp))
            DifficultyGems(work.difficulty)
            Spacer(Modifier.height(8.dp))
            OriginBadge(work)
            Spacer(Modifier.weight(1f))
            rec.reasons.firstOrNull()?.let { ReasonLine(stringResource(it.chipLabel), maxLines = 1) }
        }
    }
}

@Composable
private fun SealBadge(icon: androidx.compose.ui.graphics.vector.ImageVector, color: Color) {
    Box(
        Modifier.size(24.dp).clip(CircleShape).background(Color.Black.copy(alpha = 0.5f)).padding(4.dp),
        contentAlignment = Alignment.Center,
    ) { Icon(icon, null, tint = color, modifier = Modifier.size(16.dp)) }
}

/** A compact search result: a small era painting, title, composer, gems and origin. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DiscoveryWorkRow(
    rec: WorkRecommendation,
    state: DiscoveryAction?,
    inRepertoire: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = Rt.colors
    val work = rec.work
    Row(
        modifier
            .fillMaxWidth()
            .alpha(if (state == DiscoveryAction.DISMISSED) 0.55f else 1f)
            .relicPanel(accent = eraColor(work.era), corner = 12.dp, emphasis = 0.6f)
            .clickable(role = Role.Button, onClick = onClick)
            .padding(10.dp)
            .testTag("row:${work.key}"),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(64.dp, 76.dp).clip(RelicShape(8.dp))) {
            EraArt(work.era, work.artSeed, Modifier.fillMaxSize())
            if (inRepertoire) Box(Modifier.align(Alignment.TopEnd).padding(3.dp)) { SealBadge(Icons.Rounded.Check, c.teal) }
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            FitText(work.title, MaterialTheme.typography.titleSmall, c.textPrimary, maxLines = 2, minScale = 0.8f)
            FitText(
                listOfNotNull(work.composerDisplay, work.composerDates()).joinToString(" · "),
                MaterialTheme.typography.labelMedium, c.textSecondary, maxLines = 1, minScale = 0.8f,
            )
            Spacer(Modifier.height(6.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp), itemVerticalAlignment = Alignment.CenterVertically) {
                DifficultyGems(work.difficulty, gem = 9.dp)
                OriginBadge(work)
                if (work.source == WorkSource.IMSLP_LIVE) Pill(stringResource(R.string.md_live), c.teal)
            }
        }
    }
}

/**
 * The treasure of the day: a sealed relic. Tapping breaks the wax seal in a burst of
 * stardust and reveals the find. With no motion budget it simply opens.
 */
@Composable
fun SealedTreasure(
    rec: WorkRecommendation,
    opened: Boolean,
    onOpen: () -> Unit,
    onDetails: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = Rt.colors
    val fx = Rt.fx
    val world = Rt.world
    val clock = LocalCosmicClock.current
    val work = rec.work
    val era = eraColor(work.era)
    val reveal = remember { Animatable(if (opened) 1f else 0f) }
    LaunchedEffect(opened) {
        if (opened && reveal.value < 1f) {
            if (fx.motion) reveal.animateTo(1f, tween(1500, easing = FastOutSlowInEasing)) else reveal.snapTo(1f)
        }
    }
    val sealVisible by remember { derivedStateOf { reveal.value < 1f } }
    val sparks = remember(work.key) {
        val rnd = Random(work.artSeed)
        List(46) { floatArrayOf(rnd.nextFloat() * 2 * PI.toFloat(), 0.35f + rnd.nextFloat() * 0.65f, 0.6f + rnd.nextFloat() * 1.6f, rnd.nextFloat()) }
    }
    val sparkColors = listOf(world.dark.gold, world.dark.teal, Color.White, era)
    val gold = if (c.isDark) world.dark.gold else c.goldDeep
    Box(
        modifier
            .fillMaxWidth()
            .relicPanel(accent = gold, corner = 18.dp, emphasis = 1.1f)
            .clickable(role = Role.Button, onClick = { if (!opened) onOpen() else onDetails() })
            .testTag("treasure"),
    ) {
        // Revealed content.
        Column(Modifier.graphicsLayer { alpha = ((reveal.value - 0.45f) / 0.55f).coerceIn(0f, 1f) }) {
            Box(Modifier.fillMaxWidth().height(120.dp)) {
                EraArt(work.era, work.artSeed, Modifier.fillMaxSize(), fadeTo = c.surfaceRaised)
                Text(
                    stringResource(R.string.md_treasure_eyebrow).uppercase(), style = EyebrowStyle, color = gold,
                    modifier = Modifier.padding(14.dp),
                )
            }
            Column(Modifier.padding(horizontal = 16.dp).padding(bottom = 16.dp)) {
                FitText(work.title, MaterialTheme.typography.headlineSmall, c.textPrimary, maxLines = 2, minScale = 0.7f)
                FitText(listOfNotNull(work.composerDisplay, work.composerDates()).joinToString(" · "), MaterialTheme.typography.labelLarge, c.textSecondary, maxLines = 1)
                Spacer(Modifier.height(10.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    DifficultyGems(work.difficulty)
                    Spacer(Modifier.width(10.dp))
                    OriginBadge(work)
                }
                rec.reasons.firstOrNull()?.let {
                    Spacer(Modifier.height(10.dp))
                    Text(it.sentence(work), style = MaterialTheme.typography.bodyMedium, color = c.textPrimary)
                }
                Spacer(Modifier.height(8.dp))
                Text(stringResource(R.string.md_treasure_details) + " →", style = MaterialTheme.typography.labelLarge, color = gold)
            }
        }
        // The seal and its burst.
        if (sealVisible || !opened) {
            Box(
                Modifier
                    .matchParentSize()
                    .drawWithCache {
                        val center = Offset(size.width / 2, size.height * 0.4f)
                        val r = size.minDimension * 0.17f
                        val wax = Brush.radialGradient(listOf(lerp(era, Color.White, 0.25f), era, lerp(era, Color.Black, 0.55f)), Offset(center.x - r * 0.3f, center.y - r * 0.3f), r * 1.4f)
                        val rim = Brush.sweepGradient((if (c.isDark) world.metal else world.metalLight).let { it + it.first() }, center)
                        val crack = Path().apply {
                            moveTo(center.x - r * 0.05f, center.y - r); lineTo(center.x + r * 0.12f, center.y - r * 0.35f)
                            lineTo(center.x - r * 0.1f, center.y + r * 0.1f); lineTo(center.x + r * 0.08f, center.y + r)
                        }
                        onDrawBehind {
                            val k = reveal.value
                            val t = if (fx.motion) clock.time.value else 0f
                            val sealAlpha = (1f - k / 0.5f).coerceIn(0f, 1f)
                            // Velvet veil over the hidden find.
                            drawRect(Brush.verticalGradient(listOf(c.surfaceHighest, c.backgroundDeep)), alpha = sealAlpha * 0.97f)
                            val pulse = if (fx.motion) 0.8f + 0.2f * sin(t * 1.4f) else 1f
                            // Rays behind the seal.
                            for (i in 0 until 12) {
                                val a = i * PI.toFloat() / 6 + t * 0.05f
                                drawLine(
                                    Brush.linearGradient(listOf(gold.copy(alpha = 0.3f * sealAlpha * pulse), Color.Transparent), center, Offset(center.x + cos(a) * r * 4f, center.y + sin(a) * r * 4f)),
                                    center, Offset(center.x + cos(a) * r * 4f, center.y + sin(a) * r * 4f), strokeWidth = r * 0.25f,
                                )
                            }
                            // Wax seal halves drifting apart as it breaks.
                            val split = (k / 0.5f).coerceIn(0f, 1f)
                            for (s in listOf(-1f, 1f)) {
                                val off = Offset(s * r * 1.4f * split, r * 0.6f * split * split)
                                clipRect(if (s < 0) 0f else center.x, 0f, if (s < 0) center.x else size.width, size.height) {
                                    drawCircle(wax, r, center + off, alpha = sealAlpha)
                                    drawCircle(rim, r, center + off, style = Stroke(r * 0.12f), alpha = sealAlpha)
                                    drawCircle(rim, r * 0.66f, center + off, style = Stroke(r * 0.05f), alpha = sealAlpha * 0.8f)
                                    emblemGlyph(world.ornament, center + off, r * 0.36f, Color.White.copy(alpha = 0.85f * sealAlpha))
                                }
                            }
                            if (k > 0f) drawPath(crack, Color.White.copy(alpha = sealAlpha), style = Stroke(1.5f * density))
                            // Stardust burst.
                            if (k > 0.15f && k < 1f) {
                                val b = ((k - 0.15f) / 0.85f)
                                sparks.forEachIndexed { i, s ->
                                    val dist = r * (0.6f + s[2] * 3.2f * b)
                                    val p = Offset(center.x + cos(s[0]) * dist, center.y + sin(s[0]) * dist)
                                    drawCircle(sparkColors[i % sparkColors.size].copy(alpha = (1f - b) * s[1]), (1.2f + s[3] * 2f) * density, p, blendMode = BlendMode.Plus)
                                }
                                heroFlare(center, r * 0.35f * (1f + b * 2f), gold, (1f - b))
                            }
                        }
                    },
            )
            Column(
                Modifier.align(Alignment.BottomCenter).padding(bottom = 18.dp, start = 16.dp, end = 16.dp)
                    .graphicsLayer { alpha = (1f - reveal.value / 0.4f).coerceIn(0f, 1f) },
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(stringResource(R.string.md_treasure_eyebrow).uppercase(), style = EyebrowStyle, color = gold)
                Spacer(Modifier.height(4.dp))
                Text(stringResource(R.string.md_treasure_sealed), style = MaterialTheme.typography.headlineSmall, color = c.textPrimary, textAlign = TextAlign.Center)
                Text(stringResource(R.string.md_treasure_tap), style = MaterialTheme.typography.labelMedium, color = c.textSecondary, textAlign = TextAlign.Center)
            }
        }
    }
}

/** Taller sealed state so the seal has room above the text. */
val SealedTreasureMinHeight: Dp = 236.dp
