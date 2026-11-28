package hu.voxbenedicta.repertoire.feature.cards

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.OpenInNew
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Share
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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.engage.Collections
import hu.voxbenedicta.repertoire.domain.engage.Rarity
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.cards.CardBack
import hu.voxbenedicta.repertoire.ui.cards.CardSize
import hu.voxbenedicta.repertoire.ui.cards.LegendaryCard
import hu.voxbenedicta.repertoire.ui.cards.RarityStyles
import hu.voxbenedicta.repertoire.ui.cards.cardSpec
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.labelRes
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.ShareCard
import hu.voxbenedicta.repertoire.util.formatDate
import hu.voxbenedicta.repertoire.util.formatDuration

/** A piece's legendary card in full: tilt it, turn it over, see how to raise its rarity. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CardDetailScreen(navigator: Navigator, pieceId: Long) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    val performed by container.engage.performedPieces.collectAsStateWithLifecycle(emptySet())
    val sessions by container.engage.sessionCounts.collectAsStateWithLifecycle(emptyMap())
    val piece = overview.pieces.firstOrNull { it.id == pieceId }
    if (piece == null) {
        DetailTopBar(stringResource(R.string.card_title), onBack = { navigator.back() })
        return
    }
    val bridging = overview.settings.bridgingEnabled
    val isPerformed = piece.id in performed
    val rarity = Collections.cardRarity(piece, isPerformed, bridging)
    val spec = remember(piece) { piece.cardSpec() }
    var flipped by rememberSaveable { mutableStateOf(false) }
    val flip by animateFloatAsState(if (flipped) 180f else 0f, tween(if (Rt.prefs.animations) 700 else 0), label = "flip")
    val context = LocalContext.current
    val uri = LocalUriHandler.current
    val seconds = overview.activity.filter { it.pieceId == piece.id }.sumOf { it.practiceSeconds }
    val rarityLabel = rarity?.let { stringResource(it.labelRes) } ?: stringResource(R.string.card_sealed)

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(bottom = 32.dp)) {
        DetailTopBar(
            piece.title, onBack = { navigator.back() }, subtitle = rarityLabel,
            actions = { IconCircleButton(Icons.Rounded.Share, stringResource(R.string.share_card), { ShareCard.share(context, piece, rarity) }) },
        )
        BoxWithConstraints(Modifier.fillMaxWidth().padding(top = 8.dp), contentAlignment = Alignment.Center) {
            val w = minOf(maxWidth * 0.8f, 300.dp)
            Box(Modifier.testTag("card_hero").graphicsLayer { rotationY = flip; cameraDistance = 18f * density }) {
                if (flip <= 90f) {
                    LegendaryCard(spec, rarity, size = CardSize.HERO, width = w, interactive = true, onClick = { flipped = !flipped })
                } else {
                    val s = piece.stats
                    val rows = buildList {
                        add(stringResource(R.string.state_learned) to "${s.learned} / ${s.totalBars}")
                        add(stringResource(R.string.state_stable) to "${s.stable} / ${s.totalBars}")
                        add(stringResource(R.string.state_performance) to "${s.performanceReady} / ${s.totalBars}")
                        if (bridging && s.totalTransitions > 0) add(stringResource(R.string.share_card_bridges) to "${s.stableTransitions} / ${s.totalTransitions}")
                        add(stringResource(R.string.card_sessions) to "${sessions[piece.id] ?: 0}")
                        add(stringResource(R.string.card_time) to formatDuration(seconds))
                        add(stringResource(R.string.card_since) to formatDate(piece.startEpochDay))
                        add(stringResource(R.string.card_performed) to stringResource(if (isPerformed) R.string.card_yes else R.string.card_not_yet))
                    }
                    CardBack(spec, rarity, rows, Modifier.graphicsLayer { rotationY = 180f }, width = w, footer = rarityLabel.uppercase(), onClick = { flipped = !flipped })
                }
            }
        }
        Text(
            stringResource(R.string.card_hint), style = MaterialTheme.typography.labelMedium, color = c.textTertiary, textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth().padding(top = 12.dp, start = 24.dp, end = 24.dp),
        )
        NextRarityPanel(piece, rarity, bridging, Modifier.padding(start = 16.dp, end = 16.dp, top = 16.dp))
        FlowRow(
            Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            GlowButton(stringResource(R.string.card_open_piece), onClick = { navigator.openPiece(piece.id) }, icon = Icons.Rounded.PlayArrow)
            piece.sourceUrl?.let { url ->
                GhostButton(stringResource(R.string.card_open_score), onClick = { runCatching { uri.openUri(url) } }, icon = Icons.AutoMirrored.Rounded.OpenInNew)
            }
        }
    }
}

/** What exactly raises this card — the honest requirement of the next rarity, with its progress. */
@Composable
private fun NextRarityPanel(piece: Piece, rarity: Rarity?, bridging: Boolean, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val s = piece.stats
    val next: Rarity? = when (rarity) {
        null -> Rarity.COMMON
        Rarity.MYTHIC -> null
        else -> Rarity.entries[rarity.ordinal + 1]
    }
    val (text, fraction) = when (next) {
        null -> stringResource(R.string.card_max) to 1f
        Rarity.COMMON -> stringResource(R.string.card_next_unseal) to 0f
        Rarity.RARE -> stringResource(R.string.card_next_rare, s.learned, s.totalBars) to s.learnedFraction
        Rarity.EPIC -> stringResource(R.string.card_next_epic, s.stable, s.totalBars) to s.stableFraction
        Rarity.LEGENDARY -> stringResource(R.string.card_next_legendary, s.performanceReady, s.totalBars) to s.performanceFraction
        Rarity.MYTHIC -> if (bridging && s.totalTransitions > 0) {
            stringResource(R.string.card_next_mythic_bridges, s.stableTransitions, s.totalTransitions) to s.transitionFraction
        } else {
            stringResource(R.string.card_next_mythic) to 0f
        }
    }
    val st = RarityStyles.of(next ?: Rarity.MYTHIC)
    LayeredCard(modifier.fillMaxWidth(), accent = st.gem) {
        Text(
            (if (next != null) stringResource(R.string.card_next_title) + " · " + stringResource(next.labelRes) else stringResource(R.string.rarity_mythic)).uppercase(),
            style = EyebrowStyle, color = st.gem,
        )
        Spacer(Modifier.height(6.dp))
        Text(text, style = MaterialTheme.typography.bodyMedium, color = c.textPrimary)
        if (next != null && next != Rarity.COMMON) {
            Spacer(Modifier.height(10.dp))
            Canvas(Modifier.fillMaxWidth().height(8.dp)) {
                val y = size.height / 2
                drawLine(c.outline, Offset(0f, y), Offset(size.width, y), strokeWidth = size.height, cap = StrokeCap.Round)
                if (fraction > 0f) {
                    drawLine(
                        Brush.horizontalGradient(listOf(st.metal[2], st.gem, st.metal[0]), 0f, size.width * fraction),
                        Offset(0f, y), Offset(size.width * fraction.coerceIn(0.02f, 1f), y), strokeWidth = size.height, cap = StrokeCap.Round,
                    )
                }
            }
        }
    }
}
