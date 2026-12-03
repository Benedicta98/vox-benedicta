package hu.voxbenedicta.lifequest.feature.skills

import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Archive
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.SwapVert
import androidx.compose.material.icons.rounded.Unarchive
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import hu.voxbenedicta.lifequest.ui.theme.nameRes
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.lifequest.LifeState
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.model.SkillBranch
import hu.voxbenedicta.lifequest.domain.model.SubSkill
import hu.voxbenedicta.lifequest.domain.stats.LifeStats
import hu.voxbenedicta.lifequest.domain.stats.Period
import hu.voxbenedicta.lifequest.domain.xp.LevelCurve
import hu.voxbenedicta.lifequest.feature.quests.QuestCard
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.ui.charts.ChartSeries
import hu.voxbenedicta.lifequest.ui.charts.ColumnChart
import hu.voxbenedicta.lifequest.ui.components.DetailTopBar
import hu.voxbenedicta.lifequest.ui.components.GhostButton
import hu.voxbenedicta.lifequest.ui.components.GlowButton
import hu.voxbenedicta.lifequest.ui.components.HexBadge
import hu.voxbenedicta.lifequest.ui.components.IconCircleButton
import hu.voxbenedicta.lifequest.ui.components.LayeredCard
import hu.voxbenedicta.lifequest.ui.components.ProgressRing
import hu.voxbenedicta.lifequest.ui.components.ScreenTitle
import hu.voxbenedicta.lifequest.ui.components.StatTile
import hu.voxbenedicta.lifequest.ui.components.XpBar
import hu.voxbenedicta.lifequest.ui.theme.BRANCH_HUES
import hu.voxbenedicta.lifequest.ui.theme.EyebrowStyle
import hu.voxbenedicta.lifequest.ui.theme.IconCatalog
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.util.formatDayShort
import hu.voxbenedicta.lifequest.util.formatDuration
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

@Composable
fun SkillsScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    var reorder by rememberSaveable { mutableStateOf(false) }
    var editing by remember { mutableStateOf<SkillBranch?>(null) }
    val active = state.branches.filter { !it.archived }
    val archived = state.branches.filter { it.archived }

    LazyVerticalGrid(
        GridCells.Adaptive(160.dp), Modifier.fillMaxSize().testTag("skills_grid"),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item(span = { GridItemSpan(maxLineSpan) }) {
            ScreenTitle(stringResource(R.string.nav_skills), eyebrow = stringResource(R.string.skills_eyebrow), contentPadding = PaddingValues(start = 4.dp, top = 12.dp, bottom = 4.dp)) {
                IconCircleButton(Icons.Rounded.SwapVert, stringResource(R.string.reorder), { reorder = !reorder }, tint = if (reorder) c.gold else c.textPrimary)
            }
        }
        item(span = { GridItemSpan(maxLineSpan) }) {
            Text(stringResource(R.string.skills_text), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
        }
        items(active, key = { it.id }) { b ->
            BranchCard(b, state, onOpen = { navigator.branch(b.id) }, reorder = reorder,
                onMove = { delta ->
                    val ids = active.map { it.id }.toMutableList()
                    val i = ids.indexOf(b.id); val j = (i + delta).coerceIn(0, ids.lastIndex)
                    if (i != j) { ids.removeAt(i); ids.add(j, b.id); scope.launch { container.repo.reorderBranches(ids + archived.map { it.id }) } }
                })
        }
        item(span = { GridItemSpan(maxLineSpan) }) {
            // A lazy grid item stacks its children like a Box: keep the button and the realms in a column.
            Column {
                GhostButton(stringResource(R.string.new_branch), onClick = { editing = SkillBranch(name = "", iconKey = "star", hue = BRANCH_HUES.random()) }, icon = Icons.Rounded.Add, modifier = Modifier.fillMaxWidth())
                RealmSuggestions(state.branches)
            }
        }
        if (archived.isNotEmpty()) {
            item(span = { GridItemSpan(maxLineSpan) }) { Text(stringResource(R.string.archived).uppercase(), style = EyebrowStyle, color = c.textTertiary) }
            items(archived, key = { "a${it.id}" }) { b -> BranchCard(b, state, onOpen = { navigator.branch(b.id) }, reorder = false, onMove = {}) }
        }
    }
    editing?.let { b -> BranchEditDialog(b, onDismiss = { editing = null }, onSave = { nb -> editing = null; scope.launch { container.repo.saveBranch(nb) } }) }
}

