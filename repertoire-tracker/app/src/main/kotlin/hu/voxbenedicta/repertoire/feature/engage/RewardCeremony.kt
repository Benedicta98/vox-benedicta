package hu.voxbenedicta.repertoire.feature.engage

import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.engage.PieceSessionDelta
import hu.voxbenedicta.repertoire.domain.engage.SessionReport
import hu.voxbenedicta.repertoire.domain.milestone.Achievement
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.xp.LevelTier
import hu.voxbenedicta.repertoire.domain.xp.Ascension
import hu.voxbenedicta.repertoire.ui.cards.CardRarityTransition
import hu.voxbenedicta.repertoire.ui.cards.CardSize
import hu.voxbenedicta.repertoire.ui.cards.cardSpec
import hu.voxbenedicta.repertoire.ui.celebration.CeremonyHalo
import hu.voxbenedicta.repertoire.ui.celebration.LevelCrest
import hu.voxbenedicta.repertoire.ui.celebration.MilestoneSeal
import hu.voxbenedicta.repertoire.ui.celebration.TAU
import hu.voxbenedicta.repertoire.ui.celebration.TrophyPedestal
import hu.voxbenedicta.repertoire.ui.celebration.ease
import hu.voxbenedicta.repertoire.ui.celebration.rarityGlow
import hu.voxbenedicta.repertoire.ui.celebration.span
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.cosmos.LocalWorld
import hu.voxbenedicta.repertoire.ui.cosmos.heroFlare
import hu.voxbenedicta.repertoire.ui.description
import hu.voxbenedicta.repertoire.ui.labelRes
import hu.voxbenedicta.repertoire.ui.theme.Cinzel
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.MonumentalStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.titleRes
import hu.voxbenedicta.repertoire.util.SoundFx
import hu.voxbenedicta.repertoire.util.rememberHaptics
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.random.Random

/** One stage of the reward ceremony. Only stages with real content are ever built. */
internal sealed interface RewardBeat {
    val key: String

    data object Gather : RewardBeat { override val key = "gather" }
    data object Xp : RewardBeat { override val key = "xp" }
    data class Stars(val pieceId: Long) : RewardBeat { override val key: String get() = "stars" }
    data class Compare(val pieceId: Long) : RewardBeat { override val key: String get() = "compare" }
    data class Card(val pieceId: Long) : RewardBeat { override val key: String get() = "card_$pieceId" }
    data object Level : RewardBeat { override val key = "level" }
    data class Milestone(val pieceId: Long, val threshold: Int) : RewardBeat { override val key: String get() = "milestone_$pieceId" }
    data class Trophy(val achievement: Achievement) : RewardBeat { override val key: String get() = "trophy_${achievement.name}" }
}

/** The piece the ceremony focuses on: the one that grew the most. */
internal fun mainDelta(r: SessionReport): PieceSessionDelta? =
    r.pieces.firstOrNull { it.newlyLearnedBars.isNotEmpty() || it.newStableTransitions > 0 || it.newStable > 0 || it.newPerformance > 0 }
        ?: r.pieces.firstOrNull()

/** The stages for [r], in ceremonial order; every one is backed by a real result. */
internal fun rewardBeats(r: SessionReport): List<RewardBeat> = buildList {
    add(RewardBeat.Gather)
    if (r.xp > 0) add(RewardBeat.Xp)
    val main = mainDelta(r)
    if (main != null && (main.newlyLearnedBars.isNotEmpty() || main.newStableTransitions > 0)) add(RewardBeat.Stars(main.pieceId))
    if (main != null && main.progressBefore != null &&
        (main.learnedAfter != main.learnedBefore || main.stableAfter != main.stableBefore || main.newPerformance > 0)
    ) add(RewardBeat.Compare(main.pieceId))
    r.pieces.filter { it.rarityRaised }.take(2).forEach { add(RewardBeat.Card(it.pieceId)) }
    if (r.leveledUp) add(RewardBeat.Level)
    // A finished piece gets its own finale after the reward, so its milestones stay here.
    val finished = hu.voxbenedicta.repertoire.ui.celebration.CelebrationCenter.finishedIn(r).toSet()
    r.milestones.filter { it.first !in finished }.groupBy { it.first }.map { (pid, list) -> pid to list.maxOf { it.second } }
        .sortedByDescending { it.second }.take(2).forEach { add(RewardBeat.Milestone(it.first, it.second)) }
    r.achievements.take(4).forEach { add(RewardBeat.Trophy(it)) }
}

