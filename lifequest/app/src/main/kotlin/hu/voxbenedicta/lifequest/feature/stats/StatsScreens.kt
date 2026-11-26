package hu.voxbenedicta.lifequest.feature.stats

import androidx.compose.ui.text.style.TextAlign
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.background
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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.MenuBook
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.CalendarMonth
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.Insights
import androidx.compose.material.icons.rounded.Repeat
import androidx.compose.material.icons.rounded.Timer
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.habit.HabitMilestones
import hu.voxbenedicta.lifequest.domain.stats.LifeStats
import hu.voxbenedicta.lifequest.domain.stats.Period
import hu.voxbenedicta.lifequest.feature.quests.LogRow
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.ui.charts.ChartLegend
import hu.voxbenedicta.lifequest.ui.charts.ChartPalette
import hu.voxbenedicta.lifequest.ui.charts.ChartSeries
import hu.voxbenedicta.lifequest.ui.charts.ChartTable
import hu.voxbenedicta.lifequest.ui.charts.ColumnChart
import hu.voxbenedicta.lifequest.ui.charts.DonutChart
import hu.voxbenedicta.lifequest.ui.charts.Heatmap
import hu.voxbenedicta.lifequest.ui.charts.LineChart
import hu.voxbenedicta.lifequest.ui.charts.RadarAxis
import hu.voxbenedicta.lifequest.ui.charts.RadarChart
import hu.voxbenedicta.lifequest.ui.charts.Slice
import hu.voxbenedicta.lifequest.ui.components.DetailTopBar
import hu.voxbenedicta.lifequest.ui.components.EmptyState
import hu.voxbenedicta.lifequest.ui.components.GhostButton
import hu.voxbenedicta.lifequest.ui.components.LayeredCard
import hu.voxbenedicta.lifequest.ui.components.ProgressRing
import hu.voxbenedicta.lifequest.ui.components.ScreenTitle
import hu.voxbenedicta.lifequest.ui.components.Segmented
import hu.voxbenedicta.lifequest.ui.components.StatTile
import hu.voxbenedicta.lifequest.ui.theme.EyebrowStyle
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.util.formatDate
import hu.voxbenedicta.lifequest.util.formatDayShort
import hu.voxbenedicta.lifequest.util.formatDuration
import hu.voxbenedicta.lifequest.util.formatMonth

private fun count(p: Period) = when (p) { Period.DAY -> 14; Period.WEEK -> 12; Period.MONTH -> 12; Period.YEAR -> 5 }

