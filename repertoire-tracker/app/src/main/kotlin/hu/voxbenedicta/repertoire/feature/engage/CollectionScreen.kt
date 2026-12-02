package hu.voxbenedicta.repertoire.feature.engage

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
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
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.engage.Collections
import hu.voxbenedicta.repertoire.domain.engage.ExperienceKind
import hu.voxbenedicta.repertoire.domain.engage.PieceCardItem
import hu.voxbenedicta.repertoire.domain.engage.Rarity
import hu.voxbenedicta.repertoire.domain.engage.UnlockKind
import hu.voxbenedicta.repertoire.domain.engage.Unlockable
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.cards.ArtRecipe
import hu.voxbenedicta.repertoire.ui.cards.ArtStyle
import hu.voxbenedicta.repertoire.ui.cards.CardSize
import hu.voxbenedicta.repertoire.ui.cards.LegendaryCard
import hu.voxbenedicta.repertoire.ui.cards.RarityStyles
import hu.voxbenedicta.repertoire.ui.cards.artPlaceholder
import hu.voxbenedicta.repertoire.ui.cards.cardSpec
import hu.voxbenedicta.repertoire.ui.cards.monogramOf
import hu.voxbenedicta.repertoire.ui.cards.rememberCardArt
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.EmptyState
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.Pill
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.components.bleedHorizontal
import hu.voxbenedicta.repertoire.ui.cosmos.RelicShape
import hu.voxbenedicta.repertoire.ui.cosmos.TrackParallax
import hu.voxbenedicta.repertoire.ui.cosmos.Worlds
import hu.voxbenedicta.repertoire.ui.labelRes
import hu.voxbenedicta.repertoire.ui.theme.Cinzel
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.titleRes

private enum class Shelf { PIECES, COMPOSERS, ERAS, MEMORIES, STYLE }

