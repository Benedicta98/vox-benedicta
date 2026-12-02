package hu.voxbenedicta.repertoire.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.Inventory2
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.milestone.PieceMilestones
import hu.voxbenedicta.repertoire.domain.engage.Collections
import hu.voxbenedicta.repertoire.domain.engage.Rarity
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.ui.cards.CardSize
import hu.voxbenedicta.repertoire.ui.cards.LegendaryCard
import hu.voxbenedicta.repertoire.ui.cards.RarityStyles
import hu.voxbenedicta.repertoire.ui.cards.cardSpec
import hu.voxbenedicta.repertoire.ui.barmap.MiniBarMap
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.theme.color
import hu.voxbenedicta.repertoire.ui.theme.hsv
import hu.voxbenedicta.repertoire.ui.theme.labelRes
import hu.voxbenedicta.repertoire.ui.theme.pieceHue

/**
 * The "quest card" of a piece: ring with learned %, counts, mini map, the three
 * separate percentages, next milestone and a practice button.
 */
@Composable
fun PieceCard(
    piece: Piece,
    onOpen: () -> Unit,
    onPractice: () -> Unit,
    modifier: Modifier = Modifier,
    showBridging: Boolean = Rt.prefs.bridging,
    showCategory: Boolean = false,
    rarity: Rarity? = Collections.cardRarity(piece, performed = false, bridging = showBridging),
) {
    val c = Rt.colors
    val s = piece.stats
    val accent = hsv(pieceHue(piece.composer + piece.title), if (c.isDark) 0.55f else 0.65f, if (c.isDark) 0.95f else 0.7f)
    val next = PieceMilestones.next(s)
    LayeredCard(modifier = modifier, accent = accent, onClick = onOpen) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            LegendaryCard(piece.cardSpec(), rarity, size = CardSize.MINI, width = 50.dp)
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        piece.composer.uppercase(), style = EyebrowStyle, color = accent,
                        maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false),
                    )
                    if (piece.archived) {
                        Spacer(Modifier.width(6.dp))
                        Icon(Icons.Rounded.Inventory2, stringResource(R.string.archived), tint = c.textTertiary, modifier = Modifier.height(14.dp))
                    }
                }
                Text(
                    piece.title, style = MaterialTheme.typography.titleMedium, color = c.textPrimary,
                    maxLines = 2, overflow = TextOverflow.Ellipsis,
                )
                if (piece.movement.isNotBlank()) {
                    Text(piece.movement, style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                Spacer(Modifier.height(2.dp))
                Text(
                    stringResource(R.string.bars_of_total, s.learned, s.totalBars),
                    style = MaterialTheme.typography.labelMedium, color = c.textTertiary,
                )
            }
            Spacer(Modifier.width(10.dp))
            ProgressRing(
                progress = s.learnedFraction,
                size = 56.dp,
                stroke = 5.dp,
                color = if (s.isFullyLearned) c.stateStable else (rarity?.let { RarityStyles.of(it).gem } ?: c.gold),
            ) {
                PercentText(s.learnedPercent, MaterialTheme.typography.titleSmall, c.textPrimary)
            }
        }
        Spacer(Modifier.height(14.dp))
        MiniBarMap(
            piece.progress,
            Modifier
                .fillMaxWidth()
                .height(if (piece.totalBars > 160) 44.dp else 34.dp),
        )
        Spacer(Modifier.height(12.dp))
        @OptIn(ExperimentalLayoutApi::class)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            DotLabel(stringResource(R.string.pct_learned_short, s.learnedPercent), c.stateLearned)
            DotLabel(stringResource(R.string.pct_stable_short, s.stablePercent), c.stateStable)
            DotLabel(stringResource(R.string.pct_performance_short, s.performancePercent), c.statePerformance)
            if (showBridging && s.totalTransitions > 0) {
                DotLabel(stringResource(R.string.pct_bridges_short, s.transitionPercent), c.bridgeStable)
            }
        }
        Spacer(Modifier.height(14.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                if (showCategory) {
                    Pill(stringResource(piece.category.labelRes), piece.category.color())
                    Spacer(Modifier.height(6.dp))
                }
                if (next != null) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Rounded.Flag, null, tint = c.teal, modifier = Modifier.height(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text(
                            pluralStringResource(R.plurals.next_milestone_bars, next.barsNeeded, next.threshold, next.barsNeeded),
                            style = MaterialTheme.typography.labelMedium, color = c.textSecondary,
                            maxLines = 1, overflow = TextOverflow.Ellipsis,
                        )
                    }
                } else {
                    Text(stringResource(R.string.piece_fully_learned), style = MaterialTheme.typography.labelMedium, color = c.stateStable)
                }
            }
            Spacer(Modifier.width(10.dp))
            GlowButton(
                text = stringResource(R.string.action_practice),
                onClick = onPractice,
                icon = Icons.Rounded.PlayArrow,
                compact = true,
            )
        }
    }
}
