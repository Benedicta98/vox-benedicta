package hu.voxbenedicta.repertoire.feature.piece

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.MenuBook
import androidx.compose.material.icons.rounded.SelfImprovement
import hu.voxbenedicta.repertoire.domain.engage.SessionOrigin
import androidx.compose.ui.platform.testTag
import androidx.compose.material.icons.automirrored.rounded.Undo
import androidx.compose.material.icons.rounded.Archive
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.KeyboardDoubleArrowUp
import androidx.compose.material.icons.automirrored.rounded.Label
import androidx.compose.material.icons.rounded.SelectAll
import androidx.compose.material.icons.rounded.Straighten
import androidx.compose.material.icons.rounded.Timer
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.data.session.ActiveSession
import hu.voxbenedicta.repertoire.domain.milestone.PieceMilestones
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import hu.voxbenedicta.repertoire.domain.progress.ProgressEngine
import hu.voxbenedicta.repertoire.domain.stats.Estimate
import hu.voxbenedicta.repertoire.domain.stats.EstimateBasis
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.barmap.BarMap
import hu.voxbenedicta.repertoire.ui.barmap.SelectionTarget
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import kotlinx.coroutines.launch
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.PercentText
import hu.voxbenedicta.repertoire.ui.components.Pill
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.components.TripleRing
import hu.voxbenedicta.repertoire.ui.components.rememberCoverBitmap
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.theme.color
import hu.voxbenedicta.repertoire.ui.theme.icon
import hu.voxbenedicta.repertoire.ui.theme.labelRes
import hu.voxbenedicta.repertoire.ui.theme.onState
import hu.voxbenedicta.repertoire.ui.theme.stateColor
import hu.voxbenedicta.repertoire.ui.theme.transitionColor
import hu.voxbenedicta.repertoire.util.format1
import hu.voxbenedicta.repertoire.util.formatClock
import hu.voxbenedicta.repertoire.util.formatDuration
import hu.voxbenedicta.repertoire.util.rememberHaptics
import hu.voxbenedicta.repertoire.util.rtViewModel
import kotlinx.coroutines.delay
import hu.voxbenedicta.repertoire.domain.engage.Collections
import hu.voxbenedicta.repertoire.domain.engage.Rarity
import hu.voxbenedicta.repertoire.feature.engage.labelRes as eraLabelRes
import hu.voxbenedicta.repertoire.ui.brush
import hu.voxbenedicta.repertoire.ui.cards.CardSize
import hu.voxbenedicta.repertoire.ui.cards.LegendaryCard
import hu.voxbenedicta.repertoire.ui.cards.cardSpec
import hu.voxbenedicta.repertoire.ui.charts.GemRating
import hu.voxbenedicta.repertoire.ui.charts.metalTone
import hu.voxbenedicta.repertoire.ui.charts.starPoint
import hu.voxbenedicta.repertoire.ui.color
import hu.voxbenedicta.repertoire.ui.cosmos.LocalWorld
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.cosmos.TrackParallax
import hu.voxbenedicta.repertoire.ui.labelRes as rarityLabelRes
import hu.voxbenedicta.repertoire.ui.nextRarityRequirement
import hu.voxbenedicta.repertoire.ui.theme.NumeralStyle

