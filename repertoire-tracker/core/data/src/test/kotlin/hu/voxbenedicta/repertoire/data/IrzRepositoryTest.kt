package hu.voxbenedicta.repertoire.data

import android.net.Uri
import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.repertoire.data.irz.IrzImporter
import hu.voxbenedicta.repertoire.domain.irz.ActivityKind
import hu.voxbenedicta.repertoire.domain.irz.ArtProject
import hu.voxbenedicta.repertoire.domain.irz.Creation
import hu.voxbenedicta.repertoire.domain.irz.CreationKind
import hu.voxbenedicta.repertoire.domain.irz.Dimension
import hu.voxbenedicta.repertoire.domain.irz.Evidence
import hu.voxbenedicta.repertoire.domain.irz.EvidenceSource
import hu.voxbenedicta.repertoire.domain.irz.IrzActivity
import hu.voxbenedicta.repertoire.domain.irz.Knowledge
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeLink
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeState
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeType
import hu.voxbenedicta.repertoire.domain.irz.LifePhase
import hu.voxbenedicta.repertoire.domain.irz.LinkRole
import hu.voxbenedicta.repertoire.domain.irz.Material
import hu.voxbenedicta.repertoire.domain.irz.MaterialFormat
import hu.voxbenedicta.repertoire.domain.irz.MaterialRole
import hu.voxbenedicta.repertoire.domain.irz.Perspective
import hu.voxbenedicta.repertoire.domain.irz.ProjectKind
import hu.voxbenedicta.repertoire.domain.irz.ProjectStatus
import hu.voxbenedicta.repertoire.domain.irz.ProjectStep
import hu.voxbenedicta.repertoire.domain.irz.Stage
import hu.voxbenedicta.repertoire.domain.irz.WorkSection
import hu.voxbenedicta.repertoire.domain.milestone.Achievement
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.progress.ProgressCommand
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

@RunWith(AndroidJUnit4::class)
@Config(sdk = [34])
class IrzRepositoryTest {
    private lateinit var env: TestEnv
    private var a = 0L
    private var b = 0L

    @Before
    fun setUp() = runTest {
        env = TestEnv("irz-test")
        env.context.filesDir.resolve("materials").deleteRecursively()
        a = env.repertoire.savePiece(env.draft(16, "Fúga"))
        b = env.repertoire.savePiece(env.draft(8, "Korál"))
    }

    @After
    fun tearDown() = env.close()

    private suspend fun data() = env.irz.data.first()

    private fun xml(bars: Int) = "<?xml version=\"1.0\"?><score-partwise><part-list><score-part id=\"P1\"><part-name>x</part-name></score-part></part-list><part id=\"P1\">" +
        (1..bars).joinToString("") { "<measure number=\"$it\"><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration></note></measure>" } + "</part></score-partwise>"

    @Test
    fun levelsAreFreeInNumberAndOrder() = runTest {
        val ids = (1..11).map { env.irz.addLevel(a, "$it. szint") }
        assertEquals(11, data().levelsOf(a).size)
        val inserted = env.irz.addLevel(a, "Közé", at = 1)
        assertEquals(listOf(ids[0], inserted, ids[1]), data().levelsOf(a).take(3).map { it.id })
        env.irz.moveLevel(inserted, -5)
        assertEquals(inserted, data().levelsOf(a).first().id)
        env.irz.deleteLevel(ids[4])
        assertEquals(11, data().levelsOf(a).size)
        assertTrue(data().levelsOf(b).isEmpty())
    }

    @Test
    fun rewardsAreEarnedOnceAndNeverTakenAway() = runTest {
        val e = Evidence(pieceId = a, dimension = Dimension.HARMONY, stage = Stage.FORMING)
        val first = env.irz.addEvidence(listOf(e))
        assertEquals(20, first.xp)
        assertEquals(20L, env.irz.xp.first())
        assertTrue("the same again brings nothing", env.irz.addEvidence(listOf(e)).isEmpty)
        assertEquals("one more stage", 10, env.irz.addEvidence(listOf(e.copy(stage = Stage.RELIABLE))).xp)
        env.irz.addEvidence(listOf(e.copy(stage = Stage.AWAKENING)))
        data().evidence.forEach { env.irz.deleteEvidence(it.id) }
        env.repertoire.deletePiece(a)
        assertEquals(30L, env.irz.xp.first())
        assertEquals("an estimate is never stored", 0, env.irz.addEvidence(listOf(e.copy(pieceId = b, source = EvidenceSource.ESTIMATE))).rewards.size)
        assertTrue(data().evidence.isEmpty())
    }

