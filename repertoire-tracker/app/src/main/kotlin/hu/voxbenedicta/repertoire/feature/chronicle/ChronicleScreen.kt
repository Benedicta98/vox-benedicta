package hu.voxbenedicta.repertoire.feature.chronicle

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.insight.PeriodKind
import hu.voxbenedicta.repertoire.domain.insight.PeriodSummary
import hu.voxbenedicta.repertoire.domain.insight.PersonalRecord
import hu.voxbenedicta.repertoire.domain.insight.RecordKind
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.feature.coach.timeOfDayName
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.GameBackground
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.MedallionIcon
import hu.voxbenedicta.repertoire.ui.components.MetalText
import hu.voxbenedicta.repertoire.ui.components.OrnateTabRow
import hu.voxbenedicta.repertoire.ui.components.RelicPanel
import hu.voxbenedicta.repertoire.ui.components.StatTile
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.theme.DetailTitleStyle
import hu.voxbenedicta.repertoire.ui.theme.MonumentalStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.universe.ConstellationPorthole
import hu.voxbenedicta.repertoire.util.ShareFormat
import hu.voxbenedicta.repertoire.util.ShareImages
import hu.voxbenedicta.repertoire.util.formatDuration
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.time.format.TextStyle
import java.util.Locale

/** The musician's chronicle: monthly and yearly summaries and personal records. */
@Composable
fun ChronicleScreen(navigator: Navigator) {
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    val today = overview.todayDate
    var tab by rememberSaveable { mutableIntStateOf(0) }
    var anchorDay by rememberSaveable { mutableLongStateOf(today.toEpochDay()) }
    var first by remember { mutableStateOf<LocalDate?>(null) }
    LaunchedEffect(Unit) { first = container.insights.firstDay() }
    val kind = if (tab == 1) PeriodKind.YEAR else PeriodKind.MONTH
    val anchor = LocalDate.ofEpochDay(anchorDay)
    val summary by produceState<PeriodSummary?>(null, tab, anchorDay, overview.activity) {
        value = null // never show the previous period's numbers under a new title
        value = if (tab < 2) container.insights.summary(kind, anchor) else null
    }
    val records by produceState<List<PersonalRecord>?>(null, tab, overview.activity) {
        if (tab == 2) value = container.insights.records()
    }
    val pieces = overview.pieces.associateBy { it.id }

    GameBackground {
        Column(Modifier.fillMaxSize()) {
            DetailTopBar(stringResource(R.string.chronicle_title), onBack = { navigator.back() }, subtitle = stringResource(R.string.chronicle_eyebrow))
            Column(
                Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 32.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                OrnateTabRow(
                    listOf(stringResource(R.string.chronicle_month), stringResource(R.string.chronicle_year), stringResource(R.string.chronicle_records)),
                    tab, { tab = it }, Modifier.fillMaxWidth().testTag("chronicle_tabs"),
                )
                if (tab < 2) {
                    PeriodPicker(kind, anchor, first, today, onChange = { anchorDay = it.toEpochDay() })
                    val s = summary
                    if (s != null) SummaryView(s, pieces)
                } else {
                    records?.let { RecordsView(it, pieces) }
                }
            }
        }
    }
}