internal fun constellationSeed(pieceId: Long, totalBars: Int): Int = (pieceId * 7919L + totalBars).toInt()

/** How many stars of [d]'s constellation ignite. */
internal fun ignitingStars(d: PieceSessionDelta): Int {
    val set = d.newlyLearnedBars.toSet()
    return constellationGroups(d.totalBars, constellationSeed(d.pieceId, d.totalBars)).count { g -> g.bars.any { it in set } }
}

/** (animation ms, reading hold ms) of a beat. */
internal fun beatTiming(beat: RewardBeat, r: SessionReport): Pair<Int, Int> = when (beat) {
    RewardBeat.Gather -> 1500 to 500
    RewardBeat.Xp -> 1900 to 1300
    is RewardBeat.Stars -> (900 + 240 * (r.pieces.firstOrNull { it.pieceId == beat.pieceId }?.let(::ignitingStars) ?: 1).coerceIn(1, 12)) to 1400
    is RewardBeat.Compare -> 2600 to 1600
    is RewardBeat.Card -> 2800 to 1700
    RewardBeat.Level -> 2600 to 1900
    is RewardBeat.Milestone -> 1700 to 1500
    is RewardBeat.Trophy -> 2100 to 1800
}

/**
 * The cinematic reward: the world dims, light gathers and every real result of the session
 * gets its own moment. Tap = next stage, "Skip" = straight to the summary. Each stage
 * advances on its own after a reading pause.
 */
@Composable
internal fun RewardCeremony(
    r: SessionReport,
    pieces: Map<Long, Piece>,
    bridging: Boolean,
    beats: List<RewardBeat>,
    onFinished: () -> Unit,
) {
    val c = Rt.colors
    val sounds = Rt.prefs.sounds
    val haptics = rememberHaptics()
    var index by rememberSaveable(r.sessionId) { mutableIntStateOf(0) }
    val dim = remember { Animatable(0f) }
    val progress = remember(index) { Animatable(0f) }
    fun advance() {
        if (index < beats.lastIndex) index++ else onFinished()
    }
    LaunchedEffect(Unit) { dim.animateTo(1f, tween(700)) }
    LaunchedEffect(index) {
        val beat = beats.getOrNull(index) ?: return@LaunchedEffect onFinished()
        val (anim, hold) = beatTiming(beat, r)
        if (sounds) playBeatSound(beat, r, anim)
        launch {
            // Haptics follow the ceremony: light ticks while counting and igniting, a firm one at the peak.
            var last = -1
            snapshotFlow { progress.value }.collect { t ->
                when (beat) {
                    RewardBeat.Xp -> { val k = (t * 14).toInt(); if (k != last && t < 0.85f) { last = k; haptics.countTick() } }
                    is RewardBeat.Stars -> { val k = (t * 8).toInt(); if (k != last && t in 0.12f..0.85f) { last = k; haptics.tick() } }
                    RewardBeat.Level -> if (t >= 0.86f && last < 0) {
                        last = 1
                        haptics.levelUp(when (Ascension.of(r.levelBefore.level, r.levelAfter.level)) { Ascension.LEGENDARY -> 2; Ascension.RANK -> 1; else -> 0 })
                    }
                    is RewardBeat.Card, is RewardBeat.Trophy -> if (t >= 0.5f && last < 0) { last = 1; haptics.confirm() }
                    else -> {}
                }
            }
        }
        progress.animateTo(1f, tween(anim, easing = LinearEasing))
        delay(hold.toLong())
        advance()
    }

    CeremonyFrame(
        dim = { dim.value }, index = index, count = beats.size, hint = { span(progress.value, 0.8f, 1f) },
        onTap = ::advance, onSkip = onFinished,
    ) {
        Crossfade(targetState = index, animationSpec = tween(420), label = "beat") { i ->
            val beat = beats.getOrNull(i)
            if (beat != null) {
                CeremonyBeatContent(beat, r, pieces, bridging, if (i == index) progress.value else 1f, Modifier.fillMaxSize().testTag("beat_${beat.key}"))
            }
        }
    }
}

