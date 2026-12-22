package hu.voxbenedicta.repertoire.ui

import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import androidx.annotation.StringRes
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Air
import androidx.compose.material.icons.rounded.AllInclusive
import androidx.compose.material.icons.rounded.AutoStories
import androidx.compose.material.icons.rounded.Balance
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.Celebration
import androidx.compose.material.icons.rounded.Diamond
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.Gesture
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.Handshake
import androidx.compose.material.icons.rounded.Hearing
import androidx.compose.material.icons.rounded.Hub
import androidx.compose.material.icons.rounded.Layers
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.LibraryMusic
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.LocalLibrary
import androidx.compose.material.icons.rounded.MilitaryTech
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.Palette
import androidx.compose.material.icons.rounded.QuestionMark
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.SelfImprovement
import androidx.compose.material.icons.rounded.Spa
import androidx.compose.material.icons.rounded.Stars
import androidx.compose.material.icons.rounded.TheaterComedy
import androidx.compose.material.icons.rounded.Timeline
import androidx.compose.material.icons.rounded.TrackChanges
import androidx.compose.material.icons.rounded.Waves
import androidx.compose.material.icons.rounded.WbSunny
import androidx.compose.material.icons.rounded.WorkspacePremium
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.engage.Rarity
import hu.voxbenedicta.repertoire.domain.milestone.Achievement
import hu.voxbenedicta.repertoire.domain.milestone.AchievementCategory
import hu.voxbenedicta.repertoire.domain.milestone.AchievementMetric
import hu.voxbenedicta.repertoire.domain.xp.LevelTier
import hu.voxbenedicta.repertoire.ui.components.hexPath
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.theme.RtColors
import androidx.compose.runtime.remember
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.vector.rememberVectorPainter
import hu.voxbenedicta.repertoire.ui.space.MedalMesh
import hu.voxbenedicta.repertoire.ui.space.MedalPen
import hu.voxbenedicta.repertoire.ui.space.spacePossible
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/** A distinct emblem for every achievement. */
val Achievement.icon: ImageVector
    get() = when (this) {
        Achievement.CELLS_MASTER -> Icons.Rounded.Gesture
        Achievement.BRIDGES_50 -> Icons.Rounded.Link
        Achievement.BRIDGES_250 -> Icons.Rounded.Hub
        Achievement.CONTINUITY -> Icons.Rounded.AllInclusive
        Achievement.STABLE_TECHNIQUE -> Icons.Rounded.Shield
        Achievement.PRECISE_MOTION -> Icons.Rounded.TrackChanges
        Achievement.FIRST_BAR -> Icons.Rounded.MusicNote
        Achievement.BARS_100 -> Icons.Rounded.Bolt
        Achievement.BARS_250 -> Icons.Rounded.Flag
        Achievement.BARS_500 -> Icons.Rounded.MilitaryTech
        Achievement.BARS_1000 -> Icons.Rounded.Stars
        Achievement.BARS_2500 -> Icons.Rounded.Diamond
        Achievement.BARS_5000 -> RtIcons.Sparkle
        Achievement.PIECES_5 -> Icons.Rounded.LibraryMusic
        Achievement.LIBRARY_10 -> Icons.Rounded.LocalLibrary
        Achievement.PIECES_10 -> Icons.Rounded.WorkspacePremium
        Achievement.PIECES_25 -> Icons.Rounded.AutoStories
        Achievement.DEEP_FOCUS -> Icons.Rounded.SelfImprovement
        Achievement.IMMERSION -> Icons.Rounded.Waves
        Achievement.CURIOUS_EXPLORER -> RtIcons.Compass
        Achievement.FREE_PLAY -> Icons.Rounded.Palette
        Achievement.VARIETY_MASTER -> Icons.Rounded.Spa
        Achievement.NEW_CHAPTER -> Icons.Rounded.WbSunny
        Achievement.REDISCOVERY -> Icons.Rounded.Timeline
        Achievement.OLD_FRIEND -> Icons.Rounded.Handshake
        Achievement.RENEWED_REPERTOIRE -> Icons.Rounded.Celebration
        Achievement.FIRST_PIECE -> Icons.Rounded.EmojiEvents
        Achievement.FIRST_STABLE_PIECE -> Icons.Rounded.Shield
        Achievement.FIRST_PERFORMANCE_PIECE -> RtIcons.Star
        Achievement.FIRST_CONCERT -> Icons.Rounded.TheaterComedy
        Achievement.CONNECTION -> Icons.Rounded.Groups
        Achievement.LEVEL_10, Achievement.LEVEL_25, Achievement.LEVEL_50 -> RtIcons.Sparkle
        Achievement.FOUR_VIEWS -> RtIcons.Constellation
        Achievement.FIRST_LADDER -> Icons.Rounded.Layers
        Achievement.FIRST_IMPROVISATION -> Icons.Rounded.Air
        Achievement.FIRST_COMPOSITION -> RtIcons.Quill
        Achievement.KEEN_EAR -> Icons.Rounded.Hearing
        Achievement.IDEA_WEAVER -> Icons.Rounded.Hub
        Achievement.FIRST_PROJECT -> Icons.Rounded.Flag
        Achievement.WHOLE_MUSICIAN -> RtIcons.Aura
        Achievement.TRAVELLING_IDEA -> RtIcons.Compass
        Achievement.LIVING_IDEA -> Icons.Rounded.Spa
        Achievement.OWN_VOICE -> Icons.Rounded.Mic
        Achievement.HONEST_MIRROR -> Icons.Rounded.Balance
    }

