package hu.voxbenedicta.repertoire.navigation

import androidx.compose.ui.unit.isSpecified
import androidx.annotation.StringRes
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.BarChart
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.LibraryMusic
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material.icons.rounded.Timer
import androidx.compose.material.icons.rounded.TrackChanges
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.data.session.ActiveSession
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.feature.home.HomeScreen
import hu.voxbenedicta.repertoire.feature.piece.PieceScreen
import hu.voxbenedicta.repertoire.feature.practice.InterleaveRunScreen
import hu.voxbenedicta.repertoire.feature.practice.InterleaveSetupScreen
import hu.voxbenedicta.repertoire.feature.practice.PracticeScreen
import hu.voxbenedicta.repertoire.domain.engage.SessionOrigin
import hu.voxbenedicta.repertoire.feature.engage.AnalyticsScreen
import hu.voxbenedicta.repertoire.feature.engage.CollectionScreen
import hu.voxbenedicta.repertoire.feature.engage.DiscoveryScreen
import hu.voxbenedicta.repertoire.feature.engage.ExperiencesScreen
import hu.voxbenedicta.repertoire.feature.engage.FlowScreen
import hu.voxbenedicta.repertoire.feature.engage.JournalScreen
import hu.voxbenedicta.repertoire.feature.engage.MemoriesScreen
import hu.voxbenedicta.repertoire.feature.engage.SessionRewardScreen
import hu.voxbenedicta.repertoire.feature.engage.WorldScreen
import hu.voxbenedicta.repertoire.feature.repertoire.PieceEditorScreen
import hu.voxbenedicta.repertoire.feature.repertoire.RepertoireScreen
import hu.voxbenedicta.repertoire.feature.settings.SettingsScreen
import hu.voxbenedicta.repertoire.feature.stats.StatsScreen
import hu.voxbenedicta.repertoire.feature.trophies.TrophiesScreen
import hu.voxbenedicta.repertoire.ui.celebration.CelebrationHost
import hu.voxbenedicta.repertoire.ui.components.GameBackground
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.formatClock
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

object Routes {
    const val HOME = "home"
    const val REPERTOIRE = "repertoire"
    const val PRACTICE = "practice"
    const val STATS = "stats"
    const val TROPHIES = "trophies"
    const val PIECE = "piece/{id}?practice={practice}"
    const val EDITOR = "editor?id={id}"
    const val INTERLEAVE_SETUP = "interleave/setup"
    const val INTERLEAVE_RUN = "interleave/run"
    const val SETTINGS = "settings"
    const val FLOW = "flow/{id}?from={from}&to={to}&origin={origin}"
    const val REWARD = "reward"
    const val DISCOVERY = "discovery?surprise={surprise}"
    const val WORLD = "world"
    const val JOURNAL = "journal/{id}"
    const val EXPERIENCES = "experiences"
    const val COLLECTION = "collection"
    const val MEMORIES = "memories"
    const val ANALYTICS = "analytics"
    // 3.0
    const val MUSIC_DISCOVERY = "music_discovery?shelf={shelf}"
    const val UNIVERSE = "universe?focus={focus}"
    const val CARD = "card/{id}"
    const val WORLDS = "worlds"

    fun piece(id: Long, practice: Boolean = false) = "piece/$id?practice=$practice"
    fun flow(id: Long, range: IntRange?, origin: SessionOrigin) =
        "flow/$id?from=${range?.first ?: -1}&to=${range?.last ?: -1}&origin=${origin.name}"
    fun editor(id: Long? = null) = if (id == null) "editor" else "editor?id=$id"
}

enum class TopLevel(val route: String, @param:StringRes val label: Int, val icon: ImageVector) {
    HOME(Routes.HOME, R.string.nav_home, Icons.Rounded.Home),
    REPERTOIRE(Routes.REPERTOIRE, R.string.nav_repertoire, Icons.Rounded.LibraryMusic),
    PRACTICE(Routes.PRACTICE, R.string.nav_practice, Icons.Rounded.TrackChanges),
    STATS(Routes.STATS, R.string.nav_stats, Icons.Rounded.BarChart),
    TROPHIES(Routes.TROPHIES, R.string.nav_trophies, Icons.Rounded.EmojiEvents),
}

