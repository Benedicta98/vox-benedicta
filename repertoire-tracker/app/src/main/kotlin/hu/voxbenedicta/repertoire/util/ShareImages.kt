package hu.voxbenedicta.repertoire.util

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BlurMaskFilter
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.core.content.FileProvider
import androidx.core.content.res.ResourcesCompat
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.insight.PeriodKind
import hu.voxbenedicta.repertoire.domain.insight.PeriodSummary
import hu.voxbenedicta.repertoire.domain.insight.PersonalRecord
import hu.voxbenedicta.repertoire.domain.insight.RecordKind
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.ui.cosmos.Nebula
import hu.voxbenedicta.repertoire.ui.cosmos.WorldStyle
import hu.voxbenedicta.repertoire.ui.theme.stateColor
import hu.voxbenedicta.repertoire.ui.universe.UPiece
import hu.voxbenedicta.repertoire.ui.universe.UniverseLayoutEngine
import java.io.File
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.time.format.TextStyle
import java.util.Locale
import kotlin.math.min
import kotlin.random.Random

/** Social formats: 1:1 feed, 4:5 portrait feed, 9:16 story. */
enum class ShareFormat(val width: Int, val height: Int) { SQUARE(1080, 1080), PORTRAIT(1080, 1350), STORY(1080, 1920) }

/**
 * Premium share images drawn natively (no screenshot of the UI): the world's sky and nebula,
 * a gilded frame, monumental numerals and the musician's real constellations.
 */
object ShareImages {
    private class Fonts(val serif: Typeface, val sans: Typeface)

    private fun fonts(ctx: Context) = Fonts(
        runCatching { ResourcesCompat.getFont(ctx, R.font.cinzel) }.getOrNull() ?: Typeface.SERIF,
        runCatching { ResourcesCompat.getFont(ctx, R.font.manrope) }.getOrNull() ?: Typeface.SANS_SERIF,
    )

    private fun Color.argb(alpha: Float = this.alpha): Int = copy(alpha = alpha).toArgb()

