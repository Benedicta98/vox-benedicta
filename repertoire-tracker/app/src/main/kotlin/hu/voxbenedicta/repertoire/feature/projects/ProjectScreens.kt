package hu.voxbenedicta.repertoire.feature.projects

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.irz.ArtProject
import hu.voxbenedicta.repertoire.domain.irz.Perspective
import hu.voxbenedicta.repertoire.domain.irz.ProjectKind
import hu.voxbenedicta.repertoire.domain.irz.ProjectStatus
import hu.voxbenedicta.repertoire.domain.irz.ProjectStep
import hu.voxbenedicta.repertoire.feature.work.rememberWorks
import hu.voxbenedicta.repertoire.navigation.LeaveWhenGone
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.EmptyState
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.ProgressRing
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.components.SectionHeader
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.irz.ChipChoice
import hu.voxbenedicta.repertoire.ui.irz.IrzField
import hu.voxbenedicta.repertoire.ui.irz.IrzSheet
import hu.voxbenedicta.repertoire.ui.irz.QuietNote
import hu.voxbenedicta.repertoire.ui.irz.color
import hu.voxbenedicta.repertoire.ui.irz.icon
import hu.voxbenedicta.repertoire.ui.irz.labelRes
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.formatDate
import kotlinx.coroutines.launch

private val ProjectStatus.labelRes: Int get() = when (this) {
    ProjectStatus.ACTIVE -> R.string.project_active
    ProjectStatus.RESTING -> R.string.project_resting
    ProjectStatus.DONE -> R.string.project_done
}

/** Concerts, recordings, videos, own music: works gather here for a purpose, their progress stays theirs. */
@Composable
fun ProjectsScreen(navigator: Navigator) {
    val container = LocalAppContainer.current
    val c = Rt.colors
    val data by container.irzData.collectAsStateWithLifecycle()
    val overview by container.overview.collectAsStateWithLifecycle()
    val titles = remember(overview.pieces) { overview.pieces.associate { it.id to it.title } }
    var adding by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxSize()) {
        DetailTopBar(stringResource(R.string.projects_title), { navigator.back() }) { IconCircleButton(Icons.Rounded.Add, stringResource(R.string.project_new), { adding = true }, Modifier.testTag("project_add")) }
        val list = data.projects.sortedWith(compareBy({ it.status.ordinal }, { it.targetDay ?: Long.MAX_VALUE }, { -it.createdAt }))
        if (data.loaded && list.isEmpty()) Box(Modifier.fillMaxSize().padding(16.dp), contentAlignment = Alignment.Center) {
            EmptyState(RtIcons.Compass, stringResource(R.string.projects_empty_title), stringResource(R.string.projects_empty_text)) { GlowButton(stringResource(R.string.project_new), { adding = true }, icon = Icons.Rounded.Add) }
        } else LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            items(list, key = { it.id }) { p ->
                val steps = data.stepsOf(p.id)
                LayeredCard(Modifier.fillMaxWidth().testTag("project_${p.id}"), accent = if (p.status == ProjectStatus.ACTIVE) c.gold else c.outline, onClick = { navigator.project(p.id) }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(p.kind.icon, null, tint = if (p.status == ProjectStatus.ACTIVE) c.gold else c.textTertiary, modifier = Modifier.size(28.dp))
                        Spacer(Modifier.width(14.dp))
                        Column(Modifier.weight(1f)) {
                            Text(p.title, style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                            Text(listOfNotNull(stringResource(p.kind.labelRes), p.targetDay?.let { formatDate(it) }, if (p.status != ProjectStatus.ACTIVE) stringResource(p.status.labelRes) else null).joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                            Text(data.worksOf(p.id).mapNotNull { titles[it] }.joinToString(", "), style = MaterialTheme.typography.bodySmall, color = c.textTertiary, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        }
                        if (steps.isNotEmpty()) ProgressRing(steps.count { it.done } / steps.size.toFloat(), size = 42.dp, stroke = 4.dp) { Text("${steps.count { it.done }}/${steps.size}", style = MaterialTheme.typography.labelSmall, color = c.textPrimary) }
                    }
                }
            }
        }
    }
    if (adding) ProjectSheet(null, emptyList(), { adding = false }) { navigator.project(it) }
}

