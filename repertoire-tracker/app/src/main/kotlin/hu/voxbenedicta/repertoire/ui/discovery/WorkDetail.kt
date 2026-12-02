package hu.voxbenedicta.repertoire.ui.discovery

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.OpenInNew
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.discovery.CatalogWork
import hu.voxbenedicta.repertoire.domain.discovery.CopyrightInfo
import hu.voxbenedicta.repertoire.domain.discovery.CopyrightStatus
import hu.voxbenedicta.repertoire.domain.discovery.DifficultySource
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryAction
import hu.voxbenedicta.repertoire.domain.discovery.Feasibility
import hu.voxbenedicta.repertoire.domain.discovery.WorkRecommendation
import hu.voxbenedicta.repertoire.domain.discovery.WorkSource
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.Pill
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.cosmos.OrnateDivider
import hu.voxbenedicta.repertoire.ui.cosmos.emblemGlyph
import hu.voxbenedicta.repertoire.ui.cosmos.heroFlare
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.NumeralStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.random.Random

/** Everything the detail panel can do. */
class WorkDetailActions(
    val onClose: () -> Unit,
    val onAdd: () -> Unit,
    val onOpenScore: () -> Unit,
    val onLike: () -> Unit,
    val onDismiss: () -> Unit,
    val onShare: () -> Unit,
    val onOpenPiece: (Long) -> Unit,
)

