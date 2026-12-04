package hu.voxbenedicta.lifequest.feature.home

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.automirrored.rounded.TrendingUp
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.lifequest.AppContainer
import hu.voxbenedicta.lifequest.LifeState
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.engage.FeedbackAction
import hu.voxbenedicta.lifequest.domain.engage.LifeAnticipation
import hu.voxbenedicta.lifequest.domain.engage.LifeMemory
import hu.voxbenedicta.lifequest.domain.engage.LifeMemoryKind
import hu.voxbenedicta.lifequest.domain.engage.LifeRecommendation
import hu.voxbenedicta.lifequest.domain.engage.RecFactor
import hu.voxbenedicta.lifequest.domain.engage.SessionOrigin
import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.feature.engage.BranchConstellation
import hu.voxbenedicta.lifequest.feature.engage.color
import hu.voxbenedicta.lifequest.feature.engage.icon
import hu.voxbenedicta.lifequest.feature.engage.labelRes
import hu.voxbenedicta.lifequest.feature.engage.minutesText
import hu.voxbenedicta.lifequest.feature.engage.recMessage
import hu.voxbenedicta.lifequest.navigation.Completer
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.ui.AchievementMedallion
import hu.voxbenedicta.lifequest.ui.components.AdaptiveRow
import hu.voxbenedicta.lifequest.ui.components.FitText
import hu.voxbenedicta.lifequest.ui.components.GhostButton
import hu.voxbenedicta.lifequest.ui.components.GlowButton
import hu.voxbenedicta.lifequest.ui.components.HexBadge
import hu.voxbenedicta.lifequest.ui.components.IconCircleButton
import hu.voxbenedicta.lifequest.ui.components.LayeredCard
import hu.voxbenedicta.lifequest.ui.components.Pill
import hu.voxbenedicta.lifequest.ui.descRes
import hu.voxbenedicta.lifequest.ui.rankRes
import hu.voxbenedicta.lifequest.ui.theme.EyebrowStyle
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.ui.theme.labelRes
import hu.voxbenedicta.lifequest.ui.titleRes
import hu.voxbenedicta.lifequest.util.formatDate
import kotlinx.coroutines.launch

/** A different, real question each day — an invitation, never a task. */
private val PROMPTS = listOf(
    R.string.prompt_world, R.string.prompt_curious, R.string.prompt_small, R.string.prompt_favorite,
    R.string.prompt_explore, R.string.prompt_return, R.string.prompt_kind,
)

@Composable
fun DayPrompt(epochDay: Long, minutes: Int?, onMinutes: (Int?) -> Unit, modifier: Modifier = Modifier) {
    val c = Rt.colors
    var timeMenu by remember { mutableStateOf(false) }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(stringResource(PROMPTS[Math.floorMod(epochDay, PROMPTS.size.toLong()).toInt()]), style = MaterialTheme.typography.titleLarge, color = c.textPrimary)
        Box {
            hu.voxbenedicta.lifequest.ui.components.RtChip(
                minutes?.let { stringResource(R.string.time_minutes, it) } ?: stringResource(R.string.time_any), minutes != null,
                { timeMenu = true }, color = c.violet, icon = Icons.Rounded.Schedule,
            )
            DropdownMenu(timeMenu, onDismissRequest = { timeMenu = false }) {
                DropdownMenuItem(text = { Text(stringResource(R.string.time_any)) }, onClick = { timeMenu = false; onMinutes(null) })
                listOf(5, 10, 15, 30, 60).forEach { m -> DropdownMenuItem(text = { Text(stringResource(R.string.time_minutes, m)) }, onClick = { timeMenu = false; onMinutes(m) }) }
            }
        }
    }
}