@Composable
fun PieceScreen(pieceId: Long, startPractice: Boolean, navigator: Navigator) {
    val vm = rtViewModel(key = "piece-$pieceId") { PieceViewModel(it, pieceId) }
    val container = LocalAppContainer.current
    val piece by vm.piece.collectAsStateWithLifecycle()
    val ui by vm.ui.collectAsStateWithLifecycle()
    val canUndo by vm.canUndo.collectAsStateWithLifecycle()
    val estimates by vm.estimates.collectAsStateWithLifecycle()
    val session by container.sessions.active.collectAsStateWithLifecycle()
    val settings by container.settings.settings.collectAsStateWithLifecycle()
    val performed by container.engage.performedPieces.collectAsStateWithLifecycle(emptySet())
    val context = androidx.compose.ui.platform.LocalContext.current
    var autoStarted by rememberSaveable { mutableStateOf(false) }
    var showRange by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    val haptics = rememberHaptics()

    LaunchedEffect(startPractice) {
        if (startPractice && !autoStarted) {
            autoStarted = true
            vm.autoStart()
        }
    }

    val p = piece ?: run {
        Box(Modifier.fillMaxSize())
        return
    }
    val bridging = settings.bridgingEnabled
    val target = if (bridging) ui.target else SelectionTarget.BARS
    val selectedTransitions = remember(ui.selection, p.totalBars, target) {
        if (target == SelectionTarget.TRANSITIONS) ProgressEngine.transitionsForSelection(ui.selection, p.totalBars) else emptySet()
    }
    val scroll = rememberScrollState()
    TrackParallax(scroll)
    val rarity = Collections.cardRarity(p, performed = p.id in performed, bridging = bridging)

    Box(Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize()) {
            DetailTopBar(
                title = p.title,
                subtitle = p.composer,
                onBack = { navigator.back() },
            ) {
                IconCircleButton(
                    if (p.favorite) RtIcons.HeartFilled else RtIcons.Heart,
                    stringResource(if (p.favorite) R.string.favorite_remove else R.string.favorite_add),
                    { container.appScope.launch { container.repertoire.setFavorite(p.id, !p.favorite) } },
                    tint = if (p.favorite) Rt.colors.statePerformance else Rt.colors.textPrimary,
                    modifier = Modifier.testTag("favorite"),
                )
                PieceMenu(
                    piece = p,
                    onJournal = { navigator.journal(p.id) },
                    onShare = { hu.voxbenedicta.repertoire.util.ShareCard.share(context, p) },
                    onEdit = { navigator.editPiece(p.id) },
                    onCategory = vm::setCategory,
                    onArchive = { vm.setArchived(!p.archived) },
                    onDelete = { confirmDelete = true },
                )
            }
            BarMap(
                progress = p.progress,
                selection = ui.selection,
                onSelectionChange = vm::setSelection,
                modifier = Modifier.weight(1f),
                layout = settings.mapLayout,
                tileSize = settings.tileSize.dp.dp,
                showBridges = bridging,
                showIcons = settings.stateIconsEnabled,
                target = target,
                selectedTransitions = selectedTransitions,
                scrollState = scroll,
                bottomInset = if (ui.selection.isEmpty()) 150.dp else 250.dp,
                reveal = ui.reveal,
                contentDescription = stringResource(R.string.bar_map_description, p.stats.learned, p.totalBars),
                header = {
                    Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        PieceHero(
                            p, bridging, rarity,
                            onCard = { navigator.card(p.id) },
                            onUniverse = { navigator.universe(p.id) },
                            onScore = p.sourceUrl?.let { url ->
                                {
                                    runCatching {
                                        context.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url)))
                                    }
                                    Unit
                                }
                            },
                        )
                        val s = session
                        if (s != null && s.currentPieceId == p.id) {
                            TimerCard(s, onPause = vm::pauseTimer, onResume = vm::resumeTimer, onStop = vm::stopTimer)
                            EstimateCard(estimates?.learn, estimates?.stabilize, estimates?.practiceSeconds ?: 0, Modifier.fillMaxWidth())
                        } else {
                            hu.voxbenedicta.repertoire.ui.components.AdaptiveRow(Modifier.fillMaxWidth(), spacing = 8.dp) {
                                GlowButton(
                                    stringResource(R.string.action_flow), icon = Icons.Rounded.SelfImprovement, compact = true, color = Rt.colors.teal,
                                    onClick = {
                                        val sel = ui.selection.sorted()
                                        navigator.flow(p.id, if (sel.isNotEmpty() && sel.size <= 8) sel.first()..sel.last() else null, SessionOrigin.SELF)
                                    },
                                    modifier = Modifier.testTag("start_flow"),
                                )
                                GlowButton(
                                    stringResource(R.string.piece_chain), icon = hu.voxbenedicta.repertoire.ui.cosmos.RtIcons.Constellation, compact = true,
                                    onClick = {
                                        val sel = ui.selection.sorted()
                                        navigator.chain(p.id, if (sel.isNotEmpty() && sel.size <= 16) sel.first()..sel.last() else null)
                                    },
                                    modifier = Modifier.testTag("start_chain"),
                                )
                                GhostButton(stringResource(R.string.action_timer_short), onClick = { vm.startTimer() }, icon = Icons.Rounded.Timer, compact = true)
                            }
                            EstimateCard(estimates?.learn, estimates?.stabilize, estimates?.practiceSeconds ?: 0, Modifier.fillMaxWidth())
                        }
                        Legend(bridging)
                    }
                },
            )
        }
        ActionPanel(
            piece = p,
            selection = ui.selection,
            target = target,
            bridging = bridging,
            canUndo = canUndo,
            selectedTransitions = selectedTransitions,
            onTarget = vm::setTarget,
            // The bar map answers each change with its own haptic and sound (learned, stable, bridge, stage-ready).
            onApplyBars = { vm.applyBars(it) },
            onPromote = { vm.promote() },
            onApplyTransitions = { vm.applyTransitions(it) },
            onStep = vm::step,
            onRange = { showRange = true },
            onSelectAll = vm::selectAll,
            onClear = vm::clearSelection,
            onUndo = { haptics.tick(); vm.undo() },
            modifier = Modifier.align(Alignment.BottomCenter),
        )
    }

    if (showRange) {
        RangeDialog(
            total = p.totalBars,
            onDismiss = { showRange = false },
            onConfirm = { a, b -> vm.selectRange(a, b); showRange = false },
        )
    }
    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text(stringResource(R.string.delete_piece_title)) },
            text = { Text(stringResource(R.string.delete_piece_text, p.title)) },
            confirmButton = {
                TextButton(onClick = { confirmDelete = false; vm.delete { navigator.back() } }) {
                    Text(stringResource(R.string.action_delete), color = Rt.colors.danger)
                }
            },
            dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text(stringResource(R.string.cancel)) } },
        )
    }
}

