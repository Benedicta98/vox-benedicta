package hu.voxbenedicta.repertoire.v61

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Shader
import androidx.compose.ui.graphics.toArgb
import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.repertoire.ui.cosmos.Worlds
import hu.voxbenedicta.repertoire.ui.space.Camera3
import hu.voxbenedicta.repertoire.ui.space.Frame3
import hu.voxbenedicta.repertoire.ui.space.Space
import hu.voxbenedicta.repertoire.ui.space.SpaceKit
import hu.voxbenedicta.repertoire.ui.space.Station
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** Pictures of the 3D worlds straight from the engine, without the rest of the app. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w360dp-h740dp-xxhdpi")
class SpaceShots {
    private fun shot(space: Space, cam: Camera3, t: Float, name: String, frame: Frame3, dark: Boolean) {
        val w = 540
        val h = 1170
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val sky = if (dark) space.kit.style.sky.map { it.toArgb() }.toIntArray() else intArrayOf(-1, 0xFFF1EADB.toInt(), 0xFFE6DCC6.toInt())
        c.drawPaint(Paint().apply { shader = LinearGradient(0f, 0f, 0f, h.toFloat(), sky, null, Shader.TileMode.CLAMP) })
        val a = System.nanoTime()
        frame.begin(cam, w.toFloat(), h.toFloat())
        space.draw(frame, t)
        val b = System.nanoTime()
        frame.draw(c, space.atlas)
        println("SPACE $name v=${frame.drawnVertices} t=${frame.drawnTriangles} s=${frame.drawnSprites} cpu=${(b - a) / 1e6}ms")
        val f = File("build/screenshots/v61/$name.jpg"); f.parentFile!!.mkdirs()
        f.outputStream().use { bmp.compress(Bitmap.CompressFormat.JPEG, 92, it) }
        assertTrue(frame.drawnTriangles > 200)
    }

    @Test fun pictures() {
        val only = File("build/rt_world.txt").takeIf { it.isFile }?.readText()?.trim()?.takeIf { it.isNotBlank() }
        val frame = Frame3()
        for (w in Worlds.ALL) {
            val key = w.theme.key.removePrefix("theme_")
            if (only != null && only !in key) continue
            val a = System.nanoTime()
            val s = Space.of(SpaceKit(w, true, 3, 21f, 9)).ready()
            println("SPACE $key built in ${(System.nanoTime() - a) / 1e6} ms")
            val cam = Camera3()
            repeat(20) { s.stand(Station.UNIVERSE, cam); frame.begin(cam, 540f, 1170f); s.draw(frame, it * 0.1f) }
            for (st in listOf(Station.UNIVERSE, Station.WORKS, Station.PRACTICE, Station.NETWORK, Station.PATH)) { s.stand(st, cam); shot(s, cam, 12f, "${key}_$st", frame, true) }
            val l = Space.of(SpaceKit(w, false, 3, 13f, 9)).ready()
            l.stand(Station.UNIVERSE, cam); shot(l, cam, 12f, "${key}_LIGHT", frame, false)
        }
    }
}
