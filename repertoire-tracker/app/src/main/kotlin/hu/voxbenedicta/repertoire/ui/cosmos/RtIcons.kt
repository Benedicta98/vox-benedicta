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

    private fun icon(name: String, block: ImageVector.Builder.() -> Unit): ImageVector =
        ImageVector.Builder(name, 24.dp, 24.dp, 24f, 24f).apply(block).build()

    private fun ImageVector.Builder.line(width: Float = 1.6f, block: PathBuilder.() -> Unit) =
        path(fill = null, stroke = ink, strokeLineWidth = width, strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round, pathBuilder = block)

    private fun ImageVector.Builder.solid(block: PathBuilder.() -> Unit) = path(fill = ink, pathBuilder = block)

    private fun PathBuilder.ellipse(cx: Float, cy: Float, rx: Float, ry: Float) {
        moveTo(cx - rx, cy)
        arcTo(rx, ry, 0f, false, true, cx + rx, cy)
        arcTo(rx, ry, 0f, false, true, cx - rx, cy)
        close()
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
}
