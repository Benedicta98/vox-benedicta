package hu.voxbenedicta.repertoire.data.db

import androidx.room.Dao
import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Upsert
import hu.voxbenedicta.repertoire.domain.irz.ActivityKind
import hu.voxbenedicta.repertoire.domain.irz.Anchor
import hu.voxbenedicta.repertoire.domain.irz.ArtProject
import hu.voxbenedicta.repertoire.domain.irz.Creation
import hu.voxbenedicta.repertoire.domain.irz.CreationKind
import hu.voxbenedicta.repertoire.domain.irz.Dimension
import hu.voxbenedicta.repertoire.domain.irz.Evidence
import hu.voxbenedicta.repertoire.domain.irz.EvidenceSource
import hu.voxbenedicta.repertoire.domain.irz.IrzActivity as DomIrzActivity
import hu.voxbenedicta.repertoire.domain.irz.IrzReward as DomIrzReward
import hu.voxbenedicta.repertoire.domain.irz.Knowledge
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeLink
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeRelation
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
import hu.voxbenedicta.repertoire.domain.irz.ProjectWork
import hu.voxbenedicta.repertoire.domain.irz.Stage
import hu.voxbenedicta.repertoire.domain.irz.WorkLevel
import hu.voxbenedicta.repertoire.domain.irz.WorkSection
import hu.voxbenedicta.repertoire.domain.irz.WorkState
import kotlinx.coroutines.flow.Flow

// ---- 6.0: "one work, four perspectives" (database version 5) ------------------------------
// Only new tables; every older table stays exactly as it was. Enum columns hold the enum's name,
// so a value written by a newer app reads as the default instead of failing.

@Entity(
    tableName = "irz_works",
    foreignKeys = [
        ForeignKey(entity = PieceEntity::class, parentColumns = ["id"], childColumns = ["pieceId"], onDelete = ForeignKey.CASCADE),
    ],
)
data class IrzWorkEntity(
    @PrimaryKey val pieceId: Long,
    val phase: String?,
    val lastBar: Int,
    val lastMaterialId: Long?,
    val lastLevelId: Long?,
    val lastPerspective: String,
    val note: String,
    val updatedAt: Long,
)

@Entity(
    tableName = "irz_sections",
    indices = [Index("pieceId")],
    foreignKeys = [
        ForeignKey(entity = PieceEntity::class, parentColumns = ["id"], childColumns = ["pieceId"], onDelete = ForeignKey.CASCADE),
    ],
)
data class IrzSectionEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val pieceId: Long,
    val name: String,
    val startBar: Int,
    val endBar: Int,
    val note: String,
)

@Entity(
    tableName = "irz_levels",
    indices = [Index("pieceId")],
    foreignKeys = [
        ForeignKey(entity = PieceEntity::class, parentColumns = ["id"], childColumns = ["pieceId"], onDelete = ForeignKey.CASCADE),
    ],
)
data class IrzLevelEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val pieceId: Long,
    val position: Int,
    val name: String,
    val description: String,
    val bars: Int?,
    val createdAt: Long,
)

@Entity(
    tableName = "irz_materials",
    indices = [Index("pieceId"), Index("levelId")],
    foreignKeys = [
        ForeignKey(entity = PieceEntity::class, parentColumns = ["id"], childColumns = ["pieceId"], onDelete = ForeignKey.CASCADE),
        ForeignKey(entity = IrzLevelEntity::class, parentColumns = ["id"], childColumns = ["levelId"], onDelete = ForeignKey.SET_NULL),
    ],
)
data class IrzMaterialEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val pieceId: Long?,
    val levelId: Long?,
    val role: String,
    val format: String,
    val perspectiveOverride: String?,
    val title: String,
    val note: String,
    val fileName: String?,
    val originalName: String,
    val sizeBytes: Long,
    val text: String?,
    val url: String?,
    val source: String,
    val length: Long?,
    val createdAt: Long,
)

