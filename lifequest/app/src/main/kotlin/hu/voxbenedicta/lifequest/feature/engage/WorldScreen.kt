package hu.voxbenedicta.lifequest.feature.engage

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.lifequest.LifeState
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.engage.LifeCollections
import hu.voxbenedicta.lifequest.domain.model.ProjectStatus
import hu.voxbenedicta.lifequest.domain.model.SkillBranch
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.ui.components.DetailTopBar
import hu.voxbenedicta.lifequest.ui.components.EmptyState
import hu.voxbenedicta.lifequest.ui.components.FitText
import hu.voxbenedicta.lifequest.ui.components.LayeredCard
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.ui.theme.branchColor
import hu.voxbenedicta.lifequest.ui.theme.rarityColor
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin
import kotlin.random.Random

/** One star of a life area: a quest, as bright as the user's real completions make it. */
private data class Star(val questId: Long, val completions: Int, val x: Float, val y: Float)

private fun starsFor(branch: SkillBranch, state: LifeState): List<Star> {
    val quests = state.quests.filter { it.branchId == branch.id && !it.archived }.sortedBy { it.sortOrder }.take(14)
    val rnd = Random(branch.id * 7919 + 13)
    val p1 = rnd.nextFloat() * 6.28f
    val p2 = rnd.nextFloat() * 6.28f
    val n = quests.size
    return quests.mapIndexed { k, q ->
        val t = if (n <= 1) 0.5f else k / (n - 1f)
        val a = t * 2f * PI.toFloat() * 0.9f
        val x = 0.5f + 0.36f * sin(a * 1.2f + p1)
        val y = 0.5f + 0.34f * sin(a * 0.8f + p2) * cos(a * 0.35f) + (t - 0.5f) * 0.12f
        Star(q.id, state.progress.questCompletions[q.id] ?: 0, x.coerceIn(0.1f, 0.9f), y.coerceIn(0.1f, 0.9f))
    }
}

/**
 * A life area as a constellation: each quest is a star lit by its completions (its colour
 * follows the quest card's rarity), the area's glow grows with its level, and every
 * completed main quest adds a golden monument. Nothing ever dims back.
 */
@Composable
fun BranchConstellation(branch: SkillBranch, state: LifeState, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val col = c.branchColor(branch.hue)
    val stars = remember(branch.id, state.quests, state.progress) { starsFor(branch, state) }
    val level = state.progress.branchLevel(branch.id).level
    val monuments = state.projects.count { it.branchId == branch.id && it.status == ProjectStatus.COMPLETED }
    val twinkle = if (Rt.prefs.animations) {
        rememberInfiniteTransition(label = "twinkle").animateFloat(0f, 1f, infiniteRepeatable(tween(5200, easing = LinearEasing), RepeatMode.Restart), label = "twinkleT").value
    } else {
        0.25f
    }
    Canvas(modifier.semantics { contentDescription = branch.name }) {
        val w = size.width
        val h = size.height
        val unit = min(w, h)
        val glow = (0.1f + 0.03f * min(level, 20)).coerceAtMost(0.7f)
        drawCircle(Brush.radialGradient(listOf(col.copy(alpha = glow * c.glow + 0.04f), Color.Transparent), Offset(w / 2, h / 2), unit * 0.62f), unit * 0.62f, Offset(w / 2, h / 2))
        fun pos(s: Star) = Offset(s.x * w, s.y * h)
        for (k in 1 until stars.size) {
            val a = stars[k - 1]
            val b = stars[k]
            val lit = a.completions > 0 && b.completions > 0
            drawLine(if (lit) col.copy(alpha = 0.55f) else c.outlineStrong.copy(alpha = 0.5f), pos(a), pos(b), strokeWidth = (if (lit) 1.8f else 1f).dp.toPx(), cap = StrokeCap.Round)
        }
        stars.forEachIndexed { k, s ->
            val p = pos(s)
            val base = unit * 0.02f
            val rarity = LifeCollections.cardRarity(s.completions)
            if (rarity == null) {
                drawCircle(c.outlineStrong, base * 0.9f, p)
            } else {
                val sc = lerp(col, c.rarityColor(rarity), 0.55f)
                val tw = 0.75f + 0.25f * sin((twinkle + k * 0.137f) * 2f * PI.toFloat())
                val grow = 1f + rarity.ordinal * 0.22f
                drawCircle(Brush.radialGradient(listOf(sc.copy(alpha = 0.55f * tw * c.glow + 0.15f), Color.Transparent), p, base * 4.5f * grow), base * 4.5f * grow, p)
                drawCircle(sc, base * 1.1f * grow, p)
                drawCircle(Color.White.copy(alpha = 0.7f * tw), base * 0.45f, p)
            }
        }
        // Monuments for completed main quests, along the bottom edge.
        for (i in 0 until min(monuments, 5)) {
            val top = Offset(w * (0.5f + (i - (min(monuments, 5) - 1) / 2f) * 0.14f), h * 0.88f)
            val r = unit * 0.05f
            val star = Path().apply {
                for (j in 0 until 10) {
                    val a = -PI / 2 + j * PI / 5
                    val rr = if (j % 2 == 0) r else r * 0.45f
                    val q = Offset(top.x + (rr * cos(a)).toFloat(), top.y + (rr * sin(a)).toFloat())
                    if (j == 0) moveTo(q.x, q.y) else lineTo(q.x, q.y)
                }
                close()
            }
            drawCircle(Brush.radialGradient(listOf(c.gold.copy(alpha = 0.45f * c.glow + 0.1f), Color.Transparent), top, r * 2.6f), r * 2.6f, top)
            drawPath(star, Brush.linearGradient(listOf(Color.White, c.gold), Offset(top.x - r, top.y - r), Offset(top.x + r, top.y + r)))
        }
    }
}

