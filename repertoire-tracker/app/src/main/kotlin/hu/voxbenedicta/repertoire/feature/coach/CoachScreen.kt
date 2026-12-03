package hu.voxbenedicta.repertoire.feature.coach

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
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
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.insight.CoachReport
import hu.voxbenedicta.repertoire.domain.insight.Evidence
import hu.voxbenedicta.repertoire.domain.insight.Habits
import hu.voxbenedicta.repertoire.domain.insight.Insight
import hu.voxbenedicta.repertoire.domain.insight.InsightKind
import hu.voxbenedicta.repertoire.domain.insight.PracticeCoach
import hu.voxbenedicta.repertoire.domain.insight.TimeOfDay
import hu.voxbenedicta.repertoire.domain.insight.WeekPoint
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.GameBackground
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.MedallionIcon
import hu.voxbenedicta.repertoire.ui.components.RelicPanel
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.cosmos.TrackParallax
import hu.voxbenedicta.repertoire.ui.theme.DetailTitleStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import java.time.format.TextStyle
import java.util.Locale

/** The practice assistant: explainable observations from the musician's own records. */
@Composable
fun CoachScreen(navigator: Navigator) {
    val container = LocalAppContainer.current
    val report by container.insights.coach.collectAsStateWithLifecycle(null)
    val overview by container.overview.collectAsStateWithLifecycle()
    val pieces = overview.pieces.associateBy { it.id }
    val list = rememberLazyListState()
    TrackParallax(list)
    GameBackground {
        Column(Modifier.fillMaxSize()) {
            DetailTopBar(stringResource(R.string.coach_title), onBack = { navigator.back() }, subtitle = stringResource(R.string.coach_eyebrow))
            val r = report
            LazyColumn(
                Modifier.fillMaxSize().testTag("coach_list"), state = list,
                contentPadding = androidx.compose.foundation.layout.PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 32.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                if (r != null) {
                    if (r.insights.isEmpty()) item { EmptyCoach() }
                    items(r.insights, key = { "${it.kind}-${it.pieceId}-${it.bars.firstOrNull()}-${it.transitions.firstOrNull()}" }) { i ->
                        InsightCard(i, i.pieceId?.let { pieces[it] }, navigator)
                    }
                    item { TrendPanel(r.weeks) }
                    item { HabitsPanel(r.habits) }
                    item { Text(stringResource(R.string.coach_method), color = Rt.colors.textTertiary, fontSize = 12.sp, lineHeight = 17.sp, modifier = Modifier.padding(horizontal = 4.dp)) }
                }
            }
        }
    }
}

@Composable
private fun EmptyCoach() {
    val c = Rt.colors
    RelicPanel(Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            MedallionIcon(RtIcons.Astrolabe, c.gold, size = 48.dp)
            Spacer(Modifier.width(14.dp))
            Text(stringResource(R.string.coach_empty), color = c.textSecondary, fontSize = 15.sp, lineHeight = 21.sp)
        }
    }
}

private fun bars(list: List<Int>) = list.joinToString(", ") { (it + 1).toString() }
private fun seams(list: List<Int>) = list.joinToString(", ") { "${it + 1}→${it + 2}" }

