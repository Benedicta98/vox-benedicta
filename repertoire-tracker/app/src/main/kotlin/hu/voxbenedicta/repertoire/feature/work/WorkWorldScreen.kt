package hu.voxbenedicta.repertoire.feature.work

import androidx.compose.ui.text.TextStyle
import hu.voxbenedicta.repertoire.navigation.sharedLabelStyle
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.GridView
import androidx.compose.material.icons.rounded.Layers
import androidx.compose.material.icons.rounded.MenuBook
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.engage.SessionOrigin
import hu.voxbenedicta.repertoire.domain.irz.ActivityKind
import hu.voxbenedicta.repertoire.domain.irz.Creation
import hu.voxbenedicta.repertoire.domain.irz.CreationKind
import hu.voxbenedicta.repertoire.domain.irz.LifePhase
import hu.voxbenedicta.repertoire.domain.irz.Material
import hu.voxbenedicta.repertoire.domain.irz.MaterialRole
import hu.voxbenedicta.repertoire.domain.irz.Perspective
import hu.voxbenedicta.repertoire.domain.irz.ProjectStatus
import hu.voxbenedicta.repertoire.domain.irz.WeaveInput
import hu.voxbenedicta.repertoire.domain.irz.WeaveStep
import hu.voxbenedicta.repertoire.domain.irz.Weaver
import hu.voxbenedicta.repertoire.domain.irz.WorkLevel
import hu.voxbenedicta.repertoire.domain.irz.WorkSection
import hu.voxbenedicta.repertoire.feature.piece.PieceActions
import hu.voxbenedicta.repertoire.navigation.LeaveWhenGone
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.components.SectionHeader
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.cosmos.TrackParallax
import hu.voxbenedicta.repertoire.ui.irz.DimensionRow
import hu.voxbenedicta.repertoire.ui.irz.IrzSheet
import hu.voxbenedicta.repertoire.ui.irz.MaterialRow
import hu.voxbenedicta.repertoire.ui.irz.QuietNote
import hu.voxbenedicta.repertoire.ui.irz.RealmScene
import hu.voxbenedicta.repertoire.ui.irz.StageLights
import hu.voxbenedicta.repertoire.ui.irz.barsText
import hu.voxbenedicta.repertoire.ui.irz.color
import hu.voxbenedicta.repertoire.ui.irz.guideRes
import hu.voxbenedicta.repertoire.ui.irz.icon
import hu.voxbenedicta.repertoire.ui.irz.labelRes
import hu.voxbenedicta.repertoire.ui.irz.mottoRes
import hu.voxbenedicta.repertoire.ui.irz.textRes
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.formatDate
import kotlinx.coroutines.launch

/** Everything that can open above the work. */
private sealed interface WorkSheet {
    data class Section(val s: WorkSection?) : WorkSheet
    data class Level(val l: WorkLevel?) : WorkSheet
    data class Import(val levelId: Long? = null) : WorkSheet
    data class Edit(val m: Material) : WorkSheet
    data object Mirror : WorkSheet
    data class Judge(val m: Material) : WorkSheet
    data class Record(val kind: CreationKind?) : WorkSheet
    data class Create(val c: Creation?, val kind: CreationKind = CreationKind.COMPOSITION) : WorkSheet
    data object Idea : WorkSheet
    data object Phase : WorkSheet
}

/**
 * The work as an interactive universe: one surface with everything that belongs to it. The four
 * moons are the four perspectives; behind each of them the same work appears from another side.
 */
