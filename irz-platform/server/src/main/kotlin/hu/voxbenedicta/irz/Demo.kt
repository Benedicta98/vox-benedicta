package hu.voxbenedicta.irz

import hu.voxbenedicta.irz.files.receive
import hu.voxbenedicta.irz.http.Services
import hu.voxbenedicta.irz.learn.BarsIn
import hu.voxbenedicta.irz.learn.CreationIn
import hu.voxbenedicta.irz.learn.EvidenceIn
import hu.voxbenedicta.irz.learn.GoalIn
import hu.voxbenedicta.irz.learn.HandOver
import hu.voxbenedicta.irz.learn.JournalIn
import hu.voxbenedicta.irz.learn.KnowledgeIn
import hu.voxbenedicta.irz.learn.LevelIn
import hu.voxbenedicta.irz.learn.LinkIn
import hu.voxbenedicta.irz.learn.MaterialIn
import hu.voxbenedicta.irz.learn.MessageIn
import hu.voxbenedicta.irz.learn.ProfileIn
import hu.voxbenedicta.irz.learn.SectionIn
import hu.voxbenedicta.irz.learn.StepIn
import hu.voxbenedicta.irz.learn.ThreadIn
import hu.voxbenedicta.irz.learn.WorkIn
import hu.voxbenedicta.irz.people.Actor
import hu.voxbenedicta.irz.people.Prefs
import hu.voxbenedicta.irz.people.Register

/**
 * An invented teacher with two invented learners and well-known pieces out of copyright, for trying
 * the platform out. Only for an empty database: it never mixes with real people.
 */
class Demo(private val s: Services, private val password: String = PASSWORD) {
    private val l = s.learning
    private val now = System.currentTimeMillis()
    private fun ago(days: Int, hour: Int = 2) = now - days * 86_400_000L - hour * 3_600_000L

