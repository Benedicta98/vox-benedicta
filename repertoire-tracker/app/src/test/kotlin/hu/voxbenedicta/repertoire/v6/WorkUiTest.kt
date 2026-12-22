package hu.voxbenedicta.repertoire.v6

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertTextContains
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextClearance
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.repertoire.MainActivity
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.irz.ActivityKind
import hu.voxbenedicta.repertoire.domain.irz.Dimension
import hu.voxbenedicta.repertoire.domain.irz.EvidenceSource
import hu.voxbenedicta.repertoire.domain.irz.LifePhase
import hu.voxbenedicta.repertoire.domain.irz.MaterialRole
import hu.voxbenedicta.repertoire.domain.irz.Perspective
import hu.voxbenedicta.repertoire.domain.irz.Stage
import hu.voxbenedicta.repertoire.domain.irz.score.EarTraining
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

private fun MainActivity.sendForTest(intent: android.content.Intent) =
    MainActivity::class.java.getDeclaredMethod("onNewIntent", android.content.Intent::class.java).apply { isAccessible = true }.invoke(this, intent)

/** The work's world and its desk in the real activity. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "hu-w384dp-h823dp-xxhdpi")
class WorkUiTest : V6Test() {
    private val irz get() = container.irzData.value

    @Test
    fun aWorkShowsItsLevelsAndFourSides() {
        seed()
        go { openPiece(1L) }
        settle("work") { exists("work_constellation") }
        frames(1600)
        shot("work_heart")
        swipeUp("work_world")
        shot("work_heart_2")
        swipeUp("work_world")
        shot("work_heart_3")
        for (p in Perspective.entries) {
            rule.runOnUiThread { container.navigatorForTests!!.back() }
            frames()
            go { openSide(1L, p) }
            settle(p.name) { exists("realm_${p.name}") }
            frames(900)
            shot("side_${p.name.lowercase()}")
        }
    }

    @Test
    fun changingTheLevelKeepsTheMusicalPlace() {
        seed()
        go { desk(1L) }
        tap("desk_place")
        rule.onNodeWithTag("jump_bar").performTextClearance()
        rule.onNodeWithTag("jump_bar").performTextInput("13")
        frames(300)
        shotScreen("desk_jump")
        tap("jump_go", scroll = true)
        rule.onNodeWithTag("desk_place").assertTextContains(str(R.string.bar_one, 13), substring = true)
        val level = irz.levelsOf(1L).first()
        val score = irz.materialsOf(1L).first { it.levelId == level.id }
        tap("layer_${score.id}")
        rule.onNodeWithTag("desk_title", useUnmergedTree = true).assertTextContains(level.name)
        rule.onNodeWithTag("desk_place").assertTextContains(str(R.string.bar_one, 13), substring = true)
        // As a piano roll (the engraved page needs a real browser, which this test does not have).
        tap("desk_menu")
        rule.onNodeWithText(str(R.string.desk_as_roll)).performClick()
        frames(900)
        shot("desk_roll")
        // Leaving remembers the place for next time and for the work's world.
        go { back() }
        settle("remembered") { irz.works[1L]?.lastBar == 12 && irz.works[1L]?.lastLevelId == level.id }
    }

    @Test
    fun finishingAtTheDeskKeepsWhatWasFoundAndCostsNothingWhenEmpty() {
        seed()
        val before = container.overview.value.totalXp
        go { desk(1L, hu.voxbenedicta.repertoire.feature.work.DeskArgs(range = 4..7, kind = ActivityKind.ANALYSE)) }
        tap("desk_done")
        rule.onNodeWithTag("after_discovery").performTextInput("Minden lépés egy kvinttel lejjebb jut.")
        frames(300)
        shotScreen("after")
        tap("after_stage_1", scroll = true)
        tap("after_save", scroll = true)
        settle("activity") { irz.activitiesOf(1L).isNotEmpty() && irz.evidenceOf(1L).isNotEmpty() }
        val a = irz.activitiesOf(1L).single()
        assertEquals(ActivityKind.ANALYSE, a.kind)
        assertTrue(a.discovery.startsWith("Minden"))
        assertEquals(Dimension.HARMONY, irz.evidenceOf(1L).single().dimension)
        settle("xp") { container.overview.value.totalXp > before }
        // An empty page is fine and earns nothing.
        val xp = container.overview.value.totalXp
        go { desk(1L) }
        tap("desk_done")
        tap("after_save", scroll = true)
        settle("second") { irz.activitiesOf(1L).size == 2 }
        frames(900)
        assertEquals(xp, container.overview.value.totalXp)
    }

    @Test
    fun aTakeIsKeptUnlessItIsThrownAway() {
        var on = false
        container.takeSource = {
            object : hu.voxbenedicta.repertoire.media.TakeSource {
                private var f: java.io.File? = null
                override fun start(file: java.io.File) = true.also { f = file; file.writeBytes(ByteArray(4_000) { 7 }); on = true }
                override fun level() = 0.4f
                override fun stop(): java.io.File? = f.also { f = null; on = false }
            }
        }
        org.robolectric.Shadows.shadowOf(androidx.test.core.app.ApplicationProvider.getApplicationContext<android.app.Application>())
            .grantPermissions(android.Manifest.permission.RECORD_AUDIO)
        fun takes() = irz.materials.filter { it.role == MaterialRole.OWN_RECORDING }
        /** The meter reads the device clock, so the take has to last on that clock too. */
        fun record(ms: Long) {
            tap("desk_record")
            assertTrue("recording", on)
            org.robolectric.shadows.ShadowSystemClock.advanceBy(java.time.Duration.ofMillis(ms))
            frames(300)
        }
        seed()
        // Left in the middle of recording: the music is kept with its work.
        go { desk(1L) }
        record(20_000)
        go { back() }
        settle("kept by itself") { takes().size == 1 }
        assertEquals(1L, takes().single().pieceId)
        assertTrue(container.materials.file(takes().single().fileName!!).length() == 4_000L)
        assertTrue("the microphone is let go", !on)
        // Thrown away on purpose: gone.
        go { desk(1L) }
        record(20_000)
        tap("desk_record")
        settle("naming") { exists("record_save") }
        shotScreen("take_keep")
        rule.onNodeWithText(str(R.string.record_drop)).performClick()
        frames(900)
        assertEquals(1, takes().size)
        // A touch by mistake is not a recording.
        record(300)
        go { back() }
        frames(900)
        assertEquals(1, takes().size)
    }

    @Test
    fun aPastedPackageIsShownBeforeItIsAdded() {
        seed(material = false)
        go { desk(2L) }
        tap("desk_import")
        shotScreen("import")
        tap("import_paste", scroll = true)
        rule.onNodeWithTag("import_text").performTextInput(
            """Íme a kért anyag:
            {"format":"irz-package","version":1,"source":"Tetszőleges MI","levels":[{"id":"1","name":"Csak a dallam"}],
             "sections":[{"name":"Első gondolat","from":1,"to":8}],
             "materials":[{"title":"Harmóniai elemzés","role":"ANALYSIS","content":"# Elemzés\n\nA **5–8. ütem** szekvencia."}],
             "knowledge":[{"type":"SEQUENCE","name":"Terclépcső","pattern":"I–vi–IV–ii","bars":[5,8]}]}""",
        )
        tap("import_analyse", scroll = true)
        settle("plan") { exists("plan_accept") }
        shotScreen("import_plan")
        assertTrue("nothing is attached before it is accepted", irz.materialsOf(2L).isEmpty() && irz.levelsOf(2L).isEmpty())
        tap("plan_accept", scroll = true)
        settle("added") { irz.materialsOf(2L).size == 1 && irz.levelsOf(2L).size == 1 && irz.sectionsOf(2L).size == 1 && irz.net.ofWork(2L).size == 1 }
        assertEquals(MaterialRole.ANALYSIS, irz.materialsOf(2L).single().role)
        assertEquals(4, irz.net.linksOf(irz.net.ofWork(2L).single().id).single().startBar)
        settle("text") { exists("desk_title") }
        frames(900)
        shot("desk_text")
    }

    @Test
    fun aListeningRoundBecomesRecordedEvidence() {
        seed()
        go { ear(1L) }
        settle("start") { exists("ear_start") }
        frames(600)
        shot("ear_start")
        tap("ear_start", scroll = true)
        repeat(EarTraining.QUESTIONS) { i ->
            settle("question $i") { exists("ear_option_0") }
            tap("ear_option_0", scroll = true)
            if (i == 0) shot("ear_question")
            tap("ear_next", scroll = true)
        }
        rule.onNodeWithTag("ear_result").assertIsDisplayed()
        shot("ear_result")
        tap("ear_done", scroll = true)
        settle("evidence") { irz.evidenceOf(1L).any { it.dimension == Dimension.AURAL } }
        val e = irz.evidenceOf(1L).single()
        assertEquals(EvidenceSource.RECORDED, e.source)
        assertEquals(8, irz.activitiesOf(1L).single().total)
        assertNull("the bar map is untouched by a listening round", irz.works[1L]?.phase)
    }

    @Test
    fun theMirrorAndThePhaseBelongToTheMusician() {
        seed()
        go { openPiece(1L) }
        tap("work_phase", scroll = true)
        shotScreen("phase")
        tap("phase_DEEPENING", scroll = true)
        settle("phase") { irz.works[1L]?.phase == LifePhase.DEEPENING }
        tap("open_mirror", scroll = true)
        shotScreen("mirror")
        tap("mirror_INTERPRETATION_2", scroll = true)
        tap("mirror_save", scroll = true)
        settle("evidence") { irz.evidenceOf(1L).isNotEmpty() }
        val e = irz.evidenceOf(1L).single()
        assertEquals(Dimension.INTERPRETATION to Stage.RELIABLE, e.dimension to e.stage)
        assertEquals(EvidenceSource.SELF, e.source)
        frames(2500)
        shot("work_development")
    }

    @Test
    fun aSharedTextFindsItsWorkAndAForeignPathIsNotTaken() {
        seed(material = false)
        val send = android.content.Intent(android.content.Intent.ACTION_SEND).setType("text/plain")
        // Another app may not point at a file of this one.
        rule.runOnUiThread { rule.activity.sendForTest(android.content.Intent(send).putExtra(android.content.Intent.EXTRA_STREAM, android.net.Uri.parse("file:///data/data/hu.voxbenedicta.repertoire/databases/x"))) }
        frames()
        assertNull(container.incoming.value)
        rule.runOnUiThread { rule.activity.sendForTest(android.content.Intent(send).putExtra(android.content.Intent.EXTRA_TEXT, "# Elemzés\n\nA 3. ütem álzárlat.")) }
        frames()
        tap("incoming_2", scroll = true)
        settle("plan") { exists("plan_accept") }
        shotScreen("incoming")
        tap("plan_accept", scroll = true)
        settle("kept") { irz.materialsOf(2L).size == 1 }
        val m = irz.materialsOf(2L).single()
        val text = m.text ?: container.materials.file(m.fileName!!).readText()
        assertTrue(text.contains("álzárlat"))
        settle("closed") { container.incoming.value == null }
    }
}
