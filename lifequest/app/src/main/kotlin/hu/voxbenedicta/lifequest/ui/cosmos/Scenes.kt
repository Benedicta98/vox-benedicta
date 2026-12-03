package hu.voxbenedicta.lifequest.ui.cosmos

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PointMode
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import hu.voxbenedicta.lifequest.domain.settings.VisualQuality
import hu.voxbenedicta.lifequest.ui.theme.Rt
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin
import kotlin.random.Random

private const val PIF = PI.toFloat()
private const val TWO_PI = (2 * PI).toFloat()

/**
 * A painted layer of a scene that never changes. It is drawn once into its own render
 * layer; scrolling only moves that layer (parallax), it is never repainted per frame.
 */
internal class StaticPlane(val depth: Float, val maxShift: Float, val paint: DrawScope.() -> Unit)

/** A world's scene: cached static planes plus the few small things that move with the clock. */
internal class SceneArt(val planes: List<StaticPlane>, val animate: (DrawScope.(t: Float) -> Unit)?)

/** Everything a scene builder needs to know. */
private class Painter(
    val world: WorldStyle,
    val w: Float,
    val h: Float,
    val d: Float,
    val dark: Boolean,
    /** Overall opacity of the scene (lower in light mode). */
    val a: Float,
    val sil: Color,
    val light: Color,
    val rich: Boolean,
) {
    val rnd = Random(world.seed * 13 + 1)
    val metal: Color = if (dark) world.metal[1] else world.metal[2]
}

/**
 * The world's painted scene. Geometry is built once per size; static planes live in their
 * own layers (moved by parallax only); the animated layer reads the cosmic clock in its
 * draw phase, and reads nothing at all when motion is off.
 */
@Composable
internal fun WorldScene(world: WorldStyle, dark: Boolean, fx: Fx, intensity: Float, widthPx: Int, heightPx: Int) {
    val clock = LocalCosmicClock.current
    val parallax = LocalParallax.current
    val c = Rt.colors
    val density = androidx.compose.ui.platform.LocalDensity.current.density
    val sil = if (dark) world.silhouette else lerp(c.outline, c.background, 0.3f)
    val light = if (dark) world.sceneLight else c.goldDeep
    val a = intensity * (if (dark) 1f else 0.55f)
    val rich = fx.quality == VisualQuality.CINEMATIC
    val w = widthPx.toFloat()
    val h = heightPx.toFloat()
    val art = remember(world, widthPx, heightPx, density, dark, a, sil, light, rich) {
        buildSceneArt(Painter(world, w, h, density, dark, a, sil, light, rich))
    }
    art.planes.forEach { plane ->
        Box(
            Modifier
                .fillMaxSize()
                .graphicsLayer { translationY = -(parallax.offset.floatValue * plane.depth).coerceIn(0f, h * plane.maxShift) }
                .drawBehind { plane.paint(this) },
        )
    }
    val anim = art.animate
    if (anim != null) {
        Box(Modifier.fillMaxSize().graphicsLayer().drawBehind { anim(if (fx.motion) clock.time.value * world.tempo else 0f) })
    }
    if (world.lightRays && dark) {
        Box(Modifier.fillMaxSize().graphicsLayer().drawBehind { lightRays(world, if (fx.motion) clock.time.value * world.tempo else 0f, fx.motion, a) })
    }
}

private fun buildSceneArt(p: Painter): SceneArt = when (p.world.scene) {
    SceneKind.ARCHIVE -> archive(p)
    SceneKind.OBSERVATORY -> observatory(p)
    SceneKind.FOREST -> forest(p)
    SceneKind.SYMPHONY -> symphony(p)
    SceneKind.MANUSCRIPT -> manuscript(p)
    SceneKind.CATHEDRAL -> cathedral(p)
    SceneKind.SACRED -> sacred(p)
    SceneKind.ATLANTIS -> atlantis(p)
    SceneKind.METROPOLIS -> metropolis(p)
    SceneKind.SKY_PALACE -> skyPalace(p)
    SceneKind.ANCIENT -> ancient(p)
    SceneKind.INFINITE -> infinite(p)
}

// ─────────────────────────────── Celestial Archive ───────────────────────────────

/** Book cloth: oxblood, navy, bottle green, tan, faded gold — muted so text stays king. */
private val BookColors = listOf(Color(0xFF6B2A2A), Color(0xFF26365E), Color(0xFF2C4A3A), Color(0xFF6E5236), Color(0xFF8A7038))

private class Bookcase(val outline: Path, val shelves: Path, val books: List<Path>, val gilt: Path, val tops: List<Offset>)

private fun bookcase(p: Painter, x0: Float, bw: Float, top: Float, bottom: Float, shelfGap: Float, scale: Float): Bookcase {
    val d = p.d
    val springing = top + bw / 2
    val outline = Path().apply {
        moveTo(x0, bottom); lineTo(x0, springing)
        arcTo(Rect(x0, top, x0 + bw, top + bw), 180f, 180f, false)
        lineTo(x0 + bw, bottom); close()
    }
    val shelves = Path()
    val books = List(BookColors.size) { Path() }
    val tops = ArrayList<Offset>()
    val inner0 = x0 + 4 * d * scale
    val inner1 = x0 + bw - 4 * d * scale
    var y = springing + shelfGap
    while (y < bottom - 2 * d) {
        shelves.moveTo(inner0, y); shelves.lineTo(inner1, y)
        var x = inner0 + p.rnd.nextFloat() * 2 * d
        while (x < inner1 - 2 * d) {
            val bwid = (1.4f + p.rnd.nextFloat() * 2.4f) * d * scale
            if (x + bwid > inner1) break
            if (p.rnd.nextFloat() < 0.07f) { x += bwid * 2; continue } // a gap on the shelf
            val bh = shelfGap * (0.52f + p.rnd.nextFloat() * 0.36f)
            books[p.rnd.nextInt(books.size)].addRect(Rect(x, y - bh, x + bwid, y - 0.6f * d))
            if (p.rnd.nextFloat() < 0.08f) tops += Offset(x + bwid / 2, y - bh)
            x += bwid + 0.4f * d
        }
        y += shelfGap
    }
    // Gilded frame: the outline, an inner arch and the keystone.
    val gilt = Path().apply {
        addPath(outline)
        val inset = 3 * d * scale
        moveTo(x0 + inset, bottom); lineTo(x0 + inset, springing)
        arcTo(Rect(x0 + inset, top + inset, x0 + bw - inset, top + bw - inset), 180f, 180f, false)
        lineTo(x0 + bw - inset, bottom)
        val k = Offset(x0 + bw / 2, top + 2 * d)
        moveTo(k.x - 3 * d * scale, k.y + 5 * d * scale); lineTo(k.x, k.y); lineTo(k.x + 3 * d * scale, k.y + 5 * d * scale)
    }
    return Bookcase(outline, shelves, books, gilt, tops)
}

