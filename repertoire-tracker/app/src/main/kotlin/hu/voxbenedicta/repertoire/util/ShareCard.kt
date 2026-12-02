package hu.voxbenedicta.repertoire.util

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.Shader
import android.graphics.Typeface
import android.text.TextPaint
import androidx.core.content.FileProvider
import androidx.core.content.res.ResourcesCompat
import hu.voxbenedicta.repertoire.R
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.CanvasDrawScope
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import hu.voxbenedicta.repertoire.domain.engage.Collections
import hu.voxbenedicta.repertoire.domain.engage.Rarity
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.ui.cards.ArtRecipe
import hu.voxbenedicta.repertoire.ui.cards.ArtStyle
import hu.voxbenedicta.repertoire.ui.cards.CardArtRenderer
import hu.voxbenedicta.repertoire.ui.cards.CardGeometry
import hu.voxbenedicta.repertoire.ui.cards.CardLayout
import hu.voxbenedicta.repertoire.ui.cards.CardSize
import hu.voxbenedicta.repertoire.ui.cards.CardTypeface
import hu.voxbenedicta.repertoire.ui.cards.RarityStyles
import hu.voxbenedicta.repertoire.ui.cards.artPlaceholder
import hu.voxbenedicta.repertoire.ui.cards.cardSpec
import hu.voxbenedicta.repertoire.ui.cards.drawArtWindow
import hu.voxbenedicta.repertoire.ui.cards.drawCardBody
import hu.voxbenedicta.repertoire.ui.cards.drawCardFrame
import hu.voxbenedicta.repertoire.ui.cards.drawCrest
import hu.voxbenedicta.repertoire.ui.cards.drawHolo
import hu.voxbenedicta.repertoire.ui.cards.drawPlaque
import hu.voxbenedicta.repertoire.ui.cards.drawSeal
import hu.voxbenedicta.repertoire.ui.cards.monogramOf
import hu.voxbenedicta.repertoire.ui.labelRes
import androidx.compose.ui.graphics.Canvas as ComposeCanvas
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

    /**
     * The piece's legendary card on a starry field, with the app's mark and the date.
     * [rarity] is the card's real rarity (defaults to what the bars alone prove).
     */
    fun render(context: Context, piece: Piece, today: LocalDate = LocalDate.now(), rarity: Rarity? = Collections.cardRarity(piece)): Bitmap {
        val bmp = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888)
        val cv = Canvas(bmp)
        val res = context.resources
        val serif = runCatching { ResourcesCompat.getFont(context, R.font.cinzel) }.getOrNull() ?: Typeface.SERIF
        val sans = runCatching { ResourcesCompat.getFont(context, R.font.manrope) }.getOrNull() ?: Typeface.SANS_SERIF
        if (CardTypeface.serif == null) CardTypeface.serif = serif
        val st = RarityStyles.of(rarity)
        val grey = 0xFFA3B0C8.toInt()

        val bg = Paint().apply { shader = LinearGradient(0f, 0f, 0f, H.toFloat(), 0xFF070A16.toInt(), 0xFF1B1438.toInt(), Shader.TileMode.CLAMP) }
        cv.drawRect(0f, 0f, W.toFloat(), H.toFloat(), bg)
        fun glow(x: Float, y: Float, r: Float, color: Int) {
            cv.drawCircle(x, y, r, Paint().apply { shader = RadialGradient(x, y, r, color, 0x00000000, Shader.TileMode.CLAMP) })
        }
        glow(W * 0.9f, H * 0.08f, W * 0.8f, 0x447C5CFF)
        glow(W * 0.05f, H * 0.7f, W * 0.7f, 0x2A2DD4BF)
        glow(W * 0.5f, H * 0.5f, W * 0.55f, st.glow.copy(alpha = 0.35f).toArgb())
        val star = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFEFF2FF.toInt() }
        val rnd = java.util.Random(piece.id * 31 + 7)
        repeat(160) { star.alpha = 60 + rnd.nextInt(170); cv.drawCircle(rnd.nextFloat() * W, rnd.nextFloat() * H, 0.8f + rnd.nextFloat() * 2.2f, star) }

        // The card itself, painted by the same renderer as on screen.
        val cw = 720f
        val left = (W - cw) / 2f
        val top = 150f
        val spec = piece.cardSpec()
        val g = CardGeometry(cw, CardSize.LARGE)
        val (aw, ah) = CardArtRenderer.canvasSize(g.art.width, g.art.height)
        val art = CardArtRenderer.paint(ArtRecipe.of(spec), aw, ah, layered = false)
        CanvasDrawScope().draw(Density(1f), LayoutDirection.Ltr, ComposeCanvas(bmp.asImageBitmap()), Size(W.toFloat(), H.toFloat())) {
            translate(left, top) {
                drawCardBody(g, st)
                drawArtWindow(g, st, art, artPlaceholder(ArtStyle.of(spec.era)), 0f, 0f, sealed = rarity == null)
                drawCardFrame(g, rarity, st, 0f, false, null)
                drawCrest(g, rarity, st, null, 0f, false)
                drawPlaque(g, st, spec.stars, spec.progress, true)
                if (rarity == null) drawSeal(g, 1f) else drawHolo(g, rarity, 0f, 0f, 0f, false)
            }
        }
        fun centered(text: String, y: Float, paint: TextPaint, maxW: Float) {
            var t = text
            while (paint.measureText(t) > maxW && paint.textSize > 18f) paint.textSize -= 2f
            if (paint.measureText(t) > maxW) t = android.text.TextUtils.ellipsize(t, paint, maxW, android.text.TextUtils.TruncateAt.END).toString()
            cv.drawText(t, W / 2f, y, paint)
        }
        val mono = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = serif; textSize = g.crestR * 0.75f; color = st.metal[0].toArgb(); textAlign = Paint.Align.CENTER; isFakeBoldText = true }
        cv.drawText(monogramOf(spec.composer), W / 2f, top + g.crest.y + mono.textSize * 0.36f, mono)
        val textW = cw * 0.76f
        val plaqueTop = top + cw * CardLayout.plaqueTop(CardSize.LARGE)
        centered(spec.composer.uppercase(), plaqueTop + 30f, TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = sans; textSize = 27f; color = st.label.toArgb(); letterSpacing = 0.12f; isFakeBoldText = true; textAlign = Paint.Align.CENTER }, textW)
        centered(spec.title, plaqueTop + 82f, TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = serif; textSize = 46f; color = 0xFFF7F0DE.toInt(); isFakeBoldText = true; textAlign = Paint.Align.CENTER }, textW)
        if (spec.subtitle.isNotBlank()) centered(spec.subtitle, plaqueTop + 122f, TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = sans; textSize = 28f; color = 0xFFCFC6B2.toInt(); textAlign = Paint.Align.CENTER }, textW)
        val label = (rarity?.let { res.getString(it.labelRes) } ?: res.getString(R.string.card_sealed)).uppercase()
        cv.drawText(label, W / 2f, top + g.rowY + 9f, TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = sans; textSize = 24f; color = st.label.toArgb(); letterSpacing = 0.14f; isFakeBoldText = true; textAlign = Paint.Align.CENTER })
        cv.drawText(res.getString(R.string.card_bars, spec.totalBars), left + g.right, top + g.rowY + 9f, TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = sans; textSize = 22f; color = 0xFF9A927F.toInt(); textAlign = Paint.Align.RIGHT })

        val eyebrow = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = sans; textSize = 30f; color = 0xFFF2C14E.toInt(); letterSpacing = 0.25f; isFakeBoldText = true; textAlign = Paint.Align.CENTER }
        cv.drawText(res.getString(R.string.share_card_brand).uppercase(), W / 2f, 100f, eyebrow)
        val foot = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = sans; textSize = 28f; color = grey }
        cv.drawText(today.format(DateTimeFormatter.ofLocalizedDate(FormatStyle.LONG)), 80f, H - 60f, foot)
        val motto = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = serif; textSize = 30f; color = 0xFFF2C14E.toInt(); textAlign = Paint.Align.RIGHT }
        cv.drawText(res.getString(R.string.share_card_motto), W - 80f, H - 60f, motto)
        return bmp
    }

    fun share(context: Context, piece: Piece, rarity: Rarity? = Collections.cardRarity(piece)) {
        val dir = File(context.cacheDir, "share").apply { mkdirs() }
        val file = File(dir, "repertoire-card.png")
        file.outputStream().use { render(context, piece, rarity = rarity).compress(Bitmap.CompressFormat.PNG, 100, it) }
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.share", file)
        val send = Intent(Intent.ACTION_SEND).apply {
            type = "image/png"
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(send, context.getString(R.string.share_card)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}
