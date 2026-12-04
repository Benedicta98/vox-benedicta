package hu.voxbenedicta.repertoire.feature.restpause

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.restpause.RpConfig
import hu.voxbenedicta.repertoire.domain.restpause.RpFormat
import hu.voxbenedicta.repertoire.domain.restpause.RpSlot
import hu.voxbenedicta.repertoire.domain.restpause.RpTemplate
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.RelicPanel
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.components.drawGem
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.theme.DetailTitleStyle
import hu.voxbenedicta.repertoire.ui.theme.NumeralStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt

/** Practice is warm gold, a micro-rest cool teal, the rest between pieces violet: the phase is legible at a glance. */
object RpPalette {
    @Composable fun practice(): Color = Rt.colors.gold
    @Composable fun rest(): Color = Rt.colors.teal
    @Composable fun pieceRest(): Color = Rt.colors.violet
}

@Composable
fun templateName(t: RpTemplate): String = when (t.builtIn) {
    "classic" -> stringResource(R.string.rp_tpl_classic)
    "short" -> stringResource(R.string.rp_tpl_short)
    "deep" -> stringResource(R.string.rp_tpl_deep)
    "even" -> stringResource(R.string.rp_tpl_even)
    else -> t.name
}

@Composable
fun slotName(slot: RpSlot): String = stringResource(
    when (slot) {
        RpSlot.MORNING -> R.string.rp_slot_morning
        RpSlot.AFTERNOON -> R.string.rp_slot_afternoon
        RpSlot.EVENING -> R.string.rp_slot_evening
    },
)

/** "5′ · 3′ · 2′  /  30″" */
fun shapeText(c: RpConfig): String = if (c.restLabel.isEmpty()) c.label else "${c.label}  ⁄  ${c.restLabel}"

/**
 * A block's shape as a strip: gold bars for practice (as long as they last), teal beads for
 * the micro-rests. [current] highlights a segment; [done] segments are filled.
 */
@Composable
fun ShapeStrip(config: RpConfig, modifier: Modifier = Modifier, height: Dp = 10.dp, done: Int = config.segments, current: Int? = null) {
    val gold = RpPalette.practice()
    val teal = RpPalette.rest()
    val track = Rt.colors.surfaceHighest
    val description = shapeText(config)
    Canvas(modifier.fillMaxWidth().height(height).semantics { contentDescription = description }) {
        val h = size.height
        val restW = h * 1.4f
        val gaps = config.rests.count { it > 0 }
        val totalPractice = config.practice.sum().toFloat().coerceAtLeast(1f)
        val avail = (size.width - gaps * restW).coerceAtLeast(size.width * 0.5f)
        var x = 0f
        config.practice.forEachIndexed { i, sec ->
            val w = (avail * sec / totalPractice).coerceAtLeast(h)
            val filled = i < done
            val col = if (filled || i == current) gold else track
            drawRoundRect(
                if (i == current) Brush.horizontalGradient(listOf(gold, gold.copy(alpha = 0.55f)), x, x + w) else Brush.linearGradient(listOf(col, col)),
                Offset(x, 0f), Size(w - h * 0.25f, h), CornerRadius(h / 2, h / 2),
                alpha = if (filled || i == current) 1f else 0.9f,
            )
            x += w
            val rest = config.rests.getOrNull(i) ?: 0
            if (i < config.practice.lastIndex && rest > 0) {
                drawCircle(teal, h * 0.32f, Offset(x + restW / 2 - h * 0.12f, h / 2), alpha = if (i < done - 1) 1f else 0.55f)
                x += restW
            }
        }
    }
}

