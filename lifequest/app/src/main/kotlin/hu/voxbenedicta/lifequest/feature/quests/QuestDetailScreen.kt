package hu.voxbenedicta.lifequest.feature.quests

import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.Canvas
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Archive
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Unarchive
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.lifequest.LifeState
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.habit.HabitMilestones
import hu.voxbenedicta.lifequest.domain.habit.Schedule
import hu.voxbenedicta.lifequest.domain.model.ActivityLog
import hu.voxbenedicta.lifequest.domain.model.FrequencyType
import hu.voxbenedicta.lifequest.domain.model.HabitStage
import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.ui.components.BranchChip
import hu.voxbenedicta.lifequest.ui.components.DetailTopBar
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.ui.platform.testTag
import hu.voxbenedicta.lifequest.ui.components.GhostButton
import hu.voxbenedicta.lifequest.ui.components.HexBadge
import hu.voxbenedicta.lifequest.ui.components.IconCircleButton
import hu.voxbenedicta.lifequest.ui.components.LayeredCard
import hu.voxbenedicta.lifequest.ui.components.Pill
import hu.voxbenedicta.lifequest.ui.components.RtChip
import hu.voxbenedicta.lifequest.ui.components.StatTile
import hu.voxbenedicta.lifequest.ui.components.XpBreakdownRow
import hu.voxbenedicta.lifequest.ui.theme.EyebrowStyle
import hu.voxbenedicta.lifequest.ui.theme.IconCatalog
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.ui.theme.labelRes
import hu.voxbenedicta.lifequest.util.formatDate
import hu.voxbenedicta.lifequest.util.formatRelativeDay
import kotlinx.coroutines.launch

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun QuestDetailScreen(questId: Long, navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val quest = state.questById[questId]
    var menu by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    var deleteLog by remember { mutableStateOf<ActivityLog?>(null) }
    if (quest == null) { Box(Modifier.fillMaxSize()); return }
    val branch = quest.branchId?.let { state.branchById[it] }
    val col = branch?.let { c.branchColor(it.hue) } ?: c.gold
    val stats = state.completions(quest.id)
    val logs = remember(state.logs, questId) { state.logs.filter { it.questId == questId }.sortedByDescending { it.timestamp } }

    Column(Modifier.fillMaxSize()) {
        DetailTopBar(quest.title, onBack = { navigator.back() }, subtitle = stringResource(quest.kind.labelRes)) {
            IconCircleButton(
                if (quest.favorite) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,
                stringResource(if (quest.favorite) R.string.favorite_remove else R.string.favorite_add),
                { scope.launch { container.repo.setFavorite(quest.id, !quest.favorite) } },
                tint = if (quest.favorite) c.statePerformance else c.textPrimary,
                modifier = Modifier.testTag("favorite_toggle"),
            )
            IconCircleButton(Icons.Rounded.Edit, stringResource(R.string.action_edit), { navigator.editQuest(quest.id) })
            Box {
                IconCircleButton(Icons.Rounded.MoreVert, stringResource(R.string.more_options), { menu = true })
                DropdownMenu(menu, onDismissRequest = { menu = false }) {
                    DropdownMenuItem(
                        text = { Text(stringResource(if (quest.archived) R.string.action_unarchive else R.string.action_archive)) },
                        leadingIcon = { Icon(if (quest.archived) Icons.Rounded.Unarchive else Icons.Rounded.Archive, null) },
                        onClick = { menu = false; scope.launch { container.repo.setQuestArchived(quest.id, !quest.archived) } },
                    )
                    DropdownMenuItem(text = { Text(stringResource(R.string.action_delete)) }, leadingIcon = { Icon(Icons.Rounded.Delete, null) }, onClick = { menu = false; confirmDelete = true })
                }
            }
        }
        LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item {
                LayeredCard(Modifier.fillMaxWidth(), accent = col) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        HexBadge(IconCatalog.of(quest.iconKey), col, size = 64.dp)
                        Spacer(Modifier.width(14.dp))
                        Column(Modifier.weight(1f)) {
                            Text(quest.title, style = MaterialTheme.typography.titleLarge, color = c.textPrimary)
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                BranchChip(branch)
                                quest.subskillId?.let { sid -> state.subskills.firstOrNull { it.id == sid } }?.let { Pill(it.name, col) }
                                if (quest.isHabit) Pill(stringResource(quest.stage.labelRes), c.teal)
                            }
                        }
                    }
                    if (quest.description.isNotBlank()) {
                        Spacer(Modifier.height(8.dp))
                        Text(quest.description, style = MaterialTheme.typography.bodyMedium, color = c.textSecondary)
                    }
                    Spacer(Modifier.height(12.dp))
                    hu.voxbenedicta.lifequest.ui.components.AdaptiveRow(Modifier.fillMaxWidth(), spacing = 8.dp, fitByWords = true) {
                        StatTile(stats.total.toString(), stringResource(R.string.completions), Modifier, accent = col)
                        StatTile("${state.progress.questXp[quest.id] ?: 0}", stringResource(R.string.xp_earned), Modifier, accent = c.gold)
                        StatTile(
                            stats.lastTimestamp?.let { formatRelativeDay(it, state.today) } ?: "–",
                            stringResource(R.string.last_done), Modifier, accent = c.teal,
                        )
                    }
                    if (quest.isHabit) Schedule.weeklyTarget(quest.frequency)?.let { target ->
                        Spacer(Modifier.height(8.dp))
                        Text(stringResource(R.string.week_progress_long, stats.thisWeek, target), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                    }
                    Spacer(Modifier.height(12.dp))
                    TierButtons(quest)
                    Spacer(Modifier.height(8.dp))
                    Text(stringResource(R.string.tier_hint), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
                    Spacer(Modifier.height(8.dp))
                    GhostButton(stringResource(R.string.action_focus), onClick = { container.startFocus(quest.id, Tier.NORMAL); navigator.focus() }, icon = Icons.Rounded.PlayArrow, modifier = Modifier.fillMaxWidth())
                }
            }
            item(key = "journal") { hu.voxbenedicta.lifequest.feature.engage.PersonalJournalCard(hu.voxbenedicta.lifequest.domain.engage.JournalTarget.QUEST, quest.id) }
            if (quest.isHabit) {
                item { HabitMap(stats.total, col) }
                item { StageCard(quest, onStage = { st -> scope.launch { container.repo.saveQuest(quest.copy(stage = st)) } }) }
                item { HabitInfo(quest, state) }
            } else {
                item { QuestInfo(quest) }
            }
            if (logs.isNotEmpty()) {
                item { Text(stringResource(R.string.history).uppercase(), style = EyebrowStyle, color = c.gold, modifier = Modifier.padding(top = 4.dp)) }
                items(logs.take(30), key = { it.id }) { l -> LogRow(l, state, onDelete = { deleteLog = l }) }
            }
        }
    }

    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text(stringResource(R.string.delete_quest_title)) },
            text = { Text(stringResource(R.string.delete_quest_text)) },
            confirmButton = { TextButton(onClick = { confirmDelete = false; scope.launch { container.repo.deleteQuest(quest.id) }; navigator.back() }) { Text(stringResource(R.string.action_delete), color = c.danger) } },
            dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text(stringResource(R.string.cancel)) } },
        )
    }
    deleteLog?.let { l ->
        AlertDialog(
            onDismissRequest = { deleteLog = null },
            title = { Text(stringResource(R.string.delete_log_title)) },
            text = { Text(stringResource(R.string.delete_log_text, l.xp)) },
            confirmButton = { TextButton(onClick = { deleteLog = null; scope.launch { container.repo.deleteLog(l.id) } }) { Text(stringResource(R.string.action_delete), color = c.danger) } },
            dismissButton = { TextButton(onClick = { deleteLog = null }) { Text(stringResource(R.string.cancel)) } },
        )
    }
}

