package hu.voxbenedicta.repertoire.domain.discovery

import hu.voxbenedicta.repertoire.domain.engage.Era
import kotlin.math.ceil

/*
 * Music Discovery — shared vocabulary (contract).
 *
 * The bundled catalog (app/src/main/assets/catalog/works.json) and live IMSLP results are
 * both turned into [CatalogWork]. Every value that IMSLP does not provide (difficulty,
 * transcription feasibility, popularity, bar count) is an estimate and is marked as such.
 *
 * JSON format of the catalog asset (field names = property names below, enums by name):
 * {
 *   "version": 1, "generated": "YYYY-MM-DD",
 *   "attribution": "...",
 *   "works": [ {
 *     "key": "Prélude, choral et fugue (Franck, César)",   // exact IMSLP page title
 *     "title": "Prélude, choral et fugue", "composer": "Franck, César",
 *     "born": 1822, "died": 1890, "nationality": "Belgian",
 *     "era": "ROMANTIC", "year": "1884", "opus": "FWV 21",
 *     "instrumentation": "ORGAN", "instrumentationText": "organ",
 *     "genres": ["PRELUDE_FUGUE"],
 *     "difficulty": {"level": 7.0, "source": "IMSLP_COMMUNITY", "votes": 3},
 *     "durationMinutes": 12, "barsEstimate": 220, "popularity": "KNOWN",
 *     "transcription": null | {"feasibility": "HIGH", "reasons": [...], "approaches": [...], "existingOrganArrangement": false},
 *     "tags": ["fugues"]
 *   } ]
 * }
 */

/** What the work was written for. */
enum class Instrumentation {
    ORGAN, ORGAN_WITH_ENSEMBLE, PEDAL_PIANO, MECHANICAL_ORGAN, HARPSICHORD, PIANO, CHOIR, VOICE_AND_KEYBOARD,
    CHAMBER, STRINGS, BRASS, ORCHESTRA, OTHER;

    /** Playable on the organ as written (no transcription needed). */
    val organReady: Boolean get() = this == ORGAN || this == PEDAL_PIANO || this == MECHANICAL_ORGAN
}

enum class Genre {
    PRELUDE_FUGUE, PRELUDE, FUGUE, TOCCATA, FANTASIA, PASSACAGLIA, CHACONNE, CHORALE_PRELUDE, CHORALE_FANTASIA,
    TRIO_SONATA, SONATA, SYMPHONY, SUITE, VARIATIONS, PASTORALE, NOEL, MASS, HYMN, CONCERT_PIECE, CHARACTER_PIECE,
    RHAPSODY, CONCERTO, METHOD, SINFONIA, CHORALE_SETTING, ARIA, CHORUS, MARCH, CANON, MOTET, SONG, OPERA_EXCERPT,
    CANZONA, ETUDE, DANCE, OTHER,
}

/** How often the work is heard today (curated estimate). */
enum class Popularity { STAPLE, KNOWN, RARE, FORGOTTEN }

enum class DifficultySource {
    /** Community level from the IMSLP Difficulty Project (organ list, CC BY-SA 4.0). */
    IMSLP_COMMUNITY,
    /** Estimated by the catalog curator. */
    CURATED_ESTIMATE,
    /** Estimated automatically from the metadata (genre, era, instrumentation, length). */
    AUTO_ESTIMATE,
}

/**
 * Difficulty on the IMSLP organ scale: 1 = RCM preparatory, 2–11 = RCM grades 1–10,
 * 12 = ARCT, 15 = the hardest organ works ever written.
 */
data class Difficulty(
    val level: Float,
    val source: DifficultySource,
    val votes: Int = 0,
    /** ± uncertainty of an estimate on the same scale (0 = not given). */
    val spread: Float = 0f,
) {
    val isEstimate: Boolean get() = source != DifficultySource.IMSLP_COMMUNITY

    /** Rounded level, 1–15. */
    val rounded: Int get() = kotlin.math.round(level).toInt().coerceIn(1, 15)

    /** The plausible range of an estimate (the level itself when not an estimate). */
    val range: ClosedFloatingPointRange<Float>
        get() = (level - spread).coerceIn(1f, 15f)..(level + spread).coerceIn(1f, 15f)

    /** The app's 1–5 star scale (used when a work is added to the repertoire). */
    val stars: Int get() = ceil(level / 3f).toInt().coerceIn(1, 5)

    companion object {
        fun fromStars(stars: Int): Float = (stars.coerceIn(1, 5) * 3f - 1f)
    }
}

enum class Feasibility { HIGH, MEDIUM, LOW }