@Composable
private fun BranchCard(b: SkillBranch, state: LifeState, onOpen: () -> Unit, reorder: Boolean, onMove: (Int) -> Unit) {
    val c = Rt.colors
    val col = c.branchColor(b.hue)
    val lvl = state.progress.branchLevel(b.id)
    LayeredCard(Modifier.fillMaxWidth(), accent = col, onClick = onOpen, contentPadding = PaddingValues(14.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            ProgressRing(lvl.fraction, size = 58.dp, stroke = 5.dp, color = col) {
                HexBadge(IconCatalog.of(b.iconKey), col, size = 36.dp, dim = b.archived)
            }
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.level_n, lvl.level), style = MaterialTheme.typography.labelLarge, color = col)
                Text("${lvl.totalXp} XP", style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
            }
        }
        Spacer(Modifier.height(8.dp))
        Text(b.name, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 2, overflow = TextOverflow.Ellipsis)
        if (reorder) {
            Row {
                IconCircleButton(Icons.Rounded.KeyboardArrowUp, stringResource(R.string.move_up), { onMove(-1) }, size = 36.dp)
                Spacer(Modifier.width(8.dp))
                IconCircleButton(Icons.Rounded.KeyboardArrowDown, stringResource(R.string.move_down), { onMove(1) }, size = 36.dp)
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun BranchEditDialog(b: SkillBranch, onDismiss: () -> Unit, onSave: (SkillBranch) -> Unit) {
    val c = Rt.colors
    var name by remember { mutableStateOf(b.name) }
    var hue by remember { mutableStateOf(b.hue) }
    var icon by remember { mutableStateOf(b.iconKey) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(if (b.id == 0L) R.string.new_branch else R.string.edit_branch)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(name, { name = it.take(40) }, label = { Text(stringResource(R.string.field_name)) }, singleLine = true)
                Text(stringResource(R.string.field_color), style = MaterialTheme.typography.labelMedium)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    BRANCH_HUES.forEach { h ->
                        Box(
                            Modifier.size(34.dp).clip(CircleShape).background(c.branchColor(h))
                                .border(if (hue == h) 3.dp else 0.dp, if (hue == h) c.textPrimary else Color.Transparent, CircleShape)
                                .clickable(role = Role.RadioButton) { hue = h },
                        )
                    }
                }
                Text(stringResource(R.string.field_icon), style = MaterialTheme.typography.labelMedium)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    IconCatalog.icons.forEach { (key, ic) -> IconCircleButton(ic, key, { icon = key }, size = 38.dp, tint = if (icon == key) c.branchColor(hue) else c.textTertiary, filled = icon == key) }
                }
            }
        },
        confirmButton = { TextButton(enabled = name.isNotBlank(), onClick = { onSave(b.copy(name = name.trim(), hue = hue, iconKey = icon)) }) { Text(stringResource(R.string.action_save)) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.cancel)) } },
    )
}

