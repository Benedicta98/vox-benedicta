package hu.voxbenedicta.lifequest.feature.quests

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.Inventory2
import androidx.compose.material.icons.rounded.Repeat
import androidx.compose.material.icons.rounded.Shuffle
import androidx.compose.material.icons.rounded.TrackChanges
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.lifequest.LifeState
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.habit.HabitChains
import hu.voxbenedicta.lifequest.domain.model.ProjectStatus
import hu.voxbenedicta.lifequest.domain.model.QuestKind
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.ui.components.EmptyState
import hu.voxbenedicta.lifequest.ui.components.GhostButton
import hu.voxbenedicta.lifequest.ui.components.GlowButton
import hu.voxbenedicta.lifequest.ui.components.LayeredCard
import hu.voxbenedicta.lifequest.ui.components.Pill
import hu.voxbenedicta.lifequest.ui.components.ProgressRing
import hu.voxbenedicta.lifequest.ui.components.RtChip
import hu.voxbenedicta.lifequest.ui.components.ScreenTitle
import hu.voxbenedicta.lifequest.ui.components.Segmented
import hu.voxbenedicta.lifequest.ui.theme.EyebrowStyle
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.ui.theme.labelRes

private enum class QuestTab { QUESTS, HABITS, PROJECTS }

@Composable
fun QuestsScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    var tab by rememberSaveable { mutableStateOf(QuestTab.QUESTS) }
    var kindFilter by rememberSaveable { mutableStateOf<String?>(null) }
    var showArchived by rememberSaveable { mutableStateOf(false) }
    var addMenu by remember { mutableStateOf(false) }

    Box(Modifier.fillMaxSize()) {
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 96.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item {
                ScreenTitle(stringResource(R.string.nav_quests), eyebrow = stringResource(R.string.quests_eyebrow)) {
                    GhostButton(stringResource(R.string.interleave_short), onClick = navigator::interleave, icon = Icons.Rounded.Shuffle, compact = true)
                }
            }
            item {
                Segmented(
                    QuestTab.entries, tab,
                    label = { stringResource(when (it) { QuestTab.QUESTS -> R.string.tab_quests; QuestTab.HABITS -> R.string.tab_habits; QuestTab.PROJECTS -> R.string.tab_projects }) },
                    onSelect = { tab = it }, modifier = Modifier.padding(horizontal = 16.dp),
                )
            }
            when (tab) {
                QuestTab.QUESTS -> {
                    item {
                        LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            item { RtChip(stringResource(R.string.filter_all), kindFilter == null && !showArchived, { kindFilter = null; showArchived = false }) }
                            items(QuestKind.entries.filter { it != QuestKind.HABIT }) { k ->
                                RtChip(stringResource(k.labelRes), kindFilter == k.name, { kindFilter = k.name; showArchived = false })
                            }
                            item { RtChip(stringResource(R.string.archived), showArchived, { showArchived = !showArchived; kindFilter = null }, color = c.textTertiary, icon = Icons.Rounded.Inventory2) }
                        }
                    }
                    val list = state.quests.filter { !it.isHabit && it.archived == showArchived && (kindFilter == null || it.kind.name == kindFilter) }
                    if (list.isEmpty()) item { EmptyState(Icons.Rounded.TrackChanges, stringResource(R.string.quests_empty_title), stringResource(R.string.quests_empty_text), Modifier.padding(horizontal = 16.dp)) }
                    items(list, key = { it.id }) { q -> QuestCard(q, state, onOpen = { navigator.quest(q.id) }, modifier = Modifier.padding(horizontal = 16.dp)) }
                }
                QuestTab.HABITS -> {
                    val chains = HabitChains.build(state.quests)
                    if (chains.isEmpty()) item { EmptyState(Icons.Rounded.Repeat, stringResource(R.string.habits_empty_title), stringResource(R.string.habits_empty_text), Modifier.padding(horizontal = 16.dp)) }
                    chains.forEach { chain ->
                        if (chain.habits.size > 1 || chain.trigger.isNotBlank()) {
                            item(key = "chain-${chain.habits.first().id}") { ChainStrip(chain.trigger, chain.habits.map { it.title }, state, chain.habits.map { it.branchId }) }
                        }
                        items(chain.habits, key = { "h${it.id}" }) { h -> QuestCard(h, state, onOpen = { navigator.quest(h.id) }, modifier = Modifier.padding(horizontal = 16.dp)) }
                    }
                    val archived = state.quests.filter { it.isHabit && it.archived }
                    if (archived.isNotEmpty()) {
                        item { Text(stringResource(R.string.archived).uppercase(), style = EyebrowStyle, color = c.textTertiary, modifier = Modifier.padding(horizontal = 20.dp)) }
                        items(archived, key = { "ah${it.id}" }) { h -> QuestCard(h, state, onOpen = { navigator.quest(h.id) }, modifier = Modifier.padding(horizontal = 16.dp), compact = true) }
                    }
                }
                QuestTab.PROJECTS -> {
                    if (state.projects.isEmpty()) item { EmptyState(Icons.Rounded.Flag, stringResource(R.string.projects_empty_title), stringResource(R.string.projects_empty_text), Modifier.padding(horizontal = 16.dp)) }
                    ProjectStatus.entries.forEach { st ->
                        val ps = state.projects.filter { it.status == st }
                        if (ps.isNotEmpty()) {
                            item { Text(stringResource(st.labelRes).uppercase(), style = EyebrowStyle, color = c.gold, modifier = Modifier.padding(horizontal = 20.dp, vertical = 2.dp)) }
                            items(ps, key = { "p${it.id}" }) { p -> ProjectRow(p, state, onOpen = { navigator.project(p.id) }) }
                        }
                    }
                }
            }
        }
        Box(Modifier.align(if (Rt.prefs.leftHanded) Alignment.BottomStart else Alignment.BottomEnd).padding(20.dp)) {
            GlowButton(stringResource(R.string.action_new), onClick = { addMenu = true }, icon = Icons.Rounded.Add)
            DropdownMenu(addMenu, onDismissRequest = { addMenu = false }) {
                DropdownMenuItem(text = { Text(stringResource(R.string.new_quest)) }, leadingIcon = { Icon(Icons.Rounded.TrackChanges, null) }, onClick = { addMenu = false; navigator.editQuest() })
                DropdownMenuItem(text = { Text(stringResource(R.string.new_habit)) }, leadingIcon = { Icon(Icons.Rounded.Repeat, null) }, onClick = { addMenu = false; navigator.editQuest(kind = QuestKind.HABIT) })
                DropdownMenuItem(text = { Text(stringResource(R.string.new_project)) }, leadingIcon = { Icon(Icons.Rounded.Flag, null) }, onClick = { addMenu = false; navigator.editProject() })
            }
        }
    }
}

