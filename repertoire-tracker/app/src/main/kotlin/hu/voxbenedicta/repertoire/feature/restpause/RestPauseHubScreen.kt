package hu.voxbenedicta.repertoire.feature.restpause

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.domain.restpause.RestPausePrefs
import hu.voxbenedicta.repertoire.domain.restpause.RpConfig
import hu.voxbenedicta.repertoire.domain.restpause.RpFormat
import hu.voxbenedicta.repertoire.domain.restpause.RpRecallPrompt
import hu.voxbenedicta.repertoire.domain.restpause.RpSlot
import hu.voxbenedicta.repertoire.domain.restpause.RpTemplates
import hu.voxbenedicta.repertoire.feature.settings.SettingToggle
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.MedallionIcon
import hu.voxbenedicta.repertoire.ui.components.RelicPanel
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.components.SectionHeader
import hu.voxbenedicta.repertoire.ui.components.drawGem
import hu.voxbenedicta.repertoire.ui.components.glowPulse
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.theme.DetailTitleStyle
import hu.voxbenedicta.repertoire.ui.theme.NumeralStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.formatDuration
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * The Rest-Pause hall: today's cycles, the open cycle to resume, yesterday's recall check and
 * the next cycle's setup (pieces in order, each with its own block shape, templates, timer
 * options). Nothing here asks for more: any cycle may stop at any time and still counts.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun RestPauseHubScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val scope = rememberCoroutineScope()
    val overview by container.overview.collectAsStateWithLifecycle()
    val settings by container.settings.settings.collectAsStateWithLifecycle()
    val prefs = settings.restPause
    val live by container.restPause.live.collectAsStateWithLifecycle()
    val normal by container.sessions.active.collectAsStateWithLifecycle()
    val templates by container.restPauseRepo.allTemplates.collectAsStateWithLifecycle(RpTemplates.BUILT_IN)
    val own by container.restPauseRepo.pieceConfigs.collectAsStateWithLifecycle(emptyMap())
    val today = remember(container) { container.todayEpochDay }
    val analytics by remember(container) { container.restPauseRepo.analytics(today, days = 1) }.collectAsStateWithLifecycle(null)
    val recall by remember(container) { container.restPauseRepo.recallPrompt(today) }.collectAsStateWithLifecycle(null)

    val pieces = remember(overview.pieces) { overview.pieces.filter { !it.archived } }
    val byId = remember(pieces) { pieces.associateBy { it.id } }
    val selected = remember { mutableStateListOf<Long>() }
    var initialised by remember { mutableStateOf(false) }
    LaunchedEffect(overview.loaded, pieces) {
        if (overview.loaded && !initialised) {
            initialised = true
            val last = prefs.lastPieceIds.filter { it in byId }
            selected.addAll(last.ifEmpty { pieces.filter { it.category == PieceCategory.ACTIVE }.take(3).map { it.id } })
        }
        selected.removeAll { it !in byId }
    }
    val defaultTemplate = RpTemplates.find(prefs.defaultTemplateId, templates) ?: RpTemplates.CLASSIC
    fun configOf(id: Long): RpConfig = own[id] ?: defaultTemplate.config

    var editing by remember { mutableStateOf<Long?>(null) }
    var newTemplate by remember { mutableStateOf(false) }

    val ordered = remember(pieces, selected.toList()) {
        selected.mapNotNull { byId[it] } + pieces.filter { it.id !in selected }
            .sortedWith(compareBy<Piece> { it.category.ordinal }.thenByDescending { it.lastPracticedAt ?: 0L })
    }
    val planSec = selected.sumOf { id -> configOf(id).let { it.plannedPracticeSec + it.plannedRestSec } } +
        (selected.size - 1).coerceAtLeast(0) * prefs.betweenPiecesSec
    val planPractice = selected.sumOf { configOf(it).plannedPracticeSec }

    fun setPrefs(t: (RestPausePrefs) -> RestPausePrefs) = container.settings.update { it.copy(restPause = t(it.restPause).sanitized()) }

    LazyColumn(
        Modifier.fillMaxSize().testTag("rp_hub"),
        contentPadding = PaddingValues(bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            DetailTopBar(
                stringResource(R.string.rp_title), onBack = { navigator.back() }, subtitle = stringResource(R.string.rp_eyebrow),
                actions = {
                    IconCircleButton(RtIcons.Astrolabe, stringResource(R.string.rp_analytics_title), { navigator.restPauseStats() }, modifier = Modifier.testTag("rp_open_stats"))
                },
            )
        }
        item { IntroPanel(Modifier.padding(horizontal = 16.dp)) }
        item { TodayPanel(analytics?.today?.netSec ?: 0, analytics?.today?.completedBlocks ?: 0, analytics?.today?.slots ?: emptySet(), analytics?.today?.cycles ?: 0, Modifier.padding(horizontal = 16.dp)) }

        if (normal != null) {
            item {
                RelicPanel(Modifier.padding(horizontal = 16.dp).fillMaxWidth(), accent = c.danger, emphasis = 0.7f) {
                    Text(stringResource(R.string.rp_session_running), style = MaterialTheme.typography.bodyMedium, color = c.textPrimary)
                    Spacer(Modifier.height(10.dp))
                    GhostButton(stringResource(R.string.action_finish), onClick = { scope.launch { container.finishSession() } }, icon = RtIcons.Stop, compact = true)
                }
            }
        }

        live?.let { l ->
            item {
                val now = container.time.elapsed()
                val v = l.run.view(now)
                RelicPanel(Modifier.padding(horizontal = 16.dp).fillMaxWidth().testTag("rp_open_cycle"), accent = RpPalette.practice(), emphasis = 1.2f) {
                    EyebrowLine(stringResource(R.string.rp_open_cycle_eyebrow, slotName(l.slot)))
                    Spacer(Modifier.height(4.dp))
                    Text(
                        stringResource(R.string.rp_open_cycle_progress, v.blocks.count { it.segmentsDone >= it.segmentsTotal }, v.blocks.size, formatDuration(v.netPracticeMs / 1000)),
                        style = DetailTitleStyle, color = c.textPrimary,
                    )
                    Spacer(Modifier.height(8.dp))
                    CycleBar(v.cycleFraction, Modifier.fillMaxWidth().height(6.dp))
                    Spacer(Modifier.height(12.dp))
                    if (l.sitting != null) {
                        GlowButton(stringResource(R.string.rp_back_to_cycle), onClick = { navigator.restPauseRun() }, icon = RtIcons.RestPause, modifier = Modifier.fillMaxWidth().testTag("rp_back_to_cycle"))
                    } else {
                        GlowButton(
                            stringResource(R.string.rp_resume_cycle), enabled = normal == null,
                            onClick = { scope.launch { container.resumeRestPause(); withContext(Dispatchers.Main.immediate) { navigator.restPauseRun() } } },
                            icon = RtIcons.Play, modifier = Modifier.fillMaxWidth().testTag("rp_resume_cycle"),
                        )
                        Spacer(Modifier.height(8.dp))
                        GhostButton(stringResource(R.string.rp_close_cycle), onClick = { container.appScope.launch { container.endRestPause(keepOpen = false) } }, compact = true, modifier = Modifier.fillMaxWidth())
                        Text(stringResource(R.string.rp_close_cycle_note), style = MaterialTheme.typography.bodySmall, color = c.textTertiary, modifier = Modifier.padding(top = 6.dp))
                    }
                }
            }
        }

        recall?.let { r ->
            item { RecallPanel(r, byId, onRate = { id, score -> scope.launch { container.restPauseRepo.saveRecall(id, r.practiceEpochDay, score) } }, Modifier.padding(horizontal = 16.dp)) }
        }

        item {
            SectionHeader(
                stringResource(R.string.rp_new_cycle), eyebrow = stringResource(R.string.rp_new_cycle_eyebrow, selected.size),
                modifier = Modifier.padding(horizontal = 20.dp).padding(top = 6.dp),
            )
        }
        if (pieces.isEmpty()) {
            item { Text(stringResource(R.string.practice_no_pieces), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, modifier = Modifier.padding(horizontal = 20.dp)) }
        }
        items(ordered, key = { it.id }) { p ->
            val idx = selected.indexOf(p.id)
            PieceRow(
                piece = p,
                order = idx.takeIf { it >= 0 }?.plus(1),
                config = configOf(p.id),
                ownShape = p.id in own,
                canUp = idx > 0,
                canDown = idx >= 0 && idx < selected.lastIndex,
                onToggle = { if (idx >= 0) selected.remove(p.id) else selected.add(p.id) },
                onUp = { if (idx > 0) { selected.removeAt(idx); selected.add(idx - 1, p.id) } },
                onDown = { if (idx >= 0 && idx < selected.lastIndex) { selected.removeAt(idx); selected.add(idx + 1, p.id) } },
                onTune = { editing = p.id },
                modifier = Modifier.padding(horizontal = 16.dp),
            )
        }

        item {
            RelicPanel(Modifier.padding(horizontal = 16.dp).fillMaxWidth(), accent = c.gold, emphasis = 0.8f) {
                EyebrowLine(stringResource(R.string.rp_default_shape))
                Spacer(Modifier.height(4.dp))
                Text(stringResource(R.string.rp_default_shape_note), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
                Spacer(Modifier.height(10.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    for (t in templates) {
                        RtChip(
                            templateName(t), selected = t.id == defaultTemplate.id,
                            onClick = { setPrefs { it.copy(defaultTemplateId = t.id) } },
                            modifier = Modifier.testTag("rp_tpl_${t.id}"),
                        )
                    }
                }
                Spacer(Modifier.height(10.dp))
                Text(shapeText(defaultTemplate.config), style = MaterialTheme.typography.labelLarge, color = c.textSecondary)
                Spacer(Modifier.height(4.dp))
                ShapeStrip(defaultTemplate.config)
                Spacer(Modifier.height(10.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    GhostButton(stringResource(R.string.rp_new_template), onClick = { newTemplate = true }, icon = RtIcons.Add, compact = true, modifier = Modifier.testTag("rp_new_template"))
                    if (defaultTemplate.id > 0) {
                        GhostButton(stringResource(R.string.action_delete), onClick = { scope.launch { container.restPauseRepo.deleteTemplate(defaultTemplate.id) } }, compact = true)
                    }
                }
            }
        }

        item {
            RelicPanel(Modifier.padding(horizontal = 16.dp).fillMaxWidth(), accent = c.teal, emphasis = 0.8f) {
                EyebrowLine(stringResource(R.string.rp_timer_options))
                Spacer(Modifier.height(8.dp))
                Text(stringResource(R.string.rp_between_pieces), style = MaterialTheme.typography.labelLarge, color = c.textPrimary)
                Spacer(Modifier.height(6.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    for (sec in RestPausePrefs.BETWEEN_CHOICES) {
                        RtChip(
                            if (sec == 0) stringResource(R.string.rp_none) else RpFormat.short(sec), selected = prefs.betweenPiecesSec == sec,
                            onClick = { setPrefs { it.copy(betweenPiecesSec = sec) } }, color = c.violet,
                        )
                    }
                }
                Spacer(Modifier.height(10.dp))
                SettingToggle(stringResource(R.string.rp_auto_advance), stringResource(R.string.rp_auto_advance_sub), prefs.autoAdvance) { v -> setPrefs { it.copy(autoAdvance = v) } }
                SettingToggle(stringResource(R.string.rp_sound), stringResource(R.string.rp_sound_sub), prefs.sound) { v -> setPrefs { it.copy(sound = v) } }
                SettingToggle(stringResource(R.string.rp_vibration), null, prefs.vibration) { v -> setPrefs { it.copy(vibration = v) } }
                SettingToggle(stringResource(R.string.rp_rotate), stringResource(R.string.rp_rotate_sub), prefs.rotateOrder) { v -> setPrefs { it.copy(rotateOrder = v) } }
                SettingToggle(stringResource(R.string.rp_ask_ratings), stringResource(R.string.rp_ask_ratings_sub), prefs.askRatings) { v -> setPrefs { it.copy(askRatings = v) } }
                SettingToggle(stringResource(R.string.rp_keep_screen), stringResource(R.string.rp_keep_screen_sub), prefs.keepScreenOn) { v -> setPrefs { it.copy(keepScreenOn = v) } }
            }
        }

        item {
            Column(Modifier.padding(horizontal = 16.dp)) {
                if (selected.isNotEmpty()) {
                    Text(
                        stringResource(R.string.rp_plan_summary, selected.size, formatDuration(planSec.toLong()), formatDuration(planPractice.toLong())),
                        style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, modifier = Modifier.padding(horizontal = 4.dp, vertical = 6.dp),
                    )
                }
                GlowButton(
                    stringResource(if (live != null) R.string.rp_start_new_cycle else R.string.rp_start_cycle),
                    enabled = selected.isNotEmpty() && normal == null && live?.sitting == null,
                    onClick = { scope.launch { container.startRestPause(selected.toList()); withContext(Dispatchers.Main.immediate) { navigator.restPauseRun() } } },
                    icon = RtIcons.RestPause,
                    modifier = Modifier.fillMaxWidth().testTag("rp_start"),
                )
                if (live != null && live?.sitting == null) {
                    Text(stringResource(R.string.rp_start_closes_open), style = MaterialTheme.typography.bodySmall, color = c.textTertiary, modifier = Modifier.padding(top = 6.dp, start = 4.dp))
                }
            }
        }
    }

    editing?.let { id ->
        val p = byId[id]
        if (p != null) {
            ConfigEditorDialog(
                title = p.title,
                initial = configOf(id),
                templates = templates,
                onDismiss = { editing = null },
                onSave = { cfg -> scope.launch { container.restPauseRepo.setPieceConfig(id, cfg) }; editing = null },
                onReset = if (id in own) ({ scope.launch { container.restPauseRepo.setPieceConfig(id, null) }; editing = null }) else null,
                onSaveTemplate = { name, cfg -> scope.launch { container.restPauseRepo.saveTemplate(name, cfg) } },
            )
        }
    }
    if (newTemplate) {
        ConfigEditorDialog(
            title = stringResource(R.string.rp_new_template),
            initial = defaultTemplate.config,
            templates = emptyList(),
            onDismiss = { newTemplate = false },
            onSave = { cfg ->
                scope.launch {
                    val id = container.restPauseRepo.saveTemplate("", cfg)
                    setPrefs { it.copy(defaultTemplateId = id) }
                }
                newTemplate = false
            },
            saveLabel = stringResource(R.string.rp_save_template),
        )
    }
}

@Composable
private fun IntroPanel(modifier: Modifier = Modifier) {
    val c = Rt.colors
    RelicPanel(modifier.fillMaxWidth(), accent = c.gold, emphasis = 1.2f) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.glowPulse(c.gold, radius = 52.dp, periodSec = 6f, strength = 0.7f), contentAlignment = Alignment.Center) {
                MedallionIcon(RtIcons.RestPause, c.gold, size = 60.dp)
            }
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.rp_intro_title), style = DetailTitleStyle, color = c.textPrimary)
                Spacer(Modifier.height(4.dp))
                Text(stringResource(R.string.rp_intro_body), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
            }
        }
        Spacer(Modifier.height(10.dp))
        Text(stringResource(R.string.rp_philosophy), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
    }
}

