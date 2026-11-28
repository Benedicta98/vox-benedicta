package hu.voxbenedicta.repertoire.ui.discovery

import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.res.stringResource
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.domain.discovery.CatalogWork
import hu.voxbenedicta.repertoire.domain.discovery.CopyrightStatus
import hu.voxbenedicta.repertoire.domain.discovery.DifficultySource
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryShelf
import hu.voxbenedicta.repertoire.domain.discovery.Feasibility
import hu.voxbenedicta.repertoire.domain.discovery.Genre
import hu.voxbenedicta.repertoire.domain.discovery.Instrumentation
import hu.voxbenedicta.repertoire.domain.discovery.LevelSource
import hu.voxbenedicta.repertoire.domain.discovery.Popularity
import hu.voxbenedicta.repertoire.domain.discovery.TranscriptionApproach
import hu.voxbenedicta.repertoire.domain.discovery.TranscriptionReason
import hu.voxbenedicta.repertoire.domain.discovery.WorkReason
import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.theme.RtColors
import kotlin.math.roundToInt

/*
 * Localized names and colours of the Music Discovery vocabulary. Every enum the engine
 * speaks has exactly one label here, so the UI never shows a raw key.
 */

@get:StringRes
val Era.discoveryLabel: Int
    get() = when (this) {
        Era.MEDIEVAL -> R.string.era_medieval
        Era.RENAISSANCE -> R.string.era_renaissance
        Era.BAROQUE -> R.string.era_baroque
        Era.CLASSICAL -> R.string.era_classical
        Era.ROMANTIC -> R.string.era_romantic
        Era.MODERN -> R.string.era_modern
        Era.CONTEMPORARY -> R.string.era_contemporary
        Era.OTHER -> R.string.era_other
    }

@get:StringRes
val Instrumentation.label: Int
    get() = when (this) {
        Instrumentation.ORGAN -> R.string.md_instr_organ
        Instrumentation.ORGAN_WITH_ENSEMBLE -> R.string.md_instr_organ_ensemble
        Instrumentation.PEDAL_PIANO -> R.string.md_instr_pedal_piano
        Instrumentation.MECHANICAL_ORGAN -> R.string.md_instr_mechanical_organ
        Instrumentation.HARPSICHORD -> R.string.md_instr_harpsichord
        Instrumentation.PIANO -> R.string.md_instr_piano
        Instrumentation.CHOIR -> R.string.md_instr_choir
        Instrumentation.VOICE_AND_KEYBOARD -> R.string.md_instr_voice_keyboard
        Instrumentation.CHAMBER -> R.string.md_instr_chamber
        Instrumentation.STRINGS -> R.string.md_instr_strings
        Instrumentation.BRASS -> R.string.md_instr_brass
        Instrumentation.ORCHESTRA -> R.string.md_instr_orchestra
        Instrumentation.OTHER -> R.string.md_instr_other
    }

@get:StringRes
val Genre.label: Int
    get() = when (this) {
        Genre.PRELUDE_FUGUE -> R.string.md_genre_prelude_fugue
        Genre.PRELUDE -> R.string.md_genre_prelude
        Genre.FUGUE -> R.string.md_genre_fugue
        Genre.TOCCATA -> R.string.md_genre_toccata
        Genre.FANTASIA -> R.string.md_genre_fantasia
        Genre.PASSACAGLIA -> R.string.md_genre_passacaglia
        Genre.CHACONNE -> R.string.md_genre_chaconne
        Genre.CHORALE_PRELUDE -> R.string.md_genre_chorale_prelude
        Genre.CHORALE_FANTASIA -> R.string.md_genre_chorale_fantasia
        Genre.TRIO_SONATA -> R.string.md_genre_trio_sonata
        Genre.SONATA -> R.string.md_genre_sonata
        Genre.SYMPHONY -> R.string.md_genre_symphony
        Genre.SUITE -> R.string.md_genre_suite
        Genre.VARIATIONS -> R.string.md_genre_variations
        Genre.PASTORALE -> R.string.md_genre_pastorale
        Genre.NOEL -> R.string.md_genre_noel
        Genre.MASS -> R.string.md_genre_mass
        Genre.HYMN -> R.string.md_genre_hymn
        Genre.CONCERT_PIECE -> R.string.md_genre_concert_piece
        Genre.CHARACTER_PIECE -> R.string.md_genre_character_piece
        Genre.RHAPSODY -> R.string.md_genre_rhapsody
        Genre.CONCERTO -> R.string.md_genre_concerto
        Genre.METHOD -> R.string.md_genre_method
        Genre.SINFONIA -> R.string.md_genre_sinfonia
        Genre.CHORALE_SETTING -> R.string.md_genre_chorale_setting
        Genre.ARIA -> R.string.md_genre_aria
        Genre.CHORUS -> R.string.md_genre_chorus
        Genre.MARCH -> R.string.md_genre_march
        Genre.CANON -> R.string.md_genre_canon
        Genre.MOTET -> R.string.md_genre_motet
        Genre.SONG -> R.string.md_genre_song
        Genre.OPERA_EXCERPT -> R.string.md_genre_opera_excerpt
        Genre.CANZONA -> R.string.md_genre_canzona
        Genre.ETUDE -> R.string.md_genre_etude
        Genre.DANCE -> R.string.md_genre_dance
        Genre.OTHER -> R.string.md_genre_other
    }

