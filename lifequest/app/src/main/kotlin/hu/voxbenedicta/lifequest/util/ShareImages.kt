package hu.voxbenedicta.lifequest.util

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
import android.text.TextPaint
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.core.content.FileProvider
import androidx.core.content.res.ResourcesCompat
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.chronicle.LifePeriodSummary
import hu.voxbenedicta.lifequest.domain.chronicle.PeriodKind
import hu.voxbenedicta.lifequest.domain.model.SkillBranch
import hu.voxbenedicta.lifequest.ui.cosmos.Nebula
import hu.voxbenedicta.lifequest.ui.cosmos.WorldStyle
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import java.io.File
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.time.format.TextStyle
import java.util.Locale
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random

/** Social formats: 1:1 feed, 4:5 portrait feed, 9:16 story. */
enum class ShareFormat(val width: Int, val height: Int) { SQUARE(1080, 1080), PORTRAIT(1080, 1350), STORY(1080, 1920) }

/**
 * What a shared image may show. Off by default: nothing personal leaves the device unless the
 * person switches it on (realm names can say a lot — finances, mental wellbeing, …).
 */
data class SharePrivacy(val realmNames: Boolean = false, val highlightTitles: Boolean = false)

/** Premium share images drawn natively: the world's sky, a gilded frame and the constellation of a life. */
object ShareImages {
    private class Fonts(val serif: Typeface, val sans: Typeface)

    private fun fonts(ctx: Context) = Fonts(
        runCatching { ResourcesCompat.getFont(ctx, R.font.cinzel) }.getOrNull() ?: Typeface.SERIF,
        runCatching { ResourcesCompat.getFont(ctx, R.font.manrope) }.getOrNull() ?: Typeface.SANS_SERIF,
    )

    private fun Color.argb(alpha: Float = this.alpha): Int = copy(alpha = alpha).toArgb()

