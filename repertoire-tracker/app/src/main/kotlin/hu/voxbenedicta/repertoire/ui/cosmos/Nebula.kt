package hu.voxbenedicta.repertoire.ui.cosmos

import android.graphics.Bitmap
import android.util.LruCache
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.toArgb
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/**
 * Procedural nebulae: domain-warped fractal noise, painted once per world and size on a
 * background thread and kept in a small cache. At runtime it is only drawn and gently
 * moved, which keeps the cosmos cheap on the battery.
 */
object Nebula {
    private val cache = LruCache<String, ImageBitmap>(8)

    private fun hash(x: Int, y: Int, seed: Int): Float {
        var h = x * 374761393 + y * 668265263 + seed * 2147483647
        h = (h xor (h ushr 13)) * 1274126177
        h = h xor (h ushr 16)
        return (h and 0xFFFFFF) / 16777215f
    }

    private fun smooth(t: Float) = t * t * (3 - 2 * t)

    private fun noise(x: Float, y: Float, seed: Int): Float {
        val xi = floor(x).toInt()
        val yi = floor(y).toInt()
        val xf = smooth(x - xi)
        val yf = smooth(y - yi)
        val a = hash(xi, yi, seed)
        val b = hash(xi + 1, yi, seed)
        val c = hash(xi, yi + 1, seed)
        val d = hash(xi + 1, yi + 1, seed)
        val top = a + (b - a) * xf
        val bottom = c + (d - c) * xf
        return top + (bottom - top) * yf
    }

    private fun fbm(x: Float, y: Float, seed: Int, octaves: Int = 5): Float {
        var sum = 0f
        var amp = 0.5f
        var fx = x
        var fy = y
        var norm = 0f
        for (o in 0 until octaves) {
            sum += amp * noise(fx, fy, seed + o * 31)
            norm += amp
            amp *= 0.5f
            fx *= 2.03f
            fy *= 2.03f
        }
        return sum / norm
    }

    private fun lerpC(a: Color, b: Color, t: Float): Color {
        val k = t.coerceIn(0f, 1f)
        return Color(a.red + (b.red - a.red) * k, a.green + (b.green - a.green) * k, a.blue + (b.blue - a.blue) * k, 1f)
    }

    /** Pixels of a nebula of [w]×[h]; [intensity] scales its opacity. */
    fun paint(w: Int, h: Int, colors: List<Color>, seed: Int, intensity: Float): Bitmap {
        val px = IntArray(w * h)
        val scale = 3.2f / max(w, h)
        val c0 = colors.getOrElse(0) { Color.DarkGray }
        val c1 = colors.getOrElse(1) { c0 }
        val c2 = colors.getOrElse(2) { c1 }
        val c3 = colors.getOrElse(3) { c2 }
        for (y in 0 until h) {
            for (x in 0 until w) {
                val u = x * scale
                val v = y * scale
                // Domain warp: clouds folding into themselves.
                val qx = fbm(u + 1.7f, v + 9.2f, seed, 4)
                val qy = fbm(u + 8.3f, v + 2.8f, seed + 7, 4)
                val n = fbm(u + 2.2f * qx, v + 2.2f * qy, seed + 13)
                val lanes = fbm(u * 2.4f + 4f, v * 2.4f, seed + 29, 3)
                var col = lerpC(c0, c1, (n - 0.35f) * 2.2f)
                col = lerpC(col, c2, (qx - 0.45f) * 2.6f)
                // Bright cores where the clouds are densest.
                col = lerpC(col, c3, ((n - 0.62f) * 4f).coerceIn(0f, 1f) * 0.8f)
                val dust = ((lanes - 0.55f) * 3f).coerceIn(0f, 1f)
                var a = ((n - 0.38f) * 2.1f).coerceIn(0f, 1f)
                a = a * kotlin.math.sqrt(a) * (1f - dust * 0.55f) * intensity
                // Soft vignette so the nebula never fights the content.
                val dx = x / w.toFloat() - 0.5f
                val dy = y / h.toFloat() - 0.42f
                val vig = (1.15f - sqrt(dx * dx * 1.6f + dy * dy) * 1.3f).coerceIn(0.25f, 1f)
                a = min(1f, a * vig)
                px[y * w + x] = col.copy(alpha = a).toArgb()
            }
        }
        return Bitmap.createBitmap(px, w, h, Bitmap.Config.ARGB_8888)
    }

    private fun key(world: WorldStyle, w: Int, h: Int, dark: Boolean, intensity: Float) =
        "${world.theme.key}:$w:$h:$dark:${(intensity * 10).toInt()}"

    fun cached(world: WorldStyle, w: Int, h: Int, dark: Boolean, intensity: Float): ImageBitmap? = cache.get(key(world, w, h, dark, intensity))

    suspend fun render(world: WorldStyle, w: Int, h: Int, dark: Boolean, intensity: Float): ImageBitmap {
        val k = key(world, w, h, dark, intensity)
        cache.get(k)?.let { return it }
        val bmp = withContext(Dispatchers.Default) {
            val colors = if (dark) world.nebula else world.nebula.map { it.copy(alpha = 1f) }
            paint(w, h, colors, world.seed, if (dark) intensity else intensity * 0.45f).asImageBitmap()
        }
        cache.put(k, bmp)
        return bmp
    }
}

/**
 * The nebula of [world] for a view of [widthPx]×[heightPx], rendered at a quarter of the
 * resolution (it is soft anyway). Null until ready.
 */
@Composable
fun rememberNebula(world: WorldStyle, widthPx: Int, heightPx: Int, dark: Boolean, intensity: Float = 0.75f): ImageBitmap? {
    val w = ((widthPx / 4) / 16 * 16).coerceIn(64, 420)
    val h = ((heightPx / 4) / 16 * 16).coerceIn(64, 900)
    val bmp by produceState(Nebula.cached(world, w, h, dark, intensity), world, w, h, dark, intensity) {
        if (value == null) value = Nebula.render(world, w, h, dark, intensity)
    }
    return bmp
}
