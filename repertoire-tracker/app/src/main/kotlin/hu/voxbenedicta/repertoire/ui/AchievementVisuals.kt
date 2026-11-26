package hu.voxbenedicta.repertoire.ui

import androidx.annotation.StringRes
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.Diamond
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.Hub
import androidx.compose.material.icons.rounded.LibraryMusic
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.MilitaryTech
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.Stars
import androidx.compose.material.icons.rounded.WorkspacePremium
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.milestone.Achievement
import hu.voxbenedicta.repertoire.domain.milestone.AchievementMetric
import hu.voxbenedicta.repertoire.domain.xp.LevelTier
import hu.voxbenedicta.repertoire.ui.theme.RtColors

val Achievement.icon: ImageVector
    get() = when (this) {
        Achievement.FIRST_BAR -> Icons.Rounded.MusicNote
        Achievement.BARS_100 -> Icons.Rounded.Bolt
        Achievement.BARS_250 -> Icons.Rounded.Flag
        Achievement.BARS_500 -> Icons.Rounded.MilitaryTech
        Achievement.BARS_1000 -> Icons.Rounded.Stars
        Achievement.BARS_2500 -> Icons.Rounded.Diamond
        Achievement.BARS_5000 -> Icons.Rounded.AutoAwesome
        Achievement.FIRST_PIECE -> Icons.Rounded.EmojiEvents
        Achievement.PIECES_5 -> Icons.Rounded.LibraryMusic
        Achievement.PIECES_10 -> Icons.Rounded.WorkspacePremium
        Achievement.PIECES_25 -> Icons.Rounded.Diamond
        Achievement.FIRST_STABLE_PIECE -> Icons.Rounded.Shield
        Achievement.FIRST_PERFORMANCE_PIECE -> Icons.Rounded.Star
        Achievement.BRIDGES_50 -> Icons.Rounded.Link
        Achievement.BRIDGES_250 -> Icons.Rounded.Hub
        Achievement.LEVEL_10, Achievement.LEVEL_25, Achievement.LEVEL_50 -> Icons.Rounded.AutoAwesome
    }

fun Achievement.color(c: RtColors): Color = when (metric) {
    AchievementMetric.LEARNED_BARS -> c.gold
    AchievementMetric.COMPLETED_PIECES -> c.teal
    AchievementMetric.STABLE_PIECES -> c.stateStable
    AchievementMetric.PERFORMANCE_PIECES -> c.statePerformance
    AchievementMetric.STABLE_TRANSITIONS -> c.bridgeStable
    AchievementMetric.LEVEL -> c.violet
}

@get:StringRes
val Achievement.titleRes: Int
    get() = when (this) {
        Achievement.FIRST_BAR -> R.string.ach_first_bar
        Achievement.BARS_100 -> R.string.ach_bars_100
        Achievement.BARS_250 -> R.string.ach_bars_250
        Achievement.BARS_500 -> R.string.ach_bars_500
        Achievement.BARS_1000 -> R.string.ach_bars_1000
        Achievement.BARS_2500 -> R.string.ach_bars_2500
        Achievement.BARS_5000 -> R.string.ach_bars_5000
        Achievement.FIRST_PIECE -> R.string.ach_first_piece
        Achievement.PIECES_5 -> R.string.ach_pieces_5
        Achievement.PIECES_10 -> R.string.ach_pieces_10
        Achievement.PIECES_25 -> R.string.ach_pieces_25
        Achievement.FIRST_STABLE_PIECE -> R.string.ach_first_stable_piece
        Achievement.FIRST_PERFORMANCE_PIECE -> R.string.ach_first_performance_piece
        Achievement.BRIDGES_50 -> R.string.ach_bridges_50
        Achievement.BRIDGES_250 -> R.string.ach_bridges_250
        Achievement.LEVEL_10 -> R.string.ach_level_10
        Achievement.LEVEL_25 -> R.string.ach_level_25
        Achievement.LEVEL_50 -> R.string.ach_level_50
    }

@Composable
fun Achievement.description(): String = when (metric) {
    AchievementMetric.LEARNED_BARS ->
        if (target == 1) stringResource(R.string.ach_desc_first_bar) else stringResource(R.string.ach_desc_bars, target)
    AchievementMetric.COMPLETED_PIECES ->
        if (target == 1) stringResource(R.string.ach_desc_first_piece) else stringResource(R.string.ach_desc_pieces, target)
    AchievementMetric.STABLE_PIECES -> stringResource(R.string.ach_desc_stable_piece)
    AchievementMetric.PERFORMANCE_PIECES -> stringResource(R.string.ach_desc_performance_piece)
    AchievementMetric.STABLE_TRANSITIONS -> stringResource(R.string.ach_desc_bridges, target)
    AchievementMetric.LEVEL -> stringResource(R.string.ach_desc_level, target)
}

@get:StringRes
val LevelTier.titleRes: Int
    get() = when (this) {
        LevelTier.FIRST_STEPS -> R.string.tier_first_steps
        LevelTier.PATHFINDER -> R.string.tier_pathfinder
        LevelTier.EXPLORER -> R.string.tier_explorer
        LevelTier.CARTOGRAPHER -> R.string.tier_cartographer
        LevelTier.VOYAGER -> R.string.tier_voyager
        LevelTier.CHRONICLER -> R.string.tier_chronicler
        LevelTier.ARCHIVIST -> R.string.tier_archivist
        LevelTier.LEGEND_KEEPER -> R.string.tier_legend_keeper
    }
