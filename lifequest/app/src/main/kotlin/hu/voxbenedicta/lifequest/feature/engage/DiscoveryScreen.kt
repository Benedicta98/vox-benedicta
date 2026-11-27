package hu.voxbenedicta.lifequest.feature.engage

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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.SwapHoriz
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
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
import hu.voxbenedicta.lifequest.LifeState
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.engage.DiscoveryIdea
import hu.voxbenedicta.lifequest.domain.engage.LifeDiscovery
import hu.voxbenedicta.lifequest.domain.engage.SessionOrigin
import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.navigation.LocalCompleter
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.ui.components.AdaptiveRow
import hu.voxbenedicta.lifequest.ui.components.DetailTopBar
import hu.voxbenedicta.lifequest.ui.components.EmptyState
import hu.voxbenedicta.lifequest.ui.components.FitText
import hu.voxbenedicta.lifequest.ui.components.GhostButton
import hu.voxbenedicta.lifequest.ui.components.GlowButton
import hu.voxbenedicta.lifequest.ui.components.HexBadge
import hu.voxbenedicta.lifequest.ui.components.IconCircleButton
import hu.voxbenedicta.lifequest.ui.components.LayeredCard
import hu.voxbenedicta.lifequest.ui.components.Pill
import hu.voxbenedicta.lifequest.ui.theme.EyebrowStyle
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.labelRes

/**
 * Discovery mode: short, easy-to-start ideas whose only purpose is curiosity. Every idea can
 * be started, swapped or set aside — none of them is a task.
 */
@Composable
fun DiscoveryScreen(navigator: Navigator, surpriseOnOpen: Boolean = false) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val completer = LocalCompleter.current
    val state by container.state.collectAsStateWithLifecycle()
    val time = container.time
    var seed by rememberSaveable { mutableLongStateOf(time.now() / (3 * 3_600_000L)) }
    var excluded by rememberSaveable { mutableStateOf(emptyList<String>()) }
    var hiddenKinds by rememberSaveable { mutableStateOf(emptyList<String>()) }
    var surprise by remember { mutableStateOf<DiscoveryIdea?>(null) }
    val ideas = remember(state.quests, state.completions, seed, excluded, hiddenKinds) {
        LifeDiscovery.ideas(state.quests, state.completions, state.branches, state.projects, state.lastBranchDay, state.today, seed, excluded.toSet())
            .filter { it.kind.name !in hiddenKinds }
    }

    fun newSurprise() {
        surprise = LifeDiscovery.surprise(
            state.quests, state.completions, state.branches, state.projects, state.lastBranchDay, state.today, time.now(),
            excluded.toSet() + setOfNotNull(surprise?.key),
        )
    }

    var surprisedOnce by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(state.loaded) {
        if (surpriseOnOpen && !surprisedOnce && state.loaded) {
            surprisedOnce = true
            newSurprise()
        }
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { DetailTopBar(stringResource(R.string.discovery_title), onBack = { navigator.back() }, subtitle = stringResource(R.string.discovery_eyebrow)) }
        item { Text(stringResource(R.string.discovery_text), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, modifier = Modifier.padding(horizontal = 20.dp)) }
        if (state.quests.none { !it.archived }) {
            item {
                EmptyState(Icons.Rounded.Explore, stringResource(R.string.discovery_empty_title), stringResource(R.string.discovery_empty_text), Modifier.padding(horizontal = 16.dp)) {
                    GlowButton(stringResource(R.string.action_new_quest), onClick = { navigator.editQuest() })
                }
            }
            return@LazyColumn
        }
        item {
            GlowButton(
                stringResource(R.string.surprise_me), onClick = ::newSurprise, icon = Icons.Rounded.AutoAwesome,
                color = c.teal, modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp).testTag("surprise"),
            )
        }
        surprise?.let { s ->
            val q = state.questById[s.questId]
            if (q != null) {
                item(key = "surprise") {
                    IdeaCard(
                        s, q, state, highlight = true,
                        onStart = { navigator.flow(container, q.id, s.tier, SessionOrigin.SURPRISE) },
                        onDone = { completer.complete(q.id, s.tier, origin = SessionOrigin.SURPRISE) },
                        onSwap = ::newSurprise,
                        onDismiss = { excluded = excluded + s.key; surprise = null },
                        modifier = Modifier.padding(horizontal = 16.dp),
                    )
                }
            }
        }
        if (ideas.isEmpty() && surprise == null) {
            item { Text(stringResource(R.string.discovery_all_done), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, modifier = Modifier.padding(horizontal = 20.dp)) }
        }
        // The surprise is never shown twice.
        items(ideas.filter { it.key != surprise?.key }, key = { it.key }) { idea ->
            val q = state.questById[idea.questId] ?: return@items
            IdeaCard(
                idea, q, state, highlight = false,
                onStart = { navigator.flow(container, q.id, idea.tier, SessionOrigin.DISCOVERY) },
                onDone = { completer.complete(q.id, idea.tier, origin = SessionOrigin.DISCOVERY) },
                onSwap = { excluded = excluded + idea.key; seed += 1 },
                onDismiss = { hiddenKinds = hiddenKinds + idea.kind.name },
                modifier = Modifier.padding(horizontal = 16.dp),
            )
        }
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

@Composable
fun IdeaCard(
    idea: DiscoveryIdea,
    quest: Quest,
    state: LifeState,
    highlight: Boolean,
    onStart: () -> Unit,
    onDone: () -> Unit,
    onSwap: () -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = Rt.colors
    val color = idea.kind.color(c)
    val branch = quest.branchId?.let { state.branchById[it] }
    LayeredCard(modifier.fillMaxWidth().testTag("idea_${idea.kind.name}"), accent = color, elevation = if (highlight) 10.dp else 4.dp) {
        if (highlight) {
            Text(stringResource(R.string.surprise_eyebrow).uppercase(), style = EyebrowStyle, color = color)
            Spacer(Modifier.height(6.dp))
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            HexBadge(idea.kind.icon, color, size = 44.dp)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                FitText(stringResource(idea.kind.labelRes), MaterialTheme.typography.titleMedium, c.textPrimary, maxLines = 2)
                FitText(listOfNotNull(quest.title, branch?.name).joinToString(" · "), MaterialTheme.typography.labelMedium, c.textSecondary, maxLines = 2, minScale = 0.85f)
            }
        }
        Spacer(Modifier.height(8.dp))
        Text(stringResource(idea.kind.textRes), style = MaterialTheme.typography.bodyMedium, color = c.textPrimary)
        Spacer(Modifier.height(8.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Pill(stringResource(idea.tier.labelRes), c.gold)
            Spacer(Modifier.width(6.dp))
            Pill(minutesText(idea.minutes), c.teal)
            Spacer(Modifier.weight(1f))
            IconCircleButton(Icons.Rounded.SwapHoriz, stringResource(R.string.idea_swap), onSwap, size = 38.dp, filled = false)
            Spacer(Modifier.width(6.dp))
            IconCircleButton(Icons.Rounded.Close, stringResource(R.string.idea_not_now), onDismiss, size = 38.dp, filled = false, tint = c.textTertiary)
        }
        Spacer(Modifier.height(10.dp))
        AdaptiveRow(Modifier.fillMaxWidth(), spacing = 8.dp) {
            GlowButton(stringResource(R.string.idea_start), onClick = onStart, icon = Icons.Rounded.PlayArrow, color = color, compact = true)
            GhostButton(stringResource(R.string.rec_done), onClick = onDone, icon = Icons.Rounded.Check, compact = true)
        }
    }
}
