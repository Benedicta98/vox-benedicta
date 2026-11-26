package hu.voxbenedicta.repertoire.feature.home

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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.LibraryMusic
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Today
import androidx.compose.material.icons.automirrored.rounded.TrendingUp
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.DayContext
import hu.voxbenedicta.repertoire.domain.engage.ProgressMemory
import hu.voxbenedicta.repertoire.feature.engage.MemoryCard
import hu.voxbenedicta.repertoire.Overview
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.milestone.AchievementEvaluator
import hu.voxbenedicta.repertoire.domain.milestone.AchievementProgress
import hu.voxbenedicta.repertoire.domain.milestone.PieceMilestones
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.color
import hu.voxbenedicta.repertoire.ui.components.EmptyState
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.LayeredProgressBar
import hu.voxbenedicta.repertoire.ui.components.LevelEmblem
import hu.voxbenedicta.repertoire.ui.components.PercentText
import hu.voxbenedicta.repertoire.ui.components.PieceCard
import hu.voxbenedicta.repertoire.ui.components.ProgressRing
import hu.voxbenedicta.repertoire.ui.components.ScreenTitle
import hu.voxbenedicta.repertoire.ui.components.SectionHeader
import hu.voxbenedicta.repertoire.ui.components.SparkBars
import hu.voxbenedicta.repertoire.ui.components.StatTile
import hu.voxbenedicta.repertoire.ui.components.XpBar
import hu.voxbenedicta.repertoire.ui.components.animatedInt
import hu.voxbenedicta.repertoire.ui.icon
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.titleRes
import hu.voxbenedicta.repertoire.util.formatDuration
import hu.voxbenedicta.repertoire.util.formatRelativeDay
import hu.voxbenedicta.repertoire.util.formatWeekday
import kotlinx.coroutines.launch

