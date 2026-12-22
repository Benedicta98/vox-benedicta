package hu.voxbenedicta.repertoire.feature.worlds

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateCentroidSize
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChanged
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.IconCircleButton
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.cosmos.metalBrush
import hu.voxbenedicta.repertoire.feature.engage.labelRes
import hu.voxbenedicta.repertoire.ui.space.Daylight
import hu.voxbenedicta.repertoire.ui.space.LocalSpaceRig
import hu.voxbenedicta.repertoire.ui.space.SpaceLook
import hu.voxbenedicta.repertoire.ui.space.Station
import hu.voxbenedicta.repertoire.ui.space.spacePossible
import hu.voxbenedicta.repertoire.ui.theme.MonumentalStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.universe.glassRelic
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.LocalTime
import kotlin.math.abs
import kotlin.math.roundToInt

/** The places of a world in the order the guided tour visits them. */
private val TOUR = listOf(Station.UNIVERSE, Station.WORKS, Station.DETAIL, Station.PRACTICE, Station.NETWORK, Station.PATH, Station.FOCUS)

internal val Station.labelRes: Int
    get() = when (this) {
        Station.UNIVERSE -> R.string.station_universe
        Station.WORKS -> R.string.station_works
        Station.PRACTICE -> R.string.station_practice
        Station.NETWORK -> R.string.station_network
        Station.PATH -> R.string.station_path
        Station.DETAIL -> R.string.station_detail
        Station.FOCUS -> R.string.station_focus
    }

/** The word for an hour: what the light says. */
internal fun partOfDay(hour: Float): Int = with(Daylight(hour)) {
    when (maxOf(dawn, day, dusk, night)) {
        night -> R.string.visit_part_night
        dawn -> R.string.visit_part_dawn
        dusk -> R.string.visit_part_dusk
        else -> R.string.visit_part_day
    }
}

internal fun clockText(hour: Float): String {
    val half = (hour * 2f).toInt().coerceIn(0, 47)
    return "%d:%02d".format(half / 2, half % 2 * 30)
}

/**
 * A walk in the world the app lives in. There is nothing here but the world: a finger looks
 * around, two fingers or a double tap walk, the hour of the day can be turned like a dial. The
 * world itself is drawn behind the app (see SpaceScene); this page only leads its viewer.
 */
