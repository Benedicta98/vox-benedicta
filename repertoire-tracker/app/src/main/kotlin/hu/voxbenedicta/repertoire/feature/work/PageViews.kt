package hu.voxbenedicta.repertoire.feature.work

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.util.LruCache
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.rememberTransformableState
import androidx.compose.foundation.gestures.transformable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.irz.score.Score
import hu.voxbenedicta.repertoire.ui.theme.Cinzel
import hu.voxbenedicta.repertoire.ui.theme.Rt
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import kotlin.math.roundToInt

/** Paper colours of the desk: the same warm day and quiet night for every kind of material. */
fun paperColor(dark: Boolean): Color = if (dark) Color(0xFF0B0F1A) else Color(0xFFFBF6EA)
fun inkColor(dark: Boolean): Color = if (dark) Color(0xFFECE5D3) else Color(0xFF1B1712)

/** White paper becomes night: inverted, then warmed so that notes are ivory instead of blue-white. */
private val nightInk = ColorFilter.colorMatrix(
    ColorMatrix(
        floatArrayOf(
            -0.88f, 0f, 0f, 0f, 236f,
            0f, -0.84f, 0f, 0f, 229f,
            0f, 0f, -0.73f, 0f, 211f,
            0f, 0f, 0f, 1f, 0f,
        ),
    ),
)

// ---- PDF --------------------------------------------------------------------------------

/** A PDF opened for reading. Pages are drawn one at a time off the main thread and kept while memory allows. */
class PdfDoc private constructor(private val fd: ParcelFileDescriptor, private val renderer: PdfRenderer, val sizes: List<IntSize>) {
    private val lock = Mutex()
    private var closed = false
    private val cache = object : LruCache<Long, Bitmap>((Runtime.getRuntime().maxMemory() / 6 / 1024).toInt().coerceAtMost(96 * 1024)) {
        override fun sizeOf(key: Long, value: Bitmap) = value.allocationByteCount / 1024
    }

    fun cached(page: Int, width: Int): Bitmap? = cache.get(page.toLong() shl 32 or width.toLong())

    suspend fun page(page: Int, width: Int): Bitmap? = cached(page, width) ?: withContext(Dispatchers.IO) {
        lock.withLock {
            if (closed) return@withLock null
            runCatching {
                val s = sizes[page]
                val h = (width.toLong() * s.height / s.width).toInt().coerceIn(1, 6000)
                val b = Bitmap.createBitmap(width, h, Bitmap.Config.ARGB_8888)
                b.eraseColor(android.graphics.Color.WHITE)
                renderer.openPage(page).use { it.render(b, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY) }
                b.also { cache.put(page.toLong() shl 32 or width.toLong(), it) }
            }.getOrNull()
        }
    }

    suspend fun close() = lock.withLock {
        closed = true
        runCatching { renderer.close() }
        runCatching { fd.close() }
        cache.evictAll()
    }

    companion object {
        suspend fun open(file: File): PdfDoc? = withContext(Dispatchers.IO) {
            runCatching {
                val fd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
                try {
                    val r = PdfRenderer(fd)
                    PdfDoc(fd, r, (0 until r.pageCount).map { i -> r.openPage(i).use { IntSize(it.width.coerceAtLeast(1), it.height.coerceAtLeast(1)) } })
                } catch (e: Exception) {
                    fd.close()
                    throw e
                }
            }.getOrNull()
        }
    }
}

