package hu.voxbenedicta.repertoire.ui.space

import android.graphics.Canvas
import android.os.Build
import android.util.Log
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlurEffect
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.domain.engage.Unlockable
import hu.voxbenedicta.repertoire.ui.cards.rememberGyroTilt
import hu.voxbenedicta.repertoire.ui.cosmos.Fx
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.cosmos.LocalFx
import hu.voxbenedicta.repertoire.ui.cosmos.LocalParallax
import hu.voxbenedicta.repertoire.ui.cosmos.LocalWorldLife
import hu.voxbenedicta.repertoire.ui.cosmos.WorldLife
import hu.voxbenedicta.repertoire.ui.cosmos.WorldStyle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.withContext
import java.time.LocalTime
import kotlin.coroutines.CoroutineContext
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

/** Where the worlds are built and their frames are worked out: never on the thread of the user interface. */
object SpaceThreads {
    @Volatile var context: CoroutineContext = Dispatchers.Default
}

/** The viewer of the app's own world: navigation tells where to go, a visit lets the hand lead. */
class SpaceRig {
    var station by mutableStateOf(Station.UNIVERSE)
    /** Set while the user walks through the world; null otherwise. */
    var look by mutableStateOf<SpaceLook?>(null)
    /** An hour chosen by hand on a visit; null = the clock on the wall. */
    var hour by mutableStateOf<Float?>(null)
}

/** The user's own steps, away from the station. */
class SpaceLook {
    val yaw = mutableFloatStateOf(0f)
    val pitch = mutableFloatStateOf(0f)
    val ahead = mutableFloatStateOf(0f)
    val aside = mutableFloatStateOf(0f)

    /** The direction the place itself looks (told by the pilot): steps go where the eyes look. */
    @Volatile internal var facing = 0f

    /** Turns by a drag of [dx], [dy] parts of the screen. */
    fun turn(dx: Float, dy: Float) {
        yaw.floatValue = wrap(yaw.floatValue - dx * 1.5f)
        pitch.floatValue = (pitch.floatValue + dy * 1.7f).coerceIn(-0.9f, 1.0f)
    }

    /** Walks [d] metres in the direction of the eyes ([from] = the direction the place looks). */
    fun walk(d: Float, from: Float = facing) {
        val a = from + yaw.floatValue
        ahead.floatValue += cos(a) * d
        aside.floatValue += sin(a) * d
    }

    fun rest() { yaw.floatValue = 0f; pitch.floatValue = 0f; ahead.floatValue = 0f; aside.floatValue = 0f }

    private fun wrap(a: Float): Float { val t = (2 * PI).toFloat(); var v = a % t; if (v > PI) v -= t; if (v < -PI) v += t; return v }
}

val LocalSpaceRig = staticCompositionLocalOf { SpaceRig() }

/** Can this device draw the worlds in space? (Textured faces reach the graphics chip from Android 10 on.) */
fun spacePossible(sdk: Int = Build.VERSION.SDK_INT): Boolean = sdk >= 29

/**
 * How far the world steps back behind what is written on the screen: fully there on the home
 * sky and on a visit, quiet behind lists, a mere presence behind the music stand.
 */
internal fun veilOf(s: Station, dark: Boolean): Float = when (s) {
    Station.UNIVERSE -> 0.16f
    Station.PATH, Station.PRACTICE -> 0.4f
    Station.WORKS -> 0.46f
    Station.NETWORK, Station.DETAIL -> 0.52f
    Station.FOCUS -> 0.68f
} + if (dark) 0f else 0.16f

