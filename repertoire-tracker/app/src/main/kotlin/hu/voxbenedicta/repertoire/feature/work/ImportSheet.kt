package hu.voxbenedicta.repertoire.feature.work

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AttachFile
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.ContentPaste
import androidx.compose.material.icons.rounded.Layers
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.TextFields
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.Incoming
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.data.irz.ImportPlan
import hu.voxbenedicta.repertoire.data.irz.IrzImporter
import hu.voxbenedicta.repertoire.data.irz.PlanLevel
import hu.voxbenedicta.repertoire.data.irz.PlanMaterial
import hu.voxbenedicta.repertoire.domain.irz.IrzPrompt
import hu.voxbenedicta.repertoire.domain.irz.Material
import hu.voxbenedicta.repertoire.domain.irz.MaterialFormat
import hu.voxbenedicta.repertoire.domain.irz.MaterialRole
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.irz.ChipChoice
import hu.voxbenedicta.repertoire.ui.irz.IrzField
import hu.voxbenedicta.repertoire.ui.irz.IrzSheet
import hu.voxbenedicta.repertoire.ui.irz.QuietNote
import hu.voxbenedicta.repertoire.ui.irz.barsText
import hu.voxbenedicta.repertoire.ui.irz.color
import hu.voxbenedicta.repertoire.ui.irz.facts
import hu.voxbenedicta.repertoire.ui.irz.icon
import hu.voxbenedicta.repertoire.ui.irz.labelRes
import hu.voxbenedicta.repertoire.ui.theme.Rt
import kotlinx.coroutines.launch

private enum class ImportStep { CHOOSE, PASTE, LINK, REQUEST }

/**
 * Brings material to a work from anywhere: files, a ZIP, pasted text, a link, or an answer from
 * whatever AI system the musician uses. Nothing is attached before the list has been seen.
 */
@Composable
fun ImportSheet(work: WorkScope, onDismiss: () -> Unit, incoming: Incoming? = null, levelId: Long? = null, onDone: () -> Unit = {}) {
    val container = LocalAppContainer.current
    val context = LocalContext.current
    val c = Rt.colors
    val scope = rememberCoroutineScope()
    var step by rememberSaveable { mutableStateOf(ImportStep.CHOOSE) }
    var plan by remember { mutableStateOf<ImportPlan?>(null) }
    var busy by remember { mutableStateOf(false) }
    var kept by remember { mutableStateOf(false) }
    val target = IrzImporter.Target(work.id, work.piece.composer, work.piece.fullTitle, work.levels, work.materials)
    val pasteTitle = stringResource(R.string.import_pasted_title)

    fun analyse(block: suspend () -> ImportPlan) {
        busy = true
        scope.launch { plan = forLevel(block(), levelId, work); busy = false }
    }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris -> if (uris.isNotEmpty()) analyse { container.importer.analyse(uris, target) } }
    LaunchedEffect(incoming) {
        if (incoming != null) analyse { if (incoming.uris.isNotEmpty()) container.importer.analyse(incoming.uris, target) else container.importer.analyseText(incoming.text.orEmpty(), pasteTitle, target) }
    }
    // Leaving without accepting: the files taken in for the preview go away again.
    val current by androidx.compose.runtime.rememberUpdatedState(plan)
    DisposableEffect(Unit) { onDispose { val p = current; if (!kept && p != null) container.appScope.launch { container.importer.discard(p) } } }

    IrzSheet(stringResource(R.string.import_title), onDismiss, eyebrow = work.piece.title, text = if (plan == null) stringResource(R.string.import_text) else null) {
        val p = plan
        when {
            busy -> Box(Modifier.fillMaxWidth().heightIn(min = 140.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = c.gold) }
            p != null -> PlanPreview(work, p, onCancel = { container.appScope.launch { container.importer.discard(p) }; plan = null; if (incoming != null) onDismiss() }) { accepted ->
                kept = true
                container.appScope.launch {
                    container.importer.commit(accepted, work.id)
                    container.importer.discard(p) // what was left out of the list
                }
                onDone()
                onDismiss()
            }
            step == ImportStep.PASTE -> {
                var text by rememberSaveable { mutableStateOf("") }
                IrzField(text, { text = it }, stringResource(R.string.import_paste_field), Modifier.testTag("import_text"), lines = 6)
                GhostButton(stringResource(R.string.import_from_clipboard), {
                    val clip = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                    clip?.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(context)?.let { text = it.toString() }
                }, Modifier.fillMaxWidth(), icon = Icons.Rounded.ContentPaste, compact = true)
                GlowButton(stringResource(R.string.import_look), { analyse { container.importer.analyseText(text, pasteTitle, target) } }, Modifier.fillMaxWidth().testTag("import_analyse"), enabled = text.isNotBlank())
                GhostButton(stringResource(R.string.action_back), { step = ImportStep.CHOOSE }, Modifier.fillMaxWidth(), compact = true)
            }
            step == ImportStep.LINK -> LinkForm(work, levelId, { step = ImportStep.CHOOSE }) { onDone(); onDismiss() }
            step == ImportStep.REQUEST -> RequestForm(work, { step = ImportStep.CHOOSE }) { step = ImportStep.PASTE }
            else -> {
                WayCard(Icons.Rounded.AttachFile, stringResource(R.string.import_files), stringResource(R.string.import_files_text), c.gold, "import_files") { pick.launch(arrayOf("*/*")) }
                WayCard(Icons.Rounded.TextFields, stringResource(R.string.import_paste), stringResource(R.string.import_paste_text), c.teal, "import_paste") { step = ImportStep.PASTE }
                WayCard(Icons.Rounded.AutoAwesome, stringResource(R.string.import_request), stringResource(R.string.import_request_text), c.violet, "import_request") { step = ImportStep.REQUEST }
                WayCard(Icons.Rounded.Link, stringResource(R.string.import_link), stringResource(R.string.import_link_text), c.textSecondary, "import_link") { step = ImportStep.LINK }
            }
        }
    }
}

