package hu.voxbenedicta.repertoire.util.perf

import android.app.Activity
import android.os.Build
import android.view.Display

/**
 * Display refresh rate. The richest profiles ask for the display's highest rate (120 Hz where
 * the panel has it, at the same resolution); Eco and Balanced ask for 60 Hz to save energy;
 * the system decides otherwise. Compose then draws at whatever rate the display runs.
 */
object RefreshRate {
    /** (current, highest available) in Hz. */
    fun current(activity: Activity?): Pair<Float, Float> {
        val d = display(activity) ?: return 60f to 60f
        val now = runCatching { d.refreshRate }.getOrDefault(60f)
        val max = runCatching { d.supportedModes.maxOf { it.refreshRate } }.getOrDefault(now)
        return now to max
    }

    fun apply(activity: Activity, high: Boolean, low: Boolean) {
        val d = display(activity) ?: return
        val modes = runCatching { d.supportedModes.toList() }.getOrDefault(emptyList())
        val cur = runCatching { d.mode }.getOrNull() ?: return
        val same = modes.filter { it.physicalWidth == cur.physicalWidth && it.physicalHeight == cur.physicalHeight }
        val target: Display.Mode? = when {
            high -> same.maxByOrNull { it.refreshRate }
            low -> same.filter { it.refreshRate >= 59f }.minByOrNull { it.refreshRate }
            else -> null
        }
        val lp = activity.window.attributes
        val id = target?.modeId ?: 0
        if (lp.preferredDisplayModeId != id) {
            lp.preferredDisplayModeId = id
            activity.window.attributes = lp
        }
    }

    private fun display(activity: Activity?): Display? = activity?.let {
        runCatching { if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) it.display else @Suppress("DEPRECATION") it.windowManager.defaultDisplay }.getOrNull()
    }
}
