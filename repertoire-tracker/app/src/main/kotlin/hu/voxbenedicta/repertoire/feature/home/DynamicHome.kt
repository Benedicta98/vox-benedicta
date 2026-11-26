package hu.voxbenedicta.repertoire.feature.home

import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.Bolt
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
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.DayContext
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.engage.Anticipation
import hu.voxbenedicta.repertoire.domain.engage.Energy
import hu.voxbenedicta.repertoire.domain.engage.FeedbackAction
import hu.voxbenedicta.repertoire.domain.engage.RecFactor
import hu.voxbenedicta.repertoire.domain.engage.Recommendation
import hu.voxbenedicta.repertoire.domain.engage.SessionOrigin
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.feature.engage.color
import hu.voxbenedicta.repertoire.feature.engage.icon
import hu.voxbenedicta.repertoire.feature.engage.labelRes
import hu.voxbenedicta.repertoire.feature.engage.minutesText
import hu.voxbenedicta.repertoire.feature.engage.rangeText
import hu.voxbenedicta.repertoire.feature.engage.recMessage
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.AchievementMedallion
import hu.voxbenedicta.repertoire.ui.barmap.MiniBarMap
import hu.voxbenedicta.repertoire.ui.components.AdaptiveRow
import hu.voxbenedicta.repertoire.ui.components.ConstellationCanvas
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.HexIcon
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.Pill
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.description
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.titleRes
import kotlinx.coroutines.launch

/** A different, real question each day — an invitation, never a task. */
private val PROMPTS = listOf(
    R.string.prompt_world, R.string.prompt_curious, R.string.prompt_sound, R.string.prompt_small,
    R.string.prompt_favorite, R.string.prompt_explore, R.string.prompt_return,
)

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DayPrompt(epochDay: Long, ctx: DayContext, onEnergy: (Energy?) -> Unit, onMinutes: (Int?) -> Unit, modifier: Modifier = Modifier) {
    val c = Rt.colors
    var energyMenu by remember { mutableStateOf(false) }
    var timeMenu by remember { mutableStateOf(false) }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(stringResource(PROMPTS[Math.floorMod(epochDay, PROMPTS.size.toLong()).toInt()]), style = MaterialTheme.typography.titleLarge, color = c.textPrimary)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Box {
                RtChip(
                    ctx.energy?.let { stringResource(it.labelRes) } ?: stringResource(R.string.energy_any), ctx.energy != null,
                    { energyMenu = true }, color = c.teal, icon = Icons.Rounded.Bolt,
                )
                DropdownMenu(energyMenu, onDismissRequest = { energyMenu = false }) {
                    DropdownMenuItem(text = { Text(stringResource(R.string.energy_any)) }, onClick = { energyMenu = false; onEnergy(null) })
                    Energy.entries.forEach { e -> DropdownMenuItem(text = { Text(stringResource(e.labelRes)) }, onClick = { energyMenu = false; onEnergy(e) }) }
                }
            }
            Box {
                RtChip(
                    ctx.minutes?.let { stringResource(R.string.time_minutes, it) } ?: stringResource(R.string.time_any), ctx.minutes != null,
                    { timeMenu = true }, color = c.violet, icon = Icons.Rounded.Schedule,
                )
                DropdownMenu(timeMenu, onDismissRequest = { timeMenu = false }) {
                    DropdownMenuItem(text = { Text(stringResource(R.string.time_any)) }, onClick = { timeMenu = false; onMinutes(null) })
                    listOf(5, 10, 15, 30, 60).forEach { m -> DropdownMenuItem(text = { Text(stringResource(R.string.time_minutes, m)) }, onClick = { timeMenu = false; onMinutes(m) }) }
                }
            }
        }
    }
}

/** Personal suggestion cards (a finite row — never an endless feed). */
@Composable
fun RecommendationRow(
    recs: List<Recommendation>,
    pieces: Map<Long, Piece>,
    showReasons: Boolean,
    container: AppContainer,
    navigator: Navigator,
) {
    var explain by remember { mutableStateOf<Recommendation?>(null) }
    LazyRow(Modifier.testTag("rec_row"), contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        items(recs, key = { it.key }) { r ->
            val p = pieces[r.pieceId] ?: return@items
            RecCard(
                r, p, showReasons,
                onStart = {
                    container.appScope.launch { container.engage.recordFeedback(r.type, r.pieceId, FeedbackAction.ACCEPTED) }
                    navigator.flow(p.id, r.range, SessionOrigin.RECOMMENDATION)
                },
                onDismiss = {
                    container.appScope.launch { container.engage.recordFeedback(r.type, r.pieceId, FeedbackAction.DISMISSED) }
                    val today = container.time.today().toEpochDay()
                    container.dayContext.value = container.dayContext.value.let { ctx ->
                        val keys = if (ctx.epochDay == today) ctx.setAsideKeys else emptySet()
                        ctx.copy(epochDay = today, setAsideKeys = keys + r.key)
                    }
                },
                onExplain = { explain = r },
                modifier = Modifier.width(300.dp),
            )
        }
    }
    explain?.let { r -> ExplainSheet(r, onDismiss = { explain = null }, onSettings = { explain = null; navigator.settings() }) }
}

