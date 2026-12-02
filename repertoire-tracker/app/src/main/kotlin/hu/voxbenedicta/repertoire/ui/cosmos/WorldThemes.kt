package hu.voxbenedicta.repertoire.ui.cosmos

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import hu.voxbenedicta.repertoire.domain.engage.Unlockable
import hu.voxbenedicta.repertoire.ui.theme.DarkRtColors
import hu.voxbenedicta.repertoire.ui.theme.LightRtColors
import hu.voxbenedicta.repertoire.ui.theme.RtColors
import hu.voxbenedicta.repertoire.ui.theme.readableOn

/** The painted scene behind every screen of a world. */
enum class SceneKind { ARCHIVE, OBSERVATORY, FOREST, SYMPHONY, MANUSCRIPT, CATHEDRAL, SACRED }

/** The living atmosphere of a world. */
enum class ParticleKind { STARDUST, METEORS, FIREFLIES, NEBULA_SPARKS, INK, GOLD_DUST, LIGHT_MOTES }

/** The corner and edge ornament of panels, frames and dividers. */
enum class OrnamentKind { STAR_FILIGREE, BRASS, VINE, ORBIT, INK_FLOURISH, GOTHIC, LANCET }

/**
 * A complete visual world: palette, sky, nebula, scene, atmosphere, ornament, metal and
 * the character of its motion. Semantic colours (bar states, bridges) never change between
 * worlds, so the meaning of every colour stays the same everywhere.
 */
@Immutable
data class WorldStyle(
    val theme: Unlockable,
    val dark: RtColors,
    /** Sky gradient from top to bottom (dark mode). */
    val sky: List<Color>,
    /** Procedural nebula colours, from faint to bright. */
    val nebula: List<Color>,
    /** Metallic gradient stops (light → dark) for gilded borders and titles. */
    val metal: List<Color>,
    val scene: SceneKind,
    val particles: ParticleKind,
    val ornament: OrnamentKind,
    /** Colour of the scene silhouettes and their lights. */
    val silhouette: Color,
    val sceneLight: Color,
    /** Speed multiplier of ambient motion (1 = default). */
    val tempo: Float,
    val starDensity: Float,
    val lightRays: Boolean,
    val seed: Int,
) {
    /** A light-mode version: parchment-bright surfaces tinted by the world's accents. */
    fun light(): RtColors {
        val base = LightRtColors
        val tint = dark.gold
        fun mix(c: Color, f: Float) = lerp(c, tint, f)
        val background = mix(base.background, 0.05f)
        val surface = mix(base.surface, 0.02f)
        val surfaceRaised = mix(base.surfaceRaised, 0.04f)
        val surfaceHighest = mix(base.surfaceHighest, 0.06f)
        // Accents are also text colours (eyebrows, labels, links): at least 4.5:1 on every surface.
        val grounds = listOf(background, surface, surfaceRaised, surfaceHighest)
        return base.copy(
            background = background,
            backgroundDeep = mix(base.backgroundDeep, 0.07f),
            surface = surface,
            surfaceRaised = surfaceRaised,
            surfaceHighest = surfaceHighest,
            outline = mix(base.outline, 0.12f),
            outlineStrong = mix(base.outlineStrong, 0.18f),
            textSecondary = base.textSecondary.readableOn(grounds),
            textTertiary = base.textTertiary.readableOn(grounds),
            gold = lerp(dark.goldDeep, Color.Black, 0.18f).readableOn(grounds),
            goldDeep = lerp(dark.goldDeep, Color.Black, 0.38f).readableOn(grounds),
            teal = lerp(dark.teal, Color.Black, 0.42f).readableOn(grounds),
            violet = lerp(dark.violet, Color.Black, 0.38f).readableOn(grounds),
            violetDeep = lerp(dark.violetDeep, Color.Black, 0.3f),
            worldAccent = dark.worldAccent,
        )
    }

    val metalLight: List<Color> get() = metal.map { lerp(it, Color.Black, 0.35f) }
}

private fun palette(
    bg: Long, deep: Long, surface: Long, raised: Long, highest: Long, outline: Long, outlineStrong: Long,
    text: Long, text2: Long, text3: Long, gold: Long, goldDeep: Long, teal: Long, violet: Long, violetDeep: Long, accent: Long,
): RtColors = DarkRtColors.copy(
    background = Color(bg), backgroundDeep = Color(deep), surface = Color(surface), surfaceRaised = Color(raised),
    surfaceHighest = Color(highest), outline = Color(outline), outlineStrong = Color(outlineStrong),
    textPrimary = Color(text), textSecondary = Color(text2),
    // Hints and captions are text too: lifted just enough to stay readable on every surface.
    textTertiary = Color(text3).readableOn(listOf(Color(bg), Color(surface), Color(raised))),
    gold = Color(gold), goldDeep = Color(goldDeep), teal = Color(teal), violet = Color(violet), violetDeep = Color(violetDeep),
    worldAccent = Color(accent),
)

