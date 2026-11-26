package hu.voxbenedicta.repertoire.util

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.hapticfeedback.HapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import hu.voxbenedicta.repertoire.ui.theme.Rt

class Haptics(private val feedback: HapticFeedback, private val enabled: Boolean) {
    fun tick() {
        if (enabled) feedback.performHapticFeedback(HapticFeedbackType.SegmentTick)
    }

    fun confirm() {
        if (enabled) feedback.performHapticFeedback(HapticFeedbackType.Confirm)
    }

    fun heavy() {
        if (enabled) feedback.performHapticFeedback(HapticFeedbackType.LongPress)
    }
}

@Composable
fun rememberHaptics(): Haptics {
    val feedback = LocalHapticFeedback.current
    val enabled = Rt.prefs.haptics
    return remember(feedback, enabled) { Haptics(feedback, enabled) }
}
