package hu.voxbenedicta.repertoire.feature.settings

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.os.Build
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.perf.FrameStats
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.cosmos.RelicShape
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.theme.NumeralStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.perf.FrameMonitor
import hu.voxbenedicta.repertoire.util.perf.PerfSnapshot
import hu.voxbenedicta.repertoire.util.perf.RefreshRate
import kotlinx.coroutines.delay
import java.text.DateFormat
import java.util.Date
import java.util.Locale

/** Master switch, the two sound categories, ambience, volume and haptics. */
@Composable
internal fun SoundContent(settings: AppSettings, update: ((AppSettings) -> AppSettings) -> Unit) {
    val c = Rt.colors
    SettingToggle(stringResource(R.string.setting_sounds), stringResource(R.string.setting_sounds_sub), settings.soundsEnabled) { v -> update { it.copy(soundsEnabled = v) } }
    val on = settings.soundsEnabled
    SettingToggle(stringResource(R.string.setting_sound_effects), stringResource(R.string.setting_sound_effects_sub), settings.soundEffects, enabled = on) { v -> update { it.copy(soundEffects = v) } }
    SettingToggle(stringResource(R.string.setting_fanfares), stringResource(R.string.setting_fanfares_sub), settings.soundFanfares, enabled = on) { v -> update { it.copy(soundFanfares = v) } }
    SettingToggle(stringResource(R.string.setting_ambient), stringResource(R.string.setting_ambient_sub), settings.ambientSound, enabled = on) { v -> update { it.copy(ambientSound = v) } }
    SettingLabel(stringResource(R.string.setting_volume))
    var vol by remember(settings.soundVolume) { mutableFloatStateOf(settings.soundVolume) }
    Slider(
        value = vol,
        onValueChange = { vol = it },
        onValueChangeFinished = { val v = vol; update { it.copy(soundVolume = v) } },
        enabled = on,
        colors = SliderDefaults.colors(thumbColor = c.gold, activeTrackColor = c.gold, inactiveTrackColor = c.stateNotStarted),
        modifier = Modifier.testTag("sound_volume"),
    )
    Text(stringResource(R.string.sound_practice_note), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
    SettingToggle(stringResource(R.string.setting_haptics), null, settings.hapticsEnabled) { v -> update { it.copy(hapticsEnabled = v) } }
}

/** A stored measurement, so the last result survives a restart. */
internal data class PerfReport(
    val at: Long,
    val profile: String,
    val fps: Float,
    val p50: Float,
    val p95: Float,
    val p99: Float,
    val jank: Float,
    val frames: Int,
    val hz: Float,
    val heapMb: Float,
    val nativeMb: Float,
    val verdict: String,
) {
    fun encode(): String = org.json.JSONObject()
        .put("at", at).put("profile", profile).put("fps", fps.toDouble()).put("p50", p50.toDouble()).put("p95", p95.toDouble())
        .put("p99", p99.toDouble()).put("jank", jank.toDouble()).put("frames", frames).put("hz", hz.toDouble())
        .put("heap", heapMb.toDouble()).put("native", nativeMb.toDouble()).put("verdict", verdict).toString()

    companion object {
        fun decode(s: String): PerfReport? = runCatching {
            val o = org.json.JSONObject(s)
            PerfReport(
                o.getLong("at"), o.getString("profile"), o.getDouble("fps").toFloat(), o.getDouble("p50").toFloat(), o.getDouble("p95").toFloat(),
                o.getDouble("p99").toFloat(), o.getDouble("jank").toFloat(), o.getInt("frames"), o.getDouble("hz").toFloat(),
                o.getDouble("heap").toFloat(), o.getDouble("native").toFloat(), o.getString("verdict"),
            )
        }.getOrNull()
    }
}
private const val REPORT_KEY = "perf.last"
private const val MEASURE_SECONDS = 15

internal fun Context.findActivity(): Activity? {
    var c: Context? = this
    while (c is ContextWrapper) {
        if (c is Activity) return c
        c = c.baseContext
    }
    return null
}

/** The live meter switch, the display's refresh rates and a 15-second measurement. */
@Composable
internal fun PerformanceContent(settings: AppSettings, update: ((AppSettings) -> AppSettings) -> Unit) {
    val c = Rt.colors
    val context = LocalContext.current
    val activity = remember(context) { context.findActivity() }
    val container = LocalAppContainer.current
    SettingToggle(stringResource(R.string.setting_perf_overlay), stringResource(R.string.setting_perf_overlay_sub), settings.perfOverlay) { v -> update { it.copy(perfOverlay = v) } }
    val (hz, max) = remember(activity) { RefreshRate.current(activity) }
    Text(stringResource(R.string.perf_display, fmt0(hz), fmt0(max)), style = MaterialTheme.typography.bodySmall, color = c.textSecondary, modifier = Modifier.testTag("perf_display"))
    var report by remember {
        mutableStateOf(container.settings.getString(REPORT_KEY)?.let(PerfReport::decode))
    }
    var remaining by remember { mutableIntStateOf(0) }
    if (remaining > 0 && activity != null) {
        DisposableEffect(Unit) {
            FrameMonitor.start(activity)
            FrameMonitor.beginMeasurement()
            onDispose { if (!settings.perfOverlay) FrameMonitor.stop() }
        }
        LaunchedEffect(Unit) {
            while (remaining > 0) {
                delay(1000)
                remaining--
            }
            val snap = FrameMonitor.measurement(activity)
            val r = snap.toReport(System.currentTimeMillis(), settings.visualQuality.name)
            container.settings.putString(REPORT_KEY, r.encode())
            report = r
        }
    }
    val supported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && activity != null
    if (!supported) {
        Text(stringResource(R.string.perf_unsupported), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
        return
    }
    if (remaining > 0) {
        Text(stringResource(R.string.perf_measuring, remaining), style = MaterialTheme.typography.titleSmall, color = c.gold, modifier = Modifier.testTag("perf_measuring"))
    } else {
        GhostButton(stringResource(R.string.perf_measure), onClick = { remaining = MEASURE_SECONDS }, icon = RtIcons.Astrolabe, compact = true, modifier = Modifier.testTag("perf_measure"))
    }
    Text(stringResource(R.string.perf_measure_hint), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
    report?.let { ReportCard(it) }
}

private fun PerfSnapshot.toReport(at: Long, profile: String) = PerfReport(
    at = at, profile = profile, fps = stats.fps, p50 = stats.p50Ms, p95 = stats.p95Ms, p99 = stats.p99Ms,
    jank = stats.jankPercent, frames = stats.frames, hz = refreshHz, heapMb = heapMb, nativeMb = nativeMb, verdict = stats.verdict.name,
)

internal fun fmt0(v: Float) = String.format(Locale.ROOT, "%.0f", v)
internal fun fmt1(v: Float) = String.format(Locale.ROOT, "%.1f", v)

@Composable
internal fun verdictColor(v: FrameStats.Verdict): Color {
    val c = Rt.colors
    return when (v) {
        FrameStats.Verdict.SMOOTH -> c.stateStable
        FrameStats.Verdict.MOSTLY_SMOOTH -> c.gold
        FrameStats.Verdict.STUTTERING -> c.danger
        FrameStats.Verdict.TOO_FEW -> c.textTertiary
    }
}

@Composable
internal fun verdictText(v: FrameStats.Verdict): String = stringResource(
    when (v) {
        FrameStats.Verdict.SMOOTH -> R.string.perf_verdict_smooth
        FrameStats.Verdict.MOSTLY_SMOOTH -> R.string.perf_verdict_mostly
        FrameStats.Verdict.STUTTERING -> R.string.perf_verdict_stutter
        FrameStats.Verdict.TOO_FEW -> R.string.perf_verdict_few
    },
)

@Composable
private fun ReportCard(r: PerfReport) {
    val c = Rt.colors
    val verdict = runCatching { FrameStats.Verdict.valueOf(r.verdict) }.getOrDefault(FrameStats.Verdict.TOO_FEW)
    val profile = runCatching { hu.voxbenedicta.repertoire.domain.settings.VisualQuality.valueOf(r.profile) }.getOrNull()
    Column(
        Modifier
            .fillMaxWidth()
            .clip(RelicShape(10.dp))
            .background(c.surfaceRaised.copy(alpha = 0.7f))
            .padding(12.dp)
            .testTag("perf_report"),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        val date = remember(r.at) { DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT).format(Date(r.at)) }
        Text(stringResource(R.string.perf_last, date, profile?.let { stringResource(it.titleRes) } ?: r.profile), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(10.dp).clip(CircleShape).background(verdictColor(verdict)))
            Spacer(Modifier.width(8.dp))
            Text(verdictText(verdict), style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
        }
        Line(stringResource(R.string.perf_fps), "${fmt1(r.fps)} fps · ${fmt0(r.hz)} Hz")
        Line(stringResource(R.string.perf_frame_time), "${fmt1(r.p50)} · ${fmt1(r.p95)} · ${fmt1(r.p99)} ms")
        Line(stringResource(R.string.perf_jank), "${fmt1(r.jank)} %")
        Line(stringResource(R.string.perf_memory), "${fmt0(r.heapMb)} · ${fmt0(r.nativeMb)} MB")
        Line(stringResource(R.string.perf_frames), r.frames.toString())
    }
}

@Composable
private fun Line(label: String, value: String) {
    val c = Rt.colors
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = c.textSecondary, modifier = Modifier.weight(1f))
        Text(value, style = NumeralStyle.copy(fontSize = MaterialTheme.typography.bodyMedium.fontSize), color = c.textPrimary)
    }
}
