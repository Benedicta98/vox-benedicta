package hu.voxbenedicta.repertoire.util

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.hapticfeedback.HapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import hu.voxbenedicta.repertoire.ui.theme.Rt

class Haptics(private val feedback: HapticFeedback, private val enabled: Boolean) {
    private var lastCount = 0L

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
    fun ceremony() {
        if (enabled) feedback.performHapticFeedback(HapticFeedbackType.GestureThresholdActivate)
    }
}

@Composable
fun rememberHaptics(): Haptics {
    val feedback = LocalHapticFeedback.current
    val enabled = Rt.prefs.haptics
    return remember(feedback, enabled) { Haptics(feedback, enabled) }
}
