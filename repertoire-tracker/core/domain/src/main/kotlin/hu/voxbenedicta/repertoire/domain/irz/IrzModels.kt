package hu.voxbenedicta.repertoire.domain.irz

import kotlinx.serialization.Serializable

/**
 * 6.0 — "one work, four perspectives". Everything here belongs to a work (a piece) and, where
 * it can, to a *musical place* in it: bars are 0-based and ranges inclusive, as in the rest of
 * the app. Existing progress data is never copied here, only referred to.
 */
@Serializable
enum class Perspective { PLAY, COMPOSE, IMPROVISE, LISTEN }

/** The nine sides of knowing a work. None of them follows automatically from another. */
@Serializable
enum class Dimension(val perspectives: Set<Perspective>) {
    TECHNIQUE(setOf(Perspective.PLAY)),
    CONTINUITY(setOf(Perspective.PLAY)),
    INTERPRETATION(setOf(Perspective.PLAY)),
    MEMORY(setOf(Perspective.PLAY)),
    LONG_TERM(setOf(Perspective.PLAY)),
    HARMONY(setOf(Perspective.LISTEN, Perspective.COMPOSE)),
    AURAL(setOf(Perspective.LISTEN)),
    IMPROVISATION(setOf(Perspective.IMPROVISE)),
    COMPOSITION(setOf(Perspective.COMPOSE)),
}

/** Named stages instead of percentages. "Not explored yet" is the absence of a stage. */
@Serializable
enum class Stage(val value: Int) {
    AWAKENING(1), FORMING(2), RELIABLE(3), DEEPENED(4);

    companion object {
        fun of(value: Int): Stage? = entries.firstOrNull { it.value == value }
    }
}

/** Where a statement about the musician's development comes from. Always shown, never mixed. */
@Serializable
enum class EvidenceSource {
    /** The musician's own judgement. */
    SELF,
    /** Judged on a recording, or measured by an exercise. */
    RECORDED,
    /** Computed by the app from the bar map; never stored, never overrides the other two. */
    ESTIMATE,
}

@Serializable
data class Evidence(
    val id: Long = 0,
    val pieceId: Long,
    val dimension: Dimension = Dimension.TECHNIQUE,
    val stage: Stage = Stage.AWAKENING,
    val source: EvidenceSource = EvidenceSource.SELF,
    val sectionId: Long? = null,
    val levelId: Long? = null,
    val materialId: Long? = null,
    val takenAt: Long = 0,
    val epochDay: Long = 0,
    val note: String = "",
)

/** A practice phase of a work; each one weaves a session differently. */
@Serializable
enum class LifePhase { LEARNING, MAINTAINING, REACTIVATING, DEEPENING }

/** The work's own IRZ state: where the musician last was, and the phase if chosen by hand. */
@Serializable
data class WorkState(
    val pieceId: Long,
    val phase: LifePhase? = null,
    val lastBar: Int = 0,
    val lastMaterialId: Long? = null,
    val lastLevelId: Long? = null,
    val lastPerspective: Perspective = Perspective.PLAY,
    val note: String = "",
    val updatedAt: Long = 0,
)

/** A named stretch chosen by the musician. Sections may overlap. */
@Serializable
data class WorkSection(
    val id: Long = 0,
    val pieceId: Long,
    val name: String,
    val startBar: Int,
    val endBar: Int,
    val note: String = "",
) {
    val bars: IntRange get() = startBar..endBar
    val size: Int get() = endBar - startBar + 1
}

/**
 * One complexity level below the original. A work may have any number of them, in any order,
 * all always open. The original itself needs no row: it is the work's ORIGINAL_SCORE.
 */
@Serializable
data class WorkLevel(
    val id: Long = 0,
    val pieceId: Long,
    val position: Int,
    val name: String,
    val description: String = "",
    /** Bars of this level's score, when it differs from the work's. */
    val bars: Int? = null,
    val createdAt: Long = 0,
)

@Serializable
enum class MaterialRole(val perspective: Perspective?) {
    ORIGINAL_SCORE(Perspective.PLAY),
    LEVEL_SCORE(Perspective.PLAY),
    HARMONIC_REDUCTION(Perspective.LISTEN),
    IMPROVISATION_MODEL(Perspective.IMPROVISE),
    COMPOSITION_TASK(Perspective.COMPOSE),
    EAR_TRAINING(Perspective.LISTEN),
    REFERENCE_RECORDING(Perspective.LISTEN),
    INTERPRETATION_GUIDE(Perspective.PLAY),
    OWN_RECORDING(Perspective.PLAY),
    ANALYSIS(Perspective.LISTEN),
    OTHER(null),
}

