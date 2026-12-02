package hu.voxbenedicta.repertoire.domain.discovery

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.File

/** Decodes the real bundled catalog (app/src/main/assets/catalog/works.json) when present. */
class BundledCatalogTest {
    private val asset = File("../../app/src/main/assets/catalog/works.json")

    @Test
    fun bundledCatalogDecodesCompletely() {
        assumeTrue("catalog asset not present", asset.exists())
        val file = CatalogCodec.decode(asset.readText())
        assertEquals("no entry may be dropped", 0, file.skipped)
        assertTrue(file.works.size >= 100)
        assertTrue(file.attribution.contains("IMSLP"))
        for (w in file.works) {
            assertTrue(w.key, w.difficulty.level in 1f..15f)
            assertTrue(w.key, w.composer.isNotBlank() && w.title.isNotBlank())
            if (w.instrumentation == Instrumentation.ORGAN) assertTrue("${w.key} organ work with transcription", w.transcription == null)
            if (!w.isOrganOriginal) assertTrue("${w.key} needs an assessment", w.transcription != null)
            assertTrue(w.key, w.imslpUrl.startsWith("https://imslp.org/wiki/"))
            assertEquals(w.key, DiscoveryText.pageTitleFromUrl(w.imslpUrl))
        }
        // Every shelf has something to offer to a fresh musician.
        val taste = TasteProfiler.profile(emptyList(), emptyList(), 0)
        for (shelf in DiscoveryShelf.entries) {
            assertTrue(shelf.name, MusicRecommender.shelf(shelf, file.works, taste, DiscoveryContext(), 12).isNotEmpty())
        }
        // Round trip keeps every work.
        assertEquals(file.works, CatalogCodec.decode(CatalogCodec.encode(file)).works)
    }
}