/** The evolving world: every life area is a constellation that only ever grows. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun WorldScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val state by container.state.collectAsStateWithLifecycle()
    val branches = state.activeBranches
    val lit = state.quests.count { !it.archived && (state.progress.questCompletions[it.id] ?: 0) > 0 }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { DetailTopBar(stringResource(R.string.world_title), onBack = { navigator.back() }, subtitle = stringResource(R.string.world_summary, branches.size, lit)) }
        item { Text(stringResource(R.string.world_text), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, modifier = Modifier.padding(horizontal = 20.dp)) }
        if (branches.isNotEmpty()) {
            item {
                hu.voxbenedicta.lifequest.ui.components.GlowButton(
                    stringResource(R.string.universe_enter), onClick = navigator::universe,
                    icon = hu.voxbenedicta.lifequest.ui.cosmos.RtIcons.Aura,
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp).testTag("world_open_universe"),
                )
            }
        }
        if (branches.isEmpty()) {
            item { EmptyState(Icons.Rounded.Public, stringResource(R.string.world_empty_title), stringResource(R.string.world_empty_text), Modifier.padding(horizontal = 16.dp)) }
        }
        items(branches.chunked(2), key = { row -> row.joinToString { it.id.toString() } }) { row ->
            Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                row.forEach { b ->
                    LayeredCard(Modifier.weight(1f), onClick = { navigator.branch(b.id) }, contentPadding = PaddingValues(10.dp), elevation = 4.dp, accent = c.branchColor(b.hue)) {
                        BranchConstellation(b, state, Modifier.fillMaxWidth().aspectRatio(1f))
                        Spacer(Modifier.height(6.dp))
                        FitText(b.name, MaterialTheme.typography.labelLarge, c.textPrimary, maxLines = 2, minScale = 0.8f)
                        Text(stringResource(R.string.world_level, state.progress.branchLevel(b.id).level), style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
                    }
                }
                if (row.size == 1) Spacer(Modifier.weight(1f))
            }
        }
        if (branches.isNotEmpty()) {
            item {
                FlowRow(Modifier.padding(horizontal = 20.dp), horizontalArrangement = Arrangement.spacedBy(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    LegendDot(c.outlineStrong, stringResource(R.string.world_star_unlit))
                    hu.voxbenedicta.lifequest.domain.model.Rarity.entries.forEach { r -> LegendDot(c.rarityColor(r), stringResource(R.string.world_star_count, LifeCollections.CARD_THRESHOLDS[r.ordinal].first)) }
                    LegendDot(c.gold, stringResource(R.string.world_monument))
                }
            }
        }
    }
}

@Composable
private fun LegendDot(color: Color, label: String) {
    val c = Rt.colors
    Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
        Box(Modifier.size(9.dp).clip(CircleShape).background(color))
        Spacer(Modifier.width(5.dp))
        Text(label, style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
    }
}
