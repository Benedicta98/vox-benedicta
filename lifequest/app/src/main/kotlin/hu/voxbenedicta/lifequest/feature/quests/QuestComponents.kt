package hu.voxbenedicta.lifequest.feature.quests

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.lifequest.LifeState
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.habit.Availability
import hu.voxbenedicta.lifequest.domain.habit.HabitMilestones
import hu.voxbenedicta.lifequest.domain.habit.Schedule
import hu.voxbenedicta.lifequest.domain.model.QuantityUnit
import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.domain.model.XpPartKind
import hu.voxbenedicta.lifequest.navigation.LocalCompleter
import hu.voxbenedicta.lifequest.ui.components.HexBadge
import hu.voxbenedicta.lifequest.ui.components.LayeredCard
import hu.voxbenedicta.lifequest.ui.components.Pill
import hu.voxbenedicta.lifequest.ui.theme.IconCatalog
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.ui.theme.color
import hu.voxbenedicta.lifequest.ui.theme.labelRes
import hu.voxbenedicta.lifequest.ui.quest.momentPop
import androidx.compose.foundation.layout.Box
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.geometry.Offset

@Composable
fun unitText(unit: QuantityUnit, custom: String, amount: Double? = null): String = when {
    unit == QuantityUnit.CUSTOM -> custom
    unit == QuantityUnit.NONE -> ""
    amount == 1.0 -> stringResource(singularRes(unit) ?: unit.labelRes)
    else -> stringResource(unit.labelRes)
}

/** English needs "1 bar" vs "2 bars"; Hungarian keeps the singular after numbers anyway. */
private fun singularRes(unit: QuantityUnit): Int? = when (unit) {
    QuantityUnit.MINUTES -> R.string.unit_minutes_one
    QuantityUnit.REPS -> R.string.unit_reps_one
    QuantityUnit.PAGES -> R.string.unit_pages_one
    QuantityUnit.WORDS -> R.string.unit_words_one
    QuantityUnit.BARS -> R.string.unit_bars_one
    QuantityUnit.GLASSES -> R.string.unit_glasses_one
    QuantityUnit.PIECES -> R.string.unit_pieces_one
    else -> null
}

/** 3, 0.5, 0.05 — up to two decimals, in the device's number format. */
fun fmtAmount(d: Double): String =
    if (d == Math.floor(d) && kotlin.math.abs(d) < 1e15) d.toLong().toString() else java.text.DecimalFormat("0.##").format(d)

/** "4 ütem", a custom label, or the plain tier name. */
@Composable
fun tierText(q: Quest, tier: Tier): String {
    val spec = q.tiers.of(tier)
    if (spec.label.isNotBlank()) return spec.label
    val a = spec.amount ?: return stringResource(tier.labelRes)
    val u = unitText(q.unit, q.customUnit, a)
    return if (u.isBlank()) fmtAmount(a) else "${fmtAmount(a)} $u"
}

@Composable
fun xpPartLabel(kind: XpPartKind): String = stringResource(
    when (kind) {
        XpPartKind.TIER -> R.string.xp_part_tier
        XpPartKind.QUANTITY -> R.string.xp_part_quantity
        XpPartKind.DIFFICULTY -> R.string.xp_part_difficulty
        XpPartKind.QUICK_BASE -> R.string.xp_part_quick
        XpPartKind.QUICK_TIME -> R.string.xp_part_time
        XpPartKind.MILESTONE -> R.string.xp_part_milestone
        XpPartKind.PROJECT_COMPLETE -> R.string.xp_part_project
        XpPartKind.EXTERNAL -> R.string.xp_part_external
        XpPartKind.MINIMUM -> R.string.xp_part_minimum
    },
)

