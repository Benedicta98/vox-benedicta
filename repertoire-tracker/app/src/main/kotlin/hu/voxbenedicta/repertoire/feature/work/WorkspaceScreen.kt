package hu.voxbenedicta.repertoire.feature.work

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.DarkMode
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.LightMode
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.Piano
import androidx.compose.material.icons.rounded.PushPin
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material.icons.rounded.Repeat
import androidx.compose.material.icons.rounded.SkipNext
import androidx.compose.material.icons.rounded.SkipPrevious
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.irz.ActivityKind
import hu.voxbenedicta.repertoire.domain.irz.Material
import hu.voxbenedicta.repertoire.domain.irz.MaterialFormat
import hu.voxbenedicta.repertoire.domain.irz.MaterialRole
import hu.voxbenedicta.repertoire.domain.irz.Perspective
import hu.voxbenedicta.repertoire.domain.irz.PlaceMap
import hu.voxbenedicta.repertoire.domain.irz.WorkSection
import hu.voxbenedicta.repertoire.domain.irz.score.PlaybackOptions
import hu.voxbenedicta.repertoire.domain.irz.score.Score
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.EmptyState
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.irz.IrzField
import hu.voxbenedicta.repertoire.ui.irz.IrzSheet
import hu.voxbenedicta.repertoire.ui.irz.QuietNote
import hu.voxbenedicta.repertoire.ui.irz.barsText
import hu.voxbenedicta.repertoire.ui.irz.color
import hu.voxbenedicta.repertoire.ui.irz.icon
import hu.voxbenedicta.repertoire.ui.irz.labelRes
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.SilenceAmbience
import hu.voxbenedicta.repertoire.util.formatClock
import kotlinx.coroutines.launch

/** Where the desk opens: any part may be missing. Bars are 0-based. */
data class DeskArgs(
    val materialId: Long? = null, val bar: Int? = null, val range: IntRange? = null, val kind: ActivityKind? = null,
    val knowledgeId: Long? = null, val sectionId: Long? = null, val levelId: Long? = null,
)

private enum class DeskSheet { JUMP, SOUND, ANCHOR, DETAILS, IMPORT, AFTER, KEEP, IDEA }

/**
 * The desk: one calm surface for every material of a work. The *musical place* (a bar of the
 * work) belongs to the desk, not to a document, so changing the level, the score or the
 * recording keeps the musician where they were.
 */
