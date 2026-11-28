package hu.voxbenedicta.repertoire.feature.musicdiscovery

import android.content.Intent
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.discovery.CatalogWork
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryAction
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryFilter
import hu.voxbenedicta.repertoire.domain.discovery.DiscoverySearchResult
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryShelf
import hu.voxbenedicta.repertoire.domain.discovery.MusicDiscoveryApi
import hu.voxbenedicta.repertoire.domain.discovery.TasteProfile
import hu.voxbenedicta.repertoire.domain.discovery.WorkRecommendation
import hu.voxbenedicta.repertoire.domain.discovery.WorkSource
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.EmptyState
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.cosmos.TrackParallax
import hu.voxbenedicta.repertoire.ui.discovery.Astrolabe
import hu.voxbenedicta.repertoire.ui.discovery.DiscoveryWorkCard
import hu.voxbenedicta.repertoire.ui.discovery.SealedTreasure
import hu.voxbenedicta.repertoire.ui.discovery.SealedTreasureMinHeight
import hu.voxbenedicta.repertoire.ui.discovery.SourcesNote
import hu.voxbenedicta.repertoire.ui.discovery.WorkDetailActions
import hu.voxbenedicta.repertoire.ui.discovery.WorkDetailPanel
import hu.voxbenedicta.repertoire.ui.discovery.relicPanel
import hu.voxbenedicta.repertoire.ui.discovery.subtitle
import hu.voxbenedicta.repertoire.ui.discovery.title
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.MonumentalStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.cosmos.metalBrush
import androidx.compose.foundation.layout.heightIn
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

enum class DiscoveryTab { EXPLORE, SEARCH, COMPASS }

/**
 * Music Discovery: an expedition through the IMSLP-backed catalog. Shelves of personal
 * recommendations, a sealed treasure of the day, search with live IMSLP results and the
 * transparent "musical compass" the recommendations are steered by.
 */
