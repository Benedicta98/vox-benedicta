package hu.voxbenedicta.repertoire.domain.settings

import hu.voxbenedicta.repertoire.domain.xp.XpRules
import kotlinx.serialization.Serializable

enum class ThemeMode { SYSTEM, DARK, LIGHT }

enum class AppLanguage(val tag: String?) { SYSTEM(null), HUNGARIAN("hu"), ENGLISH("en") }

/** How bars flow on the map: like lines of a score, or a winding game path. */
enum class MapLayout { ROWS, SNAKE }

enum class TileSize(val dp: Int) { SMALL(26), MEDIUM(34), LARGE(46) }

/** Intensity of the visual effects (backgrounds, particles, light, card shimmer). */
enum class VisualQuality { CINEMATIC, BALANCED, CALM }

/** What the Flow mode clock shows: accumulated time by default, never a demand. */
enum class FlowTimerMode { ELAPSED, REMAINING, HIDDEN }

/**
 * Optional, rare and gentle notifications. Everything is off by default; the musician
 * decides how often (at most [maxPerWeek]), when, and which kinds.
 */
@Serializable
data class NotificationSettings(
    val enabled: Boolean = false,
    val maxPerWeek: Int = 2,
    /** Preferred time of day, minutes after midnight. */
    val minuteOfDay: Int = 18 * 60,
    val quietStart: Int = 22 * 60,
    val quietEnd: Int = 8 * 60,
    val discovery: Boolean = true,
    val favorite: Boolean = true,
    val milestone: Boolean = true,
    val progress: Boolean = true,
    val adventure: Boolean = true,
) {
    fun sanitized(): NotificationSettings = copy(
        maxPerWeek = maxPerWeek.coerceIn(1, 7),
        minuteOfDay = minuteOfDay.coerceIn(0, 24 * 60 - 1),
        quietStart = quietStart.coerceIn(0, 24 * 60 - 1),
        quietEnd = quietEnd.coerceIn(0, 24 * 60 - 1),
    )

    /** True when [minute] (of day) falls in the quiet period (which may wrap midnight). */
    fun isQuiet(minute: Int): Boolean = when {
        quietStart == quietEnd -> false
        quietStart < quietEnd -> minute in quietStart until quietEnd
        else -> minute >= quietStart || minute < quietEnd
    }

    val anyKind: Boolean get() = discovery || favorite || milestone || progress || adventure

    companion object {
        val FREQUENCIES = listOf(1, 2, 3, 5, 7)
    }
}

@Serializable
data class AppSettings(
    val themeMode: ThemeMode = ThemeMode.DARK,
    val language: AppLanguage = AppLanguage.SYSTEM,
    val animationsEnabled: Boolean = true,
    val particlesEnabled: Boolean = true,
    val hapticsEnabled: Boolean = true,
    val bridgingEnabled: Boolean = true,
    val stateIconsEnabled: Boolean = true,
    val mapLayout: MapLayout = MapLayout.ROWS,
    val tileSize: TileSize = TileSize.MEDIUM,
    val textScale: Float = 1f,
    val xpRules: XpRules = XpRules(),
    val autoStartTimer: Boolean = true,
    val leftHanded: Boolean = false,
    val autoBackupEnabled: Boolean = true,
    // ---- 2.0: motivation engine (all optional) ----
    val soundsEnabled: Boolean = false,
    /** Learn from accepted / set-aside suggestions and from self-reported enjoyment. */
    val personalizedRecs: Boolean = true,
    /** Show "why this?" reasons on suggestion cards. */
    val showRecReasons: Boolean = true,
    val flowTimerMode: FlowTimerMode = FlowTimerMode.ELAPSED,
    /** Only used when the musician chooses the "remaining time" clock. */
    val flowMinutes: Int = 20,
    /** Offer the optional reflection on the session reward screen. */
    val reflectionPrompt: Boolean = true,
    /** Show the optional experience analytics in Statistics. */
    val analyticsEnabled: Boolean = true,
    /** Show "progress memory" cards now and then. */
    val memoriesEnabled: Boolean = true,
    val notifications: NotificationSettings = NotificationSettings(),
    val frameKey: String = "classic",
    val themeKey: String = "celestial_archive",
    // ---- 3.0: visual experience ----
    /** How much of the spectacle is drawn: everything, a lighter version, or calm and static. */
    val visualQuality: VisualQuality = VisualQuality.CINEMATIC,
    /** Depth layers move gently with scrolling. */
    val parallaxEnabled: Boolean = true,
    /** Switch to the calm visuals automatically while the system battery saver is on. */
    val reduceOnBatterySaver: Boolean = true,
    // ---- 3.0: Music Discovery ----
    /** Allow live searches on IMSLP (only search terms and work titles are sent to imslp.org). */
    val onlineCatalog: Boolean = true,
    /** The musician's own technical level on the 1–15 IMSLP organ scale; null = learned from the repertoire. */
    val discoveryLevel: Int? = null,
    // ---- 4.0: goals & practice ----
    /** Daily practice goal in minutes; null = none. Missing a goal never costs anything. */
    val dailyGoalMinutes: Int? = 15,
    /** Practice days per week; null = none. */
    val weeklyGoalDays: Int? = 4,
    /** Include the slow two-note transition steps in chaining practice. */
    val chainTwoNotes: Boolean = true,
) {
    companion object {
        val TEXT_SCALES = listOf(1f, 1.15f, 1.3f)
    }
}
