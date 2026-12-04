package hu.voxbenedicta.lifequest.feature.engage

import androidx.annotation.StringRes
import androidx.compose.foundation.border
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.Celebration
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.Handshake
import androidx.compose.material.icons.rounded.Lightbulb
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.NotificationsNone
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Psychology
import androidx.compose.material.icons.rounded.Replay
import androidx.compose.material.icons.rounded.School
import androidx.compose.material.icons.rounded.SentimentNeutral
import androidx.compose.material.icons.rounded.Spa
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.Timer
import androidx.compose.material.icons.rounded.TrackChanges
import androidx.compose.material.icons.rounded.Waves
import androidx.compose.material.icons.rounded.WbSunny
import androidx.compose.material.icons.rounded.Whatshot
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.engage.DiscoveryKind
import hu.voxbenedicta.lifequest.domain.engage.ExperienceKind
import hu.voxbenedicta.lifequest.domain.engage.LifeMemoryKind
import hu.voxbenedicta.lifequest.domain.engage.LifeRecommendation
import hu.voxbenedicta.lifequest.domain.engage.RecFactor
import hu.voxbenedicta.lifequest.domain.engage.RecReason
import hu.voxbenedicta.lifequest.domain.engage.RecType
import hu.voxbenedicta.lifequest.domain.engage.ReflectionTag
import hu.voxbenedicta.lifequest.domain.engage.SessionOrigin
import hu.voxbenedicta.lifequest.domain.engage.Unlockable
import hu.voxbenedicta.lifequest.domain.settings.FlowTimerMode
import hu.voxbenedicta.lifequest.ui.theme.RtColors
import hu.voxbenedicta.lifequest.ui.theme.worldThemeTint

@get:StringRes
val RecType.labelRes: Int
    get() = when (this) {
        RecType.CONTINUE -> R.string.rec_continue
        RecType.DISCOVER -> R.string.rec_discover
        RecType.QUICK_WIN -> R.string.rec_quick_win
        RecType.NEAR_MILESTONE -> R.string.rec_near_milestone
        RecType.FAVORITE -> R.string.rec_favorite
        RecType.PROJECT_STEP -> R.string.rec_project_step
        RecType.REDISCOVER -> R.string.rec_rediscover
    }

val RecType.icon: ImageVector
    get() = when (this) {
        RecType.CONTINUE -> Icons.Rounded.PlayArrow
        RecType.DISCOVER -> Icons.Rounded.Explore
        RecType.QUICK_WIN -> Icons.Rounded.Bolt
        RecType.NEAR_MILESTONE -> Icons.Rounded.Flag
        RecType.FAVORITE -> Icons.Rounded.Favorite
        RecType.PROJECT_STEP -> Icons.Rounded.TrackChanges
        RecType.REDISCOVER -> Icons.Rounded.Replay
    }

fun RecType.color(c: RtColors): Color = when (this) {
    RecType.CONTINUE -> c.teal
    RecType.DISCOVER -> c.violet
    RecType.QUICK_WIN -> c.stateStable
    RecType.NEAR_MILESTONE -> c.gold
    RecType.FAVORITE -> c.statePerformance
    RecType.PROJECT_STEP -> c.stateLearning
    RecType.REDISCOVER -> c.stateLearned
}