/**
 * The repertoire gallery: legendary cards of the pieces, composer and era sets, memories
 * and the worlds. Every collectible is tied to real, documented music-making — no random
 * drops, no purchases.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CollectionScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    val reflections by container.engage.reflections.collectAsStateWithLifecycle(emptyList())
    val experiences by container.engage.experiences.collectAsStateWithLifecycle(emptyList())
    val performed by container.engage.performedPieces.collectAsStateWithLifecycle(emptySet())
    var shelf by rememberSaveable { mutableIntStateOf(0) }
    var filter by rememberSaveable { mutableIntStateOf(0) }
    val bridging = overview.settings.bridgingEnabled
    val frame = Unlockable.effective(UnlockKind.FRAME, overview.settings.frameKey, overview.level.level, overview.unlockedKeys)
    val trim = if (frame == Unlockable.FRAME_CLASSIC) null else frame.previewColors(c)
    val allCards = remember(overview.pieces, performed, bridging) { Collections.pieceCards(overview.pieces, performed, bridging) }
    val counts = remember(allCards) { Rarity.entries.associateWith { r -> allCards.count { it.rarity == r } } }
    val cards = allCards.filter { card ->
        when (filter) {
            1 -> card.rarity >= Rarity.RARE
            2 -> card.rarity >= Rarity.EPIC
            3 -> card.rarity >= Rarity.LEGENDARY
            4 -> card.rarity == Rarity.MYTHIC
            else -> true
        }
    }
    val sealed = if (filter == 0) overview.pieces.filter { !it.archived && it.stats.started == 0 } else emptyList()
    val byId = overview.pieces.associateBy { it.id }
    val list = rememberLazyListState()
    TrackParallax(list)

    LazyColumn(Modifier.fillMaxSize(), state = list, contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { DetailTopBar(stringResource(R.string.collection_title), onBack = { navigator.back() }, subtitle = stringResource(R.string.collection_eyebrow), modifier = Modifier.bleedHorizontal(16.dp)) }
        item { RarityLedger(counts) }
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
                        listOf(R.string.filter_all, R.string.filter_completed, R.string.filter_stable, R.string.filter_ready, R.string.rarity_mythic).forEachIndexed { i, res ->
                            RtChip(stringResource(res), filter == i, { filter = i }, color = if (i == 4) RarityStyles.MYTHIC.gem else c.gold)
                        }
                    }
                }
                if (cards.isEmpty() && sealed.isEmpty()) item { EmptyState(Icons.Rounded.Collections, stringResource(R.string.collection_empty_title), stringResource(R.string.collection_empty_text)) }
                items(cards.chunked(2), key = { row -> "c" + row.joinToString { it.piece.id.toString() } }) { row ->
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        row.forEach { card -> CollectCard(card.piece, card.rarity, trim, Modifier.weight(1f)) { navigator.card(card.piece.id) } }
                        if (row.size == 1) Spacer(Modifier.weight(1f))
                    }
                }
                if (sealed.isNotEmpty()) {
                    item { Text(stringResource(R.string.collection_sealed).uppercase(), style = EyebrowStyle, color = c.textTertiary, modifier = Modifier.padding(top = 6.dp)) }
                    items(sealed.chunked(3), key = { row -> "s" + row.joinToString { it.id.toString() } }) { row ->
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            row.forEach { p -> LegendaryCard(p.cardSpec(), null, Modifier.weight(1f), fillWidth = true, onClick = { navigator.card(p.id) }) }
                            repeat(3 - row.size) { Spacer(Modifier.weight(1f)) }
                        }
                    }
                }
            }
            Shelf.COMPOSERS -> {
                val composers = Collections.composers(overview.pieces)
                if (composers.isEmpty()) item { EmptyState(Icons.Rounded.Collections, stringResource(R.string.collection_empty_title), stringResource(R.string.collection_empty_text)) }
                items(composers, key = { "k" + it.composer }) { col ->
                    val st = RarityStyles.of(col.rarity)
                    LayeredCard(Modifier.fillMaxWidth(), accent = st.gem) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Medallion(monogramOf(col.composer), col.rarity, 54.dp)
                            Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                FitText(col.composer, MaterialTheme.typography.titleMedium, c.textPrimary, maxLines = 2)
                                Text(pluralStringResource(R.plurals.composer_summary, col.pieces.size, col.pieces.size, col.completed), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                            }
                            Pill(stringResource(col.rarity.labelRes), st.gem)
                        }
                        Spacer(Modifier.height(10.dp))
                        MiniCardRow(col.pieces, performed, bridging) { navigator.card(it) }
                    }
                }
            }
            Shelf.ERAS -> {
                val eras = Collections.eras(overview.pieces)
                if (eras.isEmpty()) item { EmptyState(Icons.Rounded.Collections, stringResource(R.string.collection_empty_title), stringResource(R.string.collection_empty_text)) }
                items(eras, key = { "e" + it.era.name }) { e ->
                    LayeredCard(Modifier.fillMaxWidth(), accent = c.gold, contentPadding = PaddingValues(0.dp)) {
                        EraBanner(ArtStyle.of(e.era), e.era.ordinal * 7919 + 3)
                        Column(Modifier.padding(16.dp)) {
                            FitText(stringResource(e.era.labelRes), MaterialTheme.typography.headlineSmall, c.textPrimary, maxLines = 1)
                            Text(pluralStringResource(R.plurals.composer_summary, e.pieces.size, e.pieces.size, e.completed), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                            Spacer(Modifier.height(10.dp))
                            MiniCardRow(e.pieces, performed, bridging) { navigator.card(it) }
                        }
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
                item { WorldsBanner(onOpen = { navigator.worlds() }) }
                item { Text(stringResource(R.string.frames_title).uppercase(), style = EyebrowStyle, color = c.gold, modifier = Modifier.padding(top = 6.dp)) }
                item { Text(stringResource(R.string.style_text), style = MaterialTheme.typography.bodySmall, color = c.textSecondary) }
                items(Unlockable.entries.filter { it.kind == UnlockKind.FRAME }, key = { it.name }) { u ->
                    val unlocked = u.isUnlocked(overview.level.level, overview.unlockedKeys)
                    val selected = u == frame
                    UnlockRow(u, unlocked, selected) { container.settings.update { s -> s.copy(frameKey = u.key) } }
                }
            }
        }
    }
}

/** A collectible card in the gallery grid, with its progress under it. */
@Composable
private fun CollectCard(piece: Piece, rarity: Rarity, trim: List<Color>?, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val c = Rt.colors
    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        LegendaryCard(piece.cardSpec(), rarity, fillWidth = true, trim = trim, onClick = onClick)
        Spacer(Modifier.height(4.dp))
        Text("${piece.stats.learnedPercent}% · ${piece.stats.stablePercent}% ${stringResource(R.string.state_stable).lowercase()}", style = MaterialTheme.typography.labelSmall, color = c.textSecondary, maxLines = 1)
    }
}

/** Counts per rarity, each with its gem. */
@Composable
private fun RarityLedger(counts: Map<Rarity, Int>) {
    val c = Rt.colors
    Row(Modifier.fillMaxWidth().clip(RelicShape(14.dp)).background(c.surfaceRaised.copy(alpha = 0.7f)).padding(vertical = 10.dp), horizontalArrangement = Arrangement.SpaceEvenly) {
        Rarity.entries.forEach { r ->
            val st = RarityStyles.of(r)
            Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.weight(1f)) {
                Canvas(Modifier.size(16.dp)) {
                    val ctr = Offset(size.width / 2, size.height / 2)
                    val rr = size.width / 2
                    val path = androidx.compose.ui.graphics.Path().apply { moveTo(ctr.x, ctr.y - rr); lineTo(ctr.x + rr * 0.75f, ctr.y); lineTo(ctr.x, ctr.y + rr); lineTo(ctr.x - rr * 0.75f, ctr.y); close() }
                    drawPath(path, Brush.linearGradient(listOf(Color.White, st.gem, st.metal[3]), Offset.Zero, Offset(size.width, size.height)))
                }
                Text("${counts[r] ?: 0}", style = TextStyle(fontFamily = Cinzel, fontWeight = FontWeight.Bold, fontSize = 18.sp), color = c.textPrimary)
                FitText(stringResource(r.labelRes).uppercase(), EyebrowStyle.copy(fontSize = 8.sp, letterSpacing = 0.8.sp), st.gem, maxLines = 1, minScale = 0.6f)
            }
        }
    }
}

