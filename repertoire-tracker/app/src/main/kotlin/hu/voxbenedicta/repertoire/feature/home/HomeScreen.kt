package hu.voxbenedicta.repertoire.feature.home

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearOutSlowInEasing
import androidx.compose.animation.core.exponentialDecay
import androidx.compose.animation.core.tween
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.TrendingUp
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.LibraryMusic
import androidx.compose.material.icons.rounded.Today
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.DayContext
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.Overview
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.engage.Collections
import hu.voxbenedicta.repertoire.domain.engage.ProgressMemory
import hu.voxbenedicta.repertoire.domain.milestone.AchievementEvaluator
import hu.voxbenedicta.repertoire.domain.milestone.AchievementProgress
import hu.voxbenedicta.repertoire.domain.milestone.PieceMilestones
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.feature.engage.MemoryCard
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.navigation.Routes
import hu.voxbenedicta.repertoire.ui.color
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.LayeredProgressBar
import hu.voxbenedicta.repertoire.ui.components.LevelEmblem
import hu.voxbenedicta.repertoire.ui.components.PercentText
import hu.voxbenedicta.repertoire.ui.components.PieceCard
import hu.voxbenedicta.repertoire.ui.components.ProgressRing
import hu.voxbenedicta.repertoire.ui.components.SectionHeader
import hu.voxbenedicta.repertoire.ui.components.SparkBars
import hu.voxbenedicta.repertoire.ui.components.StatTile
import hu.voxbenedicta.repertoire.ui.components.XpBar
import hu.voxbenedicta.repertoire.ui.components.animatedInt
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.cosmos.RelicShape
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.cosmos.TrackParallax
import hu.voxbenedicta.repertoire.ui.cosmos.heroFlare
import hu.voxbenedicta.repertoire.ui.cosmos.metalBrush
import hu.voxbenedicta.repertoire.ui.cosmos.ornateFrame
import hu.voxbenedicta.repertoire.ui.icon
import hu.voxbenedicta.repertoire.ui.theme.Cinzel
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.MonumentalStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.titleRes
import hu.voxbenedicta.repertoire.ui.universe.ConstellationPanel
import hu.voxbenedicta.repertoire.ui.universe.homeCamera
import hu.voxbenedicta.repertoire.ui.universe.UniverseCanvas
import hu.voxbenedicta.repertoire.ui.universe.UniverseIntro
import hu.voxbenedicta.repertoire.ui.universe.UniverseLayout
import hu.voxbenedicta.repertoire.ui.universe.glassRelic
import hu.voxbenedicta.repertoire.ui.universe.rememberUniverseLayout
import hu.voxbenedicta.repertoire.util.formatDuration
import hu.voxbenedicta.repertoire.util.formatRelativeDay
import hu.voxbenedicta.repertoire.util.formatWeekday
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.sin