@Composable
private fun PieceMenu(
    onJournal: () -> Unit,
    onShare: () -> Unit,
    piece: Piece,
    onEdit: () -> Unit,
    onCategory: (PieceCategory) -> Unit,
    onArchive: () -> Unit,
    onDelete: () -> Unit,
) {
    var open by remember { mutableStateOf(false) }
    var categories by remember { mutableStateOf(false) }
    Box {
        IconCircleButton(RtIcons.More, stringResource(R.string.more_options), { open = true })
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            DropdownMenuItem(text = { Text(stringResource(R.string.journal_title)) }, leadingIcon = { Icon(Icons.AutoMirrored.Rounded.MenuBook, null) }, onClick = { open = false; onJournal() })
            DropdownMenuItem(text = { Text(stringResource(R.string.share_card)) }, leadingIcon = { Icon(RtIcons.Share, null) }, onClick = { open = false; onShare() })
            DropdownMenuItem(text = { Text(stringResource(R.string.action_edit)) }, leadingIcon = { Icon(Icons.Rounded.Edit, null) }, onClick = { open = false; onEdit() })
            DropdownMenuItem(text = { Text(stringResource(R.string.action_change_category)) }, leadingIcon = { Icon(Icons.AutoMirrored.Rounded.Label, null) }, onClick = { open = false; categories = true })
            DropdownMenuItem(
                text = { Text(stringResource(if (piece.archived) R.string.action_unarchive else R.string.action_archive)) },
                leadingIcon = { Icon(if (piece.archived) Icons.Rounded.Unarchive else Icons.Rounded.Archive, null) },
                onClick = { open = false; onArchive() },
            )
            DropdownMenuItem(text = { Text(stringResource(R.string.action_delete)) }, leadingIcon = { Icon(Icons.Rounded.Delete, null) }, onClick = { open = false; onDelete() })
        }
        DropdownMenu(expanded = categories, onDismissRequest = { categories = false }) {
            PieceCategory.entries.forEach { cat ->
                DropdownMenuItem(
                    text = { Text(stringResource(cat.labelRes)) },
                    leadingIcon = { Icon(cat.icon, null, tint = cat.color()) },
                    onClick = { categories = false; onCategory(cat) },
                )
            }
        }
    }
}

