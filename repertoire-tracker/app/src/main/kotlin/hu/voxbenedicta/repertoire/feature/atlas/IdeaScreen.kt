package hu.voxbenedicta.repertoire.feature.atlas

import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.irz.CreationKind
import hu.voxbenedicta.repertoire.domain.irz.Knowledge
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeLink
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeNet
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeRelation
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeState
import hu.voxbenedicta.repertoire.domain.irz.LinkRole
import hu.voxbenedicta.repertoire.domain.irz.score.MotifFinder
import hu.voxbenedicta.repertoire.feature.work.BarRangeFields
import hu.voxbenedicta.repertoire.feature.work.CreationSheet
import hu.voxbenedicta.repertoire.feature.work.DeskArgs
import hu.voxbenedicta.repertoire.feature.work.KnowledgeSheet
import hu.voxbenedicta.repertoire.feature.work.WorkScope
import hu.voxbenedicta.repertoire.feature.work.parseBars
import hu.voxbenedicta.repertoire.feature.work.rememberWorks
import hu.voxbenedicta.repertoire.navigation.LeaveWhenGone
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.components.SectionHeader
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.irz.IrzSheet
import hu.voxbenedicta.repertoire.ui.irz.QuietNote
import hu.voxbenedicta.repertoire.ui.irz.barsText
import hu.voxbenedicta.repertoire.ui.irz.color
import hu.voxbenedicta.repertoire.ui.irz.icon
import hu.voxbenedicta.repertoire.ui.irz.labelRes
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.formatDate
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** One idea with every place it lives: works, own music, its parents and what grew out of it. */
@Composable
fun IdeaScreen(ideaId: Long, navigator: Navigator) {
    val container = LocalAppContainer.current
    val c = Rt.colors
    val data by container.irzData.collectAsStateWithLifecycle()
    val overview by container.overview.collectAsStateWithLifecycle()
    val works = rememberWorks()
    val net = data.net
    val k = net.find(ideaId)
    LeaveWhenGone(data.loaded && k == null, navigator)
    if (k == null) return Box(Modifier.fillMaxSize())
    val color = k.type.color(c)
    var editing by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf(false) }
    var linking by remember { mutableStateOf<LinkRole?>(null) }
    var relating by remember { mutableStateOf<Boolean?>(null) } // true: choose a parent, false: a child
    var creating by remember { mutableStateOf(false) }
    val links = net.linksOf(k.id)
    val state = net.state(k.id)
    val titles = remember(overview.pieces) { overview.pieces.associate { it.id to it.title } }

    Column(Modifier.fillMaxSize()) {
        DetailTopBar(k.name, { navigator.back() }, subtitle = stringResource(k.type.labelRes)) {
            IconCircleButton(Icons.Rounded.Edit, stringResource(R.string.action_edit), { editing = true }, Modifier.testTag("idea_edit"))
        }
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).testTag("idea_screen").padding(16.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(18.dp)) {
            LayeredCard(Modifier.fillMaxWidth(), accent = color) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    StateGlyph(state, color)
                    Spacer(Modifier.width(14.dp))
                    Column {
                        Text(stringResource(state.labelRes), style = MaterialTheme.typography.titleMedium, color = color, modifier = Modifier.testTag("idea_state"))
                        Text(stringResource(state.explainRes), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                    }
                }
                if (k.pattern.isNotBlank()) Text(k.pattern, style = MaterialTheme.typography.headlineSmall, color = c.textPrimary, modifier = Modifier.padding(top = 12.dp))
                if (k.description.isNotBlank()) Text(k.description, style = MaterialTheme.typography.bodyLarge, color = c.textSecondary, modifier = Modifier.padding(top = 8.dp))
            }
            if (net.worksOf(k.id).any { it in titles }) GlowButton(stringResource(R.string.idea_thread), { navigator.weave(knowledgeId = k.id) }, Modifier.fillMaxWidth().testTag("idea_thread"), icon = RtIcons.Flow, color = c.teal)

            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SectionHeader(stringResource(R.string.idea_places))
                if (links.isEmpty()) QuietNote(stringResource(R.string.idea_places_empty))
                links.sortedWith(compareBy({ -it.role.ordinal }, { it.startBar ?: 0 })).forEach { l ->
                    val own = l.creationId?.let { id -> data.creations.firstOrNull { it.id == id } }
                    val title = own?.title ?: l.pieceId?.let { titles[it] } ?: return@forEach
                    LinkRow(title, l, color, onOpen = { l.pieceId?.takeIf { own == null }?.let { navigator.desk(it, DeskArgs(range = l.startBar?.let { s -> s..(l.endBar ?: s) }, knowledgeId = k.id)) } }) { container.appScope.launch { container.irz.deleteLink(l.id) } }
                }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    RtChip(stringResource(R.string.idea_met_elsewhere), false, { linking = LinkRole.MET }, icon = Icons.Rounded.Add, modifier = Modifier.testTag("link_met"))
                    RtChip(stringResource(R.string.idea_heard), false, { linking = LinkRole.HEARD }, color = c.teal, icon = Icons.Rounded.Add, modifier = Modifier.testTag("link_heard"))
                    RtChip(stringResource(R.string.idea_applied_playing), false, { linking = LinkRole.APPLIED }, color = c.gold, icon = Icons.Rounded.Add, modifier = Modifier.testTag("link_applied"))
                    RtChip(stringResource(R.string.idea_applied_own), false, { creating = true }, color = c.violet, icon = Icons.Rounded.Add, modifier = Modifier.testTag("link_own"))
                }
            }
            Occurrences(k, net, works, navigator)

            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                SectionHeader(stringResource(R.string.idea_family))
                Relatives(R.string.idea_from, net.parents(k.id), { navigator.idea(it.id) }, { p -> container.appScope.launch { container.irz.deleteRelation(KnowledgeRelation(p.id, k.id)) } }) { relating = true }
                Relatives(R.string.idea_into, net.children(k.id), { navigator.idea(it.id) }, { p -> container.appScope.launch { container.irz.deleteRelation(KnowledgeRelation(k.id, p.id)) } }) { relating = false }
            }
            GhostButton(stringResource(R.string.idea_delete), { deleting = true }, Modifier.fillMaxWidth(), color = c.danger, compact = true)
        }
    }

    if (editing) KnowledgeSheet(null, k, null, { editing = false })
    linking?.let { r -> LinkSheet(k, r, works) { linking = null } }
    if (creating) CreationSheet(works.firstOrNull { it.id in net.worksOf(k.id) }, null, { creating = false }, kind = CreationKind.COMPOSITION, ideas = listOf(k.id))
    relating?.let { parent ->
        val options = net.knowledge.filter { o -> o.id != k.id && (if (parent) !net.wouldLoop(o.id, k.id) && net.parents(k.id).none { it.id == o.id } else !net.wouldLoop(k.id, o.id) && net.children(k.id).none { it.id == o.id }) }
        IrzSheet(stringResource(if (parent) R.string.idea_from else R.string.idea_into), { relating = null }, eyebrow = k.name) {
            if (options.isEmpty()) QuietNote(stringResource(R.string.idea_no_other))
            options.forEach { o -> IdeaCard(o, net, Modifier.testTag("relate_${o.id}")) { container.appScope.launch { if (parent) container.irz.addRelation(o.id, k.id) else container.irz.addRelation(k.id, o.id) }; relating = null } }
        }
    }
    if (deleting) AlertDialog(
        onDismissRequest = { deleting = false }, title = { Text(stringResource(R.string.idea_delete)) }, text = { Text(stringResource(R.string.idea_delete_text)) },
        confirmButton = { TextButton({ deleting = false; container.appScope.launch { container.irz.deleteKnowledge(k.id) } }) { Text(stringResource(R.string.action_delete), color = c.danger) } },
        dismissButton = { TextButton({ deleting = false }) { Text(stringResource(R.string.cancel)) } },
    )
}