/** The soft veil between the world and the page. On the way to another place it lifts, and settles on arrival. */
@Composable
internal fun SpaceVeil(rig: SpaceRig, dark: Boolean, color: Color) {
    val fx = LocalFx.current
    val parallax = LocalParallax.current
    val goal = if (rig.look != null) 0f else veilOf(rig.station, dark)
    val veil = remember { Animatable(goal) }
    LaunchedEffect(goal, rig.station) {
        if (!fx.motion) veil.snapTo(goal)
        else {
            veil.animateTo(minOf(veil.value, goal * 0.45f), tween(260))
            veil.animateTo(goal, tween(1500))
        }
    }
    Canvas(Modifier.fillMaxSize()) {
        // A page scrolled down has more to read: the veil thickens a little.
        val read = if (rig.look != null) 0f else (parallax.offset.floatValue / (size.height * 0.6f)).coerceIn(0f, 1f) * (0.5f - goal).coerceAtLeast(0f)
        val a = (veil.value + read).coerceIn(0f, 0.92f)
        if (a > 0.01f) {
            drawRect(color.copy(alpha = a))
            // The top line of every page is a title.
            drawRect(Brush.verticalGradient(listOf(color.copy(alpha = 0.35f * (a / 0.5f).coerceAtMost(1f)), color.copy(alpha = 0f)), endY = size.height * 0.24f), size = androidx.compose.ui.geometry.Size(size.width, size.height * 0.24f))
        }
    }
}

/** The blur of the world behind a page, in dp: the eye rests on the text, not on the shelves. */
internal fun blurOf(s: Station): Float = when (s) { Station.UNIVERSE -> 0f; Station.PATH, Station.PRACTICE -> 2.2f; Station.WORKS -> 2.6f; else -> 3.4f }

/** What makes one built world different from another. */
internal data class SpaceKey(val theme: Unlockable, val dark: Boolean, val detail: Int, val halfHour: Int, val lit: Int)

/** The last few worlds stay in memory: coming back is instant. */
internal object SpaceStore {
    private const val KEEP = 3
    private val map = LinkedHashMap<SpaceKey, Space>(8, 0.75f, true)

    @Synchronized fun peek(k: SpaceKey): Space? = map[k]

    fun get(k: SpaceKey, style: WorldStyle): Space {
        peek(k)?.let { return it }
        val made = Space.of(SpaceKit(style, k.dark, k.detail, k.halfHour / 2f, k.lit)).ready()
        synchronized(this) {
            map[k]?.let { return it }
            map[k] = made
            while (map.size > KEEP) map.remove(map.keys.first())
        }
        return made
    }

    @Synchronized fun clear() = map.clear()
}

/** Everything one picture of the world depends on. */
internal data class SpaceInput(
    val t: Float, val w: Int, val h: Int, val station: Station, val moving: Boolean, val scroll: Float,
    val tiltX: Float, val tiltY: Float, val yaw: Float, val pitch: Float, val ahead: Float, val aside: Float, val visit: Boolean,
)

/** Flies the viewer: from place to place, with a breath in the hands, a step deeper when a list is scrolled. */
internal class Pilot {
    val cam = Camera3()
    private val base = Camera3()
    private val from = Camera3()
    private val to = Camera3()
    private var goal: Station? = null
    private var world: Space? = null
    private var start = 0f
    private var length = FLIGHT
    private var scroll = 0f
    private var tx = 0f
    private var ty = 0f
    private var ahead = 0f
    private var aside = 0f
    private var yaw = 0f
    private var pitch = 0f

    /** The direction the place looks, and how far the last steps went into a wall (x, z). */
    var facing = 0f
        private set
    var wallX = 0f
        private set
    var wallZ = 0f
        private set

    /** Is the viewer still on the way? */
    var flying = false
        private set