/** The dimmed stage, the stage pips, "Skip" and the tap hint around a beat. */
@Composable
private fun CeremonyFrame(
    dim: () -> Float,
    index: Int,
    count: Int,
    hint: () -> Float,
    onTap: () -> Unit,
    onSkip: () -> Unit,
    content: @Composable () -> Unit,
) {
    val c = Rt.colors
    Box(
        Modifier
            .fillMaxSize()
            .testTag("reward_ceremony")
            .clickable(remember { MutableInteractionSource() }, indication = null, onClick = onTap),
    ) {
        // The world dims around a calm centre.
        Canvas(Modifier.fillMaxSize()) {
            val a = dim()
            drawRect(c.backgroundDeep.copy(alpha = 0.84f * a))
            drawRect(Brush.radialGradient(listOf(Color.Transparent, c.backgroundDeep.copy(alpha = 0.6f * a)), Offset(size.width / 2, size.height * 0.42f), size.maxDimension * 0.75f))
        }
        content()
        Row(
            Modifier.fillMaxWidth().statusBarsPadding().padding(start = 20.dp, end = 8.dp, top = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            StagePips(count, index, Modifier.weight(1f))
            TextButton(onClick = onSkip, modifier = Modifier.testTag("ceremony_skip")) {
                Text(stringResource(R.string.reward_skip).uppercase(), style = EyebrowStyle, color = c.textSecondary)
            }
        }
        Text(
            stringResource(R.string.tap_to_continue),
            style = MaterialTheme.typography.labelMedium, color = c.textTertiary,
            modifier = Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = 22.dp)
                .graphicsLayer { alpha = hint() * 0.85f },
        )
    }
}

/** One frozen frame of the ceremony (stage [index] at progress [t]) — previews and tests. */
@Composable
internal fun CeremonyStill(r: SessionReport, pieces: Map<Long, Piece>, bridging: Boolean, beats: List<RewardBeat>, index: Int, t: Float) {
    CeremonyFrame(dim = { 1f }, index = index, count = beats.size, hint = { span(t, 0.8f, 1f) }, onTap = {}, onSkip = {}) {
        CeremonyBeatContent(beats[index], r, pieces, bridging, t, Modifier.fillMaxSize())
    }
}

private fun playBeatSound(beat: RewardBeat, r: SessionReport, animMs: Int) {
    when (beat) {
        RewardBeat.Gather -> SoundFx.play(SoundFx.Kind.COMPLETE)
        RewardBeat.Xp -> SoundFx.play(SoundFx.Kind.XP)
        is RewardBeat.Stars -> {
            val m = r.pieces.firstOrNull { it.pieceId == beat.pieceId }?.let(::ignitingStars)?.coerceAtLeast(1) ?: 1
            SoundFx.playIgnition(List(m.coerceAtMost(12)) { j -> (animMs * (0.12f + 0.68f * j / m + 0.04f)).toLong() })
        }
        is RewardBeat.Compare -> {}
        is RewardBeat.Card -> SoundFx.play(SoundFx.Kind.RARITY)
        RewardBeat.Level -> SoundFx.play(
            when (Ascension.of(r.levelBefore.level, r.levelAfter.level)) {
                Ascension.LEGENDARY -> SoundFx.Kind.LEGENDARY
                Ascension.RANK -> SoundFx.Kind.RANK_UP
                else -> SoundFx.Kind.LEVEL_UP
            },
        )
        is RewardBeat.Milestone -> SoundFx.play(SoundFx.Kind.MILESTONE)
        is RewardBeat.Trophy -> SoundFx.play(SoundFx.Kind.TROPHY)
    }
}