    fun fill(): List<String> {
        if (s.db.system { exists("select 1 from users") }) return listOf("The database is not empty; the demo stays out of it.")
        val teacher = s.accounts.createTeacher(Register(setupCode = s.accounts.setupCode, name = "Minta Tanár", email = TEACHER, password = password, consent = true), "demo", "demo").first
        val anna = join(teacher, "Próba Anna", STUDENT)
        val bence = join(teacher, "Próba Bence", STUDENT_TWO)
        s.accounts.update(teacher, null, Prefs(welcomed = true), null)
        s.accounts.update(anna, null, Prefs(welcomed = true, game = true, dailyMinutes = 40), null)
        l.changeProfile(teacher, anna.id, ProfileIn("orgona, zongora", "Szabadon előjátékot rögtönözni énekekhez; megérteni, amit játszom.", 210, listOf(5, 2, 2, 4)))
        l.changeProfile(teacher, bence.id, ProfileIn("zongora", "Örömmel játszani a családnak.", 90, listOf(3, 1, 1, 2)))

        // The library: works prepared once, handed to anyone.
        val menuet = l.addWork(teacher, teacher.id, WorkIn("Christian Petzold", "Menuet", "G-dúr", "BWV Anh. 114", "G-dúr", 32, tempo = 120, era = "BAROQUE"))
        val score = file(teacher, teacher.id, menuet, "petzold-menuet.musicxml", DemoScores.menuet(DemoScores.Kind.FULL), MaterialIn(title = "Eredeti kotta", role = "ORIGINAL_SCORE", keepable = true))
        val (skeleton, outer) = l.addLevels(teacher, menuet, listOf(LevelIn("Dallam és basszus", "Csak ütemenként egy basszushang a dallam alatt."), LevelIn("Harmóniaváz", "A zene akkordjai, egy ütem egy hangzat.")))
        file(teacher, teacher.id, menuet, "menuet-dallam-basszus.musicxml", DemoScores.menuet(DemoScores.Kind.TUNE_BASS), MaterialIn(title = "Dallam és basszus", role = "LEVEL_SCORE", levelId = skeleton, keepable = true))
        file(teacher, teacher.id, menuet, "menuet-harmoniavaz.musicxml", DemoScores.menuet(DemoScores.Kind.CHORDS), MaterialIn(title = "Harmóniaváz", role = "HARMONIC_REDUCTION", levelId = outer, keepable = true))
        l.addSection(teacher, menuet, SectionIn("Első rész", 0, 15))
        l.addSection(teacher, menuet, SectionIn("Második rész", 16, 31))
        s.materials.addText(teacher, teacher.id, menuet, MaterialIn("Mire figyelj a menüettben?", role = "INTERPRETATION_GUIDE", perspective = "PLAY", body = "A menüett két ütemben lép egyet: érezd az 1. ütem súlyát, a 2. ütem elengedését.\nA nyolcadok beszédesek, nem egyformák: a lépő hangok kötöttebbek, az ugrók levegősebbek.\nA basszus tánctárs, nem kíséret."))
        val cadence = l.addKnowledge(teacher, teacher.id, KnowledgeIn("CADENCE", "Barokk záradék (IV–V–I)", "4 5 1", "A basszus lépései zárnak: alulról nézve ugyanaz a mozdulat száz darabban."))
        val scale = l.addKnowledge(teacher, teacher.id, KnowledgeIn("MOTIVIC", "Ugrás, aztán lépésekben vissza", "5 1 2 3 4 5", "Egy nagy lépés lendülete, amit lépések oldanak fel."))
        l.linkKnowledge(teacher, teacher.id, LinkIn(cadence, menuet, "MET", 13, 15))
        l.linkKnowledge(teacher, teacher.id, LinkIn(scale, menuet, "MET", 0, 1))
        l.saveThread(teacher, teacher.id, null, ThreadIn(menuet, "Ugrás és lépések: a menüett indulata", "Az első két ütem egyetlen gesztus: felugrik, majd lépésekben hazatér. Ezt a mozdulatot követjük négy oldalról.", scale, 0, 7, steps = listOf(
            StepIn(perspective = "LISTEN", kind = "SING_VOICE", title = "Énekeld a dallamot, közben lépkedj", body = "Hallgasd meg az 1–8. ütemet, aztán énekeld lá-lá-lával. Hol emelkedik meg a tested? Jelöld be a kottában azt az egy hangot, amelyikhez minden igyekszik.", startBar = 0, endBar = 7, minutes = 8),
            StepIn(perspective = "PLAY", kind = "PLAY_LEVEL", title = "Dallam és basszus együtt", body = "A „Dallam és basszus” szintet játszd, lassan. A basszus minden ütem első negyedén lélegezzen a dallammal.", levelId = skeleton, startBar = 0, endBar = 7, minutes = 12),
            StepIn(perspective = "IMPROVISE", kind = "VARY", title = "Más út hazafelé", body = "Tartsd meg az ugrást, és találj három másik utat vissza a kezdőhangra. Lehet lefelé, kerülővel, ritmusváltással.", startBar = 0, endBar = 1, minutes = 10),
            StepIn(perspective = "COMPOSE", kind = "WRITE_FRAGMENT", title = "Saját nyitómondat", body = "Írj négy ütemet: ugrás, lépések vissza, majd egy záró basszuslépés. Elég kézzel, fényképen is beküldheted.", minutes = 15),
        )))
        val prelude = l.addWork(teacher, teacher.id, WorkIn("Johann Sebastian Bach", "C-dúr prelúdium", "Das Wohltemperierte Klavier I", "BWV 846", "C-dúr", 35, tempo = 66, era = "BAROQUE"))
        file(teacher, teacher.id, prelude, "bach-prelude-c.musicxml", DemoScores.prelude(), MaterialIn(title = "Az első 11 ütem", role = "ORIGINAL_SCORE", keepable = true))
        l.linkKnowledge(teacher, teacher.id, LinkIn(cadence, prelude, "MET", 8, 10))

        // Anna's own world.
        val m = l.handOver(teacher, menuet, HandOver(anna.id, threads = true))
        val p = l.handOver(teacher, prelude, HandOver(anna.id))
        val own = l.addWork(anna, anna.id, WorkIn("Robert Schumann", "Az első veszteség", "Jugendalbum", "Op. 68/16", "e-moll", 32, era = "ROMANTIC", note = "Anyukám játszotta mindig."))
        l.markBars(anna, m, BarsIn(0, 7, 3)); l.markBars(anna, m, BarsIn(8, 15, 2)); l.markBars(anna, m, BarsIn(0, 6, 2, transitions = true))
        l.markBars(anna, p, BarsIn(0, 10, 1)); l.markBars(anna, own, BarsIn(0, 31, 4)); l.markBars(anna, own, BarsIn(0, 30, 2, transitions = true))
        val threads = s.db.asUser(anna.id) { list("select id from steps where learner_id = ? order by id", anna.id) { it.long("id") } }
        fun entry(days: Int, j: JournalIn) = l.saveJournal(anna, j.copy(clientKey = "demo-%04d-%s".format(days, j.perspective), at = ago(days)))
        entry(1, JournalIn("", m, threads[0], startBar = 0, endBar = 7, minutes = 9, feel = 3, note = "A második ütem D-je a csúcs, nem az első!", discovery = "Ha lépkedek hozzá, magától lassul a végén.", finishStep = true, perspective = "LISTEN"))
        entry(2, JournalIn("", m, kind = "PLAY_SECTION", perspective = "PLAY", startBar = 8, endBar = 15, minutes = 22, feel = 2, note = "A 12. ütem bal keze még botlik."))
        entry(4, JournalIn("", p, kind = "IMPROVISE_MODEL", perspective = "IMPROVISE", startBar = 0, endBar = 3, minutes = 15, feel = 3, discovery = "Ugyanez a törés g-mollban egészen szomorú."))
        entry(5, JournalIn("", own, kind = "PLAY_THROUGH", perspective = "PLAY", minutes = 18, feel = 4))
        entry(8, JournalIn("", p, kind = "ANALYSE", perspective = "LISTEN", startBar = 0, endBar = 10, minutes = 12, feel = 3, note = "Megkerestem a basszus lépéseit."))
        entry(9, JournalIn("", m, kind = "HARMONIZE", perspective = "COMPOSE", startBar = 0, endBar = 7, minutes = 20, feel = 2))
        entry(12, JournalIn("", own, kind = "MEMORY_PLAY", perspective = "PLAY", minutes = 25, feel = 3))
        entry(15, JournalIn("", m, kind = "PLAY_SECTION", perspective = "PLAY", startBar = 0, endBar = 7, minutes = 30, feel = 2))
        l.saveJournal(anna, JournalIn("demo-private-1", m, perspective = "PLAY", at = ago(3), minutes = 0, note = "Ma nem volt kedvem, de legalább leültem.", private = true))
        l.addEvidence(anna, m, EvidenceIn("TECHNIQUE", 2)); l.addEvidence(anna, m, EvidenceIn("INTERPRETATION", 2)); l.addEvidence(anna, m, EvidenceIn("HARMONY", 1))
        l.addEvidence(anna, own, EvidenceIn("TECHNIQUE", 4)); l.addEvidence(anna, own, EvidenceIn("MEMORY", 3)); l.addEvidence(anna, own, EvidenceIn("INTERPRETATION", 3))
        l.addEvidence(teacher, m, EvidenceIn("INTERPRETATION", 3, note = "A tánc már él, bízz benne."))
        val annasCadence = s.db.asUser(anna.id) { long("select id from knowledge where learner_id = ? and type = 'CADENCE'", anna.id) }
        l.linkKnowledge(anna, anna.id, LinkIn(annasCadence, own, "HEARD", 28, 31))
        l.addCreation(anna, CreationIn("IMPROVISATION", "Esti prelúdium", p, note = "A C-dúr prelúdium törésével.", knowledge = listOf(annasCadence)))
        l.addGoal(teacher, anna.id, GoalIn("LONG", "Házi hangverseny a Menüettel", "Nem vizsga: megmutatjuk, amit felfedeztél.", m, "PLAY", s.db.system { long("select (current_date + 40) - date '1970-01-01'") }))
        l.addGoal(anna, anna.id, GoalIn("WEEK", "Három este a menüett mellett", workId = m))
        s.talk.send(anna, MessageIn(clientKey = "demo-question-1", kind = "QUESTION", body = "A 12. ütemben melyik ujjrend a természetesebb? Mindig elakadok a váltásnál.", workId = m, startBar = 11, endBar = 11))
        s.talk.send(teacher, MessageIn(anna.id, "demo-feedback-1", "FEEDBACK", "Nagyon szép felfedezés, hogy a D a csúcs! Próbáld meg most úgy, hogy a basszus is oda vezet.", workId = m, stepId = threads[0]))

        val b = l.handOver(teacher, menuet, HandOver(bence.id))
        l.saveJournal(bence, JournalIn("demo-bence-1", b, kind = "PLAY_SECTION", perspective = "PLAY", at = ago(6), startBar = 0, endBar = 3, minutes = 15, feel = 1, note = "Két kézzel még sok."))
        return listOf("Teacher: $TEACHER", "Student: $STUDENT", "Student: $STUDENT_TWO", "Password for all three: $password")
    }

