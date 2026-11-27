package hu.voxbenedicta.lifequest.navigation

import androidx.compose.ui.unit.isSpecified
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.foundation.layout.IntrinsicSize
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
import androidx.compose.material.icons.rounded.AccountTree
import androidx.compose.material.icons.rounded.BarChart
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Timer
import androidx.compose.material.icons.rounded.TrackChanges
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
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
import hu.voxbenedicta.lifequest.AppContainer
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.data.repo.LogOutcome
import hu.voxbenedicta.lifequest.domain.model.LogSource
import hu.voxbenedicta.lifequest.domain.engage.SessionOrigin
import hu.voxbenedicta.lifequest.feature.engage.AnalyticsScreen
import hu.voxbenedicta.lifequest.feature.engage.CollectionScreen
import hu.voxbenedicta.lifequest.feature.engage.DiscoveryScreen
import hu.voxbenedicta.lifequest.feature.engage.ExperiencesScreen
import hu.voxbenedicta.lifequest.feature.engage.MemoriesScreen
import hu.voxbenedicta.lifequest.feature.engage.MyJournalScreen
import hu.voxbenedicta.lifequest.feature.engage.SessionRewardScreen
import hu.voxbenedicta.lifequest.feature.engage.WorldScreen
import hu.voxbenedicta.lifequest.domain.model.QuestKind
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.domain.quest.DuplicateGuard
import hu.voxbenedicta.lifequest.feature.focus.FocusScreen
import hu.voxbenedicta.lifequest.feature.focus.InterleaveSetupScreen
import hu.voxbenedicta.lifequest.feature.home.HomeScreen
import hu.voxbenedicta.lifequest.feature.profile.ProfileScreen
import hu.voxbenedicta.lifequest.feature.projects.ProjectDetailScreen
import hu.voxbenedicta.lifequest.feature.projects.ProjectEditorScreen
import hu.voxbenedicta.lifequest.feature.quests.QuestDetailScreen
import hu.voxbenedicta.lifequest.feature.quests.QuestEditorScreen
import hu.voxbenedicta.lifequest.feature.quests.QuestsScreen
import hu.voxbenedicta.lifequest.feature.settings.SettingsScreen
import hu.voxbenedicta.lifequest.feature.skills.BranchDetailScreen
import hu.voxbenedicta.lifequest.feature.skills.SkillsScreen
import hu.voxbenedicta.lifequest.feature.stats.JournalScreen
import hu.voxbenedicta.lifequest.feature.stats.StatsScreen
import hu.voxbenedicta.lifequest.feature.trophies.TrophiesScreen
import hu.voxbenedicta.lifequest.ui.celebration.CelebrationHost
import hu.voxbenedicta.lifequest.ui.components.GameBackground
import hu.voxbenedicta.lifequest.ui.theme.EyebrowStyle
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.util.formatClock
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

object Routes {
    const val HOME = "home"
    const val QUESTS = "quests"
    const val SKILLS = "skills"
    const val STATS = "stats"
    const val TROPHIES = "trophies"
    const val QUEST = "quest/{id}"
    const val QUEST_EDIT = "questEdit?id={id}&kind={kind}&project={project}&branch={branch}"
    const val PROJECT = "project/{id}"
    const val PROJECT_EDIT = "projectEdit?id={id}"
    const val BRANCH = "branch/{id}"
    const val FOCUS = "focus"
    const val INTERLEAVE = "interleave"
    const val PROFILE = "profile"
    const val SETTINGS = "settings"
    const val JOURNAL = "journal"
    // 2.0
    const val REWARD = "reward"
    const val DISCOVERY = "discovery?surprise={surprise}"
    const val WORLD = "world"
    const val MY_JOURNAL = "myjournal"
    const val EXPERIENCES = "experiences"
    const val COLLECTION = "collection"
    const val MEMORIES = "memories"
    const val ANALYTICS = "analytics"
}

enum class TopLevel(val route: String, @param:StringRes val label: Int, val icon: ImageVector) {
    HOME(Routes.HOME, R.string.nav_home, Icons.Rounded.Explore),
    QUESTS(Routes.QUESTS, R.string.nav_quests, Icons.Rounded.TrackChanges),
    SKILLS(Routes.SKILLS, R.string.nav_skills, Icons.Rounded.AccountTree),
    STATS(Routes.STATS, R.string.nav_stats, Icons.Rounded.BarChart),
    TROPHIES(Routes.TROPHIES, R.string.nav_trophies, Icons.Rounded.EmojiEvents),
}

