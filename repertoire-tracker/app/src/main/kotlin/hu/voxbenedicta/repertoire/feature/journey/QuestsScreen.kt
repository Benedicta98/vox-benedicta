package hu.voxbenedicta.repertoire.feature.journey

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.irz.CreationKind
import hu.voxbenedicta.repertoire.domain.irz.Perspective
import hu.voxbenedicta.repertoire.domain.irz.Quest
import hu.voxbenedicta.repertoire.domain.irz.QuestTemplate
import hu.voxbenedicta.repertoire.domain.irz.Quests
import hu.voxbenedicta.repertoire.feature.work.CreationSheet
import hu.voxbenedicta.repertoire.feature.work.DeskArgs
import hu.voxbenedicta.repertoire.feature.work.RecordSheet
import hu.voxbenedicta.repertoire.feature.work.WorkScope
import hu.voxbenedicta.repertoire.feature.work.rememberWorks
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.EmptyState
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.components.SectionHeader
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.irz.QuietNote
import hu.voxbenedicta.repertoire.ui.irz.color
import hu.voxbenedicta.repertoire.ui.irz.icon
import hu.voxbenedicta.repertoire.ui.irz.labelRes
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.formatDate

/** Creative invitations made from the musician's own repertoire. They wait; they never run out. */
@Composable
fun QuestsScreen(navigator: Navigator) {
    val container = LocalAppContainer.current
    val c = Rt.colors
    val data by container.irzData.collectAsStateWithLifecycle()
    val overview by container.overview.collectAsStateWithLifecycle()
    val works = rememberWorks()
    var round by rememberSaveable { mutableIntStateOf(0) }
    var record by remember { mutableStateOf<Quest?>(null) }
    var write by remember { mutableStateOf<Quest?>(null) }
    val done = remember(data.creations) { data.creations.mapNotNull { it.questKey }.toSet() }
    val pool = remember(works, done) { Quests.pool(works.map { it.weaveWork() }, data.net, done) }
    // The page stays through the week, so an idea can ripen.
    val page = remember(pool, round) { Quests.pick(pool, overview.todayDate.toEpochDay() / 7, round) }

    Column(Modifier.fillMaxSize()) {
        DetailTopBar(stringResource(R.string.quests_title), { navigator.back() })
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).testTag("quests").padding(16.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            QuietNote(stringResource(R.string.quests_text))
            if (data.loaded && page.isEmpty()) EmptyState(RtIcons.Quill, stringResource(R.string.quests_empty_title), stringResource(R.string.quests_empty_text))
            page.forEach { q ->
                val w = works.firstOrNull { it.id == q.pieceId } ?: return@forEach
                val side = if (q.template.kind == CreationKind.IMPROVISATION) Perspective.IMPROVISE else Perspective.COMPOSE
                LayeredCard(Modifier.fillMaxWidth().testTag("quest_${q.template.name}"), accent = side.color(c)) {
                    Row(verticalAlignment = Alignment.Top) {
                        Icon(side.icon, null, tint = side.color(c), modifier = Modifier.size(24.dp))
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(questText(q, w, works), style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                            Text(w.piece.composer + ": " + w.piece.title, style = MaterialTheme.typography.bodySmall, color = c.textSecondary, modifier = Modifier.padding(top = 4.dp, bottom = 10.dp))
                        }
                    }
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        RtChip(stringResource(R.string.quest_record), false, { record = q }, icon = Icons.Rounded.Mic, color = Perspective.IMPROVISE.color(c))
                        RtChip(stringResource(R.string.quest_write), false, { write = q }, Modifier.testTag("quest_write_${q.template.name}"), icon = RtIcons.Quill, color = Perspective.COMPOSE.color(c))
                        RtChip(stringResource(R.string.quest_place), false, { navigator.desk(q.pieceId, place(q, w)) }, icon = RtIcons.Score)
                    }
                }
            }
            if (pool.size > page.size) GhostButton(stringResource(R.string.quests_more), { round++ }, Modifier.fillMaxWidth().testTag("quests_more"), compact = true)
            val answered = data.creations.filter { it.questKey != null }.sortedByDescending { it.createdAt }
            if (answered.isNotEmpty()) {
                SectionHeader(stringResource(R.string.quests_answered))
                answered.take(12).forEach { k ->
                    LayeredCard(Modifier.fillMaxWidth(), onClick = k.pieceId?.let { id -> { navigator.openSide(id, if (k.kind == CreationKind.IMPROVISATION) Perspective.IMPROVISE else Perspective.COMPOSE) } }) {
                        Text(k.title, style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                        Text(stringResource(k.kind.labelRes) + " · " + formatDate(k.epochDay), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                    }
                }
            }
        }
    }
    record?.let { q -> RecordSheet(works.firstOrNull { it.id == q.pieceId }, { record = null }, own = q.template.kind, levelId = q.levelId, ideaId = q.knowledgeId, questKey = q.key) }
    write?.let { q -> CreationSheet(works.firstOrNull { it.id == q.pieceId }, null, { write = null }, kind = q.template.kind, ideas = listOfNotNull(q.knowledgeId), questKey = q.key) }
}

private fun place(q: Quest, w: WorkScope): DeskArgs {
    val section = w.sections.firstOrNull { it.id == q.sectionId }
    val link = q.knowledgeId?.let { k -> w.data.net.linksOf(k).firstOrNull { it.pieceId == w.id && it.startBar != null } }
    val range = section?.bars ?: link?.let { l -> l.startBar!!..(l.endBar ?: l.startBar!!) } ?: q.bar?.let { it..it }
    return DeskArgs(materialId = q.levelId?.let { w.scoreOf(it)?.id }, range = range, knowledgeId = q.knowledgeId, sectionId = q.sectionId, levelId = q.levelId)
}

@Composable
private fun questText(q: Quest, w: WorkScope, works: List<WorkScope>): String {
    val idea = q.knowledgeId?.let { w.data.net.find(it)?.name }.orEmpty()
    val section = w.sections.firstOrNull { it.id == q.sectionId }?.name.orEmpty()
    return when (q.template) {
        QuestTemplate.CONTINUE_IDEA -> stringResource(R.string.quest_continue_idea, idea)
        QuestTemplate.IDEA_IN_NEW_KEY -> stringResource(R.string.quest_new_key, idea)
        QuestTemplate.MEET_TWO_WORKS -> stringResource(R.string.quest_meet, works.firstOrNull { it.id == q.secondPieceId }?.piece?.title.orEmpty(), idea)
        QuestTemplate.COUNTERSUBJECT -> stringResource(R.string.quest_countersubject, idea)
        QuestTemplate.OWN_CADENCE -> stringResource(R.string.quest_cadence, idea)
        QuestTemplate.DRESS_THE_SKELETON -> stringResource(R.string.quest_dress, w.levels.firstOrNull { it.id == q.levelId }?.name.orEmpty())
        QuestTemplate.OTHER_CHARACTER -> stringResource(R.string.quest_character, section)
        QuestTemplate.ANSWER_SECTION -> stringResource(R.string.quest_answer, section)
        QuestTemplate.ONE_BAR_SEED -> stringResource(R.string.quest_seed, (q.bar ?: 0) + 1)
    }
}