@Entity(
    tableName = "irz_anchors",
    primaryKeys = ["materialId", "bar"],
    foreignKeys = [
        ForeignKey(entity = IrzMaterialEntity::class, parentColumns = ["id"], childColumns = ["materialId"], onDelete = ForeignKey.CASCADE),
    ],
)
data class IrzAnchorEntity(
    val materialId: Long,
    val bar: Int,
    val value: Long,
)

@Entity(
    tableName = "irz_evidence",
    indices = [Index("pieceId")],
    foreignKeys = [
        ForeignKey(entity = PieceEntity::class, parentColumns = ["id"], childColumns = ["pieceId"], onDelete = ForeignKey.CASCADE),
    ],
)
data class IrzEvidenceEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val pieceId: Long,
    val dimension: String,
    val stage: Int,
    val source: String,
    val sectionId: Long?,
    val levelId: Long?,
    val materialId: Long?,
    val takenAt: Long,
    val epochDay: Long,
    val note: String,
)

@Entity(
    tableName = "irz_activities",
    indices = [Index("pieceId"), Index("epochDay")],
    foreignKeys = [
        ForeignKey(entity = PieceEntity::class, parentColumns = ["id"], childColumns = ["pieceId"], onDelete = ForeignKey.SET_NULL),
    ],
)
data class IrzActivityEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val pieceId: Long?,
    val kind: String,
    val at: Long,
    val epochDay: Long,
    val minutes: Int,
    val sectionId: Long?,
    val levelId: Long?,
    val knowledgeId: Long?,
    val note: String,
    val discovery: String,
    val correct: Int?,
    val total: Int?,
)

@Entity(
    tableName = "irz_creations",
    indices = [Index("pieceId"), Index("materialId")],
    foreignKeys = [
        ForeignKey(entity = PieceEntity::class, parentColumns = ["id"], childColumns = ["pieceId"], onDelete = ForeignKey.SET_NULL),
        ForeignKey(entity = IrzMaterialEntity::class, parentColumns = ["id"], childColumns = ["materialId"], onDelete = ForeignKey.SET_NULL),
    ],
)
data class IrzCreationEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val kind: String,
    val title: String,
    val pieceId: Long?,
    val note: String,
    val materialId: Long?,
    val questKey: String?,
    val epochDay: Long,
    val createdAt: Long,
)

@Entity(
    tableName = "irz_knowledge",
)
data class IrzKnowledgeEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val type: String,
    val name: String,
    val pattern: String,
    val description: String,
    val createdAt: Long,
)

@Entity(
    tableName = "irz_knowledge_links",
    indices = [Index("knowledgeId"), Index("pieceId"), Index("creationId")],
    foreignKeys = [
        ForeignKey(entity = IrzKnowledgeEntity::class, parentColumns = ["id"], childColumns = ["knowledgeId"], onDelete = ForeignKey.CASCADE),
        ForeignKey(entity = PieceEntity::class, parentColumns = ["id"], childColumns = ["pieceId"], onDelete = ForeignKey.CASCADE),
        ForeignKey(entity = IrzCreationEntity::class, parentColumns = ["id"], childColumns = ["creationId"], onDelete = ForeignKey.CASCADE),
    ],
)
data class IrzLinkEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val knowledgeId: Long,
    val pieceId: Long?,
    val creationId: Long?,
    val role: String,
    val startBar: Int?,
    val endBar: Int?,
    val note: String,
    val epochDay: Long,
    val createdAt: Long,
)

@Entity(
    tableName = "irz_knowledge_relations",
    primaryKeys = ["parentId", "childId"],
    indices = [Index("childId")],
    foreignKeys = [
        ForeignKey(entity = IrzKnowledgeEntity::class, parentColumns = ["id"], childColumns = ["parentId"], onDelete = ForeignKey.CASCADE),
        ForeignKey(entity = IrzKnowledgeEntity::class, parentColumns = ["id"], childColumns = ["childId"], onDelete = ForeignKey.CASCADE),
    ],
)
data class IrzRelationEntity(
    val parentId: Long,
    val childId: Long,
)

@Entity(
    tableName = "irz_projects",
)
data class IrzProjectEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val kind: String,
    val title: String,
    val goal: String,
    val targetDay: Long?,
    val status: String,
    val createdAt: Long,
    val completedAt: Long?,
)

