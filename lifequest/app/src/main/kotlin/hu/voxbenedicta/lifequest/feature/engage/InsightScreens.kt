package hu.voxbenedicta.lifequest.feature.engage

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
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Insights
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.engage.LifeAnalyticsCalculator
import hu.voxbenedicta.lifequest.domain.engage.ReflectionTag
import hu.voxbenedicta.lifequest.domain.engage.SessionOrigin
import hu.voxbenedicta.lifequest.feature.home.memoryText
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.ui.components.AdaptiveRow
import hu.voxbenedicta.lifequest.ui.components.DetailTopBar
import hu.voxbenedicta.lifequest.ui.components.EmptyState
import hu.voxbenedicta.lifequest.ui.components.LayeredCard
import hu.voxbenedicta.lifequest.ui.components.SparkBars
import hu.voxbenedicta.lifequest.ui.components.StatTile
import hu.voxbenedicta.lifequest.ui.theme.EyebrowStyle
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.util.formatDate

/** Every look back that the documented history allows — nothing invented. */
@Composable
fun MemoriesScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    val memories by container.memories.collectAsStateWithLifecycle()
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { DetailTopBar(stringResource(R.string.memories_title), onBack = { navigator.back() }, subtitle = stringResource(R.string.memories_eyebrow)) }
        if (memories.isEmpty()) {
            item { EmptyState(Icons.Rounded.History, stringResource(R.string.memories_empty_title), stringResource(R.string.memories_empty_text), Modifier.padding(horizontal = 16.dp)) }
        }
        items(memories, key = { it.key }) { m ->
            LayeredCard(Modifier.fillMaxWidth().padding(horizontal = 16.dp), accent = c.gold, contentPadding = PaddingValues(16.dp), elevation = 4.dp) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(m.kind.icon, null, tint = c.gold, modifier = Modifier.size(20.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(stringResource(m.kind.labelRes).uppercase(), style = EyebrowStyle, color = c.gold, modifier = Modifier.weight(1f))
                    Text(formatDate(m.epochDay), style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
                }
                Spacer(Modifier.height(8.dp))
                Text(memoryText(m, state), style = MaterialTheme.typography.bodyLarge, color = c.textPrimary)
            }
        }
    }
}

/**
 * Optional, local view of how the quests feel — never of app usage. Screen time, app opens
 * and notification clicks are deliberately not measured.
 */
