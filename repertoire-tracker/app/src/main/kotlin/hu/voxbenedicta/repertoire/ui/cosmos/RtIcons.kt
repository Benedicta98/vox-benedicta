package hu.voxbenedicta.repertoire.ui.cosmos

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathBuilder
import androidx.compose.ui.graphics.vector.path
import androidx.compose.ui.unit.dp

/**
 * The app's own icon set: fine engraved strokes with small solid gems, drawn on a 24 grid.
 * Icons are tinted at use, so they follow every world's palette.
 */
object RtIcons {
    private val ink = SolidColor(Color.Black)

    private fun icon(name: String, autoMirror: Boolean = false, block: ImageVector.Builder.() -> Unit): ImageVector =
        ImageVector.Builder(name, 24.dp, 24.dp, 24f, 24f, autoMirror = autoMirror).apply(block).build()

    private fun ImageVector.Builder.line(width: Float = 1.6f, block: PathBuilder.() -> Unit) =
        path(fill = null, stroke = ink, strokeLineWidth = width, strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round, pathBuilder = block)

    private fun ImageVector.Builder.solid(block: PathBuilder.() -> Unit) = path(fill = ink, pathBuilder = block)

    private fun PathBuilder.ellipse(cx: Float, cy: Float, rx: Float, ry: Float) {
        moveTo(cx - rx, cy)
        arcTo(rx, ry, 0f, false, true, cx + rx, cy)
        arcTo(rx, ry, 0f, false, true, cx - rx, cy)
        close()
    }

    private fun PathBuilder.diamond(cx: Float, cy: Float, r: Float) {
        moveTo(cx, cy - r); lineTo(cx + r * 0.7f, cy); lineTo(cx, cy + r); lineTo(cx - r * 0.7f, cy); close()
    }

    private fun PathBuilder.star4(cx: Float, cy: Float, r: Float) {
        moveTo(cx, cy - r)
        quadTo(cx, cy, cx + r, cy)
        quadTo(cx, cy, cx, cy + r)
        quadTo(cx, cy, cx - r, cy)
        quadTo(cx, cy, cx, cy - r)
        close()
    }

    /** A star with its orbit — the musical universe. */
    val Universe: ImageVector = icon("Universe") {
        solid { star4(12f, 12f, 5.2f) }
        line(1.4f) {
            moveTo(2.6f, 15.4f)
            curveTo(1.2f, 12.6f, 6.4f, 7.6f, 13.2f, 5.6f)
            curveTo(19.6f, 3.8f, 23.4f, 5.4f, 21.4f, 8.6f)
        }
        line(1.4f) { moveTo(21.4f, 8.6f); curveTo(19.8f, 11.4f, 14.8f, 15.2f, 8.4f, 17.8f) }
        solid { ellipse(5.6f, 17.6f, 1.6f, 1.6f) }
        solid { ellipse(19.4f, 3.6f, 0.9f, 0.9f) }
    }

    /** Two fanned cards with a star — the repertoire gallery. */
    val Cards: ImageVector = icon("Cards") {
        line { moveTo(4.2f, 7.4f); lineTo(10.8f, 4.6f); lineTo(14.2f, 12.8f) }
        line {
            moveTo(9.2f, 6.8f); lineTo(17.6f, 6.8f); quadTo(19.2f, 6.8f, 19.2f, 8.4f); lineTo(19.2f, 19.6f)
            quadTo(19.2f, 21.2f, 17.6f, 21.2f); lineTo(9.2f, 21.2f); quadTo(7.6f, 21.2f, 7.6f, 19.6f); lineTo(7.6f, 8.4f)
            quadTo(7.6f, 6.8f, 9.2f, 6.8f); close()
        }
        solid { star4(13.4f, 14f, 3.6f) }
    }

    /** A metronome — practice. */
    val Metronome: ImageVector = icon("Metronome") {
        line { moveTo(9.6f, 3f); lineTo(14.4f, 3f); lineTo(19f, 20.6f); lineTo(5f, 20.6f); close() }
        line { moveTo(7.2f, 16.4f); lineTo(16.8f, 16.4f) }
        line(1.8f) { moveTo(12f, 16.4f); lineTo(17.8f, 5.2f) }
        solid { ellipse(15.6f, 9.4f, 1.7f, 1.7f) }
    }

