package hu.voxbenedicta.repertoire.feature.weave

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.DayContext
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.engage.Energy
import hu.voxbenedicta.repertoire.domain.irz.Perspective
import hu.voxbenedicta.repertoire.domain.irz.WeaveStep
import hu.voxbenedicta.repertoire.domain.irz.Weaver
import hu.voxbenedicta.repertoire.feature.engage.labelRes
import hu.voxbenedicta.repertoire.feature.work.StepCard
import hu.voxbenedicta.repertoire.feature.work.WorkScope
import hu.voxbenedicta.repertoire.feature.work.rememberWorks
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.EmptyState
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.RelicPanel
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.irz.QuietNote
import hu.voxbenedicta.repertoire.ui.irz.color
import hu.voxbenedicta.repertoire.ui.irz.icon
import hu.voxbenedicta.repertoire.ui.irz.labelRes
import hu.voxbenedicta.repertoire.ui.theme.Rt
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

@Composable
private fun today(): DayContext {
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    val ctx by container.dayContext.collectAsStateWithLifecycle()
    val day = overview.todayDate.toEpochDay()
    return if (ctx.epochDay == day) ctx else DayContext(epochDay = day)
}

/** Keeps the musician's arrangement while the wish stays the same, also when coming back from the desk. */
@Composable
private fun rememberThread(wish: ThreadWish, works: List<WorkScope>): Thread? {
    val container = LocalAppContainer.current
    val kept by container.threads.all.collectAsStateWithLifecycle()
    val data by container.irzData.collectAsStateWithLifecycle()
    LaunchedEffect(wish, works.isNotEmpty()) {
        if (works.isNotEmpty() && container.threads[wish] == null) container.threads.keep(withContext(Dispatchers.Default) { Thread.of(wish, works.map { it.weaveWork() }, data.net) })
    }
    return kept[wish]
}

/** Today's thread: one work, one idea in it, and playing, listening, improvising and writing around it. */
@Composable
fun WeaveScreen(navigator: Navigator, pieceId: Long?, knowledgeId: Long?) {
    val container = LocalAppContainer.current
    val c = Rt.colors
    val data by container.irzData.collectAsStateWithLifecycle()
    val overview by container.overview.collectAsStateWithLifecycle()
    val works = rememberWorks()
    val day = today()
    var round by rememberSaveable { mutableIntStateOf(0) }
    val thread = rememberThread(ThreadWish(day.epochDay, pieceId, knowledgeId, day.copy(setAsideKeys = emptySet()), round), works)
    val weave = thread?.weave
    val work = works.firstOrNull { it.id == weave?.pieceId }

    Column(Modifier.fillMaxSize()) {
        DetailTopBar(stringResource(R.string.thread_title), { navigator.back() }, subtitle = knowledgeId?.let { data.net.find(it)?.name })
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).testTag("thread_screen").padding(16.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            DayWish(day) { container.dayContext.value = it }
            if (thread != null && (weave == null || work == null) || overview.loaded && overview.activePieces.isEmpty()) {
                EmptyState(RtIcons.Flow, stringResource(R.string.thread_empty_title), stringResource(R.string.thread_empty_text))
                return@Column
            }
            if (thread == null || weave == null || work == null) return@Column
            // Other works that would also make sense today.
            if (thread.offered.size > 1) Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                thread.offered.forEachIndexed { i, w -> RtChip(works.firstOrNull { it.id == w.pieceId }?.piece?.title ?: return@forEachIndexed, i == thread.chosen, { container.threads.keep(thread.choose(i)) }, modifier = Modifier.testTag("thread_choice_$i")) }
                if (works.size > 3) RtChip(stringResource(R.string.thread_others), false, { round++ }, color = c.teal)
            }
            RelicPanel(Modifier.fillMaxWidth(), accent = c.teal) {
                EyebrowLine(stringResource(weave.phase.labelRes), color = c.teal)
                Text(work.piece.title, style = MaterialTheme.typography.headlineSmall, color = c.textPrimary, modifier = Modifier.testTag("thread_work"))
                Text(work.piece.composer, style = MaterialTheme.typography.bodyMedium, color = c.textSecondary)
                weave.knowledgeId?.let { id -> data.net.find(id) }?.let { k ->
                    Spacer(Modifier.size(8.dp))
                    RtChip(k.name, false, { navigator.idea(k.id) }, color = k.type.color(c), icon = k.type.icon)
                }
                if (weave.reasons.isNotEmpty()) Text(weave.reasons.map { stringResource(it.labelRes) }.joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = c.textTertiary, modifier = Modifier.padding(top = 8.dp))
            }
            if (thread.steps.isEmpty()) QuietNote(stringResource(R.string.thread_all_left_out))
            Column(Modifier.fillMaxWidth()) {
                thread.steps.forEachIndexed { i, s ->
                    val home = works.firstOrNull { it.id == s.pieceId } ?: work
                    ThreadStep(
                        home, s, foreign = s.pieceId != work.id, first = i == 0, last = i == thread.steps.lastIndex, done = Thread.done(s, data.activities, day.epochDay),
                        alternatives = { Weaver.alternatives(s, home.weaveWork(), thread.wish.input(emptyList(), data.net), thread.steps).take(4) },
                        onOpen = { navigator.step(s) }, onMove = { by -> container.threads.keep(thread.move(s, by)) },
                        onSwap = { container.threads.keep(thread.swap(s, it)) }, onLeave = { container.threads.keep(thread.without(s)) },
                    )
                }
            }
            QuietNote(stringResource(R.string.thread_note))
            GhostButton(stringResource(R.string.thread_restore), { container.threads.keep(thread.choose(thread.chosen)) }, Modifier.fillMaxWidth(), compact = true, enabled = thread.steps != weave.steps)
        }
    }
}

