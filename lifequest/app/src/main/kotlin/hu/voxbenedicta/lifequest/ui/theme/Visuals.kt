package hu.voxbenedicta.lifequest.ui.theme

import androidx.annotation.StringRes
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.DirectionsBike
import androidx.compose.material.icons.automirrored.rounded.DirectionsRun
import androidx.compose.material.icons.automirrored.rounded.DirectionsWalk
import androidx.compose.material.icons.automirrored.rounded.MenuBook
import androidx.compose.material.icons.automirrored.rounded.ReceiptLong
import androidx.compose.material.icons.rounded.AutoStories
import androidx.compose.material.icons.rounded.Bedtime
import androidx.compose.material.icons.rounded.Brush
import androidx.compose.material.icons.rounded.Build
import androidx.compose.material.icons.rounded.Celebration
import androidx.compose.material.icons.rounded.CleaningServices
import androidx.compose.material.icons.rounded.Code
import androidx.compose.material.icons.rounded.Coffee
import androidx.compose.material.icons.rounded.Devices
import androidx.compose.material.icons.rounded.EditNote
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.FamilyRestroom
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FitnessCenter
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.Headphones
import androidx.compose.material.icons.rounded.Hiking
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.Inventory2
import androidx.compose.material.icons.rounded.LibraryMusic
import androidx.compose.material.icons.rounded.Lightbulb
import androidx.compose.material.icons.rounded.LocalFlorist
import androidx.compose.material.icons.rounded.Map
import androidx.compose.material.icons.rounded.AccountBalanceWallet
import androidx.compose.material.icons.rounded.WbSunny
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.Movie
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.Palette
import androidx.compose.material.icons.rounded.Park
import androidx.compose.material.icons.rounded.People
import androidx.compose.material.icons.rounded.PhotoCamera
import androidx.compose.material.icons.rounded.Piano
import androidx.compose.material.icons.rounded.Pool
import androidx.compose.material.icons.rounded.Psychology
import androidx.compose.material.icons.rounded.Restaurant
import androidx.compose.material.icons.rounded.RocketLaunch
import androidx.compose.material.icons.rounded.School
import androidx.compose.material.icons.rounded.Science
import androidx.compose.material.icons.rounded.SelfImprovement
import androidx.compose.material.icons.rounded.SmartToy
import androidx.compose.material.icons.rounded.Spa
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.Timer
import androidx.compose.material.icons.rounded.TrackChanges
import androidx.compose.material.icons.rounded.Translate
import androidx.compose.material.icons.rounded.WaterDrop
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.model.BranchTemplate
import hu.voxbenedicta.lifequest.domain.model.DailyState
import hu.voxbenedicta.lifequest.domain.model.FrequencyType
import hu.voxbenedicta.lifequest.domain.model.HabitStage
import hu.voxbenedicta.lifequest.domain.model.ProjectStatus
import hu.voxbenedicta.lifequest.domain.model.QuantityUnit
import hu.voxbenedicta.lifequest.domain.model.QuestKind
import hu.voxbenedicta.lifequest.domain.model.Rarity
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.domain.model.TimeOfDay

