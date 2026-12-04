package hu.voxbenedicta.lifequest.ui.cosmos

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import hu.voxbenedicta.lifequest.domain.model.Project
import hu.voxbenedicta.lifequest.domain.model.ProjectStatus
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin
import kotlin.random.Random

/**
 * What a life lived gives the world it is lived in: the higher the level and the more days
 * with real activity behind it, the more of the world's own lights are lit (candles in the
 * Archive, a constellation over the Observatory, lantern flowers in the Forest, planets in the
 * Symphony, gilded letters in the Manuscript, votive candles in the Cathedral, singing pipes
 * in the Sacred hall, pearls on the seabed of Atlantis, beacons along the Metropolis line, sky
 * lanterns around the Sky Palace, fire bowls in the Ancient desert, new-born stars on the arm
 * of the Infinite) and the more its particles fill the air; on a day with activity the world
 * is awake, its horizon a little warmer; and every completed main quest stays in its sky as a
 * star of its own. Nothing is ever taken away for a quiet day: both measures only grow.
 */
@Immutable
data class WorldLife(
    /** 0..1: how alive the world is. */
    val glow: Float = 0.5f,
    /** Something was done today. */
    val awake: Boolean = false,
    /** A star for every completed main quest, the newest first. */
    val memories: List<Memory> = emptyList(),
) {
    @Immutable
    data class Memory(val seed: Int, val recent: Boolean)

    companion object {
        /** The world's own lights; [lit] of them shine. */
        const val MOTIFS = 12
        const val MAX_MEMORIES = 40
        /** The level at which the level's share of the glow is full. */
        const val FULL_LEVEL = 40
        /** The number of active days at which their share of the glow is full. */
        const val FULL_DAYS = 120
        private const val WEEK_MS = 7L * 24 * 60 * 60 * 1000

        /**
         * [level] and [activeDays] only ever grow, so the world never dims; [awake] is "any
         * activity today"; [projects] give the memories (completed ones only).
         */
        fun of(level: Int, activeDays: Int, awake: Boolean, projects: List<Project>, now: Long): WorldLife {
            val byLevel = ((level - 1).coerceAtLeast(0) / (FULL_LEVEL - 1f)).coerceAtMost(1f)
            val byDays = (activeDays.coerceAtLeast(0) / FULL_DAYS.toFloat()).coerceAtMost(1f)
            val glow = (0.15f + 0.45f * byLevel + 0.4f * byDays).coerceIn(0f, 1f)
            val memories = projects.filter { it.status == ProjectStatus.COMPLETED && it.completedAt != null }
                .sortedByDescending { it.completedAt }
                .take(MAX_MEMORIES)
                .map { Memory(seedOf(it), now - it.completedAt!! in 0 until WEEK_MS) }
            return WorldLife(glow, awake, memories)
        }

        /** A stable star position for a main quest: its id and title, never its progress. */
        fun seedOf(p: Project): Int = (p.id * 2_654_435_761L).toInt() xor p.title.hashCode()

        /** How many of the world's lights shine at [glow]: always a few, all of them at the top. */
        fun lit(glow: Float): Int = (2 + (glow.coerceIn(0f, 1f) * (MOTIFS - 2) + 0.0001f).toInt()).coerceIn(2, MOTIFS)

        /** How full the air is: from 60 % of the profile's particles up to all of them. */
        fun particles(base: Int, glow: Float): Int = if (base <= 0) 0 else (base * (0.6f + 0.4f * glow.coerceIn(0f, 1f))).toInt().coerceAtLeast(1)

        /** Where a completed main quest's star stands in the sky (fractions of the screen). */
        fun memoryPosition(seed: Int): Offset {
            val rnd = Random(seed)
            return Offset(0.06f + rnd.nextFloat() * 0.88f, 0.05f + rnd.nextFloat() * 0.33f)
        }
    }
}

