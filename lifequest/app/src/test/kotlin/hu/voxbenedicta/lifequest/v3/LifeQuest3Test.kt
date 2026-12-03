package hu.voxbenedicta.lifequest.v3

import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import hu.voxbenedicta.lifequest.TestSupport
import hu.voxbenedicta.lifequest.data.db.SleepEntity
import hu.voxbenedicta.lifequest.domain.model.BranchTemplate
import hu.voxbenedicta.lifequest.domain.settings.AppSettings
import hu.voxbenedicta.lifequest.feature.home.HomeScreen
import hu.voxbenedicta.lifequest.feature.home.WhatNowSheet
import hu.voxbenedicta.lifequest.feature.regen.EveningScreen
import hu.voxbenedicta.lifequest.feature.skills.SkillsScreen
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.ui.cosmos.CosmosBackdrop
import hu.voxbenedicta.lifequest.ui.cosmos.Worlds
import hu.voxbenedicta.lifequest.ui.theme.LifeQuestTheme
import hu.voxbenedicta.lifequest.ui.theme.MonumentalStyle
import hu.voxbenedicta.lifequest.ui.theme.Rt
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** LifeQuest 3.0: worlds, regeneration, realms and the one-step "What now?". */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "en-w360dp-h780dp-xxhdpi")
class LifeQuest3Test {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val container get() = TestSupport.container
    private val still = AppSettings(animationsEnabled = false, particlesEnabled = false, hapticsEnabled = false)
    private val h = 3_600_000L

    private fun pump() {
        repeat(20) {
            Thread.sleep(25)
            shadowOf(Looper.getMainLooper()).idle()
            rule.mainClock.advanceTimeBy(200)
            rule.waitForIdle()
        }
    }

    private fun settle(done: () -> Boolean) {
        repeat(200) {
            if (done()) return
            Thread.sleep(20)
            shadowOf(Looper.getMainLooper()).idle()
        }
        rule.waitUntil(5_000) { done() }
    }

    private fun shot(name: String) = rule.onRoot().captureRoboImage("build/screenshots/v3/$name.png")

    /** Past nights for the rest constellation (two of them with the wind-down ritual). */
    private fun seedNights(count: Int) = runBlocking {
        val now = container.time.now()
        repeat(count) { i ->
            val bed = now - (i + 1) * 24 * h - 2 * h
            container.db.regen().insert(SleepEntity(bedtime = bed, wake = bed + (7 * h + (i % 3) * 20 * 60_000L), windDown = i % 3 == 0))
        }
    }

    @Test
    fun allTenWorlds() {
        var key by mutableStateOf("midnight")
        rule.setContent {
            LifeQuestTheme(still.copy(themeKey = key)) {
                CosmosBackdrop(Modifier.fillMaxSize()) {
                    Column(Modifier.padding(24.dp)) { Text(Rt.world.theme.key, style = MonumentalStyle, color = Rt.colors.textPrimary) }
                }
            }
        }
        assertEquals(10, Worlds.ALL.size)
        for (w in Worlds.ALL) {
            key = w.theme.key
            rule.waitForIdle(); Thread.sleep(600); shadowOf(Looper.getMainLooper()).idle(); rule.waitForIdle()
            shot("world_${w.theme.key}")
        }
    }

    @Test
    fun eveningRitualEndsWithGoodNightAndARestfulLog() {
        TestSupport.seedDemo(rule, still)
        seedNights(9)
        val logsBefore = container.state.value.logs.size
        rule.setContent { TestSupport.Host(still) { EveningScreen(it) } }
        pump()
        shot("evening")
        rule.onNodeWithTag("ritual_good").performClick()
        rule.onNodeWithTag("ritual_dim").performClick()
        pump()
        shot("evening_ritual")
        rule.onNodeWithTag("good_night").performClick()
        settle { runBlocking { container.repo.sleeps.first() }.any { it.open } }
        val open = runBlocking { container.repo.sleeps.first() }.first { it.open }
        assertTrue(open.windDown) // two ritual steps: an unwound evening
        settle { container.state.value.logs.size == logsBefore + 1 } // the ritual earns a calm regeneration log
        rule.onNodeWithTag("good_night_screen").assertExists()
        shot("good_night")
    }

    @Test
    @Config(qualifiers = "hu-w360dp-h780dp-xxhdpi")
    fun eveningHungarianLargeText() {
        val s = still.copy(textScale = 1.3f)
        TestSupport.seedDemo(rule, s)
        seedNights(4)
        rule.setContent { TestSupport.Host(s) { EveningScreen(it) } }
        pump()
        shot("evening_hu")
    }

    @Test
    fun morningCardClosesTheNight() {
        TestSupport.seedDemo(rule, still)
        seedNights(3)
        runBlocking { container.db.regen().insert(SleepEntity(bedtime = container.time.now() - 7 * h, wake = null, windDown = true)) }
        rule.setContent { TestSupport.Host(still) { HomeScreen(it) } }
        pump()
        rule.onNodeWithTag("morning_card").assertExists()
        shot("morning")
        rule.onNodeWithTag("morning_awake").performClick()
        settle { runBlocking { container.repo.sleeps.first() }.none { it.open } }
        val last = runBlocking { container.repo.sleeps.first() }.maxBy { it.bedtime }
        assertTrue((last.minutes ?: 0) in 400..440)
        pump()
        shot("morning_logged")
    }