    @Test
    fun irzXpIsPartOfTheOneLevel() = runTest {
        env.settings.update { it.copy(xpRules = it.xpRules.copy(musicianship = 1000)) }
        env.irz.addEvidence(listOf(Evidence(pieceId = a, dimension = Dimension.AURAL, stage = Stage.DEEPENED, source = EvidenceSource.RECORDED)))
        val r = env.repertoire.apply(a, ProgressCommand.SetBars(listOf(0), BarState.LEARNED))!!
        assertTrue(r.levelBefore.level > 1)
        assertEquals(r.levelBefore.totalXp + 12, r.levelAfter.totalXp)
    }

    @Test
    fun anIdeaTravelsAndBecomesTheMusiciansOwn() = runTest {
        val met = env.irz.saveKnowledge(Knowledge(type = KnowledgeType.SEQUENCE, name = " Kvintszekvencia "), KnowledgeLink(0, 0, a, startBar = 8, endBar = 11))
        assertTrue("meeting it earns nothing", met.rewards.isEmpty())
        val k = met.id
        assertEquals("Kvintszekvencia", data().net.find(k)!!.name)
        val second = env.irz.addLink(KnowledgeLink(0, k, b, role = LinkRole.MET))
        assertEquals(listOf(Achievement.TRAVELLING_IDEA), second.achievements)
        assertEquals(KnowledgeState.MET, data().net.state(k))
        val out = env.irz.saveCreation(Creation(kind = CreationKind.IMPROVISATION, title = "Este", pieceId = a), listOf(k))
        assertTrue(Achievement.FIRST_IMPROVISATION in out.achievements && Achievement.OWN_VOICE in out.achievements)
        assertEquals(KnowledgeState.APPLIED, data().net.state(k))
        env.irz.addLink(KnowledgeLink(0, k, b, role = LinkRole.APPLIED))
        assertEquals(KnowledgeState.CONNECTED, data().net.state(k))
        assertEquals(1, data().net.bridges.size)
        val child = env.irz.saveKnowledge(Knowledge(name = "Változat")).id
        assertTrue(env.irz.addRelation(k, child))
        assertFalse(env.irz.addRelation(child, k))
    }

    @Test
    fun ownMusicOutlivesTheWork() = runTest {
        val f = env.materials.putText("hang", "felvétel.m4a")
        val m = env.irz.addMaterial(Material(pieceId = a, role = MaterialRole.OWN_RECORDING, format = MaterialFormat.AUDIO, title = "Felvétel", fileName = f.name))
        env.irz.addMaterial(Material(pieceId = a, title = "Elemzés", format = MaterialFormat.TEXT))
        env.irz.saveCreation(Creation(title = "Fantázia", pieceId = a, materialId = m))
        env.irz.addActivity(IrzActivity(pieceId = a, kind = ActivityKind.VARY, discovery = "a nápolyi akkord!"))
        env.repertoire.deletePiece(a)
        val d = data()
        assertEquals(listOf("Fantázia"), d.creations.map { it.title })
        assertEquals(m, d.creations.single().materialId)
        assertEquals(listOf("Felvétel"), d.materials.map { it.title })
        assertEquals("a nápolyi akkord!", d.activities.single().discovery)
    }

    @Test
    fun oneFileIsStoredOnceAndDeletedWithItsLastUse() = runTest {
        val f1 = env.materials.putText("ugyanaz", "a.txt")
        val f2 = env.materials.putText("ugyanaz", "b.txt")
        assertEquals(f1.name, f2.name)
        val x = env.irz.addMaterial(Material(pieceId = a, title = "a", fileName = f1.name))
        val y = env.irz.addMaterial(Material(pieceId = b, title = "b", fileName = f2.name))
        env.irz.deleteMaterial(x)
        assertTrue(env.materials.exists(f1.name))
        env.irz.deleteMaterial(y)
        assertFalse(env.materials.exists(f1.name))
        assertFalse(env.materials.restore("../../databases/x", ByteArrayInputStream(byteArrayOf(1))))
    }

    @Test
    fun aWorkCanBelongToManyProjects() = runTest {
        env.repertoire.apply(a, ProgressCommand.SetBars((0..15).toList(), BarState.LEARNED))
        val p1 = env.irz.saveProject(ArtProject(kind = ProjectKind.CONCERT, title = "Adventi hangverseny", targetDay = 21000), listOf(a, b), listOf(ProjectStep(0, 0, "Műsor"), ProjectStep(0, 0, " "))).id
        val p2 = env.irz.saveProject(ArtProject(kind = ProjectKind.VIDEO, title = "Videó"), listOf(a), emptyList()).id
        assertEquals(listOf(p1, p2), data().projectsOf(a).map { it.id })
        assertEquals(1, data().stepsOf(p1).size)
        env.irz.setStepDone(data().stepsOf(p1).single().id, true)
        val project = data().projects.first { it.id == p1 }
        val done = env.irz.saveProject(project.copy(status = ProjectStatus.DONE), listOf(b, a), data().stepsOf(p1))
        assertEquals(listOf(Achievement.FIRST_PROJECT), done.achievements)
        assertEquals(listOf(b, a), data().worksOf(p1))
        assertTrue(data().stepsOf(p1).single().done)
        assertEquals("progress stays with the work", 16, env.repertoire.getPiece(a)!!.stats.learned)
        assertTrue(env.irz.saveProject(data().projects.first { it.id == p1 }, listOf(b, a), emptyList()).rewards.isEmpty())
    }

