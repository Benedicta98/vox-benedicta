package hu.voxbenedicta.lifequest.v4

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.TestSupport
import hu.voxbenedicta.lifequest.domain.achievement.Achievement
import hu.voxbenedicta.lifequest.domain.engage.Unlockable
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.domain.settings.AppSettings
import hu.voxbenedicta.lifequest.domain.settings.VisualQuality
import hu.voxbenedicta.lifequest.domain.xp.Ascension
import hu.voxbenedicta.lifequest.feature.quests.QuestCard
import hu.voxbenedicta.lifequest.navigation.Completer
import hu.voxbenedicta.lifequest.navigation.LocalCompleter
import hu.voxbenedicta.lifequest.ui.celebration.Celebration
import hu.voxbenedicta.lifequest.ui.celebration.CelebrationHost
import hu.voxbenedicta.lifequest.ui.celebration.WorldGate
import hu.voxbenedicta.lifequest.ui.celebration.XpFlights
import hu.voxbenedicta.lifequest.ui.celebration.stageDelayMillis
import hu.voxbenedicta.lifequest.ui.cosmos.CosmosBackdrop
import hu.voxbenedicta.lifequest.ui.cosmos.Worlds
import hu.voxbenedicta.lifequest.ui.quest.QuestMoment
import hu.voxbenedicta.lifequest.ui.quest.QuestMoments
import hu.voxbenedicta.lifequest.ui.theme.LifeQuestTheme
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * LifeQuest 4.0 cycles 2–3: a log's micro-moment on its card, the light flying into the
 * "+XP" ribbon, level-ups in three degrees, a realm's level, a habit's seal, a trophy and
 * a new world's seven-beat entrance. Key stills always; full frame sequences for the videos
 * when asked (app/build/record_frames).
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w360dp-h780dp-xhdpi")
class CeremoniesTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    /** The app's first-start work ends inside this test, never in the next one. */
    @Before
    fun settle() = TestSupport.awaitStartup()

    private val container get() = TestSupport.container
    private val high = AppSettings(visualQuality = VisualQuality.HIGH, hapticsEnabled = false, soundsEnabled = false)

    @After
    fun reset() = XpFlights.clear()

    // ───────────────────────── the rules ─────────────────────────

    @Test
    fun aLogHasExactlyOneMoment() {
        assertEquals(QuestMoment.DONE, QuestMoments.of(Tier.NORMAL, 2, chainLinked = false, ascended = false))
        assertEquals(QuestMoment.DONE, QuestMoments.of(Tier.MINI, 1, chainLinked = false, ascended = false))
        assertEquals(QuestMoment.CHAIN, QuestMoments.of(Tier.NORMAL, 2, chainLinked = true, ascended = false))
        assertEquals("a great effort outranks the chain", QuestMoment.GREAT, QuestMoments.of(Tier.EXTENDED, 2, chainLinked = true, ascended = false))
        assertEquals(QuestMoment.GREAT, QuestMoments.of(Tier.NORMAL, 4, chainLinked = false, ascended = false))
        assertEquals(QuestMoment.ASCEND, QuestMoments.of(Tier.MINI, 1, chainLinked = true, ascended = true))
        assertEquals(QuestMoment.ASCEND, Celebration.XpGain(1, 10, null, false, moment = QuestMoment.ASCEND).moment)
        // Moments grow with their meaning, and a ceremony waits for the card's moment.
        val ranks = QuestMoment.entries.map { it.rank }
        assertEquals(ranks.sorted(), ranks)
        for (m in QuestMoment.entries) assertTrue(stageDelayMillis(m) in 700..m.durationMs)
        assertEquals(Ascension.RANK, Celebration.LevelUp(1, 10, 9).ascension)
        assertEquals(Ascension.LEGENDARY, Celebration.LevelUp(1, 50, 49).ascension)
    }

    @Test
    fun lightOnlyFliesWhenXpIsReallyEarned() {
        XpFlights.clear()
        XpFlights.fromBars(listOf(Offset(10f, 10f)), Color.Red, now = 1_000)
        assertEquals(null, XpFlights.flights.value)
        XpFlights.xpEarned(now = 1_400)
        assertEquals(1, XpFlights.flights.value?.from?.size)
        XpFlights.clear()
        XpFlights.fromBars(listOf(Offset(10f, 10f)), Color.Red, now = 10_000)
        XpFlights.xpEarned(now = 12_000) // too late: the log was cancelled or failed
        assertEquals(null, XpFlights.flights.value)
    }

    @Test
    fun theSevenBeatsFollowEachOther() {
        val beats = listOf(100f, 800f, 2000f, 3300f, 4100f, 5000f, 5600f).map { WorldGate.beat(it) }
        assertEquals(listOf(1, 2, 3, 4, 5, 6, 7), beats)
    }

    @Test
    fun aRealLogTellsItsStoryInOrder() {
        TestSupport.seedDemo(rule, high)
        val quest = container.state.value.quests.first { it.isHabit }
        val got = mutableListOf<Celebration>()
        val plays = mutableListOf<QuestMoments.Play>()
        val scope = CoroutineScope(Dispatchers.Unconfined)
        val a = scope.launch { container.celebrations.events.collect { got += it } }
        val b = scope.launch { QuestMoments.plays.collect { plays += it } }
        val outcome = runBlocking { container.complete(quest.id, Tier.EXTENDED, force = true) }
        a.cancel(); b.cancel()
        assertTrue("logged: $outcome", outcome is hu.voxbenedicta.lifequest.data.repo.LogOutcome.Logged)
        val xp = got.first()
        assertTrue("the ribbon comes first", xp is Celebration.XpGain)
        xp as Celebration.XpGain
        assertTrue(xp.xp > 0)
        assertTrue(xp.moment.rank >= QuestMoment.GREAT.rank)
        assertEquals(quest.branchId, xp.branchId)
        assertEquals(listOf(quest.id), plays.map { it.questId })
        assertEquals(xp.moment, plays.single().moment)
    }

    // ───────────────────────── on screen ─────────────────────────

    private fun stage(settings: AppSettings, content: @androidx.compose.runtime.Composable () -> Unit = {}) {
        TestSupport.seedDemo(rule, settings)
        rule.mainClock.autoAdvance = false
        rule.setContent {
            LifeQuestTheme(settings) {
                CompositionLocalProvider(LocalAppContainer provides container) {
                    val scope = rememberCoroutineScope()
                    val completer = remember { Completer(container, scope) }
                    CompositionLocalProvider(LocalCompleter provides completer) {
                        CosmosBackdrop {
                            Box(Modifier.fillMaxSize()) {
                                content()
                                CelebrationHost(container.celebrations.events)
                            }
                        }
                    }
                }
            }
        }
        rule.mainClock.advanceTimeBy(500)
    }

    private val dir = "build/screenshots/v4/ceremonies"
    private val recordFrames: Boolean get() = File("build/record_frames").exists()

    /**
     * Advances [ms] in 32 ms frames (exactly two 16 ms vsyncs: the test clock rounds any other
     * step up to whole frames), writing every frame when recording and the key stills always.
     */
    private fun film(name: String, ms: Int, keys: Map<Int, String> = emptyMap()) {
        File("$dir/frames/$name").mkdirs()
        val frames = ms / 32
        for (f in 0 until frames) {
            rule.mainClock.advanceTimeBy(32)
            val key = keys[f]?.let { "$dir/${name}_$it.png" }
            if (recordFrames) {
                val frame = "$dir/frames/$name/f%03d.png".format(f)
                rule.onRoot().captureRoboImage(frame)
                if (key != null) File(frame).copyTo(File(key), overwrite = true)
            } else if (key != null) {
                rule.onRoot().captureRoboImage(key)
            }
        }
    }

    @Test
    fun theFourMomentsOnAQuestCard() {
        var questId = 0L
        stage(high) {
            val st = container.state.value
            val q = st.quests.first { it.isHabit }
            questId = q.id
            Column(Modifier.padding(top = 120.dp, start = 16.dp, end = 16.dp)) { QuestCard(q, st, onOpen = {}) }
        }
        val c = container.celebrations
        for ((i, m) in QuestMoment.entries.withIndex()) {
            QuestMoments.fire(questId, m)
            XpFlights.fromBars(listOf(Offset(540f, 760f)), Color(0xFF7DD3FC))
            c.emit(Celebration.XpGain(c.nextId(), 12 + 8 * i, container.state.value.quests.first { it.id == questId }.branchId, comeback = m == QuestMoment.CHAIN, levelFrom = 0.3f, levelTo = 0.45f, moment = m))
            val name = m.name.lowercase()
            film("moment_$name", 1200, mapOf(8 to "a_rise", 18 to "b_peak", 30 to "c_settle"))
            rule.onNodeWithTag("xp_ribbon", useUnmergedTree = true).assertExists()
            rule.mainClock.advanceTimeBy(3400)
        }
    }

    @Test
    fun aLevelUpWaitsForTheCardsMoment() {
        stage(high)
        val c = container.celebrations
        c.emit(Celebration.XpGain(c.nextId(), 40, null, false, moment = QuestMoment.ASCEND))
        c.emit(Celebration.LevelUp(c.nextId(), 7, 6))
        rule.mainClock.advanceTimeBy(320)
        rule.onNodeWithTag("celebration", useUnmergedTree = true).assertDoesNotExist()
        rule.mainClock.advanceTimeBy(stageDelayMillis(QuestMoment.ASCEND) + 200)
        rule.onNodeWithTag("celebration", useUnmergedTree = true).assertExists()
    }

    @Test
    fun levelUpRankUpAndLegendary() {
        stage(high)
        val c = container.celebrations
        c.emit(Celebration.LevelUp(c.nextId(), 7, 6))
        film("level_1_level", 2400, mapOf(24 to "a_forming", 60 to "b_done"))
        rule.onNodeWithTag("ascension_level", useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("ascension_sky", useUnmergedTree = true).assertDoesNotExist()
        rule.onNodeWithTag("celebration", useUnmergedTree = true).performClick()
        rule.mainClock.advanceTimeBy(300)

        c.emit(Celebration.LevelUp(c.nextId(), 10, 9))
        film("level_2_rank", 2600, mapOf(24 to "a_forming", 66 to "b_done"))
        rule.onNodeWithTag("ascension_rank", useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("ascension_sky", useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("celebration", useUnmergedTree = true).performClick()
        rule.mainClock.advanceTimeBy(300)

        c.emit(Celebration.LevelUp(c.nextId(), 50, 49))
        film("level_3_legendary", 2800, mapOf(26 to "a_flood", 72 to "b_done"))
        rule.onNodeWithTag("ascension_legendary", useUnmergedTree = true).assertExists()
        // It leaves on its own.
        rule.mainClock.advanceTimeBy(6000)
        rule.onNodeWithTag("celebration", useUnmergedTree = true).assertDoesNotExist()
    }

    @Test
    fun realmHabitAndTrophyCeremonies() {
        stage(high)
        val c = container.celebrations
        val st = container.state.value
        val branch = st.branches.first()
        val habit = st.quests.first { it.isHabit }
        c.emit(Celebration.BranchLevelUp(c.nextId(), branch.id, 5))
        film("realm_level", 2000, mapOf(14 to "a_rise", 56 to "b_done"))
        rule.onNodeWithTag("realm_crest", useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("celebration", useUnmergedTree = true).performClick()
        rule.mainClock.advanceTimeBy(300)

        c.emit(Celebration.HabitMilestone(c.nextId(), habit.id, habit.title, 30))
        film("habit_seal", 2000, mapOf(20 to "a_forming", 56 to "b_done"))
        rule.onNodeWithTag("celebration", useUnmergedTree = true).performClick()
        rule.mainClock.advanceTimeBy(300)

        c.emit(Celebration.AchievementUnlocked(c.nextId(), Achievement.ARCHITECT.storageKey))
        film("trophy", 2000, mapOf(20 to "a_rise", 56 to "b_done"))
        rule.onNodeWithTag("celebration", useUnmergedTree = true).assertExists()
    }

    @Test
    fun aCardRisesToARarerKind() {
        stage(high)
        val c = container.celebrations
        val q = container.state.value.quests.first { it.isHabit }
        c.emit(Celebration.CardEvolved(c.nextId(), q.id, q.title, q.iconKey, 50, hu.voxbenedicta.lifequest.domain.model.Rarity.RARE, hu.voxbenedicta.lifequest.domain.model.Rarity.EPIC))
        film("card_rise", 3000, mapOf(22 to "a_charge", 33 to "b_flash", 46 to "c_reveal", 84 to "d_done"))
        rule.onNodeWithTag("card_evolution", useUnmergedTree = true).assertExists()
        rule.mainClock.advanceTimeBy(3000)
        rule.onNodeWithTag("celebration", useUnmergedTree = true).assertDoesNotExist()
    }

    @Test
    fun cardsLeanWithMovementNotWithTheRestingAngle() {
        val f = hu.voxbenedicta.lifequest.ui.cards.GyroFilter()
        repeat(20) { f.next(2f, 7f) }
        val still = f.next(2f, 7f)
        assertTrue(kotlin.math.abs(still.x) < 0.5f && kotlin.math.abs(still.y) < 0.5f)
        var moved = still
        repeat(6) { moved = f.next(6f, 7f) }
        assertTrue(kotlin.math.abs(moved.y) in 3f..12f)
        repeat(400) { moved = f.next(6f, 7f) }
        assertTrue(kotlin.math.abs(moved.y) < 1f)
    }

    @Test
    fun aWorldOpensInSevenBeatsAndCanBeEntered() {
        stage(high)
        val c = container.celebrations
        c.emit(Celebration.WorldUnlocked(c.nextId(), Unlockable.THEME_ATLANTIS, 15, null))
        film(
            "world_atlantis", 6000,
            mapOf(12 to "1_darken", 34 to "2_symbol", 75 to "3_gate", 108 to "4_passage", 130 to "5_reveal", 153 to "6_name", 182 to "7_door"),
        )
        rule.onNodeWithTag("world_unlock_name", useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("world_unlock_reason", useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("world_unlock_enter", useUnmergedTree = true).performClick()
        rule.mainClock.advanceTimeBy(200)
        rule.waitUntil(5_000) { container.settings.settings.value.themeKey == "atlantis" }
        rule.onNodeWithTag("world_unlock", useUnmergedTree = true).assertDoesNotExist()
    }

    @Test
    fun everyWorldBuildsItsOwnGateAndCanBeSkipped() {
        stage(high)
        val c = container.celebrations
        assertEquals(10, Worlds.ALL.size)
        for (w in Worlds.ALL) {
            val ach = w.theme.requiredAchievement?.storageKey
            c.emit(Celebration.WorldUnlocked(c.nextId(), w.theme, if (ach == null) w.theme.requiredLevel else null, ach))
            rule.mainClock.advanceTimeBy(2700)
            rule.onRoot().captureRoboImage("$dir/gate_${w.theme.key}.png")
            // Skip: straight to the name and the way in.
            rule.onNodeWithTag("world_unlock_skip", useUnmergedTree = true).performClick()
            rule.mainClock.advanceTimeBy(1500)
            rule.onNodeWithTag("world_unlock_name", useUnmergedTree = true).assertExists()
            // What earned it — the first world is everyone's from the start.
            if (w.theme != Unlockable.THEME_MIDNIGHT) rule.onNodeWithTag("world_unlock_reason", useUnmergedTree = true).assertExists()
            rule.onNodeWithTag("world_unlock_later", useUnmergedTree = true).performClick()
            rule.mainClock.advanceTimeBy(300)
            rule.onNodeWithTag("world_unlock", useUnmergedTree = true).assertDoesNotExist()
        }
    }

    @Test
    fun backClosesTheCeremonyNotTheScreenBeneath() {
        stage(high)
        val c = container.celebrations
        c.emit(Celebration.LevelUp(c.nextId(), 7, 6))
        rule.mainClock.advanceTimeBy(800)
        rule.onNodeWithTag("celebration", useUnmergedTree = true).assertExists()
        rule.activityRule.scenario.onActivity { it.onBackPressedDispatcher.onBackPressed() }
        rule.mainClock.advanceTimeBy(600)
        rule.onNodeWithTag("celebration", useUnmergedTree = true).assertDoesNotExist()
        assertTrue("the screen stays", !rule.activity.isFinishing)
    }

    @Test
    fun ecoShowsTheNewWorldWithoutTheJourney() {
        stage(AppSettings(visualQuality = VisualQuality.CALM, hapticsEnabled = false, soundsEnabled = false))
        val c = container.celebrations
        c.emit(Celebration.WorldUnlocked(c.nextId(), Unlockable.THEME_AURORA, 10, null))
        rule.mainClock.advanceTimeBy(900)
        rule.onNodeWithTag("world_unlock_skip", useUnmergedTree = true).assertDoesNotExist()
        rule.onNodeWithTag("world_unlock_enter", useUnmergedTree = true).assertExists()
        rule.onRoot().captureRoboImage("$dir/eco_world.png")
    }

    @Test
    @Config(qualifiers = "hu-w360dp-h780dp-xhdpi")
    fun hungarianWorldAndRank() {
        stage(high)
        val c = container.celebrations
        c.emit(Celebration.WorldUnlocked(c.nextId(), Unlockable.THEME_METROPOLIS, null, Achievement.ARCHITECT.storageKey))
        rule.mainClock.advanceTimeBy(6000)
        rule.onNodeWithTag("world_unlock_reason", useUnmergedTree = true).assertExists()
        rule.onRoot().captureRoboImage("$dir/hu_world_metropolis.png")
        rule.onNodeWithTag("world_unlock_later", useUnmergedTree = true).performClick()
        rule.mainClock.advanceTimeBy(300)
        c.emit(Celebration.LevelUp(c.nextId(), 15, 14))
        rule.mainClock.advanceTimeBy(2400)
        rule.onRoot().captureRoboImage("$dir/hu_rank.png")
    }
}
