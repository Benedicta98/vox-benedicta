package hu.voxbenedicta.lifequest.feature.engage

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.MenuBook
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.lifequest.AppContainer
import hu.voxbenedicta.lifequest.LifeState
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.engage.ExperienceKind
import hu.voxbenedicta.lifequest.domain.engage.JournalTarget
import hu.voxbenedicta.lifequest.domain.engage.LifeExperience
import hu.voxbenedicta.lifequest.domain.engage.PersonalJournal
import hu.voxbenedicta.lifequest.domain.engage.Reflection
import hu.voxbenedicta.lifequest.domain.engage.ReflectionTag
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.ui.celebration.Celebration
import hu.voxbenedicta.lifequest.ui.components.DetailTopBar
import hu.voxbenedicta.lifequest.ui.components.EmptyState
import hu.voxbenedicta.lifequest.ui.components.FitText
import hu.voxbenedicta.lifequest.ui.components.GhostButton
import hu.voxbenedicta.lifequest.ui.components.GlowButton
import hu.voxbenedicta.lifequest.ui.components.HexBadge
import hu.voxbenedicta.lifequest.ui.components.IconCircleButton
import hu.voxbenedicta.lifequest.ui.components.LayeredCard
import hu.voxbenedicta.lifequest.ui.components.Pill
import hu.voxbenedicta.lifequest.ui.components.RtChip
import hu.voxbenedicta.lifequest.ui.theme.EyebrowStyle
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.util.formatDate
import hu.voxbenedicta.lifequest.util.formatDateMillis
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.ZoneOffset

/**
 * The personal "why" of a quest or project: why it matters, what I love in it, what it gives
 * me. Entirely optional, never rated, never required for anything.
 */
@Composable
fun PersonalJournalCard(target: JournalTarget, targetId: Long, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val scope = rememberCoroutineScope()
    val loading = remember { PersonalJournal(target, -1) }
    val journal by remember(target, targetId) { container.repo.journal(target, targetId) }.collectAsStateWithLifecycle(loading)
    var why by rememberSaveable(target, targetId) { mutableStateOf<String?>(null) }
    var love by rememberSaveable(target, targetId) { mutableStateOf<String?>(null) }
    var feel by rememberSaveable(target, targetId) { mutableStateOf<String?>(null) }
    var saved by remember { mutableStateOf(false) }
    var open by rememberSaveable(target, targetId) { mutableStateOf(false) }
    LaunchedEffect(journal) {
        if (journal === loading) return@LaunchedEffect
        if (why == null) why = journal?.why.orEmpty()
        if (love == null) love = journal?.love.orEmpty()
        if (feel == null) feel = journal?.experience.orEmpty()
    }
    val fieldColors = OutlinedTextFieldDefaults.colors(focusedBorderColor = c.gold, unfocusedBorderColor = c.outlineStrong, focusedLabelColor = c.gold)
    val hasContent = journal?.let { it !== loading && !it.isEmpty } == true
    LayeredCard(modifier.fillMaxWidth().testTag("journal_card"), accent = c.gold, onClick = if (open) null else ({ open = true })) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.AutoMirrored.Rounded.MenuBook, null, tint = c.gold, modifier = Modifier.size(20.dp))
            Spacer(Modifier.width(8.dp))
            Text(stringResource(R.string.journal_title).uppercase(), style = EyebrowStyle, color = c.gold, modifier = Modifier.weight(1f))
        }
        Spacer(Modifier.height(6.dp))
        if (!open) {
            val preview = journal?.takeIf { it !== loading }?.let { j -> listOf(j.why, j.love, j.experience).firstOrNull { it.isNotBlank() } }
            Text(preview ?: stringResource(R.string.journal_intro), style = MaterialTheme.typography.bodyMedium, color = if (hasContent) c.textPrimary else c.textSecondary, maxLines = 3)
            Spacer(Modifier.height(4.dp))
            Text(stringResource(if (hasContent) R.string.journal_open else R.string.journal_start), style = MaterialTheme.typography.labelLarge, color = c.gold)
            return@LayeredCard
        }
        Text(stringResource(R.string.journal_intro), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
        Spacer(Modifier.height(10.dp))
        OutlinedTextField(why.orEmpty(), { why = it.take(1000); saved = false }, label = { Text(stringResource(R.string.journal_why)) }, colors = fieldColors, modifier = Modifier.fillMaxWidth().testTag("journal_why"))
        Spacer(Modifier.height(8.dp))
        OutlinedTextField(love.orEmpty(), { love = it.take(1000); saved = false }, label = { Text(stringResource(R.string.journal_love)) }, colors = fieldColors, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(8.dp))
        OutlinedTextField(feel.orEmpty(), { feel = it.take(1000); saved = false }, label = { Text(stringResource(R.string.journal_experience)) }, colors = fieldColors, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(10.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            GlowButton(stringResource(R.string.action_save), onClick = {
                scope.launch {
                    container.repo.saveJournal(PersonalJournal(target, targetId, why.orEmpty(), love.orEmpty(), feel.orEmpty()))
                    saved = true
                }
            }, icon = Icons.Rounded.Check, compact = true, modifier = Modifier.testTag("journal_save"))
            if (saved) {
                Spacer(Modifier.width(10.dp))
                Text(stringResource(R.string.journal_saved), style = MaterialTheme.typography.labelMedium, color = c.stateStable)
            }
        }
    }
}

