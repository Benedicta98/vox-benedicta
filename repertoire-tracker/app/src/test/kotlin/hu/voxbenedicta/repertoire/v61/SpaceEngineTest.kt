package hu.voxbenedicta.repertoire.v61

import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.VisualQuality
import hu.voxbenedicta.repertoire.feature.worlds.clockText
import hu.voxbenedicta.repertoire.feature.worlds.partOfDay
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.navigation.Routes
import hu.voxbenedicta.repertoire.navigation.stationOf
import hu.voxbenedicta.repertoire.ui.cosmos.Fx
import hu.voxbenedicta.repertoire.ui.cosmos.WorldStyle
import hu.voxbenedicta.repertoire.ui.cosmos.Worlds
import hu.voxbenedicta.repertoire.ui.space.Camera3
import hu.voxbenedicta.repertoire.ui.space.Daylight
import hu.voxbenedicta.repertoire.ui.space.Frame3
import hu.voxbenedicta.repertoire.ui.space.LightRig
import hu.voxbenedicta.repertoire.ui.space.MeshBuilder
import hu.voxbenedicta.repertoire.ui.space.Pilot
import hu.voxbenedicta.repertoire.ui.space.Pose
import hu.voxbenedicta.repertoire.ui.space.Space
import hu.voxbenedicta.repertoire.ui.space.SpaceInput
import hu.voxbenedicta.repertoire.ui.space.SpaceKey
import hu.voxbenedicta.repertoire.ui.space.SpaceKit
import hu.voxbenedicta.repertoire.ui.space.SpaceLook
import hu.voxbenedicta.repertoire.ui.space.SpaceStore
import hu.voxbenedicta.repertoire.ui.space.Station
import hu.voxbenedicta.repertoire.ui.space.archCurve
import hu.voxbenedicta.repertoire.ui.space.halfHour
import hu.voxbenedicta.repertoire.ui.space.spacePossible
import hu.voxbenedicta.repertoire.ui.space.veilOf
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.time.LocalTime
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.hypot