@Composable
private fun PieceHero(
    p: Piece,
    bridging: Boolean,
    rarity: Rarity?,
    onCard: () -> Unit,
    onUniverse: () -> Unit,
    onScore: (() -> Unit)?,
) {
    val c = Rt.colors
    val s = p.stats
    val cover = rememberCoverBitmap(p.coverPath)
    LayeredCard(Modifier.fillMaxWidth(), accent = rarity?.color(c) ?: c.gold, contentPadding = androidx.compose.foundation.layout.PaddingValues(0.dp)) {
        Box {
            if (cover != null) {
                Image(cover, null, contentScale = ContentScale.Crop, modifier = Modifier.matchParentSize().alpha(0.28f))
                Box(Modifier.matchParentSize().background(Brush.horizontalGradient(listOf(c.surface.copy(alpha = 0.2f), c.surface.copy(alpha = 0.95f)))))
            }
            androidx.compose.foundation.layout.BoxWithConstraints(Modifier.padding(18.dp)) {
                val narrow = maxWidth < 330.dp
                Column {
                CardCrest(p, rarity, bridging, onCard)
                Spacer(Modifier.height(16.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    TripleRing(s.learnedFraction, s.stableFraction, s.performanceFraction, size = if (narrow) 100.dp else 124.dp) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            PercentText(s.learnedPercent, MaterialTheme.typography.displaySmall, c.textPrimary)
                            Text(stringResource(R.string.state_learned), style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
                        }
                    }
                    Spacer(Modifier.width(if (narrow) 12.dp else 16.dp))
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        StatLine(stringResource(R.string.state_learned), s.learnedPercent, s.learned, c.stateLearned, !narrow)
                        StatLine(stringResource(R.string.state_stable), s.stablePercent, s.stable, c.stateStable, !narrow)
                        StatLine(stringResource(R.string.state_performance), s.performancePercent, s.performanceReady, c.statePerformance, !narrow)
                        if (bridging && s.totalTransitions > 0) {
                            StatLine(stringResource(R.string.bridges), s.transitionPercent, s.stableTransitions, c.bridgeStable, !narrow)
                        }
                    }
                }
                Spacer(Modifier.height(12.dp))
                @OptIn(ExperimentalLayoutApi::class)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Pill(stringResource(p.category.labelRes), p.category.color(), icon = p.category.icon)
                    Pill(pluralStringResource(R.plurals.bars_total, p.totalBars, p.totalBars), c.textSecondary)
                    if (p.movement.isNotBlank()) Pill(p.movement, c.gold)
                    p.targetTempo?.let { Pill(stringResource(R.string.tempo_value, it), c.teal) }
                    if (p.archived) Pill(stringResource(R.string.archived), c.textTertiary)
                }
                if (p.notes.isNotBlank()) {
                    Spacer(Modifier.height(10.dp))
                    Text(p.notes, style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 4, overflow = TextOverflow.Ellipsis)
                }
                Spacer(Modifier.height(14.dp))
                MilestoneTrack(p)
                Spacer(Modifier.height(12.dp))
                @OptIn(ExperimentalLayoutApi::class)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    GhostButton(stringResource(R.string.piece_view_card), onClick = onCard, icon = RtIcons.Cards, compact = true, modifier = Modifier.testTag("piece_card"))
                    GhostButton(stringResource(R.string.piece_in_universe), onClick = onUniverse, icon = RtIcons.Universe, compact = true)
                    if (onScore != null) {
                        GhostButton(stringResource(R.string.piece_open_score), onClick = onScore, icon = RtIcons.Quill, compact = true, color = c.gold, modifier = Modifier.testTag("piece_score"))
                    }
                }
                }
            }
        }
    }
}

/** The piece's art card with its rarity, era, difficulty and the honest next step. */
@Composable
private fun CardCrest(p: Piece, rarity: Rarity?, bridging: Boolean, onCard: () -> Unit) {
    val c = Rt.colors
    Row(verticalAlignment = Alignment.CenterVertically) {
        LegendaryCard(p.cardSpec(), rarity, size = CardSize.MINI, onClick = onCard)
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            val era = p.era ?: hu.voxbenedicta.repertoire.domain.engage.Era.suggestFor(p.composer)
            Text(
                (if (era != null) stringResource(era.eraLabelRes) + " · " else "") + stringResource(R.string.piece_art_card),
                style = EyebrowStyle, color = c.gold, maxLines = 1, overflow = TextOverflow.Ellipsis,
            )
            Text(
                if (rarity != null) stringResource(rarity.rarityLabelRes) else stringResource(R.string.rarity_none),
                style = MaterialTheme.typography.headlineMedium.copy(brush = rarity?.brush(c) ?: androidx.compose.ui.graphics.SolidColor(c.textSecondary)),
                maxLines = 1, overflow = TextOverflow.Ellipsis,
            )
            Text(
                stringResource(nextRarityRequirement(rarity, bridging)),
                style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 3, overflow = TextOverflow.Ellipsis,
            )
            p.difficulty?.let { d ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(stringResource(R.string.field_difficulty), style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
                    Spacer(Modifier.width(6.dp))
                    GemRating(d, gemSize = 11.dp)
                }
            }
        }
    }
}