@Composable
private fun PeriodPicker(kind: PeriodKind, anchor: LocalDate, first: LocalDate?, today: LocalDate, onChange: (LocalDate) -> Unit) {
    val c = Rt.colors
    val locale = Locale.getDefault()
    val title = if (kind == PeriodKind.MONTH) {
        anchor.month.getDisplayName(TextStyle.FULL_STANDALONE, locale).replaceFirstChar { it.titlecase(locale) } + " " + anchor.year
    } else anchor.year.toString()
    val prev = if (kind == PeriodKind.MONTH) anchor.minusMonths(1) else anchor.minusYears(1)
    val next = if (kind == PeriodKind.MONTH) anchor.plusMonths(1) else anchor.plusYears(1)
    val canPrev = first == null || (if (kind == PeriodKind.MONTH) prev.withDayOfMonth(1) >= first.withDayOfMonth(1) else prev.year >= first.year)
    val canNext = if (kind == PeriodKind.MONTH) next.withDayOfMonth(1) <= today.withDayOfMonth(1) else next.year <= today.year
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        TextButton(onClick = { onChange(prev) }, enabled = canPrev, modifier = Modifier.testTag("period_prev")) {
            Text("‹", fontSize = 30.sp, color = if (canPrev) c.gold else c.textTertiary)
        }
        MetalText(title, MonumentalStyle.copy(fontSize = 26.sp), Modifier.weight(1f).testTag("period_title"), textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        TextButton(onClick = { onChange(next) }, enabled = canNext, modifier = Modifier.testTag("period_next")) {
            Text("›", fontSize = 30.sp, color = if (canNext) c.gold else c.textTertiary)
        }
    }
}

@Composable
private fun SummaryView(s: PeriodSummary, pieces: Map<Long, Piece>) {
    val c = Rt.colors
    if (s.isEmpty) {
        RelicPanel(Modifier.fillMaxWidth()) {
            Text(stringResource(R.string.sum_empty), color = c.textSecondary, fontSize = 15.sp)
        }
        return
    }
    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        StatTile(formatDuration(s.practiceSeconds), stringResource(R.string.sum_practice), Modifier.weight(1f).fillMaxHeight(), icon = RtIcons.Metronome)
        StatTile(s.barsLearned.toString(), stringResource(R.string.sum_learned), Modifier.weight(1f).fillMaxHeight(), icon = RtIcons.Constellation)
    }
    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        StatTile(s.bridgesStable.toString(), stringResource(R.string.sum_bridges), Modifier.weight(1f).fillMaxHeight(), accent = c.teal, icon = RtIcons.Aura)
        StatTile(s.practiceDays.toString(), stringResource(R.string.sum_days), Modifier.weight(1f).fillMaxHeight(), accent = c.teal, icon = RtIcons.Astrolabe)
    }
    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        StatTile(s.sessions.toString(), stringResource(R.string.sum_sessions), Modifier.weight(1f).fillMaxHeight(), accent = c.violet)
        StatTile(s.barsStable.toString(), stringResource(R.string.sum_stable), Modifier.weight(1f).fillMaxHeight(), accent = c.violet)
        StatTile(s.piecesCompleted.size.toString(), stringResource(R.string.sum_completed), Modifier.weight(1f).fillMaxHeight(), accent = c.violet)
    }
    if (s.kind == PeriodKind.YEAR && s.months.any { it.first > 0 }) MonthsChart(s)
    if (s.topPieces.isNotEmpty()) {
        RelicPanel(Modifier.fillMaxWidth().testTag("sum_top")) {
            EyebrowLine(stringResource(R.string.sum_top_pieces))
            Spacer(Modifier.height(10.dp))
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                s.topPieces.forEach { (id, sec) ->
                    val p = pieces[id] ?: return@forEach
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        ConstellationPorthole(p, Modifier.size(48.dp))
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(p.composer, color = c.textTertiary, fontSize = 12.sp, maxLines = 1)
                            FitText(p.fullTitle, DetailTitleStyle.copy(fontSize = 16.sp), c.textPrimary, maxLines = 2, minScale = 0.8f)
                        }
                        Text(formatDuration(sec), color = c.gold, fontSize = 14.sp)
                    }
                }
            }
            if (s.topComposers.isNotEmpty()) {
                Spacer(Modifier.height(12.dp))
                Text(stringResource(R.string.sum_top_composers) + ": " + s.topComposers.joinToString(" · ") { it.first }, color = c.textSecondary, fontSize = 14.sp)
            }
        }
    }
    val locale = Locale.getDefault()
    val details = listOfNotNull(
        s.busiestWeekday?.let { stringResource(R.string.sum_weekday, it.getDisplayName(TextStyle.FULL, locale)) },
        s.timeOfDay?.let { stringResource(R.string.sum_tod, timeOfDayName(it)) },
        s.longestSessionSeconds.takeIf { it > 0 }?.let { stringResource(R.string.sum_longest, formatDuration(it)) },
        stringResource(if (s.kind == PeriodKind.MONTH) R.string.sum_prev_month else R.string.sum_prev_year, formatDuration(s.previousSeconds), s.previousBarsLearned),
    )
    RelicPanel(Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            details.forEach { Text("✦  $it", color = c.textPrimary, fontSize = 15.sp, lineHeight = 21.sp) }
        }
    }
    SharePanel("chronicle-${s.kind.name.lowercase()}-${s.start}") { ctx, world, f ->
        ShareImages.summary(ctx, s, pieces, world, f, bridging = true, today = LocalDate.now())
    }
}