@Composable
fun WorkspaceScreen(pieceId: Long, args: DeskArgs, navigator: Navigator, onDone: (() -> Unit)? = null) {
    val work = rememberWork(pieceId) ?: return Box(Modifier.fillMaxSize())
    SilenceAmbience()
    val container = LocalAppContainer.current
    val context = LocalContext.current
    val c = Rt.colors
    val scope = rememberCoroutineScope()
    val total = work.piece.totalBars
    val deck by container.deck.state.collectAsStateWithLifecycle()

    // The strip: the original, the levels from simple to rich, then everything else.
    val shelf = remember(work) { deskOrder(work) }
    var materialId by rememberSaveable { mutableLongStateOf(args.materialId ?: args.levelId?.let { work.scoreOf(it)?.id } ?: work.state?.lastMaterialId ?: -1L) }
    val material = shelf.firstOrNull { it.id == materialId } ?: shelf.firstOrNull()
    var bar by rememberSaveable { mutableIntStateOf((args.bar ?: args.range?.first ?: work.state?.lastBar ?: 0).coerceIn(0, (total - 1).coerceAtLeast(0))) }
    var rangeFrom by rememberSaveable { mutableIntStateOf(args.range?.first ?: -1) }
    var rangeTo by rememberSaveable { mutableIntStateOf(args.range?.last ?: -1) }
    val range = if (rangeFrom >= 0 && rangeTo >= rangeFrom && rangeTo < total) rangeFrom..rangeTo else null
    fun setRange(r: IntRange?) { rangeFrom = r?.first ?: -1; rangeTo = r?.last ?: -1; if (r != null && bar !in r) bar = r.first }

    var dark by rememberSaveable { mutableStateOf(c.isDark) }
    var zoom by rememberSaveable { mutableFloatStateOf(1f) }
    var roll by rememberSaveable { mutableStateOf(false) }
    var speed by rememberSaveable { mutableFloatStateOf(1f) }
    var countIn by rememberSaveable { mutableStateOf(false) }
    var loop by rememberSaveable { mutableStateOf(false) }
    var muted by remember { mutableStateOf(emptySet<Int>()) }
    var sheet by remember { mutableStateOf<DeskSheet?>(null) }
    var menu by remember { mutableStateOf(false) }
    val openedAt = rememberSaveable { container.time.elapsed() }
    val take = rememberTake(work, if (args.kind?.perspective == Perspective.IMPROVISE) hu.voxbenedicta.repertoire.domain.irz.CreationKind.IMPROVISATION else null, material?.levelId)
    LaunchedEffect(take.take) { if (take.take != null) sheet = DeskSheet.KEEP }

    val view = LocalView.current
    DisposableEffect(Unit) { view.keepScreenOn = true; onDispose { view.keepScreenOn = false; container.deck.stop() } }
    LifecycleEventEffect(Lifecycle.Event.ON_STOP) { container.deck.pause() }

    // The place is remembered with the work, for the next time and for the rest of the app.
    val leaveBar by rememberUpdatedState(bar)
    val leaveMaterial by rememberUpdatedState(material)
    DisposableEffect(pieceId) {
        onDispose {
            val m = leaveMaterial
            val b = leaveBar
            container.appScope.launch { container.irz.updateWork(pieceId) { it.copy(lastBar = b, lastMaterialId = m?.id, lastLevelId = m?.levelId, lastPerspective = m?.perspective ?: it.lastPerspective) } }
        }
    }

    if (material == null) {
        Column(Modifier.fillMaxSize().statusBarsPadding()) {
            hu.voxbenedicta.repertoire.ui.components.DetailTopBar(stringResource(R.string.desk_title), { navigator.back() }, subtitle = work.piece.title)
            EmptyState(RtIcons.Score, stringResource(R.string.desk_empty), stringResource(R.string.desk_empty_text)) {
                GlowButton(stringResource(R.string.import_title), { sheet = DeskSheet.IMPORT }, Modifier.testTag("desk_import"), icon = Icons.Rounded.Add)
            }
        }
        if (sheet == DeskSheet.IMPORT) ImportSheet(work, { sheet = null })
        return
    }

    val places = remember(work, material) { PlaceMap.of(material, total, work.data.anchors) }
    val place = places.toMaterial(bar)
    // What sounds when notes are asked for: the material itself, or the nearest score with notes.
    val soundSource = remember(work, material) {
        material.takeIf { it.format.readable && it.fileName != null } ?: material.levelId?.let { l -> work.scoreOf(l)?.takeIf { it.format.readable } } ?: work.readable.firstOrNull()
    }
    val score by produceState<Score?>(null, soundSource?.fileName) { value = soundSource?.let { runCatching { container.shelf.score(it) }.getOrNull() } }
    val soundPlaces = remember(work, soundSource) { soundSource?.let { PlaceMap.of(it, total, work.data.anchors) } }
    val timed = material.format.timed
    val notesPlaying = deck.playing && deck.key == "desk:${soundSource?.id}"

    // The sounding measure leads the place.
    LaunchedEffect(deck.measure, notesPlaying) { val m = deck.measure; if (notesPlaying && m != null) soundPlaces?.let { bar = it.toBar(m.toLong()).value.toInt() } }
    // So does the running recording.
    LaunchedEffect(deck.positionMs, deck.playing) { if (timed && deck.playing && deck.key == "m${material.id}") bar = places.toBar(deck.positionMs).value.toInt().coerceIn(0, total - 1) }

    fun playNotes(from: Int = bar) {
        val s = score ?: return
        val map = soundPlaces ?: return
        val r = range?.takeIf { loop || from in it }
        val first = map.toMaterial(if (loop && r != null) r.first else from).value.toInt()
        val last = if (r != null) map.toMaterial(r.last).value.toInt() else s.size - 1
        scope.launch {
            container.deck.playScore("desk:${soundSource!!.id}", s, PlaybackOptions(first, last.coerceAtLeast(first), speed.toDouble(), mutedParts = muted, countIn = countIn), loop && r != null)
        }
    }
    fun jump(to: Int) {
        bar = to.coerceIn(0, total - 1)
        if (timed) container.deck.seekTo(places.toMaterial(bar).value) else if (notesPlaying) playNotes(bar)
    }
    fun switchTo(m: Material) {
        if (m.id == material.id) return
        if (timed) container.deck.stop()
        materialId = m.id
        roll = false
        if (notesPlaying && (m.format.timed)) container.deck.stop()
    }

    Column(Modifier.fillMaxSize().background(paperColor(dark))) {
        // Top line: where we are, nothing else.
        Row(Modifier.fillMaxWidth().background(c.surface).statusBarsPadding().padding(horizontal = 8.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            IconCircleButton(RtIcons.Back, stringResource(R.string.action_back), { navigator.back() }, size = 42.dp)
            Column(Modifier.weight(1f).padding(horizontal = 10.dp)) {
                Text(work.piece.title, style = MaterialTheme.typography.labelMedium, color = c.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(args.kind?.let { stringResource(it.labelRes) } ?: work.levelOf(material)?.name ?: material.title, style = MaterialTheme.typography.titleMedium, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.testTag("desk_title"))
            }
            IconCircleButton(if (dark) Icons.Rounded.LightMode else Icons.Rounded.DarkMode, stringResource(if (dark) R.string.desk_day else R.string.desk_night), { dark = !dark }, size = 42.dp)
            Spacer(Modifier.width(6.dp))
            Box {
                IconCircleButton(Icons.Rounded.MoreVert, stringResource(R.string.action_more), { menu = true }, size = 42.dp, modifier = Modifier.testTag("desk_menu"))
                DropdownMenu(menu, { menu = false }, containerColor = c.surfaceRaised) {
                    @Composable fun item(res: Int, icon: ImageVector, action: () -> Unit) = DropdownMenuItem({ Text(stringResource(res)) }, { menu = false; action() }, leadingIcon = { Icon(icon, null) })
                    if (material.format.paged || timed) item(R.string.desk_anchor, Icons.Rounded.PushPin) { sheet = DeskSheet.ANCHOR }
                    if (material.format.readable && material.format != MaterialFormat.MIDI) item(if (roll) R.string.desk_as_score else R.string.desk_as_roll, Icons.Rounded.Piano) { roll = !roll }
                    item(R.string.desk_new_idea, RtIcons.Constellation) { sheet = DeskSheet.IDEA }
                    item(R.string.desk_details, RtIcons.Settings) { sheet = DeskSheet.DETAILS }
                    item(R.string.import_title, Icons.Rounded.Add) { sheet = DeskSheet.IMPORT }
                }
            }
        }

        Box(Modifier.weight(1f).fillMaxWidth()) {
            DeskContent(
                work, material, place.value, range?.let { r -> places.toMaterial(r.first).value.toInt()..places.toMaterial(r.last).value.toInt() }.takeIf { material.format.readable }, zoom, dark, roll, score.takeIf { soundSource?.id == material.id },
                onPlace = { v -> bar = places.toBar(v).value.toInt().coerceIn(0, total - 1); if (notesPlaying) playNotes(bar) },
                onScrolled = { v -> if (!notesPlaying) bar = places.toBar(v).value.toInt().coerceIn(0, total - 1) },
                onBars = { r -> if (r.last < total) { setRange(r.takeIf { it.first != it.last }); bar = r.first; if (!material.isScore) (work.readable.firstOrNull() ?: work.original)?.let { switchTo(it) } } },
                onZoom = { z -> zoom = (zoom * z).coerceIn(if (material.format.readable) 0.6f else 1f, 4f) },
            )
            if (material.format.paged || material.format == MaterialFormat.IMAGE || material.format.readable && !roll && material.format != MaterialFormat.MIDI) {
                Column(Modifier.align(Alignment.BottomEnd).padding(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    IconCircleButton(Icons.Rounded.Add, stringResource(R.string.desk_larger), { zoom = (zoom * 1.2f).coerceAtMost(4f) }, size = 40.dp)
                    IconCircleButton(Icons.Rounded.Remove, stringResource(R.string.desk_smaller), { zoom = (zoom / 1.2f).coerceAtLeast(if (material.format.readable) 0.6f else 1f) }, size = 40.dp)
                }
            }
        }

        // The desk's edge: place, layers, sound.
        Column(Modifier.fillMaxWidth().background(c.surface).navigationBarsPadding().padding(top = 8.dp, bottom = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 14.dp), verticalAlignment = Alignment.CenterVertically) {
                val section = work.sectionAt(bar)
                Column(Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).clickable(role = Role.Button) { sheet = DeskSheet.JUMP }.testTag("desk_place").padding(horizontal = 6.dp, vertical = 4.dp)) {
                    Text((if (place.exact || material.format == MaterialFormat.TEXT) "" else stringResource(R.string.desk_about) + " ") + barsText(bar..bar), style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                    Text(range?.let { r -> work.sections.firstOrNull { it.bars == r }?.name ?: barsText(r) } ?: section?.name ?: stringResource(R.string.desk_tap_to_jump), style = MaterialTheme.typography.bodySmall, color = if (range != null) c.gold else c.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                GlowButton(stringResource(R.string.desk_done), { sheet = DeskSheet.AFTER }, Modifier.testTag("desk_done"), icon = RtIcons.Check, compact = true)
            }
            LayerStrip(work, shelf, material, ::switchTo)
            Row(Modifier.fillMaxWidth().padding(horizontal = 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                val canPlay = timed || score != null
                IconCircleButton(Icons.Rounded.SkipPrevious, stringResource(R.string.desk_previous), { jump(neighbour(work, bar, -1)) }, size = 44.dp)
                IconCircleButton(
                    if (timed && deck.playing || notesPlaying) RtIcons.Pause else RtIcons.Play, stringResource(if (deck.playing) R.string.desk_pause else R.string.desk_play),
                    {
                        when {
                            take.running -> Unit
                            timed -> if (deck.playing) container.deck.pause() else container.deck.play()
                            notesPlaying -> container.deck.pause()
                            else -> playNotes()
                        }
                    },
                    Modifier.testTag("desk_play"), tint = c.gold, size = 54.dp, enabled = canPlay && !take.running, filled = true,
                )
                IconCircleButton(Icons.Rounded.SkipNext, stringResource(R.string.desk_next), { jump(neighbour(work, bar, 1)) }, size = 44.dp)
                IconCircleButton(Icons.Rounded.Repeat, stringResource(R.string.desk_loop), {
                    loop = !loop
                    if (range == null && loop) setRange(work.sectionAt(bar)?.bars ?: (bar..minOf(bar + 3, total - 1)))
                    if (timed) container.deck.setLoop(if (loop) loopMs(places, range ?: work.sectionAt(bar)?.bars ?: (bar..minOf(bar + 3, total - 1)), total) else null)
                }, Modifier.semantics { selected = loop }, tint = if (loop) c.teal else c.textSecondary, size = 44.dp, enabled = canPlay)
                Box(
                    Modifier.clip(CircleShape).background(c.surfaceRaised).clickable(role = Role.Button) { sheet = DeskSheet.SOUND }.heightIn(min = 44.dp).widthIn(min = 56.dp).padding(horizontal = 10.dp).testTag("desk_sound"),
                    contentAlignment = Alignment.Center,
                ) {
                    val label = stringResource(R.string.desk_sound)
                    Text("${(speed * 100).toInt()}%", style = MaterialTheme.typography.labelLarge, color = c.textPrimary, modifier = Modifier.semantics { contentDescription = "$label ${(speed * 100).toInt()}%" })
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (take.running) Text(formatClock(take.elapsed), style = MaterialTheme.typography.labelLarge, color = c.danger, modifier = Modifier.padding(end = 6.dp))
                    IconCircleButton(if (take.running) RtIcons.Stop else Icons.Rounded.Mic, stringResource(if (take.running) R.string.record_stop else R.string.record_start), { take.toggle() }, Modifier.testTag("desk_record"), tint = c.danger, size = 44.dp, filled = take.running)
                }
            }
            take.problem?.let { Text(stringResource(it), style = MaterialTheme.typography.bodySmall, color = c.danger, modifier = Modifier.padding(horizontal = 20.dp)) }
        }
    }

    when (sheet) {
        DeskSheet.JUMP -> JumpSheet(work, bar, range, { sheet = null }, onBar = { jump(it); sheet = null }, onRange = { setRange(it); if (it != null) jump(it.first); if (loop && timed) container.deck.setLoop(it?.let { r -> loopMs(places, r, total) }); sheet = null })
        DeskSheet.SOUND -> IrzSheet(stringResource(R.string.desk_sound), { sheet = null }) {
            EyebrowLine(stringResource(R.string.sound_speed))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(0.4f, 0.5f, 0.6f, 0.7f, 0.8f, 0.9f, 1f, 1.1f, 1.25f).forEach { v -> RtChip("${Math.round(v * 100)}%", speed == v, { speed = v; if (timed) container.deck.setSpeed(v) else if (notesPlaying) playNotes(bar) }) }
            }
            if (!timed) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(stringResource(R.string.sound_count_in), style = MaterialTheme.typography.bodyLarge, color = c.textPrimary, modifier = Modifier.weight(1f))
                    Switch(countIn, { countIn = it })
                }
                val parts = score?.parts.orEmpty()
                if (parts.size > 1) {
                    EyebrowLine(stringResource(R.string.sound_voices))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        parts.forEachIndexed { i, p -> RtChip(p.name.ifBlank { stringResource(R.string.sound_voice_n, i + 1) }, i !in muted, { muted = if (i in muted) muted - i else (muted + i).takeIf { it.size < parts.size } ?: muted; if (notesPlaying) playNotes(bar) }, color = c.teal) }
                    }
                }
                QuietNote(if (soundSource == null) stringResource(R.string.sound_none) else if (soundSource.id != material.id) stringResource(R.string.sound_from, soundSource.title) else stringResource(R.string.sound_note))
            }
        }
        DeskSheet.ANCHOR -> AnchorSheet(work, material, bar, if (timed) deck.positionMs else place.value) { sheet = null }
        DeskSheet.DETAILS -> MaterialSheet(work, material) { sheet = null }
        DeskSheet.IMPORT -> ImportSheet(work, { sheet = null })
        DeskSheet.IDEA -> KnowledgeSheet(work, null, range ?: bar..bar, { sheet = null })
        DeskSheet.KEEP -> IrzSheet(stringResource(R.string.record_title), { take.putAside(); sheet = null }, eyebrow = work.piece.title) {
            KeepTake(work, take, levelId = material.levelId, ideaId = args.knowledgeId, own = if (args.kind?.perspective == Perspective.IMPROVISE) hu.voxbenedicta.repertoire.domain.irz.CreationKind.IMPROVISATION else null) { sheet = null }
            GhostButton(stringResource(R.string.record_drop), { take.drop(); sheet = null }, Modifier.fillMaxWidth(), color = c.danger, compact = true)
        }
        DeskSheet.AFTER -> AfterSheet(
            work, args.kind ?: kindOf(material), range ?: bar..bar, ((container.time.elapsed() - openedAt) / 60_000).toInt().coerceIn(0, 600),
            sectionId = args.sectionId ?: range?.let { r -> work.sections.firstOrNull { it.bars == r }?.id }, levelId = material.levelId, knowledgeId = args.knowledgeId,
            onDismiss = { sheet = null }, onSaved = { sheet = null; if (onDone != null) onDone() else navigator.back() },
        )
        null -> Unit
    }
}

/** What working with a material usually is; the musician's step says it better when there is one. */
private fun kindOf(m: Material): ActivityKind = when (m.role) {
    MaterialRole.ORIGINAL_SCORE, MaterialRole.OTHER -> ActivityKind.PLAY_SECTION
    MaterialRole.LEVEL_SCORE -> ActivityKind.PLAY_LEVEL
    MaterialRole.HARMONIC_REDUCTION, MaterialRole.ANALYSIS -> ActivityKind.ANALYSE
    MaterialRole.IMPROVISATION_MODEL -> ActivityKind.IMPROVISE_MODEL
    MaterialRole.COMPOSITION_TASK -> ActivityKind.WRITE_FRAGMENT
    MaterialRole.EAR_TRAINING -> ActivityKind.SING_VOICE
    MaterialRole.REFERENCE_RECORDING, MaterialRole.OWN_RECORDING -> ActivityKind.LISTEN_REFERENCE
    MaterialRole.INTERPRETATION_GUIDE -> ActivityKind.INTERPRET
}

/** The original first, then the levels from the richest to the plainest, then the rest by role. */
internal fun deskOrder(work: WorkScope): List<Material> {
    val position = work.levels.withIndex().associate { (i, l) -> l.id to i }
    return work.materials.sortedWith(
        compareBy(
            { m -> when { m.role == MaterialRole.ORIGINAL_SCORE -> 0; m.levelId != null && m.isScore -> 1; else -> 2 + m.role.ordinal } },
            { m -> -(position[m.levelId] ?: 0) },
            { m -> if (m.format.readable) 0 else 1 },
            { it.id },
        ),
    )
}

/** The previous or next section border; four bars at a time where there are no sections. */
internal fun neighbour(work: WorkScope, bar: Int, step: Int): Int {
    val starts = (work.sections.map { it.startBar } + 0).distinct().sorted()
    if (starts.size < 2) return bar + 4 * step
    return if (step > 0) starts.firstOrNull { it > bar } ?: bar else starts.lastOrNull { it < bar } ?: 0
}

private fun loopMs(places: PlaceMap, r: IntRange, total: Int): LongRange {
    val end = if (r.last + 1 < total) places.toMaterial(r.last + 1).value else Long.MAX_VALUE
    return places.toMaterial(r.first).value..end
}

@Composable
private fun LayerStrip(work: WorkScope, shelf: List<Material>, current: Material, onSelect: (Material) -> Unit) {
    val c = Rt.colors
    val list = rememberLazyListState()
    val index = shelf.indexOfFirst { it.id == current.id }
    LaunchedEffect(index) { if (index >= 0) list.animateScrollToItem((index - 1).coerceAtLeast(0)) }
    LazyRow(Modifier.fillMaxWidth().testTag("desk_layers"), state = list, contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 14.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        itemsIndexed(shelf, key = { _, m -> m.id }) { _, m ->
            val on = m.id == current.id
            val color = if (m.levelId != null && m.isScore) c.violet else m.perspective?.color(c) ?: c.textSecondary
            val name = when {
                m.role == MaterialRole.ORIGINAL_SCORE -> stringResource(R.string.role_original)
                m.isScore -> work.levelOf(m)?.name ?: m.title
                else -> m.title
            }
            Row(
                Modifier.clip(RoundedCornerShape(12.dp)).background(if (on) color.copy(alpha = 0.22f) else c.surfaceRaised).clickable(role = Role.Tab) { onSelect(m) }
                    .semantics { selected = on }.testTag("layer_${m.id}").heightIn(min = 44.dp).widthIn(max = 220.dp).padding(horizontal = 12.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(m.format.icon, null, tint = color, modifier = Modifier.size(17.dp))
                Spacer(Modifier.width(7.dp))
                Text(name, style = MaterialTheme.typography.labelLarge, color = if (on) c.textPrimary else c.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

/** The right reader for the material. */
@Composable
private fun DeskContent(
    work: WorkScope, m: Material, place: Long, range: IntRange?, zoom: Float, dark: Boolean, roll: Boolean, score: Score?,
    onPlace: (Long) -> Unit, onScrolled: (Long) -> Unit, onBars: (IntRange) -> Unit, onZoom: (Float) -> Unit,
) {
    val container = LocalAppContainer.current
    val context = LocalContext.current
    var failed by remember(m.id, m.fileName) { mutableStateOf<String?>(null) }
    val missing = m.fileName != null && !container.materials.exists(m.fileName)
    val file = m.fileName?.let { container.materials.file(it) }
    @Composable fun message(text: String, open: Boolean) = Column(Modifier.fillMaxSize().padding(28.dp), verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically), horizontalAlignment = Alignment.CenterHorizontally) {
        Icon(m.format.icon, null, tint = inkColor(dark).copy(alpha = 0.6f), modifier = Modifier.size(44.dp))
        Text(text, style = MaterialTheme.typography.bodyLarge, color = inkColor(dark), textAlign = TextAlign.Center)
        if (open && file != null) GhostButton(stringResource(R.string.material_open_with), { openElsewhere(context, file, m) }, compact = true)
    }
    when {
        missing -> message(stringResource(R.string.material_missing), false)
        m.format == MaterialFormat.LINK || m.format != MaterialFormat.TEXT && file == null -> Column(Modifier.fillMaxSize().padding(28.dp), verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(m.title, style = MaterialTheme.typography.titleLarge, color = inkColor(dark), textAlign = TextAlign.Center)
            if (m.note.isNotBlank()) Text(m.note, style = MaterialTheme.typography.bodyMedium, color = inkColor(dark), textAlign = TextAlign.Center)
            m.url?.let { u -> GlowButton(stringResource(R.string.desk_open_link), { runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(u))) } }) }
        }
        m.format.readable -> {
            val xml by produceState<String?>(null, m.fileName) { if (m.format != MaterialFormat.MIDI) value = runCatching { container.shelf.xml(m) }.getOrElse { failed = it.message.orEmpty(); null } }
            when {
                (roll || failed != null || m.format == MaterialFormat.MIDI) && score != null -> PianoRollView(score, place.toInt(), range, dark, { onPlace(it.toLong()) }, { onScrolled(it.toLong()) }, Modifier.fillMaxSize())
                failed != null || m.length == null -> message(stringResource(R.string.desk_unreadable), true)
                xml != null -> {
                    var loading by remember(xml) { mutableStateOf(true) }
                    ScoreView(xml!!, place.toInt(), range, zoom, dark, { onPlace(it.toLong()) }, { onScrolled(it.toLong()) }, { loading = false }, { failed = it }, Modifier.fillMaxSize())
                    if (loading) Box(Modifier.fillMaxSize().background(paperColor(dark)), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = Rt.colors.gold) }
                }
            }
        }
        failed != null -> message(stringResource(R.string.desk_unreadable), true)
        m.format == MaterialFormat.PDF -> PdfView(file!!, place.toInt(), zoom, dark, onZoom, { onScrolled(it.toLong()) }, { failed = "" }, Modifier.fillMaxSize())
        m.format == MaterialFormat.IMAGE -> PictureView(file!!, zoom, dark, onZoom, { failed = "" }, Modifier.fillMaxSize())
        m.format == MaterialFormat.TEXT -> {
            val text by produceState(m.text, m.fileName) {
                if (value == null && file != null) value = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
                    runCatching { file.readText().take(400_000).let { t -> if (m.originalName.endsWith("html", true) || m.originalName.endsWith("htm", true)) plainFromHtml(t) else t } }.getOrDefault("")
                }
            }
            text?.let { TextView(it, dark, onBars, Modifier.fillMaxSize()) }
        }
        m.format.timed -> MediaPane(work, m, file!!, dark)
        else -> message(m.originalName.ifBlank { m.title }, true)
    }
}

@Composable
private fun JumpSheet(work: WorkScope, bar: Int, range: IntRange?, onDismiss: () -> Unit, onBar: (Int) -> Unit, onRange: (IntRange?) -> Unit) {
    val container = LocalAppContainer.current
    val c = Rt.colors
    val total = work.piece.totalBars
    var typed by rememberSaveable { mutableStateOf("${bar + 1}") }
    var from by rememberSaveable { mutableStateOf(range?.first?.plus(1)?.toString().orEmpty()) }
    var to by rememberSaveable { mutableStateOf(range?.last?.plus(1)?.toString().orEmpty()) }
    var name by rememberSaveable { mutableStateOf("") }
    val target = typed.toIntOrNull()?.minus(1)?.takeIf { it in 0 until total }
    val chosen = parseBars(from, to, total)
    IrzSheet(stringResource(R.string.jump_title), onDismiss, text = stringResource(R.string.jump_text)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            OutlinedTextField(typed, { v -> typed = v.filter { it.isDigit() }.take(4) }, Modifier.weight(1f).testTag("jump_bar"), label = { Text(stringResource(R.string.jump_bar)) }, singleLine = true, isError = target == null, keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = KeyboardType.Number), shape = RoundedCornerShape(14.dp))
            GlowButton(stringResource(R.string.jump_go), { onBar(target!!) }, Modifier.testTag("jump_go"), enabled = target != null, compact = true)
        }
        if (work.sections.isNotEmpty()) {
            EyebrowLine(stringResource(R.string.plan_sections))
            work.sections.forEach { s -> SectionLine(s, range == s.bars) { onRange(if (range == s.bars) null else s.bars) } }
        }
        EyebrowLine(stringResource(R.string.jump_range))
        BarRangeFields(from, to, { from = it }, { to = it }, total)
        GlowButton(stringResource(R.string.jump_use_range), { onRange(chosen) }, Modifier.fillMaxWidth(), enabled = chosen != null, compact = true)
        IrzField(name, { name = it }, stringResource(R.string.section_name), placeholder = stringResource(R.string.section_name_hint))
        GhostButton(stringResource(R.string.jump_save_section), { container.appScope.launch { container.irz.saveSection(WorkSection(0, work.id, name, chosen!!.first, chosen.last)) }; onRange(chosen) }, Modifier.fillMaxWidth(), enabled = chosen != null && name.isNotBlank(), compact = true)
        if (range != null) GhostButton(stringResource(R.string.jump_clear), { onRange(null) }, Modifier.fillMaxWidth(), color = c.textSecondary, compact = true)
    }
}