/** A minute-and-second value with − / + (steps of [step] seconds). */
@Composable
fun TimeStepper(label: String, sec: Int, step: Int, min: Int, max: Int, color: Color, onChange: (Int) -> Unit, modifier: Modifier = Modifier, onRemove: (() -> Unit)? = null) {
    val c = Rt.colors
    Row(modifier.fillMaxWidth().padding(vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, modifier = Modifier.weight(1f), maxLines = 2)
        IconCircleButton(Icons.Rounded.Remove, stringResource(R.string.decrease), { onChange(stepDown(sec, step, min)) }, size = 34.dp, enabled = sec > min)
        Text(
            if (sec == 0) stringResource(R.string.rp_none) else RpFormat.short(sec),
            style = NumeralStyle, color = color,
            modifier = Modifier.widthIn(min = 64.dp).padding(horizontal = 6.dp),
            textAlign = androidx.compose.ui.text.style.TextAlign.Center,
        )
        IconCircleButton(RtIcons.Add, stringResource(R.string.increase), { onChange(stepUp(sec, step, max)) }, size = 34.dp, enabled = sec < max)
        if (onRemove != null) {
            Spacer(Modifier.width(6.dp))
            IconCircleButton(Icons.Rounded.Close, stringResource(R.string.rp_remove_segment), onRemove, size = 30.dp, filled = false)
        }
    }
}

/** Finer steps for short values, coarser for long ones. */
internal fun stepUp(sec: Int, step: Int, max: Int): Int {
    val s = if (step >= 30 && sec >= 600) 60 else step
    return ((sec / s + 1) * s).coerceAtMost(max)
}

internal fun stepDown(sec: Int, step: Int, min: Int): Int {
    val s = if (step >= 30 && sec > 600) 60 else step
    val down = if (sec % s == 0) sec - s else sec - sec % s
    return down.coerceAtLeast(min)
}

/** Five gems to rate 1–5; tapping the chosen one again clears it (everything is optional). */
@Composable
fun RatingRow(label: String, low: String, high: String, value: Int?, color: Color, onChange: (Int?) -> Unit, modifier: Modifier = Modifier, tag: String = "") {
    val c = Rt.colors
    Column(modifier.fillMaxWidth()) {
        Text(label, style = MaterialTheme.typography.labelLarge, color = c.textPrimary)
        // Gems across the whole width; the two ends' meaning under them (never squeezed, any text size).
        Row(Modifier.fillMaxWidth().padding(top = 2.dp), horizontalArrangement = Arrangement.SpaceBetween) {
            for (v in 1..5) {
                val chosen = value != null && v <= value
                val desc = "$label $v"
                Canvas(
                    Modifier.size(44.dp)
                        .selectable(selected = value == v, role = Role.RadioButton) { onChange(if (value == v) null else v) }
                        .semantics { contentDescription = desc }
                        .then(if (tag.isNotEmpty()) Modifier.testTag("${tag}_$v") else Modifier),
                ) {
                    val r = size.minDimension * 0.28f
                    drawGem(center, r, color, filled = chosen, alpha = if (chosen) 1f else 0.6f)
                }
            }
        }
        Row(Modifier.fillMaxWidth()) {
            Text(low, style = MaterialTheme.typography.labelSmall, color = c.textTertiary, modifier = Modifier.weight(1f), maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis)
            Spacer(Modifier.width(8.dp))
            Text(high, style = MaterialTheme.typography.labelSmall, color = c.textTertiary, modifier = Modifier.weight(1f), maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis, textAlign = androidx.compose.ui.text.style.TextAlign.End)
        }
    }
}