private val KnowledgeState.explainRes: Int get() = when (this) {
    KnowledgeState.MET -> R.string.idea_state_met
    KnowledgeState.RECOGNISED -> R.string.idea_state_recognised
    KnowledgeState.APPLIED -> R.string.idea_state_applied
    KnowledgeState.CONNECTED -> R.string.idea_state_connected
}

@Composable
private fun LinkRow(title: String, l: KnowledgeLink, color: androidx.compose.ui.graphics.Color, onOpen: () -> Unit, onDelete: () -> Unit) {
    val c = Rt.colors
    val bars = l.startBar?.let { s -> barsText(s..(l.endBar ?: s)) }
    Row(Modifier.fillMaxWidth().clickable(onClick = onOpen).padding(vertical = 4.dp).testTag("link_${l.id}"), verticalAlignment = Alignment.CenterVertically) {
        StateGlyph(when (l.role) { LinkRole.MET -> KnowledgeState.MET; LinkRole.HEARD -> KnowledgeState.RECOGNISED; LinkRole.APPLIED -> KnowledgeState.APPLIED }, color)
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(listOfNotNull(stringResource(l.role.labelRes), bars, formatDate(l.epochDay).takeIf { l.epochDay > 0 }, l.note.takeIf { it.isNotBlank() }).joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
        }
        IconCircleButton(Icons.Rounded.Close, stringResource(R.string.idea_unlink), onDelete, size = 40.dp, filled = false, tint = c.textTertiary)
    }
}