    @Test
    fun realmsCanBeAddedOnce() {
        TestSupport.seedDemo(rule, still)
        rule.setContent { TestSupport.Host(still) { SkillsScreen(it) } }
        pump()
        rule.onNodeWithTag("skills_grid").performScrollToNode(hasTestTag("realm_suggestions"))
        pump()
        shot("realms")
        rule.onNodeWithTag("add_realm_finances").performScrollTo().performClick()
        settle { container.state.value.branches.any { it.template == BranchTemplate.FINANCES } }
        assertEquals(1, container.state.value.branches.count { it.template == BranchTemplate.FINANCES })
    }

    @Test
    fun whatNowShowsOneStepAtATime() {
        TestSupport.seedDemo(rule, still)
        rule.setContent { TestSupport.Host(still) { nav -> WhatNowSheet(container.state.value, onDismiss = {}, navigator = nav) } }
        pump()
        shot("what_now")
        val other = rule.onNodeWithTag("what_now_other")
        other.assertExists()
        other.performClick()
        pump()
        assertNotNull(container.state.value.quests.firstOrNull())
    }

    @Test
    fun lifeChronicleMonthYearAndRecords() {
        TestSupport.seedDemo(rule, still)
        seedNights(6)
        rule.setContent { TestSupport.Host(still) { hu.voxbenedicta.lifequest.feature.chronicle.LifeChronicleScreen(it) } }
        pump()
        rule.onNodeWithTag("period_title").assertExists()
        shot("chronicle_month")
        rule.onNodeWithTag("chron_tabs").assertExists()
        rule.onNode(androidx.compose.ui.test.hasText("Year")).performClick()
        pump()
        settle { runCatching { rule.onNodeWithTag("chron_months").assertExists() }.isSuccess }
        pump()
        shot("chronicle_year")
        rule.onNode(androidx.compose.ui.test.hasText("Records")).performClick()
        pump()
        settle { runCatching { rule.onNodeWithTag("lrec_best_day_xp").assertExists() }.isSuccess }
        shot("chronicle_records")
    }

    @Test
    @Config(qualifiers = "hu-w360dp-h780dp-xxhdpi")
    fun lifeChronicleHungarianLargeText() {
        val s = still.copy(textScale = 1.3f)
        TestSupport.seedDemo(rule, s)
        rule.setContent { TestSupport.Host(s) { hu.voxbenedicta.lifequest.feature.chronicle.LifeChronicleScreen(it) } }
        pump()
        shot("chronicle_hu")
    }

    @Test
    fun shareImagesKeepPrivacyByDefault() {
        TestSupport.seedDemo(rule, still)
        seedNights(5)
        val ctx = androidx.test.core.app.ApplicationProvider.getApplicationContext<android.content.Context>()
        val st = container.state.value
        val sleeps = runBlocking { container.repo.sleeps.first() }
        val year = hu.voxbenedicta.lifequest.domain.chronicle.LifeChronicle.summary(
            hu.voxbenedicta.lifequest.domain.chronicle.PeriodKind.YEAR, st.today, st.logs, sleeps, st.unlocked, container.time.zone(),
        )
        assertTrue(year.xp > 0)
        assertEquals(hu.voxbenedicta.lifequest.util.SharePrivacy(realmNames = false, highlightTitles = false), hu.voxbenedicta.lifequest.util.SharePrivacy())
        val dir = java.io.File("build/screenshots/v3/share").apply { mkdirs() }
        for (f in hu.voxbenedicta.lifequest.util.ShareFormat.entries) {
            val img = hu.voxbenedicta.lifequest.util.ShareImages.lifeSummary(ctx, year, st.branchById, Worlds.ALL[1], f, hu.voxbenedicta.lifequest.util.SharePrivacy(), st.today)
            assertEquals(f.width, img.width)
            assertEquals(f.height, img.height)
            java.io.File(dir, "year_${f.name.lowercase()}.png").outputStream().use { img.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) }
        }
        val named = hu.voxbenedicta.lifequest.util.ShareImages.lifeSummary(ctx, year, st.branchById, Worlds.ALL[6], hu.voxbenedicta.lifequest.util.ShareFormat.STORY, hu.voxbenedicta.lifequest.util.SharePrivacy(true, true), st.today)
        java.io.File(dir, "year_story_named.png").outputStream().use { named.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) }
    }

    @Test
    fun visualQualityCanBeChosenInSettings() {
        TestSupport.seedDemo(rule, still)
        rule.setContent { TestSupport.Host(still) { hu.voxbenedicta.lifequest.feature.settings.SettingsScreen(it) } }
        pump()
        rule.onNodeWithTag("vq_CALM").performScrollTo().performClick()
        settle { container.settings.current.visualQuality == hu.voxbenedicta.lifequest.domain.settings.VisualQuality.CALM }
        pump()
        shot("settings_visual")
    }
}