/** Colour of the achievement's category. */
fun AchievementCategory.color(c: RtColors): Color = when (this) {
    AchievementCategory.TECHNIQUE -> c.bridgeStable
    AchievementCategory.REPERTOIRE -> c.gold
    AchievementCategory.FOCUS -> c.stateLearning
    AchievementCategory.RETURN -> c.stateStable
    AchievementCategory.ARTISTIC -> c.statePerformance
    AchievementCategory.JOURNEY -> c.violet
    AchievementCategory.MUSICIANSHIP -> c.teal
}

fun Achievement.color(c: RtColors): Color = category.color(c)

fun Rarity.color(c: RtColors): Color = when (this) {
    Rarity.COMMON -> c.textSecondary
    Rarity.RARE -> c.stateLearning
    Rarity.EPIC -> c.statePerformance
    Rarity.LEGENDARY -> c.gold
    Rarity.MYTHIC -> if (c.isDark) Color(0xFFF0ABFC) else Color(0xFFA21CAF)
}

/** The iridescent spectrum of Mythic (aurora pink → starlight cyan → gold). */
fun mythicSpectrum(c: RtColors): List<Color> = if (c.isDark) {
    listOf(Color(0xFFF0ABFC), Color(0xFF93C5FD), Color(0xFF5EEAD4), Color(0xFFFDE68A), Color(0xFFF0ABFC))
} else {
    listOf(Color(0xFFA21CAF), Color(0xFF1D4ED8), Color(0xFF0F766E), Color(0xFFB45309), Color(0xFFA21CAF))
}

/** Text/rim brush of a rarity: solid colour, or the iridescent sweep for Mythic. */
fun Rarity.brush(c: RtColors): Brush = if (this == Rarity.MYTHIC) Brush.linearGradient(mythicSpectrum(c)) else androidx.compose.ui.graphics.SolidColor(color(c))

/** What has to happen, in real musical terms, for the card to reach the next rarity. */
@StringRes
fun nextRarityRequirement(current: Rarity?, bridging: Boolean): Int = when (current) {
    null -> R.string.rarity_next_common
    Rarity.COMMON -> R.string.rarity_next_rare
    Rarity.RARE -> R.string.rarity_next_epic
    Rarity.EPIC -> R.string.rarity_next_legendary
    Rarity.LEGENDARY -> if (bridging) R.string.rarity_next_mythic else R.string.rarity_next_mythic_stage
    Rarity.MYTHIC -> R.string.rarity_next_none
}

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
val AchievementCategory.labelRes: Int
    get() = when (this) {
        AchievementCategory.TECHNIQUE -> R.string.achcat_technique
        AchievementCategory.REPERTOIRE -> R.string.achcat_repertoire
        AchievementCategory.FOCUS -> R.string.achcat_focus
        AchievementCategory.RETURN -> R.string.achcat_return
        AchievementCategory.ARTISTIC -> R.string.achcat_artistic
        AchievementCategory.JOURNEY -> R.string.achcat_journey
        AchievementCategory.MUSICIANSHIP -> R.string.achcat_musicianship
    }