    fun steer(s: Space, i: SpaceInput): Camera3 {
        s.stand(i.station, to)
        if (world !== s) {
            val first = world == null || world!!.kit.style !== s.kit.style
            world = s
            if (first) {
                // Arriving in a world: a few steps back, then in.
                goal = i.station
                from.set(to); from.z = (to.z - ARRIVE).coerceAtLeast(s.area[2]); from.y = to.y + 0.25f; from.pitch = to.pitch - 0.06f
                start = i.t; length = ARRIVAL
            }
        } else if (goal != i.station) {
            goal = i.station
            from.set(base)
            start = i.t; length = FLIGHT
        }
        val f = if (i.moving) ((i.t - start) / length).coerceIn(0f, 1f) else 1f
        flying = f < 1f
        val e = f * f * f * (f * (f * 6f - 15f) + 10f)
        base.mix(from, to, e)
        cam.set(base)
        if (i.moving) {
            // Banking on the way, breathing when there.
            cam.roll += sin(f * PI.toFloat()) * (from.x - to.x).coerceIn(-2f, 2f) * 0.035f
            cam.y += 0.018f * sin(i.t * 0.53f) + 0.05f * sin(i.t * 0.11f)
            cam.x += 0.09f * sin(i.t * 0.13f)
            cam.yaw += 0.022f * sin(i.t * 0.097f)
            cam.pitch += 0.012f * sin(i.t * 0.071f + 1f)
            scroll += ((i.scroll * 0.00042f).coerceIn(0f, 1.5f) - scroll) * 0.14f
            tx += (i.tiltX - tx) * 0.2f; ty += (i.tiltY - ty) * 0.2f
            ahead += (i.ahead - ahead) * 0.3f; aside += (i.aside - aside) * 0.3f
            yaw += turn(i.yaw - yaw) * 0.45f; pitch += (i.pitch - pitch) * 0.45f
        } else {
            scroll = 0f; tx = 0f; ty = 0f; ahead = i.ahead; aside = i.aside; yaw = i.yaw; pitch = i.pitch
        }
        cam.z += scroll * cos(cam.yaw); cam.x += scroll * sin(cam.yaw); cam.pitch -= scroll * 0.03f
        cam.yaw += ty * 0.007f; cam.pitch -= tx * 0.006f; cam.x += ty * 0.018f
        cam.z += ahead; cam.x += aside
        cam.yaw += yaw; cam.pitch = (cam.pitch + pitch).coerceIn(-1.35f, 1.35f)
        facing = base.yaw
        val fx = cam.x
        val fz = cam.z
        if (i.visit) s.guard(cam)
        wallX = fx - cam.x; wallZ = fz - cam.z
        return cam
    }

    private fun turn(a: Float): Float { val t = (2 * PI).toFloat(); return if (a > PI) a - t else if (a < -PI) a + t else a }

    companion object {
        const val FLIGHT = 1.7f
        const val ARRIVAL = 3.2f
        private const val ARRIVE = 2.6f
    }
}

/** Two frames that change places: one is on the screen while the next is being worked out. */
internal class SpaceStage {
    private var front = Frame3()
    private var back = Frame3()
    private var atlas: android.graphics.Bitmap? = null
    val pilot = Pilot()
    val shown = mutableIntStateOf(0)

    /** The work of one frame, in milliseconds (slowly averaged). */
    var cost = 0f
        private set

    fun work(s: Space, i: SpaceInput, memories: List<WorldLife.Memory>, awake: Boolean) {
        val at = System.nanoTime()
        synchronized(s) {
            back.begin(pilot.steer(s, i), i.w.toFloat(), i.h.toFloat())
            s.memories = memories
            s.awake = awake
            s.draw(back, if (i.moving) i.t * s.kit.style.tempo else STILL)
        }
        cost += ((System.nanoTime() - at) / 1e6f - cost) * 0.1f
    }

    fun swap(s: Space) {
        val f = front; front = back; back = f
        atlas = s.atlas
        shown.intValue++
    }

    fun draw(c: Canvas) { atlas?.let { front.draw(c, it) } }

    companion object {
        /** The moment a world shows when nothing may move. */
        const val STILL = 12f
    }
}

/** The hour of the day in half hours, kept up to date while the world is on the screen. */
@Composable
private fun rememberHalfHour(fixed: Float?): Int {
    var now by remember { mutableIntStateOf(halfHour(LocalTime.now())) }
    if (fixed == null) LaunchedEffect(Unit) { while (true) { delay(120_000); now = halfHour(LocalTime.now()) } }
    return if (fixed != null) (fixed * 2f).toInt().coerceIn(0, 47) else now
}

internal fun halfHour(t: LocalTime): Int = t.hour * 2 + t.minute / 30

/**
 * A world in space behind the app. Until it is built (a moment, in the background) the sky
 * shows alone; then the world lights up. [rig] null: a small window into a world, which
 * stays where it is. [covered] tells when the world hides the sky completely.
 */
