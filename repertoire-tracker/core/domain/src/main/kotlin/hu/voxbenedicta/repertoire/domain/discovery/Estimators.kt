package hu.voxbenedicta.repertoire.domain.discovery

import hu.voxbenedicta.repertoire.domain.engage.Era

/*
 * Estimates for everything IMSLP does not record. Every value produced here is marked as an
 * estimate (DifficultySource.AUTO_ESTIMATE, TranscriptionAssessment.estimated = true,
 * CatalogWork.popularityEstimated = true) so the UI can say so honestly.
 */

/** Era from IMSLP's "Piece Style" / composer "Time Period", or from a year. */
object EraGuess {
    fun fromStyle(style: String?): Era? {
        val s = DiscoveryText.fold(style ?: return null)
        return when {
            s.isBlank() -> null
            "medieval" in s -> Era.MEDIEVAL
            "renaissance" in s -> Era.RENAISSANCE
            "baroque" in s -> Era.BAROQUE
            "classical" in s && "neo" !in s -> Era.CLASSICAL
            "romantic" in s && "neo" !in s && "late" !in s -> Era.ROMANTIC
            "late romantic" in s -> Era.ROMANTIC
            "early 20th" in s || "modern" in s || "neo" in s || "impressionis" in s -> Era.MODERN
            "contemporary" in s || "21st" in s || "post-1950" in s -> Era.CONTEMPORARY
            else -> null
        }
    }

    fun fromYear(year: Int?): Era? = when {
        year == null -> null
        year < 1400 -> Era.MEDIEVAL
        year < 1600 -> Era.RENAISSANCE
        year < 1750 -> Era.BAROQUE
        year < 1820 -> Era.CLASSICAL
        year < 1905 -> Era.ROMANTIC
        year < 1960 -> Era.MODERN
        else -> Era.CONTEMPORARY
    }
}

/** What a work is written for, from IMSLP's instrumentation text and categories. */
object InstrumentationClassifier {
    private val brassWords = listOf("trumpet", "trombone", "horn", "tuba", "cornet", "cornett", "sackbut", "brass", "flugelhorn", "euphonium")
    private val stringWords = listOf("violin", "viola", "cello", "violoncello", "double bass", "contrabass", "strings", "string quartet", "string trio", "viol", "gamba")
    private val voiceWords = listOf("voice", "soprano", "alto", "tenor", "baritone", "bass voice", "mezzo", "countertenor")
    private val choirWords = listOf("chorus", "choir", "mixed voices", "satb", "ssa", "ttbb", "voices", "chor")
    private val windWords = listOf("flute", "oboe", "clarinet", "bassoon", "recorder", "piccolo", "english horn", "saxophone")

    fun classify(text: String, categories: Collection<String> = emptyList()): Instrumentation {
        val t = DiscoveryText.fold(text).trim()
        val cats = categories.map { DiscoveryText.fold(it) }
        if (t.isNotEmpty()) classifyText(t)?.let { return it }
        // Fall back to the original-instrumentation categories (never the "(arr)" ones).
        val orig = cats.filter { it.startsWith("for ") && !it.endsWith("(arr)") }
        return when {
            orig.any { it == "for organ" || it == "for organ 4 hands" || it == "for organ manuals" } -> Instrumentation.ORGAN
            orig.any { "pedal piano" in it } -> Instrumentation.PEDAL_PIANO
            orig.any { "mechanical organ" in it || "flute clock" in it || "musical clock" in it } -> Instrumentation.MECHANICAL_ORGAN
            orig.any { it == "for harpsichord" || it == "for keyboard" || "clavichord" in it || "virginal" in it } -> Instrumentation.HARPSICHORD
            orig.any { it == "for piano" || "piano 4 hands" in it } -> Instrumentation.PIANO
            orig.any { "organ" in it } -> Instrumentation.ORGAN_WITH_ENSEMBLE
            orig.any { "orchestra" in it } -> Instrumentation.ORCHESTRA
            orig.any { "chorus" in it || "voices" in it } -> Instrumentation.CHOIR
            orig.any { "strings" in it || "violin" in it } -> Instrumentation.STRINGS
            else -> Instrumentation.OTHER
        }
    }

