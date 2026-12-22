package hu.voxbenedicta.repertoire.data.irz

import androidx.room.withTransaction
import hu.voxbenedicta.repertoire.data.db.AppDatabase
import hu.voxbenedicta.repertoire.data.db.IrzAnchorEntity
import hu.voxbenedicta.repertoire.data.db.IrzRelationEntity
import hu.voxbenedicta.repertoire.data.db.toDomain
import hu.voxbenedicta.repertoire.data.db.toEntity
import hu.voxbenedicta.repertoire.data.repo.EngagementRepository
import hu.voxbenedicta.repertoire.data.settings.SettingsRepository
import hu.voxbenedicta.repertoire.data.util.TimeSource
import hu.voxbenedicta.repertoire.domain.irz.Anchor
import hu.voxbenedicta.repertoire.domain.irz.ArtProject
import hu.voxbenedicta.repertoire.domain.irz.Creation
import hu.voxbenedicta.repertoire.domain.irz.Evidence
import hu.voxbenedicta.repertoire.domain.irz.EvidenceSource
import hu.voxbenedicta.repertoire.domain.irz.IrzActivity
import hu.voxbenedicta.repertoire.domain.irz.IrzBackup
import hu.voxbenedicta.repertoire.domain.irz.IrzReward
import hu.voxbenedicta.repertoire.domain.irz.IrzRewards
import hu.voxbenedicta.repertoire.domain.irz.Knowledge
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeLink
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeNet
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeRelation
import hu.voxbenedicta.repertoire.domain.irz.LifePhase
import hu.voxbenedicta.repertoire.domain.irz.LinkRole
import hu.voxbenedicta.repertoire.domain.irz.Material
import hu.voxbenedicta.repertoire.domain.irz.ProjectStatus
import hu.voxbenedicta.repertoire.domain.irz.ProjectStep
import hu.voxbenedicta.repertoire.domain.irz.ProjectWork
import hu.voxbenedicta.repertoire.domain.irz.WorkLevel
import hu.voxbenedicta.repertoire.domain.irz.WorkSection
import hu.voxbenedicta.repertoire.domain.irz.WorkState
import hu.voxbenedicta.repertoire.domain.milestone.Achievement
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map

/** Everything 6.0 knows, in one consistent picture. */
data class IrzData(
    val loaded: Boolean = false,
    val works: Map<Long, WorkState> = emptyMap(),
    val sections: List<WorkSection> = emptyList(),
    val levels: List<WorkLevel> = emptyList(),
    val materials: List<Material> = emptyList(),
    val anchors: List<Anchor> = emptyList(),
    val evidence: List<Evidence> = emptyList(),
    val activities: List<IrzActivity> = emptyList(),
    val creations: List<Creation> = emptyList(),
    val net: KnowledgeNet = KnowledgeNet.EMPTY,
    val projects: List<ArtProject> = emptyList(),
    val projectWorks: List<ProjectWork> = emptyList(),
    val projectSteps: List<ProjectStep> = emptyList(),
) {
    fun sectionsOf(pieceId: Long) = sections.filter { it.pieceId == pieceId }.sortedWith(compareBy({ it.startBar }, { -it.size }))
    fun levelsOf(pieceId: Long) = levels.filter { it.pieceId == pieceId }.sortedWith(compareBy({ it.position }, { it.id }))
    fun materialsOf(pieceId: Long) = materials.filter { it.pieceId == pieceId }
    fun evidenceOf(pieceId: Long) = evidence.filter { it.pieceId == pieceId }
    fun activitiesOf(pieceId: Long) = activities.filter { it.pieceId == pieceId }.sortedByDescending { it.at }
    fun creationsOf(pieceId: Long) = creations.filter { it.pieceId == pieceId }.sortedByDescending { it.createdAt }
    fun projectsOf(pieceId: Long): List<ArtProject> = projectWorks.filter { it.pieceId == pieceId }.mapNotNull { pw -> projects.firstOrNull { it.id == pw.projectId } }
    fun worksOf(projectId: Long): List<Long> = projectWorks.filter { it.projectId == projectId }.sortedBy { it.position }.map { it.pieceId }
    fun stepsOf(projectId: Long) = projectSteps.filter { it.projectId == projectId }.sortedWith(compareBy({ it.position }, { it.id }))
}

/** What documenting something brought: only new, once-only things. */
data class IrzOutcome(val rewards: List<IrzReward> = emptyList(), val xp: Int = 0, val achievements: List<Achievement> = emptyList(), val id: Long = 0) {
    val isEmpty: Boolean get() = rewards.isEmpty() && achievements.isEmpty()

