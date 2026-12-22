package hu.voxbenedicta.repertoire.feature.trophies

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.drawOutline
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.animation.core.spring
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import hu.voxbenedicta.repertoire.domain.milestone.Achievement
import hu.voxbenedicta.repertoire.ui.AchievementMedal
import hu.voxbenedicta.repertoire.ui.medalsInSpace
import hu.voxbenedicta.repertoire.ui.space.rememberMedalTurn
import hu.voxbenedicta.repertoire.ui.space.turnedBy
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.roundToInt
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.Overview
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.milestone.AchievementEvaluator
import hu.voxbenedicta.repertoire.domain.milestone.AchievementProgress
import hu.voxbenedicta.repertoire.domain.milestone.PieceMilestones
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.color
import hu.voxbenedicta.repertoire.ui.components.EmptyState
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.ProgressRing
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.components.ScreenTitle
import hu.voxbenedicta.repertoire.ui.components.rememberCoverBitmap
import hu.voxbenedicta.repertoire.ui.description
import hu.voxbenedicta.repertoire.ui.icon
import hu.voxbenedicta.repertoire.ui.theme.Cinzel
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.theme.hsv
import hu.voxbenedicta.repertoire.ui.theme.pieceHue
import hu.voxbenedicta.repertoire.ui.titleRes
import hu.voxbenedicta.repertoire.ui.AchievementMedallion
import hu.voxbenedicta.repertoire.ui.labelRes
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.material.icons.rounded.Collections
import androidx.compose.material.icons.rounded.Groups
import hu.voxbenedicta.repertoire.util.formatDate
import hu.voxbenedicta.repertoire.util.formatDateMillis
import hu.voxbenedicta.repertoire.util.formatDuration
import java.time.Instant
import java.time.ZoneId

enum class TrophyTier { LEARNED, STABLE, PERFORMANCE }

fun Piece.trophyTier(): TrophyTier? = when {
    !stats.isFullyLearned -> null
    stats.isPerformanceReady -> TrophyTier.PERFORMANCE
    stats.isFullyStable -> TrophyTier.STABLE
    else -> TrophyTier.LEARNED
}

