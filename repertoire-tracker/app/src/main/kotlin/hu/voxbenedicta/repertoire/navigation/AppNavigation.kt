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
import androidx.compose.runtime.CompositionLocalProvider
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
import androidx.navigation.compose.composable as destination
import androidx.compose.animation.EnterExitState
import androidx.compose.animation.core.animateFloat
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.navigation.NamedNavArgument
import androidx.navigation.NavBackStackEntry
import androidx.navigation.NavGraphBuilder
import kotlin.math.sign
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.data.session.ActiveSession
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.irz.ActivityKind
import hu.voxbenedicta.repertoire.domain.irz.Perspective
import hu.voxbenedicta.repertoire.domain.irz.WeaveStep
import hu.voxbenedicta.repertoire.feature.atlas.AtlasScreen
import hu.voxbenedicta.repertoire.feature.atlas.IdeaScreen
import hu.voxbenedicta.repertoire.feature.home.HomeScreen
import hu.voxbenedicta.repertoire.feature.journey.JourneyScreen
import hu.voxbenedicta.repertoire.feature.journey.QuestsScreen
import hu.voxbenedicta.repertoire.feature.projects.ProjectScreen
import hu.voxbenedicta.repertoire.feature.projects.ProjectsScreen
import hu.voxbenedicta.repertoire.feature.weave.WeaveScreen
import hu.voxbenedicta.repertoire.feature.work.DeskArgs
import hu.voxbenedicta.repertoire.feature.work.EarTrainingScreen
import hu.voxbenedicta.repertoire.feature.work.WorkWorldScreen
import hu.voxbenedicta.repertoire.feature.work.WorkspaceScreen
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
import hu.voxbenedicta.repertoire.ui.space.LocalSpaceRig
import hu.voxbenedicta.repertoire.ui.space.SpaceRig
import hu.voxbenedicta.repertoire.ui.space.Station
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.unit.sp
import hu.voxbenedicta.repertoire.ui.components.glowPulse
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.cosmos.RelicShape
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.cosmos.metalColor
import hu.voxbenedicta.repertoire.ui.cosmos.ornateFrame
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.NumeralStyle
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
    const val VISIT = "visit"
    // 4.0
    const val CHAIN = "chain/{id}?from={from}&to={to}"
    const val COACH = "coach"
    const val CHRONICLE = "chronicle"
    // 5.1
    const val REST_PAUSE = "rest_pause"
    const val REST_PAUSE_RUN = "rest_pause/run"
    const val REST_PAUSE_STATS = "rest_pause/stats"

    // 6.0
    const val WORK = "work/{id}?side={side}"
    const val DESK = "desk/{id}?material={material}&bar={bar}&from={from}&to={to}&kind={kind}&know={know}&section={section}&level={level}"
    const val EAR = "ear/{id}"
    const val ATLAS = "atlas"
    const val IDEA = "idea/{id}"
    const val WEAVE = "weave?piece={piece}&know={know}"
    const val PROJECTS = "projects"
    const val PROJECT = "project/{id}"
    const val QUESTS = "quests"
    const val JOURNEY = "journey"

    fun desk(id: Long, a: DeskArgs) = "desk/$id?material=${a.materialId ?: -1}&bar=${a.bar ?: -1}&from=${a.range?.first ?: -1}&to=${a.range?.last ?: -1}" +
        "&kind=${a.kind?.name ?: ""}&know=${a.knowledgeId ?: -1}&section=${a.sectionId ?: -1}&level=${a.levelId ?: -1}"

    fun piece(id: Long, practice: Boolean = false) = "piece/$id?practice=$practice"
    fun flow(id: Long, range: IntRange?, origin: SessionOrigin) =
        "flow/$id?from=${range?.first ?: -1}&to=${range?.last ?: -1}&origin=${origin.name}"
    fun editor(id: Long? = null) = if (id == null) "editor" else "editor?id=$id"
}

enum class TopLevel(val route: String, @param:StringRes val label: Int, val icon: ImageVector) {
    HOME(Routes.HOME, R.string.nav_home, RtIcons.Universe),
    REPERTOIRE(Routes.REPERTOIRE, R.string.nav_works, RtIcons.Cards),
    PRACTICE(Routes.PRACTICE, R.string.nav_practice, RtIcons.Metronome),
    ATLAS(Routes.ATLAS, R.string.nav_atlas, RtIcons.Constellation),
    JOURNEY(Routes.JOURNEY, R.string.nav_journey, RtIcons.Crest),
}