@Composable
fun WorkWorldScreen(pieceId: Long, navigator: Navigator, start: Perspective? = null) {
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    val data by container.irzData.collectAsStateWithLifecycle()
    val work = rememberWork(pieceId)
    // The work was deleted elsewhere (from its bar map): nothing left to show.
    LeaveWhenGone(overview.loaded && data.loaded && work == null, navigator)
    if (work == null) return Box(Modifier.fillMaxSize())
    val c = Rt.colors
    val piece = work.piece
    var side by rememberSaveable { mutableStateOf(start) }
    var sheet by remember { mutableStateOf<WorkSheet?>(null) }
    val scroll = rememberScrollState()
    TrackParallax(scroll)

    Column(Modifier.fillMaxSize()) {
        DetailTopBar(piece.title, { navigator.back() }, subtitle = piece.composer) {
            IconCircleButton(
                if (piece.favorite) RtIcons.HeartFilled else RtIcons.Heart, stringResource(if (piece.favorite) R.string.favorite_remove else R.string.favorite_add),
                { container.appScope.launch { container.repertoire.setFavorite(piece.id, !piece.favorite) } }, Modifier.testTag("favorite"), tint = if (piece.favorite) c.statePerformance else c.textPrimary,
            )
            PieceActions(piece, navigator, onDeleted = { navigator.leavePiece() })
        }
        Column(Modifier.weight(1f).verticalScroll(scroll).testTag("work_world"), horizontalAlignment = Alignment.CenterHorizontally) {
            WorkConstellation(work, onLevel = { l -> navigator.desk(piece.id, DeskArgs(materialId = if (l == null) work.original?.id else work.scoreOf(l)?.id, levelId = l)) })
            Moons(work, side) { side = it }
            Spacer(Modifier.height(6.dp))
            val fade = if (Rt.prefs.animations) 260 else 0
            AnimatedContent(side, transitionSpec = { fadeIn(tween(fade)) togetherWith fadeOut(tween(fade / 2)) }, label = "side") { p ->
                Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp).padding(bottom = 28.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(18.dp)) {
                    if (p == null) Heart(work, navigator) { sheet = it } else Realm(work, p, navigator) { sheet = it }
                }
            }
        }
    }

    when (val s = sheet) {
        is WorkSheet.Section -> SectionSheet(work, s.s, null) { sheet = null }
        is WorkSheet.Level -> LevelSheet(work, s.l, { sheet = null }) { id -> sheet = WorkSheet.Import(id) }
        is WorkSheet.Import -> ImportSheet(work, { if (sheet == s) sheet = null }, levelId = s.levelId)
        is WorkSheet.Edit -> MaterialSheet(work, s.m) { sheet = null }
        WorkSheet.Mirror -> MirrorSheet(work, { sheet = null })
        is WorkSheet.Judge -> MirrorSheet(work, { sheet = null }, recording = s.m)
        is WorkSheet.Record -> RecordSheet(work, { sheet = null }, own = s.kind)
        is WorkSheet.Create -> CreationSheet(work, s.c, { sheet = null }, kind = s.kind)
        WorkSheet.Idea -> KnowledgeSheet(work, null, null, { sheet = null })
        WorkSheet.Phase -> PhaseSheet(work) { sheet = null }
        null -> Unit
    }
}

/** The work itself and its four moons, each lit by what has been explored on that side. */
@Composable
private fun Moons(work: WorkScope, selected: Perspective?, onSelect: (Perspective?) -> Unit) {
    val c = Rt.colors
    val style = sharedLabelStyle(listOf(stringResource(R.string.work_heart)) + Perspective.entries.map { stringResource(it.labelRes) }, MaterialTheme.typography.labelMedium)
    Row(Modifier.fillMaxWidth().padding(horizontal = 6.dp), horizontalArrangement = Arrangement.SpaceEvenly) {
        Moon(stringResource(R.string.work_heart), style, RtIcons.Universe, c.textPrimary, 0f, selected == null, Modifier.weight(1f).testTag("moon_heart")) { onSelect(null) }
        Perspective.entries.forEach { p ->
            Moon(stringResource(p.labelRes), style, p.icon, p.color(c), work.map.light(p), selected == p, Modifier.weight(1f).testTag("moon_${p.name}")) { onSelect(p) }
        }
    }
}

