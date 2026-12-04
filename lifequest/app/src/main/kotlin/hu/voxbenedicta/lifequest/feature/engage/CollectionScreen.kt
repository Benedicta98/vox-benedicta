package hu.voxbenedicta.lifequest.feature.engage

import hu.voxbenedicta.lifequest.ui.cards.gyroTilt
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.CollectionsBookmark
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.engage.LifeCollections
import hu.voxbenedicta.lifequest.domain.engage.QuestCard
import hu.voxbenedicta.lifequest.domain.engage.UnlockKind
import hu.voxbenedicta.lifequest.domain.engage.Unlockable
import hu.voxbenedicta.lifequest.domain.model.ProjectStatus
import hu.voxbenedicta.lifequest.domain.xp.Rank
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.ui.components.Avatar
import hu.voxbenedicta.lifequest.ui.components.DetailTopBar
import hu.voxbenedicta.lifequest.ui.components.EmptyState
import hu.voxbenedicta.lifequest.ui.components.FitText
import hu.voxbenedicta.lifequest.ui.components.GhostButton
import hu.voxbenedicta.lifequest.ui.components.HexBadge
import hu.voxbenedicta.lifequest.ui.components.LayeredCard
import hu.voxbenedicta.lifequest.ui.components.LevelEmblem
import hu.voxbenedicta.lifequest.ui.rankRes
import hu.voxbenedicta.lifequest.ui.theme.EyebrowStyle
import hu.voxbenedicta.lifequest.ui.theme.IconCatalog
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.ui.theme.labelRes
import hu.voxbenedicta.lifequest.ui.theme.pips
import hu.voxbenedicta.lifequest.ui.theme.rarityColor
import hu.voxbenedicta.lifequest.ui.titleRes
import hu.voxbenedicta.lifequest.util.formatDateMillis