@Composable
fun StatsScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    var period by rememberSaveable { mutableStateOf(Period.WEEK) }
    val buckets = remember(state.logs, period, state.today) { LifeStats.buckets(state.logs, period, state.today, count(period)) }
    val labels = buckets.map {
        when (period) {
            Period.MONTH -> formatMonth(it.startDay)
            Period.YEAR -> java.time.LocalDate.ofEpochDay(it.startDay).year.toString()
            else -> formatDayShort(it.startDay)
        }
    }
    val from = buckets.firstOrNull()?.startDay ?: state.today.toEpochDay()
    val cumulative = remember(state.logs, from, state.today) { LifeStats.cumulative(state.logs, from, state.today.toEpochDay()) }
    val heat = remember(state.logs, state.today) { LifeStats.heatmap(state.logs, state.today, 26) }
    val inRange = remember(state.logs, from) { state.logs.filter { it.epochDay >= from } }

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item {
            ScreenTitle(stringResource(R.string.nav_stats), eyebrow = stringResource(R.string.stats_eyebrow), contentPadding = PaddingValues(start = 4.dp, top = 12.dp, bottom = 4.dp)) {
                GhostButton(stringResource(R.string.journal), onClick = navigator::journal, icon = Icons.AutoMirrored.Rounded.MenuBook, compact = true)
            }
        }
        item { Text(stringResource(R.string.stats_neutral_note), style = MaterialTheme.typography.bodySmall, color = c.textSecondary) }
        if (state.loaded && state.logs.isEmpty()) {
            item { EmptyState(Icons.Rounded.Insights, stringResource(R.string.stats_empty_title), stringResource(R.string.stats_empty_text)) }
            return@LazyColumn
        }
        item {
            Text(stringResource(R.string.lifetime).uppercase(), style = EyebrowStyle, color = c.gold)
            Spacer(Modifier.height(6.dp))
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StatTile("${state.progress.totalXp}", stringResource(R.string.total_xp_label), Modifier.weight(1f).fillMaxHeight(), Icons.Rounded.AutoAwesome, c.gold)
                    StatTile("${state.progress.completedQuests}", stringResource(R.string.quests_done), Modifier.weight(1f).fillMaxHeight(), Icons.Rounded.CheckCircle, c.stateStable)
                }
                Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StatTile(formatDuration(state.progress.totalMinutes * 60), stringResource(R.string.active_time), Modifier.weight(1f).fillMaxHeight(), Icons.Rounded.Timer, c.teal)
                    StatTile("${state.progress.activeDays}", stringResource(R.string.active_days), Modifier.weight(1f).fillMaxHeight(), Icons.Rounded.CalendarMonth, c.violet)
                }
                Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StatTile("${state.quests.filter { it.isHabit }.sumOf { state.completions(it.id).total }}", stringResource(R.string.habit_reps), Modifier.weight(1f).fillMaxHeight(), Icons.Rounded.Repeat, c.teal)
                    StatTile("${state.unlocked.size}", stringResource(R.string.achievements_count), Modifier.weight(1f).fillMaxHeight(), Icons.Rounded.EmojiEvents, c.gold)
                }
            }
        }
        item {
            Segmented(Period.entries, period, label = { stringResource(when (it) { Period.DAY -> R.string.period_daily; Period.WEEK -> R.string.period_weekly; Period.MONTH -> R.string.period_monthly; Period.YEAR -> R.string.period_yearly }) }, onSelect = { period = it })
        }
        item {
            ChartCard(stringResource(R.string.chart_xp), stringResource(R.string.chart_xp_sub), table = {
                ChartTable(listOf("", "XP", stringResource(R.string.quests_done), stringResource(R.string.active_time)), buckets.mapIndexed { i, b -> listOf(labels[i], "${b.xp}", "${b.count}", formatDuration(b.minutes * 60)) })
            }) {
                ColumnChart(listOf(ChartSeries("XP", ChartPalette.single(c), buckets.map { it.xp.toFloat() })), labels, Modifier.fillMaxWidth().height(180.dp))
            }
        }
        item {
            ChartCard(stringResource(R.string.chart_cumulative), stringResource(R.string.chart_cumulative_sub), table = {
                ChartTable(listOf("", "XP"), cumulative.filterIndexed { i, _ -> i % maxOf(1, cumulative.size / 8) == 0 || i == cumulative.lastIndex }.map { listOf(formatDayShort(it.first), "${it.second}") })
            }) {
                LineChart(listOf(ChartSeries("XP", ChartPalette.learned(c), cumulative.map { it.second.toFloat() })), cumulative.map { formatDayShort(it.first) }, Modifier.fillMaxWidth().height(180.dp))
            }
        }
        item {
            val maxXp = state.activeBranches.maxOfOrNull { state.progress.branchXp[it.id] ?: 0 }?.coerceAtLeast(1) ?: 1
            val axes = state.activeBranches.map { b -> RadarAxis(b.name, (state.progress.branchXp[b.id] ?: 0).toFloat() / maxXp, c.branchColor(b.hue)) }
            ChartCard(stringResource(R.string.chart_radar), stringResource(R.string.chart_radar_sub), table = {
                ChartTable(listOf("", stringResource(R.string.level_label), "XP"), state.activeBranches.map { b -> listOf(b.name, "${state.progress.branchLevel(b.id).level}", "${state.progress.branchXp[b.id] ?: 0}") })
            }) {
                if (axes.size >= 3) RadarChart(axes, Modifier.fillMaxWidth().height(280.dp)) else Text(stringResource(R.string.radar_need_three), color = c.textTertiary)
            }
        }
        item {
            ChartCard(stringResource(R.string.chart_heatmap), stringResource(R.string.chart_heatmap_sub), table = {
                ChartTable(listOf("", "XP", stringResource(R.string.quests_done)), heat.filter { it.xp > 0 }.takeLast(14).map { listOf(formatDate(it.epochDay), "${it.xp}", "${it.count}") })
            }) {
                Heatmap(heat, c.teal, Modifier.fillMaxWidth()) { d -> "${formatDate(d.epochDay)}: ${d.xp} XP · ${d.count}" }
            }
        }
        item {
            val byBranch = LifeStats.xpByBranch(inRange).entries.sortedByDescending { it.value }
            val slices = byBranch.map { (bid, xp) ->
                val b = bid?.let { state.branchById[it] }
                Slice(b?.name ?: stringResource(R.string.other), xp.toFloat(), b?.let { c.branchColor(it.hue) } ?: ChartPalette.other(c))
            }
            ChartCard(stringResource(R.string.chart_distribution), stringResource(R.string.chart_distribution_sub), table = {
                ChartTable(listOf("", "XP"), slices.map { listOf(it.label, "${it.value.toInt()}") })
            }) {
                if (slices.isEmpty()) Text(stringResource(R.string.nothing_in_range), color = c.textTertiary) else Row(verticalAlignment = Alignment.CenterVertically) {
                    DonutChart(slices, stringResource(R.string.total), "${slices.sumOf { it.value.toInt() }} XP", Modifier.size(160.dp), valueFormat = { "${it.toInt()} XP" })
                    Spacer(Modifier.width(12.dp))
                    ChartLegend(slices.map { it.label to it.color }, modifier = Modifier.weight(1f))
                }
            }
        }
        item { Text(stringResource(R.string.habit_progress).uppercase(), style = EyebrowStyle, color = c.teal) }
        items(state.quests.filter { it.isHabit && !it.archived }, key = { "h${it.id}" }) { h ->
            val n = state.completions(h.id).total
            val next = HabitMilestones.next(n)
            val col = h.branchId?.let { state.branchById[it] }?.let { c.branchColor(it.hue) } ?: c.teal
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(c.surfaceRaised).padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                ProgressRing(HabitMilestones.fractionToNext(n), size = 44.dp, stroke = 4.dp, color = col) { Text("$n", style = MaterialTheme.typography.labelLarge, color = c.textPrimary) }
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(h.title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(if (next != null) stringResource(R.string.next_milestone_at, next) else stringResource(R.string.all_milestones), style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
                }
            }
        }
        if (state.projects.isNotEmpty()) {
            item { Text(stringResource(R.string.project_progress).uppercase(), style = EyebrowStyle, color = c.gold) }
            items(state.projects, key = { "p${it.id}" }) { p ->
                val prog = state.projectProgress(p)
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(c.surfaceRaised).padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    ProgressRing(prog.fraction, size = 44.dp, stroke = 4.dp, color = c.gold) { Text("${prog.percent}", style = MaterialTheme.typography.labelLarge, color = c.textPrimary) }
                    Spacer(Modifier.width(12.dp))
                    Text(p.title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                }
            }
        }
    }
}