@get:StringRes
val Popularity.label: Int
    get() = when (this) {
        Popularity.STAPLE -> R.string.md_pop_staple
        Popularity.KNOWN -> R.string.md_pop_known
        Popularity.RARE -> R.string.md_pop_rare
        Popularity.FORGOTTEN -> R.string.md_pop_forgotten
    }

@get:StringRes
val Feasibility.shortLabel: Int
    get() = when (this) {
        Feasibility.HIGH -> R.string.md_feas_short_high
        Feasibility.MEDIUM -> R.string.md_feas_short_medium
        Feasibility.LOW -> R.string.md_feas_short_low
    }

@get:StringRes
val Feasibility.label: Int
    get() = when (this) {
        Feasibility.HIGH -> R.string.md_feas_high
        Feasibility.MEDIUM -> R.string.md_feas_medium
        Feasibility.LOW -> R.string.md_feas_low
    }

@get:StringRes
val TranscriptionReason.label: Int
    get() = when (this) {
        TranscriptionReason.HISTORICAL_PRECEDENT -> R.string.md_tr_historical
        TranscriptionReason.ORGAN_OBBLIGATO -> R.string.md_tr_obbligato
        TranscriptionReason.SUSTAINED_LINES -> R.string.md_tr_sustained
        TranscriptionReason.WALKING_BASS -> R.string.md_tr_walking_bass
        TranscriptionReason.CHORALE_TEXTURE -> R.string.md_tr_chorale_texture
        TranscriptionReason.FEW_VOICES -> R.string.md_tr_few_voices
        TranscriptionReason.STRING_FIGURATION -> R.string.md_tr_string_figuration
        TranscriptionReason.CHORAL_TEXTURE -> R.string.md_tr_choral
        TranscriptionReason.ORCHESTRAL_COLOURS -> R.string.md_tr_orchestral
        TranscriptionReason.KEYBOARD_ORIGINAL -> R.string.md_tr_keyboard_original
        TranscriptionReason.TRUMPET_IDIOM -> R.string.md_tr_trumpet
        TranscriptionReason.GROUND_BASS -> R.string.md_tr_ground_bass
        TranscriptionReason.PIANISTIC_FIGURATION -> R.string.md_tr_pianistic
        TranscriptionReason.SINGING_MELODY -> R.string.md_tr_singing_melody
        TranscriptionReason.DENSE_TEXTURE -> R.string.md_tr_dense
        TranscriptionReason.PIZZICATO_ACCOMPANIMENT -> R.string.md_tr_pizzicato
        TranscriptionReason.POLYCHORAL -> R.string.md_tr_polychoral
        TranscriptionReason.BRASS_IDIOM -> R.string.md_tr_brass
        TranscriptionReason.PEDAL_PIANO_ORIGINAL -> R.string.md_tr_pedal_piano
        TranscriptionReason.MECHANICAL_ORGAN_ORIGINAL -> R.string.md_tr_mechanical
        TranscriptionReason.CHORDAL_TEXTURE -> R.string.md_tr_chordal
        TranscriptionReason.PEDAL_POINTS -> R.string.md_tr_pedal_points
        TranscriptionReason.PARALLEL_CHORDS -> R.string.md_tr_parallel_chords
        TranscriptionReason.TRIO_TEXTURE -> R.string.md_tr_trio
        TranscriptionReason.FOLK_MELODY -> R.string.md_tr_folk
        TranscriptionReason.HYMN_TEXTURE -> R.string.md_tr_hymn
        TranscriptionReason.ORNAMENTATION -> R.string.md_tr_ornamentation
        TranscriptionReason.EXISTING_ORGAN_ARRANGEMENT -> R.string.md_tr_existing
    }

