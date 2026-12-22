package hu.voxbenedicta.repertoire.ui.cosmos

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.PowerManager
import android.provider.Settings
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.grid.LazyGridState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableFloatState
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.VisualQuality

/** How a ceremony (level-up, world unlock, completion) is staged. */
enum class Staging {
    /** Reduced motion: shown fully formed with a soft cross-fade; nothing flies, zooms or flashes. */
    STILL,
    /** Fades and forms in place, no camera moves. */
    SIMPLE,
    /** Bursts, particles and staged reveals. */
    FULL,
    /** Everything, with camera moves, depth of field and light sweeps. */
    CINEMATIC,
}

/**
 * The effective visual budget, resolved from the graphics profile, the separate switches, the
 * reduced-motion setting, the system's animation setting and the battery saver. Every effect
 * asks this before drawing or moving.
 */
@Immutable
data class Fx(
    val quality: VisualQuality,
    /** Continuous ambient motion (twinkle, drift, shimmer, rays). */
    val motion: Boolean,
    val particles: Int,
    val starDensity: Float,
    val parallax: Boolean,
    /** Holographic sweeps on cards and gilded highlights. */
    val shimmer: Boolean,
    /** 3D tilt of collectible cards under the finger. */
    val tilt: Boolean,
    /** Target frame interval of ambient motion (ms); 8 allows 120 Hz on displays that have it. */
    val frameMs: Long,
    /** Reduced because of the battery saver (shown in Settings). */
    val batteryReduced: Boolean = false,
    /** Animated light: halos, rays, glints, candle flicker, slow changes of lighting. */
    val lights: Boolean = false,
    /** Depth of field: background layers soften while a ceremony is in focus (API 31+). */
    val depth: Boolean = false,
    /** Scene richness 0..3: how many living elements a world shows. */
    val detail: Int = 0,
    val staging: Staging = Staging.SIMPLE,
    /** Cards follow the phone's tilt. */
    val gyro: Boolean = false,
    /** Ask the display for its highest refresh rate (120 Hz where available). */
    val highRefresh: Boolean = false,
    /** Ask for 60 Hz to save energy. */
    val lowRefresh: Boolean = false,
    /** Nothing moves on its own and ceremonies never fly or flash. */
    val reducedMotion: Boolean = false,
    /** The worlds stand in space (6.1); off: they are painted. */
    val space: Boolean = false,
) {
    /** Particles inside ceremonies and micro-events (not the ambient ones). */
    val bursts: Boolean get() = particles > 0 && staging >= Staging.FULL

    companion object {
        val CALM_STATIC = Fx(VisualQuality.CALM, motion = false, particles = 0, starDensity = 0.45f, parallax = false, shimmer = false, tilt = false, frameMs = 1000, lowRefresh = true)

        fun profile(q: VisualQuality): Fx = when (q) {
            VisualQuality.CALM -> CALM_STATIC
            VisualQuality.BALANCED -> Fx(q, motion = true, particles = 22, starDensity = 0.7f, parallax = true, shimmer = false, tilt = true, frameMs = 33, lights = true, detail = 1, staging = Staging.FULL, lowRefresh = true, space = true)
            VisualQuality.HIGH -> Fx(q, motion = true, particles = 44, starDensity = 0.9f, parallax = true, shimmer = true, tilt = true, frameMs = 16, lights = true, detail = 2, staging = Staging.FULL, space = true)
            VisualQuality.ULTRA -> Fx(q, motion = true, particles = 64, starDensity = 1f, parallax = true, shimmer = true, tilt = true, frameMs = 8, lights = true, depth = true, detail = 3, staging = Staging.CINEMATIC, highRefresh = true, space = true)
            VisualQuality.CINEMATIC -> Fx(q, motion = true, particles = 96, starDensity = 1.15f, parallax = true, shimmer = true, tilt = true, frameMs = 8, lights = true, depth = true, detail = 3, staging = Staging.CINEMATIC, highRefresh = true, space = true)
        }

        fun resolve(s: AppSettings, systemAnimationsOff: Boolean, powerSave: Boolean): Fx {
            val reduced = powerSave && s.reduceOnBatterySaver
            val q = if (reduced) VisualQuality.CALM else s.visualQuality
            val still = s.reducedMotion || systemAnimationsOff
            val canMove = s.animationsEnabled && !still
            val base = profile(q)
            return base.copy(
                motion = base.motion && canMove,
                particles = if (canMove && s.particlesEnabled) base.particles else 0,
                parallax = base.parallax && s.parallaxEnabled && canMove,
                shimmer = base.shimmer && canMove,
                tilt = base.tilt && canMove,
                batteryReduced = reduced,
                lights = base.lights && s.lightEffects,
                depth = base.depth && canMove,
                gyro = s.gyroParallax && base.tilt && canMove,
                staging = when {
                    still -> Staging.STILL
                    !s.animationsEnabled -> Staging.SIMPLE
                    else -> base.staging
                },
                highRefresh = base.highRefresh && !reduced,
                reducedMotion = still,
                space = base.space && s.world3d,
            )
        }
    }
}