/** App-wide navigation actions handed to screens. */
class Navigator(private val nav: NavHostController) {
    fun back() = nav.popBackStack()
    fun openPiece(id: Long, practice: Boolean = false) = nav.navigate(Routes.piece(id, practice))
    fun editPiece(id: Long?) = nav.navigate(Routes.editor(id))
    fun interleaveSetup() = nav.navigate(Routes.INTERLEAVE_SETUP)
    fun interleaveRun() = nav.navigate(Routes.INTERLEAVE_RUN) {
        popUpTo(Routes.INTERLEAVE_SETUP) { inclusive = true }
    }
    fun settings() = nav.navigate(Routes.SETTINGS)
    fun flow(pieceId: Long, range: IntRange? = null, origin: SessionOrigin = SessionOrigin.SELF) = nav.navigate(Routes.flow(pieceId, range, origin))
    fun reward() = nav.navigate(Routes.REWARD) { launchSingleTop = true }
    fun discovery(surprise: Boolean = false) = nav.navigate("discovery?surprise=$surprise")
    fun world() = nav.navigate(Routes.WORLD)
    fun journal(pieceId: Long) = nav.navigate("journal/$pieceId")
    fun experiences() = nav.navigate(Routes.EXPERIENCES)
    fun collection() = nav.navigate(Routes.COLLECTION)
    fun memories() = nav.navigate(Routes.MEMORIES)
    fun analytics() = nav.navigate(Routes.ANALYTICS)
    /** Music Discovery (IMSLP); [shelf] = DiscoveryShelf name or null. */
    fun musicDiscovery(shelf: String? = null) = nav.navigate("music_discovery?shelf=${shelf ?: ""}")
    /** Full-screen star universe; [focusPieceId] flies to that constellation. */
    fun universe(focusPieceId: Long? = null) = nav.navigate("universe?focus=${focusPieceId ?: -1}")
    /** A piece's legendary art card, full screen. */
    fun card(pieceId: Long) = nav.navigate("card/$pieceId")
    /** The seven worlds gallery (themes). */
    fun worlds() = nav.navigate(Routes.WORLDS)
    /** Leaves the reward screen (and a finished Flow screen) for [route]. */
    fun afterReward(route: String = Routes.HOME) = nav.navigate(route) {
        popUpTo(nav.graph.findStartDestination().id) { saveState = route != Routes.HOME }
        launchSingleTop = true
    }
    fun topLevel(route: String) = nav.navigate(route) {
        popUpTo(nav.graph.findStartDestination().id) { saveState = true }
        launchSingleTop = true
        restoreState = true
    }
}

