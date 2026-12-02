package hu.voxbenedicta.repertoire.v3

import hu.voxbenedicta.repertoire.ui.cosmos.Worlds
import hu.voxbenedicta.repertoire.ui.theme.RtColors
import hu.voxbenedicta.repertoire.ui.theme.contrastRatio
import org.junit.Assert.assertTrue
import org.junit.Test

/** Every text colour of every world reaches 4.5:1 on every surface, dark and light. */
class WorldContrastTest {
    private fun check(name: String, c: RtColors, grounds: List<Pair<String, androidx.compose.ui.graphics.Color>>) {
        val texts = listOf(
            "textPrimary" to c.textPrimary, "textSecondary" to c.textSecondary, "textTertiary" to c.textTertiary,
            "gold" to c.gold, "teal" to c.teal, "violet" to c.violet,
        )
        val failures = texts.flatMap { (tn, t) ->
            grounds.mapNotNull { (gn, g) -> contrastRatio(t, g).takeIf { it < 4.5f }?.let { "$name $tn on $gn: %.2f".format(it) } }
        }
        assertTrue(failures.joinToString("\n"), failures.isEmpty())
    }

    @Test fun everyWorldIsReadableInDarkAndLight() {
        for (w in Worlds.ALL) {
            val d = w.dark
            check("${w.theme.key} dark", d, listOf("background" to d.background, "surface" to d.surface, "surfaceRaised" to d.surfaceRaised))
            val l = w.light()
            check(
                "${w.theme.key} light", l,
                listOf("background" to l.background, "surface" to l.surface, "surfaceRaised" to l.surfaceRaised, "surfaceHighest" to l.surfaceHighest),
            )
        }
    }
}