    /** Sky, nebula, stars, vignette and the gilded double frame. */
    private fun canvas(world: WorldStyle, f: ShareFormat): Pair<Bitmap, Canvas> {
        val w = f.width
        val h = f.height
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val cv = Canvas(bmp)
        val sky = world.sky.ifEmpty { listOf(world.dark.backgroundDeep, world.dark.background) }
        cv.drawRect(0f, 0f, w.toFloat(), h.toFloat(), Paint().apply {
            shader = LinearGradient(0f, 0f, 0f, h.toFloat(), sky.map { it.argb(1f) }.toIntArray(), null, Shader.TileMode.CLAMP)
        })
        val neb = Nebula.paint(w / 4, h / 4, world.nebula, world.seed, 0.9f)
        cv.drawBitmap(neb, null, Rect(0, 0, w, h), Paint(Paint.FILTER_BITMAP_FLAG).apply { alpha = 230 })
        val rnd = Random(world.seed + 7)
        val star = Paint(Paint.ANTI_ALIAS_FLAG)
        repeat(if (f == ShareFormat.STORY) 420 else 300) {
            val r = 0.8f + rnd.nextFloat() * rnd.nextFloat() * 3f
            star.color = Color.White.argb(0.25f + rnd.nextFloat() * 0.6f)
            cv.drawCircle(rnd.nextFloat() * w, rnd.nextFloat() * h, r, star)
        }
        cv.drawRect(0f, 0f, w.toFloat(), h.toFloat(), Paint().apply {
            shader = RadialGradient(w / 2f, h / 2f, maxOf(w, h) * 0.75f, intArrayOf(0x00000000, 0x99000000.toInt()), floatArrayOf(0.55f, 1f), Shader.TileMode.CLAMP)
        })
        val metal = world.metal.map { it.argb(1f) }.toIntArray()
        val frame = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            shader = LinearGradient(0f, 0f, w.toFloat(), h.toFloat(), metal, null, Shader.TileMode.MIRROR)
        }
        frame.strokeWidth = 4f
        cv.drawRoundRect(RectF(36f, 36f, w - 36f, h - 36f), 26f, 26f, frame)
        frame.strokeWidth = 1.5f
        cv.drawRoundRect(RectF(50f, 50f, w - 50f, h - 50f), 20f, 20f, frame)
        val gem = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = world.dark.gold.argb(1f) }
        for ((x, y) in listOf(36f to 36f, w - 36f to 36f, 36f to h - 36f, w - 36f to h - 36f)) {
            cv.save(); cv.rotate(45f, x, y); cv.drawRect(x - 9f, y - 9f, x + 9f, y + 9f, gem); cv.restore()
        }
        return bmp to cv
    }

    private fun text(cv: Canvas, s: String, x: Float, y: Float, paint: TextPaint, maxWidth: Float, maxLines: Int = 2): Float {
        val layout = StaticLayout.Builder.obtain(s, 0, s.length, paint, maxWidth.toInt())
            .setAlignment(if (paint.textAlign == Paint.Align.CENTER) Layout.Alignment.ALIGN_NORMAL else Layout.Alignment.ALIGN_NORMAL)
            .setMaxLines(maxLines).setEllipsize(TextUtils.TruncateAt.END).setIncludePad(false).build()
        cv.save()
        val dx = if (paint.textAlign == Paint.Align.CENTER) x else x
        cv.translate(dx, y)
        layout.draw(cv)
        cv.restore()
        return layout.height.toFloat()
    }

    private fun header(ctx: Context, cv: Canvas, ft: Fonts, world: WorldStyle, w: Int, top: Float, title: String, subtitle: String): Float {
        val gold = world.dark.gold.argb(1f)
        val eyebrow = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = ft.sans; textSize = 28f; color = gold; letterSpacing = 0.3f; isFakeBoldText = true; textAlign = Paint.Align.CENTER }
        cv.drawText(ctx.getString(R.string.share_card_brand).uppercase(), w / 2f, top, eyebrow)
        val t = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            typeface = ft.serif; textSize = 82f; textAlign = Paint.Align.CENTER; isFakeBoldText = true
            shader = LinearGradient(0f, top + 20f, 0f, top + 130f, world.metal.map { it.argb(1f) }.toIntArray(), null, Shader.TileMode.CLAMP)
        }
        fitSize(t, title, w - 200f)
        cv.drawText(title, w / 2f, top + 110f, t)
        val sub = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = ft.sans; textSize = 36f; color = world.dark.textSecondary.argb(1f); textAlign = Paint.Align.CENTER }
        cv.drawText(subtitle, w / 2f, top + 170f, sub)
        return top + 210f
    }

    private fun fitSize(p: Paint, s: String, maxW: Float) {
        while (p.measureText(s) > maxW && p.textSize > 30f) p.textSize -= 2f
    }

    /** A big numeral with its label. */
    private fun stat(cv: Canvas, ft: Fonts, world: WorldStyle, cx: Float, y: Float, value: String, label: String, accent: Int) {
        val num = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = ft.serif; textSize = 92f; color = accent; textAlign = Paint.Align.CENTER; isFakeBoldText = true }
        fitSize(num, value, 420f)
        cv.drawText(value, cx, y, num)
        val l = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = ft.sans; textSize = 30f; color = world.dark.textSecondary.argb(1f); textAlign = Paint.Align.CENTER; letterSpacing = 0.08f }
        cv.drawText(label.uppercase(), cx, y + 48f, l)
    }

    /** The piece's real constellation (same layout as in the universe), fitted into [box]. */
    private fun constellation(cv: Canvas, world: WorldStyle, piece: Piece, box: RectF, bridging: Boolean) {
        val layout = UniverseLayoutEngine.build(listOf(UPiece.of(piece.copy(archived = false), Long.MAX_VALUE, false, bridging)), 0)
        val c = layout.constellations.firstOrNull() ?: return
        val stars = layout.stars.filter { it.constellation == 0 }
        if (stars.isEmpty()) return
        val minX = stars.minOf { it.x }; val maxX = stars.maxOf { it.x }
        val minY = stars.minOf { it.y }; val maxY = stars.maxOf { it.y }
        val s = min(box.width() / (maxX - minX + 1f), box.height() / (maxY - minY + 1f)) * 0.86f
        fun px(x: Float) = box.centerX() + (x - (minX + maxX) / 2) * s
        fun py(y: Float) = box.centerY() + (y - (minY + maxY) / 2) * s
        val glow = Paint(Paint.ANTI_ALIAS_FLAG).apply { maskFilter = BlurMaskFilter(18f, BlurMaskFilter.Blur.NORMAL) }
        glow.color = world.dark.gold.argb(0.18f * c.aura.coerceAtLeast(0.4f))
        cv.drawCircle(box.centerX(), box.centerY(), min(box.width(), box.height()) * 0.42f, glow)
        val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { strokeCap = Paint.Cap.ROUND }
        for (b in layout.bridges.filter { it.constellation == 0 }) {
            val a = layout.stars[b.from]; val z = layout.stars[b.to]
            line.color = when (b.kind) { 2 -> world.dark.teal.argb(0.95f); 1 -> world.dark.gold.argb(0.6f); else -> Color.White.argb(0.18f) }
            line.strokeWidth = if (b.kind == 2) 4f else 2f
            cv.drawLine(px(a.x), py(a.y), px(z.x), py(z.y), line)
        }
        // Star size follows the spacing of neighbouring stars, so dense figures stay distinct.
        val ordered = stars.sortedBy { it.index }
        val spacing = if (ordered.size < 2) 40f else (1 until ordered.size)
            .map { k -> kotlin.math.hypot(px(ordered[k].x) - px(ordered[k - 1].x), py(ordered[k].y) - py(ordered[k - 1].y)) }
            .sorted().let { it[it.size / 2] }
        val dot = Paint(Paint.ANTI_ALIAS_FLAG)
        val halo = Paint(Paint.ANTI_ALIAS_FLAG).apply { maskFilter = BlurMaskFilter(maxOf(2f, min(10f, spacing * 0.35f)), BlurMaskFilter.Blur.NORMAL) }
        for (st in stars) {
            val col = world.dark.stateColor(st.state)
            val r = min(3.5f + st.state * 1.6f, maxOf(1.6f, spacing * 0.38f))
            if (st.state >= 2) { halo.color = col.argb(0.5f); cv.drawCircle(px(st.x), py(st.y), min(r * 2.6f, spacing * 0.8f), halo) }
            dot.color = if (st.state == 0) Color.White.argb(0.3f) else col.argb(1f)
            cv.drawCircle(px(st.x), py(st.y), r, dot)
        }
    }

    private fun footer(ctx: Context, cv: Canvas, ft: Fonts, world: WorldStyle, w: Int, h: Int, date: LocalDate) {
        val foot = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = ft.sans; textSize = 26f; color = world.dark.textTertiary.argb(1f) }
        cv.drawText(date.format(DateTimeFormatter.ofLocalizedDate(FormatStyle.LONG)), 90f, h - 84f, foot)
        val motto = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = ft.serif; textSize = 28f; color = world.dark.gold.argb(1f); textAlign = Paint.Align.RIGHT }
        cv.drawText(ctx.getString(R.string.share_card_motto), w - 90f, h - 84f, motto)
    }

    private fun hours(ctx: Context, seconds: Long): String =
        formatDuration(seconds, ctx.getString(R.string.unit_hour), ctx.getString(R.string.unit_minute))

    /** A month or a year in music. */
    fun summary(ctx: Context, s: PeriodSummary, pieces: Map<Long, Piece>, world: WorldStyle, f: ShareFormat, bridging: Boolean, today: LocalDate): Bitmap {
        val (bmp, cv) = canvas(world, f)
        val ft = fonts(ctx)
        val w = f.width
        val h = f.height
        val locale = Locale.getDefault()
        val title = if (s.kind == PeriodKind.MONTH) {
            s.start.month.getDisplayName(TextStyle.FULL_STANDALONE, locale).replaceFirstChar { it.titlecase(locale) } + " " + s.start.year
        } else s.start.year.toString()
        val sub = ctx.getString(if (s.kind == PeriodKind.MONTH) R.string.share_month_subtitle else R.string.share_year_subtitle)
        var y = header(ctx, cv, ft, world, w, 130f, title, sub)
        val top = s.topPieces.firstOrNull()?.let { pieces[it.first] }
        val artH = when (f) { ShareFormat.SQUARE -> 0f; ShareFormat.PORTRAIT -> 300f; ShareFormat.STORY -> 640f }
        if (top != null && artH > 0f) {
            constellation(cv, world, top, RectF(160f, y, w - 160f, y + artH), bridging)
            val cap = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = ft.serif; textSize = 34f; color = world.dark.textPrimary.argb(1f); textAlign = Paint.Align.CENTER }
            fitSize(cap, top.fullTitle, w - 220f)
            cv.drawText(top.fullTitle, w / 2f, y + artH + 34f, cap)
            y += artH + 80f
        } else y += 20f
        val gold = world.dark.gold.argb(1f)
        val teal = world.dark.teal.argb(1f)
        val col1 = w * 0.3f
        val col2 = w * 0.7f
        val row = 190f
        stat(cv, ft, world, col1, y + 90f, hours(ctx, s.practiceSeconds), ctx.getString(R.string.sum_practice), gold)
        stat(cv, ft, world, col2, y + 90f, s.barsLearned.toString(), ctx.getString(R.string.sum_learned), gold)
        stat(cv, ft, world, col1, y + 90f + row, s.bridgesStable.toString(), ctx.getString(R.string.sum_bridges), teal)
        stat(cv, ft, world, col2, y + 90f + row, s.practiceDays.toString(), ctx.getString(R.string.sum_days), teal)
        y += 90f + row + 110f
        if (f != ShareFormat.SQUARE) {
            val body = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = ft.sans; textSize = 32f; color = world.dark.textSecondary.argb(1f) }
            s.topComposers.take(3).takeIf { it.isNotEmpty() }?.let { list ->
                y += text(cv, ctx.getString(R.string.sum_top_composers) + ": " + list.joinToString(" · ") { it.first }, 110f, y, body, w - 220f) + 16f
            }
            if (s.piecesCompleted.isNotEmpty()) {
                y += text(cv, ctx.getString(R.string.sum_completed) + ": " + s.piecesCompleted.mapNotNull { pieces[it]?.title }.joinToString(" · "), 110f, y, body, w - 220f) + 16f
            }
        }
        footer(ctx, cv, ft, world, w, h, today)
        return bmp
    }

    /** Personal records, the best first. */
    fun records(ctx: Context, records: List<PersonalRecord>, pieces: Map<Long, Piece>, world: WorldStyle, f: ShareFormat, today: LocalDate, label: (RecordKind) -> String, value: (PersonalRecord) -> String): Bitmap {
        val (bmp, cv) = canvas(world, f)
        val ft = fonts(ctx)
        val w = f.width
        val h = f.height
        var y = header(ctx, cv, ft, world, w, 130f, ctx.getString(R.string.chronicle_records), ctx.getString(R.string.share_records_subtitle))
        val max = when (f) { ShareFormat.SQUARE -> 4; ShareFormat.PORTRAIT -> 6; ShareFormat.STORY -> 9 }
        val l = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = ft.sans; textSize = 32f; color = world.dark.textSecondary.argb(1f) }
        val v = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = ft.serif; textSize = 54f; color = world.dark.gold.argb(1f); isFakeBoldText = true }
        val rule = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = world.dark.gold.argb(0.25f); strokeWidth = 1.5f }
        y += 30f
        for (r in records.take(max)) {
            cv.drawText(label(r.kind), 110f, y, l)
            val txt = value(r) + (r.pieceId?.let { pieces[it]?.title }?.let { "  ·  $it" } ?: "")
            fitSize(v, txt, w - 220f)
            cv.drawText(txt, 110f, y + 62f, v)
            v.textSize = 54f
            cv.drawLine(110f, y + 92f, w - 110f, y + 92f, rule)
            y += 140f
        }
        footer(ctx, cv, ft, world, w, h, today)
        return bmp
    }

    /** A learned (or growing) piece as its constellation. */
    fun constellationImage(ctx: Context, piece: Piece, world: WorldStyle, f: ShareFormat, bridging: Boolean, today: LocalDate): Bitmap {
        val (bmp, cv) = canvas(world, f)
        val ft = fonts(ctx)
        val w = f.width
        val h = f.height
        val y = header(ctx, cv, ft, world, w, 130f, piece.title, piece.composer)
        val bottom = h - 300f
        constellation(cv, world, piece, RectF(110f, y + 20f, w - 110f, bottom), bridging)
        val st = piece.stats
        stat(cv, ft, world, w * 0.3f, h - 190f, "${(st.learnedFraction * 100).toInt()}%", ctx.getString(R.string.sum_learned), world.dark.gold.argb(1f))
        stat(cv, ft, world, w * 0.7f, h - 190f, "${st.stableTransitions}", ctx.getString(R.string.sum_bridges), world.dark.teal.argb(1f))
        footer(ctx, cv, ft, world, w, h, today)
        return bmp
    }

    fun share(ctx: Context, bitmap: Bitmap, name: String) {
        val dir = File(ctx.cacheDir, "share").apply { mkdirs() }
        val file = File(dir, "$name.png")
        file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
        val uri = FileProvider.getUriForFile(ctx, "${ctx.packageName}.share", file)
        val send = Intent(Intent.ACTION_SEND).apply {
            type = "image/png"
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        ctx.startActivity(Intent.createChooser(send, ctx.getString(R.string.share_chooser)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}
