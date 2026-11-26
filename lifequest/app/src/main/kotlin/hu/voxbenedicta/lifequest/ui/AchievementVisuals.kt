package hu.voxbenedicta.lifequest.ui

import androidx.annotation.StringRes
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Balance
import androidx.compose.material.icons.rounded.Diamond
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.Hub
import androidx.compose.material.icons.rounded.Landscape
import androidx.compose.material.icons.rounded.MilitaryTech
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material.icons.rounded.Replay
import androidx.compose.material.icons.rounded.Repeat
import androidx.compose.material.icons.rounded.RocketLaunch
import androidx.compose.material.icons.rounded.SelfImprovement
import androidx.compose.material.icons.rounded.Stars
import androidx.compose.material.icons.rounded.Hiking
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.achievement.Achievement
import hu.voxbenedicta.lifequest.domain.model.CustomAchievement
import hu.voxbenedicta.lifequest.domain.model.CustomMetric
import hu.voxbenedicta.lifequest.domain.model.Rarity
import hu.voxbenedicta.lifequest.domain.xp.Rank
import hu.voxbenedicta.lifequest.ui.theme.IconCatalog

data class AchievementView(val title: String, val description: String, val icon: ImageVector, val rarity: Rarity)

val Achievement.icon: ImageVector
    get() = when (this) {
        Achievement.FIRST_STEP -> Icons.Rounded.Flag
        Achievement.ADVENTURER -> Icons.Rounded.Hiking
        Achievement.EXPLORER -> Icons.Rounded.Explore
        Achievement.SEASONED -> Icons.Rounded.Landscape
        Achievement.PERSISTENT_CREATOR -> Icons.Rounded.MilitaryTech
        Achievement.LEGENDARY_TRAVELER -> Icons.Rounded.Public
        Achievement.HABIT_BUILDER -> Icons.Rounded.Repeat
        Achievement.HABIT_MASTER -> Icons.Rounded.SelfImprovement
        Achievement.HABIT_LEGEND -> Icons.Rounded.Diamond
        Achievement.VERSATILE -> Icons.Rounded.Hub
        Achievement.WORLD_BUILDER -> Icons.Rounded.EmojiEvents
        Achievement.RESTARTER -> Icons.Rounded.Replay
        Achievement.BALANCE -> Icons.Rounded.Balance
        Achievement.FIRST_FOCUS -> Icons.Rounded.AutoAwesome
        Achievement.LEVEL_10 -> Icons.Rounded.Stars
        Achievement.LEVEL_25 -> Icons.Rounded.RocketLaunch
        Achievement.LEVEL_50, Achievement.LEVEL_100 -> Icons.Rounded.Diamond
    }

@get:StringRes
val Achievement.titleRes: Int
    get() = when (this) {
        Achievement.FIRST_STEP -> R.string.ach_first_step
        Achievement.ADVENTURER -> R.string.ach_adventurer
        Achievement.EXPLORER -> R.string.ach_explorer
        Achievement.SEASONED -> R.string.ach_seasoned
        Achievement.PERSISTENT_CREATOR -> R.string.ach_persistent_creator
        Achievement.LEGENDARY_TRAVELER -> R.string.ach_legendary_traveler
        Achievement.HABIT_BUILDER -> R.string.ach_habit_builder
        Achievement.HABIT_MASTER -> R.string.ach_habit_master
        Achievement.HABIT_LEGEND -> R.string.ach_habit_legend
        Achievement.VERSATILE -> R.string.ach_versatile
        Achievement.WORLD_BUILDER -> R.string.ach_world_builder
        Achievement.RESTARTER -> R.string.ach_restarter
        Achievement.BALANCE -> R.string.ach_balance
        Achievement.FIRST_FOCUS -> R.string.ach_first_focus
        Achievement.LEVEL_10 -> R.string.ach_level_10
        Achievement.LEVEL_25 -> R.string.ach_level_25
        Achievement.LEVEL_50 -> R.string.ach_level_50
        Achievement.LEVEL_100 -> R.string.ach_level_100
    }

