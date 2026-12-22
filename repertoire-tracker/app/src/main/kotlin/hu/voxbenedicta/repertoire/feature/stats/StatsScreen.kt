package hu.voxbenedicta.repertoire.feature.stats

import androidx.compose.material.icons.rounded.History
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
import androidx.compose.material.icons.rounded.BarChart
import androidx.compose.material.icons.rounded.Insights
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.LibraryMusic
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.Speed
import androidx.compose.material.icons.rounded.TableRows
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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.stats.Estimator
import hu.voxbenedicta.repertoire.domain.stats.StatsCalculator
import hu.voxbenedicta.repertoire.domain.stats.StatsPeriod
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.charts.ChartLegend
import hu.voxbenedicta.repertoire.ui.charts.ChartPalette
import hu.voxbenedicta.repertoire.ui.charts.ChartSeries
import hu.voxbenedicta.repertoire.ui.charts.ChartTable
import hu.voxbenedicta.repertoire.ui.charts.ColumnChart
import hu.voxbenedicta.repertoire.ui.charts.DonutChart
import hu.voxbenedicta.repertoire.ui.charts.LineChart
import hu.voxbenedicta.repertoire.ui.charts.Slice
import hu.voxbenedicta.repertoire.ui.components.EmptyState
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.LayeredProgressBar
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.components.ScreenTitle
import hu.voxbenedicta.repertoire.ui.components.StatTile
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.format1
import hu.voxbenedicta.repertoire.util.formatDayShort
import hu.voxbenedicta.repertoire.util.formatDuration
import hu.voxbenedicta.repertoire.util.formatMonth
import hu.voxbenedicta.repertoire.util.formatDate
import hu.voxbenedicta.repertoire.ui.charts.AstrolabeDial
import hu.voxbenedicta.repertoire.ui.charts.StarCalendar
import hu.voxbenedicta.repertoire.ui.charts.engravedBrush
import hu.voxbenedicta.repertoire.ui.theme.Cinzel
import hu.voxbenedicta.repertoire.ui.theme.NumeralStyle

private fun bucketCount(p: StatsPeriod) = when (p) {
    StatsPeriod.DAY -> 14
    StatsPeriod.WEEK -> 12
    StatsPeriod.MONTH -> 12
}

