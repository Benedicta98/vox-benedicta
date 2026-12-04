package hu.voxbenedicta.lifequest.ui.cards

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.graphicsLayer

/**
 * Tilt of the phone as a card tilt in degrees (x = forward/back, y = left/right), measured
 * from the way the phone is being held: the rest position follows slowly, so the card only
 * answers to movement, never to the angle the phone happens to rest at. Uses the gravity
 * sensor (or the accelerometer, smoothed) and listens only while a card is on screen and
 * the "gyroscope parallax" setting is on. Null when disabled or unavailable.
 */
@Composable
fun rememberGyroTilt(enabled: Boolean): State<Offset>? {
    val context = LocalContext.current
    if (!enabled) return null
    val manager = remember(context) { context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager }
    val sensor = remember(manager) { manager?.getDefaultSensor(Sensor.TYPE_GRAVITY) ?: manager?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) }
    if (manager == null || sensor == null) return null
    val state = remember { mutableStateOf(Offset.Zero) }
    DisposableEffect(manager, sensor) {
        val filter = GyroFilter()
        val listener = object : SensorEventListener {
            override fun onSensorChanged(event: SensorEvent) {
                state.value = filter.next(event.values[0], event.values[1])
            }

            override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
        }
        manager.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_GAME)
        onDispose { manager.unregisterListener(listener) }
    }
    return state
}

/** Smoothing and re-centring of gravity readings into a gentle card tilt (pure, testable). */
class GyroFilter(private val maxDegrees: Float = 12f) {
    private var gx = Float.NaN
    private var gy = 0f
    private var bx = 0f
    private var by = 0f

    /** [x], [y]: gravity along the screen's axes (m/s²). Returns the tilt in degrees. */
    fun next(x: Float, y: Float): Offset {
        if (gx.isNaN()) { gx = x; gy = y; bx = x; by = y }
        gx += (x - gx) * 0.25f
        gy += (y - gy) * 0.25f
        // The rest position drifts after the hand (about two seconds at 50 Hz).
        bx += (gx - bx) * 0.012f
        by += (gy - by) * 0.012f
        val k = 57.3f / SensorManager.GRAVITY_EARTH * 0.9f
        return Offset(
            ((gy - by) * k).coerceIn(-maxDegrees, maxDegrees),
            (-(gx - bx) * k).coerceIn(-maxDegrees, maxDegrees),
        )
    }
}

/**
 * A collectible card leaning with the phone: it turns a few degrees after the hand and a soft
 * sheen slides across it. Nothing happens without [tilt] (setting off, no sensor, Eco profile).
 */
fun androidx.compose.ui.Modifier.gyroTilt(tilt: State<Offset>?, sheen: androidx.compose.ui.graphics.Color = androidx.compose.ui.graphics.Color.White): androidx.compose.ui.Modifier {
    if (tilt == null) return this
    return this
        .graphicsLayer {
            val t = tilt.value
            rotationX = t.x
            rotationY = t.y
            cameraDistance = 14f * density
        }
        .drawWithContent {
            drawContent()
            val t = tilt.value
            val u = (t.y / 12f).coerceIn(-1f, 1f)
            val v = (t.x / 12f).coerceIn(-1f, 1f)
            val cx = size.width * (0.5f - 0.55f * u)
            val cy = size.height * (0.5f + 0.45f * v)
            val a = (kotlin.math.abs(u) + kotlin.math.abs(v)).coerceAtMost(1f) * 0.16f
            if (a > 0.005f) {
                drawRect(
                    androidx.compose.ui.graphics.Brush.linearGradient(
                        listOf(androidx.compose.ui.graphics.Color.Transparent, sheen.copy(alpha = a), androidx.compose.ui.graphics.Color.Transparent),
                        Offset(cx - size.width * 0.4f, cy - size.height * 0.4f), Offset(cx + size.width * 0.4f, cy + size.height * 0.4f),
                    ),
                )
            }
        }
}
