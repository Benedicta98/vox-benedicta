package hu.voxbenedicta.repertoire.feature.repertoire

import androidx.compose.ui.platform.testTag
import androidx.compose.material.icons.rounded.Public
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Sort
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Inventory2
import androidx.compose.material.icons.rounded.LibraryMusic
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.engage.Collections
import hu.voxbenedicta.repertoire.domain.engage.Rarity
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.ui.cards.LegendaryCard
import hu.voxbenedicta.repertoire.ui.cards.cardSpec
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.GridView
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.ViewAgenda
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.EmptyState
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.PieceCard
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.components.ScreenTitle
import hu.voxbenedicta.repertoire.ui.components.SectionHeader
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.theme.color
import hu.voxbenedicta.repertoire.ui.theme.icon
import hu.voxbenedicta.repertoire.ui.theme.labelRes

private enum class SortMode(val label: Int) {
    RECENT(R.string.sort_recent),
    PROGRESS(R.string.sort_progress),
    COMPOSER(R.string.sort_composer),
    TITLE(R.string.sort_title),
}

@Composable
fun RepertoireScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    var filter by rememberSaveable { mutableStateOf<String?>(null) } // category name, "ARCHIVED" or null
    var sort by rememberSaveable { mutableStateOf(SortMode.RECENT) }
    var query by rememberSaveable { mutableStateOf("") }
    var searching by rememberSaveable { mutableStateOf(false) }
    var sortMenu by remember { mutableStateOf(false) }
    var gallery by rememberSaveable { mutableStateOf(true) }
    val performed by container.engage.performedPieces.collectAsStateWithLifecycle(emptySet())
    val bridging = overview.settings.bridgingEnabled

    val visible = remember(overview.pieces, filter, sort, query) {
        overview.pieces
            .filter { p ->
                when (filter) {
                    null -> !p.archived
                    ARCHIVED -> p.archived
                    else -> !p.archived && p.category.name == filter
                }
            }
            .filter { p ->
                query.isBlank() || listOf(p.composer, p.title, p.movement, p.notes).any { it.contains(query.trim(), ignoreCase = true) }
            }
            .let { list ->
                when (sort) {
                    SortMode.RECENT -> list.sortedByDescending { it.lastPracticedAt ?: it.createdAt }
                    SortMode.PROGRESS -> list.sortedByDescending { it.stats.learnedFraction }
                    SortMode.COMPOSER -> list.sortedWith(compareBy({ it.composer.lowercase() }, { it.title.lowercase() }))
                    SortMode.TITLE -> list.sortedBy { it.title.lowercase() }
                }
            }
    }
    val grouped: List<Pair<PieceCategory?, List<Piece>>> = remember(visible, filter) {
        if (filter == null) {
            PieceCategory.entries.mapNotNull { cat -> visible.filter { it.category == cat }.takeIf { it.isNotEmpty() }?.let { cat to it } }
        } else {
            listOf(null to visible)
        }
    }

    Box(Modifier.fillMaxSize()) {
        LazyColumn(
            Modifier.fillMaxSize(),
            contentPadding = PaddingValues(bottom = 96.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            item {
                ScreenTitle(
                    title = stringResource(R.string.nav_repertoire),
                    eyebrow = overview.pieces.count { !it.archived }.let { n -> pluralStringResource(R.plurals.pieces_count, n, n) },
                ) {
                    IconCircleButton(Icons.Rounded.Public, stringResource(R.string.world_title), { navigator.world() }, modifier = androidx.compose.ui.Modifier.testTag("open_world"))
                    IconCircleButton(
                        if (gallery) Icons.Rounded.ViewAgenda else Icons.Rounded.GridView,
                        stringResource(if (gallery) R.string.repertoire_view_list else R.string.repertoire_view_cards),
                        { gallery = !gallery }, modifier = Modifier.testTag("toggle_gallery"),
                    )
                    IconCircleButton(Icons.Rounded.Search, stringResource(R.string.action_search), { searching = !searching })
                    Box {
                        IconCircleButton(Icons.AutoMirrored.Rounded.Sort, stringResource(R.string.action_sort), { sortMenu = true })
                        DropdownMenu(sortMenu, onDismissRequest = { sortMenu = false }) {
                            SortMode.entries.forEach { m ->
                                DropdownMenuItem(
                                    text = { Text(stringResource(m.label), color = if (m == sort) c.gold else c.textPrimary) },
                                    onClick = { sort = m; sortMenu = false },
                                )
                            }
                        }
                    }
                }
            }
            if (searching) {
                item {
                    OutlinedTextField(
                        value = query,
                        onValueChange = { query = it },
                        placeholder = { Text(stringResource(R.string.search_hint)) },
                        leadingIcon = { Icon(Icons.Rounded.Search, null) },
                        trailingIcon = {
                            if (query.isNotEmpty()) {
                                IconButton(onClick = { query = "" }) { Icon(Icons.Rounded.Close, stringResource(R.string.action_clear)) }
                            }
                        },
                        singleLine = true,
                        shape = RoundedCornerShape(18.dp),
                        colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = c.gold, unfocusedBorderColor = c.outlineStrong),
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp),
                    )
                }
            }
            item {
                LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    item { RtChip(stringResource(R.string.filter_all), filter == null, { filter = null }) }
                    items(PieceCategory.entries) { cat ->
                        RtChip(stringResource(cat.labelRes), filter == cat.name, { filter = cat.name }, color = cat.color(), icon = cat.icon)
                    }
                    item { RtChip(stringResource(R.string.archived), filter == ARCHIVED, { filter = ARCHIVED }, color = c.textTertiary, icon = Icons.Rounded.Inventory2) }
                }
            }
            item { DiscoverBanner(Modifier.padding(horizontal = 16.dp)) { navigator.musicDiscovery() } }
            if (visible.isEmpty()) {
                item {
                    EmptyState(
                        icon = Icons.Rounded.LibraryMusic,
                        title = stringResource(if (overview.pieces.isEmpty()) R.string.repertoire_empty_title else R.string.repertoire_no_match),
                        text = stringResource(if (overview.pieces.isEmpty()) R.string.repertoire_empty_text else R.string.repertoire_no_match_text),
                        modifier = Modifier.padding(horizontal = 16.dp),
                    )
                }
            }
            grouped.forEach { (cat, pieces) ->
                if (cat != null) {
                    item(key = "h-${cat.name}") {
                        SectionHeader(
                            title = stringResource(cat.labelRes),
                            eyebrow = pluralStringResource(R.plurals.pieces_count, pieces.size, pieces.size),
                            modifier = Modifier.padding(horizontal = 20.dp).padding(top = 4.dp),
                        )
                    }
                }
                if (gallery) {
                    items(pieces.chunked(2), key = { row -> "g" + row.joinToString { it.id.toString() } }) { row ->
                        Row(Modifier.padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            row.forEach { piece ->
                                GalleryCard(piece, Collections.cardRarity(piece, piece.id in performed, bridging), Modifier.weight(1f),
                                    onOpen = { navigator.openPiece(piece.id) }, onPractice = { navigator.openPiece(piece.id, practice = true) })
                            }
                            if (row.size == 1) Spacer(Modifier.weight(1f))
                        }
                    }
                } else items(pieces, key = { it.id }) { piece ->
                    PieceCard(
                        piece = piece,
                        onOpen = { navigator.openPiece(piece.id) },
                        onPractice = { navigator.openPiece(piece.id, practice = true) },
                        showCategory = cat == null,
                        modifier = Modifier.padding(horizontal = 16.dp),
                        rarity = Collections.cardRarity(piece, piece.id in performed, bridging),
                    )
                }
            }
        }
        Row(
            Modifier
                .align(if (Rt.prefs.leftHanded) Alignment.BottomStart else Alignment.BottomEnd)
                .padding(20.dp),
        ) {
            GlowButton(stringResource(R.string.action_new_piece), onClick = { navigator.editPiece(null) }, icon = Icons.Rounded.Add)
        }
    }
}