    private fun has(t: String, words: List<String>) = words.any { Regex("(^|[^a-z])" + Regex.escape(it) + "s?($|[^a-z])").containsMatchIn(t) }

    private fun classifyText(t: String): Instrumentation? {
        val organ = Regex("(^|[^a-z])(organ|orgue|orgel|organo)($|[^a-z])").containsMatchIn(t) || t == "org"
        val mechanical = "mechanical organ" in t || "flute clock" in t || "flotenuhr" in t || "musical clock" in t || "barrel organ" in t
        val pedalPiano = "pedal piano" in t || "pedal-piano" in t || "pedalflugel" in t || "piano-pedalier" in t || "piano pedalier" in t
        val piano = Regex("(^|[^a-z])(piano|pianoforte|fortepiano)($|[^a-z])").containsMatchIn(t) && !pedalPiano
        val harpsichord = has(t, listOf("harpsichord", "clavichord", "virginal", "keyboard", "clavecin", "cembalo", "spinet"))
        val orchestra = "orchestra" in t || "orchester" in t
        val choir = has(t, choirWords)
        val voice = has(t, voiceWords)
        val strings = has(t, stringWords)
        val brass = has(t, brassWords)
        val winds = has(t, windWords)
        return when {
            mechanical -> Instrumentation.MECHANICAL_ORGAN
            pedalPiano -> Instrumentation.PEDAL_PIANO
            organ && (orchestra || choir || voice || strings || brass || winds) -> Instrumentation.ORGAN_WITH_ENSEMBLE
            organ -> Instrumentation.ORGAN
            orchestra -> Instrumentation.ORCHESTRA
            choir && !piano && !harpsichord -> Instrumentation.CHOIR
            (voice || choir) && (piano || harpsichord) -> Instrumentation.VOICE_AND_KEYBOARD
            voice -> Instrumentation.CHOIR
            piano && !(strings || brass || winds) -> Instrumentation.PIANO
            harpsichord && !(strings || brass || winds) -> Instrumentation.HARPSICHORD
            brass && !(strings || winds || piano) -> Instrumentation.BRASS
            strings && !(brass || winds || piano || harpsichord) -> Instrumentation.STRINGS
            strings || brass || winds -> Instrumentation.CHAMBER
            else -> null
        }
    }
}

/** Difficulty on the IMSLP 1–15 organ scale for works without community votes. */
object DifficultyEstimator {
    private val organBase = mapOf(
        Genre.HYMN to 3f, Genre.METHOD to 3f, Genre.CHORALE_SETTING to 4f, Genre.CHORALE_PRELUDE to 5f,
        Genre.NOEL to 5.5f, Genre.PASTORALE to 5.5f, Genre.CHARACTER_PIECE to 6f, Genre.MARCH to 6f, Genre.CANZONA to 6f,
        Genre.PRELUDE to 6.5f, Genre.DANCE to 5f, Genre.ARIA to 5f, Genre.SONG to 4f, Genre.CANON to 7f,
        Genre.FUGUE to 8f, Genre.VARIATIONS to 8f, Genre.PRELUDE_FUGUE to 8.5f, Genre.FANTASIA to 8f, Genre.SUITE to 7f,
        Genre.SONATA to 9f, Genre.CHACONNE to 9f, Genre.TOCCATA to 9.5f, Genre.CONCERT_PIECE to 9.5f, Genre.RHAPSODY to 9f,
        Genre.PASSACAGLIA to 10f, Genre.CHORALE_FANTASIA to 10.5f, Genre.TRIO_SONATA to 11f, Genre.ETUDE to 10f,
        Genre.SYMPHONY to 12f, Genre.CONCERTO to 10f, Genre.MASS to 6f, Genre.MOTET to 5f, Genre.CHORUS to 5f,
        Genre.SINFONIA to 7f, Genre.OPERA_EXCERPT to 7f,
    )

