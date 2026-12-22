package hu.voxbenedicta.repertoire.ui.irz

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.irz.DimensionReading
import hu.voxbenedicta.repertoire.domain.irz.EvidenceSource
import hu.voxbenedicta.repertoire.domain.irz.Material
import hu.voxbenedicta.repertoire.domain.irz.Stage
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.theme.Rt

/** "45. ütem" / "45–48. ütem" from 0-based bars. */
@Composable
fun barsText(r: IntRange): String = if (r.first == r.last) stringResource(R.string.bar_one, r.first + 1) else stringResource(R.string.bar_many, r.first + 1, r.last + 1)

/** The app's bottom sheet: a title, a scrolling body, safe over the keyboard. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun IrzSheet(title: String, onDismiss: () -> Unit, modifier: Modifier = Modifier, eyebrow: String? = null, text: String? = null, content: @Composable ColumnScope.() -> Unit) {
    val c = Rt.colors
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = c.surface) {
        Column(
            modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 20.dp).navigationBarsPadding().imePadding().testTag("irz_sheet"),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                eyebrow?.let { EyebrowLine(it) }
                Text(title, style = MaterialTheme.typography.headlineSmall, color = c.textPrimary)
                text?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = c.textSecondary) }
            }
            content()
        }
    }
}

@Composable
fun IrzField(value: String, onChange: (String) -> Unit, label: String, modifier: Modifier = Modifier, lines: Int = 1, placeholder: String? = null) {
    OutlinedTextField(
        value, onChange, modifier.fillMaxWidth(), label = { Text(label) }, singleLine = lines == 1, minLines = lines, maxLines = if (lines == 1) 1 else 8,
        placeholder = placeholder?.let { { Text(it, color = Rt.colors.textTertiary) } }, shape = RoundedCornerShape(14.dp),
    )
}

/** A quiet sentence where something will grow later: never a fake example. */
@Composable
fun QuietNote(text: String, modifier: Modifier = Modifier) {
    Text(text, style = MaterialTheme.typography.bodyMedium, color = Rt.colors.textTertiary, modifier = modifier)
}

/**
 * The four stages as a small ladder of lights. The look tells the source: filled = own view,
 * filled with a ring = recorded, hollow = estimate. Nothing at all = not explored yet.
 */
@Composable
fun StageLights(stage: Stage?, source: EvidenceSource?, color: Color, modifier: Modifier = Modifier, size: Dp = 9.dp) {
    val c = Rt.colors
    Canvas(modifier.size(width = size * 4 + 15.dp, height = size + 4.dp)) {
        val r = size.toPx() / 2
        for (i in 0 until 4) {
            val at = Offset(r + 2.dp.toPx() + i * (size.toPx() + 4.dp.toPx()), this.size.height / 2)
            val on = stage != null && i < stage.value
            when {
                on && source == EvidenceSource.ESTIMATE -> drawCircle(color.copy(alpha = 0.75f), r * 0.86f, at, style = Stroke(1.4.dp.toPx()))
                on -> {
                    drawCircle(color, if (source == EvidenceSource.RECORDED) r * 0.62f else r * 0.9f, at)
                    if (source == EvidenceSource.RECORDED) drawCircle(color, r * 1.1f, at, style = Stroke(1.2.dp.toPx()))
                }
                else -> drawCircle(c.outlineStrong.copy(alpha = 0.6f), r * 0.34f, at)
            }
        }
    }
}

/** One dimension with its strongest statement; the other sources stand beside it when they differ. */
@Composable
fun DimensionRow(r: DimensionReading, modifier: Modifier = Modifier, onClick: (() -> Unit)? = null) {
    val c = Rt.colors
    val color = r.dimension.color(c)
    val h = r.headline
    val state = h?.let { stringResource(it.stage.labelRes) } ?: stringResource(R.string.stage_unexplored)
    val source = h?.let { stringResource(it.source.labelRes) }
    val name = stringResource(r.dimension.labelRes)
    Row(
        modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier)
            .heightIn(min = 44.dp).padding(vertical = 6.dp, horizontal = 4.dp).semantics(mergeDescendants = true) { contentDescription = listOfNotNull(name, state, source).joinToString(", ") },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(name, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(
                listOfNotNull(state, source).joinToString(" · ") + if (r.disagreement) " · " + stringResource(R.string.dev_differ) else "",
                style = MaterialTheme.typography.bodySmall, color = if (h == null) c.textTertiary else c.textSecondary, maxLines = 2,
            )
        }
        Spacer(Modifier.width(10.dp))
        StageLights(h?.stage, h?.source, color)
    }
}

/** A material as a line of the shelf. */
@Composable
fun MaterialRow(m: Material, missing: Boolean, onOpen: () -> Unit, modifier: Modifier = Modifier, sub: String? = null, trailing: @Composable RowScope.() -> Unit = {}) {
    val c = Rt.colors
    val color = m.perspective?.color(c) ?: c.textSecondary
    Row(
        modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(c.surfaceRaised.copy(alpha = 0.7f)).border(1.dp, c.outline, RoundedCornerShape(14.dp))
            .clickable(role = Role.Button, onClick = onOpen).testTag("material_${m.id}").padding(start = 12.dp, end = 6.dp, top = 9.dp, bottom = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(38.dp).clip(CircleShape).background(color.copy(alpha = 0.16f)), contentAlignment = Alignment.Center) { Icon(m.format.icon, null, tint = color, modifier = Modifier.size(20.dp)) }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(m.title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(
                if (missing) stringResource(R.string.material_missing) else listOfNotNull(sub ?: stringResource(m.role.labelRes), m.facts(), m.source.takeIf { it.isNotBlank() }).joinToString(" · "),
                style = MaterialTheme.typography.bodySmall, color = if (missing) c.danger else c.textSecondary, maxLines = 2, overflow = TextOverflow.Ellipsis,
            )
        }
        trailing()
    }
}

/** Choose one of a few enum values as chips. */
@Composable
fun <T> ChipChoice(options: List<T>, selected: T?, label: @Composable (T) -> String, onSelect: (T) -> Unit, modifier: Modifier = Modifier, color: @Composable (T) -> Color = { Rt.colors.gold }, icon: ((T) -> ImageVector?)? = null, tag: String? = null) {
    FlowRow(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        options.forEachIndexed { i, o ->
            RtChip(label(o), o == selected, { onSelect(o) }, color = color(o), icon = icon?.invoke(o), modifier = if (tag != null) Modifier.testTag("${tag}_$i") else Modifier)
        }
    }
}