private fun archive(p: Painter): SceneArt {
    val (w, h, d) = Triple(p.w, p.h, p.d)
    // The dome: meridians and parallels of a hemisphere seen from inside the hall.
    val cx = w / 2
    val cy = h * 0.31f
    val rx = w * 0.68f
    val ry = h * 0.27f
    val dome = Path()
    for (m in 0..12) {
        val cosPhi = cos(m * PIF / 12)
        for (s in 0..10) {
            val th = s / 10f * PIF / 2
            val x = cx + rx * sin(th) * cosPhi
            val y = cy - ry * cos(th)
            if (s == 0) dome.moveTo(x, y) else dome.lineTo(x, y)
        }
    }
    for (k in 1..4) {
        val th = k / 5f * PIF / 2
        val y = cy - ry * cos(th)
        val half = rx * sin(th)
        dome.moveTo(cx - half, y)
        dome.quadraticTo(cx, y + ry * 0.07f * sin(th), cx + half, y)
    }
    val rim = Path().apply { arcTo(Rect(cx - rx, cy - ry, cx + rx, cy + ry), 180f, 180f, true) }
    val oculus = Offset(cx, cy - ry)

    // Bookcases receding toward the centre on both sides.
    val cases = ArrayList<Pair<Int, Bookcase>>()
    for (k in 0..2) for (side in 0..1) {
        val bw = w * (0.11f + 0.055f * k)
        val edge = w * (0.33f - 0.125f * k)
        val x0 = if (side == 0) edge - bw else w - edge
        val top = h * (0.40f - 0.085f * k)
        val bottom = h * (0.87f + 0.075f * k)
        cases += k to bookcase(p, x0, bw, top, bottom, (15f + 6f * k) * d, 0.75f + 0.18f * k)
    }
    // A library ladder leaning on the near right case.
    val near = w - w * (0.33f - 0.25f)
    val ladder = Path()
    val ly0 = h * 0.24f + w * 0.11f
    val l1 = Offset(near + w * 0.05f, h + 4 * d)
    val l2 = Offset(near + w * 0.1f, ly0)
    val gap = 13 * d
    ladder.moveTo(l1.x, l1.y); ladder.lineTo(l2.x, l2.y)
    ladder.moveTo(l1.x + gap, l1.y); ladder.lineTo(l2.x + gap, l2.y)
    val steps = ((l1.y - l2.y) / (15 * d)).toInt()
    for (i in 1 until steps) {
        val f = i / steps.toFloat()
        val px = l1.x + (l2.x - l1.x) * f
        val py = l1.y + (l2.y - l1.y) * f
        ladder.moveTo(px, py); ladder.lineTo(px + gap, py)
    }

    val a = p.a
    val bookAlpha = if (p.dark) 0.5f else 0.28f
    fun DrawScope.paintCases(depth: Int) {
        cases.filter { it.first == depth }.forEach { (_, bc) ->
            val tone = 0.78f + depth * 0.07f
            drawPath(bc.outline, p.sil.copy(alpha = tone * a))
            bc.books.forEachIndexed { i, path -> drawPath(path, BookColors[i].copy(alpha = bookAlpha * a * (0.7f + depth * 0.15f))) }
            drawPath(bc.shelves, p.light.copy(alpha = 0.12f * a), style = Stroke(1.2f * p.d))
            drawPath(bc.gilt, p.metal.copy(alpha = (0.16f + depth * 0.05f) * a), style = Stroke(0.9f * p.d))
        }
    }
    val planes = listOf(
        StaticPlane(0.015f, 0.05f) {
            drawCircle(Brush.radialGradient(listOf(p.light.copy(alpha = 0.3f * a), Color.Transparent), oculus, w * 0.3f), w * 0.3f, oculus)
            drawPath(dome, p.metal.copy(alpha = 0.09f * a), style = Stroke(1f * d))
            drawPath(rim, Brush.verticalGradient(listOf(p.metal.copy(alpha = 0.3f * a), p.metal.copy(alpha = 0.05f * a)), cy - ry, cy), style = Stroke(1.6f * d))
            drawOval(p.light.copy(alpha = 0.35f * a), Offset(oculus.x - w * 0.06f, oculus.y - h * 0.008f), Size(w * 0.12f, h * 0.022f))
        },
        StaticPlane(0.04f, 0.06f) { paintCases(0) },
        StaticPlane(0.065f, 0.07f) { paintCases(1) },
        StaticPlane(0.095f, 0.08f) {
            paintCases(2)
            drawPath(ladder, lerp(p.sil, p.light, 0.22f).copy(alpha = 0.95f * a), style = Stroke(2.2f * d, cap = StrokeCap.Round))
        },
    )
    val glints = cases.filter { it.first >= 1 }.flatMap { it.second.tops }.take(if (p.rich) 22 else 10)
    val pageCount = if (p.rich) 9 else 5
    val page = Path().apply {
        moveTo(-4 * d, -5 * d); quadraticTo(0f, -6 * d, 4 * d, -5 * d); lineTo(4 * d, 5 * d); quadraticTo(0f, 4 * d, -4 * d, 5 * d); close()
    }
    val anchor = Offset(w / 2, h * 0.25f)
    return SceneArt(planes) { t ->
        glints.forEachIndexed { i, o ->
            val flicker = 0.55f + 0.45f * sin(t * 1.3f + i * 0.7f)
            drawLine(p.light.copy(alpha = 0.35f * flicker * a), o, Offset(o.x, o.y + 5 * d), strokeWidth = 1.6f * d)
        }
        // Pages drifting around the dome, turning slowly.
        repeat(pageCount) { i ->
            val ang = t * 0.05f + i * TWO_PI / pageCount
            val pos = Offset(anchor.x + cos(ang) * w * 0.36f, anchor.y + sin(ang) * w * 0.1f + w * 0.04f)
            val tilt = sin(t * 0.3f + i) * 25f + ang * 10f
            val depthScale = 0.75f + 0.25f * (sin(ang) + 1f) / 2f
            translate(pos.x, pos.y) {
                rotate(tilt, Offset.Zero) {
                    scale(depthScale, Offset.Zero) {
                        drawPath(page, lerp(p.light, Color.White, 0.5f).copy(alpha = 0.22f * a))
                        drawPath(page, p.light.copy(alpha = 0.3f * a), style = Stroke(0.6f * d))
                    }
                }
            }
        }
    }
}

// ─────────────────────────────── Midnight Observatory ───────────────────────────────

private fun observatory(p: Painter): SceneArt {
    val (w, h, d) = Triple(p.w, p.h, p.d)
    val a = p.a
    val r = w * 0.62f
    val c = Offset(w * 0.5f, h + r * 0.25f)
    val domeTop = c.y - r
    val dome = Path().apply { addOval(Rect(c.x - r, c.y - r, c.x + r, c.y + r)) }
    val slitHalf = r * 0.085f
    val slitBottom = c.y - r * 0.45f
    val slit = Path().apply {
        moveTo(c.x - slitHalf, domeTop + r * 0.012f); lineTo(c.x + slitHalf, domeTop + r * 0.012f)
        lineTo(c.x + slitHalf * 1.25f, slitBottom); lineTo(c.x - slitHalf * 1.25f, slitBottom); close()
    }
    // Panel seams of the dome.
    val seams = Path()
    for (k in 1..5) {
        val y = domeTop + r * 0.12f * k
        val half = kotlin.math.sqrt((r * r - (c.y - y) * (c.y - y)).coerceAtLeast(0f))
        seams.moveTo(c.x - half, y); seams.quadraticTo(c.x, y + r * 0.03f, c.x + half, y)
    }
    for (m in 1..7) {
        val cosPhi = cos(m * PIF / 8)
        if (abs(cosPhi) < 0.12f) continue
        for (s in 0..8) {
            val th = s / 8f * PIF / 2
            val x = c.x + r * sin(th) * cosPhi
            val y = c.y - r * cos(th)
            if (s == 0) seams.moveTo(x, y) else seams.lineTo(x, y)
        }
    }
    // The refractor on its equatorial mount, aimed through the slit at the pole.
    val pole = Offset(w * 0.82f, h * 0.1f)
    val pivot = Offset(c.x, c.y - r * 0.6f)
    val ux0 = pole.x - pivot.x
    val uy0 = pole.y - pivot.y
    val ul = hypot(ux0, uy0)
    val u = Offset(ux0 / ul, uy0 / ul)
    val n = Offset(-u.y, u.x)
    val len = w * 0.44f
    val back = pivot - u * (len * 0.3f)
    val front = pivot + u * (len * 0.7f)
    fun quad(p0: Offset, p1: Offset, r0: Float, r1: Float) = Path().apply {
        moveTo(p0.x + n.x * r0, p0.y + n.y * r0); lineTo(p1.x + n.x * r1, p1.y + n.y * r1)
        lineTo(p1.x - n.x * r1, p1.y - n.y * r1); lineTo(p0.x - n.x * r0, p0.y - n.y * r0); close()
    }
    val tube = quad(back, front - u * (len * 0.14f), 4.6f * d, 5.6f * d)
    val dew = quad(front - u * (len * 0.15f), front, 6.6f * d, 6.9f * d)
    val focuser = quad(back - u * (12 * d), back, 2.2f * d, 2.6f * d)
    val eyepiece = quad(back - u * (12 * d) - n * (1 * d), back - u * (12 * d) - n * (8 * d), 1.8f * d, 1.8f * d)
    val finderBase = pivot + u * (len * 0.25f) + n * (9.5f * d)
    val finder = quad(finderBase, finderBase + u * (len * 0.2f), 1.8f * d, 2.2f * d)
    val bands = Path().apply {
        for (f in listOf(0.05f, 0.32f, 0.55f)) {
            val q = back + u * (len * f)
            moveTo(q.x + n.x * 6 * d, q.y + n.y * 6 * d); lineTo(q.x - n.x * 6 * d, q.y - n.y * 6 * d)
        }
        val b1 = pivot + u * (len * 0.28f)
        val b2 = pivot + u * (len * 0.4f)
        moveTo(b1.x + n.x * 5 * d, b1.y + n.y * 5 * d); lineTo(b1.x + n.x * 9.5f * d, b1.y + n.y * 9.5f * d)
        moveTo(b2.x + n.x * 5 * d, b2.y + n.y * 5 * d); lineTo(b2.x + n.x * 9.5f * d, b2.y + n.y * 9.5f * d)
    }
    val shaftEnd = pivot - n * (26 * d) + Offset(0f, 6 * d)
    val mount = Path().apply {
        addRect(Rect(pivot.x - 4 * d, pivot.y, pivot.x + 4 * d, slitBottom + 2 * d)) // pier
        addRoundRect(RoundRect(pivot.x - 7 * d, pivot.y - 5 * d, pivot.x + 7 * d, pivot.y + 6 * d, 2 * d, 2 * d)) // head
    }
    val shaft = Path().apply { moveTo(pivot.x, pivot.y); lineTo(shaftEnd.x, shaftEnd.y) }

    // Star trails around the celestial pole, grouped by brightness (few draw calls).
    val trails = List(4) { Path() }
    repeat(if (p.rich) 30 else 18) { i ->
        val rr = (0.06f + i * 0.05f) * w
        val start = p.rnd.nextFloat() * 360f
        val sweep = 16f + p.rnd.nextFloat() * 46f
        trails[i % 4].addArc(Rect(pole.x - rr, pole.y - rr, pole.x + rr, pole.y + rr), start, sweep)
    }
    val tubeFill = lerp(p.sil, p.metal, 0.12f)
    val planes = listOf(
        StaticPlane(0.05f, 0.07f) {
            drawPath(dome, p.sil.copy(alpha = 0.94f * a))
            clipPath(dome) { drawPath(seams, p.metal.copy(alpha = 0.08f * a), style = Stroke(1f * d)) }
            // Moonlight on the upper-right rim of the dome.
            drawPath(dome, Brush.linearGradient(listOf(Color.Transparent, p.metal.copy(alpha = 0.45f * a)), Offset(c.x - r * 0.3f, c.y), Offset(c.x + r * 0.6f, domeTop)), style = Stroke(1.6f * d))
            // The open slit, warm with lamplight.
            drawPath(slit, Brush.verticalGradient(listOf(p.light.copy(alpha = 0.08f * a), p.light.copy(alpha = 0.32f * a)), domeTop, slitBottom))
            drawPath(slit, p.metal.copy(alpha = 0.4f * a), style = Stroke(1.1f * d))
            drawPath(mount, tubeFill.copy(alpha = a))
            drawPath(shaft, tubeFill.copy(alpha = a), style = Stroke(2.4f * d, cap = StrokeCap.Round))
            drawCircle(tubeFill.copy(alpha = a), 6 * d, shaftEnd)
            drawCircle(p.metal.copy(alpha = 0.45f * a), 6 * d, shaftEnd, style = Stroke(1f * d))
            drawPath(tube, tubeFill.copy(alpha = a))
            drawPath(dew, tubeFill.copy(alpha = a))
            drawPath(focuser, tubeFill.copy(alpha = a))
            drawPath(eyepiece, tubeFill.copy(alpha = a))
            drawPath(finder, tubeFill.copy(alpha = a))
            val rimLight = Brush.linearGradient(listOf(p.metal.copy(alpha = 0.7f * a), p.metal.copy(alpha = 0.25f * a)), front, back)
            listOf(tube, dew, focuser, finder).forEach { drawPath(it, rimLight, style = Stroke(0.9f * d)) }
            drawPath(bands, p.metal.copy(alpha = 0.75f * a), style = Stroke(1.3f * d))
            // The objective lens catches the starlight.
            drawCircle(Brush.radialGradient(listOf(Color(0xFFBFD4FF).copy(alpha = 0.6f * a), Color.Transparent), front, 9 * d), 9 * d, front)
        },
    )
    return SceneArt(planes) { t ->
        rotate(t * 0.6f, pole) {
            trails.forEachIndexed { i, path ->
                drawPath(path, Color(0xFFBFD4FF).copy(alpha = (0.05f + i * 0.03f) * a * (if (p.dark) 1f else 0.6f)), style = Stroke(1.1f * d, cap = StrokeCap.Round))
            }
        }
        val tw = 0.8f + 0.2f * sin(t * 1.4f)
        heroFlare(pole, 4.5f * d, Color(0xFFDDE8FF), tw * a)
    }
}