/**
 * The collection: quest cards whose rarity grows only with real completions, area
 * collections, completed main quests, and frames / world themes opened by progress.
 * Nothing is random, nothing can be bought, nothing expires.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CollectionScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    val cards = remember(state.quests, state.progress) { LifeCollections.questCards(state.quests.filter { !it.archived }, state.progress) }
    val areas = remember(state.branches, state.quests, state.progress) { LifeCollections.branches(state.activeBranches, state.quests, state.progress) }
    val done = state.projects.filter { it.status == ProjectStatus.COMPLETED }.sortedByDescending { it.completedAt ?: 0L }
    val level = state.progress.level.level
    val frame = Unlockable.effective(UnlockKind.FRAME, state.settings.frameKey, level, state.unlockedKeys)
    val pad = Modifier.padding(horizontal = 16.dp)
    // 4.0: cards lean with the phone when the setting is on (and the profile allows motion).
    val tilt = hu.voxbenedicta.lifequest.ui.cards.rememberGyroTilt(Rt.fx.gyro)
    LazyColumn(Modifier.fillMaxSize().testTag("collection"), contentPadding = PaddingValues(bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            val context = androidx.compose.ui.platform.LocalContext.current
            DetailTopBar(stringResource(R.string.collection_title), onBack = { navigator.back() }, subtitle = stringResource(R.string.collection_summary, cards.size, areas.size)) {
                hu.voxbenedicta.lifequest.ui.components.IconCircleButton(
                    androidx.compose.material.icons.Icons.Rounded.Share, stringResource(R.string.share_card),
                    { runCatching { hu.voxbenedicta.lifequest.util.ShareCard.share(context, state) } },
                )
            }
        }
        item { Text(stringResource(R.string.collection_text), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, modifier = Modifier.padding(horizontal = 20.dp)) }
        item {
            val shape = RoundedCornerShape(24.dp)
            LayeredCard(pad.fillMaxWidth().frameBorder(frame, c, shape, 2.dp), shape = shape, accent = frame.previewColors(c).first()) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Avatar(state.profile, size = 56.dp)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        FitText(state.profile.name.ifBlank { stringResource(R.string.default_hero_name) }, MaterialTheme.typography.titleLarge, c.textPrimary, maxLines = 1)
                        Text(stringResource(Rank.forLevel(level).rankRes), style = MaterialTheme.typography.labelLarge, color = c.gold)
                        Text(stringResource(R.string.collection_frame, stringResource(frame.labelRes)), style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
                    }
                    LevelEmblem(level, size = 52.dp)
                }
            }
        }
        item { SectionLabel(stringResource(R.string.collection_cards), c.gold) }
        if (cards.isEmpty()) {
            item { EmptyState(Icons.Rounded.CollectionsBookmark, stringResource(R.string.collection_empty_title), stringResource(R.string.collection_empty_text), pad) }
        }
        items(cards.chunked(2), key = { row -> "c" + row.joinToString { it.quest.id.toString() } }) { row ->
            Row(pad.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                row.forEach { card -> QuestCardTile(card, frame, Modifier.weight(1f), tilt) { navigator.quest(card.quest.id) } }
                if (row.size == 1) Spacer(Modifier.weight(1f))
            }
        }
        if (areas.isNotEmpty()) {
            item { SectionLabel(stringResource(R.string.collection_areas), c.teal) }
            items(areas, key = { "a${it.branch.id}" }) { a ->
                val col = c.branchColor(a.branch.hue)
                LayeredCard(pad.fillMaxWidth(), accent = col, contentPadding = PaddingValues(14.dp), elevation = 3.dp, onClick = { navigator.branch(a.branch.id) }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        HexBadge(IconCatalog.of(a.branch.iconKey), col, size = 42.dp)
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            FitText(a.branch.name, MaterialTheme.typography.titleSmall, c.textPrimary, maxLines = 2)
                            Text(stringResource(R.string.collection_area_line, a.level, a.quests, a.completions), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                        }
                        RarityBadge(a.rarity)
                    }
                }
            }
        }
        if (done.isNotEmpty()) {
            item { SectionLabel(stringResource(R.string.collection_monuments), c.gold) }
            items(done, key = { "p${it.id}" }) { p ->
                LayeredCard(pad.fillMaxWidth(), accent = c.gold, contentPadding = PaddingValues(14.dp), elevation = 3.dp, onClick = { navigator.project(p.id) }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        HexBadge(Icons.Rounded.EmojiEvents, c.gold, size = 42.dp)
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            FitText(p.title, MaterialTheme.typography.titleSmall, c.textPrimary, maxLines = 2)
                            p.completedAt?.let { Text(formatDateMillis(it), style = MaterialTheme.typography.labelMedium, color = c.textSecondary) }
                        }
                    }
                }
            }
        }
        for (kind in UnlockKind.entries) {
            item(key = "u$kind") {
                Column(pad, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    SectionLabel(stringResource(if (kind == UnlockKind.FRAME) R.string.collection_frames else R.string.collection_themes), c.violet, Modifier)
                    val selectedKey = if (kind == UnlockKind.FRAME) state.settings.frameKey else state.settings.themeKey
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Unlockable.entries.filter { it.kind == kind }.forEach { u ->
                            val unlocked = u.isUnlocked(level, state.unlockedKeys)
                            val selected = Unlockable.effective(kind, selectedKey, level, state.unlockedKeys) == u
                            UnlockTile(u, unlocked, selected) {
                                container.settings.update { s -> if (kind == UnlockKind.FRAME) s.copy(frameKey = u.key) else s.copy(themeKey = u.key) }
                            }
                        }
                    }
                }
            }
        }
        item { GhostButton(stringResource(R.string.collection_trophies), onClick = { navigator.topLevel(hu.voxbenedicta.lifequest.navigation.Routes.TROPHIES) }, icon = Icons.Rounded.EmojiEvents, modifier = pad) }
    }
}

@Composable
private fun SectionLabel(text: String, color: androidx.compose.ui.graphics.Color, modifier: Modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp)) {
    Text(text.uppercase(), style = EyebrowStyle, color = color, modifier = modifier)
}

@Composable
private fun RarityBadge(r: hu.voxbenedicta.lifequest.domain.model.Rarity) {
    val c = Rt.colors
    val col = c.rarityColor(r)
    Column(horizontalAlignment = Alignment.End) {
        Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) { repeat(r.pips) { Box(Modifier.size(6.dp).clip(CircleShape).background(col)) } }
        Text(stringResource(r.labelRes), style = MaterialTheme.typography.labelSmall, color = col)
    }
}

@Composable
private fun QuestCardTile(card: QuestCard, frame: Unlockable, modifier: Modifier, tilt: androidx.compose.runtime.State<androidx.compose.ui.geometry.Offset>?, onClick: () -> Unit) {
    val c = Rt.colors
    val col = c.rarityColor(card.rarity)
    val shape = RoundedCornerShape(18.dp)
    val next = LifeCollections.nextCardStep(card.completions)
    LayeredCard(modifier.gyroTilt(tilt, col).frameBorder(frame, c, shape), shape = shape, accent = col, contentPadding = PaddingValues(12.dp), elevation = 4.dp, onClick = onClick) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            HexBadge(IconCatalog.of(card.quest.iconKey), col, size = 36.dp)
            Spacer(Modifier.weight(1f))
            RarityBadge(card.rarity)
        }
        Spacer(Modifier.height(8.dp))
        FitText(card.quest.title, MaterialTheme.typography.titleSmall, c.textPrimary, maxLines = 2, minScale = 0.8f)
        Text(stringResource(R.string.collection_times, card.completions), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
        next?.let { (n, r) -> Text(stringResource(R.string.collection_next, n, stringResource(r.labelRes)), style = MaterialTheme.typography.labelSmall, color = c.textTertiary) }
    }
}

@Composable
private fun UnlockTile(u: Unlockable, unlocked: Boolean, selected: Boolean, onSelect: () -> Unit) {
    val c = Rt.colors
    val shape = RoundedCornerShape(16.dp)
    Column(
        Modifier.width(96.dp).clip(shape).background(c.surfaceRaised)
            .border(if (selected) 2.dp else 1.dp, if (selected) c.gold else c.outline, shape)
            .then(if (unlocked) Modifier.clickable(role = Role.Button, onClick = onSelect) else Modifier)
            .padding(8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(Modifier.size(width = 76.dp, height = 40.dp).clip(RoundedCornerShape(10.dp)).background(Brush.linearGradient(u.previewColors(c))), contentAlignment = Alignment.Center) {
            if (!unlocked) Icon(Icons.Rounded.Lock, null, tint = c.textPrimary, modifier = Modifier.size(18.dp))
            else if (selected) Icon(Icons.Rounded.Check, null, tint = c.textPrimary, modifier = Modifier.size(18.dp))
        }
        Spacer(Modifier.height(6.dp))
        FitText(stringResource(u.labelRes), MaterialTheme.typography.labelMedium, if (unlocked) c.textPrimary else c.textTertiary, maxLines = 2, textAlign = TextAlign.Center)
        if (!unlocked) {
            val cond = u.requiredAchievement?.let { stringResource(it.titleRes) } ?: stringResource(R.string.collection_level_req, u.requiredLevel)
            FitText(cond, MaterialTheme.typography.labelSmall, c.textTertiary, maxLines = 2, textAlign = TextAlign.Center)
        }
    }
}