/** Small diamonds: where we are in the ceremony. */
@Composable
private fun StagePips(count: Int, current: Int, modifier: Modifier = Modifier) {
    val c = Rt.colors
    Canvas(modifier.height(14.dp)) {
        val step = 14.dp.toPx()
        val r = 3.5.dp.toPx()
        for (i in 0 until count) {
            val x = r + i * step
            val y = size.height / 2
            val col = when {
                i == current -> lerp(c.gold, Color.White, 0.3f)
                i < current -> c.gold.copy(alpha = 0.6f)
                else -> c.textTertiary.copy(alpha = 0.4f)
            }
            val k = if (i == current) 1.35f else 1f
            drawPath(Path().apply { moveTo(x, y - r * k); lineTo(x + r * 0.75f * k, y); lineTo(x, y + r * k); lineTo(x - r * 0.75f * k, y); close() }, col)
        }
    }
}

/** One stage of the ceremony at [t] (0–1). Pure function of its inputs (screenshot-testable). */
@Composable
internal fun CeremonyBeatContent(
    beat: RewardBeat,
    r: SessionReport,
    pieces: Map<Long, Piece>,
    bridging: Boolean,
    t: Float,
    modifier: Modifier = Modifier,
) {
    when (beat) {
        RewardBeat.Gather -> GatherBeat(r, t, modifier)
        RewardBeat.Xp -> XpBeat(r, t, modifier)
        is RewardBeat.Stars -> {
            val d = r.pieces.first { it.pieceId == beat.pieceId }
            val p = pieces[beat.pieceId]
            if (p != null) StarsBeat(p, d, bridging, t, modifier) else Box(modifier)
        }
        is RewardBeat.Compare -> {
            val d = r.pieces.first { it.pieceId == beat.pieceId }
            val p = pieces[beat.pieceId]
            if (p != null) CompareBeat(p, d, t, modifier) else Box(modifier)
        }
        is RewardBeat.Card -> {
            val d = r.pieces.first { it.pieceId == beat.pieceId }
            val p = pieces[beat.pieceId]
            if (p != null) CardBeat(p, d, t, modifier) else Box(modifier)
        }
        RewardBeat.Level -> LevelBeat(r.levelBefore.level, r.levelAfter.level, t, modifier)
        is RewardBeat.Milestone -> MilestoneBeat(pieces[beat.pieceId], beat.threshold, t, modifier)
        is RewardBeat.Trophy -> TrophyBeat(beat.achievement, t, modifier)
    }
}

private fun Modifier.fade(t: Float, a: Float, b: Float, rise: Float = 10f): Modifier = graphicsLayer {
    val k = span(t, a, b)
    alpha = k
    translationY = (1f - k) * rise * density
}

