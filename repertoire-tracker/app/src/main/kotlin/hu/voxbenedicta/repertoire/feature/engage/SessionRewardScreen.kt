package hu.voxbenedicta.repertoire.feature.engage

import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.LibraryBooks
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Spa
import androidx.compose.material.icons.rounded.Star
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.engage.Reflection
import hu.voxbenedicta.repertoire.domain.engage.ReflectionTag
import hu.voxbenedicta.repertoire.domain.engage.SessionOrigin
import hu.voxbenedicta.repertoire.domain.engage.SessionReport
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.navigation.Routes
import hu.voxbenedicta.repertoire.ui.AchievementMedallion
import hu.voxbenedicta.repertoire.ui.components.AdaptiveRow
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.LevelEmblem
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.components.StatTile
import hu.voxbenedicta.repertoire.ui.components.XpBar
import hu.voxbenedicta.repertoire.ui.components.animatedInt
import hu.voxbenedicta.repertoire.ui.description
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.titleRes
import hu.voxbenedicta.repertoire.util.SoundFx
import hu.voxbenedicta.repertoire.util.formatDuration
import kotlinx.coroutines.launch

/**
 * The end of every practice: an RPG-style summary of what grew. Even one learned bar is
 * visible; a short or quiet session is never judged. Four equal ways to continue.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SessionRewardScreen(navigator: Navigator) {
    val c = Rt.colors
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

    LaunchedEffect(r.sessionId) {
        if (sounds) {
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
        if (route != null) navigator.afterReward(route)
    }
    BackHandler { close(Routes.HOME) }

    if (resting) {
        RestView(onHome = { close(Routes.HOME) })
        return
    }

    LazyColumn(
        Modifier.fillMaxSize().testTag("reward"),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item { RewardHeader(r) }
        item { XpAndLevel(r) }
        item { RewardTiles(r) }
        if (r.pieces.isNotEmpty()) {
            item { Text(stringResource(R.string.reward_pieces).uppercase(), style = EyebrowStyle, color = c.gold, modifier = Modifier.padding(start = 4.dp, top = 4.dp)) }
            r.pieces.forEach { d ->
                val p = pieces[d.pieceId] ?: return@forEach
                item(key = "p${d.pieceId}") { PieceDeltaRow(p, d) }
            }
        }
        if (r.milestones.isNotEmpty() || r.achievements.isNotEmpty()) {
            item { Text(stringResource(R.string.reward_unlocked).uppercase(), style = EyebrowStyle, color = c.violet, modifier = Modifier.padding(start = 4.dp, top = 4.dp)) }
            r.milestones.sortedByDescending { it.second }.forEach { (pid, t) ->
                item(key = "m$pid-$t") {
                    LayeredCard(Modifier.fillMaxWidth(), accent = c.gold, contentPadding = PaddingValues(14.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Rounded.Flag, null, tint = c.gold, modifier = Modifier.size(28.dp))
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
                    LayeredCard(Modifier.fillMaxWidth(), accent = c.violet, contentPadding = PaddingValues(14.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            AchievementMedallion(a, unlocked = true, size = 56.dp)
                            Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                Text(stringResource(a.titleRes), style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                                Text(a.description(), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                            }
                        }
                    }
                }
            }
        }
        if (overview.settings.reflectionPrompt) {
            item {
                ReflectionCard(
                    tags = tags, onTags = { tags = it },
                    discovered = discovered, onDiscovered = { discovered = it },
                    feeling = feeling, onFeeling = { feeling = it },
                    memorable = memorable, onMemorable = { memorable = it },
                )
            }
        }
        item { Text(stringResource(R.string.reward_what_next), style = MaterialTheme.typography.titleMedium, color = c.textPrimary, modifier = Modifier.padding(start = 4.dp, top = 6.dp)) }
        item {
            val main = r.pieces.firstOrNull()?.pieceId
            val nextRange = main?.let { pieces[it] }?.let { p -> hu.voxbenedicta.repertoire.domain.engage.Recommender.firstIndex(p.progress) { it < 2 }?.let { hu.voxbenedicta.repertoire.domain.engage.Recommender.window(it, 4, p.totalBars) } }
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                AdaptiveRow(Modifier.fillMaxWidth(), spacing = 10.dp, fitByWords = true) {
                    ChoiceTile(Icons.Rounded.PlayArrow, stringResource(R.string.reward_continue), c.teal, "choice_continue") {
                        close(if (main != null) Routes.flow(main, nextRange, SessionOrigin.SELF) else Routes.HOME)
                    }
                    ChoiceTile(Icons.AutoMirrored.Rounded.LibraryBooks, stringResource(R.string.reward_other_piece), c.violet, "choice_other") { close(Routes.REPERTOIRE) }
                }
                AdaptiveRow(Modifier.fillMaxWidth(), spacing = 10.dp, fitByWords = true) {
                    ChoiceTile(Icons.Rounded.Spa, stringResource(R.string.reward_rest), c.stateStable, "choice_rest") { resting = true }
                    ChoiceTile(Icons.Rounded.Check, stringResource(R.string.reward_finish), c.gold, "choice_finish") { close(Routes.HOME) }
                }
            }
        }
    }
}

@Composable
private fun RewardHeader(r: SessionReport) {
    val c = Rt.colors
    Column(Modifier.fillMaxWidth().statusBarsPadding().padding(top = 16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(contentAlignment = Alignment.Center) {
            Canvas(Modifier.size(150.dp)) {
                drawCircle(Brush.radialGradient(listOf(c.gold.copy(alpha = 0.35f * c.glow), Color.Transparent)), size.minDimension / 2)
            }
            LevelEmblem(r.levelAfter.level, size = 96.dp, fraction = r.levelAfter.fraction)
        }
        Text(stringResource(R.string.reward_eyebrow).uppercase(), style = EyebrowStyle, color = c.gold)
        Spacer(Modifier.height(4.dp))
        FitText(
            stringResource(if (r.hasProgress) R.string.reward_title_progress else R.string.reward_title_time),
            MaterialTheme.typography.headlineMedium, c.textPrimary, maxLines = 2, textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(4.dp))
        Text(
            stringResource(if (r.hasProgress) R.string.reward_sub_progress else R.string.reward_sub_time, practiceTime(r.totalSeconds)),
            style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center,
        )
    }
}

@Composable
private fun XpAndLevel(r: SessionReport) {
    val c = Rt.colors
    val anim = remember(r.sessionId) { Animatable(r.levelBefore.fraction) }
    val animate = Rt.prefs.animations
    LaunchedEffect(r.sessionId) {
        if (!animate) {
            anim.snapTo(r.levelAfter.fraction)
        } else if (r.leveledUp) {
            anim.animateTo(1f, tween(700, easing = FastOutSlowInEasing))
            anim.snapTo(0f)
            anim.animateTo(r.levelAfter.fraction, tween(700, easing = FastOutSlowInEasing))
        } else {
            anim.animateTo(r.levelAfter.fraction, tween(1100, easing = FastOutSlowInEasing))
        }
    }
    LayeredCard(Modifier.fillMaxWidth(), accent = c.gold) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("+${animatedInt(r.xp, 1200)} XP", style = MaterialTheme.typography.headlineMedium, color = c.gold, modifier = Modifier.weight(1f))
            if (r.leveledUp) {
                Text(
                    stringResource(R.string.reward_level_up, r.levelAfter.level),
                    style = MaterialTheme.typography.labelLarge, color = c.onAccent,
                    modifier = Modifier.clip(RoundedCornerShape(50)).background(c.gold).padding(horizontal = 12.dp, vertical = 6.dp),
                )
            }
        }
        Spacer(Modifier.height(10.dp))
        XpBar(anim.value)
        Spacer(Modifier.height(6.dp))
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
        StatTile(practiceTime(r.totalSeconds), stringResource(R.string.reward_time), accent = c.teal)
        StatTile("${r.pieces.size}", stringResource(R.string.reward_pieces_touched), accent = c.violet)
    }
    if (tiles.isNotEmpty()) {
        Spacer(Modifier.height(8.dp))
        AdaptiveRow(Modifier.fillMaxWidth(), spacing = 8.dp, fitByWords = true) {
            tiles.forEach { t -> StatTile("+${animatedInt(t.value, 900)}", stringResource(t.label), accent = t.color) }
        }
    }
}

@Composable
private fun PieceDeltaRow(p: Piece, d: hu.voxbenedicta.repertoire.domain.engage.PieceSessionDelta) {
    val c = Rt.colors
    val anim = remember(p.id) { Animatable(d.learnedBefore.toFloat() / d.totalBars.coerceAtLeast(1)) }
    val animate = Rt.prefs.animations
    LaunchedEffect(p.id, d.learnedAfter) {
        val target = d.learnedAfter.toFloat() / d.totalBars.coerceAtLeast(1)
        if (animate) anim.animateTo(target, tween(1200, delayMillis = 300, easing = FastOutSlowInEasing)) else anim.snapTo(target)
    }
    LayeredCard(Modifier.fillMaxWidth(), contentPadding = PaddingValues(14.dp)) {
        Text(p.composer, style = MaterialTheme.typography.labelMedium, color = c.gold)
        Text(p.fullTitle, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
        Spacer(Modifier.height(8.dp))
        val before = d.learnedBefore.toFloat() / d.totalBars.coerceAtLeast(1)
        Box(Modifier.fillMaxWidth().height(10.dp).clip(RoundedCornerShape(5.dp)).background(c.stateNotStarted)) {
            Box(Modifier.fillMaxWidth(anim.value).height(10.dp).clip(RoundedCornerShape(5.dp)).background(c.stateLearned))
            Box(Modifier.fillMaxWidth(before).height(10.dp).clip(RoundedCornerShape(5.dp)).background(c.goldDeep))
        }
        Spacer(Modifier.height(6.dp))
        val pctBefore = d.learnedBefore * 100 / d.totalBars.coerceAtLeast(1)
        val pctAfter = d.learnedAfter * 100 / d.totalBars.coerceAtLeast(1)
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
        Text(stringResource(R.string.reflection_title), style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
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
            color = c.gold, icon = if (memorable) Icons.Rounded.Star else Icons.Rounded.StarBorder,
        )
    }
}

/** One of the four equal choices after practice — same size, same weight. */
@Composable
private fun ChoiceTile(icon: ImageVector, label: String, color: Color, tag: String, onClick: () -> Unit) {
    val c = Rt.colors
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp))
            .background(c.surfaceRaised.copy(alpha = 0.85f))
            .border(1.dp, color.copy(alpha = 0.55f), RoundedCornerShape(20.dp))
            .clickable(role = Role.Button, onClick = onClick)
            .testTag(tag)
            .padding(vertical = 16.dp, horizontal = 10.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Icon(icon, null, tint = color, modifier = Modifier.size(26.dp))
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
        Icon(Icons.Rounded.Spa, null, tint = c.stateStable, modifier = Modifier.size(64.dp))
        Spacer(Modifier.height(16.dp))
        Text(stringResource(R.string.rest_title), style = MaterialTheme.typography.headlineSmall, color = c.textPrimary, textAlign = TextAlign.Center)
        Spacer(Modifier.height(8.dp))
        Text(stringResource(R.string.rest_text), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center)
        Spacer(Modifier.height(24.dp))
        GhostButton(stringResource(R.string.rest_home), onClick = onHome)
    }
}

@Composable
private fun practiceTime(seconds: Long): String =
    if (seconds < 60) stringResource(R.string.under_a_minute) else formatDuration(seconds)