@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
fun TrophiesScreen(navigator: Navigator) {
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    val engage by container.engageState.collectAsStateWithLifecycle()
    var tab by rememberSaveable { mutableStateOf(0) }
    var opened by remember { mutableStateOf<Piece?>(null) }
    var medal by remember { mutableStateOf<AchievementProgress?>(null) }
    val c = Rt.colors

    val trophies = remember(overview.pieces) {
        overview.pieces.filter { it.stats.isFullyLearned }.sortedByDescending { it.completedAt ?: it.updatedAt }
    }
    val onTheWay = remember(overview.pieces) {
        overview.pieces.filter { !it.archived && !it.stats.isFullyLearned && it.stats.learned > 0 }.sortedByDescending { it.stats.learnedFraction }
    }

    val gridState = androidx.compose.foundation.lazy.grid.rememberLazyGridState()
    hu.voxbenedicta.repertoire.ui.cosmos.TrackParallax(gridState)
    LazyVerticalGrid(
        columns = GridCells.Adaptive(if (tab == 0) 158.dp else 104.dp),
        state = gridState,
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item(span = { GridItemSpan(maxLineSpan) }) {
            ScreenTitle(
                stringResource(R.string.nav_trophies),
                eyebrow = stringResource(R.string.trophies_eyebrow, trophies.size, overview.unlocked.count { it.key.startsWith("ach:") }),
                onBack = { navigator.back() }, contentPadding = PaddingValues(start = 4.dp, top = 12.dp, bottom = 4.dp),
            )
        }
        item(span = { GridItemSpan(maxLineSpan) }) {
            androidx.compose.foundation.layout.FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                RtChip(stringResource(R.string.tab_gallery), tab == 0, { tab = 0 }, icon = Icons.Rounded.EmojiEvents)
                RtChip(stringResource(R.string.tab_achievements), tab == 1, { tab = 1 }, Modifier.testTag("tab_achievements"), color = c.violet)
                RtChip(stringResource(R.string.collection_title), false, { navigator.collection() }, color = c.teal, icon = Icons.Rounded.Collections)
                RtChip(stringResource(R.string.experiences_title), false, { navigator.experiences() }, color = c.statePerformance, icon = Icons.Rounded.Groups)
            }
        }
        if (tab == 0) {
            if (trophies.isEmpty()) {
                item(span = { GridItemSpan(maxLineSpan) }) {
                    EmptyState(Icons.Rounded.EmojiEvents, stringResource(R.string.gallery_empty_title), stringResource(R.string.gallery_empty_text))
                }
            }
            items(trophies, key = { it.id }) { p -> TrophyCard(p, onClick = { opened = p }) }
            if (onTheWay.isNotEmpty()) {
                item(span = { GridItemSpan(maxLineSpan) }) {
                    Text(stringResource(R.string.on_the_way).uppercase(), style = EyebrowStyle, color = c.textTertiary, modifier = Modifier.padding(top = 8.dp, start = 4.dp))
                }
                items(onTheWay, key = { "w${it.id}" }) { p -> LockedCard(p, onClick = { navigator.openPiece(p.id) }) }
            }
        } else {
            val progress = AchievementEvaluator.progress(engage.facts, overview.unlockedKeys, overview.settings.bridgingEnabled)
            val unlockedAt = overview.unlocked.associate { it.key to it.unlockedAt }
            val hiddenLeft = progress.count { it.concealed }
            item(span = { GridItemSpan(maxLineSpan) }) {
                Text(
                    pluralStringResource(R.plurals.achievements_summary, progress.count { it.unlocked }, progress.count { it.unlocked }, progress.size) +
                        if (hiddenLeft > 0) " · " + pluralStringResource(R.plurals.achievements_hidden_left, hiddenLeft, hiddenLeft) else "",
                    style = MaterialTheme.typography.bodySmall, color = c.textSecondary, modifier = Modifier.padding(start = 4.dp),
                )
            }
            progress.groupBy { it.achievement.category }.forEach { (cat, list) ->
                item(span = { GridItemSpan(maxLineSpan) }, key = "cat-${cat.name}") {
                    Text(stringResource(cat.labelRes).uppercase(), style = EyebrowStyle, color = cat.color(c), modifier = Modifier.padding(top = 8.dp, start = 4.dp))
                }
                items(list, key = { it.achievement.key }) { a -> AchievementBadge(a, unlockedAt[a.achievement.storageKey]) { medal = a } }
            }
            item(span = { GridItemSpan(maxLineSpan) }) {
                PieceMilestoneSummary(overview)
            }
        }
    }

    medal?.let { a -> MedalDetail(a.achievement, overview.unlocked.firstOrNull { it.key == a.achievement.storageKey }?.unlockedAt) { medal = null } }
    opened?.let { p -> TrophyDetail(p, overview, onDismiss = { opened = null }, onOpen = { opened = null; navigator.openPiece(p.id) }) }
}

private fun tierColors(tier: TrophyTier): List<Color> = when (tier) {
    TrophyTier.LEARNED -> listOf(Color(0xFFFFE6A3), Color(0xFFF2C14E), Color(0xFFB07A14))
    TrophyTier.STABLE -> listOf(Color(0xFFB7F7D5), Color(0xFF22C55E), Color(0xFF0E7A3B))
    TrophyTier.PERFORMANCE -> listOf(Color(0xFFF3E1FF), Color(0xFFC084FC), Color(0xFF7C3AED), Color(0xFF2DD4BF))
}