@Composable
private fun ThreadStep(
    work: WorkScope, s: WeaveStep, foreign: Boolean, first: Boolean, last: Boolean, done: Boolean, alternatives: () -> List<WeaveStep>,
    onOpen: () -> Unit, onMove: (Int) -> Unit, onSwap: (WeaveStep) -> Unit, onLeave: () -> Unit,
) {
    val c = Rt.colors
    val color = s.kind.perspective.color(c)
    var menu by remember { mutableStateOf(false) }
    Row(
        Modifier.fillMaxWidth().drawBehind {
            // The thread itself, running through every step.
            val x = 13.dp.toPx()
            drawLine(Brush.verticalGradient(listOf(color.copy(alpha = 0.75f), color.copy(alpha = 0.35f))), Offset(x, if (first) 26.dp.toPx() else 0f), Offset(x, if (last) 26.dp.toPx() else size.height), 2.dp.toPx(), StrokeCap.Round)
        },
    ) {
        Box(Modifier.padding(top = 14.dp).size(26.dp).clip(CircleShape).background(if (done) color else c.background).border(2.dp, color, CircleShape), contentAlignment = Alignment.Center) {
            if (done) Icon(Icons.Rounded.Check, stringResource(R.string.thread_done), tint = c.background, modifier = Modifier.size(16.dp))
        }
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f).padding(bottom = 12.dp)) {
            if (foreign) Text(work.piece.title, style = MaterialTheme.typography.labelLarge, color = c.gold, modifier = Modifier.padding(bottom = 4.dp), maxLines = 1, overflow = TextOverflow.Ellipsis)
            StepCard(work, s, reasons = true, onClick = onOpen, menu = {
                IconCircleButton(Icons.Rounded.MoreVert, stringResource(R.string.more_options), { menu = true }, Modifier.testTag("step_menu_${s.kind.name}"), size = 40.dp, filled = false)
                DropdownMenu(menu, { menu = false }) {
                    val other = remember(s) { alternatives() }
                    other.forEach { a -> DropdownMenuItem({ Text(stringResource(R.string.thread_instead, stringResource(a.kind.labelRes))) }, { menu = false; onSwap(a) }, leadingIcon = { Icon(a.kind.icon, null, tint = a.kind.perspective.color(c)) }) }
                    if (!first) DropdownMenuItem({ Text(stringResource(R.string.thread_earlier)) }, { menu = false; onMove(-1) })
                    if (!last) DropdownMenuItem({ Text(stringResource(R.string.thread_later)) }, { menu = false; onMove(1) })
                    DropdownMenuItem({ Text(stringResource(R.string.thread_leave_out)) }, { menu = false; onLeave() })
                }
            })
        }
    }
}

