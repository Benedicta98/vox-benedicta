package hu.voxbenedicta.repertoire.domain.settings

import hu.voxbenedicta.repertoire.domain.xp.XpRules
import kotlinx.serialization.Serializable

enum class ThemeMode { SYSTEM, DARK, LIGHT }

enum class AppLanguage(val tag: String?) { SYSTEM(null), HUNGARIAN("hu"), ENGLISH("en") }

/** How bars flow on the map: like lines of a score, or a winding game path. */
enum class MapLayout { ROWS, SNAKE }

enum class TileSize(val dp: Int) { SMALL(26), MEDIUM(34), LARGE(46) }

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
) {
    companion object {
        val TEXT_SCALES = listOf(1f, 1.15f, 1.3f)
    }
}