@Composable
fun StatsScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    val crossings by container.activity.dailyCrossings.collectAsStateWithLifecycle(emptyList())
    var period by rememberSaveable { mutableStateOf(StatsPeriod.WEEK) }
    val today = overview.todayDate

    val buckets = remember(overview.activity, period, today) {
        StatsCalculator.buckets(overview.activity, period, today, bucketCount(period))
    }
    val fromDay = buckets.firstOrNull()?.startDay ?: today.toEpochDay()
    val cumulative = remember(crossings, fromDay, today) { StatsCalculator.cumulativeFromCrossings(crossings, fromDay, today.toEpochDay()) }
    val rangeActivity = remember(overview.activity, fromDay) { overview.activity.filter { it.epochDay >= fromDay } }
    val totalSecs = buckets.sumOf { it.practiceSeconds }
    val totalLearned = buckets.sumOf { it.newLearned }
    val totalStable = buckets.sumOf { it.newStable }
    val totalTransitions = buckets.sumOf { it.newStableTransitions }
    val rate = Estimator.rate(overview.activity, today.toEpochDay(), Estimator.Metric.LEARNED)
    val labelFor: @Composable (Long) -> String = { day ->
        when (period) {
            StatsPeriod.MONTH -> formatMonth(day)
            else -> formatDayShort(day)
        }
    }
    val bucketLabels = buckets.map { labelFor(it.startDay) }
    val learnedName = stringResource(R.string.state_learned)
    val stableName = stringResource(R.string.state_stable)
    val perfName = stringResource(R.string.state_performance)
    val listState = androidx.compose.foundation.lazy.rememberLazyListState()
    hu.voxbenedicta.repertoire.ui.cosmos.TrackParallax(listState)
    val secondsByDay = remember(overview.activity) {
        overview.activity.groupBy { it.epochDay }.mapValues { (_, l) -> l.sumOf { it.practiceSeconds } }
    }
    val noPractice = stringResource(R.string.stats_sky_none)

    LazyColumn(
        Modifier.fillMaxSize(),
        state = listState,
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            ScreenTitle(
                stringResource(R.string.nav_stats), eyebrow = stringResource(R.string.stats_eyebrow),
                onBack = { navigator.back() }, contentPadding = PaddingValues(start = 4.dp, top = 12.dp, bottom = 4.dp),
            )
        }
        item {
            androidx.compose.foundation.layout.FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                hu.voxbenedicta.repertoire.ui.components.GhostButton(stringResource(R.string.memories_title), onClick = { navigator.memories() }, icon = androidx.compose.material.icons.Icons.Rounded.History, compact = true)
                hu.voxbenedicta.repertoire.ui.components.GhostButton(stringResource(R.string.rp_analytics_title), onClick = { navigator.restPauseStats() }, icon = hu.voxbenedicta.repertoire.ui.cosmos.RtIcons.RestPause, compact = true, modifier = Modifier.testTag("stats_rest_pause"))
                if (overview.settings.analyticsEnabled) {
                    hu.voxbenedicta.repertoire.ui.components.GhostButton(stringResource(R.string.analytics_title), onClick = { navigator.analytics() }, icon = androidx.compose.material.icons.Icons.Rounded.Insights, compact = true)
                }
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                RtChip(stringResource(R.string.period_daily), period == StatsPeriod.DAY, { period = StatsPeriod.DAY })
                RtChip(stringResource(R.string.period_weekly), period == StatsPeriod.WEEK, { period = StatsPeriod.WEEK })
                RtChip(stringResource(R.string.period_monthly), period == StatsPeriod.MONTH, { period = StatsPeriod.MONTH })
            }
        }
        if (overview.loaded && overview.activity.isEmpty()) {
            item {
                EmptyState(Icons.Rounded.Insights, stringResource(R.string.stats_empty_title), stringResource(R.string.stats_empty_text))
            }
            return@LazyColumn
        }
        item { RepertoireDial(overview.totals) }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    StatTile(formatDuration(totalSecs), stringResource(R.string.stat_practice_time), Modifier.weight(1f), Icons.Rounded.Timer, c.teal)
                    StatTile("+$totalLearned", stringResource(R.string.stat_new_learned), Modifier.weight(1f), Icons.Rounded.LibraryMusic, c.stateLearned)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    StatTile("+$totalStable", stringResource(R.string.stat_new_stable), Modifier.weight(1f), Icons.Rounded.Shield, c.stateStable)
                    if (overview.settings.bridgingEnabled) {
                        StatTile("+$totalTransitions", stringResource(R.string.stat_new_bridges), Modifier.weight(1f), Icons.Rounded.Link, c.bridgeStable)
                    }
                    StatTile(
                        rate?.barsPerHour?.format1() ?: "–", stringResource(R.string.stat_rate), Modifier.weight(1f), Icons.Rounded.Speed, c.violet,
                        sub = stringResource(R.string.unit_bars_per_hour),
                    )
                }
            }
        }

        // The practice sky: one star per day.
        item {
            LayeredCard(Modifier.fillMaxWidth(), elevation = 6.dp) {
                Text(stringResource(R.string.stats_sky_title), style = MaterialTheme.typography.titleMedium.copy(fontFamily = Cinzel, brush = engravedBrush()))
                Text(stringResource(R.string.stats_sky_sub), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
                Spacer(Modifier.height(10.dp))
                StarCalendar(
                    secondsByDay, today.toEpochDay(), Modifier.fillMaxWidth().testTag("star_calendar"),
                    description = stringResource(R.string.stats_sky_title),
                    dayLabel = { day, secs -> formatDate(day) + " · " + if (secs > 0) formatDuration(secs) else noPractice },
                    legendLess = stringResource(R.string.legend_less), legendMore = stringResource(R.string.legend_more),
                )
            }
        }

        // 1. Cumulative repertoire progress
        item {
            val series = listOf(
                ChartSeries(learnedName, ChartPalette.learned(c), cumulative.map { it.learned.toFloat() }),
                ChartSeries(stableName, ChartPalette.stable(c), cumulative.map { it.stable.toFloat() }),
                ChartSeries(perfName, ChartPalette.performance(c), cumulative.map { it.performance.toFloat() }),
            )
            val labels = cumulative.map { formatDayShort(it.epochDay) }
            ChartCard(
                title = stringResource(R.string.chart_cumulative),
                subtitle = stringResource(R.string.chart_cumulative_sub),
                legend = { ChartLegend(series.map { it.name to it.color }, lineKey = true) },
                table = {
                    ChartTable(
                        listOf("", learnedName, stableName, perfName),
                        cumulative.filterIndexed { i, _ -> i % maxOf(1, cumulative.size / 8) == 0 || i == cumulative.lastIndex }
                            .map { listOf(formatDayShort(it.epochDay), "${it.learned}", "${it.stable}", "${it.performance}") },
                    )
                },
            ) {
                LineChart(series, labels, Modifier.fillMaxWidth().height(200.dp), description = stringResource(R.string.chart_cumulative))
            }
        }

        // 2. Learning speed
        item {
            val values = buckets.map { it.barsPerHour?.toFloat() }
            val series = listOf(ChartSeries(stringResource(R.string.unit_bars_per_hour), ChartPalette.single(c), values))
            ChartCard(
                title = stringResource(R.string.chart_rate),
                subtitle = stringResource(R.string.chart_rate_sub),
                table = {
                    ChartTable(
                        listOf("", stringResource(R.string.unit_bars_per_hour), stringResource(R.string.stat_practice_time)),
                        buckets.mapIndexed { i, b -> listOf(bucketLabels[i], b.barsPerHour?.format1() ?: "–", formatDuration(b.practiceSeconds)) },
                    )
                },
            ) {
                if (values.all { it == null }) {
                    Text(stringResource(R.string.chart_rate_empty), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
                } else {
                    LineChart(series, bucketLabels, Modifier.fillMaxWidth().height(180.dp), valueFormat = { it.toDouble().format1() }, areaUnderFirst = false)
                }
            }
        }

        // 3. Learned vs stabilised
        item {
            val series = listOf(
                ChartSeries(learnedName, ChartPalette.learned(c), buckets.map { it.newLearned.toFloat() }),
                ChartSeries(stableName, ChartPalette.stable(c), buckets.map { it.newStable.toFloat() }),
            )
            ChartCard(
                title = stringResource(R.string.chart_compare),
                subtitle = stringResource(R.string.chart_compare_sub),
                legend = { ChartLegend(series.map { it.name to it.color }) },
                table = {
                    ChartTable(listOf("", learnedName, stableName), buckets.mapIndexed { i, b -> listOf(bucketLabels[i], "${b.newLearned}", "${b.newStable}") })
                },
            ) {
                ColumnChart(series, bucketLabels, Modifier.fillMaxWidth().height(190.dp), description = stringResource(R.string.chart_compare))
            }
        }

        // 4. Practice time distribution
        item {
            val byPiece = rangeActivity.groupBy { it.pieceId }.mapValues { (_, l) -> l.sumOf { it.practiceSeconds } }.filterValues { it > 0 }
                .entries.sortedByDescending { it.value }
            val names = overview.pieces.associate { it.id to it.title }
            val main = byPiece.take(ChartPalette.MAX_CATEGORIES - 1)
            val rest = byPiece.drop(ChartPalette.MAX_CATEGORIES - 1)
            val slices = main.mapIndexed { i, e -> Slice(names[e.key] ?: "?", e.value / 60f, ChartPalette.categorical(c, i)) } +
                if (rest.isNotEmpty()) listOf(Slice(stringResource(R.string.other), rest.sumOf { it.value } / 60f, ChartPalette.other(c))) else emptyList()
            ChartCard(
                title = stringResource(R.string.chart_time),
                subtitle = stringResource(R.string.chart_time_sub),
                table = { ChartTable(listOf("", stringResource(R.string.minutes)), slices.map { listOf(it.label, "${it.value.toInt()}") }) },
            ) {
                if (slices.isEmpty()) {
                    Text(stringResource(R.string.chart_time_empty), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
                } else {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        DonutChart(
                            slices, centerTitle = stringResource(R.string.total), centerValue = formatDuration(totalSecs),
                            modifier = Modifier.size(170.dp), valueFormat = { "${it.toInt()} min" },
                        )
                        Spacer(Modifier.width(14.dp))
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            slices.forEach { s ->
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Box(Modifier.size(10.dp).clip(RoundedCornerShape(3.dp)).background(s.color))
                                    Spacer(Modifier.width(6.dp))
                                    Text(s.label, style = MaterialTheme.typography.labelMedium, color = c.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                                    Text(formatDuration((s.value * 60).toLong()), style = MaterialTheme.typography.labelMedium, color = c.textPrimary)
                                }
                            }
                        }
                    }
                }
            }
        }

        // 5. Per-piece progress
        item {
            Text(stringResource(R.string.chart_pieces).uppercase(), style = EyebrowStyle, color = c.gold, modifier = Modifier.padding(top = 4.dp, start = 4.dp))
        }
        items(overview.pieces.filter { !it.archived }.sortedByDescending { it.stats.learnedFraction }, key = { "p${it.id}" }) { p ->
            PieceProgressRow(p, overview.activity.filter { it.pieceId == p.id }.sumOf { it.practiceSeconds }) { navigator.openPiece(p.id) }
        }
    }
}

