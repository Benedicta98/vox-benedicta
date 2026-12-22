package hu.voxbenedicta.repertoire.feature.work

import android.Manifest
import android.content.pm.PackageManager
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AttachFile
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.irz.ActivityKind
import hu.voxbenedicta.repertoire.domain.irz.Creation
import hu.voxbenedicta.repertoire.domain.irz.CreationKind
import hu.voxbenedicta.repertoire.domain.irz.Dimension
import hu.voxbenedicta.repertoire.domain.irz.Evidence
import hu.voxbenedicta.repertoire.domain.irz.EvidenceSource
import hu.voxbenedicta.repertoire.domain.irz.IrzActivity
import hu.voxbenedicta.repertoire.domain.irz.Knowledge
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeLink
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeType
import hu.voxbenedicta.repertoire.domain.irz.LinkRole
import hu.voxbenedicta.repertoire.domain.irz.Material
import hu.voxbenedicta.repertoire.domain.irz.MaterialFormat
import hu.voxbenedicta.repertoire.domain.irz.MaterialRole
import hu.voxbenedicta.repertoire.domain.irz.Perspective
import hu.voxbenedicta.repertoire.domain.irz.Stage
import hu.voxbenedicta.repertoire.domain.irz.WorkLevel
import hu.voxbenedicta.repertoire.domain.irz.WorkSection
import hu.voxbenedicta.repertoire.media.TakeSource
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.irz.ChipChoice
import hu.voxbenedicta.repertoire.ui.irz.IrzField
import hu.voxbenedicta.repertoire.ui.irz.IrzSheet
import hu.voxbenedicta.repertoire.ui.irz.QuietNote
import hu.voxbenedicta.repertoire.ui.irz.StageLights
import hu.voxbenedicta.repertoire.ui.irz.barsText
import hu.voxbenedicta.repertoire.ui.irz.color
import hu.voxbenedicta.repertoire.ui.irz.dimension
import hu.voxbenedicta.repertoire.ui.irz.icon
import hu.voxbenedicta.repertoire.ui.irz.labelRes
import hu.voxbenedicta.repertoire.ui.irz.questionRes
import hu.voxbenedicta.repertoire.ui.theme.NumeralStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.formatClock
import hu.voxbenedicta.repertoire.util.formatDate
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Two bar numbers, shown 1-based, kept 0-based. */
@Composable
fun BarRangeFields(from: String, to: String, onFrom: (String) -> Unit, onTo: (String) -> Unit, total: Int, modifier: Modifier = Modifier) {
    Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        val shape = androidx.compose.foundation.shape.RoundedCornerShape(14.dp)
        val bad = parseBars(from, to, total) == null && (from.isNotBlank() || to.isNotBlank())
        OutlinedTextField(from, { v -> onFrom(v.filter { it.isDigit() }.take(4)) }, Modifier.weight(1f).testTag("bars_from"), label = { Text(stringResource(R.string.bars_from)) }, singleLine = true, isError = bad, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), shape = shape)
        OutlinedTextField(to, { v -> onTo(v.filter { it.isDigit() }.take(4)) }, Modifier.weight(1f).testTag("bars_to"), label = { Text(stringResource(R.string.bars_to)) }, singleLine = true, isError = bad, supportingText = { Text(stringResource(R.string.bars_total, total)) }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), shape = shape)
    }
}

/** 0-based bars from two typed numbers; an empty end means the same bar. */
fun parseBars(from: String, to: String, total: Int): IntRange? {
    val a = from.toIntOrNull() ?: return null
    val b = if (to.isBlank()) a else to.toIntOrNull() ?: return null
    return if (a < 1 || b < a || b > total) null else a - 1..b - 1
}

// ---- sections and levels ----------------------------------------------------------------

