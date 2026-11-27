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
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.rounded.AllInclusive
import androidx.compose.material.icons.rounded.Architecture
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.Celebration
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.Handshake
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.Map
import androidx.compose.material.icons.rounded.QuestionMark
import androidx.compose.material.icons.rounded.Spa
import androidx.compose.material.icons.rounded.TravelExplore
import androidx.compose.material.icons.rounded.Waves
import androidx.compose.material.icons.rounded.WbSunny
import androidx.compose.material.icons.rounded.Autorenew
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.lifequest.domain.achievement.AchievementCategory
import hu.voxbenedicta.lifequest.ui.components.hexPath
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.RtColors
import hu.voxbenedicta.lifequest.ui.theme.rarityColor
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.achievement.Achievement
import hu.voxbenedicta.lifequest.domain.model.CustomAchievement
import hu.voxbenedicta.lifequest.domain.model.CustomMetric
import hu.voxbenedicta.lifequest.domain.model.Rarity
import hu.voxbenedicta.lifequest.domain.xp.Rank
import hu.voxbenedicta.lifequest.ui.theme.IconCatalog

data class AchievementView(val title: String, val description: String, val icon: ImageVector, val rarity: Rarity, val builtIn: Achievement? = null)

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
        Achievement.MINI_POWER -> Icons.Rounded.Bolt
        Achievement.CHAIN_LINK -> Icons.Rounded.Link
        Achievement.CARTOGRAPHER -> Icons.Rounded.Map
        Achievement.VARIETY_MASTER -> Icons.Rounded.AllInclusive
        Achievement.ARCHITECT -> Icons.Rounded.Architecture
        Achievement.DEEP_FOCUS -> Icons.Rounded.Waves
        Achievement.IMMERSION -> Icons.Rounded.Spa
        Achievement.CURIOUS_EXPLORER -> Icons.Rounded.TravelExplore
        Achievement.NEW_CHAPTER -> Icons.Rounded.WbSunny
        Achievement.REDISCOVERY -> Icons.Rounded.Autorenew
        Achievement.RENEWED -> Icons.Rounded.Replay
        Achievement.CONNECTION -> Icons.Rounded.Handshake
        Achievement.COMMUNITY_SPIRIT -> Icons.Rounded.Groups
        Achievement.LIFE_MILESTONE -> Icons.Rounded.Celebration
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
        Achievement.MINI_POWER -> R.string.ach_mini_power
        Achievement.CHAIN_LINK -> R.string.ach_chain_link
        Achievement.CARTOGRAPHER -> R.string.ach_cartographer
        Achievement.VARIETY_MASTER -> R.string.ach_variety_master
        Achievement.ARCHITECT -> R.string.ach_architect
        Achievement.DEEP_FOCUS -> R.string.ach_deep_focus
        Achievement.IMMERSION -> R.string.ach_immersion
        Achievement.CURIOUS_EXPLORER -> R.string.ach_curious_explorer
        Achievement.NEW_CHAPTER -> R.string.ach_new_chapter
        Achievement.REDISCOVERY -> R.string.ach_rediscovery
        Achievement.RENEWED -> R.string.ach_renewed
        Achievement.CONNECTION -> R.string.ach_connection
        Achievement.COMMUNITY_SPIRIT -> R.string.ach_community_spirit
        Achievement.LIFE_MILESTONE -> R.string.ach_life_milestone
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
        Achievement.MINI_POWER -> R.string.achd_mini_power
        Achievement.CHAIN_LINK -> R.string.achd_chain_link
        Achievement.CARTOGRAPHER -> R.string.achd_cartographer
        Achievement.VARIETY_MASTER -> R.string.achd_variety_master
        Achievement.ARCHITECT -> R.string.achd_architect
        Achievement.DEEP_FOCUS -> R.string.achd_deep_focus
        Achievement.IMMERSION -> R.string.achd_immersion
        Achievement.CURIOUS_EXPLORER -> R.string.achd_curious_explorer
        Achievement.NEW_CHAPTER -> R.string.achd_new_chapter
        Achievement.REDISCOVERY -> R.string.achd_rediscovery
        Achievement.RENEWED -> R.string.achd_renewed
        Achievement.CONNECTION -> R.string.achd_connection
        Achievement.COMMUNITY_SPIRIT -> R.string.achd_community_spirit
        Achievement.LIFE_MILESTONE -> R.string.achd_life_milestone
    }

@get:StringRes
val AchievementCategory.labelRes: Int
    get() = when (this) {
        AchievementCategory.HABITS -> R.string.achcat_habits
        AchievementCategory.WORLD -> R.string.achcat_world
        AchievementCategory.FOCUS -> R.string.achcat_focus
        AchievementCategory.RETURN -> R.string.achcat_return
        AchievementCategory.CONNECTION -> R.string.achcat_connection
        AchievementCategory.JOURNEY -> R.string.achcat_journey
    }

fun AchievementCategory.color(c: RtColors): Color = when (this) {
    AchievementCategory.HABITS -> c.teal
    AchievementCategory.WORLD -> c.stateStable
    AchievementCategory.FOCUS -> c.violet
    AchievementCategory.RETURN -> c.stateLearning
    AchievementCategory.CONNECTION -> c.statePerformance
    AchievementCategory.JOURNEY -> c.gold
}