    operator fun plus(o: IrzOutcome) = IrzOutcome(rewards + o.rewards, xp + o.xp, (achievements + o.achievements).distinct(), if (id != 0L) id else o.id)
}

/** Storage of the IRZ world. Every change is atomic; rewards are earned in the same transaction. */
class IrzRepository(
    private val db: AppDatabase,
    private val settings: SettingsRepository,
    private val time: TimeSource,
    private val engage: EngagementRepository,
    val store: MaterialStore,
) {
    private val dao = db.irzDao()

    private val structure = combine(
        dao.observeIrzWork(), dao.observeIrzSection(), dao.observeIrzLevel(), dao.observeIrzMaterial(), dao.observeIrzAnchor(),
    ) { w, s, l, m, a ->
        IrzData(
            loaded = true, works = w.map { it.toDomain() }.associateBy { it.pieceId }, sections = s.map { it.toDomain() },
            levels = l.map { it.toDomain() }, materials = m.map { it.toDomain() }, anchors = a.map { it.toDomain() },
        )
    }
    private val growth = combine(dao.observeIrzEvidence(), dao.observeIrzActivity(), dao.observeIrzCreation()) { e, a, c ->
        Triple(e.map { it.toDomain() }, a.map { it.toDomain() }, c.map { it.toDomain() })
    }
    private val net = combine(dao.observeIrzKnowledge(), dao.observeIrzLink(), dao.observeIrzRelation()) { k, l, r ->
        KnowledgeNet(k.map { it.toDomain() }, l.map { it.toDomain() }, r.map { it.toDomain() })
    }
    private val projects = combine(dao.observeIrzProject(), dao.observeIrzProjectWork(), dao.observeIrzProjectStep()) { p, w, s ->
        Triple(p.map { it.toDomain() }, w.map { it.toDomain() }, s.map { it.toDomain() })
    }

    val data: Flow<IrzData> = combine(structure, growth, net, projects) { s, g, n, p ->
        s.copy(evidence = g.first, activities = g.second, creations = g.third, net = n, projects = p.first, projectWorks = p.second, projectSteps = p.third)
    }.flowOn(Dispatchers.Default)

    val xp: Flow<Long> = combine(dao.observeRewardUnits(), settings.settings.map { it.xpRules.musicianship }.distinctUntilChanged()) { u, m -> u * m }.distinctUntilChanged()

    private fun today() = time.today().toEpochDay()

    // ---- the work ------------------------------------------------------------------------

    suspend fun updateWork(pieceId: Long, change: (WorkState) -> WorkState) = db.withTransaction {
        if (db.pieceDao().getById(pieceId) == null) return@withTransaction
        val now = dao.getWork(pieceId)?.toDomain() ?: WorkState(pieceId)
        val next = change(now)
        if (next != now) dao.putIrzWork(listOf(next.copy(pieceId = pieceId, updatedAt = time.now()).toEntity()))
    }

    suspend fun setPhase(pieceId: Long, phase: LifePhase?) = updateWork(pieceId) { it.copy(phase = phase) }

    suspend fun saveSection(s: WorkSection): Long {
        val piece = db.pieceDao().getById(s.pieceId) ?: return 0
        val a = s.startBar.coerceIn(0, piece.totalBars - 1)
        val row = s.copy(name = s.name.trim(), startBar = a, endBar = s.endBar.coerceIn(a, piece.totalBars - 1)).toEntity()
        return if (s.id == 0L) dao.addIrzSection(row) else { dao.putIrzSection(listOf(row)); s.id }
    }

    suspend fun deleteSection(id: Long) = dao.deleteIrzSection(id)

    suspend fun addLevel(pieceId: Long, name: String, description: String = "", bars: Int? = null, at: Int? = null): Long = db.withTransaction {
        val list = dao.allIrzLevel().filter { it.pieceId == pieceId }.sortedWith(compareBy({ it.position }, { it.id }))
        val pos = (at ?: list.size).coerceIn(0, list.size)
        val id = dao.addIrzLevel(WorkLevel(0, pieceId, pos, name.trim(), description.trim(), bars, time.now()).toEntity())
        dao.putIrzLevel(list.mapIndexed { i, l -> l.copy(position = if (i >= pos) i + 1 else i) })
        id
    }

    suspend fun updateLevel(l: WorkLevel) = dao.putIrzLevel(listOf(l.copy(name = l.name.trim(), description = l.description.trim()).toEntity()))

    suspend fun moveLevel(id: Long, delta: Int) = db.withTransaction {
        val me = dao.getIrzLevel(id) ?: return@withTransaction
        val list = dao.allIrzLevel().filter { it.pieceId == me.pieceId }.sortedWith(compareBy({ it.position }, { it.id })).toMutableList()
        val from = list.indexOfFirst { it.id == id }
        val to = (from + delta).coerceIn(0, list.lastIndex)
        list.add(to, list.removeAt(from))
        dao.putIrzLevel(list.mapIndexed { i, l -> l.copy(position = i) })
    }

    /** The level goes; its materials stay with the work. */
    suspend fun deleteLevel(id: Long) = dao.deleteIrzLevel(id)

    // ---- materials -----------------------------------------------------------------------

    suspend fun addMaterial(m: Material): Long = dao.addIrzMaterial(m.copy(id = 0, title = m.title.trim(), createdAt = if (m.createdAt == 0L) time.now() else m.createdAt).toEntity())

    suspend fun updateMaterial(m: Material) = dao.putIrzMaterial(listOf(m.toEntity()))

    suspend fun getMaterial(id: Long): Material? = dao.getIrzMaterial(id)?.toDomain()

    suspend fun setMaterialLength(id: Long, length: Long) = db.withTransaction {
        val m = dao.getIrzMaterial(id) ?: return@withTransaction
        if (m.length != length) dao.putIrzMaterial(listOf(m.copy(length = length)))
    }

    /** Removes the entry; the file goes too when no other entry uses it. */
    suspend fun deleteMaterial(id: Long) {
        val name = db.withTransaction {
            val m = dao.getIrzMaterial(id) ?: return@withTransaction null
            dao.deleteIrzMaterial(id)
            m.fileName?.takeIf { dao.countFile(it) == 0 }
        }
        if (name != null) store.delete(name)
    }

    suspend fun setAnchor(materialId: Long, bar: Int, value: Long) = dao.putIrzAnchor(listOf(IrzAnchorEntity(materialId, bar, value)))
    suspend fun deleteAnchor(materialId: Long, bar: Int) = dao.deleteAnchor(materialId, bar)

    /** Bytes used by files that no longer belong to anything. */
    suspend fun orphanSize(): Long = store.orphans(files()).sumOf { it.length() }
    suspend fun deleteOrphans(): Int = store.orphans(files()).count { it.delete() }
    private suspend fun files() = dao.allIrzMaterial().mapNotNull { it.fileName }.toSet()

    // ---- growth --------------------------------------------------------------------------

    suspend fun addEvidence(list: List<Evidence>): IrzOutcome {
        val now = time.now()
        val rows = list.filter { it.source != EvidenceSource.ESTIMATE }.map { it.copy(id = 0, takenAt = now, epochDay = today()) }
        return reward {
            rows.forEach { dao.addIrzEvidence(it.toEntity()) }
            rows.flatMap { IrzRewards.forEvidence(it) }
        }
    }

    suspend fun deleteEvidence(id: Long) = dao.deleteIrzEvidence(id)

    suspend fun addActivity(a: IrzActivity): IrzOutcome {
        var id = 0L
        val out = reward {
            id = dao.addIrzActivity(a.copy(id = 0, at = time.now(), epochDay = today(), note = a.note.trim(), discovery = a.discovery.trim()).toEntity())
            emptyList()
        }
        return out.copy(id = id)
    }

    suspend fun deleteActivity(id: Long) = dao.deleteIrzActivity(id)

    /** Saves the musician's own music; [ideas] are the pieces of knowledge used in it. */
    suspend fun saveCreation(c: Creation, ideas: List<Long> = emptyList()): IrzOutcome {
        var id = c.id
        val now = time.now()
        val out = reward {
            if (id == 0L) id = dao.addIrzCreation(c.copy(title = c.title.trim(), createdAt = now, epochDay = today()).toEntity())
            else dao.putIrzCreation(listOf(c.toEntity()))
            val linked = dao.allIrzLink().filter { it.creationId == id }
            for (k in ideas.distinct()) if (linked.none { it.knowledgeId == k }) {
                dao.addIrzLink(KnowledgeLink(0, k, null, id, LinkRole.APPLIED, epochDay = today(), createdAt = now).toEntity())
            }
            linked.filter { it.knowledgeId !in ideas }.forEach { dao.deleteIrzLink(it.id) }
            listOf(IrzRewards.forCreation(id, c.pieceId, now)) + ideas.distinct().flatMap { rewardsOf(it, c.pieceId, now) }
        }
        return out.copy(id = id)
    }

    suspend fun deleteCreation(id: Long) = dao.deleteIrzCreation(id)

    // ---- knowledge -----------------------------------------------------------------------

    /** Saves an idea and, for a new one, where it was met. */
    suspend fun saveKnowledge(k: Knowledge, met: KnowledgeLink? = null): IrzOutcome {
        var id = k.id
        val out = reward {
            val row = k.copy(name = k.name.trim(), pattern = k.pattern.trim(), description = k.description.trim(), createdAt = if (k.createdAt == 0L) time.now() else k.createdAt)
            if (id == 0L) id = dao.addIrzKnowledge(row.toEntity()) else dao.putIrzKnowledge(listOf(row.toEntity()))
            if (met != null) dao.addIrzLink(met.copy(id = 0, knowledgeId = id, epochDay = today(), createdAt = time.now()).toEntity())
            rewardsOf(id, met?.pieceId, time.now())
        }
        return out.copy(id = id)
    }

    suspend fun deleteKnowledge(id: Long) = dao.deleteIrzKnowledge(id)

    suspend fun addLink(l: KnowledgeLink): IrzOutcome = reward {
        dao.addIrzLink(l.copy(id = 0, epochDay = today(), createdAt = time.now()).toEntity())
        rewardsOf(l.knowledgeId, l.pieceId, time.now())
    }

    suspend fun deleteLink(id: Long) = dao.deleteIrzLink(id)

    /** False when it would make an idea its own ancestor. */
    suspend fun addRelation(parentId: Long, childId: Long): Boolean = db.withTransaction {
        val net = KnowledgeNet(emptyList(), emptyList(), dao.allIrzRelation().map { it.toDomain() })
        if (net.wouldLoop(parentId, childId)) return@withTransaction false
        dao.putIrzRelation(listOf(IrzRelationEntity(parentId, childId)))
        true
    }

    suspend fun deleteRelation(r: KnowledgeRelation) = dao.deleteRelation(r.parentId, r.childId)

    private suspend fun rewardsOf(knowledgeId: Long, pieceId: Long?, at: Long): List<IrzReward> {
        val links = dao.allIrzLink().filter { it.knowledgeId == knowledgeId }.map { it.toDomain() }
        return IrzRewards.forKnowledge(knowledgeId, KnowledgeNet.stateOf(links), pieceId, at)
    }

    // ---- projects ------------------------------------------------------------------------

    suspend fun saveProject(p: ArtProject, works: List<Long>, steps: List<ProjectStep>): IrzOutcome {
        var id = p.id
        val now = time.now()
        val out = reward {
            val before = if (id == 0L) null else dao.getIrzProject(id)?.toDomain()
            val done = p.status == ProjectStatus.DONE
            val row = p.copy(title = p.title.trim(), goal = p.goal.trim(), createdAt = before?.createdAt ?: now, completedAt = if (done) before?.completedAt ?: now else null)
            if (id == 0L) id = dao.addIrzProject(row.toEntity()) else dao.putIrzProject(listOf(row.toEntity()))
            val notes = dao.allIrzProjectWork().filter { it.projectId == id }.associate { it.pieceId to it.note }
            dao.clearProjectWorks(id)
            dao.putIrzProjectWork(works.distinct().mapIndexed { i, w -> ProjectWork(id, w, i, notes[w].orEmpty()).toEntity() })
            val kept = steps.filter { it.title.isNotBlank() }
            dao.trimProjectSteps(id, kept.map { it.id }.filter { it != 0L })
            kept.forEachIndexed { i, s ->
                val e = s.copy(projectId = id, title = s.title.trim(), position = i).toEntity()
                if (s.id == 0L) dao.addIrzProjectStep(e) else dao.putIrzProjectStep(listOf(e))
            }
            if (done) listOf(IrzRewards.forProject(id, now)) else emptyList()
        }
        return out.copy(id = id)
    }

    suspend fun setStepDone(id: Long, done: Boolean) = db.withTransaction {
        dao.getIrzProjectStep(id)?.let { dao.putIrzProjectStep(listOf(it.copy(done = done))) }
    }

    suspend fun deleteProject(id: Long) = dao.deleteIrzProject(id)

    // ---- rewards -------------------------------------------------------------------------

    /** Runs [change] and books what it earned; keys earned before bring nothing. */
    private suspend fun reward(change: suspend () -> List<IrzReward>): IrzOutcome {
        val fresh = db.withTransaction {
            val wanted = change().distinctBy { it.key }
            if (wanted.isEmpty()) emptyList() else {
                val ids = dao.earn(wanted.map { it.toEntity() })
                wanted.filterIndexed { i, _ -> ids[i] != -1L }
            }
        }
        val achievements = engage.evaluate()
        return IrzOutcome(fresh, IrzRewards.xp(fresh, settings.current.xpRules).toInt(), achievements)
    }

    // ---- backup --------------------------------------------------------------------------

    suspend fun backup(): IrzBackup = export(db)

    companion object {
        suspend fun export(db: AppDatabase): IrzBackup {
            val d = db.irzDao()
            return IrzBackup(
                works = d.allIrzWork().map { it.toDomain() }, sections = d.allIrzSection().map { it.toDomain() }, levels = d.allIrzLevel().map { it.toDomain() },
                materials = d.allIrzMaterial().map { it.toDomain() }, anchors = d.allIrzAnchor().map { it.toDomain() }, evidence = d.allIrzEvidence().map { it.toDomain() },
                activities = d.allIrzActivity().map { it.toDomain() }, creations = d.allIrzCreation().map { it.toDomain() }, knowledge = d.allIrzKnowledge().map { it.toDomain() },
                links = d.allIrzLink().map { it.toDomain() }, relations = d.allIrzRelation().map { it.toDomain() }, projects = d.allIrzProject().map { it.toDomain() },
                projectWorks = d.allIrzProjectWork().map { it.toDomain() }, projectSteps = d.allIrzProjectStep().map { it.toDomain() }, rewards = d.allIrzReward().map { it.toDomain() },
            )
        }

        /** Replaces every IRZ row (inside the caller's transaction, after the pieces). Rows that point nowhere are left out. */
        suspend fun replace(db: AppDatabase, b: IrzBackup, pieceIds: Set<Long>) {
            val d = db.irzDao()
            d.clearIrzReward(); d.clearIrzProjectStep(); d.clearIrzProjectWork(); d.clearIrzProject(); d.clearIrzRelation(); d.clearIrzLink(); d.clearIrzKnowledge()
            d.clearIrzCreation(); d.clearIrzActivity(); d.clearIrzEvidence(); d.clearIrzAnchor(); d.clearIrzMaterial(); d.clearIrzLevel(); d.clearIrzSection(); d.clearIrzWork()
            fun ok(id: Long?) = id == null || id in pieceIds
            d.putIrzWork(b.works.filter { it.pieceId in pieceIds }.map { it.toEntity() })
            d.putIrzSection(b.sections.filter { it.pieceId in pieceIds && it.startBar in 0..it.endBar }.map { it.toEntity() })
            val levels = b.levels.filter { it.pieceId in pieceIds }
            d.putIrzLevel(levels.map { it.toEntity() })
            val levelIds = levels.map { it.id }.toSet()
            val materials = b.materials.filter { ok(it.pieceId) }.map { if (it.levelId in levelIds) it else it.copy(levelId = null) }
            d.putIrzMaterial(materials.map { it.toEntity() })
            val materialIds = materials.map { it.id }.toSet()
            d.putIrzAnchor(b.anchors.filter { it.materialId in materialIds }.map { it.toEntity() })
            d.putIrzEvidence(b.evidence.filter { it.pieceId in pieceIds && it.source != EvidenceSource.ESTIMATE }.map { it.toEntity() })
            d.putIrzActivity(b.activities.map { if (ok(it.pieceId)) it else it.copy(pieceId = null) }.map { it.toEntity() })
            val creations = b.creations.map { c -> c.copy(pieceId = c.pieceId?.takeIf { it in pieceIds }, materialId = c.materialId?.takeIf { it in materialIds }) }
            d.putIrzCreation(creations.map { it.toEntity() })
            val creationIds = creations.map { it.id }.toSet()
            d.putIrzKnowledge(b.knowledge.map { it.toEntity() })
            val ideas = b.knowledge.map { it.id }.toSet()
            d.putIrzLink(b.links.filter { it.knowledgeId in ideas && ok(it.pieceId) && (it.creationId == null || it.creationId in creationIds) }.map { it.toEntity() })
            d.putIrzRelation(b.relations.filter { it.parentId in ideas && it.childId in ideas }.map { it.toEntity() })
            d.putIrzProject(b.projects.map { it.toEntity() })
            val projects = b.projects.map { it.id }.toSet()
            d.putIrzProjectWork(b.projectWorks.filter { it.projectId in projects && it.pieceId in pieceIds }.map { it.toEntity() })
            d.putIrzProjectStep(b.projectSteps.filter { it.projectId in projects }.map { it.toEntity() })
            d.earn(b.rewards.filter { it.key.isNotBlank() && it.units in 0..1000 }.map { it.toEntity() })
        }
    }
}
