package hu.voxbenedicta.repertoire.ui.irz

import androidx.annotation.StringRes
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Air
import androidx.compose.material.icons.rounded.AudioFile
import androidx.compose.material.icons.rounded.AutoStories
import androidx.compose.material.icons.rounded.Category
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.Gesture
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.Hearing
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.Layers
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.Loop
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.Piano
import androidx.compose.material.icons.rounded.PictureAsPdf
import androidx.compose.material.icons.rounded.Psychology
import androidx.compose.material.icons.rounded.RecordVoiceOver
import androidx.compose.material.icons.rounded.School
import androidx.compose.material.icons.rounded.Shuffle
import androidx.compose.material.icons.rounded.SmartDisplay
import androidx.compose.material.icons.rounded.Spa
import androidx.compose.material.icons.rounded.TheaterComedy
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.irz.ActivityKind
import hu.voxbenedicta.repertoire.domain.irz.CreationKind
import hu.voxbenedicta.repertoire.domain.irz.Dimension
import hu.voxbenedicta.repertoire.domain.irz.EvidenceSource
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeState
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeType
import hu.voxbenedicta.repertoire.domain.irz.LifePhase
import hu.voxbenedicta.repertoire.domain.irz.LinkRole
import hu.voxbenedicta.repertoire.domain.irz.Material
import hu.voxbenedicta.repertoire.domain.irz.MaterialFormat
import hu.voxbenedicta.repertoire.domain.irz.MaterialRole
import hu.voxbenedicta.repertoire.domain.irz.Perspective
import hu.voxbenedicta.repertoire.domain.irz.ProjectKind
import hu.voxbenedicta.repertoire.domain.irz.Stage
import hu.voxbenedicta.repertoire.domain.irz.WeaveReason
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.theme.RtColors
import hu.voxbenedicta.repertoire.util.formatDuration

/*
 * The visual language of the IRZ world: every perspective has one colour, one icon and one
 * scene (see RealmScenes.kt) wherever it appears in the app.
 */

fun Perspective.color(c: RtColors): Color = when (this) {
    Perspective.PLAY -> c.gold
    Perspective.COMPOSE -> c.violet
    Perspective.IMPROVISE -> if (c.isDark) Color(0xFFFF9466) else Color(0xFFC2410C)
    Perspective.LISTEN -> c.teal
}

val Perspective.icon: ImageVector get() = when (this) {
    Perspective.PLAY -> Icons.Rounded.Piano
    Perspective.COMPOSE -> RtIcons.Quill
    Perspective.IMPROVISE -> Icons.Rounded.Air
    Perspective.LISTEN -> Icons.Rounded.Hearing
}

@get:StringRes
val Perspective.labelRes: Int get() = when (this) {
    Perspective.PLAY -> R.string.irz_play
    Perspective.COMPOSE -> R.string.irz_compose
    Perspective.IMPROVISE -> R.string.irz_improvise
    Perspective.LISTEN -> R.string.irz_listen
}

@get:StringRes
val Perspective.mottoRes: Int get() = when (this) {
    Perspective.PLAY -> R.string.irz_play_motto
    Perspective.COMPOSE -> R.string.irz_compose_motto
    Perspective.IMPROVISE -> R.string.irz_improvise_motto
    Perspective.LISTEN -> R.string.irz_listen_motto
}

@get:StringRes
val Dimension.labelRes: Int get() = when (this) {
    Dimension.TECHNIQUE -> R.string.dim_technique
    Dimension.CONTINUITY -> R.string.dim_continuity
    Dimension.INTERPRETATION -> R.string.dim_interpretation
    Dimension.MEMORY -> R.string.dim_memory
    Dimension.LONG_TERM -> R.string.dim_long_term
    Dimension.HARMONY -> R.string.dim_harmony
    Dimension.AURAL -> R.string.dim_aural
    Dimension.IMPROVISATION -> R.string.dim_improvisation
    Dimension.COMPOSITION -> R.string.dim_composition
}