@get:StringRes
val Achievement.descRes: Int
    get() = when (this) {
        Achievement.FIRST_STEP -> R.string.achd_first_step
        Achievement.ADVENTURER, Achievement.EXPLORER, Achievement.SEASONED, Achievement.PERSISTENT_CREATOR, Achievement.LEGENDARY_TRAVELER -> R.string.achd_quests
        Achievement.HABIT_BUILDER, Achievement.HABIT_MASTER, Achievement.HABIT_LEGEND -> R.string.achd_habit
        Achievement.VERSATILE -> R.string.achd_versatile
        Achievement.WORLD_BUILDER -> R.string.achd_world_builder
        Achievement.RESTARTER -> R.string.achd_restarter
        Achievement.BALANCE -> R.string.achd_balance
        Achievement.FIRST_FOCUS -> R.string.achd_first_focus
        Achievement.LEVEL_10, Achievement.LEVEL_25, Achievement.LEVEL_50, Achievement.LEVEL_100 -> R.string.achd_level
    }

@Composable
fun achievementView(key: String, custom: List<CustomAchievement>): AchievementView? {
    Achievement.fromStorageKey(key)?.let { a ->
        return AchievementView(stringResource(a.titleRes), stringResource(a.descRes, a.target), a.icon, a.rarity)
    }
    val id = key.removePrefix("custom:").toLongOrNull() ?: return null
    val c = custom.firstOrNull { it.id == id } ?: return null
    return AchievementView(c.title, c.description.ifBlank { customDescription(c) }, IconCatalog.of(c.iconKey), c.rarity)
}

@Composable
fun customDescription(c: CustomAchievement): String = when (c.metric) {
    CustomMetric.TOTAL_QUESTS -> stringResource(R.string.achd_quests, c.target)
    CustomMetric.QUEST_COMPLETIONS -> stringResource(R.string.cmetric_quest_desc, c.target)
    CustomMetric.BRANCH_LEVEL -> stringResource(R.string.cmetric_branch_level_desc, c.target)
    CustomMetric.BRANCH_XP -> stringResource(R.string.cmetric_branch_xp_desc, c.target)
    CustomMetric.TOTAL_XP -> stringResource(R.string.cmetric_total_xp_desc, c.target)
    CustomMetric.ACTIVE_DAYS -> stringResource(R.string.cmetric_active_days_desc, c.target)
    CustomMetric.MANUAL -> stringResource(R.string.cmetric_manual_desc)
}

@get:StringRes
val CustomMetric.labelRes: Int
    get() = when (this) {
        CustomMetric.TOTAL_QUESTS -> R.string.cmetric_total_quests
        CustomMetric.QUEST_COMPLETIONS -> R.string.cmetric_quest
        CustomMetric.BRANCH_LEVEL -> R.string.cmetric_branch_level
        CustomMetric.BRANCH_XP -> R.string.cmetric_branch_xp
        CustomMetric.TOTAL_XP -> R.string.cmetric_total_xp
        CustomMetric.ACTIVE_DAYS -> R.string.cmetric_active_days
        CustomMetric.MANUAL -> R.string.cmetric_manual
    }

@get:StringRes
val Rank.rankRes: Int
    get() = when (this) {
        Rank.BEGINNER -> R.string.rank_beginner
        Rank.EXPLORER -> R.string.rank_explorer
        Rank.PATHFINDER -> R.string.rank_pathfinder
        Rank.SEASONED -> R.string.rank_seasoned
        Rank.WORLD_TRAVELER -> R.string.rank_world_traveler
        Rank.PATH_BUILDER -> R.string.rank_path_builder
        Rank.CREATOR -> R.string.rank_creator
        Rank.WORLD_SHAPER -> R.string.rank_world_shaper
        Rank.MASTER -> R.string.rank_master
        Rank.PIONEER -> R.string.rank_pioneer
        Rank.LEGENDARY -> R.string.rank_legendary
    }