/** Why a non-organ work does (or does not) fit the organ. */
enum class TranscriptionReason {
    HISTORICAL_PRECEDENT, ORGAN_OBBLIGATO, SUSTAINED_LINES, WALKING_BASS, CHORALE_TEXTURE, FEW_VOICES,
    STRING_FIGURATION, CHORAL_TEXTURE, ORCHESTRAL_COLOURS, KEYBOARD_ORIGINAL, TRUMPET_IDIOM, GROUND_BASS,
    PIANISTIC_FIGURATION, SINGING_MELODY, DENSE_TEXTURE, PIZZICATO_ACCOMPANIMENT, POLYCHORAL, BRASS_IDIOM,
    PEDAL_PIANO_ORIGINAL, MECHANICAL_ORGAN_ORIGINAL, CHORDAL_TEXTURE, PEDAL_POINTS, PARALLEL_CHORDS, TRIO_TEXTURE,
    FOLK_MELODY, HYMN_TEXTURE, ORNAMENTATION, EXISTING_ORGAN_ARRANGEMENT,
}

/** How to approach the transcription. */
enum class TranscriptionApproach {
    SOLO_LINE_ON_MANUAL, BASS_TO_PEDAL, MELODY_ON_SOLO_STOP, CHORALE_ON_SOLO_STOP, FIGURATION_ON_MANUAL,
    LIGHT_REGISTRATION, SIMPLIFY_REPEATED_NOTES, REDUCE_TEXTURE, TRUMPET_STOP_SOLO, CANON_ON_TWO_MANUALS,
    SATB_TO_MANUALS_PEDAL, ARPEGGIOS_TO_SUSTAINED_CHORDS, SWELL_FOR_DYNAMICS, DETACHED_ACCOMPANIMENT,
    CHOIRS_ON_SEPARATE_MANUALS, AS_WRITTEN, CHORDS_SUSTAINED, PEDAL_POINT_TO_PEDAL, FULL_ORGAN_CHORDS,
    TWO_MANUALS_AND_PEDAL, TUTTI_SOLO_ON_TWO_MANUALS, MANUALS_ONLY,
}

data class TranscriptionAssessment(
    val feasibility: Feasibility,
    val reasons: List<TranscriptionReason> = emptyList(),
    val approaches: List<TranscriptionApproach> = emptyList(),
    /** True unless the assessment is backed by an existing organ arrangement on IMSLP. */
    val estimated: Boolean = true,
    val existingOrganArrangement: Boolean = false,
)

enum class WorkSource { CATALOG, IMSLP_LIVE }

data class CatalogWork(
    /** Exact IMSLP page title, e.g. "Prélude, choral et fugue (Franck, César)". */
    val key: String,
    val title: String,
    /** IMSLP form: "Surname, Given names". */
    val composer: String,
    val born: Int? = null,
    val died: Int? = null,
    val nationality: String? = null,
    val era: Era? = null,
    val year: String? = null,
    val opus: String? = null,
    val instrumentation: Instrumentation = Instrumentation.OTHER,
    val instrumentationText: String = "",
    val genres: Set<Genre> = emptySet(),
    val difficulty: Difficulty,
    val durationMinutes: Int? = null,
    /** Estimated bar count (adjust after adding to the repertoire). */
    val barsEstimate: Int? = null,
    val popularity: Popularity = Popularity.KNOWN,
    /** Null for works written for the organ. */
    val transcription: TranscriptionAssessment? = null,
    val tags: List<String> = emptyList(),
    val source: WorkSource = WorkSource.CATALOG,
    /** Number of movements / sections, when known. */
    val movements: Int? = null,
    /** Year of first publication, when known (used for the US public-domain indication). */
    val firstPublished: Int? = null,
    /** Licences of the scores on the IMSLP page (e.g. "Public Domain", "Creative Commons Attribution 4.0"). */
    val scoreLicenses: List<String> = emptyList(),
    /** True when popularity was guessed from IMSLP signals (live works) rather than curated. */
    val popularityEstimated: Boolean = false,
) {
    /** "César Franck" from "Franck, César". */
    val composerDisplay: String
        get() = composer.split(", ", limit = 2).let { if (it.size == 2) "${it[1]} ${it[0]}" else composer }

    val imslpUrl: String get() = imslpUrlFor(key)

    val isOrganOriginal: Boolean get() = instrumentation.organReady

    companion object {
        fun imslpUrlFor(pageTitle: String): String =
            "https://imslp.org/wiki/" + java.net.URLEncoder.encode(pageTitle.replace(' ', '_'), "UTF-8")
                .replace("+", "_").replace("%2F", "/").replace("%28", "(").replace("%29", ")").replace("%2C", ",")
    }
}