/**
 * A quest as a card. The three size buttons log in one tap (mini is full-value progress);
 * a long press on a size lets you enter the real amount for a partial completion.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun QuestCard(quest: Quest, state: LifeState, onOpen: () -> Unit, modifier: Modifier = Modifier, compact: Boolean = false) {
    val c = Rt.colors
    val branch = quest.branchId?.let { state.branchById[it] }
    val stats = state.completions(quest.id)
    val availability = Schedule.availability(quest, stats, state.today)
    val color = branch?.let { c.branchColor(it.hue) } ?: c.gold
    // 4.0: the card plays the micro-moment of its own log (done, chain, great effort, ascend).
    val moment = hu.voxbenedicta.lifequest.ui.quest.rememberQuestMoment(quest.id)
    val badgeAt = remember { floatArrayOf(Float.NaN, Float.NaN) }
    Box(modifier.fillMaxWidth()) {
    LayeredCard(Modifier.fillMaxWidth(), accent = color, onClick = onOpen, contentPadding = PaddingValues(14.dp), elevation = if (compact) 2.dp else 6.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            HexBadge(
                IconCatalog.of(quest.iconKey), color, size = 42.dp, dim = availability == Availability.COMPLETED,
                modifier = Modifier
                    .onGloballyPositioned { val p = it.boundsInRoot().center; badgeAt[0] = p.x; badgeAt[1] = p.y }
                    .momentPop(moment),
            )
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(quest.title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 2, overflow = TextOverflow.Ellipsis)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(stringResource(quest.kind.labelRes), style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
                    branch?.let { Text("· ${it.name}", style = MaterialTheme.typography.labelSmall, color = c.textTertiary, maxLines = 1) }
                    if (quest.isHabit) {
                        val next = HabitMilestones.next(stats.total)
                        Text(
                            if (next != null) stringResource(R.string.habit_count_next, stats.total, next) else stringResource(R.string.habit_count, stats.total),
                            style = MaterialTheme.typography.labelSmall, color = c.teal,
                        )
                        Schedule.weeklyTarget(quest.frequency)?.let { target ->
                            Text(stringResource(R.string.week_progress, stats.thisWeek.coerceAtMost(99), target), style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
                        }
                    }
                }
            }
            if (availability == Availability.DONE_FOR_NOW || availability == Availability.COMPLETED) {
                Icon(Icons.Rounded.CheckCircle, stringResource(R.string.done_today), tint = c.stateStable, modifier = Modifier.size(24.dp))
            } else if (availability == Availability.RESTING) {
                Pill(stringResource(R.string.resting), c.textTertiary)
            }
        }
        if (availability != Availability.COMPLETED) {
            Spacer(Modifier.height(10.dp))
            TierButtons(quest)
        }
    }
    hu.voxbenedicta.lifequest.ui.quest.QuestMomentGlow(
        moment, badge = { if (badgeAt[0].isNaN()) Offset.Unspecified else Offset(badgeAt[0], badgeAt[1]) }, accent = color,
        modifier = Modifier.matchParentSize(),
    )
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun TierButtons(quest: Quest, modifier: Modifier = Modifier, onLogged: () -> Unit = {}) {
    val c = Rt.colors
    val completer = LocalCompleter.current
    val repo = LocalAppContainer.current.repo
    var amountFor by remember { mutableStateOf<Tier?>(null) }
    Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Tier.entries.forEach { tier ->
            val xp = repo.previewXp(quest, tier, null).total
            val col = tier.color()
            val label = tierText(quest, tier)
            val desc = stringResource(R.string.log_tier_desc, label, xp)
            val at = remember { floatArrayOf(Float.NaN, Float.NaN) }
            Column(
                Modifier.weight(1f).clip(RoundedCornerShape(14.dp)).background(col.copy(alpha = 0.12f))
                    .border(1.dp, col.copy(alpha = 0.55f), RoundedCornerShape(14.dp))
                    .onGloballyPositioned { val p = it.boundsInRoot().center; at[0] = p.x; at[1] = p.y }
                    .combinedClickable(
                        role = Role.Button,
                        onClick = {
                            // 4.0: light flies from this button into the "+XP" ribbon.
                            if (!at[0].isNaN()) hu.voxbenedicta.lifequest.ui.celebration.XpFlights.fromBars(listOf(Offset(at[0], at[1])), col)
                            completer.complete(quest.id, tier); onLogged()
                        },
                        onLongClick = { amountFor = tier },
                    )
                    .semantics { contentDescription = desc }
                    .defaultMinSize(minHeight = 48.dp).padding(horizontal = 4.dp, vertical = 6.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                hu.voxbenedicta.lifequest.ui.components.FitText(label, MaterialTheme.typography.labelMedium, c.textPrimary, maxLines = 2, textAlign = TextAlign.Center)
                Text("+$xp XP", style = MaterialTheme.typography.labelSmall, color = col)
            }
        }
    }
    amountFor?.let { tier ->
        AmountDialog(
            quest, tier,
            onDismiss = { amountFor = null },
            onConfirm = { amount -> amountFor = null; completer.complete(quest.id, tier, amount); onLogged() },
        )
    }
}

/** Partial / custom amount: "planned 200 words, wrote 60" — still counts, no penalty. */
@Composable
fun AmountDialog(quest: Quest, tier: Tier, onDismiss: () -> Unit, onConfirm: (Double?) -> Unit) {
    val repo = LocalAppContainer.current.repo
    var text by remember { mutableStateOf(quest.tiers.of(tier).amount?.let { fmtAmount(it) } ?: "") }
    val amount = text.replace(',', '.').toDoubleOrNull()
    val xp = repo.previewXp(quest, tier, amount)
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.amount_title)) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(stringResource(R.string.amount_text), style = MaterialTheme.typography.bodySmall)
                OutlinedTextField(
                    text, { text = it.filter { ch -> ch.isDigit() || ch == '.' || ch == ',' }.take(8) },
                    label = { Text(unitText(quest.unit, quest.customUnit).ifBlank { stringResource(R.string.amount_label) }) },
                    singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                )
                hu.voxbenedicta.lifequest.ui.components.XpBreakdownRow(xp.parts, xp.total, { xpPartLabel(it) })
            }
        },
        confirmButton = { TextButton(onClick = { onConfirm(amount) }) { Text(stringResource(R.string.action_log)) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.cancel)) } },
    )
}