@Composable
fun SectionSheet(work: WorkScope, section: WorkSection?, start: IntRange?, onDismiss: () -> Unit) {
    val container = LocalAppContainer.current
    var name by rememberSaveable { mutableStateOf(section?.name.orEmpty()) }
    var from by rememberSaveable { mutableStateOf((section?.bars ?: start)?.first?.plus(1)?.toString().orEmpty()) }
    var to by rememberSaveable { mutableStateOf((section?.bars ?: start)?.last?.plus(1)?.toString().orEmpty()) }
    var note by rememberSaveable { mutableStateOf(section?.note.orEmpty()) }
    val bars = parseBars(from, to, work.piece.totalBars)
    IrzSheet(stringResource(if (section == null) R.string.section_new else R.string.section_edit), onDismiss, text = stringResource(R.string.section_text)) {
        IrzField(name, { name = it }, stringResource(R.string.section_name), Modifier.testTag("section_name"), placeholder = stringResource(R.string.section_name_hint))
        BarRangeFields(from, to, { from = it }, { to = it }, work.piece.totalBars)
        IrzField(note, { note = it }, stringResource(R.string.note_label), lines = 2)
        GlowButton(stringResource(R.string.action_save), {
            container.appScope.launch { container.irz.saveSection(WorkSection(section?.id ?: 0, work.id, name, bars!!.first, bars.last, note.trim())) }
            onDismiss()
        }, Modifier.fillMaxWidth().testTag("section_save"), enabled = name.isNotBlank() && bars != null)
        if (section != null) GhostButton(stringResource(R.string.section_delete), { container.appScope.launch { container.irz.deleteSection(section.id) }; onDismiss() }, Modifier.fillMaxWidth(), icon = Icons.Rounded.Delete, color = Rt.colors.danger, compact = true)
    }
}

@Composable
fun LevelSheet(work: WorkScope, level: WorkLevel?, onDismiss: () -> Unit, onAddScore: (Long) -> Unit) {
    val container = LocalAppContainer.current
    val c = Rt.colors
    val scope = rememberCoroutineScope()
    var name by rememberSaveable { mutableStateOf(level?.name ?: "") }
    var text by rememberSaveable { mutableStateOf(level?.description.orEmpty()) }
    val index = work.levels.indexOfFirst { it.id == level?.id }
    IrzSheet(stringResource(if (level == null) R.string.level_new else R.string.level_edit), onDismiss, text = stringResource(R.string.level_text)) {
        IrzField(name, { name = it }, stringResource(R.string.level_name), Modifier.testTag("level_name"), placeholder = stringResource(R.string.level_name_hint))
        IrzField(text, { text = it }, stringResource(R.string.level_description), lines = 2, placeholder = stringResource(R.string.level_description_hint))
        if (level != null && work.levels.size > 1) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                GhostButton(stringResource(R.string.level_simpler), { container.appScope.launch { container.irz.moveLevel(level.id, -1) } }, Modifier.weight(1f), compact = true, enabled = index > 0)
                GhostButton(stringResource(R.string.level_richer), { container.appScope.launch { container.irz.moveLevel(level.id, 1) } }, Modifier.weight(1f), compact = true, enabled = index < work.levels.lastIndex)
            }
        }
        GlowButton(stringResource(R.string.action_save), {
            container.appScope.launch { if (level == null) container.irz.addLevel(work.id, name, text) else container.irz.updateLevel(level.copy(name = name, description = text)) }
            onDismiss()
        }, Modifier.fillMaxWidth().testTag("level_save"), enabled = name.isNotBlank())
        GhostButton(stringResource(R.string.level_add_score), {
            // The score belongs to the level: a new one is saved first.
            scope.launch {
                val id = level?.id ?: container.irz.addLevel(work.id, name, text)
                onDismiss()
                onAddScore(id)
            }
        }, Modifier.fillMaxWidth(), icon = RtIcons.Score, compact = true, enabled = name.isNotBlank())
        if (level != null) {
            GhostButton(stringResource(R.string.level_delete), { container.appScope.launch { container.irz.deleteLevel(level.id) }; onDismiss() }, Modifier.fillMaxWidth(), icon = Icons.Rounded.Delete, color = c.danger, compact = true)
            Text(stringResource(R.string.level_delete_note), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
        }
    }
}

// ---- a material's own sheet -------------------------------------------------------------

