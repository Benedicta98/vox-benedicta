package hu.voxbenedicta.lifequest.ui.charts

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.lerp
import hu.voxbenedicta.lifequest.ui.cosmos.WorldStyle
import hu.voxbenedicta.lifequest.ui.theme.RtColors

/** The metal tone used for hairlines and rims (readable on both surfaces). */
fun metalTone(world: WorldStyle, c: RtColors): Color = if (c.isDark) world.metal[1] else world.metalLight[1]

/** A four-pointed star with a soft halo, as drawn on the observatory charts and ceremonies. */
fun DrawScope.starPoint(center: Offset, r: Float, color: Color, halo: Float = 0.5f, spikes: Boolean = true) {
    if (halo > 0f) drawCircle(Brush.radialGradient(listOf(color.copy(alpha = halo), Color.Transparent), center, r * 3.2f), r * 3.2f, center)
    if (spikes) {
        val p = Path().apply {
            moveTo(center.x, center.y - r * 1.6f)
            quadraticTo(center.x, center.y, center.x + r * 1.6f, center.y)
            quadraticTo(center.x, center.y, center.x, center.y + r * 1.6f)
            quadraticTo(center.x, center.y, center.x - r * 1.6f, center.y)
            quadraticTo(center.x, center.y, center.x, center.y - r * 1.6f)
            close()
        }
        drawPath(p, color)
    }
    drawCircle(lerp(color, Color.White, 0.55f), r * 0.55f, center)
}