private const val ARCHIVED = "ARCHIVED"

/** A piece as its legendary card, with its progress and a practice medallion under it. */
@Composable
private fun GalleryCard(piece: Piece, rarity: Rarity?, modifier: Modifier = Modifier, onOpen: () -> Unit, onPractice: () -> Unit) {
    val c = Rt.colors
    Column(modifier) {
        LegendaryCard(piece.cardSpec(), rarity, fillWidth = true, onClick = onOpen)
        Row(Modifier.fillMaxWidth().padding(top = 6.dp, start = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("${piece.stats.learnedPercent}%", style = MaterialTheme.typography.titleSmall, color = if (piece.stats.isFullyLearned) c.stateStable else c.gold)
                Text(stringResource(R.string.bars_of_total, piece.stats.learned, piece.stats.totalBars), style = MaterialTheme.typography.labelSmall, color = c.textTertiary, maxLines = 1)
            }
            IconCircleButton(Icons.Rounded.PlayArrow, stringResource(R.string.action_practice), onPractice, size = 38.dp, tint = c.gold)
        }
    }
}

/** The way to Music Discovery: IMSLP scores and personal recommendations. */
@Composable
private fun DiscoverBanner(modifier: Modifier = Modifier, onOpen: () -> Unit) {
    val c = Rt.colors
    LayeredCard(modifier.fillMaxWidth(), accent = c.teal, onClick = onOpen, contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(RtIcons.Compass, null, tint = c.teal, modifier = Modifier.size(30.dp))
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.discover_works_title), style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                Text(stringResource(R.string.discover_works_text), style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
            }
            Icon(Icons.AutoMirrored.Rounded.ArrowForward, null, tint = c.textTertiary, modifier = Modifier.size(18.dp))
        }
    }
}
