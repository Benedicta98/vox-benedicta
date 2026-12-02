package hu.voxbenedicta.repertoire.feature.musicdiscovery

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.CloudOff
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RangeSlider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryAction
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryFilter
import hu.voxbenedicta.repertoire.domain.discovery.DiscoverySearchResult
import hu.voxbenedicta.repertoire.domain.discovery.Genre
import hu.voxbenedicta.repertoire.domain.discovery.Instrumentation
import hu.voxbenedicta.repertoire.domain.discovery.OnlineStatus
import hu.voxbenedicta.repertoire.domain.discovery.Popularity
import hu.voxbenedicta.repertoire.domain.discovery.WorkRecommendation
import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.ui.components.EmptyState
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.discovery.AstrolabeGlyph
import hu.voxbenedicta.repertoire.ui.discovery.DiscoveryWorkRow
import hu.voxbenedicta.repertoire.ui.discovery.SourcesNote
import hu.voxbenedicta.repertoire.ui.discovery.color
import hu.voxbenedicta.repertoire.ui.discovery.discoveryLabel
import hu.voxbenedicta.repertoire.ui.discovery.eraColor
import hu.voxbenedicta.repertoire.ui.discovery.label
import hu.voxbenedicta.repertoire.ui.discovery.relicPanel
import hu.voxbenedicta.repertoire.ui.discovery.tone
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import kotlin.math.roundToInt

/** Genres shown before "More": the organist's everyday forms. */
private val COMMON_GENRES = listOf(
    Genre.PRELUDE_FUGUE, Genre.CHORALE_PRELUDE, Genre.TOCCATA, Genre.FANTASIA, Genre.TRIO_SONATA, Genre.SONATA,
    Genre.VARIATIONS, Genre.PASSACAGLIA, Genre.SYMPHONY, Genre.CHARACTER_PIECE, Genre.PASTORALE, Genre.MARCH,
)

private val ERAS = Era.entries.filter { it != Era.OTHER }

internal fun LazyListScope.searchContent(
    filter: DiscoveryFilter,
    onFilter: (DiscoveryFilter) -> Unit,
    live: Boolean,
    onLive: (Boolean) -> Unit,
    onlineAllowed: Boolean,
    result: DiscoverySearchResult?,
    searching: Boolean,
    feedback: Map<String, DiscoveryAction>,
    inRepertoire: Set<String>,
    onOpen: (WorkRecommendation) -> Unit,
) {
    item(key = "search-controls") {
        SearchControls(filter, onFilter, live, onLive, onlineAllowed, Modifier.padding(horizontal = 16.dp))
    }
    item(key = "search-status") {
        SearchStatus(result, searching, live, onlineAllowed, Modifier.padding(horizontal = 20.dp, vertical = 10.dp))
    }
    val works = result?.results.orEmpty()
    if (result != null && works.isEmpty() && !searching) {
        item(key = "search-empty") {
            EmptyState(
                RtIcons.Compass, stringResource(R.string.md_no_results_title), stringResource(R.string.md_no_results_text),
                Modifier.padding(horizontal = 16.dp),
                action = if (filter != DiscoveryFilter()) ({ GhostButton(stringResource(R.string.md_clear_filters), { onFilter(DiscoveryFilter()) }) }) else null,
            )
        }
    }
    items(works, key = { "r:" + it.work.key }) { rec ->
        DiscoveryWorkRow(
            rec, feedback[rec.work.key], rec.work.key in inRepertoire, onClick = { onOpen(rec) },
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 5.dp),
        )
    }
    item(key = "search-sources") { SourcesNote(Modifier.padding(horizontal = 20.dp, vertical = 16.dp)) }
}

