package hu.voxbenedicta.repertoire.ui.cards

import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Color
import hu.voxbenedicta.repertoire.domain.engage.Rarity

/** The character of a frame's ornamentation. */
enum class FrameKind { SEALED, STEEL, SAPPHIRE, AMETHYST, GOLD, COSMIC }

/**
 * The material identity of a rarity: its metal, its gem, its enamel and its light.
 * Cards are physical objects, so these colours are the same in light and dark mode.
 */
@Immutable
data class RarityStyle(
    val kind: FrameKind,
    /** Metal stops, light → dark. */
    val metal: List<Color>,
    val gem: Color,
    val glow: Color,
    /** Card body enamel, top → bottom. */
    val enamel: List<Color>,
    /** Small-caps label / eyebrow colour on the card. */
    val label: Color,
)

object RarityStyles {
    val SEALED = RarityStyle(
        FrameKind.SEALED,
        metal = listOf(Color(0xFF8C8478), Color(0xFF5A544B), Color(0xFF38332D), Color(0xFF1C1915)),
        gem = Color(0xFF6E5A8A),
        glow = Color(0xFF8E7BB5),
        enamel = listOf(Color(0xFF15131A), Color(0xFF0B0A0E)),
        label = Color(0xFFA99F90),
    )
    val COMMON = RarityStyle(
        FrameKind.STEEL,
        metal = listOf(Color(0xFFF7F9FB), Color(0xFFBFC8D2), Color(0xFF6F7C8C), Color(0xFF2C343E)),
        gem = Color(0xFFD5DEE8),
        glow = Color(0xFFCFE0F5),
        enamel = listOf(Color(0xFF161C25), Color(0xFF0B0F15)),
        label = Color(0xFFD2DAE4),
    )
    val RARE = RarityStyle(
        FrameKind.SAPPHIRE,
        metal = listOf(Color(0xFFEAF3FF), Color(0xFFA9C6EC), Color(0xFF4F74B0), Color(0xFF14264F)),
        gem = Color(0xFF3B82F6),
        glow = Color(0xFF60A5FA),
        enamel = listOf(Color(0xFF0C1A36), Color(0xFF060D1D)),
        label = Color(0xFF93C5FD),
    )
    val EPIC = RarityStyle(
        FrameKind.AMETHYST,
        metal = listOf(Color(0xFFF7EBFF), Color(0xFFCBA6F7), Color(0xFF7A44D8), Color(0xFF2A0E59)),
        gem = Color(0xFFA855F7),
        glow = Color(0xFFC084FC),
        enamel = listOf(Color(0xFF1A0C31), Color(0xFF0C0618)),
        label = Color(0xFFD8B4FE),
    )
    val LEGENDARY = RarityStyle(
        FrameKind.GOLD,
        metal = listOf(Color(0xFFFFF7D1), Color(0xFFFFD66B), Color(0xFFC88E1A), Color(0xFF5C3B04)),
        gem = Color(0xFFFFC233),
        glow = Color(0xFFFFD66B),
        enamel = listOf(Color(0xFF221707), Color(0xFF110B03)),
        label = Color(0xFFFFD983),
    )
    val MYTHIC = RarityStyle(
        FrameKind.COSMIC,
        metal = listOf(Color(0xFFFDF4FF), Color(0xFFE9B8FF), Color(0xFF7C5CFF), Color(0xFF1B0F45)),
        gem = Color(0xFFF0ABFC),
        glow = Color(0xFFB794FF),
        enamel = listOf(Color(0xFF140B2E), Color(0xFF070414)),
        label = Color(0xFFF5D0FE),
    )

    /** The iridescent spectrum of mythic rims. */
    val IRIDESCENT = listOf(
        Color(0xFF7DF9FF), Color(0xFF9B8CFF), Color(0xFFF0ABFC), Color(0xFFFFD27A), Color(0xFF8CFFC1), Color(0xFF7DF9FF),
    )

    fun of(rarity: Rarity?): RarityStyle = when (rarity) {
        null -> SEALED
        Rarity.COMMON -> COMMON
        Rarity.RARE -> RARE
        Rarity.EPIC -> EPIC
        Rarity.LEGENDARY -> LEGENDARY
        Rarity.MYTHIC -> MYTHIC
    }
}

/** Card text colours (cards are dark objects in every world and mode). */
internal object CardInk {
    val title = Color(0xFFF7F0DE)
    val body = Color(0xFFCFC6B2)
    val faint = Color(0xFF9A927F)
}
