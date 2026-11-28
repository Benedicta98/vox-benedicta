package hu.voxbenedicta.repertoire.feature.engage

import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.Check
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
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.engage.ExperienceKind
import hu.voxbenedicta.repertoire.domain.engage.MusicalExperience
import hu.voxbenedicta.repertoire.domain.engage.PieceJournal
import hu.voxbenedicta.repertoire.domain.engage.Reflection
import hu.voxbenedicta.repertoire.domain.engage.ReflectionTag
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.celebration.Celebration
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.bleedHorizontal
import hu.voxbenedicta.repertoire.ui.components.EmptyState
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.HexIcon
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.Pill
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.formatDate
import hu.voxbenedicta.repertoire.util.formatDateMillis
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.ZoneOffset

/** The personal musical journal of a piece: why, what I love, how it feels — never rated. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun JournalScreen(pieceId: Long, navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val scope = rememberCoroutineScope()
    val piece by remember(pieceId) { container.repertoire.piece(pieceId) }.collectAsStateWithLifecycle(null)
    val loading = remember { PieceJournal(pieceId = -1) }
    val journal by remember(pieceId) { container.engage.journal(pieceId) }.collectAsStateWithLifecycle(loading)
    val reflections by container.engage.reflections.collectAsStateWithLifecycle(emptyList())
    val experiences by container.engage.experiences.collectAsStateWithLifecycle(emptyList())
    var why by rememberSaveable(pieceId) { mutableStateOf<String?>(null) }
    var love by rememberSaveable(pieceId) { mutableStateOf<String?>(null) }
    var feel by rememberSaveable(pieceId) { mutableStateOf<String?>(null) }
    var saved by remember { mutableStateOf(false) }
    var noteOpen by remember { mutableStateOf(false) }
    var editing by remember { mutableStateOf<MusicalExperience?>(null) }
    LaunchedEffect(journal) {
        if (journal === loading) return@LaunchedEffect
        if (why == null) why = journal?.why.orEmpty()
        if (love == null) love = journal?.love.orEmpty()
        if (feel == null) feel = journal?.experience.orEmpty()
    }
    val p = piece ?: return
    val notes = reflections.filter { it.pieceId == pieceId }
    val exps = experiences.filter { it.pieceId == pieceId }
    val fieldColors = OutlinedTextFieldDefaults.colors(focusedBorderColor = c.gold, unfocusedBorderColor = c.outlineStrong, focusedLabelColor = c.gold)

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { DetailTopBar(p.fullTitle, onBack = { navigator.back() }, subtitle = stringResource(R.string.journal_title), modifier = Modifier.bleedHorizontal(16.dp)) }
        item {
            LayeredCard(Modifier.fillMaxWidth(), accent = c.gold) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(hu.voxbenedicta.repertoire.ui.cosmos.RtIcons.Quill, null, tint = c.gold, modifier = Modifier.size(26.dp))
                    Spacer(Modifier.width(10.dp))
                    hu.voxbenedicta.repertoire.ui.charts.EngravedHeading(stringResource(R.string.journal_title), Modifier.weight(1f))
                }
                hu.voxbenedicta.repertoire.ui.cosmos.OrnateDivider(Modifier.padding(vertical = 8.dp))
                Text(stringResource(R.string.journal_intro), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(why.orEmpty(), { why = it.take(1000); saved = false }, label = { Text(stringResource(R.string.journal_why)) }, colors = fieldColors, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(love.orEmpty(), { love = it.take(1000); saved = false }, label = { Text(stringResource(R.string.journal_love)) }, colors = fieldColors, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(feel.orEmpty(), { feel = it.take(1000); saved = false }, label = { Text(stringResource(R.string.journal_experience)) }, colors = fieldColors, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(10.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    GlowButton(stringResource(R.string.action_save), onClick = {
                        scope.launch {
                            container.engage.saveJournal(PieceJournal(pieceId, why.orEmpty(), love.orEmpty(), feel.orEmpty()))
                            saved = true
                        }
                    }, icon = Icons.Rounded.Check, compact = true)
                    if (saved) {
                        Spacer(Modifier.width(10.dp))
                        Text(stringResource(R.string.journal_saved), style = MaterialTheme.typography.labelMedium, color = c.stateStable)
                    }
                }
            }
        }
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                hu.voxbenedicta.repertoire.ui.charts.EngravedHeading(stringResource(R.string.journal_notes), Modifier.weight(1f), style = MaterialTheme.typography.titleMedium.copy(fontFamily = hu.voxbenedicta.repertoire.ui.theme.Cinzel))
                GhostButton(stringResource(R.string.journal_add_note), onClick = { noteOpen = true }, icon = Icons.Rounded.Add, compact = true)
            }
        }
        if (notes.isEmpty()) item { Text(stringResource(R.string.journal_notes_empty), style = MaterialTheme.typography.bodySmall, color = c.textTertiary) }
        items(notes, key = { "r${it.id}" }) { r -> ReflectionRow(r, onDelete = { scope.launch { container.engage.deleteReflection(r.id) } }) }
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                hu.voxbenedicta.repertoire.ui.charts.EngravedHeading(stringResource(R.string.journal_experiences), Modifier.weight(1f), style = MaterialTheme.typography.titleMedium.copy(fontFamily = hu.voxbenedicta.repertoire.ui.theme.Cinzel))
                GhostButton(stringResource(R.string.experience_add), onClick = { editing = newExperience(container, pieceId) }, icon = Icons.Rounded.Add, compact = true)
            }
        }
        if (exps.isEmpty()) item { Text(stringResource(R.string.journal_experiences_empty), style = MaterialTheme.typography.bodySmall, color = c.textTertiary) }
        items(exps, key = { "e${it.id}" }) { e -> ExperienceRow(e, null, onClick = { editing = e }) }
    }

    if (noteOpen) {
        NoteDialog(onDismiss = { noteOpen = false }, onSave = { r ->
            noteOpen = false
            scope.launch { container.engage.saveReflection(r.copy(pieceId = pieceId)) }
        })
    }
    editing?.let { e -> ExperienceDialog(e, listOf(p), onDismiss = { editing = null }, onDone = { editing = null }) }
}

fun newExperience(container: AppContainer, pieceId: Long?) =
    MusicalExperience(kind = ExperienceKind.LESSON, epochDay = container.time.today().toEpochDay(), title = "", pieceId = pieceId)

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ReflectionRow(r: Reflection, onDelete: (() -> Unit)?) {
    val c = Rt.colors
    LayeredCard(Modifier.fillMaxWidth(), contentPadding = PaddingValues(14.dp), elevation = 2.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(hu.voxbenedicta.repertoire.ui.cosmos.RtIcons.Quill, null, tint = c.gold.copy(alpha = 0.8f), modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(6.dp))
            Text(formatDateMillis(r.timestamp), style = MaterialTheme.typography.labelMedium.copy(fontFamily = hu.voxbenedicta.repertoire.ui.theme.Cinzel), color = c.textSecondary, modifier = Modifier.weight(1f))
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
                    ReflectionTag.entries.forEach { t ->
                        RtChip(stringResource(t.labelRes), t in tags, { tags = if (t in tags) tags - t else tags + t }, color = t.color(c), icon = t.icon)
                    }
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

@Composable
fun ExperienceRow(e: MusicalExperience, pieceName: String?, onClick: () -> Unit) {
    val c = Rt.colors
    LayeredCard(Modifier.fillMaxWidth(), contentPadding = PaddingValues(14.dp), elevation = 2.dp, onClick = onClick, accent = e.kind.color(c)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            HexIcon(e.kind.icon, e.kind.color(c), size = 40.dp)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                FitText(e.title.ifBlank { stringResource(e.kind.labelRes) }, MaterialTheme.typography.titleSmall, c.textPrimary, maxLines = 2)
                Text(
                    listOfNotNull(stringResource(e.kind.labelRes), formatDate(e.epochDay), pieceName, e.people.takeIf { it.isNotBlank() }).joinToString(" · "),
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

/** Add / edit a shared musical experience. Saving may unlock artistic achievements. */
@OptIn(ExperimentalLayoutApi::class, ExperimentalMaterial3Api::class)
@Composable
fun ExperienceDialog(initial: MusicalExperience, pieces: List<Piece>, onDismiss: () -> Unit, onDone: () -> Unit) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    var e by remember(initial.id) { mutableStateOf(initial) }
    var pickDate by remember { mutableStateOf(false) }
    var pieceMenu by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(if (initial.id == 0L) R.string.experience_add else R.string.experience_edit)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    ExperienceKind.entries.forEach { k -> RtChip(stringResource(k.labelRes), e.kind == k, { e = e.copy(kind = k) }, color = k.color(c), icon = k.icon) }
                }
                OutlinedTextField(e.title, { e = e.copy(title = it.take(120)) }, label = { Text(stringResource(R.string.experience_title_field)) }, singleLine = true, modifier = Modifier.fillMaxWidth())
                GhostButton(formatDate(e.epochDay), onClick = { pickDate = true }, compact = true)
                OutlinedTextField(e.people, { e = e.copy(people = it.take(200)) }, label = { Text(stringResource(R.string.experience_people)) }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(e.note, { e = e.copy(note = it.take(1000)) }, label = { Text(stringResource(R.string.experience_note)) }, modifier = Modifier.fillMaxWidth())
                Box {
                    GhostButton(
                        pieces.firstOrNull { it.id == e.pieceId }?.fullTitle ?: stringResource(R.string.experience_no_piece),
                        onClick = { pieceMenu = true }, compact = true, icon = Icons.Rounded.Groups,
                    )
                    DropdownMenu(pieceMenu, onDismissRequest = { pieceMenu = false }) {
                        DropdownMenuItem(text = { Text(stringResource(R.string.experience_no_piece)) }, onClick = { e = e.copy(pieceId = null); pieceMenu = false })
                        pieces.forEach { p -> DropdownMenuItem(text = { Text("${p.composer}: ${p.fullTitle}") }, onClick = { e = e.copy(pieceId = p.id); pieceMenu = false }) }
                    }
                }
                if (initial.id != 0L) {
                    TextButton(onClick = { confirmDelete = true }) { Text(stringResource(R.string.action_delete), color = c.danger) }
                }
            }
        },
        confirmButton = {
            TextButton(enabled = e.title.isNotBlank(), onClick = {
                val toSave = e
                container.appScope.launch {
                    val unlocked = container.engage.saveExperience(toSave)
                    unlocked.forEach { container.celebrations.emit(Celebration.AchievementUnlocked(container.celebrations.nextId(), it)) }
                }
                onDone()
            }) { Text(stringResource(R.string.action_save)) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.cancel)) } },
    )
    if (pickDate) {
        val state = rememberDatePickerState(initialSelectedDateMillis = e.epochDay * 86_400_000L)
        DatePickerDialog(
            onDismissRequest = { pickDate = false },
            confirmButton = {
                TextButton(onClick = {
                    state.selectedDateMillis?.let { ms -> e = e.copy(epochDay = Instant.ofEpochMilli(ms).atZone(ZoneOffset.UTC).toLocalDate().toEpochDay()) }
                    pickDate = false
                }) { Text(stringResource(R.string.ok)) }
            },
            dismissButton = { TextButton(onClick = { pickDate = false }) { Text(stringResource(R.string.cancel)) } },
        ) { DatePicker(state) }
    }
    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text(stringResource(R.string.experience_delete_title)) },
            confirmButton = {
                TextButton(onClick = {
                    container.appScope.launch { container.engage.deleteExperience(initial.id) }
                    confirmDelete = false
                    onDone()
                }) { Text(stringResource(R.string.action_delete), color = c.danger) }
            },
            dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text(stringResource(R.string.cancel)) } },
        )
    }
}