    private fun join(teacher: Actor, name: String, email: String): Actor {
        val token = s.accounts.invite(teacher, name, email).second.substringAfter('#')
        return s.accounts.accept(Register(token = token, password = password, consent = true), "demo", "demo").first
    }

    private fun file(me: Actor, learner: Long, work: Long, name: String, xml: String, m: MaterialIn): Long =
        s.materials.addFile(me, learner, work, receive(xml.byteInputStream(), s.materials.incoming, 1L shl 20), name, m).id

    companion object {
        const val PASSWORD = "Prelúdium és menüett 32"
        const val TEACHER = "tanar@pelda.hu"
        const val STUDENT = "anna@pelda.hu"
        const val STUDENT_TWO = "bence@pelda.hu"
    }
}

/** Scores of pieces long out of copyright, written down compactly: "g4/4" is a quarter-note G4. */
object DemoScores {
    enum class Kind { FULL, TUNE_BASS, CHORDS }

    private val tune = listOf(
        "d5/4 g4/8 a4/8 b4/8 c5/8", "d5/4 g4/4 g4/4", "e5/4 c5/8 d5/8 e5/8 f#5/8", "g5/4 g4/4 g4/4", "c5/4 d5/8 c5/8 b4/8 a4/8", "b4/4 c5/8 b4/8 a4/8 g4/8", "f#4/4 g4/8 a4/8 b4/8 g4/8", "a4/2.",
        "d5/4 g4/8 a4/8 b4/8 c5/8", "d5/4 g4/4 g4/4", "e5/4 c5/8 d5/8 e5/8 f#5/8", "g5/4 g4/4 g4/4", "c5/4 d5/8 c5/8 b4/8 a4/8", "b4/4 c5/8 b4/8 a4/8 g4/8", "a4/4 b4/8 a4/8 g4/8 f#4/8", "g4/2.",
        "b5/4 g5/8 a5/8 b5/8 g5/8", "a5/4 d5/8 e5/8 f#5/8 d5/8", "g5/4 e5/8 f#5/8 g5/8 d5/8", "c#5/4 b4/8 c#5/8 a4/4", "a4/8 b4/8 c#5/8 d5/8 e5/8 f#5/8", "g5/4 f#5/4 e5/4", "f#5/4 a4/4 c#5/4", "d5/2.",
        "d5/4 g4/8 f#4/8 g4/4", "e5/4 g4/8 f#4/8 g4/4", "d5/4 c5/4 b4/4", "a4/8 g4/8 f#4/8 g4/8 a4/4", "d4/8 e4/8 f#4/8 g4/8 a4/8 b4/8", "c5/4 b4/4 a4/4", "b4/8 d5/8 g4/4 f#4/4", "g4/2.",
    )
    private val bass = listOf(
        "g3+b3+d4/2 a3/4", "b3/2.", "c4/2.", "b3/2.", "a3/2.", "g3/2.", "d4/4 b3/4 g3/4", "d4/4 d3/8 c4/8 b3/8 a3/8",
        "b3/2 a3/4", "g3/4 b3/4 g3/4", "c4/2.", "b3/4 c4/8 b3/8 a3/8 g3/8", "a3/2 f#3/4", "g3/2 b3/4", "c4/4 d4/4 d3/4", "g3/2 g2/4",
        "g3/2.", "f#3/2.", "e3/4 g3/4 e3/4", "a3/2 a2/4", "a3/2.", "b3/4 d4/4 c#4/4", "d4/4 f#3/4 a3/4", "d4/4 d3/4 c4/4",
        "b3/2 b3/4", "c4/2 c4/4", "b3/4 a3/4 g3/4", "d4/2 r/4", "d3/2 f#3/4", "e3/4 g3/4 f#3/4", "g3/4 b2/4 d3/4", "g3/4 d3/4 g2/4",
    )
    private val chords = "G G C G D7 G D D7 G G C G D7 G D7 G G D Em A A7 A7 D D7 G C G D D7 D7 D7 G".split(" ")