/** App-wide navigation actions handed to screens. */
class Navigator(private val nav: NavHostController) {
    fun back() = nav.popBackStack()

    /** The work's world; [practice] goes straight to its bar map with the timer running. */
    fun openPiece(id: Long, practice: Boolean = false) = nav.navigate(if (practice) Routes.piece(id, true) else "work/$id")
    /** One perspective of a work. */
    fun openSide(id: Long, side: Perspective) = nav.navigate("work/$id?side=${side.name}")
    /** The bar map: every bar and transition of a work. */
    fun barMap(id: Long) = nav.navigate(Routes.piece(id)) { launchSingleTop = true }
    /** After a work was deleted: back to the last screen that is not about it. */
    fun leavePiece() {
        val own = setOf(Routes.PIECE, Routes.WORK, Routes.DESK, Routes.EAR, Routes.CARD, Routes.JOURNAL)
        while (nav.currentDestination?.route in own) if (!nav.popBackStack()) break
    }
    fun desk(id: Long, args: DeskArgs = DeskArgs()) = nav.navigate(Routes.desk(id, args))
    fun ear(id: Long) = nav.navigate("ear/$id")
    /** Opens the right place for a step of a thread. */
    fun step(s: WeaveStep) = if (s.kind == ActivityKind.RECOGNISE) ear(s.pieceId) else desk(s.pieceId, DeskArgs(s.materialId, null, s.bars, s.kind, s.knowledgeId, s.sectionId, s.levelId))
    fun idea(id: Long) = nav.navigate("idea/$id")
    /** Today's thread, or one through a chosen work or idea. */
    fun weave(pieceId: Long? = null, knowledgeId: Long? = null) = nav.navigate("weave?piece=${pieceId ?: -1}&know=${knowledgeId ?: -1}")
    fun projects() = nav.navigate(Routes.PROJECTS)
    fun project(id: Long) = nav.navigate("project/$id")
    fun quests() = nav.navigate(Routes.QUESTS)
    fun stats() = nav.navigate(Routes.STATS)
    fun trophies() = nav.navigate(Routes.TROPHIES) { launchSingleTop = true }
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
    fun visit() = nav.navigate(Routes.VISIT)
    /** Guided chaining practice on [range] (0-based bars); null = the piece's return point. */
    fun chain(pieceId: Long, range: IntRange? = null) = nav.navigate("chain/$pieceId?from=${range?.first ?: -1}&to=${range?.last ?: -1}")
    /** The practice assistant. */
    fun coach() = nav.navigate(Routes.COACH)
    /** Records and monthly / yearly summaries. */
    fun chronicle() = nav.navigate(Routes.CHRONICLE)
    /** The Rest-Pause hall (setup, today's cycles, the open cycle). */
    fun restPause() = nav.navigate(Routes.REST_PAUSE) { launchSingleTop = true }
    /** The running Rest-Pause timer. */
    fun restPauseRun() = nav.navigate(Routes.REST_PAUSE_RUN) { launchSingleTop = true }
    /** Rest-Pause analytics. */
    fun restPauseStats() = nav.navigate(Routes.REST_PAUSE_STATS)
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
    container.navigatorForTests = navigator
    val session by container.sessions.active.collectAsStateWithLifecycle()
    val entry by nav.currentBackStackEntryAsState()
    val route = entry?.destination?.route
    val isTopLevel = TopLevel.entries.any { it.route == route }
    val currentPieceArg = entry?.arguments?.getLong("id")
    val showSessionBar = session != null && route != Routes.INTERLEAVE_RUN && route != Routes.FLOW && route != Routes.DESK &&
        !(route == Routes.PIECE && currentPieceArg == session?.currentPieceId)
    // 5.1: an open Rest-Pause sitting keeps a bar of its own everywhere but on its timer.
    val restPause by container.restPause.live.collectAsStateWithLifecycle()
    val showRestPauseBar = !showSessionBar && restPause?.sitting != null && route != Routes.REST_PAUSE_RUN && route != Routes.DESK && route != Routes.REWARD
    val openRestPause by container.openRestPause.collectAsStateWithLifecycle()
    LaunchedEffect(openRestPause) {
        if (openRestPause) {
            container.openRestPause.value = false
            if (container.restPause.live.value?.sitting != null) navigator.restPauseRun() else navigator.restPause()
        }
    }
    val report by container.pendingReport.collectAsStateWithLifecycle()
    LaunchedEffect(report) {
        if (report != null && nav.currentDestination?.route != Routes.REWARD) navigator.reward()
    }

