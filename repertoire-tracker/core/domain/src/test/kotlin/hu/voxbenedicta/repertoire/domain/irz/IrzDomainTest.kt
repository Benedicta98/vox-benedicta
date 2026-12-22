package hu.voxbenedicta.repertoire.domain.irz

import hu.voxbenedicta.repertoire.domain.backup.BackupCodec
import hu.voxbenedicta.repertoire.domain.backup.BackupFile
import hu.voxbenedicta.repertoire.domain.engage.Energy
import hu.voxbenedicta.repertoire.domain.model.LevelArray
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.xp.XpRules
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class IrzDomainTest {
    private val day = 86_400_000L

    private fun piece(id: Long, bars: String, tr: String = "0".repeat(bars.length - 1), category: PieceCategory = PieceCategory.ACTIVE, last: Long? = null, done: Long? = null, favorite: Boolean = false): Piece {
        val b = LevelArray.decode(bars, bars.length)
        val t = LevelArray.decode(tr, tr.length)
        return Piece(
            id = id, composer = "Bach", title = "Mű $id", totalBars = bars.length, startEpochDay = 0, category = category,
            lastPracticedAt = last?.let { it * day }, completedAt = done?.let { it * day }, favorite = favorite, progress = PieceProgress(b, b, t, t),
        )
    }

    private fun ev(d: Dimension, s: Stage, src: EvidenceSource, at: Long, piece: Long = 1, section: Long? = null, level: Long? = null) =
        Evidence(at, piece, d, s, src, section, level, null, at * day, at)

    // ---- development ----

    @Test
    fun learningTheNotesSaysNothingAboutTheOtherSides() {
        val p = piece(1, "4".repeat(20), "2".repeat(19), last = 400, done = 10)
        val m = Development.map(p, emptyList(), 401)
        assertEquals(Stage.DEEPENED, m[Dimension.TECHNIQUE].headline!!.stage)
        assertEquals(EvidenceSource.ESTIMATE, m[Dimension.TECHNIQUE].headline!!.source)
        assertEquals(Stage.DEEPENED, m[Dimension.LONG_TERM].headline!!.stage)
        for (d in Dimension.entries - Development.ESTIMATED) assertNull("$d must stay unexplored", m[d].headline)
        assertEquals(0, m.explored)
    }

    @Test
    fun sourcesStaySeparateAndAnEstimateNeverOverridesTheMusician() {
        val p = piece(1, "4".repeat(8))
        val m = Development.map(p, listOf(ev(Dimension.TECHNIQUE, Stage.FORMING, EvidenceSource.SELF, 100)), 101)
        assertEquals(Stage.FORMING, m[Dimension.TECHNIQUE].headline!!.stage)
        assertEquals(Stage.DEEPENED, m[Dimension.TECHNIQUE].estimate!!.stage)

        val both = listOf(ev(Dimension.AURAL, Stage.DEEPENED, EvidenceSource.SELF, 100), ev(Dimension.AURAL, Stage.FORMING, EvidenceSource.RECORDED, 90))
        val r = Development.map(p, both, 101)[Dimension.AURAL]
        assertEquals("a fresh recording leads", EvidenceSource.RECORDED, r.headline!!.source)
        assertTrue(r.disagreement)
        // An old recording gives way to a newer judgement.
        val old = Development.map(p, listOf(both[0], ev(Dimension.AURAL, Stage.FORMING, EvidenceSource.RECORDED, 10)), 101)[Dimension.AURAL]
        assertEquals(EvidenceSource.SELF, old.headline!!.source)
    }

    @Test
    fun scopesDoNotLeakIntoEachOther() {
        val p = piece(1, "33330000")
        val list = listOf(ev(Dimension.HARMONY, Stage.RELIABLE, EvidenceSource.SELF, 5, section = 7), ev(Dimension.HARMONY, Stage.AWAKENING, EvidenceSource.SELF, 6, level = 3))
        assertEquals(Stage.RELIABLE, Development.map(p, list, 9, sectionId = 7, range = 0..3)[Dimension.HARMONY].headline!!.stage)
        assertEquals(Stage.RELIABLE, Development.map(p, list, 9, sectionId = 7, range = 0..3)[Dimension.TECHNIQUE].estimate!!.stage)
        assertNull(Development.map(p, list, 9, sectionId = 8, range = 4..7)[Dimension.HARMONY].headline)
        assertEquals(Stage.AWAKENING, Development.map(p, list, 9, levelId = 3)[Dimension.HARMONY].headline!!.stage)
        assertNull("no estimate for a level", Development.map(p, list, 9, levelId = 3)[Dimension.TECHNIQUE].estimate)
    }

    @Test
    fun phasesFollowTheWorksLife() {
        assertEquals(LifePhase.LEARNING, PhaseAdvisor.suggest(piece(1, "2200"), 3))
        assertEquals(LifePhase.REACTIVATING, PhaseAdvisor.suggest(piece(1, "2200"), 60))
        assertEquals(LifePhase.MAINTAINING, PhaseAdvisor.suggest(piece(1, "2222"), 3))
        assertEquals(LifePhase.DEEPENING, PhaseAdvisor.suggest(piece(1, "3333"), 3))
        assertEquals(LifePhase.MAINTAINING, PhaseAdvisor.suggest(piece(1, "3333", category = PieceCategory.MAINTAINED), 3))
        assertEquals("the musician decides", LifePhase.DEEPENING, PhaseAdvisor.phaseOf(piece(1, "2200"), WorkState(1, LifePhase.DEEPENING), 90))
    }

    // ---- places ----

    @Test
    fun aScoreWithTheSameBarsKeepsTheExactPlace() {
        val m = PlaceMap(48, 48, emptyList())
        assertEquals(Place(11, true), m.toMaterial(11))
        assertEquals(Place(11, true), m.toBar(11))
    }

    @Test
    fun pagesAndTimesAreInterpolatedBetweenAnchors() {
        // Five pages, 100 bars; page 1 starts at bar 0, page 3 at bar 40.
        val pages = PlaceMap(100, 5, listOf(Anchor(1, 0, 0), Anchor(1, 40, 2), Anchor(1, 60, 2)))
        assertEquals(Place(2, true), pages.toMaterial(40))
        assertEquals("between two anchors on one page", Place(2, true), pages.toMaterial(50))
        assertFalse(pages.toMaterial(20).exact)
        assertEquals(1L, pages.toMaterial(20).value)
        assertTrue(pages.toMaterial(99).value in 2..4)
        assertEquals(Place(40, true), pages.toBar(2))

        val audio = PlaceMap(10, 100_000, listOf(Anchor(1, 0, 4_000), Anchor(1, 5, 54_000)), stepped = false)
        assertEquals(Place(24_000, false), audio.toMaterial(2))
        assertEquals(Place(5, true), audio.toBar(54_000))
        assertEquals(2L, audio.toBar(24_500).value)
        assertEquals(9L, audio.toBar(100_000).value)
    }

    @Test
    fun contradictoryOrOutOfRangeAnchorsDoNoHarm() {
        val m = PlaceMap(20, 4, listOf(Anchor(1, 5, 3), Anchor(1, 10, 1), Anchor(1, 90, 2), Anchor(1, 12, 99)))
        assertEquals(Place(3, true), m.toMaterial(5))
        assertTrue(m.toMaterial(19).value in 3..3)
        assertEquals(Place(0, false), PlaceMap(20, 0, emptyList()).toMaterial(3))
        for (b in -3..30) assertTrue(m.toMaterial(b).value in 0..3)
    }

    // ---- knowledge ----

    private fun link(id: Long, k: Long, piece: Long? = null, creation: Long? = null, role: LinkRole = LinkRole.MET) = KnowledgeLink(id, k, piece, creation, role)

    @Test
    fun meetingAnIdeaInManyWorksIsNotMastery() {
        val many = (1L..6L).map { link(it, 1, piece = it) }
        assertEquals(KnowledgeState.MET, KnowledgeNet.stateOf(many))
        assertEquals(KnowledgeState.RECOGNISED, KnowledgeNet.stateOf(many + link(7, 1, 1, role = LinkRole.HEARD)))
        val once = many + link(8, 1, 1, role = LinkRole.APPLIED) + link(9, 1, 1, role = LinkRole.APPLIED)
        assertEquals("twice in the same work is one context", KnowledgeState.APPLIED, KnowledgeNet.stateOf(once))
        assertEquals(KnowledgeState.CONNECTED, KnowledgeNet.stateOf(once + link(10, 1, creation = 3, role = LinkRole.APPLIED)))
    }

    @Test
    fun sharedIdeasBuildBridgesBetweenWorks() {
        val net = KnowledgeNet(
            listOf(Knowledge(1, name = "a"), Knowledge(2, name = "b"), Knowledge(3, name = "c")),
            listOf(link(1, 1, 10), link(2, 1, 20), link(3, 2, 20), link(4, 2, 10), link(5, 3, 30), link(6, 3, 10), link(7, 3, 10)),
            listOf(KnowledgeRelation(1, 2), KnowledgeRelation(2, 3)),
        )
        assertEquals(listOf(WorkBridge(10, 20, listOf(1, 2)), WorkBridge(10, 30, listOf(3))), net.bridges)
        assertTrue(net.wouldLoop(3, 1))
        assertFalse(net.wouldLoop(1, 3))
    }

    // ---- rewards ----

    @Test
    fun rewardsAreOnceOnlyAndStagesAddUp() {
        val a = IrzRewards.forEvidence(ev(Dimension.HARMONY, Stage.RELIABLE, EvidenceSource.SELF, 1))
        val b = IrzRewards.forEvidence(ev(Dimension.HARMONY, Stage.DEEPENED, EvidenceSource.SELF, 9))
        assertEquals(3, a.size)
        assertEquals(4, (a + b).distinctBy { it.key }.size)
        assertEquals(0, IrzRewards.forEvidence(ev(Dimension.HARMONY, Stage.DEEPENED, EvidenceSource.ESTIMATE, 1)).size)
        assertEquals(30L, IrzRewards.xp(a, XpRules()))
        assertEquals(0L, IrzRewards.xp(a, XpRules(musicianship = 0)))
        assertTrue(IrzRewards.forKnowledge(1, KnowledgeState.MET, 1, 1).isEmpty())
        assertEquals(2, IrzRewards.forKnowledge(1, KnowledgeState.CONNECTED, 1, 1).size)
    }

    @Test
    fun factsCountOnlyWhatIsDocumented() {
        val net = KnowledgeNet(
            listOf(Knowledge(1, name = "a"), Knowledge(2, name = "b")),
            listOf(link(1, 1, 1), link(2, 2, 2), link(3, 1, creation = 5, role = LinkRole.APPLIED), link(4, 2, creation = 5, role = LinkRole.APPLIED)),
        )
        val f = IrzFacts.of(
            evidence = listOf(ev(Dimension.AURAL, Stage.RELIABLE, EvidenceSource.SELF, 1), ev(Dimension.AURAL, Stage.FORMING, EvidenceSource.RECORDED, 2), ev(Dimension.TECHNIQUE, Stage.FORMING, EvidenceSource.SELF, 2)),
            activities = listOf(IrzActivity(1, 1, ActivityKind.HARMONIZE), IrzActivity(2, 2, ActivityKind.PLAY_LEVEL)),
            levels = (1L..3L).map { WorkLevel(it, 1, it.toInt(), "$it") },
            materials = (1L..3L).map { Material(it, 1, it, MaterialRole.LEVEL_SCORE, title = "") },
            creations = listOf(Creation(5, CreationKind.IMPROVISATION, "x", 1)), net = net, projects = emptyList(),
        )
        assertEquals(1, f.fourViewWorks)
        assertEquals(1, f.ladderWorks)
        assertEquals(1, f.improvisations)
        assertEquals(0, f.travellingIdeas)
        assertEquals(1, f.ownVoice)
        assertEquals(1, f.honestMirrors)
        assertEquals(0, f.keenEarWorks)
        assertEquals(0, f.wholeWorks)
    }

    // ---- weaving ----

    private fun rich(id: Long = 1, bars: String = "2222222200000000", phase: LifePhase = LifePhase.LEARNING, away: Int? = 2, project: Int? = null, favorite: Boolean = false) = WeaveWork(
        piece(id, bars, favorite = favorite), phase, away,
        sections = listOf(WorkSection(id * 10, id, "A", 0, 7), WorkSection(id * 10 + 1, id, "B", 8, 15)),
        levels = listOf(WorkLevel(id * 100, id, 0, "Váz"), WorkLevel(id * 100 + 1, id, 1, "Két szólam")),
        materials = listOf(
            Material(id * 1000, id, id * 100, MaterialRole.LEVEL_SCORE, MaterialFormat.MUSICXML, title = "l1"),
            Material(id * 1000 + 1, id, null, MaterialRole.REFERENCE_RECORDING, MaterialFormat.AUDIO, title = "ref"),
        ),
        projectInDays = project,
    )

    @Test
    fun onlyOffersWhatTheMaterialAllows() {
        val bare = WeaveWork(piece(1, "00000000"), LifePhase.LEARNING, null)
        val kinds = Weaver.steps(bare, WeaveInput(listOf(bare))).map { it.kind }
        for (k in listOf(ActivityKind.PLAY_LEVEL, ActivityKind.RECOGNISE, ActivityKind.LISTEN_REFERENCE, ActivityKind.IMPROVISE_MODEL, ActivityKind.PLAY_THROUGH, ActivityKind.MEMORY_PLAY, ActivityKind.COUNTERPOINT)) {
            assertFalse("$k is not possible yet", k in kinds)
        }
        assertNotNull(Weaver.weave(WeaveInput(listOf(bare), minutes = 20)))
        val w = rich()
        val all = Weaver.steps(w, WeaveInput(listOf(w))).associateBy { it.kind }
        assertEquals("a scored level is preferred", 100L, all[ActivityKind.PLAY_LEVEL]!!.levelId)
        assertEquals("the section with the frontier", 8..15, all[ActivityKind.PLAY_SECTION]!!.bars)
        assertTrue(ActivityKind.RECOGNISE in all)
    }

    @Test
    fun aThreadMixesPerspectivesAndFitsTheTime() {
        for (phase in LifePhase.entries) for (minutes in listOf(5, 12, 20, 30, 60)) for (energy in listOf(null, Energy.LOW, Energy.HIGH)) {
            val w = rich(phase = phase, bars = if (phase == LifePhase.LEARNING) "2222222200000000" else "3".repeat(16))
            val t = Weaver.weave(WeaveInput(listOf(w), minutes = minutes, energy = energy))!!
            assertTrue(t.steps.isNotEmpty())
            assertEquals(t.steps.size, t.steps.map { it.kind to it.pieceId }.distinct().size)
            if (t.steps.size >= 3) assertTrue("$phase $minutes", t.steps.map { it.kind.perspective }.distinct().size >= 2)
            if (minutes >= 12) assertTrue("$phase $minutes: ${t.minutes}", t.minutes <= minutes)
        }
    }

    @Test
    fun aSharedIdeaBringsInTheSecondWork() {
        val net = KnowledgeNet(
            listOf(Knowledge(7, KnowledgeType.SEQUENCE, "Kvintszekvencia")),
            listOf(KnowledgeLink(1, 7, 1, startBar = 8, endBar = 11), KnowledgeLink(2, 7, 2, startBar = 2, endBar = 5)),
        )
        val t = Weaver.weave(WeaveInput(listOf(rich(1), rich(2)), net, minutes = 45, focusPieceId = 1))!!
        assertEquals(1L, t.pieceId)
        assertEquals(7L, t.knowledgeId)
        assertEquals(2L, t.partnerPieceId)
        assertEquals(2..5, t.steps.last().bars)
        assertTrue(t.steps.any { it.kind == ActivityKind.IMPROVISE_MODEL && it.knowledgeId == 7L })
        assertTrue(WeaveReason.CHOSEN in t.reasons)
    }

    @Test
    fun concertsFavouritesAndMoodShiftTheChoice() {
        val near = Weaver.weave(WeaveInput(listOf(rich(1), rich(2, project = 10))))!!
        assertEquals(2L, near.pieceId)
        assertTrue(WeaveReason.PROJECT_NEAR in near.reasons)
        val t = Weaver.weave(WeaveInput(listOf(rich(1)), leaning = Perspective.IMPROVISE, minutes = 30))!!
        assertTrue(t.steps.count { it.kind.perspective == Perspective.IMPROVISE } >= 1)
        val alt = Weaver.alternatives(t.steps.first(), rich(1), WeaveInput(listOf(rich(1))), t.steps)
        assertTrue(alt.isNotEmpty() && alt.none { a -> t.steps.any { it.kind == a.kind } })
        assertNull(Weaver.weave(WeaveInput(emptyList())))
    }

    @Test
    fun questsComeFromTheRepertoireAndTurnPages() {
        val net = KnowledgeNet(listOf(Knowledge(7, KnowledgeType.SEQUENCE, "x")), listOf(KnowledgeLink(1, 7, 1), KnowledgeLink(2, 7, 2)))
        val pool = Quests.pool(listOf(rich(1), rich(2)), net)
        assertTrue(pool.any { it.template == QuestTemplate.MEET_TWO_WORKS && it.secondPieceId == 2L })
        val a = Quests.pick(pool, 3, 0)
        val b = Quests.pick(pool, 3, 1)
        assertEquals(3, a.size)
        assertTrue(a.none { it in b })
        assertEquals(3, a.map { it.template }.distinct().size)
        assertTrue(Quests.pool(listOf(rich(1)), KnowledgeNet.EMPTY, pool.map { it.key }.toSet()).isEmpty())
        assertTrue(Quests.pick(emptyList(), 1).isEmpty())
    }

    // ---- packages ----

    @Test
    fun readsAPackageTheWayAChatAssistantAnswers() {
        val text = """
            Szívesen! Itt a csomag:
            ```json
            { "format": "irz-package", "version": 1, "source": "Valamelyik AI",
              "work": {"composer": "J. S. Bach", "title": "Fúga", "bars": "48"},
              "sections": [ {"name": "Expozíció", "from": 1, "to": 9}, {"name": "rossz", "from": 9, "to": 3} ],
              "levels": [ {"id": "L1", "name": "Váz"}, {"id": "L2", "name": "Két szólam", "musicxml": "<score-partwise><part/></score-partwise>"} ],
              "materials": [
                {"title": "Harmóniai redukció", "level": "L1", "content": "<score-partwise></score-partwise>"},
                {"title": "Formai elemzés", "role": "ANALYSIS", "content": "## Forma", "format": "text"},
                {"title": "Üres"},
                {"title": "Videó", "url": "https://example.org/v", "perspective": "hallás"},
                {"title": "Rossz link", "url": "javascript:alert(1)"} ],
              "tasks": [ {"title": "Írj ellenszólamot", "perspective": "compose", "text": "…"} ],
              "knowledge": [ {"type": "szekvencia", "name": "Kvintszekvencia", "bars": [9, 14]}, {"type": "CADENCE", "name": "Zárlat", "bars": "46-48"} ],
              "ismeretlen": {"x": 1} }
            ```
            Jó gyakorlást!
        """.trimIndent()
        assertTrue(IrzPackageCodec.looksLikePackage(text))
        val p = IrzPackageCodec.decode(text)
        assertEquals(48, p.bars)
        assertEquals(listOf(PkgSection("Expozíció", 0, 8)), p.sections)
        assertEquals(listOf("L1", "L2"), p.levels.map { it.ref })
        assertEquals(
            listOf(MaterialRole.LEVEL_SCORE, MaterialRole.HARMONIC_REDUCTION, MaterialRole.ANALYSIS, MaterialRole.EAR_TRAINING, MaterialRole.COMPOSITION_TASK),
            p.materials.map { it.role },
        )
        assertEquals("L2", p.materials[0].levelRef)
        assertEquals(MaterialFormat.MUSICXML, p.materials[1].format)
        assertEquals(MaterialFormat.LINK, p.materials[3].format)
        assertEquals(listOf(KnowledgeType.SEQUENCE, KnowledgeType.CADENCE), p.knowledge.map { it.type })
        assertEquals(45 to 47, p.knowledge[1].startBar to p.knowledge[1].endBar)
        assertThrows(IrzPackageException::class.java) { IrzPackageCodec.decode("semmi") }
        assertThrows(IrzPackageException::class.java) { IrzPackageCodec.decode("{ \"levels\": [ }") }
        assertThrows(IrzPackageException::class.java) { IrzPackageCodec.decode("{ \"format\": \"irz-package\", \"version\": 9 }") }
    }

    @Test
    fun theRequestContainsASampleTheAppCanRead() {
        for (hu in listOf(true, false)) {
            val text = IrzPrompt.build(piece(1, "0000").copy(title = "Fúga \"kis\""), listOf(WorkSection(1, 1, "A", 0, 1)), emptyList(), "Harmóniai redukciót", hu)
            val p = IrzPackageCodec.decode(text)
            assertEquals("Fúga \"kis\"", p.title)
            assertEquals(4, p.bars)
            assertTrue(text.contains("1–2"))
        }
    }

    @Test
    fun fileNamesFindTheirPlace() {
        assertEquals(3, Classifier.level("BWV 542 - 3. szint.musicxml"))
        assertEquals(12, Classifier.level("level_12_full.mxl"))
        assertEquals(2, Classifier.level("L2 basszusvonal.xml"))
        assertNull(Classifier.level("BWV 542.pdf"))
        assertEquals(MaterialRole.HARMONIC_REDUCTION, Classifier.roleOfFile("Harmóniai_redukció.pdf", MaterialFormat.PDF))
        assertEquals(MaterialRole.LEVEL_SCORE, Classifier.roleOfFile("4_szint.mxl", MaterialFormat.MXL))
        assertEquals(MaterialRole.ORIGINAL_SCORE, Classifier.roleOfFile("BWV 542.pdf", MaterialFormat.PDF))
        assertEquals(MaterialRole.REFERENCE_RECORDING, Classifier.roleOfFile("koncert.mp3", MaterialFormat.AUDIO))
        assertEquals(MaterialFormat.MXL, MaterialFormat.ofFileName("A.MXL"))
        assertEquals(MaterialFormat.MUSICXML, MaterialFormat.ofMime("application/vnd.recordare.musicxml+xml"))
        assertEquals(MaterialFormat.MXL, MaterialFormat.ofMime("application/vnd.recordare.musicxml"))
    }

    @Test
    fun backupsKeepIrzDataAndOldOnesStillOpen() {
        val irz = IrzBackup(levels = listOf(WorkLevel(1, 2, 0, "Váz")), evidence = listOf(ev(Dimension.HARMONY, Stage.RELIABLE, EvidenceSource.RECORDED, 3)), rewards = listOf(IrzReward("a", 2)))
        val back = BackupCodec.decode(BackupCodec.encode(BackupFile(exportedAt = 1, irz = irz)))
        assertEquals(irz, back.irz)
        val old = BackupCodec.decode("""{"format":"repertoire-tracker-backup","version":4,"exportedAt":1}""")
        assertEquals(IrzBackup(), old.irz)
        // A dimension a newer version knows does not break the whole file.
        val future = BackupCodec.encode(BackupFile(exportedAt = 1, irz = irz)).replace("\"HARMONY\"", "\"JÖVŐBELI\"")
        assertEquals(1, BackupCodec.decode(future).irz.evidence.size)
    }
}
