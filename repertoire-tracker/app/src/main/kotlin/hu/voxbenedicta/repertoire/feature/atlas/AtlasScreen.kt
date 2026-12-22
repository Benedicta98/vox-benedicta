package hu.voxbenedicta.repertoire.feature.atlas

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.background
import kotlinx.coroutines.withContext
import kotlinx.coroutines.Dispatchers
import androidx.compose.runtime.produceState
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.irz.AtlasLayout
import hu.voxbenedicta.repertoire.domain.irz.Knowledge
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeNet
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeState
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeType
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.feature.work.KnowledgeSheet
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.EmptyState
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.OrnateTabRow
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.components.ScreenTitle
import hu.voxbenedicta.repertoire.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.cosmos.heroFlare
import hu.voxbenedicta.repertoire.ui.irz.color
import hu.voxbenedicta.repertoire.ui.irz.icon
import hu.voxbenedicta.repertoire.ui.irz.labelRes
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.universe.ExplorerCamera
import hu.voxbenedicta.repertoire.ui.universe.ULens
import hu.voxbenedicta.repertoire.ui.universe.explorerGestures
import kotlinx.coroutines.launch
import kotlin.math.hypot
import kotlin.math.sin

/** The network of musical ideas: how what was met in one work lives on in others and in own music. */
@Composable
fun AtlasScreen(navigator: Navigator) {
    val container = LocalAppContainer.current
    val c = Rt.colors
    val data by container.irzData.collectAsStateWithLifecycle()
    val overview by container.overview.collectAsStateWithLifecycle()
    val net = data.net
    var tab by rememberSaveable { mutableStateOf(0) }
    var type by rememberSaveable { mutableStateOf<KnowledgeType?>(null) }
    var selected by rememberSaveable { mutableStateOf<Long?>(null) }
    var adding by remember { mutableStateOf(false) }
    val types = remember(net) { net.knowledge.map { it.type }.distinct().sortedBy { it.ordinal } }

    Column(Modifier.fillMaxSize().statusBarsPadding()) {
        ScreenTitle(stringResource(R.string.nav_atlas), eyebrow = stringResource(R.string.atlas_eyebrow)) {
            IconCircleButton(Icons.Rounded.Add, stringResource(R.string.idea_new), { adding = true }, Modifier.testTag("atlas_add"))
        }
        if (data.loaded && net.knowledge.isEmpty()) {
            Box(Modifier.fillMaxSize().padding(16.dp), contentAlignment = Alignment.Center) {
                EmptyState(RtIcons.Constellation, stringResource(R.string.atlas_empty_title), stringResource(R.string.atlas_empty_text)) {
                    GlowButton(stringResource(R.string.idea_new), { adding = true }, Modifier.testTag("atlas_first"), icon = Icons.Rounded.Add)
                }
            }
        } else if (data.loaded) {
            OrnateTabRow(listOf(stringResource(R.string.atlas_map), stringResource(R.string.atlas_list)), tab, { tab = it }, Modifier.padding(horizontal = 16.dp))
            if (types.size > 1) LazyRow(contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                item { RtChip(stringResource(R.string.filter_all), type == null, { type = null }) }
                items(types) { t -> RtChip(stringResource(t.labelRes), type == t, { type = if (type == t) null else t }, color = t.color(c), icon = t.icon) }
            }
            if (tab == 0) AtlasMap(net, overview.pieces, type, selected, { selected = it }, navigator, Modifier.weight(1f)) else {
                val shown = net.knowledge.filter { type == null || it.type == type }.sortedWith(compareByDescending<Knowledge> { net.linksOf(it.id).size }.thenBy { it.name })
                LazyColumn(Modifier.weight(1f).testTag("atlas_list"), contentPadding = PaddingValues(16.dp, 8.dp, 16.dp, 24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(shown, key = { it.id }) { k -> IdeaCard(k, net, Modifier.testTag("atlas_idea_${k.id}")) { navigator.idea(k.id) } }
                }
            }
        }
    }
    if (adding) KnowledgeSheet(null, null, null, { adding = false }) { selected = it }
}

@Composable
internal fun IdeaCard(k: Knowledge, net: KnowledgeNet, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val c = Rt.colors
    val color = k.type.color(c)
    val works = net.worksOf(k.id).size
    LayeredCard(modifier.fillMaxWidth(), accent = color, onClick = onClick) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            StateGlyph(net.state(k.id), color)
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(k.name, style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                if (k.pattern.isNotBlank()) Text(k.pattern, style = MaterialTheme.typography.bodyMedium, color = color)
                Text(
                    listOfNotNull(stringResource(k.type.labelRes), stringResource(net.state(k.id).labelRes), if (works > 0) pluralStringResource(R.plurals.atlas_works, works, works) else null).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall, color = c.textSecondary,
                )
            }
        }
    }
}