/** How much energy, how much time, and what the musician longs for. All of it may stay open. */
@Composable
fun DayWish(day: DayContext, modifier: Modifier = Modifier, onChange: (DayContext) -> Unit) {
    val c = Rt.colors
    var energy by remember { mutableStateOf(false) }
    var time by remember { mutableStateOf(false) }
    FlowRow(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Box {
            RtChip(day.energy?.let { stringResource(it.labelRes) } ?: stringResource(R.string.energy_any), day.energy != null, { energy = true }, color = c.teal, icon = Icons.Rounded.Bolt, modifier = Modifier.testTag("wish_energy"))
            DropdownMenu(energy, { energy = false }) {
                (listOf(null) + Energy.entries).forEach { e -> DropdownMenuItem({ Text(stringResource(e?.labelRes ?: R.string.energy_any)) }, { energy = false; onChange(day.copy(energy = e)) }) }
            }
        }
        Box {
            RtChip(day.minutes?.let { stringResource(R.string.time_minutes, it) } ?: stringResource(R.string.time_any), day.minutes != null, { time = true }, color = c.violet, icon = Icons.Rounded.Schedule, modifier = Modifier.testTag("wish_time"))
            DropdownMenu(time, { time = false }) {
                (listOf(null) + listOf(5, 10, 15, 30, 60)).forEach { m -> DropdownMenuItem({ Text(m?.let { stringResource(R.string.time_minutes, it) } ?: stringResource(R.string.time_any)) }, { time = false; onChange(day.copy(minutes = m)) }) }
            }
        }
        Perspective.entries.forEach { p -> RtChip(stringResource(p.labelRes), day.leaning == p, { onChange(day.copy(leaning = if (day.leaning == p) null else p)) }, color = p.color(c), icon = p.icon, modifier = Modifier.testTag("wish_${p.name}")) }
    }
}

/** The thread in one glance, for the practice tab and the home screen. */
@Composable
fun ThreadCard(navigator: Navigator, modifier: Modifier = Modifier) {
    val container = LocalAppContainer.current
    val c = Rt.colors
    val data by container.irzData.collectAsStateWithLifecycle()
    val works = rememberWorks()
    val day = today()
    val thread = rememberThread(ThreadWish(day.epochDay, null, null, day.copy(setAsideKeys = emptySet())), works) ?: return
    val weave = thread.weave ?: return
    val work = works.firstOrNull { it.id == weave.pieceId } ?: return
    RelicPanel(modifier.fillMaxWidth().testTag("thread_card"), accent = c.teal, emphasis = 1.1f) {
        EyebrowLine(stringResource(R.string.thread_title), color = c.teal)
        Text(work.piece.title, style = MaterialTheme.typography.titleLarge, color = c.textPrimary, maxLines = 2, overflow = TextOverflow.Ellipsis)
        Text((listOfNotNull(work.piece.composer, weave.knowledgeId?.let { data.net.find(it)?.name })).joinToString(" · "), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Row(Modifier.padding(vertical = 12.dp).horizontalScroll(rememberScrollState()), verticalAlignment = Alignment.CenterVertically) {
            thread.steps.forEachIndexed { i, s ->
                val color = s.kind.perspective.color(c)
                val done = Thread.done(s, data.activities, day.epochDay)
                if (i > 0) Box(Modifier.width(18.dp).drawBehind { drawLine(color.copy(alpha = 0.6f), Offset(0f, center.y), Offset(size.width, center.y), 2.dp.toPx(), StrokeCap.Round) })
                Box(Modifier.size(38.dp).clip(CircleShape).background(color.copy(alpha = if (done) 0.45f else 0.14f)).border(1.4.dp, color, CircleShape).clickable { navigator.step(s) }, contentAlignment = Alignment.Center) {
                    Icon(s.kind.icon, stringResource(s.kind.labelRes), tint = if (done) c.textPrimary else color, modifier = Modifier.size(20.dp))
                }
            }
        }
        GlowButton(stringResource(R.string.thread_open), { navigator.weave(thread.wish.pieceId, thread.wish.knowledgeId) }, Modifier.fillMaxWidth().testTag("thread_open"), color = c.teal, icon = RtIcons.Flow)
    }
}