@Composable
fun BranchDetailScreen(branchId: Long, navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val b = state.branchById[branchId]
    var menu by remember { mutableStateOf(false) }
    var editing by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    var subEdit by remember { mutableStateOf<SubSkill?>(null) }
    if (b == null) { Box(Modifier.fillMaxSize()); return }
    val col = c.branchColor(b.hue)
    val lvl = state.progress.branchLevel(b.id)
    val subs = state.subskills.filter { it.branchId == b.id }
    val quests = state.quests.filter { it.branchId == b.id && !it.archived }
    val logs = remember(state.logs, branchId) { state.logs.filter { it.branchId == branchId } }
    val weeks = remember(logs, state.today) { LifeStats.buckets(logs, Period.WEEK, state.today, 8) }

    Column(Modifier.fillMaxSize()) {
        DetailTopBar(b.name, onBack = { navigator.back() }, subtitle = stringResource(R.string.skill_branch)) {
            IconCircleButton(Icons.Rounded.Edit, stringResource(R.string.action_edit), { editing = true })
            Box {
                IconCircleButton(Icons.Rounded.MoreVert, stringResource(R.string.more_options), { menu = true })
                DropdownMenu(menu, onDismissRequest = { menu = false }) {
                    DropdownMenuItem(
                        text = { Text(stringResource(if (b.archived) R.string.action_unarchive else R.string.action_archive)) },
                        leadingIcon = { Icon(if (b.archived) Icons.Rounded.Unarchive else Icons.Rounded.Archive, null) },
                        onClick = { menu = false; scope.launch { container.repo.saveBranch(b.copy(archived = !b.archived)) } },
                    )
                    DropdownMenuItem(text = { Text(stringResource(R.string.action_delete)) }, leadingIcon = { Icon(Icons.Rounded.Delete, null) }, onClick = { menu = false; confirmDelete = true })
                }
            }
        }
        LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item {
                LayeredCard(Modifier.fillMaxWidth(), accent = col) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        HexBadge(IconCatalog.of(b.iconKey), col, size = 76.dp)
                        Spacer(Modifier.width(14.dp))
                        Column(Modifier.weight(1f)) {
                            Text(stringResource(R.string.level_n, lvl.level), style = MaterialTheme.typography.headlineMedium, color = c.textPrimary)
                            Text(stringResource(R.string.branch_xp, lvl.totalXp, lvl.xpToNext), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    XpBar(lvl.fraction)
                    Spacer(Modifier.height(10.dp))
                    Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        StatTile(logs.size.toString(), stringResource(R.string.activities), Modifier.weight(1f).fillMaxHeight(), accent = col)
                        StatTile(formatDuration(logs.sumOf { it.durationSeconds }), stringResource(R.string.time_spent), Modifier.weight(1f).fillMaxHeight(), accent = c.teal)
                    }
                }
            }
            item { SkillTree(b, subs, state, onSub = { subEdit = it }) }
            item { BranchMilestones(lvl.level, col) }
            item {
                LayeredCard(Modifier.fillMaxWidth(), elevation = 4.dp) {
                    Text(stringResource(R.string.branch_weekly_xp), style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                    Spacer(Modifier.height(8.dp))
                    ColumnChart(listOf(ChartSeries("XP", col, weeks.map { it.xp.toFloat() })), weeks.map { formatDayShort(it.startDay) }, Modifier.fillMaxWidth().height(160.dp))
                }
            }
            if (quests.isNotEmpty()) {
                item { Text(stringResource(R.string.branch_quests).uppercase(), style = EyebrowStyle, color = col) }
                items(quests, key = { it.id }) { q -> QuestCard(q, state, onOpen = { navigator.quest(q.id) }, compact = true) }
            }
            item { GhostButton(stringResource(R.string.new_quest_here), onClick = { navigator.editQuest(branchId = b.id) }, icon = Icons.Rounded.Add, modifier = Modifier.fillMaxWidth()) }
        }
    }
    if (editing) BranchEditDialog(b, onDismiss = { editing = false }, onSave = { nb -> editing = false; scope.launch { container.repo.saveBranch(nb) } })
    subEdit?.let { s ->
        var name by remember(s.id) { mutableStateOf(s.name) }
        AlertDialog(
            onDismissRequest = { subEdit = null },
            title = { Text(stringResource(if (s.id == 0L) R.string.new_subskill else R.string.edit_subskill)) },
            text = { OutlinedTextField(name, { name = it.take(40) }, label = { Text(stringResource(R.string.field_name)) }, singleLine = true) },
            confirmButton = { TextButton(enabled = name.isNotBlank(), onClick = { subEdit = null; scope.launch { container.repo.saveSubskill(s.copy(name = name.trim())) } }) { Text(stringResource(R.string.action_save)) } },
            dismissButton = {
                Row {
                    if (s.id != 0L) TextButton(onClick = { subEdit = null; scope.launch { container.repo.deleteSubskill(s.id) } }) { Text(stringResource(R.string.action_delete), color = c.danger) }
                    TextButton(onClick = { subEdit = null }) { Text(stringResource(R.string.cancel)) }
                }
            },
        )
    }
    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text(stringResource(R.string.delete_branch_title)) },
            text = { Text(stringResource(R.string.delete_branch_text)) },
            confirmButton = { TextButton(onClick = { confirmDelete = false; container.appScope.launch { container.repo.deleteBranch(b.id) }; navigator.back() }) { Text(stringResource(R.string.action_delete), color = c.danger) } },
            dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text(stringResource(R.string.cancel)) } },
        )
    }
}

