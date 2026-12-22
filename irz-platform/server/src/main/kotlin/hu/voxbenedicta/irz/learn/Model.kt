package hu.voxbenedicta.irz.learn

import hu.voxbenedicta.irz.path.Milestone
import kotlinx.serialization.Serializable

/*
 * What travels between server and client. Bars are 0-based and ranges inclusive, days are days
 * since 1970, times are milliseconds: the same conventions as in the Repertoire Tracker app.
 */

@Serializable
data class LearnerDto(
    val id: Long, val name: String, val instrument: String, val aims: String, val weeklyMinutes: Int,
    /** 1–10 from the four perspectives, in the order PLAY, COMPOSE, IMPROVISE, LISTEN. */
    val standing: List<Int>,
)

/** One dimension of one work: who says what, side by side. Stages are 1–4, null means "not said". */
@Serializable
data class DimensionDto(
    val dimension: String, val self: Int? = null, val recorded: Int? = null, val teacher: Int? = null, val estimate: Int? = null,
    /** The statement shown first, and where it comes from. */
    val shown: Int? = null, val source: String? = null,
    /** The learner and an outside ear hear it differently: worth a conversation, not an error. */
    val differs: Boolean = false,
)

@Serializable
data class WorkDto(
    val id: Long, val learnerId: Long, val composer: String, val title: String, val movement: String, val catalogue: String, val keyName: String,
    val totalBars: Int, val bars: String, val transitions: String, val tempo: Int?, val difficulty: Int?, val era: String?,
    val category: String, val phase: String, val phaseChosen: Boolean, val note: String, val sourceUrl: String?,
    val favorite: Boolean, val archived: Boolean, val position: Int, val lastBar: Int, val lastPracticedAt: Long?, val completedAt: Long?,
    val originId: Long?, val createdBy: Long?, val createdAt: Long,
    val dimensions: List<DimensionDto> = emptyList(),
    /** Light of the four perspectives, 0–1: for drawing, never shown as a number. */
    val lights: List<Float> = listOf(0f, 0f, 0f, 0f),
    /** Perspectives something has happened in. */
    val touched: List<Boolean> = listOf(false, false, false, false),
)

@Serializable data class LevelDto(val id: Long, val workId: Long, val position: Int, val name: String, val description: String)
@Serializable data class SectionDto(val id: Long, val workId: Long, val name: String, val startBar: Int, val endBar: Int, val note: String)

@Serializable
data class MaterialDto(
    val id: Long, val learnerId: Long, val workId: Long?, val levelId: Long?, val role: String, val format: String, val perspective: String?,
    val title: String, val note: String, val hasFile: Boolean, val fileName: String, val size: Long, val body: String?, val url: String?,
    val source: String, val length: Long?, val private: Boolean, val keepable: Boolean, val createdBy: Long?, val createdAt: Long,
)

@Serializable
data class ThreadDto(
    val id: Long, val learnerId: Long, val workId: Long, val title: String, val idea: String, val knowledgeId: Long?, val startBar: Int?, val endBar: Int?,
    val status: String, val origin: String, val visible: Boolean, val position: Int, val createdBy: Long?, val createdAt: Long, val updatedAt: Long,
)

@Serializable
data class StepDto(
    val id: Long, val threadId: Long, val perspective: String, val kind: String?, val title: String, val body: String,
    val levelId: Long?, val materialId: Long?, val startBar: Int?, val endBar: Int?, val minutes: Int, val position: Int,
    val status: String, val updatedAt: Long, val doneAt: Long?,
)

@Serializable
data class JournalDto(
    val id: Long, val clientKey: String, val workId: Long?, val workTitle: String, val stepId: Long?, val stepTitle: String,
    val kind: String?, val perspective: String?, val at: Long, val day: Long, val minutes: Int, val startBar: Int?, val endBar: Int?,
    val feel: Int?, val note: String, val discovery: String, val correct: Int?, val total: Int?, val private: Boolean, val draft: Boolean,
)

@Serializable
data class GoalDto(
    val id: Long, val span: String, val title: String, val note: String, val workId: Long?, val perspective: String?,
    val targetDay: Long?, val status: String, val createdBy: Long?, val createdAt: Long, val closedAt: Long?,
)

@Serializable data class KnowledgeDto(val id: Long, val type: String, val name: String, val pattern: String, val description: String, val state: String)
@Serializable data class LinkDto(val id: Long, val knowledgeId: Long, val workId: Long?, val creationId: Long?, val role: String, val startBar: Int?, val endBar: Int?, val note: String)
@Serializable data class CreationDto(val id: Long, val kind: String, val title: String, val workId: Long?, val materialId: Long?, val note: String, val day: Long)
/** Two works that share musical ideas. */
@Serializable data class BridgeDto(val a: Long, val b: Long, val knowledge: List<Long>)

