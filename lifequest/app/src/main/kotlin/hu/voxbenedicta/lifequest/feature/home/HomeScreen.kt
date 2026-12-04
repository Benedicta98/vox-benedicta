package hu.voxbenedicta.lifequest.feature.home

import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.CollectionsBookmark
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.automirrored.rounded.MenuBook
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.Map
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.TipsAndUpdates
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.lifequest.LifeState
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.habit.Availability
import hu.voxbenedicta.lifequest.domain.habit.Schedule
import hu.voxbenedicta.lifequest.domain.model.DailyState
import hu.voxbenedicta.lifequest.domain.model.ProjectStatus
import hu.voxbenedicta.lifequest.domain.model.QuestKind
import hu.voxbenedicta.lifequest.domain.recommend.Recommender
import hu.voxbenedicta.lifequest.domain.xp.Rank
import hu.voxbenedicta.lifequest.feature.quests.QuestCard
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.ui.components.Avatar
import hu.voxbenedicta.lifequest.ui.components.EmptyState
import hu.voxbenedicta.lifequest.ui.components.GhostButton
import hu.voxbenedicta.lifequest.ui.components.GlowButton
import hu.voxbenedicta.lifequest.ui.components.HexBadge
import hu.voxbenedicta.lifequest.ui.components.IconCircleButton
import hu.voxbenedicta.lifequest.ui.components.LayeredCard
import hu.voxbenedicta.lifequest.ui.components.LevelEmblem
import hu.voxbenedicta.lifequest.ui.components.ProgressRing
import hu.voxbenedicta.lifequest.ui.components.RtChip
import hu.voxbenedicta.lifequest.ui.components.SectionHeader
import hu.voxbenedicta.lifequest.ui.components.StatTile
import hu.voxbenedicta.lifequest.ui.components.XpBar
import hu.voxbenedicta.lifequest.ui.components.animatedInt
import hu.voxbenedicta.lifequest.ui.rankRes
import hu.voxbenedicta.lifequest.ui.theme.EyebrowStyle
import hu.voxbenedicta.lifequest.ui.theme.IconCatalog
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.ui.theme.labelRes
import kotlinx.coroutines.launch
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun HomeScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val context = androidx.compose.ui.platform.LocalContext.current
    var showWhatNow by rememberSaveable { mutableStateOf(false) }
    var showQuickLog by rememberSaveable { mutableStateOf(false) }
    val engage by container.engageState.collectAsStateWithLifecycle()
    val dayCtx by container.dayContext.collectAsStateWithLifecycle()
    val memories by container.memories.collectAsStateWithLifecycle()
    val completer = hu.voxbenedicta.lifequest.navigation.LocalCompleter.current
    val todayDay = state.today.toEpochDay()
    val memory = remember(memories, todayDay, state.settings.memoriesEnabled) {
        if (state.settings.memoriesEnabled) hu.voxbenedicta.lifequest.domain.engage.LifeMemories.pickForToday(memories, todayDay) else null
    }

    val available = remember(state) {
        state.quests.filter { q -> !q.archived && (q.projectId == null || state.projects.any { p -> p.id == q.projectId && p.status == ProjectStatus.ACTIVE }) }
            .map { it to Schedule.availability(it, state.completions(it.id), state.today) }
            .filter { it.second == Availability.AVAILABLE }
            .sortedWith(compareBy({ if (it.first.isHabit) 0 else if (it.first.kind == QuestKind.DAILY) 1 else 2 }, { timeMatch(it.first.timeOfDay, state) }, { it.first.sortOrder }))
            .map { it.first }
    }

    LazyColumn(Modifier.fillMaxSize().testTag("home_list"), contentPadding = PaddingValues(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item { CharacterHeader(state, onProfile = navigator::profile, onSettings = navigator::settings) }
        item(key = "rest") { hu.voxbenedicta.lifequest.feature.regen.RestCard(navigator, Modifier.padding(horizontal = 16.dp)) }
        if (state.loaded && state.quests.isNotEmpty()) {
            item { DayPrompt(todayDay, dayCtx.minutes.takeIf { dayCtx.epochDay == todayDay }, onMinutes = container::setMinutes, modifier = Modifier.padding(horizontal = 16.dp)) }
        }
        item { DayStateRow(state.dayState?.state, onSelect = { s -> scope.launch { container.repo.setDayState(s) } }, modifier = Modifier.padding(horizontal = 16.dp)) }
        if (engage.recommendations.isNotEmpty()) {
            item { SectionHeader(stringResource(R.string.for_you_title), eyebrow = stringResource(R.string.for_you_eyebrow), modifier = Modifier.padding(horizontal = 20.dp)) }
            item { RecommendationRow(engage.recommendations, state, state.settings.showRecReasons, container, completer, navigator) }
        }
        item {
            hu.voxbenedicta.lifequest.ui.components.AdaptiveRow(Modifier.padding(horizontal = 16.dp).fillMaxWidth(), spacing = 10.dp) {
                GlowButton(stringResource(R.string.what_now), onClick = { showWhatNow = true }, icon = Icons.Rounded.TipsAndUpdates)
                GhostButton(stringResource(R.string.quick_log), onClick = { showQuickLog = true }, icon = Icons.Rounded.Bolt)
            }
        }
        if (state.loaded && state.quests.isNotEmpty()) {
            item { SurpriseRow(navigator, Modifier.padding(horizontal = 16.dp)) }
        }
        memory?.let { m -> item(key = "memory") { MemoryCard(m, state, Modifier.padding(horizontal = 16.dp), onOpen = navigator::memories) } }
        if (state.loaded && state.quests.isEmpty() && state.logs.isEmpty()) {
            item {
                EmptyState(Icons.Rounded.Explore, stringResource(R.string.home_empty_title), stringResource(R.string.home_empty_text), Modifier.padding(horizontal = 16.dp)) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        GlowButton(stringResource(R.string.action_new_quest), onClick = { navigator.editQuest() }, icon = Icons.Rounded.Add)
                        GhostButton(stringResource(R.string.action_load_demo), icon = Icons.Rounded.AutoAwesome, onClick = {
                            scope.launch {
                                container.backups.restore(DemoData.build(container.time.today(), container.time.zone(), state.branches, state.subskills, container.defaultNames, { context.getString(it) }), restoreSettings = false)
                                container.repo.reconcileAchievements()
                            }
                        })
                    }
                }
            }
        }
        item { AdventureMap(state, onBranch = navigator::branch, modifier = Modifier.padding(horizontal = 16.dp)) }
        item { TodayRow(state, Modifier.padding(horizontal = 16.dp)) }
        engage.anticipation?.takeIf { state.logs.isNotEmpty() }?.let { a ->
            item(key = "anticipation") { AnticipationCard(a, state, Modifier.padding(horizontal = 16.dp).testTag("anticipation_card"), onTrophies = { navigator.topLevel(hu.voxbenedicta.lifequest.navigation.Routes.TROPHIES) }) }
        }
        if (available.isNotEmpty()) {
            item {
                SectionHeader(stringResource(R.string.available_quests), eyebrow = stringResource(R.string.available_eyebrow), modifier = Modifier.padding(horizontal = 20.dp)) {
                    androidx.compose.material3.TextButton(onClick = { navigator.topLevel(hu.voxbenedicta.lifequest.navigation.Routes.QUESTS) }) { Text(stringResource(R.string.see_all)) }
                }
            }
            items(available.take(6), key = { "q${it.id}" }) { q -> QuestCard(q, state, onOpen = { navigator.quest(q.id) }, modifier = Modifier.padding(horizontal = 16.dp)) }
        }
        val activeProjects = state.projects.filter { it.status == ProjectStatus.ACTIVE }
        if (activeProjects.isNotEmpty()) {
            item { SectionHeader(stringResource(R.string.main_quests), eyebrow = stringResource(R.string.main_quests_eyebrow), modifier = Modifier.padding(horizontal = 20.dp)) }
            item {
                LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    items(activeProjects, key = { it.id }) { p ->
                        val prog = state.projectProgress(p)
                        val b = p.branchId?.let { state.branchById[it] }
                        val col = b?.let { c.branchColor(it.hue) } ?: c.gold
                        LayeredCard(Modifier.width(220.dp), accent = col, onClick = { navigator.project(p.id) }) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                ProgressRing(prog.fraction, size = 54.dp, stroke = 5.dp, color = col) { Text("${prog.percent}%", style = MaterialTheme.typography.labelLarge, color = c.textPrimary) }
                                Spacer(Modifier.width(10.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(p.title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                    b?.let { Text(it.name, style = MaterialTheme.typography.labelSmall, color = c.textTertiary, maxLines = 1) }
                                }
                            }
                        }
                    }
                }
            }
        }
        if (state.logs.isNotEmpty()) {
            item(key = "world") { WorldPreviewCard(state, Modifier.padding(horizontal = 16.dp), onUniverse = navigator::universe, onOpen = navigator::world) }
            item(key = "links") {
                @OptIn(ExperimentalLayoutApi::class)
                FlowRow(Modifier.padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    GhostButton(stringResource(R.string.portal_chronicle), onClick = navigator::chronicle, icon = hu.voxbenedicta.lifequest.ui.cosmos.RtIcons.Quill, compact = true, modifier = Modifier.testTag("link_chronicle"))
                    GhostButton(stringResource(R.string.portal_evening), onClick = navigator::evening, icon = hu.voxbenedicta.lifequest.ui.cosmos.RtIcons.Aura, compact = true)
                    GhostButton(stringResource(R.string.collection_title), onClick = navigator::collection, icon = androidx.compose.material.icons.Icons.Rounded.CollectionsBookmark, compact = true)
                    GhostButton(stringResource(R.string.my_journal_title), onClick = navigator::myJournal, icon = Icons.AutoMirrored.Rounded.MenuBook, compact = true)
                    GhostButton(stringResource(R.string.experiences_title), onClick = navigator::experiences, icon = Icons.Rounded.Groups, compact = true)
                }
            }
        }
        if (state.todayLogs.isNotEmpty()) {
            item { SectionHeader(stringResource(R.string.done_today_title), eyebrow = stringResource(R.string.done_today_eyebrow), modifier = Modifier.padding(horizontal = 20.dp)) }
            item {
                LayeredCard(Modifier.fillMaxWidth().padding(horizontal = 16.dp), elevation = 2.dp) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        state.todayLogs.sortedByDescending { it.timestamp }.take(10).forEach { l ->
                            val b = l.branchId?.let { state.branchById[it] }
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Rounded.CheckCircle, null, tint = b?.let { c.branchColor(it.hue) } ?: c.stateStable, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(8.dp))
                                Text(l.title, style = MaterialTheme.typography.bodyMedium, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                                l.tier?.let { Text(stringResource(it.labelRes), style = MaterialTheme.typography.labelSmall, color = c.textTertiary) }
                                Spacer(Modifier.width(8.dp))
                                Text("+${l.xp}", style = MaterialTheme.typography.labelLarge, color = c.gold)
                            }
                        }
                    }
                }
            }
        }
    }

    if (showWhatNow) WhatNowSheet(state, onDismiss = { showWhatNow = false }, navigator = navigator)
    if (showQuickLog) QuickLogSheet(state, onDismiss = { showQuickLog = false })
}

