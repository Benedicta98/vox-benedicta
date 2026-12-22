package hu.voxbenedicta.repertoire.feature.home

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.insight.GoalStatus
import hu.voxbenedicta.repertoire.domain.insight.ReturnPoint
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.RelicPanel
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.theme.DetailTitleStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.universe.ConstellationPorthole
import java.time.DayOfWeek
import java.time.format.TextStyle
import java.util.Locale

/**
 * One tap to the most useful practice right now: the return point of the piece being built,
 * as a chain or a Flow session — plus today's and this week's gentle goals.
 */
@Composable
fun QuickStartCard(navigator: Navigator, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val quick by container.insights.quickStart.collectAsStateWithLifecycle(null)
    val goals by container.insights.goals.collectAsStateWithLifecycle(null)
    val q = quick
    val g = goals
    if (q == null && (g == null || (g.dailyGoal == null && g.weeklyGoal == null))) return
    RelicPanel(modifier.fillMaxWidth().testTag("quick_start"), accent = c.gold, emphasis = 1.5f) {
        if (q != null) {
            val (piece, rp) = q
            EyebrowLine(stringResource(R.string.quick_eyebrow))
            Spacer(Modifier.height(8.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                ConstellationPorthole(piece, Modifier.size(64.dp), bridging = container.settings.current.bridgingEnabled)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(piece.composer, color = c.textSecondary, fontSize = 13.sp, maxLines = 1)
                    FitText(piece.fullTitle, DetailTitleStyle, c.textPrimary, maxLines = 2, minScale = 0.8f)
                    val r = rp.suggested
                    val label = when (rp.kind) {
                        ReturnPoint.Kind.CONSOLIDATE -> R.string.quick_consolidate
                        ReturnPoint.Kind.CONTINUE -> R.string.quick_continue
                        ReturnPoint.Kind.FRESH_START -> R.string.quick_fresh
                        ReturnPoint.Kind.REVIEW -> R.string.quick_review
                    }
                    Text(stringResource(label, r.first + 1, r.last + 1), color = c.teal, fontSize = 14.sp)
                }
            }
            Spacer(Modifier.height(12.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                GlowButton(
                    stringResource(R.string.quick_chain), onClick = { navigator.chain(piece.id, rp.suggested) },
                    icon = RtIcons.Constellation, modifier = Modifier.weight(1.2f).testTag("quick_chain"),
                )
                GhostButton(
                    stringResource(R.string.quick_flow), onClick = { navigator.flow(piece.id, rp.suggested) },
                    icon = RtIcons.Aura, modifier = Modifier.weight(1f).testTag("quick_flow"),
                )
            }
        }
        if (g != null && (g.dailyGoal != null || g.weeklyGoal != null)) {
            if (q != null) Spacer(Modifier.height(14.dp))
            GoalsStrip(g)
        }
    }
}

@Composable
fun GoalsStrip(g: GoalStatus, modifier: Modifier = Modifier) {
    val c = Rt.colors
    Row(modifier.fillMaxWidth().testTag("goals"), horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
        g.dailyGoal?.let { goal ->
            val desc = stringResource(R.string.goal_minutes, g.todayMinutes, goal)
            Row(Modifier.weight(1f).semantics(mergeDescendants = true) {}, verticalAlignment = Alignment.CenterVertically) {
                Canvas(Modifier.size(40.dp).semantics { contentDescription = desc }) {
                    val sw = 4.dp.toPx()
                    val inset = sw / 2
                    val arcSize = Size(size.width - sw, size.height - sw)
                    drawArc(c.outline, 0f, 360f, false, Offset(inset, inset), arcSize, style = Stroke(sw))
                    drawArc(if (g.dailyMet) c.teal else c.gold, -90f, 360f * g.dailyFraction, false, Offset(inset, inset), arcSize, style = Stroke(sw, cap = StrokeCap.Round))
                }
                Spacer(Modifier.width(10.dp))
                Column {
                    Text(stringResource(R.string.goal_today), color = c.textTertiary, fontSize = 12.sp)
                    Text(if (g.dailyMet) stringResource(R.string.goal_met_day) else desc, color = if (g.dailyMet) c.teal else c.textPrimary, fontSize = 14.sp, maxLines = 2)
                }
            }
        }
        g.weeklyGoal?.let { goal ->
            val locale = Locale.getDefault()
            val days = remember(locale) { DayOfWeek.entries.map { it.getDisplayName(TextStyle.NARROW, locale) } }
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.goal_week), color = c.textTertiary, fontSize = 12.sp)
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.height(32.dp)) {
                    days.forEachIndexed { i, d ->
                        val done = g.weekFlags.getOrNull(i) == true
                        val future = i >= g.weekFlags.size
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Canvas(Modifier.size(12.dp)) {
                                val r = size.minDimension / 2
                                if (done) {
                                    drawCircle(c.gold.copy(alpha = 0.3f), r)
                                    drawCircle(c.gold, r * 0.62f)
                                } else {
                                    drawCircle(if (future) c.outline.copy(alpha = 0.5f) else c.outlineStrong, r * 0.55f, style = Stroke(1.2.dp.toPx()))
                                }
                            }
                            Text(d, color = c.textTertiary, fontSize = 10.sp)
                        }
                    }
                }
                Text(
                    if (g.weeklyMet) stringResource(R.string.goal_met_week) else stringResource(R.string.goal_days, g.weekDays, goal),
                    color = if (g.weeklyMet) c.teal else c.textPrimary, fontSize = 14.sp, maxLines = 2,
                )
            }
        }
    }
    if (g.daysMet + g.weeksMet > 0) {
        Spacer(Modifier.height(8.dp))
        Text(stringResource(R.string.goals_total, g.daysMet, g.weeksMet), color = c.textTertiary, fontSize = 12.sp)
    }
}
