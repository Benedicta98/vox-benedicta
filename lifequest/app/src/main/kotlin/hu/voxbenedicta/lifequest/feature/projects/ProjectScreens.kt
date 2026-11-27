package hu.voxbenedicta.lifequest.feature.projects

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AddPhotoAlternate
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.CheckBox
import androidx.compose.material.icons.rounded.CheckBoxOutlineBlank
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.model.Project
import hu.voxbenedicta.lifequest.domain.model.ProjectMilestone
import hu.voxbenedicta.lifequest.domain.model.ProjectStatus
import hu.voxbenedicta.lifequest.domain.model.QuantityUnit
import hu.voxbenedicta.lifequest.domain.model.QuestKind
import hu.voxbenedicta.lifequest.feature.quests.Label
import hu.voxbenedicta.lifequest.feature.quests.QuestCard
import hu.voxbenedicta.lifequest.feature.quests.Section
import hu.voxbenedicta.lifequest.feature.quests.fmtAmount
import hu.voxbenedicta.lifequest.feature.quests.unitText
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.ui.components.DetailTopBar
import hu.voxbenedicta.lifequest.ui.components.GhostButton
import hu.voxbenedicta.lifequest.ui.components.GlowButton
import hu.voxbenedicta.lifequest.ui.components.IconCircleButton
import hu.voxbenedicta.lifequest.ui.components.LayeredCard
import hu.voxbenedicta.lifequest.ui.components.Pill
import hu.voxbenedicta.lifequest.ui.components.ProgressRing
import hu.voxbenedicta.lifequest.ui.components.RtChip
import hu.voxbenedicta.lifequest.ui.components.rememberCoverBitmap
import hu.voxbenedicta.lifequest.ui.theme.EyebrowStyle
import hu.voxbenedicta.lifequest.ui.theme.IconCatalog
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.ui.theme.labelRes
import kotlinx.coroutines.launch

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ProjectDetailScreen(projectId: Long, navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val p = state.projects.firstOrNull { it.id == projectId }
    var newMilestone by remember { mutableStateOf("") }
    var confirmDelete by remember { mutableStateOf(false) }
    if (p == null) { Box(Modifier.fillMaxSize()); return }
    val prog = state.projectProgress(p)
    val branch = p.branchId?.let { state.branchById[it] }
    val col = branch?.let { c.branchColor(it.hue) } ?: c.gold
    val subtasks = state.quests.filter { it.projectId == p.id }
    val milestones = state.milestones.filter { it.projectId == p.id }
    val cover = rememberCoverBitmap(p.coverPath)

    Column(Modifier.fillMaxSize()) {
        DetailTopBar(p.title, onBack = { navigator.back() }, subtitle = stringResource(R.string.main_quest)) {
            IconCircleButton(Icons.Rounded.Edit, stringResource(R.string.action_edit), { navigator.editProject(p.id) })
            IconCircleButton(Icons.Rounded.Delete, stringResource(R.string.action_delete), { confirmDelete = true })
        }
        LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item {
                LayeredCard(Modifier.fillMaxWidth(), accent = col, contentPadding = PaddingValues(0.dp)) {
                    Box {
                        if (cover != null) {
                            Image(cover, null, contentScale = ContentScale.Crop, modifier = Modifier.matchParentSize().alpha(0.3f))
                            Box(Modifier.matchParentSize().background(Brush.horizontalGradient(listOf(c.surface.copy(alpha = 0.2f), c.surface.copy(alpha = 0.95f)))))
                        }
                        Column(Modifier.padding(18.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                ProgressRing(prog.fraction, size = 110.dp, stroke = 9.dp, color = col) {
                                    Text("${prog.percent}%", style = MaterialTheme.typography.headlineMedium, color = c.textPrimary)
                                }
                                Spacer(Modifier.width(16.dp))
                                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Pill(stringResource(p.status.labelRes), col)
                                    if (p.targetAmount != null) Text(stringResource(R.string.project_amount, fmtAmount(prog.amountDone), fmtAmount(p.targetAmount!!), unitText(p.unit, p.customUnit)), style = MaterialTheme.typography.bodyMedium, color = c.textPrimary)
                                    Text(stringResource(R.string.project_summary, prog.subtasksDone, prog.subtasksTotal, prog.milestonesDone, prog.milestonesTotal), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                                    Text(stringResource(R.string.xp_earned_n, state.progress.projectXp[p.id] ?: 0), style = MaterialTheme.typography.labelMedium, color = c.gold)
                                }
                            }
                            if (p.description.isNotBlank()) { Spacer(Modifier.height(10.dp)); Text(p.description, style = MaterialTheme.typography.bodyMedium, color = c.textSecondary) }
                            Spacer(Modifier.height(12.dp))
                            if (p.status != ProjectStatus.COMPLETED) {
                                GlowButton(stringResource(R.string.complete_project), onClick = { scope.launch { container.repo.setProjectStatus(p.id, ProjectStatus.COMPLETED)?.let { container.celebrate(it) } } }, icon = Icons.Rounded.EmojiEvents, modifier = Modifier.fillMaxWidth())
                            }
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 8.dp)) {
                                ProjectStatus.entries.filter { it != p.status && it != ProjectStatus.COMPLETED }.forEach { st ->
                                    RtChip(stringResource(st.labelRes), false, { scope.launch { container.repo.setProjectStatus(p.id, st) } })
                                }
                            }
                        }
                    }
                }
            }
            item(key = "journal") { hu.voxbenedicta.lifequest.feature.engage.PersonalJournalCard(hu.voxbenedicta.lifequest.domain.engage.JournalTarget.PROJECT, p.id) }
            item { Text(stringResource(R.string.milestones).uppercase(), style = EyebrowStyle, color = c.gold) }
            items(milestones, key = { "m${it.id}" }) { m ->
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(c.surfaceRaised)
                        .clickable { scope.launch { container.repo.setMilestoneDone(m.id, !m.done)?.let { container.celebrate(it) } } }.padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(if (m.done) Icons.Rounded.CheckBox else Icons.Rounded.CheckBoxOutlineBlank, null, tint = if (m.done) col else c.textTertiary)
                    Spacer(Modifier.width(10.dp))
                    Text(m.title, style = MaterialTheme.typography.bodyLarge, color = c.textPrimary, modifier = Modifier.weight(1f))
                    Text(stringResource(R.string.xp_plus, state.settings.xpRules.projectMilestone), style = MaterialTheme.typography.labelSmall, color = if (m.done) c.textTertiary else c.gold)
                    IconCircleButton(Icons.Rounded.Delete, stringResource(R.string.action_delete), { scope.launch { container.repo.deleteMilestone(m.id) } }, size = 32.dp, filled = false, tint = c.textTertiary)
                }
            }
            item {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(newMilestone, { newMilestone = it.take(60) }, label = { Text(stringResource(R.string.new_milestone)) }, singleLine = true, modifier = Modifier.weight(1f))
                    Spacer(Modifier.width(8.dp))
                    IconCircleButton(Icons.Rounded.Add, stringResource(R.string.action_add), {
                        if (newMilestone.isNotBlank()) {
                            val t = newMilestone.trim(); newMilestone = ""
                            scope.launch { container.repo.saveMilestone(ProjectMilestone(projectId = p.id, title = t, sortOrder = milestones.size)) }
                        }
                    }, tint = c.gold)
                }
            }
            item {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(stringResource(R.string.subtasks).uppercase(), style = EyebrowStyle, color = c.teal, modifier = Modifier.weight(1f))
                    GhostButton(stringResource(R.string.add_subtask), onClick = { navigator.editQuest(kind = QuestKind.ONE_TIME, projectId = p.id) }, icon = Icons.Rounded.Add, compact = true)
                }
            }
            item { Text(stringResource(R.string.subtasks_hint), style = MaterialTheme.typography.bodySmall, color = c.textTertiary) }
            items(subtasks, key = { "s${it.id}" }) { q -> QuestCard(q, state, onOpen = { navigator.quest(q.id) }, compact = true) }
            if (p.notes.isNotBlank()) {
                item {
                    LayeredCard(Modifier.fillMaxWidth(), elevation = 2.dp) {
                        Text(stringResource(R.string.field_notes).uppercase(), style = EyebrowStyle, color = c.violet)
                        Text(p.notes, style = MaterialTheme.typography.bodyMedium, color = c.textSecondary)
                    }
                }
            }
        }
    }
    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text(stringResource(R.string.delete_project_title)) },
            text = { Text(stringResource(R.string.delete_project_text)) },
            confirmButton = { TextButton(onClick = { confirmDelete = false; container.appScope.launch { container.repo.deleteProject(p.id) }; navigator.back() }) { Text(stringResource(R.string.action_delete), color = c.danger) } },
            dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text(stringResource(R.string.cancel)) } },
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ProjectEditorScreen(projectId: Long?, navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var p by remember { mutableStateOf(Project(title = "")) }
    var target by remember { mutableStateOf("") }
    var manual by remember { mutableStateOf("") }
    var loaded by remember { mutableStateOf(projectId == null) }
    LaunchedEffect(projectId) {
        if (projectId != null) container.repo.project(projectId)?.let { e ->
            p = e; target = e.targetAmount?.let { fmtAmount(it) } ?: ""; manual = if (e.manualPercent > 0) e.manualPercent.toString() else ""
        }
        loaded = true
    }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) scope.launch { container.images.importFromUri(context, uri)?.let { path -> p = p.copy(coverPath = path) } }
    }
    val fieldColors = OutlinedTextFieldDefaults.colors(focusedBorderColor = c.gold, unfocusedBorderColor = c.outlineStrong, focusedLabelColor = c.gold)
    Column(Modifier.fillMaxSize().imePadding()) {
        DetailTopBar(stringResource(if (projectId == null) R.string.new_project else R.string.edit_project), onBack = { navigator.back() })
        if (!loaded) return@Column
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Section(stringResource(R.string.section_basics), c.gold) {
                OutlinedTextField(p.title, { p = p.copy(title = it.take(80)) }, label = { Text(stringResource(R.string.field_name) + " *") }, singleLine = true, colors = fieldColors,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(p.description, { p = p.copy(description = it) }, label = { Text(stringResource(R.string.field_description)) }, minLines = 2, colors = fieldColors, modifier = Modifier.fillMaxWidth())
                Label(stringResource(R.string.field_branch))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    RtChip(stringResource(R.string.none), p.branchId == null, { p = p.copy(branchId = null) })
                    state.activeBranches.forEach { b -> RtChip(b.name, p.branchId == b.id, { p = p.copy(branchId = b.id) }, color = c.branchColor(b.hue), icon = IconCatalog.of(b.iconKey)) }
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    val bmp = rememberCoverBitmap(p.coverPath)
                    Box(Modifier.size(72.dp).clip(RoundedCornerShape(14.dp)).background(c.surfaceHighest).clickable { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }, contentAlignment = Alignment.Center) {
                        if (bmp != null) Image(bmp, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize()) else Icon(Icons.Rounded.AddPhotoAlternate, null, tint = c.textTertiary)
                    }
                    Spacer(Modifier.width(12.dp))
                    Text(stringResource(R.string.field_cover), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, modifier = Modifier.weight(1f))
                    if (p.coverPath != null) TextButton(onClick = { p = p.copy(coverPath = null) }) { Text(stringResource(R.string.action_remove)) }
                }
            }
            Section(stringResource(R.string.section_progress), c.teal) {
                Text(stringResource(R.string.project_progress_explain), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                Label(stringResource(R.string.field_unit))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    QuantityUnit.entries.forEach { u -> RtChip(stringResource(u.labelRes), p.unit == u, { p = p.copy(unit = u) }) }
                }
                if (p.unit == QuantityUnit.CUSTOM) OutlinedTextField(p.customUnit, { p = p.copy(customUnit = it.take(20)) }, label = { Text(stringResource(R.string.field_custom_unit)) }, singleLine = true, colors = fieldColors, modifier = Modifier.fillMaxWidth())
                if (p.unit != QuantityUnit.NONE) OutlinedTextField(target, { target = it.filter { ch -> ch.isDigit() || ch == '.' || ch == ',' }.take(9) }, label = { Text(stringResource(R.string.field_target)) }, singleLine = true, colors = fieldColors,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(manual, { manual = it.filter(Char::isDigit).take(3) }, label = { Text(stringResource(R.string.field_manual_percent)) }, singleLine = true, colors = fieldColors,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(p.notes, { p = p.copy(notes = it) }, label = { Text(stringResource(R.string.field_notes)) }, minLines = 3, colors = fieldColors, modifier = Modifier.fillMaxWidth())
            }
        }
        Row(Modifier.fillMaxWidth().navigationBarsPadding().padding(16.dp)) {
            GlowButton(stringResource(R.string.action_save), icon = Icons.Rounded.Check, enabled = p.title.isNotBlank(), modifier = Modifier.fillMaxWidth(), onClick = {
                scope.launch {
                    val id = container.repo.saveProject(p.copy(title = p.title.trim(), targetAmount = target.replace(',', '.').toDoubleOrNull(), manualPercent = manual.toIntOrNull()?.coerceIn(0, 100) ?: 0))
                    kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Main.immediate) {
                        navigator.back()
                        if (projectId == null) navigator.project(id)
                    }
                }
            })
        }
    }
}

