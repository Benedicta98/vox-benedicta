package hu.voxbenedicta.lifequest.domain.settings

import hu.voxbenedicta.lifequest.domain.xp.XpRules
import kotlinx.serialization.Serializable

enum class ThemeMode { SYSTEM, DARK, LIGHT }

enum class AppLanguage(val tag: String?) { SYSTEM(null), HUNGARIAN("hu"), ENGLISH("en") }

@Serializable
data class NotificationSettings(
    val enabled: Boolean = false,
    val habitReminders: Boolean = true,
    val dailyNudge: Boolean = true,
    val dailyNudgeMinute: Int = 18 * 60,
    val activeQuestNudge: Boolean = true,
    val milestoneNudge: Boolean = true,
)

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
) {
    companion object {
        val TEXT_SCALES = listOf(1f, 1.15f, 1.3f)
    }
}