    /** An astrolabe — statistics of the journey. */
    val Astrolabe: ImageVector = icon("Astrolabe") {
        line { ellipse(12f, 12.6f, 8.4f, 8.4f) }
        line(1.2f) { ellipse(12f, 12.6f, 4.6f, 4.6f) }
        line(1.1f) { moveTo(12f, 2.2f); lineTo(12f, 4.2f); moveTo(21.6f, 12.6f); lineTo(19.6f, 12.6f); moveTo(2.4f, 12.6f); lineTo(4.4f, 12.6f) }
        line(1.8f) { moveTo(12f, 12.6f); lineTo(17.2f, 7.6f) }
        solid { star4(12f, 12.6f, 2.4f) }
        solid { ellipse(12f, 1.6f, 1.1f, 1.1f) }
    }

    /** A crest with a star and laurels — trophies. */
    val Crest: ImageVector = icon("Crest") {
        line { moveTo(12f, 2.6f); lineTo(18.6f, 5.2f); lineTo(18.6f, 11.2f); curveTo(18.6f, 15.6f, 15.6f, 18.6f, 12f, 20.4f); curveTo(8.4f, 18.6f, 5.4f, 15.6f, 5.4f, 11.2f); lineTo(5.4f, 5.2f); close() }
        solid { star4(12f, 10.6f, 3.8f) }
        line(1.2f) { moveTo(3.2f, 13.6f); quadTo(4.4f, 19.6f, 9.6f, 21.8f) }
        line(1.2f) { moveTo(20.8f, 13.6f); quadTo(19.6f, 19.6f, 14.4f, 21.8f) }
    }

    /** A compass rose — discovery. */
    val Compass: ImageVector = icon("Compass") {
        line(1.3f) { ellipse(12f, 12f, 9f, 9f) }
        solid { moveTo(12f, 3.6f); lineTo(13.8f, 12f); lineTo(12f, 20.4f); lineTo(10.2f, 12f); close() }
        line(1.3f) { moveTo(3.6f, 12f); lineTo(12f, 10.4f); lineTo(20.4f, 12f); lineTo(12f, 13.6f); close() }
    }

    /** A quill — the journal. */
    val Quill: ImageVector = icon("Quill") {
        line { moveTo(19.8f, 3.2f); curveTo(13.6f, 4.4f, 8.6f, 9.4f, 6.6f, 16.2f); lineTo(5.2f, 20.8f) }
        line(1.3f) { moveTo(19.8f, 3.2f); curveTo(19.2f, 8.6f, 15.6f, 13.4f, 9.6f, 15.6f) }
        line(1.2f) { moveTo(11.6f, 9.2f); lineTo(15.2f, 10.2f); moveTo(9.4f, 12.4f); lineTo(12.6f, 13.4f) }
        solid { ellipse(4.6f, 21.2f, 1.2f, 1.2f) }
    }

    /** Connected stars — a constellation. */
    val Constellation: ImageVector = icon("Constellation") {
        line(1.2f) { moveTo(4f, 17f); lineTo(9f, 11f); lineTo(14.5f, 13.5f); lineTo(20f, 5f) }
        solid { ellipse(4f, 17f, 1.9f, 1.9f) }
        solid { ellipse(9f, 11f, 1.5f, 1.5f) }
        solid { ellipse(14.5f, 13.5f, 1.7f, 1.7f) }
        solid { star4(20f, 5f, 3.2f) }
    }

    /** A rising aura — Flow practice. */
    val Aura: ImageVector = icon("Aura") {
        line(1.3f) { ellipse(12f, 12f, 3.2f, 3.2f) }
        line(1.2f) { moveTo(5.4f, 12f); curveTo(5.4f, 8.2f, 8.2f, 5.4f, 12f, 5.4f) }
        line(1.2f) { moveTo(18.6f, 12f); curveTo(18.6f, 15.8f, 15.8f, 18.6f, 12f, 18.6f) }
        line(1f) { moveTo(2.4f, 12f); curveTo(2.4f, 6.8f, 6.8f, 2.4f, 12f, 2.4f) }
        line(1f) { moveTo(21.6f, 12f); curveTo(21.6f, 17.2f, 17.2f, 21.6f, 12f, 21.6f) }
        solid { ellipse(12f, 12f, 1.3f, 1.3f) }
    }
    // ── Common actions ────────────────────────────────────────────────────────