/** Icon catalog: icons are stored by key so the data stays independent of the UI library. */
object IconCatalog {
    val icons: Map<String, ImageVector> = linkedMapOf(
        "fitness" to Icons.Rounded.FitnessCenter, "walk" to Icons.AutoMirrored.Rounded.DirectionsWalk,
        "run" to Icons.AutoMirrored.Rounded.DirectionsRun, "bike" to Icons.AutoMirrored.Rounded.DirectionsBike,
        "hike" to Icons.Rounded.Hiking, "swim" to Icons.Rounded.Pool, "yoga" to Icons.Rounded.SelfImprovement,
        "food" to Icons.Rounded.Restaurant, "water" to Icons.Rounded.WaterDrop, "sleep" to Icons.Rounded.Bedtime,
        "spa" to Icons.Rounded.Spa, "coffee" to Icons.Rounded.Coffee, "music" to Icons.Rounded.MusicNote,
        "piano" to Icons.Rounded.Piano, "mic" to Icons.Rounded.Mic, "headphones" to Icons.Rounded.Headphones,
        "score" to Icons.Rounded.LibraryMusic, "palette" to Icons.Rounded.Palette, "brush" to Icons.Rounded.Brush,
        "write" to Icons.Rounded.EditNote, "story" to Icons.Rounded.AutoStories, "book" to Icons.AutoMirrored.Rounded.MenuBook,
        "language" to Icons.Rounded.Translate, "science" to Icons.Rounded.Science, "school" to Icons.Rounded.School,
        "idea" to Icons.Rounded.Lightbulb, "mind" to Icons.Rounded.Psychology, "code" to Icons.Rounded.Code,
        "devices" to Icons.Rounded.Devices, "ai" to Icons.Rounded.SmartToy, "build" to Icons.Rounded.Build,
        "people" to Icons.Rounded.People, "heart" to Icons.Rounded.Favorite, "family" to Icons.Rounded.FamilyRestroom,
        "groups" to Icons.Rounded.Groups, "party" to Icons.Rounded.Celebration, "home" to Icons.Rounded.Home,
        "clean" to Icons.Rounded.CleaningServices, "box" to Icons.Rounded.Inventory2, "errand" to Icons.AutoMirrored.Rounded.ReceiptLong,
        "park" to Icons.Rounded.Park, "flower" to Icons.Rounded.LocalFlorist, "movie" to Icons.Rounded.Movie,
        "camera" to Icons.Rounded.PhotoCamera, "flag" to Icons.Rounded.Flag, "star" to Icons.Rounded.Star,
        "trophy" to Icons.Rounded.EmojiEvents, "rocket" to Icons.Rounded.RocketLaunch, "explore" to Icons.Rounded.Explore,
        "map" to Icons.Rounded.Map, "target" to Icons.Rounded.TrackChanges, "timer" to Icons.Rounded.Timer,
        "wallet" to Icons.Rounded.AccountBalanceWallet, "sun" to Icons.Rounded.WbSunny, "moon" to Icons.Rounded.Bedtime,
    )

    fun of(key: String?): ImageVector = icons[key] ?: Icons.Rounded.Star
}

/** Area color from its hue — vivid on dark, deeper on light backgrounds. */
fun RtColors.branchColor(hue: Float): Color = if (isDark) hsv(hue, 0.58f, 0.95f) else hsv(hue, 0.72f, 0.62f)
fun RtColors.branchDeep(hue: Float): Color = if (isDark) hsv(hue, 0.65f, 0.35f) else hsv(hue, 0.25f, 0.95f)

fun hsv(hue: Float, saturation: Float, value: Float, alpha: Float = 1f): Color =
    Color.hsv(((hue % 360f) + 360f) % 360f, saturation.coerceIn(0f, 1f), value.coerceIn(0f, 1f), alpha)

val BRANCH_HUES = listOf(8f, 28f, 42f, 72f, 110f, 150f, 172f, 196f, 222f, 248f, 268f, 296f, 318f, 340f)

fun RtColors.rarityColor(r: Rarity): Color = when (r) {
    Rarity.COMMON -> if (isDark) Color(0xFFB8C2D6) else Color(0xFF64748B)
    Rarity.RARE -> if (isDark) Color(0xFF60A5FA) else Color(0xFF2563EB)
    Rarity.EPIC -> if (isDark) Color(0xFFC084FC) else Color(0xFF9333EA)
    Rarity.LEGENDARY -> gold
    Rarity.MYTHIC -> if (isDark) Color(0xFFF472B6) else Color(0xFFDB2777)
}

/** Rarity is shown with color *and* a number of pips, so it never relies on color alone. */
val Rarity.pips: Int get() = ordinal + 1