@Composable
fun MaterialSheet(work: WorkScope?, m: Material, onDismiss: () -> Unit) {
    val container = LocalAppContainer.current
    val context = LocalContext.current
    var title by rememberSaveable { mutableStateOf(m.title) }
    var note by rememberSaveable { mutableStateOf(m.note) }
    var source by rememberSaveable { mutableStateOf(m.source) }
    var role by rememberSaveable { mutableStateOf(m.role) }
    var levelId by rememberSaveable { mutableStateOf(m.levelId) }
    var confirm by remember { mutableStateOf(false) }
    IrzSheet(stringResource(R.string.material_edit), onDismiss, eyebrow = m.originalName.ifBlank { null }) {
        IrzField(title, { title = it }, stringResource(R.string.material_title))
        EyebrowLine(stringResource(R.string.material_role))
        ChipChoice(MaterialRole.entries, role, { stringResource(it.labelRes) }, { role = it }, color = { it.perspective?.color(Rt.colors) ?: Rt.colors.textSecondary })
        if (work != null && work.levels.isNotEmpty()) {
            EyebrowLine(stringResource(R.string.material_level))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                RtChip(stringResource(R.string.material_level_none), levelId == null, { levelId = null })
                work.levels.forEach { l -> RtChip(l.name, levelId == l.id, { levelId = l.id; if (role == MaterialRole.ORIGINAL_SCORE || role == MaterialRole.OTHER) role = MaterialRole.LEVEL_SCORE }) }
            }
        }
        IrzField(source, { source = it }, stringResource(R.string.material_source), placeholder = stringResource(R.string.material_source_hint))
        IrzField(note, { note = it }, stringResource(R.string.note_label), lines = 2)
        GlowButton(stringResource(R.string.action_save), {
            container.appScope.launch { container.irz.updateMaterial(m.copy(title = title.trim(), note = note.trim(), source = source.trim(), role = role, levelId = levelId)) }
            onDismiss()
        }, Modifier.fillMaxWidth(), enabled = title.isNotBlank())
        if (m.fileName != null && container.materials.exists(m.fileName)) {
            GhostButton(stringResource(R.string.material_open_with), { openElsewhere(context, container.materials.file(m.fileName!!), m) }, Modifier.fillMaxWidth(), icon = RtIcons.Share, compact = true)
        }
        GhostButton(
            stringResource(if (confirm) R.string.material_delete_sure else R.string.material_delete),
            { if (confirm) { container.appScope.launch { container.irz.deleteMaterial(m.id) }; onDismiss() } else confirm = true },
            Modifier.fillMaxWidth(), icon = Icons.Rounded.Delete, color = Rt.colors.danger, compact = true,
        )
    }
}

/** Hands a material to another app; false when none can open it. */
fun openElsewhere(context: android.content.Context, file: java.io.File, m: Material): Boolean = runCatching {
    val uri = androidx.core.content.FileProvider.getUriForFile(context, "${context.packageName}.share", file)
    val mime = when (m.format) {
        MaterialFormat.PDF -> "application/pdf"
        MaterialFormat.MUSICXML -> "application/vnd.recordare.musicxml+xml"
        MaterialFormat.MXL -> "application/vnd.recordare.musicxml"
        MaterialFormat.MIDI -> "audio/midi"
        MaterialFormat.AUDIO -> "audio/*"
        MaterialFormat.VIDEO -> "video/*"
        MaterialFormat.IMAGE -> "image/*"
        MaterialFormat.TEXT -> "text/plain"
        else -> "*/*"
    }
    context.startActivity(android.content.Intent.createChooser(android.content.Intent(android.content.Intent.ACTION_VIEW).setDataAndType(uri, mime).addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION), m.title))
}.isSuccess

// ---- the mirror: what the musician says about the work ------------------------------------

/**
 * Nine questions, four words to answer each, all optional. [recording] turns it into a judgement
 * on that recording; it is then stored as "recorded" and stands beside the own view.
 */