/** Met: a ring. Recognised: a ring with a core. Applied: a star. Connected: a flaring star. */
@Composable
internal fun StateGlyph(state: KnowledgeState, color: Color, modifier: Modifier = Modifier) {
    Canvas(modifier.size(34.dp)) { ideaStar(center, size.minDimension * 0.2f, state, color, 1f) }
}

private fun DrawScope.ideaStar(at: Offset, r: Float, state: KnowledgeState, color: Color, light: Float) {
    when (state) {
        KnowledgeState.MET -> drawCircle(color.copy(alpha = 0.85f), r, at, style = Stroke(maxOf(1.2f, r * 0.22f)))
        KnowledgeState.RECOGNISED -> { drawCircle(color.copy(alpha = 0.85f), r, at, style = Stroke(maxOf(1.2f, r * 0.2f))); drawCircle(color, r * 0.45f, at) }
        KnowledgeState.APPLIED -> heroFlare(at, r * 0.8f, color, 0.75f * light)
        KnowledgeState.CONNECTED -> { drawCircle(Brush.radialGradient(listOf(color.copy(alpha = 0.45f * light), Color.Transparent), at, r * 3f), r * 3f, at); heroFlare(at, r * 1.15f, color, light) }
    }
}

@Composable
private fun AtlasMap(net: KnowledgeNet, pieces: List<Piece>, type: KnowledgeType?, selected: Long?, onSelect: (Long?) -> Unit, navigator: Navigator, modifier: Modifier) {
    val c = Rt.colors
    val fx = Rt.fx
    val clock = LocalCosmicClock.current
    val measurer = rememberTextMeasurer(256)
    val scope = rememberCoroutineScope()
    // The map lies aslant: the works stand on its plane, the ideas float above them.
    val cam = remember { ExplorerCamera(rest = 0.5f) }
    // With hundreds of ideas the layout takes a moment: the sky is ready first, the stars arrive in it.
    val layout by produceState(AtlasLayout.EMPTY, net, pieces) { value = withContext(Dispatchers.Default) { AtlasLayout.of(net, pieces.map { it.id }) } }
    val spread = remember(net) { net.knowledge.associate { it.id to net.worksOf(it.id).size } }
    val byId = remember(pieces) { pieces.associateBy { it.id } }
    var work by remember { mutableStateOf<Long?>(null) }
    val text = pluralStringResource(R.plurals.atlas_a11y, net.knowledge.size, net.knowledge.size)
    val label = MaterialTheme.typography.labelMedium.merge(TextStyle(textAlign = TextAlign.Center))
    val lens = remember { ULens() }
    // The more works an idea lives in, the higher it floats above the map.
    val heights = remember(layout) { FloatArray(layout.ideas.size) { i -> layout.radius * (0.07f + 0.045f * minOf(5, spread[layout.ideas[i].id] ?: 0)) } }
    val states = remember(net) { net.knowledge.associate { it.id to net.state(it.id) } }

    Column(modifier.fillMaxWidth()) {
    Box(Modifier.weight(1f).fillMaxWidth()) {
        Canvas(
            Modifier.fillMaxSize().explorerGestures(cam, orbit = true).testTag("atlas_map").semantics { contentDescription = text }
                .pointerInput(layout) {
                    detectTapGestures(
                        onDoubleTap = { p ->
                            val camera = cam.camera(size.width.toFloat(), size.height.toFloat(), layout.radius)
                            val to = camera.toWorld(p, size.width.toFloat(), size.height.toFloat())
                            scope.launch { if (cam.zoom < 2f) cam.flyTo(to.x, to.y, cam.scale * 2.2f, fx.motion) else cam.flyTo(0f, 0f, cam.fitScale, fx.motion, lean = cam.rest) }
                        },
                        onTap = { p ->
                            val camera = cam.camera(size.width.toFloat(), size.height.toFloat(), layout.radius)
                            lens.aim(camera, size.width.toFloat(), size.height.toFloat())
                            fun far(x: Float, y: Float, z: Float): Float { lens.project(x, y, z); return hypot(p.x - lens.px, p.y - lens.py) }
                            val reach = 30.dp.toPx()
                            val idea = layout.ideas.indices.minByOrNull { i -> far(layout.ideas[i].x, layout.ideas[i].y, heights[i]) }?.takeIf { i -> far(layout.ideas[i].x, layout.ideas[i].y, heights[i]) < reach }?.let { layout.ideas[it] }
                            val near = layout.works.minByOrNull { far(it.x, it.y, 0f) }?.takeIf { far(it.x, it.y, 0f) < reach * 1.3f }
                            onSelect(idea?.id)
                            work = if (idea == null) near?.id else null
                        },
                    )
                },
        ) {
            val camera = cam.camera(size.width, size.height, layout.radius)
            lens.aim(camera, size.width, size.height)
            fun at(x: Float, y: Float, z: Float = 0f): Offset { lens.project(x, y, z); return Offset(lens.px, lens.py) }
            val flat = kotlin.math.cos(camera.pitch)
            val zoom = cam.zoom
            val t = if (fx.motion) clock.time.value else 0f
            /** Where an idea floats now: it breathes a little. */
            fun height(i: Int) = heights[i] + if (fx.motion) layout.radius * 0.01f * sin(t * 0.6f + i * 1.9f) else 0f
            val order = HashMap<Long, Int>(layout.ideas.size * 2).also { m -> layout.ideas.forEachIndexed { i, n -> m[n.id] = i } }
            val focus = selected?.let { id -> net.linksOf(id).mapNotNull { it.pieceId }.toSet() }
            fun lit(id: Long): Boolean = (type == null || net.find(id)?.type == type) && (selected == null || id == selected || net.relations.any { (it.parentId == id && it.childId == selected) || (it.childId == id && it.parentId == selected) }) && (work == null || net.linksOf(id).any { it.pieceId == work })

            // Threads from every idea to the works it lives in; the more it was used, the warmer.
            for ((i, n) in layout.ideas.withIndex()) {
                val k = net.find(n.id) ?: continue
                val on = lit(n.id)
                val color = k.type.color(c)
                // Its place on the map, straight below it.
                val foot = at(n.x, n.y)
                val a = at(n.x, n.y, height(i))
                val pool = 7.dp.toPx() * lens.k
                drawOval(color.copy(alpha = if (on) 0.2f else 0.05f), Offset(foot.x - pool, foot.y - pool * flat), androidx.compose.ui.geometry.Size(pool * 2, pool * 2 * flat))
                drawLine(Brush.linearGradient(listOf(color.copy(alpha = if (on) 0.5f else 0.08f), color.copy(alpha = 0.04f)), a, foot), a, foot, 1.dp.toPx())
                for (l in net.linksOf(n.id)) {
                    val w = l.pieceId?.let { layout.work(it) } ?: continue
                    val b = at(w.x, w.y)
                    val mid = (a + b) / 2f + Offset(-(b.y - a.y), b.x - a.x) * 0.08f
                    val path = Path().apply { moveTo(a.x, a.y); quadraticTo(mid.x, mid.y, b.x, b.y) }
                    val used = l.role.ordinal
                    drawPath(path, color.copy(alpha = if (on) 0.22f + 0.2f * used else 0.05f), style = Stroke((0.8f + 0.5f * used).dp.toPx(), cap = StrokeCap.Round))
                }
            }
            // One idea growing out of another.
            for (r in net.relations) {
                val a = layout.idea(r.parentId)?.let { at(it.x, it.y, height(order.getValue(it.id))) } ?: continue
                val b = layout.idea(r.childId)?.let { at(it.x, it.y, height(order.getValue(it.id))) } ?: continue
                val on = lit(r.parentId) && lit(r.childId)
                drawLine(c.gold.copy(alpha = if (on) 0.7f else 0.08f), a, b, 1.4.dp.toPx(), StrokeCap.Round, PathEffect.dashPathEffect(floatArrayOf(5.dp.toPx(), 6.dp.toPx()), if (fx.motion) -t * 9f else 0f))
            }
            // The works: small constellations of their own on the horizon.
            for (n in layout.works) {
                val p = byId[n.id] ?: continue
                val on = (focus == null || n.id in focus) && (work == null || work == n.id)
                val o = at(n.x, n.y)
                val r = (15.dp.toPx() * zoom.coerceIn(0.8f, 1.8f)) * lens.k
                drawCircle(Brush.radialGradient(listOf(c.gold.copy(alpha = if (on) 0.4f else 0.08f), Color.Transparent), o, r * 2f), r * 2f, o)
                // A round dais lying on the map, one ring slowly turning into view around it.
                fun dais(k: Float, lift: Float, color: Color, style: androidx.compose.ui.graphics.drawscope.DrawStyle) =
                    drawOval(color, Offset(o.x - r * k, o.y - lift - r * k * flat), androidx.compose.ui.geometry.Size(r * k * 2, r * k * 2 * flat), style = style)
                val rise = r * 0.32f * (1f - flat).coerceIn(0f, 0.6f) * 2f
                dais(1f, 0f, c.gold.copy(alpha = if (on) 0.45f else 0.1f), androidx.compose.ui.graphics.drawscope.Fill)
                dais(1f, rise, c.backgroundDeep.copy(alpha = 0.92f), androidx.compose.ui.graphics.drawscope.Fill)
                dais(1f, rise, c.gold.copy(alpha = if (on) 0.9f else 0.2f), Stroke(1.2.dp.toPx()))
                dais(1.3f + 0.06f * sin(t * 0.8f + o.x), 0f, c.gold.copy(alpha = if (on) 0.3f else 0.06f), Stroke(0.8.dp.toPx()))
                heroFlare(o.copy(y = o.y - rise), r * 0.34f, c.gold, if (on) 0.9f else 0.2f)
                val m = measurer.measure(p.title, label.copy(color = c.textSecondary, fontSize = 11.sp), TextOverflow.Ellipsis, maxLines = 2, constraints = androidx.compose.ui.unit.Constraints(maxWidth = (110.dp * fontScale.coerceIn(1f, 1.5f)).roundToPx()))
                val tx = (o.x - m.size.width / 2f).coerceIn(4f, maxOf(4f, size.width - m.size.width - 4f))
                // The names stand outside the circle, away from the ideas.
                if (on) drawText(m, topLeft = Offset(tx, if (n.y < 0) o.y - r - 3.dp.toPx() - m.size.height else o.y + r + 3.dp.toPx()))
            }
            // The ideas.
            for ((i, n) in layout.ideas.withIndex()) {
                val k = net.find(n.id) ?: continue
                val o = at(n.x, n.y, height(i))
                if (o.x < -80 || o.y < -80 || o.x > size.width + 80 || o.y > size.height + 80) continue
                val on = lit(n.id)
                val r = (7f + minOf(4, spread[n.id] ?: 0)).dp.toPx() * zoom.coerceIn(0.75f, 1.6f) * lens.k
                val light = if (!on) 0.15f else 0.86f + 0.14f * sin(t * 1.3f + i * 1.7f)
                ideaStar(o, r, states[n.id] ?: KnowledgeState.MET, k.type.color(c).copy(alpha = if (on) 1f else 0.2f), light)
                if (n.id == selected) drawCircle(c.textPrimary, r * 1.9f, o, style = Stroke(1.2.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 4.dp.toPx()), t * 6f)))
                if (on && (layout.ideas.size <= 14 || zoom > 1.6f || n.id == selected)) {
                    val m = measurer.measure(k.name, label.copy(color = c.textPrimary, fontSize = 12.sp), TextOverflow.Ellipsis, maxLines = 2, constraints = androidx.compose.ui.unit.Constraints(maxWidth = (120.dp * fontScale.coerceIn(1f, 1.5f)).roundToPx()))
                    drawText(m, topLeft = Offset(o.x - m.size.width / 2f, o.y + r * 1.3f + 2.dp.toPx()))
                }
            }
        }
        Column(Modifier.align(Alignment.BottomCenter).padding(12.dp)) {
            val k = selected?.let { net.find(it) }
            AnimatedVisibility(k != null, enter = fadeIn(), exit = fadeOut()) { if (k != null) IdeaCard(k, net, Modifier.testTag("atlas_selected")) { navigator.idea(k.id) } }
            val p = work?.let { byId[it] }
            if (k == null && p != null) LayeredCard(Modifier.fillMaxWidth(), accent = c.gold, onClick = { navigator.openPiece(p.id) }) {
                Text(p.composer, style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                Text(p.title, style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                Text(net.ofWork(p.id).joinToString(", ") { it.name }, style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
        }
    }
    Text(stringResource(R.string.atlas_hint), style = MaterialTheme.typography.bodySmall, color = c.textTertiary, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp))
    }
}
