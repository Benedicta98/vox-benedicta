package hu.voxbenedicta.lifequest.util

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
import androidx.core.content.FileProvider
import androidx.core.content.res.ResourcesCompat
import hu.voxbenedicta.lifequest.LifeState
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.xp.Rank
import hu.voxbenedicta.lifequest.ui.rankRes
import java.io.File
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

/**
 * A personal character card, rendered as an image and shared only when the user chooses
 * to (nothing is uploaded by the app itself). Shows growth, never comparisons.
 */
object ShareCard {
    private const val W = 1080
    private const val H = 1350

    fun render(context: Context, state: LifeState): Bitmap {
        val bmp = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888)
        val cv = Canvas(bmp)
        val res = context.resources
        val serif = runCatching { ResourcesCompat.getFont(context, R.font.cinzel) }.getOrNull() ?: Typeface.SERIF
        val sans = runCatching { ResourcesCompat.getFont(context, R.font.manrope) }.getOrNull() ?: Typeface.SANS_SERIF
        val gold = 0xFFF2C14E.toInt()
        val violet = 0xFFA78BFA.toInt()
        val white = 0xFFE9EEF8.toInt()
        val grey = 0xFFA3B0C8.toInt()
        val p = state.progress
        val level = p.level

        cv.drawRect(0f, 0f, W.toFloat(), H.toFloat(), Paint().apply { shader = LinearGradient(0f, 0f, 0f, H.toFloat(), 0xFF0A0F1C.toInt(), 0xFF1B1438.toInt(), Shader.TileMode.CLAMP) })
        fun glow(x: Float, y: Float, r: Float, color: Int) = cv.drawCircle(x, y, r, Paint().apply { shader = RadialGradient(x, y, r, color, 0x00000000, Shader.TileMode.CLAMP) })
        glow(W * 0.9f, H * 0.08f, W * 0.8f, 0x447C5CFF)
        glow(W * 0.05f, H * 0.7f, W * 0.7f, 0x2A2DD4BF)
        glow(W * 0.5f, H * 0.33f, W * 0.42f, 0x40F2C14E)
        cv.drawRoundRect(RectF(28f, 28f, W - 28f, H - 28f), 48f, 48f, Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE; strokeWidth = 4f; shader = LinearGradient(0f, 0f, W.toFloat(), H.toFloat(), gold, violet, Shader.TileMode.CLAMP)
        })

        val center = Paint.Align.CENTER
        cv.drawText(res.getString(R.string.app_name).uppercase(), W / 2f, 130f, Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = sans; textSize = 32f; color = gold; letterSpacing = 0.3f; isFakeBoldText = true; textAlign = center })
        // Level emblem
        val cx = W / 2f
        val cy = 400f
        val track = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 26f; color = 0xFF1D2A43.toInt(); strokeCap = Paint.Cap.ROUND }
        cv.drawCircle(cx, cy, 190f, track)
        cv.drawArc(RectF(cx - 190f, cy - 190f, cx + 190f, cy + 190f), -90f, 360f * level.fraction, false, Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 26f; color = gold; strokeCap = Paint.Cap.ROUND })
        cv.drawText("${level.level}", cx, cy + 60f, Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = serif; textSize = 170f; color = white; textAlign = center })
        val name = state.profile.name.ifBlank { res.getString(R.string.default_hero_name) }
        cv.drawText(name, cx, 690f, Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = serif; textSize = 72f; color = white; textAlign = center })
        cv.drawText(res.getString(Rank.forLevel(level.level).rankRes), cx, 760f, Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = sans; textSize = 40f; color = gold; isFakeBoldText = true; textAlign = center })

        // Strongest areas (own growth only — never a comparison with others)
        val top = state.activeBranches.map { it to p.branchLevel(it.id).level }.filter { (b, _) -> (p.branchXp[b.id] ?: 0) > 0 }.sortedByDescending { it.second }.take(3)
        val label = Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = sans; textSize = 30f; color = grey; textAlign = center }
        val value = Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = sans; textSize = 44f; color = white; textAlign = center; isFakeBoldText = true }
        top.forEachIndexed { i, (b, lvl) ->
            val x = W * (i + 1) / (top.size + 1f)
            cv.drawText(res.getString(R.string.share_card_level, lvl), x, 900f, value)
            cv.drawText(b.name.take(18), x, 945f, label)
        }
        val stats = listOf(
            res.getString(R.string.total_xp, p.totalXp),
            res.getString(R.string.share_card_achievements, state.unlocked.size),
            res.getString(R.string.share_card_days, p.activeDays),
        )
        stats.forEachIndexed { i, t -> cv.drawText(t, cx, 1060f + i * 52f, Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = sans; textSize = 34f; color = if (i == 0) gold else white; textAlign = center }) }
        val foot = Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = sans; textSize = 28f; color = grey }
        cv.drawText(state.today.format(DateTimeFormatter.ofLocalizedDate(FormatStyle.LONG)), 80f, H - 90f, foot)
        cv.drawText(res.getString(R.string.share_card_motto), W - 80f, H - 90f, Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = serif; textSize = 30f; color = gold; textAlign = Paint.Align.RIGHT })
        return bmp
    }

    fun share(context: Context, state: LifeState) {
        val dir = File(context.cacheDir, "share").apply { mkdirs() }
        val file = File(dir, "lifequest-card.png")
        file.outputStream().use { render(context, state).compress(Bitmap.CompressFormat.PNG, 100, it) }
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.share", file)
        val send = Intent(Intent.ACTION_SEND).apply {
            type = "image/png"
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(send, context.getString(R.string.share_card)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}
