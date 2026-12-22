package hu.voxbenedicta.repertoire.feature.work

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringArrayResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.irz.ActivityKind
import hu.voxbenedicta.repertoire.domain.irz.Dimension
import hu.voxbenedicta.repertoire.domain.irz.Evidence
import hu.voxbenedicta.repertoire.domain.irz.EvidenceSource
import hu.voxbenedicta.repertoire.domain.irz.IrzActivity
import hu.voxbenedicta.repertoire.domain.irz.Perspective
import hu.voxbenedicta.repertoire.domain.irz.score.EarKind
import hu.voxbenedicta.repertoire.domain.irz.score.EarQuestion
import hu.voxbenedicta.repertoire.domain.irz.score.EarSection
import hu.voxbenedicta.repertoire.domain.irz.score.EarSource
import hu.voxbenedicta.repertoire.domain.irz.score.EarTraining
import hu.voxbenedicta.repertoire.domain.irz.score.PlaybackOptions
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.EmptyState
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.irz.IrzField
import hu.voxbenedicta.repertoire.ui.irz.QuietNote
import hu.voxbenedicta.repertoire.ui.irz.RealmScene
import hu.voxbenedicta.repertoire.ui.irz.barsText
import hu.voxbenedicta.repertoire.ui.irz.color
import hu.voxbenedicta.repertoire.ui.irz.labelRes
import hu.voxbenedicta.repertoire.ui.theme.NumeralStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.SilenceAmbience
import kotlinx.coroutines.launch

private class EarMaterial(val main: EarSource, val levels: List<EarSource>, val sections: List<EarSection>, val kinds: Set<EarKind>)

@Composable
private fun EarKind.label(): String = stringResource(
    when (this) {
        EarKind.WHICH_BAR -> R.string.ear_bar
        EarKind.WHICH_SECTION -> R.string.ear_section
        EarKind.WHICH_LEVEL -> R.string.ear_level
        EarKind.WHICH_CHORD -> R.string.ear_chord
        EarKind.WHICH_INTERVAL -> R.string.ear_interval
    },
)

/**
 * Hearing exercises made from the work's own notes. A finished round is the one place where the
 * app itself measures something; the result becomes "recorded" evidence of aural recognition.
 */