@Composable
fun PdfView(file: File, page: Int, zoom: Float, dark: Boolean, onZoom: (Float) -> Unit, onVisible: (Int) -> Unit, onError: () -> Unit, modifier: Modifier = Modifier) {
    val fail by rememberUpdatedState(onError)
    val see by rememberUpdatedState(onVisible)
    val here by rememberUpdatedState(page)
    val state = produceState<PdfDoc?>(null, file) {
        val d = PdfDoc.open(file)
        if (d == null || d.sizes.isEmpty()) fail()
        value = d
    }
    val doc = state.value ?: return Box(modifier.background(paperColor(dark)))
    val scope = LocalAppContainer.current.appScope
    DisposableEffect(doc) { onDispose { scope.launch { doc.close() } } }
    val list = rememberLazyListState(page.coerceIn(0, doc.sizes.lastIndex.coerceAtLeast(0)))
    LaunchedEffect(doc, page) {
        val shown = list.layoutInfo.visibleItemsInfo.map { it.index }
        if (page in doc.sizes.indices && page !in shown) list.animateScrollToItem(page)
    }
    LaunchedEffect(doc) { snapshotFlow { list.firstVisibleItemIndex }.distinctUntilChanged().drop(1).collect { first ->
        // Scrolling moves the musical place only once that place has left the screen.
        if (list.layoutInfo.visibleItemsInfo.none { it.index == here }) see(first)
    } }
    val pinch = rememberTransformableState { z, _, _ -> onZoom(z) }
    BoxWithConstraints(modifier.background(paperColor(dark)).transformable(pinch, canPan = { false })) {
        val base = maxWidth
        val density = LocalDensity.current
        val shownWidth = base * zoom.coerceIn(1f, 4f)
        // Drawn at the size it is seen, within reason: crisp notes without huge bitmaps.
        val px = with(density) { shownWidth.toPx() }.roundToInt().coerceIn(320, 2600)
        Box(Modifier.fillMaxSize().horizontalScroll(rememberScrollState(), enabled = zoom > 1f)) {
            LazyColumn(Modifier.width(shownWidth).fillMaxHeight(), state = list, contentPadding = PaddingValues(bottom = 160.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                itemsIndexed(doc.sizes) { i, s ->
                    val bitmap by produceState(doc.cached(i, px), i, px, doc) { value = doc.page(i, px) ?: value }
                    Box(Modifier.fillMaxWidth().aspectRatio(s.width.toFloat() / s.height).background(paperColor(dark))) {
                        bitmap?.let { Image(it.asImageBitmap(), androidx.compose.ui.res.stringResource(R.string.desk_page, i + 1), Modifier.fillMaxSize(), contentScale = ContentScale.FillBounds, colorFilter = if (dark) nightInk else null) }
                    }
                }
            }
        }
    }
}

// ---- pictures ---------------------------------------------------------------------------

@Composable
fun PictureView(file: File, zoom: Float, dark: Boolean, onZoom: (Float) -> Unit, onError: () -> Unit, modifier: Modifier = Modifier) {
    val fail by rememberUpdatedState(onError)
    val bitmap by produceState<Bitmap?>(null, file) {
        value = withContext(Dispatchers.IO) {
            runCatching {
                val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                BitmapFactory.decodeFile(file.path, o)
                var sample = 1
                while (maxOf(o.outWidth, o.outHeight) / sample > 3200) sample *= 2
                BitmapFactory.decodeFile(file.path, BitmapFactory.Options().apply { inSampleSize = sample })
            }.getOrNull()
        }
        if (value == null) fail()
    }
    val pinch = rememberTransformableState { z, _, _ -> onZoom(z) }
    BoxWithConstraints(modifier.background(paperColor(dark)).transformable(pinch, canPan = { false })) {
        val b = bitmap ?: return@BoxWithConstraints
        val shown = maxWidth * zoom.coerceIn(1f, 4f)
        Box(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).horizontalScroll(rememberScrollState())) {
            Image(
                b.asImageBitmap(), null, Modifier.width(shown).aspectRatio(b.width.toFloat() / b.height),
                contentScale = ContentScale.FillBounds, colorFilter = if (dark) nightInk else null,
            )
        }
    }
}

// ---- notes without notation -------------------------------------------------------------