/** The person's real progress, as the world sees it. Provided at the root of the app. */
val LocalWorldLife = compositionLocalOf { WorldLife() }

private const val TAU = (2 * PI).toFloat()

/**
 * The world's response to a life lived, over its painted scene: its own lights, the stars of
 * completed main quests and, on a day with activity, a warmer horizon. Reads the cosmic clock
 * in the draw phase only, and not at all when motion is off.
 */
@Composable
internal fun WorldLifeLayer(world: WorldStyle, dark: Boolean, fx: Fx, intensity: Float) {
    val life = LocalWorldLife.current
    val clock = LocalCosmicClock.current
    val tone = (if (dark) 1f else 0.6f) * intensity.coerceIn(0f, 1f)
    if (tone <= 0.05f) return
    val lit = WorldLife.lit(life.glow)
    Canvas(Modifier.fillMaxSize().graphicsLayer()) {
        val t = if (fx.motion) clock.time.value * world.tempo else 0f
        if (life.awake) awakeHorizon(world, t, tone)
        memoryStars(world, life.memories, t, tone, dark)
        worldLights(world, lit, t, tone, dark)
    }
}

/** A warm breath of light along the horizon on a day with activity. */
private fun DrawScope.awakeHorizon(world: WorldStyle, t: Float, tone: Float) {
    val breath = 0.75f + 0.25f * sin(t * 0.4f)
    val c = Offset(size.width / 2, size.height * 1.05f)
    val r = size.width * 0.95f
    drawCircle(Brush.radialGradient(listOf(world.sceneLight.copy(alpha = 0.14f * breath * tone), Color.Transparent), c, r), r, c)
}

/** Every completed main quest shines on in the sky; this week's with a slow corona. */
private fun DrawScope.memoryStars(world: WorldStyle, memories: List<WorldLife.Memory>, t: Float, tone: Float, dark: Boolean) {
    if (memories.isEmpty()) return
    val gold = if (dark) world.dark.gold else lerp(world.dark.gold, Color.Black, 0.25f)
    val d = density
    val mode = if (dark) BlendMode.Plus else BlendMode.SrcOver
    for ((i, m) in memories.withIndex()) {
        val f = WorldLife.memoryPosition(m.seed)
        val p = Offset(f.x * size.width, f.y * size.height)
        val tw = 0.7f + 0.3f * sin(t * 0.6f + i * 1.37f)
        val r = (if (m.recent) 2.6f else 1.7f) * d
        drawCircle(Brush.radialGradient(listOf(gold.copy(alpha = 0.35f * tw * tone), Color.Transparent), p, r * 5f), r * 5f, p, blendMode = mode)
        // A four-pointed glint: the sign that this star was earned.
        val arm = r * (if (m.recent) 4.2f else 3f)
        drawLine(gold.copy(alpha = 0.55f * tw * tone), Offset(p.x - arm, p.y), Offset(p.x + arm, p.y), strokeWidth = 0.8f * d, cap = StrokeCap.Round, blendMode = mode)
        drawLine(gold.copy(alpha = 0.55f * tw * tone), Offset(p.x, p.y - arm), Offset(p.x, p.y + arm), strokeWidth = 0.8f * d, cap = StrokeCap.Round, blendMode = mode)
        drawCircle(lerp(gold, Color.White, 0.55f).copy(alpha = 0.95f * tone), r, p, blendMode = mode)
        if (m.recent) {
            rotate(t * 6f + i * 40f, p) {
                for (k in 0 until 6) {
                    val a = TAU * k / 6
                    drawLine(
                        gold.copy(alpha = 0.22f * tw * tone), Offset(p.x + cos(a) * r * 2f, p.y + sin(a) * r * 2f),
                        Offset(p.x + cos(a) * r * 7f, p.y + sin(a) * r * 7f), strokeWidth = 0.7f * d, blendMode = mode,
                    )
                }
            }
        }
    }
}