/** The question behind a dimension, in the musician's own words. */
@get:StringRes
val Dimension.questionRes: Int get() = when (this) {
    Dimension.TECHNIQUE -> R.string.dim_technique_q
    Dimension.CONTINUITY -> R.string.dim_continuity_q
    Dimension.INTERPRETATION -> R.string.dim_interpretation_q
    Dimension.MEMORY -> R.string.dim_memory_q
    Dimension.LONG_TERM -> R.string.dim_long_term_q
    Dimension.HARMONY -> R.string.dim_harmony_q
    Dimension.AURAL -> R.string.dim_aural_q
    Dimension.IMPROVISATION -> R.string.dim_improvisation_q
    Dimension.COMPOSITION -> R.string.dim_composition_q
}

fun Dimension.color(c: RtColors): Color = perspectives.first().color(c)

@get:StringRes
val Stage.labelRes: Int get() = when (this) {
    Stage.AWAKENING -> R.string.stage_awakening
    Stage.FORMING -> R.string.stage_forming
    Stage.RELIABLE -> R.string.stage_reliable
    Stage.DEEPENED -> R.string.stage_deepened
}

@get:StringRes
val EvidenceSource.labelRes: Int get() = when (this) {
    EvidenceSource.SELF -> R.string.source_self
    EvidenceSource.RECORDED -> R.string.source_recorded
    EvidenceSource.ESTIMATE -> R.string.source_estimate
}

@get:StringRes
val LifePhase.labelRes: Int get() = when (this) {
    LifePhase.LEARNING -> R.string.phase_learning
    LifePhase.MAINTAINING -> R.string.phase_maintaining
    LifePhase.REACTIVATING -> R.string.phase_reactivating
    LifePhase.DEEPENING -> R.string.phase_deepening
}

@get:StringRes
val LifePhase.textRes: Int get() = when (this) {
    LifePhase.LEARNING -> R.string.phase_learning_text
    LifePhase.MAINTAINING -> R.string.phase_maintaining_text
    LifePhase.REACTIVATING -> R.string.phase_reactivating_text
    LifePhase.DEEPENING -> R.string.phase_deepening_text
}

@get:StringRes
val MaterialRole.labelRes: Int get() = when (this) {
    MaterialRole.ORIGINAL_SCORE -> R.string.role_original
    MaterialRole.LEVEL_SCORE -> R.string.role_level
    MaterialRole.HARMONIC_REDUCTION -> R.string.role_reduction
    MaterialRole.IMPROVISATION_MODEL -> R.string.role_improvisation
    MaterialRole.COMPOSITION_TASK -> R.string.role_composition
    MaterialRole.EAR_TRAINING -> R.string.role_ear
    MaterialRole.REFERENCE_RECORDING -> R.string.role_reference
    MaterialRole.INTERPRETATION_GUIDE -> R.string.role_interpretation
    MaterialRole.OWN_RECORDING -> R.string.role_own
    MaterialRole.ANALYSIS -> R.string.role_analysis
    MaterialRole.OTHER -> R.string.role_other
}

val MaterialFormat.icon: ImageVector get() = when (this) {
    MaterialFormat.PDF -> Icons.Rounded.PictureAsPdf
    MaterialFormat.MUSICXML, MaterialFormat.MXL -> RtIcons.Score
    MaterialFormat.MIDI -> Icons.Rounded.Piano
    MaterialFormat.AUDIO -> Icons.Rounded.AudioFile
    MaterialFormat.VIDEO -> Icons.Rounded.SmartDisplay
    MaterialFormat.IMAGE -> Icons.Rounded.Image
    MaterialFormat.TEXT -> Icons.Rounded.Description
    MaterialFormat.LINK -> Icons.Rounded.Link
    MaterialFormat.OTHER -> Icons.Rounded.Category
}