    // 6.1: going somewhere in the app, the viewer travels to another place of the world.
    val rig = remember { SpaceRig() }
    LaunchedEffect(route) { route?.let { rig.station = stationOf(it) } }
    CompositionLocalProvider(LocalSpaceRig provides rig) { GameBackground {
        hu.voxbenedicta.repertoire.feature.work.IncomingHost(navigator)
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
                                                navigator.barMap(s.currentPieceId)
                                            }
                                        },
                                        modifier = if (isTopLevel && !wide) Modifier else Modifier.navigationBarsPadding(),
                                    )
                                }
                            }
                            AnimatedVisibility(showRestPauseBar, enter = expandVertically() + fadeIn(), exit = shrinkVertically() + fadeOut()) {
                                restPause?.let { l ->
                                    RestPauseBar(
                                        l,
                                        onOpen = { navigator.restPauseRun() },
                                        modifier = if (isTopLevel && !wide) Modifier else Modifier.navigationBarsPadding(),
                                    )
                                }
                            }
                            if (isTopLevel && !wide) BottomBar(route, navigator)
                        }
                    },
                ) { padding ->
                    val motion = navMotion()
                    NavHost(
                        navController = nav,
                        startDestination = Routes.HOME,
                        modifier = Modifier.padding(padding),
                        enterTransition = {
                            Passage.between(initialState.destination.route, targetState.destination.route)
                            warpEnter(motion, isLateral(initialState.destination.route, targetState.destination.route), pop = false)
                        },
                        exitTransition = { warpExit(motion, isLateral(initialState.destination.route, targetState.destination.route), pop = false) },
                        popEnterTransition = {
                            Passage.between(initialState.destination.route, targetState.destination.route)
                            warpEnter(motion, isLateral(initialState.destination.route, targetState.destination.route), pop = true)
                        },
                        popExitTransition = { warpExit(motion, isLateral(initialState.destination.route, targetState.destination.route), pop = true) },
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
                            Routes.WORK,
                            arguments = listOf(navArgument("id") { type = NavType.LongType }, navArgument("side") { type = NavType.StringType; defaultValue = "" }),
                        ) { e ->
                            WorkWorldScreen(e.arguments?.getLong("id") ?: 0L, navigator, Perspective.entries.firstOrNull { it.name == e.arguments?.getString("side") })
                        }
                        composable(
                            Routes.DESK,
                            arguments = listOf(navArgument("id") { type = NavType.LongType }, navArgument("kind") { type = NavType.StringType; defaultValue = "" }) +
                                listOf("material", "know", "section", "level").map { n -> navArgument(n) { type = NavType.LongType; defaultValue = -1L } } +
                                listOf("bar", "from", "to").map { n -> navArgument(n) { type = NavType.IntType; defaultValue = -1 } },
                        ) { e ->
                            val a = e.arguments
                            fun long(n: String) = a?.getLong(n)?.takeIf { it >= 0 }
                            val from = a?.getInt("from") ?: -1
                            val to = a?.getInt("to") ?: -1
                            WorkspaceScreen(
                                a?.getLong("id") ?: 0L,
                                DeskArgs(
                                    long("material"), a?.getInt("bar")?.takeIf { it >= 0 }, if (from >= 0 && to >= from) from..to else null,
                                    ActivityKind.entries.firstOrNull { it.name == a?.getString("kind") }, long("know"), long("section"), long("level"),
                                ),
                                navigator,
                            )
                        }
                        composable(Routes.ATLAS) { AtlasScreen(navigator) }
                        composable(Routes.JOURNEY) { JourneyScreen(navigator) }
                        composable(Routes.PROJECTS) { ProjectsScreen(navigator) }
                        composable(Routes.PROJECT, arguments = listOf(navArgument("id") { type = NavType.LongType })) { e -> ProjectScreen(e.arguments?.getLong("id") ?: 0L, navigator) }
                        composable(Routes.QUESTS) { QuestsScreen(navigator) }
                        composable(Routes.IDEA, arguments = listOf(navArgument("id") { type = NavType.LongType })) { e -> IdeaScreen(e.arguments?.getLong("id") ?: 0L, navigator) }
                        composable(Routes.WEAVE, arguments = listOf("piece", "know").map { n -> navArgument(n) { type = NavType.LongType; defaultValue = -1L } }) { e ->
                            WeaveScreen(navigator, e.arguments?.getLong("piece")?.takeIf { it >= 0 }, e.arguments?.getLong("know")?.takeIf { it >= 0 })
                        }
                        composable(Routes.EAR, arguments = listOf(navArgument("id") { type = NavType.LongType })) { e -> EarTrainingScreen(e.arguments?.getLong("id") ?: 0L, navigator) }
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
                        composable(
                            Routes.CHAIN,
                            arguments = listOf(
                                navArgument("id") { type = NavType.LongType },
                                navArgument("from") { type = NavType.IntType; defaultValue = -1 },
                                navArgument("to") { type = NavType.IntType; defaultValue = -1 },
                            ),
                        ) { e ->
                            val a = e.arguments
                            val from = a?.getInt("from") ?: -1
                            val to = a?.getInt("to") ?: -1
                            hu.voxbenedicta.repertoire.feature.chain.ChainPracticeScreen(a?.getLong("id") ?: -1L, if (from >= 0 && to >= from) from..to else null, navigator)
                        }
                        composable(Routes.COACH) { hu.voxbenedicta.repertoire.feature.coach.CoachScreen(navigator) }
                        composable(Routes.CHRONICLE) { hu.voxbenedicta.repertoire.feature.chronicle.ChronicleScreen(navigator) }
                        composable(Routes.REST_PAUSE) { hu.voxbenedicta.repertoire.feature.restpause.RestPauseHubScreen(navigator) }
                        composable(Routes.REST_PAUSE_RUN) { hu.voxbenedicta.repertoire.feature.restpause.RestPauseRunScreen(navigator) }
                        composable(Routes.REST_PAUSE_STATS) { hu.voxbenedicta.repertoire.feature.restpause.RestPauseStatsScreen(navigator) }
                        composable(Routes.WORLDS) { hu.voxbenedicta.repertoire.feature.worlds.WorldGalleryScreen(navigator) }
                        composable(Routes.VISIT) { hu.voxbenedicta.repertoire.feature.worlds.WorldVisitScreen(navigator) }
                        composable(Routes.MUSIC_DISCOVERY, arguments = listOf(navArgument("shelf") { type = NavType.StringType; defaultValue = "" })) { e ->
                            hu.voxbenedicta.repertoire.feature.musicdiscovery.MusicDiscoveryScreen(navigator, e.arguments?.getString("shelf")?.takeIf { it.isNotBlank() })
                        }
                    }
                }
            }
            CelebrationHost(container.celebrations.events)
        }
    } }
}

