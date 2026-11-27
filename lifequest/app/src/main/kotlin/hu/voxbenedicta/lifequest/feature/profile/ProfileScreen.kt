package hu.voxbenedicta.lifequest.feature.profile

import androidx.compose.ui.text.style.TextAlign
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.MenuBook
import androidx.compose.material.icons.rounded.AddAPhoto
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.material.icons.rounded.Share
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.model.HabitStage
import hu.voxbenedicta.lifequest.domain.xp.LevelCurve
import hu.voxbenedicta.lifequest.domain.xp.Rank
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.ui.components.Avatar
import hu.voxbenedicta.lifequest.ui.components.DetailTopBar
import hu.voxbenedicta.lifequest.ui.components.GhostButton
import hu.voxbenedicta.lifequest.ui.components.HexBadge
import hu.voxbenedicta.lifequest.ui.components.LayeredCard
import hu.voxbenedicta.lifequest.ui.components.LevelEmblem
import hu.voxbenedicta.lifequest.ui.components.StatTile
import hu.voxbenedicta.lifequest.ui.components.XpBar
import hu.voxbenedicta.lifequest.ui.rankRes
import hu.voxbenedicta.lifequest.ui.theme.BRANCH_HUES
import hu.voxbenedicta.lifequest.ui.theme.EyebrowStyle
import hu.voxbenedicta.lifequest.ui.theme.IconCatalog
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.ui.theme.hsv
import kotlinx.coroutines.launch

