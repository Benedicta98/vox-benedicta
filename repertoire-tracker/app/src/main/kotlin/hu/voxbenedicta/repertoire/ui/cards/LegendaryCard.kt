package hu.voxbenedicta.repertoire.ui.cards

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.domain.engage.Rarity
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.ui.color
import hu.voxbenedicta.repertoire.ui.cosmos.RelicShape
import hu.voxbenedicta.repertoire.ui.theme.Rt

/*
 * CONTRACT (stable API used by other screens — keep these signatures):
 *   CardSpec, Piece.cardSpec(), CardSize, LegendaryCard(...), CardRarityTransition(...)
 * The implementation below is a placeholder; the legendary-card module replaces it.
 */

/** Everything a piece's art card needs; [seed] makes each card's illustration unique. */
data class CardSpec(
    val pieceId: Long,
    val title: String,
    val composer: String,
    val era: Era?,
    /** Difficulty 1–5 (null = unknown). */
    val stars: Int?,
    /** Learned share 0–1. */
    val progress: Float,
    val totalBars: Int,
    val seed: Int,
)

fun Piece.cardSpec(): CardSpec = CardSpec(
    pieceId = id,
    title = fullTitle,
    composer = composer,
    era = era ?: Era.suggestFor(composer),
    stars = difficulty,
    progress = stats.learnedFraction,
    totalBars = totalBars,
    seed = (composer.lowercase().hashCode() * 31 + title.lowercase().hashCode()),
)

/** Card sizes (width; height = width × 1.4). */
enum class CardSize(val width: Dp) { MINI(64.dp), SMALL(150.dp), LARGE(240.dp), HERO(300.dp) }

/**
 * A piece's collectible art card. [rarity] null = not yet earned (a sealed, dim card).
 * [interactive] enables tilt / holo response to touch.
 */
@Composable
fun LegendaryCard(
    spec: CardSpec,
    rarity: Rarity?,
    modifier: Modifier = Modifier,
    size: CardSize = CardSize.SMALL,
    interactive: Boolean = false,
    onClick: (() -> Unit)? = null,
) {
    val c = Rt.colors
    val edge = rarity?.color(c) ?: c.outline
    Box(
        modifier
            .size(size.width, size.width * 1.4f)
            .background(c.surface, RelicShape(12.dp))
            .border(2.dp, edge, RelicShape(12.dp))
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier),
    ) {
        Column(Modifier.padding(8.dp)) {
            Text(spec.title, color = c.textPrimary, maxLines = 2)
            Text(spec.composer, color = c.textSecondary, maxLines = 1)
        }
    }
}

/**
 * The card transforming from [from] to [to] rarity (reward ceremony). Calls [onFinished]
 * when the sequence ends (immediately when motion is off).
 */
@Composable
fun CardRarityTransition(
    spec: CardSpec,
    from: Rarity?,
    to: Rarity?,
    modifier: Modifier = Modifier,
    size: CardSize = CardSize.LARGE,
    play: Boolean = true,
    onFinished: () -> Unit = {},
) {
    LaunchedEffect(play) { if (play) onFinished() }
    LegendaryCard(spec, to, modifier, size)
}