/**
 * Edits a block shape: any number of segments (up to 12), each with its own length, and a
 * micro-rest after each but the last (0 = straight on). Templates can be applied with a tap,
 * and the shape can be saved as a new template.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ConfigEditorDialog(
    title: String,
    initial: RpConfig,
    templates: List<RpTemplate>,
    onDismiss: () -> Unit,
    onSave: (RpConfig) -> Unit,
    onReset: (() -> Unit)? = null,
    onSaveTemplate: ((String, RpConfig) -> Unit)? = null,
    saveLabel: String = stringResource(R.string.rp_save_shape),
) {
    val c = Rt.colors
    var cfg by remember { mutableStateOf(initial.sanitized()) }
    var name by remember { mutableStateOf("") }
    var naming by remember { mutableStateOf(false) }
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        RelicPanel(Modifier.padding(horizontal = 16.dp).widthIn(max = 520.dp).heightIn(max = 720.dp).testTag("rp_editor"), accent = RpPalette.practice(), emphasis = 1.1f) {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                EyebrowLine(stringResource(R.string.rp_editor_eyebrow))
                Text(title, style = DetailTitleStyle, color = c.textPrimary, maxLines = 2)
                Spacer(Modifier.height(10.dp))
                ShapeStrip(cfg, height = 12.dp)
                Spacer(Modifier.height(4.dp))
                Text(
                    stringResource(R.string.rp_editor_total, RpFormat.short(cfg.plannedPracticeSec), RpFormat.short(cfg.plannedPracticeSec + cfg.plannedRestSec)),
                    style = MaterialTheme.typography.bodySmall, color = c.textTertiary,
                )
                if (templates.isNotEmpty()) {
                    Spacer(Modifier.height(10.dp))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        for (t in templates) RtChip(templateName(t), selected = cfg == t.config.sanitized(), onClick = { cfg = t.config.sanitized() })
                    }
                }
                Spacer(Modifier.height(10.dp))
                cfg.practice.forEachIndexed { i, sec ->
                    TimeStepper(
                        stringResource(R.string.rp_segment_n, i + 1), sec, step = 30, min = RpConfig.MIN_PRACTICE_SEC, max = RpConfig.MAX_PRACTICE_SEC,
                        color = RpPalette.practice(), onChange = { cfg = cfg.withPractice(i, it) },
                        onRemove = if (cfg.segments > 1) ({ cfg = cfg.removeSegment(i) }) else null,
                        modifier = Modifier.testTag("rp_seg_$i"),
                    )
                    if (i < cfg.practice.lastIndex) {
                        TimeStepper(
                            stringResource(R.string.rp_micro_rest), cfg.rests[i], step = 5, min = 0, max = RpConfig.MAX_REST_SEC,
                            color = RpPalette.rest(), onChange = { cfg = cfg.withRest(i, it) },
                            modifier = Modifier.padding(start = 18.dp).testTag("rp_rest_$i"),
                        )
                    }
                }
                if (cfg.segments < RpConfig.MAX_SEGMENTS) {
                    GhostButton(stringResource(R.string.rp_add_segment), onClick = { cfg = cfg.addSegment() }, icon = RtIcons.Add, compact = true, modifier = Modifier.padding(top = 6.dp).testTag("rp_add_segment"))
                }
                if (onSaveTemplate != null) {
                    Spacer(Modifier.height(10.dp))
                    if (naming) {
                        OutlinedTextField(
                            value = name, onValueChange = { name = it.take(40) },
                            label = { Text(stringResource(R.string.rp_template_name)) }, singleLine = true,
                            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                            modifier = Modifier.fillMaxWidth().testTag("rp_template_name"),
                        )
                        Spacer(Modifier.height(6.dp))
                        GhostButton(
                            stringResource(R.string.rp_save_template), onClick = { onSaveTemplate(name, cfg); naming = false; name = "" },
                            icon = RtIcons.Check, compact = true, color = c.gold,
                        )
                    } else {
                        GhostButton(stringResource(R.string.rp_save_as_template), onClick = { naming = true }, icon = RtIcons.Seal, compact = true, modifier = Modifier.testTag("rp_save_as_template"))
                    }
                }
                Spacer(Modifier.height(14.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (onReset != null) GhostButton(stringResource(R.string.rp_use_default), onClick = onReset, compact = true, modifier = Modifier.weight(1f))
                    GhostButton(stringResource(R.string.cancel), onClick = onDismiss, compact = true, modifier = Modifier.weight(1f))
                }
                Spacer(Modifier.height(10.dp))
                GlowButton(saveLabel, onClick = { onSave(cfg) }, icon = RtIcons.Check, modifier = Modifier.fillMaxWidth().testTag("rp_editor_save"))
            }
        }
    }
}
