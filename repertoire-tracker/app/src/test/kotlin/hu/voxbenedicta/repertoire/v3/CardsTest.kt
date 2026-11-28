package hu.voxbenedicta.repertoire.v3

import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.domain.engage.Rarity
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.ui.cards.ArtRecipe
import hu.voxbenedicta.repertoire.ui.cards.ArtStyle
import hu.voxbenedicta.repertoire.ui.cards.CardArtRenderer
import hu.voxbenedicta.repertoire.ui.cards.CardRarityTransition
import hu.voxbenedicta.repertoire.ui.cards.CardSize
import hu.voxbenedicta.repertoire.ui.cards.CardSpec
import hu.voxbenedicta.repertoire.ui.cards.LegendaryCard
import hu.voxbenedicta.repertoire.ui.cards.cardSeed
import hu.voxbenedicta.repertoire.ui.cards.monogramOf
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Legendary cards: art determinism, the card sheet and the rarity ceremony. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w360dp-h800dp-xxhdpi")
class CardsTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val still = AppSettings(animationsEnabled = false, particlesEnabled = false, hapticsEnabled = false)

    private fun spec(composer: String, title: String, era: Era?, stars: Int? = 4, progress: Float = 0.6f, subtitle: String = "") =
        CardSpec(1, title, composer, era, stars, progress, 143, cardSeed(composer, title), subtitle)

    /** Lets the off-thread art painting finish (real time), then settles the UI. */
    private fun settle(ms: Long = 2500) {
        val end = System.currentTimeMillis() + ms
        while (System.currentTimeMillis() < end) {
            Thread.sleep(60)
            shadowOf(Looper.getMainLooper()).idle()
        }
        rule.waitForIdle()
    }

    private fun shot(name: String, settings: AppSettings = still, content: @Composable () -> Unit) {
        rule.setContent { RepertoireTheme(settings) { Column(Modifier.fillMaxSize().background(Color(0xFF07090F))) { content() } } }
        settle()
        rule.onRoot().captureRoboImage("build/screenshots/v3/cards_$name.png")
    }

    // ---- Unit: determinism ----------------------------------------------------------------

    @Test
    fun artRecipeIsDeterministicAndUniquePerWork() {
        val a = ArtRecipe.of(spec("J. S. Bach", "Toccata und Fuge d-Moll", Era.BAROQUE))
        val b = ArtRecipe.of(spec("J. S. Bach", "Toccata und Fuge d-Moll", Era.BAROQUE))
        val c = ArtRecipe.of(spec("J. S. Bach", "Präludium und Fuge e-Moll", Era.BAROQUE))
        assertEquals(a, b)
        assertNotEquals(a.seed, c.seed)
        assertEquals(ArtStyle.BAROQUE, a.style)
        assertEquals(ArtStyle.COSMIC, ArtStyle.of(null))
        assertEquals("JSB", monogramOf("J. S. Bach"))
        assertEquals("CF", monogramOf("César Franck"))
        assertEquals('F', ArtRecipe.surnameInitial("César Franck"))
    }

    @Test
    fun paintedArtIsPixelIdenticalForTheSameWork() {
        for (style in ArtStyle.entries) {
            val r = ArtRecipe.of(style, 1234, "Louis Vierne")
            val one = CardArtRenderer.paint(r, 96, 88, layered = false).flat!!
            val two = CardArtRenderer.paint(r, 96, 88, layered = false).flat!!
            val other = CardArtRenderer.paint(ArtRecipe.of(style, 98765, "Louis Vierne"), 96, 88, layered = false).flat!!
            val p1 = IntArray(96 * 88).also { one.readPixels(it) }
            val p2 = IntArray(96 * 88).also { two.readPixels(it) }
            val p3 = IntArray(96 * 88).also { other.readPixels(it) }
            assertTrue("$style must be deterministic", p1.contentEquals(p2))
            assertFalse("$style must differ between works", p1.contentEquals(p3))
        }
    }

    // ---- Screenshots ----------------------------------------------------------------------

    @OptIn(ExperimentalLayoutApi::class)
    @Test
    fun raritySheet() = shot("01_rarities") {
        FlowRow(Modifier.padding(10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val rarities = listOf(null, Rarity.COMMON, Rarity.RARE, Rarity.EPIC, Rarity.LEGENDARY, Rarity.MYTHIC)
            val works = listOf(
                spec("Nicolas de Grigny", "Livre d'orgue", Era.BAROQUE, 3, 0f),
                spec("César Franck", "Choral No. 3 a-Moll", Era.ROMANTIC, 5, 0.37f),
                spec("W. A. Mozart", "Fantasie f-Moll", Era.CLASSICAL, 4, 1f, "KV 608"),
                spec("Olivier Messiaen", "La Nativité du Seigneur", Era.MODERN, 5, 1f, "Dieu parmi nous"),
                spec("J. S. Bach", "Toccata und Fuge d-Moll", Era.BAROQUE, 4, 1f, "BWV 565"),
                spec("Louis Vierne", "Symphonie No. 1", Era.ROMANTIC, 4, 1f, "Final"),
            )
            rarities.zip(works).forEach { (r, w) -> LegendaryCard(w, r, size = CardSize.SMALL, width = 108.dp) }
        }
    }

    @OptIn(ExperimentalLayoutApi::class)
    @Test
    fun eraSheet() = shot("02_eras") {
        FlowRow(Modifier.padding(10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf(
                spec("Hildegard von Bingen", "O virtus Sapientiae", Era.MEDIEVAL),
                spec("William Byrd", "Fantasia", Era.RENAISSANCE),
                spec("Dieterich Buxtehude", "Praeludium g-Moll", Era.BAROQUE),
                spec("Joseph Haydn", "Flötenuhr-Stücke", Era.CLASSICAL),
                spec("Felix Mendelssohn", "Sonate Nr. 6", Era.ROMANTIC),
                spec("Jehan Alain", "Litanies", Era.MODERN),
                spec("Arvo Pärt", "Pari intervallo", Era.CONTEMPORARY),
                spec("Unknown", "Improvisation", null),
            ).forEach { LegendaryCard(it, Rarity.LEGENDARY, size = CardSize.SMALL, width = 80.dp) }
        }
    }

    @Test
    fun heroCard() = shot("03_hero") {
        LegendaryCard(spec("Louis Vierne", "Symphonie No. 1", Era.ROMANTIC, 4, 1f, "Final"), Rarity.MYTHIC, Modifier.padding(30.dp), size = CardSize.HERO, interactive = true)
    }

    @Test
    fun ceremonyEndsOnTheNewRarity() {
        var finished = false
        rule.mainClock.autoAdvance = false
        rule.setContent {
            RepertoireTheme(AppSettings(hapticsEnabled = false)) {
                Column(Modifier.fillMaxSize().background(Color(0xFF07090F))) {
                    CardRarityTransition(spec("J. S. Bach", "Toccata und Fuge d-Moll", Era.BAROQUE, 4, 1f, "BWV 565"), Rarity.RARE, Rarity.EPIC, Modifier.padding(40.dp), onFinished = { finished = true })
                }
            }
        }
        rule.mainClock.advanceTimeBy(1100)
        settle(1200)
        rule.onRoot().captureRoboImage("build/screenshots/v3/cards_04_ceremony_mid.png")
        rule.mainClock.advanceTimeBy(3000)
        settle(300)
        rule.onRoot().captureRoboImage("build/screenshots/v3/cards_05_ceremony_end.png")
        assertTrue(finished)
    }
}
