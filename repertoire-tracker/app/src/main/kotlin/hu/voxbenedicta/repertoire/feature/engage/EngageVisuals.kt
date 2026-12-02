package hu.voxbenedicta.repertoire.feature.engage

import androidx.annotation.StringRes
import androidx.compose.foundation.border
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Bedtime
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.Gesture
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.Hearing
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.Palette
import androidx.compose.material.icons.rounded.PlayCircle
import androidx.compose.material.icons.rounded.Psychology
import androidx.compose.material.icons.rounded.QueueMusic
import androidx.compose.material.icons.rounded.Replay
import androidx.compose.material.icons.rounded.School
import androidx.compose.material.icons.rounded.SentimentNeutral
import androidx.compose.material.icons.rounded.SentimentSatisfied
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.Spa
import androidx.compose.material.icons.rounded.TheaterComedy
import androidx.compose.material.icons.rounded.ThumbUp
import androidx.compose.material.icons.rounded.Waves
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.engage.DiscoveryKind
import hu.voxbenedicta.repertoire.domain.engage.Energy
import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.domain.engage.ExperienceKind
import hu.voxbenedicta.repertoire.domain.engage.MemoryKind
import hu.voxbenedicta.repertoire.domain.engage.RecFactor
import hu.voxbenedicta.repertoire.domain.engage.RecReason
import hu.voxbenedicta.repertoire.domain.engage.RecType
import hu.voxbenedicta.repertoire.domain.engage.Recommendation
import hu.voxbenedicta.repertoire.domain.engage.ReflectionTag
import hu.voxbenedicta.repertoire.domain.engage.Unlockable
import hu.voxbenedicta.repertoire.ui.theme.RtColors

/** "Bars 12–15" / "Bar 7" (1-based). */
@Composable
fun rangeText(range: IntRange?): String = when {
    range == null -> ""
    range.first == range.last -> stringResource(R.string.bar_single, range.first + 1)
    else -> stringResource(R.string.bars_range, range.first + 1, range.last + 1)
}

@Composable
fun minutesText(minutes: Int): String = stringResource(R.string.about_minutes, minutes)

// ---- Suggestions -----------------------------------------------------------------------

val RecType.icon: ImageVector
    get() = when (this) {
        RecType.CONTINUE -> Icons.Rounded.PlayCircle
        RecType.DISCOVER -> Icons.Rounded.Explore
        RecType.QUICK_WIN -> Icons.Rounded.Bolt
        RecType.NEAR_MILESTONE -> Icons.Rounded.Flag
        RecType.FAVORITE -> Icons.Rounded.Favorite
        RecType.STABILIZE -> Icons.Rounded.Shield
        RecType.REDISCOVER -> Icons.Rounded.Replay
    }

fun RecType.color(c: RtColors): Color = when (this) {
    RecType.CONTINUE -> c.violet
    RecType.DISCOVER -> c.teal
    RecType.QUICK_WIN -> c.gold
    RecType.NEAR_MILESTONE -> c.gold
    RecType.FAVORITE -> c.statePerformance
    RecType.STABILIZE -> c.stateStable
    RecType.REDISCOVER -> c.stateLearning
}

@get:StringRes
val RecType.labelRes: Int
    get() = when (this) {
        RecType.CONTINUE -> R.string.rec_continue
        RecType.DISCOVER -> R.string.rec_discover
        RecType.QUICK_WIN -> R.string.rec_quick_win
        RecType.NEAR_MILESTONE -> R.string.rec_near_milestone
        RecType.FAVORITE -> R.string.rec_favorite
        RecType.STABILIZE -> R.string.rec_stabilize
        RecType.REDISCOVER -> R.string.rec_rediscover
    }

