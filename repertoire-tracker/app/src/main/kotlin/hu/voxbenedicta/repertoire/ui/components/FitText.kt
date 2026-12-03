package hu.voxbenedicta.repertoire.ui.components

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.FirstBaseline
import androidx.compose.ui.layout.IntrinsicMeasurable
import androidx.compose.ui.layout.IntrinsicMeasureScope
import androidx.compose.ui.layout.LastBaseline
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.Measurable
import androidx.compose.ui.layout.MeasurePolicy
import androidx.compose.ui.layout.MeasureResult
import androidx.compose.ui.layout.MeasureScope
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.isSpecified
import kotlin.math.ceil
import kotlin.math.roundToInt

/**
 * Text that never breaks a word in the middle and never gets cut off when there is a
 * way to avoid it: if the text needs more than [maxLines] lines, or a single word is
 * wider than the available space (typical with long Hungarian words and large font
 * settings), the font is reduced step by step down to [minScale]. Only if even that is
 * not enough does it fall back to an ellipsis.
 *
 * Implemented as a plain layout (no subcomposition), so it also works inside
 * intrinsic-size measurements.
 */
@Composable
fun FitText(
    text: String,
    style: TextStyle,
    color: Color,
    modifier: Modifier = Modifier,
    maxLines: Int = 2,
    minScale: Float = 0.7f,
    textAlign: TextAlign = TextAlign.Start,
    /** Optional gradient fill (e.g. the world's metal); [color] stays the fallback. */
    brush: androidx.compose.ui.graphics.Brush? = null,
) {
    val measurer = rememberTextMeasurer(cacheSize = 16)
    val resolved = remember(style, color, textAlign) { style.merge(TextStyle(color = color, textAlign = textAlign)) }
    val holder = remember { Holder() }
    val policy = remember(text, resolved, maxLines, minScale) { FitPolicy(text, resolved, maxLines, minScale, measurer, holder) }
    Layout(
        content = {},
        modifier = modifier
            .semantics { this.text = AnnotatedString(text) }
            .drawBehind {
                holder.result?.let {
                    // A single line narrower than its slot still honours the alignment.
                    translate(left = holder.dx) { if (brush != null) drawText(it, brush = brush) else drawText(it) }
                }
            },
        measurePolicy = policy,
    )
}

private class Holder {
    var result: TextLayoutResult? = null
    var dx: Float = 0f
}

/** Absolute floor of the scale, used only so that a single word never breaks in the middle. */
private const val WORD_FLOOR = 0.55f

private fun TextUnit.scaledBy(f: Float): TextUnit = if (isSpecified) this * f else this

private fun TextStyle.scaled(f: Float): TextStyle =
    if (f == 1f) this else copy(fontSize = fontSize.scaledBy(f), lineHeight = lineHeight.scaledBy(f), letterSpacing = letterSpacing.scaledBy(f))