object Worlds {
    val CELESTIAL_ARCHIVE = WorldStyle(
        theme = Unlockable.THEME_CELESTIAL_ARCHIVE,
        dark = palette(
            0xFF070B16, 0xFF03050B, 0xFF0D1322, 0xFF131B2F, 0xFF1B2540, 0xFF27345A, 0xFF3A4C78,
            0xFFECF1FA, 0xFFA9B6CE, 0xFF6F7C98, 0xFFF2C14E, 0xFFB9821A, 0xFF2DD4BF, 0xFFA78BFA, 0xFF6D5BFF, 0xFF2DD4BF,
        ),
        sky = listOf(Color(0xFF0A1226), Color(0xFF060A17), Color(0xFF03050B)),
        nebula = listOf(Color(0xFF123C4A), Color(0xFF1F2E6E), Color(0xFF2B7A86), Color(0xFFC9A24A)),
        metal = listOf(Color(0xFFFFF3C4), Color(0xFFF2C14E), Color(0xFFB07A16), Color(0xFF5E3F0A)),
        scene = SceneKind.ARCHIVE, particles = ParticleKind.STARDUST, ornament = OrnamentKind.STAR_FILIGREE,
        silhouette = Color(0xFF060A16), sceneLight = Color(0xFFF2C14E),
        tempo = 1f, starDensity = 1f, lightRays = true, seed = 11,
    )

    val MIDNIGHT_OBSERVATORY = WorldStyle(
        theme = Unlockable.THEME_MIDNIGHT_OBSERVATORY,
        dark = palette(
            0xFF050914, 0xFF020409, 0xFF0B1123, 0xFF111933, 0xFF192446, 0xFF22305A, 0xFF33466F,
            0xFFE8EEFB, 0xFFA4B2CE, 0xFF6A7898, 0xFFD9B26A, 0xFF9C7633, 0xFF7DD3FC, 0xFF93A5FF, 0xFF5B6CFF, 0xFF3B5BFF,
        ),
        sky = listOf(Color(0xFF0B1433), Color(0xFF060B1E), Color(0xFF020409)),
        nebula = listOf(Color(0xFF0E1A44), Color(0xFF172A6B), Color(0xFF1B4A7A), Color(0xFF6B7CC9)),
        metal = listOf(Color(0xFFF6E3B4), Color(0xFFD9B26A), Color(0xFF8E6A2E), Color(0xFF4A3414)),
        scene = SceneKind.OBSERVATORY, particles = ParticleKind.METEORS, ornament = OrnamentKind.BRASS,
        silhouette = Color(0xFF03060F), sceneLight = Color(0xFFD9B26A),
        tempo = 0.7f, starDensity = 1.35f, lightRays = false, seed = 23,
    )

    val ENCHANTED_FOREST = WorldStyle(
        theme = Unlockable.THEME_ENCHANTED_FOREST,
        dark = palette(
            0xFF06100C, 0xFF030806, 0xFF0B1912, 0xFF11231A, 0xFF183125, 0xFF223F2F, 0xFF31573F,
            0xFFE8F3EC, 0xFFA7C2B2, 0xFF6D8A79, 0xFFE8C766, 0xFFA8862A, 0xFF5EEAD4, 0xFFB5A3FF, 0xFF7D6BFF, 0xFF5EEAD4,
        ),
        sky = listOf(Color(0xFF0D2420), Color(0xFF081510), Color(0xFF030806)),
        nebula = listOf(Color(0xFF0F2E24), Color(0xFF1E5A46), Color(0xFF2F7A62), Color(0xFFB9C77A)),
        metal = listOf(Color(0xFFF4F1C4), Color(0xFFD7C27A), Color(0xFF8A7A35), Color(0xFF3E3A16)),
        scene = SceneKind.FOREST, particles = ParticleKind.FIREFLIES, ornament = OrnamentKind.VINE,
        silhouette = Color(0xFF020705), sceneLight = Color(0xFFD9F27A),
        tempo = 0.85f, starDensity = 0.55f, lightRays = true, seed = 37,
    )

    val COSMIC_SYMPHONY = WorldStyle(
        theme = Unlockable.THEME_COSMIC_SYMPHONY,
        dark = palette(
            0xFF0A0617, 0xFF05030C, 0xFF130C25, 0xFF1B1233, 0xFF261946, 0xFF35245E, 0xFF4C3584,
            0xFFF3EDFF, 0xFFBDB2DA, 0xFF7E739F, 0xFFFFC857, 0xFFD08A1A, 0xFF22E3F2, 0xFFD58CFF, 0xFF9B5CFF, 0xFFD946EF,
        ),
        sky = listOf(Color(0xFF140A2E), Color(0xFF0A0619), Color(0xFF05030C)),
        nebula = listOf(Color(0xFF3A0F5A), Color(0xFF8B2BB5), Color(0xFF1FA3C9), Color(0xFFFF6FA8)),
        metal = listOf(Color(0xFFFFEBD1), Color(0xFFFFB86B), Color(0xFFC9608F), Color(0xFF5A2A6B)),
        scene = SceneKind.SYMPHONY, particles = ParticleKind.NEBULA_SPARKS, ornament = OrnamentKind.ORBIT,
        silhouette = Color(0xFF05030C), sceneLight = Color(0xFFFF9BD9),
        tempo = 1.15f, starDensity = 1.25f, lightRays = false, seed = 41,
    )