@get:StringRes
val Rarity.labelRes: Int
    get() = when (this) {
        Rarity.COMMON -> R.string.rarity_common
        Rarity.RARE -> R.string.rarity_rare
        Rarity.EPIC -> R.string.rarity_epic
        Rarity.LEGENDARY -> R.string.rarity_legendary
        Rarity.MYTHIC -> R.string.rarity_mythic
    }

@get:StringRes
val Tier.labelRes: Int
    get() = when (this) {
        Tier.MINI -> R.string.tier_mini
        Tier.NORMAL -> R.string.tier_normal
        Tier.EXTENDED -> R.string.tier_extended
    }

@Composable
@ReadOnlyComposable
fun Tier.color(): Color = when (this) {
    Tier.MINI -> Rt.colors.teal
    Tier.NORMAL -> Rt.colors.gold
    Tier.EXTENDED -> Rt.colors.violet
}

@get:StringRes
val QuestKind.labelRes: Int
    get() = when (this) {
        QuestKind.ONE_TIME -> R.string.kind_one_time
        QuestKind.REPEATING -> R.string.kind_repeating
        QuestKind.DAILY -> R.string.kind_daily
        QuestKind.WEEKLY -> R.string.kind_weekly
        QuestKind.HABIT -> R.string.kind_habit
        QuestKind.SIDE -> R.string.kind_side
    }

@get:StringRes
val QuantityUnit.labelRes: Int
    get() = when (this) {
        QuantityUnit.NONE -> R.string.unit_none
        QuantityUnit.MINUTES -> R.string.unit_minutes
        QuantityUnit.REPS -> R.string.unit_reps
        QuantityUnit.PAGES -> R.string.unit_pages
        QuantityUnit.WORDS -> R.string.unit_words
        QuantityUnit.BARS -> R.string.unit_bars
        QuantityUnit.GLASSES -> R.string.unit_glasses
        QuantityUnit.KM -> R.string.unit_km
        QuantityUnit.PIECES -> R.string.unit_pieces
        QuantityUnit.CUSTOM -> R.string.unit_custom
    }

@get:StringRes
val HabitStage.labelRes: Int
    get() = when (this) {
        HabitStage.NEW -> R.string.stage_new
        HabitStage.EXPLORING -> R.string.stage_exploring
        HabitStage.BUILDING -> R.string.stage_building
        HabitStage.PRACTICED -> R.string.stage_practiced
        HabitStage.STRENGTHENED -> R.string.stage_strengthened
        HabitStage.ROUTINE -> R.string.stage_routine
    }

@get:StringRes
val TimeOfDay.labelRes: Int
    get() = when (this) {
        TimeOfDay.ANY -> R.string.tod_any
        TimeOfDay.MORNING -> R.string.tod_morning
        TimeOfDay.MIDDAY -> R.string.tod_midday
        TimeOfDay.AFTERNOON -> R.string.tod_afternoon
        TimeOfDay.EVENING -> R.string.tod_evening
    }

@get:StringRes
val FrequencyType.labelRes: Int
    get() = when (this) {
        FrequencyType.FLEXIBLE -> R.string.freq_flexible
        FrequencyType.DAILY -> R.string.freq_daily
        FrequencyType.TIMES_PER_WEEK -> R.string.freq_times_per_week
        FrequencyType.WEEKDAYS -> R.string.freq_weekdays
        FrequencyType.EVERY_N_DAYS -> R.string.freq_every_n_days
    }

@get:StringRes
val ProjectStatus.labelRes: Int
    get() = when (this) {
        ProjectStatus.ACTIVE -> R.string.status_active
        ProjectStatus.PAUSED -> R.string.status_paused
        ProjectStatus.COMPLETED -> R.string.status_completed
        ProjectStatus.ARCHIVED -> R.string.status_archived
    }