@Composable
fun AnalyticsScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    val reflections by container.repo.reflections.collectAsStateWithLifecycle(emptyList())
    val a = remember(state.logs, reflections, state.experiences, state.today) {
        LifeAnalyticsCalculator.compute(state.logs, reflections, state.experiences, state.today.toEpochDay())
    }
    val pad = Modifier.padding(horizontal = 16.dp)
    LazyColumn(Modifier.fillMaxSize().testTag("analytics"), contentPadding = PaddingValues(bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { DetailTopBar(stringResource(R.string.analytics_title), onBack = { navigator.back() }, subtitle = stringResource(R.string.analytics_eyebrow)) }
        item { Text(stringResource(R.string.analytics_text), style = MaterialTheme.typography.bodySmall, color = c.textSecondary, modifier = Modifier.padding(horizontal = 20.dp)) }
        if (!state.settings.analyticsEnabled) {
            item { EmptyState(Icons.Rounded.Insights, stringResource(R.string.analytics_off_title), stringResource(R.string.analytics_off_text), pad) }
            return@LazyColumn
        }
        if (a.totalActivities == 0) {
            item { EmptyState(Icons.Rounded.Insights, stringResource(R.string.analytics_empty_title), stringResource(R.string.analytics_empty_text), pad) }
            return@LazyColumn
        }
        item {
            Column(pad, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                AdaptiveRow(Modifier.fillMaxWidth(), spacing = 8.dp, fitByWords = true) {
                    StatTile("${a.totalActivities}", stringResource(R.string.analytics_activities), accent = c.gold)
                    StatTile("${(a.selfStartedShare * 100).toInt()}%", stringResource(R.string.analytics_self_started), accent = c.teal)
                    StatTile("${a.comebacks}", stringResource(R.string.analytics_comebacks), accent = c.violet)
                }
                AdaptiveRow(Modifier.fillMaxWidth(), spacing = 8.dp, fitByWords = true) {
                    StatTile("${a.questsExplored30d}", stringResource(R.string.analytics_quests_30d), accent = c.stateStable)
                    StatTile("${a.branchesExplored30d}", stringResource(R.string.analytics_areas_30d), accent = c.stateLearning)
                    StatTile("${a.focusMinutes30d}", stringResource(R.string.analytics_focus_30d), accent = c.statePerformance)
                }
            }
        }
        item {
            LayeredCard(pad.fillMaxWidth(), accent = c.teal) {
                Text(stringResource(R.string.analytics_weeks).uppercase(), style = EyebrowStyle, color = c.teal)
                Spacer(Modifier.height(10.dp))
                SparkBars(a.weeks.map { it.activities }, Modifier.fillMaxWidth().height(80.dp), color = c.teal)
                Spacer(Modifier.height(6.dp))
                Text(stringResource(R.string.analytics_weeks_note), style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
            }
        }
        item {
            LayeredCard(pad.fillMaxWidth(), accent = c.violet) {
                Text(stringResource(R.string.analytics_origins).uppercase(), style = EyebrowStyle, color = c.violet)
                Spacer(Modifier.height(8.dp))
                SessionOrigin.entries.forEach { o ->
                    val n = a.byOrigin[o] ?: 0
                    if (n > 0) ShareBar(stringResource(o.labelRes), n, a.totalActivities, c.violet)
                }
            }
        }
        if (a.branchChoices.isNotEmpty()) {
            item {
                LayeredCard(pad.fillMaxWidth(), accent = c.stateStable) {
                    Text(stringResource(R.string.analytics_areas).uppercase(), style = EyebrowStyle, color = c.stateStable)
                    Spacer(Modifier.height(8.dp))
                    a.branchChoices.forEach { (bid, n) ->
                        val b = state.branchById[bid] ?: return@forEach
                        ShareBar(b.name, n, a.totalActivities, c.branchColor(b.hue))
                    }
                }
            }
        }
        item {
            LayeredCard(pad.fillMaxWidth(), accent = c.gold) {
                Text(stringResource(R.string.analytics_feelings).uppercase(), style = EyebrowStyle, color = c.gold)
                Spacer(Modifier.height(8.dp))
                if (a.reflectionCount == 0) {
                    Text(stringResource(R.string.analytics_feelings_empty), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                } else {
                    val total = a.tagCounts.values.sum().coerceAtLeast(1)
                    ReflectionTag.entries.forEach { t ->
                        val n = a.tagCounts[t] ?: 0
                        if (n > 0) ShareBar(stringResource(t.labelRes), n, total, t.color(c))
                    }
                }
                if (a.experiences > 0) {
                    Spacer(Modifier.height(6.dp))
                    Text(stringResource(R.string.analytics_experiences, a.experiences), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                }
            }
        }
        item { Text(stringResource(R.string.analytics_not_measured), style = MaterialTheme.typography.labelSmall, color = c.textTertiary, modifier = Modifier.padding(horizontal = 20.dp)) }
    }
}

@Composable
private fun ShareBar(label: String, n: Int, total: Int, color: Color) {
    val c = Rt.colors
    Column(Modifier.padding(vertical = 4.dp)) {
        Row {
            Text(label, style = MaterialTheme.typography.labelMedium, color = c.textSecondary, modifier = Modifier.weight(1f))
            Text("$n", style = MaterialTheme.typography.labelMedium, color = c.textPrimary)
        }
        Spacer(Modifier.height(3.dp))
        Box(Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)).background(c.stateNotStarted)) {
            Box(Modifier.fillMaxWidth((n.toFloat() / total.coerceAtLeast(1)).coerceIn(0f, 1f)).height(6.dp).clip(RoundedCornerShape(3.dp)).background(color))
        }
    }
}
