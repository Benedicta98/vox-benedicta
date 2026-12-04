package hu.voxbenedicta.repertoire.feature.restpause

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.restpause.RpAnalytics
import hu.voxbenedicta.repertoire.domain.restpause.RpConfigStats
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.charts.ChartSeries
import hu.voxbenedicta.repertoire.ui.charts.ColumnChart
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.RelicPanel
import hu.voxbenedicta.repertoire.ui.components.SectionHeader
import hu.voxbenedicta.repertoire.ui.components.StatTile
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.theme.DetailTitleStyle
import hu.voxbenedicta.repertoire.ui.theme.NumeralStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.formatDuration
import hu.voxbenedicta.repertoire.util.formatWeekday
import java.util.Locale

/**
 * What Rest-Pause practice has actually produced: net time (never rest), finished blocks,
 * cycles per day, time per piece, the practice/rest balance, how focused and how tired the
 * blocks felt, next-day recall — and which block shapes have worked best for this musician.
 */
@Composable
fun RestPauseStatsScreen(navigator: Navigator) {
    val container = LocalAppContainer.current
    val flow = remember(container) { container.restPauseRepo.analytics(container.todayEpochDay, days = 14) }
    val analytics by flow.collectAsStateWithLifecycle(null)
    val overview by container.overview.collectAsStateWithLifecycle()
    val titles = remember(overview.pieces) { overview.pieces.associate { it.id to it.title } }
    val a = analytics

    LazyColumn(
        Modifier.fillMaxSize().testTag("rp_stats"),
        contentPadding = PaddingValues(bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item { DetailTopBar(stringResource(R.string.rp_analytics_title), onBack = { navigator.back() }, subtitle = stringResource(R.string.rp_analytics_sub)) }
        if (a == null) return@LazyColumn
        if (a.totalBlocks == 0) {
            item { EmptyPanel(Modifier.padding(horizontal = 16.dp)) }
            return@LazyColumn
        }
        item { Overview(a, Modifier.padding(horizontal = 16.dp)) }
        item { DaysPanel(a, Modifier.padding(horizontal = 16.dp)) }
        item { BalancePanel(a, Modifier.padding(horizontal = 16.dp)) }
        if (a.perPiece.isNotEmpty()) {
            item { SectionHeader(stringResource(R.string.rp_per_piece), eyebrow = stringResource(R.string.rp_window_14), modifier = Modifier.padding(horizontal = 20.dp)) }
            item { PerPiecePanel(a, titles, Modifier.padding(horizontal = 16.dp)) }
        }
        if (a.configs.isNotEmpty()) {
            item { SectionHeader(stringResource(R.string.rp_shapes_title), eyebrow = stringResource(R.string.rp_shapes_eyebrow), modifier = Modifier.padding(horizontal = 20.dp)) }
            items(a.configs, key = { it.signature }) { s -> ConfigCard(s, Modifier.padding(horizontal = 16.dp)) }
            item {
                Text(
                    stringResource(R.string.rp_effectiveness_note), style = MaterialTheme.typography.bodySmall, color = Rt.colors.textTertiary,
                    modifier = Modifier.padding(horizontal = 20.dp),
                )
            }
        }
    }
}

@Composable
private fun EmptyPanel(modifier: Modifier = Modifier) {
    val c = Rt.colors
    RelicPanel(modifier.fillMaxWidth().testTag("rp_stats_empty"), accent = c.gold) {
        EyebrowLine(stringResource(R.string.rp_title))
        Text(stringResource(R.string.rp_stats_empty_title), style = DetailTitleStyle, color = c.textPrimary)
        Spacer(Modifier.height(6.dp))
        Text(stringResource(R.string.rp_stats_empty_body), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary)
    }
}

@Composable
private fun Overview(a: RpAnalytics, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val activeDays = a.days.count { it.cycles > 0 }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            StatTile(formatDuration(a.windowNetSec), stringResource(R.string.rp_stat_net), Modifier.weight(1f).testTag("rp_stat_net"), icon = RtIcons.Hourglass, accent = c.gold, sub = stringResource(R.string.rp_window_14))
            StatTile(
                "${a.days.sumOf { it.completedBlocks }}", stringResource(R.string.rp_stat_blocks), Modifier.weight(1f), icon = RtIcons.RestPause, accent = c.teal,
                sub = stringResource(R.string.rp_stat_blocks_sub, a.days.sumOf { it.blocks }),
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            val cycles = a.days.sumOf { it.cycles }
            StatTile(
                "$cycles", stringResource(R.string.rp_stat_cycles), Modifier.weight(1f), icon = RtIcons.Constellation, accent = c.violet,
                sub = if (activeDays > 0) stringResource(R.string.rp_stat_cycles_sub, String.format(Locale.ROOT, "%.1f", cycles.toFloat() / activeDays)) else null,
            )
            StatTile(
                formatDuration(a.today.netSec), stringResource(R.string.rp_stat_today), Modifier.weight(1f), icon = RtIcons.Sparkle, accent = c.gold,
                sub = stringResource(R.string.rp_today_short, a.today.completedBlocks, a.today.cycles),
            )
        }
    }
}