@Composable
private fun RecCard(
    r: Recommendation,
    p: Piece,
    showReasons: Boolean,
    onStart: () -> Unit,
    onDismiss: () -> Unit,
    onExplain: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = Rt.colors
    val color = r.type.color(c)
    LayeredCard(modifier.testTag("rec_${r.type.name}"), accent = color, contentPadding = PaddingValues(16.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            HexIcon(r.type.icon, color, size = 36.dp)
            Spacer(Modifier.width(10.dp))
            FitText(stringResource(r.type.labelRes).uppercase(), EyebrowStyle, color, Modifier.weight(1f), maxLines = 2)
            IconCircleButton(Icons.Rounded.Info, stringResource(R.string.rec_why), onExplain, size = 34.dp, filled = false, tint = c.textTertiary)
            IconCircleButton(Icons.Rounded.Close, stringResource(R.string.rec_not_now), onDismiss, size = 34.dp, filled = false, tint = c.textTertiary)
        }
        Spacer(Modifier.height(8.dp))
        FitText(p.composer, MaterialTheme.typography.labelMedium, c.gold, maxLines = 1)
        FitText(p.fullTitle, MaterialTheme.typography.titleMedium, c.textPrimary, maxLines = 2, minScale = 0.85f)
        Spacer(Modifier.height(6.dp))
        Text(recMessage(r), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, minLines = 2)
        Spacer(Modifier.height(8.dp))
        MiniBarMap(p.progress, Modifier.fillMaxWidth().height(18.dp))
        Spacer(Modifier.height(8.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Pill(minutesText(r.minutes), c.teal)
            r.range?.let {
                Spacer(Modifier.width(6.dp))
                Pill(rangeText(it), c.textSecondary)
            }
        }
        if (showReasons && r.reasons.isNotEmpty()) {
            Spacer(Modifier.height(8.dp))
            Text(r.reasons.map { stringResource(it.labelRes) }.joinToString(" · "), style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
        }
        Spacer(Modifier.height(12.dp))
        GlowButton(stringResource(R.string.rec_start), onClick = onStart, icon = Icons.Rounded.PlayArrow, color = color, modifier = Modifier.fillMaxWidth())
    }
}

/** "Why this?" — the recommendation logic is visible, adjustable and resettable. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ExplainSheet(r: Recommendation, onDismiss: () -> Unit, onSettings: () -> Unit) {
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
fun AnticipationCard(a: Anticipation, modifier: Modifier = Modifier, onTrophies: () -> Unit) {
    val c = Rt.colors
    LayeredCard(modifier.fillMaxWidth(), accent = c.violet, onClick = onTrophies) {
        Text(stringResource(R.string.anticipation_eyebrow).uppercase(), style = EyebrowStyle, color = c.violet)
        Spacer(Modifier.height(8.dp))
        a.nextTier?.let { tier ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Rounded.EmojiEvents, null, tint = c.gold, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(8.dp))
                Text(
                    stringResource(R.string.anticipation_rank, stringResource(tier.titleRes), a.levelsToNextTier),
                    style = MaterialTheme.typography.bodyMedium, color = c.textPrimary, modifier = Modifier.weight(1f),
                )
            }
            Spacer(Modifier.height(8.dp))
        }
        a.nextUnlocks.firstOrNull()?.let { u ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Rounded.Lock, null, tint = c.teal, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(8.dp))
                Text(
                    if (u.requiredAchievement != null) stringResource(R.string.anticipation_unlock_ach, stringResource(u.labelRes), stringResource(u.requiredAchievement!!.titleRes))
                    else stringResource(R.string.anticipation_unlock_level, stringResource(u.labelRes), u.requiredLevel),
                    style = MaterialTheme.typography.bodyMedium, color = c.textPrimary, modifier = Modifier.weight(1f),
                )
            }
            Spacer(Modifier.height(10.dp))
        }
        a.upcomingAchievements.take(2).forEach { up ->
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 4.dp)) {
                AchievementMedallion(up.achievement, unlocked = false, size = 40.dp)
                Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f)) {
                    FitText(stringResource(up.achievement.titleRes), MaterialTheme.typography.titleSmall, c.textPrimary, maxLines = 1)
                    Text(up.achievement.description(), style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
                    Spacer(Modifier.height(4.dp))
                    Box(Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)).background(c.stateNotStarted)) {
                        Box(Modifier.fillMaxWidth(up.fraction).height(6.dp).clip(RoundedCornerShape(3.dp)).background(c.violet))
                    }
                }
                Spacer(Modifier.width(8.dp))
                Text("${up.current.coerceAtMost(up.achievement.target)}/${up.achievement.target}", style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
            }
        }
    }
}

/** A glimpse of the musical world the musician is building. */
@Composable
fun WorldPreviewCard(pieces: List<Piece>, modifier: Modifier = Modifier, onOpen: () -> Unit) {
    val c = Rt.colors
    val shown = pieces.filter { !it.archived && it.stats.started > 0 }.sortedByDescending { it.lastPracticedAt ?: 0 }.take(3)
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
            shown.forEach { p -> ConstellationCanvas(p, Modifier.weight(1f).aspectRatio(1f), description = p.fullTitle) }
            repeat(3 - shown.size) { Spacer(Modifier.weight(1f)) }
        }
        Spacer(Modifier.height(6.dp))
        Text(stringResource(R.string.world_preview_text), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
    }
}