/** "Saját napló": the personal whys, the reflections and the shared moments in one place. */
@Composable
fun MyJournalScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val scope = rememberCoroutineScope()
    val state by container.state.collectAsStateWithLifecycle()
    val journals by container.repo.journals.collectAsStateWithLifecycle(emptyList())
    val reflections by container.repo.reflections.collectAsStateWithLifecycle(emptyList())
    var noteOpen by remember { mutableStateOf(false) }
    val pad = Modifier.padding(horizontal = 16.dp)
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { DetailTopBar(stringResource(R.string.my_journal_title), onBack = { navigator.back() }, subtitle = stringResource(R.string.my_journal_eyebrow)) }
        item { Text(stringResource(R.string.my_journal_text), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, modifier = Modifier.padding(horizontal = 20.dp)) }
        item {
            @OptIn(ExperimentalLayoutApi::class)
            FlowRow(pad, horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                GhostButton(stringResource(R.string.journal_add_note), onClick = { noteOpen = true }, icon = Icons.Rounded.Add, compact = true)
                GhostButton(stringResource(R.string.experiences_title), onClick = { navigator.experiences() }, icon = Icons.Rounded.Groups, compact = true)
            }
        }
        item { Text(stringResource(R.string.my_journal_whys).uppercase(), style = EyebrowStyle, color = c.gold, modifier = Modifier.padding(horizontal = 20.dp)) }
        if (journals.isEmpty()) item { Text(stringResource(R.string.my_journal_whys_empty), style = MaterialTheme.typography.bodySmall, color = c.textTertiary, modifier = Modifier.padding(horizontal = 20.dp)) }
        items(journals, key = { "j${it.target}${it.targetId}" }) { j ->
            val name = when (j.target) {
                JournalTarget.QUEST -> state.questById[j.targetId]?.title
                JournalTarget.PROJECT -> state.projects.firstOrNull { it.id == j.targetId }?.title
            } ?: return@items
            LayeredCard(pad.fillMaxWidth(), contentPadding = PaddingValues(14.dp), elevation = 2.dp, onClick = {
                if (j.target == JournalTarget.QUEST) navigator.quest(j.targetId) else navigator.project(j.targetId)
            }) {
                FitText(name, MaterialTheme.typography.titleSmall, c.textPrimary, maxLines = 2)
                if (j.why.isNotBlank()) Text("${stringResource(R.string.journal_why)}: ${j.why}", style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 3)
                if (j.love.isNotBlank()) Text("${stringResource(R.string.journal_love)}: ${j.love}", style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 3)
                if (j.experience.isNotBlank()) Text("${stringResource(R.string.journal_experience)}: ${j.experience}", style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 3)
            }
        }
        item { Text(stringResource(R.string.journal_notes).uppercase(), style = EyebrowStyle, color = c.teal, modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp)) }
        if (reflections.isEmpty()) item { Text(stringResource(R.string.journal_notes_empty), style = MaterialTheme.typography.bodySmall, color = c.textTertiary, modifier = Modifier.padding(horizontal = 20.dp)) }
        items(reflections, key = { "r${it.id}" }) { r ->
            ReflectionRow(r, r.questId?.let { state.questById[it]?.title }, pad, onDelete = { scope.launch { container.repo.deleteReflection(r.id) } })
        }
    }
    if (noteOpen) {
        NoteDialog(onDismiss = { noteOpen = false }, onSave = { r ->
            noteOpen = false
            scope.launch { container.repo.saveReflection(r) }
        })
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ReflectionRow(r: Reflection, questName: String?, modifier: Modifier = Modifier, onDelete: (() -> Unit)?) {
    val c = Rt.colors
    LayeredCard(modifier.fillMaxWidth(), contentPadding = PaddingValues(14.dp), elevation = 2.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(listOfNotNull(formatDateMillis(r.timestamp), questName).joinToString(" · "), style = MaterialTheme.typography.labelMedium, color = c.textSecondary, modifier = Modifier.weight(1f))
            if (r.memorable) Icon(Icons.Rounded.Star, stringResource(R.string.reflection_memorable), tint = c.gold, modifier = Modifier.size(18.dp))
            if (onDelete != null) IconCircleButton(Icons.Rounded.Delete, stringResource(R.string.action_delete), onDelete, size = 32.dp, filled = false, tint = c.textTertiary)
        }
        if (r.tags.isNotEmpty()) {
            Spacer(Modifier.height(6.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                r.tags.sortedBy { it.ordinal }.forEach { t -> Pill(stringResource(t.labelRes), t.color(c), icon = t.icon) }
            }
        }
        if (r.discovered.isNotBlank()) {
            Spacer(Modifier.height(6.dp))
            Text(r.discovered, style = MaterialTheme.typography.bodyMedium, color = c.textPrimary)
        }
        if (r.feeling.isNotBlank()) {
            Spacer(Modifier.height(4.dp))
            Text(r.feeling, style = MaterialTheme.typography.bodyMedium, color = c.textSecondary)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun NoteDialog(onDismiss: () -> Unit, onSave: (Reflection) -> Unit) {
    val c = Rt.colors
    var tags by remember { mutableStateOf(emptySet<ReflectionTag>()) }
    var discovered by remember { mutableStateOf("") }
    var feeling by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.journal_add_note)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    ReflectionTag.entries.forEach { t -> RtChip(stringResource(t.labelRes), t in tags, { tags = if (t in tags) tags - t else tags + t }, color = t.color(c), icon = t.icon) }
                }
                OutlinedTextField(discovered, { discovered = it.take(500) }, label = { Text(stringResource(R.string.reflection_discovered)) }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(feeling, { feeling = it.take(500) }, label = { Text(stringResource(R.string.reflection_feeling)) }, modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            TextButton(enabled = tags.isNotEmpty() || discovered.isNotBlank() || feeling.isNotBlank(), onClick = {
                onSave(Reflection(timestamp = 0, epochDay = 0, tags = tags, discovered = discovered, feeling = feeling))
            }) { Text(stringResource(R.string.action_save)) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.cancel)) } },
    )
}

