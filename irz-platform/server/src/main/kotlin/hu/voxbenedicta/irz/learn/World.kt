package hu.voxbenedicta.irz.learn

import hu.voxbenedicta.irz.Row
import hu.voxbenedicta.irz.Tx
import hu.voxbenedicta.irz.notFound
import hu.voxbenedicta.irz.parse
import hu.voxbenedicta.irz.path.Milestone
import hu.voxbenedicta.irz.path.Plan
import hu.voxbenedicta.irz.path.TodayDto
import hu.voxbenedicta.irz.path.TodayInput
import hu.voxbenedicta.irz.path.TodayPlanner
import hu.voxbenedicta.irz.people.Actor
import hu.voxbenedicta.repertoire.domain.engage.Energy
import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.domain.irz.ActivityKind
import hu.voxbenedicta.repertoire.domain.irz.Creation
import hu.voxbenedicta.repertoire.domain.irz.CreationKind
import hu.voxbenedicta.repertoire.domain.irz.Development
import hu.voxbenedicta.repertoire.domain.irz.DevelopmentMap
import hu.voxbenedicta.repertoire.domain.irz.Dimension
import hu.voxbenedicta.repertoire.domain.irz.Evidence
import hu.voxbenedicta.repertoire.domain.irz.EvidenceSource
import hu.voxbenedicta.repertoire.domain.irz.IrzActivity
import hu.voxbenedicta.repertoire.domain.irz.IrzFacts
import hu.voxbenedicta.repertoire.domain.irz.Knowledge
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeLink
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeNet
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeType
import hu.voxbenedicta.repertoire.domain.irz.LifePhase
import hu.voxbenedicta.repertoire.domain.irz.LinkRole
import hu.voxbenedicta.repertoire.domain.irz.Material
import hu.voxbenedicta.repertoire.domain.irz.MaterialFormat
import hu.voxbenedicta.repertoire.domain.irz.MaterialRole
import hu.voxbenedicta.repertoire.domain.irz.Perspective
import hu.voxbenedicta.repertoire.domain.irz.PhaseAdvisor
import hu.voxbenedicta.repertoire.domain.irz.Stage
import hu.voxbenedicta.repertoire.domain.irz.WeaveWork
import hu.voxbenedicta.repertoire.domain.irz.WorkLevel
import hu.voxbenedicta.repertoire.domain.irz.WorkSection
import hu.voxbenedicta.repertoire.domain.irz.WorkState
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/** What a teacher last said about a dimension; the shared domain only knows self, recording and estimate. */
private class TeacherWord(val stage: Int, val day: Long)

/**
 * One learner's rows, once read and turned into the models of the shared domain. Row level
 * security decides what is in it: a teacher's copy has no private entries, a learner's none of
 * the drafts a teacher is still working on.
 */
class WorldData(private val tx: Tx, val learnerId: Long, val zone: ZoneId, val today: LocalDate) {
    private fun day(ms: Long) = LocalDate.ofInstant(Instant.ofEpochMilli(ms), zone).toEpochDay()

