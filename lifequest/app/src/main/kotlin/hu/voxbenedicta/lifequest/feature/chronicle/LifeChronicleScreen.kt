package hu.voxbenedicta.lifequest.feature.chronicle

import androidx.compose.foundation.Canvas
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
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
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
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.chronicle.DayPart
import hu.voxbenedicta.lifequest.domain.chronicle.LifeChronicle
import hu.voxbenedicta.lifequest.domain.chronicle.LifePeriodSummary
import hu.voxbenedicta.lifequest.domain.chronicle.LifeRecord
import hu.voxbenedicta.lifequest.domain.chronicle.LifeRecordKind
import hu.voxbenedicta.lifequest.domain.chronicle.PeriodKind
import hu.voxbenedicta.lifequest.domain.model.SkillBranch
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.ui.components.DetailTopBar
import hu.voxbenedicta.lifequest.ui.components.EyebrowLine
import hu.voxbenedicta.lifequest.ui.components.GameBackground
import hu.voxbenedicta.lifequest.ui.components.GlowButton
import hu.voxbenedicta.lifequest.ui.components.MedallionIcon
import hu.voxbenedicta.lifequest.ui.components.MetalText
import hu.voxbenedicta.lifequest.ui.components.OrnateTabRow
import hu.voxbenedicta.lifequest.ui.components.RelicPanel
import hu.voxbenedicta.lifequest.ui.components.StatTile
import hu.voxbenedicta.lifequest.ui.cosmos.RtIcons
import hu.voxbenedicta.lifequest.ui.theme.DetailTitleStyle
import hu.voxbenedicta.lifequest.ui.theme.MonumentalStyle
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.util.ShareFormat
import hu.voxbenedicta.lifequest.util.ShareImages
import hu.voxbenedicta.lifequest.util.SharePrivacy
import hu.voxbenedicta.lifequest.util.formatDuration
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.time.format.TextStyle
import java.util.Locale

/** The life chronicle: months and years of documented life, records and highlight days. */
@Composable
fun LifeChronicleScreen(navigator: Navigator) {
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    val sleeps by container.repo.sleeps.collectAsStateWithLifecycle(emptyList())
    val today = state.today
    var tab by rememberSaveable { mutableIntStateOf(0) }
    var anchorDay by rememberSaveable { mutableLongStateOf(today.toEpochDay()) }
    val kind = if (tab == 1) PeriodKind.YEAR else PeriodKind.MONTH
    val zone = container.time.zone()
    val summary by produceState<LifePeriodSummary?>(null, tab, anchorDay, state.logs, sleeps) {
        value = null // never the previous period's numbers under a new title
        value = if (tab < 2) withContext(Dispatchers.Default) { LifeChronicle.summary(kind, LocalDate.ofEpochDay(anchorDay), state.logs, sleeps, state.unlocked, zone) } else null
    }
    val records by produceState<List<LifeRecord>?>(null, tab, state.logs) {
        if (tab == 2) value = withContext(Dispatchers.Default) { LifeChronicle.records(state.logs) }
    }
    val first = state.logs.minOfOrNull { it.epochDay }?.let { LocalDate.ofEpochDay(it) }
    GameBackground {
        Column(Modifier.fillMaxSize()) {
            DetailTopBar(stringResource(R.string.chron_title), onBack = { navigator.back() }, subtitle = stringResource(R.string.chron_eyebrow))
            Column(
                Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 32.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                OrnateTabRow(
                    listOf(stringResource(R.string.chron_month), stringResource(R.string.chron_year), stringResource(R.string.chron_records)),
                    tab, { tab = it }, Modifier.fillMaxWidth().testTag("chron_tabs"),
                )
                if (tab < 2) {
                    PeriodPicker(kind, LocalDate.ofEpochDay(anchorDay), first, today) { anchorDay = it.toEpochDay() }
                    summary?.let { SummaryView(it, state.branchById) }
                } else {
                    records?.let { RecordsView(it) }
                }
            }
        }
    }
}