// ─────────────────────────────── Enchanted Forest ───────────────────────────────

private fun conifers(p: Painter, base: Float, scale: Float): Path {
    val d = p.d
    val path = Path().apply { addRect(Rect(-12 * d, base, p.w + 12 * d, p.h + 12 * d)) }
    var x = -14 * d
    while (x < p.w + 30 * d) {
        val th = (62 + p.rnd.nextInt(92)) * d * scale
        val tw = (24 + p.rnd.nextInt(16)) * d * scale
        val trunkH = th * 0.1f
        path.addRect(Rect(x - 1.5f * d * scale, base - trunkH, x + 1.5f * d * scale, base + 1))
        for (j in 0 until 4) {
            val yb = base - trunkH - j * th * 0.2f
            val yt = yb - th * 0.34f
            val hw = tw / 2 * (1f - j * 0.21f)
            // A tier with drooping branch tips.
            path.moveTo(x - hw, yb)
            path.lineTo(x - hw * 0.55f, yb - th * 0.05f)
            path.lineTo(x - hw * 0.62f, yb - th * 0.02f)
            path.lineTo(x, yt)
            path.lineTo(x + hw * 0.62f, yb - th * 0.02f)
            path.lineTo(x + hw * 0.55f, yb - th * 0.05f)
            path.lineTo(x + hw, yb)
            path.close()
        }
        x += tw * (0.5f + p.rnd.nextFloat() * 0.45f)
    }
    return path
}

private fun forest(p: Painter): SceneArt {
    val (w, h, d) = Triple(p.w, p.h, p.d)
    val a = p.a
    val moon = Offset(w * 0.8f, h * 0.11f)
    val moonR = w * 0.055f
    val moonLight = Color(0xFFF2F6DC)
    val fog = if (p.dark) lerp(p.world.sky[0], p.world.nebula[2], 0.45f) else lerp(p.sil, Color.White, 0.6f)
    val layers = List(4) { k -> conifers(p, h * (0.6f + 0.085f * k), 0.62f + 0.22f * k) }
    val tones = List(4) { k ->
        if (p.dark) lerp(fog, p.sil, listOf(0.35f, 0.58f, 0.8f, 1f)[k]) else lerp(p.sil, Color.White, (3 - k) * 0.14f)
    }
    val rim = Brush.horizontalGradient(listOf(moonLight.copy(alpha = 0f), moonLight.copy(alpha = 0.5f * a)), w * 0.15f, moon.x)
    val craters = listOf(Offset(-0.3f, -0.2f) to 0.22f, Offset(0.25f, 0.15f) to 0.16f, Offset(-0.05f, 0.38f) to 0.12f)
    val planes = ArrayList<StaticPlane>()
    planes += StaticPlane(0.01f, 0.03f) {
        drawCircle(Brush.radialGradient(listOf(moonLight.copy(alpha = 0.42f * a), Color(0xFFB9E3C6).copy(alpha = 0.1f * a), Color.Transparent), moon, moonR * 6f), moonR * 6f, moon)
        drawCircle(Brush.radialGradient(listOf(Color.White.copy(alpha = 0.95f * a), moonLight.copy(alpha = 0.85f * a)), Offset(moon.x - moonR * 0.3f, moon.y - moonR * 0.3f), moonR * 1.3f), moonR, moon)
        craters.forEach { (o, rr) -> drawCircle(Color(0xFF9AA58A).copy(alpha = 0.16f * a), moonR * rr, Offset(moon.x + o.x * moonR, moon.y + o.y * moonR)) }
    }
    layers.forEachIndexed { k, path ->
        val base = h * (0.6f + 0.085f * k)
        planes += StaticPlane(0.02f + 0.022f * k, 0.04f + 0.02f * k) {
            // Haze settling in front of the farther layers.
            drawRect(
                Brush.verticalGradient(listOf(Color.Transparent, fog.copy(alpha = (if (p.dark) 0.2f else 0.25f) * a), Color.Transparent), base - 90 * d, base + 20 * d),
                Offset(0f, base - 90 * d), Size(w, 110 * d),
            )
            drawPath(path, tones[k].copy(alpha = (0.88f + k * 0.04f) * a))
            // Moonlit edges on the side facing the moon.
            if (k < 3) drawPath(path, rim, alpha = 0.7f - k * 0.15f, style = Stroke(1.1f * d))
        }
    }
    val bands = if (p.rich) 3 else 2
    return SceneArt(planes) { t ->
        for (i in 0 until bands) {
            val y = h * (0.66f + i * 0.085f)
            val mx = sin(t * 0.035f + i * 1.7f) * w * 0.18f
            drawRect(
                Brush.horizontalGradient(listOf(Color.Transparent, fog.copy(alpha = 0.14f * a), fog.copy(alpha = 0.08f * a), Color.Transparent), mx - w * 0.2f, mx + w * 1.2f),
                Offset(mx - w * 0.2f, y), Size(w * 1.4f, 34 * d),
            )
        }
    }
}

// ─────────────────────────────── Cosmic Symphony ───────────────────────────────

