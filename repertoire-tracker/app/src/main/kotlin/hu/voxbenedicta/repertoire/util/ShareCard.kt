package hu.voxbenedicta.repertoire.util

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import androidx.core.content.FileProvider
import androidx.core.content.res.ResourcesCompat
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.model.Piece
import java.io.File
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

/**
 * A personal result card of a piece, rendered as an image and shared only when the
 * musician chooses to (nothing is uploaded by the app itself).
 */
object ShareCard {
    private const val W = 1080
    private const val H = 1350

    fun render(context: Context, piece: Piece, today: LocalDate = LocalDate.now()): Bitmap {
        val bmp = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888)
        val cv = Canvas(bmp)
        val res = context.resources
        val serif = runCatching { ResourcesCompat.getFont(context, R.font.cinzel) }.getOrNull() ?: Typeface.SERIF
        val sans = runCatching { ResourcesCompat.getFont(context, R.font.manrope) }.getOrNull() ?: Typeface.SANS_SERIF
        val gold = 0xFFF2C14E.toInt()
        val teal = 0xFF2DD4BF.toInt()
        val green = 0xFF22C55E.toInt()
        val violet = 0xFFA78BFA.toInt()
        val white = 0xFFE9EEF8.toInt()
        val grey = 0xFFA3B0C8.toInt()

        val bg = Paint().apply { shader = LinearGradient(0f, 0f, 0f, H.toFloat(), 0xFF0A0F1C.toInt(), 0xFF1B1438.toInt(), Shader.TileMode.CLAMP) }
        cv.drawRect(0f, 0f, W.toFloat(), H.toFloat(), bg)
        fun glow(x: Float, y: Float, r: Float, color: Int) {
            cv.drawCircle(x, y, r, Paint().apply { shader = RadialGradient(x, y, r, color, 0x00000000, Shader.TileMode.CLAMP) })
        }
        glow(W * 0.9f, H * 0.08f, W * 0.8f, 0x447C5CFF)
        glow(W * 0.05f, H * 0.7f, W * 0.7f, 0x2A2DD4BF)
        glow(W * 0.5f, H * 0.42f, W * 0.45f, 0x33F2C14E)

        val border = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 4f; shader = LinearGradient(0f, 0f, W.toFloat(), H.toFloat(), gold, violet, Shader.TileMode.CLAMP) }
        cv.drawRoundRect(RectF(28f, 28f, W - 28f, H - 28f), 48f, 48f, border)

        val eyebrow = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = sans; textSize = 30f; color = gold; letterSpacing = 0.25f; isFakeBoldText = true }
        cv.drawText(res.getString(R.string.share_card_brand).uppercase(), 80f, 120f, eyebrow)

        val composer = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = sans; textSize = 40f; color = gold; isFakeBoldText = true }
        cv.drawText(piece.composer, 80f, 200f, composer)
        val title = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = serif; textSize = 66f; color = white }
        val layout = StaticLayout.Builder.obtain(piece.fullTitle, 0, piece.fullTitle.length, title, W - 160)
            .setAlignment(Layout.Alignment.ALIGN_NORMAL).setMaxLines(3).setEllipsize(android.text.TextUtils.TruncateAt.END).build()
        cv.save(); cv.translate(80f, 225f); layout.draw(cv); cv.restore()

        // Progress ring
        val s = piece.stats
        val cx = W / 2f
        val cy = 720f
        val r = 230f
        val track = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 34f; color = 0xFF1D2A43.toInt(); strokeCap = Paint.Cap.ROUND }
        cv.drawCircle(cx, cy, r, track)
        fun arc(frac: Float, color: Int, rr: Float, width: Float) {
            if (frac <= 0f) return
            val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = width; this.color = color; strokeCap = Paint.Cap.ROUND }
            cv.drawArc(RectF(cx - rr, cy - rr, cx + rr, cy + rr), -90f, 360f * frac.coerceIn(0f, 1f), false, p)
        }
        arc(s.learnedFraction, gold, r, 34f)
        arc(s.stableFraction, green, r - 48f, 22f)
        arc(s.performanceFraction, violet, r - 84f, 16f)
        val pct = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = serif; textSize = 130f; color = white; textAlign = Paint.Align.CENTER }
        cv.drawText("${s.learnedPercent}%", cx, cy + 40f, pct)
        val small = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = sans; textSize = 34f; color = grey; textAlign = Paint.Align.CENTER }
        cv.drawText(res.getString(R.string.share_card_learned), cx, cy + 95f, small)

        // Stats line
        val stat = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = sans; textSize = 38f; color = white; textAlign = Paint.Align.CENTER; isFakeBoldText = true }
        val label = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = sans; textSize = 28f; color = grey; textAlign = Paint.Align.CENTER }
        val cols = listOf(
            "${s.learned}/${s.totalBars}" to res.getString(R.string.share_card_bars),
            "${s.stablePercent}%" to res.getString(R.string.state_stable),
            "${s.transitionPercent}%" to res.getString(R.string.share_card_bridges),
        )
        cols.forEachIndexed { i, (v, l) ->
            val x = W * (i + 1) / 4f
            cv.drawText(v, x, 1070f, stat.apply { color = listOf(gold, green, teal)[i] })
            cv.drawText(l, x, 1112f, label)
        }
        val foot = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = sans; textSize = 28f; color = grey }
        cv.drawText(today.format(DateTimeFormatter.ofLocalizedDate(FormatStyle.LONG)), 80f, H - 90f, foot)
        val motto = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = serif; textSize = 30f; color = gold; textAlign = Paint.Align.RIGHT }
        cv.drawText(res.getString(R.string.share_card_motto), W - 80f, H - 90f, motto)
        return bmp
    }

    fun share(context: Context, piece: Piece) {
        val dir = File(context.cacheDir, "share").apply { mkdirs() }
        val file = File(dir, "repertoire-card.png")
        file.outputStream().use { render(context, piece).compress(Bitmap.CompressFormat.PNG, 100, it) }
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.share", file)
        val send = Intent(Intent.ACTION_SEND).apply {
            type = "image/png"
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(send, context.getString(R.string.share_card)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}