/** The character sheet. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ProfileScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var name by remember { mutableStateOf(state.profile.name) }
    LaunchedEffect(state.profile.name) { if (name.isBlank()) name = state.profile.name }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) scope.launch {
            val path = container.images.importFromUri(context, uri) ?: return@launch
            state.profile.avatarPath?.let { container.images.delete(it) }
            container.repo.saveProfile(state.profile.copy(avatarPath = path))
        }
    }
    val level = state.progress.level
    val rank = Rank.forLevel(level.level)
    val formed = state.quests.count { it.isHabit && it.stage >= HabitStage.STRENGTHENED }

    Column(Modifier.fillMaxSize()) {
        DetailTopBar(stringResource(R.string.profile), onBack = { navigator.back() }, subtitle = stringResource(R.string.character_sheet)) {
            hu.voxbenedicta.lifequest.ui.components.IconCircleButton(
                androidx.compose.material.icons.Icons.Rounded.Share, stringResource(R.string.share_card),
                { runCatching { hu.voxbenedicta.lifequest.util.ShareCard.share(context, state) } },
            )
        }
        LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item {
                LayeredCard(Modifier.fillMaxWidth(), accent = c.gold) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box {
                            Avatar(state.profile, size = 88.dp, onClick = { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) })
                            Box(Modifier.align(Alignment.BottomEnd).size(28.dp).clip(CircleShape).background(c.gold), contentAlignment = Alignment.Center) {
                                androidx.compose.material3.Icon(Icons.Rounded.AddAPhoto, stringResource(R.string.change_avatar), tint = c.onAccent, modifier = Modifier.size(16.dp))
                            }
                        }
                        Spacer(Modifier.width(14.dp))
                        Column(Modifier.weight(1f)) {
                            OutlinedTextField(name, { name = it.take(30) }, label = { Text(stringResource(R.string.field_nickname)) }, singleLine = true)
                            TextButton(onClick = { scope.launch { container.repo.saveProfile(state.profile.copy(name = name)) } }) { Text(stringResource(R.string.action_save)) }
                        }
                    }
                    if (state.profile.avatarPath != null) TextButton(onClick = { scope.launch { state.profile.avatarPath?.let { container.images.delete(it) }; container.repo.saveProfile(state.profile.copy(avatarPath = null)) } }) { Text(stringResource(R.string.remove_photo)) }
                    Text(stringResource(R.string.avatar_color), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        BRANCH_HUES.forEach { h ->
                            Box(Modifier.size(30.dp).clip(CircleShape).background(hsv(h, 0.55f, 0.75f))
                                .border(if (state.profile.avatarHue == h) 3.dp else 0.dp, if (state.profile.avatarHue == h) c.textPrimary else Color.Transparent, CircleShape)
                                .clickable(role = Role.RadioButton) { scope.launch { container.repo.saveProfile(state.profile.copy(avatarHue = h)) } })
                        }
                    }
                }
            }
            item {
                LayeredCard(Modifier.fillMaxWidth(), accent = c.gold) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        LevelEmblem(level.level, size = 84.dp, fraction = level.fraction)
                        Spacer(Modifier.width(14.dp))
                        Column(Modifier.weight(1f)) {
                            Text(stringResource(R.string.rank_label).uppercase(), style = EyebrowStyle, color = c.gold)
                            Text(stringResource(rank.rankRes), style = MaterialTheme.typography.headlineSmall, color = c.textPrimary)
                            Text(stringResource(R.string.total_xp, level.totalXp), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                            Text(stringResource(R.string.xp_to_next, level.xpToNext, level.level + 1), style = MaterialTheme.typography.labelMedium, color = c.gold)
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    XpBar(level.fraction)
                    Spacer(Modifier.height(10.dp))
                    Text(stringResource(R.string.level_disclaimer), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
                }
            }
            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        StatTile("${state.unlocked.size}", stringResource(R.string.achievements_count), Modifier.weight(1f).fillMaxHeight(), accent = c.gold)
                        StatTile("${state.progress.completedQuests}", stringResource(R.string.quests_done), Modifier.weight(1f).fillMaxHeight(), accent = c.stateStable)
                    }
                    Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        StatTile("$formed", stringResource(R.string.habits_formed), Modifier.weight(1f).fillMaxHeight(), accent = c.teal)
                        StatTile("${state.progress.completedProjects}", stringResource(R.string.projects_done), Modifier.weight(1f).fillMaxHeight(), accent = c.violet)
                    }
                }
            }
            item { Text(stringResource(R.string.branch_states).uppercase(), style = EyebrowStyle, color = c.teal) }
            items(state.activeBranches, key = { it.id }) { b ->
                val lvl = state.progress.branchLevel(b.id)
                Row(Modifier.fillMaxWidth().clip(androidx.compose.foundation.shape.RoundedCornerShape(16.dp)).background(c.surfaceRaised).clickable { navigator.branch(b.id) }.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    HexBadge(IconCatalog.of(b.iconKey), c.branchColor(b.hue), size = 40.dp)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(b.name, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Spacer(Modifier.height(4.dp))
                        XpBar(lvl.fraction, height = 6.dp)
                    }
                    Spacer(Modifier.width(12.dp))
                    Text(stringResource(R.string.level_short, lvl.level), style = MaterialTheme.typography.labelLarge, color = c.branchColor(b.hue))
                }
            }
            item { Text(stringResource(R.string.rank_ladder).uppercase(), style = EyebrowStyle, color = c.gold) }
            items(Rank.entries) { r ->
                val reached = level.level >= r.minLevel
                Row(Modifier.fillMaxWidth().padding(vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
                    LevelEmblem(r.minLevel, size = 36.dp)
                    Spacer(Modifier.width(12.dp))
                    Text(stringResource(r.rankRes), style = MaterialTheme.typography.bodyLarge, color = if (reached) c.textPrimary else c.textTertiary, modifier = Modifier.weight(1f))
                    Text("${LevelCurve.GLOBAL.xpRequiredFor(r.minLevel)} XP", style = MaterialTheme.typography.labelSmall, color = if (reached) c.gold else c.textTertiary)
                }
            }
            item { GhostButton(stringResource(R.string.journal), onClick = navigator::journal, icon = Icons.AutoMirrored.Rounded.MenuBook, modifier = Modifier.fillMaxWidth()) }
        }
    }
}