@Composable
fun EarTrainingScreen(pieceId: Long, navigator: Navigator, onDone: (() -> Unit)? = null) {
    val work = rememberWork(pieceId) ?: return Box(Modifier.fillMaxSize())
    val container = LocalAppContainer.current
    val c = Rt.colors
    val color = Perspective.LISTEN.color(c)
    val scope = rememberCoroutineScope()
    SilenceAmbience()
    DisposableEffect(Unit) { onDispose { container.deck.stop() } }
    var loading by remember { mutableStateOf(true) }
    val material by produceState<EarMaterial?>(null, work.readable, work.sections) {
        loading = true
        value = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Default) {
            val main = work.readable.firstNotNullOfOrNull { m -> runCatching { EarSource(m.levelId ?: -1, "", container.shelf.score(m)) }.getOrNull() } ?: return@withContext null
            val original = work.readable.firstOrNull { it.levelId == null }?.let { m -> runCatching { EarSource(-1, "", container.shelf.score(m)) }.getOrNull() }
            val levels = work.levels.mapNotNull { l -> work.scoreOf(l.id)?.takeIf { it.format.readable }?.let { m -> runCatching { EarSource(l.id, l.name, container.shelf.score(m)) }.getOrNull() } } + listOfNotNull(original)
            val sections = work.sections.filter { it.endBar < main.score.size }.map { EarSection(it.id, it.name, it.bars) }
            EarMaterial(main, levels, sections, EarTraining.available(main, levels, sections))
        }
        loading = false
    }
    var chosen by rememberSaveable { mutableStateOf(emptySet<EarKind>()) }
    var questions by remember { mutableStateOf<List<EarQuestion>>(emptyList()) }
    var at by remember { mutableIntStateOf(0) }
    var answered by remember { mutableIntStateOf(-1) }
    var correct by remember { mutableIntStateOf(0) }
    var startedAt by remember { mutableStateOf(0L) }
    var finished by remember { mutableStateOf(false) }
    val original = stringResource(R.string.role_original)
    val deck by container.deck.state.collectAsStateWithLifecycle()

    fun play(q: EarQuestion, m: EarMaterial) {
        scope.launch {
            if (q.kind == EarKind.WHICH_INTERVAL) container.deck.playScore("ear", EarTraining.intervalScore(q.notes), PlaybackOptions())
            else {
                val s = if (q.kind == EarKind.WHICH_LEVEL) m.levels[q.scoreIndex].score else m.main.score
                container.deck.playScore("ear", s, PlaybackOptions(q.bars.first, q.bars.last))
            }
        }
    }
    fun begin(m: EarMaterial) {
        val kinds = chosen.ifEmpty { m.kinds }
        questions = EarTraining.questions(kinds, m.main, m.levels, m.sections, container.time.now())
        at = 0; answered = -1; correct = 0; finished = false; startedAt = container.time.elapsed()
        questions.firstOrNull()?.let { play(it, m) }
    }

    Column(Modifier.fillMaxSize()) {
        DetailTopBar(stringResource(R.string.ear_title), { navigator.back() }, subtitle = work.piece.title)
        val m = material
        when {
            loading -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = color) }
            m == null || m.kinds.isEmpty() -> Box(Modifier.padding(16.dp)) { EmptyState(RtIcons.Score, stringResource(R.string.ear_none), stringResource(R.string.ear_needs_score)) { GlowButton(stringResource(R.string.import_title), { navigator.openPiece(pieceId) }) } }
            questions.isEmpty() -> Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                Box(Modifier.fillMaxWidth().height(150.dp).clip(RoundedCornerShape(24.dp)).background(c.backgroundDeep.copy(alpha = 0.7f))) { RealmScene(Perspective.LISTEN, work.map.light(Perspective.LISTEN), Modifier.fillMaxSize()) }
                Text(stringResource(R.string.ear_intro), style = MaterialTheme.typography.bodyLarge, color = c.textSecondary)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    m.kinds.forEach { k -> RtChip(k.label(), k in chosen || chosen.isEmpty(), { chosen = (chosen.ifEmpty { m.kinds }).let { if (k in it) it - k else it + k }.ifEmpty { emptySet() } }, color = color) }
                }
                GlowButton(stringResource(R.string.ear_start), { begin(m) }, Modifier.fillMaxWidth().testTag("ear_start"), color = color)
                QuietNote(stringResource(R.string.ear_note))
            }
            finished -> EarResult(work, correct, questions.size, ((container.time.elapsed() - startedAt) / 60_000).toInt(), { begin(m) }) { if (onDone != null) onDone() else navigator.back() }
            else -> {
                val q = questions[at]
                Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(14.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("${at + 1} / ${questions.size}", style = MaterialTheme.typography.labelLarge, color = c.textTertiary)
                    Text(q.kind.label(), style = MaterialTheme.typography.headlineSmall, color = c.textPrimary, textAlign = TextAlign.Center, modifier = Modifier.testTag("ear_question"))
                    GhostButton(stringResource(if (deck.playing) R.string.ear_playing else R.string.ear_again), { play(q, m) }, icon = RtIcons.Play, color = color)
                    val intervals = stringArrayResource(R.array.ear_intervals)
                    q.options.forEachIndexed { i, o ->
                        val text = when (q.kind) {
                            EarKind.WHICH_BAR -> barsText(o.number..o.number)
                            EarKind.WHICH_INTERVAL -> intervals.getOrElse(o.number - 1) { "${o.number}" }
                            EarKind.WHICH_LEVEL -> o.label.ifEmpty { original }
                            else -> o.label
                        }
                        val tone = when { answered < 0 -> c.outlineStrong; i == q.answer -> c.stateStable; i == answered -> c.danger; else -> c.outline }
                        Box(
                            Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(if (answered >= 0 && (i == q.answer || i == answered)) tone.copy(alpha = 0.18f) else c.surfaceRaised).border(1.dp, tone, RoundedCornerShape(16.dp))
                                .clickable(enabled = answered < 0, role = Role.Button) { answered = i; if (i == q.answer) correct++ }.heightIn(min = 56.dp).padding(14.dp).testTag("ear_option_$i"),
                            contentAlignment = Alignment.Center,
                        ) { Text(text, style = MaterialTheme.typography.titleMedium, color = c.textPrimary, textAlign = TextAlign.Center) }
                    }
                    if (answered >= 0) {
                        Text(stringResource(if (answered == q.answer) R.string.ear_right else R.string.ear_other, barsText(q.bars)), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center)
                        GlowButton(stringResource(if (at == questions.lastIndex) R.string.ear_finish else R.string.ear_next), {
                            container.deck.stop()
                            if (at == questions.lastIndex) finished = true else { at++; answered = -1; play(questions[at], m) }
                        }, Modifier.fillMaxWidth().testTag("ear_next"), color = color)
                        if (q.kind != EarKind.WHICH_INTERVAL) GhostButton(stringResource(R.string.ear_show), { container.deck.stop(); navigator.desk(pieceId, DeskArgs(bar = q.bars.first)) }, compact = true)
                    }
                }
            }
        }
    }
}

@Composable
private fun EarResult(work: WorkScope, correct: Int, total: Int, minutes: Int, onAgain: () -> Unit, onDone: () -> Unit) {
    val container = LocalAppContainer.current
    val c = Rt.colors
    val stage = EarTraining.stageFor(correct, total)
    var discovery by rememberSaveable { mutableStateOf("") }
    // Leaving in any way keeps the round, with the words if there are any.
    val words by androidx.compose.runtime.rememberUpdatedState(discovery)
    DisposableEffect(Unit) {
        onDispose {
            val text = words
            container.appScope.launch {
                container.grow { r ->
                    val a = r.addActivity(IrzActivity(pieceId = work.id, kind = ActivityKind.RECOGNISE, minutes = minutes, correct = correct, total = total, discovery = text))
                    val e = stage?.let { r.addEvidence(listOf(Evidence(pieceId = work.id, dimension = Dimension.AURAL, stage = it, source = EvidenceSource.RECORDED))) }
                    if (e == null) a else a + e
                }
            }
        }
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        LayeredCard(Modifier.fillMaxWidth(), accent = c.teal) {
            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("$correct / $total", style = NumeralStyle, color = c.textPrimary, modifier = Modifier.testTag("ear_result"))
                if (stage != null) Text(stringResource(Dimension.AURAL.labelRes) + ": " + stringResource(stage.labelRes), style = MaterialTheme.typography.titleMedium, color = c.teal)
                Text(stringResource(R.string.ear_result_text), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center)
            }
        }
        IrzField(discovery, { discovery = it }, stringResource(R.string.after_discovery), lines = 2, placeholder = stringResource(R.string.after_discovery_hint))
        GlowButton(stringResource(R.string.desk_done), {
            onDone()
        }, Modifier.fillMaxWidth().testTag("ear_done"))
        Row(Modifier.fillMaxWidth()) { GhostButton(stringResource(R.string.ear_round), onAgain, Modifier.fillMaxWidth(), compact = true) }
    }
}