/** Reasons that describe a difficulty to overcome rather than a strength. */
val TranscriptionReason.isChallenge: Boolean
    get() = this == TranscriptionReason.STRING_FIGURATION || this == TranscriptionReason.PIANISTIC_FIGURATION ||
        this == TranscriptionReason.DENSE_TEXTURE

@get:StringRes
val TranscriptionApproach.label: Int
    get() = when (this) {
        TranscriptionApproach.SOLO_LINE_ON_MANUAL -> R.string.md_ap_solo_line
        TranscriptionApproach.BASS_TO_PEDAL -> R.string.md_ap_bass_pedal
        TranscriptionApproach.MELODY_ON_SOLO_STOP -> R.string.md_ap_melody_solo
        TranscriptionApproach.CHORALE_ON_SOLO_STOP -> R.string.md_ap_chorale_solo
        TranscriptionApproach.FIGURATION_ON_MANUAL -> R.string.md_ap_figuration_manual
        TranscriptionApproach.LIGHT_REGISTRATION -> R.string.md_ap_light_registration
        TranscriptionApproach.SIMPLIFY_REPEATED_NOTES -> R.string.md_ap_repeated_notes
        TranscriptionApproach.REDUCE_TEXTURE -> R.string.md_ap_reduce
        TranscriptionApproach.TRUMPET_STOP_SOLO -> R.string.md_ap_trumpet
        TranscriptionApproach.CANON_ON_TWO_MANUALS -> R.string.md_ap_canon
        TranscriptionApproach.SATB_TO_MANUALS_PEDAL -> R.string.md_ap_satb
        TranscriptionApproach.ARPEGGIOS_TO_SUSTAINED_CHORDS -> R.string.md_ap_arpeggios
        TranscriptionApproach.SWELL_FOR_DYNAMICS -> R.string.md_ap_swell
        TranscriptionApproach.DETACHED_ACCOMPANIMENT -> R.string.md_ap_detached
        TranscriptionApproach.CHOIRS_ON_SEPARATE_MANUALS -> R.string.md_ap_choirs
        TranscriptionApproach.AS_WRITTEN -> R.string.md_ap_as_written
        TranscriptionApproach.CHORDS_SUSTAINED -> R.string.md_ap_chords_sustained
        TranscriptionApproach.PEDAL_POINT_TO_PEDAL -> R.string.md_ap_pedal_point
        TranscriptionApproach.FULL_ORGAN_CHORDS -> R.string.md_ap_full_organ
        TranscriptionApproach.TWO_MANUALS_AND_PEDAL -> R.string.md_ap_two_manuals
        TranscriptionApproach.TUTTI_SOLO_ON_TWO_MANUALS -> R.string.md_ap_tutti_solo
        TranscriptionApproach.MANUALS_ONLY -> R.string.md_ap_manuals_only
    }

