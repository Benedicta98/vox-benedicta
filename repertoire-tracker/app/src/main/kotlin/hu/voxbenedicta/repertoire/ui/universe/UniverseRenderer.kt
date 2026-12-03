package hu.voxbenedicta.repertoire.ui.universe

import androidx.compose.runtime.Immutable
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.PointMode
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.lerp
import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.ui.cosmos.WorldStyle
import hu.voxbenedicta.repertoire.ui.cosmos.heroFlare
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/** Colours of the universe (always the night palette of the current world). */
@Immutable
class UniversePalette(
    /** Glow colour per bar state 0–4. */
    val state: List<Color>,
    /** Star core colour per bar state (whitened glow). */
    val core: List<Color>,
    /** Bridge colour per kind 0–2. */
    val bridge: List<Color>,
    /** Dust tones: warm bulge, mid, cool rim. */
    val dust: List<Color>,
    val coreLight: Color,
    val gold: Color,
    val metal: Color,
    val label: Color,
    val labelDim: Color,
) {
    companion object {
        fun of(world: WorldStyle): UniversePalette {
            val d = world.dark
            val white = Color(0xFFF6F8FF)
            val states = listOf(Color(0xFF7F8FB4), d.stateLearning, d.stateLearned, d.stateStable, d.statePerformance)
            return UniversePalette(
                state = states,
                core = listOf(Color(0xFFAEB9D6), lerp(d.stateLearning, white, 0.55f), lerp(d.stateLearned, white, 0.6f), lerp(d.stateStable, white, 0.6f), lerp(d.statePerformance, white, 0.55f)),
                bridge = listOf(Color(0xFF6C7BA0), d.bridgePracticing, d.bridgeStable),
                dust = listOf(lerp(d.gold, white, 0.55f), Color(0xFFCAD6FF), lerp(d.violet, Color(0xFF9FB8FF), 0.5f)),
                coreLight = lerp(d.gold, white, 0.5f),
                gold = d.gold,
                metal = world.metal.getOrElse(1) { d.gold },
                label = d.textPrimary,
                labelDim = d.textSecondary,
            )
        }

        /** The hue of an era: tints each constellation's nebula and aura. */
        fun eraColor(era: Era?): Color = when (era) {
            Era.MEDIEVAL -> Color(0xFFE86A86)
            Era.RENAISSANCE -> Color(0xFF6FD9A6)
            Era.BAROQUE -> Color(0xFFF2C14E)
            Era.CLASSICAL -> Color(0xFF9CCBFF)
            Era.ROMANTIC -> Color(0xFFC98BFF)
            Era.MODERN -> Color(0xFF45D8E6)
            Era.CONTEMPORARY -> Color(0xFFFF84DC)
            Era.OTHER, null -> Color(0xFFBAC6DC)
        }
    }
}

/** A camera on the universe: world point at the view centre, px per world unit, rotation. */
@Immutable
data class UCamera(val x: Float, val y: Float, val scale: Float, val rotation: Float = 0f) {
    fun toWorld(px: Offset, viewW: Float, viewH: Float): Offset {
        val dx = (px.x - viewW / 2) / scale
        val dy = (px.y - viewH / 2) / scale
        val c = cos(-rotation)
        val s = sin(-rotation)
        return Offset(x + dx * c - dy * s, y + dx * s + dy * c)
    }

    fun toScreen(wx: Float, wy: Float, viewW: Float, viewH: Float): Offset {
        val dx = wx - x
        val dy = wy - y
        val c = cos(rotation)
        val s = sin(rotation)
        return Offset(viewW / 2 + (dx * c - dy * s) * scale, viewH / 2 + (dx * s + dy * c) * scale)
    }

    companion object {
        /** Fits a disc of [radius] world units into the view. */
        fun fit(radius: Float, viewW: Float, viewH: Float, fill: Float = 1f): UCamera =
            UCamera(0f, 0f, (minOf(viewW, viewH) / 2f) / radius * fill)
    }
}