@Composable
fun HomeScreen(navigator: Navigator) {
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    val engage by container.engageState.collectAsStateWithLifecycle()
    val memories by container.memories.collectAsStateWithLifecycle()
    val dayCtx by container.dayContext.collectAsStateWithLifecycle()
    val performed by container.engage.performedPieces.collectAsStateWithLifecycle(emptySet())
    val scope = rememberCoroutineScope()
    var showLevelInfo by remember { mutableStateOf(false) }
    var selected by rememberSaveable { mutableStateOf<Long?>(null) }
    val listState = rememberLazyListState()
    TrackParallax(listState)

    val todayStart = remember(overview.todayDate) { overview.todayDate.atStartOfDay(container.time.zone()).toInstant().toEpochMilli() }
    val layout = rememberUniverseLayout(overview.pieces, overview.level.level, todayStart, performed, overview.settings.bridgingEnabled)

    val active = remember(overview.pieces) {
        overview.pieces
            .filter { !it.archived && (it.category == PieceCategory.ACTIVE || it.category == PieceCategory.STABILIZING) }
            .sortedByDescending { it.lastPracticedAt ?: it.createdAt }
    }
    val lastPracticed = remember(overview.pieces) {
        overview.pieces.filter { !it.archived && it.lastPracticedAt != null }.maxByOrNull { it.lastPracticedAt!! }
    }
    val empty = overview.loaded && overview.pieces.isEmpty()

    LazyColumn(
        Modifier.fillMaxSize().testTag("home_list"),
        state = listState,
        contentPadding = PaddingValues(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        item(key = "universe") {
            UniverseHero(
                layout = layout,
                overview = overview,
                selected = selected,
                onSelect = { selected = it },
                performed = performed,
                listState = listState,
                navigator = navigator,
                onLevelInfo = { showLevelInfo = true },
            )
        }

        if (empty) {
            item {
                EmptyUniversePanel(
                    onAdd = { navigator.editPiece(null) },
                    onDemo = {
                        scope.launch {
                            container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
                            container.repertoire.reconcileAchievements()
                        }
                    },
                    modifier = Modifier.padding(horizontal = 16.dp),
                )
            }
            item { PortalRow(navigator, Modifier.padding(horizontal = 16.dp)) }
        } else {
            val today = overview.todayDate.toEpochDay()
            val ctx = if (dayCtx.epochDay == today) dayCtx else DayContext(epochDay = today)
            item(key = "quick") { QuickStartCard(navigator, Modifier.padding(horizontal = 16.dp)) }
            item {
                DayPrompt(
                    today, ctx,
                    onEnergy = { e -> container.dayContext.value = ctx.copy(energy = e) },
                    onMinutes = { m -> container.dayContext.value = ctx.copy(minutes = m) },
                    modifier = Modifier.padding(horizontal = 20.dp),
                )
            }
            item(key = "thread") { hu.voxbenedicta.repertoire.feature.weave.ThreadCard(navigator, Modifier.padding(horizontal = 16.dp)) }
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
                item { AnticipationCard(a, Modifier.padding(horizontal = 16.dp), onTrophies = { navigator.trophies() }) }
            }
            item { PortalRow(navigator, Modifier.padding(horizontal = 16.dp)) }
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

/**
 * The monumental hero: the musician's own galaxy, ignited on a cold start and slowly
 * turning, with the level crest below it. Tap a constellation to open it.
 */
@Composable
private fun UniverseHero(
    layout: UniverseLayout?,
    overview: Overview,
    selected: Long?,
    onSelect: (Long?) -> Unit,
    performed: Set<Long>,
    listState: LazyListState,
    navigator: Navigator,
    onLevelInfo: () -> Unit,
) {
    val c = Rt.colors
    val fx = Rt.fx
    val world = Rt.world
    val dark = c.isDark
    val density = LocalDensity.current.density
    val scope = rememberCoroutineScope()
    val heroHeight = (LocalConfiguration.current.screenHeightDp * 0.62f).coerceIn(380f, 600f).dp
    val intro = remember { Animatable(if (UniverseIntro.played || !fx.motion) 1f else 0f) }
    val spin = remember { Animatable(0f) }
    val introDone by remember { derivedStateOf { intro.value >= 1f } }
    LaunchedEffect(layout != null) {
        val l = layout ?: return@LaunchedEffect
        UniverseIntro.played = true
        if (intro.value < 1f && !l.isEmpty && fx.motion) intro.animateTo(1f, tween(2100, easing = LinearOutSlowInEasing)) else intro.snapTo(1f)
    }
    val piece = selected?.let { id -> overview.pieces.firstOrNull { it.id == id } }
    val emptyUniverse = overview.loaded && overview.pieces.isEmpty()
    val a11y = stringResource(R.string.universe_a11y, layout?.constellations?.size ?: 0, layout?.litStars ?: 0)
    val bridging = overview.settings.bridgingEnabled
    val irz by LocalAppContainer.current.irzData.collectAsStateWithLifecycle()
    val ties = hu.voxbenedicta.repertoire.ui.universe.rememberTies(irz.net, 24)

    Box(
        Modifier
            .fillMaxWidth()
            .height(heroHeight)
            // Only the sky moves with parallax, inside the hero's own bounds: the level panel
            // stays in place, so nothing slides under the cards that follow.
            .clipToBounds()
            .graphicsLayer {
                if (listState.firstVisibleItemIndex == 0) {
                    val off = listState.firstVisibleItemScrollOffset.toFloat()
                    alpha = (1f - off / size.height * 0.7f).coerceIn(0f, 1f)
                }
            },
    ) {
        // The sky window: full bleed at night, a framed planetarium window by day.
        val parallax = Modifier.graphicsLayer {
            if (listState.firstVisibleItemIndex == 0) translationY = listState.firstVisibleItemScrollOffset * 0.45f
        }
        val window = if (dark) Modifier.fillMaxSize().then(parallax) else Modifier
            .then(parallax)
            .fillMaxSize()
            .padding(horizontal = 10.dp, vertical = 6.dp)
            .clip(RelicShape(24.dp))
            .background(Brush.verticalGradient(world.sky))
            .ornateFrame(world, true, 24.dp)
        Box(window) {
            if (layout != null) {
                UniverseCanvas(
                    layout,
                    Modifier.fillMaxSize().testTag("home_universe")
                        // A sideways stroke spins the galaxy; it glides on and settles.
                        .draggable(
                            rememberDraggableState { dx -> scope.launch { spin.snapTo(spin.value - dx / (density * 170f)) } },
                            Orientation.Horizontal,
                            onDragStopped = { v -> if (fx.motion) scope.launch { spin.animateDecay(-v / (density * 170f), exponentialDecay(1.1f)) } },
                        ),
                    camera = { w, h, t -> homeCamera(layout, w, h, if (fx.motion) t else 0f, intro.value, spin.value) },
                    intro = { intro.value },
                    selected = selected,
                    description = a11y,
                    ties = ties,
                    onTap = { tap ->
                        if (intro.value < 1f) {
                            scope.launch { intro.snapTo(1f) }
                        } else if (emptyUniverse) {
                            navigator.editPiece(null)
                        } else {
                            val hit = tap.constellation(30f * density)
                            onSelect(if (hit == null || hit.pieceId == selected) null else hit.pieceId)
                        }
                    },
                )
            }
            if (emptyUniverse) InvitationStar(Modifier.align(Alignment.Center).size(170.dp).clickable { navigator.editPiece(null) })
            if (dark) {
                // A soft fade into the page below.
                Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(90.dp).background(Brush.verticalGradient(listOf(Color.Transparent, c.background.copy(alpha = 0.5f)))))
            }
        }

        HeroHeader(navigator, Modifier.align(Alignment.TopStart).fillMaxWidth().graphicsLayer { alpha = ((intro.value - 0.55f) / 0.45f).coerceIn(0f, 1f) })

        if (!introDone) IntroTitle({ intro.value }, Modifier.align(Alignment.Center))

        Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().padding(horizontal = 14.dp, vertical = 12.dp)) {
            AnimatedContent(
                targetState = piece,
                transitionSpec = { (fadeIn(tween(260)) + slideInVertically(tween(320)) { it / 3 }).togetherWith(fadeOut(tween(160))) },
                contentKey = { it?.id },
                label = "heroPanel",
            ) { p ->
                if (p != null) {
                    ConstellationPanel(
                        piece = p,
                        rarity = Collections.cardRarity(p, p.id in performed, bridging),
                        onPractice = { navigator.openPiece(p.id, practice = true) },
                        onOpen = { navigator.openPiece(p.id) },
                        onCard = { navigator.card(p.id) },
                        onClose = { onSelect(null) },
                        onExplore = { navigator.universe(p.id) },
                        bridging = bridging,
                    )
                } else if (!emptyUniverse) {
                    LevelStrip(overview, onLevelInfo, Modifier.graphicsLayer { alpha = intro.value })
                }
            }
        }
    }
}

@Composable
private fun HeroHeader(navigator: Navigator, modifier: Modifier = Modifier) {
    val c = Rt.colors
    Row(modifier.padding(start = 20.dp, end = 12.dp, top = 14.dp), verticalAlignment = Alignment.Top) {
        // By day the pale page shows in the notch of the frame: the lettering keeps clear of it.
        Column(Modifier.weight(1f).padding(start = if (c.isDark) 0.dp else 18.dp)) {
            // The sky behind it is always a night sky, by day too: the lettering is the bright metal.
            Text(stringResource(R.string.home_eyebrow).uppercase(), style = EyebrowStyle, color = Rt.world.dark.gold, maxLines = 1)
            Text(stringResource(R.string.app_name_short), style = MonumentalStyle.copy(brush = Brush.linearGradient(if (c.isDark) Rt.world.metal else listOf(Rt.world.metal[0], Rt.world.metal[1], Rt.world.metal[0]))), maxLines = 1)
        }
        IconCircleButton(RtIcons.Constellation, stringResource(R.string.universe_explore), onClick = { navigator.universe() }, tint = c.gold, modifier = Modifier.testTag("home_explore"))
        Spacer(Modifier.width(8.dp))
        IconCircleButton(RtIcons.Settings, stringResource(R.string.settings), onClick = navigator::settings)
    }
}

/** "Your universe" — the title that rises while the stars kindle. */
@Composable
private fun IntroTitle(progress: () -> Float, modifier: Modifier = Modifier) {
    val c = Rt.colors
    Column(
        modifier.graphicsLayer {
            val p = progress()
            alpha = (sin(p * PI.toFloat()) * 1.5f).coerceIn(0f, 1f)
            val s = 0.92f + 0.1f * p
            scaleX = s
            scaleY = s
        },
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(stringResource(R.string.universe_title), style = MonumentalStyle.copy(brush = metalBrush(), fontSize = 34.sp), textAlign = TextAlign.Center)
        Text(stringResource(R.string.universe_intro_sub).uppercase(), style = EyebrowStyle, color = c.textSecondary)
    }
}

/** The single star that waits for the first piece. */
@Composable
private fun InvitationStar(modifier: Modifier = Modifier) {
    val clock = LocalCosmicClock.current
    val world = Rt.world
    val fx = Rt.fx
    val label = stringResource(R.string.universe_empty_star)
    Canvas(modifier.semantics { contentDescription = label }) {
        val t = clock.time.value
        val pulse = if (fx.motion) 0.75f + 0.25f * sin(t * 1.3f) else 0.9f
        val ctr = center
        val gold = world.dark.gold
        drawCircle(Brush.radialGradient(listOf(gold.copy(alpha = 0.3f * pulse), Color.Transparent), ctr, size.minDimension / 2), size.minDimension / 2, ctr)
        for (k in 0 until 3) {
            val r = size.minDimension * (0.16f + k * 0.1f) + (if (fx.motion) (t * 8f + k * 14f) % 30f else k * 6f)
            drawCircle(gold.copy(alpha = 0.26f * (1f - k / 3f)), r, ctr, style = Stroke(1.dp.toPx()))
        }
        heroFlare(ctr, 9.dp.toPx(), gold, pulse)
    }
}

/** Level crest, tier and experience on a glass relic. */
@Composable
private fun LevelStrip(overview: Overview, onInfo: () -> Unit, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val level = overview.level
    val xpShown = animatedInt(level.xpIntoLevel.toInt(), 1100)
    Row(modifier.fillMaxWidth().glassRelic(accent = c.gold, alpha = 0.78f).padding(horizontal = 14.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        LevelEmblem(level.level, size = 60.dp, fraction = level.fraction)
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            FitText(stringResource(R.string.level_label).uppercase() + " · " + stringResource(R.string.total_xp, overview.totalXp), EyebrowStyle, c.gold, maxLines = 1)
            FitText(stringResource(level.tier.titleRes), MaterialTheme.typography.titleMedium, c.textPrimary, maxLines = 1, minScale = 0.75f)
            Spacer(Modifier.height(6.dp))
            XpBar(level.fraction, height = 8.dp)
            Spacer(Modifier.height(4.dp))
            Row(Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.xp_progress, xpShown, level.xpForLevel), style = MaterialTheme.typography.labelSmall, color = c.textSecondary, maxLines = 1)
                FitText(
                    stringResource(R.string.xp_to_next, level.xpToNext, level.level + 1), MaterialTheme.typography.labelSmall, c.gold,
                    Modifier.weight(1f).padding(start = 8.dp), maxLines = 2, minScale = 0.8f, textAlign = TextAlign.End,
                )
            }
        }
        IconCircleButton(Icons.Rounded.Info, stringResource(R.string.level_info_title), onInfo, size = 34.dp, filled = false, tint = c.textTertiary)
    }
}