@get:StringRes
val DailyState.labelRes: Int
    get() = when (this) {
        DailyState.LOW -> R.string.state_low
        DailyState.NORMAL -> R.string.state_normal
        DailyState.HIGH -> R.string.state_high
        DailyState.CREATIVE -> R.string.state_creative
        DailyState.REST -> R.string.state_rest
        DailyState.CUSTOM -> R.string.state_custom
    }

@get:StringRes
val BranchTemplate.nameRes: Int
    get() = when (this) {
        BranchTemplate.PHYSICAL -> R.string.branch_physical
        BranchTemplate.MUSIC -> R.string.branch_music
        BranchTemplate.CREATIVITY -> R.string.branch_creativity
        BranchTemplate.KNOWLEDGE -> R.string.branch_knowledge
        BranchTemplate.TECHNOLOGY -> R.string.branch_technology
        BranchTemplate.RELATIONSHIPS -> R.string.branch_relationships
        BranchTemplate.ENVIRONMENT -> R.string.branch_environment
        BranchTemplate.REGENERATION -> R.string.branch_regeneration
        BranchTemplate.CAREER -> R.string.branch_career
        BranchTemplate.FINANCES -> R.string.branch_finances
        BranchTemplate.MIND -> R.string.branch_mind
        BranchTemplate.EVERYDAY -> R.string.branch_everyday
        BranchTemplate.EXPLORATION -> R.string.branch_exploration
    }

/** Sub-skill template key → string resource. */
fun subskillNameRes(key: String): Int? = when (key) {
    "training" -> R.string.sub_training; "mobility" -> R.string.sub_mobility; "walking" -> R.string.sub_walking
    "exercise" -> R.string.sub_exercise; "nutrition" -> R.string.sub_nutrition; "recovery" -> R.string.sub_recovery
    "instrument" -> R.string.sub_instrument; "repertoire" -> R.string.sub_repertoire; "improvisation" -> R.string.sub_improvisation
    "listening" -> R.string.sub_listening; "theory" -> R.string.sub_theory; "novel" -> R.string.sub_novel
    "composition" -> R.string.sub_composition; "film_score" -> R.string.sub_film_score; "ideas" -> R.string.sub_ideas
    "creative_projects" -> R.string.sub_creative_projects; "reading" -> R.string.sub_reading; "languages" -> R.string.sub_languages
    "research" -> R.string.sub_research; "learning" -> R.string.sub_learning; "programming" -> R.string.sub_programming
    "app_dev" -> R.string.sub_app_dev; "ai_tools" -> R.string.sub_ai_tools; "tech_projects" -> R.string.sub_tech_projects
    "friends" -> R.string.sub_friends; "family" -> R.string.sub_family; "meeting_people" -> R.string.sub_meeting_people
    "community" -> R.string.sub_community; "tidying" -> R.string.sub_tidying; "cleaning" -> R.string.sub_cleaning
    "errands" -> R.string.sub_errands; "surroundings" -> R.string.sub_surroundings; "rest" -> R.string.sub_rest
    "sleep" -> R.string.sub_sleep; "relaxation" -> R.string.sub_relaxation; "free_time" -> R.string.sub_free_time
    "deep_work" -> R.string.sub_deep_work; "professional_skills" -> R.string.sub_professional_skills; "networking" -> R.string.sub_networking
    "career_steps" -> R.string.sub_career_steps; "budget" -> R.string.sub_budget; "saving" -> R.string.sub_saving
    "money_knowledge" -> R.string.sub_money_knowledge; "financial_planning" -> R.string.sub_financial_planning; "meditation" -> R.string.sub_meditation
    "journaling" -> R.string.sub_journaling; "gratitude" -> R.string.sub_gratitude; "calm" -> R.string.sub_calm
    "morning_routine" -> R.string.sub_morning_routine; "self_care" -> R.string.sub_self_care; "meals" -> R.string.sub_meals
    "hydration" -> R.string.sub_hydration; "travel" -> R.string.sub_travel; "new_places" -> R.string.sub_new_places
    "nature" -> R.string.sub_nature; "culture" -> R.string.sub_culture
    else -> null
}