@Composable
fun WorldVisitScreen(navigator: Navigator) {
    val rig = LocalSpaceRig.current
    val fx = Rt.fx
    val c = Rt.colors
    val world = Rt.world
    val scope = rememberCoroutineScope()
    val look = remember { SpaceLook() }
    var hud by rememberSaveable { mutableStateOf(true) }
    var tour by rememberSaveable { mutableStateOf(false) }
    var hour by rememberSaveable { mutableStateOf<Float?>(null) }
    val possible = fx.space && spacePossible()

    DisposableEffect(rig) {
        rig.look = look
        onDispose { rig.look = null; rig.hour = null }
    }
    LaunchedEffect(hour) { rig.hour = hour }

    fun go(s: Station) {
        look.rest()
        rig.station = s
    }

    /** A few steps, taken as steps: they start and stop softly. */
    fun walk(metres: Float) {
        tour = false
        scope.launch {
            if (!fx.motion) { look.walk(metres); return@launch }
            var done = 0f
            Animatable(0f).animateTo(metres, tween(900, easing = FastOutSlowInEasing)) { look.walk(value - done); done = value }
        }
    }

    // The guided tour stays a while at every place, then moves on; the controls step aside.
    LaunchedEffect(tour) {
        if (!tour) return@LaunchedEffect
        launch { delay(4_000); hud = false }
        while (true) {
            delay(TOUR_STAY)
            go(TOUR[(TOUR.indexOf(rig.station) + 1) % TOUR.size])
        }
    }

    val description = stringResource(R.string.visit_a11y, stringResource(world.theme.labelRes))
    Box(Modifier.fillMaxSize()) {
        Box(
            Modifier.fillMaxSize().testTag("visit_surface").semantics { contentDescription = description }
                .pointerInput(look) {
                    awaitEachGesture {
                        awaitFirstDown(requireUnconsumed = false)
                        var moved = false
                        do {
                            val e = awaitPointerEvent()
                            val pan = e.calculatePan()
                            val zoom = e.calculateZoom()
                            if (moved || pan.getDistance() > viewConfiguration.touchSlop / 3 || abs(zoom - 1f) > 0.002f) {
                                moved = true
                                tour = false
                                if (e.changes.count { it.pressed } > 1) {
                                    // Two fingers: opening them walks forward, sliding them steps aside.
                                    look.walk((zoom - 1f) * (e.calculateCentroidSize() / size.width).coerceIn(0.2f, 0.6f) * 12f)
                                    look.turn(pan.x / size.width * 0.5f, 0f)
                                } else {
                                    look.turn(pan.x / size.width, pan.y / size.height)
                                }
                                e.changes.forEach { if (it.positionChanged()) it.consume() }
                            }
                        } while (e.changes.any { it.pressed })
                    }
                }
                .pointerInput(look) { detectTapGestures(onTap = { hud = !hud }, onDoubleTap = { walk(2.2f) }) },
        )

        AnimatedVisibility(hud, enter = fadeIn(tween(260)) + slideInVertically { -it / 3 }, exit = fadeOut(tween(420)) + slideOutVertically { -it / 3 }) {
            Row(
                Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 12.dp, vertical = 8.dp).glassRelic(16.dp, alpha = 0.55f).padding(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconCircleButton(RtIcons.Back, stringResource(R.string.action_back), onClick = { rig.look = null; rig.hour = null; navigator.back() }, size = 42.dp)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    EyebrowLine(stringResource(R.string.visit_title), maxLines = 1)
                    FitText(stringResource(world.theme.labelRes), MonumentalStyle.copy(brush = metalBrush(), fontSize = MaterialTheme.typography.titleLarge.fontSize), c.textPrimary, maxLines = 1, minScale = 0.6f)
                }
            }
        }

        AnimatedVisibility(
            hud, Modifier.align(Alignment.BottomCenter),
            enter = fadeIn(tween(260)) + slideInVertically { it / 3 }, exit = fadeOut(tween(420)) + slideOutVertically { it / 3 },
        ) {
            Column(
                Modifier.fillMaxWidth().navigationBarsPadding().padding(12.dp).glassRelic(18.dp, alpha = 0.72f).padding(vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                if (!possible) {
                    Text(stringResource(R.string.visit_flat), style = MaterialTheme.typography.bodyMedium, color = c.textPrimary, modifier = Modifier.padding(horizontal = 16.dp).testTag("visit_flat"))
                } else {
                    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        TOUR.forEach { s -> RtChip(stringResource(s.labelRes), rig.station == s, onClick = { tour = false; go(s) }, modifier = Modifier.testTag("visit_${s.name}")) }
                    }
                    val shown = hour ?: LocalTime.now().let { it.hour + it.minute / 60f }
                    val says = "${clockText(shown)} · ${stringResource(partOfDay(shown))}"
                    Row(Modifier.padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(stringResource(R.string.visit_hour, says), style = MaterialTheme.typography.titleSmall, color = c.textPrimary, modifier = Modifier.weight(1f).testTag("visit_hour_text"))
                        if (hour != null) GhostButton(stringResource(R.string.visit_now), onClick = { hour = null }, compact = true, modifier = Modifier.testTag("visit_now"))
                    }
                    Slider(
                        value = shown, onValueChange = { hour = (it * 2f).roundToInt().coerceIn(0, 47) / 2f }, valueRange = 0f..23.5f,
                        colors = SliderDefaults.colors(thumbColor = c.gold, activeTrackColor = c.gold, inactiveTrackColor = c.stateNotStarted),
                        modifier = Modifier.padding(horizontal = 16.dp).testTag("visit_hour").semantics { stateDescription = says },
                    )
                    Row(Modifier.padding(horizontal = 14.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        GhostButton(
                            stringResource(if (tour) R.string.visit_tour_stop else R.string.visit_tour), onClick = { tour = !tour },
                            icon = if (tour) RtIcons.Pause else RtIcons.Play, compact = true, color = if (tour) c.gold else c.textPrimary,
                            modifier = Modifier.weight(1f, fill = false).testTag("visit_tour"),
                        )
                        Spacer(Modifier.weight(0.01f))
                        IconCircleButton(Icons.Rounded.KeyboardArrowDown, stringResource(R.string.visit_back), onClick = { walk(-1.5f) }, modifier = Modifier.testTag("visit_back"))
                        IconCircleButton(Icons.Rounded.KeyboardArrowUp, stringResource(R.string.visit_forward), onClick = { walk(1.5f) }, modifier = Modifier.testTag("visit_forward"))
                    }
                    Text(stringResource(R.string.visit_hint), style = MaterialTheme.typography.labelSmall, color = c.textSecondary, modifier = Modifier.padding(horizontal = 16.dp))
                }
            }
        }
    }
}

private const val TOUR_STAY = 9_000L
