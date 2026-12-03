package hu.voxbenedicta.repertoire.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.sp
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.ThemeMode

@OptIn(ExperimentalTextApi::class)
private fun manrope(weight: Int) = Font(
    R.font.manrope,
    weight = FontWeight(weight),
    variationSettings = FontVariation.Settings(FontVariation.weight(weight)),
)

@OptIn(ExperimentalTextApi::class)
private fun cinzel(weight: Int) = Font(
    R.font.cinzel,
    weight = FontWeight(weight),
    variationSettings = FontVariation.Settings(FontVariation.weight(weight)),
)

val Manrope = FontFamily(manrope(400), manrope(500), manrope(600), manrope(700), manrope(800))
val Cinzel = FontFamily(cinzel(400), cinzel(600), cinzel(700), cinzel(800))

private val tight = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None)

val RtTypography = Typography(
    displayLarge = TextStyle(fontFamily = Manrope, fontWeight = FontWeight.ExtraBold, fontSize = 56.sp, lineHeight = 60.sp, letterSpacing = (-1.5).sp),
    displayMedium = TextStyle(fontFamily = Manrope, fontWeight = FontWeight.ExtraBold, fontSize = 42.sp, lineHeight = 46.sp, letterSpacing = (-1).sp),
    displaySmall = TextStyle(fontFamily = Manrope, fontWeight = FontWeight.ExtraBold, fontSize = 32.sp, lineHeight = 36.sp, letterSpacing = (-0.5).sp),
    headlineLarge = TextStyle(fontFamily = Cinzel, fontWeight = FontWeight.Bold, fontSize = 28.sp, lineHeight = 34.sp, letterSpacing = 0.5.sp),
    headlineMedium = TextStyle(fontFamily = Cinzel, fontWeight = FontWeight.Bold, fontSize = 23.sp, lineHeight = 29.sp, letterSpacing = 0.4.sp),
    headlineSmall = TextStyle(fontFamily = Cinzel, fontWeight = FontWeight.Bold, fontSize = 19.sp, lineHeight = 25.sp, letterSpacing = 0.3.sp),
    titleLarge = TextStyle(fontFamily = Manrope, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp, lineHeight = 26.sp),
    titleMedium = TextStyle(fontFamily = Manrope, fontWeight = FontWeight.Bold, fontSize = 16.sp, lineHeight = 22.sp),
    titleSmall = TextStyle(fontFamily = Manrope, fontWeight = FontWeight.Bold, fontSize = 14.sp, lineHeight = 20.sp),
    bodyLarge = TextStyle(fontFamily = Manrope, fontWeight = FontWeight.Medium, fontSize = 16.sp, lineHeight = 23.sp),
    bodyMedium = TextStyle(fontFamily = Manrope, fontWeight = FontWeight.Medium, fontSize = 14.sp, lineHeight = 20.sp),
    bodySmall = TextStyle(fontFamily = Manrope, fontWeight = FontWeight.Medium, fontSize = 12.sp, lineHeight = 17.sp),
    labelLarge = TextStyle(fontFamily = Manrope, fontWeight = FontWeight.Bold, fontSize = 14.sp, lineHeight = 18.sp, letterSpacing = 0.2.sp, lineHeightStyle = tight),
    labelMedium = TextStyle(fontFamily = Manrope, fontWeight = FontWeight.Bold, fontSize = 12.sp, lineHeight = 16.sp, letterSpacing = 0.3.sp, lineHeightStyle = tight),
    labelSmall = TextStyle(fontFamily = Manrope, fontWeight = FontWeight.Bold, fontSize = 11.sp, lineHeight = 14.sp, letterSpacing = 0.6.sp, lineHeightStyle = tight),
)

/** Small all-caps "eyebrow" label used above section titles. */
val EyebrowStyle = TextStyle(fontFamily = Manrope, fontWeight = FontWeight.ExtraBold, fontSize = 11.sp, letterSpacing = 1.6.sp)

/** 3.0: monumental display type for screen titles and great moments (use with metalBrush()). */
val MonumentalStyle = TextStyle(fontFamily = Cinzel, fontWeight = FontWeight.ExtraBold, fontSize = 30.sp, lineHeight = 36.sp, letterSpacing = 1.2.sp)

/** 3.0: engraved numerals (levels, XP, stats). */
val NumeralStyle = TextStyle(fontFamily = Cinzel, fontWeight = FontWeight.Bold, fontSize = 22.sp, lineHeight = 26.sp, letterSpacing = 0.5.sp)

/** 3.0: label of gilded primary buttons (Cinzel's small capitals). */
val ButtonStyle = TextStyle(fontFamily = Cinzel, fontWeight = FontWeight.Bold, fontSize = 15.sp, lineHeight = 19.sp, letterSpacing = 0.7.sp, lineHeightStyle = tight)

/** 3.0: title of detail screens. */
val DetailTitleStyle = TextStyle(fontFamily = Cinzel, fontWeight = FontWeight.Bold, fontSize = 20.sp, lineHeight = 25.sp, letterSpacing = 0.4.sp)

/** 3.0: engraved small-caps eyebrow above section and screen titles. */
val EngravedEyebrowStyle = TextStyle(fontFamily = Cinzel, fontWeight = FontWeight.Bold, fontSize = 12.sp, lineHeight = 15.sp, letterSpacing = 2.sp, lineHeightStyle = tight)

