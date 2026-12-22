package hu.voxbenedicta.repertoire.feature.work

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.Overview
import hu.voxbenedicta.repertoire.data.irz.IrzData
import hu.voxbenedicta.repertoire.data.util.TimeSource
import hu.voxbenedicta.repertoire.domain.irz.Development
import hu.voxbenedicta.repertoire.domain.irz.DevelopmentMap
import hu.voxbenedicta.repertoire.domain.irz.LifePhase
import hu.voxbenedicta.repertoire.domain.irz.Material
import hu.voxbenedicta.repertoire.domain.irz.MaterialRole
import hu.voxbenedicta.repertoire.domain.irz.PhaseAdvisor
import hu.voxbenedicta.repertoire.domain.irz.ProjectStatus
import hu.voxbenedicta.repertoire.domain.irz.WeaveWork
import hu.voxbenedicta.repertoire.domain.irz.WorkLevel
import hu.voxbenedicta.repertoire.domain.irz.WorkSection
import hu.voxbenedicta.repertoire.domain.irz.WorkState
import hu.voxbenedicta.repertoire.domain.model.Piece

/** One work as a universe: the piece and everything 6.0 knows about it, in one place. */
class WorkScope(val piece: Piece, val data: IrzData, val today: Long, private val bridging: Boolean, private val dayOf: (Long) -> Long) {
    val id: Long get() = piece.id
    val state: WorkState? = data.works[piece.id]
    val sections: List<WorkSection> = data.sectionsOf(piece.id)
    val levels: List<WorkLevel> = data.levelsOf(piece.id)
    val materials: List<Material> = data.materialsOf(piece.id)
    val evidence = data.evidenceOf(piece.id)
    val daysAway: Int? = piece.lastPracticedAt?.let { (today - dayOf(it)).toInt().coerceAtLeast(0) }
    val suggested: LifePhase = PhaseAdvisor.suggest(piece, daysAway)
    val phase: LifePhase = state?.phase ?: suggested
    val map: DevelopmentMap by lazy { Development.map(piece, evidence, today, dayOf, bridging = bridging) }

    fun mapOf(section: WorkSection?, levelId: Long? = null): DevelopmentMap =
        if (section == null && levelId == null) map else Development.map(piece, evidence, today, dayOf, section?.id, section?.bars, levelId, bridging)

    /** The score the work is read from: the original, or the nearest thing to it. */
    val original: Material? = materials.firstOrNull { it.role == MaterialRole.ORIGINAL_SCORE && it.format.readable } ?: materials.firstOrNull { it.role == MaterialRole.ORIGINAL_SCORE }

    fun scoreOf(levelId: Long): Material? = materials.filter { it.levelId == levelId && it.isScore }.let { l -> l.firstOrNull { it.format.readable } ?: l.firstOrNull() }

    /** Every score with notes in it, the original first. */
    val readable: List<Material> = materials.filter { it.format.readable && it.isScore && it.fileName != null }.sortedBy { if (it.role == MaterialRole.ORIGINAL_SCORE) 0 else 1 }

    fun levelOf(m: Material): WorkLevel? = levels.firstOrNull { it.id == m.levelId }

    fun sectionAt(bar: Int): WorkSection? = sections.filter { bar in it.bars }.minByOrNull { it.size }

    fun weaveWork(): WeaveWork = WeaveWork(
        piece = piece, phase = phase, daysAway = daysAway, map = map, sections = sections, levels = levels,
        materials = materials.filter { it.fileName != null || it.url != null || it.text != null },
        projectInDays = data.projectsOf(piece.id).filter { it.status == ProjectStatus.ACTIVE }.mapNotNull { it.targetDay }.map { (it - today).toInt() }.filter { it >= 0 }.minOrNull(),
        recentKinds = data.activitiesOf(piece.id).take(3).map { it.kind }, lastBar = state?.lastBar ?: 0,
    )

    companion object {
        fun of(overview: Overview, data: IrzData, pieceId: Long, time: TimeSource): WorkScope? =
            overview.pieces.firstOrNull { it.id == pieceId }?.let { WorkScope(it, data, overview.todayDate.toEpochDay(), overview.settings.bridgingEnabled) { ms -> time.dayOf(ms).toEpochDay() } }

        fun all(container: AppContainer, overview: Overview, data: IrzData): List<WorkScope> =
            overview.activePieces.map { p -> WorkScope(p, data, overview.todayDate.toEpochDay(), overview.settings.bridgingEnabled) { ms -> container.time.dayOf(ms).toEpochDay() } }
    }
}

@Composable
fun rememberWork(pieceId: Long): WorkScope? {
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    val data by container.irzData.collectAsStateWithLifecycle()
    return remember(overview, data, pieceId) { if (!data.loaded) null else WorkScope.of(overview, data, pieceId, container.time) }
}

@Composable
fun rememberWorks(): List<WorkScope> {
    val container = LocalAppContainer.current
    val overview by container.overview.collectAsStateWithLifecycle()
    val data by container.irzData.collectAsStateWithLifecycle()
    return remember(overview, data) { if (!data.loaded) emptyList() else WorkScope.all(container, overview, data) }
}