@Composable
private fun Moon(label: String, labelStyle: TextStyle, icon: ImageVector, color: Color, light: Float, on: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val c = Rt.colors
    Column(modifier.clip(RoundedCornerShape(16.dp)).clickable(role = Role.Tab, onClick = onClick).semantics { selected = on }.padding(vertical = 6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(52.dp), contentAlignment = Alignment.Center) {
            Canvas(Modifier.fillMaxSize()) {
                val r = size.minDimension / 2
                if (on) drawCircle(Brush.radialGradient(listOf(color.copy(alpha = 0.45f), Color.Transparent), radius = r * 1.1f), r * 1.1f)
                drawCircle(Brush.linearGradient(listOf(color.copy(alpha = if (on) 0.5f else 0.16f + 0.24f * light), color.copy(alpha = 0.06f))), r * 0.76f)
                drawCircle(color.copy(alpha = if (on) 1f else 0.4f), r * 0.76f, style = Stroke((if (on) 1.8f else 1f).dp.toPx()))
                // The lit part of its orbit: how far this side is known. A shape, not a score.
                if (light > 0f) drawArc(color, -90f, 360f * light, false, Offset(r * 0.08f, r * 0.08f), Size(r * 1.84f, r * 1.84f), style = Stroke(2.2.dp.toPx(), cap = StrokeCap.Round))
            }
            Icon(icon, null, tint = if (on) c.textPrimary else color, modifier = Modifier.size(21.dp))
        }
        Text(label, style = labelStyle, color = if (on) c.textPrimary else c.textSecondary, maxLines = 1, softWrap = false, textAlign = TextAlign.Center)
    }
}

// ---- the work as a whole --------------------------------------------------------------------

@Composable
private fun Heart(work: WorkScope, navigator: Navigator, open: (WorkSheet) -> Unit) {
    val c = Rt.colors
    val piece = work.piece
    val container = LocalAppContainer.current
    val bar = work.state?.lastBar ?: 0
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        RtChip(stringResource(work.phase.labelRes), true, { open(WorkSheet.Phase) }, color = c.teal, icon = RtIcons.Compass, modifier = Modifier.testTag("work_phase"))
        work.data.projectsOf(piece.id).filter { it.status == ProjectStatus.ACTIVE }.forEach { p -> RtChip(p.title, false, { navigator.project(p.id) }, color = c.gold, icon = p.kind.icon) }
    }
    GlowButton(
        stringResource(if (work.materials.isEmpty()) R.string.work_open_desk_empty else R.string.work_open_desk, bar + 1), { navigator.desk(piece.id, DeskArgs()) },
        Modifier.fillMaxWidth().testTag("open_desk"), icon = Icons.Rounded.MenuBook,
    )
    hu.voxbenedicta.repertoire.ui.components.AdaptiveRow(Modifier.fillMaxWidth(), spacing = 10.dp) {
        GhostButton(stringResource(R.string.work_thread), { navigator.weave(pieceId = piece.id) }, Modifier.testTag("open_thread"), icon = RtIcons.Flow, compact = true, color = c.teal)
        GhostButton(stringResource(R.string.work_bar_map), { navigator.barMap(piece.id) }, Modifier.testTag("open_bar_map"), icon = Icons.Rounded.GridView, compact = true)
    }

    // Levels
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        SectionHeader(stringResource(R.string.work_levels)) { IconCircleButton(Icons.Rounded.Add, stringResource(R.string.level_new), { open(WorkSheet.Level(null)) }, Modifier.testTag("add_level"), size = 40.dp) }
        LevelRow(work, null, navigator, open)
        work.levels.asReversed().forEach { l -> LevelRow(work, l, navigator, open) }
        if (work.levels.isEmpty()) QuietNote(stringResource(R.string.work_levels_empty))
    }

    // Sections
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.plan_sections)) { IconCircleButton(Icons.Rounded.Add, stringResource(R.string.section_new), { open(WorkSheet.Section(null)) }, Modifier.testTag("add_section"), size = 40.dp) }
        work.sections.forEach { s ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                SectionLine(s, bar in s.bars, Modifier.weight(1f)) { navigator.desk(piece.id, DeskArgs(range = s.bars, sectionId = s.id)) }
                Spacer(Modifier.width(6.dp))
                IconCircleButton(Icons.Rounded.Edit, stringResource(R.string.section_edit), { open(WorkSheet.Section(s)) }, size = 40.dp, filled = false)
            }
        }
        if (work.sections.isEmpty()) QuietNote(stringResource(R.string.work_sections_empty))
    }

    DevelopmentCard(work) { open(WorkSheet.Mirror) }
    IdeasBlock(work, navigator, open)

    // Everything attached to the work
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.plan_materials)) { IconCircleButton(Icons.Rounded.Add, stringResource(R.string.import_title), { open(WorkSheet.Import()) }, Modifier.testTag("add_material"), size = 40.dp) }
        if (work.materials.isEmpty()) QuietNote(stringResource(R.string.work_materials_empty))
        MaterialList(work, deskOrder(work), navigator, open)
    }

    // What has happened with it: discoveries and own music, not minutes.
    val moments = work.data.activitiesOf(piece.id).filter { it.discovery.isNotBlank() }.take(4)
    if (moments.isNotEmpty()) Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.work_discoveries))
        moments.forEach { a ->
            LayeredCard(Modifier.fillMaxWidth(), accent = a.kind.perspective.color(c)) {
                Text(a.discovery, style = MaterialTheme.typography.bodyLarge, color = c.textPrimary)
                Spacer(Modifier.height(4.dp))
                Text(stringResource(a.kind.labelRes) + " · " + formatDate(a.epochDay), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
            }
        }
    }
    CreationList(work, work.data.creationsOf(piece.id), open)
    GhostButton(stringResource(R.string.work_card), { navigator.card(piece.id) }, Modifier.fillMaxWidth(), icon = RtIcons.Cards, compact = true)
    if (piece.sourceUrl != null) {
        val context = androidx.compose.ui.platform.LocalContext.current
        GhostButton(stringResource(R.string.work_source), { runCatching { context.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(piece.sourceUrl))) } }, Modifier.fillMaxWidth(), icon = RtIcons.Score, compact = true)
    }
}

