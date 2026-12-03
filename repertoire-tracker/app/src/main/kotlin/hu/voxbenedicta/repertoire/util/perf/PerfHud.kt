package hu.voxbenedicta.repertoire.util.perf

import android.app.Activity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import hu.voxbenedicta.repertoire.domain.perf.FrameStats
import kotlinx.coroutines.delay
import java.util.Locale

/**
 * The live performance meter: real frame rate (frames actually drawn in the last second),
 * the display's refresh rate, the 95th-percentile frame time, missed frames and memory.
 * Drawn in a fixed, plain style so it reads the same in every world.
 */
@Composable
fun PerfHud(activity: Activity?, modifier: Modifier = Modifier) {
    var snap by remember { mutableStateOf<PerfSnapshot?>(null) }
    if (activity != null) {
        DisposableEffect(activity) {
            FrameMonitor.start(activity)
            onDispose { FrameMonitor.stop() }
        }
        LaunchedEffect(activity) {
            while (true) {
                delay(1000)
                snap = FrameMonitor.sampleLive(activity)
            }
        }
    }
    val s = snap
    val mono = TextStyle(fontFamily = FontFamily.Monospace, fontSize = 10.sp, lineHeight = 12.sp, color = Color(0xFFE8F0FF))
    Box(modifier.statusBarsPadding().padding(top = 4.dp, end = 6.dp).testTag("perf_hud")) {
        Column(
            Modifier
                .clip(RoundedCornerShape(6.dp))
                .background(Color(0xCC05070C))
                .padding(horizontal = 7.dp, vertical = 4.dp),
        ) {
            if (s == null) {
                Text("…", style = mono)
            } else {
                val st = s.stats
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(6.dp).clip(CircleShape).background(dot(st.verdict)))
                    Spacer(Modifier.width(5.dp))
                    Text("${f(st.fps, 0)} fps · ${f(s.refreshHz, 0)}/${f(s.maxRefreshHz, 0)} Hz", style = mono)
                }
                Text("p95 ${f(st.p95Ms, 1)} ms · jank ${f(st.jankPercent, 1)}%", style = mono)
                Text("heap ${f(s.heapMb, 0)} · native ${f(s.nativeMb, 0)} MB", style = mono)
            }
        }
    }
}

private fun f(v: Float, d: Int) = String.format(Locale.ROOT, "%.${d}f", v)

private fun dot(v: FrameStats.Verdict) = when (v) {
    FrameStats.Verdict.SMOOTH -> Color(0xFF5BE38C)
    FrameStats.Verdict.MOSTLY_SMOOTH -> Color(0xFFFFC857)
    FrameStats.Verdict.STUTTERING -> Color(0xFFFF6B6B)
    FrameStats.Verdict.TOO_FEW -> Color(0xFF8A93A6)
}