@Composable
fun HomeScreen(navigator: Navigator) {
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    val engage by container.engageState.collectAsStateWithLifecycle()
    val memories by container.memories.collectAsStateWithLifecycle()
    val dayCtx by container.dayContext.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    var showLevelInfo by remember { mutableStateOf(false) }

    val active = remember(overview.pieces) {
        overview.pieces
            .filter { !it.archived && (it.category == PieceCategory.ACTIVE || it.category == PieceCategory.STABILIZING) }
            .sortedByDescending { it.lastPracticedAt ?: it.createdAt }
    }
    val lastPracticed = remember(overview.pieces) {
        overview.pieces.filter { !it.archived && it.lastPracticedAt != null }.maxByOrNull { it.lastPracticedAt!! }
    }

    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        item {
            ScreenTitle(
                title = stringResource(R.string.app_name_short),
                eyebrow = stringResource(R.string.home_eyebrow),
            ) {
                IconCircleButton(Icons.Rounded.Settings, stringResource(R.string.settings), onClick = navigator::settings)
            }
        }
        item { HeroCard(overview, onInfo = { showLevelInfo = true }, modifier = Modifier.padding(horizontal = 16.dp)) }

        if (overview.loaded && overview.pieces.isEmpty()) {
            item {
                EmptyState(
                    icon = Icons.Rounded.LibraryMusic,
                    title = stringResource(R.string.home_empty_title),
                    text = stringResource(R.string.home_empty_text),
                    modifier = Modifier.padding(horizontal = 16.dp),
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        GlowButton(stringResource(R.string.action_add_piece), onClick = { navigator.editPiece(null) }, icon = Icons.Rounded.Add)
                        GhostButton(
                            stringResource(R.string.action_load_demo),
                            onClick = {
                                scope.launch {
                                    container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
                                    container.repertoire.reconcileAchievements()
                                }
                            },
                            icon = Icons.Rounded.AutoAwesome,
                        )
                    }
                }
            }
        } else {
            val today = overview.todayDate.toEpochDay()
            val ctx = if (dayCtx.epochDay == today) dayCtx else DayContext(epochDay = today)
            item {
                DayPrompt(
                    today, ctx,
                    onEnergy = { e -> container.dayContext.value = ctx.copy(energy = e) },
                    onMinutes = { m -> container.dayContext.value = ctx.copy(minutes = m) },
                    modifier = Modifier.padding(horizontal = 20.dp),
                )
            }
            if (engage.recommendations.isNotEmpty()) {
                item {
                    RecommendationRow(engage.recommendations, overview.pieces.associateBy { it.id }, overview.settings.showRecReasons, container, navigator)
                }
            } else if (lastPracticed != null) {
                item {
                    ContinueCard(
                        lastPracticed, overview,
                        onPractice = { navigator.openPiece(lastPracticed.id, practice = true) },
                        onOpen = { navigator.openPiece(lastPracticed.id) },
                        modifier = Modifier.padding(horizontal = 16.dp),
                    )
                }
            }
            item { SurpriseRow(navigator, Modifier.padding(horizontal = 16.dp)) }
            if (overview.settings.memoriesEnabled) {
                ProgressMemory.pickForToday(memories, today)?.let { m ->
                    item(key = "memory") {
                        Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            MemoryCard(m, overview.pieces.associateBy { it.id }, onOpenPiece = { navigator.openPiece(it) })
                            TextButton(onClick = navigator::memories) { Text(stringResource(R.string.memories_all)) }
                        }
                    }
                }
            }
            engage.anticipation?.let { a ->
                item { AnticipationCard(a, Modifier.padding(horizontal = 16.dp), onTrophies = { navigator.topLevel(hu.voxbenedicta.repertoire.navigation.Routes.TROPHIES) }) }
            }
            item { WorldPreviewCard(overview.pieces, Modifier.padding(horizontal = 16.dp), onOpen = navigator::world) }
            item { TodayRow(overview, Modifier.padding(horizontal = 16.dp)) }
            item { RepertoireProgressCard(overview, Modifier.padding(horizontal = 16.dp)) }
            if (active.isNotEmpty()) {
                item {
                    SectionHeader(
                        title = stringResource(R.string.home_active_pieces),
                        eyebrow = pluralStringResource(R.plurals.home_active_eyebrow, active.size, active.size),
                        modifier = Modifier.padding(horizontal = 20.dp),
                    )
                }
                item {
                    LazyRow(
                        contentPadding = PaddingValues(horizontal = 16.dp),
                        horizontalArrangement = Arrangement.spacedBy(14.dp),
                    ) {
                        items(active, key = { it.id }) { piece ->
                            PieceCard(
                                piece = piece,
                                onOpen = { navigator.openPiece(piece.id) },
                                onPractice = { navigator.openPiece(piece.id, practice = true) },
                                modifier = Modifier.width(318.dp),
                            )
                        }
                    }
                }
            }
        }
    }

    if (showLevelInfo) {
        AlertDialog(
            onDismissRequest = { showLevelInfo = false },
            confirmButton = { TextButton(onClick = { showLevelInfo = false }) { Text(stringResource(R.string.ok)) } },
            title = { Text(stringResource(R.string.level_info_title)) },
            text = { Text(stringResource(R.string.level_info_text)) },
        )
    }
}

@Composable
private fun HeroCard(overview: Overview, onInfo: () -> Unit, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val level = overview.level
    val xpShown = animatedInt(level.xpIntoLevel.toInt(), 1100)
    LayeredCard(modifier.fillMaxWidth(), accent = c.gold, contentPadding = PaddingValues(20.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            LevelEmblem(level.level, size = 92.dp, fraction = level.fraction)
            Spacer(Modifier.width(18.dp))
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.level_label).uppercase(), style = EyebrowStyle, color = c.gold)
                Text(
                    stringResource(level.tier.titleRes), style = MaterialTheme.typography.headlineSmall,
                    color = c.textPrimary, maxLines = 2, overflow = TextOverflow.Ellipsis,
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    stringResource(R.string.total_xp, overview.totalXp),
                    style = MaterialTheme.typography.labelMedium, color = c.textSecondary,
                )
            }
            IconCircleButton(Icons.Rounded.Info, stringResource(R.string.level_info_title), onInfo, size = 36.dp, filled = false, tint = c.textTertiary)
        }
        Spacer(Modifier.height(16.dp))
        XpBar(level.fraction, height = 12.dp)
        Spacer(Modifier.height(6.dp))
        @OptIn(ExperimentalLayoutApi::class)
        FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(
                stringResource(R.string.xp_progress, xpShown, level.xpForLevel),
                style = MaterialTheme.typography.labelMedium, color = c.textSecondary,
            )
            Text(
                stringResource(R.string.xp_to_next, level.xpToNext, level.level + 1),
                style = MaterialTheme.typography.labelMedium, color = c.gold,
                textAlign = TextAlign.End, modifier = Modifier.weight(1f),
            )
        }
    }
}

