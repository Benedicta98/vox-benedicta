package hu.voxbenedicta.repertoire.ui.space

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.sin
import kotlin.random.Random

/** Paints every surface of a scene into one picture, so the whole scene needs one texture. */
class AtlasPainter(val size: Int = 1024) {
    val bitmap: Bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    private val canvas = Canvas(bitmap)
    private var x = 0
    private var y = 0
    private var row = 0

    /** A tile of [w]×[h] painted by [draw] in its own coordinates. */
    fun tile(w: Int, h: Int, draw: Canvas.(w: Float, h: Float) -> Unit): Region {
        if (x + w > size) { x = 0; y += row; row = 0 }
        check(y + h <= size) { "the atlas is full" }
        val at = canvas.save()
        canvas.translate(x.toFloat(), y.toFloat())
        canvas.clipRect(0f, 0f, w.toFloat(), h.toFloat())
        canvas.draw(w.toFloat(), h.toFloat())
        canvas.restoreToCount(at)
        val r = Region(x + 1.5f, y + 1.5f, x + w - 1.5f, y + h - 1.5f)
        x += w
        row = maxOf(row, h)
        return r
    }

    // ───────── what every scene has ─────────

    val white: Region = tile(16, 16) { _, _ -> drawColor(Color.WHITE) }
    /** Soft across, even along: beams and threads. */
    val line: Region = tile(16, 32) { w, h -> drawRect(0f, 0f, w, h, Paint().apply { shader = LinearGradient(0f, 0f, 0f, h, intArrayOf(0x00FFFFFF, 0x66FFFFFF, -1, 0x66FFFFFF, 0x00FFFFFF), floatArrayOf(0f, 0.32f, 0.5f, 0.68f, 1f), Shader.TileMode.CLAMP) }) }
    /** A shaft of light: soft at its sides, fading towards its foot. */
    val shaft: Region = tile(64, 128) { w, h ->
        val px = IntArray(64 * 128) { i ->
            val u = (i % 64) / 63f
            val v = (i / 64) / 127f
            val a = sin(u * PI_F) * sin(u * PI_F) * (1f - v) * (v / 0.16f).coerceAtMost(1f) * 1.12f * (0.75f + 0.25f * sin(u * 23f) * sin(u * 9f))
            ((a.coerceIn(0f, 1f) * 255).toInt() shl 24) or 0xFFFFFF
        }
        drawBitmap(Bitmap.createBitmap(px, 64, 128, Bitmap.Config.ARGB_8888), 0f, 0f, null)
        check(w > 0 && h > 0)
    }
    val glow: Region = tile(128, 128) { w, h ->
        drawRect(0f, 0f, w, h, Paint().apply {
            shader = RadialGradient(w / 2, h / 2, w / 2, intArrayOf(-1, 0x8CFFFFFF.toInt(), 0x33FFFFFF, 0x0DFFFFFF, 0x00FFFFFF), floatArrayOf(0f, 0.14f, 0.38f, 0.7f, 1f), Shader.TileMode.CLAMP)
        })
    }
    val star: Region = tile(128, 128) { w, h ->
        val c = w / 2
        drawRect(0f, 0f, w, h, Paint().apply { shader = RadialGradient(c, c, c * 0.5f, intArrayOf(-1, 0x4DFFFFFF, 0x00FFFFFF), floatArrayOf(0f, 0.25f, 1f), Shader.TileMode.CLAMP) })
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        for (k in 0 until 4) {
            save(); rotate(90f * k, c, c)
            p.shader = LinearGradient(c, c, c, 2f, intArrayOf(-1, 0x66FFFFFF, 0x00FFFFFF), null, Shader.TileMode.CLAMP)
            drawPath(Path().apply { moveTo(c - 3f, c); lineTo(c, 2f); lineTo(c + 3f, c); close() }, p)
            restore()
        }
    }
    val flame: Region = tile(64, 96) { w, h ->
        fun drop(k: Float, c: Int, blur: Float) {
            val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = c; maskFilter = android.graphics.BlurMaskFilter(blur, android.graphics.BlurMaskFilter.Blur.NORMAL) }
            val hh = h * 0.78f * k
            val foot = h * 0.94f - (1 - k) * h * 0.06f
            drawPath(Path().apply {
                moveTo(w / 2, foot - hh)
                cubicTo(w / 2 + hh * 0.3f, foot - hh * 0.45f, w / 2 + hh * 0.22f, foot, w / 2, foot)
                cubicTo(w / 2 - hh * 0.22f, foot, w / 2 - hh * 0.3f, foot - hh * 0.45f, w / 2, foot - hh)
                close()
            }, p)
        }
        drop(1f, 0x66FF8A2A, 6f); drop(0.82f, 0xE6FFC05A.toInt(), 3f); drop(0.55f, 0xFFFFF3C8.toInt(), 2f)
    }
    val cloud: Region = tile(128, 128) { w, _ ->
        val n = w.toInt()
        val px = IntArray(n * n) { i ->
            val u = (i % n) / (n - 1f) * 2 - 1
            val v = (i / n) / (n - 1f) * 2 - 1
            val d = (1f - (u * u + v * v)).coerceIn(0f, 1f)
            val a = d * d * (0.35f + 0.9f * fbm(u * 2.4f + 5f, v * 2.4f + 3f, 71))
            ((a.coerceIn(0f, 1f) * 200).toInt() shl 24) or 0xFFFFFF
        }
        drawBitmap(Bitmap.createBitmap(px, n, n, Bitmap.Config.ARGB_8888), 0f, 0f, null)
    }
    /** Quaver, crotchet, joined quavers: light in the shape of music. */
    val notes: List<Region> = List(3) { k ->
        tile(64, 64) { w, h ->
            val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
            fun head(cx: Float, cy: Float) { save(); rotate(-22f, cx, cy); drawOval(RectF(cx - 9f, cy - 6.5f, cx + 9f, cy + 6.5f), p); restore() }
            fun stem(cx: Float, cy: Float, top: Float) = drawRect(cx + 5.6f, top, cx + 8.6f, cy, p)
            when (k) {
                0 -> { head(24f, 48f); stem(24f, 48f, 10f); drawPath(Path().apply { moveTo(32f, 10f); cubicTo(34f, 22f, 50f, 24f, 44f, 42f); cubicTo(46f, 30f, 38f, 28f, 32f, 24f); close() }, p) }
                1 -> { head(28f, 48f); stem(28f, 48f, 8f) }
                else -> { head(16f, 50f); stem(16f, 50f, 14f); head(44f, 46f); stem(44f, 46f, 10f); drawPath(Path().apply { moveTo(21.6f, 14f); lineTo(52.6f, 9f); lineTo(52.6f, 17f); lineTo(21.6f, 22f); close() }, p) }
            }
            check(w > 0 && h > 0)
        }
    }

    // ───────── surfaces ─────────

    /** Grey stone: a lightness map that takes the colour of the body it covers. */
    fun stone(n: Int = 192, courses: Int = 0, seed: Int = 1, contrast: Float = 0.35f): Region = tile(n, n) { w, h ->
        val px = IntArray(n * n) { i ->
            val u = (i % n) / n.toFloat()
            val v = (i / n) / n.toFloat()
            val g = 0.86f + contrast * (fbm(u * 7f, v * 7f, seed) - 0.5f) + 0.12f * (fbm(u * 34f, v * 34f, seed + 9) - 0.5f)
            grey(g)
        }
        drawBitmap(Bitmap.createBitmap(px, n, n, Bitmap.Config.ARGB_8888), 0f, 0f, null)
        if (courses > 0) {
            val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = n / 100f; color = 0x48000000 }
            val q = Paint(p).apply { color = 0x26FFFFFF; strokeWidth = n / 140f }
            val ch = h / courses
            for (k in 0..courses) {
                drawLine(0f, k * ch, w, k * ch, p); drawLine(0f, k * ch + n / 80f, w, k * ch + n / 80f, q)
                val shift = if (k % 2 == 0) 0f else w / 4
                for (j in 0..2) drawLine(shift + j * w / 2, k * ch, shift + j * w / 2, (k + 1) * ch, p)
            }
        }
    }

    fun wood(n: Int = 128, seed: Int = 3): Region = tile(n, n) { _, _ ->
        val px = IntArray(n * n) { i ->
            val u = (i % n) / n.toFloat()
            val v = (i / n) / n.toFloat()
            val g = fbm(u * 18f + 0.6f * fbm(u * 3f, v * 2f, seed), v * 1.6f, seed)
            grey(0.7f + 0.5f * (g - 0.35f))
        }
        drawBitmap(Bitmap.createBitmap(px, n, n, Bitmap.Config.ARGB_8888), 0f, 0f, null)
    }

    /** A page of music: warm paper, five-line staves and notes. */
    fun music(w: Int = 160, h: Int = 208, seed: Int = 5, staves: Int = 6, ink: Int = 0xFF3A2614.toInt(), paper: Int = 0xFFF3E4C2.toInt()): Region = tile(w, h) { fw, fh ->
        drawColor(paper)
        drawRect(0f, 0f, fw, fh, Paint().apply { shader = LinearGradient(0f, 0f, fw, 0f, intArrayOf(0x33704A1E, 0x00704A1E, 0x00704A1E, 0x22704A1E), floatArrayOf(0f, 0.16f, 0.85f, 1f), Shader.TileMode.CLAMP) })
        val rnd = Random(seed)
        val line = Paint().apply { color = ink; alpha = 150; strokeWidth = 1f }
        val note = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = ink }
        val m = fw * 0.1f
        val sh = (fh - 2 * m) / staves
        for (s in 0 until staves) {
            val top = m + s * sh + sh * 0.22f
            val gap = sh * 0.115f
            for (k in 0..4) drawLine(m, top + k * gap, fw - m, top + k * gap, line)
            var x = m + 10f
            while (x < fw - m - 6f) {
                val st = rnd.nextInt(-1, 9)
                val ny = top + st * gap / 2
                drawOval(RectF(x - gap * 0.62f, ny - gap * 0.45f, x + gap * 0.62f, ny + gap * 0.45f), note)
                val up = st > 3
                drawRect(if (up) x + gap * 0.4f else x - gap * 0.6f, if (up) ny - gap * 3 else ny, if (up) x + gap * 0.62f else x - gap * 0.4f, if (up) ny else ny + gap * 3, note)
                x += gap * (1.7f + rnd.nextFloat() * 1.6f)
            }
        }
    }

    /** Rows of book spines, gilded and worn: a shelf seen from the front. */
    fun books(w: Int = 256, h: Int = 64, seed: Int, colors: List<Int>): Region = tile(w, h) { fw, fh ->
        drawColor(0xFF120C08.toInt())
        val rnd = Random(seed)
        var x = 1f
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        while (x < fw - 5) {
            val bw = 8f + rnd.nextFloat() * 13f
            val bh = fh * (0.7f + rnd.nextFloat() * 0.26f)
            if (rnd.nextFloat() < 0.06f) { x += bw; continue }
            val c = colors[rnd.nextInt(colors.size)]
            val lean = if (rnd.nextFloat() < 0.08f) 7f else 0f
            save(); rotate(lean, x + bw, fh)
            p.shader = LinearGradient(x, 0f, x + bw, 0f, intArrayOf(shade(c, 0.45f), shade(c, 1.15f), shade(c, 0.95f), shade(c, 0.4f)), floatArrayOf(0f, 0.3f, 0.65f, 1f), Shader.TileMode.CLAMP)
            drawRect(x, fh - bh, x + bw - 1f, fh, p)
            p.shader = null
            p.color = 0xCCE0B45A.toInt()
            val bands = rnd.nextInt(2, 5)
            for (b in 0 until bands) { val by = fh - bh + bh * (0.12f + 0.76f * b / (bands - 1f)); drawRect(x + 0.5f, by, x + bw - 1.5f, by + 1.2f, p) }
            if (rnd.nextFloat() < 0.5f) { p.color = 0x99E0B45A.toInt(); drawRect(x + bw * 0.28f, fh - bh * 0.62f, x + bw * 0.68f, fh - bh * 0.44f, p) }
            restore()
            x += bw
        }
    }

    /** Bronze and brass: a light band wrapped around a turned body. */
    val metal: Region = tile(128, 32) { w, h ->
        drawRect(0f, 0f, w, h, Paint().apply {
            shader = LinearGradient(0f, 0f, w, 0f, intArrayOf(0xFF6A6A6A.toInt(), 0xFFD8D8D8.toInt(), -1, 0xFFB0B0B0.toInt(), 0xFF5A5A5A.toInt(), 0xFFA8A8A8.toInt(), 0xFFF4F4F4.toInt(), 0xFF6A6A6A.toInt()), floatArrayOf(0f, 0.16f, 0.24f, 0.4f, 0.55f, 0.72f, 0.82f, 1f), Shader.TileMode.CLAMP)
        })
    }

    companion object {
        fun grey(v: Float): Int { val g = (v.coerceIn(0f, 1f) * 255).toInt(); return (255 shl 24) or (g shl 16) or (g shl 8) or g }

        fun shade(c: Int, f: Float): Int {
            fun k(s: Int) = (((c shr s) and 0xFF) * f).toInt().coerceIn(0, 255)
            return (255 shl 24) or (k(16) shl 16) or (k(8) shl 8) or k(0)
        }

        fun blend(a: Int, b: Int, f: Float): Int {
            fun k(s: Int) = (((a shr s) and 0xFF) + ((((b shr s) and 0xFF) - ((a shr s) and 0xFF)) * f)).toInt().coerceIn(0, 255)
            return (255 shl 24) or (k(16) shl 16) or (k(8) shl 8) or k(0)
        }

        private fun hash(x: Int, y: Int, seed: Int): Float {
            var h = x * 374761393 + y * 668265263 + seed * 2147483629
            h = (h xor (h ushr 13)) * 1274126177
            return ((h xor (h ushr 16)) and 0xFFFFFF) / 16777215f
        }

        fun noise(x: Float, y: Float, seed: Int): Float {
            val xi = floor(x).toInt(); val yi = floor(y).toInt()
            val a = x - xi; val b = y - yi
            val u = a * a * (3 - 2 * a); val v = b * b * (3 - 2 * b)
            val t = hash(xi, yi, seed) * (1 - u) + hash(xi + 1, yi, seed) * u
            val q = hash(xi, yi + 1, seed) * (1 - u) + hash(xi + 1, yi + 1, seed) * u
            return t * (1 - v) + q * v
        }

        fun fbm(x: Float, y: Float, seed: Int, octaves: Int = 4): Float {
            var s = 0f; var a = 0.5f; var fx = x; var fy = y; var n = 0f
            for (o in 0 until octaves) { s += a * noise(fx, fy, seed + o * 31); n += a; a *= 0.5f; fx *= 2.03f; fy *= 2.03f }
            return s / n
        }

        /** The map of a planet: bands of cloud, or continents. */
        fun AtlasPainter.planet(w: Int, h: Int, colors: List<Int>, seed: Int, bands: Boolean): Region = tile(w, h) { _, _ ->
            val px = IntArray(w * h) { i ->
                val u = (i % w) / w.toFloat()
                val v = (i / w) / (h - 1f)
                // Sampled on the ball itself: the map closes behind the planet and does not pinch at its poles.
                val lat = (v - 0.5f) * PI_F
                val cx = cos(u * TAU_F) * cos(lat); val cz = sin(u * TAU_F) * cos(lat); val cy = sin(lat)
                val f = if (bands) {
                    val warp = fbm(cx * 2.6f + cy * 1.7f + 3f, cz * 2.6f + cy * 4.1f, seed) - 0.5f
                    val fine = fbm(cx * 3f + 9f, cy * 26f + cz * 1.4f, seed + 5) - 0.5f
                    (0.5f + 0.34f * sin((v + warp * 0.045f) * 27f) + 0.16f * sin((v + warp * 0.03f) * 61f) + 0.5f * fine).coerceIn(0f, 1f)
                } else fbm(cx * 2.3f + cy * 1.4f + 7f, cz * 2.3f + cy * 2.9f + 4f, seed, 5).let { ((it - 0.32f) * 2.6f).coerceIn(0f, 1f) }
                val k = f * (colors.size - 1)
                val a = k.toInt().coerceIn(0, colors.size - 2)
                blend(colors[a], colors[a + 1], k - a)
            }
            drawBitmap(Bitmap.createBitmap(px, w, h, Bitmap.Config.ARGB_8888), 0f, 0f, null)
        }

        /** Coloured glass in leaded tracery. */
        fun Canvas.glass(w: Float, h: Float, colors: List<Int>, seed: Int, cells: Int) {
            val rnd = Random(seed)
            drawColor(0xFF0A0806.toInt())
            val p = Paint(Paint.ANTI_ALIAS_FLAG)
            val lead = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = w / 48f; color = 0xFF0B0806.toInt() }
            val cw = w / cells
            val rows = (h / cw).toInt() + 1
            for (j in 0 until rows) for (i in 0 until cells) {
                val c = colors[(abs(i - (cells - 1) / 2f).toInt() + j + rnd.nextInt(2)) % colors.size]
                val x = i * cw
                val y = j * cw
                p.color = shade(c, 0.7f + rnd.nextFloat() * 0.6f)
                val path = Path().apply { moveTo(x + cw / 2, y); lineTo(x + cw, y + cw / 2); lineTo(x + cw / 2, y + cw); lineTo(x, y + cw / 2); close() }
                p.style = Paint.Style.FILL
                drawPath(path, p); drawPath(path, lead)
                p.color = shade(c, 0.45f + rnd.nextFloat() * 0.3f)
                val gap = Path().apply { moveTo(x, y + cw / 2); lineTo(x + cw / 2, y + cw); lineTo(x, y + cw * 1.5f); lineTo(x - cw / 2, y + cw); close() }
                drawPath(gap, p); drawPath(gap, lead)
            }
        }
    }
}