fun newExperience(container: AppContainer, branchId: Long? = null, projectId: Long? = null) =
    LifeExperience(kind = ExperienceKind.TOGETHER, epochDay = container.time.today().toEpochDay(), title = "", branchId = branchId, projectId = projectId)

@Composable
fun ExperienceRow(e: LifeExperience, state: LifeState, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val c = Rt.colors
    val where = e.projectId?.let { id -> state.projects.firstOrNull { it.id == id }?.title } ?: e.branchId?.let { state.branchById[it]?.name }
    LayeredCard(modifier.fillMaxWidth(), contentPadding = PaddingValues(14.dp), elevation = 2.dp, onClick = onClick, accent = e.kind.color(c)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            HexBadge(e.kind.icon, e.kind.color(c), size = 40.dp)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                FitText(e.title.ifBlank { stringResource(e.kind.labelRes) }, MaterialTheme.typography.titleSmall, c.textPrimary, maxLines = 2)
                Text(
                    listOfNotNull(stringResource(e.kind.labelRes), formatDate(e.epochDay), where, e.people.takeIf { it.isNotBlank() }).joinToString(" · "),
                    style = MaterialTheme.typography.labelMedium, color = c.textSecondary,
                )
            }
        }
        if (e.note.isNotBlank()) {
            Spacer(Modifier.height(6.dp))
            Text(e.note, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
        }
    }
}