/** The habit's own progress map: ten cumulative milestones along a path. */
@Composable
fun HabitMap(count: Int, color: androidx.compose.ui.graphics.Color) {
    val c = Rt.colors
    val reached = HabitMilestones.reached(count)
    val next = HabitMilestones.next(count)
    LayeredCard(Modifier.fillMaxWidth(), accent = color) {
        Text(stringResource(R.string.habit_map).uppercase(), style = EyebrowStyle, color = color)
        Text(
            if (next != null) stringResource(R.string.habit_map_next, count, next) else stringResource(R.string.habit_map_all, count),
            style = MaterialTheme.typography.bodySmall, color = c.textSecondary,
        )
        Spacer(Modifier.height(8.dp))
        val t = HabitMilestones.THRESHOLDS
        Box(Modifier.fillMaxWidth().height(120.dp)) {
            Canvas(Modifier.fillMaxSize()) {
                val pts = t.indices.map { i ->
                    val x = size.width * (0.06f + 0.88f * i / (t.size - 1))
                    val y = size.height * (if (i % 2 == 0) 0.32f else 0.62f)
                    Offset(x, y)
                }
                for (i in 0 until pts.size - 1) {
                    val done = t[i + 1] <= count
                    drawLine(if (done) color else c.surfaceHighest, pts[i], pts[i + 1], strokeWidth = 4.dp.toPx(), cap = StrokeCap.Round)
                }
                pts.forEachIndexed { i, p ->
                    val done = t[i] in reached
                    if (done) drawCircle(color.copy(alpha = 0.3f * c.glow), 13.dp.toPx(), p)
                    drawCircle(if (done) color else c.surfaceHighest, 8.dp.toPx(), p)
                    drawCircle(if (done) androidx.compose.ui.graphics.Color.White.copy(alpha = 0.7f) else c.outlineStrong, 8.dp.toPx(), p, style = Stroke(1.5.dp.toPx()))
                    if (t[i] == next) drawCircle(Brush.radialGradient(listOf(c.gold.copy(alpha = 0.5f), androidx.compose.ui.graphics.Color.Transparent), center = p, radius = 16.dp.toPx()), 16.dp.toPx(), p)
                }
            }
            Row(Modifier.fillMaxWidth().align(Alignment.BottomCenter)) {
                t.forEach { th ->
                    Text("$th", style = MaterialTheme.typography.labelSmall, color = if (th in reached) c.textPrimary else c.textTertiary, textAlign = TextAlign.Center, modifier = Modifier.weight(1f), maxLines = 1)
                }
            }
        }
    }
}