private fun symphony(p: Painter): SceneArt {
    val (w, h, d) = Triple(p.w, p.h, p.d)
    val a = p.a
    val cx = w * 0.6f
    val cy = h * 0.27f
    val palette = listOf(Color(0xFF7DF9FF), Color(0xFFFF8BD8), Color(0xFFFFE08A), Color(0xFFB79CFF), Color(0xFFFFF2D0))
    val groups = List(palette.size) { ArrayList<Offset>() }
    repeat(if (p.rich) 560 else 340) {
        val arm = it % 2
        val tt = p.rnd.nextFloat() * 3.4f
        val ang = tt * 2.4f + arm * PIF
        val rr = (0.015f + 0.11f * tt) * w
        val jitter = (p.rnd.nextFloat() - 0.5f) * 0.035f * w * (1 + tt)
        val pt = Offset(cx + cos(ang) * rr + jitter, cy + sin(ang) * rr * 0.55f + jitter * 0.5f)
        groups[if (tt < 0.5f) 4 else p.rnd.nextInt(4)] += pt
    }
    val rings = List(3) { i -> Path().apply { val rx = w * (0.32f + i * 0.17f); val ry = rx * 0.32f; addOval(Rect(cx - rx, cy - ry, cx + rx, cy + ry)) } }
    val core = Offset(cx, cy)
    val planes = listOf(
        StaticPlane(0.02f, 0.05f) {
            drawCircle(Brush.radialGradient(listOf(Color(0xFFFFF2D0).copy(alpha = 0.6f * a), Color(0xFFFF8BD8).copy(alpha = 0.12f * a), Color.Transparent), core, w * 0.2f), w * 0.2f, core)
            rings.forEach { drawPath(it, p.metal.copy(alpha = 0.1f * a), style = Stroke(1f * d)) }
        },
    )
    return SceneArt(planes) { t ->
        rotate(t * 1.2f, core) {
            groups.forEachIndexed { i, pts -> drawPoints(pts, PointMode.Points, palette[i].copy(alpha = 0.75f * a), strokeWidth = 1.6f * d, cap = StrokeCap.Round) }
        }
        rings.indices.forEach { i ->
            val rx = w * (0.32f + i * 0.17f)
            val ang = t * (0.25f - i * 0.06f) + i * 2f
            val pos = Offset(cx + cos(ang) * rx, cy + sin(ang) * rx * 0.32f)
            drawCircle(Brush.radialGradient(listOf(p.world.dark.teal.copy(alpha = 0.7f * a), Color.Transparent), pos, 6 * d), 6 * d, pos)
        }
    }
}

// ─────────────────────────────── Arcane Manuscript ───────────────────────────────

private fun manuscript(p: Painter): SceneArt {
    val (w, h, d) = Triple(p.w, p.h, p.d)
    val a = p.a
    val staves = Path()
    val notes = ArrayList<Offset>()
    repeat(5) { s ->
        val baseY = h * (0.12f + s * 0.19f) + p.rnd.nextFloat() * 20 * d
        val amp = (10 + p.rnd.nextInt(26)) * d
        val ph = p.rnd.nextFloat() * TWO_PI
        for (line in 0 until 5) {
            var x = -20 * d
            staves.moveTo(x, baseY + line * 6 * d + sin(ph) * amp)
            while (x < w + 20 * d) {
                x += 8 * d
                staves.lineTo(x, baseY + line * 6 * d + sin(x / w * 3.2f + ph) * amp)
            }
        }
        repeat(6) {
            val x = p.rnd.nextFloat() * w
            notes += Offset(x, baseY + p.rnd.nextInt(5) * 6 * d + sin(x / w * 3.2f + ph) * amp)
        }
    }
    val ink = Color(0xFFD9B98A)
    val noteHeads = Path()
    val stems = Path()
    notes.forEach { o ->
        noteHeads.addOval(Rect(o.x - 4 * d, o.y - 2.8f * d, o.x + 4 * d, o.y + 2.8f * d))
        stems.moveTo(o.x + 3.6f * d, o.y); stems.lineTo(o.x + 3.6f * d, o.y - 18 * d)
    }
    val planes = listOf(
        StaticPlane(0.03f, 0.05f) {
            drawRect(Brush.radialGradient(listOf(Color.Transparent, Color(0xFF2A1A0A).copy(alpha = 0.55f * a)), Offset(w / 2, h * 0.45f), w * 1.1f))
            drawPath(staves, ink.copy(alpha = 0.07f * a), style = Stroke(0.9f * d))
            drawPath(noteHeads, ink.copy(alpha = 0.14f * a))
            drawPath(stems, ink.copy(alpha = 0.14f * a), style = Stroke(1f * d))
        },
    )
    val glowing = notes.filterIndexed { i, _ -> i % 4 == 0 }
    return SceneArt(planes) { t ->
        glowing.forEachIndexed { i, o ->
            val g = 0.5f + 0.5f * sin(t * 0.7f + i * 1.1f)
            drawCircle(Brush.radialGradient(listOf(p.light.copy(alpha = 0.28f * g * a), Color.Transparent), o, 14 * d), 14 * d, o)
            drawOval(p.light.copy(alpha = 0.5f * g * a), Offset(o.x - 4 * d, o.y - 2.8f * d), Size(8 * d, 5.6f * d))
        }
    }
}

// ─────────────────────────────── Golden Cathedral ───────────────────────────────

/** Muted jewel tones of old glass. */
private val GlassJewels = listOf(Color(0xFF9B2335), Color(0xFF2E4A8F), Color(0xFFC9862B), Color(0xFF6A3F8F), Color(0xFF2F7A5A))
    .map { lerp(it, Color(0xFF808080), 0.22f) }

/** A pointed petal from [r0] to [r1] along angle [ang] with half-width [hw] (radians). */
private fun petal(c: Offset, ang: Float, r0: Float, r1: Float, hw: Float): Path = Path().apply {
    val p0 = Offset(c.x + cos(ang) * r0, c.y + sin(ang) * r0)
    val tip = Offset(c.x + cos(ang) * r1, c.y + sin(ang) * r1)
    val rm = (r0 + r1) * 0.55f
    val l = Offset(c.x + cos(ang - hw) * rm, c.y + sin(ang - hw) * rm)
    val r = Offset(c.x + cos(ang + hw) * rm, c.y + sin(ang + hw) * rm)
    moveTo(p0.x, p0.y)
    quadraticTo(l.x, l.y, tip.x, tip.y)
    quadraticTo(r.x, r.y, p0.x, p0.y)
    close()
}

private fun cathedral(p: Painter): SceneArt {
    val (w, h, d) = Triple(p.w, p.h, p.d)
    val a = p.a
    val center = Offset(w / 2, h * 0.15f)
    val r = w * 0.27f
    val petals = List(12) { i -> petal(center, i * TWO_PI / 12 - PIF / 2, r * 0.33f, r * 0.88f, 0.2f) }
    val roundels = List(12) { i ->
        val ang = (i + 0.5f) * TWO_PI / 12 - PIF / 2
        Offset(center.x + cos(ang) * r * 0.86f, center.y + sin(ang) * r * 0.86f)
    }
    val cusps = Path().apply {
        for (i in 0 until 24) {
            val ang = i * TWO_PI / 24
            val cc = Offset(center.x + cos(ang) * r * 0.955f, center.y + sin(ang) * r * 0.955f)
            val deg = ang * 180f / PIF
            arcTo(Rect(cc.x - r * 0.045f, cc.y - r * 0.045f, cc.x + r * 0.045f, cc.y + r * 0.045f), deg + 90f, 180f, true)
        }
    }
    val foils = List(6) { i ->
        val ang = i * TWO_PI / 6
        Offset(center.x + cos(ang) * r * 0.15f, center.y + sin(ang) * r * 0.15f)
    }
    // Arcades receding on both sides.
    val arches = ArrayList<Path>()
    for (side in 0..1) for (depth in 0 until 3) {
        val aw = w * (0.24f - depth * 0.05f)
        val x0 = if (side == 0) depth * w * 0.09f else w - depth * w * 0.09f - aw
        val top = h * (0.34f + depth * 0.08f)
        arches += Path().apply {
            moveTo(x0, h); lineTo(x0, top + aw * 0.6f)
            quadraticTo(x0, top, x0 + aw / 2, top - aw * 0.15f)
            quadraticTo(x0 + aw, top, x0 + aw, top + aw * 0.6f)
            lineTo(x0 + aw, h)
            lineTo(x0 + aw - 7 * d, h); lineTo(x0 + aw - 7 * d, top + aw * 0.62f)
            quadraticTo(x0 + aw - 7 * d, top + 9 * d, x0 + aw / 2, top - aw * 0.08f)
            quadraticTo(x0 + 7 * d, top + 9 * d, x0 + 7 * d, top + aw * 0.62f)
            lineTo(x0 + 7 * d, h); close()
        }
    }
    val lead = lerp(p.sil, Color.Black, 0.2f)
    val gold = p.metal
    val planes = listOf(
        StaticPlane(0.02f, 0.05f) {
            drawCircle(Brush.radialGradient(listOf(Color(0xFFFFE2A0).copy(alpha = 0.4f * a), Color(0xFFFF9F3A).copy(alpha = 0.12f * a), Color.Transparent), center, r * 2f), r * 2f, center)
            drawCircle(lead.copy(alpha = 0.55f * a), r, center)
            petals.forEachIndexed { i, pt ->
                val jewel = GlassJewels[i % GlassJewels.size]
                drawPath(pt, Brush.radialGradient(listOf(lerp(jewel, Color(0xFFFFE9B0), 0.35f).copy(alpha = 0.55f * a), jewel.copy(alpha = 0.35f * a)), center, r))
                drawPath(pt, gold.copy(alpha = 0.55f * a), style = Stroke(1.1f * d))
            }
            roundels.forEachIndexed { i, o ->
                drawCircle(GlassJewels[(i + 2) % GlassJewels.size].copy(alpha = 0.4f * a), r * 0.075f, o)
                drawCircle(gold.copy(alpha = 0.5f * a), r * 0.075f, o, style = Stroke(1f * d))
            }
            drawCircle(gold.copy(alpha = 0.65f * a), r, center, style = Stroke(2.2f * d))
            drawCircle(gold.copy(alpha = 0.4f * a), r * 0.91f, center, style = Stroke(1f * d))
            drawPath(cusps, gold.copy(alpha = 0.35f * a), style = Stroke(0.9f * d))
            drawCircle(gold.copy(alpha = 0.55f * a), r * 0.33f, center, style = Stroke(1.4f * d))
            drawCircle(Color(0xFFFFE2A0).copy(alpha = 0.25f * a), r * 0.3f, center)
            foils.forEach { drawCircle(gold.copy(alpha = 0.55f * a), r * 0.1f, it, style = Stroke(1f * d)) }
            drawCircle(Color(0xFFFFE9B0).copy(alpha = 0.7f * a), r * 0.07f, center)
        },
        StaticPlane(0.06f, 0.08f) {
            arches.forEachIndexed { i, path ->
                drawPath(path, p.sil.copy(alpha = (0.78f + (i % 3) * 0.06f) * a))
                drawPath(path, Brush.verticalGradient(listOf(gold.copy(alpha = 0.24f * a), Color.Transparent), h * 0.3f, h * 0.75f), style = Stroke(1.2f * d))
            }
        },
    )
    return SceneArt(planes) { t ->
        val pulse = 0.5f + 0.5f * sin(t * 0.25f)
        drawCircle(Brush.radialGradient(listOf(Color(0xFFFFE2A0).copy(alpha = 0.16f * pulse * a), Color.Transparent), center, r * 1.4f), r * 1.4f, center, blendMode = if (p.dark) BlendMode.Plus else BlendMode.SrcOver)
    }
}

