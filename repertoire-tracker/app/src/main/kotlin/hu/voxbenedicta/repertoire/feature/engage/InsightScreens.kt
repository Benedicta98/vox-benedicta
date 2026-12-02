package hu.voxbenedicta.repertoire.feature.engage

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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Insights
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.engage.EngagementAnalytics
import hu.voxbenedicta.repertoire.domain.engage.EngagementAnalyticsCalculator
import hu.voxbenedicta.repertoire.domain.engage.Memory
import hu.voxbenedicta.repertoire.domain.engage.MemoryKind
import hu.voxbenedicta.repertoire.domain.engage.ReflectionTag
import hu.voxbenedicta.repertoire.domain.engage.SessionOrigin
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.barmap.MiniBarMap
import hu.voxbenedicta.repertoire.ui.charts.ChartSeries
import hu.voxbenedicta.repertoire.ui.charts.ColumnChart
import hu.voxbenedicta.repertoire.ui.charts.DonutChart
import hu.voxbenedicta.repertoire.ui.charts.Slice
import hu.voxbenedicta.repertoire.ui.components.AdaptiveRow
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.EmptyState
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.HexIcon
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.StatTile
import hu.voxbenedicta.repertoire.ui.components.bleedHorizontal
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.formatDate
import hu.voxbenedicta.repertoire.util.formatDayShort

/** One look back at the road already travelled. */
@Composable
fun MemoryCard(m: Memory, pieces: Map<Long, Piece>, modifier: Modifier = Modifier, onOpenPiece: ((Long) -> Unit)? = null) {
    val c = Rt.colors
    val p = m.pieceId?.let { pieces[it] }
    if (m.pieceId != null && p == null) return
    val title = p?.fullTitle.orEmpty()
    LayeredCard(modifier.fillMaxWidth(), accent = c.teal, onClick = p?.let { pc -> onOpenPiece?.let { { it(pc.id) } } }) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            HexIcon(m.kind.icon, c.teal, size = 40.dp)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.memory_eyebrow).uppercase(), style = EyebrowStyle, color = c.teal)
                Text(formatDate(m.epochDay), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
            }
        }
        Spacer(Modifier.height(10.dp))
        val text = when (m.kind) {
            MemoryKind.PIECE_JOURNEY -> stringResource(R.string.memory_journey, title, m.valueThen, m.valueNow)
            MemoryKind.ON_THIS_DAY -> if (m.daysAgo >= 365) {
                pluralStringResource(R.plurals.memory_on_this_day_years, m.daysAgo / 365, m.daysAgo / 365, title)
            } else {
                stringResource(R.string.memory_on_this_day_month, title)
            }
            MemoryKind.FIRST_COMPLETED -> stringResource(R.string.memory_first_completed, title)
            MemoryKind.HARD_SECTION -> pluralStringResource(R.plurals.memory_hard_section, m.valueThen, rangeText(m.range), title, m.valueThen)
            MemoryKind.MONTH_GROWTH -> stringResource(R.string.memory_month_growth, m.valueThen, m.valueNow)
            MemoryKind.BEFORE_AFTER -> stringResource(R.string.memory_before_after, title, m.valueThen, m.valueNow)
        }
        Text(text, style = MaterialTheme.typography.bodyLarge, color = c.textPrimary)
        if (m.kind == MemoryKind.BEFORE_AFTER && p != null && m.progressThen != null) {
            Spacer(Modifier.height(12.dp))
            Text(stringResource(R.string.memory_then).uppercase(), style = EyebrowStyle, color = c.textTertiary)
            Spacer(Modifier.height(4.dp))
            MiniBarMap(m.progressThen!!, Modifier.fillMaxWidth().height(rowsHeight(p)))
            Spacer(Modifier.height(10.dp))
            Text(stringResource(R.string.memory_now).uppercase(), style = EyebrowStyle, color = c.gold)
            Spacer(Modifier.height(4.dp))
            MiniBarMap(p.progress, Modifier.fillMaxWidth().height(rowsHeight(p)))
        }
        if (m.kind == MemoryKind.PIECE_JOURNEY || m.kind == MemoryKind.MONTH_GROWTH) {
            Spacer(Modifier.height(10.dp))
            val total = if (m.total > 0) m.total else m.valueNow.coerceAtLeast(1)
            Box(Modifier.fillMaxWidth().height(10.dp).clip(RoundedCornerShape(5.dp)).background(c.stateNotStarted)) {
                Box(Modifier.fillMaxWidth((m.valueNow.toFloat() / total).coerceIn(0f, 1f)).height(10.dp).clip(RoundedCornerShape(5.dp)).background(c.stateLearned))
                Box(Modifier.fillMaxWidth((m.valueThen.toFloat() / total).coerceIn(0f, 1f)).height(10.dp).clip(RoundedCornerShape(5.dp)).background(c.goldDeep))
            }
        }
    }
}