@Composable
private fun TrophyCard(p: Piece, onClick: () -> Unit, modifier: Modifier = Modifier, large: Boolean = false) {
    val tier = p.trophyTier() ?: TrophyTier.LEARNED
    val frame = tierColors(tier)
    val hue = pieceHue(p.composer + p.title)
    val shape = hu.voxbenedicta.repertoire.ui.cosmos.RelicShape(if (large) 20.dp else 15.dp)
    val innerShape = hu.voxbenedicta.repertoire.ui.cosmos.RelicShape(if (large) 17.dp else 12.dp)
    // The holographic sweep rides the shared cosmic clock in the draw phase only.
    val clock = hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock.current
    val shimmerOn = Rt.fx.shimmer && tier == TrophyTier.PERFORMANCE
    val seed = (p.composer + p.title).hashCode()
    val cover = rememberCoverBitmap(p.coverPath, 480)
    Box(
        modifier
            .aspectRatio(if (large) 0.70f else 0.64f)
            .shadow(14.dp, shape, ambientColor = frame[1], spotColor = frame[1].copy(alpha = 0.6f))
            .clip(shape)
            .background(Brush.linearGradient(frame))
            .padding(3.dp)
            .clip(innerShape)
            .background(
                Brush.verticalGradient(
                    listOf(hsv(hue, 0.55f, 0.32f), hsv(hue + 20, 0.6f, 0.16f), Color(0xFF070A12)),
                ),
            )
            .drawWithContent {
                // A private sky behind the emblem: seeded stars and a crown of light.
                val rnd = java.util.Random(seed.toLong())
                repeat(18) {
                    val pos = Offset(rnd.nextFloat() * size.width, rnd.nextFloat() * size.height * 0.85f)
                    drawCircle(Color.White.copy(alpha = 0.25f + rnd.nextFloat() * 0.5f), (0.5f + rnd.nextFloat() * 1.1f) * density, pos)
                }
                drawCircle(
                    Brush.radialGradient(listOf(frame[1].copy(alpha = 0.35f), Color.Transparent), Offset(size.width / 2, size.height * 0.42f), size.width * 0.55f),
                    size.width * 0.55f, Offset(size.width / 2, size.height * 0.42f),
                )
                drawContent()
                // Inner gilded rule.
                drawOutline(
                    innerShape.createOutline(size, layoutDirection, this),
                    Brush.linearGradient(listOf(frame[0].copy(alpha = 0.7f), frame.last().copy(alpha = 0.25f))),
                    style = androidx.compose.ui.graphics.drawscope.Stroke(1.dp.toPx()),
                )
                if (shimmerOn) {
                    val shimmer = (clock.time.value / 3.2f) % 1f
                    val x = -size.width + shimmer * size.width * 3
                    drawRect(
                        Brush.linearGradient(
                            listOf(Color.Transparent, Color(0x55FFFFFF), Color(0x3366E0FF), Color(0x44FF7AE0), Color.Transparent),
                            start = Offset(x, 0f), end = Offset(x + size.width * 0.8f, size.height),
                        ),
                    )
                }
            }
            .clickable(onClick = onClick),
    ) {
        Column(Modifier.fillMaxSize().padding(if (large) 18.dp else 12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(
                stringResource(
                    when (tier) {
                        TrophyTier.LEARNED -> R.string.tier_learned
                        TrophyTier.STABLE -> R.string.tier_stable
                        TrophyTier.PERFORMANCE -> R.string.tier_performance
                    },
                ).uppercase(),
                style = EyebrowStyle.copy(fontSize = if (large) 12.sp else 9.sp), color = frame[0],
            )
            Spacer(Modifier.weight(0.4f))
            Box(
                Modifier
                    .size(if (large) 120.dp else 58.dp)
                    .clip(CircleShape)
                    .background(Brush.radialGradient(listOf(hsv(hue, 0.5f, 0.55f), hsv(hue, 0.6f, 0.2f))))
                    .border(2.dp, Brush.linearGradient(frame), CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                if (cover != null) {
                    Image(cover, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
                } else {
                    Text(
                        p.composer.split(' ', '.').filter { it.isNotBlank() }.lastOrNull()?.take(1)?.uppercase() ?: "♪",
                        style = MaterialTheme.typography.headlineLarge.copy(fontFamily = Cinzel, fontSize = if (large) 56.sp else 32.sp),
                        color = Color.White,
                    )
                }
            }
            Spacer(Modifier.weight(0.4f))
            hu.voxbenedicta.repertoire.ui.components.FitText(
                p.composer.uppercase(), EyebrowStyle.copy(fontSize = if (large) 12.sp else 9.sp), frame[0].copy(alpha = 0.9f),
                maxLines = 1, minScale = 0.6f, textAlign = TextAlign.Center,
            )
            hu.voxbenedicta.repertoire.ui.components.FitText(
                p.title, (if (large) MaterialTheme.typography.headlineSmall else MaterialTheme.typography.titleSmall).copy(fontFamily = Cinzel),
                Color.White, maxLines = 2, minScale = 0.65f, textAlign = TextAlign.Center,
            )
            if (p.movement.isNotBlank()) {
                hu.voxbenedicta.repertoire.ui.components.FitText(p.movement, MaterialTheme.typography.labelSmall, Color.White.copy(alpha = 0.7f), maxLines = 1, minScale = 0.7f, textAlign = TextAlign.Center)
            }
            Spacer(Modifier.weight(0.3f))
            hu.voxbenedicta.repertoire.ui.components.FitText(
                pluralStringResource(R.plurals.bars_total, p.totalBars, p.totalBars), MaterialTheme.typography.labelSmall,
                Color.White.copy(alpha = 0.75f), maxLines = 1, minScale = 0.7f, textAlign = TextAlign.Center,
            )
            p.completedAt?.let {
                hu.voxbenedicta.repertoire.ui.components.FitText(formatDateMillis(it), MaterialTheme.typography.labelSmall, Color.White.copy(alpha = 0.6f), maxLines = 1, minScale = 0.7f, textAlign = TextAlign.Center)
            }
        }
    }
}

@Composable
private fun LockedCard(p: Piece, onClick: () -> Unit) {
    val c = Rt.colors
    val shape = hu.voxbenedicta.repertoire.ui.cosmos.RelicShape(14.dp)
    val metal = hu.voxbenedicta.repertoire.ui.charts.metalTone(Rt.world, c)
    // An engraved, unlit trophy: its outline is carved, its light still to be earned.
    Box(
        Modifier
            .aspectRatio(0.82f)
            .clip(shape)
            .background(c.surfaceRaised.copy(alpha = 0.6f))
            .border(1.dp, Brush.linearGradient(listOf(metal.copy(alpha = 0.45f), c.outline)), shape)
            .clickable(onClick = onClick)
            .padding(12.dp),
    ) {
        Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
            ProgressRing(p.stats.learnedFraction, size = 76.dp, stroke = 5.dp, color = c.gold.copy(alpha = 0.75f)) {
                Icon(Icons.Rounded.EmojiEvents, null, tint = c.textTertiary.copy(alpha = 0.7f), modifier = Modifier.size(28.dp))
            }
            Spacer(Modifier.height(10.dp))
            Text("${p.stats.learnedPercent}%", style = hu.voxbenedicta.repertoire.ui.theme.NumeralStyle.copy(fontSize = 18.sp), color = c.textSecondary)
            Text(stringResource(R.string.trophy_to_go, p.totalBars - p.stats.learned), style = MaterialTheme.typography.labelSmall, color = c.gold)
            hu.voxbenedicta.repertoire.ui.components.FitText(p.composer, MaterialTheme.typography.labelSmall, c.textTertiary, maxLines = 1, minScale = 0.7f, textAlign = TextAlign.Center)
            hu.voxbenedicta.repertoire.ui.components.FitText(p.title, MaterialTheme.typography.labelMedium, c.textSecondary, maxLines = 2, minScale = 0.7f, textAlign = TextAlign.Center)
        }
    }
}

/** Does a card turned by [degrees] show its front? */
private fun showsFront(degrees: Float): Boolean = ((degrees % 360f) + 360f).let { it % 360f }.let { it < 90f || it > 270f }

@Composable
private fun TrophyDetail(p: Piece, overview: Overview, onDismiss: () -> Unit, onOpen: () -> Unit) {
    val c = Rt.colors
    val flip = remember { Animatable(0f) }
    var back by remember { mutableStateOf(false) }
    val animations = Rt.prefs.animations
    val scope = rememberCoroutineScope()
    val density = LocalDensity.current.density
    LaunchedEffect(back) {
        if (showsFront(flip.value) == !back && abs(flip.value % 180f) < 0.5f) return@LaunchedEffect
        if (animations) flip.animateTo(((flip.value / 360f).roundToInt() * 360f) + if (back) 180f else 0f, tween(650, easing = FastOutSlowInEasing)) else flip.snapTo(if (back) 180f else 0f)
    }
    Dialog(onDismissRequest = onDismiss) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Box(
                Modifier
                    .widthIn(max = 320.dp)
                    .fillMaxWidth()
                    .graphicsLayer {
                        rotationY = flip.value
                        cameraDistance = 14f * density
                    }
                    .then(
                        if (!animations) Modifier else Modifier.draggable(
                            rememberDraggableState { d -> scope.launch { flip.snapTo(flip.value + d * 0.28f / density) } }, Orientation.Horizontal,
                            onDragStopped = { v ->
                                // It comes to rest with the nearer side to the viewer.
                                val half = ((flip.value + v * 0.05f / density) / 180f).roundToInt()
                                flip.animateTo(half * 180f, spring(dampingRatio = 0.62f, stiffness = 90f))
                                back = half % 2 != 0
                            },
                        ),
                    )
                    .clickable { back = !back },
            ) {
                if (showsFront(flip.value)) {
                    TrophyCard(p, onClick = { back = !back }, large = true)
                } else {
                    Box(Modifier.graphicsLayer { rotationY = 180f }) { TrophyBack(p, overview) }
                }
            }
            Spacer(Modifier.height(14.dp))
            Text(stringResource(R.string.tap_card_to_flip), style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
            Spacer(Modifier.height(8.dp))
            GhostButton(stringResource(R.string.action_open_piece), onClick = onOpen)
        }
    }
}

@Composable
private fun TrophyBack(p: Piece, overview: Overview) {
    val c = Rt.colors
    val tier = p.trophyTier() ?: TrophyTier.LEARNED
    val frame = tierColors(tier)
    val zone = ZoneId.systemDefault()
    val days = p.completedAt?.let { Instant.ofEpochMilli(it).atZone(zone).toLocalDate().toEpochDay() - p.startEpochDay + 1 }
    val seconds = overview.activity.filter { it.pieceId == p.id }.sumOf { it.practiceSeconds }
    val xp = overview.settings.xpRules.xpFor(p.progress)
    Box(
        Modifier
            .aspectRatio(0.70f)
            .clip(RoundedCornerShape(26.dp))
            .background(Brush.linearGradient(frame))
            .padding(3.dp)
            .clip(RoundedCornerShape(23.dp))
            .background(Brush.verticalGradient(listOf(c.surfaceHighest, Color(0xFF070A12))))
            .padding(18.dp),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(p.title, style = MaterialTheme.typography.headlineSmall.copy(fontFamily = Cinzel), color = Color.White, maxLines = 2, overflow = TextOverflow.Ellipsis)
            BackRow(stringResource(R.string.trophy_started), formatDate(p.startEpochDay))
            p.completedAt?.let { BackRow(stringResource(R.string.trophy_completed), formatDateMillis(it)) }
            days?.let { BackRow(stringResource(R.string.trophy_days), pluralStringResource(R.plurals.days_n, it.toInt(), it.toInt())) }
            BackRow(stringResource(R.string.trophy_practice), if (seconds > 0) formatDuration(seconds) else "–")
            BackRow(stringResource(R.string.trophy_bars), "${p.totalBars}")
            BackRow(stringResource(R.string.state_stable), "${p.stats.stablePercent}%")
            BackRow(stringResource(R.string.state_performance), "${p.stats.performancePercent}%")
            if (overview.settings.bridgingEnabled) BackRow(stringResource(R.string.bridges), "${p.stats.transitionPercent}%")
            BackRow("XP", "$xp")
        }
    }
}

