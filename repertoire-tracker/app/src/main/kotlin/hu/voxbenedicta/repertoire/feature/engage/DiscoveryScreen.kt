package hu.voxbenedicta.repertoire.feature.engage

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.SwapHoriz
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.engage.DiscoveryEngine
import hu.voxbenedicta.repertoire.domain.engage.DiscoveryIdea
import hu.voxbenedicta.repertoire.domain.engage.SessionOrigin
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.EmptyState
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.Pill
import hu.voxbenedicta.repertoire.ui.theme.Rt

/**
 * Discovery mode: short, easy-to-start musical ideas whose purpose is curiosity. Every
 * idea can be started, swapped for another or set aside.
 */
@Composable
fun DiscoveryScreen(navigator: Navigator, surpriseOnOpen: Boolean = false) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    val time = container.time
    var seed by rememberSaveable { mutableLongStateOf(time.now() / (3 * 3_600_000L)) }
    var excluded by rememberSaveable { mutableStateOf(emptyList<String>()) }
    var hiddenKinds by rememberSaveable { mutableStateOf(emptyList<String>()) }
    var surprise by remember { mutableStateOf<DiscoveryIdea?>(null) }
    val today = overview.todayDate.toEpochDay()
    val dayOf: (Long) -> Long = { time.dayOf(it).toEpochDay() }
    val ideas = remember(overview.pieces, seed, excluded, hiddenKinds) {
        DiscoveryEngine.ideas(overview.pieces, today, dayOf, overview.settings.bridgingEnabled, seed, excluded.toSet())
            .filter { it.kind.name !in hiddenKinds }
    }
    val byId = overview.pieces.associateBy { it.id }

    fun newSurprise() {
        surprise = DiscoveryEngine.surprise(overview.pieces, today, dayOf, overview.settings.bridgingEnabled, time.now(), excluded.toSet() + setOfNotNull(surprise?.key))
    }

    var surprisedOnce by rememberSaveable { mutableStateOf(false) }
    androidx.compose.runtime.LaunchedEffect(overview.loaded) {
        if (surpriseOnOpen && !surprisedOnce && overview.loaded) {
            surprisedOnce = true
            newSurprise()
        }
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { DetailTopBar(stringResource(R.string.discovery_title), onBack = { navigator.back() }, subtitle = stringResource(R.string.discovery_eyebrow)) }
        item {
            Text(
                stringResource(R.string.discovery_text), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary,
                modifier = Modifier.padding(horizontal = 20.dp),
            )
        }
        if (overview.pieces.none { !it.archived }) {
            item { EmptyState(Icons.Rounded.Explore, stringResource(R.string.discovery_empty_title), stringResource(R.string.discovery_empty_text), Modifier.padding(horizontal = 16.dp)) }
            item { MusicDiscoveryLink(onClick = { navigator.musicDiscovery() }, modifier = Modifier.padding(horizontal = 16.dp)) }
            return@LazyColumn
        }
        item {
            GlowButton(
                stringResource(R.string.surprise_me), onClick = ::newSurprise, icon = Icons.Rounded.AutoAwesome,
                color = c.teal, modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp).testTag("surprise"),
            )
        }
        surprise?.let { s ->
            val p = byId[s.pieceId]
            if (p != null) {
                item(key = "surprise") {
                    IdeaCard(
                        s, p, highlight = true,
                        onStart = { navigator.flow(p.id, s.range, SessionOrigin.SURPRISE) },
                        onSwap = ::newSurprise,
                        onDismiss = { excluded = excluded + s.key; surprise = null },
                        modifier = Modifier.padding(horizontal = 16.dp),
                    )
                }
            }
        }
        items(ideas, key = { it.key }) { idea ->
            val p = byId[idea.pieceId] ?: return@items
            IdeaCard(
                idea, p, highlight = false,
                onStart = { navigator.flow(p.id, idea.range, SessionOrigin.DISCOVERY) },
                onSwap = { excluded = excluded + idea.key; seed += 1 },
                onDismiss = { hiddenKinds = hiddenKinds + idea.kind.name },
                modifier = Modifier.padding(horizontal = 16.dp),
            )
        }
        item { MusicDiscoveryLink(onClick = { navigator.musicDiscovery() }, modifier = Modifier.padding(horizontal = 16.dp)) }
        if (hiddenKinds.isNotEmpty() || excluded.isNotEmpty()) {
            item {
                Text(
                    stringResource(R.string.discovery_reset), style = MaterialTheme.typography.labelLarge, color = c.teal,
                    modifier = Modifier.padding(horizontal = 20.dp).clickable { hiddenKinds = emptyList(); excluded = emptyList() },
                )
            }
        }
    }
}

/** Practice ideas stay within the repertoire; new music is found in Music Discovery. */
@Composable
private fun MusicDiscoveryLink(onClick: () -> Unit, modifier: Modifier = Modifier) {
    val c = Rt.colors
    LayeredCard(modifier.fillMaxWidth().testTag("ideas_music_discovery"), accent = c.teal, onClick = onClick, elevation = 4.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            androidx.compose.material3.Icon(hu.voxbenedicta.repertoire.ui.cosmos.RtIcons.Compass, null, tint = c.teal, modifier = Modifier.size(34.dp))
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                hu.voxbenedicta.repertoire.ui.charts.EngravedHeading(stringResource(R.string.ideas_music_title), style = MaterialTheme.typography.titleMedium.copy(fontFamily = hu.voxbenedicta.repertoire.ui.theme.Cinzel))
                Text(stringResource(R.string.ideas_music_text), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
            }
            androidx.compose.material3.Icon(androidx.compose.material.icons.Icons.AutoMirrored.Rounded.KeyboardArrowRight, null, tint = c.textSecondary)
        }
    }
}

@Composable
fun IdeaCard(
    idea: DiscoveryIdea,
    piece: Piece,
    highlight: Boolean,
    onStart: () -> Unit,
    onSwap: () -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = Rt.colors
    val color = idea.kind.color(c)
    LayeredCard(modifier.fillMaxWidth(), accent = color, elevation = if (highlight) 10.dp else 4.dp) {
        if (highlight) {
            Text(stringResource(R.string.surprise_eyebrow).uppercase(), style = hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle, color = color)
            Spacer(Modifier.height(6.dp))
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            hu.voxbenedicta.repertoire.ui.components.HexIcon(idea.kind.icon, color, size = 44.dp)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                FitText(stringResource(idea.kind.titleRes), MaterialTheme.typography.titleMedium, c.textPrimary, maxLines = 2)
                FitText("${piece.composer} · ${piece.fullTitle}", MaterialTheme.typography.labelMedium, c.textSecondary, maxLines = 2, minScale = 0.85f)
            }
        }
        Spacer(Modifier.height(8.dp))
        Text(stringResource(idea.kind.textRes, rangeText(idea.range)), style = MaterialTheme.typography.bodyMedium, color = c.textPrimary)
        Spacer(Modifier.height(8.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Pill(minutesText(idea.minutes), c.teal)
            Spacer(Modifier.weight(1f))
            IconCircleButton(Icons.Rounded.SwapHoriz, stringResource(R.string.idea_swap), onSwap, size = 38.dp, filled = false)
            Spacer(Modifier.width(6.dp))
            IconCircleButton(Icons.Rounded.Close, stringResource(R.string.idea_not_now), onDismiss, size = 38.dp, filled = false, tint = c.textTertiary)
        }
        Spacer(Modifier.height(10.dp))
        GlowButton(stringResource(R.string.idea_start), onClick = onStart, icon = Icons.Rounded.PlayArrow, color = color, modifier = Modifier.fillMaxWidth())
    }
}
