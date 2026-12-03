package hu.voxbenedicta.lifequest.feature.home

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.platform.testTag
import androidx.compose.material3.TextButton
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.lifequest.LifeState
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.habit.Availability
import hu.voxbenedicta.lifequest.domain.habit.Schedule
import hu.voxbenedicta.lifequest.domain.model.DailyState
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.domain.recommend.Reason
import hu.voxbenedicta.lifequest.domain.recommend.RecommendContext
import hu.voxbenedicta.lifequest.domain.recommend.Recommender
import hu.voxbenedicta.lifequest.feature.quests.tierText
import hu.voxbenedicta.lifequest.navigation.LocalCompleter
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.ui.components.BranchChip
import hu.voxbenedicta.lifequest.ui.components.GhostButton
import hu.voxbenedicta.lifequest.ui.components.GlowButton
import hu.voxbenedicta.lifequest.ui.components.HexBadge
import hu.voxbenedicta.lifequest.ui.components.LayeredCard
import hu.voxbenedicta.lifequest.ui.components.Pill
import hu.voxbenedicta.lifequest.ui.components.RtChip
import hu.voxbenedicta.lifequest.ui.theme.EyebrowStyle
import hu.voxbenedicta.lifequest.ui.theme.IconCatalog
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.ui.theme.labelRes
import kotlinx.coroutines.launch
import java.time.LocalTime

@Composable
fun reasonText(r: Reason): String = stringResource(
    when (r) {
        Reason.FITS_TIME -> R.string.reason_fits_time
        Reason.ENERGY_MATCH -> R.string.reason_energy
        Reason.HABIT_RHYTHM -> R.string.reason_habit
        Reason.ACTIVE_PROJECT -> R.string.reason_project
        Reason.TIME_OF_DAY -> R.string.reason_time_of_day
        Reason.FRESH_AREA -> R.string.reason_fresh
        Reason.CREATIVE -> R.string.reason_creative
        Reason.RESTFUL -> R.string.reason_restful
        Reason.QUICK_WIN -> R.string.reason_quick
    },
)