    /** Starting point of a transcription by the original texture (before genre cues). */
    private val transcriptionBase = mapOf(
        Instrumentation.HARPSICHORD to 7f, Instrumentation.PIANO to 8.5f, Instrumentation.CHOIR to 5f,
        Instrumentation.VOICE_AND_KEYBOARD to 5.5f, Instrumentation.CHAMBER to 8f, Instrumentation.STRINGS to 7.5f,
        Instrumentation.BRASS to 6.5f, Instrumentation.ORCHESTRA to 10f, Instrumentation.ORGAN_WITH_ENSEMBLE to 8f,
        Instrumentation.OTHER to 7f,
    )

    private val eraShift = mapOf(
        Era.MEDIEVAL to -1.5f, Era.RENAISSANCE to -1f, Era.BAROQUE to 0f, Era.CLASSICAL to -0.5f,
        Era.ROMANTIC to 0.5f, Era.MODERN to 1.5f, Era.CONTEMPORARY to 2f, Era.OTHER to 0f,
    )

    fun estimate(
        title: String,
        genres: Set<Genre>,
        era: Era?,
        instrumentation: Instrumentation,
        movements: Int? = null,
        durationMinutes: Int? = null,
    ): Difficulty {
        val organLike = instrumentation.organReady
        val genreLevel = genres.mapNotNull { organBase[it] }.maxOrNull()
        var level = if (organLike) genreLevel ?: 7f else {
            val base = transcriptionBase[instrumentation] ?: 7f
            if (genreLevel != null) (base * 0.6f + genreLevel * 0.4f) else base
        }
        level += eraShift[era] ?: 0f
        val t = DiscoveryText.fold(title)
        if (listOf("manualiter", "manuals only", "ohne pedal", "sans pedale", "manualiter").any { it in t }) level -= 2f
        if (listOf("easy", "leicht", "facile", "kleine", "petite", "little", "short", "kurze", "einfach", "for beginners").any { it in t }) level -= 1.5f
        if (listOf("grand", "grosse", "grande", "concert", "heroique", "triumph", "symphonique").any { it in t }) level += 1f
        if ("pedal" in t && ("solo" in t || "study" in t || "exercit" in t || "etude" in t)) level += 1f
        if (movements != null && movements >= 4) level += 0.5f
        if (durationMinutes != null) {
            if (durationMinutes >= 15) level += 1f
            if (durationMinutes <= 3) level -= 1f
        }
        val spread = if (organLike) 2.5f else 3f
        return Difficulty(level.coerceIn(1f, 15f), DifficultySource.AUTO_ESTIMATE, 0, spread)
    }
}

