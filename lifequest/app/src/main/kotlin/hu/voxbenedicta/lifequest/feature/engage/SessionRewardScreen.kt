package hu.voxbenedicta.lifequest.feature.engage

import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Spa
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.StarBorder
import androidx.compose.material.icons.rounded.TrackChanges
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.lifequest.LifeState
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.engage.BranchDelta
import hu.voxbenedicta.lifequest.domain.engage.LifeSessionReport
import hu.voxbenedicta.lifequest.domain.engage.Reflection
import hu.voxbenedicta.lifequest.domain.engage.ReflectionTag
import hu.voxbenedicta.lifequest.domain.engage.SessionItem
import hu.voxbenedicta.lifequest.domain.engage.SessionOrigin
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.feature.quests.fmtAmount
import hu.voxbenedicta.lifequest.feature.quests.unitText
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.navigation.Routes
import hu.voxbenedicta.lifequest.ui.AchievementMedallion
import hu.voxbenedicta.lifequest.ui.achievementView
import hu.voxbenedicta.lifequest.ui.components.AdaptiveRow
import hu.voxbenedicta.lifequest.ui.components.FitText
import hu.voxbenedicta.lifequest.ui.components.GhostButton
import hu.voxbenedicta.lifequest.ui.components.LayeredCard
import hu.voxbenedicta.lifequest.ui.components.LevelEmblem
import hu.voxbenedicta.lifequest.ui.components.RtChip
import hu.voxbenedicta.lifequest.ui.components.StatTile
import hu.voxbenedicta.lifequest.ui.components.XpBar
import hu.voxbenedicta.lifequest.ui.components.animatedInt
import hu.voxbenedicta.lifequest.ui.theme.EyebrowStyle
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.ui.theme.labelRes
import hu.voxbenedicta.lifequest.util.SoundFx
import hu.voxbenedicta.lifequest.util.formatDuration
import kotlinx.coroutines.launch

/**
 * The end of a Flow session: an RPG-style summary of what grew. Even one mini step is
 * visible; a short or quiet session is never judged. Four equal ways to continue.
 */