// ─────────────────────────────── Sacred Resonance ───────────────────────────────

/** An equilateral pointed arch from [x0] to [x1], springing at [ys], down to [bottom]. */
private fun lancet(x0: Float, x1: Float, ys: Float, bottom: Float): Path = Path().apply {
    val span = x1 - x0
    moveTo(x0, bottom); lineTo(x0, ys)
    arcTo(Rect(x1 - span, ys - span, x1 + span, ys + span), 180f, 60f, false)
    arcTo(Rect(x0 - span, ys - span, x0 + span, ys + span), 300f, 60f, false)
    lineTo(x1, bottom); close()
}

private class Window(val outline: Path, val lights: List<Path>, val tracery: Path, val roundel: Offset, val roundelR: Float, val glow: Offset, val glowR: Float, val colors: List<Pair<Color, Color>>)

private fun window(p: Painter, cx: Float, ww: Float, top: Float, hh: Float, k: Int): Window {
    val d = p.d
    val x0 = cx - ww / 2
    val x1 = cx + ww / 2
    val ys = top + ww * 0.87f
    val bottom = top + hh
    val outline = lancet(x0, x1, ys, bottom)
    val mull = 2.2f * d
    val lw = (ww - mull) / 2
    val lys = ys + ww * 0.5f
    val l1 = lancet(x0 + 2 * d, x0 + lw - 1 * d, lys, bottom - 2 * d)
    val l2 = lancet(x1 - lw + 1 * d, x1 - 2 * d, lys, bottom - 2 * d)
    val rr = ww * 0.17f
    val roundel = Offset(cx, ys + ww * 0.12f)
    // Diamond quarries of lead.
    val tracery = Path()
    val step = 8.5f * d
    var s = -hh
    while (s < ww + hh) {
        tracery.moveTo(x0 + s, top); tracery.lineTo(x0 + s - hh, top + hh)
        tracery.moveTo(x0 + s - hh, top); tracery.lineTo(x0 + s, top + hh)
        s += step
    }
    // Horizontal saddle bars.
    var y = lys + 18 * d
    while (y < bottom - 6 * d) {
        tracery.moveTo(x0, y); tracery.lineTo(x1, y)
        y += 26 * d
    }
    val colors = List(2) { i ->
        val a0 = GlassJewels[(k * 2 + i + 1) % GlassJewels.size]
        val a1 = GlassJewels[(k * 2 + i + 3) % GlassJewels.size]
        a0 to a1
    }
    return Window(outline, listOf(l1, l2), tracery, roundel, rr, Offset(cx, top + hh * 0.45f), hh * 0.8f, colors)
}

private fun sacred(p: Painter): SceneArt {
    val (w, h, d) = Triple(p.w, p.h, p.d)
    val a = p.a
    val anchor = Offset(w / 2, h * 0.08f)
    val windows = (-1..1).map { k ->
        val ww = w * (if (k == 0) 0.17f else 0.13f)
        val hh = h * (if (k == 0) 0.36f else 0.29f)
        window(p, anchor.x + k * w * 0.23f, ww, anchor.y + (if (k == 0) 0f else h * 0.045f), hh, k + 1)
    }
    // Organ pipes, each with its own cylindrical shading.
    val n = 23
    val pw = w / (n + 2f)
    class Pipe(val body: Path, val x: Float, val top: Float, val mouth: Offset, val lip: Path)
    val pipes = (0 until n).map { i ->
        val k = abs(i - n / 2f) / (n / 2f)
        val ph = h * (0.16f + 0.22f * (1 - k) + 0.06f * cos(i * 1.7f))
        val x = pw * (i + 1.5f)
        val top = h - ph
        val body = Path().apply { addRoundRect(RoundRect(x - pw * 0.4f, top, x + pw * 0.4f, h + 10 * d, pw * 0.4f, pw * 0.4f)) }
        val mouth = Offset(x, h - ph * 0.22f)
        val lip = Path().apply {
            moveTo(x - pw * 0.28f, mouth.y + 2 * d); quadraticTo(x, mouth.y - 4 * d, x + pw * 0.28f, mouth.y + 2 * d)
        }
        Pipe(body, x, top, mouth, lip)
    }
    val lead = lerp(p.sil, Color.Black, 0.3f)
    val gold = p.metal
    val tin = listOf(Color(0xFF2A2230), Color(0xFF8A7A6A), Color(0xFFC9B89A), Color(0xFF6B5A4A), Color(0xFF241A2A))
    val planes = listOf(
        StaticPlane(0.02f, 0.05f) {
            windows.forEach { win ->
                drawCircle(Brush.radialGradient(listOf(Color(0xFFFFD7A0).copy(alpha = 0.16f * a), Color.Transparent), win.glow, win.glowR), win.glowR, win.glow)
                drawPath(win.outline, lead.copy(alpha = 0.85f * a))
                win.lights.forEachIndexed { i, light ->
                    val (c0, c1) = win.colors[i]
                    val b = light.getBounds()
                    clipPath(light) {
                        drawRect(Brush.verticalGradient(listOf(lerp(c0, Color(0xFFFFE9C0), 0.3f).copy(alpha = 0.5f * a), c1.copy(alpha = 0.38f * a), lerp(c1, Color(0xFFFFD7A0), 0.25f).copy(alpha = 0.45f * a)), b.top, b.bottom), b.topLeft, b.size)
                        drawPath(win.tracery, lead.copy(alpha = 0.55f * a), style = Stroke(0.9f * d))
                    }
                    drawPath(light, gold.copy(alpha = 0.35f * a), style = Stroke(1f * d))
                }
                // The roundel with its quatrefoil.
                drawCircle(Color(0xFFFFE2A0).copy(alpha = 0.35f * a), win.roundelR, win.roundel)
                for (q in 0 until 4) {
                    val ang = q * PIF / 2 + PIF / 4
                    drawCircle(gold.copy(alpha = 0.5f * a), win.roundelR * 0.42f, Offset(win.roundel.x + cos(ang) * win.roundelR * 0.4f, win.roundel.y + sin(ang) * win.roundelR * 0.4f), style = Stroke(0.9f * d))
                }
                drawCircle(gold.copy(alpha = 0.55f * a), win.roundelR, win.roundel, style = Stroke(1.1f * d))
                drawPath(win.outline, gold.copy(alpha = 0.5f * a), style = Stroke(1.5f * d))
            }
        },
        StaticPlane(0.05f, 0.07f) {
            pipes.forEach { pipe ->
                val shade = Brush.horizontalGradient(tin.map { it.copy(alpha = 0.92f * a) }, pipe.x - pw * 0.4f, pipe.x + pw * 0.4f)
                drawPath(pipe.body, shade)
                drawPath(pipe.body, gold.copy(alpha = 0.2f * a), style = Stroke(0.8f * d))
                drawPath(pipe.lip, Color.Black.copy(alpha = 0.55f * a), style = Stroke(1.6f * d, cap = StrokeCap.Round))
            }
        },
    )
    val mouths = pipes.map { it.mouth }
    return SceneArt(planes) { t ->
        // The pipes resonate: a slow wave of light through the mouths.
        mouths.forEachIndexed { i, o ->
            val wave = 0.35f + 0.65f * ((sin(t * 0.9f - i * 0.45f) + 1f) / 2f)
            drawCircle(Brush.radialGradient(listOf(p.light.copy(alpha = 0.42f * wave * a), Color.Transparent), o, 16 * d), 16 * d, o)
            drawOval(p.light.copy(alpha = 0.7f * wave * a), Offset(o.x - 4 * d, o.y - 2 * d), Size(8 * d, 4 * d))
        }
    }
}