/** MIDI files (and scores that cannot be engraved) as a calm piano roll, bar by bar. */
@Composable
fun PianoRollView(score: Score, measure: Int, range: IntRange?, dark: Boolean, onTap: (Int) -> Unit, onVisible: (Int) -> Unit, modifier: Modifier = Modifier) {
    val see by rememberUpdatedState(onVisible)
    val tap by rememberUpdatedState(onTap)
    val here by rememberUpdatedState(measure)
    val c = Rt.colors
    val parts = remember(c) { listOf(c.gold, c.teal, c.violet, c.stateLearning, c.stateStable, c.statePerformance) }
    val low = remember(score) { (score.notes.minOfOrNull { it.midi } ?: 48) - 2 }
    val high = remember(score) { (score.notes.maxOfOrNull { it.midi } ?: 72) + 2 }
    BoxWithConstraints(modifier.background(paperColor(dark))) {
        val per = if (maxWidth < 520.dp) 2 else 4
        val rows = (score.size + per - 1) / per
        val list = rememberLazyListState((measure / per).coerceIn(0, (rows - 1).coerceAtLeast(0)))
        LaunchedEffect(measure, per) {
            val row = measure / per
            val shown = list.layoutInfo.visibleItemsInfo
            if (row < rows && (shown.isEmpty() || row <= shown.first().index - 1 || row >= shown.last().index)) list.animateScrollToItem(row)
        }
        LaunchedEffect(per) { snapshotFlow { list.firstVisibleItemIndex }.distinctUntilChanged().drop(1).collect { first -> if (list.layoutInfo.visibleItemsInfo.none { it.index == here / per }) see(first * per) } }
        LazyColumn(Modifier.fillMaxSize(), state = list, contentPadding = PaddingValues(start = 10.dp, end = 10.dp, top = 8.dp, bottom = 160.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items(rows) { row ->
                val first = row * per
                val last = minOf(first + per, score.size) - 1
                Box(Modifier.fillMaxWidth().height(132.dp)) {
                    Canvas(
                        Modifier.fillMaxSize()
                            .semantics { contentDescription = "${first + 1}–${last + 1}" }
                            .pointerInput(score, first) { detectTapGestures { p -> tap((first + (p.x / size.width * per).toInt()).coerceIn(first, last)) } },
                    ) {
                        val w = size.width / per
                        val lane = size.height / (high - low + 1)
                        val ink = inkColor(dark)
                        for (i in first..last) {
                            val x = (i - first) * w
                            val m = score.measures[i]
                            if (range != null && i in range) drawRect(c.gold.copy(alpha = 0.10f), Offset(x, 0f), Size(w, size.height))
                            if (i == measure) drawRect(c.teal.copy(alpha = 0.18f), Offset(x, 0f), Size(w, size.height))
                            for (b in 0..m.beats) {
                                val bx = x + w * b / m.beats.coerceAtLeast(1)
                                drawLine(ink.copy(alpha = if (b == 0 || b == m.beats) 0.35f else 0.10f), Offset(bx, 0f), Offset(bx, size.height), 1.dp.toPx())
                            }
                            for (n in score.notesIn(i)) {
                                val nx = x + w * n.onset / m.ticks.coerceAtLeast(1)
                                val nw = (w * n.duration / m.ticks.coerceAtLeast(1) - 1.dp.toPx()).coerceAtLeast(3.dp.toPx())
                                val y = (high - n.midi) * lane
                                drawRoundRect(parts[n.part % parts.size].copy(alpha = 0.9f), Offset(nx + 1.dp.toPx(), y), Size(nw, lane.coerceIn(3f, 14.dp.toPx())), CornerRadius(3.dp.toPx()))
                            }
                        }
                    }
                    Text("${first + 1}", style = MaterialTheme.typography.labelSmall, color = inkColor(dark).copy(alpha = 0.55f))
                }
            }
        }
    }
}

// ---- texts ------------------------------------------------------------------------------

/** One paragraph of a text material. */
internal sealed interface TextBlock {
    data class Heading(val level: Int, val text: String) : TextBlock
    data class Body(val text: String) : TextBlock
    data class Bullet(val text: String, val depth: Int, val mark: String) : TextBlock
    data class Fixed(val text: String) : TextBlock
}

/** Reads the everyday part of Markdown; anything else simply stays text. */
internal fun textBlocks(source: String): List<TextBlock> {
    val out = ArrayList<TextBlock>()
    val para = StringBuilder()
    fun flush() { if (para.isNotBlank()) out += TextBlock.Body(para.toString().trim()); para.clear() }
    val lines = source.replace("\r\n", "\n").split('\n')
    var i = 0
    while (i < lines.size) {
        val line = lines[i]
        val t = line.trim()
        when {
            t.startsWith("```") -> {
                flush()
                val code = ArrayList<String>()
                i++
                while (i < lines.size && !lines[i].trim().startsWith("```")) code += lines[i++]
                out += TextBlock.Fixed(code.joinToString("\n"))
            }
            t.startsWith("|") -> {
                flush()
                val table = ArrayList<List<String>>()
                while (i < lines.size && lines[i].trim().startsWith("|")) {
                    val cells = lines[i].trim().trim('|').split('|').map { it.trim() }
                    if (!cells.all { it.isEmpty() || it.all { ch -> ch in "-: " } }) table += cells
                    i++
                }
                i--
                val cols = table.maxOf { it.size }
                val widths = (0 until cols).map { c -> table.maxOf { it.getOrElse(c) { "" }.length } }
                out += TextBlock.Fixed(table.joinToString("\n") { r -> r.mapIndexed { c, s -> s.padEnd(widths[c]) }.joinToString("  ").trimEnd() })
            }
            t.isEmpty() -> flush()
            t.matches(Regex("#{1,6}\\s+.*")) -> { flush(); out += TextBlock.Heading(t.takeWhile { it == '#' }.length, t.trimStart('#').trim()) }
            t.matches(Regex("([-*_]\\s*){3,}")) -> flush()
            t.matches(Regex("([-*•]|\\d+[.)])\\s+.*")) -> {
                flush()
                val mark = t.substringBefore(' ')
                out += TextBlock.Bullet(t.substringAfter(' ').trim(), (line.length - line.trimStart().length) / 2, if (mark.first().isDigit()) mark else "•")
            }
            else -> { if (para.isNotEmpty()) para.append(if (lines[i - 1].endsWith("  ")) "\n" else " "); para.append(t) }
        }
        i++
    }
    flush()
    return out
}

private val BAR_REF = Regex("(\\d{1,4})(?:\\s*[–—-]\\s*(\\d{1,4}))?\\.?\\s*(?:ütem|taktus)|(?:bars?|measures?|mm?\\.|Takte?)\\s*(\\d{1,4})(?:\\s*[–—-]\\s*(\\d{1,4}))?", RegexOption.IGNORE_CASE)

/** 0-based bars a text speaks about: "45–48. ütem", "bars 45-48". */
internal fun barRefs(text: String): List<Pair<IntRange, IntRange>> = BAR_REF.findAll(text).mapNotNull { m ->
    val a = (m.groupValues[1].ifEmpty { m.groupValues[3] }).toIntOrNull() ?: return@mapNotNull null
    val b = (m.groupValues[2].ifEmpty { m.groupValues[4] }).toIntOrNull() ?: a
    if (a < 1 || b < a) null else m.range to (a - 1..b - 1)
}.toList()

/** Inline **bold**, *italic*, `code`, and bar numbers that lead to the place they speak about. */
internal fun inline(text: String, link: Color, onBars: ((IntRange) -> Unit)?): AnnotatedString = buildAnnotatedString {
    fun refs(s: String) {
        if (onBars == null) { append(s); return }
        var at = 0
        for ((range, bars) in barRefs(s)) {
            append(s.substring(at, range.first))
            withLink(LinkAnnotation.Clickable("bars", TextLinkStyles(SpanStyle(color = link, fontWeight = FontWeight.Bold))) { onBars(bars) }) { append(s.substring(range)) }
            at = range.last + 1
        }
        append(s.substring(at))
    }
    val token = Regex("\\*\\*(.+?)\\*\\*|__(.+?)__|(?<![\\w*])\\*([^*\\s][^*]*?)\\*|`([^`]+)`|\\[([^]]+)]\\((https?://[^)\\s]+)\\)")
    var at = 0
    for (m in token.findAll(text)) {
        refs(text.substring(at, m.range.first))
        val g = m.groupValues
        when {
            g[1].isNotEmpty() || g[2].isNotEmpty() -> withStyle(SpanStyle(fontWeight = FontWeight.ExtraBold)) { refs(g[1] + g[2]) }
            g[3].isNotEmpty() -> withStyle(SpanStyle(fontStyle = FontStyle.Italic)) { refs(g[3]) }
            g[4].isNotEmpty() -> withStyle(SpanStyle(fontFamily = FontFamily.Monospace)) { append(g[4]) }
            else -> withLink(LinkAnnotation.Url(g[6], TextLinkStyles(SpanStyle(color = link, fontWeight = FontWeight.Bold)))) { append(g[5]) }
        }
        at = m.range.last + 1
    }
    refs(text.substring(at))
}

/** HTML from other tools: only its text and simple structure is kept; nothing in it can run. */
internal fun plainFromHtml(html: String): String {
    val clean = html.replace(Regex("(?is)<(script|style|head)[^>]*>.*?</\\1>"), "")
        .replace(Regex("(?i)<h([1-6])[^>]*>")) { "\n\n" + "#".repeat(it.groupValues[1].toInt()) + " " }
        .replace(Regex("(?i)<li[^>]*>"), "\n- ").replace(Regex("(?i)</?(b|strong)>"), "**")
        .replace(Regex("(?i)<br\\s*/?>|</(p|div|h[1-6]|li|tr|table|ul|ol)>"), "\n\n").replace(Regex("<[^>]+>"), "")
    return androidx.core.text.HtmlCompat.fromHtml(clean.replace("\n", "&#10;"), androidx.core.text.HtmlCompat.FROM_HTML_MODE_LEGACY).toString()
}

@Composable
fun TextView(source: String, dark: Boolean, onBars: ((IntRange) -> Unit)?, modifier: Modifier = Modifier) {
    val blocks = remember(source) { textBlocks(source) }
    val ink = inkColor(dark)
    val link = if (dark) Color(0xFFF2C14E) else Color(0xFF8A5A12)
    val go by rememberUpdatedState(onBars)
    LazyColumn(modifier.background(paperColor(dark)), contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 160.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        items(blocks) { b ->
            val open: ((IntRange) -> Unit)? = if (onBars == null) null else { r -> go?.invoke(r) }
            when (b) {
                is TextBlock.Heading -> Text(
                    inline(b.text, link, open), color = ink, modifier = Modifier.padding(top = 6.dp),
                    style = (if (b.level <= 1) MaterialTheme.typography.headlineSmall else MaterialTheme.typography.titleMedium).copy(fontFamily = Cinzel),
                )
                is TextBlock.Body -> Text(inline(b.text, link, open), style = MaterialTheme.typography.bodyLarge, color = ink)
                is TextBlock.Bullet -> androidx.compose.foundation.layout.Row(Modifier.padding(start = (b.depth * 14).dp)) {
                    Text("${b.mark}  ", style = MaterialTheme.typography.bodyLarge, color = link)
                    Text(inline(b.text, link, open), style = MaterialTheme.typography.bodyLarge, color = ink)
                }
                is TextBlock.Fixed -> Text(
                    b.text, style = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace), color = ink,
                    modifier = Modifier.fillMaxWidth().background(ink.copy(alpha = 0.06f), androidx.compose.foundation.shape.RoundedCornerShape(8.dp)).horizontalScroll(rememberScrollState()).padding(12.dp),
                    softWrap = false,
                )
            }
        }
    }
}