/** Net minutes per day (14 days); rest never counts. */
@Composable
private fun DaysPanel(a: RpAnalytics, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val series = listOf(ChartSeries(stringResource(R.string.rp_net_practice), c.gold, a.days.map { it.netSec / 60f }))
    val labels = a.days.map { formatWeekday(it.epochDay) }
    val desc = stringResource(R.string.rp_chart_desc, formatDuration(a.windowNetSec))
    RelicPanel(modifier.fillMaxWidth(), accent = c.gold, emphasis = 0.8f) {
        EyebrowLine(stringResource(R.string.rp_chart_title))
        Spacer(Modifier.height(8.dp))
        ColumnChart(series, labels, Modifier.fillMaxWidth().height(170.dp), valueFormat = { "${it.toInt()}′" }, description = desc)
        Spacer(Modifier.height(8.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            for (d in a.days.takeLast(7)) {
                Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(formatWeekday(d.epochDay), style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
                    Text(if (d.cycles > 0) "${d.cycles}×" else "·", style = MaterialTheme.typography.labelMedium, color = if (d.cycles > 0) c.violet else c.textTertiary)
                }
            }
        }
        Text(stringResource(R.string.rp_cycles_per_day), style = MaterialTheme.typography.bodySmall, color = c.textTertiary, modifier = Modifier.padding(top = 4.dp))
    }
}

/** Practice vs rest, and the optional self-ratings. */
@Composable
private fun BalancePanel(a: RpAnalytics, modifier: Modifier = Modifier) {
    val c = Rt.colors
    RelicPanel(modifier.fillMaxWidth().testTag("rp_balance"), accent = c.teal, emphasis = 0.8f) {
        EyebrowLine(stringResource(R.string.rp_balance_title))
        Spacer(Modifier.height(6.dp))
        val share = a.practiceShare
        if (share != null) {
            Row(verticalAlignment = Alignment.Bottom) {
                Text("${(share * 100).toInt()}%", style = NumeralStyle.copy(fontSize = 28.sp, lineHeight = 32.sp), color = c.gold)
                Spacer(Modifier.width(8.dp))
                Text(stringResource(R.string.rp_balance_practice), style = MaterialTheme.typography.labelLarge, color = c.textSecondary, modifier = Modifier.padding(bottom = 4.dp))
            }
            Spacer(Modifier.height(6.dp))
            CycleBar(share, Modifier.fillMaxWidth().height(8.dp))
            Spacer(Modifier.height(4.dp))
            Text(stringResource(R.string.rp_balance_note, 100 - (share * 100).toInt()), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
        }
        Spacer(Modifier.height(12.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Score(stringResource(R.string.rp_concentration), a.avgConcentration, c.gold, Modifier.weight(1f))
            Score(stringResource(R.string.rp_fatigue), a.avgFatigue, c.teal, Modifier.weight(1f))
            Score(stringResource(R.string.rp_recall), a.avgRecall, c.violet, Modifier.weight(1f))
        }
    }
}

@Composable
private fun Score(label: String, value: Float?, color: androidx.compose.ui.graphics.Color, modifier: Modifier = Modifier) {
    val c = Rt.colors
    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        Text(value?.let { String.format(Locale.ROOT, "%.1f", it) } ?: "–", style = NumeralStyle.copy(fontSize = 22.sp, lineHeight = 26.sp), color = if (value != null) color else c.textTertiary)
        Text(label, style = MaterialTheme.typography.labelSmall, color = c.textTertiary, maxLines = 2)
    }
}

@Composable
private fun PerPiecePanel(a: RpAnalytics, titles: Map<Long, String>, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val max = a.perPiece.maxOfOrNull { it.second }?.coerceAtLeast(1) ?: 1
    RelicPanel(modifier.fillMaxWidth().testTag("rp_per_piece"), accent = c.gold, emphasis = 0.6f, ornaments = false) {
        a.perPiece.take(12).forEachIndexed { i, (id, sec) ->
            if (i > 0) Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(titles[id] ?: "—", style = MaterialTheme.typography.bodyMedium, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                Spacer(Modifier.width(8.dp))
                Text(formatDuration(sec), style = MaterialTheme.typography.labelLarge, color = c.textSecondary)
            }
            Spacer(Modifier.height(4.dp))
            CycleBar(sec.toFloat() / max, Modifier.fillMaxWidth().height(5.dp))
        }
    }
}

@Composable
private fun ConfigCard(s: RpConfigStats, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val cfg = s.config
    RelicPanel(
        modifier.fillMaxWidth().testTag("rp_shape_${s.signature}"),
        accent = if (s.best) c.gold else c.teal, emphasis = if (s.best) 1.1f else 0.6f, ornaments = s.best, elevation = if (s.best) 8.dp else 3.dp,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                if (s.best) EyebrowLine(stringResource(R.string.rp_best_shape), color = c.gold)
                Text(cfg?.let { shapeText(it) } ?: s.signature, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            val eff = s.effectiveness
            Text(
                if (eff != null) "${(eff * 100).toInt()}" else "–", style = NumeralStyle.copy(fontSize = 26.sp, lineHeight = 30.sp),
                color = if (eff != null) (if (s.best) c.gold else c.textPrimary) else c.textTertiary,
            )
        }
        if (cfg != null) {
            Spacer(Modifier.height(6.dp))
            ShapeStrip(cfg, height = 8.dp)
        }
        Spacer(Modifier.height(8.dp))
        Text(
            stringResource(R.string.rp_shape_line, s.blocks, (s.completedShare * 100).toInt(), formatDuration(s.avgNetSec)),
            style = MaterialTheme.typography.bodySmall, color = c.textSecondary,
        )
        val parts = buildList {
            s.avgConcentration?.let { add(stringResource(R.string.rp_shape_conc, String.format(Locale.ROOT, "%.1f", it))) }
            s.avgFatigue?.let { add(stringResource(R.string.rp_shape_fatigue, String.format(Locale.ROOT, "%.1f", it))) }
            s.avgRecall?.let { add(stringResource(R.string.rp_shape_recall, String.format(Locale.ROOT, "%.1f", it))) }
        }
        if (parts.isNotEmpty()) Text(parts.joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
        if (s.effectiveness == null) Text(stringResource(R.string.rp_shape_more_data), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
    }
}
