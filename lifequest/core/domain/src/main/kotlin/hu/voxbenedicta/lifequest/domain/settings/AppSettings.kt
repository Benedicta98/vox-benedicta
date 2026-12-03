package hu.voxbenedicta.lifequest.domain.settings

import hu.voxbenedicta.lifequest.domain.xp.XpRules
import kotlinx.serialization.Serializable

enum class ThemeMode { SYSTEM, DARK, LIGHT }

/** 3.0: how much of the spectacle is drawn. */
enum class VisualQuality { CINEMATIC, BALANCED, CALM }

enum class AppLanguage(val tag: String?) { SYSTEM(null), HUNGARIAN("hu"), ENGLISH("en") }

/** What the Flow mode clock shows: accumulated time by default, never a demand. */
enum class FlowTimerMode { ELAPSED, REMAINING, HIDDEN }

/**
 * Optional, rare and gentle notifications. Everything is off by default. Habit reminders are
 * the ones the user set on a habit; invitations (daily, quest, milestone, discovery) share a
 * weekly budget of at most [maxPerWeek]. Nothing is sent in the quiet period.
 */
@Serializable
data class NotificationSettings(
    val enabled: Boolean = false,
    val habitReminders: Boolean = true,
    val dailyNudge: Boolean = true,
    val dailyNudgeMinute: Int = 18 * 60,
    val activeQuestNudge: Boolean = true,
    val milestoneNudge: Boolean = true,
    // ---- 2.0 ----
    val discoveryNudge: Boolean = true,
    val maxPerWeek: Int = 2,
    val quietStart: Int = 22 * 60,
    val quietEnd: Int = 8 * 60,
) {
    fun sanitized(): NotificationSettings = copy(
        maxPerWeek = maxPerWeek.coerceIn(1, 7),
        dailyNudgeMinute = dailyNudgeMinute.coerceIn(0, 24 * 60 - 1),
        quietStart = quietStart.coerceIn(0, 24 * 60 - 1),
        quietEnd = quietEnd.coerceIn(0, 24 * 60 - 1),
    )

    /** True when [minute] (of day) falls in the quiet period (which may wrap midnight). */
    fun isQuiet(minute: Int): Boolean = when {
        quietStart == quietEnd -> false
        quietStart < quietEnd -> minute in quietStart until quietEnd
        else -> minute >= quietStart || minute < quietEnd
    }

    val anyInvitation: Boolean get() = dailyNudge || activeQuestNudge || milestoneNudge || discoveryNudge

    companion object {
        val FREQUENCIES = listOf(1, 2, 3, 5, 7)
    }
}

@Serializable
data class AppSettings(
    val themeMode: ThemeMode = ThemeMode.DARK,
    val language: AppLanguage = AppLanguage.SYSTEM,
    val textScale: Float = 1f,
    val animationsEnabled: Boolean = true,
    val particlesEnabled: Boolean = true,
    val hapticsEnabled: Boolean = true,
    val soundsEnabled: Boolean = false,
    val leftHanded: Boolean = false,
    val autoBackupEnabled: Boolean = true,
    val xpRules: XpRules = XpRules(),
    val notifications: NotificationSettings = NotificationSettings(),
    // ---- 2.0: motivation engine (all optional) ----
    /** Learn from accepted / set-aside suggestions and from self-reported enjoyment. */
    val personalizedRecs: Boolean = true,
    /** Show "why this?" reasons on suggestion cards. */
    val showRecReasons: Boolean = true,
    val flowTimerMode: FlowTimerMode = FlowTimerMode.ELAPSED,
    /** Only used when the user chooses the "remaining time" clock. */
    val flowMinutes: Int = 25,
    /** Offer the optional reflection on the session reward screen. */
    val reflectionPrompt: Boolean = true,
    /** Show the optional experience analytics in Statistics. */
    val analyticsEnabled: Boolean = true,
    /** Show "progress memory" cards now and then. */
    val memoriesEnabled: Boolean = true,
    val frameKey: String = "classic",
    val themeKey: String = "midnight",
    // ---- 3.0: visual experience ----
    /** Everything, a lighter version, or calm and static. */
    val visualQuality: VisualQuality = VisualQuality.CINEMATIC,
    /** Depth layers move gently with scrolling. */
    val parallaxEnabled: Boolean = true,
    /** Switch to the calm visuals automatically while the battery saver is on. */
    val reduceOnBatterySaver: Boolean = true,
    // ---- 3.0: regeneration ----
    /** The quest chosen in the evening as tomorrow's first step, and the day it is meant for. */
    val tomorrowQuestId: Long? = null,
    val tomorrowDay: Long? = null,
) {
    companion object {
        val TEXT_SCALES = listOf(1f, 1.15f, 1.3f)
    }
}
