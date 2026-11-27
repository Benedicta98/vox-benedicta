package hu.voxbenedicta.repertoire.ui.universe

import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.domain.engage.Rarity
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.ui.color
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.LayeredProgressBar
import hu.voxbenedicta.repertoire.ui.components.Pill
import hu.voxbenedicta.repertoire.ui.cosmos.RelicShape
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.cosmos.ornateFrame
import hu.voxbenedicta.repertoire.ui.labelRes
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt

/** A glass relic panel: the surface every universe overlay sits on. */
fun Modifier.glassRelic(corner: androidx.compose.ui.unit.Dp = 18.dp, accent: Color? = null, alpha: Float = 0.84f): Modifier = composed {
    val c = Rt.colors
    this
        .clip(RelicShape(corner))
        .background(Brush.verticalGradient(listOf(c.surfaceRaised.copy(alpha = alpha), c.surface.copy(alpha = (alpha + 0.08f).coerceAtMost(1f)))))
        .ornateFrame(Rt.world, c.isDark, corner, accent = accent)
}

/** A constellation seen through a round night-sky porthole. */
@Composable
fun ConstellationPorthole(piece: Piece, modifier: Modifier = Modifier, bridging: Boolean = true) {
    val c = Rt.colors
    val era = UniversePalette.eraColor(piece.era ?: Era.suggestFor(piece.composer))
    Box(
        modifier
            .clip(CircleShape)
            .background(Brush.radialGradient(listOf(Color(0xFF141B34), NightSky)))
            .border(1.dp, Brush.sweepGradient(listOf(era.copy(alpha = 0.8f), c.gold.copy(alpha = 0.5f), era.copy(alpha = 0.8f))), CircleShape),
    ) {
        ConstellationMini(piece, Modifier.fillMaxSize(), bridging)
    }
}

/**
 * What a constellation is: the piece, its progress, its card rarity and the ways onward.
 * Shown when a constellation is tapped on the home universe or in the explorer.
 */
@Composable
fun ConstellationPanel(
    piece: Piece,
    rarity: Rarity?,
    onPractice: () -> Unit,
    onOpen: () -> Unit,
    onCard: () -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier,
    onExplore: (() -> Unit)? = null,
    bridging: Boolean = true,
) {
    val c = Rt.colors
    val era = UniversePalette.eraColor(piece.era ?: Era.suggestFor(piece.composer))
    val s = piece.stats
    Column(modifier.fillMaxWidth().glassRelic(accent = era, alpha = 0.9f).padding(14.dp).testTag("constellation_panel")) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            ConstellationPorthole(piece, Modifier.size(62.dp).clickable(onClick = onCard), bridging)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                FitText(piece.composer.uppercase(), EyebrowStyle, c.gold, maxLines = 1)
                FitText(piece.fullTitle, MaterialTheme.typography.titleMedium, c.textPrimary, maxLines = 2, minScale = 0.8f)
                if (rarity != null) {
                    Spacer(Modifier.height(4.dp))
                    Pill(stringResource(rarity.labelRes), rarity.color(c))
                }
            }
            IconCircleButton(Icons.Rounded.Close, stringResource(R.string.universe_close), onClose, size = 34.dp, filled = false, tint = c.textTertiary)
        }
        Spacer(Modifier.height(12.dp))
        LayeredProgressBar(s.learnedFraction, s.stableFraction, s.performanceFraction, height = 8.dp, started = s.startedFraction)
        Spacer(Modifier.height(6.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(stringResource(R.string.world_percent, s.learnedPercent), style = MaterialTheme.typography.labelSmall, color = c.stateLearned)
            Text(stringResource(R.string.universe_stable, s.stablePercent), style = MaterialTheme.typography.labelSmall, color = c.stateStable)
            if (bridging && s.totalTransitions > 0) Text(stringResource(R.string.universe_bridges, s.transitionPercent), style = MaterialTheme.typography.labelSmall, color = c.bridgeStable)
        }
        Spacer(Modifier.height(12.dp))
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            GlowButton(stringResource(R.string.universe_practice), onClick = onPractice, icon = Icons.Rounded.PlayArrow, compact = true, modifier = Modifier.weight(1f).testTag("constellation_practice"))
            GhostButton(stringResource(R.string.action_open), onClick = onOpen, compact = true, modifier = Modifier.weight(1f).testTag("constellation_open"))
            IconCircleButton(RtIcons.Cards, stringResource(R.string.universe_card), onCard, size = 40.dp, tint = c.gold)
            if (onExplore != null) IconCircleButton(RtIcons.Constellation, stringResource(R.string.universe_show), onExplore, size = 40.dp, tint = c.teal)
        }
    }
}