    val workRows = tx.list("select * from works where learner_id = ? order by position, id", learnerId) { r ->
        val piece = Piece(
            id = r.long("id"), composer = r.str("composer"), title = r.str("title"), movement = r.str("movement"), totalBars = r.int("total_bars"), targetTempo = r.intOrNull("tempo"),
            difficulty = r.intOrNull("difficulty"), category = PieceCategory.parse(r.str("category")), startEpochDay = day(r.time("created_at")), archived = r.bool("archived"),
            createdAt = r.time("created_at"), lastPracticedAt = r.timeOrNull("last_practiced_at"), completedAt = r.timeOrNull("completed_at"), progress = Learning.progressOf(r),
            favorite = r.bool("favorite"), era = Era.parse(r.strOrNull("era")),
        )
        WorkRow(piece, parse<LifePhase>(r.strOrNull("phase")), r.int("last_bar"), dto(r))
    }
    val levels = tx.list("select * from work_levels where learner_id = ? order by work_id, position, id", learnerId, map = Learning::levelOf)
    val sections = tx.list("select * from work_sections where learner_id = ? order by work_id, start_bar, id", learnerId, map = Learning::sectionOf)
    val materials = tx.list("select m.*, f.original_name, f.size_bytes from materials m left join files f on f.id = m.file_id where m.learner_id = ? order by m.position, m.id", learnerId, map = Learning::materialOf)
    val threads = tx.list("select * from threads where learner_id = ? order by position, id", learnerId, map = Learning::threadOf)
    val steps = tx.list("select * from steps where learner_id = ? order by thread_id, position, id", learnerId, map = Learning::stepOf)
    val goals = tx.list("select * from goals where learner_id = ? and (status = 'OPEN' or closed_at > now() - interval '120 days') order by status desc, created_at desc", learnerId, map = Learning::goalOf)
    val links = tx.list("select * from knowledge_links where learner_id = ? order by id", learnerId) { r ->
        KnowledgeLink(r.long("id"), r.long("knowledge_id"), r.longOrNull("work_id"), r.longOrNull("creation_id"), LinkRole.valueOf(r.str("role")), r.intOrNull("start_bar"), r.intOrNull("end_bar"), r.str("note"), r.day("day"), r.time("created_at"))
    }
    val net = KnowledgeNet(
        tx.list("select * from knowledge where learner_id = ? order by lower(name)", learnerId) { r -> Knowledge(r.long("id"), parse<KnowledgeType>(r.str("type")) ?: KnowledgeType.MOTIVIC, r.str("name"), r.str("pattern"), r.str("description"), r.time("created_at")) },
        links,
    )
    val creations = tx.list("select * from creations where learner_id = ? order by day desc, id desc", learnerId) { r ->
        Creation(r.long("id"), parse<CreationKind>(r.str("kind")) ?: CreationKind.COMPOSITION, r.str("title"), r.longOrNull("work_id"), r.str("note"), r.longOrNull("material_id"), null, r.day("day"), r.time("created_at"))
    }
    private val said = tx.list("select * from evidence where learner_id = ? order by at, id", learnerId) { r ->
        Triple(r.long("work_id"), r.str("source"), Evidence(r.long("id"), r.long("work_id"), parse<Dimension>(r.str("dimension")) ?: Dimension.TECHNIQUE, Stage.of(r.int("stage"))!!,
            if (r.str("source") == "RECORDED") EvidenceSource.RECORDED else EvidenceSource.SELF, null, null, r.longOrNull("material_id"), r.time("at"), r.day("day"), r.str("note")))
    }
    private val evidence = said.filter { it.second != "TEACHER" }.map { it.third }
    private val teacher: Map<Pair<Long, Dimension>, TeacherWord> = said.filter { it.second == "TEACHER" }.associate { (w, _, e) -> (w to e.dimension) to TeacherWord(e.stage.value, e.epochDay) }
    val activities = tx.list("select work_id, kind, perspective, at, day, minutes, feel, correct, total from journal where learner_id = ? and not draft order by at desc limit 3000", learnerId) { r ->
        Act(r.longOrNull("work_id"), parse<ActivityKind>(r.strOrNull("kind")), parse<Perspective>(r.strOrNull("perspective")), r.time("at"), r.day("day"), r.int("minutes"), r.intOrNull("feel"))
    }

    class WorkRow(val piece: Piece, val phase: LifePhase?, val lastBar: Int, val dto: WorkDto)
    class Act(val workId: Long?, val kind: ActivityKind?, val perspective: Perspective?, val at: Long, val day: Long, val minutes: Int, val feel: Int?)

    private val touched: Map<Long, Set<Perspective>> = (activities.map { it.workId to it.perspective } + creations.map { it.pieceId to if (it.kind == CreationKind.IMPROVISATION) Perspective.IMPROVISE else Perspective.COMPOSE })
        .filter { (w, p) -> w != null && p != null }.groupBy({ it.first!! }, { it.second!! }).mapValues { it.value.toSet() }