@Composable
private fun ChartCard(title: String, subtitle: String, table: @Composable () -> Unit, chart: @Composable () -> Unit) {
    val c = Rt.colors
    var showTable by rememberSaveable(title) { mutableStateOf(false) }
    LayeredCard(Modifier.fillMaxWidth(), elevation = 6.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
            }
            androidx.compose.material3.TextButton(onClick = { showTable = !showTable }) { Text(stringResource(if (showTable) R.string.show_chart else R.string.show_table)) }
        }
        Spacer(Modifier.height(10.dp))
        if (showTable) table() else chart()
    }
}

/** The development journal: every documented step, grouped by day, with transparent XP. */
@Composable
fun JournalScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    val byDay = remember(state.logs) { state.logs.sortedByDescending { it.timestamp }.groupBy { it.epochDay } }
    Column(Modifier.fillMaxSize()) {
        DetailTopBar(stringResource(R.string.journal), onBack = { navigator.back() }, subtitle = stringResource(R.string.journal_eyebrow))
        LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (byDay.isEmpty()) item { EmptyState(Icons.AutoMirrored.Rounded.MenuBook, stringResource(R.string.stats_empty_title), stringResource(R.string.stats_empty_text)) }
            byDay.entries.take(120).forEach { (day, logs) ->
                item(key = "d$day") {
                    Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(formatDate(day), style = MaterialTheme.typography.titleSmall, color = c.textPrimary, modifier = Modifier.weight(1f))
                        Text("+${logs.sumOf { it.xp }} XP", style = MaterialTheme.typography.labelLarge, color = c.gold)
                    }
                }
                items(logs, key = { it.id }) { l -> LogRow(l, state, onDelete = null) }
            }
        }
    }
}

