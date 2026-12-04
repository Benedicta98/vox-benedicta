package hu.voxbenedicta.repertoire.data.restpause

import hu.voxbenedicta.repertoire.data.db.AppDatabase
import hu.voxbenedicta.repertoire.data.db.RpPieceConfigEntity
import hu.voxbenedicta.repertoire.data.db.RpRecallEntity
import hu.voxbenedicta.repertoire.data.db.RpTemplateEntity
import hu.voxbenedicta.repertoire.data.db.RpXpRow
import hu.voxbenedicta.repertoire.data.db.toRecord
import hu.voxbenedicta.repertoire.data.settings.SettingsRepository
import hu.voxbenedicta.repertoire.data.util.TimeSource
import hu.voxbenedicta.repertoire.domain.restpause.RestPauseAnalytics
import hu.voxbenedicta.repertoire.domain.restpause.RestPauseXp
import hu.voxbenedicta.repertoire.domain.restpause.RpAnalytics
import hu.voxbenedicta.repertoire.domain.restpause.RpConfig
import hu.voxbenedicta.repertoire.domain.restpause.RpRecallPrompt
import hu.voxbenedicta.repertoire.domain.restpause.RpTemplate
import hu.voxbenedicta.repertoire.domain.restpause.RpTemplates
import hu.voxbenedicta.repertoire.domain.xp.XpRules
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.serialization.json.Json

/** XP from Rest-Pause blocks: part of the level, derived from the stored blocks (so changing the values re-scores history). */
object RestPauseLedger {
    fun xp(rows: List<RpXpRow>, rules: XpRules): Long =
        rows.sumOf { RestPauseXp.forBlock(it.netPracticeSec, it.completed, rules.practiceMinute, rules.restPauseBlock) }

    suspend fun total(db: AppDatabase, rules: XpRules): Long = xp(db.restPauseDao().xpRows(), rules)
}

/** Templates, per-piece shapes, recall ratings and the analytics of Rest-Pause practice. */
class RestPauseRepository(
    private val db: AppDatabase,
    private val settings: SettingsRepository,
    private val time: TimeSource,
) {
    private val dao = db.restPauseDao()

    val templates: Flow<List<RpTemplate>> = dao.observeTemplates().map { list -> list.mapNotNull { it.toTemplate() } }

    /** Built-in templates first, then the musician's own. */
    val allTemplates: Flow<List<RpTemplate>> = templates.map { RpTemplates.BUILT_IN + it }

    val pieceConfigs: Flow<Map<Long, RpConfig>> = dao.observePieceConfigs().map { list ->
        list.mapNotNull { e -> decodeConfig(e.config)?.let { e.pieceId to it } }.toMap()
    }

    val practiceXp: Flow<Long> = combine(dao.observeXpRows(), settings.settings.map { it.xpRules }.distinctUntilChanged()) { rows, rules ->
        RestPauseLedger.xp(rows, rules)
    }.distinctUntilChanged()

    suspend fun practiceXpTotal(): Long = RestPauseLedger.total(db, settings.current.xpRules)

    suspend fun saveTemplate(name: String, config: RpConfig): Long =
        dao.insertTemplate(RpTemplateEntity(name = name.trim().take(MAX_NAME).ifEmpty { config.label }, config = encodeConfig(config.sanitized()), createdAt = time.now()))

    suspend fun deleteTemplate(id: Long) {
        if (id < 0) return
        dao.deleteTemplate(id)
        if (settings.current.restPause.defaultTemplateId == id) {
            settings.update { it.copy(restPause = it.restPause.copy(defaultTemplateId = RpTemplates.CLASSIC.id)) }
        }
    }

    suspend fun getTemplates(): List<RpTemplate> = RpTemplates.BUILT_IN + dao.getTemplates().mapNotNull { it.toTemplate() }

    /** null = the piece follows the default template again. */
    suspend fun setPieceConfig(pieceId: Long, config: RpConfig?, templateId: Long? = null) {
        if (config == null) {
            dao.deletePieceConfig(pieceId)
        } else {
            dao.upsertPieceConfig(RpPieceConfigEntity(pieceId, encodeConfig(config.sanitized()), templateId, time.now()))
        }
    }

    suspend fun defaultConfig(): RpConfig =
        RpTemplates.find(settings.current.restPause.defaultTemplateId, getTemplates())?.config ?: RpTemplates.CLASSIC.config

    /** Each piece's own shape, or the default template's. */
    suspend fun configsFor(pieceIds: List<Long>): Map<Long, RpConfig> {
        val own = dao.getPieceConfigs().mapNotNull { e -> decodeConfig(e.config)?.let { e.pieceId to it } }.toMap()
        val fallback = defaultConfig()
        return pieceIds.associateWith { own[it] ?: fallback }
    }

    suspend fun saveRecall(pieceId: Long, practiceEpochDay: Long, score: Int) {
        dao.upsertRecall(RpRecallEntity(pieceId, practiceEpochDay, score.coerceIn(1, 5), time.now()))
    }

    fun analytics(today: Flow<Long>, days: Int = 14): Flow<RpAnalytics> =
        combine(dao.observeBlocks(), dao.observeCycleRows(), dao.observeRecalls(), today) { blocks, cycles, recalls, day ->
            RestPauseAnalytics.compute(blocks.map { it.toRecord() }, cycles.map { it.toRecord() }, recalls.map { it.toRecord() }, day, days)
        }

    fun recallPrompt(today: Flow<Long>): Flow<RpRecallPrompt?> =
        combine(dao.observeBlocks(), dao.observeRecalls(), today) { blocks, recalls, day ->
            RestPauseAnalytics.pendingRecall(blocks.map { it.toRecord() }, recalls.map { it.toRecord() }, day)
        }

    private fun RpTemplateEntity.toTemplate(): RpTemplate? = decodeConfig(config)?.let { RpTemplate(id, name, it) }

    companion object {
        const val MAX_NAME = 40
        internal val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }

        fun encodeConfig(c: RpConfig): String = json.encodeToString(RpConfig.serializer(), c)
        fun decodeConfig(text: String): RpConfig? = runCatching { json.decodeFromString(RpConfig.serializer(), text).sanitized() }.getOrNull()
    }
}