    /** An astral gear — settings. */
    val Settings: ImageVector = icon("Settings") {
        line(1.5f) { ellipse(12f, 12f, 6.4f, 6.4f) }
        line(1.9f) {
            for (i in 0 until 8) {
                val a = i * (Math.PI / 4).toFloat()
                val c = kotlin.math.cos(a)
                val s = kotlin.math.sin(a)
                moveTo(12f + c * 7.6f, 12f + s * 7.6f); lineTo(12f + c * 10f, 12f + s * 10f)
            }
        }
        solid { star4(12f, 12f, 3.2f) }
    }

    /** A plus with a gem at its heart — add. */
    val Add: ImageVector = icon("Add") {
        line(1.8f) { moveTo(12f, 4.5f); lineTo(12f, 9.4f); moveTo(12f, 14.6f); lineTo(12f, 19.5f); moveTo(4.5f, 12f); lineTo(9.4f, 12f); moveTo(14.6f, 12f); lineTo(19.5f, 12f) }
        solid { diamond(12f, 12f, 2.6f) }
    }

    val Play: ImageVector = icon("Play") {
        line(1.7f) { moveTo(7.6f, 4.8f); lineTo(19.2f, 12f); lineTo(7.6f, 19.2f); close() }
        solid { diamond(11.2f, 12f, 2.2f) }
    }

    val Pause: ImageVector = icon("Pause") {
        line(2.6f) { moveTo(8.6f, 5.6f); lineTo(8.6f, 18.4f); moveTo(15.4f, 5.6f); lineTo(15.4f, 18.4f) }
    }

    val Stop: ImageVector = icon("Stop") {
        line(1.7f) { moveTo(7f, 6.2f); lineTo(17f, 6.2f); quadTo(17.8f, 6.2f, 17.8f, 7f); lineTo(17.8f, 17f); quadTo(17.8f, 17.8f, 17f, 17.8f); lineTo(7f, 17.8f); quadTo(6.2f, 17.8f, 6.2f, 17f); lineTo(6.2f, 7f); quadTo(6.2f, 6.2f, 7f, 6.2f); close() }
        solid { diamond(12f, 12f, 2.4f) }
    }

    /** Back, with a small gem at the tail (mirrored in RTL). */
    val Back: ImageVector = icon("Back", autoMirror = true) {
        line(1.8f) { moveTo(17.6f, 12f); lineTo(5.6f, 12f) }
        line(1.8f) { moveTo(11f, 6.4f); lineTo(5.2f, 12f); lineTo(11f, 17.6f) }
        solid { diamond(19.8f, 12f, 2f) }
    }

    val Close: ImageVector = icon("Close") {
        line(1.7f) { moveTo(6.4f, 6.4f); lineTo(10.2f, 10.2f); moveTo(13.8f, 13.8f); lineTo(17.6f, 17.6f); moveTo(17.6f, 6.4f); lineTo(13.8f, 10.2f); moveTo(10.2f, 13.8f); lineTo(6.4f, 17.6f) }
        solid { star4(12f, 12f, 2.6f) }
    }

    /** A lens with a star glint — search. */
    val Search: ImageVector = icon("Search") {
        line(1.6f) { ellipse(10.4f, 10.4f, 6.2f, 6.2f) }
        line(2.4f) { moveTo(15f, 15f); lineTo(20.2f, 20.2f) }
        solid { star4(8.6f, 8.4f, 2.3f) }
    }

    /** Three sliders with gem knobs — filter. */
    val Filter: ImageVector = icon("Filter") {
        line(1.4f) { moveTo(3.6f, 6.6f); lineTo(20.4f, 6.6f); moveTo(3.6f, 12f); lineTo(20.4f, 12f); moveTo(3.6f, 17.4f); lineTo(20.4f, 17.4f) }
        solid { diamond(15.4f, 6.6f, 2.6f) }
        solid { diamond(8.4f, 12f, 2.6f) }
        solid { diamond(13f, 17.4f, 2.6f) }
    }

    val Heart: ImageVector = icon("Heart") {
        line(1.6f) {
            moveTo(12f, 20f)
            curveTo(5.2f, 15.6f, 3f, 12.2f, 3f, 8.8f)
            curveTo(3f, 6.1f, 5f, 4.2f, 7.5f, 4.2f)
            curveTo(9.5f, 4.2f, 11f, 5.4f, 12f, 7.1f)
            curveTo(13f, 5.4f, 14.5f, 4.2f, 16.5f, 4.2f)
            curveTo(19f, 4.2f, 21f, 6.1f, 21f, 8.8f)
            curveTo(21f, 12.2f, 18.8f, 15.6f, 12f, 20f)
            close()
        }
        solid { star4(12f, 11.4f, 2.6f) }
    }

