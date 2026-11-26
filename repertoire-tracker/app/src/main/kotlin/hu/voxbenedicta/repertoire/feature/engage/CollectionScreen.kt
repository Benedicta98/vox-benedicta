package hu.voxbenedicta.repertoire.feature.engage

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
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
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Collections
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.engage.Collections
import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.domain.engage.ExperienceKind
import hu.voxbenedicta.repertoire.domain.engage.PieceCardItem
import hu.voxbenedicta.repertoire.domain.engage.Rarity
import hu.voxbenedicta.repertoire.domain.engage.UnlockKind
import hu.voxbenedicta.repertoire.domain.engage.Unlockable
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.color
import hu.voxbenedicta.repertoire.ui.components.ConstellationCanvas
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.EmptyState
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.Pill
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.components.bleedHorizontal
import hu.voxbenedicta.repertoire.ui.labelRes
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.titleRes

private enum class Shelf { PIECES, COMPOSERS, ERAS, MEMORIES, STYLE }

/**
 * The repertoire gallery. Every collectible is tied to real, documented music-making —
 * no random drops, no purchases.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CollectionScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    val reflections by container.engage.reflections.collectAsStateWithLifecycle(emptyList())
    val experiences by container.engage.experiences.collectAsStateWithLifecycle(emptyList())
    var shelf by rememberSaveable { mutableIntStateOf(0) }
    var filter by rememberSaveable { mutableIntStateOf(0) }
    val frame = Unlockable.effective(UnlockKind.FRAME, overview.settings.frameKey, overview.level.level, overview.unlockedKeys)
    val cards = Collections.pieceCards(overview.pieces).filter { card ->
        when (filter) {
            1 -> card.rarity >= Rarity.RARE
            2 -> card.rarity >= Rarity.EPIC
            3 -> card.rarity == Rarity.LEGENDARY
            else -> true
        }
    }
    val byId = overview.pieces.associateBy { it.id }

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { DetailTopBar(stringResource(R.string.collection_title), onBack = { navigator.back() }, subtitle = stringResource(R.string.collection_eyebrow), modifier = Modifier.bleedHorizontal(16.dp)) }
        item {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(R.string.shelf_pieces, R.string.shelf_composers, R.string.shelf_eras, R.string.shelf_memories, R.string.shelf_style).forEachIndexed { i, res ->
                    RtChip(stringResource(res), shelf == i, { shelf = i }, color = c.teal)
                }
            }
        }
        when (Shelf.entries[shelf]) {
            Shelf.PIECES -> {
                item {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(R.string.filter_all, R.string.filter_completed, R.string.filter_stable, R.string.filter_ready).forEachIndexed { i, res ->
                            RtChip(stringResource(res), filter == i, { filter = i })
                        }
                    }
                }
                if (cards.isEmpty()) item { EmptyState(Icons.Rounded.Collections, stringResource(R.string.collection_empty_title), stringResource(R.string.collection_empty_text)) }
                items(cards.chunked(2), key = { row -> "c" + row.joinToString { it.piece.id.toString() } }) { row ->
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        row.forEach { card -> PieceCollectCard(card, frame, Modifier.weight(1f)) { navigator.openPiece(card.piece.id) } }
                        if (row.size == 1) Spacer(Modifier.weight(1f))
                    }
                }
            }
            Shelf.COMPOSERS -> {
                val composers = Collections.composers(overview.pieces)
                if (composers.isEmpty()) item { EmptyState(Icons.Rounded.Collections, stringResource(R.string.collection_empty_title), stringResource(R.string.collection_empty_text)) }
                items(composers, key = { "k" + it.composer }) { col ->
                    LayeredCard(Modifier.fillMaxWidth(), accent = col.rarity.color(c)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                FitText(col.composer, MaterialTheme.typography.titleMedium, c.textPrimary, maxLines = 2)
                                Text(pluralStringResource(R.plurals.composer_summary, col.pieces.size, col.pieces.size, col.completed), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                            }
                            Pill(stringResource(col.rarity.labelRes), col.rarity.color(c))
                        }
                        Spacer(Modifier.height(8.dp))
                        col.pieces.forEach { p ->
                            Row(Modifier.fillMaxWidth().clickable { navigator.openPiece(p.id) }.padding(vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
                                Text(p.fullTitle, style = MaterialTheme.typography.bodySmall, color = c.textPrimary, modifier = Modifier.weight(1f))
                                Text("${p.stats.learnedPercent}%", style = MaterialTheme.typography.labelMedium, color = if (p.stats.isFullyLearned) c.gold else c.textSecondary)
                            }
                        }
                    }
                }
            }
            Shelf.ERAS -> {
                val eras = Collections.eras(overview.pieces)
                if (eras.isEmpty()) item { EmptyState(Icons.Rounded.Collections, stringResource(R.string.collection_empty_title), stringResource(R.string.collection_empty_text)) }
                items(eras, key = { "e" + it.era.name }) { e ->
                    val color = eraColor(e.era)
                    LayeredCard(Modifier.fillMaxWidth(), accent = color) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(Modifier.size(42.dp).clip(RoundedCornerShape(12.dp)).background(Brush.linearGradient(listOf(lerp(color, Color.White, 0.2f), lerp(color, Color.Black, 0.4f)))))
                            Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                FitText(stringResource(e.era.labelRes), MaterialTheme.typography.titleMedium, c.textPrimary, maxLines = 1)
                                Text(pluralStringResource(R.plurals.composer_summary, e.pieces.size, e.pieces.size, e.completed), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                            }
                        }
                        Spacer(Modifier.height(6.dp))
                        Text(e.pieces.joinToString(" · ") { it.composer.substringAfterLast(' ') + ": " + it.title }, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                    }
                }
                item { Text(stringResource(R.string.era_hint), style = MaterialTheme.typography.bodySmall, color = c.textTertiary) }
            }
            Shelf.MEMORIES -> {
                val memorable = reflections.filter { it.memorable }
                val concerts = experiences.filter { it.kind == ExperienceKind.PERFORMANCE }
                item { Text(stringResource(R.string.memorable_sessions).uppercase(), style = EyebrowStyle, color = c.gold) }
                if (memorable.isEmpty()) item { Text(stringResource(R.string.memorable_empty), style = MaterialTheme.typography.bodySmall, color = c.textTertiary) }
                items(memorable, key = { "m${it.id}" }) { r ->
                    Column { r.pieceId?.let { byId[it] }?.let { Text(it.fullTitle, style = MaterialTheme.typography.labelMedium, color = c.gold) }; ReflectionRow(r, onDelete = null) }
                }
                item { Text(stringResource(R.string.concert_memories).uppercase(), style = EyebrowStyle, color = c.statePerformance, modifier = Modifier.padding(top = 8.dp)) }
                if (concerts.isEmpty()) item { Text(stringResource(R.string.concert_empty), style = MaterialTheme.typography.bodySmall, color = c.textTertiary) }
                items(concerts, key = { "x${it.id}" }) { e -> ExperienceRow(e, e.pieceId?.let { byId[it]?.fullTitle }, onClick = { navigator.experiences() }) }
            }
            Shelf.STYLE -> {
                item { Text(stringResource(R.string.style_text), style = MaterialTheme.typography.bodySmall, color = c.textSecondary) }
                listOf(UnlockKind.FRAME to R.string.frames_title, UnlockKind.THEME to R.string.themes_title).forEach { (kind, title) ->
                    item { Text(stringResource(title).uppercase(), style = EyebrowStyle, color = c.gold, modifier = Modifier.padding(top = 6.dp)) }
                    val selectedKey = if (kind == UnlockKind.FRAME) overview.settings.frameKey else overview.settings.themeKey
                    items(Unlockable.entries.filter { it.kind == kind }, key = { it.name }) { u ->
                        val unlocked = u.isUnlocked(overview.level.level, overview.unlockedKeys)
                        val selected = u.key == selectedKey || (selectedKey.isBlank() && u.ordinal == Unlockable.entries.first { it.kind == kind }.ordinal)
                        UnlockRow(u, unlocked, selected) {
                            container.settings.update { s -> if (kind == UnlockKind.FRAME) s.copy(frameKey = u.key) else s.copy(themeKey = u.key) }
                        }
                    }
                }
            }
        }
    }
}

private fun eraColor(era: Era): Color = when (era) {
    Era.MEDIEVAL -> Color(0xFF8D6E63)
    Era.RENAISSANCE -> Color(0xFF26A69A)
    Era.BAROQUE -> Color(0xFFD4A017)
    Era.CLASSICAL -> Color(0xFF5C9CE6)
    Era.ROMANTIC -> Color(0xFFD46A9F)
    Era.MODERN -> Color(0xFF8B7CF6)
    Era.CONTEMPORARY -> Color(0xFF22C1C3)
    Era.OTHER -> Color(0xFF8592A8)
}

@Composable
private fun PieceCollectCard(card: PieceCardItem, frame: Unlockable, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val c = Rt.colors
    val shape = RoundedCornerShape(20.dp)
    val p = card.piece
    Column(
        modifier.clip(shape).background(Brush.verticalGradient(listOf(c.surfaceHighest, c.surface)))
            .frameBorder(frame, c, shape, width = if (card.rarity >= Rarity.EPIC) 2.5.dp else 1.5.dp)
            .clickable(role = Role.Button, onClick = onClick).padding(10.dp),
    ) {
        Box {
            ConstellationCanvas(p, Modifier.fillMaxWidth().aspectRatio(1.15f))
            if (card.rarity >= Rarity.RARE) Icon(Icons.Rounded.Star, null, tint = card.rarity.color(c), modifier = Modifier.size(18.dp).align(Alignment.TopEnd))
        }
        Text(stringResource(card.rarity.labelRes).uppercase(), style = EyebrowStyle, color = card.rarity.color(c))
        FitText(p.composer, MaterialTheme.typography.labelSmall, c.gold, maxLines = 1)
        FitText(p.fullTitle, MaterialTheme.typography.labelLarge, c.textPrimary, maxLines = 2, minScale = 0.8f)
        Text("${p.stats.learnedPercent}% · ${p.stats.stablePercent}% ${stringResource(R.string.state_stable).lowercase()}", style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
    }
}

@Composable
private fun UnlockRow(u: Unlockable, unlocked: Boolean, selected: Boolean, onSelect: () -> Unit) {
    val c = Rt.colors
    val shape = RoundedCornerShape(18.dp)
    Row(
        Modifier.fillMaxWidth().clip(shape).background(c.surfaceRaised.copy(alpha = 0.8f))
            .border(if (selected) 2.dp else 1.dp, if (selected) c.gold else c.outline, shape)
            .clickable(enabled = unlocked, role = Role.Button, onClick = onSelect).padding(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Canvas(Modifier.size(44.dp)) {
            drawRoundRect(Brush.linearGradient(u.previewColors(c)), cornerRadius = androidx.compose.ui.geometry.CornerRadius(12.dp.toPx()))
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            FitText(stringResource(u.labelRes), MaterialTheme.typography.titleSmall, if (unlocked) c.textPrimary else c.textSecondary, maxLines = 1)
            Text(
                when {
                    unlocked -> stringResource(R.string.unlock_ready)
                    u.requiredAchievement != null -> stringResource(R.string.unlock_by_achievement, stringResource(u.requiredAchievement!!.titleRes))
                    else -> stringResource(R.string.unlock_by_level, u.requiredLevel)
                },
                style = MaterialTheme.typography.labelSmall, color = c.textTertiary,
            )
        }
        Icon(
            if (selected) Icons.Rounded.Check else if (unlocked) Icons.Rounded.Star else Icons.Rounded.Lock, null,
            tint = if (selected) c.gold else c.textTertiary, modifier = Modifier.size(20.dp),
        )
    }
}