/** An empty sky, an invitation and a way to start. */
@Composable
private fun EmptyUniversePanel(onAdd: () -> Unit, onDemo: () -> Unit, modifier: Modifier = Modifier) {
    val c = Rt.colors
    Column(modifier.fillMaxWidth().glassRelic(accent = c.gold).padding(20.dp).testTag("home_empty"), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(stringResource(R.string.universe_empty_title), style = MonumentalStyle.copy(brush = metalBrush(), fontSize = 24.sp, lineHeight = 30.sp), textAlign = TextAlign.Center)
        Spacer(Modifier.height(8.dp))
        Text(stringResource(R.string.universe_empty_text), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center)
        Spacer(Modifier.height(16.dp))
        GlowButton(stringResource(R.string.action_add_piece), onClick = onAdd, icon = RtIcons.Add)
        Spacer(Modifier.height(10.dp))
        GhostButton(stringResource(R.string.action_load_demo), onClick = onDemo, icon = RtIcons.Sparkle)
    }
}

/** Doors out of the home sky: Music Discovery and the seven worlds. */
@Composable
fun PortalRow(navigator: Navigator, modifier: Modifier = Modifier) {
    val c = Rt.colors
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(stringResource(R.string.portal_eyebrow).uppercase(), style = EyebrowStyle, color = c.textTertiary, modifier = Modifier.padding(start = 4.dp))
        Row(Modifier.height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            PortalCard(
                stringResource(R.string.music_discovery_title), stringResource(R.string.portal_discovery_text), RtIcons.Compass, c.teal,
                Modifier.weight(1f).fillMaxHeight().testTag("portal_discovery"), spin = true,
            ) { navigator.musicDiscovery() }
            PortalCard(
                stringResource(R.string.worlds_title), stringResource(R.string.portal_worlds_text), RtIcons.Universe, c.violet,
                Modifier.weight(1f).fillMaxHeight().testTag("portal_worlds"),
            ) { navigator.worlds() }
        }
        Row(Modifier.height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            PortalCard(
                stringResource(R.string.portal_coach), stringResource(R.string.portal_coach_text), RtIcons.Astrolabe, c.gold,
                Modifier.weight(1f).fillMaxHeight().testTag("portal_coach"),
            ) { navigator.coach() }
            PortalCard(
                stringResource(R.string.portal_chronicle), stringResource(R.string.portal_chronicle_text), RtIcons.Quill, c.teal,
                Modifier.weight(1f).fillMaxHeight().testTag("portal_chronicle"),
            ) { navigator.chronicle() }
        }
    }
}