/** All shared musical moments: lessons, ensembles, performances, audiences. */
@Composable
fun ExperiencesScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    val experiences by container.engage.experiences.collectAsStateWithLifecycle(emptyList())
    var editing by remember { mutableStateOf<MusicalExperience?>(null) }
    val names = overview.pieces.associate { it.id to it.fullTitle }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { DetailTopBar(stringResource(R.string.experiences_title), onBack = { navigator.back() }, subtitle = stringResource(R.string.experiences_eyebrow), modifier = Modifier.bleedHorizontal(16.dp)) }
        item { Text(stringResource(R.string.experiences_text), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary) }
        item { GlowButton(stringResource(R.string.experience_add), onClick = { editing = newExperience(container, null) }, icon = Icons.Rounded.Add, color = c.violet, modifier = Modifier.fillMaxWidth()) }
        if (experiences.isEmpty()) {
            item { EmptyState(Icons.Rounded.Groups, stringResource(R.string.experiences_empty_title), stringResource(R.string.experiences_empty_text)) }
        }
        items(experiences, key = { it.id }) { e -> ExperienceRow(e, e.pieceId?.let { names[it] }, onClick = { editing = e }) }
    }
    editing?.let { e -> ExperienceDialog(e, overview.pieces.filter { !it.archived || it.id == e.pieceId }, onDismiss = { editing = null }, onDone = { editing = null }) }
}