@Entity(
    tableName = "irz_project_works",
    primaryKeys = ["projectId", "pieceId"],
    indices = [Index("pieceId")],
    foreignKeys = [
        ForeignKey(entity = IrzProjectEntity::class, parentColumns = ["id"], childColumns = ["projectId"], onDelete = ForeignKey.CASCADE),
        ForeignKey(entity = PieceEntity::class, parentColumns = ["id"], childColumns = ["pieceId"], onDelete = ForeignKey.CASCADE),
    ],
)
data class IrzProjectWorkEntity(
    val projectId: Long,
    val pieceId: Long,
    val position: Int,
    val note: String,
)

@Entity(
    tableName = "irz_project_steps",
    indices = [Index("projectId")],
    foreignKeys = [
        ForeignKey(entity = IrzProjectEntity::class, parentColumns = ["id"], childColumns = ["projectId"], onDelete = ForeignKey.CASCADE),
    ],
)
data class IrzProjectStepEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val projectId: Long,
    val title: String,
    val done: Boolean,
    val position: Int,
)

@Entity(
    tableName = "irz_rewards",
)
data class IrzRewardEntity(
    @PrimaryKey val key: String,
    val units: Int,
    val pieceId: Long?,
    val earnedAt: Long,
)

@Dao
interface IrzDao {
    @Query("SELECT * FROM irz_works ORDER BY `pieceId`")
    fun observeIrzWork(): Flow<List<IrzWorkEntity>>
    @Query("SELECT * FROM irz_works ORDER BY `pieceId`")
    suspend fun allIrzWork(): List<IrzWorkEntity>
    @Query("DELETE FROM irz_works")
    suspend fun clearIrzWork()
    @Upsert
    suspend fun putIrzWork(rows: List<IrzWorkEntity>)

    @Query("SELECT * FROM irz_sections ORDER BY id")
    fun observeIrzSection(): Flow<List<IrzSectionEntity>>
    @Query("SELECT * FROM irz_sections ORDER BY id")
    suspend fun allIrzSection(): List<IrzSectionEntity>
    @Query("DELETE FROM irz_sections")
    suspend fun clearIrzSection()
    @Upsert
    suspend fun putIrzSection(rows: List<IrzSectionEntity>)
    @Insert
    suspend fun addIrzSection(row: IrzSectionEntity): Long
    @Query("DELETE FROM irz_sections WHERE id = :id")
    suspend fun deleteIrzSection(id: Long)
    @Query("SELECT * FROM irz_sections WHERE id = :id")
    suspend fun getIrzSection(id: Long): IrzSectionEntity?

    @Query("SELECT * FROM irz_levels ORDER BY id")
    fun observeIrzLevel(): Flow<List<IrzLevelEntity>>
    @Query("SELECT * FROM irz_levels ORDER BY id")
    suspend fun allIrzLevel(): List<IrzLevelEntity>
    @Query("DELETE FROM irz_levels")
    suspend fun clearIrzLevel()
    @Upsert
    suspend fun putIrzLevel(rows: List<IrzLevelEntity>)
    @Insert
    suspend fun addIrzLevel(row: IrzLevelEntity): Long
    @Query("DELETE FROM irz_levels WHERE id = :id")
    suspend fun deleteIrzLevel(id: Long)
    @Query("SELECT * FROM irz_levels WHERE id = :id")
    suspend fun getIrzLevel(id: Long): IrzLevelEntity?

    @Query("SELECT * FROM irz_materials ORDER BY id")
    fun observeIrzMaterial(): Flow<List<IrzMaterialEntity>>
    @Query("SELECT * FROM irz_materials ORDER BY id")
    suspend fun allIrzMaterial(): List<IrzMaterialEntity>
    @Query("DELETE FROM irz_materials")
    suspend fun clearIrzMaterial()
    @Upsert
    suspend fun putIrzMaterial(rows: List<IrzMaterialEntity>)
    @Insert
    suspend fun addIrzMaterial(row: IrzMaterialEntity): Long
    @Query("DELETE FROM irz_materials WHERE id = :id")
    suspend fun deleteIrzMaterial(id: Long)
    @Query("SELECT * FROM irz_materials WHERE id = :id")
    suspend fun getIrzMaterial(id: Long): IrzMaterialEntity?

