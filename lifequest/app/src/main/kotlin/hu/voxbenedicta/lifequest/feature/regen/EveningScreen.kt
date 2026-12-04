package hu.voxbenedicta.lifequest.feature.regen

import android.app.Activity
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.model.BranchTemplate
import hu.voxbenedicta.lifequest.domain.regen.Regeneration
import hu.voxbenedicta.lifequest.domain.regen.SleepEntry
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.ui.components.DetailTopBar
import hu.voxbenedicta.lifequest.ui.components.EyebrowLine
import hu.voxbenedicta.lifequest.ui.components.FitText
import hu.voxbenedicta.lifequest.ui.components.GlowButton
import hu.voxbenedicta.lifequest.ui.components.RelicPanel
import hu.voxbenedicta.lifequest.ui.cosmos.CosmosBackdrop
import hu.voxbenedicta.lifequest.ui.cosmos.LocalCosmicClock
import hu.voxbenedicta.lifequest.ui.cosmos.LocalFx
import hu.voxbenedicta.lifequest.ui.cosmos.LocalWorld
import hu.voxbenedicta.lifequest.ui.cosmos.RtIcons
import hu.voxbenedicta.lifequest.ui.cosmos.Worlds
import hu.voxbenedicta.lifequest.ui.theme.DetailTitleStyle
import hu.voxbenedicta.lifequest.ui.theme.LocalRtColors
import hu.voxbenedicta.lifequest.ui.theme.MonumentalStyle
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.util.formatDuration
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import kotlin.random.Random

/**
 * The evening wind-down: low stimulation (the night observatory, no particles, no shimmer),
 * a gentle optional ritual, the constellation of documented rest — and a "Good night" that
 * ends the session instead of keeping the musician on the phone.
 */
@Composable
fun EveningScreen(navigator: Navigator) {
    // The evening wind-down is low-stimulus: no ambience.
    hu.voxbenedicta.lifequest.util.SilenceAmbience()
    val night = Worlds.MIDNIGHT_OBSERVATORY
    val fx = LocalFx.current
    CompositionLocalProvider(
        LocalWorld provides night,
        LocalRtColors provides night.dark,
        LocalFx provides fx.copy(particles = 0, shimmer = false, tilt = false, parallax = false),
    ) {
        EveningBody(navigator)
    }
}

@Composable
private fun EveningBody(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val state by container.state.collectAsStateWithLifecycle()
    val sleeps by container.repo.sleeps.collectAsStateWithLifecycle(emptyList())
    val rest = remember(sleeps) { Regeneration.status(sleeps) }
    var tomorrowPick by rememberSaveable { mutableStateOf(false) }
    var goodThing by rememberSaveable { mutableStateOf(false) }
    var breath by rememberSaveable { mutableStateOf(false) }
    var dim by rememberSaveable { mutableStateOf(false) }
    var breathing by remember { mutableStateOf(false) }
    var choosing by remember { mutableStateOf(false) }
    var said by rememberSaveable { mutableStateOf(false) }
    val tomorrow = state.today.toEpochDay() + 1
    val tomorrowQuest = state.settings.tomorrowQuestId?.takeIf { state.settings.tomorrowDay == tomorrow }?.let { state.questById[it] }
    val ritualDone = listOf(tomorrowQuest != null || tomorrowPick, goodThing, breath, dim).count { it }

    CosmosBackdrop(Modifier.fillMaxSize(), intensity = 0.6f) {
        if (said) {
            GoodNight(onDone = {
                // Close the app gently: the evening is meant to end the session.
                (context as? Activity)?.moveTaskToBack(true)
                navigator.back()
            })
            return@CosmosBackdrop
        }
        Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
            DetailTopBar(stringResource(R.string.evening_title), onBack = { navigator.back() }, subtitle = stringResource(R.string.evening_eyebrow))
            Column(
                Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 18.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                val doneToday = state.todayLogs.size
                Text(
                    if (doneToday > 0) stringResource(R.string.evening_today_some, doneToday) else stringResource(R.string.evening_today_none),
                    color = c.textPrimary, fontSize = 18.sp, lineHeight = 26.sp, modifier = Modifier.padding(top = 4.dp),
                )
                RelicPanel(Modifier.fillMaxWidth().testTag("evening_ritual"), accent = c.violet, emphasis = 0.8f, ornaments = false) {
                    EyebrowLine(stringResource(R.string.evening_ritual))
                    Spacer(Modifier.height(4.dp))
                    Text(stringResource(R.string.evening_ritual_note), color = c.textTertiary, fontSize = 13.sp)
                    Spacer(Modifier.height(10.dp))
                    RitualRow(
                        tomorrowQuest?.let { stringResource(R.string.ritual_tomorrow_set, it.title) } ?: stringResource(R.string.ritual_tomorrow),
                        tomorrowQuest != null || tomorrowPick, "ritual_tomorrow",
                    ) { choosing = !choosing }
                    if (choosing) {
                        val options = state.quests.filter { !it.archived }.sortedByDescending { state.completions[it.id]?.lastEpochDay ?: Long.MIN_VALUE }.take(6)
                        Column(Modifier.padding(start = 34.dp, bottom = 6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            options.forEach { q ->
                                Text(
                                    q.title, color = c.teal, fontSize = 15.sp,
                                    modifier = Modifier.fillMaxWidth().heightIn(min = 40.dp).clickable {
                                        container.settings.update { it.copy(tomorrowQuestId = q.id, tomorrowDay = tomorrow) }
                                        tomorrowPick = true
                                        choosing = false
                                    }.padding(vertical = 8.dp),
                                )
                            }
                        }
                    }
                    RitualRow(stringResource(R.string.ritual_good_thing), goodThing, "ritual_good") { goodThing = !goodThing }
                    RitualRow(stringResource(R.string.ritual_breath), breath, "ritual_breath") { breathing = !breathing }
                    AnimatedVisibility(breathing, enter = fadeIn()) {
                        BreathingLight(Modifier.fillMaxWidth().height(170.dp)) { breath = true }
                    }
                    RitualRow(stringResource(R.string.ritual_dim), dim, "ritual_dim") { dim = !dim }
                }
                RestSky(sleeps, rest.nights, rest.next?.nights, rest.averageMinutes)
                Spacer(Modifier.height(4.dp))
            }
            GlowButton(
                stringResource(R.string.good_night),
                onClick = {
                    scope.launch {
                        val unwound = ritualDone >= 2
                        if (unwound) {
                            val regen = state.activeBranches.firstOrNull { it.template == BranchTemplate.REGENERATION }
                            container.repo.quickLog(context.getString(R.string.ritual_log_title), regen?.id, null, 10)
                        }
                        container.repo.goodNight(windDown = unwound)
                        said = true
                    }
                },
                icon = RtIcons.Aura, color = c.violet,
                modifier = Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 12.dp).testTag("good_night"),
            )
        }
    }
}