@Composable
fun AppRoot() {
    val nav = rememberNavController()
    val navigator = remember(nav) { Navigator(nav) }
    val container = LocalAppContainer.current
    val session by container.sessions.active.collectAsStateWithLifecycle()
    val entry by nav.currentBackStackEntryAsState()
    val route = entry?.destination?.route
    val isTopLevel = TopLevel.entries.any { it.route == route }
    val currentPieceArg = entry?.arguments?.getLong("id")
    val showSessionBar = session != null && route != Routes.INTERLEAVE_RUN && route != Routes.FLOW &&
        !(route == Routes.PIECE && currentPieceArg == session?.currentPieceId)
    val report by container.pendingReport.collectAsStateWithLifecycle()
    LaunchedEffect(report) {
        if (report != null && nav.currentDestination?.route != Routes.REWARD) navigator.reward()
    }

    GameBackground {
        BoxWithConstraints(Modifier.fillMaxSize()) {
            val wide = maxWidth >= 600.dp
            Row(Modifier.fillMaxSize()) {
                if (wide && isTopLevel) SideRail(route, navigator)
                Scaffold(
                    modifier = Modifier.weight(1f),
                    containerColor = Color.Transparent,
                    contentWindowInsets = WindowInsets(0, 0, 0, 0),
                    bottomBar = {
                        Column {
                            AnimatedVisibility(showSessionBar, enter = expandVertically() + fadeIn(), exit = shrinkVertically() + fadeOut()) {
                                session?.let { s ->
                                    SessionBar(
                                        s,
                                        onOpen = {
                                            if (s.mode == SessionMode.INTERLEAVING && s.interleaving != null) {
                                                nav.navigate(Routes.INTERLEAVE_RUN)
                                            } else if (s.mode == SessionMode.FLOW) {
                                                navigator.flow(s.currentPieceId, s.focusRange, s.origin)
                                            } else {
                                                navigator.openPiece(s.currentPieceId)
                                            }
                                        },
                                        modifier = if (isTopLevel && !wide) Modifier else Modifier.navigationBarsPadding(),
                                    )
                                }
                            }
                            if (isTopLevel && !wide) BottomBar(route, navigator)
                        }
                    },
                ) { padding ->
                    NavHost(
                        navController = nav,
                        startDestination = Routes.HOME,
                        modifier = Modifier.padding(padding),
                        enterTransition = { fadeIn(tween(220)) },
                        exitTransition = { fadeOut(tween(160)) },
                    ) {
                        composable(Routes.HOME) { HomeScreen(navigator) }
                        composable(Routes.REPERTOIRE) { RepertoireScreen(navigator) }
                        composable(Routes.PRACTICE) { PracticeScreen(navigator) }
                        composable(Routes.STATS) { StatsScreen(navigator) }
                        composable(Routes.TROPHIES) { TrophiesScreen(navigator) }
                        composable(
                            Routes.PIECE,
                            arguments = listOf(
                                navArgument("id") { type = NavType.LongType },
                                navArgument("practice") { type = NavType.BoolType; defaultValue = false },
                            ),
                        ) { e ->
                            PieceScreen(
                                pieceId = e.arguments?.getLong("id") ?: 0L,
                                startPractice = e.arguments?.getBoolean("practice") ?: false,
                                navigator = navigator,
                            )
                        }
                        composable(
                            Routes.EDITOR,
                            arguments = listOf(navArgument("id") { type = NavType.LongType; defaultValue = -1L }),
                        ) { e ->
                            PieceEditorScreen(pieceId = e.arguments?.getLong("id")?.takeIf { it > 0 }, navigator = navigator)
                        }
                        composable(Routes.INTERLEAVE_SETUP) { InterleaveSetupScreen(navigator) }
                        composable(Routes.INTERLEAVE_RUN) { InterleaveRunScreen(navigator) }
                        composable(Routes.SETTINGS) { SettingsScreen(navigator) }
                        composable(
                            Routes.FLOW,
                            arguments = listOf(
                                navArgument("id") { type = NavType.LongType },
                                navArgument("from") { type = NavType.IntType; defaultValue = -1 },
                                navArgument("to") { type = NavType.IntType; defaultValue = -1 },
                                navArgument("origin") { type = NavType.StringType; defaultValue = SessionOrigin.SELF.name },
                            ),
                        ) { e ->
                            val a = e.arguments
                            val from = a?.getInt("from") ?: -1
                            val to = a?.getInt("to") ?: -1
                            FlowScreen(
                                pieceId = a?.getLong("id") ?: 0L,
                                initialRange = if (from >= 0 && to >= from) from..to else null,
                                origin = SessionOrigin.parse(a?.getString("origin")),
                                navigator = navigator,
                            )
                        }
                        composable(Routes.REWARD) { SessionRewardScreen(navigator) }
                        composable(Routes.DISCOVERY, arguments = listOf(navArgument("surprise") { type = NavType.BoolType; defaultValue = false })) { e ->
                            DiscoveryScreen(navigator, surpriseOnOpen = e.arguments?.getBoolean("surprise") ?: false)
                        }
                        composable(Routes.WORLD) { WorldScreen(navigator) }
                        composable(Routes.JOURNAL, arguments = listOf(navArgument("id") { type = NavType.LongType })) { e ->
                            JournalScreen(e.arguments?.getLong("id") ?: 0L, navigator)
                        }
                        composable(Routes.EXPERIENCES) { ExperiencesScreen(navigator) }
                        composable(Routes.COLLECTION) { CollectionScreen(navigator) }
                        composable(Routes.MEMORIES) { MemoriesScreen(navigator) }
                        composable(Routes.ANALYTICS) { AnalyticsScreen(navigator) }
                        composable(Routes.UNIVERSE, arguments = listOf(navArgument("focus") { type = NavType.LongType; defaultValue = -1L })) { e ->
                            hu.voxbenedicta.repertoire.feature.universe.UniverseExplorerScreen(navigator, e.arguments?.getLong("focus")?.takeIf { it >= 0 })
                        }
                        composable(Routes.CARD, arguments = listOf(navArgument("id") { type = NavType.LongType })) { e ->
                            hu.voxbenedicta.repertoire.feature.cards.CardDetailScreen(navigator, e.arguments?.getLong("id") ?: -1L)
                        }
                        composable(Routes.WORLDS) { hu.voxbenedicta.repertoire.feature.worlds.WorldGalleryScreen(navigator) }
                        composable(Routes.MUSIC_DISCOVERY, arguments = listOf(navArgument("shelf") { type = NavType.StringType; defaultValue = "" })) { e ->
                            hu.voxbenedicta.repertoire.feature.musicdiscovery.MusicDiscoveryScreen(navigator, e.arguments?.getString("shelf")?.takeIf { it.isNotBlank() })
                        }
                    }
                }
            }
            CelebrationHost(container.celebrations.events)
        }
    }
}

