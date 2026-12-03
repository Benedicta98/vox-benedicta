package hu.voxbenedicta.lifequest.ui.cosmos

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import hu.voxbenedicta.lifequest.domain.engage.Unlockable
import hu.voxbenedicta.lifequest.ui.theme.DarkRtColors
import hu.voxbenedicta.lifequest.ui.theme.LightRtColors
import hu.voxbenedicta.lifequest.ui.theme.RtColors
import hu.voxbenedicta.lifequest.ui.theme.readableOn

/** The painted scene behind every screen of a world. */
enum class SceneKind { ARCHIVE, OBSERVATORY, FOREST, SYMPHONY, MANUSCRIPT, CATHEDRAL, SACRED, ATLANTIS, METROPOLIS, SKY_PALACE, ANCIENT, INFINITE }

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
        theme = Unlockable.THEME_AMETHYST,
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
        theme = Unlockable.THEME_MIDNIGHT,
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
        theme = Unlockable.THEME_FOREST,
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
        theme = Unlockable.THEME_AURORA,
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


    val GOLDEN_CATHEDRAL = WorldStyle(
        theme = Unlockable.THEME_EMBER,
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


    /** Elveszett Atlantisz — a sunken city of domes and columns under drifting light. */
    val LOST_ATLANTIS = WorldStyle(
        theme = Unlockable.THEME_ATLANTIS,
        dark = palette(
            0xFF04121A, 0xFF020A10, 0xFF0A1C26, 0xFF0F2633, 0xFF153343, 0xFF1F4A5C, 0xFF2E6A80,
            0xFFE6F6F8, 0xFF9FC4CC, 0xFF648A94, 0xFFE9D29A, 0xFFA88C4E, 0xFF3EE6D6, 0xFF7FB4FF, 0xFF3E6BCF, 0xFF3EE6D6,
        ),
        sky = listOf(Color(0xFF06303D), Color(0xFF031B25), Color(0xFF010A10)),
        nebula = listOf(Color(0xFF0B3A44), Color(0xFF0F5560), Color(0xFF1C7C86), Color(0xFF7FE3D6)),
        metal = listOf(Color(0xFFFFF6DA), Color(0xFFE9D29A), Color(0xFFA88C4E), Color(0xFF5A4520)),
        scene = SceneKind.ATLANTIS, particles = ParticleKind.LIGHT_MOTES, ornament = OrnamentKind.VINE,
        silhouette = Color(0xFF021016), sceneLight = Color(0xFF7FE3D6),
        tempo = 0.6f, starDensity = 0.45f, lightRays = true, seed = 41,
    )

    /** Futurisztikus Metropolisz — a neon skyline with lights travelling between towers. */
    val METROPOLIS = WorldStyle(
        theme = Unlockable.THEME_METROPOLIS,
        dark = palette(
            0xFF0A0614, 0xFF05030B, 0xFF130C22, 0xFF1A1130, 0xFF24183F, 0xFF34265A, 0xFF4C3A80,
            0xFFF1ECFF, 0xFFB5AAD6, 0xFF7A6F9C, 0xFFFFC36B, 0xFFC07A2A, 0xFF3DF2FF, 0xFFFF5FD2, 0xFF9B2FD1, 0xFFFF5FD2,
        ),
        sky = listOf(Color(0xFF1A0B2E), Color(0xFF0E0620), Color(0xFF05030B)),
        nebula = listOf(Color(0xFF2A0F45), Color(0xFF5B1A78), Color(0xFF1A5A8C), Color(0xFFFF5FD2)),
        metal = listOf(Color(0xFFF4F7FF), Color(0xFFB9C6E0), Color(0xFF6E7C9E), Color(0xFF2E3550)),
        scene = SceneKind.METROPOLIS, particles = ParticleKind.NEBULA_SPARKS, ornament = OrnamentKind.ORBIT,
        silhouette = Color(0xFF05030C), sceneLight = Color(0xFF3DF2FF),
        tempo = 1.1f, starDensity = 0.6f, lightRays = false, seed = 53,
    )

    /** Égi Palota — floating islands and a palace above a sea of dawn clouds. */
    val SKY_PALACE = WorldStyle(
        theme = Unlockable.THEME_SKY_PALACE,
        dark = palette(
            0xFF0B1024, 0xFF060915, 0xFF121936, 0xFF182046, 0xFF212B58, 0xFF323F75, 0xFF4A5A9A,
            0xFFF3F1FF, 0xFFB9BBE0, 0xFF7E80A6, 0xFFFFD08A, 0xFFC48A3E, 0xFF8FE3FF, 0xFFE7A6FF, 0xFF9D63D6, 0xFFFFB7C9,
        ),
        sky = listOf(Color(0xFF2A2A63), Color(0xFF15183D), Color(0xFF070915)),
        nebula = listOf(Color(0xFF3A2E6E), Color(0xFF7A4C8C), Color(0xFFE09AA8), Color(0xFFFFD9A0)),
        metal = listOf(Color(0xFFFFF4DC), Color(0xFFFFD08A), Color(0xFFC48A3E), Color(0xFF6B4520)),
        scene = SceneKind.SKY_PALACE, particles = ParticleKind.LIGHT_MOTES, ornament = OrnamentKind.STAR_FILIGREE,
        silhouette = Color(0xFF0B0F27), sceneLight = Color(0xFFFFD08A),
        tempo = 0.8f, starDensity = 0.8f, lightRays = true, seed = 67,
    )

    /** Ősi Civilizáció — pyramids, an obelisk and a colonnade under the desert stars. */
    val ANCIENT = WorldStyle(
        theme = Unlockable.THEME_ANCIENT,
        dark = palette(
            0xFF0F0B08, 0xFF080604, 0xFF1A140E, 0xFF231B13, 0xFF2E2419, 0xFF453625, 0xFF614C33,
            0xFFF6EEDF, 0xFFC9B79A, 0xFF8E7C61, 0xFFE8B44C, 0xFFA8751F, 0xFF4FB6C9, 0xFF6F8BF0, 0xFF2F48A8, 0xFFE8B44C,
        ),
        sky = listOf(Color(0xFF151D3A), Color(0xFF0D1024), Color(0xFF080604)),
        nebula = listOf(Color(0xFF1C2548), Color(0xFF3A3360), Color(0xFF8A5A2E), Color(0xFFE8B44C)),
        metal = listOf(Color(0xFFFFF0C6), Color(0xFFE8B44C), Color(0xFFA8751F), Color(0xFF5A3C10)),
        scene = SceneKind.ANCIENT, particles = ParticleKind.GOLD_DUST, ornament = OrnamentKind.GOTHIC,
        silhouette = Color(0xFF0A0705), sceneLight = Color(0xFFE8B44C),
        tempo = 0.65f, starDensity = 1.4f, lightRays = false, seed = 79,
    )

    /** Végtelen Univerzum — the endgame world: only depth, distant galaxies and a turning spiral. */
    val INFINITE_UNIVERSE = WorldStyle(
        theme = Unlockable.THEME_INFINITE,
        dark = palette(
            0xFF07060F, 0xFF030208, 0xFF0E0C1C, 0xFF141127, 0xFF1D1836, 0xFF2B2450, 0xFF423A78,
            0xFFF4F1FF, 0xFFBDB6DE, 0xFF8079A6, 0xFFFFD27A, 0xFFC9913A, 0xFF7FE8FF, 0xFFC9A6FF, 0xFF8E6BF0, 0xFFFFB0E0,
        ),
        sky = listOf(Color(0xFF0B0A1E), Color(0xFF060512), Color(0xFF020107)),
        nebula = listOf(Color(0xFF1A1440), Color(0xFF3B2A7A), Color(0xFF1E6A8C), Color(0xFFFFC7E8)),
        metal = listOf(Color(0xFFFFFFFF), Color(0xFFE3DCFF), Color(0xFFA394E0), Color(0xFF4A3D8A)),
        scene = SceneKind.INFINITE, particles = ParticleKind.STARDUST, ornament = OrnamentKind.STAR_FILIGREE,
        silhouette = Color(0xFF020107), sceneLight = Color(0xFFFFE3B0),
        tempo = 0.7f, starDensity = 1.6f, lightRays = false, seed = 97,
    )

    val ALL = listOf(MIDNIGHT_OBSERVATORY, COSMIC_SYMPHONY, LOST_ATLANTIS, CELESTIAL_ARCHIVE, GOLDEN_CATHEDRAL, METROPOLIS, SKY_PALACE, ENCHANTED_FOREST, ANCIENT, INFINITE_UNIVERSE)

    fun of(theme: Unlockable): WorldStyle = ALL.firstOrNull { it.theme == theme } ?: MIDNIGHT_OBSERVATORY
}

val LocalWorld = staticCompositionLocalOf { Worlds.CELESTIAL_ARCHIVE }