/** Today's cycles: the net practice, completed blocks and which of morning / afternoon / evening already had a cycle. */
@Composable
private fun TodayPanel(netSec: Long, blocks: Int, slots: Set<RpSlot>, cycles: Int, modifier: Modifier = Modifier) {
    val c = Rt.colors
    RelicPanel(modifier.fillMaxWidth().testTag("rp_today"), accent = c.teal, emphasis = 0.9f) {
        EyebrowLine(stringResource(R.string.rp_today))
        Spacer(Modifier.height(6.dp))
        Row(verticalAlignment = Alignment.Bottom) {
            Text(formatDuration(netSec), style = NumeralStyle.copy(fontSize = 30.sp, lineHeight = 34.sp), color = c.textPrimary)
            Spacer(Modifier.width(10.dp))
            Text(stringResource(R.string.rp_net_practice), style = MaterialTheme.typography.labelLarge, color = c.textSecondary, modifier = Modifier.padding(bottom = 4.dp))
        }
        Spacer(Modifier.height(4.dp))
        Text(stringResource(R.string.rp_today_line, blocks, cycles), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
        Spacer(Modifier.height(12.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            for (slot in RpSlot.entries) {
                val lit = slot in slots
                Row(
                    Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Canvas(Modifier.size(18.dp)) { drawGem(center, size.minDimension * 0.42f, if (lit) c.gold else c.textTertiary, filled = lit, alpha = if (lit) 1f else 0.6f) }
                    Spacer(Modifier.width(6.dp))
                    Text(slotName(slot), style = MaterialTheme.typography.labelMedium, color = if (lit) c.textPrimary else c.textTertiary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }
        Spacer(Modifier.height(8.dp))
        Text(stringResource(R.string.rp_slots_note), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
    }
}

@Composable
internal fun CycleBar(fraction: Float, modifier: Modifier = Modifier, color: Color = Rt.colors.gold) {
    val track = Rt.colors.surfaceHighest
    Canvas(modifier) {
        val h = size.height
        drawRoundRect(track, cornerRadius = androidx.compose.ui.geometry.CornerRadius(h / 2, h / 2))
        if (fraction > 0f) {
            drawRoundRect(
                Brush.horizontalGradient(listOf(color.copy(alpha = 0.7f), color)),
                size = androidx.compose.ui.geometry.Size(size.width * fraction.coerceIn(0f, 1f), h),
                cornerRadius = androidx.compose.ui.geometry.CornerRadius(h / 2, h / 2),
            )
        }
    }
}

@Composable
private fun PieceRow(
    piece: Piece,
    order: Int?,
    config: RpConfig,
    ownShape: Boolean,
    canUp: Boolean,
    canDown: Boolean,
    onToggle: () -> Unit,
    onUp: () -> Unit,
    onDown: () -> Unit,
    onTune: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = Rt.colors
    val chosen = order != null
    RelicPanel(
        modifier.fillMaxWidth().testTag("rp_piece_${piece.id}"),
        accent = if (chosen) c.gold else null,
        emphasis = if (chosen) 0.8f else 0.45f,
        ornaments = false,
        elevation = if (chosen) 6.dp else 2.dp,
        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(40.dp).clickable(role = Role.Checkbox, onClickLabel = stringResource(R.string.rp_choose_piece), onClick = onToggle),
                contentAlignment = Alignment.Center,
            ) {
                Canvas(Modifier.size(34.dp)) {
                    drawGem(center, size.minDimension * 0.46f, if (chosen) c.gold else c.textTertiary, filled = chosen, alpha = if (chosen) 1f else 0.55f)
                }
                if (order != null) Text("$order", style = NumeralStyle.copy(fontSize = 14.sp, lineHeight = 16.sp), color = c.onAccent)
            }
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f).clickable(onClick = onToggle)) {
                Text(piece.title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(piece.composer, style = MaterialTheme.typography.bodySmall, color = c.textTertiary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (chosen) {
                    Spacer(Modifier.height(4.dp))
                    Text(
                        (if (ownShape) stringResource(R.string.rp_own_shape) else stringResource(R.string.rp_default_shape_short)) + " · " + shapeText(config),
                        style = MaterialTheme.typography.labelSmall, color = if (ownShape) c.gold else c.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                    Spacer(Modifier.height(4.dp))
                    ShapeStrip(config, height = 7.dp)
                }
            }
            if (chosen) {
                Spacer(Modifier.width(6.dp))
                Column {
                    IconCircleButton(Icons.Rounded.KeyboardArrowUp, stringResource(R.string.rp_move_up), onUp, size = 30.dp, enabled = canUp, filled = false)
                    IconCircleButton(Icons.Rounded.KeyboardArrowDown, stringResource(R.string.rp_move_down), onDown, size = 30.dp, enabled = canDown, filled = false)
                }
                Spacer(Modifier.width(4.dp))
                IconCircleButton(Icons.Rounded.Tune, stringResource(R.string.rp_tune_piece), onTune, size = 38.dp, modifier = Modifier.testTag("rp_tune_${piece.id}"))
            }
        }
    }
}

/** The day after: how well does each piece come back? One tap per piece, entirely optional. */
@Composable
private fun RecallPanel(r: RpRecallPrompt, byId: Map<Long, Piece>, onRate: (Long, Int) -> Unit, modifier: Modifier = Modifier) {
    val c = Rt.colors
    RelicPanel(modifier.fillMaxWidth().testTag("rp_recall"), accent = c.violet, emphasis = 0.9f) {
        EyebrowLine(stringResource(R.string.rp_recall_eyebrow))
        Spacer(Modifier.height(4.dp))
        Text(stringResource(R.string.rp_recall_title), style = DetailTitleStyle, color = c.textPrimary)
        Spacer(Modifier.height(2.dp))
        Text(stringResource(R.string.rp_recall_body), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
        for (id in r.pieceIds) {
            val p = byId[id] ?: continue
            Spacer(Modifier.height(10.dp))
            RatingRow(
                p.title, stringResource(R.string.rp_recall_low), stringResource(R.string.rp_recall_high), null, c.violet,
                onChange = { v -> if (v != null) onRate(id, v) }, tag = "rp_recall_$id",
            )
        }
    }
}