/** Personal suggestion cards (a finite row — never an endless feed). */
@Composable
fun RecommendationRow(
    recs: List<LifeRecommendation>,
    state: LifeState,
    showReasons: Boolean,
    container: AppContainer,
    completer: Completer,
    navigator: Navigator,
) {
    var explain by remember { mutableStateOf<LifeRecommendation?>(null) }
    LazyRow(Modifier.testTag("rec_row"), contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        items(recs, key = { it.key }) { r ->
            val q = state.questById[r.questId] ?: return@items
            RecCard(
                r, q, state, showReasons,
                onStart = {
                    container.appScope.launch { container.repo.recordFeedback(r.type, r.questId, FeedbackAction.ACCEPTED) }
                    navigator.flow(container, q.id, r.tier, SessionOrigin.RECOMMENDATION)
                },
                onDone = {
                    container.appScope.launch { container.repo.recordFeedback(r.type, r.questId, FeedbackAction.ACCEPTED) }
                    completer.complete(q.id, r.tier, origin = SessionOrigin.RECOMMENDATION)
                },
                onDismiss = {
                    container.appScope.launch { container.repo.recordFeedback(r.type, r.questId, FeedbackAction.DISMISSED) }
                    container.setAside(r.key)
                },
                onExplain = { explain = r },
                onOpen = { navigator.quest(q.id) },
                modifier = Modifier.width(300.dp),
            )
        }
    }
    explain?.let { r -> ExplainSheet(r, onDismiss = { explain = null }, onSettings = { explain = null; navigator.settings() }) }
}

@Composable
private fun RecCard(
    r: LifeRecommendation,
    q: Quest,
    state: LifeState,
    showReasons: Boolean,
    onStart: () -> Unit,
    onDone: () -> Unit,
    onDismiss: () -> Unit,
    onExplain: () -> Unit,
    onOpen: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = Rt.colors
    val color = r.type.color(c)
    val branch = q.branchId?.let { state.branchById[it] }
    LayeredCard(modifier.testTag("rec_${r.type.name}"), accent = color, contentPadding = PaddingValues(16.dp), onClick = onOpen) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            HexBadge(r.type.icon, color, size = 36.dp)
            Spacer(Modifier.width(10.dp))
            FitText(stringResource(r.type.labelRes).uppercase(), EyebrowStyle, color, Modifier.weight(1f), maxLines = 2)
            IconCircleButton(Icons.Rounded.Info, stringResource(R.string.rec_why), onExplain, size = 34.dp, filled = false, tint = c.textTertiary)
            IconCircleButton(Icons.Rounded.Close, stringResource(R.string.rec_not_now), onDismiss, size = 34.dp, filled = false, tint = c.textTertiary)
        }
        Spacer(Modifier.height(8.dp))
        branch?.let { FitText(it.name, MaterialTheme.typography.labelMedium, c.branchColor(it.hue), maxLines = 1) }
        FitText(q.title, MaterialTheme.typography.titleMedium, c.textPrimary, maxLines = 2, minScale = 0.85f)
        Spacer(Modifier.height(6.dp))
        Text(recMessage(r), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, minLines = 2)
        Spacer(Modifier.height(8.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Pill(stringResource(r.tier.labelRes), c.gold)
            Spacer(Modifier.width(6.dp))
            Pill(minutesText(r.minutes), c.teal)
        }
        if (showReasons && r.reasons.isNotEmpty()) {
            Spacer(Modifier.height(8.dp))
            Text(r.reasons.map { stringResource(it.labelRes) }.joinToString(" · "), style = MaterialTheme.typography.labelSmall, color = c.textTertiary, minLines = 2)
        }
        Spacer(Modifier.height(12.dp))
        AdaptiveRow(Modifier.fillMaxWidth(), spacing = 8.dp) {
            GlowButton(stringResource(R.string.rec_start), onClick = onStart, icon = Icons.Rounded.PlayArrow, color = color, compact = true)
            GhostButton(stringResource(R.string.rec_done), onClick = onDone, icon = Icons.Rounded.Check, compact = true)
        }
    }
}

