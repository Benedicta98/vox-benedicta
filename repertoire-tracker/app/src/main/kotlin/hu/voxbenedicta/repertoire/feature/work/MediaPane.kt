package hu.voxbenedicta.repertoire.feature.work

import android.view.SurfaceHolder
import android.view.SurfaceView
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Forward5
import androidx.compose.material.icons.rounded.Replay5
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.irz.Material
import hu.voxbenedicta.repertoire.domain.irz.MaterialFormat
import hu.voxbenedicta.repertoire.domain.irz.PlaceMap
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.irz.labelRes
import hu.voxbenedicta.repertoire.ui.theme.NumeralStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.formatClock
import java.io.File

/** A recording or video: the picture (if any) and a timeline that carries the work's own sections. */
@Composable
fun MediaPane(work: WorkScope, m: Material, file: File, dark: Boolean) {
    val container = LocalAppContainer.current
    val deck by container.deck.state.collectAsStateWithLifecycle()
    val key = "m${m.id}"
    val mine = deck.key == key
    LaunchedEffect(key) {
        container.deck.open(key, file)
        // The musical place stays: a recording opens where the score was.
        val start = PlaceMap.of(m, work.piece.totalBars, work.data.anchors).toMaterial(work.state?.lastBar ?: 0)
        if (container.deck.state.value.positionMs == 0L && work.data.anchors.any { it.materialId == m.id }) container.deck.seekTo(start.value)
    }
    val duration = if (mine && deck.durationMs > 0) deck.durationMs else m.length ?: 0
    // The length was unknown at import (an unusual file): remember it now.
    LaunchedEffect(mine, deck.durationMs) { if (mine && m.length == null && deck.durationMs > 0) container.irz.setMaterialLength(m.id, deck.durationMs) }
    val ink = inkColor(dark)
    Column(Modifier.fillMaxSize().padding(horizontal = 18.dp, vertical = 14.dp), verticalArrangement = Arrangement.spacedBy(14.dp, Alignment.CenterVertically), horizontalAlignment = Alignment.CenterHorizontally) {
        if (m.format == MaterialFormat.VIDEO) {
            AndroidView(
                { ctx ->
                    SurfaceView(ctx).apply {
                        holder.addCallback(object : SurfaceHolder.Callback {
                            override fun surfaceCreated(h: SurfaceHolder) { container.deck.surface(h.surface) }
                            override fun surfaceChanged(h: SurfaceHolder, f: Int, w: Int, hh: Int) { container.deck.surface(h.surface) }
                            override fun surfaceDestroyed(h: SurfaceHolder) { container.deck.surface(null) }
                        })
                    }
                },
                Modifier.weight(1f, fill = false).fillMaxWidth().aspectRatio(deck.aspect ?: (16f / 9f)),
                update = { v -> if (mine && v.holder.surface?.isValid == true) container.deck.surface(v.holder.surface) },
            )
        } else {
            Text(m.title, style = MaterialTheme.typography.headlineSmall, color = ink, textAlign = TextAlign.Center)
            Text(stringResource(m.role.labelRes), style = MaterialTheme.typography.bodyMedium, color = ink.copy(alpha = 0.7f))
        }
        if (mine && deck.failed) {
            Text(stringResource(R.string.media_failed), style = MaterialTheme.typography.bodyMedium, color = Rt.colors.danger, textAlign = TextAlign.Center)
            val context = androidx.compose.ui.platform.LocalContext.current
            GhostButton(stringResource(R.string.material_open_with), { openElsewhere(context, file, m) }, compact = true)
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(18.dp)) {
            IconCircleButton(Icons.Rounded.Replay5, stringResource(R.string.media_back5), { container.deck.seekTo(deck.positionMs - 5000) }, size = 46.dp)
            Text(formatClock(if (mine) deck.positionMs else 0), style = NumeralStyle, color = ink)
            IconCircleButton(Icons.Rounded.Forward5, stringResource(R.string.media_on5), { container.deck.seekTo(deck.positionMs + 5000) }, size = 46.dp)
        }
        MediaTimeline(work, m, duration, if (mine) deck.positionMs else 0, if (mine) deck.loop else null, dark) { container.deck.seekTo(it) }
        Text(formatClock(duration), style = MaterialTheme.typography.labelMedium, color = ink.copy(alpha = 0.6f), modifier = Modifier.align(Alignment.End))
    }
}

@Composable
private fun MediaTimeline(work: WorkScope, m: Material, duration: Long, position: Long, loop: LongRange?, dark: Boolean, onSeek: (Long) -> Unit) {
    val c = Rt.colors
    val ink = inkColor(dark)
    val places = remember(work, m, duration) { PlaceMap.of(m.copy(length = duration), work.piece.totalBars, work.data.anchors) }
    val marks = remember(places, work) { work.sections.map { s -> places.toMaterial(s.startBar).value to (if (s.endBar + 1 < work.piece.totalBars) places.toMaterial(s.endBar + 1).value else duration) } }
    val anchored = work.data.anchors.filter { it.materialId == m.id }
    val label = stringResource(R.string.media_timeline)
    val d = duration.coerceAtLeast(1)
    Canvas(
        Modifier.fillMaxWidth().height(64.dp).testTag("media_timeline")
            .semantics {
                contentDescription = label
                progressBarRangeInfo = ProgressBarRangeInfo(position.toFloat() / d, 0f..1f)
                setProgress { f -> onSeek((f * d).toLong()); true }
            }
            .pointerInput(d) { detectTapGestures { onSeek((it.x / size.width * d).toLong()) } }
            .pointerInput(d) { detectHorizontalDragGestures { ch, _ -> ch.consume(); onSeek((ch.position.x / size.width * d).toLong().coerceIn(0, d)) } },
    ) {
        val y = size.height * 0.5f
        val h = 6.dp.toPx()
        fun x(ms: Long) = size.width * ms.coerceIn(0, d) / d
        val hue = listOf(c.gold, c.teal, c.violet)
        marks.forEachIndexed { i, (a, b) -> drawRoundRect(hue[i % 3].copy(alpha = 0.22f), Offset(x(a), y - 16.dp.toPx()), Size((x(b) - x(a)).coerceAtLeast(2f), 32.dp.toPx()), CornerRadius(6.dp.toPx())) }
        loop?.let { drawRect(c.teal.copy(alpha = 0.3f), Offset(x(it.first), y - 20.dp.toPx()), Size((x(it.last) - x(it.first)).coerceAtLeast(2f), 40.dp.toPx())) }
        drawRoundRect(ink.copy(alpha = 0.18f), Offset(0f, y - h / 2), Size(size.width, h), CornerRadius(h / 2))
        drawRoundRect(c.gold, Offset(0f, y - h / 2), Size(x(position), h), CornerRadius(h / 2))
        anchored.forEach { drawCircle(ink, 2.6.dp.toPx(), Offset(x(it.value), y + 14.dp.toPx())) }
        drawCircle(c.gold, 8.dp.toPx(), Offset(x(position), y))
    }
}
