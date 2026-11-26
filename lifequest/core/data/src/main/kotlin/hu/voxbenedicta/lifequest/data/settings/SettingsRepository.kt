package hu.voxbenedicta.lifequest.data.settings

import android.content.Context
import android.content.SharedPreferences
import androidx.core.content.edit
import hu.voxbenedicta.lifequest.domain.settings.AppLanguage
import hu.voxbenedicta.lifequest.domain.settings.AppSettings
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.json.Json

/** Settings as one JSON document in SharedPreferences (synchronous read for theme / language at startup). */
class SettingsRepository(private val prefs: SharedPreferences) {
    constructor(context: Context) : this(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE))

    private val state = MutableStateFlow(read())
    val settings: StateFlow<AppSettings> = state.asStateFlow()
    val current: AppSettings get() = state.value

    fun update(transform: (AppSettings) -> AppSettings) {
        val next = transform(state.value).let { it.copy(xpRules = it.xpRules.sanitized(), textScale = it.textScale.coerceIn(0.85f, 1.5f)) }
        prefs.edit { putString(KEY, json.encodeToString(AppSettings.serializer(), next)); putString(KEY_LANG, next.language.name) }
        state.value = next
    }

    fun replace(s: AppSettings) = update { s }

    fun getLong(key: String, default: Long = 0) = prefs.getLong("meta.$key", default)
    fun putLong(key: String, value: Long) = prefs.edit { putLong("meta.$key", value) }
    fun getString(key: String): String? = prefs.getString("meta.$key", null)
    fun putString(key: String, value: String?) = prefs.edit { if (value == null) remove("meta.$key") else putString("meta.$key", value) }
    fun getBoolean(key: String) = prefs.getBoolean("meta.$key", false)
    fun putBoolean(key: String, value: Boolean) = prefs.edit { putBoolean("meta.$key", value) }

    private fun read(): AppSettings = prefs.getString(KEY, null)?.let {
        runCatching { json.decodeFromString(AppSettings.serializer(), it) }.getOrNull()
    } ?: AppSettings()

    companion object {
        const val PREFS = "lifequest_settings"
        private const val KEY = "settings.json"
        private const val KEY_LANG = "language"
        private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }

        fun readLanguage(context: Context): AppLanguage {
            val name = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_LANG, null)
            return AppLanguage.entries.firstOrNull { it.name == name } ?: AppLanguage.SYSTEM
        }
    }
}