@Composable
fun MusicDiscoveryScreen(
    navigator: Navigator,
    shelf: String? = null,
    api: MusicDiscoveryApi = LocalAppContainer.current.musicDiscovery,
    initialTab: DiscoveryTab = DiscoveryTab.EXPLORE,
    initialDetail: WorkRecommendation? = null,
) {
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val haptics = LocalHapticFeedback.current
    val hapticsOn = Rt.prefs.haptics
    val uri = LocalUriHandler.current
    val context = LocalContext.current
    val fx = Rt.fx

    val shelfFlows = remember(api) { DiscoveryShelf.entries.associateWith { api.shelf(it, 12) } }
    val shelves: Map<DiscoveryShelf, State<List<WorkRecommendation>?>> = DiscoveryShelf.entries.associateWith {
        shelfFlows.getValue(it).collectAsStateWithLifecycle(null)
    }
    val catalog by remember(api) { api.catalog }.collectAsStateWithLifecycle(null)
    val feedback by remember(api) { api.feedbackState }.collectAsStateWithLifecycle(emptyMap())
    val inRepertoire by remember(api) { api.inRepertoire }.collectAsStateWithLifecycle(emptySet())
    val taste by remember(api) { api.taste }.collectAsStateWithLifecycle(TasteProfile())

    var tab by rememberSaveable { mutableStateOf(initialTab) }
    var detail by remember { mutableStateOf(initialDetail) }
    var loadingDetails by remember { mutableStateOf(false) }
    val added = remember { mutableStateMapOf<String, Long>() }

    // Search state survives tab switches.
    var filter by remember { mutableStateOf(DiscoveryFilter()) }
    var live by rememberSaveable { mutableStateOf(false) }
    var result by remember { mutableStateOf<DiscoverySearchResult?>(null) }
    var searching by remember { mutableStateOf(false) }
    val onlineAllowed = overview.settings.onlineCatalog
    LaunchedEffect(tab == DiscoveryTab.SEARCH, filter, live, onlineAllowed) {
        if (tab != DiscoveryTab.SEARCH) return@LaunchedEffect
        if (result != null) delay(350)
        searching = true
        result = runCatching { api.search(filter, live && onlineAllowed) }.getOrNull()
        searching = false
    }

    fun open(rec: WorkRecommendation) { detail = rec }

    // Whenever a work opens: learn from the view, complete live results and explain the choice.
    val openKey = detail?.work?.key
    LaunchedEffect(openKey) {
        val rec = detail ?: return@LaunchedEffect
        api.record(rec.work, DiscoveryAction.VIEWED)
        var current = rec
        if (rec.work.source == WorkSource.IMSLP_LIVE) {
            loadingDetails = true
            runCatching { api.details(rec.work) }.getOrNull()?.let { current = current.copy(work = it) }
            loadingDetails = false
        }
        if (current.reasons.isEmpty()) {
            runCatching { api.explain(current.work) }.getOrNull()?.let { current = current.copy(reasons = it.reasons, factors = it.factors) }
        }
        if (detail?.work?.key == openKey) detail = current
    }

    val day = overview.todayDate.toEpochDay()
    val listState = rememberLazyListState()
    TrackParallax(listState)

    // Fly to the requested shelf once the shelves are there.
    val focus = remember(shelf) { shelf?.let { s -> DiscoveryShelf.entries.firstOrNull { it.name.equals(s, ignoreCase = true) } } }
    val shelvesReady = shelves.values.all { it.value != null }
    var focused by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(shelvesReady, focus) {
        if (focus != null && shelvesReady && !focused) {
            focused = true
            tab = DiscoveryTab.EXPLORE
            val hasTreasure = !shelves.getValue(DiscoveryShelf.HIDDEN_GEMS).value.isNullOrEmpty()
            listState.animateScrollToItem(2 + (if (hasTreasure) 1 else 0) + DiscoveryShelf.entries.indexOf(focus))
        }
    }

    Box(Modifier.fillMaxSize()) {
        LazyColumn(Modifier.fillMaxSize().testTag("musicDiscovery"), state = listState, contentPadding = PaddingValues(bottom = 40.dp)) {
            item(key = "header") { DiscoveryHeader(onBack = { navigator.back() }) }
            item(key = "tabs") { DiscoveryTabs(tab, onSelect = { tab = it }, Modifier.padding(horizontal = 16.dp).padding(bottom = 14.dp)) }
            when (tab) {
                DiscoveryTab.EXPLORE -> exploreContent(
                    shelves = shelves.mapValues { it.value.value },
                    catalogEmpty = catalog?.isEmpty() == true,
                    feedback = feedback,
                    inRepertoire = inRepertoire,
                    day = day,
                    onOpen = ::open,
                    onUnseal = { rec ->
                        if (hapticsOn) haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                        scope.launch { api.record(rec.work, DiscoveryAction.VIEWED) }
                    },
                )
                DiscoveryTab.SEARCH -> searchContent(
                    filter = filter,
                    onFilter = { filter = it },
                    live = live,
                    onLive = { live = it },
                    onlineAllowed = onlineAllowed,
                    result = result,
                    searching = searching,
                    feedback = feedback,
                    inRepertoire = inRepertoire,
                    onOpen = ::open,
                )
                DiscoveryTab.COMPASS -> item(key = "compass") {
                    CompassPanel(
                        taste = taste,
                        onSetLevel = { v -> scope.launch { api.setLevel(v) } },
                        onReset = { scope.launch { api.resetTaste() } },
                        modifier = Modifier.padding(horizontal = 16.dp),
                    )
                }
            }
        }

        // The detail panel rises over the chart.
        val enter = if (fx.motion) slideInVertically(tween(380)) { it / 3 } + fadeIn(tween(260)) else EnterTransition.None
        val exit = if (fx.motion) slideOutVertically(tween(260)) { it / 3 } + fadeOut(tween(200)) else ExitTransition.None
        AnimatedVisibility(detail != null, enter = fadeIn(tween(if (fx.motion) 260 else 0)), exit = fadeOut(tween(if (fx.motion) 200 else 0))) {
            Box(
                Modifier.fillMaxSize().background(Rt.colors.backgroundDeep.copy(alpha = 0.72f))
                    .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) { detail = null },
            )
        }
        AnimatedVisibility(detail != null, Modifier.align(Alignment.BottomCenter), enter = enter, exit = exit) {
            val last = remember { mutableStateOf(detail) }
            detail?.let { last.value = it }
            val rec = last.value ?: return@AnimatedVisibility
            val work = rec.work
            WorkDetailPanel(
                rec = rec,
                copyright = remember(work) { api.copyright(work) },
                state = feedback[work.key],
                inRepertoire = work.key in inRepertoire || work.key in added,
                loadingDetails = loadingDetails,
                addedPieceId = added[work.key],
                actions = WorkDetailActions(
                    onClose = { detail = null },
                    onAdd = {
                        scope.launch {
                            val id = api.addToRepertoire(work)
                            if (id >= 0) {
                                added[work.key] = id
                                if (hapticsOn) haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                            }
                        }
                    },
                    onOpenScore = {
                        scope.launch { api.record(work, DiscoveryAction.OPENED_SCORE) }
                        runCatching { uri.openUri(work.imslpUrl) }
                    },
                    onLike = { scope.launch { api.record(work, DiscoveryAction.LIKED) } },
                    onDismiss = { scope.launch { api.record(work, DiscoveryAction.DISMISSED) } },
                    onShare = {
                        val text = context.getString(R.string.md_share_text, work.composerDisplay, work.title) + "\n" + work.imslpUrl
                        runCatching {
                            context.startActivity(
                                Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null)
                                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                            )
                        }
                    },
                    onOpenPiece = { id -> detail = null; navigator.openPiece(id) },
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .statusBarsPadding()
                    .padding(top = 28.dp)
                    .relicPanel(accent = hu.voxbenedicta.repertoire.ui.discovery.eraColor(work.era), corner = 22.dp, emphasis = 1f),
            )
        }
    }
    BackHandler(detail != null) { detail = null }
}