    @Query("SELECT * FROM irz_anchors ORDER BY `materialId`, `bar`")
    fun observeIrzAnchor(): Flow<List<IrzAnchorEntity>>
    @Query("SELECT * FROM irz_anchors ORDER BY `materialId`, `bar`")
    suspend fun allIrzAnchor(): List<IrzAnchorEntity>
    @Query("DELETE FROM irz_anchors")
    suspend fun clearIrzAnchor()
    @Upsert
    suspend fun putIrzAnchor(rows: List<IrzAnchorEntity>)

    @Query("SELECT * FROM irz_evidence ORDER BY id")
    fun observeIrzEvidence(): Flow<List<IrzEvidenceEntity>>
    @Query("SELECT * FROM irz_evidence ORDER BY id")
    suspend fun allIrzEvidence(): List<IrzEvidenceEntity>
    @Query("DELETE FROM irz_evidence")
    suspend fun clearIrzEvidence()
    @Upsert
    suspend fun putIrzEvidence(rows: List<IrzEvidenceEntity>)
    @Insert
    suspend fun addIrzEvidence(row: IrzEvidenceEntity): Long
    @Query("DELETE FROM irz_evidence WHERE id = :id")
    suspend fun deleteIrzEvidence(id: Long)
    @Query("SELECT * FROM irz_evidence WHERE id = :id")
    suspend fun getIrzEvidence(id: Long): IrzEvidenceEntity?

    @Query("SELECT * FROM irz_activities ORDER BY id")
    fun observeIrzActivity(): Flow<List<IrzActivityEntity>>
    @Query("SELECT * FROM irz_activities ORDER BY id")
    suspend fun allIrzActivity(): List<IrzActivityEntity>
    @Query("DELETE FROM irz_activities")
    suspend fun clearIrzActivity()
    @Upsert
    suspend fun putIrzActivity(rows: List<IrzActivityEntity>)
    @Insert
    suspend fun addIrzActivity(row: IrzActivityEntity): Long
    @Query("DELETE FROM irz_activities WHERE id = :id")
    suspend fun deleteIrzActivity(id: Long)
    @Query("SELECT * FROM irz_activities WHERE id = :id")
    suspend fun getIrzActivity(id: Long): IrzActivityEntity?

    @Query("SELECT * FROM irz_creations ORDER BY id")
    fun observeIrzCreation(): Flow<List<IrzCreationEntity>>
    @Query("SELECT * FROM irz_creations ORDER BY id")
    suspend fun allIrzCreation(): List<IrzCreationEntity>
    @Query("DELETE FROM irz_creations")
    suspend fun clearIrzCreation()
    @Upsert
    suspend fun putIrzCreation(rows: List<IrzCreationEntity>)
    @Insert
    suspend fun addIrzCreation(row: IrzCreationEntity): Long
    @Query("DELETE FROM irz_creations WHERE id = :id")
    suspend fun deleteIrzCreation(id: Long)
    @Query("SELECT * FROM irz_creations WHERE id = :id")
    suspend fun getIrzCreation(id: Long): IrzCreationEntity?

    @Query("SELECT * FROM irz_knowledge ORDER BY id")
    fun observeIrzKnowledge(): Flow<List<IrzKnowledgeEntity>>
    @Query("SELECT * FROM irz_knowledge ORDER BY id")
    suspend fun allIrzKnowledge(): List<IrzKnowledgeEntity>
    @Query("DELETE FROM irz_knowledge")
    suspend fun clearIrzKnowledge()
    @Upsert
    suspend fun putIrzKnowledge(rows: List<IrzKnowledgeEntity>)
    @Insert
    suspend fun addIrzKnowledge(row: IrzKnowledgeEntity): Long
    @Query("DELETE FROM irz_knowledge WHERE id = :id")
    suspend fun deleteIrzKnowledge(id: Long)
    @Query("SELECT * FROM irz_knowledge WHERE id = :id")
    suspend fun getIrzKnowledge(id: Long): IrzKnowledgeEntity?