class Navigator(private val nav: NavHostController) {
    fun back() = nav.popBackStack()
    fun quest(id: Long) = nav.navigate("quest/$id")
    fun editQuest(id: Long? = null, kind: QuestKind? = null, projectId: Long? = null, branchId: Long? = null) =
        nav.navigate("questEdit?id=${id ?: -1}&kind=${kind?.name ?: ""}&project=${projectId ?: -1}&branch=${branchId ?: -1}")
    fun project(id: Long) = nav.navigate("project/$id")
    fun editProject(id: Long? = null) = nav.navigate("projectEdit?id=${id ?: -1}")
    fun branch(id: Long) = nav.navigate("branch/$id")
    fun focus() = nav.navigate(Routes.FOCUS) { launchSingleTop = true }
    fun interleave() = nav.navigate(Routes.INTERLEAVE)
    fun profile() = nav.navigate(Routes.PROFILE)
    fun settings() = nav.navigate(Routes.SETTINGS)
    fun journal() = nav.navigate(Routes.JOURNAL)
    /** Starts Flow mode (the focus timer) for a quest and opens it. */
    fun flow(container: AppContainer, questId: Long, tier: Tier, origin: SessionOrigin = SessionOrigin.SELF) {
        container.startFocus(questId, tier, origin)
        focus()
    }
    fun reward() = nav.navigate(Routes.REWARD) {
        popUpTo(Routes.FOCUS) { inclusive = true }
        launchSingleTop = true
    }
    fun discovery(surprise: Boolean = false) = nav.navigate("discovery?surprise=$surprise")
    fun world() = nav.navigate(Routes.WORLD)
    fun myJournal() = nav.navigate(Routes.MY_JOURNAL)
    fun experiences() = nav.navigate(Routes.EXPERIENCES)
    fun collection() = nav.navigate(Routes.COLLECTION)
    fun memories() = nav.navigate(Routes.MEMORIES)
    fun analytics() = nav.navigate(Routes.ANALYTICS)
    /** Leaves the reward screen for [route]. */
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

/**
 * Central completion flow: logs, and when the duplicate guard asks, shows one gentle
 * confirmation dialog for the whole app.
 */
class Completer(private val container: AppContainer, private val scope: CoroutineScope) {
    data class Pending(val questId: Long, val tier: Tier, val amount: Double?, val seconds: Long, val source: LogSource, val verdict: DuplicateGuard.Verdict, val origin: SessionOrigin = SessionOrigin.SELF)

    var pending by mutableStateOf<Pending?>(null)
        private set
    var blocked by mutableStateOf(false)

    fun complete(questId: Long, tier: Tier, amount: Double? = null, seconds: Long = 0, source: LogSource = LogSource.QUEST, origin: SessionOrigin = SessionOrigin.SELF) {
        scope.launch {
            when (val o = container.complete(questId, tier, amount, seconds, source, origin = origin)) {
                is LogOutcome.NeedsConfirmation -> pending = Pending(questId, tier, amount, seconds, source, o.verdict, origin)
                LogOutcome.Blocked -> blocked = true
                is LogOutcome.Logged -> {}
            }
        }
    }

    fun confirm() {
        val p = pending ?: return
        pending = null
        scope.launch { container.complete(p.questId, p.tier, p.amount, p.seconds, p.source, force = true, origin = p.origin) }
    }