/** The rules of the 3D engine and of the seven worlds built with it. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34])
class SpaceEngineTest {
    private val w = 540f
    private val h = 1170f
    private fun frame(cam: Camera3 = Camera3(y = 0f)) = Frame3().apply { begin(cam, w, h) }

    // ───────────── the eye ─────────────

    @Test fun whatStandsStraightAheadIsInTheMiddleAndFarThingsAreSmaller() {
        val f = frame()
        assertTrue(f.project(0f, 0f, 5f))
        assertEquals(w / 2, f.px, 0.01f); assertEquals(h / 2, f.py, 0.01f)
        val near = f.perMetre
        assertTrue(f.project(1f, 1f, 5f))
        assertTrue("right of the middle", f.px > w / 2); assertTrue("above the middle", f.py < h / 2)
        assertTrue(f.project(0f, 0f, 10f))
        assertEquals(near / 2, f.perMetre, 0.01f)
        assertFalse("behind the eye", f.project(0f, 0f, -1f))
    }

    @Test fun turningTheHeadBringsTheSideIntoView() {
        val f = frame(Camera3(y = 0f, yaw = (PI / 2).toFloat()))
        assertTrue(f.project(5f, 0f, 0f))
        assertEquals(w / 2, f.px, 0.05f)
        val up = frame(Camera3(y = 0f, pitch = 0.5f))
        assertTrue(up.project(0f, 0f, 5f)); assertTrue("looking up, the horizon sinks", up.py > h / 2)
    }

    private fun box(x: Float = 0f, z: Float = 5f, size: Float = 1f) = MeshBuilder().apply { box(x - size, -size, z - size, x + size, size, z + size) }.build()

    @Test fun onlyWhatCanBeSeenIsDrawn() {
        val f = frame()
        f.still(box(z = 5f)); val seen = f.drawnTriangles
        // Of a cube before the eyes one face shows; its sides turn away or stand edge on.
        assertTrue("$seen", seen in 2..10)
        f.still(box(z = -5f)); assertEquals("behind", seen, f.drawnTriangles)
        f.still(box(x = 40f, z = 5f)); assertEquals("far to the side", seen, f.drawnTriangles)
    }

    @Test fun aFloorUnderTheFeetIsCutAtTheEyeInsteadOfVanishing() {
        val f = frame(Camera3(y = 1.7f))
        val floor = MeshBuilder().apply { quad(-2f, 0f, -4f, 2f, 0f, -4f, 2f, 0f, 9f, -2f, 0f, 9f, 0f, 1f, 0f) }.build()
        f.still(floor)
        assertTrue("${f.drawnTriangles}", f.drawnTriangles >= 2)
    }

    @Test fun farBodiesAreDrawnFirst() {
        val f = frame()
        for (z in listOf(4f, 12f, 7f, 20f, 9f)) f.still(box(z = z, size = 0.6f))
        val d = f.drawnDistances()
        assertTrue(d.size > 8)
        for (i in 1 until d.size) assertTrue("${d[i - 1]} before ${d[i]}", d[i] <= d[i - 1] + 0.05f)
    }

    @Test fun posesTurnAndMoveInOrder() {
        val p = Pose().reset().move(1f, 2f, 3f)
        assertEquals(1f, p.x(0f, 0f, 0f), 1e-5f); assertEquals(3f, p.z(0f, 0f, 0f), 1e-5f)
        p.turnY((PI / 2).toFloat())
        assertEquals("a quarter turn keeps the length", 1f, hypot(p.x(1f, 0f, 0f) - 1f, p.z(1f, 0f, 0f) - 3f), 1e-4f)
        assertEquals(1f, p.x(1f, 0f, 0f), 1e-4f)
        val arch = archCurve(1.5f, 3f, 1.2f, true, 12)
        assertEquals(-1.5f, arch[0], 1e-4f); assertEquals(3f, arch[1], 1e-4f)
        assertEquals(4.2f, (1 until arch.size step 2).maxOf { arch[it] }, 1e-3f)
    }

    // ───────────── light ─────────────

    @Test fun strongLightKeepsItsColour() {
        val c = LightRig.expose(2f, 1f, 0.5f)
        val r = (c shr 16) and 0xFF; val g = (c shr 8) and 0xFF; val b = c and 0xFF
        assertTrue("$r $g $b", r > g && g > b && r <= 255)
        assertEquals("weak light passes unchanged", LightRig.pack(0.4f, 0.2f, 0.1f), LightRig.expose(0.4f, 0.2f, 0.1f))
    }

    @Test fun theLightFollowsTheHour() {
        assertTrue(Daylight(12f).day > 0.9f); assertTrue(Daylight(0f).night > 0.9f)
        assertTrue(Daylight(6f).dawn > 0.9f); assertTrue(Daylight(18.5f).dusk > 0.9f)
        fun red(h: Float) = Daylight(h).let { ((it.rgb shr 16) and 0xFF) - (it.rgb and 0xFF) }
        assertTrue("sunset is warm, night is cool", red(18.5f) > 80 && red(0f) < 0)
        for (h in 9..16) assertEquals("no moonlight at $h", 0f, Daylight(h.toFloat()).night, 0.02f)
        assertEquals(R.string.visit_part_day, partOfDay(15.5f))
        assertTrue(Daylight(8f).side < 0 && Daylight(17f).side > 0)
        for (i in 0 until 48) assertTrue(Daylight(i / 2f).power in 0.4f..1.3f)
        assertEquals(R.string.visit_part_night, partOfDay(1f)); assertEquals(R.string.visit_part_day, partOfDay(12f))
        assertEquals(R.string.visit_part_dawn, partOfDay(6f)); assertEquals(R.string.visit_part_dusk, partOfDay(18.5f))
        assertEquals("18:30", clockText(18.5f)); assertEquals("0:00", clockText(0f)); assertEquals("23:30", clockText(24f))
        assertEquals(31, halfHour(LocalTime.of(15, 42)))
    }

    // ───────────── the worlds ─────────────

    private fun world(style: WorldStyle, detail: Int = 3, dark: Boolean = true) = Space.of(SpaceKit(style, dark, detail, 20f, 9)).ready()

    @Test fun everyFaceOfEveryWorldCanBeDrawn() {
        for (style in Worlds.ALL) for (detail in listOf(1, 3)) {
            val s = world(style, detail)
            val name = "${style.theme.key}/$detail"
            assertTrue(name, s.parts.isNotEmpty())
            for ((n, m) in s.parts.withIndex()) {
                for (i in m.tri) assertTrue("$name part $n", i in 0 until m.size)
                assertTrue("$name part $n", m.pos.all { it.isFinite() } && m.nrm.all { it.isFinite() })
                assertTrue("$name part $n: its picture lies on the sheet", m.uv.all { it in 0f..s.atlas.width.toFloat() })
                // The renderer silently leaves out a face whose picture has no area.
                for (k in 0 until m.triangles) {
                    val a = m.tri[k * 3]; val b = m.tri[k * 3 + 1]; val c = m.tri[k * 3 + 2]
                    val area = abs((m.uv[b * 2] - m.uv[a * 2]) * (m.uv[c * 2 + 1] - m.uv[a * 2 + 1]) - (m.uv[b * 2 + 1] - m.uv[a * 2 + 1]) * (m.uv[c * 2] - m.uv[a * 2]))
                    if (area <= 1e-4f) assertTrue("$name part $n: face $k has a size but no picture", sizeOf(m.pos, a, b, c) < 1e-5f)
                }
            }
        }
    }

    private fun sizeOf(p: FloatArray, a: Int, b: Int, c: Int): Float {
        fun d(i: Int, j: Int, k: Int) = p[i * 3 + k] - p[j * 3 + k]
        val x = d(b, a, 1) * d(c, a, 2) - d(b, a, 2) * d(c, a, 1)
        val y = d(b, a, 2) * d(c, a, 0) - d(b, a, 0) * d(c, a, 2)
        val z = d(b, a, 0) * d(c, a, 1) - d(b, a, 1) * d(c, a, 0)
        return kotlin.math.sqrt(x * x + y * y + z * z) / 2
    }

    @Test fun everyStationShowsAFullPictureWithinTheRoomOfAFrame() {
        val f = Frame3()
        for (style in Worlds.ALL) {
            val s = world(style)
            val cam = Camera3()
            for (st in Station.entries) {
                s.stand(st, cam)
                f.begin(cam, w, h); s.draw(f, 30f)
                assertTrue("${style.theme.key} $st: ${f.drawnTriangles}", f.drawnTriangles > 200)
                assertTrue("${style.theme.key} $st: ${f.drawnVertices} vertices", f.drawnVertices < 27_000)
                // Everybody stays inside the walls when a visit starts here.
                val x = cam.x; val z = cam.z
                s.guard(cam)
                assertEquals("${style.theme.key} $st", 0f, hypot(cam.x - x, cam.z - z), 0.95f)
            }
        }
    }

    @Test fun lookingBackShowsTheOtherHalfOfTheWorld() {
        val f = Frame3()
        var halves = 0
        for (style in Worlds.ALL) {
            val s = world(style)
            val seam = s.seam ?: continue
            halves++
            val ahead = Camera3().also { s.stand(Station.UNIVERSE, it) }
            f.begin(ahead, w, h); s.draw(f, 12f)
            val seen = f.drawnTriangles
            // The same place on the other side, looking the other way: the same picture.
            val back = Camera3().set(ahead).apply { x = -ahead.x; z = 2 * seam - ahead.z; yaw = ahead.yaw + PI.toFloat() }
            f.begin(back, w, h); s.draw(f, 12f)
            assertEquals(style.theme.key, seen.toFloat(), f.drawnTriangles.toFloat(), seen * 0.02f)
            // One can walk over, and is held on the far side as on this one.
            val lost = Camera3().set(back).apply { z = 2 * seam - 90f; x = 50f }
            s.guard(lost)
            assertEquals(2 * seam - s.area[3], lost.z, 1e-3f)
            assertEquals(-s.area[0], lost.x, 1e-3f)
        }
        assertEquals(6, halves)
    }

    // ───────────── the viewer ─────────────

    private fun input(t: Float, st: Station, moving: Boolean = true, ahead: Float = 0f, visit: Boolean = false) =
        SpaceInput(t, w.toInt(), h.toInt(), st, moving, 0f, 0f, 0f, 0f, 0f, ahead, 0f, visit)

    @Test fun thePilotArrivesTravelsAndIsHeldByTheWalls() {
        val s = world(Worlds.ALL.first(), 1)
        val goal = Camera3()
        val p = Pilot()
        s.stand(Station.UNIVERSE, goal)
        assertTrue("one arrives from a few steps back", p.steer(s, input(0f, Station.UNIVERSE)).z < goal.z - 0.5f)
        assertTrue(p.flying)
        p.steer(s, input(Pilot.ARRIVAL + 0.1f, Station.UNIVERSE)); assertFalse(p.flying)
        val at = p.cam.z
        s.stand(Station.WORKS, goal)
        p.steer(s, input(10f, Station.WORKS)); assertTrue(p.flying); assertEquals("it starts where it was", at, p.cam.z, 0.15f)
        p.steer(s, input(10f + Pilot.FLIGHT / 2, Station.WORKS)); assertTrue(p.flying)
        val end = p.steer(s, input(10f + Pilot.FLIGHT + 0.1f, Station.WORKS))
        assertEquals(goal.z, end.z, 0.2f); assertEquals(goal.x, end.x, 0.2f)
        // Without motion it simply stands there.
        val q = Pilot().steer(s, input(0f, Station.WORKS, moving = false))
        assertEquals(goal.x, q.x, 1e-4f); assertEquals(goal.yaw, q.yaw, 1e-4f)
        val wall = Pilot()
        val far = wall.steer(s, input(0f, Station.UNIVERSE, moving = false, ahead = 100f, visit = true))
        assertEquals(s.area[3], far.z, 1e-3f); assertTrue(wall.wallZ > 50f)
    }

    @Test fun stepsGoWhereTheEyesLook() {
        val l = SpaceLook()
        l.walk(2f); assertEquals(2f, l.ahead.floatValue, 1e-4f); assertEquals(0f, l.aside.floatValue, 1e-4f)
        l.facing = (PI / 2).toFloat(); l.walk(1f)
        assertEquals(2f, l.ahead.floatValue, 1e-4f); assertEquals(1f, l.aside.floatValue, 1e-4f)
        l.turn(0f, 9f); assertTrue(l.pitch.floatValue <= 1f)
        repeat(9) { l.turn(-1f, 0f) }; assertTrue(abs(l.yaw.floatValue) <= PI.toFloat() + 1e-3f)
        l.rest(); assertEquals(0f, l.ahead.floatValue + l.yaw.floatValue + l.aside.floatValue, 0f)
    }

    @Test fun everyPartOfTheAppHasItsPlaceInTheWorld() {
        assertEquals(Station.UNIVERSE, stationOf(Routes.HOME)); assertEquals(Station.WORKS, stationOf(Routes.REPERTOIRE))
        assertEquals(Station.PRACTICE, stationOf(Routes.PRACTICE)); assertEquals(Station.NETWORK, stationOf(Routes.ATLAS))
        assertEquals(Station.PATH, stationOf(Routes.JOURNEY)); assertEquals(Station.FOCUS, stationOf(Routes.FLOW))
        assertEquals(Station.DETAIL, stationOf(Routes.WORK)); assertEquals(Station.UNIVERSE, stationOf("something/new"))
        for (s in Station.entries) { assertTrue(veilOf(s, true) in 0f..0.9f); assertTrue("by day the page needs more", veilOf(s, false) > veilOf(s, true)) }
        assertTrue(veilOf(Station.FOCUS, true) > veilOf(Station.UNIVERSE, true))
    }

    @Test fun theWorldsStandOnlyWhereTheyCan() {
        assertFalse(spacePossible(28)); assertTrue(spacePossible(29))
        fun fx(s: AppSettings, off: Boolean = false, save: Boolean = false) = Fx.resolve(s, off, save)
        assertTrue(fx(AppSettings(visualQuality = VisualQuality.HIGH)).space)
        assertFalse("painted scenes on request", fx(AppSettings(visualQuality = VisualQuality.HIGH, world3d = false)).space)
        assertFalse(fx(AppSettings(visualQuality = VisualQuality.CALM)).space)
    }

    @Test fun theLastWorldsAreKept() {
        SpaceStore.clear()
        val style = Worlds.ALL.first()
        fun key(h: Int) = SpaceKey(style.theme, true, 0, h, 0)
        val first = SpaceStore.get(key(0), style)
        assertSame(first, SpaceStore.get(key(0), style))
        for (i in 1..3) SpaceStore.get(key(i), style)
        assertNull("the oldest one is let go", SpaceStore.peek(key(0))); assertNotNull(SpaceStore.peek(key(3)))
        SpaceStore.clear()
    }

}