@Composable
fun MirrorSheet(work: WorkScope, onDismiss: () -> Unit, recording: Material? = null, only: List<Dimension>? = null, sectionId: Long? = null, levelId: Long? = null) {
    val container = LocalAppContainer.current
    val c = Rt.colors
    val answers = remember { mutableStateMapOf<Dimension, Stage>() }
    var section by rememberSaveable { mutableStateOf(sectionId) }
    var level by rememberSaveable { mutableStateOf(recording?.levelId ?: levelId) }
    // On a recording only what can be heard is asked.
    val dims = only ?: if (recording != null) listOf(Dimension.TECHNIQUE, Dimension.CONTINUITY, Dimension.INTERPRETATION, Dimension.MEMORY, Dimension.IMPROVISATION) else Dimension.entries
    val map = remember(section, level, work) { work.mapOf(work.sections.firstOrNull { it.id == section }, level) }
    IrzSheet(
        stringResource(if (recording != null) R.string.mirror_recording_title else R.string.mirror_title), onDismiss, eyebrow = recording?.title ?: work.piece.title,
        text = stringResource(if (recording != null) R.string.mirror_recording_text else R.string.mirror_text),
    ) {
        if (work.sections.isNotEmpty() || work.levels.isNotEmpty()) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                RtChip(stringResource(R.string.scope_whole), section == null && level == null, { section = null; level = null })
                work.sections.forEach { s -> RtChip(s.name, section == s.id, { section = if (section == s.id) null else s.id }, color = c.teal) }
                work.levels.forEach { l -> RtChip(l.name, level == l.id, { level = if (level == l.id) null else l.id }, color = c.violet) }
            }
        }
        dims.forEach { d ->
            val color = d.color(c)
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(stringResource(d.labelRes), style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                        Text(stringResource(d.questionRes), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                    }
                    map[d].headline?.let { StageLights(it.stage, it.source, color.copy(alpha = 0.7f)) }
                }
                ChipChoice(Stage.entries, answers[d], { stringResource(it.labelRes) }, { s -> if (answers[d] == s) answers.remove(d) else answers[d] = s }, color = { color }, tag = "mirror_${d.name}")
            }
        }
        GlowButton(stringResource(R.string.action_save), {
            val list = answers.map { (d, s) ->
                Evidence(pieceId = work.id, dimension = d, stage = s, source = if (recording != null) EvidenceSource.RECORDED else EvidenceSource.SELF, sectionId = section, levelId = level, materialId = recording?.id)
            }
            container.appScope.launch { container.grow { it.addEvidence(list) } }
            onDismiss()
        }, Modifier.fillMaxWidth().testTag("mirror_save"), enabled = answers.isNotEmpty())
        QuietNote(stringResource(R.string.mirror_note))
    }
}

// ---- after an activity --------------------------------------------------------------------

/** What stays from a moment of music. Saving it empty is fine too. */
@Composable
fun AfterSheet(work: WorkScope, kind: ActivityKind, bars: IntRange?, minutes: Int, sectionId: Long? = null, levelId: Long? = null, knowledgeId: Long? = null, onDismiss: () -> Unit, onSaved: () -> Unit) {
    val container = LocalAppContainer.current
    val c = Rt.colors
    var discovery by rememberSaveable { mutableStateOf("") }
    var stage by rememberSaveable { mutableStateOf<Stage?>(null) }
    val idea = knowledgeId?.let { work.data.net.find(it) }
    var heard by rememberSaveable { mutableStateOf<LinkRole?>(null) }
    val d = kind.dimension
    val roles = when (kind.perspective) {
        Perspective.LISTEN -> LinkRole.HEARD
        Perspective.IMPROVISE, Perspective.COMPOSE -> LinkRole.APPLIED
        Perspective.PLAY -> null
    }
    IrzSheet(stringResource(R.string.after_title), onDismiss, eyebrow = stringResource(kind.labelRes), text = stringResource(R.string.after_text)) {
        IrzField(discovery, { discovery = it }, stringResource(R.string.after_discovery), Modifier.testTag("after_discovery"), lines = 2, placeholder = stringResource(R.string.after_discovery_hint))
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(stringResource(d.questionRes), style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
            ChipChoice(Stage.entries, stage, { stringResource(it.labelRes) }, { stage = if (stage == it) null else it }, color = { d.color(c) }, tag = "after_stage")
        }
        if (idea != null && roles != null) {
            RtChip(idea.name + ": " + stringResource(roles.labelRes), heard != null, { heard = if (heard == null) roles else null }, color = kind.perspective.color(c))
        }
        GlowButton(stringResource(R.string.after_done), {
            container.appScope.launch {
                container.grow { repo ->
                    val a = repo.addActivity(IrzActivity(pieceId = work.id, kind = kind, minutes = minutes, sectionId = sectionId, levelId = levelId, knowledgeId = knowledgeId, discovery = discovery))
                    val e = stage?.let { repo.addEvidence(listOf(Evidence(pieceId = work.id, dimension = d, stage = it, sectionId = sectionId, levelId = levelId))) }
                    val l = heard?.let { repo.addLink(KnowledgeLink(0, idea!!.id, work.id, null, it, bars?.first, bars?.last)) }
                    listOfNotNull(a, e, l).reduce { x, y -> x + y }
                }
            }
            onSaved()
        }, Modifier.fillMaxWidth().testTag("after_save"))
    }
}