@Composable
private fun BeatColumn(modifier: Modifier, content: @Composable androidx.compose.foundation.layout.ColumnScope.() -> Unit) {
    Column(
        modifier.statusBarsPadding().navigationBarsPadding().padding(horizontal = 24.dp, vertical = 48.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
        content = content,
    )
}

// ── (a) Light gathers ──
@Composable
private fun GatherBeat(r: SessionReport, t: Float, modifier: Modifier) {
    val c = Rt.colors
    val world = LocalWorld.current
    val motes = remember { val rnd = Random(7); List(54) { floatArrayOf(rnd.nextFloat() * TAU, 0.55f + rnd.nextFloat() * 0.6f, rnd.nextFloat(), 0.6f + rnd.nextFloat()) } }
    Box(modifier) {
        Canvas(Modifier.fillMaxSize()) {
            val center = Offset(size.width / 2, size.height * 0.36f)
            val reach = size.minDimension * 0.62f
            val blend = if (c.isDark) BlendMode.Plus else BlendMode.SrcOver
            for (m in motes) {
                val local = span(t, m[2] * 0.35f, m[2] * 0.35f + 0.6f)
                val k = ease(local)
                val ang = m[0] + k * 1.6f
                val dist = reach * m[1] * (1f - k)
                val p = Offset(center.x + cos(ang) * dist, center.y + sin(ang) * dist)
                val a = sin(local * Math.PI.toFloat()) * 0.9f
                drawCircle(lerp(c.gold, Color.White, 0.4f).copy(alpha = a * 0.25f), m[3] * 6.dp.toPx(), p, blendMode = blend)
                drawCircle(lerp(c.gold, Color.White, 0.6f).copy(alpha = a), m[3] * 1.6.dp.toPx(), p, blendMode = blend)
            }
            val core = ease(span(t, 0.2f, 1f))
            val cr = reach * (0.18f + 0.32f * core)
            drawCircle(Brush.radialGradient(listOf(lerp(c.gold, Color.White, 0.55f).copy(alpha = 0.75f * core), c.gold.copy(alpha = 0.22f * core), Color.Transparent), center, cr), cr, center)
            if (t > 0.6f) heroFlare(center, 9.dp.toPx(), world.dark.gold, span(t, 0.6f, 1f))
        }
        Column(
            Modifier.fillMaxWidth().align(Alignment.Center).offset(y = 96.dp).padding(horizontal = 28.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(stringResource(R.string.reward_eyebrow).uppercase(), style = EyebrowStyle, color = c.gold, modifier = Modifier.fade(t, 0.3f, 0.6f))
            Spacer(Modifier.height(8.dp))
            FitText(
                stringResource(if (r.hasProgress) R.string.reward_title_progress else R.string.reward_title_time),
                MonumentalStyle.copy(fontSize = 28.sp, lineHeight = 34.sp), c.textPrimary, Modifier.fade(t, 0.45f, 0.8f), maxLines = 2, textAlign = TextAlign.Center,
            )
            Spacer(Modifier.height(6.dp))
            Text(
                stringResource(if (r.hasProgress) R.string.reward_sub_progress else R.string.reward_sub_time, rewardTime(r.totalSeconds)),
                style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center, modifier = Modifier.fade(t, 0.6f, 0.95f),
            )
        }
    }
}

/** XP-bar position for [k] (0–1) of the journey from before to after, wrapping on a level-up. */
internal fun xpBarAt(r: SessionReport, k: Float): Pair<Float, Boolean> {
    val from = r.levelBefore.fraction
    val to = r.levelAfter.fraction
    if (!r.leveledUp) return (from + (to - from) * k) to false
    val path = (1f - from) + to
    val p = path * k
    return if (p <= 1f - from) (from + p) to false else (p - (1f - from)) to true
}

// ── (b) XP flows into the bar ──
@Composable
private fun XpBeat(r: SessionReport, t: Float, modifier: Modifier) {
    val c = Rt.colors
    val density = LocalDensity.current.density
    val motes = remember { val rnd = Random(11); List(38) { floatArrayOf(rnd.nextFloat() - 0.5f, rnd.nextFloat() - 0.5f, rnd.nextFloat(), rnd.nextFloat()) } }
    val count = (r.xp * ease(span(t, 0.04f, 0.78f))).roundToInt()
    val barK = ease(span(t, 0.15f, 0.92f))
    val (fill, wrapped) = xpBarAt(r, barK)
    val level = if (wrapped) r.levelAfter else r.levelBefore
    BoxWithConstraints(modifier) {
        val h = maxHeight
        val numeralY = h * 0.36f
        val barY = h * 0.56f
        val barPad = 36.dp
        Canvas(Modifier.fillMaxSize()) {
            val src = Offset(size.width / 2, numeralY.toPx())
            val barLeft = barPad.toPx() + 3.dp.toPx()
            val barW = size.width - 2 * barPad.toPx() - 6.dp.toPx()
            val tip = Offset(barLeft + barW * fill, barY.toPx() + 9.dp.toPx())
            val blend = if (c.isDark) BlendMode.Plus else BlendMode.SrcOver
            drawCircle(Brush.radialGradient(listOf(c.gold.copy(alpha = 0.3f * span(t, 0f, 0.3f)), Color.Transparent), src, 150 * density), 150 * density, src)
            for (m in motes) {
                val d = 0.06f + 0.62f * m[2]
                val p = span(t, d, d + 0.26f)
                if (p <= 0f || p >= 1f) continue
                val start = Offset(src.x + m[0] * 150 * density, src.y + m[1] * 40 * density)
                val ctrl = Offset((start.x + tip.x) / 2 + m[3] * 60 * density - 30 * density, (start.y + tip.y) / 2 - 50 * density)
                val q = 1f - p
                val pos = Offset(q * q * start.x + 2 * q * p * ctrl.x + p * p * tip.x, q * q * start.y + 2 * q * p * ctrl.y + p * p * tip.y)
                val a = sin(p * Math.PI.toFloat())
                drawCircle(c.gold.copy(alpha = 0.3f * a), 5 * density, pos, blendMode = blend)
                drawCircle(lerp(c.gold, Color.White, 0.6f).copy(alpha = a), 1.6f * density, pos, blendMode = blend)
            }
        }
        Text(
            "+$count XP",
            style = TextStyle(fontFamily = Cinzel, fontWeight = androidx.compose.ui.text.font.FontWeight.ExtraBold, fontSize = 52.sp, brush = Brush.verticalGradient(LocalWorld.current.metal)),
            modifier = Modifier.align(Alignment.TopCenter).offset(y = numeralY - 34.dp).fade(t, 0f, 0.15f),
        )
        Column(Modifier.fillMaxWidth().offset(y = barY).padding(horizontal = barPad), horizontalAlignment = Alignment.CenterHorizontally) {
            OrnateXpBar({ fill })
            Spacer(Modifier.height(12.dp))
            Text(stringResource(R.string.level_n, level.level), style = MaterialTheme.typography.titleMedium.copy(fontFamily = Cinzel), color = c.textPrimary)
            Text(
                stringResource(R.string.xp_to_next, r.levelAfter.xpToNext, r.levelAfter.level + 1),
                style = MaterialTheme.typography.labelMedium, color = c.textSecondary, modifier = Modifier.fade(t, 0.85f, 1f),
            )
        }
    }
}

// ── (c) Newly learned bars ignite ──
@Composable
private fun StarsBeat(p: Piece, d: PieceSessionDelta, bridging: Boolean, t: Float, modifier: Modifier) {
    val c = Rt.colors
    BeatColumn(modifier) {
        Text(stringResource(R.string.reward_stars_eyebrow).uppercase(), style = EyebrowStyle, color = c.gold, modifier = Modifier.fade(t, 0f, 0.12f))
        Spacer(Modifier.height(6.dp))
        Text(p.composer, style = MaterialTheme.typography.labelLarge, color = c.textSecondary, textAlign = TextAlign.Center)
        FitText(p.fullTitle, MaterialTheme.typography.titleLarge.copy(fontFamily = Cinzel), c.textPrimary, maxLines = 2, textAlign = TextAlign.Center)
        ConstellationIgnition(
            before = d.progressBefore ?: p.progress, after = p.progress, newlyLearned = d.newlyLearnedBars,
            seed = constellationSeed(p.id, p.totalBars), progress = t, bridging = bridging,
            modifier = Modifier.fillMaxWidth().height(300.dp),
            description = stringResource(R.string.reward_constellation_cd, p.fullTitle),
        )
        Row(horizontalArrangement = Arrangement.spacedBy(18.dp), modifier = Modifier.fade(t, 0.75f, 1f)) {
            if (d.newLearned > 0) Text(stringResource(R.string.reward_plus_learned, d.newLearned), style = MaterialTheme.typography.titleMedium, color = c.gold)
            if (d.newStableTransitions > 0) Text(stringResource(R.string.reward_bridges_lit, d.newStableTransitions), style = MaterialTheme.typography.titleMedium, color = c.bridgeStable)
        }
    }
}

// ── (d) Before / after ──
@Composable
private fun CompareBeat(p: Piece, d: PieceSessionDelta, t: Float, modifier: Modifier) {
    val c = Rt.colors
    val k = span(t, 0.1f, 0.78f)
    BeatColumn(modifier) {
        Text(stringResource(R.string.reward_compare_title).uppercase(), style = EyebrowStyle, color = c.teal)
        Spacer(Modifier.height(6.dp))
        FitText(p.fullTitle, MaterialTheme.typography.titleLarge.copy(fontFamily = Cinzel), c.textPrimary, maxLines = 2, textAlign = TextAlign.Center)
        Spacer(Modifier.height(18.dp))
        BeforeAfterStrip(d.progressBefore ?: p.progress, p.progress, blade = k, maxHeight = 220.dp, description = stringResource(R.string.reward_compare_cd))
        Spacer(Modifier.height(18.dp))
        val learned = d.learnedBefore + ((d.learnedAfter - d.learnedBefore) * k).roundToInt()
        val stable = d.stableBefore + ((d.stableAfter - d.stableBefore) * k).roundToInt()
        Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            CompareFigure(stringResource(R.string.state_learned), d.learnedBefore, learned, c.stateLearned)
            CompareFigure(stringResource(R.string.state_stable), d.stableBefore, stable, c.stateStable)
        }
        Spacer(Modifier.height(10.dp))
        Text(stringResource(R.string.reward_compare_hint), style = MaterialTheme.typography.labelMedium, color = c.textTertiary, modifier = Modifier.fade(t, 0.85f, 1f))
    }
}

@Composable
private fun CompareFigure(label: String, before: Int, now: Int, color: Color) {
    val c = Rt.colors
    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.widthIn(min = 120.dp)) {
        Text(label.uppercase(), style = EyebrowStyle, color = color)
        Row(verticalAlignment = Alignment.Bottom) {
            Text("$before", style = MaterialTheme.typography.titleMedium.copy(fontFamily = Cinzel), color = c.textTertiary)
            Text("  →  ", style = MaterialTheme.typography.titleMedium, color = c.textTertiary)
            Text("$now", style = MaterialTheme.typography.headlineSmall.copy(fontFamily = Cinzel), color = c.textPrimary)
        }
    }
}