@Composable
private fun SearchControls(
    filter: DiscoveryFilter,
    onFilter: (DiscoveryFilter) -> Unit,
    live: Boolean,
    onLive: (Boolean) -> Unit,
    onlineAllowed: Boolean,
    modifier: Modifier = Modifier,
) {
    val c = Rt.colors
    var moreGenres by rememberSaveable { mutableStateOf(false) }
    Column(modifier.fillMaxWidth()) {
        // The query.
        Row(
            Modifier.fillMaxWidth().heightIn(min = 52.dp).relicPanel(corner = 12.dp, emphasis = 0.8f).padding(start = 14.dp, end = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(Icons.Rounded.Search, null, tint = c.gold, modifier = Modifier.size(20.dp))
            Spacer(Modifier.width(10.dp))
            Box(Modifier.weight(1f).padding(vertical = 14.dp)) {
                if (filter.query.isEmpty()) Text(stringResource(R.string.md_search_hint), style = MaterialTheme.typography.bodyLarge, color = c.textTertiary, maxLines = 1)
                BasicTextField(
                    value = filter.query,
                    onValueChange = { onFilter(filter.copy(query = it)) },
                    singleLine = true,
                    textStyle = MaterialTheme.typography.bodyLarge.copy(color = c.textPrimary),
                    cursorBrush = SolidColor(c.gold),
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                    modifier = Modifier.fillMaxWidth().testTag("searchField"),
                )
            }
            if (filter.query.isNotEmpty()) {
                IconCircleButton(Icons.Rounded.Close, stringResource(R.string.md_clear), { onFilter(filter.copy(query = "")) }, size = 40.dp, filled = false, tint = c.textSecondary)
            }
        }
        Spacer(Modifier.height(14.dp))
        FilterGroup(stringResource(R.string.md_filter_era)) {
            ERAS.forEach { e ->
                RtChip(stringResource(e.discoveryLabel), e in filter.eras, { onFilter(filter.copy(eras = filter.eras.toggle(e))) }, color = eraColor(e).let { c.tone(it) })
            }
        }
        FilterGroup(stringResource(R.string.md_filter_instrument)) {
            Instrumentation.entries.filter { it != Instrumentation.OTHER }.forEach { i ->
                RtChip(stringResource(i.label), i in filter.instruments, { onFilter(filter.copy(instruments = filter.instruments.toggle(i))) }, Modifier.testTag("instr:${i.name}"))
            }
        }
        FilterGroup(stringResource(R.string.md_filter_genre)) {
            val genres = if (moreGenres) Genre.entries else COMMON_GENRES + filter.genres.filter { it !in COMMON_GENRES }
            genres.forEach { g ->
                RtChip(stringResource(g.label), g in filter.genres, { onFilter(filter.copy(genres = filter.genres.toggle(g))) }, color = c.teal)
            }
            RtChip(stringResource(if (moreGenres) R.string.md_fewer_genres else R.string.md_more_genres), false, { moreGenres = !moreGenres }, color = c.textSecondary)
        }
        FilterGroup(stringResource(R.string.md_filter_popularity)) {
            Popularity.entries.forEach { p ->
                RtChip(stringResource(p.label), p in filter.popularity, { onFilter(filter.copy(popularity = filter.popularity.toggle(p))) }, color = p.color())
            }
        }
        // Difficulty range.
        Text(
            stringResource(R.string.md_filter_level, filter.minLevel, filter.maxLevel).uppercase(),
            style = EyebrowStyle, color = c.textSecondary, modifier = Modifier.padding(start = 4.dp, top = 4.dp),
        )
        RangeSlider(
            value = filter.minLevel.toFloat()..filter.maxLevel.toFloat(),
            onValueChange = { r -> onFilter(filter.copy(minLevel = r.start.roundToInt(), maxLevel = r.endInclusive.roundToInt())) },
            valueRange = 1f..15f,
            steps = 13,
            colors = SliderDefaults.colors(
                thumbColor = c.gold, activeTrackColor = c.gold, inactiveTrackColor = c.outline,
                activeTickColor = c.onAccent.copy(alpha = 0.4f), inactiveTickColor = c.textTertiary.copy(alpha = 0.4f),
            ),
            modifier = Modifier.testTag("levelRange"),
        )
        // IMSLP live.
        Row(
            Modifier.fillMaxWidth().relicPanel(accent = c.teal, corner = 12.dp, emphasis = 0.6f).padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(if (onlineAllowed) Icons.Rounded.Language else Icons.Rounded.CloudOff, null, tint = c.teal, modifier = Modifier.size(22.dp))
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.md_live_toggle), style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                Text(
                    stringResource(if (onlineAllowed) R.string.md_live_toggle_sub else R.string.md_live_disabled),
                    style = MaterialTheme.typography.bodySmall, color = c.textSecondary,
                )
            }
            Spacer(Modifier.width(8.dp))
            Switch(
                checked = live && onlineAllowed,
                onCheckedChange = onLive,
                enabled = onlineAllowed,
                colors = SwitchDefaults.colors(checkedThumbColor = c.onAccent, checkedTrackColor = c.teal, uncheckedTrackColor = c.surfaceHighest, uncheckedBorderColor = c.outlineStrong),
                modifier = Modifier.testTag("liveSwitch"),
            )
        }
    }
}

@Composable
private fun FilterGroup(title: String, chips: @Composable () -> Unit) {
    val c = Rt.colors
    Text(title.uppercase(), style = EyebrowStyle, color = c.textSecondary, modifier = Modifier.padding(start = 4.dp, bottom = 6.dp))
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) { chips() }
    Spacer(Modifier.height(12.dp))
}

@Composable
private fun SearchStatus(result: DiscoverySearchResult?, searching: Boolean, live: Boolean, onlineAllowed: Boolean, modifier: Modifier = Modifier) {
    val c = Rt.colors
    Row(modifier.fillMaxWidth().testTag("searchStatus"), verticalAlignment = Alignment.CenterVertically) {
        if (searching || result == null) {
            AstrolabeGlyph(Modifier.size(22.dp))
            Spacer(Modifier.width(10.dp))
            Text(stringResource(R.string.md_searching), style = MaterialTheme.typography.labelLarge, color = c.textSecondary)
            return@Row
        }
        Text(stringResource(R.string.md_works_count, result.results.size).uppercase(), style = EyebrowStyle, color = c.gold)
        val message = when (result.online) {
            OnlineStatus.OK -> stringResource(R.string.md_online_ok, result.liveCount) to c.teal
            OnlineStatus.OFFLINE -> stringResource(R.string.md_online_offline) to hu.voxbenedicta.repertoire.domain.discovery.Feasibility.MEDIUM.color()
            OnlineStatus.RATE_LIMITED -> stringResource(R.string.md_online_rate) to hu.voxbenedicta.repertoire.domain.discovery.Feasibility.MEDIUM.color()
            OnlineStatus.ERROR -> stringResource(R.string.md_online_error) to hu.voxbenedicta.repertoire.domain.discovery.Feasibility.LOW.color()
            OnlineStatus.DISABLED -> if (live && !onlineAllowed) stringResource(R.string.md_live_disabled) to c.textTertiary else null
            OnlineStatus.NOT_REQUESTED -> null
        }
        if (message != null) {
            Spacer(Modifier.width(10.dp))
            Text("· " + message.first, style = MaterialTheme.typography.labelMedium, color = message.second, maxLines = 2)
        }
    }
}

private fun <T> Set<T>.toggle(v: T): Set<T> = if (v in this) this - v else this + v