    /** A solid heart — the "liked" / favourite state of [Heart]. */
    val HeartFilled: ImageVector = icon("HeartFilled") {
        solid {
            moveTo(12f, 20.6f)
            curveTo(4.8f, 16f, 2.2f, 12.4f, 2.2f, 8.8f)
            curveTo(2.2f, 5.6f, 4.6f, 3.4f, 7.5f, 3.4f)
            curveTo(9.4f, 3.4f, 11f, 4.4f, 12f, 5.9f)
            curveTo(13f, 4.4f, 14.6f, 3.4f, 16.5f, 3.4f)
            curveTo(19.4f, 3.4f, 21.8f, 5.6f, 21.8f, 8.8f)
            curveTo(21.8f, 12.4f, 19.2f, 16f, 12f, 20.6f)
            close()
        }
    }

    /** "Not for me": a dimmed star crossed out. */
    val Dismiss: ImageVector = icon("Dismiss") {
        line(1.5f) { ellipse(12f, 12f, 8.4f, 8.4f) }
        line(1.6f) { moveTo(6.2f, 17.8f); lineTo(17.8f, 6.2f) }
        solid { star4(9f, 9f, 2.2f) }
    }

    /** Three connected stars — share. */
    val Share: ImageVector = icon("Share") {
        line(1.3f) { moveTo(6.4f, 12f); lineTo(17.4f, 5.6f); moveTo(6.4f, 12f); lineTo(17.4f, 18.4f) }
        solid { ellipse(6.4f, 12f, 2.4f, 2.4f) }
        solid { star4(17.4f, 5.6f, 3f) }
        solid { ellipse(17.4f, 18.4f, 2.1f, 2.1f) }
    }

    val Lock: ImageVector = icon("Lock") {
        line(1.6f) { moveTo(8f, 10.6f); lineTo(8f, 8f); curveTo(8f, 5.6f, 9.8f, 3.8f, 12f, 3.8f); curveTo(14.2f, 3.8f, 16f, 5.6f, 16f, 8f); lineTo(16f, 10.6f) }
        line(1.6f) { moveTo(6.6f, 10.6f); lineTo(17.4f, 10.6f); quadTo(18.6f, 10.6f, 18.6f, 11.8f); lineTo(18.6f, 19.2f); quadTo(18.6f, 20.4f, 17.4f, 20.4f); lineTo(6.6f, 20.4f); quadTo(5.4f, 20.4f, 5.4f, 19.2f); lineTo(5.4f, 11.8f); quadTo(5.4f, 10.6f, 6.6f, 10.6f); close() }
        solid { star4(12f, 15.5f, 2.6f) }
    }

    /** A wax seal with a star — sealed treasures. */
    val Seal: ImageVector = icon("Seal") {
        line(1.4f) {
            val n = 12
            for (i in 0..n) {
                val a = i * (2 * Math.PI / n).toFloat() - (Math.PI / 2).toFloat()
                val am = a - (Math.PI / n).toFloat()
                val x = 12f + kotlin.math.cos(a) * 8.6f
                val y = 12f + kotlin.math.sin(a) * 8.6f
                if (i == 0) moveTo(x, y) else quadTo(12f + kotlin.math.cos(am) * 7.2f, 12f + kotlin.math.sin(am) * 7.2f, x, y)
            }
            close()
        }
        solid { star4(12f, 12f, 4f) }
    }

    val Sparkle: ImageVector = icon("Sparkle") {
        solid { star4(9.6f, 13.4f, 6.2f) }
        solid { star4(18f, 5.6f, 2.8f) }
        solid { ellipse(18.6f, 17.2f, 1.1f, 1.1f) }
    }