@get:StringRes
val RecReason.labelRes: Int
    get() = when (this) {
        RecReason.RHYTHM -> R.string.why_rhythm
        RecReason.RECENTLY_ACTIVE -> R.string.why_recent
        RecReason.NEW_TERRITORY -> R.string.why_new
        RecReason.QUIET_AREA -> R.string.why_quiet_area
        RecReason.SHORT_AND_DOABLE -> R.string.why_short
        RecReason.MILESTONE_CLOSE -> R.string.why_milestone
        RecReason.LEVEL_CLOSE -> R.string.why_level
        RecReason.MAIN_QUEST -> R.string.why_main_quest
        RecReason.FAVORITE -> R.string.why_favorite
        RecReason.OFTEN_CHOSEN -> R.string.why_often
        RecReason.ENJOYED_BEFORE -> R.string.why_enjoyed
        RecReason.MATCHES_STATE -> R.string.why_state
        RecReason.FITS_TIME -> R.string.why_time
        RecReason.TIME_OF_DAY -> R.string.why_time_of_day
        RecReason.FRESH_VARIETY -> R.string.why_variety
        RecReason.YOU_LIKE_THIS_KIND -> R.string.why_like_kind
        RecReason.RESTED_A_WHILE -> R.string.why_rested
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

/** The card's main line: concrete, positive, never about what was not done. */
@Composable
fun recMessage(r: LifeRecommendation): String = when (r.type) {
    RecType.CONTINUE -> stringResource(R.string.recmsg_continue)
    RecType.DISCOVER -> stringResource(if (r.daysAway == null) R.string.recmsg_discover_new else R.string.recmsg_discover_quiet)
    RecType.QUICK_WIN -> stringResource(R.string.recmsg_quick_win)
    RecType.NEAR_MILESTONE -> stringResource(R.string.recmsg_near_milestone, r.toMilestone, r.milestone)
    RecType.FAVORITE -> stringResource(R.string.recmsg_favorite)
    RecType.PROJECT_STEP -> stringResource(R.string.recmsg_project_step)
    RecType.REDISCOVER -> stringResource(R.string.recmsg_rediscover, r.daysAway ?: 0)
}

@Composable
fun minutesText(minutes: Int?): String = minutes?.let { stringResource(R.string.about_minutes, it) } ?: stringResource(R.string.any_length)

@get:StringRes
val DiscoveryKind.labelRes: Int
    get() = when (this) {
        DiscoveryKind.MINI_VERSION -> R.string.disc_mini
        DiscoveryKind.NEW_QUEST -> R.string.disc_new
        DiscoveryKind.QUIET_AREA -> R.string.disc_quiet_area
        DiscoveryKind.PROJECT_STEP -> R.string.disc_project
        DiscoveryKind.FIVE_MINUTES -> R.string.disc_five
        DiscoveryKind.NEXT_IN_CHAIN -> R.string.disc_chain
        DiscoveryKind.REVISIT -> R.string.disc_revisit
    }

@get:StringRes
val DiscoveryKind.textRes: Int
    get() = when (this) {
        DiscoveryKind.MINI_VERSION -> R.string.disct_mini
        DiscoveryKind.NEW_QUEST -> R.string.disct_new
        DiscoveryKind.QUIET_AREA -> R.string.disct_quiet_area
        DiscoveryKind.PROJECT_STEP -> R.string.disct_project
        DiscoveryKind.FIVE_MINUTES -> R.string.disct_five
        DiscoveryKind.NEXT_IN_CHAIN -> R.string.disct_chain
        DiscoveryKind.REVISIT -> R.string.disct_revisit
    }

val DiscoveryKind.icon: ImageVector
    get() = when (this) {
        DiscoveryKind.MINI_VERSION -> Icons.Rounded.Bolt
        DiscoveryKind.NEW_QUEST -> Icons.Rounded.AutoAwesome
        DiscoveryKind.QUIET_AREA -> Icons.Rounded.Explore
        DiscoveryKind.PROJECT_STEP -> Icons.Rounded.TrackChanges
        DiscoveryKind.FIVE_MINUTES -> Icons.Rounded.Timer
        DiscoveryKind.NEXT_IN_CHAIN -> Icons.Rounded.Link
        DiscoveryKind.REVISIT -> Icons.Rounded.Replay
    }

fun DiscoveryKind.color(c: RtColors): Color = when (this) {
    DiscoveryKind.MINI_VERSION -> c.stateStable
    DiscoveryKind.NEW_QUEST -> c.violet
    DiscoveryKind.QUIET_AREA -> c.teal
    DiscoveryKind.PROJECT_STEP -> c.stateLearning
    DiscoveryKind.FIVE_MINUTES -> c.gold
    DiscoveryKind.NEXT_IN_CHAIN -> c.statePerformance
    DiscoveryKind.REVISIT -> c.stateLearned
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

val ReflectionTag.icon: ImageVector
    get() = when (this) {
        ReflectionTag.ENJOYABLE -> Icons.Rounded.WbSunny
        ReflectionTag.IMMERSED -> Icons.Rounded.Waves
        ReflectionTag.CURIOUS -> Icons.Rounded.Lightbulb
        ReflectionTag.SATISFIED -> Icons.Rounded.Star
        ReflectionTag.TIRING -> Icons.Rounded.Spa
        ReflectionTag.NEUTRAL -> Icons.Rounded.SentimentNeutral
    }

/** Tags are never rated: "tiring" is as valid as "enjoyable". */
fun ReflectionTag.color(c: RtColors): Color = when (this) {
    ReflectionTag.ENJOYABLE -> c.gold
    ReflectionTag.IMMERSED -> c.teal
    ReflectionTag.CURIOUS -> c.violet
    ReflectionTag.SATISFIED -> c.stateStable
    ReflectionTag.TIRING -> c.stateLearning
    ReflectionTag.NEUTRAL -> c.textSecondary
}

@get:StringRes
val ExperienceKind.labelRes: Int
    get() = when (this) {
        ExperienceKind.TOGETHER -> R.string.exp_together
        ExperienceKind.MENTOR -> R.string.exp_mentor
        ExperienceKind.COMMUNITY -> R.string.exp_community
        ExperienceKind.CELEBRATION -> R.string.exp_celebration
        ExperienceKind.OTHER -> R.string.exp_other
    }

val ExperienceKind.icon: ImageVector
    get() = when (this) {
        ExperienceKind.TOGETHER -> Icons.Rounded.Handshake
        ExperienceKind.MENTOR -> Icons.Rounded.School
        ExperienceKind.COMMUNITY -> Icons.Rounded.Groups
        ExperienceKind.CELEBRATION -> Icons.Rounded.Celebration
        ExperienceKind.OTHER -> Icons.Rounded.Star
    }

fun ExperienceKind.color(c: RtColors): Color = when (this) {
    ExperienceKind.TOGETHER -> c.teal
    ExperienceKind.MENTOR -> c.violet
    ExperienceKind.COMMUNITY -> c.stateStable
    ExperienceKind.CELEBRATION -> c.gold
    ExperienceKind.OTHER -> c.textSecondary
}

@get:StringRes
val SessionOrigin.labelRes: Int
    get() = when (this) {
        SessionOrigin.SELF -> R.string.origin_self
        SessionOrigin.RECOMMENDATION -> R.string.origin_recommendation
        SessionOrigin.DISCOVERY -> R.string.origin_discovery
        SessionOrigin.SURPRISE -> R.string.origin_surprise
        SessionOrigin.NOTIFICATION -> R.string.origin_notification
    }

val SessionOrigin.icon: ImageVector
    get() = when (this) {
        SessionOrigin.SELF -> Icons.Rounded.Psychology
        SessionOrigin.RECOMMENDATION -> Icons.Rounded.Lightbulb
        SessionOrigin.DISCOVERY -> Icons.Rounded.Explore
        SessionOrigin.SURPRISE -> Icons.Rounded.AutoAwesome
        SessionOrigin.NOTIFICATION -> Icons.Rounded.NotificationsNone
    }

@get:StringRes
val FlowTimerMode.labelRes: Int
    get() = when (this) {
        FlowTimerMode.ELAPSED -> R.string.flow_clock_elapsed
        FlowTimerMode.REMAINING -> R.string.flow_clock_remaining
        FlowTimerMode.HIDDEN -> R.string.flow_clock_hidden
    }

@get:StringRes
val Unlockable.labelRes: Int
    get() = when (this) {
        Unlockable.FRAME_CLASSIC -> R.string.frame_classic
        Unlockable.FRAME_BRONZE -> R.string.frame_bronze
        Unlockable.FRAME_SILVER -> R.string.frame_silver
        Unlockable.FRAME_GOLD -> R.string.frame_gold
        Unlockable.FRAME_CELESTIAL -> R.string.frame_celestial
        Unlockable.THEME_MIDNIGHT -> R.string.theme_midnight
        Unlockable.THEME_AURORA -> R.string.theme_aurora
        Unlockable.THEME_AMETHYST -> R.string.theme_amethyst
        Unlockable.THEME_EMBER -> R.string.theme_ember
        Unlockable.THEME_FOREST -> R.string.theme_forest
        Unlockable.THEME_ATLANTIS -> R.string.theme_atlantis
        Unlockable.THEME_METROPOLIS -> R.string.theme_metropolis
        Unlockable.THEME_SKY_PALACE -> R.string.theme_sky_palace
        Unlockable.THEME_ANCIENT -> R.string.theme_ancient
        Unlockable.THEME_INFINITE -> R.string.theme_infinite
    }

/** A world's one-line description, for its entrance; frames have none. */
@get:StringRes
val Unlockable.descriptionRes: Int
    get() = when (this) {
        Unlockable.THEME_MIDNIGHT -> R.string.world_desc_midnight
        Unlockable.THEME_AURORA -> R.string.world_desc_aurora
        Unlockable.THEME_AMETHYST -> R.string.world_desc_amethyst
        Unlockable.THEME_EMBER -> R.string.world_desc_ember
        Unlockable.THEME_FOREST -> R.string.world_desc_forest
        Unlockable.THEME_ATLANTIS -> R.string.world_desc_atlantis
        Unlockable.THEME_METROPOLIS -> R.string.world_desc_metropolis
        Unlockable.THEME_SKY_PALACE -> R.string.world_desc_sky_palace
        Unlockable.THEME_ANCIENT -> R.string.world_desc_ancient
        Unlockable.THEME_INFINITE -> R.string.world_desc_infinite
        else -> labelRes
    }

fun Unlockable.previewColors(c: RtColors): List<Color> = when (this) {
    Unlockable.FRAME_CLASSIC -> listOf(c.outlineStrong, c.outline)
    Unlockable.FRAME_BRONZE -> listOf(Color(0xFFE0A46B), Color(0xFF8A5A33))
    Unlockable.FRAME_SILVER -> listOf(Color(0xFFF1F5F9), Color(0xFF94A3B8))
    Unlockable.FRAME_GOLD -> listOf(Color(0xFFFDE68A), Color(0xFFC08A1E))
    Unlockable.FRAME_CELESTIAL -> listOf(Color(0xFF7DD3FC), Color(0xFFA78BFA), Color(0xFFF0ABFC))
    // 3.0: a world previews as its own sky, nebula and metal.
    else -> hu.voxbenedicta.lifequest.ui.cosmos.Worlds.of(this).let { w -> listOf(w.sky.first(), w.nebula[2], w.metal[1]) }
}

/** Border in the chosen collectible frame. */
fun Modifier.frameBorder(frame: Unlockable, c: RtColors, shape: Shape, width: Dp = 1.5.dp): Modifier =
    border(width, Brush.linearGradient(frame.previewColors(c)), shape)

@get:StringRes
val LifeMemoryKind.labelRes: Int
    get() = when (this) {
        LifeMemoryKind.HABIT_JOURNEY -> R.string.mem_habit_journey
        LifeMemoryKind.ON_THIS_DAY -> R.string.mem_on_this_day
        LifeMemoryKind.FIRST_PROJECT -> R.string.mem_first_project
        LifeMemoryKind.MONTH_GROWTH -> R.string.mem_month_growth
        LifeMemoryKind.BRANCH_BEFORE_AFTER -> R.string.mem_branch
        LifeMemoryKind.RETURNED_HABIT -> R.string.mem_returned
    }

val LifeMemoryKind.icon: ImageVector
    get() = when (this) {
        LifeMemoryKind.HABIT_JOURNEY -> Icons.Rounded.Whatshot
        LifeMemoryKind.ON_THIS_DAY -> Icons.Rounded.Celebration
        LifeMemoryKind.FIRST_PROJECT -> Icons.Rounded.Flag
        LifeMemoryKind.MONTH_GROWTH -> Icons.Rounded.AutoAwesome
        LifeMemoryKind.BRANCH_BEFORE_AFTER -> Icons.Rounded.Explore
        LifeMemoryKind.RETURNED_HABIT -> Icons.Rounded.Replay
    }