@Composable
private fun PeriodPicker(kind: PeriodKind, anchor: LocalDate, first: LocalDate?, today: LocalDate, onChange: (LocalDate) -> Unit) {
    val c = Rt.colors
    val locale = Locale.getDefault()
    val title = if (kind == PeriodKind.MONTH) anchor.month.getDisplayName(TextStyle.FULL_STANDALONE, locale).replaceFirstChar { it.titlecase(locale) } + " " + anchor.year else anchor.year.toString()
    val prev = if (kind == PeriodKind.MONTH) anchor.minusMonths(1) else anchor.minusYears(1)
    val next = if (kind == PeriodKind.MONTH) anchor.plusMonths(1) else anchor.plusYears(1)
    val canPrev = first == null || (if (kind == PeriodKind.MONTH) prev.withDayOfMonth(1) >= first.withDayOfMonth(1) else prev.year >= first.year)
    val canNext = if (kind == PeriodKind.MONTH) next.withDayOfMonth(1) <= today.withDayOfMonth(1) else next.year <= today.year
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        TextButton(onClick = { onChange(prev) }, enabled = canPrev, modifier = Modifier.testTag("period_prev")) { Text("‹", fontSize = 30.sp, color = if (canPrev) c.gold else c.textTertiary) }
        MetalText(title, MonumentalStyle.copy(fontSize = 26.sp), Modifier.weight(1f).testTag("period_title"), textAlign = TextAlign.Center)
        TextButton(onClick = { onChange(next) }, enabled = canNext, modifier = Modifier.testTag("period_next")) { Text("›", fontSize = 30.sp, color = if (canNext) c.gold else c.textTertiary) }
    }
}

@Composable
private fun dayPartName(p: DayPart): String = stringResource(
    when (p) { DayPart.MORNING -> R.string.part_morning; DayPart.AFTERNOON -> R.string.part_afternoon; DayPart.EVENING -> R.string.part_evening; DayPart.NIGHT -> R.string.part_night },
)