// ---- Copyright ---------------------------------------------------------------------------

enum class CopyrightStatus { PUBLIC_DOMAIN, PROBABLY_PROTECTED, UNKNOWN }

/** The composer-based status by region; editions and arrangements may carry their own rights. */
data class CopyrightInfo(
    val eu: CopyrightStatus,
    val canada: CopyrightStatus,
    val us: CopyrightStatus,
    val composerDied: Int?,
    /** What the musician should still keep in mind (always at least [CopyrightCaveat.EDITIONS_MAY_DIFFER]). */
    val caveats: List<CopyrightCaveat> = emptyList(),
)

enum class CopyrightCaveat {
    /** A modern edition (typesetting, editorial work) can be protected even if the music is not. */
    EDITIONS_MAY_DIFFER,
    /** Arrangements/transcriptions have their own arranger's rights. */
    ARRANGEMENT_HAS_OWN_RIGHTS,
    /** EU: a work first published after the composer's death may carry a 25-year publisher right. */
    POSTHUMOUS_PUBLICATION_RIGHT,
    /** The composer's dates are unknown, so no indication is possible. */
    DATES_UNKNOWN,
    /** Some countries have longer terms (e.g. France's war extensions, Spain). */
    LONGER_TERMS_IN_SOME_COUNTRIES,
}

// ---- Learning ----------------------------------------------------------------------------

enum class DiscoveryAction { VIEWED, LIKED, DISMISSED, ADDED, OPENED_SCORE, SEARCHED }

data class DiscoveryFeedback(
    val id: Long = 0,
    val workKey: String,
    val composer: String,
    val era: Era?,
    val genres: Set<Genre>,
    val instrumentation: Instrumentation,
    val action: DiscoveryAction,
    val timestamp: Long,
    /** Popularity of the work at the time (lets the taste learn the appetite for rarities). */
    val popularity: Popularity? = null,
)

/** What the musician seems to love — learned, transparent and resettable. */
data class TasteProfile(
    val composers: Map<String, Double> = emptyMap(),
    val eras: Map<Era, Double> = emptyMap(),
    val genres: Map<Genre, Double> = emptyMap(),
    val instruments: Map<Instrumentation, Double> = emptyMap(),
    /** Technical level on the 1–15 scale. */
    val level: Float = 6f,
    val levelSource: LevelSource = LevelSource.DEFAULT,
    /** 0–1: how welcome transcriptions are. */
    val transcriptionOpenness: Double = 0.5,
    /** 0–1: appetite for rarely played works. */
    val rarityAppetite: Double = 0.5,
    /** Composer keys / "era:X" / "genre:X" / "instr:X" with a positive signal from the musician's own feedback. */
    val likedKeys: Set<String> = emptySet(),
    /** Composer keys (lower-case surnames) already in the repertoire. */
    val repertoireComposers: Set<String> = emptySet(),
    /** How many signals the profile is built on (0 = nothing learned yet). */
    val signals: Int = 0,
)

enum class LevelSource { DEFAULT, REPERTOIRE, USER }

// ---- Recommendations ---------------------------------------------------------------------

enum class DiscoveryShelf { FOR_YOU, HIDDEN_GEMS, TRANSCRIPTIONS, NEXT_CHALLENGE }

enum class WorkReason {
    LOVED_COMPOSER, FAVOURITE_ERA, FAVOURITE_GENRE, NEW_VOICE_SAME_STYLE, RIGHT_LEVEL, GENTLE_STRETCH, NEXT_CHALLENGE,
    FORGOTTEN_TREASURE, RARELY_PLAYED, TRANSCRIPTION_FITS, ORGAN_READY_ORIGINAL, SHORT_AND_SWEET, VARIETY,
    YOU_LIKED_SIMILAR, LITURGICAL_USE, FROM_YOUR_COUNTRY, STAPLE_TO_KNOW,
}

data class WorkRecommendation(
    val work: CatalogWork,
    val score: Double,
    val reasons: List<WorkReason>,
    /** Named score contributions, shown in the "why?" sheet. */
    val factors: Map<String, Double> = emptyMap(),
)

data class DiscoveryFilter(
    val query: String = "",
    val eras: Set<Era> = emptySet(),
    val instruments: Set<Instrumentation> = emptySet(),
    val genres: Set<Genre> = emptySet(),
    val minLevel: Int = 1,
    val maxLevel: Int = 15,
    val popularity: Set<Popularity> = emptySet(),
)