@get:StringRes
val Achievement.titleRes: Int
    get() = when (this) {
        Achievement.CELLS_MASTER -> R.string.ach_cells_master
        Achievement.BRIDGES_50 -> R.string.ach_bridges_50
        Achievement.BRIDGES_250 -> R.string.ach_bridges_250
        Achievement.CONTINUITY -> R.string.ach_continuity
        Achievement.STABLE_TECHNIQUE -> R.string.ach_stable_technique
        Achievement.PRECISE_MOTION -> R.string.ach_precise_motion
        Achievement.FIRST_BAR -> R.string.ach_first_bar
        Achievement.BARS_100 -> R.string.ach_bars_100
        Achievement.BARS_250 -> R.string.ach_bars_250
        Achievement.BARS_500 -> R.string.ach_bars_500
        Achievement.BARS_1000 -> R.string.ach_bars_1000
        Achievement.BARS_2500 -> R.string.ach_bars_2500
        Achievement.BARS_5000 -> R.string.ach_bars_5000
        Achievement.PIECES_5 -> R.string.ach_pieces_5
        Achievement.LIBRARY_10 -> R.string.ach_library_10
        Achievement.PIECES_10 -> R.string.ach_pieces_10
        Achievement.PIECES_25 -> R.string.ach_pieces_25
        Achievement.DEEP_FOCUS -> R.string.ach_deep_focus
        Achievement.IMMERSION -> R.string.ach_immersion
        Achievement.CURIOUS_EXPLORER -> R.string.ach_curious_explorer
        Achievement.FREE_PLAY -> R.string.ach_free_play
        Achievement.VARIETY_MASTER -> R.string.ach_variety_master
        Achievement.NEW_CHAPTER -> R.string.ach_new_chapter
        Achievement.REDISCOVERY -> R.string.ach_rediscovery
        Achievement.OLD_FRIEND -> R.string.ach_old_friend
        Achievement.RENEWED_REPERTOIRE -> R.string.ach_renewed_repertoire
        Achievement.FIRST_PIECE -> R.string.ach_first_piece
        Achievement.FIRST_STABLE_PIECE -> R.string.ach_first_stable_piece
        Achievement.FIRST_PERFORMANCE_PIECE -> R.string.ach_first_performance_piece
        Achievement.FIRST_CONCERT -> R.string.ach_first_concert
        Achievement.CONNECTION -> R.string.ach_connection
        Achievement.LEVEL_10 -> R.string.ach_level_10
        Achievement.LEVEL_25 -> R.string.ach_level_25
        Achievement.LEVEL_50 -> R.string.ach_level_50
        Achievement.FOUR_VIEWS -> R.string.ach_four_views
        Achievement.FIRST_LADDER -> R.string.ach_first_ladder
        Achievement.FIRST_IMPROVISATION -> R.string.ach_first_improvisation
        Achievement.FIRST_COMPOSITION -> R.string.ach_first_composition
        Achievement.KEEN_EAR -> R.string.ach_keen_ear
        Achievement.IDEA_WEAVER -> R.string.ach_idea_weaver
        Achievement.FIRST_PROJECT -> R.string.ach_first_project
        Achievement.WHOLE_MUSICIAN -> R.string.ach_whole_musician
        Achievement.TRAVELLING_IDEA -> R.string.ach_travelling_idea
        Achievement.LIVING_IDEA -> R.string.ach_living_idea
        Achievement.OWN_VOICE -> R.string.ach_own_voice
        Achievement.HONEST_MIRROR -> R.string.ach_honest_mirror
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
    AchievementMetric.STARTED_BARS -> stringResource(R.string.ach_desc_started_bars, target)
    AchievementMetric.STABLE_BARS -> stringResource(R.string.ach_desc_stable_bars, target)
    AchievementMetric.PERFORMANCE_BARS -> stringResource(R.string.ach_desc_performance_bars, target)
    AchievementMetric.FULLY_BRIDGED_PIECES -> stringResource(R.string.ach_desc_continuity)
    AchievementMetric.DOCUMENTED_PIECES -> stringResource(R.string.ach_desc_library, target)
    AchievementMetric.DISCOVERY_SESSIONS -> stringResource(R.string.ach_desc_discovery, target)
    AchievementMetric.DEEP_FOCUS_SESSIONS -> stringResource(R.string.ach_desc_deep_focus)
    AchievementMetric.IMMERSION_SESSIONS -> stringResource(R.string.ach_desc_immersion)
    AchievementMetric.FREE_PLAY_SESSIONS -> stringResource(R.string.ach_desc_free_play)
    AchievementMetric.VARIETY_WEEK -> stringResource(R.string.ach_desc_variety, target)
    AchievementMetric.REDISCOVERED_PIECES ->
        if (target == 1) stringResource(R.string.ach_desc_rediscovery) else stringResource(R.string.ach_desc_renewed, target)
    AchievementMetric.RETURNS -> stringResource(R.string.ach_desc_new_chapter)
    AchievementMetric.OLD_FRIENDS -> stringResource(R.string.ach_desc_old_friend)
    AchievementMetric.PERFORMANCES -> stringResource(R.string.ach_desc_first_concert)
    AchievementMetric.CONNECTIONS -> stringResource(R.string.ach_desc_connection)
    AchievementMetric.FOUR_VIEW_WORKS -> stringResource(R.string.ach_desc_four_views)
    AchievementMetric.LADDER_WORKS -> stringResource(R.string.ach_desc_ladder)
    AchievementMetric.IMPROVISATIONS -> stringResource(R.string.ach_desc_improvisation)
    AchievementMetric.COMPOSITIONS -> stringResource(R.string.ach_desc_composition)
    AchievementMetric.TRAVELLING_IDEAS -> stringResource(R.string.ach_desc_travelling)
    AchievementMetric.CONNECTED_IDEAS -> if (target == 1) stringResource(R.string.ach_desc_living) else stringResource(R.string.ach_desc_weaver, target)
    AchievementMetric.KEEN_EAR_WORKS -> stringResource(R.string.ach_desc_keen_ear, target)
    AchievementMetric.PROJECTS_DONE -> stringResource(R.string.ach_desc_project)
    AchievementMetric.WHOLE_WORKS -> stringResource(R.string.ach_desc_whole)
    AchievementMetric.OWN_VOICE -> stringResource(R.string.ach_desc_own_voice)
    AchievementMetric.HONEST_MIRRORS -> stringResource(R.string.ach_desc_honest_mirror)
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

/** Medallion outline per category: the shape tells the family at a glance. */
private fun medallionPath(category: AchievementCategory, center: Offset, r: Float): Path = when (category) {
    AchievementCategory.TECHNIQUE -> hexPath(center, r)
    AchievementCategory.REPERTOIRE -> Path().apply { addOval(androidx.compose.ui.geometry.Rect(center, r)) }
    AchievementCategory.FOCUS -> Path().apply {
        moveTo(center.x, center.y - r); lineTo(center.x + r, center.y); lineTo(center.x, center.y + r); lineTo(center.x - r, center.y); close()
    }
    AchievementCategory.RETURN -> Path().apply {
        // Shield
        moveTo(center.x - r * 0.85f, center.y - r * 0.8f)
        lineTo(center.x + r * 0.85f, center.y - r * 0.8f)
        lineTo(center.x + r * 0.85f, center.y + r * 0.1f)
        quadraticTo(center.x + r * 0.7f, center.y + r * 0.75f, center.x, center.y + r)
        quadraticTo(center.x - r * 0.7f, center.y + r * 0.75f, center.x - r * 0.85f, center.y + r * 0.1f)
        close()
    }
    AchievementCategory.ARTISTIC -> Path().apply {
        // Eight-pointed star
        for (i in 0 until 16) {
            val a = -PI / 2 + i * PI / 8
            val rr = if (i % 2 == 0) r else r * 0.78f
            val p = Offset(center.x + (rr * cos(a)).toFloat(), center.y + (rr * sin(a)).toFloat())
            if (i == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y)
        }
        close()
    }
    AchievementCategory.MUSICIANSHIP -> Path().apply {
        // Four petals: the four perspectives of one work
        for (i in 0 until 48) {
            val a = -PI / 2 + i * 2 * PI / 48
            val rr = r * (0.8f + 0.2f * cos(4 * (a + PI / 2)).toFloat())
            val p = Offset(center.x + (rr * cos(a)).toFloat(), center.y + (rr * sin(a)).toFloat())
            if (i == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y)
        }
        close()
    }
    AchievementCategory.JOURNEY -> Path().apply {
        // Rounded square rotated (crest)
        addRoundRect(androidx.compose.ui.geometry.RoundRect(center.x - r * 0.82f, center.y - r * 0.82f, center.x + r * 0.82f, center.y + r * 0.82f, r * 0.3f, r * 0.3f))
    }
}

/** How a medal hangs when nobody touches it: it sways a little, every one at its own pace. */
internal fun medalSway(t: Float, seed: Int): Offset {
    val k = (seed and 0xFFFF) / 65536f
    return Offset(0.46f * sin(t * (0.55f + 0.2f * k) + k * 40f), 0.13f * sin(t * (0.4f + 0.15f * k) + k * 17f))
}

/** Can medals be real bodies here? */
@Composable
fun medalsInSpace(): Boolean = Rt.fx.space && spacePossible()

/**
 * An achievement as a medal of metal and enamel, in space: the rim in the metal of its rarity,
 * the emblem raised from the field, on the back the stars of its rank and [back] (the day it
 * was earned). [turn] is added to its slow swaying, in radians.
 */
@Composable
fun AchievementMedal(achievement: Achievement, modifier: Modifier = Modifier, back: String? = null, turn: (() -> Float)? = null, sway: Boolean = true, still: Offset = Offset(-0.42f, 0.12f)) {
    val c = Rt.colors
    val fx = Rt.fx
    val clock = hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock.current
    val rim = lerp(achievement.rarity.color(c), Color.White, if (c.isDark) 0.18f else 0.3f)
    val enamel = lerp(achievement.color(c), Color.Black, if (c.isDark) 0.3f else 0.12f)
    val spectrum = if (achievement.rarity == Rarity.MYTHIC) mythicSpectrum(c).dropLast(1).map { it.toArgb() and 0xFFFFFF }.toIntArray() else null
    val halo = achievement.color(c)
    val mesh = remember(achievement.category) { MedalMesh.of(achievement.category) }
    val emblem = rememberVectorPainter(achievement.icon)
    val lettering = remember { android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG or android.graphics.Paint.SUBPIXEL_TEXT_FLAG).apply { textAlign = android.graphics.Paint.Align.CENTER; typeface = android.graphics.Typeface.create(android.graphics.Typeface.SERIF, android.graphics.Typeface.BOLD) } }
    Canvas(modifier) {
        val time = if (fx.motion) clock.time.value else 0f
        val s = if (fx.motion && sway) medalSway(time, achievement.key.hashCode()) else still
        val r = min(size.width, size.height) / 2f * 0.86f
        drawCircle(Brush.radialGradient(listOf(halo.copy(alpha = 0.42f * c.glow), Color.Transparent), center, r * 1.35f), r * 1.35f, center)
        // The shadow of the medal on what lies behind it.
        drawCircle(Brush.radialGradient(listOf(Color.Black.copy(alpha = if (c.isDark) 0.4f else 0.22f), Color.Transparent), Offset(center.x + r * 0.05f, center.y + r * 0.13f), r * 1.12f), r * 1.12f, Offset(center.x + r * 0.05f, center.y + r * 0.13f))
        drawIntoCanvas { canvas ->
            val pen = MedalPen.get()
            val cv = canvas.nativeCanvas
            pen.draw(cv, mesh, center.x, center.y, r, s.x + (turn?.invoke() ?: 0f), s.y, rim.toArgb() and 0xFFFFFF, enamel.toArgb() and 0xFFFFFF, spectrum, time * 0.06f)
            val at = cv.save()
            cv.concat(pen.plane)
            if (pen.front) {
                // Raised emblem: its shadow, its lit edge, then its face.
                // Drawn large and brought down: the painter keeps a picture of the size it is asked for.
                val e = 0.86f
                val big = 192f
                val px = 1f / r
                fun stamp(dx: Float, dy: Float, tint: Color) = withTransform({ translate(-e / 2 + dx, -e / 2 + dy); scale(e / big, e / big, Offset.Zero) }) {
                    with(emblem) { draw(Size(big, big), colorFilter = ColorFilter.tint(tint)) }
                }
                stamp(1.6f * px + 0.02f, 1.8f * px + 0.025f, Color.Black.copy(alpha = 0.45f))
                stamp(-0.008f, -0.01f, Color.White)
                stamp(0f, 0f, lerp(rim, Color.White, 0.72f))
            } else {
                lettering.color = lerp(rim, Color.Black, 0.72f).toArgb()
                val stars = achievement.rarity.ordinal + 1
                val star = Path()
                for (k in 0 until stars) {
                    val x = (k - (stars - 1) / 2f) * 0.19f
                    for (i in 0 until 10) {
                        val a = -PI.toFloat() / 2 + i * PI.toFloat() / 5
                        val q = if (i % 2 == 0) 0.085f else 0.036f
                        if (i == 0) star.moveTo(x + q * cos(a), -0.2f + q * sin(a)) else star.lineTo(x + q * cos(a), -0.2f + q * sin(a))
                    }
                    star.close()
                }
                drawPath(star, Color(lettering.color))
                if (back != null) {
                    // Written large and brought down, so that the hinting of small letters does not disturb it.
                    val k = 0.0028f
                    cv.scale(k, k)
                    lettering.textSize = 62f
                    lettering.textSize *= min(1f, 1.02f / k / lettering.measureText(back))
                    cv.drawText(back, 0f, 62f, lettering)
                }
            }
            cv.restoreToCount(at)
        }
    }
}

