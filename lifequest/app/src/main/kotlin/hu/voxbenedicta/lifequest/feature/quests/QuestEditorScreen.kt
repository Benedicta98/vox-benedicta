package hu.voxbenedicta.lifequest.feature.quests

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.habit.HabitChains
import hu.voxbenedicta.lifequest.domain.model.Frequency
import hu.voxbenedicta.lifequest.domain.model.FrequencyType
import hu.voxbenedicta.lifequest.domain.model.HabitStage
import hu.voxbenedicta.lifequest.domain.model.QuantityUnit
import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.domain.model.QuestKind
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.domain.model.TierSpec
import hu.voxbenedicta.lifequest.domain.model.Tiers
import hu.voxbenedicta.lifequest.domain.model.TimeOfDay
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.notify.Reminders
import hu.voxbenedicta.lifequest.ui.components.DetailTopBar
import hu.voxbenedicta.lifequest.ui.components.GhostButton
import hu.voxbenedicta.lifequest.ui.components.GlowButton
import hu.voxbenedicta.lifequest.ui.components.LayeredCard
import hu.voxbenedicta.lifequest.ui.components.RtChip
import hu.voxbenedicta.lifequest.ui.theme.EyebrowStyle
import hu.voxbenedicta.lifequest.ui.theme.IconCatalog
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.ui.theme.color
import hu.voxbenedicta.lifequest.ui.theme.labelRes
import hu.voxbenedicta.lifequest.util.formatDate
import kotlinx.coroutines.launch
import java.time.DayOfWeek

private fun Double?.str() = this?.let { fmtAmount(it) } ?: ""
private fun String.num(): Double? = replace(',', '.').toDoubleOrNull()