/** Draw-ready lists (world coordinates), built once per layout. */
class UniverseRender(val layout: UniverseLayout) {
    /** Star points: [state * 3 + twinkleGroup]. */
    class Buckets(
        val stars: Array<ArrayList<Offset>>,
        val majors: Array<ArrayList<Offset>>,
        /** Line pairs per bridge kind. */
        val bridges: Array<ArrayList<Offset>>,
    ) {
        private val strided = HashMap<Int, List<Offset>>()

        /** Every [stride]-th star of bucket [i] (cached: no allocation while drawing). */
        fun starsEvery(i: Int, stride: Int): List<Offset> =
            if (stride <= 1) stars[i] else strided.getOrPut(i * 16 + stride) { stars[i].filterIndexed { k, _ -> k % stride == 0 } }

        companion object {
            fun empty() = Buckets(Array(15) { ArrayList() }, Array(5) { ArrayList() }, Array(3) { ArrayList() })
        }
    }

    /** Typical distance between neighbouring stars of a constellation (world units). */
    val medianSpacing: Float = layout.constellations
        .filter { !it.archived && it.starEnd - it.starStart > 1 }
        .map { it.radius * 2.2f / (it.starEnd - it.starStart) }
        .sorted().let { if (it.isEmpty()) 0f else it[it.size / 2] }

    val global: Buckets = Buckets.empty()
    val per: List<Buckets> = layout.constellations.map { Buckets.empty() }
    val dust: Array<ArrayList<Offset>> = Array(3) { ArrayList() }
    val dustBig = ArrayList<Offset>()
    /** Stage-ready anchor stars (flares), at most 48. */
    val flares = ArrayList<Pair<Offset, Int>>()

    init {
        for (d in layout.dust) if (d.big) dustBig += Offset(d.x, d.y) else dust[d.tone] += Offset(d.x, d.y)
        for (s in layout.stars) {
            val c = layout.constellations[s.constellation]
            val o = Offset(s.x, s.y)
            val st = s.state
            per[s.constellation].stars[st * 3 + s.index % 3] += o
            if (!c.archived) global.stars[st * 3 + s.index % 3] += o
            if (s.major && st >= 1) {
                per[s.constellation].majors[st] += o
                if (!c.archived) global.majors[st] += o
                if (st == 4 && !c.archived && flares.size < 48) flares += o to s.constellation
            }
        }
        for (b in layout.bridges) {
            val a = layout.stars[b.from]
            val z = layout.stars[b.to]
            val c = layout.constellations[b.constellation]
            val pair = listOf(Offset(a.x, a.y), Offset(z.x, z.y))
            per[b.constellation].bridges[b.kind] += pair
            if (!c.archived) global.bridges[b.kind] += pair
        }
    }
}

/** Per-frame inputs that are not part of the layout. */
class UniverseFrame(
    val camera: UCamera,
    val time: Float,
    val motion: Boolean,
    /** Opening ignition 0–1 (1 = fully lit). */
    val intro: Float,
    val selected: Long?,
    /** Device density (px per dp). */
    val density: Float,
    /** Star size multiplier from zooming in (≥ 1). */
    val zoomBoost: Float,
    /** 0–1 how bright the whole sky is (0.55 in Calm previews). */
    val brightness: Float = 1f,
    /** Draw the galaxy core and its spiral dust (off for single-constellation views). */
    val galaxy: Boolean = true,
)

private const val TAU = (2 * PI).toFloat()