/**
 * Premium achievement medallion: category-shaped badge with a rarity rim, a metallic
 * gradient and a slow sheen (only when animations are on). Locked badges are dim;
 * hidden ones show a question mark until discovered. Where the worlds stand in space, an
 * earned one is an [AchievementMedal]; [turn] then turns it (radians).
 */
@Composable
fun AchievementMedallion(
    achievement: Achievement,
    unlocked: Boolean,
    modifier: Modifier = Modifier,
    size: Dp = 64.dp,
    concealed: Boolean = false,
    turn: (() -> Float)? = null,
) {
    if (unlocked && !concealed && medalsInSpace()) {
        AchievementMedal(achievement, modifier.size(size), turn = turn)
        return
    }
    val c = Rt.colors
    val base = achievement.color(c)
    val rim = achievement.rarity.color(c)
    val fx = Rt.fx
    val clock = hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock.current
    val animate = fx.shimmer && unlocked
    val mythic = achievement.rarity == Rarity.MYTHIC
    val spectrum = mythicSpectrum(c)
    Box(modifier.size(size), contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val time = if (animate) clock.time.value else 0f
            val sheen = if (animate) (time / 3.6f) % 1f else 0.3f
            val r = min(this.size.width, this.size.height) / 2f * 0.92f
            val center = Offset(this.size.width / 2, this.size.height / 2)
            val outer = medallionPath(achievement.category, center, r)
            val inner = medallionPath(achievement.category, center, r * 0.84f)
            if (unlocked) {
                drawCircle(Brush.radialGradient(listOf(base.copy(alpha = 0.45f * c.glow), Color.Transparent), center, r * 1.35f), r * 1.35f, center)
                if (mythic) {
                    // Iridescent rim: the spectrum slowly turns around the medallion.
                    rotate(time * 24f, center) { drawPath(outer, Brush.sweepGradient(spectrum, center)) }
                } else {
                    drawPath(outer, Brush.linearGradient(listOf(lerp(rim, Color.White, 0.35f), rim, lerp(rim, Color.Black, 0.3f)), Offset(0f, 0f), Offset(this.size.width, this.size.height)))
                }
                drawPath(inner, Brush.linearGradient(listOf(lerp(base, Color.White, 0.25f), base, lerp(base, Color.Black, 0.45f)), Offset(0f, 0f), Offset(this.size.width, this.size.height)))
                clipPath(inner) {
                    val x = -this.size.width + sheen * this.size.width * 3
                    drawRect(
                        Brush.linearGradient(
                            listOf(Color.Transparent, Color.White.copy(alpha = 0.28f), Color.Transparent),
                            Offset(x, 0f), Offset(x + this.size.width * 0.6f, this.size.height),
                        ),
                    )
                }
            } else {
                // Locked: an engraved silhouette — no metal, only the carved outline.
                drawPath(outer, c.surfaceHighest.copy(alpha = 0.55f))
                drawPath(outer, c.outlineStrong, style = Stroke(width = 1.4.dp.toPx()))
                drawPath(inner, c.outline.copy(alpha = 0.8f), style = Stroke(width = 0.9.dp.toPx()))
            }
        }
        Icon(
            if (concealed) Icons.Rounded.QuestionMark else achievement.icon,
            null,
            tint = if (unlocked) Color.White else c.textTertiary,
            modifier = Modifier.size(size * 0.42f),
        )
    }
}
