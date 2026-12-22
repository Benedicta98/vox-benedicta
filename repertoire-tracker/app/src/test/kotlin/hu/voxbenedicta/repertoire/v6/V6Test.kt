package hu.voxbenedicta.repertoire.v6

import android.os.Looper
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipe
import androidx.test.core.app.ApplicationProvider
import com.github.takahirom.roborazzi.captureRoboImage
import com.github.takahirom.roborazzi.captureScreenRoboImage
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.MainActivity
import hu.voxbenedicta.repertoire.RepertoireApp
import hu.voxbenedicta.repertoire.data.irz.IrzImporter
import hu.voxbenedicta.repertoire.domain.irz.Knowledge
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeLink
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeType
import hu.voxbenedicta.repertoire.domain.irz.LinkRole
import hu.voxbenedicta.repertoire.domain.irz.WorkSection
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.feature.home.DemoData
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.robolectric.Shadows.shadowOf

/** What every 6.0 screen test needs: the real activity, a repertoire, and real material attached to it. */
abstract class V6Test {
    @get:Rule
    val rule = createAndroidComposeRule<MainActivity>()

    protected val container: AppContainer get() = ApplicationProvider.getApplicationContext<RepertoireApp>().container

    protected fun seed(settings: AppSettings = AppSettings(), material: Boolean = true) {
        container.settings.replace(settings)
        runBlocking {
            container.backups.restore(DemoData.build(container.time.today(), container.time.zone()), restoreSettings = false)
            container.repertoire.reconcileAchievements()
            if (material) attach()
        }
        rule.waitUntil(10_000) { container.overview.value.pieces.size == DemoData.PIECE_COUNT && container.irzData.value.loaded && (!material || container.irzData.value.materials.size == 3) }
        rule.mainClock.autoAdvance = false
        rule.mainClock.advanceTimeBy(1500)
    }

    protected val piece get() = container.overview.value.pieces.first { it.id == 1L }

    /** The original and two plainer levels as MusicXML, three sections, ideas shared with a second work. */
    private suspend fun attach() {
        val p = container.repertoire.getPiece(1L)!!
        val n = p.totalBars
        val levels = """[{"id":"A","name":"Négyszólamú váz","description":"csak a harmóniák"},{"id":"B","name":"Dallam és basszus","description":"a két szélső szólam"}]"""
        fun m(title: String, role: String, level: String?, density: Int) =
            """{"title":"$title","role":"$role",${level?.let { "\"level\":\"$it\"," } ?: ""}"content":${kotlinx.serialization.json.JsonPrimitive(musicXml(n, density))}}"""
        val pkg = """{"format":"irz-package","version":1,"source":"teszt","work":{"composer":"${p.composer}","title":"${p.title}"},"levels":$levels,
            "materials":[${m("Eredeti", "ORIGINAL_SCORE", null, 4)},${m("Váz", "LEVEL_SCORE", "A", 1)},${m("Kétszólamú", "LEVEL_SCORE", "B", 2)}]}"""
        val target = IrzImporter.Target(p.id, p.composer, p.title, emptyList(), emptyList())
        val plan = container.importer.analyseText(pkg, "teszt", target)
        check(plan.problems.isEmpty()) { plan.problems }
        container.importer.commit(plan, p.id)
        container.irz.saveSection(WorkSection(0, p.id, "Főtéma", 0, n / 3 - 1))
        container.irz.saveSection(WorkSection(0, p.id, "Melléktéma", n / 3, 2 * n / 3 - 1))
        container.irz.saveSection(WorkSection(0, p.id, "Kidolgozás és visszatérés", 2 * n / 3, n - 1))
        val seq = container.irz.saveKnowledge(Knowledge(0, KnowledgeType.SEQUENCE, "Kvintlépéses szekvencia", "vi–ii–V–I"), KnowledgeLink(0, 0, 1L, null, LinkRole.MET, 4, 7)).id
        container.irz.addLink(KnowledgeLink(0, seq, 2L, null, LinkRole.MET, 0, 3))
        container.irz.saveKnowledge(Knowledge(0, KnowledgeType.CADENCE, "Álzárlat", "V–vi"), KnowledgeLink(0, 0, 1L, null, LinkRole.MET, 8, 8))
    }

    /** Runs what is posted to the main looper, then [ms] of frames. */
    protected fun frames(ms: Long = 700) {
        shadowOf(Looper.getMainLooper()).idle()
        rule.mainClock.advanceTimeBy(ms)
        shadowOf(Looper.getMainLooper()).idle()
    }