@Composable
fun SessionRewardScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val report by container.pendingReport.collectAsStateWithLifecycle()
    val state by container.state.collectAsStateWithLifecycle()
    val r = report
    // Set when a choice was made: the screen may still recompose during its exit transition.
    var closed by remember { mutableStateOf(false) }
    if (r == null) {
        if (!closed) LaunchedEffect(Unit) { navigator.afterReward() }
        return
    }
    val key = r.startedAt
    var tags by rememberSaveable(key) { mutableStateOf(emptySet<String>()) }
    var discovered by rememberSaveable(key) { mutableStateOf("") }
    var feeling by rememberSaveable(key) { mutableStateOf("") }
    var memorable by rememberSaveable(key) { mutableStateOf(false) }
    var resting by rememberSaveable(key) { mutableStateOf(false) }
    val sounds = Rt.prefs.sounds

    LaunchedEffect(key) {
        if (sounds) {
            SoundFx.play(
                when {
                    r.leveledUp -> SoundFx.Kind.LEVEL_UP
                    r.achievements.isNotEmpty() || r.habitMilestones.isNotEmpty() || r.branches.any { it.leveledUp } -> SoundFx.Kind.MILESTONE
                    else -> SoundFx.Kind.COMPLETE
                },
            )
        }
    }

    fun close(action: () -> Unit) {
        val mainQuest = r.items.firstOrNull()?.questId
        val reflection = Reflection(
            timestamp = 0, epochDay = 0,
            questId = if (r.items.mapNotNull { it.questId }.distinct().size == 1) mainQuest else null,
            sessionStartedAt = r.startedAt,
            tags = tags.mapNotNull { t -> ReflectionTag.entries.firstOrNull { it.name == t } }.toSet(),
            discovered = discovered, feeling = feeling, memorable = memorable,
        )
        // App scope: the screen is gone a frame later.
        container.appScope.launch { if (!reflection.isEmpty) container.repo.saveReflection(reflection) }
        closed = true
        // A world the session opened gets its entrance once the reward is closed.
        container.pendingReport.value?.let { container.celebrations.onSessionClosed(it) }
        container.pendingReport.value = null
        action()
    }
    BackHandler { close { navigator.afterReward(Routes.HOME) } }

    if (resting) {
        RestView(onHome = { close { navigator.afterReward(Routes.HOME) } })
        return
    }

    LazyColumn(
        Modifier.fillMaxSize().testTag("reward"),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item { RewardHeader(r) }
        item { XpAndLevel(r) }
        item { RewardTiles(r) }
        if (r.items.isNotEmpty()) {
            item { Text(stringResource(R.string.reward_activities).uppercase(), style = EyebrowStyle, color = c.gold, modifier = Modifier.padding(start = 4.dp, top = 4.dp)) }
            r.items.forEach { item -> item(key = "i${item.logId}") { ItemRow(item, state) } }
        }
        if (r.branches.isNotEmpty()) {
            item { Text(stringResource(R.string.reward_areas).uppercase(), style = EyebrowStyle, color = c.teal, modifier = Modifier.padding(start = 4.dp, top = 4.dp)) }
            r.branches.forEach { d -> item(key = "b${d.branchId}") { BranchRow(d, state) } }
        }
        if (r.habitMilestones.isNotEmpty() || r.achievements.isNotEmpty()) {
            item { Text(stringResource(R.string.reward_unlocked).uppercase(), style = EyebrowStyle, color = c.violet, modifier = Modifier.padding(start = 4.dp, top = 4.dp)) }
            r.habitMilestones.sortedByDescending { it.second }.forEach { (qid, t) ->
                item(key = "m$qid-$t") {
                    LayeredCard(Modifier.fillMaxWidth(), accent = c.gold, contentPadding = PaddingValues(14.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Rounded.Flag, null, tint = c.gold, modifier = Modifier.size(28.dp))
                            Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                Text(stringResource(R.string.reward_habit_milestone, t), style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                                Text(state.questById[qid]?.title.orEmpty(), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                            }
                        }
                    }
                }
            }
            r.achievements.forEach { k ->
                item(key = "a$k") {
                    val v = achievementView(k, state.custom) ?: return@item
                    LayeredCard(Modifier.fillMaxWidth(), accent = c.violet, contentPadding = PaddingValues(14.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            val a = v.builtIn
                            if (a != null) AchievementMedallion(a, unlocked = true, size = 56.dp)
                            else AchievementMedallion(hu.voxbenedicta.lifequest.domain.achievement.AchievementCategory.JOURNEY, v.icon, v.rarity, unlocked = true, size = 56.dp)
                            Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                Text(v.title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                                Text(v.description, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                            }
                        }
                    }
                }
            }
        }
        if (state.settings.reflectionPrompt) {
            item {
                ReflectionCard(
                    tags = tags, onTags = { tags = it },
                    discovered = discovered, onDiscovered = { discovered = it },
                    feeling = feeling, onFeeling = { feeling = it },
                    memorable = memorable, onMemorable = { memorable = it },
                )
            }
        }
        item { Text(stringResource(R.string.reward_what_next), style = MaterialTheme.typography.titleMedium, color = c.textPrimary, modifier = Modifier.padding(start = 4.dp, top = 6.dp)) }
        item {
            val main = r.items.firstOrNull()?.questId?.takeIf { state.questById[it]?.archived == false }
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                AdaptiveRow(Modifier.fillMaxWidth(), spacing = 10.dp, fitByWords = true) {
                    ChoiceTile(Icons.Rounded.PlayArrow, stringResource(R.string.reward_continue), c.teal, "choice_continue") {
                        close {
                            if (main != null) {
                                container.startFocus(main, r.items.first().tier ?: Tier.NORMAL, SessionOrigin.SELF)
                                navigator.afterReward(Routes.FOCUS)
                            } else navigator.afterReward(Routes.HOME)
                        }
                    }
                    ChoiceTile(Icons.Rounded.TrackChanges, stringResource(R.string.reward_other_quest), c.violet, "choice_other") { close { navigator.afterReward(Routes.QUESTS) } }
                }
                AdaptiveRow(Modifier.fillMaxWidth(), spacing = 10.dp, fitByWords = true) {
                    ChoiceTile(Icons.Rounded.Spa, stringResource(R.string.reward_rest), c.stateStable, "choice_rest") { resting = true }
                    ChoiceTile(Icons.Rounded.Check, stringResource(R.string.reward_finish), c.gold, "choice_finish") { close { navigator.afterReward(Routes.HOME) } }
                }
            }
        }
    }
}