private fun timeMatch(tod: hu.voxbenedicta.lifequest.domain.model.TimeOfDay, state: LifeState): Int {
    if (tod == hu.voxbenedicta.lifequest.domain.model.TimeOfDay.ANY) return 1
    return if (tod == Recommender.timeOfDay(java.time.LocalTime.now().hour)) 0 else 2
}

@Composable
private fun CharacterHeader(state: LifeState, onProfile: () -> Unit, onSettings: () -> Unit) {
    val c = Rt.colors
    val level = state.progress.level
    val rank = Rank.forLevel(level.level)
    Column(Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 16.dp, vertical = 8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Avatar(state.profile, size = 52.dp, onClick = onProfile)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f).clickable(onClick = onProfile)) {
                Text(stringResource(R.string.home_eyebrow).uppercase(), style = EyebrowStyle, color = c.gold, maxLines = 1)
                Text(
                    state.profile.name.ifBlank { stringResource(R.string.default_hero_name) },
                    style = MaterialTheme.typography.headlineMedium, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis,
                )
            }
            IconCircleButton(Icons.Rounded.Settings, stringResource(R.string.settings), onSettings)
        }
        Spacer(Modifier.height(12.dp))
        LayeredCard(Modifier.fillMaxWidth(), accent = c.gold, onClick = onProfile, contentPadding = PaddingValues(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                LevelEmblem(level.level, size = 70.dp, fraction = level.fraction)
                Spacer(Modifier.width(14.dp))
                Column(Modifier.weight(1f)) {
                    Text(stringResource(R.string.rank_label).uppercase(), style = EyebrowStyle, color = c.gold)
                    Text(stringResource(rank.rankRes), style = MaterialTheme.typography.headlineSmall, color = c.textPrimary, maxLines = 2)
                    Text(stringResource(R.string.total_xp, state.progress.totalXp), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                }
            }
            Spacer(Modifier.height(12.dp))
            XpBar(level.fraction, height = 10.dp)
            Spacer(Modifier.height(6.dp))
            @OptIn(ExperimentalLayoutApi::class)
            FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(stringResource(R.string.xp_progress, animatedInt(level.xpIntoLevel.toInt()), level.xpForLevel), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                Text(stringResource(R.string.xp_to_next, level.xpToNext, level.level + 1), style = MaterialTheme.typography.labelMedium, color = c.gold, textAlign = TextAlign.End, modifier = Modifier.weight(1f))
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DayStateRow(selected: DailyState?, onSelect: (DailyState?) -> Unit, modifier: Modifier = Modifier) {
    val c = Rt.colors
    Column(modifier) {
        Text(stringResource(R.string.day_state_question), style = MaterialTheme.typography.labelLarge, color = c.textSecondary)
        Spacer(Modifier.height(6.dp))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            DailyState.entries.filter { it != DailyState.CUSTOM }.forEach { s ->
                RtChip(stringResource(s.labelRes), selected == s, { onSelect(if (selected == s) null else s) }, color = stateColor(s))
            }
        }
    }
}

@Composable
fun stateColor(s: DailyState): Color = when (s) {
    DailyState.LOW -> Rt.colors.textTertiary
    DailyState.NORMAL -> Rt.colors.teal
    DailyState.HIGH -> Rt.colors.gold
    DailyState.CREATIVE -> Rt.colors.violet
    DailyState.REST -> Rt.colors.stateStable
    DailyState.CUSTOM -> Rt.colors.textSecondary
}

@Composable
private fun TodayRow(state: LifeState, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val today = state.todayLogs
    val unlockedToday = state.unlocked.count {
        java.time.Instant.ofEpochMilli(it.unlockedAt).atZone(java.time.ZoneId.systemDefault()).toLocalDate() == state.today
    }
    hu.voxbenedicta.lifequest.ui.components.AdaptiveRow(modifier.fillMaxWidth(), spacing = 8.dp, fitByWords = true) {
        StatTile("+" + animatedInt(today.sumOf { it.xp }), stringResource(R.string.today_xp), Modifier, Icons.Rounded.AutoAwesome, c.gold)
        StatTile(animatedInt(today.size).toString(), stringResource(R.string.today_done), Modifier, Icons.Rounded.CheckCircle, c.stateStable)
        StatTile(today.mapNotNull { it.branchId }.distinct().size.toString(), stringResource(R.string.today_areas), Modifier, Icons.Rounded.Map, c.teal)
        StatTile(unlockedToday.toString(), stringResource(R.string.today_milestones), Modifier, Icons.Rounded.EmojiEvents, c.violet)
    }
}

/**
 * The daily adventure map: every life area is a region around your camp. Each activity
 * today lights a node in its region; regions grow with their level. Unlit nodes are
 * simply undiscovered spots — never failures.
 */
@Composable
fun AdventureMap(state: LifeState, onBranch: (Long) -> Unit, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val branches = state.activeBranches
    val todayByBranch = state.todayLogs.groupBy { it.branchId }.mapValues { it.value.size }
    LayeredCard(modifier.fillMaxWidth(), accent = c.teal, contentPadding = PaddingValues(12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(horizontal = 6.dp)) {
            Text(stringResource(R.string.adventure_map).uppercase(), style = EyebrowStyle, color = c.teal, modifier = Modifier.weight(1f))
            Text(stringResource(R.string.map_hint), style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
        }
        BoxWithConstraints(Modifier.fillMaxWidth().height(330.dp)) {
            val density = LocalDensity.current
            val w = with(density) { maxWidth.toPx() }
            val h = with(density) { maxHeight.toPx() }
            val n = branches.size.coerceAtLeast(1)
            val badgePx = with(density) { 46.dp.toPx() }
            val cx = w / 2
            val cy = h / 2 - with(density) { 8.dp.toPx() }
            val rx = w / 2 - badgePx * 0.9f
            val ry = h / 2 - badgePx * 1.05f
            fun pos(i: Int): Offset {
                val a = (2 * Math.PI * i / n - Math.PI / 2).toFloat()
                return Offset(cx + rx * cos(a), cy + ry * sin(a))
            }
            Canvas(Modifier.fillMaxSize()) {
                // Soft terrain blobs per area, paths from the camp to areas visited today.
                branches.forEachIndexed { i, b ->
                    val p = pos(i)
                    val lvl = state.progress.branchLevel(b.id).level
                    val col = c.branchColor(b.hue)
                    val r = badgePx * (0.9f + min(lvl, 20) * 0.04f)
                    drawCircle(Brush.radialGradient(listOf(col.copy(alpha = 0.22f * c.glow + 0.06f), Color.Transparent), center = p, radius = r * 1.6f), radius = r * 1.6f, center = p)
                    val active = (todayByBranch[b.id] ?: 0) > 0
                    drawLine(
                        if (active) col.copy(alpha = 0.85f) else c.outlineStrong.copy(alpha = 0.5f), Offset(cx, cy), p,
                        strokeWidth = if (active) 3.dp.toPx() else 1.5.dp.toPx(), cap = StrokeCap.Round,
                        pathEffect = if (active) null else PathEffect.dashPathEffect(floatArrayOf(6.dp.toPx(), 6.dp.toPx())),
                    )
                }
                drawCircle(Brush.radialGradient(listOf(c.gold.copy(alpha = 0.3f * c.glow + 0.05f), Color.Transparent), center = Offset(cx, cy), radius = badgePx * 1.6f), radius = badgePx * 1.6f, center = Offset(cx, cy))
            }
            // Camp in the middle
            val campSize = 58.dp
            Box(Modifier.offset { IntOffset((cx - with(density) { campSize.toPx() } / 2).roundToInt(), (cy - with(density) { campSize.toPx() } / 2).roundToInt()) }) {
                LevelEmblem(state.progress.level.level, size = campSize)
            }
            branches.forEachIndexed { i, b ->
                val p = pos(i)
                val count = todayByBranch[b.id] ?: 0
                val col = c.branchColor(b.hue)
                val regionW = 92.dp
                Column(
                    Modifier
                        .offset { IntOffset((p.x - with(density) { regionW.toPx() } / 2).roundToInt(), (p.y - badgePx / 2).roundToInt()) }
                        .widthIn(max = regionW).width(regionW)
                        .clip(RoundedCornerShape(12.dp)).clickable(role = Role.Button) { onBranch(b.id) },
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    HexBadge(IconCatalog.of(b.iconKey), col, size = 46.dp, dim = false)
                    hu.voxbenedicta.lifequest.ui.components.FitText(b.name, MaterialTheme.typography.labelSmall, c.textPrimary, maxLines = 2, minScale = 0.65f, textAlign = TextAlign.Center)
                    Row(horizontalArrangement = Arrangement.spacedBy(3.dp), verticalAlignment = Alignment.CenterVertically) {
                        val shown = min(count, 5)
                        repeat(5) { k ->
                            Box(
                                Modifier.size(7.dp).clip(CircleShape)
                                    .background(if (k < shown) col else c.surfaceHighest)
                                    .border(1.dp, if (k < shown) Color.White.copy(alpha = 0.6f) else c.outline, CircleShape),
                            )
                        }
                        if (count > 5) Text("+${count - 5}", style = MaterialTheme.typography.labelSmall, color = col)
                    }
                }
            }
        }
    }
}
