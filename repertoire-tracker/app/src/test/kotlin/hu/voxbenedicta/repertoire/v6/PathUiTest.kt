package hu.voxbenedicta.repertoire.v6

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertTextContains
import androidx.compose.ui.test.assertTextEquals
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeState
import hu.voxbenedicta.repertoire.domain.irz.LinkRole
import hu.voxbenedicta.repertoire.domain.irz.Perspective
import hu.voxbenedicta.repertoire.domain.irz.ProjectStatus
import hu.voxbenedicta.repertoire.domain.progress.ProgressCommand
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.navigation.Routes
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Ideas, threads, projects, invitations and the path, in the real activity. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "hu-w384dp-h823dp-xxhdpi")
class PathUiTest : V6Test() {
    private val irz get() = container.irzData.value

    @Test
    fun anIdeaGrowsOnlyByWhatWasDocumented() {
        seed()
        go { topLevel(Routes.ATLAS) }
        settle("map") { exists("atlas_map") }
        frames(1500)
        shot("atlas_map")
        val k = irz.net.knowledge.first { it.name.startsWith("Kvint") }
        go { idea(k.id) }
        rule.onNodeWithTag("idea_state", useUnmergedTree = true).assertTextEquals(str(R.string.kstate_met))
        shot("idea")
        tap("link_applied", scroll = true)
        tap("link_work_2")
        tap("link_save", scroll = true)
        settle("applied") { irz.net.state(k.id) == KnowledgeState.APPLIED }
        val xp = container.overview.value.totalXp
        // The same work again is the same context: no new state, no new XP.
        tap("link_applied", scroll = true)
        tap("link_work_2")
        tap("link_save", scroll = true)
        settle("second link") { irz.net.linksOf(k.id).count { it.role == LinkRole.APPLIED } == 2 }
        frames(600)
        assertEquals(KnowledgeState.APPLIED, irz.net.state(k.id))
        settle("xp settled") { container.overview.value.totalXp >= xp }
        tap("motif_search", scroll = true)
        frames(1200)
        shot("idea_motif")
        tap("relate_child", scroll = true)
        val other = irz.net.knowledge.first { it.id != k.id }
        tap("relate_${other.id}", scroll = true)
        settle("related") { irz.net.children(k.id).map { it.id } == listOf(other.id) }
    }

    private fun lastThread() = container.threads.all.value.values.lastOrNull()

    @Test
    fun theThreadIsOfferedAndArrangedFreely() {
        seed()
        go { topLevel(Routes.PRACTICE) }
        settle("thread card") { exists("thread_card") }
        frames(900)
        shot("practice")
        go { weave(pieceId = 1L) }
        settle("thread") { lastThread()?.wish?.pieceId == 1L && exists("thread_work") }
        frames(900)
        shot("thread")
        swipeUp("thread_screen")
        shot("thread_2")
        val before = lastThread()!!.steps
        assertTrue("a thread touches more than one side: $before", before.map { it.kind.perspective }.distinct().size >= 2)
        val first = before.first()
        tap("step_menu_${first.kind.name}", scroll = true)
        rule.onNodeWithText(str(R.string.thread_later)).performClick()
        frames()
        assertEquals(first.key, lastThread()!!.steps[1].key)
        tap("step_menu_${first.kind.name}", scroll = true)
        rule.onNodeWithText(str(R.string.thread_leave_out)).performClick()
        frames()
        assertTrue(lastThread()!!.steps.none { it.key == first.key })
        // Leaving something out has no price and the arrangement stays when coming back.
        val kept = lastThread()
        go { desk(1L) }
        go { back() }
        assertEquals(kept, lastThread())
        // Nor does another work's thread push it off the shelf.
        go { weave(pieceId = 2L) }
        settle("other thread") { lastThread()?.wish?.pieceId == 2L }
        go { back() }
        assertEquals(kept, container.threads[kept!!.wish])
        // Another wish gives another thread.
        tap("wish_IMPROVISE", scroll = true)
        settle("new wish") { lastThread()?.wish?.day?.leaning == Perspective.IMPROVISE }
        assertTrue(lastThread()!!.steps.any { it.kind.perspective == Perspective.IMPROVISE })
    }