@Composable
private fun LevelRow(work: WorkScope, level: WorkLevel?, navigator: Navigator, open: (WorkSheet) -> Unit) {
    val c = Rt.colors
    val score = if (level == null) work.original else work.scoreOf(level.id)
    val map = remember(work, level) { if (level == null) work.map else work.mapOf(null, level.id) }
    val reading = map.forPerspective(Perspective.PLAY).mapNotNull { it.headline }.maxByOrNull { it.stage.value }
    val color = if (level == null) c.gold else c.violet
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Brush.horizontalGradient(listOf(color.copy(alpha = 0.16f), c.surfaceRaised.copy(alpha = 0.5f)))).border(1.dp, color.copy(alpha = 0.3f), RoundedCornerShape(16.dp))
            .clickable(role = Role.Button) { if (score != null) navigator.desk(work.id, DeskArgs(materialId = score.id, levelId = level?.id)) else open(WorkSheet.Import(level?.id)) }
            .testTag(if (level == null) "level_original" else "level_${level.id}").heightIn(min = 60.dp).padding(start = 14.dp, end = 6.dp, top = 8.dp, bottom = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(if (level == null) RtIcons.Score else Icons.Rounded.Layers, null, tint = color, modifier = Modifier.size(22.dp))
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(level?.name ?: stringResource(R.string.role_original), style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 2, overflow = TextOverflow.Ellipsis)
            val sub = if (score == null) stringResource(R.string.level_add_score) else level?.description?.takeIf { it.isNotBlank() }
            if (sub != null) Text(sub, style = MaterialTheme.typography.bodySmall, color = if (score == null) color else c.textSecondary, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
        if (reading != null) StageLights(reading.stage, reading.source, color, Modifier.padding(horizontal = 6.dp))
        if (level != null) IconCircleButton(Icons.Rounded.Edit, stringResource(R.string.level_edit), { open(WorkSheet.Level(level)) }, size = 40.dp, filled = false) else Spacer(Modifier.width(8.dp))
    }
}

