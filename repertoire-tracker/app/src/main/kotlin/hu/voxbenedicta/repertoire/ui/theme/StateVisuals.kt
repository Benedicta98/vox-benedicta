package hu.voxbenedicta.repertoire.ui.theme

import androidx.annotation.StringRes
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.HorizontalRule
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.LinkOff
import androidx.compose.material.icons.rounded.RadioButtonUnchecked
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.Timelapse
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.domain.model.TransitionState

fun RtColors.stateColor(state: BarState): Color = when (state) {
    BarState.NOT_STARTED -> stateNotStarted
    BarState.LEARNING -> stateLearning
    BarState.LEARNED -> stateLearned
    BarState.STABLE -> stateStable
    BarState.PERFORMANCE_READY -> statePerformance
}

fun RtColors.stateColor(level: Int): Color = stateColor(BarState.fromLevel(level))

/** Text color that stays readable on a tile of the given state. */
fun RtColors.onState(state: BarState): Color = when (state) {
    BarState.NOT_STARTED -> textSecondary
    BarState.LEARNED -> tileTextDark
    else -> tileText
}

fun RtColors.transitionColor(state: TransitionState): Color = when (state) {
    TransitionState.NONE -> bridgeNone
    TransitionState.PRACTICING -> bridgePracticing
    TransitionState.STABLE -> bridgeStable
}

val BarState.icon: ImageVector
    get() = when (this) {
        BarState.NOT_STARTED -> Icons.Rounded.RadioButtonUnchecked
        BarState.LEARNING -> Icons.Rounded.Timelapse
        BarState.LEARNED -> Icons.Rounded.Check
        BarState.STABLE -> Icons.Rounded.Shield
        BarState.PERFORMANCE_READY -> Icons.Rounded.Star
    }

val TransitionState.icon: ImageVector
    get() = when (this) {
        TransitionState.NONE -> Icons.Rounded.LinkOff
        TransitionState.PRACTICING -> Icons.Rounded.HorizontalRule
        TransitionState.STABLE -> Icons.Rounded.Link
    }

@get:StringRes
val BarState.labelRes: Int
    get() = when (this) {
        BarState.NOT_STARTED -> R.string.state_not_started
        BarState.LEARNING -> R.string.state_learning
        BarState.LEARNED -> R.string.state_learned
        BarState.STABLE -> R.string.state_stable
        BarState.PERFORMANCE_READY -> R.string.state_performance
    }

@get:StringRes
val TransitionState.labelRes: Int
    get() = when (this) {
        TransitionState.NONE -> R.string.transition_none
        TransitionState.PRACTICING -> R.string.transition_practicing
        TransitionState.STABLE -> R.string.transition_stable
    }

@get:StringRes
val PieceCategory.labelRes: Int
    get() = when (this) {
        PieceCategory.ACTIVE -> R.string.category_active
        PieceCategory.STABILIZING -> R.string.category_stabilizing
        PieceCategory.CONCERT_READY -> R.string.category_concert_ready
        PieceCategory.MAINTAINED -> R.string.category_maintained
        PieceCategory.LATER -> R.string.category_later
    }

@Composable
@ReadOnlyComposable
fun PieceCategory.color(): Color {
    val c = Rt.colors
    return when (this) {
        PieceCategory.ACTIVE -> c.stateLearning
        PieceCategory.STABILIZING -> c.stateStable
        PieceCategory.CONCERT_READY -> c.statePerformance
        PieceCategory.MAINTAINED -> c.teal
        PieceCategory.LATER -> c.textTertiary
    }
}

val PieceCategory.icon: ImageVector
    get() = when (this) {
        PieceCategory.ACTIVE -> Icons.Rounded.Timelapse
        PieceCategory.STABILIZING -> Icons.Rounded.Shield
        PieceCategory.CONCERT_READY -> Icons.Rounded.Star
        PieceCategory.MAINTAINED -> Icons.Rounded.AutoAwesome
        PieceCategory.LATER -> Icons.Rounded.RadioButtonUnchecked
    }

/** Deterministic, harmonious accent colors per piece (for cards and trophies). */
fun pieceHue(seed: String): Float {
    var h = 0
    for (ch in seed) h = 31 * h + ch.code
    val palette = floatArrayOf(42f, 174f, 262f, 218f, 330f, 150f, 22f, 196f)
    return palette[Math.floorMod(h, palette.size)]
}

fun hsv(hue: Float, saturation: Float, value: Float, alpha: Float = 1f): Color =
    Color.hsv(((hue % 360f) + 360f) % 360f, saturation.coerceIn(0f, 1f), value.coerceIn(0f, 1f), alpha)