    @Query("SELECT * FROM irz_knowledge_links ORDER BY id")
    fun observeIrzLink(): Flow<List<IrzLinkEntity>>
    @Query("SELECT * FROM irz_knowledge_links ORDER BY id")
    suspend fun allIrzLink(): List<IrzLinkEntity>
    @Query("DELETE FROM irz_knowledge_links")
    suspend fun clearIrzLink()
    @Upsert
    suspend fun putIrzLink(rows: List<IrzLinkEntity>)
    @Insert
    suspend fun addIrzLink(row: IrzLinkEntity): Long
    @Query("DELETE FROM irz_knowledge_links WHERE id = :id")
    suspend fun deleteIrzLink(id: Long)
    @Query("SELECT * FROM irz_knowledge_links WHERE id = :id")
    suspend fun getIrzLink(id: Long): IrzLinkEntity?

    @Query("SELECT * FROM irz_knowledge_relations ORDER BY `parentId`, `childId`")
    fun observeIrzRelation(): Flow<List<IrzRelationEntity>>
    @Query("SELECT * FROM irz_knowledge_relations ORDER BY `parentId`, `childId`")
    suspend fun allIrzRelation(): List<IrzRelationEntity>
    @Query("DELETE FROM irz_knowledge_relations")
    suspend fun clearIrzRelation()
    @Upsert
    suspend fun putIrzRelation(rows: List<IrzRelationEntity>)

    @Query("SELECT * FROM irz_projects ORDER BY id")
    fun observeIrzProject(): Flow<List<IrzProjectEntity>>
    @Query("SELECT * FROM irz_projects ORDER BY id")
    suspend fun allIrzProject(): List<IrzProjectEntity>
    @Query("DELETE FROM irz_projects")
    suspend fun clearIrzProject()
    @Upsert
    suspend fun putIrzProject(rows: List<IrzProjectEntity>)
    @Insert
    suspend fun addIrzProject(row: IrzProjectEntity): Long
    @Query("DELETE FROM irz_projects WHERE id = :id")
    suspend fun deleteIrzProject(id: Long)
    @Query("SELECT * FROM irz_projects WHERE id = :id")
    suspend fun getIrzProject(id: Long): IrzProjectEntity?

    @Query("SELECT * FROM irz_project_works ORDER BY `projectId`, `pieceId`")
    fun observeIrzProjectWork(): Flow<List<IrzProjectWorkEntity>>
    @Query("SELECT * FROM irz_project_works ORDER BY `projectId`, `pieceId`")
    suspend fun allIrzProjectWork(): List<IrzProjectWorkEntity>
    @Query("DELETE FROM irz_project_works")
    suspend fun clearIrzProjectWork()
    @Upsert
    suspend fun putIrzProjectWork(rows: List<IrzProjectWorkEntity>)

    @Query("SELECT * FROM irz_project_steps ORDER BY id")
    fun observeIrzProjectStep(): Flow<List<IrzProjectStepEntity>>
    @Query("SELECT * FROM irz_project_steps ORDER BY id")
    suspend fun allIrzProjectStep(): List<IrzProjectStepEntity>
    @Query("DELETE FROM irz_project_steps")
    suspend fun clearIrzProjectStep()
    @Upsert
    suspend fun putIrzProjectStep(rows: List<IrzProjectStepEntity>)
    @Insert
    suspend fun addIrzProjectStep(row: IrzProjectStepEntity): Long
    @Query("DELETE FROM irz_project_steps WHERE id = :id")
    suspend fun deleteIrzProjectStep(id: Long)
    @Query("SELECT * FROM irz_project_steps WHERE id = :id")
    suspend fun getIrzProjectStep(id: Long): IrzProjectStepEntity?

    @Query("SELECT * FROM irz_rewards ORDER BY `key`")
    fun observeIrzReward(): Flow<List<IrzRewardEntity>>
    @Query("SELECT * FROM irz_rewards ORDER BY `key`")
    suspend fun allIrzReward(): List<IrzRewardEntity>
    @Query("DELETE FROM irz_rewards")
    suspend fun clearIrzReward()
    @Upsert
    suspend fun putIrzReward(rows: List<IrzRewardEntity>)