/** "MusicXML · 143 bars", "PDF · 12 pages", "Audio · 5 min". */
@Composable
fun Material.facts(): String {
    val kind = when (format) {
        MaterialFormat.PDF -> "PDF"
        MaterialFormat.MUSICXML -> "MusicXML"
        MaterialFormat.MXL -> "MXL"
        MaterialFormat.MIDI -> "MIDI"
        MaterialFormat.AUDIO -> stringResource(R.string.format_audio)
        MaterialFormat.VIDEO -> stringResource(R.string.format_video)
        MaterialFormat.IMAGE -> stringResource(R.string.format_image)
        MaterialFormat.TEXT -> stringResource(R.string.format_text)
        MaterialFormat.LINK -> stringResource(R.string.format_link)
        MaterialFormat.OTHER -> originalName.substringAfterLast('.', "").uppercase().ifEmpty { stringResource(R.string.format_other) }
    }
    val n = length ?: return kind
    val size = when {
        format.timed -> formatDuration((n / 1000).coerceAtLeast(1))
        format.paged -> stringResource(R.string.length_pages, n.toInt())
        format.readable -> stringResource(R.string.length_bars, n.toInt())
        else -> return kind
    }
    return "$kind · $size"
}

val ActivityKind.icon: ImageVector get() = when (this) {
    ActivityKind.PLAY_SECTION -> Icons.Rounded.Piano
    ActivityKind.PLAY_LEVEL -> Icons.Rounded.Layers
    ActivityKind.PLAY_THROUGH -> RtIcons.Flow
    ActivityKind.MEMORY_PLAY -> Icons.Rounded.Psychology
    ActivityKind.INTERPRET -> Icons.Rounded.TheaterComedy
    ActivityKind.RECORD_TAKE -> Icons.Rounded.Mic
    ActivityKind.HARMONIZE -> Icons.Rounded.Tune
    ActivityKind.WRITE_FRAGMENT -> RtIcons.Quill
    ActivityKind.COUNTERPOINT -> Icons.Rounded.Gesture
    ActivityKind.IMPROVISE_MODEL -> Icons.Rounded.Air
    ActivityKind.IMPROVISE_LEVEL -> Icons.Rounded.Loop
    ActivityKind.VARY -> Icons.Rounded.Shuffle
    ActivityKind.SING_VOICE -> Icons.Rounded.RecordVoiceOver
    ActivityKind.RECOGNISE -> Icons.Rounded.Hearing
    ActivityKind.ANALYSE -> Icons.Rounded.AutoStories
    ActivityKind.LISTEN_REFERENCE -> Icons.Rounded.GraphicEq
}

@get:StringRes
val ActivityKind.labelRes: Int get() = when (this) {
    ActivityKind.PLAY_SECTION -> R.string.act_play_section
    ActivityKind.PLAY_LEVEL -> R.string.act_play_level
    ActivityKind.PLAY_THROUGH -> R.string.act_play_through
    ActivityKind.MEMORY_PLAY -> R.string.act_memory_play
    ActivityKind.INTERPRET -> R.string.act_interpret
    ActivityKind.RECORD_TAKE -> R.string.act_record_take
    ActivityKind.HARMONIZE -> R.string.act_harmonize
    ActivityKind.WRITE_FRAGMENT -> R.string.act_write_fragment
    ActivityKind.COUNTERPOINT -> R.string.act_counterpoint
    ActivityKind.IMPROVISE_MODEL -> R.string.act_improvise_model
    ActivityKind.IMPROVISE_LEVEL -> R.string.act_improvise_level
    ActivityKind.VARY -> R.string.act_vary
    ActivityKind.SING_VOICE -> R.string.act_sing_voice
    ActivityKind.RECOGNISE -> R.string.act_recognise
    ActivityKind.ANALYSE -> R.string.act_analyse
    ActivityKind.LISTEN_REFERENCE -> R.string.act_listen_reference
}