/** Self-assessment: the user decides when a habit has become routine. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun StageCard(quest: Quest, onStage: (HabitStage) -> Unit) {
    val c = Rt.colors
    LayeredCard(Modifier.fillMaxWidth(), accent = c.teal, elevation = 4.dp) {
        Text(stringResource(R.string.stage_title).uppercase(), style = EyebrowStyle, color = c.teal)
        Text(stringResource(R.string.stage_text), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
        Spacer(Modifier.height(8.dp))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            HabitStage.entries.forEach { st -> RtChip(stringResource(st.labelRes), quest.stage == st, { onStage(st) }, color = c.teal) }
        }
    }
}

@Composable
private fun HabitInfo(quest: Quest, state: LifeState) {
    val c = Rt.colors
    val anchor = quest.anchorQuestId?.let { state.questById[it] }
    val stackedAfter = state.quests.filter { it.anchorQuestId == quest.id && !it.archived }
    LayeredCard(Modifier.fillMaxWidth(), elevation = 2.dp) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            InfoLine(stringResource(R.string.field_frequency), frequencyText(quest))
            InfoLine(stringResource(R.string.field_time_of_day), stringResource(quest.timeOfDay.labelRes))
            if (quest.triggerText.isNotBlank()) InfoLine(stringResource(R.string.field_trigger), quest.triggerText)
            anchor?.let { InfoLine(stringResource(R.string.field_anchor), stringResource(R.string.after_x, it.title)) }
            if (stackedAfter.isNotEmpty()) InfoLine(stringResource(R.string.field_followed_by), stackedAfter.joinToString(" → ") { it.title })
            quest.reminderMinuteOfDay?.let { InfoLine(stringResource(R.string.field_reminder), "%02d:%02d".format(it / 60, it % 60)) }
            if (quest.rewardText.isNotBlank()) InfoLine(stringResource(R.string.field_reward), quest.rewardText)
            if (quest.note.isNotBlank()) InfoLine(stringResource(R.string.field_note), quest.note)
            InfoLine(stringResource(R.string.field_tiers), Tier.entries.map { "${stringResource(it.labelRes)}: ${tierText(quest, it)}" }.joinToString(" · "))
        }
    }
}

@Composable
private fun QuestInfo(quest: Quest) {
    LayeredCard(Modifier.fillMaxWidth(), elevation = 2.dp) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            InfoLine(stringResource(R.string.field_tiers), Tier.entries.map { "${stringResource(it.labelRes)}: ${tierText(quest, it)}" }.joinToString(" · "))
            if (quest.frequency.type != FrequencyType.FLEXIBLE) InfoLine(stringResource(R.string.field_frequency), frequencyText(quest))
            quest.estimatedMinutes?.let { InfoLine(stringResource(R.string.field_duration), stringResource(R.string.minutes_n, it)) }
            quest.deadlineEpochDay?.let { InfoLine(stringResource(R.string.field_deadline), formatDate(it)) }
            InfoLine(stringResource(R.string.field_difficulty), "★".repeat(quest.difficulty))
            if (quest.xpPerUnit > 0) InfoLine(stringResource(R.string.field_xp_per_unit), "${fmtAmount(quest.xpPerUnit)} XP / ${unitText(quest.unit, quest.customUnit, 1.0)}")
        }
    }
}

@Composable
fun InfoLine(label: String, value: String) {
    val c = Rt.colors
    Row {
        Text(label, style = MaterialTheme.typography.labelMedium, color = c.textTertiary, modifier = Modifier.weight(0.4f))
        Text(value, style = MaterialTheme.typography.bodyMedium, color = c.textPrimary, modifier = Modifier.weight(0.6f))
    }
}

@Composable
fun frequencyText(q: Quest): String {
    val f = q.frequency
    val locale = hu.voxbenedicta.lifequest.util.currentLocale()
    return when (f.type) {
        FrequencyType.FLEXIBLE -> stringResource(R.string.freq_flexible)
        FrequencyType.DAILY -> stringResource(R.string.freq_daily)
        FrequencyType.TIMES_PER_WEEK -> stringResource(R.string.freq_times_per_week_n, f.timesPerWeek)
        FrequencyType.WEEKDAYS -> java.time.DayOfWeek.entries.filter { f.weekdays and (1 shl (it.value - 1)) != 0 }
            .joinToString(", ") { it.getDisplayName(java.time.format.TextStyle.SHORT, locale) }
        FrequencyType.EVERY_N_DAYS -> stringResource(R.string.freq_every_n_days_n, f.everyNDays)
    }
}

@Composable
fun LogRow(l: ActivityLog, state: LifeState, onDelete: (() -> Unit)?) {
    val c = Rt.colors
    var open by remember { mutableStateOf(false) }
    val b = l.branchId?.let { state.branchById[it] }
    LayeredCard(Modifier.fillMaxWidth(), contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp), elevation = 1.dp, onClick = { open = !open }) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(l.title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(
                    listOfNotNull(
                        formatRelativeDay(l.timestamp, state.today),
                        l.tier?.let { stringResource(it.labelRes) },
                        l.amount?.let { a -> "${fmtAmount(a)} ${unitText(l.unit, "", a)}".trim() }?.takeIf { l.unit != hu.voxbenedicta.lifequest.domain.model.QuantityUnit.NONE },
                        b?.name,
                        if (l.comeback) stringResource(R.string.comeback_tag) else null,
                    ).joinToString(" · "),
                    style = MaterialTheme.typography.labelSmall, color = c.textTertiary, maxLines = 2,
                )
            }
            Text("+${l.xp}", style = MaterialTheme.typography.titleSmall, color = c.gold)
            if (onDelete != null) {
                Spacer(Modifier.width(4.dp))
                IconCircleButton(Icons.Rounded.Delete, stringResource(R.string.action_delete), onDelete, size = 34.dp, filled = false, tint = c.textTertiary)
            }
        }
        if (open && l.breakdown.isNotEmpty()) {
            Spacer(Modifier.height(6.dp))
            XpBreakdownRow(l.breakdown, l.xp, { xpPartLabel(it) })
        }
    }
}