/** "What should I do now?" — local suggestions from time, state and active projects. */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun WhatNowSheet(state: LifeState, onDismiss: () -> Unit, navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val completer = LocalCompleter.current
    var minutes by remember { mutableStateOf<Int?>(15) }
    var mood by remember { mutableStateOf(state.dayState?.state) }
    val recs = remember(state, minutes, mood) {
        Recommender.recommend(
            RecommendContext(
                state.today, Recommender.timeOfDay(LocalTime.now().hour), mood, minutes, state.quests, state.completions,
                state.branches, state.projects, state.lastBranchDay,
            ),
        )
    }
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = c.surface) {
        Column(Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 18.dp).navigationBarsPadding().padding(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(stringResource(R.string.what_now), style = MaterialTheme.typography.headlineSmall, color = c.textPrimary)
            Text(stringResource(R.string.what_now_text), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
            Text(stringResource(R.string.time_available), style = MaterialTheme.typography.labelLarge, color = c.textSecondary)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(5, 10, 15, 30, 60).forEach { m -> RtChip(stringResource(R.string.minutes_n, m), minutes == m, { minutes = m }) }
                RtChip(stringResource(R.string.any_time), minutes == null, { minutes = null })
            }
            Text(stringResource(R.string.day_state_question), style = MaterialTheme.typography.labelLarge, color = c.textSecondary)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                DailyState.entries.filter { it != DailyState.CUSTOM }.forEach { s -> RtChip(stringResource(s.labelRes), mood == s, { mood = if (mood == s) null else s }, color = stateColor(s)) }
            }
            if (recs.isEmpty()) {
                Text(stringResource(R.string.what_now_empty), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary)
            }
            // 3.0: in the evening, rest comes first.
            val hour = LocalTime.now().hour
            if (hu.voxbenedicta.lifequest.domain.regen.Regeneration.isEvening(hour)) {
                LayeredCard(Modifier.fillMaxWidth().testTag("what_now_evening"), accent = c.violet, contentPadding = PaddingValues(14.dp), onClick = { onDismiss(); navigator.evening() }) {
                    Text(stringResource(R.string.evening_card_title), style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                    Text(stringResource(R.string.evening_card_text), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                }
            }
            // One clear next step at a time (less to decide); "something else" shows the next one.
            var pick by remember(recs) { mutableStateOf(0) }
            recs.getOrNull(pick % recs.size.coerceAtLeast(1))?.let { listOf(it) }.orEmpty().forEach { r ->
                val b = r.quest.branchId?.let { state.branchById[it] }
                val col = b?.let { c.branchColor(it.hue) } ?: c.gold
                LayeredCard(Modifier.fillMaxWidth(), accent = col, contentPadding = PaddingValues(14.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        HexBadge(IconCatalog.of(r.quest.iconKey), col, size = 40.dp)
                        Spacer(Modifier.width(10.dp))
                        Column(Modifier.weight(1f)) {
                            Text(r.quest.title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            Text(
                                stringResource(r.tier.labelRes) + " · " + tierText(r.quest, r.tier) + (r.minutes?.let { " · ~" + stringResource(R.string.minutes_n, it) } ?: ""),
                                style = MaterialTheme.typography.labelMedium, color = c.textSecondary,
                            )
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        BranchChip(b)
                        r.reasons.take(3).forEach { Pill(reasonText(it), c.teal) }
                    }
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        GhostButton(stringResource(R.string.action_focus), onClick = {
                            container.startFocus(r.quest.id, r.tier, hu.voxbenedicta.lifequest.domain.engage.SessionOrigin.RECOMMENDATION); onDismiss(); navigator.focus()
                        }, icon = Icons.Rounded.PlayArrow, compact = true, modifier = Modifier.weight(1f))
                        GlowButton(stringResource(R.string.action_done), onClick = { completer.complete(r.quest.id, r.tier, origin = hu.voxbenedicta.lifequest.domain.engage.SessionOrigin.RECOMMENDATION); onDismiss() }, compact = true, modifier = Modifier.weight(1f))
                    }
                }
            }
            if (recs.size > 1) {
                TextButton(onClick = { pick++ }, modifier = Modifier.testTag("what_now_other")) {
                    Text(stringResource(R.string.what_now_other, (pick % recs.size) + 1, recs.size), color = c.gold)
                }
            }
        }
    }
}

/** Document something in seconds: tick a quest or log a free activity. */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun QuickLogSheet(state: LifeState, onDismiss: () -> Unit) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val completer = LocalCompleter.current
    val scope = rememberCoroutineScope()
    var title by remember { mutableStateOf("") }
    var branchId by remember { mutableStateOf(state.activeBranches.firstOrNull()?.id) }
    var minutes by remember { mutableStateOf(15) }
    val quick = remember(state) {
        state.quests.filter { !it.archived && Schedule.availability(it, state.completions(it.id), state.today) == Availability.AVAILABLE }
            .sortedWith(compareBy({ if (it.isHabit) 0 else 1 }, { -(state.completions(it.id).total) })).take(8)
    }
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = c.surface) {
        Column(Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 18.dp).navigationBarsPadding().padding(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(stringResource(R.string.quick_log), style = MaterialTheme.typography.headlineSmall, color = c.textPrimary)
            if (quick.isNotEmpty()) {
                Text(stringResource(R.string.quick_tick).uppercase(), style = EyebrowStyle, color = c.gold)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    quick.forEach { q ->
                        RtChip(q.title, false, { completer.complete(q.id, Tier.NORMAL); onDismiss() }, icon = IconCatalog.of(q.iconKey))
                    }
                }
                Text(stringResource(R.string.quick_tick_hint), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
            }
            Text(stringResource(R.string.quick_free).uppercase(), style = EyebrowStyle, color = c.teal)
            OutlinedTextField(
                title, { title = it.take(80) }, label = { Text(stringResource(R.string.quick_what)) }, singleLine = true,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences), modifier = Modifier.fillMaxWidth(),
            )
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                state.activeBranches.forEach { b -> RtChip(b.name, branchId == b.id, { branchId = b.id }, color = c.branchColor(b.hue), icon = IconCatalog.of(b.iconKey)) }
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(5, 10, 15, 20, 30, 45, 60).forEach { m -> RtChip(stringResource(R.string.minutes_n, m), minutes == m, { minutes = m }) }
            }
            val xp = hu.voxbenedicta.lifequest.domain.xp.XpCalculator.forQuickLog(minutes, state.settings.xpRules).total
            GlowButton(
                stringResource(R.string.quick_log_action, xp), icon = Icons.Rounded.Bolt, enabled = title.isNotBlank(),
                onClick = {
                    // App scope: the sheet (and its scope) is gone a frame later.
                    container.appScope.launch {
                        val r = container.repo.quickLog(title.trim(), branchId, null, minutes)
                        container.celebrate(r)
                    }
                    onDismiss()
                },
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}