/** One or two sentences on how to do it: an invitation, not an instruction sheet. */
@get:StringRes
val ActivityKind.guideRes: Int get() = when (this) {
    ActivityKind.PLAY_SECTION -> R.string.act_play_section_g
    ActivityKind.PLAY_LEVEL -> R.string.act_play_level_g
    ActivityKind.PLAY_THROUGH -> R.string.act_play_through_g
    ActivityKind.MEMORY_PLAY -> R.string.act_memory_play_g
    ActivityKind.INTERPRET -> R.string.act_interpret_g
    ActivityKind.RECORD_TAKE -> R.string.act_record_take_g
    ActivityKind.HARMONIZE -> R.string.act_harmonize_g
    ActivityKind.WRITE_FRAGMENT -> R.string.act_write_fragment_g
    ActivityKind.COUNTERPOINT -> R.string.act_counterpoint_g
    ActivityKind.IMPROVISE_MODEL -> R.string.act_improvise_model_g
    ActivityKind.IMPROVISE_LEVEL -> R.string.act_improvise_level_g
    ActivityKind.VARY -> R.string.act_vary_g
    ActivityKind.SING_VOICE -> R.string.act_sing_voice_g
    ActivityKind.RECOGNISE -> R.string.act_recognise_g
    ActivityKind.ANALYSE -> R.string.act_analyse_g
    ActivityKind.LISTEN_REFERENCE -> R.string.act_listen_reference_g
}

/** The dimension an activity says something about, offered (never filled in) after it. */
val ActivityKind.dimension: Dimension get() = when (this) {
    ActivityKind.PLAY_SECTION, ActivityKind.PLAY_LEVEL -> Dimension.TECHNIQUE
    ActivityKind.PLAY_THROUGH -> Dimension.CONTINUITY
    ActivityKind.MEMORY_PLAY -> Dimension.MEMORY
    ActivityKind.INTERPRET, ActivityKind.RECORD_TAKE -> Dimension.INTERPRETATION
    ActivityKind.HARMONIZE, ActivityKind.ANALYSE -> Dimension.HARMONY
    ActivityKind.WRITE_FRAGMENT, ActivityKind.COUNTERPOINT -> Dimension.COMPOSITION
    ActivityKind.IMPROVISE_MODEL, ActivityKind.IMPROVISE_LEVEL, ActivityKind.VARY -> Dimension.IMPROVISATION
    ActivityKind.SING_VOICE, ActivityKind.RECOGNISE, ActivityKind.LISTEN_REFERENCE -> Dimension.AURAL
}

@get:StringRes
val CreationKind.labelRes: Int get() = when (this) {
    CreationKind.COMPOSITION -> R.string.creation_composition
    CreationKind.IMPROVISATION -> R.string.creation_improvisation
    CreationKind.ARRANGEMENT -> R.string.creation_arrangement
    CreationKind.CADENZA -> R.string.creation_cadenza
    CreationKind.STUDY -> R.string.creation_study
}

@get:StringRes
val KnowledgeType.labelRes: Int get() = when (this) {
    KnowledgeType.HARMONIC_SCHEMA -> R.string.know_schema
    KnowledgeType.CADENCE -> R.string.know_cadence
    KnowledgeType.SEQUENCE -> R.string.know_sequence
    KnowledgeType.MODULATION -> R.string.know_modulation
    KnowledgeType.FUGUE_SUBJECT -> R.string.know_subject
    KnowledgeType.COUNTERPOINT -> R.string.know_counterpoint
    KnowledgeType.RHYTHM -> R.string.know_rhythm
    KnowledgeType.MOTIVIC -> R.string.know_motivic
    KnowledgeType.FORM -> R.string.know_form
    KnowledgeType.INTERPRETATION -> R.string.know_interpretation
    KnowledgeType.TECHNIQUE -> R.string.know_technique
}

/** Families of ideas share a hue in the atlas: harmony, line, time and shape, hands. */
fun KnowledgeType.color(c: RtColors): Color = when (this) {
    KnowledgeType.HARMONIC_SCHEMA, KnowledgeType.CADENCE, KnowledgeType.SEQUENCE, KnowledgeType.MODULATION -> c.gold
    KnowledgeType.FUGUE_SUBJECT, KnowledgeType.COUNTERPOINT, KnowledgeType.MOTIVIC -> c.violet
    KnowledgeType.RHYTHM, KnowledgeType.FORM -> c.teal
    KnowledgeType.INTERPRETATION, KnowledgeType.TECHNIQUE -> Perspective.IMPROVISE.color(c)
}

