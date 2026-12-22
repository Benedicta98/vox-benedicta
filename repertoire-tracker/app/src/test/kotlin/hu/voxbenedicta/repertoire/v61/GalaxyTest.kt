package hu.voxbenedicta.repertoire.v61

import androidx.compose.ui.geometry.Offset
import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.ui.universe.ExplorerCamera
import hu.voxbenedicta.repertoire.ui.universe.UCamera
import hu.voxbenedicta.repertoire.ui.universe.ULens
import hu.voxbenedicta.repertoire.ui.universe.UPiece
import hu.voxbenedicta.repertoire.ui.universe.UniverseLayoutEngine
import hu.voxbenedicta.repertoire.ui.universe.UniverseRender
import hu.voxbenedicta.repertoire.ui.universe.homeCamera
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The galaxy in space: where things stand, how the camera leans, what a finger meets. */
class GalaxyTest {
    private val w = 1080f
    private val h = 2100f

    @Test fun theGroundUnderAFingerIsFoundFromEveryAngle() {
        for (pitch in listOf(0f, 0.3f, 0.74f, 1.1f)) for (yaw in listOf(0f, 0.8f, -2f)) {
            val cam = UCamera(120f, -40f, 0.7f, yaw, pitch, 30f)
            for (p in listOf(Offset(200f, 700f), Offset(540f, 1050f), Offset(900f, 1900f))) {
                val g = cam.toWorld(p, w, h)
                val back = cam.toScreen(g.x, g.y, w, h)
                assertEquals("$pitch $yaw", p.x, back.x, 0.6f); assertEquals("$pitch $yaw", p.y, back.y, 0.6f)
            }
        }
    }

    @Test fun nearThingsAreLargerAndHighThingsStandHigher() {
        val lens = ULens().apply { aim(UCamera(0f, 0f, 1f, 0f, 0.74f), w, h) }
        lens.project(0f, 400f, 0f); val near = lens.k; val low = lens.py
        lens.project(0f, -400f, 0f); val far = lens.k; val top = lens.py
        assertTrue(near > 1f && far < 1f && low > top)
        lens.project(0f, 0f, 100f); assertTrue("it floats above its place", lens.py < h / 2)
        assertTrue("behind the camera", !lens.project(0f, 90_000f, 0f))
    }

    private fun piece(id: Long, bars: Int, level: Int, link: Int, archived: Boolean = false) =
        UPiece(id, "T$id", "C$id", Era.ROMANTIC, IntArray(bars) { level }, IntArray((bars - 1).coerceAtLeast(0)) { link }, archived, 1_000L * id, false, null)

    @Test fun aSurerWorkFloatsHigherAndAFingerFindsItThere() {
        val layout = UniverseLayoutEngine.build(listOf(piece(1, 40, 4, 2), piece(2, 40, 1, 0), piece(3, 30, 2, 1), piece(4, 30, 2, 1, archived = true)), 20)
        fun c(id: Long) = layout.constellations.first { it.pieceId == id }
        assertTrue(layout.lift(c(1)) > layout.lift(c(3)) && layout.lift(c(3)) > layout.lift(c(2)))
        assertTrue("put away works sink", layout.lift(c(4)) < 0f)
        val render = UniverseRender(layout)
        for (t in listOf(0f, 90f, 260f)) {
            val cam = homeCamera(layout, w, h, t)
            for (k in layout.constellations) {
                val p = cam.toScreen(k.cx, k.cy, w, h, layout.lift(k))
                assertEquals(k.pieceId, render.constellationAt(p, cam, w, h, 0f)!!.pieceId)
            }
        }
        val z = render.starZ
        assertTrue("a figure has depth", (0 until 40).map { z[it] }.let { it.max() - it.min() } > 5f)
    }

    @Test fun whatTheFingersHoldStaysUnderThem() {
        val cam = ExplorerCamera(rest = 0.74f)
        cam.camera(w, h, 600f)
        val from = Offset(400f, 1200f)
        val to = Offset(620f, 1010f)
        val held = cam.camera(w, h, 600f).toWorld(from, w, h)
        cam.gesture(to, to - from, 1.6f, w, h)
        val now = cam.camera(w, h, 600f).toWorld(to, w, h)
        assertEquals(held.x, now.x, 0.5f); assertEquals(held.y, now.y, 0.5f)
        // Two fingers lean and turn the sky around the point between them.
        cam.orbit(to, Offset(60f, -300f), 1f, 0.2f, w, h)
        val turned = cam.camera(w, h, 600f)
        assertTrue(turned.pitch > 0.74f && turned.rotation != 0f)
        val still = turned.toWorld(to, w, h)
        assertEquals(held.x, still.x, 0.8f); assertEquals(held.y, still.y, 0.8f)
        repeat(20) { cam.orbit(to, Offset(0f, -400f), 1f, 0f, w, h) }
        assertTrue(cam.pitch <= ExplorerCamera.STEEP)
        repeat(40) { cam.orbit(to, Offset(0f, 400f), 1f, 0f, w, h) }
        assertEquals(0f, cam.pitch, 0f)
    }

    @Test fun theOpeningFlightEndsWhereTheHomeViewIs() {
        val layout = UniverseLayoutEngine.build(listOf(piece(1, 40, 4, 2), piece(2, 40, 1, 0)), 20)
        val a = homeCamera(layout, w, h, 0f, intro = 0f)
        val b = homeCamera(layout, w, h, 0f, intro = 1f)
        assertTrue("it comes in over the rim", a.pitch > b.pitch && a.scale < b.scale)
        // The heart of the galaxy stays above the level panel however far it has turned.
        for (spin in listOf(0f, 1.5f, 3f)) assertTrue(homeCamera(layout, w, h, 0f, 1f, spin).toScreen(0f, 0f, w, h).y < h / 2)
    }
}