/** A habit stack drawn as a chain of linked rings: trigger → habit → habit. */
@Composable
fun ChainStrip(trigger: String, titles: List<String>, state: LifeState, branchIds: List<Long?>) {
    val c = Rt.colors
    LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
        if (trigger.isNotBlank()) {
            item { Pill(trigger, c.textSecondary) }
            item { Link(c.outlineStrong) }
        }
        items(titles.size) { i ->
            val col = branchIds[i]?.let { state.branchById[it] }?.let { c.branchColor(it.hue) } ?: c.gold
            if (i > 0) Link(col)
            Pill(titles[i], col)
        }
    }
}

@Composable
private fun Link(color: androidx.compose.ui.graphics.Color) {
    Canvas(Modifier.size(width = 26.dp, height = 12.dp)) {
        drawLine(color, Offset(0f, size.height / 2), Offset(size.width, size.height / 2), strokeWidth = 3.dp.toPx(), cap = StrokeCap.Round)
        drawCircle(color, 3.5.dp.toPx(), Offset(size.width, size.height / 2))
    }
}

@Composable
fun ProjectRow(p: hu.voxbenedicta.lifequest.domain.model.Project, state: LifeState, onOpen: () -> Unit) {
    val c = Rt.colors
    val prog = state.projectProgress(p)
    val b = p.branchId?.let { state.branchById[it] }
    val col = b?.let { c.branchColor(it.hue) } ?: c.gold
    LayeredCard(Modifier.fillMaxWidth().padding(horizontal = 16.dp), accent = col, onClick = onOpen) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            ProgressRing(prog.fraction, size = 60.dp, stroke = 6.dp, color = col) { Text("${prog.percent}%", style = MaterialTheme.typography.labelLarge, color = c.textPrimary) }
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(p.title, style = MaterialTheme.typography.titleMedium, color = c.textPrimary, maxLines = 2, overflow = TextOverflow.Ellipsis)
                b?.let { Text(it.name, style = MaterialTheme.typography.labelSmall, color = c.textTertiary) }
                Spacer(Modifier.height(2.dp))
                Text(
                    stringResource(R.string.project_summary, prog.subtasksDone, prog.subtasksTotal, prog.milestonesDone, prog.milestonesTotal),
                    style = MaterialTheme.typography.labelMedium, color = c.textSecondary,
                )
            }
        }
    }
}