/** The title plate with the turning astrolabe. */
@Composable
private fun DiscoveryHeader(onBack: () -> Unit) {
    val c = Rt.colors
    Box(Modifier.fillMaxWidth().height(256.dp).clipToBounds()) {
        Astrolabe(Modifier.size(320.dp).align(Alignment.TopEnd).offset(x = 104.dp, y = 4.dp))
        Box(
            Modifier.matchParentSize().background(
                Brush.horizontalGradient(listOf(c.background.copy(alpha = 0.75f), c.background.copy(alpha = 0.25f), Color.Transparent)),
            ),
        )
        Column(Modifier.statusBarsPadding().padding(start = 12.dp, top = 8.dp, end = 16.dp)) {
            IconCircleButton(Icons.AutoMirrored.Rounded.ArrowBack, stringResource(R.string.action_back), onBack)
            Spacer(Modifier.height(28.dp))
            Column(Modifier.padding(start = 8.dp).fillMaxWidth(0.78f)) {
                FitText(stringResource(R.string.md_eyebrow).uppercase(), EyebrowStyle, c.gold, maxLines = 1, minScale = 0.75f)
                Spacer(Modifier.height(4.dp))
                Text(stringResource(R.string.music_discovery_title), style = MonumentalStyle.copy(brush = metalBrush()), maxLines = 2)
                Spacer(Modifier.height(6.dp))
                Text(stringResource(R.string.md_tagline), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary)
            }
        }
    }
}

@Composable
private fun DiscoveryTabs(selected: DiscoveryTab, onSelect: (DiscoveryTab) -> Unit, modifier: Modifier = Modifier) {
    val c = Rt.colors
    Row(modifier.fillMaxWidth().relicPanel(corner = 12.dp, emphasis = 0.7f).padding(4.dp)) {
        listOf(
            Triple(DiscoveryTab.EXPLORE, R.string.md_tab_explore, RtIcons.Constellation),
            Triple(DiscoveryTab.SEARCH, R.string.md_tab_search, Icons.Rounded.Search),
            Triple(DiscoveryTab.COMPASS, R.string.md_tab_compass, RtIcons.Compass),
        ).forEach { (t, label, icon) ->
            val on = t == selected
            Column(
                Modifier
                    .weight(1f)
                    .heightIn(min = 52.dp)
                    .background(
                        if (on) Brush.verticalGradient(listOf(c.gold.copy(alpha = 0.04f), c.gold.copy(alpha = 0.18f))) else Brush.verticalGradient(listOf(Color.Transparent, Color.Transparent)),
                        hu.voxbenedicta.repertoire.ui.cosmos.RelicShape(9.dp),
                    )
                    .clickable(role = Role.Tab) { onSelect(t) }
                    .padding(vertical = 6.dp, horizontal = 4.dp)
                    .testTag("tab:${t.name}"),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                TabIcon(icon, if (on) c.gold else c.textTertiary)
                Spacer(Modifier.height(2.dp))
                FitText(stringResource(label), MaterialTheme.typography.labelLarge, if (on) c.textPrimary else c.textSecondary, maxLines = 1, minScale = 0.7f)
            }
        }
    }
}