    val ARCANE_MANUSCRIPT = WorldStyle(
        theme = Unlockable.THEME_ARCANE_MANUSCRIPT,
        dark = palette(
            0xFF120D08, 0xFF080604, 0xFF1A130C, 0xFF231A11, 0xFF302418, 0xFF473522, 0xFF6B5236,
            0xFFF5EAD6, 0xFFCBB89A, 0xFF8E7C62, 0xFFE6B65A, 0xFFA6772A, 0xFF6FC7B8, 0xFFB79CFF, 0xFF8466F0, 0xFF9C7BFF,
        ),
        sky = listOf(Color(0xFF1E150C), Color(0xFF120D08), Color(0xFF080604)),
        nebula = listOf(Color(0xFF2A1A0C), Color(0xFF4A2F14), Color(0xFF2A2A5A), Color(0xFFB98A3A)),
        metal = listOf(Color(0xFFFFF0C8), Color(0xFFE6B65A), Color(0xFF9C6B22), Color(0xFF4A300C)),
        scene = SceneKind.MANUSCRIPT, particles = ParticleKind.INK, ornament = OrnamentKind.INK_FLOURISH,
        silhouette = Color(0xFF070503), sceneLight = Color(0xFFB79CFF),
        tempo = 0.75f, starDensity = 0.3f, lightRays = false, seed = 53,
    )

    val GOLDEN_CATHEDRAL = WorldStyle(
        theme = Unlockable.THEME_GOLDEN_CATHEDRAL,
        dark = palette(
            0xFF0F0A06, 0xFF070403, 0xFF19110A, 0xFF22180F, 0xFF2E2115, 0xFF4A3520, 0xFF6E5030,
            0xFFFAF0DC, 0xFFD2BF9B, 0xFF91805F, 0xFFFFCF5C, 0xFFC48A1A, 0xFF7FE3C8, 0xFFD2A8FF, 0xFFA37BFF, 0xFFFFB347,
        ),
        sky = listOf(Color(0xFF24160A), Color(0xFF120B05), Color(0xFF070403)),
        nebula = listOf(Color(0xFF3A2208), Color(0xFF6B3F0A), Color(0xFF9A6A1A), Color(0xFFFFD27A)),
        metal = listOf(Color(0xFFFFF8D6), Color(0xFFFFD66B), Color(0xFFD49A22), Color(0xFF7A5208)),
        scene = SceneKind.CATHEDRAL, particles = ParticleKind.GOLD_DUST, ornament = OrnamentKind.GOTHIC,
        silhouette = Color(0xFF060402), sceneLight = Color(0xFFFFD27A),
        tempo = 0.6f, starDensity = 0.25f, lightRays = true, seed = 67,
    )

    val SACRED_RESONANCE = WorldStyle(
        theme = Unlockable.THEME_SACRED_RESONANCE,
        dark = palette(
            0xFF0B0712, 0xFF050309, 0xFF140C1C, 0xFF1D1327, 0xFF291B36, 0xFF3C2850, 0xFF573A72,
            0xFFF5EDF9, 0xFFC7B4D7, 0xFF8A7A9C, 0xFFF5C86A, 0xFFB98A2E, 0xFF4FD1E8, 0xFFE879F9, 0xFFB14CF0, 0xFFE11D48,
        ),
        sky = listOf(Color(0xFF1A0A1E), Color(0xFF0D0614), Color(0xFF050309)),
        nebula = listOf(Color(0xFF3A0E2A), Color(0xFF6B1A3A), Color(0xFF1A2A7A), Color(0xFFF5C86A)),
        metal = listOf(Color(0xFFFFF4D9), Color(0xFFF5C86A), Color(0xFFB5852B), Color(0xFF5E3F12)),
        scene = SceneKind.SACRED, particles = ParticleKind.LIGHT_MOTES, ornament = OrnamentKind.LANCET,
        silhouette = Color(0xFF040208), sceneLight = Color(0xFFF5C86A),
        tempo = 0.65f, starDensity = 0.35f, lightRays = true, seed = 79,
    )

    val ALL = listOf(CELESTIAL_ARCHIVE, MIDNIGHT_OBSERVATORY, ENCHANTED_FOREST, COSMIC_SYMPHONY, ARCANE_MANUSCRIPT, GOLDEN_CATHEDRAL, SACRED_RESONANCE)

    fun of(theme: Unlockable): WorldStyle = ALL.firstOrNull { it.theme == theme } ?: CELESTIAL_ARCHIVE
}

val LocalWorld = staticCompositionLocalOf { Worlds.CELESTIAL_ARCHIVE }