@get:StringRes
val KnowledgeState.labelRes: Int get() = when (this) {
    KnowledgeState.MET -> R.string.kstate_met
    KnowledgeState.RECOGNISED -> R.string.kstate_recognised
    KnowledgeState.APPLIED -> R.string.kstate_applied
    KnowledgeState.CONNECTED -> R.string.kstate_connected
}

@get:StringRes
val LinkRole.labelRes: Int get() = when (this) {
    LinkRole.MET -> R.string.link_met
    LinkRole.HEARD -> R.string.link_heard
    LinkRole.APPLIED -> R.string.link_applied
}

@get:StringRes
val ProjectKind.labelRes: Int get() = when (this) {
    ProjectKind.CONCERT -> R.string.project_concert
    ProjectKind.RECORDING -> R.string.project_recording
    ProjectKind.CHAMBER -> R.string.project_chamber
    ProjectKind.COMPOSITION -> R.string.project_composition
    ProjectKind.IMPROVISATION -> R.string.project_improvisation
    ProjectKind.TEACHING -> R.string.project_teaching
    ProjectKind.VIDEO -> R.string.project_video
    ProjectKind.OTHER -> R.string.project_other
}

val ProjectKind.icon: ImageVector get() = when (this) {
    ProjectKind.CONCERT -> Icons.Rounded.TheaterComedy
    ProjectKind.RECORDING -> Icons.Rounded.Mic
    ProjectKind.CHAMBER -> Icons.Rounded.Groups
    ProjectKind.COMPOSITION -> Icons.Rounded.Edit
    ProjectKind.IMPROVISATION -> Icons.Rounded.Air
    ProjectKind.TEACHING -> Icons.Rounded.School
    ProjectKind.VIDEO -> Icons.Rounded.SmartDisplay
    ProjectKind.OTHER -> Icons.Rounded.Flag
}

val KnowledgeType.icon: ImageVector get() = when (this) {
    KnowledgeType.HARMONIC_SCHEMA, KnowledgeType.CADENCE, KnowledgeType.MODULATION -> Icons.Rounded.Tune
    KnowledgeType.SEQUENCE -> Icons.Rounded.Loop
    KnowledgeType.FUGUE_SUBJECT, KnowledgeType.MOTIVIC -> Icons.Rounded.MusicNote
    KnowledgeType.COUNTERPOINT -> Icons.Rounded.Gesture
    KnowledgeType.RHYTHM -> Icons.Rounded.GraphicEq
    KnowledgeType.FORM -> Icons.Rounded.Layers
    KnowledgeType.INTERPRETATION -> Icons.Rounded.TheaterComedy
    KnowledgeType.TECHNIQUE -> Icons.Rounded.Spa
}

@get:StringRes
val WeaveReason.labelRes: Int get() = when (this) {
    WeaveReason.PROJECT_NEAR -> R.string.why_project
    WeaveReason.FAVORITE -> R.string.why_favorite
    WeaveReason.LONG_REST -> R.string.why_long_rest
    WeaveReason.RECENT -> R.string.why_recent
    WeaveReason.CHOSEN -> R.string.why_chosen
    WeaveReason.SHARED_IDEA -> R.string.why_shared_idea
    WeaveReason.FITS_ENERGY -> R.string.why_energy
    WeaveReason.UNEXPLORED -> R.string.why_unexplored
    WeaveReason.SIMPLER_LEVEL -> R.string.why_simpler
    WeaveReason.FROM_MEASURED -> R.string.why_measured
    WeaveReason.PHASE -> R.string.why_phase
    WeaveReason.INTEREST -> R.string.why_interest
    WeaveReason.CLOSES_THREAD -> R.string.why_closes
}