val LocalFx = staticCompositionLocalOf { Fx.CALM_STATIC }

/** One shared clock for every ambient effect; read it only inside draw lambdas. */
class CosmicClock(val time: State<Float>)

val LocalCosmicClock = staticCompositionLocalOf { CosmicClock(mutableFloatStateOf(0f)) }

/** Scroll depth shared by the backdrop layers (px). */
class Parallax {
    val offset: MutableFloatState = mutableFloatStateOf(0f)
}

val LocalParallax = staticCompositionLocalOf { Parallax() }

/** Is the system battery saver on? Updates live. */
@Composable
fun rememberPowerSave(): Boolean {
    val context = LocalContext.current
    var on by remember { mutableStateOf(isPowerSave(context)) }
    DisposableEffect(context) {
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(c: Context?, i: Intent?) { on = isPowerSave(context) }
        }
        runCatching { context.registerReceiver(receiver, IntentFilter(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED)) }
        onDispose { runCatching { context.unregisterReceiver(receiver) } }
    }
    return on
}

private fun isPowerSave(context: Context): Boolean =
    runCatching { (context.getSystemService(Context.POWER_SERVICE) as? PowerManager)?.isPowerSaveMode == true }.getOrDefault(false)

/** "Remove animations" in the system accessibility settings. */
fun systemAnimationsOff(context: Context): Boolean =
    runCatching { Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }.getOrDefault(false)

/**
 * Provides the cosmic clock. It only ticks while the screen is resumed and motion is
 * allowed, and at most at the frame rate the visual budget allows.
 */
@Composable
fun CosmicClockProvider(fx: Fx, content: @Composable () -> Unit) {
    val time = remember { mutableFloatStateOf(0f) }
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val state by lifecycle.currentStateFlow.collectAsStateWithLifecycle()
    val running = fx.motion && state.isAtLeast(Lifecycle.State.RESUMED)
    if (running) {
        LaunchedEffect(fx.frameMs) {
            val base = time.floatValue
            var start = -1L
            var last = 0L
            while (true) {
                withFrameNanos { n ->
                    if (start < 0) start = n
                    val ms = (n - start) / 1_000_000
                    if (ms - last >= fx.frameMs - 2) {
                        last = ms
                        time.floatValue = base + ms / 1000f
                    }
                }
            }
        }
    }
    val clock = remember { CosmicClock(time) }
    CompositionLocalProvider(LocalCosmicClock provides clock, content = content)
}

/** Feeds the backdrop's depth layers from a list. */
@Composable
fun TrackParallax(state: LazyListState) {
    val p = LocalParallax.current
    val fx = LocalFx.current
    if (!fx.parallax) return
    LaunchedEffect(state) {
        snapshotFlow { state.firstVisibleItemIndex * 900f + state.firstVisibleItemScrollOffset }.collect { p.offset.floatValue = it }
    }
}

@Composable
fun TrackParallax(state: LazyGridState) {
    val p = LocalParallax.current
    val fx = LocalFx.current
    if (!fx.parallax) return
    LaunchedEffect(state) {
        snapshotFlow { state.firstVisibleItemIndex * 300f + state.firstVisibleItemScrollOffset }.collect { p.offset.floatValue = it }
    }
}

@Composable
fun TrackParallax(state: ScrollState) {
    val p = LocalParallax.current
    val fx = LocalFx.current
    if (!fx.parallax) return
    LaunchedEffect(state) { snapshotFlow { state.value.toFloat() }.collect { p.offset.floatValue = it } }
}