    fun dismiss() { pending = null; blocked = false }
}

val LocalCompleter = staticCompositionLocalOf<Completer> { error("Completer missing") }

@Composable
fun AppRoot() {
    val nav = rememberNavController()
    val navigator = remember(nav) { Navigator(nav) }
    val container = LocalAppContainer.current
    val scope = rememberCoroutineScope()
    val completer = remember(container) { Completer(container, scope) }
    val focus by container.focus.state.collectAsStateWithLifecycle()
    val entry by nav.currentBackStackEntryAsState()
    val route = entry?.destination?.route
    val isTop = TopLevel.entries.any { it.route == route }
    val report by container.pendingReport.collectAsStateWithLifecycle()
    LaunchedEffect(report) {
        if (report != null && nav.currentDestination?.route != Routes.REWARD) navigator.reward()
    }

    CompositionLocalProvider(LocalCompleter provides completer) {
        GameBackground {
            BoxWithConstraints(Modifier.fillMaxSize()) {
                val wide = maxWidth >= 600.dp
                Row(Modifier.fillMaxSize()) {
                    if (wide && isTop) SideRail(route, navigator)
                    Scaffold(
                        modifier = Modifier.weight(1f),
                        containerColor = Color.Transparent,
                        contentWindowInsets = WindowInsets(0, 0, 0, 0),
                        bottomBar = {
                            Column {
                                AnimatedVisibility(focus != null && route != Routes.FOCUS && route != Routes.REWARD, enter = expandVertically() + fadeIn(), exit = shrinkVertically() + fadeOut()) {
                                    FocusBar(onOpen = navigator::focus, modifier = if (isTop && !wide) Modifier else Modifier.navigationBarsPadding())
                                }
                                if (isTop && !wide) BottomBar(route, navigator)
                            }
                        },
                    ) { padding ->
                        NavHost(
                            nav, startDestination = Routes.HOME, modifier = Modifier.padding(padding),
                            enterTransition = { fadeIn(tween(200)) }, exitTransition = { fadeOut(tween(150)) },
                        ) {
                            composable(Routes.HOME) { HomeScreen(navigator) }
                            composable(Routes.QUESTS) { QuestsScreen(navigator) }
                            composable(Routes.SKILLS) { SkillsScreen(navigator) }
                            composable(Routes.STATS) { StatsScreen(navigator) }
                            composable(Routes.TROPHIES) { TrophiesScreen(navigator) }
                            composable(Routes.QUEST, listOf(navArgument("id") { type = NavType.LongType })) {
                                QuestDetailScreen(it.arguments?.getLong("id") ?: 0, navigator)
                            }
                            composable(
                                Routes.QUEST_EDIT,
                                listOf(
                                    navArgument("id") { type = NavType.LongType; defaultValue = -1L },
                                    navArgument("kind") { type = NavType.StringType; defaultValue = "" },
                                    navArgument("project") { type = NavType.LongType; defaultValue = -1L },
                                    navArgument("branch") { type = NavType.LongType; defaultValue = -1L },
                                ),
                            ) {
                                val a = it.arguments
                                QuestEditorScreen(
                                    questId = a?.getLong("id")?.takeIf { v -> v > 0 },
                                    initialKind = a?.getString("kind")?.takeIf { k -> k.isNotBlank() }?.let { k -> QuestKind.valueOf(k) },
                                    projectId = a?.getLong("project")?.takeIf { v -> v > 0 },
                                    branchId = a?.getLong("branch")?.takeIf { v -> v > 0 },
                                    navigator = navigator,
                                )
                            }
                            composable(Routes.PROJECT, listOf(navArgument("id") { type = NavType.LongType })) {
                                ProjectDetailScreen(it.arguments?.getLong("id") ?: 0, navigator)
                            }
                            composable(Routes.PROJECT_EDIT, listOf(navArgument("id") { type = NavType.LongType; defaultValue = -1L })) {
                                ProjectEditorScreen(it.arguments?.getLong("id")?.takeIf { v -> v > 0 }, navigator)
                            }
                            composable(Routes.BRANCH, listOf(navArgument("id") { type = NavType.LongType })) {
                                BranchDetailScreen(it.arguments?.getLong("id") ?: 0, navigator)
                            }
                            composable(Routes.FOCUS) { FocusScreen(navigator) }
                            composable(Routes.INTERLEAVE) { InterleaveSetupScreen(navigator) }
                            composable(Routes.PROFILE) { ProfileScreen(navigator) }
                            composable(Routes.SETTINGS) { SettingsScreen(navigator) }
                            composable(Routes.JOURNAL) { JournalScreen(navigator) }
                            composable(Routes.REWARD) { SessionRewardScreen(navigator) }
                            composable(Routes.DISCOVERY, listOf(navArgument("surprise") { type = NavType.BoolType; defaultValue = false })) {
                                DiscoveryScreen(navigator, surpriseOnOpen = it.arguments?.getBoolean("surprise") ?: false)
                            }
                            composable(Routes.WORLD) { WorldScreen(navigator) }
                            composable(Routes.MY_JOURNAL) { MyJournalScreen(navigator) }
                            composable(Routes.EXPERIENCES) { ExperiencesScreen(navigator) }
                            composable(Routes.COLLECTION) { CollectionScreen(navigator) }
                            composable(Routes.MEMORIES) { MemoriesScreen(navigator) }
                            composable(Routes.ANALYTICS) { AnalyticsScreen(navigator) }
                        }
                    }
                }
                UndoBar(Modifier.align(Alignment.BottomCenter).padding(bottom = if (isTop && !wide) 96.dp else 24.dp))
                CompletionDialogs(completer)
                CelebrationHost(container.celebrations.events)
            }
        }
    }
}

@Composable
fun CompletionDialogs(completer: Completer) {
    val p = completer.pending
    if (p != null) {
        AlertDialog(
            onDismissRequest = completer::dismiss,
            title = { Text(stringResource(R.string.dup_title)) },
            text = { Text(stringResource(if (p.verdict == DuplicateGuard.Verdict.JUST_LOGGED) R.string.dup_just_logged else R.string.dup_already_today)) },
            confirmButton = { TextButton(onClick = completer::confirm) { Text(stringResource(R.string.dup_confirm)) } },
            dismissButton = { TextButton(onClick = completer::dismiss) { Text(stringResource(R.string.cancel)) } },
        )
    }
    if (completer.blocked) {
        AlertDialog(
            onDismissRequest = completer::dismiss,
            title = { Text(stringResource(R.string.dup_done_title)) },
            text = { Text(stringResource(R.string.dup_done_text)) },
            confirmButton = { TextButton(onClick = completer::dismiss) { Text(stringResource(R.string.ok)) } },
        )
    }
}

/** "Logged · +15 XP  Undo" — correcting an accidental tap is one touch away. */
@Composable
private fun UndoBar(modifier: Modifier) {
    val container = LocalAppContainer.current
    val last by container.lastLogged.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val c = Rt.colors
    LaunchedEffect(last?.log?.id) {
        if (last != null) { delay(5000); container.lastLogged.value = null }
    }
    AnimatedVisibility(last != null, modifier = modifier, enter = fadeIn() + expandVertically(), exit = fadeOut() + shrinkVertically()) {
        val l = last ?: return@AnimatedVisibility
        Row(
            Modifier.padding(horizontal = 16.dp).clip(RoundedCornerShape(18.dp)).background(c.surfaceHighest)
                .border(1.dp, c.outlineStrong, RoundedCornerShape(18.dp)).padding(start = 16.dp, end = 6.dp, top = 4.dp, bottom = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(stringResource(R.string.logged_xp, l.log.title, l.log.xp), style = MaterialTheme.typography.bodyMedium, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
            TextButton(onClick = {
                container.lastLogged.value = null
                scope.launch { container.repo.deleteLog(l.log.id) }
            }) { Text(stringResource(R.string.action_undo), color = c.gold) }
        }
    }
}

@Composable
private fun BottomBar(route: String?, navigator: Navigator) {
    val c = Rt.colors
    Box(
        Modifier.fillMaxWidth().background(Brush.verticalGradient(listOf(Color.Transparent, c.backgroundDeep.copy(alpha = 0.9f))))
            .navigationBarsPadding().padding(horizontal = 12.dp, vertical = 8.dp),
    ) {
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            // One shared label size: long Hungarian labels with large text shrink together.
            val base = MaterialTheme.typography.labelSmall
            val labels = TopLevel.entries.map { stringResource(it.label) }
            val measurer = androidx.compose.ui.text.rememberTextMeasurer()
            val itemPx = with(androidx.compose.ui.platform.LocalDensity.current) { ((maxWidth - 8.dp) / TopLevel.entries.size - 4.dp).toPx() }
            val labelStyle = remember(labels, itemPx, base) {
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
            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(26.dp))
                    .background(Brush.verticalGradient(listOf(c.surfaceHighest.copy(alpha = 0.96f), c.surfaceRaised.copy(alpha = 0.96f))))
                    .border(1.dp, c.outlineStrong.copy(alpha = 0.7f), RoundedCornerShape(26.dp)).padding(horizontal = 4.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.SpaceAround,
            ) {
                TopLevel.entries.forEach { NavItem(it, route == it.route, { navigator.topLevel(it.route) }, Modifier.weight(1f), labelStyle) }
            }
        }
    }
}

@Composable
private fun SideRail(route: String?, navigator: Navigator) {
    val c = Rt.colors
    Column(
        Modifier.fillMaxHeight().width(96.dp).background(c.surface.copy(alpha = 0.8f)).statusBarsPadding().navigationBarsPadding().padding(vertical = 24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) { TopLevel.entries.forEach { NavItem(it, route == it.route, { navigator.topLevel(it.route) }) } }
}

@Composable
private fun NavItem(item: TopLevel, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier, labelStyle: androidx.compose.ui.text.TextStyle = MaterialTheme.typography.labelSmall) {
    val c = Rt.colors
    Column(
        modifier.testTag("nav_${item.route}").clip(RoundedCornerShape(18.dp)).clickable(role = Role.Tab, onClick = onClick).padding(vertical = 6.dp, horizontal = 2.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(
            Modifier.size(width = 52.dp, height = 32.dp).clip(RoundedCornerShape(16.dp))
                .drawBehind {
                    if (selected) drawRect(Brush.radialGradient(listOf(c.gold.copy(alpha = 0.35f * c.glow + 0.1f), Color.Transparent), center = Offset(size.width / 2, size.height / 2), radius = size.width * 0.7f))
                }
                .then(if (selected) Modifier.border(1.dp, c.gold.copy(alpha = 0.6f), RoundedCornerShape(16.dp)) else Modifier),
            contentAlignment = Alignment.Center,
        ) { Icon(item.icon, null, tint = if (selected) c.gold else c.textTertiary, modifier = Modifier.size(22.dp)) }
        Spacer(Modifier.height(3.dp))
        hu.voxbenedicta.lifequest.ui.components.FitText(stringResource(item.label), labelStyle, if (selected) c.textPrimary else c.textTertiary, maxLines = 1, minScale = 0.55f, textAlign = TextAlign.Center)
    }
}

@Composable
private fun FocusBar(onOpen: () -> Unit, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val s by container.focus.state.collectAsStateWithLifecycle()
    val state by container.state.collectAsStateWithLifecycle()
    val session = s ?: return
    var now by remember { mutableLongStateOf(container.time.elapsed()) }
    LaunchedEffect(session.running) {
        while (session.running) { now = container.time.elapsed(); delay(500) }
        now = container.time.elapsed()
    }
    val quest = session.currentQuestId?.let { state.questById[it] }
    Row(
        modifier.fillMaxWidth().testTag("focus_bar").padding(horizontal = 12.dp, vertical = 4.dp).clip(RoundedCornerShape(20.dp))
            .background(Brush.horizontalGradient(listOf(c.teal.copy(alpha = 0.22f), c.surfaceHighest)))
            .border(1.dp, c.teal.copy(alpha = 0.5f), RoundedCornerShape(20.dp)).clickable(onClick = onOpen).padding(horizontal = 14.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(10.dp).clip(CircleShape).background(if (session.running) c.teal else c.textTertiary))
        Spacer(Modifier.width(10.dp))
        Icon(Icons.Rounded.Timer, null, tint = c.teal, modifier = Modifier.size(18.dp))
        Spacer(Modifier.width(6.dp))
        Text(formatClock(session.totalMs(now)), style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text(stringResource(if (session.isInterleaving) R.string.interleave_title else R.string.focus_title).uppercase(), style = EyebrowStyle, color = c.teal, maxLines = 1)
            Text(quest?.title ?: stringResource(R.string.focus_break), style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Icon(
            if (session.running) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
            stringResource(if (session.running) R.string.action_pause else R.string.action_resume),
            tint = c.textPrimary,
            modifier = Modifier.size(36.dp).clip(CircleShape).clickable { if (session.running) container.focus.pause() else container.focus.resume() }.padding(6.dp),
        )
    }
}