/** RPG skill tree: the area core with its sub-skills branching out, each with its own level. */
@Composable
private fun SkillTree(b: SkillBranch, subs: List<SubSkill>, state: LifeState, onSub: (SubSkill) -> Unit) {
    val c = Rt.colors
    val col = c.branchColor(b.hue)
    LayeredCard(Modifier.fillMaxWidth(), accent = col, contentPadding = PaddingValues(12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(stringResource(R.string.skill_tree).uppercase(), style = EyebrowStyle, color = col, modifier = Modifier.weight(1f))
            TextButton(onClick = { onSub(SubSkill(branchId = b.id, name = "", sortOrder = subs.size)) }) { Text(stringResource(R.string.add_subskill)) }
        }
        val rows = (subs.size + 2) / 3
        val treeHeight = 110.dp + 104.dp * rows.coerceAtLeast(1)
        BoxWithConstraints(Modifier.fillMaxWidth().height(treeHeight)) {
            val density = LocalDensity.current
            val w = with(density) { maxWidth.toPx() }
            val core = Offset(w / 2, with(density) { 46.dp.toPx() })
            fun pos(i: Int): Offset {
                val row = i / 3
                val inRow = minOf(3, subs.size - row * 3)
                val col3 = i % 3
                val x = w * (col3 + 0.5f + (3 - inRow) / 2f) / 3f
                val y = with(density) { (130.dp + 104.dp * row).toPx() }
                return Offset(x, y)
            }
            Canvas(Modifier.fillMaxSize()) {
                subs.forEachIndexed { i, s ->
                    val p = pos(i)
                    val xp = state.progress.subskillXp[s.id] ?: 0
                    val lit = xp > 0
                    val parent = if (i < 3) core else pos(i - 3)
                    drawLine(if (lit) col else c.outlineStrong, parent, p, strokeWidth = (if (lit) 3f else 1.5f).dp.toPx(), cap = StrokeCap.Round)
                    if (lit) drawCircle(Brush.radialGradient(listOf(col.copy(alpha = 0.35f * c.glow), Color.Transparent), center = p, radius = 40.dp.toPx()), 40.dp.toPx(), p)
                }
            }
            Box(Modifier.offset { IntOffset((core.x - with(density) { 32.dp.toPx() }).roundToInt(), (core.y - with(density) { 32.dp.toPx() }).roundToInt()) }) {
                HexBadge(IconCatalog.of(b.iconKey), col, size = 64.dp)
            }
            subs.forEachIndexed { i, s ->
                val p = pos(i)
                val lvl = LevelCurve.SUBSKILL.levelFor(state.progress.subskillXp[s.id] ?: 0)
                val lit = lvl.totalXp > 0
                val nodeW = 104.dp
                Column(
                    Modifier.offset { IntOffset((p.x - with(density) { nodeW.toPx() } / 2).roundToInt(), (p.y - with(density) { 22.dp.toPx() }).roundToInt()) }
                        .width(nodeW).clip(RoundedCornerShape(12.dp)).clickable(role = Role.Button) { onSub(s) },
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    ProgressRing(lvl.fraction, size = 44.dp, stroke = 4.dp, color = if (lit) col else c.textTertiary) {
                        Text("${lvl.level}", style = MaterialTheme.typography.titleSmall, color = if (lit) c.textPrimary else c.textTertiary)
                    }
                    Text(s.name, style = MaterialTheme.typography.labelSmall, color = if (lit) c.textPrimary else c.textSecondary, maxLines = 2, textAlign = TextAlign.Center, overflow = TextOverflow.Ellipsis)
                }
            }
        }
    }
}

/** Area level milestones: 2 · 5 · 10 · 15 · 20 · 30 · 50. */
@Composable
private fun BranchMilestones(level: Int, col: Color) {
    val c = Rt.colors
    val steps = listOf(2, 5, 10, 15, 20, 30, 50)
    LayeredCard(Modifier.fillMaxWidth(), elevation = 2.dp) {
        Text(stringResource(R.string.milestones).uppercase(), style = EyebrowStyle, color = col)
        Spacer(Modifier.height(8.dp))
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            steps.forEach { s ->
                val done = level >= s
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(Modifier.size(30.dp).clip(CircleShape).background(if (done) col else c.surfaceHighest).border(1.dp, if (done) Color.White.copy(alpha = 0.6f) else c.outline, CircleShape), contentAlignment = Alignment.Center) {
                        Text("$s", style = MaterialTheme.typography.labelSmall, color = if (done) Color.White else c.textTertiary)
                    }
                }
            }
        }
    }
}

/** 3.0: realms the life does not have yet — one tap adds a realm with its sub-skills. */
@Composable
private fun RealmSuggestions(branches: List<SkillBranch>) {
    val c = Rt.colors
    val container = hu.voxbenedicta.lifequest.LocalAppContainer.current
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    val have = branches.filter { !it.archived }.mapNotNull { it.template }.toSet()
    val missing = hu.voxbenedicta.lifequest.domain.defaults.DefaultContent.ALL_REALMS.filter { it.template !in have }
    if (missing.isEmpty()) return
    hu.voxbenedicta.lifequest.ui.components.RelicPanel(Modifier.fillMaxWidth().padding(top = 12.dp).testTag("realm_suggestions")) {
        hu.voxbenedicta.lifequest.ui.components.EyebrowLine(stringResource(R.string.realms_title))
        Spacer(Modifier.height(4.dp))
        Text(stringResource(R.string.realms_text), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
        Spacer(Modifier.height(10.dp))
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            missing.forEach { d ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    HexBadge(IconCatalog.of(d.iconKey), c.branchColor(d.hue), size = 38.dp)
                    Spacer(Modifier.width(10.dp))
                    Text(stringResource(d.template.nameRes), color = c.textPrimary, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                    GhostButton(
                        stringResource(R.string.realms_add), compact = true,
                        onClick = { scope.launch { container.repo.addRealm(d.template, container.defaultNames) } },
                        modifier = Modifier.testTag("add_realm_${d.template.name.lowercase()}"),
                    )
                }
            }
        }
    }
}