@Composable
private fun ChartCard(
    title: String,
    subtitle: String,
    legend: (@Composable () -> Unit)? = null,
    table: @Composable () -> Unit,
    chart: @Composable () -> Unit,
) {
    val c = Rt.colors
    var showTable by rememberSaveable(title) { mutableStateOf(false) }
    LayeredCard(Modifier.fillMaxWidth(), elevation = 6.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleMedium.copy(fontFamily = Cinzel, brush = engravedBrush()))
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
            }
            IconCircleButton(
                if (showTable) Icons.Rounded.BarChart else Icons.Rounded.TableRows,
                stringResource(if (showTable) R.string.show_chart else R.string.show_table),
                { showTable = !showTable }, size = 36.dp, filled = false, tint = c.textSecondary,
            )
        }
        Spacer(Modifier.height(10.dp))
        if (legend != null && !showTable) {
            legend()
            Spacer(Modifier.height(10.dp))
        }
        if (showTable) table() else chart()
    }
}

/** The whole repertoire as an astrolabe: learned, stable and stage-ready rings. */
@Composable
private fun RepertoireDial(t: hu.voxbenedicta.repertoire.domain.progress.RepertoireTotals) {
    val c = Rt.colors
    LayeredCard(Modifier.fillMaxWidth(), accent = c.gold, elevation = 8.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            AstrolabeDial(
                listOf(t.learnedFraction to c.stateLearned, t.stableFraction to c.stateStable, t.performanceFraction to c.statePerformance),
                dialSize = 142.dp, modifier = Modifier.testTag("astrolabe"),
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("${(t.learnedFraction * 100).toInt()}%", style = NumeralStyle, color = c.textPrimary)
                    Text(stringResource(R.string.state_learned), style = MaterialTheme.typography.labelSmall, color = c.textTertiary, maxLines = 1)
                }
            }
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(stringResource(R.string.stats_dial_title), style = MaterialTheme.typography.titleMedium.copy(fontFamily = Cinzel, brush = engravedBrush()))
                DialLine(stringResource(R.string.state_learned), t.learnedFraction, c.stateLearned)
                DialLine(stringResource(R.string.state_stable), t.stableFraction, c.stateStable)
                DialLine(stringResource(R.string.state_performance), t.performanceFraction, c.statePerformance)
            }
        }
        Spacer(Modifier.height(8.dp))
        Text(stringResource(R.string.stats_dial_text), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
    }
}