private fun medallionPath(category: AchievementCategory, center: Offset, r: Float): Path = when (category) {
    AchievementCategory.HABITS -> Path().apply { addOval(androidx.compose.ui.geometry.Rect(center, r)) }
    AchievementCategory.WORLD -> hexPath(center, r)
    AchievementCategory.FOCUS -> Path().apply {
        moveTo(center.x, center.y - r); lineTo(center.x + r, center.y); lineTo(center.x, center.y + r); lineTo(center.x - r, center.y); close()
    }
    AchievementCategory.RETURN -> Path().apply {
        moveTo(center.x - r * 0.85f, center.y - r * 0.8f)
        lineTo(center.x + r * 0.85f, center.y - r * 0.8f)
        lineTo(center.x + r * 0.85f, center.y + r * 0.1f)
        quadraticTo(center.x + r * 0.7f, center.y + r * 0.75f, center.x, center.y + r)
        quadraticTo(center.x - r * 0.7f, center.y + r * 0.75f, center.x - r * 0.85f, center.y + r * 0.1f)
        close()
    }
    AchievementCategory.CONNECTION -> Path().apply {
        for (i in 0 until 16) {
            val a = -PI / 2 + i * PI / 8
            val rr = if (i % 2 == 0) r else r * 0.78f
            val p = Offset(center.x + (rr * cos(a)).toFloat(), center.y + (rr * sin(a)).toFloat())
            if (i == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y)
        }
        close()
    }
    AchievementCategory.JOURNEY -> Path().apply {
        addRoundRect(androidx.compose.ui.geometry.RoundRect(center.x - r * 0.82f, center.y - r * 0.82f, center.x + r * 0.82f, center.y + r * 0.82f, r * 0.3f, r * 0.3f))
    }
}

/**
 * Premium achievement medallion: category-shaped badge with a rarity rim, a metallic
 * gradient and a slow sheen (only when animations are on). Locked badges are dim;
 * hidden ones show a question mark until discovered.
 */
@Composable
fun AchievementMedallion(
    category: AchievementCategory,
    icon: ImageVector,
    rarity: Rarity,
    unlocked: Boolean,
    modifier: Modifier = Modifier,
    size: Dp = 64.dp,
    concealed: Boolean = false,
) {
    val c = Rt.colors
    val base = category.color(c)
    val rim = c.rarityColor(rarity)
    val animate = Rt.prefs.animations && unlocked
    val sheen = if (animate) {
        rememberInfiniteTransition(label = "sheen").animateFloat(
            0f, 1f, infiniteRepeatable(tween(3600, easing = LinearEasing), RepeatMode.Restart), label = "sheenT",
        ).value
    } else {
        0.3f
    }
    Box(modifier.size(size), contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val r = min(this.size.width, this.size.height) / 2f * 0.92f
            val center = Offset(this.size.width / 2, this.size.height / 2)
            val outer = medallionPath(category, center, r)
            val inner = medallionPath(category, center, r * 0.84f)
            if (unlocked) {
                drawCircle(Brush.radialGradient(listOf(base.copy(alpha = 0.45f * c.glow), Color.Transparent), center, r * 1.35f), r * 1.35f, center)
                drawPath(outer, Brush.linearGradient(listOf(lerp(rim, Color.White, 0.35f), rim, lerp(rim, Color.Black, 0.3f)), Offset(0f, 0f), Offset(this.size.width, this.size.height)))
                drawPath(inner, Brush.linearGradient(listOf(lerp(base, Color.White, 0.25f), base, lerp(base, Color.Black, 0.45f)), Offset(0f, 0f), Offset(this.size.width, this.size.height)))
                clipPath(inner) {
                    val x = -this.size.width + sheen * this.size.width * 3
                    drawRect(Brush.linearGradient(listOf(Color.Transparent, Color.White.copy(alpha = 0.28f), Color.Transparent), Offset(x, 0f), Offset(x + this.size.width * 0.6f, this.size.height)))
                }
            } else {
                drawPath(outer, c.surfaceHighest)
                drawPath(outer, c.outlineStrong, style = Stroke(width = 1.5.dp.toPx()))
                drawPath(inner, c.surfaceRaised)
            }
        }
        Icon(if (concealed) Icons.Rounded.QuestionMark else icon, null, tint = if (unlocked) Color.White else c.textTertiary, modifier = Modifier.size(size * 0.42f))
    }
}

@Composable
fun AchievementMedallion(achievement: Achievement, unlocked: Boolean, modifier: Modifier = Modifier, size: Dp = 64.dp, concealed: Boolean = false) =
    AchievementMedallion(achievement.category, achievement.icon, achievement.rarity, unlocked, modifier, size, concealed)

@Composable
fun achievementView(key: String, custom: List<CustomAchievement>): AchievementView? {
    Achievement.fromStorageKey(key)?.let { a ->
        return AchievementView(stringResource(a.titleRes), stringResource(a.descRes, a.target), a.icon, a.rarity, a)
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