@Composable
private fun RewardHeader(r: LifeSessionReport) {
    val c = Rt.colors
    Column(Modifier.fillMaxWidth().statusBarsPadding().padding(top = 16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(contentAlignment = Alignment.Center) {
            Canvas(Modifier.size(150.dp)) {
                drawCircle(Brush.radialGradient(listOf(c.gold.copy(alpha = 0.35f * c.glow), Color.Transparent)), size.minDimension / 2)
            }
            LevelEmblem(r.levelAfter.level, size = 96.dp, fraction = r.levelAfter.fraction)
        }
        Text(stringResource(R.string.reward_eyebrow).uppercase(), style = EyebrowStyle, color = c.gold)
        Spacer(Modifier.height(4.dp))
        FitText(stringResource(R.string.reward_title), MaterialTheme.typography.headlineMedium, c.textPrimary, maxLines = 2, textAlign = TextAlign.Center)
        Spacer(Modifier.height(4.dp))
        Text(stringResource(R.string.reward_sub, sessionTime(r.totalSeconds)), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center)
    }
}

@Composable
private fun XpAndLevel(r: LifeSessionReport) {
    val c = Rt.colors
    val anim = remember(r.startedAt) { Animatable(r.levelBefore.fraction) }
    val animate = Rt.prefs.animations
    LaunchedEffect(r.startedAt) {
        if (!animate) {
            anim.snapTo(r.levelAfter.fraction)
        } else if (r.leveledUp) {
            anim.animateTo(1f, tween(700, easing = FastOutSlowInEasing))
            anim.snapTo(0f)
            anim.animateTo(r.levelAfter.fraction, tween(700, easing = FastOutSlowInEasing))
        } else {
            anim.animateTo(r.levelAfter.fraction, tween(1100, easing = FastOutSlowInEasing))
        }
    }
    LayeredCard(Modifier.fillMaxWidth(), accent = c.gold) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("+${animatedInt(r.xp, 1200)} XP", style = MaterialTheme.typography.headlineMedium, color = c.gold, modifier = Modifier.weight(1f))
            if (r.leveledUp) {
                Text(
                    stringResource(R.string.reward_level_up, r.levelAfter.level),
                    style = MaterialTheme.typography.labelLarge, color = c.onAccent,
                    modifier = Modifier.clip(RoundedCornerShape(50)).background(c.gold).padding(horizontal = 12.dp, vertical = 6.dp),
                )
            }
        }
        Spacer(Modifier.height(10.dp))
        XpBar(anim.value)
        Spacer(Modifier.height(6.dp))
        Text(stringResource(R.string.xp_to_next, r.levelAfter.xpToNext, r.levelAfter.level + 1), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
    }
}

@Composable
private fun RewardTiles(r: LifeSessionReport) {
    val c = Rt.colors
    AdaptiveRow(Modifier.fillMaxWidth(), spacing = 8.dp, fitByWords = true) {
        StatTile(if (r.totalSeconds < 60) stringResource(R.string.under_a_minute_short) else formatDuration(r.totalSeconds), stringResource(R.string.reward_time), accent = c.teal)
        StatTile("${r.items.size}", stringResource(R.string.reward_done_count), accent = c.violet)
        StatTile("${r.branches.size}", stringResource(R.string.reward_areas_count), accent = c.stateStable)
    }
}

@Composable
private fun ItemRow(item: SessionItem, state: LifeState) {
    val c = Rt.colors
    val q = item.questId?.let { state.questById[it] }
    val b = q?.branchId?.let { state.branchById[it] }
    LayeredCard(Modifier.fillMaxWidth(), contentPadding = PaddingValues(14.dp), elevation = 3.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                b?.let { Text(it.name, style = MaterialTheme.typography.labelMedium, color = c.branchColor(it.hue)) }
                Text(item.title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
            }
            Text("+${item.xp}", style = MaterialTheme.typography.titleMedium, color = c.gold)
        }
        Spacer(Modifier.height(4.dp))
        Text(
            buildString {
                item.tier?.let { append(stringResource(it.labelRes)) }
                if (q != null && item.amount != null) append(" · ").append("${fmtAmount(item.amount!!)} ${unitText(q.unit, q.customUnit, item.amount)}")
                if (item.seconds > 0) append(" · ").append(formatDuration(item.seconds))
                if (q?.isHabit == true) append(" · ").append(stringResource(R.string.reward_times_total, item.completionsAfter))
            },
            style = MaterialTheme.typography.labelMedium, color = c.textSecondary,
        )
    }
}

