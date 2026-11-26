package hu.voxbenedicta.repertoire.util

import android.content.Context
import android.content.res.Configuration
import android.os.LocaleList
import hu.voxbenedicta.repertoire.data.settings.SettingsRepository
import java.util.Locale

object LocaleHelper {
    /** Wraps the base context with the language chosen in the app (if any). */
    fun wrap(base: Context): Context {
        val tag = SettingsRepository.readLanguage(base).tag ?: return base
        val locale = Locale.forLanguageTag(tag)
        Locale.setDefault(locale)
        val config = Configuration(base.resources.configuration)
        config.setLocales(LocaleList(locale))
        return base.createConfigurationContext(config)
    }
}