@Composable
private fun InsightCard(i: Insight, piece: Piece?, navigator: Navigator) {
    val c = Rt.colors
    val name = piece?.title ?: ""
    val ev = i.evidence
    val range = i.range
    val (icon, accent) = when (i.kind) {
        InsightKind.STALLED -> RtIcons.Compass to c.gold
        InsightKind.FRAGILE_BARS -> RtIcons.Constellation to c.violet
        InsightKind.HARD_TRANSITIONS -> RtIcons.Constellation to c.teal
        InsightKind.MAINTENANCE -> RtIcons.Aura to c.teal
        InsightKind.NEXT_TARGET -> RtIcons.Metronome to c.gold
        InsightKind.PACE_UP -> RtIcons.Astrolabe to c.teal
    }
    val title = when (i.kind) {
        InsightKind.STALLED -> stringResource(R.string.coach_stalled_title, name)
        InsightKind.FRAGILE_BARS -> stringResource(R.string.coach_fragile_title, name)
        InsightKind.HARD_TRANSITIONS -> stringResource(R.string.coach_hard_title, name)
        InsightKind.MAINTENANCE -> stringResource(R.string.coach_maint_title, name)
        InsightKind.NEXT_TARGET -> stringResource(R.string.coach_next_title, name)
        InsightKind.PACE_UP -> stringResource(R.string.coach_pace_title)
    }
    val r1 = (range?.first ?: 0) + 1
    val r2 = (range?.last ?: 0) + 1
    val body = when (i.kind) {
        InsightKind.STALLED -> stringResource(R.string.coach_stalled_body, (ev[Evidence.MINUTES] ?: 0).toInt(), (ev[Evidence.SESSIONS] ?: 0).toInt(), (ev[Evidence.DAYS] ?: 0).toInt(), r1, r2)
        InsightKind.FRAGILE_BARS -> stringResource(R.string.coach_fragile_body, bars(i.bars), (ev[Evidence.COUNT] ?: 0).toInt())
        InsightKind.HARD_TRANSITIONS -> stringResource(R.string.coach_hard_body, seams(i.transitions), (ev[Evidence.DAYS] ?: 0).toInt())
        InsightKind.MAINTENANCE -> stringResource(R.string.coach_maint_body, (ev[Evidence.DAYS] ?: 0).toInt(), r1, r2)
        InsightKind.NEXT_TARGET -> stringResource(R.string.coach_next_body, r1, r2)
        InsightKind.PACE_UP -> stringResource(R.string.coach_pace_body, (ev[Evidence.BARS_RECENT] ?: 0).toInt(), (ev[Evidence.BARS_BEFORE] ?: 0).toInt(), (ev[Evidence.PERCENT] ?: 0).toInt())
    }
    RelicPanel(Modifier.fillMaxWidth().testTag("insight_${i.kind.name}"), accent = accent, emphasis = if (i.priority >= 80) 1.4f else 1f) {
        Row(verticalAlignment = Alignment.Top) {
            MedallionIcon(icon, accent, size = 44.dp)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                piece?.let { Text(it.composer, color = c.textTertiary, fontSize = 12.sp, maxLines = 1) }
                FitText(title, DetailTitleStyle, c.textPrimary, maxLines = 3, minScale = 0.8f)
                Spacer(Modifier.height(6.dp))
                Text(body, color = c.textSecondary, fontSize = 14.sp, lineHeight = 20.sp)
            }
        }
        if (piece != null && range != null) {
            Spacer(Modifier.height(12.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                GlowButton(
                    stringResource(R.string.coach_action_chain), onClick = { navigator.chain(piece.id, range) },
                    icon = RtIcons.Constellation, compact = true, color = accent, modifier = Modifier.weight(1f).testTag("insight_chain"),
                )
                GhostButton(stringResource(R.string.coach_action_open), onClick = { navigator.openPiece(piece.id) }, compact = true, modifier = Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun TrendPanel(weeks: List<WeekPoint>) {
    val c = Rt.colors
    if (weeks.all { it.practiceSeconds == 0L && it.barsLearned == 0 }) return
    val maxSec = (weeks.maxOf { it.practiceSeconds }).coerceAtLeast(60)
    val maxBars = (weeks.maxOf { it.barsLearned }).coerceAtLeast(1)
    val desc = weeks.joinToString { "${it.practiceSeconds / 60}/${it.barsLearned}" }
    RelicPanel(Modifier.fillMaxWidth().testTag("coach_trend")) {
        EyebrowLine(stringResource(R.string.coach_trend_title))
        Spacer(Modifier.height(12.dp))
        Canvas(Modifier.fillMaxWidth().height(130.dp).semantics { contentDescription = desc }) {
            val n = weeks.size
            val gap = 6.dp.toPx()
            val bw = (size.width - gap * (n - 1)) / n
            val base = size.height - 4.dp.toPx()
            weeks.forEachIndexed { k, wp ->
                val x = k * (bw + gap)
                val h = (wp.practiceSeconds.toFloat() / maxSec) * (base - 18.dp.toPx())
                if (h > 0) drawRoundRect(
                    Brush.verticalGradient(listOf(c.gold, c.goldDeep.copy(alpha = 0.6f)), base - h, base),
                    Offset(x, base - h), Size(bw, h), CornerRadius(3.dp.toPx()),
                )
            }
            val path = Path()
            weeks.forEachIndexed { k, wp ->
                val x = k * (bw + gap) + bw / 2
                val y = base - (wp.barsLearned.toFloat() / maxBars) * (base - 18.dp.toPx())
                if (k == 0) path.moveTo(x, y) else path.lineTo(x, y)
            }
            drawPath(path, c.teal, style = Stroke(2.4.dp.toPx(), cap = StrokeCap.Round))
            weeks.forEachIndexed { k, wp ->
                val x = k * (bw + gap) + bw / 2
                val y = base - (wp.barsLearned.toFloat() / maxBars) * (base - 18.dp.toPx())
                drawCircle(c.teal, 3.dp.toPx(), Offset(x, y))
            }
        }
        Spacer(Modifier.height(8.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            Legend(c.gold, stringResource(R.string.coach_trend_minutes))
            Legend(c.teal, stringResource(R.string.coach_trend_bars))
        }
    }
}

@Composable
private fun Legend(color: Color, label: String) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Canvas(Modifier.size(10.dp)) { drawCircle(color) }
        Spacer(Modifier.width(6.dp))
        Text(label, color = Rt.colors.textSecondary, fontSize = 12.sp)
    }
}

@Composable
fun timeOfDayName(t: TimeOfDay): String = stringResource(
    when (t) {
        TimeOfDay.MORNING -> R.string.tod_morning
        TimeOfDay.AFTERNOON -> R.string.tod_afternoon
        TimeOfDay.EVENING -> R.string.tod_evening
        TimeOfDay.NIGHT -> R.string.tod_night
    },
)

@Composable
private fun HabitsPanel(h: Habits?) {
    val c = Rt.colors
    RelicPanel(Modifier.fillMaxWidth().testTag("coach_habits")) {
        EyebrowLine(stringResource(R.string.coach_habits_title))
        Spacer(Modifier.height(10.dp))
        if (h == null) {
            Text(stringResource(R.string.coach_habits_none, PracticeCoach.HABIT_MIN_SESSIONS), color = c.textSecondary, fontSize = 14.sp)
            return@RelicPanel
        }
        val locale = Locale.getDefault()
        val lines = listOfNotNull(
            stringResource(R.string.coach_habit_weekday, h.preferredWeekday.getDisplayName(TextStyle.FULL, locale)),
            stringResource(R.string.coach_habit_time, timeOfDayName(h.timeOfDay)),
            stringResource(R.string.coach_habit_length, h.medianSessionMinutes),
            stringResource(R.string.coach_habit_freq, String.format(locale, "%.1f", h.sessionsPerWeek)),
            h.mostProductive?.let { stringResource(R.string.coach_habit_productive, timeOfDayName(it)) },
        )
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            lines.forEach { l ->
                Row(verticalAlignment = Alignment.Top) {
                    Text("✦", color = c.gold, fontSize = 12.sp, modifier = Modifier.padding(top = 3.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(l, color = c.textPrimary, fontSize = 15.sp, lineHeight = 21.sp)
                }
            }
        }
    }
}

/** Unused-parameter guard for previews. */
internal fun CoachReport.isQuiet(): Boolean = insights.isEmpty() && habits == null