/** The world's own lights, [lit] of [WorldLife.MOTIFS] shining. */
private fun DrawScope.worldLights(world: WorldStyle, lit: Int, t: Float, tone: Float, dark: Boolean) {
    val w = size.width
    val h = size.height
    val d = density
    val n = WorldLife.MOTIFS
    val mode = if (dark) BlendMode.Plus else BlendMode.SrcOver
    val gold = world.dark.gold
    val accent = world.dark.worldAccent
    val light = world.sceneLight
    val unlit = world.silhouette.copy(alpha = 0.55f * tone)
    val rnd = Random(world.seed + 4242)
    val jitter = FloatArray(n) { rnd.nextFloat() }
    fun glow(p: Offset, r: Float, col: Color, a: Float) =
        drawCircle(Brush.radialGradient(listOf(col.copy(alpha = a * tone), Color.Transparent), p, r), r, p, blendMode = mode)
    fun flame(p: Offset, hgt: Float, col: Color, k: Int) {
        val fl = 0.85f + 0.15f * sin(t * 7f + k * 1.9f) + 0.05f * sin(t * 13f + k)
        val fh = hgt * fl
        val path = Path().apply {
            moveTo(p.x, p.y - fh)
            cubicTo(p.x + fh * 0.42f, p.y - fh * 0.45f, p.x + fh * 0.3f, p.y, p.x, p.y)
            cubicTo(p.x - fh * 0.3f, p.y, p.x - fh * 0.42f, p.y - fh * 0.45f, p.x, p.y - fh)
            close()
        }
        glow(Offset(p.x, p.y - fh * 0.4f), fh * 2.6f, col, 0.35f * fl)
        drawPath(path, lerp(col, Color.White, 0.45f).copy(alpha = 0.9f * tone), blendMode = mode)
    }
    when (world.scene) {
        SceneKind.ARCHIVE, SceneKind.CATHEDRAL -> {
            // Candles along the ledge (votive cups of red glass in the Cathedral).
            val cathedral = world.scene == SceneKind.CATHEDRAL
            for (k in 0 until n) {
                val x = w * (0.08f + 0.84f * k / (n - 1))
                val y = h * (if (cathedral) 0.93f else 0.9f) + (if (k % 2 == 0) 0f else 3f * d)
                val cup = if (cathedral) Color(0xFF8E1F2C) else lerp(world.metal[2], world.silhouette, 0.4f)
                drawRect(cup.copy(alpha = 0.8f * tone), Offset(x - 2.5f * d, y), Size(5f * d, (if (cathedral) 6f else 9f) * d))
                if (k < lit) {
                    if (cathedral) glow(Offset(x, y + 3f * d), 9f * d, Color(0xFFFF5A4A), 0.4f)
                    flame(Offset(x, y), 7f * d, if (cathedral) Color(0xFFFFC27A) else light, k)
                } else {
                    drawLine(unlit, Offset(x, y), Offset(x, y - 2.5f * d), strokeWidth = 0.8f * d)
                }
            }
        }
        SceneKind.OBSERVATORY -> {
            // A constellation over the dome, drawn star by star as the life grows.
            fun pos(k: Int) = Offset(w * (0.12f + 0.76f * k / (n - 1)), h * (0.15f + 0.05f * sin(k * 0.9f) + 0.03f * jitter[k]))
            for (k in 1 until lit) drawLine(gold.copy(alpha = 0.3f * tone), pos(k - 1), pos(k), strokeWidth = 0.8f * d, blendMode = mode)
            for (k in 0 until n) {
                val p = pos(k)
                if (k < lit) {
                    val tw = 0.75f + 0.25f * sin(t * 1.1f + k * 2.1f)
                    glow(p, 9f * d, gold, 0.4f * tw)
                    drawCircle(lerp(gold, Color.White, 0.6f).copy(alpha = tone), 1.6f * d, p, blendMode = mode)
                } else {
                    drawCircle(unlit, 1.1f * d, p)
                }
            }
        }
        SceneKind.FOREST -> {
            // Lantern flowers opening on the forest floor.
            for (k in 0 until n) {
                val x = w * (0.05f + 0.9f * (k + 0.5f * jitter[k]) / n)
                val y = h * (0.88f + 0.06f * jitter[(k + 5) % n])
                drawLine(world.silhouette.copy(alpha = 0.8f * tone), Offset(x, y), Offset(x, y + 10f * d), strokeWidth = 1f * d)
                if (k < lit) {
                    val pulse = 0.7f + 0.3f * sin(t * 0.9f + k * 1.3f)
                    glow(Offset(x, y), 12f * d, Color(0xFFB8F27A), 0.4f * pulse)
                    drawCircle(lerp(Color(0xFFE8FFB0), Color.White, 0.3f).copy(alpha = 0.9f * tone), 2.6f * d, Offset(x, y), blendMode = mode)
                } else {
                    drawCircle(unlit, 2f * d, Offset(x, y))
                }
            }
        }
        SceneKind.SYMPHONY -> {
            // Planets on one orbit, each a realm of the life.
            val c = Offset(w / 2, h * 0.2f)
            drawOval(accent.copy(alpha = 0.18f * tone), Offset(c.x - w * 0.42f, c.y - h * 0.06f), Size(w * 0.84f, h * 0.12f), style = Stroke(0.8f * d))
            val tones = listOf(gold, accent, world.nebula.last(), lerp(gold, accent, 0.5f))
            for (k in 0 until n) {
                val a = TAU * k / n + t * 0.04f
                val p = Offset(c.x + cos(a) * w * 0.42f, c.y + sin(a) * h * 0.06f)
                val depth = 0.7f + 0.3f * (sin(a) + 1f) / 2f
                if (k < lit) {
                    val col = tones[k % tones.size]
                    glow(p, 10f * d * depth, col, 0.45f)
                    drawCircle(lerp(col, Color.White, 0.35f).copy(alpha = tone), 2.4f * d * depth, p, blendMode = mode)
                } else {
                    drawCircle(unlit, 1.4f * d * depth, p)
                }
            }
        }
        SceneKind.MANUSCRIPT -> {
            // Gilded initials glinting along the lines of the page.
            for (k in 0 until n) {
                val row = k / 4
                val col = k % 4
                val p = Offset(w * (0.18f + 0.21f * col + 0.04f * jitter[k]), h * (0.78f + 0.055f * row))
                if (k < lit) {
                    val shine = 0.6f + 0.4f * sin(t * 1.6f + k * 0.8f)
                    glow(p, 15f * d, gold, 0.5f * shine)
                    rotate(45f, p) { drawRect(lerp(gold, Color.White, 0.3f * shine).copy(alpha = 0.95f * tone), Offset(p.x - 3.4f * d, p.y - 3.4f * d), Size(6.8f * d, 6.8f * d), blendMode = mode) }
                    drawCircle(Color.White.copy(alpha = 0.7f * shine * tone), 1.1f * d, p, blendMode = mode)
                } else {
                    drawCircle(unlit, 1.2f * d, p)
                }
            }
        }
        SceneKind.SACRED -> {
            // Organ pipes singing: light rising from their mouths.
            for (k in 0 until n) {
                val mid = (n - 1) / 2f
                val x = w * (0.2f + 0.6f * k / (n - 1))
                val hh = h * (0.05f + 0.06f * (1f - abs(k - mid) / mid))
                val y = h * 0.97f - hh
                drawRect(lerp(world.metal[2], world.silhouette, 0.3f).copy(alpha = 0.75f * tone), Offset(x - 2.4f * d, y), Size(4.8f * d, hh))
                if (k < lit) {
                    val sing = 0.6f + 0.4f * sin(t * 2.2f + k * 0.7f)
                    val beam = 26f * d * sing
                    drawRect(
                        Brush.verticalGradient(listOf(Color.Transparent, light.copy(alpha = 0.45f * sing * tone)), y - beam, y),
                        Offset(x - 2.4f * d, y - beam), Size(4.8f * d, beam), blendMode = mode,
                    )
                    drawCircle(lerp(light, Color.White, 0.4f).copy(alpha = 0.9f * tone), 1.4f * d, Offset(x, y + hh * 0.25f), blendMode = mode)
                }
            }
        }
        SceneKind.ATLANTIS -> {
            // Pearls opening in their shells on the seabed, a bead of light rising from each.
            val pearl = Color(0xFF9FF4FF)
            for (k in 0 until n) {
                val x = w * (0.05f + 0.9f * (k + 0.5f * jitter[k]) / n)
                val y = h * 0.86f + sin(x / w * 7f) * 10 * d + sin(x / w * 19f) * 4 * d + 6f * d
                val shell = lerp(world.metal[2], world.silhouette, 0.35f).copy(alpha = 0.85f * tone)
                drawArc(shell, 180f, 180f, true, Offset(x - 5f * d, y - 2f * d), Size(10f * d, 7f * d))
                if (k < lit) {
                    val open = 0.65f + 0.35f * sin(t * 0.7f + k * 1.1f)
                    drawArc(shell, 180f, 180f, true, Offset(x - 5f * d, y - 2f * d - 5f * d * open), Size(10f * d, 5f * d))
                    glow(Offset(x, y - 1f * d), 13f * d, pearl, 0.45f * open)
                    drawCircle(lerp(pearl, Color.White, 0.55f).copy(alpha = 0.95f * tone), 2.2f * d, Offset(x, y - 1f * d), blendMode = mode)
                    // A slow bead of light drifting up through the water.
                    val rise = (t * 0.05f + jitter[k]) % 1f
                    val bp = Offset(x + sin(t * 0.8f + k) * 3f * d, y - rise * h * 0.22f)
                    drawCircle(pearl.copy(alpha = 0.5f * (1f - rise) * tone), 1.3f * d, bp, blendMode = mode)
                } else {
                    drawCircle(unlit, 1.4f * d, Offset(x, y - 1f * d))
                }
            }
        }
        SceneKind.METROPOLIS -> {
            // Station beacons along the elevated line, blinking in a slow travelling wave.
            val y = h * 0.84f
            for (k in 0 until n) {
                val x = w * (0.06f + 0.88f * k / (n - 1))
                drawLine(world.silhouette.copy(alpha = 0.8f * tone), Offset(x, y), Offset(x, y - 9f * d), strokeWidth = 1.2f * d)
                val p = Offset(x, y - 10f * d)
                if (k < lit) {
                    val wave = 0.55f + 0.45f * sin(t * 1.8f - k * 0.55f)
                    val col = if (k % 3 == 2) gold else accent
                    glow(p, 16f * d, col, 0.6f * wave)
                    // A thin beam up from the beacon, then the lamp itself.
                    drawLine(col.copy(alpha = 0.3f * wave * tone), p, Offset(p.x, p.y - 18f * d * wave), strokeWidth = 1f * d, cap = StrokeCap.Round, blendMode = mode)
                    drawRoundRect(lerp(col, Color.White, 0.5f).copy(alpha = tone), Offset(p.x - 3f * d, p.y - 1.6f * d), Size(6f * d, 3.2f * d), CornerRadius(1.6f * d), blendMode = mode)
                } else {
                    drawRoundRect(unlit, Offset(p.x - 1.8f * d, p.y - 1f * d), Size(3.6f * d, 2f * d), CornerRadius(1f * d))
                }
            }
        }
        SceneKind.SKY_PALACE -> {
            // Sky lanterns released around the islands, each lit one floating on its own breath.
            val warm = Color(0xFFFFC98A)
            for (k in 0 until n) {
                val x = w * (0.08f + 0.84f * (k + 0.4f * jitter[k]) / n)
                val baseY = h * (0.24f + 0.2f * jitter[(k + 3) % n])
                if (k < lit) {
                    val bob = sin(t * 0.5f + k * 1.7f) * 5f * d
                    val p = Offset(x + sin(t * 0.3f + k) * 3f * d, baseY + bob)
                    glow(p, 14f * d, warm, 0.45f)
                    val body = Path().apply {
                        moveTo(p.x - 3.6f * d, p.y - 5f * d); lineTo(p.x + 3.6f * d, p.y - 5f * d)
                        lineTo(p.x + 2.6f * d, p.y + 4f * d); lineTo(p.x - 2.6f * d, p.y + 4f * d); close()
                    }
                    drawPath(body, lerp(warm, Color.White, 0.25f).copy(alpha = 0.9f * tone), blendMode = mode)
                    drawCircle(Color.White.copy(alpha = 0.85f * tone), 1.2f * d, Offset(p.x, p.y + 2.8f * d), blendMode = mode)
                } else {
                    drawCircle(unlit, 1.2f * d, Offset(x, baseY))
                }
            }
        }
        SceneKind.ANCIENT -> {
            // Fire bowls on stone pedestals along the dunes.
            for (k in 0 until n) {
                val x = w * (0.06f + 0.88f * k / (n - 1))
                val y = h * (0.9f + 0.015f * sin(k * 1.3f))
                val stone = lerp(world.metal[2], world.silhouette, 0.45f).copy(alpha = 0.85f * tone)
                drawRect(stone, Offset(x - 1.6f * d, y), Size(3.2f * d, 9f * d))
                drawArc(stone, 0f, 180f, true, Offset(x - 4.5f * d, y - 3f * d), Size(9f * d, 6f * d))
                if (k < lit) {
                    flame(Offset(x, y), 8f * d, Color(0xFFFFB25A), k)
                } else {
                    drawLine(unlit, Offset(x - 2f * d, y), Offset(x + 2f * d, y), strokeWidth = 0.8f * d)
                }
            }
        }
        SceneKind.INFINITE -> {
            // New stars born one by one along a golden spiral around the great galaxy.
            val c = Offset(w * 0.52f, h * 0.36f)
            val rMax = w * 0.46f
            fun pos(k: Int): Offset {
                val f = (k + 1f) / n
                val a = 1.2f + f * TAU * 1.15f + t * 0.01f
                val r = rMax * (0.25f + 0.75f * f)
                return Offset(c.x + cos(a) * r, c.y + sin(a) * r * 0.55f)
            }
            // A faint thread of light ties the born stars into the spiral they are making.
            for (k in 1 until lit) drawLine(gold.copy(alpha = 0.26f * tone), pos(k - 1), pos(k), strokeWidth = 0.8f * d, blendMode = mode)
            for (k in 0 until n) {
                val p = pos(k)
                if (k < lit) {
                    val tw = 0.7f + 0.3f * sin(t * 1.3f + k * 2.3f)
                    val col = if (k % 2 == 0) gold else lerp(accent, Color.White, 0.3f)
                    glow(p, 10f * d, col, 0.45f * tw)
                    drawCircle(lerp(col, Color.White, 0.6f).copy(alpha = tone), 1.7f * d, p, blendMode = mode)
                    val arm = 4.5f * d * tw
                    drawLine(col.copy(alpha = 0.5f * tone), Offset(p.x - arm, p.y), Offset(p.x + arm, p.y), strokeWidth = 0.7f * d, blendMode = mode)
                    drawLine(col.copy(alpha = 0.5f * tone), Offset(p.x, p.y - arm), Offset(p.x, p.y + arm), strokeWidth = 0.7f * d, blendMode = mode)
                } else {
                    drawCircle(unlit, 1f * d, p)
                }
            }
        }
    }
}