/** Scores brought for one level belong to it, whatever their file name says. */
private fun forLevel(plan: ImportPlan, levelId: Long?, work: WorkScope): ImportPlan {
    val level = work.levels.firstOrNull { it.id == levelId } ?: return plan
    if (plan.levels.any { it.existingId == null && !it.ref.startsWith("#") }) return plan // a package with its own levels
    val ref = "@${level.id}"
    return plan.copy(
        levels = listOf(PlanLevel(ref, level.name, existingId = level.id)),
        materials = plan.materials.map { m ->
            val score = m.format.readable || m.format == MaterialFormat.PDF || m.format == MaterialFormat.IMAGE
            m.copy(levelRef = ref, role = if (score && (m.role == MaterialRole.ORIGINAL_SCORE || m.role == MaterialRole.OTHER)) MaterialRole.LEVEL_SCORE else m.role)
        },
    )
}

@Composable
private fun WayCard(icon: ImageVector, title: String, text: String, color: Color, tag: String, onClick: () -> Unit) {
    val c = Rt.colors
    LayeredCard(Modifier.fillMaxWidth().testTag(tag), accent = color, onClick = onClick) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(icon, null, tint = color, modifier = Modifier.size(26.dp))
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                Text(text, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
            }
        }
    }
}

@Composable
private fun LinkForm(work: WorkScope, levelId: Long?, onBack: () -> Unit, onDone: () -> Unit) {
    val container = LocalAppContainer.current
    var url by rememberSaveable { mutableStateOf("") }
    var title by rememberSaveable { mutableStateOf("") }
    var role by rememberSaveable { mutableStateOf(MaterialRole.REFERENCE_RECORDING) }
    val address = url.trim().let { if (it.startsWith("http://") || it.startsWith("https://")) it else if (it.contains('.')) "https://$it" else "" }
    IrzField(url, { url = it }, stringResource(R.string.link_address))
    IrzField(title, { title = it }, stringResource(R.string.material_title))
    ChipChoice(MaterialRole.entries.filter { it != MaterialRole.OWN_RECORDING }, role, { stringResource(it.labelRes) }, { role = it }, color = { it.perspective?.color(Rt.colors) ?: Rt.colors.textSecondary })
    GlowButton(stringResource(R.string.action_save), {
        container.appScope.launch { container.irz.addMaterial(Material(pieceId = work.id, levelId = levelId, role = role, format = MaterialFormat.LINK, title = title.ifBlank { Uri.parse(address).host ?: address }, url = address)) }
        onDone()
    }, Modifier.fillMaxWidth(), enabled = address.isNotEmpty())
    GhostButton(stringResource(R.string.action_back), onBack, Modifier.fillMaxWidth(), compact = true)
}