@Composable
private fun SummaryView(s: LifePeriodSummary, branches: Map<Long, SkillBranch>) {
    val c = Rt.colors
    if (s.isEmpty) {
        RelicPanel(Modifier.fillMaxWidth()) { Text(stringResource(R.string.chron_empty), color = c.textSecondary, fontSize = 15.sp) }
        return
    }
    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        StatTile(s.xp.toString(), stringResource(R.string.chron_xp), Modifier.weight(1f).fillMaxHeight(), icon = RtIcons.Crest)
        StatTile(s.activeDays.toString(), stringResource(R.string.chron_active_days), Modifier.weight(1f).fillMaxHeight(), icon = RtIcons.Astrolabe)
    }
    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        StatTile(s.activities.toString(), stringResource(R.string.chron_activities), Modifier.weight(1f).fillMaxHeight(), accent = c.teal, icon = RtIcons.Compass)
        StatTile(s.restNights.toString(), stringResource(R.string.chron_rest_nights), Modifier.weight(1f).fillMaxHeight(), accent = c.violet, icon = RtIcons.Aura)
    }
    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        StatTile(formatDuration(s.focusSeconds), stringResource(R.string.chron_focus), Modifier.weight(1f).fillMaxHeight(), accent = c.teal)
        StatTile(s.mainQuestsCompleted.toString(), stringResource(R.string.chron_main_quests), Modifier.weight(1f).fillMaxHeight(), accent = c.gold)
        StatTile(s.achievements.toString(), stringResource(R.string.chron_achievements), Modifier.weight(1f).fillMaxHeight(), accent = c.violet)
    }
    if (s.realms.isNotEmpty()) {
        val max = s.realms.first().second.coerceAtLeast(1)
        RelicPanel(Modifier.fillMaxWidth().testTag("chron_realms")) {
            EyebrowLine(stringResource(R.string.chron_realms))
            Spacer(Modifier.height(10.dp))
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                s.realms.take(6).forEach { (id, xp) ->
                    val b = branches[id] ?: return@forEach
                    val col = c.branchColor(b.hue)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(b.name, color = c.textPrimary, fontSize = 14.sp, modifier = Modifier.width(120.dp), maxLines = 2)
                        Canvas(Modifier.weight(1f).height(10.dp)) {
                            drawRoundRect(c.outline.copy(alpha = 0.4f), cornerRadius = CornerRadius(5.dp.toPx()))
                            drawRoundRect(Brush.horizontalGradient(listOf(col.copy(alpha = 0.6f), col)), size = Size(size.width * xp / max, size.height), cornerRadius = CornerRadius(5.dp.toPx()))
                        }
                        Spacer(Modifier.width(8.dp))
                        Text("$xp XP", color = c.textSecondary, fontSize = 12.sp)
                    }
                }
            }
        }
    }
    if (s.kind == PeriodKind.YEAR && s.months.any { it > 0 }) {
        val locale = Locale.getDefault()
        val maxM = s.months.max().coerceAtLeast(1)
        RelicPanel(Modifier.fillMaxWidth().testTag("chron_months")) {
            EyebrowLine(stringResource(R.string.chron_months))
            Spacer(Modifier.height(10.dp))
            Canvas(Modifier.fillMaxWidth().height(110.dp).semantics { contentDescription = s.months.joinToString() }) {
                val gap = 5.dp.toPx()
                val bw = (size.width - gap * 11) / 12
                s.months.forEachIndexed { i, xp ->
                    val hgt = xp.toFloat() / maxM * size.height
                    drawRoundRect(c.outline.copy(alpha = 0.35f), Offset(i * (bw + gap), 0f), Size(bw, size.height), CornerRadius(3.dp.toPx()))
                    if (hgt > 0) drawRoundRect(Brush.verticalGradient(listOf(c.gold, c.goldDeep), size.height - hgt, size.height), Offset(i * (bw + gap), size.height - hgt), Size(bw, hgt), CornerRadius(3.dp.toPx()))
                }
            }
            Row(Modifier.fillMaxWidth().padding(top = 4.dp)) {
                (1..12).forEach { Text(java.time.Month.of(it).getDisplayName(TextStyle.NARROW_STANDALONE, locale), color = c.textTertiary, fontSize = 11.sp, modifier = Modifier.weight(1f), textAlign = TextAlign.Center) }
            }
        }
    }
    if (s.highlights.isNotEmpty()) {
        val fmt = DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM)
        RelicPanel(Modifier.fillMaxWidth().testTag("chron_highlights")) {
            EyebrowLine(stringResource(R.string.chron_highlights))
            Spacer(Modifier.height(10.dp))
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                s.highlights.forEach { d ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        MedallionIcon(RtIcons.Sparkle, c.gold, size = 36.dp)
                        Spacer(Modifier.width(10.dp))
                        Column(Modifier.weight(1f)) {
                            Text(LocalDate.ofEpochDay(d.epochDay).format(fmt) + " · ${d.xp} XP", color = c.gold, fontSize = 14.sp)
                            Text(d.titles.joinToString(" · "), color = c.textSecondary, fontSize = 13.sp, maxLines = 2)
                        }
                    }
                }
            }
        }
    }
    val locale = Locale.getDefault()
    val lines = listOfNotNull(
        s.busiestWeekday?.let { stringResource(R.string.chron_weekday, it.getDisplayName(TextStyle.FULL, locale)) },
        s.dayPart?.let { stringResource(R.string.chron_daypart, dayPartName(it)) },
        if (s.unwoundEvenings > 0) stringResource(R.string.chron_unwound, s.unwoundEvenings) else null,
        stringResource(if (s.kind == PeriodKind.MONTH) R.string.chron_prev_month else R.string.chron_prev_year, s.previousXp, s.previousActivities),
    )
    RelicPanel(Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) { lines.forEach { Text("✦  $it", color = c.textPrimary, fontSize = 15.sp, lineHeight = 21.sp) } }
    }
    SharePanel(s, branches)
}

@Composable
private fun recordLabel(k: LifeRecordKind): String = stringResource(
    when (k) {
        LifeRecordKind.BEST_DAY_XP -> R.string.lrec_best_day
        LifeRecordKind.BEST_WEEK_XP -> R.string.lrec_best_week
        LifeRecordKind.MOST_ACTIVE_DAYS_IN_MONTH -> R.string.lrec_active_days
        LifeRecordKind.LONGEST_FOCUS -> R.string.lrec_longest_focus
        LifeRecordKind.MOST_REALMS_IN_A_DAY -> R.string.lrec_realms_day
        LifeRecordKind.MOST_ACTIVITIES_IN_A_DAY -> R.string.lrec_activities_day
    },
)