// ---- recording ------------------------------------------------------------------------------

/** A take being recorded. Shared by the recording sheet and the desk, where the score stays in view. */
class TakeState internal constructor(private val container: hu.voxbenedicta.repertoire.AppContainer, private val recorder: TakeSource, internal val ask: () -> Unit, internal val granted: () -> Boolean) {
    var running by mutableStateOf(false)
        private set
    var elapsed by mutableLongStateOf(0L)
        private set
    var level by mutableFloatStateOf(0f)
        private set
    var take by mutableStateOf<java.io.File?>(null)
        private set
    var problem by mutableStateOf<Int?>(null)
        internal set
    private var startedAt = 0L

    /** Where a finished take goes that nobody saved or threw away. */
    internal var rescue: (java.io.File) -> Unit = { it.delete() }

    fun toggle() { if (running) stop() else if (granted()) start() else ask() }

    internal fun start() {
        problem = null
        putAside()
        container.deck.stop()
        running = recorder.start(container.materials.recordingFile())
        if (running) { startedAt = container.time.elapsed(); elapsed = 0 } else problem = R.string.record_failed
    }

    fun stop() {
        if (!running) return
        take = recorder.stop()
        running = false
        level = 0f
        if (take == null) problem = R.string.record_nothing
    }

    internal fun tick() { elapsed = container.time.elapsed() - startedAt; level = maxOf(recorder.level(), level * 0.82f) }

    /** Hands the file over for keeping. */
    fun keep(): java.io.File? = take.also { take = null }

    /** Thrown away because the musician said so. */
    fun drop() { take?.delete(); take = null }

    /** Closed without a decision: music that cannot be played again is kept, a touch on the button is not. */
    fun putAside() {
        val f = take ?: return
        take = null
        if (elapsed >= MIN_KEPT_MS) rescue(f) else f.delete()
    }

    internal fun leave() { stop(); putAside() }

    private companion object { const val MIN_KEPT_MS = 2_000L }
}

/** Keeps a take that was left without a decision: with its work, or among the musician's own music. */
internal suspend fun rescueTake(container: hu.voxbenedicta.repertoire.AppContainer, file: java.io.File, title: String, pieceId: Long?, levelId: Long?, own: CreationKind?) {
    val stored = container.materials.adopt(file, "$title.m4a")
    val id = container.irz.addMaterial(
        Material(
            pieceId = pieceId, levelId = levelId, role = MaterialRole.OWN_RECORDING, format = MaterialFormat.AUDIO, title = title,
            fileName = stored.name, originalName = stored.originalName, sizeBytes = stored.size,
        ),
    )
    if (pieceId == null) container.grow { it.saveCreation(Creation(kind = own ?: CreationKind.IMPROVISATION, title = title, materialId = id), emptyList()) }
}

@Composable
fun rememberTake(work: WorkScope?, own: CreationKind? = null, levelId: Long? = null): TakeState {
    val container = LocalAppContainer.current
    val context = LocalContext.current
    val holder = remember { arrayOfNulls<TakeState>(1) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok -> holder[0]?.let { if (ok) it.start() else it.problem = R.string.record_denied } }
    val state = remember {
        TakeState(container, container.takeSource(), { launcher.launch(Manifest.permission.RECORD_AUDIO) }) {
            ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        }.also { holder[0] = it }
    }
    LaunchedEffect(state.running) { while (state.running) { state.tick(); delay(60) } }
    // The microphone falls silent in the background: the take ends there instead of going on empty.
    LifecycleEventEffect(Lifecycle.Event.ON_STOP) { state.stop() }
    val view = LocalView.current
    DisposableEffect(state.running) { view.keepScreenOn = state.running; onDispose { view.keepScreenOn = false } }
    val name = stringResource(R.string.record_rescued, (work?.piece?.title ?: stringResource(R.string.role_own)) + " · " + formatDate(container.time.today().toEpochDay()))
    val note = stringResource(R.string.record_rescued_note)
    SideEffect {
        state.rescue = { f ->
            container.appScope.launch { rescueTake(container, f, name, work?.id, levelId, own) }
            android.widget.Toast.makeText(context.applicationContext, note, android.widget.Toast.LENGTH_LONG).show()
        }
    }
    DisposableEffect(Unit) { onDispose { state.leave() } }
    return state
}