/** Practice of one day, split by perspective: PLAY, COMPOSE, IMPROVISE, LISTEN, other. */
@Serializable data class DayDto(val day: Long, val minutes: Int, val by: List<Int>, val entries: Int)

/** Everything about one learner that the screens need, in one answer: simple, and easy to keep offline. */
@Serializable
data class WorldDto(
    val learner: LearnerDto, val today: Long,
    val works: List<WorkDto>, val levels: List<LevelDto>, val sections: List<SectionDto>, val materials: List<MaterialDto>,
    val threads: List<ThreadDto>, val steps: List<StepDto>, val goals: List<GoalDto>,
    val knowledge: List<KnowledgeDto>, val links: List<LinkDto>, val creations: List<CreationDto>, val bridges: List<BridgeDto>,
    val days: List<DayDto>, val milestones: List<Milestone>,
    val teachers: List<PersonDto>,
)

@Serializable data class PersonDto(val id: Long, val name: String)

// ---- what clients send ----

@Serializable
data class WorkIn(
    val composer: String? = null, val title: String? = null, val movement: String? = null, val catalogue: String? = null, val keyName: String? = null,
    val totalBars: Int? = null, val tempo: Int? = null, val difficulty: Int? = null, val era: String? = null, val category: String? = null,
    /** "" gives the choice back to the app. */
    val phase: String? = null, val note: String? = null, val sourceUrl: String? = null, val favorite: Boolean? = null, val archived: Boolean? = null,
    val lastBar: Int? = null, val position: Int? = null,
)
@Serializable data class BarsIn(val from: Int, val to: Int, val state: Int, /** true: the bridges between the bars, 0–2 */ val transitions: Boolean = false)
@Serializable data class LevelIn(val name: String? = null, val description: String? = null, val position: Int? = null)
@Serializable data class LevelsIn(val levels: List<LevelIn>)
@Serializable data class SectionIn(val name: String, val startBar: Int, val endBar: Int, val note: String = "")
@Serializable data class MaterialIn(val title: String? = null, val note: String? = null, val role: String? = null, val perspective: String? = null, /** 0: none */ val levelId: Long? = null, val body: String? = null, val url: String? = null, val source: String? = null, val private: Boolean? = null, val keepable: Boolean? = null)
@Serializable data class AnchorDto(val bar: Int, val value: Long)
@Serializable
data class StepIn(
    /** Null: a new step. */
    val id: Long? = null, val perspective: String, val kind: String? = null, val title: String, val body: String = "", val levelId: Long? = null, val materialId: Long? = null,
    val startBar: Int? = null, val endBar: Int? = null, val minutes: Int = 10,
)
/** A thread is always saved whole, with its steps in order. */
@Serializable
data class ThreadIn(
    val workId: Long, val title: String, val idea: String = "", val knowledgeId: Long? = null, val startBar: Int? = null, val endBar: Int? = null,
    val visible: Boolean = true, val origin: String? = null, val steps: List<StepIn> = emptyList(),
)
@Serializable data class StatusIn(val status: String)
@Serializable
data class JournalIn(
    val clientKey: String, val workId: Long? = null, val stepId: Long? = null, val kind: String? = null, val perspective: String? = null,
    val at: Long? = null, val minutes: Int = 0, val startBar: Int? = null, val endBar: Int? = null, val feel: Int? = null, val note: String = "",
    val discovery: String = "", val correct: Int? = null, val total: Int? = null, val private: Boolean = false, val draft: Boolean = false,
    /** Marks the step as done with the same send, so the two can never drift apart. */
    val finishStep: Boolean = false,
)
@Serializable data class EvidenceIn(val dimension: String, val stage: Int, val materialId: Long? = null, val note: String = "")
@Serializable data class GoalIn(val span: String? = null, val title: String? = null, val note: String? = null, val workId: Long? = null, val perspective: String? = null, val targetDay: Long? = null, val status: String? = null)
@Serializable data class KnowledgeIn(val type: String, val name: String, val pattern: String = "", val description: String = "")
@Serializable data class LinkIn(val knowledgeId: Long, val workId: Long, val role: String = "MET", val startBar: Int? = null, val endBar: Int? = null, val note: String = "")
@Serializable data class ProfileIn(val instrument: String? = null, val aims: String? = null, val weeklyMinutes: Int? = null, val standing: List<Int>? = null)
@Serializable data class CreationIn(val kind: String, val title: String, val workId: Long? = null, val materialId: Long? = null, val note: String = "", val knowledge: List<Long> = emptyList())
/** What goes along when a library work is handed to a learner. */
@Serializable data class HandOver(val studentId: Long, val levels: Boolean = true, val sections: Boolean = true, val knowledge: Boolean = true, val materials: List<Long>? = null, val threads: Boolean = false)
