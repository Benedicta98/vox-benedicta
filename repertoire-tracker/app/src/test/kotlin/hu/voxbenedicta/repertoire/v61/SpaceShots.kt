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
        if ("_V" !in name) assertTrue(frame.drawnTriangles > 200)
    }

    /** What a visitor sees at the edges of the walk: beside the walls, turning back, at the far end. */
    @Test fun aroundTheVisitor() {
        val only = File("build/rt_world.txt").takeIf { it.isFile }?.readText()?.trim()?.takeIf { it.isNotBlank() }
        val frame = Frame3()
        for (w in Worlds.ALL) {
            val key = w.theme.key.removePrefix("theme_")
            if (only != null && only !in key) continue
            val s = Space.of(SpaceKit(w, true, 3, 16f, 9)).ready()
            val cam = Camera3()
            val quarter = (Math.PI / 2).toFloat()
            val mid = (s.area[2] + s.area[3]) / 2
            fun look(name: String, x: Float, z: Float, yaw: Float) {
                s.stand(Station.UNIVERSE, cam)
                cam.x = x; cam.z = z; cam.yaw = yaw; cam.pitch = 0.05f; cam.roll = 0f
                s.guard(cam)
                shot(s, cam, 12f, "${key}_V$name", frame, true)
            }
            look("LEFT", s.area[0], mid, -quarter); look("RIGHT", s.area[1], mid, quarter)
            look("BACK", 0f, 1f, 2 * quarter); look("END", 0f, s.area[3], 0f)
            s.seam?.let { look("SEAM", 0f, it, -quarter); look("BEYOND", 0.3f, it - 4f, 0.1f) }
        }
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