@get:StringRes
val WorkReason.chipLabel: Int
    get() = when (this) {
        WorkReason.LOVED_COMPOSER -> R.string.md_reason_loved_composer
        WorkReason.FAVOURITE_ERA -> R.string.md_reason_favourite_era
        WorkReason.FAVOURITE_GENRE -> R.string.md_reason_favourite_genre
        WorkReason.NEW_VOICE_SAME_STYLE -> R.string.md_reason_new_voice
        WorkReason.RIGHT_LEVEL -> R.string.md_reason_right_level
        WorkReason.GENTLE_STRETCH -> R.string.md_reason_gentle_stretch
        WorkReason.NEXT_CHALLENGE -> R.string.md_reason_next_challenge
        WorkReason.FORGOTTEN_TREASURE -> R.string.md_reason_forgotten
        WorkReason.RARELY_PLAYED -> R.string.md_reason_rarely_played
        WorkReason.TRANSCRIPTION_FITS -> R.string.md_reason_transcription_fits
        WorkReason.ORGAN_READY_ORIGINAL -> R.string.md_reason_organ_original
        WorkReason.SHORT_AND_SWEET -> R.string.md_reason_short
        WorkReason.VARIETY -> R.string.md_reason_variety
        WorkReason.YOU_LIKED_SIMILAR -> R.string.md_reason_liked_similar
        WorkReason.LITURGICAL_USE -> R.string.md_reason_liturgical
        WorkReason.FROM_YOUR_COUNTRY -> R.string.md_reason_home_country
        WorkReason.STAPLE_TO_KNOW -> R.string.md_reason_staple
    }

/** The reason as a full sentence about this very work. */
@Composable
fun WorkReason.sentence(work: CatalogWork): String {
    val level = work.difficulty.level.roundToInt()
    return when (this) {
        WorkReason.LOVED_COMPOSER -> stringResource(R.string.md_reason_loved_composer_text, work.composerDisplay)
        WorkReason.FAVOURITE_ERA -> stringResource(R.string.md_reason_favourite_era_text, work.era?.let { stringResource(it.discoveryLabel) } ?: "—")
        WorkReason.FAVOURITE_GENRE -> stringResource(R.string.md_reason_favourite_genre_text, work.genres.firstOrNull()?.let { stringResource(it.label) } ?: "—")
        WorkReason.NEW_VOICE_SAME_STYLE -> stringResource(R.string.md_reason_new_voice_text)
        WorkReason.RIGHT_LEVEL -> stringResource(R.string.md_reason_right_level_text, level)
        WorkReason.GENTLE_STRETCH -> stringResource(R.string.md_reason_gentle_stretch_text, level)
        WorkReason.NEXT_CHALLENGE -> stringResource(R.string.md_reason_next_challenge_text, level)
        WorkReason.FORGOTTEN_TREASURE -> stringResource(R.string.md_reason_forgotten_text)
        WorkReason.RARELY_PLAYED -> stringResource(R.string.md_reason_rarely_played_text)
        WorkReason.TRANSCRIPTION_FITS -> stringResource(R.string.md_reason_transcription_fits_text, stringResource(work.instrumentation.label).lowercase())
        WorkReason.ORGAN_READY_ORIGINAL -> stringResource(R.string.md_reason_organ_original_text)
        WorkReason.SHORT_AND_SWEET -> stringResource(R.string.md_reason_short_text, work.durationMinutes ?: 5)
        WorkReason.VARIETY -> stringResource(R.string.md_reason_variety_text)
        WorkReason.YOU_LIKED_SIMILAR -> stringResource(R.string.md_reason_liked_similar_text)
        WorkReason.LITURGICAL_USE -> stringResource(R.string.md_reason_liturgical_text)
        WorkReason.FROM_YOUR_COUNTRY -> stringResource(R.string.md_reason_home_country_text)
        WorkReason.STAPLE_TO_KNOW -> stringResource(R.string.md_reason_staple_text)
    }
}

@get:StringRes
val DiscoveryShelf.title: Int
    get() = when (this) {
        DiscoveryShelf.FOR_YOU -> R.string.md_shelf_for_you
        DiscoveryShelf.HIDDEN_GEMS -> R.string.md_shelf_hidden
        DiscoveryShelf.TRANSCRIPTIONS -> R.string.md_shelf_transcriptions
        DiscoveryShelf.NEXT_CHALLENGE -> R.string.md_shelf_next
    }

@get:StringRes
val DiscoveryShelf.subtitle: Int
    get() = when (this) {
        DiscoveryShelf.FOR_YOU -> R.string.md_shelf_for_you_sub
        DiscoveryShelf.HIDDEN_GEMS -> R.string.md_shelf_hidden_sub
        DiscoveryShelf.TRANSCRIPTIONS -> R.string.md_shelf_transcriptions_sub
        DiscoveryShelf.NEXT_CHALLENGE -> R.string.md_shelf_next_sub
    }