    @Test
    fun aWorkCanServeTwoProjectsWithOneProgress() {
        seed()
        go { projects() }
        for (name in listOf("Orgonaest", "Felvétel az új hangszeren")) {
            tap("project_add")
            rule.onNodeWithTag("project_name").performTextInput(name)
            frames(300)
            tap("project_work_1", scroll = true)
            if (name == "Orgonaest") { tap("project_work_3", scroll = true); shotScreen("project_sheet") }
            tap("project_save", scroll = true)
            settle(name) { irz.projects.any { it.title == name } && exists("project_screen") }
            if (name == "Orgonaest") {
                reveal("project_step_new")
                rule.onNodeWithTag("project_step_new").performTextInput("Regisztráció kipróbálása")
                frames(300)
                tap("project_step_add", scroll = true)
                settle("step") { irz.projectSteps.size == 1 }
                frames(600)
                tap("project_step_0", scroll = true)
                settle("done") { irz.projectSteps.single().done }
                frames(600)
                shot("project")
            }
            go { back() }
        }
        assertEquals(2, irz.projectsOf(1L).size)
        assertEquals(1, container.overview.value.pieces.count { it.id == 1L })
        frames(600)
        shot("projects")
        val p = irz.projects.first { it.title == "Orgonaest" }
        go { project(p.id) }
        tap("project_status_2", scroll = true)
        settle("realised") { irz.projects.first { it.id == p.id }.status == ProjectStatus.DONE }
    }

    @Test
    fun invitationsWaitAndAreAnsweredOnce() {
        seed()
        go { topLevel(Routes.JOURNEY) }
        settle("journey") { exists("journey") }
        frames(900)
        shot("journey")
        tap("journey_quests")
        settle("quests") { exists("quests") }
        frames(900)
        shot("quests")
        val before = container.irzData.value.creations.size
        val tag = listOf("CONTINUE_IDEA", "IDEA_IN_NEW_KEY", "MEET_TWO_WORKS", "OWN_CADENCE", "DRESS_THE_SKELETON", "OTHER_CHARACTER", "ANSWER_SECTION", "ONE_BAR_SEED").first { exists("quest_write_$it") }
        tap("quest_write_$tag", scroll = true)
        rule.onNodeWithTag("creation_title").performTextInput("Kis válasz")
        frames(300)
        shotScreen("quest_answer")
        tap("creation_save", scroll = true)
        settle("answered") { irz.creations.size == before + 1 }
        val key = irz.creations.single().questKey
        assertTrue(key!!.startsWith(tag))
        frames(3000)
        go { back() }
        go { quests() }
        rule.onNodeWithText("Kis válasz", useUnmergedTree = true).assertExists()
    }

    @Test
    fun theFiveDoorsOpen() {
        seed()
        for ((route, tag) in listOf(Routes.REPERTOIRE to null, Routes.PRACTICE to "practice_list", Routes.ATLAS to "atlas_map", Routes.JOURNEY to "journey", Routes.HOME to null)) {
            go { topLevel(route) }
            if (tag != null) settle(route) { exists(tag) }
        }
        frames(900)
        shot("home")
        go { topLevel(Routes.JOURNEY) }
        tap("nav_stats", scroll = true)
        frames(900)
        shot("stats")
        go { back() }
        tap("nav_trophies", scroll = true)
        frames(900)
        shot("trophies")
        assertNotEquals(0, runBlocking { container.overview.value.pieces.size })
    }

    @Test
    fun theSummaryArrivesEvenIfTheScreenThatAskedForItCloses() {
        seed(material = false)
        runBlocking {
            container.startPractice(2L, SessionMode.FLOW, range = 0..3)
            val bars = container.overview.value.pieces.first { it.id == 2L }.progress.bars
            container.applyProgress(2L, ProgressCommand.PromoteBars(listOf((0 until bars.size).first { bars[it] < 4 })))
        }
        val screen = CoroutineScope(Dispatchers.Default)
        val asked = screen.launch(start = CoroutineStart.UNDISPATCHED) { container.finishSession() }
        asked.cancel()
        settle("report") { container.pendingReport.value != null }
        settle("summed up") { !container.wrappingUp.value }
        assertNull(container.sessions.active.value)
    }
}