/** Writes the request for any AI system. The app itself sends nothing anywhere. */
@Composable
private fun RequestForm(work: WorkScope, onBack: () -> Unit, onAnswer: () -> Unit) {
    val context = LocalContext.current
    var wish by rememberSaveable { mutableStateOf("") }
    val hungarian = stringResource(R.string.lang_code) == "hu"
    var copied by remember { mutableIntStateOf(0) }
    val prompt = remember(wish, work) { IrzPrompt.build(work.piece, work.sections, work.levels, wish, hungarian) }
    val ideas = listOf(R.string.request_levels, R.string.request_harmony, R.string.request_improvise, R.string.request_ear, R.string.request_interpret)
    IrzField(wish, { wish = it }, stringResource(R.string.request_wish), lines = 2)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        ideas.forEach { r ->
            val t = stringResource(r)
            hu.voxbenedicta.repertoire.ui.components.RtChip(t, wish.contains(t), { wish = if (wish.contains(t)) wish.replace(t, "").trim(' ', ',') else listOf(wish.trim(), t).filter { it.isNotEmpty() }.joinToString(", ") }, color = Rt.colors.violet)
        }
    }
    QuietNote(stringResource(R.string.request_note))
    GlowButton(stringResource(if (copied > 0) R.string.request_copied else R.string.request_copy), {
        (context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager)?.setPrimaryClip(ClipData.newPlainText("IRZ", prompt))
        copied++
    }, Modifier.fillMaxWidth().testTag("request_copy"), icon = Icons.Rounded.ContentCopy)
    GhostButton(stringResource(R.string.request_share), {
        runCatching { context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, prompt), null)) }
    }, Modifier.fillMaxWidth(), icon = RtIcons.Share, compact = true)
    GhostButton(stringResource(R.string.request_answer), onAnswer, Modifier.fillMaxWidth(), icon = Icons.Rounded.ContentPaste, compact = true)
    GhostButton(stringResource(R.string.action_back), onBack, Modifier.fillMaxWidth(), compact = true)
}

