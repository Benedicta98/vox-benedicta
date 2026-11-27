package hu.voxbenedicta.lifequest.feature.trophies

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.lifequest.LifeState
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.achievement.AchievementEvaluator
import hu.voxbenedicta.lifequest.domain.achievement.AchievementStatus
import hu.voxbenedicta.lifequest.domain.model.CustomAchievement
import hu.voxbenedicta.lifequest.domain.model.CustomMetric
import hu.voxbenedicta.lifequest.domain.model.ProjectStatus
import hu.voxbenedicta.lifequest.domain.model.Rarity
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.ui.achievementView
import hu.voxbenedicta.lifequest.ui.AchievementMedallion
import hu.voxbenedicta.lifequest.ui.color
import hu.voxbenedicta.lifequest.domain.achievement.AchievementCategory
import androidx.compose.material.icons.rounded.CollectionsBookmark
import hu.voxbenedicta.lifequest.ui.components.EmptyState
import hu.voxbenedicta.lifequest.ui.components.GhostButton
import hu.voxbenedicta.lifequest.ui.components.HexBadge
import hu.voxbenedicta.lifequest.ui.components.ProgressRing
import hu.voxbenedicta.lifequest.ui.components.RtChip
import hu.voxbenedicta.lifequest.ui.components.ScreenTitle
import hu.voxbenedicta.lifequest.ui.components.Segmented
import hu.voxbenedicta.lifequest.ui.labelRes
import hu.voxbenedicta.lifequest.ui.theme.Cinzel
import hu.voxbenedicta.lifequest.ui.theme.EyebrowStyle
import hu.voxbenedicta.lifequest.ui.theme.IconCatalog
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.ui.theme.hsv
import hu.voxbenedicta.lifequest.ui.theme.labelRes
import hu.voxbenedicta.lifequest.ui.theme.pips
import hu.voxbenedicta.lifequest.ui.theme.rarityColor
import hu.voxbenedicta.lifequest.util.formatDateMillis
import kotlinx.coroutines.launch

@Composable
fun TrophiesScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    var tab by rememberSaveable { mutableStateOf(0) }
    var editing by remember { mutableStateOf<CustomAchievement?>(null) }
    var opened by remember { mutableStateOf<AchievementStatus?>(null) }
    var category by rememberSaveable { mutableStateOf<String?>(null) }
    val all = remember(state) { AchievementEvaluator.statuses(state.progress, state.custom, state.unlockedKeys).sortedWith(compareBy({ !it.unlocked }, { it.builtIn?.hidden == true }, { -it.fraction })) }
    val statuses = all.filter { s ->
        when (category) {
            null -> true
            CUSTOM -> s.custom != null
            else -> s.builtIn?.category?.name == category
        }
    }
    val unlockedAt = state.unlocked.associate { it.key to it.unlockedAt }
    val completed = state.projects.filter { it.status == ProjectStatus.COMPLETED }

    LazyVerticalGrid(
        GridCells.Adaptive(if (tab == 0) 104.dp else 160.dp), Modifier.fillMaxSize().testTag("trophy_grid"),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item(span = { GridItemSpan(maxLineSpan) }) {
            ScreenTitle(stringResource(R.string.nav_trophies), eyebrow = stringResource(R.string.trophies_eyebrow, all.count { it.unlocked }, all.size), contentPadding = PaddingValues(start = 4.dp, top = 12.dp, bottom = 4.dp)) {
                GhostButton(stringResource(R.string.collection_title), onClick = navigator::collection, icon = Icons.Rounded.CollectionsBookmark, compact = true)
            }
        }
        item(span = { GridItemSpan(maxLineSpan) }) {
            Segmented(listOf(0, 1), tab, label = { stringResource(if (it == 0) R.string.tab_achievements else R.string.tab_gallery) }, onSelect = { tab = it })
        }
        if (tab == 0) {
            item(span = { GridItemSpan(maxLineSpan) }) {
                Text(stringResource(R.string.achievements_note), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
            }
            item(span = { GridItemSpan(maxLineSpan) }) {
                @OptIn(ExperimentalLayoutApi::class)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    RtChip(stringResource(R.string.achcat_all), category == null, { category = null })
                    AchievementCategory.entries.forEach { cat ->
                        RtChip(stringResource(cat.labelRes), category == cat.name, { category = if (category == cat.name) null else cat.name }, color = cat.color(c))
                    }
                    if (state.custom.isNotEmpty()) RtChip(stringResource(R.string.achcat_custom), category == CUSTOM, { category = if (category == CUSTOM) null else CUSTOM }, color = c.violet)
                }
            }
            items(statuses, key = { it.key }) { s -> Badge(s, unlockedAt[s.key], state, onClick = { opened = s }) }
            item(span = { GridItemSpan(maxLineSpan) }) {
                GhostButton(stringResource(R.string.new_custom_achievement), onClick = { editing = CustomAchievement(title = "", metric = CustomMetric.TOTAL_QUESTS, target = 10) }, icon = Icons.Rounded.Add, modifier = Modifier.fillMaxWidth())
            }
        } else {
            if (completed.isEmpty()) item(span = { GridItemSpan(maxLineSpan) }) { EmptyState(Icons.Rounded.EmojiEvents, stringResource(R.string.gallery_empty_title), stringResource(R.string.gallery_empty_text)) }
            items(completed, key = { "p${it.id}" }) { p -> ProjectTrophy(p, state, onClick = { navigator.project(p.id) }) }
        }
    }

    opened?.let { s ->
        val v = achievementView(s.key, state.custom)
        if (v != null) AlertDialog(
            onDismissRequest = { opened = null },
            icon = { Medallion(s, v, 72.dp) },
            title = { Text(if (s.concealed) stringResource(R.string.ach_hidden_title) else v.title, textAlign = TextAlign.Center) },
            text = {
                Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                    Text("${"◆".repeat(v.rarity.pips)}  ${stringResource(v.rarity.labelRes)}", color = c.rarityColor(v.rarity))
                    s.builtIn?.let { Text(stringResource(it.category.labelRes), color = it.category.color(c), style = MaterialTheme.typography.labelLarge) }
                    Text(if (s.concealed) stringResource(R.string.ach_hidden_text) else v.description, textAlign = TextAlign.Center)
                    if (!s.concealed) Text(if (s.unlocked) stringResource(R.string.unlocked_on, formatDateMillis(unlockedAt[s.key] ?: 0)) else stringResource(R.string.progress_of, s.current.coerceAtMost(s.target), s.target), color = c.textSecondary)
                }
            },
            confirmButton = {
                Row2 {
                    s.custom?.let { cu ->
                        if (cu.metric == CustomMetric.MANUAL && !s.unlocked) TextButton(onClick = { opened = null; scope.launch { container.repo.saveCustomAchievement(cu.copy(manualDoneAt = System.currentTimeMillis())) } }) { Text(stringResource(R.string.mark_achieved)) }
                        TextButton(onClick = { opened = null; editing = cu }) { Text(stringResource(R.string.action_edit)) }
                    }
                    TextButton(onClick = { opened = null }) { Text(stringResource(R.string.ok)) }
                }
            },
        )
    }
    editing?.let { e -> CustomAchievementDialog(e, state, onDismiss = { editing = null }, onSave = { a -> editing = null; scope.launch { container.repo.saveCustomAchievement(a) } }, onDelete = { editing = null; scope.launch { container.repo.deleteCustomAchievement(e.id) } }) }
}