/** Records a take, then keeps it as a recording of the work or as music of the musician's own. */
@Composable
fun RecordSheet(work: WorkScope?, onDismiss: () -> Unit, own: CreationKind? = null, levelId: Long? = null, ideaId: Long? = null, questKey: String? = null, onSaved: () -> Unit = {}) {
    val c = Rt.colors
    val take = rememberTake(work, own, levelId)
    IrzSheet(stringResource(R.string.record_title), onDismiss, eyebrow = work?.piece?.title, text = stringResource(R.string.record_text)) {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
            val tint = if (take.running) c.danger else c.gold
            Box(Modifier.size(132.dp).clip(CircleShape).clickable { take.toggle() }.testTag("record_button"), contentAlignment = Alignment.Center) {
                Canvas(Modifier.fillMaxSize()) {
                    val r = size.minDimension / 2
                    drawCircle(tint.copy(alpha = 0.10f + 0.25f * take.level), r * (0.72f + 0.28f * take.level))
                    drawCircle(tint.copy(alpha = 0.22f), r * 0.66f)
                    drawCircle(tint, r * 0.66f, style = Stroke(2.dp.toPx()))
                }
                Icon(if (take.running) RtIcons.Stop else Icons.Rounded.Mic, stringResource(if (take.running) R.string.record_stop else R.string.record_start), tint = tint, modifier = Modifier.size(38.dp))
            }
            Text(formatClock(take.elapsed), style = NumeralStyle, color = c.textPrimary)
            take.problem?.let { Text(stringResource(it), style = MaterialTheme.typography.bodyMedium, color = c.danger, textAlign = TextAlign.Center) }
        }
        if (take.take != null) {
            KeepTake(work, take, own, levelId, ideaId, questKey) { onSaved(); onDismiss() }
            GhostButton(stringResource(R.string.record_drop), { take.drop() }, Modifier.fillMaxWidth(), color = c.danger, compact = true)
        }
    }
}

/** Naming and keeping a finished take. */
@Composable
fun KeepTake(work: WorkScope?, take: TakeState, own: CreationKind? = null, levelId: Long? = null, ideaId: Long? = null, questKey: String? = null, onSaved: () -> Unit) {
    val container = LocalAppContainer.current
    val c = Rt.colors
    val today = formatDate(container.time.today().toEpochDay())
    val defaultTitle = (own?.let { stringResource(it.labelRes) } ?: work?.piece?.title ?: stringResource(R.string.role_own)) + " · " + today
    var title by rememberSaveable { mutableStateOf(defaultTitle) }
    var kind by rememberSaveable { mutableStateOf(own) }
    IrzField(title, { title = it }, stringResource(R.string.material_title))
    EyebrowLine(stringResource(R.string.record_what))
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (work != null) RtChip(stringResource(R.string.record_as_take), kind == null, { kind = null })
        CreationKind.entries.forEach { k -> RtChip(stringResource(k.labelRes), kind == k, { kind = k }, color = if (k == CreationKind.IMPROVISATION) Perspective.IMPROVISE.color(c) else c.violet) }
    }
    GlowButton(stringResource(R.string.action_save), {
        val length = take.elapsed
        val f = take.keep() ?: return@GlowButton
        val k = kind
        container.appScope.launch {
            val stored = container.materials.adopt(f, "$title.m4a")
            val id = container.irz.addMaterial(
                Material(
                    pieceId = work?.id, levelId = levelId, role = MaterialRole.OWN_RECORDING, format = MaterialFormat.AUDIO, title = title, fileName = stored.name, originalName = stored.originalName, sizeBytes = stored.size, length = length,
                    perspectiveOverride = when (k) { null -> null; CreationKind.IMPROVISATION -> Perspective.IMPROVISE; else -> Perspective.COMPOSE },
                ),
            )
            container.grow { repo ->
                if (k != null) repo.saveCreation(Creation(kind = k, title = title, pieceId = work?.id, materialId = id, questKey = questKey), listOfNotNull(ideaId))
                else repo.addActivity(IrzActivity(pieceId = work?.id, kind = ActivityKind.RECORD_TAKE, minutes = (length / 60_000).toInt(), levelId = levelId))
            }
        }
        onSaved()
    }, Modifier.fillMaxWidth().testTag("record_save"), enabled = title.isNotBlank() && (work != null || kind != null))
}