@Composable
internal fun SectionLine(s: WorkSection, on: Boolean, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val c = Rt.colors
    Row(
        modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(if (on) c.gold.copy(alpha = 0.16f) else c.surfaceRaised).clickable(role = Role.Button, onClick = onClick).heightIn(min = 48.dp).padding(horizontal = 14.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(s.name, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, modifier = Modifier.weight(1f))
        Text(barsText(s.bars), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
    }
}

/** Ties the current page or moment to a bar; each one makes switching more exact. */
@Composable
private fun AnchorSheet(work: WorkScope, m: Material, bar: Int, value: Long, onDismiss: () -> Unit) {
    val container = LocalAppContainer.current
    val c = Rt.colors
    val total = work.piece.totalBars
    val timed = m.format.timed
    var typed by rememberSaveable { mutableStateOf("${bar + 1}") }
    val target = typed.toIntOrNull()?.minus(1)?.takeIf { it in 0 until total }
    val anchors = work.data.anchors.filter { it.materialId == m.id }.sortedBy { it.bar }
    @Composable fun where(v: Long) = if (timed) formatClock(v) else stringResource(R.string.desk_page, v.toInt() + 1)
    IrzSheet(stringResource(R.string.anchor_title), onDismiss, eyebrow = where(value), text = stringResource(if (timed) R.string.anchor_text_time else R.string.anchor_text_page)) {
        OutlinedTextField(typed, { v -> typed = v.filter { it.isDigit() }.take(4) }, Modifier.fillMaxWidth().testTag("anchor_bar"), label = { Text(stringResource(if (timed) R.string.anchor_bar_time else R.string.anchor_bar_page)) }, singleLine = true, isError = target == null, keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = KeyboardType.Number), shape = RoundedCornerShape(14.dp))
        GlowButton(stringResource(R.string.action_save), { container.appScope.launch { container.irz.setAnchor(m.id, target!!, value) }; onDismiss() }, Modifier.fillMaxWidth().testTag("anchor_save"), enabled = target != null)
        anchors.forEach { a ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(barsText(a.bar..a.bar), style = MaterialTheme.typography.bodyLarge, color = c.textPrimary, modifier = Modifier.weight(1f))
                Text(where(a.value), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary)
                Spacer(Modifier.width(8.dp))
                IconCircleButton(Icons.Rounded.Delete, stringResource(R.string.action_delete), { container.appScope.launch { container.irz.deleteAnchor(m.id, a.bar) } }, size = 40.dp)
            }
        }
    }
}