/** The place of the world each part of the app stands at. */
internal fun stationOf(route: String): Station = when (route) {
    Routes.REPERTOIRE, Routes.MUSIC_DISCOVERY, Routes.DISCOVERY, Routes.COLLECTION, Routes.EDITOR -> Station.WORKS
    Routes.PRACTICE, Routes.INTERLEAVE_SETUP, Routes.CHAIN, Routes.COACH, Routes.REST_PAUSE, Routes.WEAVE -> Station.PRACTICE
    Routes.ATLAS, Routes.IDEA, Routes.EAR -> Station.NETWORK
    Routes.JOURNEY, Routes.STATS, Routes.TROPHIES, Routes.ANALYTICS, Routes.REST_PAUSE_STATS, Routes.CHRONICLE, Routes.MEMORIES, Routes.EXPERIENCES, Routes.QUESTS, Routes.PROJECTS -> Station.PATH
    Routes.PIECE, Routes.WORK, Routes.PROJECT, Routes.CARD, Routes.JOURNAL -> Station.DETAIL
    Routes.DESK, Routes.FLOW, Routes.REST_PAUSE_RUN, Routes.INTERLEAVE_RUN -> Station.FOCUS
    else -> Station.UNIVERSE
}

// ─────────────────────────────── Screen transitions ───────────────────────────────