@Composable
private fun DialLine(label: String, fraction: Float, color: androidx.compose.ui.graphics.Color) {
    val c = Rt.colors
    Row(verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(8.dp).clip(androidx.compose.foundation.shape.CircleShape).background(color))
        Spacer(Modifier.width(6.dp))
        Text(label, style = MaterialTheme.typography.labelMedium, color = c.textSecondary, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text("${(fraction * 100).toInt()}%", style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
    }
}

@Composable
private fun PieceProgressRow(p: Piece, seconds: Long, onClick: () -> Unit) {
    val c = Rt.colors
    val s = p.stats
    LayeredCard(Modifier.fillMaxWidth(), onClick = onClick, contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp), elevation = 2.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(p.composer, style = MaterialTheme.typography.labelSmall, color = c.textTertiary, maxLines = 1)
                Text(p.fullTitle, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Text("${s.learnedPercent}%", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
        }
        Spacer(Modifier.height(8.dp))
        LayeredProgressBar(s.learnedFraction, s.stableFraction, s.performanceFraction, height = 10.dp, started = s.startedFraction)
        Spacer(Modifier.height(6.dp))
        Text(
            stringResource(R.string.piece_row_detail, s.stablePercent, s.performancePercent, formatDuration(seconds)),
            style = MaterialTheme.typography.labelSmall, color = c.textSecondary,
        )
    }
}