// ---- the musician's own music ----------------------------------------------------------------

@Composable
fun CreationSheet(work: WorkScope?, creation: Creation?, onDismiss: () -> Unit, kind: CreationKind = CreationKind.COMPOSITION, ideas: List<Long> = emptyList(), questKey: String? = null, onSaved: () -> Unit = {}) {
    val container = LocalAppContainer.current
    val c = Rt.colors
    val scope = rememberCoroutineScope()
    val net = container.irzData.value.net
    var title by rememberSaveable { mutableStateOf(creation?.title.orEmpty()) }
    var note by rememberSaveable { mutableStateOf(creation?.note.orEmpty()) }
    var k by rememberSaveable { mutableStateOf(creation?.kind ?: kind) }
    var used by remember { mutableStateOf(if (creation == null) ideas.toSet() else net.links.filter { it.creationId == creation.id }.map { it.knowledgeId }.toSet()) }
    var file by remember { mutableStateOf<Uri?>(null) }
    var problem by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { file = it ?: file }
    IrzSheet(stringResource(if (creation == null) R.string.creation_new else R.string.creation_edit), onDismiss, eyebrow = work?.piece?.title, text = stringResource(R.string.creation_text)) {
        IrzField(title, { title = it }, stringResource(R.string.material_title), Modifier.testTag("creation_title"))
        ChipChoice(CreationKind.entries, k, { stringResource(it.labelRes) }, { k = it }, color = { if (it == CreationKind.IMPROVISATION) Perspective.IMPROVISE.color(c) else c.violet })
        IrzField(note, { note = it }, stringResource(R.string.creation_note), lines = 3)
        val pool = (work?.let { net.ofWork(it.id) }.orEmpty() + net.knowledge.filter { it.id in used }).distinct().ifEmpty { net.knowledge.take(12) }
        if (pool.isNotEmpty()) {
            EyebrowLine(stringResource(R.string.creation_ideas))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                pool.forEach { i -> RtChip(i.name, i.id in used, { used = if (i.id in used) used - i.id else used + i.id }, color = i.type.color(c)) }
            }
        }
        if (creation?.materialId == null) {
            GhostButton(file?.let { container.materials.describe(it).first } ?: stringResource(R.string.creation_attach), { pick.launch(arrayOf("*/*")) }, Modifier.fillMaxWidth(), icon = Icons.Rounded.AttachFile, compact = true)
        }
        problem?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = c.danger) }
        GlowButton(stringResource(R.string.action_save), {
            busy = true
            scope.launch {
                val stored = file?.let { u -> runCatching { container.materials.put(u) }.getOrElse { problem = it.message; busy = false; return@launch } }
                val materialId = stored?.let { s ->
                    val format = MaterialFormat.ofFileName(s.originalName).takeIf { it != MaterialFormat.OTHER } ?: MaterialFormat.ofMime(s.mime)
                    container.irz.addMaterial(
                        Material(
                            pieceId = work?.id, role = MaterialRole.OTHER, format = format, title = title, fileName = s.name, originalName = s.originalName, sizeBytes = s.size,
                            perspectiveOverride = if (k == CreationKind.IMPROVISATION) Perspective.IMPROVISE else Perspective.COMPOSE,
                            length = hu.voxbenedicta.repertoire.data.irz.MaterialProbe.length(container.materials.file(s.name), format),
                        ),
                    )
                } ?: creation?.materialId
                container.grow {
                    it.saveCreation((creation ?: Creation(title = title, pieceId = work?.id, questKey = questKey)).copy(title = title.trim(), note = note.trim(), kind = k, materialId = materialId), used.toList())
                }
                onSaved()
                onDismiss()
            }
        }, Modifier.fillMaxWidth().testTag("creation_save"), enabled = title.isNotBlank() && !busy)
        if (creation != null) GhostButton(stringResource(R.string.creation_delete), { container.appScope.launch { container.irz.deleteCreation(creation.id) }; onDismiss() }, Modifier.fillMaxWidth(), icon = Icons.Rounded.Delete, color = c.danger, compact = true)
    }
}