/** The nine sides of knowing the work, for the whole, a section or a level. */
@Composable
fun DevelopmentCard(work: WorkScope, onMirror: () -> Unit) {
    val c = Rt.colors
    var section by rememberSaveable { mutableStateOf<Long?>(null) }
    var level by rememberSaveable { mutableStateOf<Long?>(null) }
    val map = remember(work, section, level) { work.mapOf(work.sections.firstOrNull { it.id == section }, level) }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        SectionHeader(stringResource(R.string.dev_title))
        if (work.sections.isNotEmpty() || work.levels.isNotEmpty()) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            RtChip(stringResource(R.string.scope_whole), section == null && level == null, { section = null; level = null })
            work.sections.forEach { s -> RtChip(s.name, section == s.id, { section = if (section == s.id) null else s.id }, color = c.teal) }
            work.levels.forEach { l -> RtChip(l.name, level == l.id, { level = if (level == l.id) null else l.id }, color = c.violet) }
        }
        LayeredCard(Modifier.fillMaxWidth().testTag("development")) {
            Perspective.entries.forEach { p ->
                val list = map.forPerspective(p).filter { it.dimension.perspectives.first() == p }
                if (list.isNotEmpty()) {
                    EyebrowLine(stringResource(p.labelRes), Modifier.padding(top = 6.dp), color = p.color(c))
                    list.forEach { DimensionRow(it, onClick = onMirror) }
                }
            }
            Spacer(Modifier.height(8.dp))
            SourceLegend()
        }
        GhostButton(stringResource(R.string.dev_mirror), onMirror, Modifier.fillMaxWidth().testTag("open_mirror"), icon = RtIcons.Aura, compact = true, color = c.teal)
    }
}

@Composable
private fun SourceLegend() {
    val c = Rt.colors
    FlowRow(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        hu.voxbenedicta.repertoire.domain.irz.EvidenceSource.entries.forEach { s ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Canvas(Modifier.size(13.dp)) {
                    val r = size.minDimension / 2
                    when (s) {
                        hu.voxbenedicta.repertoire.domain.irz.EvidenceSource.SELF -> drawCircle(c.textSecondary, r * 0.75f)
                        hu.voxbenedicta.repertoire.domain.irz.EvidenceSource.RECORDED -> { drawCircle(c.textSecondary, r * 0.5f); drawCircle(c.textSecondary, r * 0.9f, style = Stroke(1.2.dp.toPx())) }
                        hu.voxbenedicta.repertoire.domain.irz.EvidenceSource.ESTIMATE -> drawCircle(c.textSecondary, r * 0.75f, style = Stroke(1.3.dp.toPx()))
                    }
                }
                Spacer(Modifier.width(5.dp))
                Text(stringResource(s.labelRes), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
            }
        }
    }
}

@Composable
private fun IdeasBlock(work: WorkScope, navigator: Navigator, open: (WorkSheet) -> Unit) {
    val c = Rt.colors
    val net = work.data.net
    val ideas = net.ofWork(work.id)
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        SectionHeader(stringResource(R.string.plan_ideas)) { IconCircleButton(Icons.Rounded.Add, stringResource(R.string.idea_new), { open(WorkSheet.Idea) }, Modifier.testTag("add_idea"), size = 40.dp) }
        if (ideas.isEmpty()) QuietNote(stringResource(R.string.work_ideas_empty))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            ideas.forEach { k -> RtChip(k.name, false, { navigator.idea(k.id) }, color = k.type.color(c), icon = k.type.icon) }
        }
        // Where this work touches others.
        val container = LocalAppContainer.current
        val overview by container.overview.collectAsStateWithLifecycle()
        net.bridges.filter { it.a == work.id || it.b == work.id }.take(4).forEach { b ->
            val other = overview.pieces.firstOrNull { it.id == (if (b.a == work.id) b.b else b.a) } ?: return@forEach
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable { navigator.openPiece(other.id) }.padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(RtIcons.Constellation, null, tint = c.teal, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(10.dp))
                Column {
                    Text(other.composer + ": " + other.title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(b.knowledge.mapNotNull { net.find(it)?.name }.joinToString(", "), style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
            }
        }
    }
}

@Composable
private fun MaterialList(work: WorkScope, list: List<Material>, navigator: Navigator, open: (WorkSheet) -> Unit) {
    val container = LocalAppContainer.current
    list.forEach { m ->
        MaterialRow(m, m.fileName != null && !container.materials.exists(m.fileName), { navigator.desk(work.id, DeskArgs(materialId = m.id)) }, sub = work.levelOf(m)?.name) {
            if (m.role == MaterialRole.OWN_RECORDING) IconCircleButton(Icons.Rounded.Mic, stringResource(R.string.mirror_recording_title), { open(WorkSheet.Judge(m)) }, size = 40.dp, filled = false, tint = Rt.colors.teal)
            IconCircleButton(Icons.Rounded.Edit, stringResource(R.string.material_edit), { open(WorkSheet.Edit(m)) }, size = 40.dp, filled = false)
        }
    }
}