    private fun canvas(world: WorldStyle, f: ShareFormat): Pair<Bitmap, Canvas> {
        val w = f.width
        val h = f.height
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val cv = Canvas(bmp)
        cv.drawRect(0f, 0f, w.toFloat(), h.toFloat(), Paint().apply {
            shader = LinearGradient(0f, 0f, 0f, h.toFloat(), world.sky.map { it.argb(1f) }.toIntArray(), null, Shader.TileMode.CLAMP)
        })
        cv.drawBitmap(Nebula.paint(w / 4, h / 4, world.nebula, world.seed, 0.9f), null, Rect(0, 0, w, h), Paint(Paint.FILTER_BITMAP_FLAG).apply { alpha = 230 })
        val rnd = Random(world.seed + 7)
        val star = Paint(Paint.ANTI_ALIAS_FLAG)
        repeat(if (f == ShareFormat.STORY) 420 else 300) {
            star.color = Color.White.argb(0.25f + rnd.nextFloat() * 0.6f)
            cv.drawCircle(rnd.nextFloat() * w, rnd.nextFloat() * h, 0.8f + rnd.nextFloat() * rnd.nextFloat() * 3f, star)
        }
        cv.drawRect(0f, 0f, w.toFloat(), h.toFloat(), Paint().apply {
            shader = RadialGradient(w / 2f, h / 2f, maxOf(w, h) * 0.75f, intArrayOf(0x00000000, 0x99000000.toInt()), floatArrayOf(0.55f, 1f), Shader.TileMode.CLAMP)
        })
        val frame = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            shader = LinearGradient(0f, 0f, w.toFloat(), h.toFloat(), world.metal.map { it.argb(1f) }.toIntArray(), null, Shader.TileMode.MIRROR)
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

    private fun fitSize(p: Paint, s: String, maxW: Float) {
        while (p.measureText(s) > maxW && p.textSize > 26f) p.textSize -= 2f
    }

    private fun header(ctx: Context, cv: Canvas, ft: Fonts, world: WorldStyle, w: Int, top: Float, title: String, subtitle: String): Float {
        val eyebrow = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = ft.sans; textSize = 28f; color = world.dark.gold.argb(1f); letterSpacing = 0.3f; isFakeBoldText = true; textAlign = Paint.Align.CENTER }
        cv.drawText(ctx.getString(R.string.app_name).uppercase(), w / 2f, top, eyebrow)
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

    private fun stat(cv: Canvas, ft: Fonts, world: WorldStyle, cx: Float, y: Float, value: String, label: String, accent: Int) {
        val num = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = ft.serif; textSize = 92f; color = accent; textAlign = Paint.Align.CENTER; isFakeBoldText = true }
        fitSize(num, value, 420f)
        cv.drawText(value, cx, y, num)
        val l = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = ft.sans; textSize = 30f; color = world.dark.textSecondary.argb(1f); textAlign = Paint.Align.CENTER; letterSpacing = 0.08f }
        cv.drawText(label.uppercase(), cx, y + 48f, l)
    }

    /** The constellation of a life: one star per realm, its light from the realm's XP in the period. */
    private fun lifeConstellation(cv: Canvas, world: WorldStyle, realms: List<Pair<SkillBranch, Int>>, box: RectF, names: Boolean, ft: Fonts) {
        if (realms.isEmpty()) return
        val max = realms.maxOf { it.second }.coerceAtLeast(1)
        val n = realms.size
        val cx = box.centerX()
        val cy = box.centerY()
        val rx = box.width() * 0.38f
        val ry = box.height() * 0.38f
        val pts = realms.mapIndexed { i, _ ->
            val ang = -Math.PI.toFloat() / 2 + i * 2f * Math.PI.toFloat() / n
            android.graphics.PointF(cx + cos(ang) * rx, cy + sin(ang) * ry)
        }
        val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = world.dark.gold.argb(0.35f); strokeWidth = 2f }
        for (i in pts.indices) { val a = pts[i]; val b = pts[(i + 1) % n]; if (n > 2 || i == 0) cv.drawLine(a.x, a.y, b.x, b.y, line) }
        val halo = Paint(Paint.ANTI_ALIAS_FLAG).apply { maskFilter = BlurMaskFilter(22f, BlurMaskFilter.Blur.NORMAL) }
        val dot = Paint(Paint.ANTI_ALIAS_FLAG)
        val label = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = ft.sans; textSize = 30f; color = world.dark.textPrimary.argb(1f); textAlign = Paint.Align.CENTER }
        realms.forEachIndexed { i, (b, xp) ->
            val share = sqrt(xp.toFloat() / max)
            val col = world.dark.branchColor(b.hue)
            val r = 10f + 18f * share
            halo.color = col.argb(0.55f)
            cv.drawCircle(pts[i].x, pts[i].y, r * 2.4f, halo)
            dot.color = col.argb(1f)
            cv.drawCircle(pts[i].x, pts[i].y, r, dot)
            dot.color = Color.White.argb(0.9f)
            cv.drawCircle(pts[i].x, pts[i].y, r * 0.35f, dot)
            if (names) {
                fitSize(label, b.name, 300f)
                cv.drawText(b.name, pts[i].x, pts[i].y + r + 40f, label)
                label.textSize = 30f
            }
        }
    }

    private fun footer(ctx: Context, cv: Canvas, ft: Fonts, world: WorldStyle, w: Int, h: Int, date: LocalDate) {
        val foot = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = ft.sans; textSize = 26f; color = world.dark.textTertiary.argb(1f) }
        cv.drawText(date.format(DateTimeFormatter.ofLocalizedDate(FormatStyle.LONG)), 90f, h - 84f, foot)
        val motto = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = ft.serif; textSize = 28f; color = world.dark.gold.argb(1f); textAlign = Paint.Align.RIGHT }
        cv.drawText(ctx.getString(R.string.share_card_motto), w - 90f, h - 84f, motto)
    }

    /** A month or a year of life — aggregates only unless [privacy] allows names. */
    fun lifeSummary(ctx: Context, s: LifePeriodSummary, branches: Map<Long, SkillBranch>, world: WorldStyle, f: ShareFormat, privacy: SharePrivacy, today: LocalDate): Bitmap {
        val (bmp, cv) = canvas(world, f)
        val ft = fonts(ctx)
        val w = f.width
        val h = f.height
        val locale = Locale.getDefault()
        val title = if (s.kind == PeriodKind.MONTH) {
            s.start.month.getDisplayName(TextStyle.FULL_STANDALONE, locale).replaceFirstChar { it.titlecase(locale) } + " " + s.start.year
        } else s.start.year.toString()
        var y = header(ctx, cv, ft, world, w, 130f, title, ctx.getString(if (s.kind == PeriodKind.MONTH) R.string.share_life_month else R.string.share_life_year))
        val artH = when (f) { ShareFormat.SQUARE -> 0f; ShareFormat.PORTRAIT -> 330f; ShareFormat.STORY -> 640f }
        if (artH > 0f) {
            val realms = s.realms.mapNotNull { (id, xp) -> branches[id]?.let { it to xp } }.take(10)
            lifeConstellation(cv, world, realms, RectF(130f, y, w - 130f, y + artH), privacy.realmNames, ft)
            y += artH + 40f
        } else y += 20f
        val gold = world.dark.gold.argb(1f)
        val teal = world.dark.teal.argb(1f)
        stat(cv, ft, world, w * 0.3f, y + 90f, s.xp.toString(), ctx.getString(R.string.chron_xp), gold)
        stat(cv, ft, world, w * 0.7f, y + 90f, s.activeDays.toString(), ctx.getString(R.string.chron_active_days), gold)
        stat(cv, ft, world, w * 0.3f, y + 280f, s.activities.toString(), ctx.getString(R.string.chron_activities), teal)
        stat(cv, ft, world, w * 0.7f, y + 280f, s.restNights.toString(), ctx.getString(R.string.chron_rest_nights), teal)
        if (f == ShareFormat.STORY && privacy.highlightTitles && s.highlights.isNotEmpty()) {
            val p = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = ft.sans; textSize = 32f; color = world.dark.textSecondary.argb(1f) }
            var yy = y + 420f
            s.highlights.take(3).forEach { d ->
                val line = LocalDate.ofEpochDay(d.epochDay).format(DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM)) + " · " + d.titles.joinToString(" · ")
                fitSize(p, line, w - 220f)
                cv.drawText(line, 110f, yy, p)
                p.textSize = 32f
                yy += 52f
            }
        }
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
        ctx.startActivity(Intent.createChooser(send, ctx.getString(R.string.share_life_chooser)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    private fun min3(a: Float, b: Float) = min(a, b)
}