@Serializable
enum class MaterialFormat(val extensions: List<String>) {
    PDF(listOf("pdf")),
    MUSICXML(listOf("musicxml", "xml")),
    MXL(listOf("mxl")),
    MIDI(listOf("mid", "midi", "kar")),
    AUDIO(listOf("mp3", "m4a", "aac", "ogg", "opus", "wav", "flac", "3gp", "amr")),
    VIDEO(listOf("mp4", "webm", "mkv", "mov")),
    IMAGE(listOf("png", "jpg", "jpeg", "webp", "gif", "bmp")),
    TEXT(listOf("txt", "md", "markdown", "html", "htm", "csv", "abc", "ly")),
    LINK(emptyList()),
    OTHER(emptyList());

    /** Notes the app itself can read: playback, ear training, motif search. */
    val readable: Boolean get() = this == MUSICXML || this == MXL || this == MIDI
    val timed: Boolean get() = this == AUDIO || this == VIDEO
    val paged: Boolean get() = this == PDF

    companion object {
        fun ofFileName(name: String): MaterialFormat {
            val ext = name.substringAfterLast('.', "").lowercase()
            return entries.firstOrNull { ext in it.extensions } ?: OTHER
        }

        fun ofMime(mime: String?): MaterialFormat = when {
            mime == null -> OTHER
            mime == "application/pdf" -> PDF
            mime.contains("musicxml+zip") || mime.contains("recordare.musicxml") && !mime.endsWith("+xml") -> MXL
            mime.contains("musicxml") -> MUSICXML
            mime.contains("midi") -> MIDI
            mime.startsWith("audio/") -> AUDIO
            mime.startsWith("video/") -> VIDEO
            mime.startsWith("image/") -> IMAGE
            mime.startsWith("text/") -> TEXT
            else -> OTHER
        }
    }
}

/** Anything attached to a work: a file in the app's own storage, a text, or a link. */
@Serializable
data class Material(
    val id: Long = 0,
    val pieceId: Long? = null,
    val levelId: Long? = null,
    val role: MaterialRole = MaterialRole.OTHER,
    val format: MaterialFormat = MaterialFormat.OTHER,
    /** Null: follows from the role. */
    val perspectiveOverride: Perspective? = null,
    val title: String,
    val note: String = "",
    /** Name in the material store (content hash + extension). */
    val fileName: String? = null,
    val originalName: String = "",
    val sizeBytes: Long = 0,
    val text: String? = null,
    val url: String? = null,
    /** Who or what made it, as the musician names it. */
    val source: String = "",
    /** Pages, bars or milliseconds, once known. */
    val length: Long? = null,
    val createdAt: Long = 0,
) {
    val perspective: Perspective? get() = perspectiveOverride ?: role.perspective
    val isScore: Boolean get() = role == MaterialRole.ORIGINAL_SCORE || role == MaterialRole.LEVEL_SCORE || role == MaterialRole.HARMONIC_REDUCTION
}

/** Ties a bar of the work to a place in a material: a page, a millisecond or a measure. */
@Serializable
data class Anchor(val materialId: Long, val bar: Int, val value: Long)

@Serializable
enum class ActivityKind(val perspective: Perspective) {
    PLAY_SECTION(Perspective.PLAY),
    PLAY_LEVEL(Perspective.PLAY),
    PLAY_THROUGH(Perspective.PLAY),
    MEMORY_PLAY(Perspective.PLAY),
    INTERPRET(Perspective.PLAY),
    RECORD_TAKE(Perspective.PLAY),
    HARMONIZE(Perspective.COMPOSE),
    WRITE_FRAGMENT(Perspective.COMPOSE),
    COUNTERPOINT(Perspective.COMPOSE),
    IMPROVISE_MODEL(Perspective.IMPROVISE),
    IMPROVISE_LEVEL(Perspective.IMPROVISE),
    VARY(Perspective.IMPROVISE),
    SING_VOICE(Perspective.LISTEN),
    RECOGNISE(Perspective.LISTEN),
    ANALYSE(Perspective.LISTEN),
    LISTEN_REFERENCE(Perspective.LISTEN),
}

/** Something musical that happened. Minutes are context only: they earn nothing. */
@Serializable
data class IrzActivity(
    val id: Long = 0,
    val pieceId: Long? = null,
    val kind: ActivityKind = ActivityKind.PLAY_SECTION,
    val at: Long = 0,
    val epochDay: Long = 0,
    val minutes: Int = 0,
    val sectionId: Long? = null,
    val levelId: Long? = null,
    val knowledgeId: Long? = null,
    val note: String = "",
    /** A personal musical discovery worth remembering. */
    val discovery: String = "",
    /** Measured result of an exercise. */
    val correct: Int? = null,
    val total: Int? = null,
)