@get:StringRes
val CopyrightStatus.label: Int
    get() = when (this) {
        CopyrightStatus.PUBLIC_DOMAIN -> R.string.md_cr_pd
        CopyrightStatus.PROBABLY_PROTECTED -> R.string.md_cr_protected
        CopyrightStatus.UNKNOWN -> R.string.md_cr_unknown
    }

@get:StringRes
val LevelSource.label: Int
    get() = when (this) {
        LevelSource.DEFAULT -> R.string.md_level_default
        LevelSource.REPERTOIRE -> R.string.md_level_repertoire
        LevelSource.USER -> R.string.md_level_user
    }

/** Localized name of a score factor key, or null when the key is unknown (then it is not shown). */
@StringRes
fun factorLabel(key: String): Int? = when (key.lowercase()) {
    "composer" -> R.string.md_factor_composer
    "era" -> R.string.md_factor_era
    "genre", "genres", "form" -> R.string.md_factor_genre
    "level", "difficulty" -> R.string.md_factor_level
    "rarity", "hidden", "novelty" -> R.string.md_factor_rarity
    "transcription" -> R.string.md_factor_transcription
    "feedback", "liked" -> R.string.md_factor_feedback
    "variety", "diversity" -> R.string.md_factor_variety
    "instrument", "instrumentation" -> R.string.md_factor_instrument
    "popularity", "staple" -> R.string.md_factor_popularity
    else -> null
}

@StringRes
fun DifficultySource.explanation(): Int = when (this) {
    DifficultySource.IMSLP_COMMUNITY -> R.string.md_diff_imslp
    DifficultySource.CURATED_ESTIMATE -> R.string.md_diff_curated
    DifficultySource.AUTO_ESTIMATE -> R.string.md_diff_auto
}

// ---- Colours --------------------------------------------------------------------------------

/** Readable on both dark and light surfaces. */
fun RtColors.tone(color: Color): Color = if (isDark) color else lerp(color, Color.Black, 0.42f)

@Composable
@ReadOnlyComposable
fun Popularity.color(): Color {
    val c = Rt.colors
    return c.tone(
        when (this) {
            Popularity.STAPLE -> Rt.world.dark.gold
            Popularity.KNOWN -> Rt.world.dark.teal
            Popularity.RARE -> Rt.world.dark.violet
            Popularity.FORGOTTEN -> Color(0xFFF4A3C8)
        },
    )
}

/** Popularity colour on the (always dark) era paintings. */
@Composable
@ReadOnlyComposable
fun Popularity.artColor(): Color = when (this) {
    Popularity.STAPLE -> Rt.world.dark.gold
    Popularity.KNOWN -> Rt.world.dark.teal
    Popularity.RARE -> Rt.world.dark.violet
    Popularity.FORGOTTEN -> Color(0xFFF4A3C8)
}

@Composable
@ReadOnlyComposable
fun Feasibility.color(): Color = Rt.colors.tone(
    when (this) {
        Feasibility.HIGH -> Color(0xFF7FE0A8)
        Feasibility.MEDIUM -> Color(0xFFF2CC6B)
        Feasibility.LOW -> Color(0xFFFF9C8A)
    },
)

@Composable
@ReadOnlyComposable
fun CopyrightStatus.color(): Color = when (this) {
    CopyrightStatus.PUBLIC_DOMAIN -> Rt.colors.tone(Color(0xFF7FE0A8))
    CopyrightStatus.PROBABLY_PROTECTED -> Rt.colors.tone(Color(0xFFFF9C8A))
    CopyrightStatus.UNKNOWN -> Rt.colors.textTertiary
}

/** "1822–1890", "b. 1950" style dates; null when unknown. */
fun CatalogWork.composerDates(): String? = when {
    born != null && died != null -> "$born–$died"
    born != null -> "$born–"
    died != null -> "†$died"
    else -> null
}

/** Level as shown: whole numbers without decimals. */
fun Float.levelText(): String = if (this % 1f == 0f) roundToInt().toString() else "%.1f".format(this)