/** Draws the universe. Everything heavy is precomputed in [UniverseRender]. */
fun DrawScope.drawUniverse(r: UniverseRender, f: UniverseFrame, p: UniversePalette) {
    val cam = f.camera
    val s = cam.scale
    val u = 1f / s
    val dp = f.density * u
    val t = f.time
    val layout = r.layout
    val introing = f.intro < 1f
    withTransform({
        translate(size.width / 2f, size.height / 2f)
        rotate(Math.toDegrees(cam.rotation.toDouble()).toFloat(), Offset.Zero)
        scale(s, s, Offset.Zero)
        translate(-cam.x, -cam.y)
    }) {
        val bright = f.brightness * (if (introing) (0.25f + 0.75f * f.intro) else 1f)
        // ---- galaxy core & arms ----
        if (f.galaxy) galaxy(r, f, p, bright)

        // ---- per-constellation nebulae, auras, comets ----
        val n = layout.constellations.size
        for ((ci, c) in layout.constellations.withIndex()) {
            val ign = ignition(f.intro, c.order, n)
            if (ign <= 0f) continue
            val centre = Offset(c.cx, c.cy)
            val era = UniversePalette.eraColor(c.era)
            val dim = if (c.archived) 0.35f else 1f
            val neb = c.radius * 1.35f
            drawCircle(
                Brush.radialGradient(listOf(era.copy(alpha = (0.07f + 0.1f * c.learned) * dim * ign), Color.Transparent), centre, neb),
                neb, centre,
            )
            if (c.aura > 0f && !c.archived) {
                val pulse = if (f.motion) 0.85f + 0.15f * sin(t * 0.6f + c.seed % 7) else 1f
                val ar = c.radius * 1.55f
                drawCircle(
                    Brush.radialGradient(listOf(lerp(era, Color.White, 0.35f).copy(alpha = 0.2f * c.aura * pulse * ign), era.copy(alpha = 0.06f * c.aura * ign), Color.Transparent), centre, ar),
                    ar, centre, blendMode = BlendMode.Plus,
                )
                drawCircle(lerp(era, p.gold, 0.4f).copy(alpha = 0.35f * c.aura * ign), c.radius * 1.12f, centre, style = Stroke(0.9f * dp))
                drawCircle(lerp(era, p.gold, 0.4f).copy(alpha = 0.16f * c.aura * ign), c.radius * 1.2f, centre, style = Stroke(0.6f * dp))
            }
            if (c.practicedToday && ign >= 1f) comet(c, t, f.motion, dp, p)
            if (c.pieceId == f.selected) selection(c, t, f.motion, dp, p)
        }

        // ---- the composer's other works, joined to the selected one by threads of light ----
        if (!introing && f.selected != null) composerThreads(layout.constellations, f.selected, t, f.motion, dp, p)

        // ---- bridges & stars ----
        // Level of detail: how many dp apart neighbouring stars are on screen. At galaxy
        // overview they are only a pixel or two apart, so each figure is thinned to its
        // strongest stars and the glows shrink — otherwise the glows melt into blobs.
        val detail = if (r.medianSpacing <= 0f) 1f else ((r.medianSpacing * cam.scale / f.density - 1.5f) / 7.5f).coerceIn(0f, 1f)
        if (!introing) {
            bridges(r.global, 1f, dp, p, t, f.motion, 1f, detail)
            stars(r.global, 1f, dp * f.zoomBoost, p, t, f.motion, 1f, detail)
            for ((ci, c) in layout.constellations.withIndex()) if (c.archived) {
                bridges(r.per[ci], 0.4f, dp, p, t, false, 1f, detail)
                stars(r.per[ci], 0.4f, dp * f.zoomBoost, p, t, false, 1f, detail)
            }
        } else {
            for ((ci, c) in layout.constellations.withIndex()) {
                val ign = ignition(f.intro, c.order, n)
                if (ign <= 0f) continue
                val dim = if (c.archived) 0.4f else 1f
                bridges(r.per[ci], dim, dp, p, t, f.motion, ign, detail)
                stars(r.per[ci], dim, dp * f.zoomBoost, p, t, f.motion, ign, detail)
            }
        }

        // ---- stage-ready flares ----
        if (!introing || f.intro > 0.85f) {
            for ((i, fl) in r.flares.withIndex()) {
                val pulse = if (f.motion) 0.75f + 0.25f * sin(t * (0.7f + (i % 5) * 0.11f) + i) else 0.9f
                heroFlare(fl.first, 3.2f * dp * f.zoomBoost, p.state[4], pulse * 0.8f)
            }
        }
    }
}