@Composable
private fun CreationList(work: WorkScope, list: List<Creation>, open: (WorkSheet) -> Unit) {
    val c = Rt.colors
    if (list.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.work_creations))
        list.forEach { k ->
            LayeredCard(Modifier.fillMaxWidth(), accent = if (k.kind == CreationKind.IMPROVISATION) Perspective.IMPROVISE.color(c) else c.violet, onClick = { open(WorkSheet.Create(k)) }) {
                Text(k.title, style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                val ideas = work.data.net.links.filter { it.creationId == k.id }.mapNotNull { work.data.net.find(it.knowledgeId)?.name }
                Text((listOf(stringResource(k.kind.labelRes), formatDate(k.epochDay)) + ideas).joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                if (k.note.isNotBlank()) Text(k.note, style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, maxLines = 3, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

// ---- one perspective ------------------------------------------------------------------------

@Composable
private fun Realm(work: WorkScope, p: Perspective, navigator: Navigator, open: (WorkSheet) -> Unit) {
    val c = Rt.colors
    val color = p.color(c)
    Box(Modifier.fillMaxWidth().height(168.dp).clip(RoundedCornerShape(24.dp)).background(Brush.verticalGradient(listOf(c.backgroundDeep.copy(alpha = 0.85f), color.copy(alpha = 0.16f)))).border(1.dp, color.copy(alpha = 0.35f), RoundedCornerShape(24.dp)).testTag("realm_${p.name}")) {
        RealmScene(p, work.map.light(p), Modifier.fillMaxSize())
        Column(Modifier.align(Alignment.BottomStart).fillMaxWidth().background(Brush.verticalGradient(listOf(Color.Transparent, c.backgroundDeep.copy(alpha = 0.8f)))).padding(16.dp)) {
            Text(stringResource(p.labelRes), style = MaterialTheme.typography.headlineSmall, color = c.textPrimary)
            Text(stringResource(p.mottoRes), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary)
        }
    }
    // What this work really offers here now.
    val steps = remember(work, p) { Weaver.steps(work.weaveWork(), WeaveInput(emptyList(), work.data.net)).filter { it.kind.perspective == p }.distinctBy { it.kind } }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        steps.forEach { s -> StepCard(work, s) { navigator.step(s) } }
    }
    when (p) {
        Perspective.PLAY -> {
            hu.voxbenedicta.repertoire.ui.components.AdaptiveRow(Modifier.fillMaxWidth(), spacing = 10.dp) {
                GhostButton(stringResource(R.string.work_bar_map), { navigator.barMap(work.id) }, icon = Icons.Rounded.GridView, compact = true)
                GhostButton(stringResource(R.string.piece_chain), { navigator.chain(work.id) }, icon = RtIcons.Constellation, compact = true)
                GhostButton(stringResource(R.string.action_flow), { navigator.flow(work.id, null, SessionOrigin.SELF) }, icon = RtIcons.Flow, compact = true, color = c.teal)
            }
            GhostButton(stringResource(R.string.act_record_take), { open(WorkSheet.Record(null)) }, Modifier.fillMaxWidth(), icon = Icons.Rounded.Mic, color = c.danger, compact = true)
        }
        Perspective.COMPOSE -> GlowButton(stringResource(R.string.creation_new), { open(WorkSheet.Create(null)) }, Modifier.fillMaxWidth().testTag("new_creation"), icon = RtIcons.Quill, color = color)
        Perspective.IMPROVISE -> GlowButton(stringResource(R.string.work_record_improvisation), { open(WorkSheet.Record(CreationKind.IMPROVISATION)) }, Modifier.fillMaxWidth(), icon = Icons.Rounded.Mic, color = color)
        Perspective.LISTEN -> if (work.readable.isEmpty()) QuietNote(stringResource(R.string.ear_needs_score))
    }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.plan_materials)) { IconCircleButton(Icons.Rounded.Add, stringResource(R.string.import_title), { open(WorkSheet.Import()) }, size = 40.dp) }
        val list = deskOrder(work).filter { it.perspective == p }
        if (list.isEmpty()) QuietNote(stringResource(R.string.realm_materials_empty)) else MaterialList(work, list, navigator, open)
    }
    LayeredCard(Modifier.fillMaxWidth(), accent = color) {
        EyebrowLine(stringResource(R.string.dev_title), color = color)
        work.map.forPerspective(p).forEach { DimensionRow(it, onClick = { open(WorkSheet.Mirror) }) }
    }
    CreationList(work, work.data.creationsOf(work.id).filter { if (p == Perspective.IMPROVISE) it.kind == CreationKind.IMPROVISATION else p == Perspective.COMPOSE && it.kind != CreationKind.IMPROVISATION }, open)
}

/** An invitation: what, where, how — and why it came up. */
@Composable
fun StepCard(work: WorkScope, s: WeaveStep, modifier: Modifier = Modifier, reasons: Boolean = false, menu: (@Composable () -> Unit)? = null, onClick: () -> Unit) {
    val c = Rt.colors
    val color = s.kind.perspective.color(c)
    LayeredCard(modifier.fillMaxWidth().testTag("step_${s.kind.name}"), accent = color, onClick = onClick) {
        Row(verticalAlignment = Alignment.Top) {
            Box(Modifier.size(40.dp).clip(CircleShape).background(color.copy(alpha = 0.18f)), contentAlignment = Alignment.Center) { Icon(s.kind.icon, null, tint = color, modifier = Modifier.size(21.dp)) }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.Top) {
                    Text(stringResource(s.kind.labelRes), style = MaterialTheme.typography.titleMedium, color = c.textPrimary, modifier = Modifier.weight(1f).padding(top = 2.dp))
                    if (menu != null) Box(Modifier.padding(start = 4.dp)) { menu() }
                }
                stepPlace(work, s).takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = color) }
                Text(stringResource(s.kind.guideRes), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                if (reasons && s.reasons.isNotEmpty()) Text(s.reasons.map { stringResource(it.labelRes) }.joinToString(" · "), style = MaterialTheme.typography.labelMedium, color = c.textTertiary, modifier = Modifier.padding(top = 4.dp))
            }
        }
    }
}

