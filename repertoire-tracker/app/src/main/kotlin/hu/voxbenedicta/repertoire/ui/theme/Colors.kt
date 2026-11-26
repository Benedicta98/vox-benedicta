package hu.voxbenedicta.repertoire.ui.theme

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

/**
 * The app's own palette. Material's color scheme is derived from it, but custom
 * components read these tokens directly (layered surfaces, glows, bar states).
 */
@Immutable
data class RtColors(
    val isDark: Boolean,
    val background: Color,
    val backgroundDeep: Color,
    val surface: Color,
    val surfaceRaised: Color,
    val surfaceHighest: Color,
    val outline: Color,
    val outlineStrong: Color,
    val textPrimary: Color,
    val textSecondary: Color,
    val textTertiary: Color,
    val gold: Color,
    val goldDeep: Color,
    val teal: Color,
    val violet: Color,
    val violetDeep: Color,
    val danger: Color,
    val onAccent: Color,
    // Bar states
    val stateNotStarted: Color,
    val stateNotStartedBorder: Color,
    val stateLearning: Color,
    val stateLearned: Color,
    val stateStable: Color,
    val statePerformance: Color,
    val tileText: Color,
    val tileTextDark: Color,
    // Transition states
    val bridgeNone: Color,
    val bridgePracticing: Color,
    val bridgeStable: Color,
    // Glow strength multiplier (glows are subtler on light backgrounds)
    val glow: Float,
    /** Tint of the unlockable world theme (background light source). */
    val worldAccent: Color = violetDeep,
)

/**
 * Applies an unlocked world theme: a gentle tint of the backdrop and surfaces. Accents
 * keep their meaning (gold = XP, green = stable …), so state colours never change.
 */
fun RtColors.withWorldTheme(theme: hu.voxbenedicta.repertoire.domain.engage.Unlockable): RtColors {
    val tint = worldThemeTint(theme) ?: return this
    val a = if (isDark) 0.16f else 0.07f
    fun mix(c: Color, f: Float) = androidx.compose.ui.graphics.lerp(c, tint, f)
    return copy(
        background = mix(background, a * 0.6f),
        backgroundDeep = mix(backgroundDeep, a * 0.5f),
        surface = mix(surface, a * 0.6f),
        surfaceRaised = mix(surfaceRaised, a * 0.7f),
        surfaceHighest = mix(surfaceHighest, a * 0.8f),
        outline = mix(outline, a * 1.4f),
        outlineStrong = mix(outlineStrong, a * 1.4f),
        worldAccent = tint,
    )
}

fun worldThemeTint(theme: hu.voxbenedicta.repertoire.domain.engage.Unlockable): Color? = when (theme) {
    hu.voxbenedicta.repertoire.domain.engage.Unlockable.THEME_AURORA -> Color(0xFF14B8A6)
    hu.voxbenedicta.repertoire.domain.engage.Unlockable.THEME_AMETHYST -> Color(0xFF8B5CF6)
    hu.voxbenedicta.repertoire.domain.engage.Unlockable.THEME_EMBER -> Color(0xFFF97316)
    hu.voxbenedicta.repertoire.domain.engage.Unlockable.THEME_FOREST -> Color(0xFF22C55E)
    else -> null
}

val DarkRtColors = RtColors(
    isDark = true,
    background = Color(0xFF080C16),
    backgroundDeep = Color(0xFF04060C),
    surface = Color(0xFF0F1626),
    surfaceRaised = Color(0xFF151F33),
    surfaceHighest = Color(0xFF1D2A43),
    outline = Color(0xFF243250),
    outlineStrong = Color(0xFF34466C),
    textPrimary = Color(0xFFE9EEF8),
    textSecondary = Color(0xFFA3B0C8),
    textTertiary = Color(0xFF6B7894),
    gold = Color(0xFFF2C14E),
    goldDeep = Color(0xFFC08A1E),
    teal = Color(0xFF2DD4BF),
    violet = Color(0xFFA78BFA),
    violetDeep = Color(0xFF7C5CFF),
    danger = Color(0xFFF87171),
    onAccent = Color(0xFF0A0F1A),
    stateNotStarted = Color(0xFF1C2537),
    stateNotStartedBorder = Color(0xFF2E3B57),
    stateLearning = Color(0xFF3B82F6),
    stateLearned = Color(0xFFF5C542),
    stateStable = Color(0xFF22C55E),
    statePerformance = Color(0xFFA855F7),
    tileText = Color(0xFFF8FAFF),
    tileTextDark = Color(0xFF1A1405),
    bridgeNone = Color(0xFF26314A),
    bridgePracticing = Color(0xFF60A5FA),
    bridgeStable = Color(0xFF2DD4BF),
    glow = 1f,
)

val LightRtColors = RtColors(
    isDark = false,
    background = Color(0xFFF2F4F9),
    backgroundDeep = Color(0xFFE6EAF3),
    surface = Color(0xFFFFFFFF),
    surfaceRaised = Color(0xFFF6F8FC),
    surfaceHighest = Color(0xFFEBEFF7),
    outline = Color(0xFFD6DDEA),
    outlineStrong = Color(0xFFB9C4D8),
    textPrimary = Color(0xFF0E1525),
    textSecondary = Color(0xFF4A5874),
    textTertiary = Color(0xFF7A8699),
    gold = Color(0xFFB7791F),
    goldDeep = Color(0xFF8A5A12),
    teal = Color(0xFF0D9488),
    violet = Color(0xFF7C3AED),
    violetDeep = Color(0xFF6D28D9),
    danger = Color(0xFFDC2626),
    onAccent = Color(0xFFFFFFFF),
    stateNotStarted = Color(0xFFE3E8F1),
    stateNotStartedBorder = Color(0xFFC9D2E3),
    stateLearning = Color(0xFF2563EB),
    stateLearned = Color(0xFFEAB308),
    stateStable = Color(0xFF16A34A),
    statePerformance = Color(0xFF9333EA),
    tileText = Color(0xFFFFFFFF),
    tileTextDark = Color(0xFF2B2105),
    bridgeNone = Color(0xFFD3DAE7),
    bridgePracticing = Color(0xFF3B82F6),
    bridgeStable = Color(0xFF0D9488),
    glow = 0.45f,
)

val LocalRtColors = staticCompositionLocalOf { DarkRtColors }