    /** Row ids of the rewards that are really new (−1 for keys already earned). */
    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun earn(rows: List<IrzRewardEntity>): List<Long>

    @Query("SELECT COALESCE(SUM(units), 0) FROM irz_rewards")
    fun observeRewardUnits(): Flow<Long>

    @Query("SELECT COALESCE(SUM(units), 0) FROM irz_rewards")
    suspend fun rewardUnits(): Long

    @Query("SELECT * FROM irz_works WHERE pieceId = :pieceId")
    suspend fun getWork(pieceId: Long): IrzWorkEntity?

    @Query("DELETE FROM irz_anchors WHERE materialId = :materialId AND bar = :bar")
    suspend fun deleteAnchor(materialId: Long, bar: Int)

    @Query("DELETE FROM irz_knowledge_relations WHERE parentId = :parentId AND childId = :childId")
    suspend fun deleteRelation(parentId: Long, childId: Long)

    @Query("DELETE FROM irz_project_works WHERE projectId = :projectId")
    suspend fun clearProjectWorks(projectId: Long)

    @Query("DELETE FROM irz_project_steps WHERE projectId = :projectId AND id NOT IN (:keep)")
    suspend fun trimProjectSteps(projectId: Long, keep: List<Long>)

    /** The musician's own music outlives the work it was made for, with its recording. */
    @Query("UPDATE irz_materials SET pieceId = NULL, levelId = NULL WHERE pieceId = :pieceId AND id IN (SELECT materialId FROM irz_creations WHERE materialId IS NOT NULL)")
    suspend fun releaseCreationMaterials(pieceId: Long)

    @Query("SELECT COUNT(*) FROM irz_materials WHERE fileName = :fileName")
    suspend fun countFile(fileName: String): Int
}

private inline fun <reified E : Enum<E>> enumOrNull(name: String?): E? = enumValues<E>().firstOrNull { it.name == name }

fun IrzWorkEntity.toDomain() = WorkState(pieceId = pieceId, phase = enumOrNull<LifePhase>(phase), lastBar = lastBar, lastMaterialId = lastMaterialId, lastLevelId = lastLevelId, lastPerspective = enumOrNull<Perspective>(lastPerspective) ?: Perspective.PLAY, note = note, updatedAt = updatedAt)
fun WorkState.toEntity() = IrzWorkEntity(pieceId, phase?.name, lastBar, lastMaterialId, lastLevelId, lastPerspective.name, note, updatedAt)

fun IrzSectionEntity.toDomain() = WorkSection(id = id, pieceId = pieceId, name = name, startBar = startBar, endBar = endBar, note = note)
fun WorkSection.toEntity() = IrzSectionEntity(id, pieceId, name, startBar, endBar, note)

fun IrzLevelEntity.toDomain() = WorkLevel(id = id, pieceId = pieceId, position = position, name = name, description = description, bars = bars, createdAt = createdAt)
fun WorkLevel.toEntity() = IrzLevelEntity(id, pieceId, position, name, description, bars, createdAt)

fun IrzMaterialEntity.toDomain() = Material(id = id, pieceId = pieceId, levelId = levelId, role = enumOrNull<MaterialRole>(role) ?: MaterialRole.OTHER, format = enumOrNull<MaterialFormat>(format) ?: MaterialFormat.OTHER, perspectiveOverride = enumOrNull<Perspective>(perspectiveOverride), title = title, note = note, fileName = fileName, originalName = originalName, sizeBytes = sizeBytes, text = text, url = url, source = source, length = length, createdAt = createdAt)
fun Material.toEntity() = IrzMaterialEntity(id, pieceId, levelId, role.name, format.name, perspectiveOverride?.name, title, note, fileName, originalName, sizeBytes, text, url, source, length, createdAt)

fun IrzAnchorEntity.toDomain() = Anchor(materialId = materialId, bar = bar, value = value)
fun Anchor.toEntity() = IrzAnchorEntity(materialId, bar, value)