// ─────────────────────────────── Light ───────────────────────────────

/** Soft volumetric shafts of light from the scene's light source. */
// ─────────────────────────────── LifeQuest worlds ───────────────────────────────

/** Elveszett Atlantisz: domed temples and broken columns on the sea floor, kelp, rising light. */
private fun atlantis(p: Painter): SceneArt {
    val (w, h, d) = Triple(p.w, p.h, p.d)
    val a = p.a
    val glow = p.light
    val stone = if (p.dark) lerp(p.sil, p.world.nebula[1], 0.35f) else lerp(p.sil, Color.White, 0.35f)
    val far = if (p.dark) lerp(p.sil, p.world.nebula[2], 0.22f) else lerp(p.sil, Color.White, 0.55f)
    fun dome(cx: Float, base: Float, r: Float): Path = Path().apply {
        moveTo(cx - r, base)
        cubicTo(cx - r, base - r * 1.25f, cx + r, base - r * 1.25f, cx + r, base)
        // Colonnade under the dome.
        lineTo(cx + r, base + r * 0.9f); lineTo(cx - r, base + r * 0.9f); close()
    }
    val domes = listOf(Triple(w * 0.22f, h * 0.7f, w * 0.12f), Triple(w * 0.62f, h * 0.66f, w * 0.17f), Triple(w * 0.9f, h * 0.73f, w * 0.09f))
    val seabed = Path().apply {
        moveTo(0f, h * 0.86f)
        var x = 0f
        while (x <= w) { lineTo(x, h * 0.86f + sin(x / w * 7f) * 10 * d + sin(x / w * 19f) * 4 * d); x += 12 * d }
        lineTo(w, h); lineTo(0f, h); close()
    }
    val columns = List(6) { k ->
        val x = w * (0.08f + k * 0.17f) + p.rnd.nextFloat() * 10 * d
        val top = h * (0.74f + p.rnd.nextFloat() * 0.06f)
        Rect(x, top, x + 9 * d, h * 0.9f)
    }
    val kelp = List(7) { k ->
        val x0 = if (k < 4) w * (0.02f + k * 0.05f) else w * (0.82f + (k - 4) * 0.06f)
        val tall = h * (0.18f + p.rnd.nextFloat() * 0.14f)
        Path().apply {
            moveTo(x0, h)
            var y = h; var i = 0
            while (y > h - tall) { y -= 14 * d; lineTo(x0 + sin(i * 0.9f + k) * 7 * d, y); i++ }
        }
    }
    val planes = ArrayList<StaticPlane>()
    planes += StaticPlane(0.015f, 0.03f) {
        domes.forEach { (cx, base, r) ->
            drawPath(dome(cx, base, r), far.copy(alpha = 0.8f * a))
            // Windows of the colonnade, lit from inside.
            for (i in 0 until 5) {
                val x = cx - r * 0.75f + i * r * 0.375f
                drawRect(glow.copy(alpha = 0.32f * a), Offset(x, base + r * 0.15f), Size(r * 0.12f, r * 0.55f))
            }
            drawCircle(Brush.radialGradient(listOf(glow.copy(alpha = 0.22f * a), Color.Transparent), Offset(cx, base - r * 0.3f), r * 1.6f), r * 1.6f, Offset(cx, base - r * 0.3f))
        }
    }
    planes += StaticPlane(0.03f, 0.05f) {
        columns.forEach { c ->
            drawRect(stone.copy(alpha = 0.95f * a), c.topLeft, c.size)
            drawRect(stone.copy(alpha = 0.95f * a), Offset(c.left - 3 * d, c.top - 4 * d), Size(c.width + 6 * d, 5 * d))
        }
        drawPath(seabed, p.sil.copy(alpha = 0.97f * a))
    }
    planes += StaticPlane(0.05f, 0.07f) {
        kelp.forEach { drawPath(it, lerp(p.sil, p.world.dark.teal, 0.25f).copy(alpha = 0.9f * a), style = Stroke(5 * d, cap = StrokeCap.Round)) }
    }
    val bubbles = List(if (p.rich) 26 else 12) { floatArrayOf(p.rnd.nextFloat(), p.rnd.nextFloat(), 0.5f + p.rnd.nextFloat()) }
    return SceneArt(planes) { t ->
        // Caustics near the surface.
        for (i in 0 until 3) {
            val y = h * (0.06f + i * 0.05f)
            val path = Path().apply {
                moveTo(0f, y)
                var x = 0f
                while (x <= w) { lineTo(x, y + sin(x / w * 9f + t * 0.4f + i) * 6 * d); x += 10 * d }
            }
            drawPath(path, glow.copy(alpha = 0.12f * a), style = Stroke(2 * d))
        }
        bubbles.forEach { b ->
            val y = h * (1f - ((b[1] + t * 0.02f * b[2]) % 1f))
            val x = w * b[0] + sin(t * 0.8f + b[0] * 20f) * 6 * d
            drawCircle(Color.White.copy(alpha = 0.35f * a), 2.2f * d * b[2], Offset(x, y), style = Stroke(0.8f * d))
        }
    }
}

/** Futurisztikus Metropolisz: layered towers with lit windows, neon edges and moving lights. */
private fun metropolis(p: Painter): SceneArt {
    val (w, h, d) = Triple(p.w, p.h, p.d)
    val a = p.a
    val cyan = p.world.dark.teal
    val magenta = p.world.dark.violet
    val amber = p.world.dark.gold
    class Tower(val r: Rect, val windows: List<Offset>, val neon: Color, val antenna: Boolean)
    fun skyline(base: Float, minH: Float, maxH: Float, minW: Float, maxW: Float, density: Float): List<Tower> {
        val out = ArrayList<Tower>()
        var x = -10 * d
        while (x < w) {
            val tw = minW + p.rnd.nextFloat() * (maxW - minW)
            val th = minH + p.rnd.nextFloat() * (maxH - minH)
            val r = Rect(x, base - th, x + tw, base)
            val win = ArrayList<Offset>()
            var yy = r.top + 8 * d
            while (yy < base - 6 * d) {
                var xx = r.left + 4 * d
                while (xx < r.right - 4 * d) { if (p.rnd.nextFloat() < density) win += Offset(xx, yy); xx += 6 * d }
                yy += 9 * d
            }
            out += Tower(r, win, listOf(cyan, magenta, amber)[p.rnd.nextInt(3)], p.rnd.nextFloat() < 0.35f)
            x += tw + (2 + p.rnd.nextFloat() * 6) * d
        }
        return out
    }
    val back = skyline(h * 0.8f, h * 0.18f, h * 0.36f, 26 * d, 54 * d, 0.18f)
    val front = skyline(h * 0.92f, h * 0.12f, h * 0.3f, 34 * d, 70 * d, 0.25f)
    val farCol = if (p.dark) lerp(p.sil, p.world.nebula[1], 0.3f) else lerp(p.sil, Color.White, 0.5f)
    val planes = ArrayList<StaticPlane>()
    fun paintTowers(list: List<Tower>, col: Color, winAlpha: Float, neonAlpha: Float): DrawScope.() -> Unit = {
        list.forEach { t ->
            drawRect(col.copy(alpha = 0.96f * a), t.r.topLeft, t.r.size)
            t.windows.forEachIndexed { i, o -> drawRect(listOf(cyan, amber, magenta)[i % 3].copy(alpha = winAlpha * a), o, Size(2.4f * d, 3.2f * d)) }
            drawLine(t.neon.copy(alpha = neonAlpha * a), Offset(t.r.left, t.r.top), Offset(t.r.right, t.r.top), strokeWidth = 1.6f * d)
            if (t.antenna) drawLine(col.copy(alpha = a), Offset(t.r.center.x, t.r.top), Offset(t.r.center.x, t.r.top - 18 * d), strokeWidth = 1.4f * d)
        }
    }
    planes += StaticPlane(0.02f, 0.03f, paintTowers(back, farCol, 0.35f, 0.5f))
    planes += StaticPlane(0.045f, 0.06f, paintTowers(front, p.sil, 0.55f, 0.85f))
    planes += StaticPlane(0.06f, 0.07f) {
        // The elevated maglev line with its glow.
        val y = h * 0.84f
        drawLine(magenta.copy(alpha = 0.25f * a), Offset(0f, y), Offset(w, y), strokeWidth = 8 * d, blendMode = BlendMode.Plus)
        drawLine(magenta.copy(alpha = 0.85f * a), Offset(0f, y), Offset(w, y), strokeWidth = 1.5f * d)
    }
    val beacons = (back + front).filter { it.antenna }.map { Offset(it.r.center.x, it.r.top - 18 * d) }
    return SceneArt(planes) { t ->
        for (lane in 0 until 3) {
            val y = h * (0.55f + lane * 0.08f)
            for (k in 0 until 3) {
                val x = ((t * (0.03f + lane * 0.012f) + k / 3f + lane * 0.21f) % 1f) * (w + 40 * d) - 20 * d
                val col = listOf(cyan, magenta, amber)[(lane + k) % 3]
                drawCircle(col.copy(alpha = 0.25f * a), 6 * d, Offset(x, y), blendMode = BlendMode.Plus)
                drawCircle(col.copy(alpha = 0.95f * a), 1.6f * d, Offset(x, y))
            }
        }
        beacons.forEachIndexed { i, b ->
            val on = ((t * 0.9f + i * 0.37f) % 1f) < 0.5f
            if (on) drawCircle(Color(0xFFFF4D6D).copy(alpha = 0.9f * a), 1.8f * d, b)
        }
    }
}