@Composable
private fun BottomBar(route: String?, navigator: Navigator) {
    val c = Rt.colors
    Box(
        Modifier
            .fillMaxWidth()
            .background(Brush.verticalGradient(listOf(Color.Transparent, c.backgroundDeep.copy(alpha = 0.9f))))
            .navigationBarsPadding()
            .padding(horizontal = 12.dp, vertical = 8.dp),
    ) {
        Row(
            Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(26.dp))
                .background(Brush.verticalGradient(listOf(c.surfaceHighest.copy(alpha = 0.96f), c.surfaceRaised.copy(alpha = 0.96f))))
                .border(1.dp, c.outlineStrong.copy(alpha = 0.7f), RoundedCornerShape(26.dp))
                .padding(horizontal = 4.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.SpaceAround,
        ) {
            val labelStyle = sharedLabelStyle(TopLevel.entries.map { stringResource(it.label) })
            TopLevel.entries.forEach { item ->
                NavItem(item, selected = route == item.route, onClick = { navigator.topLevel(item.route) }, modifier = Modifier.weight(1f), labelStyle = labelStyle)
            }
        }
    }
}

@Composable
private fun SideRail(route: String?, navigator: Navigator) {
    val c = Rt.colors
    Column(
        Modifier
            .fillMaxHeight()
            .width(92.dp)
            .background(c.surface.copy(alpha = 0.8f))
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(vertical = 24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        TopLevel.entries.forEach { item ->
            NavItem(item, selected = route == item.route, onClick = { navigator.topLevel(item.route) })
        }
    }
}

@Composable
private fun NavItem(item: TopLevel, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier, labelStyle: androidx.compose.ui.text.TextStyle = MaterialTheme.typography.labelSmall) {
    val c = Rt.colors
    Column(
        modifier
            .testTag("nav_${item.route}")
            .clip(RoundedCornerShape(18.dp))
            .clickable(role = Role.Tab, onClick = onClick)
            .padding(vertical = 6.dp, horizontal = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(
            Modifier
                .size(width = 52.dp, height = 32.dp)
                .clip(RoundedCornerShape(16.dp))
                .drawBehind {
                    if (selected) {
                        drawRect(Brush.radialGradient(listOf(c.gold.copy(alpha = 0.35f * c.glow + 0.1f), Color.Transparent), center = Offset(size.width / 2, size.height / 2), radius = size.width * 0.7f))
                    }
                }
                .then(if (selected) Modifier.border(1.dp, c.gold.copy(alpha = 0.6f), RoundedCornerShape(16.dp)) else Modifier),
            contentAlignment = Alignment.Center,
        ) {
            Icon(item.icon, null, tint = if (selected) c.gold else c.textTertiary, modifier = Modifier.size(22.dp))
        }
        Spacer(Modifier.height(3.dp))
        hu.voxbenedicta.repertoire.ui.components.FitText(
            stringResource(item.label), labelStyle, if (selected) c.textPrimary else c.textTertiary,
            maxLines = 1, minScale = 0.55f, textAlign = androidx.compose.ui.text.style.TextAlign.Center,
        )
    }
}

/**
 * One shared label size for the bottom bar: with long Hungarian labels and large text all
 * labels shrink together instead of some being cut.
 */
@Composable
private fun sharedLabelStyle(labels: List<String>): androidx.compose.ui.text.TextStyle {
    val base = MaterialTheme.typography.labelSmall
    val measurer = androidx.compose.ui.text.rememberTextMeasurer()
    val width = androidx.compose.ui.platform.LocalWindowInfo.current.containerSize.width
    val density = androidx.compose.ui.platform.LocalDensity.current
    // Bar: 12dp side padding + 4dp inner padding; each item has 4dp horizontal padding.
    val itemPx = with(density) { ((width.toDp() - 32.dp) / labels.size.coerceAtLeast(1) - 8.dp).toPx() }
    return remember(labels, itemPx, base) {
        val scale = labels.minOf { l ->
            val w = measurer.measure(l, base, softWrap = false, maxLines = 1).size.width.coerceAtLeast(1)
            (itemPx / w).coerceAtMost(1f)
        }.coerceAtLeast(0.55f)
        if (scale >= 1f) base else base.copy(
            fontSize = base.fontSize * scale,
            lineHeight = if (base.lineHeight.isSpecified) base.lineHeight * scale else base.lineHeight,
            letterSpacing = if (base.letterSpacing.isSpecified) base.letterSpacing * scale else base.letterSpacing,
        )
    }
}

/** Live practice timer strip, visible from anywhere in the app. */
@Composable
private fun SessionBar(session: ActiveSession, onOpen: () -> Unit, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val scope = rememberCoroutineScope()
    val overview by container.overview.collectAsStateWithLifecycle()
    var now by remember { mutableLongStateOf(container.time.elapsed()) }
    LaunchedEffect(session.running) {
        while (session.running) {
            now = container.time.elapsed()
            delay(500)
        }
        now = container.time.elapsed()
    }
    val piece = overview.pieces.firstOrNull { it.id == session.currentPieceId }
    Row(
        modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 4.dp)
            .clip(RoundedCornerShape(20.dp))
            .background(Brush.horizontalGradient(listOf(c.teal.copy(alpha = 0.22f), c.surfaceHighest)))
            .border(1.dp, c.teal.copy(alpha = 0.5f), RoundedCornerShape(20.dp))
            .clickable(onClick = onOpen)
            .padding(horizontal = 14.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(10.dp).clip(CircleShape).background(if (session.running) c.teal else c.textTertiary))
        Spacer(Modifier.width(10.dp))
        Icon(Icons.Rounded.Timer, null, tint = c.teal, modifier = Modifier.size(18.dp))
        Spacer(Modifier.width(6.dp))
        Text(formatClock(session.totalMs(now)), style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text(
                stringResource(if (session.mode == SessionMode.INTERLEAVING) R.string.session_interleaving else R.string.session_focus).uppercase(),
                style = EyebrowStyle, color = c.teal, maxLines = 1,
            )
            Text(piece?.title ?: "", style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Icon(
            if (session.running) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
            stringResource(if (session.running) R.string.action_pause else R.string.action_resume),
            tint = c.textPrimary,
            modifier = Modifier
                .size(36.dp)
                .clip(CircleShape)
                .clickable { scope.launch { if (session.running) container.sessions.pause() else container.sessions.resume() } }
                .padding(6.dp),
        )
        Icon(
            Icons.Rounded.Stop, stringResource(R.string.action_finish), tint = c.textPrimary,
            modifier = Modifier
                .size(36.dp)
                .clip(CircleShape)
                .clickable { scope.launch { container.finishSession() } }
                .padding(6.dp),
        )
    }
}