@Composable
private fun MonthsChart(s: PeriodSummary) {
    val c = Rt.colors
    val locale = Locale.getDefault()
    val maxSec = s.months.maxOf { it.first }.coerceAtLeast(60)
    val labels = (1..12).map { java.time.Month.of(it).getDisplayName(TextStyle.NARROW_STANDALONE, locale) }
    RelicPanel(Modifier.fillMaxWidth().testTag("sum_months")) {
        EyebrowLine(stringResource(R.string.sum_months_chart))
        Spacer(Modifier.height(10.dp))
        Canvas(Modifier.fillMaxWidth().height(110.dp).semantics { contentDescription = s.months.joinToString { "${it.first / 60}" } }) {
            val gap = 5.dp.toPx()
            val bw = (size.width - gap * 11) / 12
            s.months.forEachIndexed { i, (sec, _) ->
                val h = sec.toFloat() / maxSec * size.height
                drawRoundRect(c.outline.copy(alpha = 0.35f), Offset(i * (bw + gap), 0f), Size(bw, size.height), CornerRadius(3.dp.toPx()))
                if (h > 0) drawRoundRect(Brush.verticalGradient(listOf(c.gold, c.goldDeep), size.height - h, size.height), Offset(i * (bw + gap), size.height - h), Size(bw, h), CornerRadius(3.dp.toPx()))
            }
        }
        Row(Modifier.fillMaxWidth().padding(top = 4.dp)) {
            labels.forEach { Text(it, color = c.textTertiary, fontSize = 11.sp, modifier = Modifier.weight(1f), textAlign = androidx.compose.ui.text.style.TextAlign.Center) }
        }
    }
}

@Composable
fun recordLabel(kind: RecordKind): String = stringResource(
    when (kind) {
        RecordKind.LONGEST_SESSION -> R.string.rec_longest_session
        RecordKind.BEST_DAY_MINUTES -> R.string.rec_best_day_minutes
        RecordKind.BEST_DAY_BARS -> R.string.rec_best_day_bars
        RecordKind.BEST_DAY_BRIDGES -> R.string.rec_best_day_bridges
        RecordKind.BEST_WEEK_MINUTES -> R.string.rec_best_week_minutes
        RecordKind.BEST_WEEK_BARS -> R.string.rec_best_week_bars
        RecordKind.MOST_DAYS_IN_MONTH -> R.string.rec_most_days_in_month
        RecordKind.FASTEST_PIECE -> R.string.rec_fastest_piece
        RecordKind.LONGEST_PIECE_LEARNED -> R.string.rec_longest_piece_learned
    },
)