@Composable
internal fun SpaceScene(world: WorldStyle, dark: Boolean, fx: Fx, rig: SpaceRig?, size: IntSize, covered: MutableState<Boolean>, onFailed: () -> Unit) {
    val life = LocalWorldLife.current
    val clock = LocalCosmicClock.current
    val parallax = LocalParallax.current
    val half = rememberHalfHour(rig?.hour)
    val detail = if (rig == null) minOf(1, fx.detail) else fx.detail
    val key = SpaceKey(world.theme, dark, detail, half, WorldLife.lit(life.glow))
    var space by remember { mutableStateOf(SpaceStore.peek(key)) }
    LaunchedEffect(key) {
        // The hour is being turned: build only where it comes to rest.
        if (space != null && rig?.hour != null && SpaceStore.peek(key) == null) delay(110)
        val made = withContext(SpaceThreads.context) {
            runCatching { SpaceStore.get(key, world) }.onFailure { Log.w("Space", "the world could not be built", it) }.getOrNull()
        }
        if (made == null) onFailed() else space = made
    }
    val s = space?.takeIf { it.kit.style === world } ?: run { covered.value = false; return }
    val stage = remember { SpaceStage() }
    val tilt = if (rig != null) rememberGyroTilt(fx.gyro) else null
    val memories by rememberUpdatedState(life.memories)
    val awake by rememberUpdatedState(life.awake)
    val appear = remember(world) { Animatable(if (fx.reducedMotion || !fx.motion) 1f else 0f) }
    LaunchedEffect(world) { appear.animateTo(1f, tween(900)); covered.value = !s.open }

    LaunchedEffect(s, size, rig, fx.motion, fx.frameMs) {
        // Sixty pictures a second are enough for a slow world; the display keeps its own pace for the rest.
        val step = maxOf(16L, fx.frameMs) / 1000f
        snapshotFlow {
            val look = rig?.look
            val gyro = tilt?.value ?: Offset.Zero
            SpaceInput(
                t = if (fx.motion) (clock.time.value / step).toInt() * step else 0f, w = size.width, h = size.height,
                station = rig?.station ?: Station.UNIVERSE, moving = fx.motion,
                scroll = if (fx.parallax && look == null) parallax.offset.floatValue else 0f, tiltX = gyro.x, tiltY = gyro.y,
                yaw = look?.yaw?.floatValue ?: 0f, pitch = look?.pitch?.floatValue ?: 0f, ahead = look?.ahead?.floatValue ?: 0f, aside = look?.aside?.floatValue ?: 0f,
                visit = look != null,
            )
        }.conflate().collect { i ->
            withContext(SpaceThreads.context) { stage.work(s, i, memories, awake) }
            stage.swap(s)
            rig?.look?.let { l ->
                l.facing = stage.pilot.facing
                // Steps into a wall do not count: turning back, the way is free at once.
                if (abs(stage.pilot.wallX) > 0.02f) l.aside.floatValue -= stage.pilot.wallX * 0.5f
                if (abs(stage.pilot.wallZ) > 0.02f) l.ahead.floatValue -= stage.pilot.wallZ * 0.5f
            }
        }
    }
    val soft by animateFloatAsState(if (rig == null || rig.look != null || !fx.depth) 0f else blurOf(rig.station), tween(if (fx.motion) 1500 else 0), label = "depth")
    Canvas(
        Modifier.fillMaxSize().testTag("space").graphicsLayer {
            alpha = appear.value
            // Depth of field, on the profiles that have it.
            renderEffect = if (soft > 0.15f && Build.VERSION.SDK_INT >= 31) BlurEffect(soft.dp.toPx(), soft.dp.toPx(), TileMode.Clamp) else null
            compositingStrategy = if (appear.value < 1f) CompositingStrategy.Offscreen else CompositingStrategy.Auto
        },
    ) {
        if (stage.shown.intValue > 0) drawIntoCanvas { stage.draw(it.nativeCanvas) }
    }
}