    fun daysAway(w: WorkRow): Int? = w.piece.lastPracticedAt?.let { (today.toEpochDay() - day(it)).toInt().coerceAtLeast(0) }
    fun phase(w: WorkRow): LifePhase = PhaseAdvisor.phaseOf(w.piece, WorkState(w.piece.id, w.phase), daysAway(w))
    fun map(w: WorkRow): DevelopmentMap = Development.map(w.piece, evidence.filter { it.pieceId == w.piece.id }, today.toEpochDay(), ::day)
    fun teacherStage(workId: Long, d: Dimension): Int? = teacher[workId to d]?.stage

    fun work(w: WorkRow): WorkDto {
        val map = map(w)
        val dims = Dimension.entries.map { d ->
            val r = map[d]
            val head = r.headline
            val t = teacher[w.piece.id to d]
            // An outside ear counts most while it is fresh; an estimate only fills silence.
            val teacherFirst = t != null && (head == null || head.source == EvidenceSource.ESTIMATE || t.day + 30 >= (head.epochDay ?: 0))
            DimensionDto(
                d.name, r.self?.stage?.value, r.recorded?.stage?.value, t?.stage, r.estimate?.stage?.value,
                if (teacherFirst) t.stage else head?.stage?.value, if (teacherFirst) "TEACHER" else head?.source?.name,
                r.disagreement || (t != null && r.self != null && kotlin.math.abs(t.stage - r.self!!.stage.value) >= 2),
            )
        }
        val lights = Perspective.entries.map { p ->
            val list = Dimension.entries.filter { p in it.perspectives }.map { d -> dims[d.ordinal] }
            val light = list.sumOf { d -> (d.shown ?: 0) / 4.0 * if (d.source == "ESTIMATE") 0.5 else 1.0 } / list.size
            // Having been there leaves a glow, even before anyone judged anything.
            maxOf(light, if (p in touched[w.piece.id].orEmpty()) 0.12 else 0.0).toFloat()
        }
        return w.dto.copy(phase = phase(w).name, dimensions = dims, lights = lights, touched = Perspective.entries.map { p -> p in touched[w.piece.id].orEmpty() || lights[p.ordinal] > 0.13f })
    }

    fun domainMaterials(workId: Long) = materials.filter { it.workId == workId }.map { m ->
        Material(m.id, m.workId, m.levelId, parse<MaterialRole>(m.role) ?: MaterialRole.OTHER, parse<MaterialFormat>(m.format) ?: MaterialFormat.OTHER, parse<Perspective>(m.perspective), m.title, m.note, length = m.length)
    }

    fun weaveWork(w: WorkRow): WeaveWork = WeaveWork(
        piece = w.piece, phase = phase(w), daysAway = daysAway(w), map = map(w),
        sections = sections.filter { it.workId == w.piece.id }.map { WorkSection(it.id, it.workId, it.name, it.startBar, it.endBar.coerceAtMost(w.piece.totalBars - 1), it.note) },
        levels = levels.filter { it.workId == w.piece.id }.map { WorkLevel(it.id, it.workId, it.position, it.name, it.description) },
        materials = domainMaterials(w.piece.id),
        projectInDays = goals.filter { it.status == "OPEN" && it.workId == w.piece.id && it.targetDay != null }.minOfOrNull { (it.targetDay!! - today.toEpochDay()).toInt() },
        recentKinds = activities.filter { it.workId == w.piece.id }.mapNotNull { it.kind }.take(3), lastBar = w.lastBar,
    )

    fun plan(minutes: Int, energy: Energy?, leaning: Perspective?, focus: Long?, round: Int): TodayDto {
        val now = System.currentTimeMillis()
        val plans: List<Plan> = TodayPlanner.plan(TodayInput(
            threads.filter { it.visible }, steps, workRows.map { weaveWork(it) }, net, minutes, energy, leaning, focus, now,
            seed = today.toEpochDay() * 31 + round, doneToday = activities.filter { it.day == today.toEpochDay() }.mapNotNull { it.workId }.toSet(),
        ))
        val feels = activities.filter { it.workId == (focus ?: plans.firstOrNull()?.workId) }.mapNotNull { it.feel }.take(6)
        val adjust = feels.takeIf { it.size >= 3 }?.average()?.let { when { it <= 1.7 -> "EASIER"; it >= 3.5 -> "FURTHER"; else -> null } }
        return TodayDto(plans, minutes, adjust)
    }