/** Égi Palota: floating islands with a palace of spires above a sea of dawn clouds. */
private fun skyPalace(p: Painter): SceneArt {
    val (w, h, d) = Triple(p.w, p.h, p.d)
    val a = p.a
    val cloud = if (p.dark) lerp(p.world.nebula[2], Color.White, 0.25f) else Color.White
    // Islands lit by the dawn from above: a warm rim on a stone that stands out from the sky.
    val rock = if (p.dark) lerp(p.world.nebula[1], Color(0xFF2A2340), 0.45f) else lerp(p.sil, Color.White, 0.4f)
    val rim = lerp(p.light, Color.White, 0.25f)
    fun island(cx: Float, top: Float, rw: Float): Path = Path().apply {
        moveTo(cx - rw, top)
        quadraticTo(cx, top - rw * 0.12f, cx + rw, top)
        lineTo(cx + rw * 0.55f, top + rw * 0.45f)
        lineTo(cx + rw * 0.15f, top + rw * 0.95f)
        lineTo(cx - rw * 0.25f, top + rw * 0.6f)
        lineTo(cx - rw * 0.6f, top + rw * 0.35f)
        close()
    }
    fun spire(x: Float, base: Float, sw: Float, sh: Float): Path = Path().apply {
        moveTo(x - sw / 2, base); lineTo(x - sw / 2, base - sh); lineTo(x, base - sh - sw * 1.6f); lineTo(x + sw / 2, base - sh); lineTo(x + sw / 2, base); close()
    }
    val main = Triple(w * 0.55f, h * 0.5f, w * 0.26f)
    val small = listOf(Triple(w * 0.15f, h * 0.42f, w * 0.09f), Triple(w * 0.88f, h * 0.58f, w * 0.1f))
    val palace = listOf(spire(main.first - w * 0.12f, main.second, 14 * d, h * 0.07f), spire(main.first, main.second, 22 * d, h * 0.13f), spire(main.first + w * 0.11f, main.second, 16 * d, h * 0.09f))
    val hall = Rect(main.first - w * 0.15f, main.second - h * 0.045f, main.first + w * 0.15f, main.second)
    val puffs = List(14) { Triple(w * (it / 13f), h * (0.84f + p.rnd.nextFloat() * 0.06f), w * (0.08f + p.rnd.nextFloat() * 0.08f)) }
    val planes = ArrayList<StaticPlane>()
    planes += StaticPlane(0.015f, 0.03f) {
        small.forEach { (cx, top, rw) ->
            drawPath(island(cx, top, rw), rock.copy(alpha = 0.9f * a))
            drawLine(rim.copy(alpha = 0.55f * a), Offset(cx - rw, top), Offset(cx + rw, top), strokeWidth = 2.2f * d, cap = StrokeCap.Round)
        }
    }
    planes += StaticPlane(0.035f, 0.05f) {
        drawPath(island(main.first, main.second, main.third), rock.copy(alpha = 0.97f * a))
        drawLine(rim.copy(alpha = 0.6f * a), Offset(main.first - main.third, main.second), Offset(main.first + main.third, main.second), strokeWidth = 2.6f * d, cap = StrokeCap.Round)
        drawRect(p.sil.copy(alpha = 0.95f * a), hall.topLeft, hall.size)
        palace.forEach { drawPath(it, p.sil.copy(alpha = 0.95f * a)) }
        for (i in 0 until 7) {
            val x = hall.left + hall.width * (0.1f + i * 0.13f)
            drawRect(p.light.copy(alpha = 0.6f * a), Offset(x, hall.top + hall.height * 0.3f), Size(3 * d, hall.height * 0.45f))
        }
        drawCircle(Brush.radialGradient(listOf(p.light.copy(alpha = 0.25f * a), Color.Transparent), Offset(main.first, main.second - h * 0.06f), w * 0.3f), w * 0.3f, Offset(main.first, main.second - h * 0.06f))
    }
    planes += StaticPlane(0.06f, 0.08f) {
        puffs.forEach { (x, y, r) -> drawCircle(Brush.radialGradient(listOf(cloud.copy(alpha = 0.55f * a), cloud.copy(alpha = 0f)), Offset(x, y), r), r, Offset(x, y)) }
        drawRect(Brush.verticalGradient(listOf(Color.Transparent, cloud.copy(alpha = 0.35f * a)), h * 0.85f, h), Offset(0f, h * 0.85f), Size(w, h * 0.15f))
    }
    return SceneArt(planes) { t ->
        // Waterfall glints from the great island and drifting cloud wisps.
        val fx = main.first + main.third * 0.15f
        for (i in 0 until 6) {
            val y = main.second + main.third * 0.9f + ((t * 0.12f + i / 6f) % 1f) * h * 0.2f
            drawCircle(Color.White.copy(alpha = 0.5f * a), 1.4f * d, Offset(fx + sin(i * 2f) * 3 * d, y))
        }
        for (i in 0 until 3) {
            val x = ((t * 0.008f * (i + 1) + i * 0.33f) % 1.3f) * w - w * 0.15f
            val y = h * (0.3f + i * 0.12f)
            drawRect(Brush.horizontalGradient(listOf(Color.Transparent, cloud.copy(alpha = 0.12f * a), Color.Transparent), x, x + w * 0.4f), Offset(x, y), Size(w * 0.4f, 10 * d))
        }
    }
}

/** Ősi Civilizáció: pyramids, an obelisk and a colonnade in the dunes under bright stars. */
private fun ancient(p: Painter): SceneArt {
    val (w, h, d) = Triple(p.w, p.h, p.d)
    val a = p.a
    val sand = if (p.dark) lerp(p.sil, p.world.nebula[2], 0.18f) else lerp(p.sil, Color(0xFFE8D2A8), 0.6f)
    val lit = if (p.dark) lerp(p.sil, p.world.nebula[2], 0.42f) else lerp(p.sil, Color.White, 0.5f)
    fun dune(base: Float, amp: Float, phase: Float): Path = Path().apply {
        moveTo(0f, h)
        var x = 0f
        while (x <= w) { lineTo(x, base + sin(x / w * 3.2f + phase) * amp + sin(x / w * 8f + phase * 2) * amp * 0.25f); x += 10 * d }
        lineTo(w, h); close()
    }
    class Pyr(val apex: Offset, val half: Float, val base: Float)
    val pyramids = listOf(Pyr(Offset(w * 0.3f, h * 0.5f), w * 0.2f, h * 0.74f), Pyr(Offset(w * 0.58f, h * 0.58f), w * 0.13f, h * 0.74f), Pyr(Offset(w * 0.78f, h * 0.64f), w * 0.08f, h * 0.75f))
    val planes = ArrayList<StaticPlane>()
    planes += StaticPlane(0.015f, 0.025f) {
        pyramids.forEach { py ->
            val left = Path().apply { moveTo(py.apex.x, py.apex.y); lineTo(py.apex.x - py.half, py.base); lineTo(py.apex.x + py.half * 0.15f, py.base); close() }
            val right = Path().apply { moveTo(py.apex.x, py.apex.y); lineTo(py.apex.x + py.half * 0.15f, py.base); lineTo(py.apex.x + py.half, py.base); close() }
            drawPath(left, lit.copy(alpha = 0.95f * a))
            drawPath(right, sand.copy(alpha = 0.95f * a))
            drawCircle(p.light.copy(alpha = 0.8f * a), 2.2f * d, py.apex)
        }
        drawPath(dune(h * 0.76f, 10 * d, 0.4f), sand.copy(alpha = 0.9f * a))
    }
    planes += StaticPlane(0.04f, 0.06f) {
        // Obelisk.
        val ox = w * 0.1f
        val ob = Path().apply { moveTo(ox - 8 * d, h * 0.86f); lineTo(ox - 5 * d, h * 0.56f); lineTo(ox, h * 0.53f); lineTo(ox + 5 * d, h * 0.56f); lineTo(ox + 8 * d, h * 0.86f); close() }
        drawPath(ob, p.sil.copy(alpha = 0.97f * a))
        // Colonnade with a pediment.
        val cx0 = w * 0.66f
        val cw = w * 0.3f
        val top = h * 0.72f
        for (i in 0 until 6) drawRect(p.sil.copy(alpha = 0.97f * a), Offset(cx0 + i * cw / 5.4f, top), Size(7 * d, h * 0.14f))
        drawRect(p.sil.copy(alpha = 0.97f * a), Offset(cx0 - 6 * d, top - 7 * d), Size(cw + 12 * d, 7 * d))
        val ped = Path().apply { moveTo(cx0 - 6 * d, top - 7 * d); lineTo(cx0 + cw / 2, top - 30 * d); lineTo(cx0 + cw + 6 * d, top - 7 * d); close() }
        drawPath(ped, p.sil.copy(alpha = 0.97f * a))
        drawPath(dune(h * 0.86f, 14 * d, 1.7f), p.sil.copy(alpha = 0.98f * a))
    }
    val star = Offset(pyramids[0].apex.x, pyramids[0].apex.y - h * 0.22f)
    return SceneArt(planes) { t ->
        // The star the great pyramid points at, and the faint line of light between them.
        val pulse = 0.7f + 0.3f * sin(t * 0.5f)
        drawLine(p.light.copy(alpha = 0.12f * pulse * a), pyramids[0].apex, star, strokeWidth = 2 * d, blendMode = BlendMode.Plus)
        heroFlare(star, 5f * d, p.light, pulse)
    }
}