@Composable
private fun StatLine(label: String, percent: Int, count: Int, color: Color, showCount: Boolean = true) {
    val c = Rt.colors
    Row(verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(10.dp).clip(RoundedCornerShape(3.dp)).background(color))
        Spacer(Modifier.width(8.dp))
        Text(label, style = MaterialTheme.typography.labelMedium, color = c.textSecondary, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text("$percent%", style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
        if (showCount) {
            Spacer(Modifier.width(6.dp))
            Text("($count)", style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
        }
    }
}

/** Six milestone nodes on a glowing path. */
@Composable
private fun MilestoneTrack(p: Piece) {
    val c = Rt.colors
    val s = p.stats
    val reached = PieceMilestones.reached(s)
    Column(Modifier.fillMaxWidth()) {
        Text(stringResource(R.string.milestones).uppercase(), style = EyebrowStyle, color = c.teal)
        Spacer(Modifier.height(6.dp))
        val metal = metalTone(LocalWorld.current, c)
        Box(Modifier.fillMaxWidth().height(44.dp)) {
            Canvas(Modifier.fillMaxSize()) {
                val y = size.height * 0.35f
                val x0 = 14.dp.toPx()
                val x1 = size.width - 14.dp.toPx()
                // The unwalked road is a fine engraved line; the walked one a beam of light.
                drawLine(metal.copy(alpha = 0.3f), Offset(x0, y), Offset(x1, y), strokeWidth = 1.dp.toPx(), cap = StrokeCap.Round)
                val fx = x0 + (x1 - x0) * s.learnedFraction
                if (fx > x0) {
                    drawLine(c.gold.copy(alpha = 0.28f * c.glow + 0.05f), Offset(x0, y), Offset(fx, y), strokeWidth = 7.dp.toPx(), cap = StrokeCap.Round)
                    drawLine(Brush.horizontalGradient(listOf(c.teal, c.gold), startX = x0, endX = x1), Offset(x0, y), Offset(fx, y), strokeWidth = 2.5.dp.toPx(), cap = StrokeCap.Round)
                }
                PieceMilestones.THRESHOLDS.forEach { t ->
                    val x = x0 + (x1 - x0) * t / 100f
                    val done = t in reached
                    if (done) {
                        starPoint(Offset(x, y), 4.5.dp.toPx(), c.gold, halo = 0.45f * c.glow + 0.1f)
                    } else {
                        drawCircle(c.surface, radius = 5.dp.toPx(), center = Offset(x, y))
                        drawCircle(metal.copy(alpha = 0.55f), radius = 5.dp.toPx(), center = Offset(x, y), style = androidx.compose.ui.graphics.drawscope.Stroke(1.2.dp.toPx()))
                    }
                }
            }
            Row(Modifier.fillMaxWidth().align(Alignment.BottomCenter)) {
                PieceMilestones.THRESHOLDS.forEachIndexed { i, t ->
                    Text(
                        "$t%", style = MaterialTheme.typography.labelSmall,
                        color = if (t in reached) c.gold else c.textTertiary,
                        textAlign = when (i) { 0 -> TextAlign.Start; PieceMilestones.THRESHOLDS.lastIndex -> TextAlign.End; else -> TextAlign.Center },
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }
    }
}

/** One-line estimate that expands into the details on tap. */
@Composable
private fun EstimateCard(learn: Estimate?, stabilize: Estimate?, practiceSeconds: Long, modifier: Modifier = Modifier) {
    val c = Rt.colors
    var expanded by rememberSaveable { mutableStateOf(false) }
    LayeredCard(
        modifier, contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 14.dp, vertical = 10.dp),
        elevation = 2.dp, onClick = { expanded = !expanded },
    ) {
        Text(stringResource(R.string.estimate_title).uppercase(), style = EyebrowStyle, color = c.violet, maxLines = 1, overflow = TextOverflow.Ellipsis)
        when {
            learn == null -> Text(
                stringResource(R.string.estimate_short_none), style = MaterialTheme.typography.bodySmall, color = c.textSecondary,
            )
            learn.remainingBars == 0 -> Text(stringResource(R.string.estimate_done), style = MaterialTheme.typography.bodyMedium, color = c.stateStable)
            else -> {
                Text("≈ " + formatDuration(learn.seconds), style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                Text(stringResource(R.string.estimate_rate_short, learn.barsPerHour.format1()), style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
            }
        }
        if (expanded) {
            Spacer(Modifier.height(4.dp))
            if (learn == null) {
                Text(stringResource(R.string.estimate_not_enough), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
            } else if (learn.remainingBars > 0) {
                Text(pluralStringResource(R.plurals.estimate_to_learn, learn.remainingBars, learn.remainingBars), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                Text(
                    stringResource(
                        when (learn.basis) {
                            EstimateBasis.PIECE -> R.string.estimate_basis_piece
                            EstimateBasis.BLENDED -> R.string.estimate_basis_blended
                            EstimateBasis.REPERTOIRE -> R.string.estimate_basis_repertoire
                        },
                        learn.barsPerHour.format1(),
                    ),
                    style = MaterialTheme.typography.bodySmall, color = c.textTertiary,
                )
            }
            if (stabilize != null && stabilize.remainingBars > 0) {
                Text(
                    stringResource(R.string.estimate_stabilize, formatDuration(stabilize.seconds), stabilize.remainingBars),
                    style = MaterialTheme.typography.bodySmall, color = c.textSecondary,
                )
            }
            if (practiceSeconds > 0) {
                Text(stringResource(R.string.practice_time_total, formatDuration(practiceSeconds)), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
            }
        }
    }
}

@Composable
private fun Legend(bridging: Boolean) {
    val c = Rt.colors
    @OptIn(ExperimentalLayoutApi::class)
    FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        BarState.entries.forEach { state ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier.size(14.dp).clip(RoundedCornerShape(4.dp)).background(c.stateColor(state))
                        .border(1.dp, if (state == BarState.NOT_STARTED) c.stateNotStartedBorder else Color.Transparent, RoundedCornerShape(4.dp)),
                )
                Spacer(Modifier.width(5.dp))
                Text(stringResource(state.labelRes), style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
            }
        }
        if (bridging) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(width = 16.dp, height = 5.dp).clip(RoundedCornerShape(3.dp)).background(c.bridgeStable))
                Spacer(Modifier.width(5.dp))
                Text(stringResource(R.string.transition_stable), style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
            }
        }
    }
}

@Composable
private fun TimerCard(session: ActiveSession, onPause: () -> Unit, onResume: () -> Unit, onStop: () -> Unit) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    var now by remember { mutableLongStateOf(container.time.elapsed()) }
    LaunchedEffect(session.running) {
        while (session.running) {
            now = container.time.elapsed(); delay(250)
        }
        now = container.time.elapsed()
    }
    LayeredCard(Modifier.fillMaxWidth(), accent = c.teal, contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 16.dp, vertical = 12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.timer_on_piece).uppercase(), style = EyebrowStyle, color = c.teal)
                Text(formatClock(session.pieceMs(session.currentPieceId, now)), style = NumeralStyle.copy(fontSize = androidx.compose.ui.unit.TextUnit(32f, androidx.compose.ui.unit.TextUnitType.Sp)), color = c.textPrimary)
                Text(stringResource(R.string.timer_session_total, formatClock(session.totalMs(now))), style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
            }
            if (session.running) {
                IconCircleButton(RtIcons.Pause, stringResource(R.string.action_pause), onPause, size = 52.dp, tint = c.teal)
            } else {
                IconCircleButton(RtIcons.Play, stringResource(R.string.action_resume), onResume, size = 52.dp, tint = c.teal)
            }
            Spacer(Modifier.width(10.dp))
            IconCircleButton(RtIcons.Stop, stringResource(R.string.action_finish), onStop, size = 52.dp)
        }
    }
}

@Composable
private fun ActionPanel(
    piece: Piece,
    selection: Set<Int>,
    target: SelectionTarget,
    bridging: Boolean,
    canUndo: Boolean,
    selectedTransitions: Set<Int>,
    onTarget: (SelectionTarget) -> Unit,
    onApplyBars: (BarState) -> Unit,
    onPromote: () -> Unit,
    onApplyTransitions: (TransitionState) -> Unit,
    onStep: (Int) -> Unit,
    onRange: () -> Unit,
    onSelectAll: () -> Unit,
    onClear: () -> Unit,
    onUndo: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = Rt.colors
    val metal = metalTone(LocalWorld.current, c)
    val shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)
    Column(
        modifier
            .fillMaxWidth()
            .widthIn(max = 720.dp)
            .clip(shape)
            .background(Brush.verticalGradient(listOf(c.surfaceHighest, c.surface)))
            .background(Brush.radialGradient(listOf(c.gold.copy(alpha = 0.10f * c.glow), Color.Transparent), center = Offset(360f, 0f), radius = 900f))
            .border(1.dp, Brush.verticalGradient(listOf(metal.copy(alpha = 0.9f), metal.copy(alpha = 0.15f))), shape)
            .navigationBarsPadding()
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(
                    if (selection.isEmpty()) stringResource(R.string.selection_none) else pluralStringResource(R.plurals.selection_count, selection.size, selection.size),
                    style = MaterialTheme.typography.titleSmall, color = c.textPrimary,
                )
                Text(
                    if (selection.isEmpty()) stringResource(R.string.selection_hint) else describeSelection(selection, target, selectedTransitions),
                    style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis,
                )
            }
            if (selection.isNotEmpty()) {
                IconCircleButton(RtIcons.Close, stringResource(R.string.action_clear_selection), onClear, size = 40.dp)
                Spacer(Modifier.width(8.dp))
            }
            IconCircleButton(Icons.AutoMirrored.Rounded.Undo, stringResource(R.string.action_undo), onUndo, size = 40.dp, enabled = canUndo, tint = c.gold)
        }
        AnimatedContent(
            targetState = selection.isNotEmpty(),
            transitionSpec = { fadeIn() togetherWith fadeOut() },
            label = "panel",
        ) { hasSelection ->
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (hasSelection) {
                    if (bridging) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            RtChip(stringResource(R.string.tab_bars), target == SelectionTarget.BARS, { onTarget(SelectionTarget.BARS) })
                            RtChip(stringResource(R.string.tab_transitions), target == SelectionTarget.TRANSITIONS, { onTarget(SelectionTarget.TRANSITIONS) }, color = c.bridgeStable)
                        }
                    }
                    if (target == SelectionTarget.BARS) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            BarState.entries.forEach { state ->
                                StateButton(
                                    label = stringResource(state.labelRes), icon = state.icon,
                                    color = c.stateColor(state), onColor = c.onState(state),
                                    onClick = { onApplyBars(state) }, modifier = Modifier.weight(1f),
                                )
                            }
                            StateButton(
                                label = stringResource(R.string.action_promote), icon = Icons.Rounded.KeyboardDoubleArrowUp,
                                color = c.gold, onColor = c.onAccent, onClick = onPromote, modifier = Modifier.weight(1f),
                            )
                        }
                    } else {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            TransitionState.entries.forEach { state ->
                                StateButton(
                                    label = stringResource(state.labelRes), icon = state.icon,
                                    color = c.transitionColor(state), onColor = if (state == TransitionState.NONE) c.textSecondary else c.onAccent,
                                    onClick = { onApplyTransitions(state) }, modifier = Modifier.weight(1f),
                                    enabled = selectedTransitions.isNotEmpty(),
                                )
                            }
                        }
                    }
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    listOf(1, 2, 4, 8).forEach { n ->
                        QuickButton("+$n", onClick = { onStep(n) }, modifier = Modifier.weight(1f))
                    }
                    QuickIcon(Icons.Rounded.Straighten, stringResource(R.string.action_range), onRange)
                    QuickIcon(Icons.Rounded.SelectAll, stringResource(R.string.action_select_all), onSelectAll)
                }
            }
        }
    }
}