/** A composer's crest: enamel disc in a ring of the collection's metal, with the monogram. */
@Composable
private fun Medallion(mono: String, rarity: Rarity, size: androidx.compose.ui.unit.Dp) {
    val st = RarityStyles.of(rarity)
    Box(Modifier.size(size), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(size)) {
            val r = this.size.minDimension / 2
            val ctr = Offset(r, r)
            drawCircle(Brush.radialGradient(listOf(st.glow.copy(alpha = 0.5f), Color.Transparent), ctr, r), r, ctr)
            drawCircle(Brush.radialGradient(st.enamel, ctr, r), r * 0.86f, ctr)
            drawCircle(Brush.linearGradient(st.metal, Offset.Zero, Offset(this.size.width, this.size.height)), r * 0.86f, ctr, style = Stroke(r * 0.16f))
        }
        Text(mono, style = TextStyle(fontFamily = Cinzel, fontWeight = FontWeight.Bold, fontSize = (size.value * (if (mono.length >= 3) 0.26f else 0.32f)).sp, brush = Brush.verticalGradient(st.metal.take(3))))
    }
}

@Composable
private fun MiniCardRow(pieces: List<Piece>, performed: Set<Long>, bridging: Boolean, onOpen: (Long) -> Unit) {
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        pieces.forEach { p ->
            LegendaryCard(p.cardSpec(), Collections.cardRarity(p, p.id in performed, bridging), size = CardSize.MINI, onClick = { onOpen(p.id) })
        }
    }
}

/** A wide painting of an era (the art language of its cards). */
@Composable
private fun EraBanner(style: ArtStyle, seed: Int) {
    val recipe = remember(style, seed) { ArtRecipe.of(style, seed) }
    BoxWithConstraints(Modifier.fillMaxWidth().height(96.dp)) {
        val w = constraints.maxWidth
        val h = constraints.maxHeight
        val art = rememberCardArt(recipe, w, h, layered = false)
        val placeholder = remember(style) { artPlaceholder(style) }
        Canvas(Modifier.fillMaxSize()) {
            drawRect(Brush.verticalGradient(placeholder))
            art?.flat?.let { drawImage(it, dstSize = IntSize(size.width.toInt(), size.height.toInt())) }
            drawRect(Brush.verticalGradient(listOf(Color.Transparent, Color.Black.copy(alpha = 0.45f)), size.height * 0.5f, size.height))
        }
    }
}

/** The way into the seven worlds. */
@Composable
private fun WorldsBanner(onOpen: () -> Unit) {
    val c = Rt.colors
    LayeredCard(Modifier.fillMaxWidth(), accent = c.worldAccent, onClick = onOpen) {
        Text(stringResource(R.string.collection_worlds_title).uppercase(), style = EyebrowStyle, color = c.gold)
        Spacer(Modifier.height(6.dp))
        Text(stringResource(R.string.collection_worlds_text), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
        Spacer(Modifier.height(12.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Worlds.ALL.forEach { w ->
                Box(Modifier.weight(1f).height(44.dp).clip(RelicShape(8.dp)).background(Brush.verticalGradient(listOf(w.sky.first(), w.nebula[1], w.nebula[2]))).border(1.dp, Brush.linearGradient(w.metal), RelicShape(8.dp)))
            }
        }
        Spacer(Modifier.height(12.dp))
        GlowButton(stringResource(R.string.action_view_worlds), onClick = onOpen, compact = true, icon = Icons.Rounded.Star)
    }
}

@Composable
private fun UnlockRow(u: Unlockable, unlocked: Boolean, selected: Boolean, onSelect: () -> Unit) {
    val c = Rt.colors
    val shape = RelicShape(14.dp)
    Row(
        Modifier.fillMaxWidth().clip(shape).background(c.surfaceRaised.copy(alpha = 0.8f))
            .border(if (selected) 2.dp else 1.dp, if (selected) c.gold else c.outline, shape)
            .clickable(enabled = unlocked, role = Role.Button, onClick = onSelect).padding(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Canvas(Modifier.size(44.dp)) {
            drawRect(Brush.linearGradient(u.previewColors(c)))
            drawRect(Color.Black.copy(alpha = 0.25f), topLeft = Offset(size.width * 0.18f, size.height * 0.18f), size = androidx.compose.ui.geometry.Size(size.width * 0.64f, size.height * 0.64f))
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

@Suppress("unused")
private fun PieceCardItem.key() = piece.id
