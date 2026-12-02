package hu.voxbenedicta.repertoire.feature.engage

import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import hu.voxbenedicta.repertoire.ui.universe.glassRelic
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.ConstellationCanvas
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.EmptyState
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.constellationOf
import hu.voxbenedicta.repertoire.ui.theme.Rt

/**
 * The evolving musical world: every piece is a constellation. Documented bars light its
 * stars, stable transitions become bridges, completed pieces receive a monument.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun WorldScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    val pieces = overview.pieces.filter { !it.archived }
    val litStars = pieces.sumOf { p -> constellationOf(p).count { it.level > 0.01f } }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            DetailTopBar(
                stringResource(R.string.world_title), onBack = { navigator.back() },
                subtitle = pluralStringResource(R.plurals.world_summary, pieces.size, pieces.size, litStars),
            )
        }
        item { Text(stringResource(R.string.world_text), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, modifier = Modifier.padding(horizontal = 20.dp)) }
        if (pieces.isNotEmpty()) {
            item {
                hu.voxbenedicta.repertoire.ui.components.GlowButton(
                    stringResource(R.string.world_open_universe), onClick = { navigator.universe() },
                    icon = hu.voxbenedicta.repertoire.ui.cosmos.RtIcons.Universe, modifier = Modifier.padding(horizontal = 16.dp).fillMaxWidth(),
                )
            }
        }
        if (pieces.isEmpty()) {
            item { EmptyState(Icons.Rounded.Public, stringResource(R.string.world_empty_title), stringResource(R.string.world_empty_text), Modifier.padding(horizontal = 16.dp)) }
        }
        items(pieces.chunked(2), key = { row -> row.joinToString { it.id.toString() } }) { row ->
            Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                row.forEach { p -> ConstellationCard(p, Modifier.weight(1f), onShow = { navigator.universe(p.id) }) { navigator.openPiece(p.id) } }
                if (row.size == 1) Spacer(Modifier.weight(1f))
            }
        }
        if (pieces.isNotEmpty()) {
            item {
                FlowRow(Modifier.padding(horizontal = 20.dp), horizontalArrangement = Arrangement.spacedBy(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    LegendDot(c.outlineStrong, stringResource(R.string.state_not_started))
                    LegendDot(c.stateLearning, stringResource(R.string.state_learning))
                    LegendDot(c.stateLearned, stringResource(R.string.state_learned))
                    LegendDot(c.stateStable, stringResource(R.string.state_stable))
                    LegendDot(c.statePerformance, stringResource(R.string.state_performance))
                    LegendDot(c.bridgeStable, stringResource(R.string.world_bridge))
                }
            }
        }
    }
}

@Composable
fun ConstellationCard(p: Piece, modifier: Modifier = Modifier, onShow: (() -> Unit)? = null, onClick: () -> Unit) {
    val c = Rt.colors
    val era = hu.voxbenedicta.repertoire.ui.universe.UniversePalette.eraColor(p.era ?: hu.voxbenedicta.repertoire.domain.engage.Era.suggestFor(p.composer))
    Column(
        modifier
            .glassRelic(16.dp, accent = if (p.stats.isFullyLearned) c.gold else era)
            .clickable(onClick = onClick)
            .padding(10.dp),
    ) {
        Box {
            hu.voxbenedicta.repertoire.ui.universe.ConstellationPorthole(p, Modifier.fillMaxWidth().aspectRatio(1f))
            if (onShow != null) {
                hu.voxbenedicta.repertoire.ui.components.IconCircleButton(
                    hu.voxbenedicta.repertoire.ui.cosmos.RtIcons.Constellation, stringResource(R.string.universe_show), onShow,
                    size = 32.dp, filled = false, tint = c.gold, modifier = Modifier.align(androidx.compose.ui.Alignment.TopEnd),
                )
            }
        }
        Spacer(Modifier.height(8.dp))
        FitText(p.composer.uppercase(), hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle, c.gold, maxLines = 1)
        FitText(p.fullTitle, MaterialTheme.typography.labelLarge, c.textPrimary, maxLines = 2, minScale = 0.8f)
        Text(stringResource(R.string.world_percent, p.stats.learnedPercent), style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
    }
}

@Composable
private fun LegendDot(color: Color, label: String) {
    val c = Rt.colors
    Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
        Box(Modifier.size(9.dp).clip(CircleShape).background(color))
        Spacer(Modifier.width(5.dp))
        Text(label, style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
    }
}