/** The card's main line — concrete and true, never generic hype. */
@Composable
fun recMessage(r: Recommendation): String = when (r.type) {
    RecType.CONTINUE -> stringResource(R.string.recmsg_continue, rangeText(r.range))
    RecType.DISCOVER -> stringResource(R.string.recmsg_discover, rangeText(r.range))
    RecType.QUICK_WIN -> stringResource(R.string.recmsg_quick_win, rangeText(r.range))
    RecType.NEAR_MILESTONE -> pluralStringResource(R.plurals.recmsg_near_milestone, r.barsToMilestone, r.barsToMilestone, r.milestone)
    RecType.FAVORITE -> stringResource(R.string.recmsg_favorite, rangeText(r.range))
    RecType.STABILIZE -> stringResource(R.string.recmsg_stabilize, rangeText(r.range))
    RecType.REDISCOVER -> if ((r.daysAway ?: 0) > 0) {
        pluralStringResource(R.plurals.recmsg_rediscover, r.daysAway ?: 0, r.daysAway ?: 0, rangeText(r.range))
    } else {
        stringResource(R.string.recmsg_free_play, rangeText(r.range))
    }
}

@get:StringRes
val RecReason.labelRes: Int
    get() = when (this) {
        RecReason.RECENTLY_ACTIVE -> R.string.reason_recently_active
        RecReason.NEW_TERRITORY -> R.string.reason_new_territory
        RecReason.SHORT_AND_DOABLE -> R.string.reason_short
        RecReason.FEW_BARS_TO_MILESTONE -> R.string.reason_milestone
        RecReason.LEARNED_SECTION_READY -> R.string.reason_section_ready
        RecReason.NOT_PLAYED_FOR_A_WHILE -> R.string.reason_rested
        RecReason.FAVORITE_PIECE -> R.string.reason_favorite_piece
        RecReason.FAVORITE_COMPOSER -> R.string.reason_favorite_composer
        RecReason.OFTEN_CHOSEN -> R.string.reason_often_chosen
        RecReason.ENJOYED_BEFORE -> R.string.reason_enjoyed
        RecReason.MATCHES_GOAL -> R.string.reason_goal
        RecReason.MATCHES_ENERGY -> R.string.reason_energy
        RecReason.FITS_TIME -> R.string.reason_time
        RecReason.FRESH_VARIETY -> R.string.reason_variety
        RecReason.YOU_LIKE_THIS_KIND -> R.string.reason_you_like
    }

@get:StringRes
val RecFactor.labelRes: Int
    get() = when (this) {
        RecFactor.INTEREST -> R.string.factor_interest
        RecFactor.ENJOYMENT -> R.string.factor_enjoyment
        RecFactor.GOALS -> R.string.factor_goals
        RecFactor.SUCCESS -> R.string.factor_success
        RecFactor.VARIETY -> R.string.factor_variety
        RecFactor.LEARNING -> R.string.factor_learning
        RecFactor.ENERGY -> R.string.factor_energy
    }

@get:StringRes
val Energy.labelRes: Int
    get() = when (this) {
        Energy.LOW -> R.string.energy_low
        Energy.NORMAL -> R.string.energy_normal
        Energy.HIGH -> R.string.energy_high
    }

// ---- Discovery -------------------------------------------------------------------------

val DiscoveryKind.icon: ImageVector
    get() = when (this) {
        DiscoveryKind.MOTION_CELL -> Icons.Rounded.Gesture
        DiscoveryKind.NEW_BAR -> Icons.Rounded.MusicNote
        DiscoveryKind.CONNECT_TWO -> Icons.Rounded.Link
        DiscoveryKind.MOTIF -> Icons.Rounded.QueueMusic
        DiscoveryKind.FREE_PLAY -> Icons.Rounded.Palette
        DiscoveryKind.STABILIZE_BRIDGE -> Icons.Rounded.Shield
        DiscoveryKind.OTHER_PIECE -> Icons.Rounded.Explore
    }

fun DiscoveryKind.color(c: RtColors): Color = when (this) {
    DiscoveryKind.MOTION_CELL -> c.stateLearning
    DiscoveryKind.NEW_BAR -> c.gold
    DiscoveryKind.CONNECT_TWO -> c.bridgeStable
    DiscoveryKind.MOTIF -> c.violet
    DiscoveryKind.FREE_PLAY -> c.statePerformance
    DiscoveryKind.STABILIZE_BRIDGE -> c.stateStable
    DiscoveryKind.OTHER_PIECE -> c.teal
}

@get:StringRes
val DiscoveryKind.titleRes: Int
    get() = when (this) {
        DiscoveryKind.MOTION_CELL -> R.string.disc_cell
        DiscoveryKind.NEW_BAR -> R.string.disc_new_bar
        DiscoveryKind.CONNECT_TWO -> R.string.disc_connect
        DiscoveryKind.MOTIF -> R.string.disc_motif
        DiscoveryKind.FREE_PLAY -> R.string.disc_free_play
        DiscoveryKind.STABILIZE_BRIDGE -> R.string.disc_bridge
        DiscoveryKind.OTHER_PIECE -> R.string.disc_other_piece
    }