@Composable
private fun BranchRow(d: BranchDelta, state: LifeState) {
    val c = Rt.colors
    val b = state.branchById[d.branchId] ?: return
    val col = c.branchColor(b.hue)
    val lvl = state.progress.branchLevel(b.id)
    val anim = remember(b.id) { Animatable(if (d.leveledUp) 0f else ((lvl.xpIntoLevel - d.xp).toFloat() / lvl.xpForLevel.coerceAtLeast(1)).coerceIn(0f, 1f)) }
    val animate = Rt.prefs.animations
    LaunchedEffect(b.id, lvl.fraction) { if (animate) anim.animateTo(lvl.fraction, tween(1200, delayMillis = 300, easing = FastOutSlowInEasing)) else anim.snapTo(lvl.fraction) }
    LayeredCard(Modifier.fillMaxWidth(), accent = col, contentPadding = PaddingValues(14.dp), elevation = 3.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(b.name, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, modifier = Modifier.weight(1f))
            Text(
                if (d.leveledUp) stringResource(R.string.reward_level_change, d.levelBefore, d.levelAfter) else stringResource(R.string.reward_level_now, d.levelAfter),
                style = MaterialTheme.typography.labelLarge, color = if (d.leveledUp) c.gold else c.textSecondary,
            )
        }
        Spacer(Modifier.height(8.dp))
        Box(Modifier.fillMaxWidth().height(10.dp).clip(RoundedCornerShape(5.dp)).background(c.stateNotStarted)) {
            Box(Modifier.fillMaxWidth(anim.value).height(10.dp).clip(RoundedCornerShape(5.dp)).background(col))
        }
        Spacer(Modifier.height(4.dp))
        Text("+${d.xp} XP", style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ReflectionCard(
    tags: Set<String>, onTags: (Set<String>) -> Unit,
    discovered: String, onDiscovered: (String) -> Unit,
    feeling: String, onFeeling: (String) -> Unit,
    memorable: Boolean, onMemorable: (Boolean) -> Unit,
) {
    val c = Rt.colors
    val fieldColors = OutlinedTextFieldDefaults.colors(focusedBorderColor = c.teal, unfocusedBorderColor = c.outlineStrong, focusedLabelColor = c.teal)
    LayeredCard(Modifier.fillMaxWidth(), accent = c.teal) {
        Text(stringResource(R.string.reflection_title), style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
        Text(stringResource(R.string.reflection_text), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
        Spacer(Modifier.height(10.dp))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            ReflectionTag.entries.forEach { t ->
                val sel = t.name in tags
                RtChip(stringResource(t.labelRes), sel, { onTags(if (sel) tags - t.name else tags + t.name) }, color = t.color(c), icon = t.icon)
            }
        }
        Spacer(Modifier.height(10.dp))
        OutlinedTextField(discovered, { onDiscovered(it.take(500)) }, label = { Text(stringResource(R.string.reflection_discovered)) }, colors = fieldColors, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(8.dp))
        OutlinedTextField(feeling, { onFeeling(it.take(500)) }, label = { Text(stringResource(R.string.reflection_feeling)) }, colors = fieldColors, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(8.dp))
        RtChip(stringResource(R.string.reflection_memorable), memorable, { onMemorable(!memorable) }, color = c.gold, icon = if (memorable) Icons.Rounded.Star else Icons.Rounded.StarBorder)
    }
}

/** One of the four equal choices after a session — same size, same weight. */
@Composable
private fun ChoiceTile(icon: ImageVector, label: String, color: Color, tag: String, onClick: () -> Unit) {
    val c = Rt.colors
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp))
            .background(c.surfaceRaised.copy(alpha = 0.85f))
            .border(1.dp, color.copy(alpha = 0.55f), RoundedCornerShape(20.dp))
            .clickable(role = Role.Button, onClick = onClick)
            .testTag(tag)
            .padding(vertical = 16.dp, horizontal = 10.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Icon(icon, null, tint = color, modifier = Modifier.size(26.dp))
        FitText(label, MaterialTheme.typography.labelLarge, c.textPrimary, maxLines = 2, textAlign = TextAlign.Center)
    }
}

@Composable
private fun RestView(onHome: () -> Unit) {
    val c = Rt.colors
    Column(Modifier.fillMaxSize().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        Icon(Icons.Rounded.Spa, null, tint = c.stateStable, modifier = Modifier.size(64.dp))
        Spacer(Modifier.height(16.dp))
        Text(stringResource(R.string.rest_title), style = MaterialTheme.typography.headlineSmall, color = c.textPrimary, textAlign = TextAlign.Center)
        Spacer(Modifier.height(8.dp))
        Text(stringResource(R.string.rest_text), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center)
        Spacer(Modifier.height(24.dp))
        GhostButton(stringResource(R.string.rest_home), onClick = onHome, modifier = Modifier.testTag("rest_home"))
    }
}

@Composable
private fun sessionTime(seconds: Long): String = if (seconds < 60) stringResource(R.string.under_a_minute) else formatDuration(seconds)