/** "Melléktéma · 45–60. ütem · Dallam és basszus · Kvintlépés" */
@Composable
fun stepPlace(work: WorkScope, s: WeaveStep): String {
    val whole = s.bars == 0 until work.piece.totalBars
    return listOfNotNull(
        work.sections.firstOrNull { it.id == s.sectionId }?.name, s.bars?.takeIf { !whole }?.let { barsText(it) },
        work.levels.firstOrNull { it.id == s.levelId }?.name, s.knowledgeId?.let { work.data.net.find(it)?.name },
    ).joinToString(" · ")
}

@Composable
private fun PhaseSheet(work: WorkScope, onDismiss: () -> Unit) {
    val container = LocalAppContainer.current
    val c = Rt.colors
    IrzSheet(stringResource(R.string.phase_title), onDismiss, eyebrow = work.piece.title, text = stringResource(R.string.phase_text)) {
        (LifePhase.entries).forEach { p ->
            LayeredCard(Modifier.fillMaxWidth().testTag("phase_${p.name}"), accent = if (work.phase == p) c.teal else c.outline, onClick = { container.appScope.launch { container.irz.setPhase(work.id, p) }; onDismiss() }) {
                Text(stringResource(p.labelRes), style = MaterialTheme.typography.titleMedium, color = if (work.phase == p) c.teal else c.textPrimary)
                Text(stringResource(p.textRes), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
            }
        }
        if (work.state?.phase != null) GhostButton(stringResource(R.string.phase_auto, stringResource(work.suggested.labelRes)), { container.appScope.launch { container.irz.setPhase(work.id, null) }; onDismiss() }, Modifier.fillMaxWidth(), compact = true)
    }
}