private fun rowsHeight(p: Piece) = (((p.totalBars + 31) / 32) * 7 + 4).coerceIn(12, 120).dp

/** "The road so far": every memory the documented history allows. */
@Composable
fun MemoriesScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    val memories by container.memories.collectAsStateWithLifecycle()
    val byId = overview.pieces.associateBy { it.id }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { DetailTopBar(stringResource(R.string.memories_title), onBack = { navigator.back() }, subtitle = stringResource(R.string.memories_eyebrow), modifier = Modifier.bleedHorizontal(16.dp)) }
        item { Text(stringResource(R.string.memories_text), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary) }
        if (memories.isEmpty()) item { EmptyState(Icons.Rounded.History, stringResource(R.string.memories_empty_title), stringResource(R.string.memories_empty_text)) }
        items(memories, key = { it.key }) { m -> MemoryCard(m, byId, onOpenPiece = { navigator.openPiece(it) }) }
    }
}

/**
 * The optional view of the *experience* of practising. Time spent in the app, app opens
 * and notification taps are deliberately not measured.
 */
@Composable
fun AnalyticsScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    val reflections by container.engage.reflections.collectAsStateWithLifecycle(emptyList())
    var analytics by remember { mutableStateOf<EngagementAnalytics?>(null) }
    LaunchedEffect(overview.activity, reflections) {
        val sessions = container.engage.allSessions()
        analytics = EngagementAnalyticsCalculator.compute(sessions, overview.activity, reflections, overview.pieces, overview.todayDate.toEpochDay())
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item { DetailTopBar(stringResource(R.string.analytics_title), onBack = { navigator.back() }, subtitle = stringResource(R.string.analytics_eyebrow), modifier = Modifier.bleedHorizontal(16.dp)) }
        item { Text(stringResource(R.string.analytics_text), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary) }
        val a = analytics ?: return@LazyColumn
        if (a.totalSessions == 0) {
            item { EmptyState(Icons.Rounded.Insights, stringResource(R.string.analytics_empty_title), stringResource(R.string.analytics_empty_text)) }
            return@LazyColumn
        }
        item {
            val recent = a.weeks.takeLast(4).sumOf { it.sessions }
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                AdaptiveRow(Modifier.fillMaxWidth(), spacing = 8.dp, fitByWords = true) {
                    StatTile("${(a.selfStartedShare * 100).toInt()}%", stringResource(R.string.analytics_self_started), accent = c.gold)
                    StatTile("$recent", stringResource(R.string.analytics_sessions_4w), accent = c.teal)
                }
                AdaptiveRow(Modifier.fillMaxWidth(), spacing = 8.dp, fitByWords = true) {
                    StatTile("${a.piecesExplored30d}", stringResource(R.string.analytics_pieces_30d), accent = c.violet)
                    StatTile("${a.returnsToRepertoire}", stringResource(R.string.analytics_returns), accent = c.stateStable)
                }
            }
        }
        item {
            ChartBlock(stringResource(R.string.analytics_sessions_chart), stringResource(R.string.analytics_sessions_chart_sub)) {
                ColumnChart(
                    listOf(ChartSeries(stringResource(R.string.analytics_sessions), c.teal, a.weeks.map { it.sessions.toFloat() })),
                    a.weeks.map { formatDayShort(it.weekStartEpochDay) },
                    Modifier.fillMaxWidth().height(180.dp),
                )
            }
        }
        item {
            ChartBlock(stringResource(R.string.analytics_growth_chart), stringResource(R.string.analytics_growth_chart_sub)) {
                ColumnChart(
                    listOf(
                        ChartSeries(stringResource(R.string.state_learned), c.stateLearned, a.weeks.map { it.newLearned.toFloat() }),
                        ChartSeries(stringResource(R.string.state_stable), c.stateStable, a.weeks.map { it.newStable.toFloat() }),
                    ),
                    a.weeks.map { formatDayShort(it.weekStartEpochDay) },
                    Modifier.fillMaxWidth().height(180.dp),
                )
            }
        }
        item {
            val labels = mapOf(
                SessionOrigin.SELF to R.string.origin_self, SessionOrigin.RECOMMENDATION to R.string.origin_rec,
                SessionOrigin.DISCOVERY to R.string.origin_discovery, SessionOrigin.SURPRISE to R.string.origin_surprise,
                SessionOrigin.NOTIFICATION to R.string.origin_notification,
            )
            val colors = mapOf(
                SessionOrigin.SELF to c.gold, SessionOrigin.RECOMMENDATION to c.violet, SessionOrigin.DISCOVERY to c.teal,
                SessionOrigin.SURPRISE to c.stateLearning, SessionOrigin.NOTIFICATION to c.textTertiary,
            )
            ChartBlock(stringResource(R.string.analytics_choices), stringResource(R.string.analytics_choices_sub)) {
                DonutChart(
                    a.byOrigin.entries.sortedBy { it.key.ordinal }.map { (o, n) -> Slice(stringResource(labels.getValue(o)), n.toFloat(), colors.getValue(o)) },
                    centerTitle = stringResource(R.string.analytics_sessions),
                    centerValue = "${a.totalSessions}",
                    modifier = Modifier.fillMaxWidth().height(200.dp),
                )
                Spacer(Modifier.height(8.dp))
                a.byOrigin.entries.sortedBy { it.key.ordinal }.forEach { (o, n) ->
                    BarLine(stringResource(labels.getValue(o)), n, a.totalSessions, colors.getValue(o))
                }
            }
        }
        item {
            ChartBlock(stringResource(R.string.analytics_feelings), stringResource(R.string.analytics_feelings_sub, a.reflectionCount)) {
                val max = a.tagCounts.values.maxOrNull() ?: 0
                if (max == 0) {
                    Text(stringResource(R.string.analytics_feelings_empty), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
                } else {
                    ReflectionTag.entries.forEach { t -> BarLine(stringResource(t.labelRes), a.tagCounts[t] ?: 0, max, t.color(c)) }
                }
            }
        }
        if (a.composerChoices.isNotEmpty()) {
            item {
                ChartBlock(stringResource(R.string.analytics_composers), stringResource(R.string.analytics_composers_sub)) {
                    val max = a.composerChoices.first().second
                    a.composerChoices.forEach { (name, n) -> BarLine(name, n, max, c.gold) }
                }
            }
        }
    }
}