@get:StringRes
val DiscoveryKind.textRes: Int
    get() = when (this) {
        DiscoveryKind.MOTION_CELL -> R.string.disc_cell_text
        DiscoveryKind.NEW_BAR -> R.string.disc_new_bar_text
        DiscoveryKind.CONNECT_TWO -> R.string.disc_connect_text
        DiscoveryKind.MOTIF -> R.string.disc_motif_text
        DiscoveryKind.FREE_PLAY -> R.string.disc_free_play_text
        DiscoveryKind.STABILIZE_BRIDGE -> R.string.disc_bridge_text
        DiscoveryKind.OTHER_PIECE -> R.string.disc_other_piece_text
    }

// ---- Journal, reflections, experiences ---------------------------------------------------

val ReflectionTag.icon: ImageVector
    get() = when (this) {
        ReflectionTag.ENJOYABLE -> Icons.Rounded.SentimentSatisfied
        ReflectionTag.IMMERSED -> Icons.Rounded.Waves
        ReflectionTag.CURIOUS -> Icons.Rounded.Psychology
        ReflectionTag.SATISFIED -> Icons.Rounded.ThumbUp
        ReflectionTag.TIRING -> Icons.Rounded.Bedtime
        ReflectionTag.NEUTRAL -> Icons.Rounded.SentimentNeutral
    }

@get:StringRes
val ReflectionTag.labelRes: Int
    get() = when (this) {
        ReflectionTag.ENJOYABLE -> R.string.tag_enjoyable
        ReflectionTag.IMMERSED -> R.string.tag_immersed
        ReflectionTag.CURIOUS -> R.string.tag_curious
        ReflectionTag.SATISFIED -> R.string.tag_satisfied
        ReflectionTag.TIRING -> R.string.tag_tiring
        ReflectionTag.NEUTRAL -> R.string.tag_neutral
    }

/** Neutral colours on purpose: no feeling is "better" than another. */
fun ReflectionTag.color(c: RtColors): Color = when (this) {
    ReflectionTag.ENJOYABLE -> c.gold
    ReflectionTag.IMMERSED -> c.stateLearning
    ReflectionTag.CURIOUS -> c.teal
    ReflectionTag.SATISFIED -> c.stateStable
    ReflectionTag.TIRING -> c.violet
    ReflectionTag.NEUTRAL -> c.textSecondary
}

val ExperienceKind.icon: ImageVector
    get() = when (this) {
        ExperienceKind.LESSON -> Icons.Rounded.School
        ExperienceKind.ENSEMBLE -> Icons.Rounded.Groups
        ExperienceKind.PERFORMANCE -> Icons.Rounded.TheaterComedy
        ExperienceKind.AUDIENCE -> Icons.Rounded.Hearing
        ExperienceKind.OTHER -> Icons.Rounded.Spa
    }

fun ExperienceKind.color(c: RtColors): Color = when (this) {
    ExperienceKind.LESSON -> c.stateLearning
    ExperienceKind.ENSEMBLE -> c.teal
    ExperienceKind.PERFORMANCE -> c.statePerformance
    ExperienceKind.AUDIENCE -> c.gold
    ExperienceKind.OTHER -> c.stateStable
}

@get:StringRes
val ExperienceKind.labelRes: Int
    get() = when (this) {
        ExperienceKind.LESSON -> R.string.exp_lesson
        ExperienceKind.ENSEMBLE -> R.string.exp_ensemble
        ExperienceKind.PERFORMANCE -> R.string.exp_performance
        ExperienceKind.AUDIENCE -> R.string.exp_audience
        ExperienceKind.OTHER -> R.string.exp_other
    }

@get:StringRes
val Era.labelRes: Int
    get() = when (this) {
        Era.MEDIEVAL -> R.string.era_medieval
        Era.RENAISSANCE -> R.string.era_renaissance
        Era.BAROQUE -> R.string.era_baroque
        Era.CLASSICAL -> R.string.era_classical
        Era.ROMANTIC -> R.string.era_romantic
        Era.MODERN -> R.string.era_modern
        Era.CONTEMPORARY -> R.string.era_contemporary
        Era.OTHER -> R.string.era_other
    }