@Composable
fun recordValue(r: PersonalRecord): String = when (r.kind) {
    RecordKind.LONGEST_SESSION, RecordKind.BEST_DAY_MINUTES, RecordKind.BEST_WEEK_MINUTES -> formatDuration(r.value)
    RecordKind.BEST_DAY_BARS, RecordKind.BEST_WEEK_BARS, RecordKind.LONGEST_PIECE_LEARNED -> stringResource(R.string.rec_value_bars, r.value.toInt())
    RecordKind.BEST_DAY_BRIDGES -> stringResource(R.string.rec_value_bridges, r.value.toInt())
    RecordKind.MOST_DAYS_IN_MONTH, RecordKind.FASTEST_PIECE -> stringResource(R.string.rec_value_days, r.value.toInt())
}

@Composable
private fun RecordsView(records: List<PersonalRecord>, pieces: Map<Long, Piece>) {
    val c = Rt.colors
    if (records.isEmpty()) {
        RelicPanel(Modifier.fillMaxWidth()) { Text(stringResource(R.string.rec_empty), color = c.textSecondary, fontSize = 15.sp) }
        return
    }
    val sorted = records.sortedBy { it.kind.ordinal }
    val dateFmt = DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM)
    sorted.forEach { r ->
        RelicPanel(Modifier.fillMaxWidth().testTag("record_${r.kind.name}"), contentPadding = androidx.compose.foundation.layout.PaddingValues(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                MedallionIcon(
                    when (r.kind) {
                        RecordKind.LONGEST_SESSION, RecordKind.BEST_DAY_MINUTES, RecordKind.BEST_WEEK_MINUTES -> RtIcons.Metronome
                        RecordKind.BEST_DAY_BRIDGES -> RtIcons.Aura
                        RecordKind.FASTEST_PIECE, RecordKind.LONGEST_PIECE_LEARNED -> RtIcons.Crest
                        else -> RtIcons.Constellation
                    },
                    c.gold, size = 40.dp,
                )
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(recordLabel(r.kind), color = c.textSecondary, fontSize = 13.sp)
                    FitText(recordValue(r), DetailTitleStyle, c.gold, maxLines = 1)
                    val sub = listOfNotNull(r.pieceId?.let { pieces[it]?.title }, LocalDate.ofEpochDay(r.epochDay).format(dateFmt)).joinToString(" · ")
                    Text(sub, color = c.textTertiary, fontSize = 12.sp, maxLines = 2)
                }
            }
        }
    }
    val labels = RecordKind.entries.associateWith { recordLabel(it) }
    val values = sorted.associateWith { recordValue(it) }
    SharePanel("chronicle-records") { ctx, world, f ->
        ShareImages.records(ctx, sorted, pieces, world, f, LocalDate.now(), { labels.getValue(it) }, { values.getValue(it) })
    }
}

/** Choose a social format and share the image. */
@Composable
private fun SharePanel(name: String, render: (android.content.Context, hu.voxbenedicta.repertoire.ui.cosmos.WorldStyle, ShareFormat) -> android.graphics.Bitmap) {
    val c = Rt.colors
    val ctx = LocalContext.current
    val world = Rt.world
    val scope = rememberCoroutineScope()
    var format by rememberSaveable { mutableIntStateOf(1) }
    RelicPanel(Modifier.fillMaxWidth().testTag("share_panel"), accent = c.gold) {
        EyebrowLine(stringResource(R.string.share_chooser))
        Spacer(Modifier.height(10.dp))
        OrnateTabRow(
            listOf(stringResource(R.string.share_format_square), stringResource(R.string.share_format_portrait), stringResource(R.string.share_format_story)),
            format, { format = it }, Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(12.dp))
        GlowButton(
            stringResource(R.string.share_action), icon = RtIcons.Share,
            onClick = {
                scope.launch {
                    val f = ShareFormat.entries[format]
                    val bmp = withContext(Dispatchers.Default) { render(ctx, world, f) }
                    ShareImages.share(ctx, bmp, "$name-${f.name.lowercase()}")
                }
            },
            modifier = Modifier.fillMaxWidth().testTag("share_button"),
        )
    }
}