@Composable
private fun Relatives(label: Int, list: List<Knowledge>, onOpen: (Knowledge) -> Unit, onRemove: (Knowledge) -> Unit, onAdd: () -> Unit) {
    val c = Rt.colors
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(stringResource(label), style = MaterialTheme.typography.labelLarge, color = c.textSecondary)
        list.forEach { k ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                RtChip(k.name, false, { onOpen(k) }, color = k.type.color(c), icon = k.type.icon)
                IconCircleButton(Icons.Rounded.Close, stringResource(R.string.idea_unlink), { onRemove(k) }, size = 40.dp, filled = false, tint = c.textTertiary)
            }
        }
        RtChip(stringResource(R.string.idea_relate), false, onAdd, icon = Icons.Rounded.Add, modifier = Modifier.testTag(if (label == R.string.idea_from) "relate_parent" else "relate_child"))
    }
}

/** Where and in which work it was met, heard or used. */
@Composable
private fun LinkSheet(k: Knowledge, role: LinkRole, works: List<WorkScope>, onDismiss: () -> Unit) {
    val container = LocalAppContainer.current
    var work by remember { mutableStateOf<WorkScope?>(null) }
    var from by rememberSaveable { mutableStateOf("") }
    var to by rememberSaveable { mutableStateOf("") }
    val title = when (role) { LinkRole.MET -> R.string.idea_met_elsewhere; LinkRole.HEARD -> R.string.idea_heard; LinkRole.APPLIED -> R.string.idea_applied_playing }
    IrzSheet(stringResource(title), onDismiss, eyebrow = k.name) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            works.forEach { w -> RtChip(w.piece.title, work?.id == w.id, { work = w }, modifier = Modifier.testTag("link_work_${w.id}")) }
        }
        work?.let { w ->
            BarRangeFields(from, to, { from = it }, { to = it }, w.piece.totalBars)
            val range = parseBars(from, to, w.piece.totalBars)
            val bad = (from.isNotBlank() || to.isNotBlank()) && range == null
            GlowButton(stringResource(R.string.action_save), {
                container.appScope.launch { container.grow { it.addLink(KnowledgeLink(0, k.id, w.id, null, role, range?.first, range?.last)) } }
                onDismiss()
            }, Modifier.fillMaxWidth().testTag("link_save"), enabled = !bad)
        }
    }
}

private class Found(val work: WorkScope, val bars: IntRange, val transposition: Int, val exact: Boolean)

/** Looks for the same figure in every score with notes, transposed or not. The musician decides which one counts. */
@Composable
private fun Occurrences(k: Knowledge, net: KnowledgeNet, works: List<WorkScope>, navigator: Navigator) {
    val container = LocalAppContainer.current
    val c = Rt.colors
    val seed = net.linksOf(k.id).firstOrNull { l -> l.startBar != null && works.any { it.id == l.pieceId && it.readable.isNotEmpty() } } ?: return
    var asked by rememberSaveable { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.motif_title))
        if (!asked) return@Column GhostButton(stringResource(R.string.motif_search), { asked = true }, Modifier.fillMaxWidth().testTag("motif_search"), icon = RtIcons.Search, compact = true, color = c.teal)
        val found by produceState<List<Found>?>(null, k.id, net.linksOf(k.id).size) {
            value = withContext(Dispatchers.Default) {
                val home = works.first { it.id == seed.pieceId }
                val start = seed.startBar!!
                val motif = runCatching { MotifFinder.extract(container.shelf.score(home.readable.first()), start..minOf(seed.endBar ?: start, start + 1)) }.getOrNull()?.first
                if (motif == null) emptyList() else works.flatMap { w ->
                    val m = w.readable.firstOrNull() ?: return@flatMap emptyList()
                    val hits = runCatching { MotifFinder.find(motif, container.shelf.score(m), 40) }.getOrNull().orEmpty()
                    val known = net.linksOf(k.id).filter { it.pieceId == w.id && it.startBar != null }.map { it.startBar!!..(it.endBar ?: it.startBar!!) }
                    hits.filter { h -> known.none { h.bar in it } }.distinctBy { it.bar }.take(12).map { Found(w, it.bar..it.endBar, it.transposition, it.exact) }
                }
            }
        }
        val list = found
        when {
            list == null -> CircularProgressIndicator(color = c.teal)
            list.isEmpty() -> QuietNote(stringResource(R.string.motif_none))
            else -> {
                QuietNote(stringResource(R.string.motif_note))
                list.forEach { f ->
                    Row(Modifier.fillMaxWidth().clickable { navigator.desk(f.work.id, DeskArgs(range = f.bars, knowledgeId = k.id)) }.padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(f.work.piece.title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(barsText(f.bars) + " · " + stringResource(if (f.exact) R.string.motif_exact else R.string.motif_varied), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                        }
                        GhostButton(stringResource(R.string.motif_accept), { container.appScope.launch { container.grow { it.addLink(KnowledgeLink(0, k.id, f.work.id, null, LinkRole.MET, f.bars.first, f.bars.last)) } } }, compact = true)
                    }
                }
            }
        }
    }
}