    protected fun settle(what: String, done: () -> Boolean) {
        repeat(400) {
            if (done()) return
            Thread.sleep(10)
            shadowOf(Looper.getMainLooper()).idle()
            rule.mainClock.advanceTimeBy(48)
        }
        assertTrue("timed out waiting for: $what", done())
    }

    protected fun exists(tag: String): Boolean = rule.onAllNodesWithTag(tag, useUnmergedTree = true).fetchSemanticsNodes().isNotEmpty()

    protected fun tap(tag: String, scroll: Boolean = false) {
        settle(tag) { exists(tag) }
        if (scroll) reveal(tag)
        rule.onNodeWithTag(tag, useUnmergedTree = true).performClick()
        frames()
    }

    /** Scrolls the nearest scrollable parent until [tag] is fully inside it (performScrollTo waits for a clock that stands still here). */
    protected fun reveal(tag: String) {
        repeat(12) {
            val node = rule.onNodeWithTag(tag, useUnmergedTree = true).fetchSemanticsNode()
            var parent = node.parent
            while (parent != null && SemanticsActions.ScrollBy !in parent.config) parent = parent.parent
            val box = parent?.boundsInRoot ?: return
            val top = node.positionInRoot.y
            val bottom = top + node.size.height
            val delta = when {
                bottom > box.bottom - 24f -> bottom - box.bottom + 60f
                top < box.top + 24f -> top - box.top - 60f
                else -> return
            }
            val scroll = parent.config[SemanticsActions.ScrollBy].action ?: return
            rule.runOnUiThread { scroll(0f, delta) }
            frames(700)
        }
    }

    protected fun go(route: hu.voxbenedicta.repertoire.navigation.Navigator.() -> Unit) {
        rule.runOnUiThread { container.navigatorForTests!!.route() }
        frames(1200)
    }

    protected fun shot(name: String, dir: String = "v6") = rule.onRoot().captureRoboImage("build/screenshots/$dir/$name.png")

    /** With a bottom sheet or dialog, which live in windows of their own. */
    protected fun shotScreen(name: String) {
        frames(900)
        captureScreenRoboImage("build/screenshots/v6/$name.png")
    }

    protected fun swipeUp(tag: String, times: Int = 1) = repeat(times) {
        rule.onNodeWithTag(tag).performTouchInput { swipe(Offset(centerX, height * 0.85f), Offset(centerX, height * 0.25f), 500) }
        frames(500)
    }

    protected fun str(id: Int, vararg args: Any) = ApplicationProvider.getApplicationContext<RepertoireApp>().getString(id, *args)

    companion object {
        /** A small but real score: a falling-fifths sequence with [density] melody notes a bar over a bass. */
        fun musicXml(bars: Int, density: Int): String = buildString {
            append("""<?xml version="1.0" encoding="UTF-8"?><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>Zongora</part-name></score-part></part-list><part id="P1">""")
            val roots = intArrayOf(0, 3, 6, 2, 5, 1, 4, 0) // scale degrees
            val names = "CDEFGAB"
            val melody = kotlin.random.Random(7)
            for (b in 0 until bars) {
                append("""<measure number="${b + 1}">""")
                if (b == 0) append("""<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>""")
                val root = roots[(b + b / 8) % 8]
                append("""<harmony><root><root-step>${names[root]}</root-step></root><kind>${if (root in intArrayOf(1, 2, 5)) "minor" else if (root == 6) "diminished" else "major"}</kind></harmony>""")
                val dur = 16 / density
                val type = when (density) { 1 -> "whole"; 2 -> "half"; else -> "quarter" }
                for (k in 0 until density) {
                    val deg = if (k == 0) root + 4 else root + intArrayOf(4, 2, 7, 0, 9)[melody.nextInt(5)]
                    append("""<note><pitch><step>${names[deg % 7]}</step><octave>${4 + deg / 7}</octave></pitch><duration>$dur</duration><voice>1</voice><type>$type</type><staff>1</staff></note>""")
                }
                append("""<backup><duration>16</duration></backup><note><pitch><step>${names[root]}</step><octave>3</octave></pitch><duration>16</duration><voice>5</voice><type>whole</type><staff>2</staff></note></measure>""")
            }
            append("</part></score-partwise>")
        }
    }
}