// ---- Memories ---------------------------------------------------------------------------

val MemoryKind.icon: ImageVector
    get() = when (this) {
        MemoryKind.PIECE_JOURNEY -> Icons.Rounded.Explore
        MemoryKind.ON_THIS_DAY -> Icons.Rounded.AutoAwesome
        MemoryKind.FIRST_COMPLETED -> Icons.Rounded.Flag
        MemoryKind.HARD_SECTION -> Icons.Rounded.Shield
        MemoryKind.MONTH_GROWTH -> Icons.Rounded.QueueMusic
        MemoryKind.BEFORE_AFTER -> Icons.Rounded.Replay
    }

// ---- Frames & themes ------------------------------------------------------------------------

@get:StringRes
val Unlockable.labelRes: Int
    get() = when (this) {
        Unlockable.FRAME_CLASSIC -> R.string.frame_classic
        Unlockable.FRAME_BRONZE -> R.string.frame_bronze
        Unlockable.FRAME_SILVER -> R.string.frame_silver
        Unlockable.FRAME_GOLD -> R.string.frame_gold
        Unlockable.FRAME_CELESTIAL -> R.string.frame_celestial
        Unlockable.THEME_CELESTIAL_ARCHIVE -> R.string.theme_celestial_archive
        Unlockable.THEME_MIDNIGHT_OBSERVATORY -> R.string.theme_midnight_observatory
        Unlockable.THEME_ENCHANTED_FOREST -> R.string.theme_enchanted_forest
        Unlockable.THEME_COSMIC_SYMPHONY -> R.string.theme_cosmic_symphony
        Unlockable.THEME_ARCANE_MANUSCRIPT -> R.string.theme_arcane_manuscript
        Unlockable.THEME_GOLDEN_CATHEDRAL -> R.string.theme_golden_cathedral
        Unlockable.THEME_SACRED_RESONANCE -> R.string.theme_sacred_resonance
    }

fun Unlockable.previewColors(c: RtColors): List<Color> = when (this) {
    Unlockable.FRAME_CLASSIC -> listOf(c.outlineStrong, c.outline)
    Unlockable.FRAME_BRONZE -> listOf(Color(0xFFE0A46B), Color(0xFF8A5A33))
    Unlockable.FRAME_SILVER -> listOf(Color(0xFFF1F5F9), Color(0xFF94A3B8))
    Unlockable.FRAME_GOLD -> listOf(Color(0xFFFDE68A), Color(0xFFC08A1E))
    Unlockable.FRAME_CELESTIAL -> listOf(Color(0xFF7DD3FC), Color(0xFFA78BFA), Color(0xFFF0ABFC))
    else -> hu.voxbenedicta.repertoire.ui.cosmos.Worlds.of(this).let { w -> listOf(w.sky.first(), w.nebula[1], w.metal[1]) }
}

/** One line of atmosphere for each world (frames have none). */
@get:StringRes
val Unlockable.descriptionRes: Int
    get() = when (this) {
        Unlockable.THEME_CELESTIAL_ARCHIVE -> R.string.world_desc_celestial_archive
        Unlockable.THEME_MIDNIGHT_OBSERVATORY -> R.string.world_desc_midnight_observatory
        Unlockable.THEME_ENCHANTED_FOREST -> R.string.world_desc_enchanted_forest
        Unlockable.THEME_COSMIC_SYMPHONY -> R.string.world_desc_cosmic_symphony
        Unlockable.THEME_ARCANE_MANUSCRIPT -> R.string.world_desc_arcane_manuscript
        Unlockable.THEME_GOLDEN_CATHEDRAL -> R.string.world_desc_golden_cathedral
        Unlockable.THEME_SACRED_RESONANCE -> R.string.world_desc_sacred_resonance
        else -> R.string.style_text
    }

/** Border of a collectible card in the chosen frame. */
fun Modifier.frameBorder(frame: Unlockable, c: RtColors, shape: Shape, width: Dp = 1.5.dp): Modifier =
    border(width, Brush.linearGradient(frame.previewColors(c)), shape)