/**
 * The full story of one work: why it was chosen, how it lives on the organ, how hard it is
 * (and who says so), the facts, its copyright status and the way to the score.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun WorkDetailPanel(
    rec: WorkRecommendation,
    copyright: CopyrightInfo,
    state: DiscoveryAction?,
    inRepertoire: Boolean,
    loadingDetails: Boolean,
    addedPieceId: Long?,
    actions: WorkDetailActions,
    modifier: Modifier = Modifier,
) {
    val c = Rt.colors
    val work = rec.work
    val era = eraColor(work.era)
    Column(modifier.verticalScroll(rememberScrollState()).testTag("workDetail")) {
        Box(Modifier.fillMaxWidth().height(176.dp)) {
            EraArt(work.era, work.artSeed, Modifier.fillMaxSize(), fadeTo = c.surfaceRaised)
            Row(Modifier.fillMaxWidth().padding(12.dp)) {
                IconCircleButton(Icons.Rounded.Close, stringResource(R.string.md_close), actions.onClose, size = 40.dp)
                Spacer(Modifier.weight(1f))
                IconCircleButton(Icons.Rounded.Share, stringResource(R.string.md_share), actions.onShare, size = 40.dp)
            }
        }
        Column(Modifier.padding(horizontal = 18.dp)) {
            val eyebrow = listOfNotNull(work.era?.let { stringResource(it.discoveryLabel) }, work.genres.firstOrNull()?.let { stringResource(it.label) }).joinToString(" · ")
            if (eyebrow.isNotEmpty()) Text(eyebrow.uppercase(), style = EyebrowStyle, color = era)
            Text(work.title, style = MaterialTheme.typography.headlineMedium, color = c.textPrimary)
            Spacer(Modifier.height(4.dp))
            Text(
                listOfNotNull(work.composerDisplay, work.composerDates(), work.nationality).joinToString(" · "),
                style = MaterialTheme.typography.labelLarge, color = c.textSecondary,
            )
            Spacer(Modifier.height(10.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                OriginBadge(work)
                Pill(stringResource(work.popularity.label), work.popularity.color())
                if (work.source == WorkSource.IMSLP_LIVE) Pill(stringResource(R.string.md_live), c.teal)
                if (inRepertoire) Pill(stringResource(R.string.md_in_repertoire), c.teal, icon = Icons.Rounded.Check)
            }
            if (loadingDetails) {
                Spacer(Modifier.height(10.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    AstrolabeGlyph(Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(stringResource(R.string.md_loading_details), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                }
            }
            Spacer(Modifier.height(16.dp))
            // Actions.
            if (addedPieceId != null) {
                AddedCelebration(onOpen = { actions.onOpenPiece(addedPieceId) })
            } else if (!inRepertoire) {
                GlowButton(stringResource(R.string.md_add), actions.onAdd, Modifier.fillMaxWidth().testTag("addWork"), icon = Icons.Rounded.Add)
            }
            Spacer(Modifier.height(10.dp))
            GhostButton(
                stringResource(R.string.md_open_score), actions.onOpenScore, Modifier.fillMaxWidth().testTag("openScore"),
                icon = Icons.AutoMirrored.Rounded.OpenInNew,
            )
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                val liked = state == DiscoveryAction.LIKED
                val dismissed = state == DiscoveryAction.DISMISSED
                RtChip(
                    stringResource(if (liked) R.string.md_liked else R.string.md_like), liked, actions.onLike,
                    Modifier.testTag("like"), color = Color(0xFFF4A3C8), icon = if (liked) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,
                )
                RtChip(
                    stringResource(if (dismissed) R.string.md_dismissed else R.string.md_dismiss), dismissed, actions.onDismiss,
                    Modifier.testTag("dismiss"), color = c.textSecondary, icon = Icons.Rounded.VisibilityOff,
                )
            }

            if (rec.reasons.isNotEmpty()) {
                DetailSection(stringResource(R.string.md_why))
                rec.reasons.forEach { r ->
                    Column(Modifier.padding(bottom = 10.dp)) {
                        ReasonLine(stringResource(r.chipLabel), color = c.gold)
                        Text(r.sentence(work), style = MaterialTheme.typography.bodyMedium, color = c.textPrimary, modifier = Modifier.padding(start = 16.dp, top = 2.dp))
                    }
                }
                FactorBars(rec.factors)
            }

            work.transcription?.let { tr ->
                DetailSection(stringResource(R.string.md_on_organ))
                FeasibilityGauge(tr.feasibility)
                Spacer(Modifier.height(10.dp))
                if (tr.reasons.isNotEmpty()) {
                    Text(stringResource(R.string.md_why_it_works), style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                    Spacer(Modifier.height(6.dp))
                    tr.reasons.forEach { r ->
                        ReasonLine(stringResource(r.label), Modifier.padding(bottom = 6.dp), color = if (r.isChallenge) Feasibility.LOW.color() else c.textPrimary, maxLines = 3)
                    }
                }
                if (tr.approaches.isNotEmpty()) {
                    Spacer(Modifier.height(6.dp))
                    Text(stringResource(R.string.md_how_to), style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                    Spacer(Modifier.height(6.dp))
                    tr.approaches.forEachIndexed { i, a -> ApproachStep(i + 1, stringResource(a.label)) }
                }
                Spacer(Modifier.height(6.dp))
                val backed = !tr.estimated || tr.existingOrganArrangement
                Text(
                    (if (backed) "" else "≈ ") + stringResource(if (backed) R.string.md_backed_note else R.string.md_estimated_note),
                    style = MaterialTheme.typography.bodySmall, color = c.textTertiary,
                )
            }

            DetailSection(stringResource(R.string.md_difficulty))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(work.difficulty.level.levelText(), style = NumeralStyle, color = c.textPrimary)
                Text(" / 15", style = MaterialTheme.typography.labelLarge, color = c.textSecondary)
                Spacer(Modifier.width(12.dp))
                DifficultyGems(work.difficulty, gem = 15.dp, showLabel = false)
            }
            Spacer(Modifier.height(4.dp))
            Pill(
                stringResource(if (work.difficulty.isEstimate) R.string.md_estimate else R.string.md_imslp_level),
                if (work.difficulty.isEstimate) c.textSecondary else c.teal,
            )
            Spacer(Modifier.height(6.dp))
            val src = work.difficulty.source
            Text(
                if (src == DifficultySource.IMSLP_COMMUNITY) stringResource(src.explanation(), work.difficulty.votes) else stringResource(src.explanation()),
                style = MaterialTheme.typography.bodyMedium, color = c.textPrimary,
            )
            Text(stringResource(R.string.md_diff_scale), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)

            DetailSection(stringResource(R.string.md_facts))
            work.year?.let { Fact(stringResource(R.string.md_fact_year), it) }
            work.opus?.let { Fact(stringResource(R.string.md_fact_opus), it) }
            Fact(stringResource(R.string.md_fact_written_for), work.instrumentationText.ifBlank { stringResource(work.instrumentation.label) })
            if (work.genres.isNotEmpty()) Fact(stringResource(R.string.md_fact_genre), work.genres.map { stringResource(it.label) }.joinToString(", "))
            work.durationMinutes?.let { Fact(stringResource(R.string.md_fact_duration), stringResource(R.string.md_minutes_est, it)) }
            work.barsEstimate?.let { Fact(stringResource(R.string.md_fact_bars), stringResource(R.string.md_bars_est, it)) }
            Text(stringResource(R.string.md_estimate_footnote), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)

            DetailSection(stringResource(R.string.md_copyright))
            CopyrightTiles(copyright)
            Spacer(Modifier.height(8.dp))
            Text(
                copyright.composerDied?.let { stringResource(R.string.md_cr_basis, it) } ?: stringResource(R.string.md_cr_basis_unknown),
                style = MaterialTheme.typography.bodySmall, color = c.textSecondary,
            )
            Spacer(Modifier.height(4.dp))
            Text(stringResource(R.string.md_cr_caveat), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
            Spacer(Modifier.height(18.dp))
            SourcesNote()
            Spacer(Modifier.height(24.dp))
            Spacer(Modifier.navigationBarsPadding())
        }
    }
}

@Composable
private fun DetailSection(title: String) {
    val c = Rt.colors
    Spacer(Modifier.height(18.dp))
    OrnateDivider()
    Spacer(Modifier.height(10.dp))
    Text(title, style = MaterialTheme.typography.headlineSmall, color = c.textPrimary)
    Spacer(Modifier.height(8.dp))
}

@Composable
private fun Fact(label: String, value: String) {
    val c = Rt.colors
    Row(Modifier.fillMaxWidth().padding(vertical = 3.dp)) {
        Text(label, style = MaterialTheme.typography.labelMedium, color = c.textSecondary, modifier = Modifier.weight(0.42f))
        Text(value, style = MaterialTheme.typography.bodyMedium, color = c.textPrimary, modifier = Modifier.weight(0.58f))
    }
}

/** Three engraved segments, lit up to the work's feasibility. */
@Composable
private fun FeasibilityGauge(f: Feasibility) {
    val c = Rt.colors
    val col = f.color()
    val lit = when (f) { Feasibility.HIGH -> 3; Feasibility.MEDIUM -> 2; Feasibility.LOW -> 1 }
    Column {
        Text(stringResource(R.string.md_feasibility).uppercase(), style = EyebrowStyle, color = c.textSecondary)
        Spacer(Modifier.height(6.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            for (i in 0 until 3) {
                Box(
                    Modifier
                        .size(28.dp, 8.dp)
                        .clip(RoundedCornerShape(50))
                        .background(if (i < lit) Brush.horizontalGradient(listOf(col.copy(alpha = 0.7f), col)) else Brush.horizontalGradient(listOf(c.outline, c.outline))),
                )
                Spacer(Modifier.width(4.dp))
            }
            Spacer(Modifier.width(8.dp))
            Text(stringResource(f.label), style = MaterialTheme.typography.titleSmall, color = col)
        }
    }
}

@Composable
private fun ApproachStep(n: Int, text: String) {
    val c = Rt.colors
    Row(Modifier.padding(bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(
            Modifier.size(24.dp).clip(RoundedCornerShape(50)).border(1.dp, c.gold.copy(alpha = 0.7f), RoundedCornerShape(50)),
            contentAlignment = Alignment.Center,
        ) { Text(n.toString(), style = MaterialTheme.typography.labelMedium, color = c.gold) }
        Spacer(Modifier.width(10.dp))
        Text(text, style = MaterialTheme.typography.bodyMedium, color = c.textPrimary)
    }
}

/** The score contributions the engine names (only the ones the app can explain). */
@Composable
private fun FactorBars(factors: Map<String, Double>) {
    val c = Rt.colors
    val known = factors.mapNotNull { (k, v) -> factorLabel(k)?.let { it to v } }.filter { it.second > 0.0 }.sortedByDescending { it.second }.take(5)
    if (known.isEmpty()) return
    val max = known.maxOf { it.second }.coerceAtLeast(1e-6)
    Spacer(Modifier.height(4.dp))
    Text(stringResource(R.string.md_score_factors).uppercase(), style = EyebrowStyle, color = c.textSecondary)
    Spacer(Modifier.height(6.dp))
    known.forEach { (res, v) ->
        Row(Modifier.fillMaxWidth().padding(vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(stringResource(res), style = MaterialTheme.typography.labelMedium, color = c.textSecondary, modifier = Modifier.weight(0.38f), maxLines = 1)
            Box(Modifier.weight(0.62f).height(6.dp).clip(RoundedCornerShape(50)).background(c.outline.copy(alpha = 0.5f))) {
                Box(Modifier.fillMaxWidth((v / max).toFloat().coerceIn(0.04f, 1f)).height(6.dp).background(Brush.horizontalGradient(listOf(c.goldDeep, c.gold))))
            }
        }
    }
}

@Composable
private fun CopyrightTiles(info: CopyrightInfo) {
    val c = Rt.colors
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
        listOf(R.string.md_region_eu to info.eu, R.string.md_region_ca to info.canada, R.string.md_region_us to info.us).forEach { (region, status) ->
            val col = status.color()
            Column(
                Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(12.dp))
                    .background(col.copy(alpha = 0.1f))
                    .border(1.dp, col.copy(alpha = 0.45f), RoundedCornerShape(12.dp))
                    .padding(horizontal = 8.dp, vertical = 10.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(stringResource(region).uppercase(), style = EyebrowStyle, color = c.textSecondary)
                Spacer(Modifier.height(4.dp))
                Box(Modifier.size(10.dp).drawBehind {
                    if (status == CopyrightStatus.PUBLIC_DOMAIN) drawCircle(col) else drawCircle(col, style = androidx.compose.ui.graphics.drawscope.Stroke(2f * density))
                })
                Spacer(Modifier.height(4.dp))
                FitText(stringResource(status.label), MaterialTheme.typography.labelMedium, col, maxLines = 2, minScale = 0.8f, textAlign = TextAlign.Center)
            }
        }
    }
}

/** IMSLP attribution and the legal note, in the screen's quiet voice. */
@Composable
fun SourcesNote(modifier: Modifier = Modifier) {
    val c = Rt.colors
    Column(modifier.fillMaxWidth().testTag("sources")) {
        Text(stringResource(R.string.md_sources).uppercase(), style = EyebrowStyle, color = c.textSecondary)
        Spacer(Modifier.height(4.dp))
        Text(stringResource(R.string.md_attribution), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
        Spacer(Modifier.height(4.dp))
        Text(stringResource(R.string.md_legal), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
    }
}

/** "Added" moment: a new star ignites; the way to the new piece. */
@Composable
private fun AddedCelebration(onOpen: () -> Unit) {
    val c = Rt.colors
    val fx = Rt.fx
    val world = Rt.world
    val clock = LocalCosmicClock.current
    val burst = remember { Animatable(if (fx.motion) 0f else 1f) }
    LaunchedEffect(Unit) { if (fx.motion) burst.animateTo(1f, tween(1400, easing = FastOutSlowInEasing)) }
    val sparks = remember { val rnd = Random(7); List(36) { floatArrayOf(rnd.nextFloat() * 2 * PI.toFloat(), 0.4f + rnd.nextFloat(), rnd.nextFloat()) } }
    val gold = if (c.isDark) world.dark.gold else c.goldDeep
    Column(
        Modifier
            .fillMaxWidth()
            .relicPanel(accent = c.teal, corner = 16.dp, emphasis = 1.1f)
            .drawWithCache {
                val center = Offset(size.width / 2, 44.dp.toPx())
                onDrawBehind {
                    val k = burst.value
                    val t = if (fx.motion) clock.time.value else 0f
                    sparks.forEachIndexed { i, s ->
                        val d = 18.dp.toPx() + s[1] * 90.dp.toPx() * k
                        drawCircle(
                            (if (i % 2 == 0) gold else world.dark.teal).copy(alpha = (1f - k) * 0.9f + 0.1f * s[2]),
                            (1f + s[2] * 1.6f) * density, Offset(center.x + cos(s[0]) * d, center.y + sin(s[0]) * d * 0.6f), blendMode = BlendMode.Plus,
                        )
                    }
                    heroFlare(center, 9.dp.toPx() * (0.8f + 0.4f * k), gold, if (fx.motion) 0.85f + 0.15f * sin(t * 1.3f) else 1f)
                    emblemGlyph(world.ornament, center, 6.dp.toPx(), Color.White.copy(alpha = 0.9f))
                }
            }
            .padding(start = 16.dp, end = 16.dp, top = 80.dp, bottom = 16.dp)
            .testTag("added"),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(stringResource(R.string.md_added), style = MaterialTheme.typography.headlineSmall, color = c.textPrimary, textAlign = TextAlign.Center)
        Spacer(Modifier.height(4.dp))
        Text(stringResource(R.string.md_added_text), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center)
        Spacer(Modifier.height(12.dp))
        GlowButton(stringResource(R.string.md_open_piece), onOpen, Modifier.fillMaxWidth().testTag("openPiece"), color = c.teal)
    }
}

/** The level as the "≈ 7/15" text used in compact places. */
@Composable
fun CatalogWork.levelLabel(): String =
    if (difficulty.isEstimate) stringResource(R.string.md_level_estimate, difficulty.level.roundToInt()) else stringResource(R.string.md_level_imslp, difficulty.level.roundToInt())