    fun menuet(kind: Kind): String = when (kind) {
        Kind.FULL -> xml("Menuet", "Christian Petzold", 1, 3, 120, tune, bass, chords)
        Kind.TUNE_BASS -> xml("Menuet – dallam és basszus", "Christian Petzold", 1, 3, 120, tune, bass.map { it.substringBefore('/').substringBefore('+') + "/2." }, chords)
        Kind.CHORDS -> xml("Menuet – harmóniaváz", "Christian Petzold", 1, 3, 120, chords.map { voicing.getValue(it) + "/2." }, chords.map { roots.getValue(it) + "/2." }, chords)
    }

    private val voicing = mapOf("G" to "g4+b4+d5", "C" to "g4+c5+e5", "D" to "f#4+a4+d5", "D7" to "f#4+a4+c5", "Em" to "g4+b4+e5", "A" to "a4+c#5+e5", "A7" to "g4+c#5+e5")
    private val roots = mapOf("G" to "g3", "C" to "c3", "D" to "d3", "D7" to "d3", "Em" to "e3", "A" to "a3", "A7" to "a3")

    fun prelude(): String {
        val h = listOf(
            "c4 e4 g4 c5 e5", "c4 d4 a4 d5 f5", "b3 d4 g4 d5 f5", "c4 e4 g4 c5 e5", "c4 e4 a4 e5 a5", "c4 d4 f#4 a4 d5", "b3 d4 g4 d5 g5", "b3 c4 e4 g4 c5", "a3 c4 e4 g4 c5", "d3 a3 d4 f#4 c5", "g3 b3 d4 g4 b4",
        ).map { it.split(" ") }
        val names = "C Dm7 G7 C Am D7 G Cmaj7 Am7 D7 G".split(" ")
        return xml(
            "Praeludium I", "Johann Sebastian Bach", 0, 4, 66,
            h.map { c -> List(2) { "r/8 ${c[2]}/16 ${c[3]}/16 ${c[4]}/16 ${c[2]}/16 ${c[3]}/16 ${c[4]}/16" }.joinToString(" ") },
            h.map { c -> List(2) { "${c[0]}/16 ${c[1]}/16 r/8 r/4" }.joinToString(" ") }, names,
        )
    }