@Composable
private fun ChartBlock(title: String, sub: String, content: @Composable () -> Unit) {
    val c = Rt.colors
    LayeredCard(Modifier.fillMaxWidth()) {
        hu.voxbenedicta.repertoire.ui.charts.EngravedHeading(title, style = MaterialTheme.typography.titleMedium.copy(fontFamily = hu.voxbenedicta.repertoire.ui.theme.Cinzel))
        Text(sub, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
        Spacer(Modifier.height(12.dp))
        content()
    }
}

@Composable
private fun BarLine(label: String, value: Int, max: Int, color: androidx.compose.ui.graphics.Color) {
    val c = Rt.colors
    Column(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            FitText(label, MaterialTheme.typography.labelMedium, c.textSecondary, Modifier.weight(1f), maxLines = 1)
            Text("$value", style = MaterialTheme.typography.labelMedium, color = c.textPrimary)
        }
        Spacer(Modifier.height(4.dp))
        Box(Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(4.dp)).background(c.stateNotStarted)) {
            Box(
                Modifier.fillMaxWidth(if (max == 0) 0f else value.toFloat() / max).height(8.dp).clip(RoundedCornerShape(4.dp))
                    .background(androidx.compose.ui.graphics.Brush.horizontalGradient(listOf(color.copy(alpha = 0.6f), color, androidx.compose.ui.graphics.lerp(color, androidx.compose.ui.graphics.Color.White, 0.3f)))),
            )
        }
    }
}
