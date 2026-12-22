package hu.voxbenedicta.repertoire.feature.journey

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.irz.ProjectStatus
import hu.voxbenedicta.repertoire.feature.projects.SideLights
import hu.voxbenedicta.repertoire.feature.work.rememberWorks
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.celebration.LevelCrest
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.MedallionIcon
import hu.voxbenedicta.repertoire.ui.components.RelicPanel
import hu.voxbenedicta.repertoire.ui.components.ScreenTitle
import hu.voxbenedicta.repertoire.ui.components.SectionHeader
import hu.voxbenedicta.repertoire.ui.components.XpBar
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.cosmos.TrackParallax
import hu.voxbenedicta.repertoire.ui.irz.color
import hu.voxbenedicta.repertoire.ui.irz.labelRes
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.formatDate

/** The musician's own path: what has grown on the four sides, what is being made, what was found. */
@Composable
fun JourneyScreen(navigator: Navigator) {
    val container = LocalAppContainer.current
    val c = Rt.colors
    val overview by container.overview.collectAsStateWithLifecycle()
    val data by container.irzData.collectAsStateWithLifecycle()
    val works = rememberWorks()
    val list = rememberLazyListState()
    TrackParallax(list)
    val explored = remember(works) { works.sortedByDescending { w -> hu.voxbenedicta.repertoire.domain.irz.Perspective.entries.sumOf { w.map.light(it).toDouble() } } }
    val found = remember(data.activities) { data.activities.filter { it.discovery.isNotBlank() }.sortedByDescending { it.at }.take(5) }
    val titles = remember(overview.pieces) { overview.pieces.associate { it.id to it.title } }
    val active = data.projects.count { it.status == ProjectStatus.ACTIVE }

    LazyColumn(Modifier.fillMaxSize().testTag("journey"), state = list, contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { ScreenTitle(stringResource(R.string.nav_journey), eyebrow = stringResource(R.string.journey_eyebrow), contentPadding = PaddingValues(start = 4.dp, top = 12.dp, bottom = 4.dp)) }
        item {
            RelicPanel(Modifier.fillMaxWidth(), accent = c.gold) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    LevelCrest(overview.level.level, size = 84.dp)
                    Spacer(Modifier.width(16.dp))
                    Column(Modifier.weight(1f)) {
                        Text(stringResource(R.string.journey_level, overview.level.level), style = MaterialTheme.typography.titleLarge, color = c.textPrimary)
                        XpBar(overview.level.fraction, Modifier.fillMaxWidth().padding(vertical = 8.dp))
                        Text(stringResource(R.string.journey_xp, overview.totalXp.toInt()), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                    }
                }
            }
        }
        item { PathRow(RtIcons.Compass, c.gold, stringResource(R.string.projects_title), if (active > 0) pluralStringResource(R.plurals.journey_projects, active, active) else stringResource(R.string.journey_projects_none), "journey_projects") { navigator.projects() } }
        item { PathRow(RtIcons.Quill, c.violet, stringResource(R.string.quests_title), stringResource(R.string.journey_quests), "journey_quests") { navigator.quests() } }
        item { PathRow(RtIcons.Crest, c.gold, stringResource(R.string.nav_trophies), stringResource(R.string.trophies_eyebrow, overview.pieces.count { it.stats.isFullyLearned }, overview.unlocked.count { it.key.startsWith("ach:") }), "nav_trophies") { navigator.trophies() } }
        item { PathRow(RtIcons.Astrolabe, c.teal, stringResource(R.string.nav_stats), stringResource(R.string.journey_stats), "nav_stats") { navigator.stats() } }
        item { PathRow(RtIcons.Score, c.teal, stringResource(R.string.portal_chronicle), stringResource(R.string.portal_chronicle_text), "journey_chronicle") { navigator.chronicle() } }

        if (explored.isNotEmpty()) item { SectionHeader(stringResource(R.string.journey_sides), modifier = Modifier.padding(top = 8.dp)) }
        items(explored, key = { "w${it.id}" }) { w ->
            Row(Modifier.fillMaxWidth().clickable(role = Role.Button) { navigator.openPiece(w.id) }.heightIn(min = 52.dp).padding(horizontal = 4.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(w.piece.title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(w.piece.composer, style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 1)
                }
                SideLights(w.map)
            }
        }
        if (found.isNotEmpty()) item { SectionHeader(stringResource(R.string.work_discoveries), modifier = Modifier.padding(top = 8.dp)) }
        items(found, key = { "d${it.id}" }) { a ->
            LayeredCard(Modifier.fillMaxWidth(), accent = a.kind.perspective.color(c), onClick = a.pieceId?.let { id -> { navigator.openPiece(id) } }) {
                Text(a.discovery, style = MaterialTheme.typography.bodyLarge, color = c.textPrimary)
                Text(listOfNotNull(a.pieceId?.let { titles[it] }, stringResource(a.kind.labelRes), formatDate(a.epochDay)).joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = c.textTertiary, modifier = Modifier.padding(top = 4.dp))
            }
        }
    }
}

@Composable
private fun PathRow(icon: ImageVector, color: Color, title: String, text: String, tag: String, onClick: () -> Unit) {
    val c = Rt.colors
    LayeredCard(Modifier.fillMaxWidth().testTag(tag), accent = color, onClick = onClick, contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            MedallionIcon(icon, color, size = 42.dp)
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                Text(text, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
            }
            Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, null, tint = c.textTertiary, modifier = Modifier.size(22.dp))
        }
    }
}
