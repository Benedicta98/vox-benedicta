package hu.voxbenedicta.repertoire.data.settings

import android.content.Context
import android.content.SharedPreferences
import androidx.core.content.edit
import hu.voxbenedicta.repertoire.domain.settings.AppLanguage
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.xp.XpRules
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Settings live in SharedPreferences so they can be read synchronously at startup
 * (theme and language must be known before the first frame).
 */
class SettingsRepository(private val prefs: SharedPreferences) {

    constructor(context: Context) : this(context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE))

    private val state = MutableStateFlow(read())
    val settings: StateFlow<AppSettings> = state.asStateFlow()
    val current: AppSettings get() = state.value

    fun update(transform: (AppSettings) -> AppSettings) {
        val next = transform(state.value).let { it.copy(xpRules = it.xpRules.sanitized()) }
        write(next)
        state.value = next
    }

    fun replace(settings: AppSettings) = update { settings }

    /** Small key/value store for app bookkeeping (not user settings). */
    fun getLong(key: String, default: Long = 0L): Long = prefs.getLong("meta.$key", default)
    fun putLong(key: String, value: Long) = prefs.edit { putLong("meta.$key", value) }
    fun getString(key: String): String? = prefs.getString("meta.$key", null)
    fun putString(key: String, value: String?) = prefs.edit {
        if (value == null) remove("meta.$key") else putString("meta.$key", value)
    }

    private inline fun <reified E : Enum<E>> enumOf(key: String, default: E): E =
        prefs.getString(key, null)?.let { name -> enumValues<E>().firstOrNull { it.name == name } } ?: default

    /**
     * Everything (including every setting added after 1.0: worlds, frames, sounds, visual
     * quality, notifications, discovery…) is stored as one JSON value; the individual 1.0 keys
     * are still written so older readers (and `readLanguage`) keep working.
     */
    private fun read(): AppSettings {
        val legacy = readLegacy()
        val stored = prefs.getString(K_JSON, null) ?: return legacy
        return runCatching { json.decodeFromString(AppSettings.serializer(), stored) }
            .map { it.copy(xpRules = it.xpRules.sanitized(), textScale = it.textScale.coerceIn(0.85f, 1.5f), language = legacy.language) }
            .getOrElse { legacy }
    }

    private fun readLegacy(): AppSettings {
        val d = AppSettings()
        val xp = XpRules(
            learningStarted = prefs.getInt(K_XP_START, XpRules.DEFAULT_LEARNING_STARTED),
            learned = prefs.getInt(K_XP_LEARNED, XpRules.DEFAULT_LEARNED),
            stable = prefs.getInt(K_XP_STABLE, XpRules.DEFAULT_STABLE),
            performanceReady = prefs.getInt(K_XP_PERF, XpRules.DEFAULT_PERFORMANCE_READY),
            transitionStable = prefs.getInt(K_XP_TRANSITION, XpRules.DEFAULT_TRANSITION_STABLE),
        ).sanitized()
        return AppSettings(
            themeMode = enumOf(K_THEME, d.themeMode),
            language = enumOf(K_LANGUAGE, d.language),
            animationsEnabled = prefs.getBoolean(K_ANIMATIONS, d.animationsEnabled),
            particlesEnabled = prefs.getBoolean(K_PARTICLES, d.particlesEnabled),
            hapticsEnabled = prefs.getBoolean(K_HAPTICS, d.hapticsEnabled),
            bridgingEnabled = prefs.getBoolean(K_BRIDGING, d.bridgingEnabled),
            stateIconsEnabled = prefs.getBoolean(K_ICONS, d.stateIconsEnabled),
            mapLayout = enumOf(K_LAYOUT, d.mapLayout),
            tileSize = enumOf(K_TILE, d.tileSize),
            textScale = prefs.getFloat(K_TEXT_SCALE, d.textScale).coerceIn(0.85f, 1.5f),
            xpRules = xp,
            autoStartTimer = prefs.getBoolean(K_AUTO_TIMER, d.autoStartTimer),
            leftHanded = prefs.getBoolean(K_LEFT_HANDED, d.leftHanded),
            autoBackupEnabled = prefs.getBoolean(K_AUTO_BACKUP, d.autoBackupEnabled),
        )
    }

    private fun write(s: AppSettings) = prefs.edit {
        putString(K_JSON, json.encodeToString(AppSettings.serializer(), s))
        putString(K_THEME, s.themeMode.name)
        putString(K_LANGUAGE, s.language.name)
        putBoolean(K_ANIMATIONS, s.animationsEnabled)
        putBoolean(K_PARTICLES, s.particlesEnabled)
        putBoolean(K_HAPTICS, s.hapticsEnabled)
        putBoolean(K_BRIDGING, s.bridgingEnabled)
        putBoolean(K_ICONS, s.stateIconsEnabled)
        putString(K_LAYOUT, s.mapLayout.name)
        putString(K_TILE, s.tileSize.name)
        putFloat(K_TEXT_SCALE, s.textScale)
        putInt(K_XP_START, s.xpRules.learningStarted)
        putInt(K_XP_LEARNED, s.xpRules.learned)
        putInt(K_XP_STABLE, s.xpRules.stable)
        putInt(K_XP_PERF, s.xpRules.performanceReady)
        putInt(K_XP_TRANSITION, s.xpRules.transitionStable)
        putBoolean(K_AUTO_TIMER, s.autoStartTimer)
        putBoolean(K_LEFT_HANDED, s.leftHanded)
        putBoolean(K_AUTO_BACKUP, s.autoBackupEnabled)
    }

    companion object {
        const val PREFS_NAME = "settings"
        private const val K_JSON = "settings.json"
        private val json = kotlinx.serialization.json.Json { ignoreUnknownKeys = true; encodeDefaults = true; coerceInputValues = true }
        private const val K_THEME = "theme"
        const val K_LANGUAGE = "language"
        private const val K_ANIMATIONS = "animations"
        private const val K_PARTICLES = "particles"
        private const val K_HAPTICS = "haptics"
        private const val K_BRIDGING = "bridging"
        private const val K_ICONS = "stateIcons"
        private const val K_LAYOUT = "mapLayout"
        private const val K_TILE = "tileSize"
        private const val K_TEXT_SCALE = "textScale"
        private const val K_XP_START = "xp.start"
        private const val K_XP_LEARNED = "xp.learned"
        private const val K_XP_STABLE = "xp.stable"
        private const val K_XP_PERF = "xp.perf"
        private const val K_XP_TRANSITION = "xp.transition"
        private const val K_AUTO_TIMER = "autoTimer"
        private const val K_LEFT_HANDED = "leftHanded"
        private const val K_AUTO_BACKUP = "autoBackup"

        /** Reads only the language, synchronously, for `attachBaseContext`. */
        fun readLanguage(context: Context): AppLanguage {
            val name = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getString(K_LANGUAGE, null)
            return AppLanguage.entries.firstOrNull { it.name == name } ?: AppLanguage.SYSTEM
        }
    }
}