@Composable
private fun TodayRow(overview: Overview, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val today = overview.today
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            StatTile(
                value = animatedInt(overview.totals.learnedBars).toString(),
                label = stringResource(R.string.stat_learned_bars),
                icon = Icons.Rounded.LibraryMusic,
                accent = c.stateLearned,
                modifier = Modifier.weight(1f),
            )
            StatTile(
                value = "+" + animatedInt(today.newLearnedToday),
                label = stringResource(R.string.stat_today),
                icon = Icons.Rounded.Today,
                accent = c.teal,
                sub = if (today.practiceSecondsToday > 0) formatDuration(today.practiceSecondsToday) else null,
                modifier = Modifier.weight(1f),
            )
        }
        LayeredCard(Modifier.fillMaxWidth(), contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp), elevation = 0.dp) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(0.9f)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.AutoMirrored.Rounded.TrendingUp, null, tint = c.violet, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("+${today.newLearnedLast7}", style = MaterialTheme.typography.titleLarge, color = c.textPrimary)
                    }
                    Text(stringResource(R.string.stat_week), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                    Text(stringResource(R.string.stat_week_sub), style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
                }
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1.3f)) {
                    SparkBars(today.last7Days.map { it.newLearned }, Modifier.fillMaxWidth().height(34.dp), color = c.violet)
                    Spacer(Modifier.height(4.dp))
                    Row(Modifier.fillMaxWidth()) {
                        today.last7Days.forEach {
                            Text(
                                formatWeekday(it.startDay), style = MaterialTheme.typography.labelSmall, color = c.textTertiary,
                                textAlign = TextAlign.Center, maxLines = 1, modifier = Modifier.weight(1f),
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun RepertoireProgressCard(overview: Overview, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val t = overview.totals
    LayeredCard(modifier.fillMaxWidth(), accent = c.teal) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.repertoire_progress).uppercase(), style = EyebrowStyle, color = c.teal)
                PercentText((t.learnedFraction * 100).toInt(), MaterialTheme.typography.displayMedium, c.textPrimary)
                Text(
                    stringResource(R.string.repertoire_progress_sub, t.learnedBars, t.totalBars, t.pieceCount),
                    style = MaterialTheme.typography.bodySmall, color = c.textSecondary,
                )
            }
            ProgressRing(t.stableFraction, size = 78.dp, stroke = 7.dp, color = c.stateStable) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("${(t.stableFraction * 100).toInt()}%", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                    Text(stringResource(R.string.short_stable), style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
                }
            }
        }
        Spacer(Modifier.height(14.dp))
        LayeredProgressBar(t.learnedFraction, t.stableFraction, t.performanceFraction, height = 14.dp, started = if (t.totalBars == 0) 0f else t.startedBars.toFloat() / t.totalBars)
        Spacer(Modifier.height(12.dp))
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            LegendValue(stringResource(R.string.state_learned), (t.learnedFraction * 100).toInt(), c.stateLearned)
            LegendValue(stringResource(R.string.state_stable), (t.stableFraction * 100).toInt(), c.stateStable)
            LegendValue(stringResource(R.string.state_performance), (t.performanceFraction * 100).toInt(), c.statePerformance)
            if (Rt.prefs.bridging) LegendValue(stringResource(R.string.bridges), (t.transitionFraction * 100).toInt(), c.bridgeStable)
        }
    }
}