// ── (e) The card transforms ──
@Composable
private fun CardBeat(p: Piece, d: PieceSessionDelta, t: Float, modifier: Modifier) {
    val c = Rt.colors
    val to = d.rarityAfter
    val glow = rarityGlow(to, c, t)
    Box(modifier, contentAlignment = Alignment.Center) {
        CeremonyHalo(glow, Modifier.size(460.dp), strength = span(t, 0f, 0.5f))
        BeatColumn(Modifier) {
            Text(
                stringResource(if (d.rarityBefore == null) R.string.reward_card_new else R.string.reward_card_raised).uppercase(),
                style = EyebrowStyle, color = glow,
            )
            Spacer(Modifier.height(14.dp))
            CardRarityTransition(p.cardSpec(), d.rarityBefore, to, size = CardSize.LARGE, play = true)
            Spacer(Modifier.height(16.dp))
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fade(t, 0.55f, 0.85f)) {
                Text(
                    d.rarityBefore?.let { stringResource(it.labelRes) } ?: stringResource(R.string.reward_card_unearned),
                    style = MaterialTheme.typography.titleSmall, color = rarityGlow(d.rarityBefore, c),
                )
                Text("  →  ", style = MaterialTheme.typography.titleSmall, color = c.textTertiary)
                Text(to?.let { stringResource(it.labelRes) }.orEmpty(), style = MaterialTheme.typography.titleMedium.copy(fontFamily = Cinzel), color = glow)
            }
            Text(p.fullTitle, style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center, modifier = Modifier.fade(t, 0.65f, 0.95f))
        }
    }
}