@Composable
private fun recordValue(r: LifeRecord): String = when (r.kind) {
    LifeRecordKind.BEST_DAY_XP, LifeRecordKind.BEST_WEEK_XP -> "${r.value} XP"
    LifeRecordKind.LONGEST_FOCUS -> formatDuration(r.value)
    LifeRecordKind.MOST_ACTIVE_DAYS_IN_MONTH -> stringResource(R.string.lrec_days_value, r.value.toInt())
    LifeRecordKind.MOST_REALMS_IN_A_DAY, LifeRecordKind.MOST_ACTIVITIES_IN_A_DAY -> r.value.toString()
}

@Composable
private fun RecordsView(records: List<LifeRecord>) {
    val c = Rt.colors
    if (records.isEmpty()) {
        RelicPanel(Modifier.fillMaxWidth()) { Text(stringResource(R.string.chron_records_empty), color = c.textSecondary, fontSize = 15.sp) }
        return
    }
    val fmt = DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM)
    records.sortedBy { it.kind.ordinal }.forEach { r ->
        RelicPanel(Modifier.fillMaxWidth().testTag("lrec_${r.kind.name.lowercase()}"), contentPadding = androidx.compose.foundation.layout.PaddingValues(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                MedallionIcon(RtIcons.Crest, c.gold, size = 40.dp)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(recordLabel(r.kind), color = c.textSecondary, fontSize = 13.sp)
                    hu.voxbenedicta.lifequest.ui.components.FitText(recordValue(r), DetailTitleStyle, c.gold, maxLines = 1)
                    Text(LocalDate.ofEpochDay(r.epochDay).format(fmt), color = c.textTertiary, fontSize = 12.sp)
                }
            }
        }
    }
}

/** Share a period: the person decides what may be shown; nothing personal is on by default. */
@Composable
private fun SharePanel(s: LifePeriodSummary, branches: Map<Long, SkillBranch>) {
    val c = Rt.colors
    val ctx = LocalContext.current
    val world = Rt.world
    val scope = rememberCoroutineScope()
    var format by rememberSaveable { mutableIntStateOf(2) }
    var names by rememberSaveable { mutableStateOf(false) }
    var titles by rememberSaveable { mutableStateOf(false) }
    RelicPanel(Modifier.fillMaxWidth().testTag("share_panel"), accent = c.gold) {
        EyebrowLine(stringResource(R.string.share_life_chooser))
        Spacer(Modifier.height(6.dp))
        Text(stringResource(R.string.share_privacy_note), color = c.textTertiary, fontSize = 13.sp)
        Spacer(Modifier.height(6.dp))
        PrivacyToggle(stringResource(R.string.share_show_realms), names, "share_realms") { names = it }
        PrivacyToggle(stringResource(R.string.share_show_titles), titles, "share_titles") { titles = it }
        Spacer(Modifier.height(8.dp))
        OrnateTabRow(
            listOf(stringResource(R.string.share_fmt_square), stringResource(R.string.share_fmt_portrait), stringResource(R.string.share_fmt_story)),
            format, { format = it }, Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(12.dp))
        GlowButton(
            stringResource(R.string.share_life_action), icon = RtIcons.Share,
            onClick = {
                scope.launch {
                    val f = ShareFormat.entries[format]
                    val bmp = withContext(Dispatchers.Default) { ShareImages.lifeSummary(ctx, s, branches, world, f, SharePrivacy(names, titles), LocalDate.now()) }
                    ShareImages.share(ctx, bmp, "lifequest-${s.kind.name.lowercase()}-${s.start}-${f.name.lowercase()}")
                }
            },
            modifier = Modifier.fillMaxWidth().testTag("share_button"),
        )
    }
}

@Composable
private fun PrivacyToggle(label: String, value: Boolean, tag: String, onChange: (Boolean) -> Unit) {
    val c = Rt.colors
    Row(Modifier.fillMaxWidth().padding(vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, color = c.textPrimary, fontSize = 14.sp, modifier = Modifier.weight(1f))
        Switch(value, onChange, modifier = Modifier.testTag(tag))
    }
}