    @Test
    fun phaseAndPlaceAreRemembered() = runTest {
        env.irz.updateWork(a) { it.copy(lastBar = 11, lastPerspective = Perspective.LISTEN) }
        env.irz.setPhase(a, LifePhase.DEEPENING)
        val w = data().works.getValue(a)
        assertEquals(11, w.lastBar)
        assertEquals(LifePhase.DEEPENING, w.phase)
        assertEquals(Perspective.LISTEN, w.lastPerspective)
        env.irz.updateWork(999) { it.copy(lastBar = 1) }
        assertNull(data().works[999])
        env.irz.saveSection(WorkSection(0, a, "B", 12, 99))
        assertEquals(12..15, data().sectionsOf(a).single().bars)
    }

    // ---- import --------------------------------------------------------------------------

    private suspend fun target(): IrzImporter.Target = data().let { IrzImporter.Target(a, "Bach", "Fúga", it.levelsOf(a), it.materialsOf(a)) }

    private fun uri(name: String, bytes: ByteArray): Uri = Uri.parse("content://test/$name").also { u ->
        shadowOf(env.context.contentResolver).registerInputStreamSupplier(u) { ByteArrayInputStream(bytes) }
    }

    @Test
    fun looseFilesFindTheirLevels() = runTest {
        val importer = IrzImporter(env.irz)
        val plan = importer.analyse(
            listOf(uri("1_szint.musicxml", xml(16).toByteArray()), uri("2_szint.musicxml", xml(4).toByteArray()), uri("Fuga_eredeti.xml", xml(16).replace("C<", "D<").toByteArray()), uri("jegyzet.xml", "<a/>".toByteArray()), uri("ures.pdf", ByteArray(0))),
            target(),
        )
        assertEquals(listOf("#1", "#2"), plan.levels.map { it.ref })
        assertEquals(listOf(16L, 4L, 16L, null), plan.materials.map { it.length })
        assertEquals(listOf(MaterialRole.LEVEL_SCORE, MaterialRole.LEVEL_SCORE, MaterialRole.ORIGINAL_SCORE, MaterialRole.ANALYSIS), plan.materials.map { it.role })
        assertEquals(1, plan.problems.size)
        importer.commit(plan, a)
        assertEquals(2, data().levelsOf(a).size)
        assertEquals(4, data().materialsOf(a).size)
        // The same files again: the levels are recognised and the doubles are marked.
        val again = importer.analyse(listOf(uri("1_szint.musicxml", xml(16).toByteArray())), target())
        assertEquals(data().levelsOf(a).first().id, again.levels.single().existingId)
        assertTrue(again.materials.single().duplicate)
        importer.discard(again)
        assertTrue("a file in use survives a cancelled import", env.materials.exists(data().materialsOf(a).first().fileName))
    }