@Composable
fun ProjectScreen(projectId: Long, navigator: Navigator) {
    val container = LocalAppContainer.current
    val c = Rt.colors
    val data by container.irzData.collectAsStateWithLifecycle()
    val overview by container.overview.collectAsStateWithLifecycle()
    val works = rememberWorks()
    val p = data.projects.firstOrNull { it.id == projectId }
    LeaveWhenGone(data.loaded && p == null, navigator)
    if (p == null) return Box(Modifier.fillMaxSize())
    val ids = data.worksOf(p.id)
    val steps = data.stepsOf(p.id)
    var editing by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf(false) }
    var next by rememberSaveable { mutableStateOf("") }
    fun save(project: ArtProject = p, list: List<ProjectStep> = steps) { container.appScope.launch { container.grow { it.saveProject(project, ids, list) } } }

    Column(Modifier.fillMaxSize()) {
        DetailTopBar(p.title, { navigator.back() }, subtitle = stringResource(p.kind.labelRes)) { IconCircleButton(Icons.Rounded.Edit, stringResource(R.string.action_edit), { editing = true }, Modifier.testTag("project_edit")) }
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).testTag("project_screen").padding(16.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(18.dp)) {
            if (p.goal.isNotBlank() || p.targetDay != null) LayeredCard(Modifier.fillMaxWidth(), accent = c.gold) {
                p.targetDay?.let { day ->
                    val left = day - overview.todayDate.toEpochDay()
                    Text(formatDate(day), style = MaterialTheme.typography.titleLarge, color = c.gold)
                    if (left >= 0 && p.status == ProjectStatus.ACTIVE) Text(if (left == 0L) stringResource(R.string.project_today) else stringResource(R.string.project_days, left.toInt()), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary)
                }
                if (p.goal.isNotBlank()) Text(p.goal, style = MaterialTheme.typography.bodyLarge, color = c.textPrimary)
            }
            ChipChoice(ProjectStatus.entries, p.status, { stringResource(it.labelRes) }, { save(p.copy(status = it)) }, tag = "project_status")

            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                SectionHeader(stringResource(R.string.project_works))
                if (ids.isEmpty()) QuietNote(stringResource(R.string.project_works_empty))
                ids.mapNotNull { id -> works.firstOrNull { it.id == id } }.forEach { w ->
                    LayeredCard(Modifier.fillMaxWidth(), onClick = { navigator.openPiece(w.id) }) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(w.piece.composer, style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                                Text(w.piece.title, style = MaterialTheme.typography.titleMedium, color = c.textPrimary, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            }
                            SideLights(w.map)
                        }
                    }
                }
            }
            Column {
                SectionHeader(stringResource(R.string.project_steps))
                steps.forEach { s ->
                    Row(Modifier.fillMaxWidth().clickable { container.appScope.launch { container.irz.setStepDone(s.id, !s.done) } }, verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(s.done, { on -> container.appScope.launch { container.irz.setStepDone(s.id, on) } }, Modifier.testTag("project_step_${s.position}"))
                        Text(s.title, style = MaterialTheme.typography.bodyLarge, color = if (s.done) c.textTertiary else c.textPrimary, textDecoration = if (s.done) TextDecoration.LineThrough else null, modifier = Modifier.weight(1f))
                        IconCircleButton(Icons.Rounded.Close, stringResource(R.string.action_delete), { save(list = steps - s) }, size = 40.dp, filled = false, tint = c.textTertiary)
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IrzField(next, { next = it }, stringResource(R.string.project_step_new), Modifier.weight(1f).testTag("project_step_new"))
                    Spacer(Modifier.width(8.dp))
                    IconCircleButton(Icons.Rounded.Add, stringResource(R.string.project_step_new), { save(list = steps + ProjectStep(projectId = p.id, title = next)); next = "" }, Modifier.testTag("project_step_add"), enabled = next.isNotBlank())
                }
            }
            GhostButton(stringResource(R.string.project_delete), { deleting = true }, Modifier.fillMaxWidth(), color = c.danger, compact = true)
        }
    }
    if (editing) ProjectSheet(p, ids, { editing = false }) {}
    if (deleting) AlertDialog(
        onDismissRequest = { deleting = false }, title = { Text(stringResource(R.string.project_delete)) }, text = { Text(stringResource(R.string.project_delete_text)) },
        confirmButton = { TextButton({ deleting = false; container.appScope.launch { container.irz.deleteProject(p.id) } }) { Text(stringResource(R.string.action_delete), color = c.danger) } },
        dismissButton = { TextButton({ deleting = false }) { Text(stringResource(R.string.cancel)) } },
    )
}

