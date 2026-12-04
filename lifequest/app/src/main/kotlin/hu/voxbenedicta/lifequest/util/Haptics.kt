package hu.voxbenedicta.lifequest.util

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.hapticfeedback.HapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import hu.voxbenedicta.lifequest.ui.theme.Rt

/**
 * Haptic language of the app. Every event has its own small pattern made of the device's
 * haptic primitives (crisp ticks, clicks, rises, a soft thud) where the hardware supports
 * them (Android 11+); otherwise the closest system feedback is used. Always optional.
 */
class Haptics(private val feedback: HapticFeedback, private val enabled: Boolean, private val vibrator: Vibrator?) {
    private var lastCount = 0L

    /** One primitive of a pattern: [id] a VibrationEffect.Composition primitive, [scale] 0..1, [delayMs] before it. */
    class Prim(val id: Int, val scale: Float, val delayMs: Int = 0)

    private fun compose(fallback: HapticFeedbackType, vararg prims: Prim) {
        if (!enabled) return
        val v = vibrator
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && v != null &&
            runCatching { v.areAllPrimitivesSupported(*prims.map { it.id }.toIntArray()) }.getOrDefault(false)
        ) {
            val ok = runCatching {
                val c = VibrationEffect.startComposition()
                prims.forEach { c.addPrimitive(it.id, it.scale, it.delayMs) }
                v.vibrate(c.compose())
            }.isSuccess
            if (ok) return
        }
        feedback.performHapticFeedback(fallback)
    }

    fun tick() {
        if (enabled) feedback.performHapticFeedback(HapticFeedbackType.SegmentTick)
    }

    /** A very light tick while a number counts up; throttled so it never buzzes. */
    fun countTick() {
        if (!enabled) return
        val now = System.currentTimeMillis()
        if (now - lastCount < 70) return
        lastCount = now
        feedback.performHapticFeedback(HapticFeedbackType.SegmentFrequentTick)
    }

    fun confirm() {
        if (enabled) feedback.performHapticFeedback(HapticFeedbackType.Confirm)
    }

    fun heavy() {
        if (enabled) feedback.performHapticFeedback(HapticFeedbackType.LongPress)
    }

    /** The moment a ceremony peaks (level crest complete, a card ascends). */
    fun ceremony() = compose(HapticFeedbackType.GestureThresholdActivate, Prim(P_SLOW_RISE, 0.5f), Prim(P_THUD, 0.7f, 40))

    /** A quest done: one crisp tick. */
    fun questDone() = compose(HapticFeedbackType.SegmentTick, Prim(P_TICK, 0.7f))

    /** An extended quest, or a hard one: a click that settles. */
    fun questGreat() = compose(HapticFeedbackType.Confirm, Prim(P_CLICK, 0.75f), Prim(P_TICK, 0.4f, 70))

    /** A link of a habit chain: two ticks running across. */
    fun chainLink() = compose(HapticFeedbackType.SegmentTick, Prim(P_TICK, 0.5f), Prim(P_TICK, 0.8f, 80))

    /** A life area grows a level, or a habit reaches a milestone: a quick rise into a firm click. */
    fun branchUp() = compose(HapticFeedbackType.Confirm, Prim(P_QUICK_RISE, 0.7f), Prim(P_CLICK, 1f, 30))

    /** Level-up; larger for a new rank, largest for a legendary one. */
    fun levelUp(tier: Int) = when (tier) {
        0 -> compose(HapticFeedbackType.GestureThresholdActivate, Prim(P_SLOW_RISE, 0.5f), Prim(P_CLICK, 0.8f, 20))
        1 -> compose(HapticFeedbackType.GestureThresholdActivate, Prim(P_SLOW_RISE, 0.7f), Prim(P_QUICK_RISE, 0.8f, 60), Prim(P_THUD, 0.9f, 30))
        else -> compose(HapticFeedbackType.LongPress, Prim(P_SLOW_RISE, 0.8f), Prim(P_SPIN, 0.7f, 80), Prim(P_THUD, 1f, 60), Prim(P_TICK, 0.5f, 140), Prim(P_TICK, 0.5f, 90))
    }

    /** A card ascends to a higher rarity: a rising sparkle. */
    fun cardEvolve() = compose(HapticFeedbackType.GestureThresholdActivate, Prim(P_QUICK_RISE, 0.6f), Prim(P_TICK, 0.6f, 60), Prim(P_TICK, 0.7f, 60), Prim(P_CLICK, 0.9f, 60))

    /** A finished main quest: three rising pulses and a deep landing, like a final cadence. */
    fun questCompleted() = compose(HapticFeedbackType.LongPress, Prim(P_TICK, 0.5f), Prim(P_TICK, 0.7f, 110), Prim(P_CLICK, 0.9f, 110), Prim(P_THUD, 1f, 160))

    /** Passing through the gate of a new world. */
    fun worldUnlock() = compose(HapticFeedbackType.LongPress, Prim(P_SLOW_RISE, 0.6f), Prim(P_SPIN, 0.6f, 120), Prim(P_THUD, 0.9f, 100))

    companion object {
        // VibrationEffect.Composition primitives (compile-time constants; used only on API 30+).
        const val P_CLICK = VibrationEffect.Composition.PRIMITIVE_CLICK
        const val P_THUD = VibrationEffect.Composition.PRIMITIVE_THUD
        const val P_SPIN = VibrationEffect.Composition.PRIMITIVE_SPIN
        const val P_QUICK_RISE = VibrationEffect.Composition.PRIMITIVE_QUICK_RISE
        const val P_SLOW_RISE = VibrationEffect.Composition.PRIMITIVE_SLOW_RISE
        const val P_TICK = VibrationEffect.Composition.PRIMITIVE_TICK

        fun vibratorOf(context: Context): Vibrator? = runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                (context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            }
        }.getOrNull()?.takeIf { runCatching { it.hasVibrator() }.getOrDefault(false) }
    }
}

@Composable
fun rememberHaptics(): Haptics {
    val feedback = LocalHapticFeedback.current
    val enabled = Rt.prefs.haptics
    val context = LocalContext.current
    return remember(feedback, enabled, context) { Haptics(feedback, enabled, Haptics.vibratorOf(context)) }
}