@Composable
private fun Row2(content: @Composable () -> Unit) = androidx.compose.foundation.layout.Row { content() }

private const val CUSTOM = "CUSTOM"

/** Hidden achievements stay a pleasant mystery until they are reached. */
private val AchievementStatus.concealed: Boolean get() = !unlocked && builtIn?.hidden == true

@Composable
private fun Medallion(s: AchievementStatus, v: hu.voxbenedicta.lifequest.ui.AchievementView, size: androidx.compose.ui.unit.Dp) {
    val a = s.builtIn
    if (a != null) AchievementMedallion(a, unlocked = s.unlocked, size = size, concealed = s.concealed)
    else AchievementMedallion(AchievementCategory.JOURNEY, v.icon, v.rarity, unlocked = s.unlocked, size = size)
}

@Composable
private fun Badge(s: AchievementStatus, unlockedAt: Long?, state: LifeState, onClick: () -> Unit) {
    val c = Rt.colors
    val v = achievementView(s.key, state.custom) ?: return
    val col = c.rarityColor(v.rarity)
    Column(
        Modifier.clip(RoundedCornerShape(18.dp)).background(if (s.unlocked) col.copy(alpha = 0.10f) else c.surfaceRaised.copy(alpha = 0.6f))
            .border(1.dp, if (s.unlocked) col.copy(alpha = 0.6f) else c.outline, RoundedCornerShape(18.dp)).clickable(onClick = onClick).padding(10.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Medallion(s, v, 58.dp)
        if (!s.unlocked && !s.concealed) {
            Spacer(Modifier.height(4.dp))
            Box(Modifier.fillMaxWidth(0.8f).height(4.dp).clip(RoundedCornerShape(2.dp)).background(c.stateNotStarted)) {
                Box(Modifier.fillMaxWidth(s.fraction).height(4.dp).clip(RoundedCornerShape(2.dp)).background(col.copy(alpha = 0.8f)))
            }
        }
        Spacer(Modifier.height(6.dp))
        hu.voxbenedicta.lifequest.ui.components.FitText(if (s.concealed) stringResource(R.string.ach_hidden_title) else v.title, MaterialTheme.typography.labelMedium, if (s.unlocked) c.textPrimary else c.textSecondary, maxLines = 2, textAlign = TextAlign.Center)
        Text("◆".repeat(v.rarity.pips), style = MaterialTheme.typography.labelSmall, color = col)
        Text(
            when {
                s.unlocked && unlockedAt != null -> formatDateMillis(unlockedAt)
                s.concealed -> "?"
                else -> "${s.current.coerceAtMost(s.target)}/${s.target}"
            },
            style = MaterialTheme.typography.labelSmall, color = c.textTertiary,
        )
    }
}

@Composable
private fun ProjectTrophy(p: hu.voxbenedicta.lifequest.domain.model.Project, state: LifeState, onClick: () -> Unit) {
    val c = Rt.colors
    val b = p.branchId?.let { state.branchById[it] }
    val hue = b?.hue ?: 42f
    val frame = listOf(Color(0xFFFFE6A3), c.gold, c.goldDeep)
    Box(
        Modifier.aspectRatio(0.72f).shadow(14.dp, RoundedCornerShape(20.dp), ambientColor = c.gold, spotColor = c.gold.copy(alpha = 0.6f))
            .clip(RoundedCornerShape(20.dp)).background(Brush.linearGradient(frame)).padding(3.dp).clip(RoundedCornerShape(17.dp))
            .background(Brush.verticalGradient(listOf(hsv(hue, 0.55f, 0.32f), hsv(hue + 20, 0.6f, 0.16f), Color(0xFF070A12)))).clickable(onClick = onClick),
    ) {
        Column(Modifier.fillMaxSize().padding(12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(stringResource(R.string.main_quest).uppercase(), style = EyebrowStyle, color = frame[0])
            Spacer(Modifier.weight(0.4f))
            HexBadge(IconCatalog.of(p.iconKey), b?.let { c.branchColor(it.hue) } ?: c.gold, size = 72.dp)
            Spacer(Modifier.weight(0.4f))
            Text(p.title, style = MaterialTheme.typography.titleSmall.copy(fontFamily = Cinzel), color = Color.White, textAlign = TextAlign.Center, maxLines = 3, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.weight(0.2f))
            p.completedAt?.let { Text(formatDateMillis(it), style = MaterialTheme.typography.labelSmall, color = Color.White.copy(alpha = 0.75f)) }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CustomAchievementDialog(a: CustomAchievement, state: LifeState, onDismiss: () -> Unit, onSave: (CustomAchievement) -> Unit, onDelete: () -> Unit) {
    val c = Rt.colors
    var e by remember { mutableStateOf(a) }
    var target by remember { mutableStateOf(a.target.toString()) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(if (a.id == 0L) R.string.new_custom_achievement else R.string.edit_custom_achievement)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(e.title, { e = e.copy(title = it.take(40)) }, label = { Text(stringResource(R.string.field_name)) }, singleLine = true)
                OutlinedTextField(e.description, { e = e.copy(description = it.take(120)) }, label = { Text(stringResource(R.string.field_description)) })
                Text(stringResource(R.string.field_rarity), style = MaterialTheme.typography.labelMedium)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Rarity.entries.forEach { r -> RtChip(stringResource(r.labelRes), e.rarity == r, { e = e.copy(rarity = r) }, color = c.rarityColor(r)) }
                }
                Text(stringResource(R.string.field_condition), style = MaterialTheme.typography.labelMedium)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    CustomMetric.entries.forEach { m -> RtChip(stringResource(m.labelRes), e.metric == m, { e = e.copy(metric = m, refId = null) }) }
                }
                when (e.metric) {
                    CustomMetric.QUEST_COMPLETIONS -> FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        state.quests.filter { !it.archived }.forEach { q -> RtChip(q.title, e.refId == q.id, { e = e.copy(refId = q.id) }) }
                    }
                    CustomMetric.BRANCH_LEVEL, CustomMetric.BRANCH_XP -> FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        state.activeBranches.forEach { b -> RtChip(b.name, e.refId == b.id, { e = e.copy(refId = b.id) }, color = c.branchColor(b.hue)) }
                    }
                    else -> {}
                }
                if (e.metric != CustomMetric.MANUAL) {
                    OutlinedTextField(target, { target = it.filter(Char::isDigit).take(7) }, label = { Text(stringResource(R.string.field_target)) }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
                }
                Text(stringResource(R.string.field_icon), style = MaterialTheme.typography.labelMedium)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    IconCatalog.icons.forEach { (k, ic) -> hu.voxbenedicta.lifequest.ui.components.IconCircleButton(ic, k, { e = e.copy(iconKey = k) }, size = 36.dp, tint = if (e.iconKey == k) c.gold else c.textTertiary, filled = e.iconKey == k) }
                }
            }
        },
        confirmButton = {
            val needsRef = e.metric in setOf(CustomMetric.QUEST_COMPLETIONS, CustomMetric.BRANCH_LEVEL, CustomMetric.BRANCH_XP)
            TextButton(enabled = e.title.isNotBlank() && (!needsRef || e.refId != null), onClick = { onSave(e.copy(title = e.title.trim(), target = target.toIntOrNull()?.coerceAtLeast(1) ?: 1)) }) { Text(stringResource(R.string.action_save)) }
        },
        dismissButton = {
            Row2 {
                if (a.id != 0L) TextButton(onClick = onDelete) { Text(stringResource(R.string.action_delete), color = c.danger) }
                TextButton(onClick = onDismiss) { Text(stringResource(R.string.cancel)) }
            }
        },
    )
}