/** The four sides of a work as four small moons. */
@Composable
fun SideLights(map: hu.voxbenedicta.repertoire.domain.irz.DevelopmentMap, modifier: Modifier = Modifier) {
    val c = Rt.colors
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Perspective.entries.forEach { p ->
            val color = p.color(c)
            val name = stringResource(p.labelRes)
            ProgressRing(map.light(p), size = 30.dp, stroke = 3.dp, color = color) { Icon(p.icon, name, tint = color.copy(alpha = 0.5f + 0.5f * map.light(p)), modifier = Modifier.size(15.dp)) }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProjectSheet(project: ArtProject?, chosen: List<Long>, onDismiss: () -> Unit, onSaved: (Long) -> Unit) {
    val container = LocalAppContainer.current
    val c = Rt.colors
    val overview by container.overview.collectAsStateWithLifecycle()
    val data by container.irzData.collectAsStateWithLifecycle()
    var kind by rememberSaveable { mutableStateOf(project?.kind ?: ProjectKind.CONCERT) }
    var title by rememberSaveable { mutableStateOf(project?.title.orEmpty()) }
    var goal by rememberSaveable { mutableStateOf(project?.goal.orEmpty()) }
    var day by rememberSaveable { mutableStateOf(project?.targetDay) }
    var works by rememberSaveable { mutableStateOf(chosen) }
    var picking by remember { mutableStateOf(false) }
    IrzSheet(stringResource(if (project == null) R.string.project_new else R.string.project_edit), onDismiss) {
        ChipChoice(ProjectKind.entries, kind, { stringResource(it.labelRes) }, { kind = it }, icon = { it.icon }, tag = "project_kind")
        IrzField(title, { title = it }, stringResource(R.string.project_name), Modifier.testTag("project_name"))
        IrzField(goal, { goal = it }, stringResource(R.string.project_goal), lines = 2, placeholder = stringResource(R.string.project_goal_hint))
        Row(verticalAlignment = Alignment.CenterVertically) {
            RtChip(day?.let { formatDate(it) } ?: stringResource(R.string.project_no_date), day != null, { picking = true })
            if (day != null) IconCircleButton(Icons.Rounded.Close, stringResource(R.string.project_no_date), { day = null }, size = 40.dp, filled = false)
        }
        Text(stringResource(R.string.project_works), style = MaterialTheme.typography.labelLarge, color = c.textSecondary)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            overview.pieces.filter { !it.archived || it.id in works }.forEach { p -> RtChip(p.title, p.id in works, { works = if (p.id in works) works - p.id else works + p.id }, modifier = Modifier.testTag("project_work_${p.id}")) }
        }
        GlowButton(stringResource(R.string.action_save), {
            val steps = project?.let { data.stepsOf(it.id) }.orEmpty()
            container.appScope.launch {
                val out = container.grow { it.saveProject((project ?: ArtProject(title = "")).copy(kind = kind, title = title, goal = goal, targetDay = day), works, steps) }
                kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Main) { onSaved(out.id) }
            }
            onDismiss()
        }, Modifier.fillMaxWidth().testTag("project_save"), enabled = title.isNotBlank())
    }
    if (picking) {
        val state = rememberDatePickerState(initialSelectedDateMillis = (day ?: overview.todayDate.toEpochDay()) * 86_400_000L)
        DatePickerDialog({ picking = false }, confirmButton = { TextButton({ day = state.selectedDateMillis?.let { it / 86_400_000L }; picking = false }) { Text(stringResource(R.string.ok)) } }, dismissButton = { TextButton({ picking = false }) { Text(stringResource(R.string.cancel)) } }) { DatePicker(state) }
    }
}