/** How screens change: a short depth "warp" (cinematic), a soft fade (calm), or nothing. */
private enum class NavMotion { WARP, FADE, NONE }

@Composable
private fun navMotion(): NavMotion = when {
    Rt.fx.motion -> NavMotion.WARP
    Rt.prefs.animations -> NavMotion.FADE
    else -> NavMotion.NONE
}

private val topRoutes: Set<String> = TopLevel.entries.map { it.route }.toSet()

/** Moving between the dock's destinations is lateral: a crossfade, no depth. */
private fun isLateral(from: String?, to: String?): Boolean = from in topRoutes && to in topRoutes

private val WarpEasing = CubicBezierEasing(0.2f, 0f, 0f, 1f)

/** Which way the viewer turns while the screens change: 1 to the right along the dock, −1 to the left, 0 straight on. */
private object Passage {
    var way = 0
    fun between(from: String?, to: String?) {
        val a = TopLevel.entries.indexOfFirst { it.route == from }; val b = TopLevel.entries.indexOfFirst { it.route == to }
        way = if (a < 0 || b < 0) 0 else (b - a).sign
    }
}

/**
 * A destination that stands in the same space as the world behind it: when the viewer turns to
 * another tab, the pages swing by like the walls of a room, hinged at the edge between them.
 */
private fun NavGraphBuilder.composable(route: String, arguments: List<NamedNavArgument> = emptyList(), content: @Composable (NavBackStackEntry) -> Unit) =
    destination(route, arguments) { entry ->
        val turn = if (!Rt.fx.space) null else transition.animateFloat({ tween(380, easing = WarpEasing) }, label = "turn") { s ->
            when (s) { EnterExitState.PreEnter -> 1f; EnterExitState.Visible -> 0f; EnterExitState.PostExit -> -1f }
        }
        if (turn == null) content(entry) else Box(
            Modifier.fillMaxSize().graphicsLayer {
                val f = turn.value * Passage.way
                if (f != 0f) {
                    cameraDistance = 9f * density
                    transformOrigin = TransformOrigin(if (f > 0) 0f else 1f, 0.5f)
                    rotationY = -f * 26f
                    translationX = f * size.width * 0.5f
                }
            },
        ) { content(entry) }
    }

/**
 * Forward: the new screen rises out of the depth while the old one passes by the viewer;
 * back reverses it. ≤ 340 ms in total, so it never slows the musician down.
 */
private fun warpEnter(m: NavMotion, lateral: Boolean, pop: Boolean): EnterTransition = when {
    m == NavMotion.NONE -> EnterTransition.None
    m == NavMotion.FADE -> fadeIn(tween(140))
    lateral -> fadeIn(tween(240, delayMillis = 60))
    else -> fadeIn(tween(240, delayMillis = 50)) + scaleIn(tween(340, easing = WarpEasing), initialScale = if (pop) 1.05f else 0.93f)
}

private fun warpExit(m: NavMotion, lateral: Boolean, pop: Boolean): ExitTransition = when {
    m == NavMotion.NONE -> ExitTransition.None
    m == NavMotion.FADE -> fadeOut(tween(120))
    lateral -> fadeOut(tween(160))
    else -> fadeOut(tween(200)) + scaleOut(tween(320, easing = WarpEasing), targetScale = if (pop) 0.94f else 1.06f)
}

// ─────────────────────────────── The astral dock ───────────────────────────────

