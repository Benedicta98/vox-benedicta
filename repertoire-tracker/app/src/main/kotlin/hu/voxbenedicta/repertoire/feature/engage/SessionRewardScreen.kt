package hu.voxbenedicta.repertoire.feature.engage

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.LibraryBooks
import androidx.compose.material.icons.rounded.Replay
import androidx.compose.material.icons.rounded.Spa
import androidx.compose.material.icons.rounded.StarBorder
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.engage.PieceSessionDelta
import hu.voxbenedicta.repertoire.domain.engage.Reflection
import hu.voxbenedicta.repertoire.domain.engage.ReflectionTag
import hu.voxbenedicta.repertoire.domain.engage.SessionOrigin
import hu.voxbenedicta.repertoire.domain.engage.SessionReport
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.navigation.Routes
import hu.voxbenedicta.repertoire.ui.AchievementMedallion
import hu.voxbenedicta.repertoire.ui.cards.CardSize
import hu.voxbenedicta.repertoire.ui.cards.LegendaryCard
import hu.voxbenedicta.repertoire.ui.cards.cardSpec
import hu.voxbenedicta.repertoire.ui.celebration.CeremonyHalo
import hu.voxbenedicta.repertoire.ui.celebration.LevelCrest
import hu.voxbenedicta.repertoire.ui.celebration.MilestoneSeal
import hu.voxbenedicta.repertoire.ui.celebration.CelebrationCenter
import hu.voxbenedicta.repertoire.ui.celebration.rarityGlow
import hu.voxbenedicta.repertoire.ui.components.AdaptiveRow
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.components.StatTile
import hu.voxbenedicta.repertoire.ui.components.animatedInt
import hu.voxbenedicta.repertoire.ui.cosmos.LocalWorld
import hu.voxbenedicta.repertoire.ui.cosmos.OrnateDivider
import hu.voxbenedicta.repertoire.ui.cosmos.RelicShape
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.cosmos.TrackParallax
import hu.voxbenedicta.repertoire.ui.cosmos.ornateFrame
import hu.voxbenedicta.repertoire.ui.description
import hu.voxbenedicta.repertoire.ui.labelRes
import hu.voxbenedicta.repertoire.ui.theme.Cinzel
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.MonumentalStyle
import hu.voxbenedicta.repertoire.ui.theme.NumeralStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.titleRes
import hu.voxbenedicta.repertoire.util.SoundFx
import hu.voxbenedicta.repertoire.util.formatDuration
import kotlinx.coroutines.launch