@Serializable
enum class CreationKind { COMPOSITION, IMPROVISATION, ARRANGEMENT, CADENZA, STUDY }

/** The musician's own music. */
@Serializable
data class Creation(
    val id: Long = 0,
    val kind: CreationKind = CreationKind.COMPOSITION,
    val title: String,
    val pieceId: Long? = null,
    val note: String = "",
    val materialId: Long? = null,
    /** The creative quest it answers, if any. */
    val questKey: String? = null,
    val epochDay: Long = 0,
    val createdAt: Long = 0,
)

@Serializable
enum class KnowledgeType {
    HARMONIC_SCHEMA, CADENCE, SEQUENCE, MODULATION, FUGUE_SUBJECT, COUNTERPOINT,
    RHYTHM, MOTIVIC, FORM, INTERPRETATION, TECHNIQUE,
}

/** A reusable musical idea that can travel between works. */
@Serializable
data class Knowledge(
    val id: Long = 0,
    val type: KnowledgeType = KnowledgeType.HARMONIC_SCHEMA,
    val name: String,
    /** Its short form, e.g. "I – vi – IV – V" or "7–6 7–6". */
    val pattern: String = "",
    val description: String = "",
    val createdAt: Long = 0,
)

@Serializable
enum class LinkRole {
    /** It occurs here. Says nothing about mastery. */
    MET,
    /** Recognised by ear here. */
    HEARD,
    /** Used here by the musician: in an improvisation, a composition or a conscious performance. */
    APPLIED,
}

@Serializable
data class KnowledgeLink(
    val id: Long = 0,
    val knowledgeId: Long,
    val pieceId: Long? = null,
    val creationId: Long? = null,
    val role: LinkRole = LinkRole.MET,
    val startBar: Int? = null,
    val endBar: Int? = null,
    val note: String = "",
    val epochDay: Long = 0,
    val createdAt: Long = 0,
) {
    /** The context a link lives in; two links in the same work are one context. */
    val context: String get() = if (creationId != null) "c$creationId" else "p$pieceId"
}

/** [childId] grew out of [parentId]. */
@Serializable
data class KnowledgeRelation(val parentId: Long, val childId: Long)

@Serializable
enum class ProjectKind { CONCERT, RECORDING, CHAMBER, COMPOSITION, IMPROVISATION, TEACHING, VIDEO, OTHER }

@Serializable
enum class ProjectStatus { ACTIVE, RESTING, DONE }

/** An artistic project. It refers to works; their progress stays with the works. */
@Serializable
data class ArtProject(
    val id: Long = 0,
    val kind: ProjectKind = ProjectKind.OTHER,
    val title: String,
    val goal: String = "",
    val targetDay: Long? = null,
    val status: ProjectStatus = ProjectStatus.ACTIVE,
    val createdAt: Long = 0,
    val completedAt: Long? = null,
)

@Serializable
data class ProjectWork(val projectId: Long, val pieceId: Long, val position: Int = 0, val note: String = "")

@Serializable
data class ProjectStep(
    val id: Long = 0,
    val projectId: Long,
    val title: String,
    val done: Boolean = false,
    val position: Int = 0,
)

/** A reward earned once. The key makes it unique; deleting its cause never takes it away. */
@Serializable
data class IrzReward(val key: String, val units: Int, val pieceId: Long? = null, val earnedAt: Long = 0)

/** Every IRZ row of the database, as saved in a backup (format version 5). */
@Serializable
data class IrzBackup(
    val works: List<WorkState> = emptyList(),
    val sections: List<WorkSection> = emptyList(),
    val levels: List<WorkLevel> = emptyList(),
    val materials: List<Material> = emptyList(),
    val anchors: List<Anchor> = emptyList(),
    val evidence: List<Evidence> = emptyList(),
    val activities: List<IrzActivity> = emptyList(),
    val creations: List<Creation> = emptyList(),
    val knowledge: List<Knowledge> = emptyList(),
    val links: List<KnowledgeLink> = emptyList(),
    val relations: List<KnowledgeRelation> = emptyList(),
    val projects: List<ArtProject> = emptyList(),
    val projectWorks: List<ProjectWork> = emptyList(),
    val projectSteps: List<ProjectStep> = emptyList(),
    val rewards: List<IrzReward> = emptyList(),
)