private fun DrawScope.galaxy(r: UniverseRender, f: UniverseFrame, p: UniversePalette, bright: Float) {
    val t = f.time
    val dp = f.density / f.camera.scale
    val coreR = r.layout.radius * 0.32f
    val breath = if (f.motion) 0.92f + 0.08f * sin(t * 0.35f) else 1f
    drawCircle(
        Brush.radialGradient(listOf(p.coreLight.copy(alpha = 0.34f * r.layout.core * breath * bright), p.coreLight.copy(alpha = 0.08f * r.layout.core * bright), Color.Transparent), Offset.Zero, coreR),
        coreR, Offset.Zero,
    )
    drawCircle(
        Brush.radialGradient(listOf(Color.White.copy(alpha = 0.55f * r.layout.core * bright), Color.Transparent), Offset.Zero, coreR * 0.22f),
        coreR * 0.22f, Offset.Zero,
    )
    for (tone in 0..2) {
        if (r.dust[tone].isEmpty()) continue
        drawPoints(r.dust[tone], PointMode.Points, p.dust[tone].copy(alpha = (0.55f - tone * 0.1f) * bright), strokeWidth = 1.15f * dp, cap = StrokeCap.Round)
    }
    if (r.dustBig.isNotEmpty()) {
        drawPoints(r.dustBig, PointMode.Points, p.dust[1].copy(alpha = 0.14f * bright), strokeWidth = 5f * dp, cap = StrokeCap.Round)
        drawPoints(r.dustBig, PointMode.Points, Color.White.copy(alpha = 0.8f * bright), strokeWidth = 1.7f * dp, cap = StrokeCap.Round)
    }

}

/** How lit constellation number [order] of [count] is at opening progress [intro]. */
fun ignition(intro: Float, order: Int, count: Int): Float {
    if (intro >= 1f) return 1f
    val stagger = if (count <= 1) 0f else 0.55f / (count - 1)
    return ((intro - order * stagger) / 0.45f).coerceIn(0f, 1f)
}

private fun <T> List<T>.prefix(f: Float): List<T> = if (f >= 1f) this else subList(0, (size * f).toInt().coerceIn(0, size))

private fun DrawScope.bridges(b: UniverseRender.Buckets, alpha: Float, dp: Float, p: UniversePalette, t: Float, motion: Boolean, ign: Float, detail: Float = 1f) {
    val thread = b.bridges[0].let { if (ign < 1f) it.subList(0, ((it.size / 2) * ign).toInt() * 2) else it }
    if (thread.isNotEmpty()) drawPoints(thread, PointMode.Lines, p.bridge[0].copy(alpha = 0.26f * alpha), strokeWidth = 0.8f * dp, cap = StrokeCap.Round)
    val prac = b.bridges[1].let { if (ign < 1f) it.subList(0, ((it.size / 2) * ign).toInt() * 2) else it }
    if (prac.isNotEmpty()) drawPoints(prac, PointMode.Lines, p.bridge[1].copy(alpha = 0.55f * alpha), strokeWidth = 1.1f * dp, cap = StrokeCap.Round)
    val st = b.bridges[2].let { if (ign < 1f) it.subList(0, ((it.size / 2) * ign).toInt() * 2) else it }
    if (st.isNotEmpty()) {
        val shimmer = if (motion) 0.85f + 0.15f * sin(t * 1.1f) else 1f
        drawPoints(st, PointMode.Lines, p.bridge[2].copy(alpha = 0.16f * alpha * shimmer * (0.4f + 0.6f * detail)), strokeWidth = (1.8f + 3.7f * detail) * dp, cap = StrokeCap.Round, blendMode = BlendMode.Plus)
        drawPoints(st, PointMode.Lines, lerp(p.bridge[2], Color.White, 0.45f).copy(alpha = 0.85f * alpha), strokeWidth = 1.3f * dp, cap = StrokeCap.Round)
    }
}