/** The floating dock: deep glass, a gilded edge and the world's light gathering above the selected gem. */
@Composable
private fun BottomBar(route: String?, navigator: Navigator) {
    val c = Rt.colors
    val world = Rt.world
    val dockShape = remember { RelicShape(18.dp) }
    val metal = metalColor(world, c.isDark)
    Box(
        Modifier
            .fillMaxWidth()
            .background(Brush.verticalGradient(listOf(Color.Transparent, c.backgroundDeep.copy(alpha = if (c.isDark) 0.88f else 0.6f))))
            .navigationBarsPadding()
            .padding(horizontal = 12.dp, vertical = 8.dp),
    ) {
        Row(
            Modifier
                .fillMaxWidth()
                .testTag("astral_dock")
                .shadow(18.dp, dockShape, ambientColor = Color.Black, spotColor = metal.copy(alpha = 0.35f))
                .clip(dockShape)
                .background(
                    Brush.verticalGradient(
                        if (c.isDark) listOf(c.surfaceHighest.copy(alpha = 0.95f), c.surface.copy(alpha = 0.97f), lerp(c.surface, c.backgroundDeep, 0.6f).copy(alpha = 0.98f))
                        else listOf(c.surface.copy(alpha = 0.97f), c.surfaceRaised.copy(alpha = 0.97f)),
                    ),
                )
                .drawBehind {
                    // Starlight caught along the upper rim of the dock.
                    drawRect(Brush.radialGradient(listOf(metal.copy(alpha = 0.14f * c.glow + 0.03f), Color.Transparent), Offset(size.width / 2, 0f), size.width * 0.6f))
                }
                .ornateFrame(world, c.isDark, 18.dp, emphasis = 0.9f, ornaments = false)
                .padding(horizontal = 10.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.SpaceAround,
        ) {
            val labelStyle = sharedLabelStyle(TopLevel.entries.map { stringResource(it.label) })
            TopLevel.entries.forEach { item ->
                NavItem(item, selected = route == item.route, onClick = { navigator.topLevel(item.route) }, modifier = Modifier.weight(1f), labelStyle = labelStyle)
            }
        }
    }
}

/** The dock as a vertical rail on wide screens. */
@Composable
private fun SideRail(route: String?, navigator: Navigator) {
    val c = Rt.colors
    val metal = metalColor(Rt.world, c.isDark)
    Column(
        Modifier
            .fillMaxHeight()
            .width(96.dp)
            .background(Brush.horizontalGradient(listOf(c.surface.copy(alpha = 0.92f), c.surface.copy(alpha = 0.78f))))
            .drawBehind {
                val x = size.width - 0.5.dp.toPx()
                drawLine(Brush.verticalGradient(listOf(Color.Transparent, metal.copy(alpha = 0.7f), Color.Transparent)), Offset(x, 0f), Offset(x, size.height), strokeWidth = 1.dp.toPx())
            }
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(vertical = 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        TopLevel.entries.forEach { item ->
            NavItem(item, selected = route == item.route, onClick = { navigator.topLevel(item.route) })
        }
    }
}

/**
 * One destination of the dock. The selected one is set in a glowing gem plate with a small
 * star above it that breathes with the cosmic clock.
 */
@Composable
private fun NavItem(item: TopLevel, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier, labelStyle: androidx.compose.ui.text.TextStyle = MaterialTheme.typography.labelSmall) {
    val c = Rt.colors
    val world = Rt.world
    val metal = metalColor(world, c.isDark)
    val bright = if (c.isDark) lerp(world.metal[0], world.metal[1], 0.4f) else metal
    val clock = LocalCosmicClock.current
    val motion = Rt.fx.motion
    val sel by animateFloatAsState(if (selected) 1f else 0f, if (Rt.prefs.animations) tween(260) else tween(0), label = "navSel")
    Column(
        modifier
            .testTag("nav_${item.route}")
            .clip(RoundedCornerShape(16.dp))
            .clickable(role = Role.Tab, onClick = onClick)
            .padding(vertical = 4.dp, horizontal = 2.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(
            Modifier
                .size(width = 56.dp, height = 36.dp)
                .drawWithCache {
                    val w = size.width
                    val h = size.height
                    val inset = 4.dp.toPx()
                    val p = 9.dp.toPx()
                    val plate = Path().apply {
                        moveTo(inset + p, inset); lineTo(w - inset - p, inset); lineTo(w - inset, h / 2); lineTo(w - inset - p, h - inset)
                        lineTo(inset + p, h - inset); lineTo(inset, h / 2); close()
                    }
                    val fill = Brush.verticalGradient(listOf(metal.copy(alpha = 0.34f), metal.copy(alpha = 0.08f)), inset, h - inset)
                    // The little star above the plate (unit size, scaled by the pulse while drawing).
                    val starCenter = Offset(w / 2, inset * 0.5f)
                    val starR = 2.6.dp.toPx()
                    val star = Path().apply {
                        val s = starCenter
                        val r = starR
                        moveTo(s.x, s.y - r); quadraticTo(s.x, s.y, s.x + r, s.y); quadraticTo(s.x, s.y, s.x, s.y + r); quadraticTo(s.x, s.y, s.x - r, s.y); quadraticTo(s.x, s.y, s.x, s.y - r); close()
                    }
                    val rim = Stroke(1.dp.toPx())
                    onDrawBehind {
                        if (sel > 0.01f) {
                            val pulse = if (motion) 0.8f + 0.2f * kotlin.math.sin(clock.time.value * 1.6f) else 0.9f
                            drawCircle(Brush.radialGradient(listOf(metal.copy(alpha = (0.3f * c.glow + 0.08f) * sel * pulse), Color.Transparent), center, w * 0.62f), w * 0.62f, center)
                            drawPath(plate, fill, alpha = sel)
                            drawPath(plate, metal, alpha = 0.85f * sel, style = rim)
                            val k = 0.85f + 0.15f * pulse
                            scale(k, k, starCenter) { drawPath(star, Color.White, alpha = 0.9f * sel) }
                        }
                    }
                },
            contentAlignment = Alignment.Center,
        ) {
            Icon(item.icon, null, tint = lerp(c.textTertiary, bright, sel), modifier = Modifier.size(23.dp))
        }
        Spacer(Modifier.height(2.dp))
        hu.voxbenedicta.repertoire.ui.components.FitText(
            stringResource(item.label), labelStyle, lerp(c.textTertiary, c.textPrimary, sel),
            maxLines = 1, minScale = 0.55f, textAlign = androidx.compose.ui.text.style.TextAlign.Center,
        )
    }
}

/**
 * One shared label size for a full-width row of equal items (the dock, the four sides of a work):
 * with long Hungarian labels and large text all labels shrink together instead of some being cut.
 */
@Composable
fun sharedLabelStyle(labels: List<String>, base: androidx.compose.ui.text.TextStyle = MaterialTheme.typography.labelSmall): androidx.compose.ui.text.TextStyle {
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
    val barShape = remember { RelicShape(14.dp) }
    val world = Rt.world
    Row(
        modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 4.dp)
            .shadow(10.dp, barShape, ambientColor = Color.Black, spotColor = c.teal.copy(alpha = 0.4f))
            .clip(barShape)
            .background(Brush.horizontalGradient(listOf(lerp(c.surfaceHighest, c.teal, 0.16f).copy(alpha = 0.96f), c.surfaceRaised.copy(alpha = 0.96f))))
            .ornateFrame(world, c.isDark, 14.dp, accent = c.teal, emphasis = 0.7f, ornaments = false)
            .clickable(onClick = onOpen)
            .padding(horizontal = 14.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(14.dp).then(if (session.running) Modifier.glowPulse(c.teal, 9.dp, periodSec = 2f) else Modifier), contentAlignment = Alignment.Center) {
            Box(Modifier.size(8.dp).clip(CircleShape).background(if (session.running) c.teal else c.textTertiary))
        }
        Spacer(Modifier.width(8.dp))
        Icon(RtIcons.Hourglass, null, tint = c.teal, modifier = Modifier.size(18.dp))
        Spacer(Modifier.width(6.dp))
        Text(formatClock(session.totalMs(now)), style = NumeralStyle.copy(fontSize = 17.sp, lineHeight = 20.sp), color = c.textPrimary)
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text(
                stringResource(if (session.mode == SessionMode.INTERLEAVING) R.string.session_interleaving else R.string.session_focus).uppercase(),
                style = EyebrowStyle, color = c.teal, maxLines = 1,
            )
            Text(piece?.title ?: "", style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Icon(
            if (session.running) RtIcons.Pause else RtIcons.Play,
            stringResource(if (session.running) R.string.action_pause else R.string.action_resume),
            tint = c.textPrimary,
            modifier = Modifier
                .size(36.dp)
                .clip(CircleShape)
                .clickable { scope.launch { if (session.running) container.sessions.pause() else container.sessions.resume() } }
                .padding(6.dp),
        )
        Icon(
            RtIcons.Stop, stringResource(R.string.action_finish), tint = c.textPrimary,
            modifier = Modifier
                .size(36.dp)
                .clip(CircleShape)
                .clickable { scope.launch { container.finishSession() } }
                .padding(6.dp),
        )
    }
}

/** The bar of an open Rest-Pause sitting: phase colour, time left in the step, the piece; pause / resume in place. */
@Composable
private fun RestPauseBar(live: hu.voxbenedicta.repertoire.data.restpause.RpLive, onOpen: () -> Unit, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val scope = rememberCoroutineScope()
    val overview by container.overview.collectAsStateWithLifecycle()
    val run = live.run
    var now by remember { mutableLongStateOf(container.time.elapsed()) }
    LaunchedEffect(run) {
        now = container.time.elapsed()
        while (run.running) {
            delay(500)
            now = container.time.elapsed()
        }
    }
    val v = remember(run, now) { run.view(now) }
    val step = v.step
    val accent = when (step?.kind) {
        hu.voxbenedicta.repertoire.domain.restpause.RpStepKind.REST -> c.teal
        hu.voxbenedicta.repertoire.domain.restpause.RpStepKind.PIECE_REST -> c.violet
        else -> c.gold
    }
    val piece = overview.pieces.firstOrNull { it.id == v.pieceId }
    val barShape = remember { RelicShape(14.dp) }
    val world = Rt.world
    Row(
        modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 4.dp)
            .shadow(10.dp, barShape, ambientColor = Color.Black, spotColor = accent.copy(alpha = 0.4f))
            .clip(barShape)
            .background(Brush.horizontalGradient(listOf(lerp(c.surfaceHighest, accent, 0.16f).copy(alpha = 0.96f), c.surfaceRaised.copy(alpha = 0.96f))))
            .ornateFrame(world, c.isDark, 14.dp, accent = accent, emphasis = 0.7f, ornaments = false)
            .clickable(onClick = onOpen)
            .testTag("rp_bar")
            .padding(horizontal = 14.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(14.dp).then(if (run.running) Modifier.glowPulse(accent, 9.dp, periodSec = 2f) else Modifier), contentAlignment = Alignment.Center) {
            Box(Modifier.size(8.dp).clip(CircleShape).background(if (run.running) accent else c.textTertiary))
        }
        Spacer(Modifier.width(8.dp))
        Icon(RtIcons.RestPause, null, tint = accent, modifier = Modifier.size(18.dp))
        Spacer(Modifier.width(6.dp))
        Text(
            hu.voxbenedicta.repertoire.domain.restpause.RpFormat.clock(v.remainingMs),
            style = NumeralStyle.copy(fontSize = 17.sp, lineHeight = 20.sp), color = c.textPrimary,
        )
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text(
                stringResource(
                    when {
                        step == null -> R.string.rp_phase_done
                        v.waiting -> R.string.rp_phase_waiting_short
                        !v.running -> R.string.rp_phase_paused
                        step.kind == hu.voxbenedicta.repertoire.domain.restpause.RpStepKind.PRACTICE -> R.string.rp_bar_practice
                        step.kind == hu.voxbenedicta.repertoire.domain.restpause.RpStepKind.REST -> R.string.rp_phase_rest
                        else -> R.string.rp_phase_piece_rest
                    },
                ).uppercase(),
                style = EyebrowStyle, color = accent, maxLines = 1,
            )
            Text(piece?.title ?: "", style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (step != null && !v.waiting) {
            Icon(
                if (run.running) RtIcons.Pause else RtIcons.Play,
                stringResource(if (run.running) R.string.rp_pause else R.string.rp_resume),
                tint = c.textPrimary,
                modifier = Modifier
                    .size(36.dp)
                    .clip(CircleShape)
                    .clickable { scope.launch { if (run.running) container.restPause.pause() else container.resumeRestPause() } }
                    .padding(6.dp),
            )
        }
    }
}