fun IrzEvidenceEntity.toDomain() = Evidence(id = id, pieceId = pieceId, dimension = enumOrNull<Dimension>(dimension) ?: Dimension.TECHNIQUE, stage = Stage.of(stage) ?: Stage.AWAKENING, source = enumOrNull<EvidenceSource>(source) ?: EvidenceSource.SELF, sectionId = sectionId, levelId = levelId, materialId = materialId, takenAt = takenAt, epochDay = epochDay, note = note)
fun Evidence.toEntity() = IrzEvidenceEntity(id, pieceId, dimension.name, stage.value, source.name, sectionId, levelId, materialId, takenAt, epochDay, note)

fun IrzActivityEntity.toDomain() = DomIrzActivity(id = id, pieceId = pieceId, kind = enumOrNull<ActivityKind>(kind) ?: ActivityKind.PLAY_SECTION, at = at, epochDay = epochDay, minutes = minutes, sectionId = sectionId, levelId = levelId, knowledgeId = knowledgeId, note = note, discovery = discovery, correct = correct, total = total)
fun DomIrzActivity.toEntity() = IrzActivityEntity(id, pieceId, kind.name, at, epochDay, minutes, sectionId, levelId, knowledgeId, note, discovery, correct, total)

fun IrzCreationEntity.toDomain() = Creation(id = id, kind = enumOrNull<CreationKind>(kind) ?: CreationKind.COMPOSITION, title = title, pieceId = pieceId, note = note, materialId = materialId, questKey = questKey, epochDay = epochDay, createdAt = createdAt)
fun Creation.toEntity() = IrzCreationEntity(id, kind.name, title, pieceId, note, materialId, questKey, epochDay, createdAt)

fun IrzKnowledgeEntity.toDomain() = Knowledge(id = id, type = enumOrNull<KnowledgeType>(type) ?: KnowledgeType.HARMONIC_SCHEMA, name = name, pattern = pattern, description = description, createdAt = createdAt)
fun Knowledge.toEntity() = IrzKnowledgeEntity(id, type.name, name, pattern, description, createdAt)

fun IrzLinkEntity.toDomain() = KnowledgeLink(id = id, knowledgeId = knowledgeId, pieceId = pieceId, creationId = creationId, role = enumOrNull<LinkRole>(role) ?: LinkRole.MET, startBar = startBar, endBar = endBar, note = note, epochDay = epochDay, createdAt = createdAt)
fun KnowledgeLink.toEntity() = IrzLinkEntity(id, knowledgeId, pieceId, creationId, role.name, startBar, endBar, note, epochDay, createdAt)

fun IrzRelationEntity.toDomain() = KnowledgeRelation(parentId = parentId, childId = childId)
fun KnowledgeRelation.toEntity() = IrzRelationEntity(parentId, childId)

fun IrzProjectEntity.toDomain() = ArtProject(id = id, kind = enumOrNull<ProjectKind>(kind) ?: ProjectKind.OTHER, title = title, goal = goal, targetDay = targetDay, status = enumOrNull<ProjectStatus>(status) ?: ProjectStatus.ACTIVE, createdAt = createdAt, completedAt = completedAt)
fun ArtProject.toEntity() = IrzProjectEntity(id, kind.name, title, goal, targetDay, status.name, createdAt, completedAt)

fun IrzProjectWorkEntity.toDomain() = ProjectWork(projectId = projectId, pieceId = pieceId, position = position, note = note)
fun ProjectWork.toEntity() = IrzProjectWorkEntity(projectId, pieceId, position, note)

fun IrzProjectStepEntity.toDomain() = ProjectStep(id = id, projectId = projectId, title = title, done = done, position = position)
fun ProjectStep.toEntity() = IrzProjectStepEntity(id, projectId, title, done, position)

fun IrzRewardEntity.toDomain() = DomIrzReward(key = key, units = units, pieceId = pieceId, earnedAt = earnedAt)
fun DomIrzReward.toEntity() = IrzRewardEntity(key, units, pieceId, earnedAt)