// ─────────────────────────────── Végtelen Univerzum ───────────────────────────────

/**
 * The endless universe: no ground and no horizon, only depth — distant galaxies and a great
 * spiral whose arms turn very slowly. The arms are point batches drawn under one rotation, so
 * the moving layer costs a handful of draw calls.
 */
private fun infinite(p: Painter): SceneArt {
    val (w, h, d) = Triple(p.w, p.h, p.d)
    val a = p.a
    val rnd = Random(p.world.seed * 31 + 7)
    val centre = Offset(w * 0.52f, h * 0.36f)
    val radius = minOf(w, h) * 0.42f
    // Distant galaxies: small tilted ellipses with a bright core.
    class Far(val c: Offset, val rx: Float, val ry: Float, val angle: Float, val tint: Color)
    val far = List(if (p.rich) 7 else 4) {
        Far(
            Offset(rnd.nextFloat() * w, h * (0.08f + rnd.nextFloat() * 0.8f)),
            (10 + rnd.nextFloat() * 18) * d, (3 + rnd.nextFloat() * 5) * d,
            rnd.nextFloat() * 180f, p.world.nebula[1 + rnd.nextInt(3)],
        )
    }.filter { (it.c - centre).getDistance() > radius * 0.9f }
    val planes = ArrayList<StaticPlane>()
    planes += StaticPlane(0.01f, 0.02f) {
        far.forEach { g ->
            rotate(g.angle, g.c) {
                drawOval(
                    Brush.radialGradient(listOf(g.tint.copy(alpha = 0.55f * a), Color.Transparent), g.c, g.rx),
                    Offset(g.c.x - g.rx, g.c.y - g.ry), Size(g.rx * 2, g.ry * 2),
                )
            }
            drawCircle(Color.White.copy(alpha = 0.7f * a), 1.3f * d, g.c)
        }
        // The halo of the great spiral.
        drawCircle(Brush.radialGradient(listOf(p.world.nebula[1].copy(alpha = 0.32f * a), Color.Transparent), centre, radius * 1.1f), radius * 1.1f, centre)
    }
    // The disc: a soft tilted glow under the arms.
    planes += StaticPlane(0.01f, 0.02f) {
        scale(1f, 0.58f, centre) {
            drawCircle(Brush.radialGradient(listOf(p.world.nebula[2].copy(alpha = 0.28f * a), p.world.nebula[1].copy(alpha = 0.16f * a), Color.Transparent), centre, radius), radius, centre)
        }
    }
    // Two winding arms and a bulge, in the galaxy's own plane (tilted when drawn).
    fun gauss() = (rnd.nextFloat() + rnd.nextFloat() + rnd.nextFloat() - 1.5f) / 1.5f
    val dust = ArrayList<Offset>(); val stars = ArrayList<Offset>(); val bright = ArrayList<Offset>()
    val count = if (p.rich) 900 else 520
    repeat(count) { i ->
        val pt = if (i % 6 == 0) {
            // Bulge.
            val r = radius * 0.16f * kotlin.math.abs(gauss())
            val th = rnd.nextFloat() * TWO_PI
            Offset(centre.x + cos(th) * r, centre.y + sin(th) * r)
        } else {
            val arm = i % 2
            val f = 0.08f + 0.92f * kotlin.math.sqrt(rnd.nextFloat())
            val theta = f * 2.4f * PIF + arm * PIF + gauss() * 0.5f
            val r = radius * f * (1f + gauss() * 0.13f)
            Offset(centre.x + cos(theta) * r, centre.y + sin(theta) * r)
        }
        val roll = rnd.nextFloat()
        when {
            roll < 0.05f -> bright += pt
            roll < 0.42f -> stars += pt
            else -> dust += pt
        }
    }
    val armTint = p.world.nebula[3]
    val glowTint = p.world.nebula[2]
    return SceneArt(planes) { t ->
        // One full turn takes about an hour of ambient time: alive, never busy.
        scale(1f, 0.58f, centre) {
            rotate(t * 0.1f, centre) {
                drawPoints(dust, PointMode.Points, glowTint.copy(alpha = 0.22f * a), strokeWidth = 6f * d, cap = StrokeCap.Round)
                drawPoints(dust, PointMode.Points, armTint.copy(alpha = 0.4f * a), strokeWidth = 1.8f * d, cap = StrokeCap.Round)
                drawPoints(stars, PointMode.Points, Color.White.copy(alpha = 0.65f * a), strokeWidth = 1.5f * d, cap = StrokeCap.Round)
                drawPoints(bright, PointMode.Points, p.light.copy(alpha = 0.95f * a), strokeWidth = 2.8f * d, cap = StrokeCap.Round)
            }
        }
        drawCircle(Brush.radialGradient(listOf(Color.White.copy(alpha = 0.8f * a), p.light.copy(alpha = 0.35f * a), Color.Transparent), centre, radius * 0.2f), radius * 0.2f, centre)
        heroFlare(centre, 6f * d, p.light, 0.85f + 0.15f * sin(t * 0.4f))
    }
}

internal fun DrawScope.lightRays(world: WorldStyle, t: Float, motion: Boolean, a: Float) {
    val w = size.width
    val h = size.height
    val src = when (world.scene) {
        SceneKind.FOREST -> Offset(w * 0.8f, h * 0.11f)
        SceneKind.CATHEDRAL -> Offset(w * 0.5f, h * 0.15f)
        SceneKind.SACRED -> Offset(w * 0.5f, h * 0.14f)
        SceneKind.ARCHIVE -> Offset(w * 0.5f, h * 0.04f)
        SceneKind.SKY_PALACE -> Offset(w * 0.5f, h * 0.18f)
        else -> Offset(w * 0.5f, -h * 0.05f)
    }
    val col = world.sceneLight
    for (i in 0 until 5) {
        val sway = if (motion) sin(t * 0.07f + i * 1.3f) * 0.05f else 0f
        val ang = (PIF / 2f) + (i - 2) * 0.2f + sway + (if (world.scene == SceneKind.FOREST) 0.45f else 0f)
        val len = h * (0.95f + (i % 2) * 0.2f)
        val spread = w * (0.05f + (i % 3) * 0.025f)
        val end = Offset(src.x + cos(ang) * len, src.y + sin(ang) * len)
        val nx = -sin(ang)
        val ny = cos(ang)
        val path = Path().apply {
            moveTo(src.x - nx * 2f, src.y - ny * 2f)
            lineTo(end.x - nx * spread, end.y - ny * spread)
            lineTo(end.x + nx * spread, end.y + ny * spread)
            lineTo(src.x + nx * 2f, src.y + ny * 2f)
            close()
        }
        val flicker = if (motion) 0.75f + 0.25f * sin(t * 0.18f + i * 2.1f) else 0.85f
        drawPath(path, Brush.linearGradient(listOf(col.copy(alpha = 0.10f * flicker * a), col.copy(alpha = 0.03f * a), Color.Transparent), src, end), blendMode = BlendMode.Plus)
    }
}

private operator fun Offset.times(f: Float) = Offset(x * f, y * f)