@Composable
private fun LegendValue(label: String, percent: Int, color: androidx.compose.ui.graphics.Color) {
    val c = Rt.colors
    Column {
        Text("$percent%", style = MaterialTheme.typography.titleMedium, color = color)
        Text(label, style = MaterialTheme.typography.labelSmall, color = c.textTertiary, maxLines = 1)
    }
}

@Composable
private fun ContinueCard(piece: Piece, overview: Overview, onPractice: () -> Unit, onOpen: () -> Unit, modifier: Modifier = Modifier) {
    val c = Rt.colors
    LayeredCard(modifier.fillMaxWidth(), accent = c.violet, onClick = onOpen) {
        Text(stringResource(R.string.continue_quest).uppercase(), style = EyebrowStyle, color = c.violet)
        Spacer(Modifier.height(8.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            ProgressRing(piece.stats.learnedFraction, size = 56.dp, stroke = 5.dp, color = c.violet) {
                Text("${piece.stats.learnedPercent}%", style = MaterialTheme.typography.labelLarge, color = c.textPrimary)
            }
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(piece.composer, style = MaterialTheme.typography.labelMedium, color = c.textSecondary, maxLines = 1)
                Text(piece.fullTitle, style = MaterialTheme.typography.titleMedium, color = c.textPrimary, maxLines = 2, overflow = TextOverflow.Ellipsis)
                piece.lastPracticedAt?.let {
                    Text(
                        stringResource(R.string.last_practiced, formatRelativeDay(it, overview.todayDate)),
                        style = MaterialTheme.typography.bodySmall, color = c.textTertiary,
                    )
                }
            }
        }
        Spacer(Modifier.height(14.dp))
        GlowButton(
            stringResource(R.string.action_start_practice), onClick = onPractice, icon = Icons.Rounded.PlayArrow,
            color = c.violet, modifier = Modifier.fillMaxWidth(),
        )
    }
}

@Composable
private fun NextMilestones(overview: Overview, active: List<Piece>, onOpenPiece: (Long) -> Unit, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val upcoming = remember(overview) {
        AchievementEvaluator.upcoming(overview.totals, overview.level.level, overview.unlockedKeys, overview.settings.bridgingEnabled, limit = 3)
    }
    val pieceGoals = remember(active) {
        active.mapNotNull { p -> PieceMilestones.next(p.stats)?.let { p to it } }
            .sortedBy { it.second.barsNeeded }
            .take(3)
    }
    if (upcoming.isEmpty() && pieceGoals.isEmpty()) return
    Column(modifier, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        SectionHeader(title = stringResource(R.string.next_milestones), eyebrow = stringResource(R.string.next_milestones_eyebrow), modifier = Modifier.padding(horizontal = 4.dp))
        LayeredCard(Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                pieceGoals.forEach { (piece, next) ->
                    MilestoneRow(
                        icon = Icons.Rounded.Flag,
                        color = c.teal,
                        title = "${next.threshold}% · ${piece.title}",
                        subtitle = pluralStringResource(R.plurals.bars_to_go, next.barsNeeded, next.barsNeeded),
                        fraction = piece.stats.learnedFraction / (next.threshold / 100f),
                        onClick = { onOpenPiece(piece.id) },
                    )
                }
                upcoming.forEach { a -> AchievementRow(a) }
            }
        }
    }
}

@Composable
private fun AchievementRow(a: AchievementProgress) {
    val c = Rt.colors
    MilestoneRow(
        icon = a.achievement.icon,
        color = a.achievement.color(c),
        title = stringResource(a.achievement.titleRes),
        subtitle = stringResource(R.string.progress_of, a.current.coerceAtMost(a.achievement.target), a.achievement.target),
        fraction = a.fraction,
    )
}

@Composable
private fun MilestoneRow(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    color: androidx.compose.ui.graphics.Color,
    title: String,
    subtitle: String,
    fraction: Float,
    onClick: (() -> Unit)? = null,
) {
    val c = Rt.colors
    Row(
        Modifier.then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(40.dp), contentAlignment = Alignment.Center) {
            ProgressRing(fraction, size = 40.dp, stroke = 3.dp, color = color) {
                Icon(icon, null, tint = color, modifier = Modifier.size(18.dp))
            }
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 1)
        }
    }
}