    private fun xml(title: String, composer: String, fifths: Int, beats: Int, tempo: Int, upper: List<String>, lower: List<String>, harmony: List<String>): String = buildString {
        append("""<?xml version="1.0" encoding="UTF-8"?><score-partwise version="3.1"><work><work-title>$title</work-title></work><identification><creator type="composer">$composer</creator></identification>""")
        append("""<part-list><score-part id="P1"><part-name>Zongora</part-name></score-part></part-list><part id="P1">""")
        for (i in upper.indices) {
            append("""<measure number="${i + 1}">""")
            if (i == 0) {
                append("""<attributes><divisions>4</divisions><key><fifths>$fifths</fifths></key><time><beats>$beats</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>""")
                append("""<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>$tempo</per-minute></metronome></direction-type><sound tempo="$tempo"/></direction>""")
            }
            val chord = harmony[i]
            append("""<harmony><root><root-step>${chord[0]}</root-step></root><kind>${when { chord.endsWith("maj7") -> "major-seventh"; chord.endsWith("m7") -> "minor-seventh"; chord.endsWith("m") -> "minor"; chord.endsWith("7") -> "dominant"; else -> "major" }}</kind></harmony>""")
            voice(upper[i], 1, 1, fifths)
            append("<backup><duration>${beats * 4}</duration></backup>")
            voice(lower[i], 5, 2, fifths)
            append("</measure>")
        }
        append("</part></score-partwise>")
    }

    private fun StringBuilder.voice(notes: String, voice: Int, staff: Int, fifths: Int) {
        for (n in notes.split(" ")) {
            val (pitches, value) = n.split("/")
            val (duration, type) = when (value.trimEnd('.')) { "2" -> 8 to "half"; "4" -> 4 to "quarter"; "8" -> 2 to "eighth"; else -> 1 to "16th" }
            val dot = value.endsWith('.')
            pitches.split("+").forEachIndexed { i, p ->
                append("<note>")
                if (i > 0) append("<chord/>")
                if (p == "r") append("<rest/>") else {
                    val sharp = '#' in p
                    append("<pitch><step>${p[0].uppercase()}</step>${if (sharp) "<alter>1</alter>" else ""}<octave>${p.last()}</octave></pitch>")
                }
                append("<duration>${if (dot) duration * 3 / 2 else duration}</duration><voice>$voice</voice><type>$type</type>${if (dot) "<dot/>" else ""}")
                if ('#' in p && !(fifths >= 1 && p[0] == 'f')) append("<accidental>sharp</accidental>")
                append("<staff>$staff</staff></note>")
            }
        }
    }
}