/** "Why this?" — the suggestion logic is visible, adjustable and resettable. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ExplainSheet(r: LifeRecommendation, onDismiss: () -> Unit, onSettings: () -> Unit) {
    val c = Rt.colors
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = c.surface) {
        Column(Modifier.padding(horizontal = 20.dp).navigationBarsPadding().padding(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(stringResource(R.string.explain_title), style = MaterialTheme.typography.headlineSmall, color = c.textPrimary)
            Text(stringResource(R.string.explain_text), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
            r.reasons.forEach { Text("• " + stringResource(it.labelRes), style = MaterialTheme.typography.bodyMedium, color = c.textPrimary) }
            Spacer(Modifier.height(4.dp))
            val max = r.factors.values.maxOrNull()?.coerceAtLeast(0.01) ?: 1.0
            r.factors.filter { it.key != RecFactor.ENERGY || it.value != 0.0 }.forEach { (f, v) ->
                Column {
                    Row {
                        Text(stringResource(f.labelRes), style = MaterialTheme.typography.labelMedium, color = c.textSecondary, modifier = Modifier.weight(1f))
                        Text("%.2f".format(v), style = MaterialTheme.typography.labelMedium, color = c.textPrimary)
                    }
                    Box(Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)).background(c.stateNotStarted)) {
                        Box(Modifier.fillMaxWidth((v / max).toFloat().coerceIn(0f, 1f)).height(6.dp).clip(RoundedCornerShape(3.dp)).background(c.teal))
                    }
                }
            }
            TextButton(onClick = onSettings) { Text(stringResource(R.string.explain_settings)) }
        }
    }
}

@Composable
fun SurpriseRow(navigator: Navigator, modifier: Modifier = Modifier) {
    val c = Rt.colors
    AdaptiveRow(modifier.fillMaxWidth(), spacing = 10.dp) {
        GlowButton(stringResource(R.string.surprise_me), onClick = { navigator.discovery(surprise = true) }, icon = Icons.Rounded.AutoAwesome, color = c.teal, modifier = Modifier.testTag("home_surprise"))
        GhostButton(stringResource(R.string.discovery_title), onClick = { navigator.discovery() }, icon = Icons.Rounded.Explore)
    }
}

/** What the next steps will open — positive anticipation, no timers, nothing expires. */
@Composable
fun AnticipationCard(a: LifeAnticipation, state: LifeState, modifier: Modifier = Modifier, onTrophies: () -> Unit) {
    val c = Rt.colors
    LayeredCard(modifier.fillMaxWidth(), accent = c.violet, onClick = onTrophies) {
        Text(stringResource(R.string.anticipation_eyebrow).uppercase(), style = EyebrowStyle, color = c.violet)
        Spacer(Modifier.height(8.dp))
        a.nextRank?.let { rank ->
            AnticipationLine(Icons.Rounded.EmojiEvents, c.gold, stringResource(R.string.anticipation_rank, stringResource(rank.rankRes), a.levelsToNextRank))
        }
        a.nearHabits.firstOrNull()?.let { h ->
            AnticipationLine(Icons.Rounded.Flag, c.teal, stringResource(R.string.anticipation_habit, h.quest.title, h.remaining, h.next))
        }
        a.nearBranches.firstOrNull()?.let { b ->
            AnticipationLine(Icons.AutoMirrored.Rounded.TrendingUp, c.branchColor(b.branch.hue), stringResource(R.string.anticipation_branch, b.branch.name, b.level.level + 1, b.level.xpToNext))
        }
        a.nextUnlocks.firstOrNull()?.let { u ->
            AnticipationLine(
                Icons.Rounded.Lock, c.stateLearning,
                if (u.requiredAchievement != null) stringResource(R.string.anticipation_unlock_ach, stringResource(u.labelRes), stringResource(u.requiredAchievement!!.titleRes))
                else stringResource(R.string.anticipation_unlock_level, stringResource(u.labelRes), u.requiredLevel),
            )
        }
        a.upcomingAchievements.take(2).forEach { up ->
            val ach = up.builtIn ?: return@forEach
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 4.dp)) {
                AchievementMedallion(ach, unlocked = false, size = 40.dp)
                Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f)) {
                    FitText(stringResource(ach.titleRes), MaterialTheme.typography.titleSmall, c.textPrimary, maxLines = 1)
                    Text(stringResource(ach.descRes, ach.target), style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
                    Spacer(Modifier.height(4.dp))
                    Box(Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)).background(c.stateNotStarted)) {
                        Box(Modifier.fillMaxWidth(up.fraction).height(6.dp).clip(RoundedCornerShape(3.dp)).background(c.violet))
                    }
                }
                Spacer(Modifier.width(8.dp))
                Text("${up.current.coerceAtMost(up.target)}/${up.target}", style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
            }
        }
    }
}

@Composable
private fun AnticipationLine(icon: androidx.compose.ui.graphics.vector.ImageVector, color: androidx.compose.ui.graphics.Color, text: String) {
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(bottom = 8.dp)) {
        Icon(icon, null, tint = color, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(8.dp))
        Text(text, style = MaterialTheme.typography.bodyMedium, color = Rt.colors.textPrimary, modifier = Modifier.weight(1f))
    }
}