// ── (f) Level-up ──
@Composable
private fun LevelBeat(from: Int, level: Int, t: Float, modifier: Modifier) {
    val c = Rt.colors
    val e = hu.voxbenedicta.repertoire.ui.celebration.Celebration.LevelUp(0, level, from)
    val form = span(t, 0.04f, 0.86f)
    Box(modifier, contentAlignment = Alignment.Center) {
        if (e.ascension != Ascension.LEVEL) {
            hu.voxbenedicta.repertoire.ui.celebration.AscensionSky(e.ascension, { form }, Rt.fx.staging >= hu.voxbenedicta.repertoire.ui.cosmos.Staging.FULL, Modifier.fillMaxSize())
        }
        CeremonyHalo(c.gold, Modifier.size(480.dp), strength = span(t, 0.1f, 0.7f))
        BeatColumn(Modifier) {
            hu.voxbenedicta.repertoire.ui.celebration.AscensionContent(e, form) { form }
        }
    }
}

// ── (g) Milestones and trophies ──
@Composable
private fun MilestoneBeat(p: Piece?, threshold: Int, t: Float, modifier: Modifier) {
    val c = Rt.colors
    val accent = if (threshold == 100) c.stateStable else c.teal
    Box(modifier, contentAlignment = Alignment.Center) {
        CeremonyHalo(accent, Modifier.size(420.dp), strength = span(t, 0f, 0.6f) * 0.8f, rays = threshold == 100)
        BeatColumn(Modifier) {
            Text(stringResource(R.string.milestone_reached).uppercase(), style = EyebrowStyle, color = accent)
            Spacer(Modifier.height(12.dp))
            MilestoneSeal(threshold, accent, size = 170.dp, forming = span(t, 0.05f, 0.8f))
            Spacer(Modifier.height(12.dp))
            if (p != null) {
                Text(p.composer, style = MaterialTheme.typography.titleSmall, color = accent, textAlign = TextAlign.Center)
                FitText(p.fullTitle, MaterialTheme.typography.titleLarge.copy(fontFamily = Cinzel), c.textPrimary, maxLines = 2, textAlign = TextAlign.Center)
            }
            Text(
                stringResource(if (threshold == 100) R.string.milestone_complete_text else R.string.milestone_text),
                style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center, modifier = Modifier.fade(t, 0.6f, 0.95f),
            )
        }
    }
}

@Composable
private fun TrophyBeat(a: Achievement, t: Float, modifier: Modifier) {
    val c = Rt.colors
    val glow = rarityGlow(a.rarity, c, t * 0.5f)
    BeatColumn(modifier) {
        Text(stringResource(R.string.achievement_unlocked).uppercase(), style = EyebrowStyle, color = c.textSecondary, textAlign = TextAlign.Center)
        Text(stringResource(a.rarity.labelRes).uppercase(), style = EyebrowStyle.copy(fontSize = 13.sp), color = glow, textAlign = TextAlign.Center)
        Spacer(Modifier.height(4.dp))
        TrophyPedestal(a, size = 230.dp, reveal = span(t, 0f, 0.9f))
        FitText(stringResource(a.titleRes), MonumentalStyle.copy(fontSize = 24.sp, lineHeight = 30.sp), c.textPrimary, Modifier.fade(t, 0.6f, 0.85f), maxLines = 2, textAlign = TextAlign.Center)
        Spacer(Modifier.height(6.dp))
        Text(a.description(), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center, modifier = Modifier.fade(t, 0.7f, 0.95f).width(300.dp))
    }
}