/**
 * The end of every practice. With motion allowed, a short ceremony gives each real result
 * its moment (XP, igniting stars, before/after, the card, level, trophies); underneath is
 * the summary, which shows all of it at once — the only view in Calm mode. A short or
 * quiet session is never judged. Four equal ways to continue.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SessionRewardScreen(navigator: Navigator) {
    val container = LocalAppContainer.current
    val report by container.pendingReport.collectAsStateWithLifecycle()
    val overview by container.overview.collectAsStateWithLifecycle()
    val r = report
    if (r == null) {
        LaunchedEffect(Unit) { navigator.afterReward() }
        return
    }
    val pieces = overview.pieces.associateBy { it.id }
    var tags by rememberSaveable(r.sessionId) { mutableStateOf(emptySet<String>()) }
    var discovered by rememberSaveable(r.sessionId) { mutableStateOf("") }
    var feeling by rememberSaveable(r.sessionId) { mutableStateOf("") }
    var memorable by rememberSaveable(r.sessionId) { mutableStateOf(false) }
    var resting by rememberSaveable(r.sessionId) { mutableStateOf(false) }
    val sounds = Rt.prefs.sounds
    val cinematic = Rt.fx.motion && Rt.prefs.animations
    val beats = remember(r.sessionId) { rewardBeats(r) }
    var ceremony by rememberSaveable(r.sessionId) { mutableStateOf(cinematic && beats.size > 1) }

    LaunchedEffect(r.sessionId) {
        // The ceremony plays its own sounds; the calm summary gets a single chime.
        if (sounds && !ceremony) {
            SoundFx.play(
                when {
                    r.leveledUp -> SoundFx.Kind.LEVEL_UP
                    r.achievements.isNotEmpty() || r.milestones.isNotEmpty() -> SoundFx.Kind.MILESTONE
                    else -> SoundFx.Kind.COMPLETE
                },
            )
        }
    }

    fun close(route: String?) {
        val mainPiece = r.pieces.firstOrNull()?.pieceId
        val reflection = Reflection(
            sessionId = r.sessionId,
            pieceId = if (r.pieces.size == 1) mainPiece else null,
            timestamp = 0, epochDay = 0,
            tags = tags.mapNotNull { t -> ReflectionTag.entries.firstOrNull { it.name == t } }.toSet(),
            discovered = discovered, feeling = feeling, memorable = memorable,
        )
        // App scope: the screen is gone a frame later.
        container.appScope.launch { if (!reflection.isEmpty) container.engage.saveReflection(reflection) }
        container.pendingReport.value = null
        // A piece the session finished gets its finale now, and a world it opened its entrance.
        container.celebrations.onSessionClosed(r, pieces) { CelebrationCenter.galleryPlace(it, overview.pieces) }
        if (route != null) navigator.afterReward(route)
    }
    BackHandler { close(Routes.HOME) }
    // During the ceremony "back" only skips to the summary.
    BackHandler(enabled = ceremony) { ceremony = false }

    if (resting) {
        RestView(onHome = { close(Routes.HOME) })
        return
    }

    Box(Modifier.fillMaxSize()) {
        RewardSummary(
            r, pieces, overview.settings.bridgingEnabled, overview.settings.reflectionPrompt,
            canReplay = cinematic && beats.size > 1, onReplay = { ceremony = true },
            tags = tags, onTags = { tags = it }, discovered = discovered, onDiscovered = { discovered = it },
            feeling = feeling, onFeeling = { feeling = it }, memorable = memorable, onMemorable = { memorable = it },
            onRest = { resting = true }, onClose = ::close,
        )
        AnimatedVisibility(ceremony, enter = fadeIn(tween(300)), exit = fadeOut(tween(650))) {
            RewardCeremony(r, pieces, overview.settings.bridgingEnabled, beats, onFinished = { ceremony = false })
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun RewardSummary(
    r: SessionReport,
    pieces: Map<Long, Piece>,
    bridging: Boolean,
    reflectionPrompt: Boolean,
    canReplay: Boolean,
    onReplay: () -> Unit,
    tags: Set<String>, onTags: (Set<String>) -> Unit,
    discovered: String, onDiscovered: (String) -> Unit,
    feeling: String, onFeeling: (String) -> Unit,
    memorable: Boolean, onMemorable: (Boolean) -> Unit,
    onRest: () -> Unit,
    onClose: (String?) -> Unit,
) {
    val c = Rt.colors
    val main = mainDelta(r)
    val mainPiece = main?.let { pieces[it.pieceId] }
    val list = rememberLazyListState()
    TrackParallax(list)
    LazyColumn(
        Modifier.fillMaxSize().testTag("reward"),
        state = list,
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item { RewardHeader(r, canReplay, onReplay) }
        item { XpAndLevel(r) }
        item { RewardTiles(r) }
        item(key = "records") { NewRecordsPanel() }
        if (main != null && mainPiece != null && (main.newlyLearnedBars.isNotEmpty() || main.newStableTransitions > 0 || main.learnedAfter != main.learnedBefore || main.stableAfter != main.stableBefore)) {
            item(key = "constellation") { ConstellationPanel(mainPiece, main, bridging) }
        }
        val raised = r.pieces.filter { it.rarityRaised }
        if (raised.isNotEmpty()) {
            raised.forEach { d ->
                val p = pieces[d.pieceId] ?: return@forEach
                item(key = "card${d.pieceId}") { CardPanel(p, d, onOpen = { onClose("card/${p.id}") }) }
            }
        }
        if (r.pieces.isNotEmpty()) {
            item { SummaryEyebrow(stringResource(R.string.reward_pieces), c.gold) }
            r.pieces.forEach { d ->
                val p = pieces[d.pieceId] ?: return@forEach
                item(key = "p${d.pieceId}") { PieceDeltaRow(p, d) }
            }
        }
        if (r.milestones.isNotEmpty() || r.achievements.isNotEmpty()) {
            item { SummaryEyebrow(stringResource(R.string.reward_unlocked), c.violet) }
            r.milestones.sortedByDescending { it.second }.forEach { (pid, t) ->
                item(key = "m$pid-$t") {
                    val accent = if (t == 100) c.stateStable else c.teal
                    LayeredCard(Modifier.fillMaxWidth(), accent = accent, contentPadding = PaddingValues(14.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            MilestoneSeal(t, accent, size = 60.dp)
                            Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                Text(stringResource(R.string.reward_milestone, t), style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                                Text(pieces[pid]?.fullTitle.orEmpty(), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                            }
                        }
                    }
                }
            }
            r.achievements.forEach { a ->
                item(key = "a${a.name}") {
                    val glow = rarityGlow(a.rarity, c)
                    LayeredCard(Modifier.fillMaxWidth(), accent = glow, contentPadding = PaddingValues(14.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(contentAlignment = Alignment.Center) {
                                CeremonyHalo(glow, Modifier.size(76.dp), strength = 0.55f, rays = false)
                                AchievementMedallion(a, unlocked = true, size = 56.dp)
                            }
                            Spacer(Modifier.width(10.dp))
                            Column(Modifier.weight(1f)) {
                                Text(stringResource(a.rarity.labelRes).uppercase(), style = EyebrowStyle, color = glow)
                                Text(stringResource(a.titleRes), style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                                Text(a.description(), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                            }
                        }
                    }
                }
            }
        }
        if (reflectionPrompt) {
            item {
                ReflectionCard(
                    tags = tags, onTags = onTags,
                    discovered = discovered, onDiscovered = onDiscovered,
                    feeling = feeling, onFeeling = onFeeling,
                    memorable = memorable, onMemorable = onMemorable,
                )
            }
        }
        item {
            Column(Modifier.padding(top = 6.dp)) {
                OrnateDivider()
                Spacer(Modifier.height(10.dp))
                Text(stringResource(R.string.reward_what_next), style = MaterialTheme.typography.titleMedium.copy(fontFamily = Cinzel), color = c.textPrimary, modifier = Modifier.padding(start = 4.dp))
            }
        }
        item {
            val nextRange = mainPiece?.let { p ->
                hu.voxbenedicta.repertoire.domain.engage.Recommender.firstIndex(p.progress) { it < 2 }
                    ?.let { hu.voxbenedicta.repertoire.domain.engage.Recommender.window(it, 4, p.totalBars) }
            }
            val first = r.pieces.firstOrNull()?.pieceId
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                AdaptiveRow(Modifier.fillMaxWidth(), spacing = 10.dp, fitByWords = true) {
                    ChoiceTile(RtIcons.Play, stringResource(R.string.reward_continue), c.teal, "choice_continue") {
                        val target = mainPiece?.id ?: first
                        onClose(if (target != null) Routes.flow(target, if (mainPiece != null) nextRange else null, SessionOrigin.SELF) else Routes.HOME)
                    }
                    ChoiceTile(Icons.AutoMirrored.Rounded.LibraryBooks, stringResource(R.string.reward_other_piece), c.violet, "choice_other") { onClose(Routes.REPERTOIRE) }
                }
                AdaptiveRow(Modifier.fillMaxWidth(), spacing = 10.dp, fitByWords = true) {
                    ChoiceTile(Icons.Rounded.Spa, stringResource(R.string.reward_rest), c.stateStable, "choice_rest", onClick = onRest)
                    ChoiceTile(RtIcons.Check, stringResource(R.string.reward_finish), c.gold, "choice_finish") { onClose(Routes.HOME) }
                }
            }
        }
    }
}

@Composable
private fun SummaryEyebrow(text: String, color: Color) {
    Text(text.uppercase(), style = EyebrowStyle, color = color, modifier = Modifier.padding(start = 4.dp, top = 4.dp))
}

@Composable
private fun RewardHeader(r: SessionReport, canReplay: Boolean, onReplay: () -> Unit) {
    val c = Rt.colors
    Column(Modifier.fillMaxWidth().statusBarsPadding().padding(top = 12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(contentAlignment = Alignment.Center) {
            CeremonyHalo(c.gold, Modifier.size(230.dp), strength = 0.6f)
            LevelCrest(r.levelAfter.level, size = 132.dp)
        }
        Text(stringResource(R.string.reward_eyebrow).uppercase(), style = EyebrowStyle, color = c.gold)
        Spacer(Modifier.height(6.dp))
        FitText(
            stringResource(if (r.hasProgress) R.string.reward_title_progress else R.string.reward_title_time),
            MonumentalStyle.copy(fontSize = 26.sp, lineHeight = 32.sp), c.textPrimary, maxLines = 2, textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(4.dp))
        Text(
            stringResource(if (r.hasProgress) R.string.reward_sub_progress else R.string.reward_sub_time, rewardTime(r.totalSeconds)),
            style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center,
        )
        if (canReplay) {
            Spacer(Modifier.height(8.dp))
            GhostButton(stringResource(R.string.reward_replay), onClick = onReplay, icon = Icons.Rounded.Replay, compact = true, modifier = Modifier.testTag("ceremony_replay"))
        }
    }
}

@Composable
private fun XpAndLevel(r: SessionReport) {
    val c = Rt.colors
    LayeredCard(Modifier.fillMaxWidth(), accent = c.gold) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                if (r.xp > 0) "+${animatedInt(r.xp, 1200)} XP" else stringResource(R.string.level_n, r.levelAfter.level),
                style = NumeralStyle.copy(fontSize = 30.sp, lineHeight = 36.sp, brush = Brush.verticalGradient(LocalWorld.current.let { if (c.isDark) it.metal else it.metalLight })),
                modifier = Modifier.weight(1f),
            )
            if (r.leveledUp) {
                Text(
                    stringResource(R.string.reward_level_up, r.levelAfter.level),
                    style = MaterialTheme.typography.labelLarge, color = c.onAccent,
                    modifier = Modifier.clip(RelicShape(8.dp)).background(Brush.horizontalGradient(listOf(c.gold, lerp(c.gold, Color.White, 0.25f)))).padding(horizontal = 12.dp, vertical = 6.dp),
                )
            }
        }
        Spacer(Modifier.height(12.dp))
        val f = r.levelAfter.fraction
        OrnateXpBar({ f })
        Spacer(Modifier.height(8.dp))
        Text(stringResource(R.string.xp_to_next, r.levelAfter.xpToNext, r.levelAfter.level + 1), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
    }
}

@Composable
private fun RewardTiles(r: SessionReport) {
    val c = Rt.colors
    data class T(val value: Int, val label: Int, val color: Color)
    val tiles = listOf(
        T(r.newLearned, R.string.reward_new_learned, c.stateLearned),
        T(r.newStable, R.string.reward_new_stable, c.stateStable),
        T(r.newStableTransitions, R.string.reward_new_bridges, c.bridgeStable),
        T(r.newPerformance, R.string.reward_new_ready, c.statePerformance),
    ).filter { it.value > 0 }
    AdaptiveRow(Modifier.fillMaxWidth(), spacing = 8.dp, fitByWords = true) {
        StatTile(rewardTime(r.totalSeconds), stringResource(R.string.reward_time), accent = c.teal)
        StatTile("${r.pieces.size}", stringResource(R.string.reward_pieces_touched), accent = c.violet)
    }
    if (tiles.isNotEmpty()) {
        Spacer(Modifier.height(8.dp))
        AdaptiveRow(Modifier.fillMaxWidth(), spacing = 8.dp, fitByWords = true) {
            tiles.forEach { t -> StatTile("+${animatedInt(t.value, 900)}", stringResource(t.label), accent = t.color) }
        }
    }
}

/** The finished constellation and the bar map before/after — everything readable at once. */
@Composable
private fun ConstellationPanel(p: Piece, d: PieceSessionDelta, bridging: Boolean) {
    val c = Rt.colors
    LayeredCard(Modifier.fillMaxWidth().testTag("summary_constellation"), accent = c.gold, contentPadding = PaddingValues(16.dp)) {
        Text(stringResource(R.string.reward_constellation).uppercase(), style = EyebrowStyle, color = c.gold)
        Text(p.fullTitle, style = MaterialTheme.typography.titleMedium.copy(fontFamily = Cinzel), color = c.textPrimary)
        Text(p.composer, style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
        ConstellationIgnition(
            before = d.progressBefore ?: p.progress, after = p.progress, newlyLearned = d.newlyLearnedBars,
            seed = constellationSeed(p.id, p.totalBars), progress = 1f, bridging = bridging,
            modifier = Modifier.fillMaxWidth().height(210.dp),
            description = stringResource(R.string.reward_constellation_cd, p.fullTitle),
        )
        val before = d.progressBefore
        if (before != null && (d.learnedAfter != d.learnedBefore || d.stableAfter != d.stableBefore || d.newPerformance > 0)) {
            OrnateDivider()
            Spacer(Modifier.height(10.dp))
            Text(stringResource(R.string.reward_compare_title).uppercase(), style = EyebrowStyle, color = c.teal)
            Spacer(Modifier.height(6.dp))
            Text(stringResource(R.string.reward_before), style = MaterialTheme.typography.labelMedium, color = c.textTertiary)
            BarStrip(before, null, maxHeight = 60.dp)
            Text(stringResource(R.string.reward_after), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
            BarStrip(p.progress, before, maxHeight = 60.dp)
            Spacer(Modifier.height(6.dp))
            Text(stringResource(R.string.reward_learned_change, d.learnedBefore, d.learnedAfter), style = MaterialTheme.typography.labelLarge, color = c.stateLearned)
            Text(stringResource(R.string.reward_stable_change, d.stableBefore, d.stableAfter), style = MaterialTheme.typography.labelLarge, color = c.stateStable)
        }
    }
}

@Composable
private fun CardPanel(p: Piece, d: PieceSessionDelta, onOpen: () -> Unit) {
    val c = Rt.colors
    val glow = rarityGlow(d.rarityAfter, c)
    LayeredCard(Modifier.fillMaxWidth(), accent = glow, contentPadding = PaddingValues(14.dp), onClick = onOpen) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(contentAlignment = Alignment.Center) {
                CeremonyHalo(glow, Modifier.size(150.dp), strength = 0.5f)
                LegendaryCard(p.cardSpec(), d.rarityAfter, size = CardSize.MINI, modifier = Modifier.padding(4.dp))
            }
            Spacer(Modifier.width(8.dp))
            Column(Modifier.weight(1f)) {
                Text(stringResource(if (d.rarityBefore == null) R.string.reward_card_new else R.string.reward_card_raised).uppercase(), style = EyebrowStyle, color = glow)
                Text(p.fullTitle, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                Spacer(Modifier.height(4.dp))
                Text(
                    (d.rarityBefore?.let { stringResource(it.labelRes) } ?: stringResource(R.string.reward_card_unearned)) + "  →  " +
                        (d.rarityAfter?.let { stringResource(it.labelRes) }.orEmpty()),
                    style = MaterialTheme.typography.labelLarge.copy(fontFamily = Cinzel), color = glow,
                )
                Text(stringResource(R.string.reward_card_open), style = MaterialTheme.typography.labelMedium, color = c.textTertiary)
            }
        }
    }
}

@Composable
private fun PieceDeltaRow(p: Piece, d: PieceSessionDelta) {
    val c = Rt.colors
    LayeredCard(Modifier.fillMaxWidth(), contentPadding = PaddingValues(14.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(p.composer, style = MaterialTheme.typography.labelMedium, color = c.gold)
                Text(p.fullTitle, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
            }
            if (d.rarityRaised) {
                val glow = rarityGlow(d.rarityAfter, c)
                Text(
                    d.rarityAfter?.let { stringResource(it.labelRes) }.orEmpty().uppercase(), style = EyebrowStyle, color = glow,
                    modifier = Modifier.clip(RelicShape(6.dp)).background(glow.copy(alpha = 0.14f)).padding(horizontal = 8.dp, vertical = 4.dp),
                )
            }
        }
        Spacer(Modifier.height(8.dp))
        val total = d.totalBars.coerceAtLeast(1)
        val before = d.learnedBefore.toFloat() / total
        val after = d.learnedAfter.toFloat() / total
        OrnateXpBar({ after }, height = 12.dp)
        Box(Modifier.fillMaxWidth().padding(top = 2.dp)) {
            // The point where the session started.
            Box(Modifier.fillMaxWidth(before.coerceIn(0.01f, 1f)).height(2.dp).background(c.goldDeep.copy(alpha = 0.8f)))
        }
        Spacer(Modifier.height(6.dp))
        val pctBefore = d.learnedBefore * 100 / total
        val pctAfter = d.learnedAfter * 100 / total
        Text(
            buildString {
                append(stringResource(R.string.reward_percent_change, pctBefore, pctAfter))
                if (d.newLearned > 0) append(" · ").append(stringResource(R.string.reward_plus_learned, d.newLearned))
                if (d.newStable > 0) append(" · ").append(stringResource(R.string.reward_plus_stable, d.newStable))
                if (d.seconds > 0) append(" · ").append(formatDuration(d.seconds))
            },
            style = MaterialTheme.typography.labelMedium, color = c.textSecondary,
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ReflectionCard(
    tags: Set<String>, onTags: (Set<String>) -> Unit,
    discovered: String, onDiscovered: (String) -> Unit,
    feeling: String, onFeeling: (String) -> Unit,
    memorable: Boolean, onMemorable: (Boolean) -> Unit,
) {
    val c = Rt.colors
    val fieldColors = OutlinedTextFieldDefaults.colors(focusedBorderColor = c.teal, unfocusedBorderColor = c.outlineStrong, focusedLabelColor = c.teal)
    LayeredCard(Modifier.fillMaxWidth(), accent = c.teal) {
        Text(stringResource(R.string.reflection_title), style = MaterialTheme.typography.titleMedium.copy(fontFamily = Cinzel), color = c.textPrimary)
        Text(stringResource(R.string.reflection_text), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
        Spacer(Modifier.height(10.dp))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            ReflectionTag.entries.forEach { t ->
                val sel = t.name in tags
                RtChip(stringResource(t.labelRes), sel, { onTags(if (sel) tags - t.name else tags + t.name) }, color = t.color(c), icon = t.icon)
            }
        }
        Spacer(Modifier.height(10.dp))
        OutlinedTextField(discovered, { onDiscovered(it.take(500)) }, label = { Text(stringResource(R.string.reflection_discovered)) }, colors = fieldColors, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(8.dp))
        OutlinedTextField(feeling, { onFeeling(it.take(500)) }, label = { Text(stringResource(R.string.reflection_feeling)) }, colors = fieldColors, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(8.dp))
        RtChip(
            stringResource(R.string.reflection_memorable), memorable, { onMemorable(!memorable) },
            color = c.gold, icon = if (memorable) RtIcons.Star else Icons.Rounded.StarBorder,
        )
    }
}

/** One of the four equal choices after practice — same size, same weight, a small relic each. */
@Composable
private fun ChoiceTile(icon: ImageVector, label: String, color: Color, tag: String, onClick: () -> Unit) {
    val c = Rt.colors
    val world = LocalWorld.current
    Column(
        Modifier.fillMaxWidth().clip(RelicShape(14.dp))
            .background(Brush.verticalGradient(listOf(lerp(c.surfaceRaised, color, 0.08f).copy(alpha = 0.92f), c.surface.copy(alpha = 0.92f))))
            .ornateFrame(world, c.isDark, corner = 14.dp, accent = color, emphasis = 0.7f, ornaments = false)
            .clickable(role = Role.Button, onClick = onClick)
            .testTag(tag)
            .padding(vertical = 16.dp, horizontal = 10.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Box(Modifier.size(42.dp), contentAlignment = Alignment.Center) {
            CeremonyHalo(color, Modifier.size(42.dp), strength = 0.5f, rays = false)
            Icon(icon, null, tint = color, modifier = Modifier.size(24.dp))
        }
        FitText(label, MaterialTheme.typography.labelLarge, c.textPrimary, maxLines = 2, textAlign = TextAlign.Center)
    }
}

@Composable
private fun RestView(onHome: () -> Unit) {
    val c = Rt.colors
    Column(
        Modifier.fillMaxSize().padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Box(contentAlignment = Alignment.Center) {
            CeremonyHalo(c.stateStable, Modifier.size(200.dp), strength = 0.7f, rays = false)
            Icon(RtIcons.Aura, null, tint = c.stateStable, modifier = Modifier.size(72.dp))
        }
        Spacer(Modifier.height(12.dp))
        Text(stringResource(R.string.rest_title), style = MonumentalStyle.copy(fontSize = 26.sp), color = c.textPrimary, textAlign = TextAlign.Center)
        Spacer(Modifier.height(8.dp))
        Text(stringResource(R.string.rest_text), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center)
        Spacer(Modifier.height(24.dp))
        GhostButton(stringResource(R.string.rest_home), onClick = onHome)
    }
}

@Composable
internal fun rewardTime(seconds: Long): String =
    if (seconds < 60) stringResource(R.string.under_a_minute) else formatDuration(seconds)

/** Personal records this session broke — real numbers only, nothing when none fell. */
@Composable
private fun NewRecordsPanel() {
    val c = Rt.colors
    val container = hu.voxbenedicta.repertoire.LocalAppContainer.current
    val records by container.newRecords.collectAsStateWithLifecycle()
    if (records.isEmpty()) return
    hu.voxbenedicta.repertoire.ui.components.RelicPanel(Modifier.fillMaxWidth().testTag("reward_records"), accent = c.gold, emphasis = 1.6f) {
        hu.voxbenedicta.repertoire.ui.components.EyebrowLine(stringResource(R.string.rec_new))
        Spacer(Modifier.height(8.dp))
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            records.forEach { rec ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    hu.voxbenedicta.repertoire.ui.components.MedallionIcon(hu.voxbenedicta.repertoire.ui.cosmos.RtIcons.Crest, c.gold, size = 34.dp)
                    Spacer(Modifier.width(10.dp))
                    Column(Modifier.weight(1f)) {
                        Text(hu.voxbenedicta.repertoire.feature.chronicle.recordLabel(rec.kind), color = c.textSecondary, fontSize = 13.sp)
                        Text(hu.voxbenedicta.repertoire.feature.chronicle.recordValue(rec), color = c.gold, fontSize = 18.sp)
                    }
                }
            }
        }
    }
}