    fun milestones(): List<Milestone> {
        val acts = activities.filter { it.kind != null }.map { IrzActivity(pieceId = it.workId, kind = it.kind!!) }
        val f = IrzFacts.of(evidence, acts, levels.map { WorkLevel(it.id, it.workId, it.position, it.name) }, workRows.flatMap { domainMaterials(it.piece.id) }, creations, net, emptyList())
        return listOf(
            "FOUR_VIEWS" to f.fourViewWorks, "THREADS_DONE" to threads.count { it.status == "DONE" }, "LADDER" to f.ladderWorks, "IMPROVISATIONS" to f.improvisations, "COMPOSITIONS" to f.compositions,
            "TRAVELLING_IDEAS" to f.travellingIdeas, "CONNECTED_IDEAS" to f.connectedIdeas, "KEEN_EAR" to f.keenEarWorks, "WHOLE_WORKS" to f.wholeWorks, "OWN_VOICE" to f.ownVoice, "HONEST_MIRROR" to f.honestMirrors,
        ).map { (k, n) -> Milestone(k, n) }
    }

    fun days(back: Long = 84): List<DayDto> = activities.filter { it.day > today.toEpochDay() - back }.groupBy { it.day }.toSortedMap().map { (d, l) ->
        DayDto(d, l.sumOf { it.minutes }, (Perspective.entries.map { it as Perspective? } + null).map { p -> l.filter { it.perspective == p }.sumOf { a -> a.minutes } }, l.size)
    }

    fun world(): WorldDto {
        val knownWorks = workRows.map { it.piece.id }.toSet()
        return WorldDto(
            learner(tx, learnerId), today.toEpochDay(), workRows.map { work(it) }, levels, sections, materials, threads, steps, goals,
            net.knowledge.map { KnowledgeDto(it.id, it.type.name, it.name, it.pattern, it.description, net.state(it.id).name) },
            links.map { LinkDto(it.id, it.knowledgeId, it.pieceId, it.creationId, it.role.name, it.startBar, it.endBar, it.note) },
            creations.map { CreationDto(it.id, it.kind.name, it.title, it.pieceId, it.materialId, it.note, it.epochDay) },
            net.bridges.filter { it.a in knownWorks && it.b in knownWorks }.map { BridgeDto(it.a, it.b, it.knowledge) },
            days(), milestones(),
            tx.list("select u.id, u.name from teaching t join users u on u.id = t.teacher_id where t.student_id = ? and t.status = 'ACTIVE' order by t.since", learnerId) { PersonDto(it.long("id"), it.str("name")) },
        )
    }

    companion object {
        fun of(tx: Tx, me: Actor, learnerId: Long) = WorldData(tx, learnerId, me.zone, me.today())

        fun learner(tx: Tx, id: Long): LearnerDto = tx.maybe("select u.name, p.* from learner_profiles p join users u on u.id = p.learner_id where p.learner_id = ?", id) { r ->
            LearnerDto(id, r.str("name"), r.str("instrument"), r.str("aims"), r.int("weekly_minutes"), listOf(r.int("play"), r.int("compose"), r.int("improvise"), r.int("listen")))
        } ?: notFound()

        fun dto(r: Row) = WorkDto(
            r.long("id"), r.long("learner_id"), r.str("composer"), r.str("title"), r.str("movement"), r.str("catalogue"), r.str("key_name"), r.int("total_bars"), r.str("bars"), r.str("transitions"),
            r.intOrNull("tempo"), r.intOrNull("difficulty"), r.strOrNull("era"), r.str("category"), "LEARNING", r.strOrNull("phase") != null, r.str("note"), r.strOrNull("source_url"),
            r.bool("favorite"), r.bool("archived"), r.int("position"), r.int("last_bar"), r.timeOrNull("last_practiced_at"), r.timeOrNull("completed_at"), r.longOrNull("origin_id"), r.longOrNull("created_by"), r.time("created_at"),
        )
    }
}