    /** An open score with staves — sheet music. */
    val Score: ImageVector = icon("Score") {
        line(1.5f) {
            moveTo(12f, 6.4f); curveTo(9.6f, 4.9f, 6.2f, 4.5f, 2.8f, 5.1f); lineTo(2.8f, 18.6f); curveTo(6.2f, 18f, 9.6f, 18.4f, 12f, 19.8f)
            curveTo(14.4f, 18.4f, 17.8f, 18f, 21.2f, 18.6f); lineTo(21.2f, 5.1f); curveTo(17.8f, 4.5f, 14.4f, 4.9f, 12f, 6.4f); close()
        }
        line(1f) { moveTo(12f, 6.4f); lineTo(12f, 19.8f) }
        line(0.9f) { moveTo(4.6f, 9.4f); lineTo(10.2f, 9.9f); moveTo(4.6f, 12.2f); lineTo(10.2f, 12.7f); moveTo(13.8f, 9.9f); lineTo(19.4f, 9.4f); moveTo(13.8f, 12.7f); lineTo(19.4f, 12.2f) }
        solid { ellipse(16.4f, 14.6f, 1.3f, 1f) }
    }

    val Check: ImageVector = icon("Check") {
        line(2f) { moveTo(4.8f, 12.6f); lineTo(9.6f, 17.2f); lineTo(18.2f, 7.4f) }
        solid { diamond(19.6f, 5.8f, 2f) }
    }

    /** A five-pointed star with a gem. */
    val Star: ImageVector = icon("Star") {
        line(1.5f) {
            for (i in 0 until 10) {
                val a = (-Math.PI / 2 + i * Math.PI / 5).toFloat()
                val r = if (i % 2 == 0) 9f else 4f
                val x = 12f + kotlin.math.cos(a) * r
                val y = 12.6f + kotlin.math.sin(a) * r
                if (i == 0) moveTo(x, y) else lineTo(x, y)
            }
            close()
        }
        solid { diamond(12f, 12.6f, 2f) }
    }

    /** An hourglass — the running practice timer. */
    val Hourglass: ImageVector = icon("Hourglass") {
        line(1.6f) { moveTo(6f, 3.6f); lineTo(18f, 3.6f); moveTo(6f, 20.4f); lineTo(18f, 20.4f) }
        line(1.4f) {
            moveTo(7.4f, 3.6f); curveTo(7.4f, 8.4f, 11f, 9.6f, 11f, 12f); curveTo(11f, 14.4f, 7.4f, 15.6f, 7.4f, 20.4f)
            moveTo(16.6f, 3.6f); curveTo(16.6f, 8.4f, 13f, 9.6f, 13f, 12f); curveTo(13f, 14.4f, 16.6f, 15.6f, 16.6f, 20.4f)
        }
        solid { moveTo(9.2f, 18.6f); lineTo(14.8f, 18.6f); lineTo(12f, 15.4f); close() }
        solid { diamond(12f, 7.6f, 1.4f) }
    }

    /** Three gems — more options. */
    val More: ImageVector = icon("More") {
        solid { diamond(12f, 5.2f, 2.2f) }
        solid { diamond(12f, 12f, 2.2f) }
        solid { diamond(12f, 18.8f, 2.2f) }
    }

    /** A single cut gem — rarity, collectibles. */
    val Gem: ImageVector = icon("Gem") {
        line(1.4f) { moveTo(6.6f, 4.6f); lineTo(17.4f, 4.6f); lineTo(21f, 9.4f); lineTo(12f, 20.2f); lineTo(3f, 9.4f); close() }
        line(1f) { moveTo(3f, 9.4f); lineTo(21f, 9.4f); moveTo(9.4f, 4.6f); lineTo(8.2f, 9.4f); lineTo(12f, 20.2f); lineTo(15.8f, 9.4f); lineTo(14.6f, 4.6f) }
    }

    /** Three arcs with breaths between them — Rest-Pause practice: segments and micro-rests. */
    val RestPause: ImageVector = icon("RestPause") {
        line(1.9f) {
            moveTo(13.70f, 3.98f); arcTo(8.2f, 8.2f, 0f, false, true, 19.60f, 15.07f)
            moveTo(17.90f, 17.70f); arcTo(8.2f, 8.2f, 0f, false, true, 6.10f, 17.70f)
            moveTo(4.40f, 15.07f); arcTo(8.2f, 8.2f, 0f, false, true, 10.02f, 4.04f)
        }
        solid { diamond(12f, 12f, 2.4f) }
    }

    // Aliases with the names screens look for.
    val Journal: ImageVector get() = Quill
    val Flow: ImageVector get() = Aura
    val Discovery: ImageVector get() = Compass
}