@Immutable
data class UiPrefs(
    val animations: Boolean = true,
    val particles: Boolean = true,
    val haptics: Boolean = true,
    val bridging: Boolean = true,
    val stateIcons: Boolean = true,
    val leftHanded: Boolean = false,
    val sounds: Boolean = false,
)

val LocalUiPrefs = staticCompositionLocalOf { UiPrefs() }

object Rt {
    val colors: RtColors
        @Composable @ReadOnlyComposable get() = LocalRtColors.current
    val prefs: UiPrefs
        @Composable @ReadOnlyComposable get() = LocalUiPrefs.current
    /** The effective visual budget (quality level, battery saver, system animation setting). */
    val fx: hu.voxbenedicta.repertoire.ui.cosmos.Fx
        @Composable @ReadOnlyComposable get() = hu.voxbenedicta.repertoire.ui.cosmos.LocalFx.current
    /** The active visual world (palette, scene, ornament, metal, motion). */
    val world: hu.voxbenedicta.repertoire.ui.cosmos.WorldStyle
        @Composable @ReadOnlyComposable get() = hu.voxbenedicta.repertoire.ui.cosmos.LocalWorld.current
}

private fun RtColors.toScheme(): ColorScheme = if (isDark) {
    darkColorScheme(
        primary = gold, onPrimary = onAccent, primaryContainer = surfaceHighest, onPrimaryContainer = gold,
        secondary = teal, onSecondary = onAccent, secondaryContainer = surfaceHighest, onSecondaryContainer = teal,
        tertiary = violet, onTertiary = onAccent,
        background = background, onBackground = textPrimary,
        surface = surface, onSurface = textPrimary, surfaceVariant = surfaceRaised, onSurfaceVariant = textSecondary,
        surfaceContainerLowest = backgroundDeep, surfaceContainerLow = surface, surfaceContainer = surfaceRaised,
        surfaceContainerHigh = surfaceHighest, surfaceContainerHighest = surfaceHighest,
        outline = outlineStrong, outlineVariant = outline, error = danger, onError = onAccent,
        inverseSurface = textPrimary, inverseOnSurface = background, scrim = backgroundDeep,
    )
} else {
    lightColorScheme(
        primary = gold, onPrimary = onAccent, primaryContainer = surfaceHighest, onPrimaryContainer = goldDeep,
        secondary = teal, onSecondary = onAccent, secondaryContainer = surfaceHighest, onSecondaryContainer = teal,
        tertiary = violet, onTertiary = onAccent,
        background = background, onBackground = textPrimary,
        surface = surface, onSurface = textPrimary, surfaceVariant = surfaceRaised, onSurfaceVariant = textSecondary,
        surfaceContainerLowest = surface, surfaceContainerLow = surface, surfaceContainer = surfaceRaised,
        surfaceContainerHigh = surfaceHighest, surfaceContainerHighest = surfaceHighest,
        outline = outlineStrong, outlineVariant = outline, error = danger, onError = onAccent,
        inverseSurface = textPrimary, inverseOnSurface = background, scrim = textPrimary,
    )
}

@Composable
fun isAppDark(mode: ThemeMode): Boolean = when (mode) {
    ThemeMode.SYSTEM -> isSystemInDarkTheme()
    ThemeMode.DARK -> true
    ThemeMode.LIGHT -> false
}

@Composable
fun RepertoireTheme(
    settings: AppSettings = AppSettings(),
    content: @Composable () -> Unit,
) {
    val theme = hu.voxbenedicta.repertoire.domain.engage.Unlockable.parse(hu.voxbenedicta.repertoire.domain.engage.UnlockKind.THEME, settings.themeKey)
    val world = hu.voxbenedicta.repertoire.ui.cosmos.Worlds.of(theme)
    val dark = isAppDark(settings.themeMode)
    val colors = if (dark) world.dark else world.light()
    val context = androidx.compose.ui.platform.LocalContext.current
    val powerSave = hu.voxbenedicta.repertoire.ui.cosmos.rememberPowerSave()
    val systemNoMotion = androidx.compose.runtime.remember(context) { hu.voxbenedicta.repertoire.ui.cosmos.systemAnimationsOff(context) }
    val fx = hu.voxbenedicta.repertoire.ui.cosmos.Fx.resolve(settings, systemNoMotion, powerSave)
    val density = LocalDensity.current
    val scaled = Density(density.density, density.fontScale * settings.textScale)
    val prefs = UiPrefs(
        // One-shot transitions stay (unless switched off); continuous loops follow Rt.fx.motion.
        animations = settings.animationsEnabled && !systemNoMotion && !settings.reducedMotion,
        particles = fx.particles > 0,
        haptics = settings.hapticsEnabled,
        bridging = settings.bridgingEnabled,
        stateIcons = settings.stateIconsEnabled,
        leftHanded = settings.leftHanded,
        sounds = settings.soundsEnabled,
    )
    val parallax = androidx.compose.runtime.remember { hu.voxbenedicta.repertoire.ui.cosmos.Parallax() }
    CompositionLocalProvider(
        LocalRtColors provides colors,
        LocalUiPrefs provides prefs,
        LocalDensity provides scaled,
        hu.voxbenedicta.repertoire.ui.cosmos.LocalWorld provides world,
        hu.voxbenedicta.repertoire.ui.cosmos.LocalFx provides fx,
        hu.voxbenedicta.repertoire.ui.cosmos.LocalParallax provides parallax,
    ) {
        hu.voxbenedicta.repertoire.ui.cosmos.CosmicClockProvider(fx) {
            MaterialTheme(colorScheme = colors.toScheme(), typography = RtTypography, content = content)
        }
    }
}