    @Test
    fun anArchiveWithAPackageIsUnpackedIntoTheWork() = runTest {
        val json = """{"format":"irz-package","version":1,"source":"AI","work":{"title":"Más mű"},
            "sections":[{"name":"Expozíció","from":1,"to":6}],
            "levels":[{"id":"v","name":"Váz"},{"id":"o","name":"Eredeti","original":true}],
            "materials":[{"title":"Váz","level":"v","file":"kotta/vaz.musicxml"},{"title":"Teljes","level":"o","content":${"\"" + xml(16).replace("\"", "\\\"") + "\""}},
              {"title":"Hiányzik","file":"nincs.pdf"},{"title":"Elemzés","role":"ANALYSIS","content":"# Forma"}],
            "knowledge":[{"type":"SEQUENCE","name":"Kvintszekvencia","bars":[9,12]}]}"""
        val out = ByteArrayOutputStream()
        ZipOutputStream(out).use { z ->
            z.putNextEntry(ZipEntry("kotta/vaz.musicxml")); z.write(xml(16).replace("C<", "E<").toByteArray())
            z.putNextEntry(ZipEntry("irz.json")); z.write(json.toByteArray())
            z.putNextEntry(ZipEntry("__MACOSX/x")); z.write(1)
            z.putNextEntry(ZipEntry("megjegyzes.txt")); z.write("szia".toByteArray())
        }
        val importer = IrzImporter(env.irz)
        val plan = importer.analyse(listOf(uri("csomag.zip", out.toByteArray())), target())
        assertTrue(plan.otherWork!!.contains("Más mű"))
        assertEquals(listOf("Váz"), plan.levels.map { it.name })
        assertEquals(listOf(MaterialRole.LEVEL_SCORE, MaterialRole.ORIGINAL_SCORE, MaterialRole.ANALYSIS, MaterialRole.ANALYSIS), plan.materials.map { it.role })
        assertEquals(1, plan.problems.size)
        importer.commit(plan, a)
        val d = data()
        assertEquals("Váz", d.levels.single { it.id == d.materials.first { m -> m.title == "Váz" }.levelId }.name)
        assertEquals(8, d.net.linksOf(d.net.knowledge.single().id).single().startBar)
        assertEquals("AI", d.materials.first().source)
        // Importing twice does not double what has a name.
        importer.commit(importer.analyse(listOf(uri("csomag.zip", out.toByteArray())), target()).copy(materials = emptyList()), a)
        val e = data()
        assertEquals(listOf(1, 1, 1), listOf(e.levels.size, e.sections.size, e.net.knowledge.size))
        assertEquals(1, e.net.links.size)
    }

    @Test
    fun pastedTextIsRecognised() = runTest {
        val importer = IrzImporter(env.irz)
        assertEquals(MaterialFormat.MUSICXML, importer.analyseText(xml(3), "Beillesztve", target()).materials.single().format)
        val text = importer.analyseText("## Harmóniai elemzés\nA téma…", "Harmóniai elemzés", target()).materials.single()
        assertEquals(MaterialFormat.TEXT, text.format)
        assertEquals(MaterialRole.ANALYSIS, text.role)
        assertEquals(1, importer.analyseText("Tessék: {\"levels\":[{\"name\":\"Váz\"}]}", "x", target()).levels.size)
        assertEquals(1, importer.analyseText("{\"format\":\"irz-package\", rossz", "x", target()).problems.size)
    }

    // ---- backup --------------------------------------------------------------------------

    @Test
    fun aFullArchiveBringsEverythingBackIncludingTheFiles() = runTest {
        val f = env.materials.putText(xml(16), "fuga.musicxml")
        val level = env.irz.addLevel(a, "Váz")
        env.irz.addMaterial(Material(pieceId = a, levelId = level, role = MaterialRole.LEVEL_SCORE, format = MaterialFormat.MUSICXML, title = "Váz", fileName = f.name, length = 16)).also { env.irz.setAnchor(it, 3, 2) }
        env.irz.saveSection(WorkSection(0, a, "A", 0, 7))
        env.irz.addEvidence(listOf(Evidence(pieceId = a, dimension = Dimension.HARMONY, stage = Stage.RELIABLE)))
        val k = env.irz.saveKnowledge(Knowledge(name = "Zárlat"), KnowledgeLink(0, 0, a)).id
        env.irz.saveCreation(Creation(title = "Saját", pieceId = a), listOf(k))
        env.irz.saveProject(ArtProject(title = "P"), listOf(a), listOf(ProjectStep(0, 0, "lépés")))
        env.irz.setPhase(a, LifePhase.LEARNING)
        val before = env.irz.backup()
        val xp = env.irz.xp.first()
        val out = ByteArrayOutputStream()
        env.backups.exportArchive(out)

        // Another device: nothing there.
        env.repertoire.deletePiece(a)
        env.materials.delete(f.name)
        assertFalse(env.materials.exists(f.name))
        env.backups.importJson(ByteArrayInputStream(out.toByteArray()))
        assertEquals(before, env.irz.backup())
        assertEquals(xp, env.irz.xp.first())
        assertTrue(env.materials.exists(f.name))
        assertEquals(xml(16), env.materials.file(f.name).readText())
    }

    @Test
    fun aBackupFrom51StillRestores() = runTest {
        env.irz.addLevel(a, "Váz")
        val old = """{"format":"repertoire-tracker-backup","version":4,"exportedAt":1,"pieces":[{"id":5,"composer":"Franck","title":"Korál","totalBars":4,"startEpochDay":1,"bars":"2222","barMax":"2222","transitions":"000","transitionMax":"000"}]}"""
        assertEquals(1, env.backups.importJson(ByteArrayInputStream(old.toByteArray())).pieces)
        assertTrue(data().levels.isEmpty())
        assertEquals(4, env.repertoire.getPiece(5)!!.stats.learned)
    }
}