@Composable
private fun describeSelection(selection: Set<Int>, target: SelectionTarget, transitions: Set<Int>): String {
    if (target == SelectionTarget.TRANSITIONS) {
        if (transitions.isEmpty()) return stringResource(R.string.transitions_need_neighbours)
        return pluralStringResource(R.plurals.transitions_selected, transitions.size, transitions.size, transitions.sorted().take(4).joinToString { "${it + 1}→${it + 2}" } + if (transitions.size > 4) "…" else "")
    }
    val sorted = selection.sorted()
    val ranges = ArrayList<String>()
    var start = sorted.first()
    var prev = start
    for (i in sorted.drop(1)) {
        if (i == prev + 1) {
            prev = i; continue
        }
        ranges += if (start == prev) "${start + 1}" else "${start + 1}–${prev + 1}"
        start = i; prev = i
    }
    ranges += if (start == prev) "${start + 1}" else "${start + 1}–${prev + 1}"
    return stringResource(R.string.bars_label) + " " + ranges.take(4).joinToString(", ") + if (ranges.size > 4) "…" else ""
}

@Composable
private fun StateButton(
    label: String,
    icon: ImageVector,
    color: Color,
    onColor: Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
) {
    val c = Rt.colors
    Column(
        modifier
            .alpha(if (enabled) 1f else 0.4f)
            .clip(RoundedCornerShape(14.dp))
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .padding(vertical = 4.dp, horizontal = 2.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(
            Modifier
                .size(44.dp)
                .clip(CircleShape)
                .background(Brush.verticalGradient(listOf(androidx.compose.ui.graphics.lerp(color, Color.White, 0.3f), color, androidx.compose.ui.graphics.lerp(color, Color.Black, 0.2f))))
                .border(1.5.dp, Brush.linearGradient(listOf(Color.White.copy(alpha = 0.7f), metalTone(LocalWorld.current, c).copy(alpha = 0.6f))), CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            Icon(icon, null, tint = onColor, modifier = Modifier.size(22.dp))
        }
        Spacer(Modifier.height(4.dp))
        Text(label, style = MaterialTheme.typography.labelSmall, color = c.textSecondary, maxLines = 2, textAlign = TextAlign.Center, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
private fun QuickButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val shape = hu.voxbenedicta.repertoire.ui.cosmos.CrestShape(8.dp)
    Box(
        modifier
            .height(42.dp)
            .clip(shape)
            .background(Brush.verticalGradient(listOf(c.surfaceHighest, c.surfaceRaised)))
            .border(1.dp, Brush.verticalGradient(listOf(metalTone(LocalWorld.current, c).copy(alpha = 0.8f), c.outline)), shape)
            .clickable(role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(text, style = NumeralStyle.copy(fontSize = androidx.compose.ui.unit.TextUnit(15f, androidx.compose.ui.unit.TextUnitType.Sp)), color = c.gold)
    }
}

@Composable
private fun QuickIcon(icon: ImageVector, description: String, onClick: () -> Unit) {
    IconCircleButton(icon, description, onClick, size = 42.dp, tint = Rt.colors.textSecondary)
}

@Composable
private fun RangeDialog(total: Int, onDismiss: () -> Unit, onConfirm: (Int, Int) -> Unit) {
    var from by remember { mutableStateOf("") }
    var to by remember { mutableStateOf("") }
    val a = from.toIntOrNull()
    val b = to.toIntOrNull()
    val valid = a != null && b != null && a in 1..total && b in 1..total
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.range_title)) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(stringResource(R.string.range_text, total))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(
                        from, { from = it.filter(Char::isDigit).take(4) }, label = { Text(stringResource(R.string.range_from)) },
                        singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f),
                    )
                    Text("–")
                    OutlinedTextField(
                        to, { to = it.filter(Char::isDigit).take(4) }, label = { Text(stringResource(R.string.range_to)) },
                        singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f),
                    )
                }
            }
        },
        confirmButton = { TextButton(enabled = valid, onClick = { onConfirm(a!!, b!!) }) { Text(stringResource(R.string.action_select)) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.cancel)) } },
    )
}