/** "Sometimes": a look back at the road already travelled. */
@Composable
fun MemoryCard(m: LifeMemory, state: LifeState, modifier: Modifier = Modifier, onOpen: () -> Unit) {
    val c = Rt.colors
    LayeredCard(modifier.fillMaxWidth(), accent = c.gold, onClick = onOpen) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(m.kind.icon, null, tint = c.gold, modifier = Modifier.size(20.dp))
            Spacer(Modifier.width(8.dp))
            Text(stringResource(R.string.memory_eyebrow).uppercase(), style = EyebrowStyle, color = c.gold, modifier = Modifier.weight(1f))
            Icon(Icons.AutoMirrored.Rounded.ArrowForward, stringResource(R.string.memories_title), tint = c.textTertiary, modifier = Modifier.size(18.dp))
        }
        Spacer(Modifier.height(8.dp))
        Text(memoryText(m, state), style = MaterialTheme.typography.bodyLarge, color = c.textPrimary)
    }
}

@Composable
fun memoryText(m: LifeMemory, state: LifeState): String {
    val quest = m.questId?.let { state.questById[it]?.title }.orEmpty()
    val project = m.projectId?.let { id -> state.projects.firstOrNull { it.id == id }?.title }.orEmpty()
    val branch = m.branchId?.let { state.branchById[it]?.name }.orEmpty()
    return when (m.kind) {
        LifeMemoryKind.HABIT_JOURNEY -> stringResource(R.string.memt_habit_journey, quest, formatDate(m.epochDay), m.valueThen.toInt(), m.valueNow.toInt())
        LifeMemoryKind.ON_THIS_DAY -> stringResource(if (m.daysAgo >= 365) R.string.memt_on_this_day_year else R.string.memt_on_this_day_month, project)
        LifeMemoryKind.FIRST_PROJECT -> stringResource(R.string.memt_first_project, project, formatDate(m.epochDay))
        LifeMemoryKind.MONTH_GROWTH -> stringResource(R.string.memt_month_growth, m.valueThen, m.valueNow)
        LifeMemoryKind.BRANCH_BEFORE_AFTER -> stringResource(R.string.memt_branch, branch, m.valueThen.toInt(), m.valueNow.toInt())
        LifeMemoryKind.RETURNED_HABIT -> stringResource(R.string.memt_returned, quest, m.valueThen.toInt(), m.valueNow.toInt())
    }
}

/** A glimpse of the evolving world the user is building. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun WorldPreviewCard(state: LifeState, modifier: Modifier = Modifier, onUniverse: (() -> Unit)? = null, onOpen: () -> Unit) {
    val c = Rt.colors
    val shown = state.activeBranches.filter { (state.progress.branchXp[it.id] ?: 0) > 0 }
        .sortedByDescending { state.lastBranchDay[it.id] ?: Long.MIN_VALUE }.take(3)
    if (shown.isEmpty()) return
    LayeredCard(modifier.fillMaxWidth(), accent = c.teal, onClick = onOpen) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Rounded.Public, null, tint = c.teal, modifier = Modifier.size(20.dp))
            Spacer(Modifier.width(8.dp))
            Text(stringResource(R.string.world_title).uppercase(), style = EyebrowStyle, color = c.teal, modifier = Modifier.weight(1f))
            Icon(Icons.AutoMirrored.Rounded.ArrowForward, stringResource(R.string.world_open), tint = c.textTertiary, modifier = Modifier.size(18.dp))
        }
        Spacer(Modifier.height(8.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            shown.forEach { b -> BranchConstellation(b, state, Modifier.weight(1f).aspectRatio(1f)) }
            repeat(3 - shown.size) { Spacer(Modifier.weight(1f)) }
        }
        Spacer(Modifier.height(6.dp))
        Text(stringResource(R.string.world_preview_text), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
        if (onUniverse != null) {
            Spacer(Modifier.height(10.dp))
            hu.voxbenedicta.lifequest.ui.components.GlowButton(
                stringResource(R.string.universe_enter), onClick = onUniverse, compact = true, color = c.teal,
                icon = hu.voxbenedicta.lifequest.ui.cosmos.RtIcons.Aura, modifier = Modifier.testTag("home_open_universe"),
            )
        }
    }
}