/** Everything the import found, each line with a tick; roles can be corrected in place. */
@Composable
private fun PlanPreview(work: WorkScope, plan: ImportPlan, onCancel: () -> Unit, onAccept: (ImportPlan) -> Unit) {
    val c = Rt.colors
    var materials by remember(plan) { mutableStateOf(plan.materials) }
    var takeMaterials by remember(plan) { mutableStateOf(plan.materials.indices.filter { !plan.materials[it].duplicate }.toSet()) }
    var takeSections by remember(plan) { mutableStateOf(plan.sections.indices.filter { plan.sections[it].endBar < work.piece.totalBars }.toSet()) }
    var takeKnowledge by remember(plan) { mutableStateOf(plan.knowledge.indices.toSet()) }
    var open by remember(plan) { mutableIntStateOf(-1) }

    plan.otherWork?.let { Text(stringResource(R.string.plan_other_work, it), style = MaterialTheme.typography.bodyMedium, color = c.danger) }
    if (plan.source.isNotBlank()) QuietNote(stringResource(R.string.plan_source, plan.source))
    if (plan.isEmpty) Text(stringResource(R.string.plan_empty), style = MaterialTheme.typography.bodyLarge, color = c.textSecondary)

    val levelsUsed = plan.levels
    if (levelsUsed.any { it.existingId == null }) {
        EyebrowLine(stringResource(R.string.plan_levels))
        levelsUsed.filter { it.existingId == null }.forEach { l ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Rounded.Layers, null, tint = c.violet, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(12.dp))
                Column {
                    Text(l.name, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                    if (l.description.isNotBlank()) Text(l.description, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                }
            }
        }
    }
    if (materials.isNotEmpty()) {
        EyebrowLine(stringResource(R.string.plan_materials))
        materials.forEachIndexed { i, m ->
            Tick(i in takeMaterials, { on -> takeMaterials = if (on) takeMaterials + i else takeMaterials - i }, onOpen = { open = if (open == i) -1 else i }, icon = m.format.icon, color = m.role.perspective?.color(c) ?: c.textSecondary) {
                Text(m.title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                val level = levelsUsed.firstOrNull { it.ref == m.levelRef }?.name
                Text(listOfNotNull(stringResource(m.role.labelRes), level, m.asMaterial().facts()).joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                when {
                    m.duplicate -> Text(stringResource(R.string.plan_duplicate), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
                    m.unreadable -> Text(stringResource(R.string.plan_unreadable), style = MaterialTheme.typography.bodySmall, color = c.danger)
                }
            }
            if (open == i) ChipChoice(MaterialRole.entries, m.role, { stringResource(it.labelRes) }, { r -> materials = materials.toMutableList().also { it[i] = m.copy(role = r, perspective = null) } }, color = { it.perspective?.color(c) ?: c.textSecondary })
        }
        QuietNote(stringResource(R.string.plan_roles_hint))
    }
    if (plan.sections.isNotEmpty()) {
        EyebrowLine(stringResource(R.string.plan_sections))
        plan.sections.forEachIndexed { i, s ->
            Tick(i in takeSections, { on -> takeSections = if (on) takeSections + i else takeSections - i }, enabled = s.endBar < work.piece.totalBars) {
                Text(s.name, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                Text(barsText(s.startBar..s.endBar), style = MaterialTheme.typography.bodySmall, color = if (s.endBar < work.piece.totalBars) c.textSecondary else c.danger)
            }
        }
    }
    if (plan.knowledge.isNotEmpty()) {
        EyebrowLine(stringResource(R.string.plan_ideas))
        plan.knowledge.forEachIndexed { i, k ->
            Tick(i in takeKnowledge, { on -> takeKnowledge = if (on) takeKnowledge + i else takeKnowledge - i }, icon = k.type.icon, color = k.type.color(c)) {
                Text(k.name, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                Text(listOf(stringResource(k.type.labelRes), k.pattern).filter { it.isNotBlank() }.joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
            }
        }
    }
    if (plan.problems.isNotEmpty()) {
        EyebrowLine(stringResource(R.string.plan_problems), color = c.danger)
        plan.problems.forEach { Text(it, style = MaterialTheme.typography.bodySmall, color = c.textSecondary) }
    }
    if (!plan.isEmpty) {
        GlowButton(stringResource(R.string.plan_accept), {
            onAccept(
                plan.copy(
                    materials = materials.filterIndexed { i, _ -> i in takeMaterials }, sections = plan.sections.filterIndexed { i, _ -> i in takeSections },
                    knowledge = plan.knowledge.filterIndexed { i, _ -> i in takeKnowledge }.map { k -> if ((k.endBar ?: k.startBar ?: 0) < work.piece.totalBars) k else k.copy(startBar = null, endBar = null) },
                    levels = plan.levels.filter { l -> !l.ref.startsWith("#") || materials.filterIndexed { i, _ -> i in takeMaterials }.any { it.levelRef == l.ref } },
                ),
            )
        }, Modifier.fillMaxWidth().testTag("plan_accept"), enabled = takeMaterials.isNotEmpty() || takeSections.isNotEmpty() || takeKnowledge.isNotEmpty() || plan.levels.any { it.existingId == null })
    }
    GhostButton(stringResource(R.string.cancel), onCancel, Modifier.fillMaxWidth(), compact = true)
}

private fun PlanMaterial.asMaterial() = Material(role = role, format = format, title = title, originalName = file?.originalName.orEmpty(), length = length, url = url)

@Composable
private fun Tick(on: Boolean, onChange: (Boolean) -> Unit, onOpen: (() -> Unit)? = null, icon: ImageVector? = null, color: Color = Rt.colors.teal, enabled: Boolean = true, content: @Composable () -> Unit) {
    val c = Rt.colors
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable(enabled = enabled) { if (onOpen != null) onOpen() else onChange(!on) }.padding(vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
        Checkbox(on, onChange, enabled = enabled, colors = CheckboxDefaults.colors(checkedColor = color, checkmarkColor = c.background, uncheckedColor = c.outlineStrong))
        if (icon != null) { Icon(icon, null, tint = color, modifier = Modifier.size(20.dp)); Spacer(Modifier.width(10.dp)) }
        Column(Modifier.weight(1f)) { content() }
    }
}