@OptIn(ExperimentalLayoutApi::class, ExperimentalMaterial3Api::class)
@Composable
fun QuestEditorScreen(questId: Long?, initialKind: QuestKind?, projectId: Long?, branchId: Long?, navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var loaded by remember { mutableStateOf(questId == null) }
    var q by remember {
        mutableStateOf(
            Quest(
                title = "", kind = initialKind ?: if (projectId != null) QuestKind.ONE_TIME else QuestKind.REPEATING,
                projectId = projectId, branchId = branchId ?: state.projects.firstOrNull { it.id == projectId }?.branchId,
                iconKey = if (initialKind == QuestKind.HABIT) "target" else "star",
                frequency = if (initialKind == QuestKind.HABIT) Frequency.DAILY else Frequency.FLEXIBLE,
            ),
        )
    }
    // Text fields for numbers
    var mini by remember { mutableStateOf("") }; var miniLabel by remember { mutableStateOf("") }
    var normal by remember { mutableStateOf("") }; var normalLabel by remember { mutableStateOf("") }
    var ext by remember { mutableStateOf("") }; var extLabel by remember { mutableStateOf("") }
    var xp by remember { mutableStateOf("") }
    var perUnit by remember { mutableStateOf("") }
    var est by remember { mutableStateOf("") }
    var timesPerWeek by remember { mutableStateOf("3") }
    var everyN by remember { mutableStateOf("2") }
    var showTime by remember { mutableStateOf(false) }
    var showDeadline by remember { mutableStateOf(false) }

    LaunchedEffect(questId) {
        if (questId != null) {
            container.repo.quest(questId)?.let { e ->
                q = e
                mini = e.tiers.mini.amount.str(); miniLabel = e.tiers.mini.label
                normal = e.tiers.normal.amount.str(); normalLabel = e.tiers.normal.label
                ext = e.tiers.extended.amount.str(); extLabel = e.tiers.extended.label
                xp = e.xpReward?.toString() ?: ""; perUnit = if (e.xpPerUnit > 0) fmtAmount(e.xpPerUnit) else ""
                est = e.estimatedMinutes?.toString() ?: ""
                if (e.frequency.timesPerWeek > 0) timesPerWeek = e.frequency.timesPerWeek.toString()
                if (e.frequency.everyNDays > 0) everyN = e.frequency.everyNDays.toString()
            }
            loaded = true
        }
    }
    val fieldColors = OutlinedTextFieldDefaults.colors(focusedBorderColor = c.gold, unfocusedBorderColor = c.outlineStrong, focusedLabelColor = c.gold)
    val isHabit = q.kind == QuestKind.HABIT
    val valid = q.title.isNotBlank()

    fun build(): Quest {
        val freq = when (q.frequency.type) {
            FrequencyType.TIMES_PER_WEEK -> q.frequency.copy(timesPerWeek = timesPerWeek.toIntOrNull()?.coerceIn(1, 7) ?: 3)
            FrequencyType.EVERY_N_DAYS -> q.frequency.copy(everyNDays = everyN.toIntOrNull()?.coerceIn(1, 60) ?: 2)
            FrequencyType.WEEKDAYS -> if (q.frequency.weekdays == 0) Frequency.DAILY else q.frequency
            else -> q.frequency
        }.let { if (q.kind == QuestKind.WEEKLY) it.copy(timesPerWeek = timesPerWeek.toIntOrNull()?.coerceIn(1, 7) ?: 1) else it }
        return q.copy(
            title = q.title.trim(),
            tiers = Tiers(TierSpec(mini.num(), miniLabel.trim()), TierSpec(normal.num(), normalLabel.trim()), TierSpec(ext.num(), extLabel.trim())),
            xpReward = xp.toIntOrNull(), xpPerUnit = perUnit.num() ?: 0.0, estimatedMinutes = est.toIntOrNull(), frequency = freq,
        )
    }

    Column(Modifier.fillMaxSize().imePadding()) {
        DetailTopBar(
            stringResource(if (questId == null) (if (isHabit) R.string.new_habit else R.string.new_quest) else R.string.edit_quest),
            onBack = { navigator.back() },
        )
        if (!loaded) return@Column
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Section(stringResource(R.string.section_basics), c.gold) {
                OutlinedTextField(q.title, { v -> q = q.copy(title = v.take(80)) }, label = { Text(stringResource(R.string.field_name) + " *") }, singleLine = true, colors = fieldColors,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(q.description, { v -> q = q.copy(description = v) }, label = { Text(stringResource(R.string.field_description)) }, minLines = 2, colors = fieldColors,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences), modifier = Modifier.fillMaxWidth())
                Label(stringResource(R.string.field_kind))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    QuestKind.entries.forEach { k -> RtChip(stringResource(k.labelRes), q.kind == k, { q = q.copy(kind = k, frequency = if (k == QuestKind.HABIT && q.frequency.type == FrequencyType.FLEXIBLE) Frequency.DAILY else q.frequency) }) }
                }
                Label(stringResource(R.string.field_branch))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    RtChip(stringResource(R.string.none), q.branchId == null, { q = q.copy(branchId = null, subskillId = null) })
                    state.activeBranches.forEach { b -> RtChip(b.name, q.branchId == b.id, { q = q.copy(branchId = b.id, subskillId = null) }, color = c.branchColor(b.hue), icon = IconCatalog.of(b.iconKey)) }
                }
                val subs = state.subskills.filter { it.branchId == q.branchId }
                if (subs.isNotEmpty()) {
                    Label(stringResource(R.string.field_subskill))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        subs.forEach { s -> RtChip(s.name, q.subskillId == s.id, { q = q.copy(subskillId = if (q.subskillId == s.id) null else s.id) }) }
                    }
                }
                Label(stringResource(R.string.field_icon))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    IconCatalog.icons.forEach { (key, icon) ->
                        hu.voxbenedicta.lifequest.ui.components.IconCircleButton(icon, key, { q = q.copy(iconKey = key) }, size = 40.dp, tint = if (q.iconKey == key) c.gold else c.textTertiary, filled = q.iconKey == key)
                    }
                }
            }

            Section(stringResource(R.string.section_size), c.teal) {
                Text(stringResource(R.string.size_explain), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                Label(stringResource(R.string.field_unit))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    QuantityUnit.entries.forEach { u -> RtChip(stringResource(u.labelRes), q.unit == u, { q = q.copy(unit = u) }) }
                }
                if (q.unit == QuantityUnit.CUSTOM) {
                    OutlinedTextField(q.customUnit, { v -> q = q.copy(customUnit = v.take(20)) }, label = { Text(stringResource(R.string.field_custom_unit)) }, singleLine = true, colors = fieldColors, modifier = Modifier.fillMaxWidth())
                }
                listOf(Triple(Tier.MINI, mini to miniLabel, 0), Triple(Tier.NORMAL, normal to normalLabel, 1), Triple(Tier.EXTENDED, ext to extLabel, 2)).forEach { (tier, values, idx) ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(stringResource(tier.labelRes), style = MaterialTheme.typography.labelLarge, color = tier.color(), modifier = Modifier.weight(0.6f))
                        OutlinedTextField(values.first, { v -> val f = v.filter { ch -> ch.isDigit() || ch == '.' || ch == ',' }.take(7); when (idx) { 0 -> mini = f; 1 -> normal = f; else -> ext = f } },
                            label = { Text(stringResource(R.string.field_amount)) }, singleLine = true, colors = fieldColors, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.weight(0.8f))
                        OutlinedTextField(values.second, { v -> val f = v.take(30); when (idx) { 0 -> miniLabel = f; 1 -> normalLabel = f; else -> extLabel = f } },
                            label = { Text(stringResource(R.string.field_label)) }, singleLine = true, colors = fieldColors, modifier = Modifier.weight(1.2f))
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(est, { est = it.filter(Char::isDigit).take(4) }, label = { Text(stringResource(R.string.field_duration)) }, suffix = { Text(stringResource(R.string.unit_min_short)) },
                        singleLine = true, colors = fieldColors, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
                    OutlinedTextField(xp, { xp = it.filter(Char::isDigit).take(4) }, label = { Text(stringResource(R.string.field_xp_reward)) }, placeholder = { Text("${state.settings.xpRules.normal}") },
                        singleLine = true, colors = fieldColors, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
                }
                if (q.unit != QuantityUnit.NONE) {
                    OutlinedTextField(perUnit, { perUnit = it.filter { ch -> ch.isDigit() || ch == '.' || ch == ',' }.take(6) }, label = { Text(stringResource(R.string.field_xp_per_unit)) },
                        supportingText = { Text(stringResource(R.string.field_xp_per_unit_hint)) }, singleLine = true, colors = fieldColors,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.fillMaxWidth())
                }
                Label(stringResource(R.string.field_difficulty))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    (1..5).forEach { d -> RtChip("★".repeat(d), q.difficulty == d, { q = q.copy(difficulty = d) }, color = c.violet) }
                }
                val preview = container.repo.previewXp(build(), Tier.NORMAL, null)
                Text(stringResource(R.string.xp_preview, preview.total), style = MaterialTheme.typography.labelLarge, color = c.gold)
            }

            Section(stringResource(R.string.section_rhythm), c.violet) {
                if (q.kind == QuestKind.WEEKLY) {
                    OutlinedTextField(timesPerWeek, { timesPerWeek = it.filter(Char::isDigit).take(1) }, label = { Text(stringResource(R.string.times_per_week)) }, singleLine = true, colors = fieldColors,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.fillMaxWidth())
                } else if (q.kind != QuestKind.ONE_TIME && q.kind != QuestKind.DAILY) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        FrequencyType.entries.forEach { t -> RtChip(stringResource(t.labelRes), q.frequency.type == t, { q = q.copy(frequency = q.frequency.copy(type = t)) }) }
                    }
                    when (q.frequency.type) {
                        FrequencyType.TIMES_PER_WEEK -> OutlinedTextField(timesPerWeek, { timesPerWeek = it.filter(Char::isDigit).take(1) }, label = { Text(stringResource(R.string.times_per_week)) },
                            singleLine = true, colors = fieldColors, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.fillMaxWidth())
                        FrequencyType.EVERY_N_DAYS -> OutlinedTextField(everyN, { everyN = it.filter(Char::isDigit).take(2) }, label = { Text(stringResource(R.string.every_n_days)) },
                            singleLine = true, colors = fieldColors, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.fillMaxWidth())
                        FrequencyType.WEEKDAYS -> FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            DayOfWeek.entries.forEach { d ->
                                val bit = 1 shl (d.value - 1)
                                RtChip(d.getDisplayName(java.time.format.TextStyle.SHORT, hu.voxbenedicta.lifequest.util.currentLocale()), q.frequency.weekdays and bit != 0,
                                    { q = q.copy(frequency = q.frequency.copy(weekdays = q.frequency.weekdays xor bit)) })
                            }
                        }
                        else -> {}
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(stringResource(R.string.field_deadline) + ": " + (q.deadlineEpochDay?.let { formatDate(it) } ?: stringResource(R.string.none)), style = MaterialTheme.typography.bodyMedium, color = c.textPrimary, modifier = Modifier.weight(1f))
                    TextButton(onClick = { showDeadline = true }) { Text(stringResource(R.string.action_choose)) }
                    if (q.deadlineEpochDay != null) TextButton(onClick = { q = q.copy(deadlineEpochDay = null) }) { Text(stringResource(R.string.action_clear)) }
                }
                if (state.projects.isNotEmpty()) {
                    Label(stringResource(R.string.field_project))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        RtChip(stringResource(R.string.none), q.projectId == null, { q = q.copy(projectId = null) })
                        state.projects.forEach { p -> RtChip(p.title, q.projectId == p.id, { q = q.copy(projectId = p.id) }) }
                    }
                }
            }

            if (isHabit) {
                Section(stringResource(R.string.section_habit), c.stateStable) {
                    Label(stringResource(R.string.field_time_of_day))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        TimeOfDay.entries.forEach { t -> RtChip(stringResource(t.labelRes), q.timeOfDay == t, { q = q.copy(timeOfDay = t) }) }
                    }
                    OutlinedTextField(q.triggerText, { v -> q = q.copy(triggerText = v.take(60)) }, label = { Text(stringResource(R.string.field_trigger)) }, placeholder = { Text(stringResource(R.string.trigger_example)) },
                        singleLine = true, colors = fieldColors, modifier = Modifier.fillMaxWidth())
                    val anchors = state.quests.filter { it.isHabit && !it.archived && it.id != q.id && !HabitChains.createsCycle(state.quests, q.id, it.id) }
                    if (anchors.isNotEmpty()) {
                        Label(stringResource(R.string.field_anchor))
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            RtChip(stringResource(R.string.none), q.anchorQuestId == null, { q = q.copy(anchorQuestId = null) })
                            anchors.forEach { a -> RtChip(stringResource(R.string.after_x, a.title), q.anchorQuestId == a.id, { q = q.copy(anchorQuestId = a.id) }) }
                        }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(stringResource(R.string.field_reminder), style = MaterialTheme.typography.bodyLarge, color = c.textPrimary)
                            Text(q.reminderMinuteOfDay?.let { "%02d:%02d".format(it / 60, it % 60) } ?: stringResource(R.string.reminder_off), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
                        }
                        Switch(q.reminderMinuteOfDay != null, { on -> if (on) showTime = true else q = q.copy(reminderMinuteOfDay = null) }, colors = SwitchDefaults.colors(checkedTrackColor = c.gold))
                    }
                    OutlinedTextField(q.rewardText, { v -> q = q.copy(rewardText = v.take(80)) }, label = { Text(stringResource(R.string.field_reward)) }, singleLine = true, colors = fieldColors, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(q.note, { v -> q = q.copy(note = v) }, label = { Text(stringResource(R.string.field_note)) }, minLines = 2, colors = fieldColors, modifier = Modifier.fillMaxWidth())
                    Label(stringResource(R.string.stage_title))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        HabitStage.entries.forEach { st -> RtChip(stringResource(st.labelRes), q.stage == st, { q = q.copy(stage = st) }, color = c.teal) }
                    }
                }
            }
            Spacer(Modifier.height(8.dp))
        }
        Row(Modifier.fillMaxWidth().navigationBarsPadding().padding(16.dp)) {
            GlowButton(stringResource(R.string.action_save), icon = Icons.Rounded.Check, enabled = valid, modifier = Modifier.fillMaxWidth(), onClick = {
                scope.launch {
                    container.repo.saveQuest(build())
                    Reminders.reschedule(context, container)
                    kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Main.immediate) { navigator.back() }
                }
            })
        }
    }

    if (showTime) {
        val tp = rememberTimePickerState(initialHour = (q.reminderMinuteOfDay ?: 480) / 60, initialMinute = (q.reminderMinuteOfDay ?: 480) % 60, is24Hour = true)
        androidx.compose.material3.AlertDialog(
            onDismissRequest = { showTime = false },
            confirmButton = { TextButton(onClick = { q = q.copy(reminderMinuteOfDay = tp.hour * 60 + tp.minute); showTime = false }) { Text(stringResource(R.string.ok)) } },
            dismissButton = { TextButton(onClick = { showTime = false }) { Text(stringResource(R.string.cancel)) } },
            text = { TimePicker(tp) },
        )
    }
    if (showDeadline) {
        val dp = androidx.compose.material3.rememberDatePickerState()
        androidx.compose.material3.DatePickerDialog(
            onDismissRequest = { showDeadline = false },
            confirmButton = {
                TextButton(onClick = {
                    dp.selectedDateMillis?.let { q = q.copy(deadlineEpochDay = it / 86_400_000) }
                    showDeadline = false
                }) { Text(stringResource(R.string.ok)) }
            },
            dismissButton = { TextButton(onClick = { showDeadline = false }) { Text(stringResource(R.string.cancel)) } },
        ) { androidx.compose.material3.DatePicker(dp) }
    }
}

@Composable
fun Section(title: String, accent: androidx.compose.ui.graphics.Color, modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    LayeredCard(modifier.fillMaxWidth(), accent = accent, elevation = 4.dp) {
        Text(title.uppercase(), style = EyebrowStyle, color = accent)
        Spacer(Modifier.height(8.dp))
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) { content() }
    }
}

@Composable
fun Label(text: String) = Text(text, style = MaterialTheme.typography.labelMedium, color = Rt.colors.textSecondary)