private val STAR_SIZE = floatArrayOf(1.5f, 2.1f, 2.7f, 3.1f, 3.5f)
private val GLOW_SIZE = floatArrayOf(0f, 5f, 8.5f, 10f, 12f)

private fun DrawScope.stars(b: UniverseRender.Buckets, alpha: Float, dp: Float, p: UniversePalette, t: Float, motion: Boolean, ign: Float, detail: Float = 1f) {
    val stride = when {
        detail >= 0.6f -> 1
        detail >= 0.3f -> 2
        detail >= 0.12f -> 3
        else -> 4
    }
    val glowK = 0.3f + 0.7f * detail
    val coreK = 0.65f + 0.35f * detail
    for (state in 0..4) {
        for (g in 0..2) {
            val pts = b.starsEvery(state * 3 + g, stride).prefix(ign)
            if (pts.isEmpty()) continue
            val tw = if (motion && state >= 1) 0.78f + 0.22f * sin(t * (0.9f + g * 0.37f + state * 0.13f) + g * 2.1f) else 1f
            if (state >= 1) {
                drawPoints(pts, PointMode.Points, p.state[state].copy(alpha = (if (state == 1) 0.16f else 0.22f) * alpha * tw * (0.5f + 0.5f * detail)), strokeWidth = GLOW_SIZE[state] * glowK * dp, cap = StrokeCap.Round, blendMode = BlendMode.Plus)
            }
            val coreAlpha = when (state) { 0 -> 0.42f; 1 -> 0.75f; else -> 0.95f }
            drawPoints(pts, PointMode.Points, p.core[state].copy(alpha = coreAlpha * alpha * tw), strokeWidth = STAR_SIZE[state] * coreK * dp, cap = StrokeCap.Round)
        }
        val majors = b.majors[state].prefix(ign)
        if (majors.isNotEmpty()) {
            // Major stars anchor the figure; at overview their halo shrinks so neighbours stay apart.
            drawPoints(majors, PointMode.Points, p.state[state].copy(alpha = 0.18f * alpha * (0.45f + 0.55f * detail)), strokeWidth = GLOW_SIZE[state] * (0.55f + 1.15f * detail) * dp, cap = StrokeCap.Round, blendMode = BlendMode.Plus)
            drawPoints(majors, PointMode.Points, Color.White.copy(alpha = 0.95f * alpha), strokeWidth = STAR_SIZE[state] * 1.35f * dp, cap = StrokeCap.Round)
        }
    }
}

/** A comet circling a piece practised today. */
private fun DrawScope.comet(c: UConstellation, t: Float, motion: Boolean, dp: Float, p: UniversePalette) {
    val orbit = c.radius * 1.28f
    val head = (if (motion) t * 0.45f else 0.8f) + (c.seed % 628) / 100f
    val centre = Offset(c.cx, c.cy)
    val steps = 18
    for (i in 0 until steps) {
        val a = head - i * 0.045f
        val k = 1f - i / steps.toFloat()
        val pos = Offset(centre.x + cos(a) * orbit, centre.y + sin(a) * orbit)
        drawCircle(p.dust[0].copy(alpha = 0.5f * k * k), (2.4f * k + 0.5f) * dp, pos, blendMode = BlendMode.Plus)
    }
    val hp = Offset(centre.x + cos(head) * orbit, centre.y + sin(head) * orbit)
    drawCircle(Brush.radialGradient(listOf(Color.White.copy(alpha = 0.6f), Color.Transparent), hp, 9f * dp), 9f * dp, hp)
    drawCircle(Color.White, 1.8f * dp, hp)
}

/** The family of a composer's name, its last word: "J. S. Bach" and "Johann Sebastian Bach" meet. */
fun composerKey(composer: String): String =
    composer.trim().split(' ', '\u00a0').lastOrNull { it.isNotBlank() }?.trim('.', ',', ' ')?.lowercase().orEmpty()