/** Add / edit a shared moment or celebration. Saving may unlock a connection achievement. */
@OptIn(ExperimentalLayoutApi::class, ExperimentalMaterial3Api::class)
@Composable
fun ExperienceDialog(initial: LifeExperience, state: LifeState, onDismiss: () -> Unit, onDone: () -> Unit) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    var e by remember(initial.id) { mutableStateOf(initial) }
    var pickDate by remember { mutableStateOf(false) }
    var areaMenu by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(if (initial.id == 0L) R.string.experience_add else R.string.experience_edit)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    ExperienceKind.entries.forEach { k -> RtChip(stringResource(k.labelRes), e.kind == k, { e = e.copy(kind = k) }, color = k.color(c), icon = k.icon) }
                }
                OutlinedTextField(e.title, { e = e.copy(title = it.take(120)) }, label = { Text(stringResource(R.string.experience_title_field)) }, singleLine = true, modifier = Modifier.fillMaxWidth().testTag("experience_title"))
                GhostButton(formatDate(e.epochDay), onClick = { pickDate = true }, compact = true)
                OutlinedTextField(e.people, { e = e.copy(people = it.take(200)) }, label = { Text(stringResource(R.string.experience_people)) }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(e.note, { e = e.copy(note = it.take(1000)) }, label = { Text(stringResource(R.string.experience_note)) }, modifier = Modifier.fillMaxWidth())
                Box {
                    val label = e.projectId?.let { id -> state.projects.firstOrNull { it.id == id }?.title } ?: e.branchId?.let { state.branchById[it]?.name } ?: stringResource(R.string.experience_no_area)
                    GhostButton(label, onClick = { areaMenu = true }, compact = true, icon = Icons.Rounded.Groups)
                    DropdownMenu(areaMenu, onDismissRequest = { areaMenu = false }) {
                        DropdownMenuItem(text = { Text(stringResource(R.string.experience_no_area)) }, onClick = { e = e.copy(branchId = null, projectId = null); areaMenu = false })
                        state.activeBranches.forEach { b -> DropdownMenuItem(text = { Text(b.name) }, onClick = { e = e.copy(branchId = b.id, projectId = null); areaMenu = false }) }
                        state.projects.forEach { p -> DropdownMenuItem(text = { Text("★ ${p.title}") }, onClick = { e = e.copy(projectId = p.id, branchId = p.branchId); areaMenu = false }) }
                    }
                }
                if (initial.id != 0L) TextButton(onClick = { confirmDelete = true }) { Text(stringResource(R.string.action_delete), color = c.danger) }
            }
        },
        confirmButton = {
            TextButton(enabled = e.title.isNotBlank(), modifier = Modifier.testTag("experience_save"), onClick = {
                val toSave = e
                container.appScope.launch {
                    val unlocked = container.repo.saveExperience(toSave)
                    unlocked.forEach { container.celebrations.emit(Celebration.AchievementUnlocked(container.celebrations.nextId(), it)) }
                }
                onDone()
            }) { Text(stringResource(R.string.action_save)) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.cancel)) } },
    )
    if (pickDate) {
        val ds = rememberDatePickerState(initialSelectedDateMillis = e.epochDay * 86_400_000L)
        DatePickerDialog(
            onDismissRequest = { pickDate = false },
            confirmButton = {
                TextButton(onClick = {
                    ds.selectedDateMillis?.let { ms -> e = e.copy(epochDay = Instant.ofEpochMilli(ms).atZone(ZoneOffset.UTC).toLocalDate().toEpochDay()) }
                    pickDate = false
                }) { Text(stringResource(R.string.ok)) }
            },
            dismissButton = { TextButton(onClick = { pickDate = false }) { Text(stringResource(R.string.cancel)) } },
        ) { DatePicker(ds) }
    }
    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text(stringResource(R.string.experience_delete_title)) },
            confirmButton = {
                TextButton(onClick = {
                    container.appScope.launch { container.repo.deleteExperience(initial.id) }
                    confirmDelete = false
                    onDone()
                }) { Text(stringResource(R.string.action_delete), color = c.danger) }
            },
            dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text(stringResource(R.string.cancel)) } },
        )
    }
}

/** Shared moments and life celebrations: time together, mentors, community, milestones. */
@Composable
fun ExperiencesScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    var editing by remember { mutableStateOf<LifeExperience?>(null) }
    val pad = Modifier.padding(horizontal = 16.dp)
    val list = state.experiences.sortedWith(compareByDescending<LifeExperience> { it.epochDay }.thenByDescending { it.id })
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { DetailTopBar(stringResource(R.string.experiences_title), onBack = { navigator.back() }, subtitle = stringResource(R.string.experiences_eyebrow)) }
        item { Text(stringResource(R.string.experiences_text), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, modifier = Modifier.padding(horizontal = 20.dp)) }
        item { GlowButton(stringResource(R.string.experience_add), onClick = { editing = newExperience(container) }, icon = Icons.Rounded.Add, color = c.violet, modifier = pad.fillMaxWidth().testTag("experience_add")) }
        if (list.isEmpty()) {
            item { EmptyState(Icons.Rounded.Groups, stringResource(R.string.experiences_empty_title), stringResource(R.string.experiences_empty_text), pad) }
        }
        items(list, key = { it.id }) { e -> ExperienceRow(e, state, pad, onClick = { editing = e }) }
    }
    editing?.let { e -> ExperienceDialog(e, state, onDismiss = { editing = null }, onDone = { editing = null }) }
}