@Composable
private fun PortalCard(title: String, text: String, icon: ImageVector, accent: Color, modifier: Modifier = Modifier, spin: Boolean = false, onClick: () -> Unit) {
    val c = Rt.colors
    val fx = Rt.fx
    val clock = LocalCosmicClock.current
    Column(modifier.glassRelic(16.dp, accent = accent).clickable(onClick = onClick).padding(14.dp)) {
        Box(
            Modifier.size(46.dp).drawBehind {
                drawCircle(Brush.radialGradient(listOf(accent.copy(alpha = 0.35f), Color.Transparent)), size.minDimension / 2)
                drawCircle(accent.copy(alpha = 0.55f), size.minDimension / 2 - 1.dp.toPx(), style = Stroke(1.dp.toPx()))
            },
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                icon, null, tint = accent,
                modifier = Modifier.size(26.dp).graphicsLayer { rotationZ = if (spin && fx.motion) (clock.time.value * 9f) % 360f else 0f },
            )
        }
        Spacer(Modifier.height(10.dp))
        FitText(title, MaterialTheme.typography.titleSmall.copy(fontFamily = Cinzel, fontWeight = FontWeight.Bold), c.textPrimary, maxLines = 2, minScale = 0.75f)
        Spacer(Modifier.height(4.dp))
        Text(text, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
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
private fun LegendValue(label: String, percent: Int, color: Color) {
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
            stringResource(R.string.action_start_practice), onClick = onPractice, icon = RtIcons.Play,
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
    icon: ImageVector,
    color: Color,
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