@Composable
private fun TabIcon(icon: ImageVector, tint: Color) = Icon(icon, null, tint = tint, modifier = Modifier.size(20.dp))

private fun LazyListScope.exploreContent(
    shelves: Map<DiscoveryShelf, List<WorkRecommendation>?>,
    catalogEmpty: Boolean,
    feedback: Map<String, DiscoveryAction>,
    inRepertoire: Set<String>,
    day: Long,
    onOpen: (WorkRecommendation) -> Unit,
    onUnseal: (WorkRecommendation) -> Unit,
) {
    val allLoaded = shelves.values.all { it != null }
    if (allLoaded && shelves.values.all { it.isNullOrEmpty() } && catalogEmpty) {
        item(key = "empty") {
            EmptyState(
                RtIcons.Astrolabe, stringResource(R.string.md_catalog_empty_title), stringResource(R.string.md_catalog_empty_text),
                Modifier.padding(horizontal = 16.dp),
            )
        }
        return
    }
    val gems = shelves[DiscoveryShelf.HIDDEN_GEMS].orEmpty().filter { it.work.key !in inRepertoire && feedback[it.work.key] != DiscoveryAction.DISMISSED }
    if (gems.isNotEmpty()) {
        val treasure = gems[(day.mod(gems.size.toLong())).toInt()]
        item(key = "treasure") {
            var opened by rememberSaveable(day) { mutableStateOf(false) }
            SealedTreasure(
                treasure, opened,
                onOpen = { opened = true; onUnseal(treasure) },
                onDetails = { onOpen(treasure) },
                modifier = Modifier.padding(horizontal = 16.dp).heightIn(min = SealedTreasureMinHeight),
            )
            Spacer(Modifier.height(10.dp))
        }
    }
    DiscoveryShelf.entries.forEach { s ->
        val list = shelves[s]
        item(key = "shelf:${s.name}") {
            ShelfSection(s, list, feedback, inRepertoire, onOpen)
        }
    }
    item(key = "sources") { SourcesNote(Modifier.padding(horizontal = 20.dp, vertical = 8.dp)) }
}

@Composable
private fun ShelfSection(
    shelf: DiscoveryShelf,
    list: List<WorkRecommendation>?,
    feedback: Map<String, DiscoveryAction>,
    inRepertoire: Set<String>,
    onOpen: (WorkRecommendation) -> Unit,
) {
    val c = Rt.colors
    Column(Modifier.fillMaxWidth().padding(top = 14.dp).testTag("shelf:${shelf.name}")) {
        Column(Modifier.padding(horizontal = 20.dp)) {
            if (!list.isNullOrEmpty()) {
                Text(stringResource(R.string.md_works_count, list.size).uppercase(), style = EyebrowStyle, color = c.gold)
            }
            Text(stringResource(shelf.title), style = MaterialTheme.typography.headlineSmall, color = c.textPrimary)
            Text(stringResource(shelf.subtitle), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
        }
        Spacer(Modifier.height(10.dp))
        when {
            list == null -> Row(Modifier.padding(horizontal = 20.dp).height(48.dp), verticalAlignment = Alignment.CenterVertically) {
                hu.voxbenedicta.repertoire.ui.discovery.AstrolabeGlyph(Modifier.size(22.dp))
                Spacer(Modifier.width(10.dp))
                Text(stringResource(R.string.md_searching), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
            }
            list.isEmpty() -> Text(
                stringResource(R.string.md_shelf_empty), style = MaterialTheme.typography.bodyMedium, color = c.textTertiary,
                modifier = Modifier.padding(horizontal = 20.dp),
            )
            else -> LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                items(list, key = { it.work.key }) { rec ->
                    DiscoveryWorkCard(rec, feedback[rec.work.key], rec.work.key in inRepertoire, onClick = { onOpen(rec) })
                }
            }
        }
    }
}

/** Composer key "Bach, Johann Sebastian" → "J. S. Bach" (compact, for charts). */
fun shortComposer(name: String): String {
    val parts = name.split(", ", limit = 2)
    if (parts.size < 2) return name
    val initials = parts[1].split(' ', '-').filter { it.isNotBlank() }.joinToString(" ") { it.first().uppercase() + "." }
    return "$initials ${parts[0]}"
}