// ---- ideas ------------------------------------------------------------------------------------

/** A new idea (met in [work] at [bars]), or an existing one to change. */
@Composable
fun KnowledgeSheet(work: WorkScope?, idea: Knowledge?, bars: IntRange?, onDismiss: () -> Unit, name: String = "", pattern: String = "", type: KnowledgeType = KnowledgeType.HARMONIC_SCHEMA, onSaved: (Long) -> Unit = {}) {
    val container = LocalAppContainer.current
    val c = Rt.colors
    val net = container.irzData.value.net
    var label by rememberSaveable { mutableStateOf(idea?.name ?: name) }
    var short by rememberSaveable { mutableStateOf(idea?.pattern ?: pattern) }
    var text by rememberSaveable { mutableStateOf(idea?.description.orEmpty()) }
    var t by rememberSaveable { mutableStateOf(idea?.type ?: type) }
    var from by rememberSaveable { mutableStateOf(bars?.first?.plus(1)?.toString().orEmpty()) }
    var to by rememberSaveable { mutableStateOf(bars?.last?.plus(1)?.toString().orEmpty()) }
    var existing by remember { mutableStateOf<Knowledge?>(null) }
    val total = work?.piece?.totalBars ?: 0
    val range = parseBars(from, to, total)
    val badBars = work != null && idea == null && (from.isNotBlank() || to.isNotBlank()) && range == null
    IrzSheet(stringResource(if (idea == null) R.string.idea_new else R.string.idea_edit), onDismiss, eyebrow = work?.piece?.title, text = stringResource(R.string.idea_text)) {
        // An idea met again in another work is the same idea: offer the known ones first.
        val similar = if (idea == null && label.length >= 2) net.knowledge.filter { it.name.contains(label.trim(), true) }.take(4) else emptyList()
        IrzField(existing?.name ?: label, { label = it; existing = null }, stringResource(R.string.idea_name), Modifier.testTag("idea_name"), placeholder = stringResource(R.string.idea_name_hint))
        if (similar.isNotEmpty() && existing == null) {
            EyebrowLine(stringResource(R.string.idea_known))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { similar.forEach { k -> RtChip(k.name, false, { existing = k }, color = k.type.color(c), icon = k.type.icon) } }
        }
        if (existing == null) {
            ChipChoice(KnowledgeType.entries, t, { stringResource(it.labelRes) }, { t = it }, color = { it.color(c) })
            IrzField(short, { short = it }, stringResource(R.string.idea_pattern), placeholder = stringResource(R.string.idea_pattern_hint))
            IrzField(text, { text = it }, stringResource(R.string.idea_description), lines = 2)
        }
        if (work != null && idea == null) BarRangeFields(from, to, { from = it }, { to = it }, total)
        GlowButton(stringResource(R.string.action_save), {
            container.appScope.launch {
                val link = work?.takeIf { idea == null }?.let { KnowledgeLink(0, existing?.id ?: 0, it.id, null, LinkRole.MET, range?.first, range?.last) }
                val out = container.grow { r ->
                    val known = existing
                    if (known != null) r.addLink(link!!).copy(id = known.id)
                    else r.saveKnowledge(Knowledge(idea?.id ?: 0, t, label, short, text, idea?.createdAt ?: 0L), link)
                }
                kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Main) { onSaved(out.id) }
            }
            onDismiss()
        }, Modifier.fillMaxWidth().testTag("idea_save"), enabled = (existing != null && work != null || label.isNotBlank()) && !badBars)
    }
}