@Composable
private fun BackRow(label: String, value: String) {
    Row(Modifier.fillMaxWidth()) {
        Text(label, style = MaterialTheme.typography.labelMedium, color = Color.White.copy(alpha = 0.65f), modifier = Modifier.weight(1f))
        Text(value, style = MaterialTheme.typography.titleSmall, color = Color.White)
    }
}

@Composable
private fun AchievementBadge(a: AchievementProgress, unlockedAt: Long?, onOpen: () -> Unit) {
    val c = Rt.colors
    val color = a.achievement.color(c)
    val shape = hu.voxbenedicta.repertoire.ui.cosmos.RelicShape(12.dp)
    Column(
        Modifier
            .clip(shape)
            .background(c.surface.copy(alpha = if (a.unlocked) 0.72f else 0f))
            .background(if (a.unlocked) Brush.verticalGradient(listOf(color.copy(alpha = 0.16f), color.copy(alpha = 0.04f))) else Brush.verticalGradient(listOf(c.surfaceRaised.copy(alpha = 0.6f), c.surfaceRaised.copy(alpha = 0.4f))))
            .border(1.dp, if (a.unlocked) color.copy(alpha = 0.55f) else c.outline, shape)
            .then(if (a.unlocked) Modifier.testTag("medal_${a.achievement.key}").clickable(onClickLabel = stringResource(R.string.medal_open), role = Role.Button, onClick = onOpen) else Modifier)
            .padding(10.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        if (a.unlocked || a.concealed) {
            AchievementMedallion(a.achievement, unlocked = a.unlocked, size = 60.dp, concealed = a.concealed)
        } else {
            ProgressRing(a.fraction, size = 60.dp, stroke = 4.dp, color = color.copy(alpha = 0.7f)) {
                AchievementMedallion(a.achievement, unlocked = false, size = 44.dp)
            }
        }
        Spacer(Modifier.height(6.dp))
        hu.voxbenedicta.repertoire.ui.components.FitText(
            if (a.concealed) stringResource(R.string.ach_hidden_title) else stringResource(a.achievement.titleRes),
            MaterialTheme.typography.labelMedium, if (a.unlocked) c.textPrimary else c.textSecondary,
            maxLines = 2, textAlign = TextAlign.Center,
        )
        Text(
            stringResource(a.achievement.rarity.labelRes), style = MaterialTheme.typography.labelSmall,
            color = a.achievement.rarity.color(c), textAlign = TextAlign.Center,
        )
        if (!a.concealed) {
            Text(
                if (a.unlocked && unlockedAt != null) formatDateMillis(unlockedAt) else "${a.current.coerceAtMost(a.achievement.target)}/${a.achievement.target}",
                style = MaterialTheme.typography.labelSmall, color = c.textTertiary, textAlign = TextAlign.Center,
            )
        }
        Text(
            if (a.concealed) stringResource(R.string.ach_hidden_text) else a.achievement.description(),
            style = MaterialTheme.typography.labelSmall, color = c.textTertiary, textAlign = TextAlign.Center, maxLines = 3, overflow = TextOverflow.Ellipsis,
        )
    }
}

/** An earned medal in the hand: it can be turned around with a finger, and its back tells its day. */
@Composable
private fun MedalDetail(a: Achievement, unlockedAt: Long?, onDismiss: () -> Unit) {
    val c = Rt.colors
    val turn = rememberMedalTurn()
    val scope = rememberCoroutineScope()
    val moving = Rt.fx.motion
    val arrive = remember { Animatable(if (moving) 0f else 1f) }
    LaunchedEffect(Unit) { arrive.animateTo(1f, tween(1100, easing = FastOutSlowInEasing)) }
    val date = unlockedAt?.let { formatDateMillis(it) }
    val space = medalsInSpace()
    val title = stringResource(a.titleRes)
    val what = stringResource(R.string.medal_a11y, title, stringResource(a.rarity.labelRes), date ?: "–")
    val flip = stringResource(R.string.medal_flip)
    Dialog(onDismissRequest = onDismiss, properties = androidx.compose.ui.window.DialogProperties(usePlatformDefaultWidth = false)) {
        // Darkness all around: nothing but the medal and its story.
        Box(
            Modifier.fillMaxSize()
                .background(Brush.radialGradient(listOf(Color(0xE60B1020), Color(0xF7030509))))
                .clickable(remember { androidx.compose.foundation.interaction.MutableInteractionSource() }, null, onClickLabel = stringResource(R.string.universe_close), onClick = onDismiss),
            contentAlignment = Alignment.Center,
        ) { Column(Modifier.widthIn(max = 360.dp).fillMaxWidth().padding(horizontal = 20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Box(
                Modifier
                    .size(286.dp)
                    .testTag("medal_big")
                    .semantics { contentDescription = what }
                    .then(if (space) Modifier.turnedBy(turn).clickable(remember { androidx.compose.foundation.interaction.MutableInteractionSource() }, null, onClickLabel = flip, role = Role.Button) { turn.flip(scope) } else Modifier)
                    .graphicsLayer { val f = arrive.value; scaleX = 0.55f + 0.45f * f; scaleY = scaleX; alpha = (f * 2.5f).coerceAtMost(1f) },
                contentAlignment = Alignment.Center,
            ) {
                if (space) AchievementMedal(a, Modifier.fillMaxSize(), back = date, turn = { (1f - arrive.value) * -1.5f * 6.2832f + turn.yaw.floatValue })
                else AchievementMedallion(a, unlocked = true, size = 230.dp)
            }
            Text(stringResource(a.rarity.labelRes).uppercase(), style = EyebrowStyle, color = a.rarity.color(Rt.colors), textAlign = TextAlign.Center)
            Text(title, style = MaterialTheme.typography.headlineSmall.copy(fontFamily = Cinzel), color = Color.White, textAlign = TextAlign.Center)
            Spacer(Modifier.height(6.dp))
            Text(a.description(), style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.82f), textAlign = TextAlign.Center)
            if (date != null) Text(date, style = MaterialTheme.typography.labelMedium, color = Color.White.copy(alpha = 0.6f), textAlign = TextAlign.Center, modifier = Modifier.padding(top = 4.dp))
            if (space) Text(stringResource(R.string.medal_hint), style = MaterialTheme.typography.labelSmall, color = Rt.world.dark.gold, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 10.dp))
            Spacer(Modifier.height(10.dp))
            GhostButton(stringResource(R.string.universe_close), onClick = onDismiss)
        } }
    }
}

@Composable
private fun PieceMilestoneSummary(overview: Overview) {
    val c = Rt.colors
    val reached = overview.unlocked.count { PieceMilestones.parseKey(it.key) != null }
    Column(
        Modifier
            .fillMaxWidth()
            .padding(top = 8.dp)
            .clip(hu.voxbenedicta.repertoire.ui.cosmos.RelicShape(14.dp))
            .background(c.surfaceRaised)
            .padding(16.dp),
    ) {
        Text(stringResource(R.string.piece_milestones_total).uppercase(), style = EyebrowStyle, color = c.teal)
        Text("$reached", style = hu.voxbenedicta.repertoire.ui.theme.NumeralStyle.copy(fontSize = 32.sp), color = c.textPrimary)
        Text(stringResource(R.string.piece_milestones_text), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
        Spacer(Modifier.width(1.dp))
    }
}