private class FitPolicy(
    private val text: String,
    private val style: TextStyle,
    private val maxLines: Int,
    private val minScale: Float,
    private val measurer: TextMeasurer,
    private val holder: Holder,
) : MeasurePolicy {
    private val words = text.split(' ', '\n', ' ').filter { it.isNotEmpty() }

    private fun Density.layoutAt(scale: Float, maxWidth: Int, lines: Int): TextLayoutResult = measurer.measure(
        text, style.scaled(scale), overflow = TextOverflow.Ellipsis, softWrap = true, maxLines = lines,
        constraints = Constraints(maxWidth = maxWidth), density = this,
    )

    private fun Density.wordWidth(word: String, scale: Float): Int = measurer.measure(
        word, style.scaled(scale), softWrap = false, maxLines = 1, density = this,
    ).size.width

    private fun Density.singleLineWidth(scale: Float): Int = measurer.measure(
        text, style.scaled(scale), softWrap = false, maxLines = 1, density = this,
    ).size.width

    /** Largest scale at which every word fits on a line and the text fits in [maxLines]. */
    private fun Density.fit(maxWidth: Int): TextLayoutResult {
        if (maxWidth == Constraints.Infinity) return layoutAt(1f, maxWidth, maxLines)
        var scale = 1f
        while (true) {
            val wordsFit = words.all { wordWidth(it, scale) <= maxWidth }
            val full = layoutAt(scale, maxWidth, Int.MAX_VALUE)
            if (wordsFit && full.lineCount <= maxLines) return full
            if (scale <= minScale + 0.001f) {
                // Below minScale only to keep a single long word whole (never "CARTOGRAPH / ER").
                if (!wordsFit && scale > WORD_FLOOR + 0.001f) {
                    scale = (scale - 0.05f).coerceAtLeast(WORD_FLOOR)
                    continue
                }
                return if (full.lineCount <= maxLines) full else layoutAt(scale, maxWidth, maxLines)
            }
            scale = (scale - 0.05f).coerceAtLeast(minScale)
        }
    }

    override fun MeasureScope.measure(measurables: List<Measurable>, constraints: Constraints): MeasureResult {
        val r = fit(constraints.maxWidth)
        holder.result = r
        val w = r.size.width.coerceIn(constraints.minWidth, constraints.maxWidth)
        val spare = (w - r.size.width).coerceAtLeast(0).toFloat()
        holder.dx = when (style.textAlign) {
            TextAlign.Center -> spare / 2
            TextAlign.End, TextAlign.Right -> if (layoutDirection == LayoutDirection.Rtl && style.textAlign == TextAlign.End) 0f else spare
            TextAlign.Start -> if (layoutDirection == LayoutDirection.Rtl) spare else 0f
            else -> 0f
        }
        val h = r.size.height.coerceIn(constraints.minHeight, constraints.maxHeight)
        return layout(w, h, mapOf(FirstBaseline to r.firstBaseline.roundToInt(), LastBaseline to r.lastBaseline.roundToInt())) {}
    }

    override fun IntrinsicMeasureScope.maxIntrinsicWidth(measurables: List<IntrinsicMeasurable>, height: Int): Int = singleLineWidth(1f)

    override fun IntrinsicMeasureScope.minIntrinsicWidth(measurables: List<IntrinsicMeasurable>, height: Int): Int =
        words.maxOfOrNull { wordWidth(it, minScale) } ?: 0

    override fun IntrinsicMeasureScope.minIntrinsicHeight(measurables: List<IntrinsicMeasurable>, width: Int): Int =
        ceil(fit(width).size.height.toFloat()).toInt()

    override fun IntrinsicMeasureScope.maxIntrinsicHeight(measurables: List<IntrinsicMeasurable>, width: Int): Int =
        ceil(fit(width).size.height.toFloat()).toInt()
}

/**
 * Lays its children side by side with equal widths and heights when every child fits its
 * share; otherwise falls back to two per row, then to one per row. With [fitByWords] a
 * child "fits" when its longest word does (labels may wrap between words); without it,
 * its whole single-line content must fit. Keeps long Hungarian labels with large text
 * whole instead of truncated or broken inside a word.
 */
@Composable
fun AdaptiveRow(
    modifier: Modifier = Modifier,
    spacing: androidx.compose.ui.unit.Dp = 10.dp,
    fitByWords: Boolean = false,
    content: @Composable () -> Unit,
) {
    Layout(content, modifier) { measurables, constraints ->
        val gap = spacing.roundToPx()
        val n = measurables.size
        if (n == 0) return@Layout layout(0, 0) {}
        val maxW = constraints.maxWidth
        if (maxW == Constraints.Infinity) {
            val ps = measurables.map { it.measure(Constraints()) }
            val h = ps.maxOf { it.height }
            return@Layout layout(ps.sumOf { it.width } + gap * (n - 1), h) {
                var x = 0
                ps.forEach { it.place(x, (h - it.height) / 2); x += it.width + gap }
            }
        }
        val needs = measurables.map {
            if (fitByWords) it.minIntrinsicWidth(Constraints.Infinity) else it.maxIntrinsicWidth(Constraints.Infinity)
        }
        fun share(cols: Int) = (maxW - gap * (cols - 1)) / cols
        val cols = listOf(n, (n + 1) / 2, 1).distinct().firstOrNull { c -> needs.all { it <= share(c) } } ?: 1
        val each = share(cols)
        val rows = measurables.chunked(cols).map { row ->
            val h = row.maxOf { it.maxIntrinsicHeight(each) }
            row.map { it.measure(Constraints.fixed(each, h)) }
        }
        val totalH = rows.sumOf { r -> r.maxOf { it.height } } + gap * (rows.size - 1)
        layout(maxW, totalH) {
            var y = 0
            rows.forEach { r ->
                var x = 0
                r.forEach { it.place(x, y); x += each + gap }
                y += r.maxOf { it.height } + gap
            }
        }
    }
}
