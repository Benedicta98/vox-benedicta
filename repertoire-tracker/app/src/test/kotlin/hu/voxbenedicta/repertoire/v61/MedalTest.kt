package hu.voxbenedicta.repertoire.v61

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.repertoire.domain.milestone.AchievementCategory
import hu.voxbenedicta.repertoire.ui.medalSway
import hu.voxbenedicta.repertoire.ui.space.MedalMesh
import hu.voxbenedicta.repertoire.ui.space.MedalPen
import hu.voxbenedicta.repertoire.ui.space.MedalTurn
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.hypot

/** Medals are real bodies: closed, seen from every side, and they come to rest with a face to the viewer. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34])
class MedalTest {
    private val gold = 0xF2C14E
    private val blue = 0x2B4FA0
    private val pi = PI.toFloat()

    @Test fun everyShapeIsAClosedBodyOfItsOwn() {
        val seen = HashSet<Int>()
        for (c in AchievementCategory.entries) {
            val o = MedalMesh.outline(c)
            assertTrue("$c", o.size >= 8)
            for (i in 0 until o.size / 2) assertTrue("$c reaches past its circle", hypot(o[i * 2], o[i * 2 + 1]) in 0.5f..1.12f)
            assertTrue("$c is not the same left and right", abs((0 until o.size step 2).sumOf { o[it].toDouble() }) < 0.01)
            val m = MedalMesh.of(c)
            for (i in 0 until m.size) assertEquals("$c", 1f, hypot(hypot(m.nrm[i * 3], m.nrm[i * 3 + 1]), m.nrm[i * 3 + 2]), 1e-3f)
            assertTrue(m.tri.all { it.toInt() in 0 until m.size })
            seen += o.contentHashCode()
        }
        assertEquals(AchievementCategory.entries.size, seen.size)
    }

    private fun picture(c: AchievementCategory, yaw: Float, pitch: Float, spectrum: IntArray? = null, size: Int = 200): Pair<Bitmap, MedalPen> {
        val b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val pen = MedalPen.get()
        pen.draw(Canvas(b), MedalMesh.of(c), size / 2f, size / 2f, size * 0.42f, yaw, pitch, gold, blue, spectrum)
        return b to pen
    }

    private fun covered(b: Bitmap): Int { var n = 0; for (y in 0 until b.height step 2) for (x in 0 until b.width step 2) if (Color.alpha(b.getPixel(x, y)) > 128) n++; return n }

    @Test fun fromEverySideThereIsMetalToSee() {
        val turns = listOf(0f, 0.5f, 1.2f, pi / 2, 2.2f, pi, -0.9f)
        val sheet = Bitmap.createBitmap(200 * turns.size, 200 * AchievementCategory.entries.size, Bitmap.Config.ARGB_8888)
        val cv = Canvas(sheet).apply { drawColor(0xFF10131F.toInt()) }
        for ((row, c) in AchievementCategory.entries.withIndex()) {
            val open = covered(picture(c, 0f, 0f).first)
            for ((col, yaw) in turns.withIndex()) {
                val (b, pen) = picture(c, yaw, 0.12f, if (row == 2) intArrayOf(0xF0ABFC, 0x93C5FD, 0x5EEAD4, 0xFDE68A) else null)
                assertTrue("$c at $yaw: ${pen.drawn} faces", pen.drawn >= 8)
                val n = covered(b)
                assertTrue("$c at $yaw: $n of $open", if (abs(abs(yaw) - pi / 2) < 0.01f) n in open / 12..open / 2 else n > open / 4)
                assertEquals("$c at $yaw", abs(yaw) < pi / 2, pen.front)
                // Nothing of the field shows through the rim, and the body has no hole in its middle.
                assertTrue("$c at $yaw", Color.alpha(b.getPixel(100, 100)) > 250)
                cv.drawBitmap(b, col * 200f, row * 200f, null)
            }
        }
        val out = File("build/screenshots/v61").apply { mkdirs() }
        File(out, "medals.png").outputStream().use { sheet.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    @Test fun theFrontIsEnamelTheBackIsMetalAndLightWandersOverThem() {
        fun hue(yaw: Float): Int { val p = picture(AchievementCategory.REPERTOIRE, yaw, 0f).first.getPixel(100, 128); return Color.red(p) - Color.blue(p) }
        assertTrue("blue enamel", hue(0f) < 0); assertTrue("golden back", hue(pi) > 40)
        val a = picture(AchievementCategory.REPERTOIRE, 0.1f, 0f).first; val b = picture(AchievementCategory.REPERTOIRE, 0.35f, 0f).first
        fun light(m: Bitmap) = (60..140 step 5).map { val p = m.getPixel(it, 80); Color.red(p) + Color.green(p) + Color.blue(p) }
        assertTrue(light(a).zip(light(b)).any { (x, y) -> abs(x - y) > 24 })
    }

    @Test fun theOtherSideNeverShowsThrough() {
        // Along the middle of the enamel there is no line of metal, however far the medal turns.
        for (yaw in listOf(-1.2f, -0.9f, 0.9f, 1.2f)) {
            val b = picture(AchievementCategory.REPERTOIRE, yaw, 0f).first
            val row = (0 until 200).map { b.getPixel(it, 100) }.filter { Color.alpha(it) > 128 }.map { Color.red(it) > Color.blue(it) }
            val changes = row.zipWithNext().count { (x, y) -> x != y }
            assertEquals("rim, enamel, rim at $yaw", 2, changes)
        }
    }

    @Test fun letGoItRestsWithAFaceToTheViewer() {
        assertEquals(0f, MedalTurn.restAfter(0.4f, 0f), 1e-5f)
        assertEquals(pi, MedalTurn.restAfter(2f, 0f), 1e-4f)
        assertEquals("a push carries it round", pi, MedalTurn.restAfter(0.2f, 10f), 1e-4f)
        assertEquals(-pi, MedalTurn.restAfter(-0.2f, -10f), 1e-4f)
        assertTrue("even a wild push ends soon", abs(MedalTurn.restAfter(0f, 900f)) <= 3 * pi + 0.01f)
        assertFalse(medalSway(1f, 1) == medalSway(1f, 9_000))
        for (t in 0..40) medalSway(t.toFloat(), 77).let { assertTrue(abs(it.x) < 0.6f && abs(it.y) < 0.2f) }
    }
}