@Composable
private fun RitualRow(label: String, done: Boolean, tag: String, onClick: () -> Unit) {
    val c = Rt.colors
    Row(
        Modifier.fillMaxWidth().heightIn(min = 48.dp).clickable(role = Role.Checkbox, onClick = onClick).testTag(tag)
            .semantics { stateDescription = if (done) "✓" else "" },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Canvas(Modifier.size(22.dp)) {
            val r = size.minDimension / 2
            if (done) {
                drawCircle(c.violet.copy(alpha = 0.3f), r)
                drawCircle(c.violet, r * 0.6f)
            } else {
                drawCircle(c.outlineStrong, r * 0.62f, style = Stroke(1.4.dp.toPx()))
            }
        }
        Spacer(Modifier.width(12.dp))
        Text(label, color = if (done) c.textPrimary else c.textSecondary, fontSize = 16.sp, lineHeight = 22.sp)
    }
}

/** A slow breathing light: 4 s in, 6 s out. Counts as done after a minute (static when motion is off). */
@Composable
private fun BreathingLight(modifier: Modifier, onMinute: () -> Unit) {
    val c = Rt.colors
    val fx = Rt.fx
    val clock = LocalCosmicClock.current
    LaunchedEffect(Unit) { delay(60_000); onMinute() }
    val inLabel = stringResource(R.string.ritual_breath_in)
    val outLabel = stringResource(R.string.ritual_breath_out)
    Box(modifier, contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize().semantics { contentDescription = "$inLabel / $outLabel" }) {
            val t = clock.time.value
            val phase = (t % 10f)
            val k = if (!fx.motion) 0.7f else if (phase < 4f) (phase / 4f) else 1f - (phase - 4f) / 6f
            val eased = (1 - cos(k * PI.toFloat())) / 2f
            val r = size.minDimension * (0.18f + 0.22f * eased)
            drawCircle(Brush.radialGradient(listOf(c.violet.copy(alpha = 0.45f), Color.Transparent), center, r * 2f), r * 2f, center, blendMode = BlendMode.Plus)
            drawCircle(Brush.radialGradient(listOf(Color.White.copy(alpha = 0.85f), c.violet.copy(alpha = 0.5f)), center, r), r, center)
        }
    }
}