/** The other (not archived) constellations by the composer of the [selected] piece. */
fun composerKin(constellations: List<UConstellation>, selected: Long?): List<UConstellation> {
    val sel = constellations.firstOrNull { it.pieceId == selected } ?: return emptyList()
    val key = composerKey(sel.composer)
    if (key.isEmpty()) return emptyList()
    return constellations.filter { it.pieceId != sel.pieceId && !it.archived && composerKey(it.composer) == key }
}

/** The last answer of [composerKin], so a frame does not search the sky again. */
private object KinCache {
    var list: List<UConstellation>? = null
    var selected: Long? = null
    var kin: List<UConstellation> = emptyList()
}

private fun kinOf(cs: List<UConstellation>, selected: Long): List<UConstellation> {
    if (KinCache.list !== cs || KinCache.selected != selected) {
        KinCache.kin = composerKin(cs, selected)
        KinCache.list = cs
        KinCache.selected = selected
    }
    return KinCache.kin
}

/** Curved threads from the selected constellation to the composer's other works, light running along them. */
private fun DrawScope.composerThreads(cs: List<UConstellation>, selected: Long, t: Float, motion: Boolean, dp: Float, p: UniversePalette) {
    val sel = cs.firstOrNull { it.pieceId == selected } ?: return
    val kin = kinOf(cs, selected)
    if (kin.isEmpty()) return
    val a = Offset(sel.cx, sel.cy)
    val dash = PathEffect.dashPathEffect(floatArrayOf(4f * dp, 5f * dp), if (motion) -t * 6f * dp else 0f)
    for ((i, k) in kin.withIndex()) {
        val b = Offset(k.cx, k.cy)
        val dir = b - a
        val len = dir.getDistance().coerceAtLeast(1f)
        val normal = Offset(-dir.y / len, dir.x / len)
        val ctrl = Offset((a.x + b.x) / 2, (a.y + b.y) / 2) + normal * (len * 0.18f)
        val path = Path().apply {
            moveTo(a.x, a.y)
            quadraticTo(ctrl.x, ctrl.y, b.x, b.y)
        }
        drawPath(path, p.gold.copy(alpha = 0.1f), style = Stroke(4f * dp), blendMode = BlendMode.Plus)
        drawPath(path, p.gold.copy(alpha = 0.5f), style = Stroke(0.9f * dp, pathEffect = dash))
        drawCircle(p.metal.copy(alpha = 0.5f), k.radius * 1.18f, b, style = Stroke(0.8f * dp))
        if (motion) {
            val u = (t * 0.22f + i * 0.37f) % 1f
            val v = 1f - u
            val q = Offset(v * v * a.x + 2 * v * u * ctrl.x + u * u * b.x, v * v * a.y + 2 * v * u * ctrl.y + u * u * b.y)
            drawCircle(Brush.radialGradient(listOf(p.gold.copy(alpha = 0.6f), Color.Transparent), q, 7f * dp), 7f * dp, q, blendMode = BlendMode.Plus)
            drawCircle(Color.White.copy(alpha = 0.9f), 1.3f * dp, q)
        }
    }
}

/** The gilded orbit that marks the selected constellation. */
private fun DrawScope.selection(c: UConstellation, t: Float, motion: Boolean, dp: Float, p: UniversePalette) {
    val centre = Offset(c.cx, c.cy)
    val r1 = c.radius * 1.32f
    drawCircle(p.metal.copy(alpha = 0.75f), r1, centre, style = Stroke(1.2f * dp))
    drawCircle(p.metal.copy(alpha = 0.25f), r1 + 5f * dp, centre, style = Stroke(0.7f * dp))
    val spin = if (motion) t * 0.25f else 0f
    for (k in 0 until 4) {
        val a = spin + k * TAU / 4
        val pos = Offset(centre.x + cos(a) * r1, centre.y + sin(a) * r1)
        heroFlare(pos, 2.6f * dp, p.gold, 0.7f)
    }
}