/** Can this be played on the organ, and how? Always an estimate unless IMSLP holds an organ arrangement. */
object TranscriptionEstimator {
    fun assess(
        instrumentation: Instrumentation,
        genres: Set<Genre>,
        era: Era?,
        text: String = "",
        categories: Collection<String> = emptyList(),
    ): TranscriptionAssessment? {
        if (instrumentation.organReady) return null
        val t = DiscoveryText.fold(text)
        val cats = categories.map { DiscoveryText.fold(it) }
        val existing = cats.any { it == "for organ (arr)" || it == "for organ manuals (arr)" || it == "for harmonium (arr)" }
        val reasons = LinkedHashSet<TranscriptionReason>()
        val approaches = LinkedHashSet<TranscriptionApproach>()
        // Score 0–1, mapped to HIGH / MEDIUM / LOW at the end.
        var score: Float
        when (instrumentation) {
            Instrumentation.ORGAN_WITH_ENSEMBLE -> {
                score = 0.8f
                reasons += TranscriptionReason.ORGAN_OBBLIGATO; reasons += TranscriptionReason.HISTORICAL_PRECEDENT
                approaches += TranscriptionApproach.TUTTI_SOLO_ON_TWO_MANUALS; approaches += TranscriptionApproach.REDUCE_TEXTURE
            }
            Instrumentation.HARPSICHORD -> {
                score = 0.85f
                reasons += TranscriptionReason.KEYBOARD_ORIGINAL
                if (era == Era.BAROQUE || era == Era.RENAISSANCE) reasons += TranscriptionReason.ORNAMENTATION
                approaches += TranscriptionApproach.AS_WRITTEN; approaches += TranscriptionApproach.MANUALS_ONLY
                approaches += TranscriptionApproach.LIGHT_REGISTRATION
            }
            Instrumentation.PIANO -> {
                score = 0.55f
                reasons += TranscriptionReason.KEYBOARD_ORIGINAL
                val virtuosic = Genre.ETUDE in genres || Genre.RHAPSODY in genres || "etude" in t || "rhapsod" in t
                if (virtuosic || era == Era.ROMANTIC && Genre.CHARACTER_PIECE !in genres && Genre.PRELUDE !in genres) {
                    reasons += TranscriptionReason.PIANISTIC_FIGURATION; score -= 0.25f
                    approaches += TranscriptionApproach.ARPEGGIOS_TO_SUSTAINED_CHORDS
                }
                if (Genre.PRELUDE in genres || Genre.CHARACTER_PIECE in genres || Genre.SONG in genres) {
                    reasons += TranscriptionReason.SINGING_MELODY; score += 0.1f
                    approaches += TranscriptionApproach.MELODY_ON_SOLO_STOP
                }
                approaches += TranscriptionApproach.BASS_TO_PEDAL; approaches += TranscriptionApproach.SWELL_FOR_DYNAMICS
            }
            Instrumentation.CHOIR -> {
                score = 0.85f
                reasons += TranscriptionReason.CHORAL_TEXTURE; reasons += TranscriptionReason.SUSTAINED_LINES
                if (era == Era.RENAISSANCE || era == Era.BAROQUE) reasons += TranscriptionReason.HISTORICAL_PRECEDENT
                approaches += TranscriptionApproach.SATB_TO_MANUALS_PEDAL; approaches += TranscriptionApproach.CHORALE_ON_SOLO_STOP
            }
            Instrumentation.VOICE_AND_KEYBOARD -> {
                score = 0.75f
                reasons += TranscriptionReason.SINGING_MELODY
                approaches += TranscriptionApproach.MELODY_ON_SOLO_STOP; approaches += TranscriptionApproach.DETACHED_ACCOMPANIMENT
                approaches += TranscriptionApproach.BASS_TO_PEDAL
            }
            Instrumentation.STRINGS -> {
                score = 0.6f
                reasons += TranscriptionReason.SUSTAINED_LINES
                if ("pizz" in t) { reasons += TranscriptionReason.PIZZICATO_ACCOMPANIMENT; approaches += TranscriptionApproach.DETACHED_ACCOMPANIMENT }
                if (era == Era.ROMANTIC || era == Era.MODERN) { reasons += TranscriptionReason.STRING_FIGURATION; score -= 0.1f; approaches += TranscriptionApproach.SIMPLIFY_REPEATED_NOTES }
                approaches += TranscriptionApproach.SOLO_LINE_ON_MANUAL; approaches += TranscriptionApproach.BASS_TO_PEDAL
            }
            Instrumentation.BRASS -> {
                score = 0.8f
                reasons += TranscriptionReason.BRASS_IDIOM; reasons += TranscriptionReason.CHORDAL_TEXTURE
                approaches += TranscriptionApproach.TRUMPET_STOP_SOLO; approaches += TranscriptionApproach.FULL_ORGAN_CHORDS
            }
            Instrumentation.CHAMBER -> {
                score = 0.6f
                reasons += TranscriptionReason.FEW_VOICES
                if ("trio" in t || Genre.TRIO_SONATA in genres) { reasons += TranscriptionReason.TRIO_TEXTURE; score += 0.15f }
                approaches += TranscriptionApproach.TWO_MANUALS_AND_PEDAL; approaches += TranscriptionApproach.SOLO_LINE_ON_MANUAL
            }
            Instrumentation.ORCHESTRA -> {
                val early = era == Era.BAROQUE || era == Era.CLASSICAL || era == Era.RENAISSANCE
                score = if (early) 0.55f else 0.3f
                reasons += TranscriptionReason.ORCHESTRAL_COLOURS
                if (era == Era.BAROQUE) reasons += TranscriptionReason.WALKING_BASS
                if (!early) { reasons += TranscriptionReason.DENSE_TEXTURE; reasons += TranscriptionReason.STRING_FIGURATION }
                approaches += TranscriptionApproach.REDUCE_TEXTURE; approaches += TranscriptionApproach.TUTTI_SOLO_ON_TWO_MANUALS
                approaches += TranscriptionApproach.SWELL_FOR_DYNAMICS; approaches += TranscriptionApproach.BASS_TO_PEDAL
            }
            else -> {
                score = 0.4f
                reasons += TranscriptionReason.FEW_VOICES
                approaches += TranscriptionApproach.SOLO_LINE_ON_MANUAL
            }
        }
        // Genre and texture cues.
        if (genres.any { it == Genre.CHORALE_SETTING || it == Genre.HYMN || it == Genre.CHORALE_PRELUDE }) {
            reasons += TranscriptionReason.CHORALE_TEXTURE; score += 0.1f
        }
        if (Genre.PASSACAGLIA in genres || Genre.CHACONNE in genres || "ground" in t) {
            reasons += TranscriptionReason.GROUND_BASS; approaches += TranscriptionApproach.PEDAL_POINT_TO_PEDAL; score += 0.05f
        }
        if (Genre.CANON in genres) { approaches += TranscriptionApproach.CANON_ON_TWO_MANUALS }
        if (Genre.CANZONA in genres && (instrumentation == Instrumentation.BRASS || instrumentation == Instrumentation.CHAMBER)) {
            reasons += TranscriptionReason.POLYCHORAL; approaches += TranscriptionApproach.CHOIRS_ON_SEPARATE_MANUALS; score += 0.05f
        }
        if (Regex("(double choir|8 voices|a 8\\b|a 10\\b|a 12\\b|duodecimi|polychoral|cori spezzati)").containsMatchIn(t)) {
            reasons += TranscriptionReason.POLYCHORAL; approaches += TranscriptionApproach.CHOIRS_ON_SEPARATE_MANUALS
        }
        if ("folk" in t || "volkslied" in t || "nepdal" in t) reasons += TranscriptionReason.FOLK_MELODY
        if (existing) {
            reasons.remove(TranscriptionReason.EXISTING_ORGAN_ARRANGEMENT)
            val ordered = LinkedHashSet<TranscriptionReason>().apply { add(TranscriptionReason.EXISTING_ORGAN_ARRANGEMENT); addAll(reasons) }
            reasons.clear(); reasons.addAll(ordered)
            score = maxOf(score, 0.8f)
        }
        val feasibility = when {
            score >= 0.72f -> Feasibility.HIGH
            score >= 0.45f -> Feasibility.MEDIUM
            else -> Feasibility.LOW
        }
        return TranscriptionAssessment(
            feasibility = feasibility,
            reasons = reasons.toList(),
            approaches = approaches.toList(),
            estimated = !existing,
            existingOrganArrangement = existing,
        )
    }
}

/** How often a live IMSLP work is heard, guessed from how much the community did with it. */
object PopularityEstimator {
    fun guess(categories: Collection<String>): Popularity {
        val cats = categories.map { DiscoveryText.fold(it) }
        val arrangements = cats.count { it.endsWith("(arr)") }
        val recordingYears = cats.count { it.startsWith("recordings published in") }
        val publishers = cats.count { it.startsWith("scores published by") || it.startsWith("works reprinted by") }
        val commercial = cats.count { it.startsWith("pages with commercial recordings") }
        val score = arrangements * 1.0 + recordingYears * 0.5 + publishers * 0.8 + commercial * 2.0
        return when {
            score >= 18 -> Popularity.STAPLE
            score >= 6 -> Popularity.KNOWN
            score >= 1.5 -> Popularity.RARE
            else -> Popularity.FORGOTTEN
        }
    }
}