/** Every documented night lights a star; consecutive nights are joined by faint threads. */
@Composable
private fun RestSky(sleeps: List<SleepEntry>, nights: Int, next: Int?, average: Int?) {
    val c = Rt.colors
    val counted = remember(sleeps) { sleeps.filter(Regeneration::counts).sortedBy { it.bedtime }.takeLast(60) }
    RelicPanel(Modifier.fillMaxWidth().testTag("rest_sky"), accent = c.violet, emphasis = 0.8f, ornaments = false) {
        EyebrowLine(stringResource(R.string.evening_sky))
        Spacer(Modifier.height(8.dp))
        val desc = stringResource(R.string.evening_sky_count, nights)
        Canvas(Modifier.fillMaxWidth().height(150.dp).semantics { contentDescription = desc }) {
            if (counted.isEmpty()) return@Canvas
            val pts = counted.mapIndexed { i, e ->
                val rnd = Random(e.bedtime / 60_000L)
                val ang = i * 2.399963f
                val rr = (0.12f + 0.84f * kotlin.math.sqrt((i + 1f) / counted.size)) * size.minDimension * 0.48f
                Offset(center.x + cos(ang) * rr * 1.5f + (rnd.nextFloat() - 0.5f) * 8f, center.y + sin(ang) * rr * 0.9f + (rnd.nextFloat() - 0.5f) * 8f)
            }
            for (i in 1 until pts.size) drawLine(c.violet.copy(alpha = 0.18f), pts[i - 1], pts[i], strokeWidth = 1f, cap = StrokeCap.Round)
            pts.forEachIndexed { i, p ->
                val e = counted[i]
                val bright = if (e.windDown) 1f else 0.7f
                drawCircle(c.violet.copy(alpha = 0.25f * bright), 7.dp.toPx(), p, blendMode = BlendMode.Plus)
                drawCircle(Color.White.copy(alpha = 0.9f * bright), 2.dp.toPx(), p)
            }
        }
        Spacer(Modifier.height(6.dp))
        if (nights == 0) {
            Text(stringResource(R.string.evening_sky_empty), color = c.textSecondary, fontSize = 14.sp)
        } else {
            Text(desc, color = c.textPrimary, fontSize = 15.sp)
            next?.let { Text(stringResource(R.string.evening_sky_next, it), color = c.textTertiary, fontSize = 13.sp) }
            average?.let { Text(stringResource(R.string.evening_average, formatDuration(it * 60L)), color = c.textTertiary, fontSize = 13.sp) }
        }
    }
}

@Composable
private fun GoodNight(onDone: () -> Unit) {
    val c = Rt.colors
    LaunchedEffect(Unit) { delay(2600); onDone() }
    Column(
        Modifier.fillMaxSize().padding(32.dp).testTag("good_night_screen"),
        verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        FitText(stringResource(R.string.good_night_title), MonumentalStyle, c.textPrimary, maxLines = 2, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        Spacer(Modifier.height(12.dp))
        Text(
            stringResource(R.string.good_night_text), color = c.textSecondary, fontSize = 17.sp, lineHeight = 24.sp,
            textAlign = androidx.compose.ui.text.style.TextAlign.Center,
        )
    }
}

/**
 * The home card for rest: in the morning (an open night) "I'm awake"; in the evening the way
 * into the wind-down. Nothing at other times.
 */
@Composable
fun RestCard(navigator: Navigator, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val scope = rememberCoroutineScope()
    val state by container.state.collectAsStateWithLifecycle()
    val sleeps by container.repo.sleeps.collectAsStateWithLifecycle(emptyList())
    val now = container.time.now()
    val hour = Regeneration.hourOf(now, container.time.zone())
    val open = sleeps.firstOrNull { it.open && !Regeneration.isStale(it, now) }
    var logged by remember { mutableStateOf<SleepEntry?>(null) }
    val nights = remember(sleeps) { Regeneration.status(sleeps).nights }
    val firstStep = state.settings.tomorrowQuestId?.takeIf { state.settings.tomorrowDay == state.today.toEpochDay() }?.let { state.questById[it] }
    when {
        open != null || logged != null -> RelicPanel(modifier.fillMaxWidth().testTag("morning_card"), accent = c.gold, emphasis = 1.2f) {
            EyebrowLine(stringResource(R.string.morning_title))
            Spacer(Modifier.height(6.dp))
            val l = logged
            if (l == null) {
                Text(stringResource(R.string.morning_text), color = c.textSecondary, fontSize = 15.sp)
                Spacer(Modifier.height(10.dp))
                GlowButton(stringResource(R.string.morning_awake), onClick = { scope.launch { logged = container.repo.awake() } }, icon = RtIcons.Sparkle, modifier = Modifier.fillMaxWidth().testTag("morning_awake"))
            } else {
                Text(stringResource(R.string.morning_logged, formatDuration((l.minutes ?: 0) * 60L), nights), color = c.textPrimary, fontSize = 15.sp)
            }
            firstStep?.let { q ->
                Spacer(Modifier.height(10.dp))
                Text(stringResource(R.string.morning_first_step), color = c.textTertiary, fontSize = 12.sp)
                FitText(q.title, DetailTitleStyle, c.textPrimary, maxLines = 2)
                TextButton(onClick = { navigator.quest(q.id) }) { Text(stringResource(R.string.morning_start), color = c.gold) }
            }
        }
        Regeneration.isEvening(hour) -> RelicPanel(modifier.fillMaxWidth().testTag("evening_card"), accent = c.violet, onClick = { navigator.evening() }) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                hu.voxbenedicta.lifequest.ui.components.MedallionIcon(RtIcons.Aura, c.violet, size = 44.dp)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    FitText(stringResource(R.string.evening_card_title), DetailTitleStyle, c.textPrimary, maxLines = 2)
                    Text(stringResource(R.string.evening_card_text), color = c.textSecondary, fontSize = 14.sp)
                }
            }
        }
        else -> {}
    }
}
