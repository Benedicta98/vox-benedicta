package hu.voxbenedicta.repertoire.v3

import hu.voxbenedicta.repertoire.domain.discovery.CatalogWork
import hu.voxbenedicta.repertoire.domain.discovery.CopyrightInfo
import hu.voxbenedicta.repertoire.domain.discovery.CopyrightStatus
import hu.voxbenedicta.repertoire.domain.discovery.Difficulty
import hu.voxbenedicta.repertoire.domain.discovery.DifficultySource
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryAction
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryFilter
import hu.voxbenedicta.repertoire.domain.discovery.DiscoverySearchResult
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryShelf
import hu.voxbenedicta.repertoire.domain.discovery.Feasibility
import hu.voxbenedicta.repertoire.domain.discovery.Genre
import hu.voxbenedicta.repertoire.domain.discovery.Instrumentation
import hu.voxbenedicta.repertoire.domain.discovery.LevelSource
import hu.voxbenedicta.repertoire.domain.discovery.MusicDiscoveryApi
import hu.voxbenedicta.repertoire.domain.discovery.OnlineStatus
import hu.voxbenedicta.repertoire.domain.discovery.Popularity
import hu.voxbenedicta.repertoire.domain.discovery.TasteProfile
import hu.voxbenedicta.repertoire.domain.discovery.TranscriptionAssessment
import hu.voxbenedicta.repertoire.domain.discovery.WorkReason
import hu.voxbenedicta.repertoire.domain.discovery.WorkRecommendation
import hu.voxbenedicta.repertoire.domain.discovery.WorkSource
import hu.voxbenedicta.repertoire.domain.engage.Era
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.flowOf
import hu.voxbenedicta.repertoire.domain.discovery.TranscriptionApproach as A
import hu.voxbenedicta.repertoire.domain.discovery.TranscriptionReason as R

/** A realistic in-memory Music Discovery for UI tests. */
class FakeMusicDiscovery(private val liveStatus: OnlineStatus = OnlineStatus.OK, empty: Boolean = false) : MusicDiscoveryApi {
    val recorded = mutableListOf<Pair<String, DiscoveryAction>>()
    val added = mutableListOf<String>()
    var levelSet: Float? = -1f
    var resetCalled = false
    val searches = mutableListOf<Pair<DiscoveryFilter, Boolean>>()
    private val feedback = MutableStateFlow<Map<String, DiscoveryAction>>(emptyMap())
    private val repertoire = MutableStateFlow(setOf(BACH.key))
    private val tasteState = MutableStateFlow(if (empty) TasteProfile() else TASTE)
    private val works = if (empty) emptyList() else ALL

    override val catalog: Flow<List<CatalogWork>> = flowOf(works)
    override val taste: Flow<TasteProfile> = tasteState
    override val feedbackState: Flow<Map<String, DiscoveryAction>> = feedback
    override val inRepertoire: Flow<Set<String>> = repertoire

    override fun shelf(shelf: DiscoveryShelf, limit: Int): Flow<List<WorkRecommendation>> = flowOf(
        if (works.isEmpty()) emptyList() else when (shelf) {
            DiscoveryShelf.FOR_YOU -> listOf(rec(FRANCK, WorkReason.LOVED_COMPOSER, WorkReason.RIGHT_LEVEL), rec(VIERNE, WorkReason.FAVOURITE_ERA), rec(BACH, WorkReason.STAPLE_TO_KNOW), rec(BRUHNS, WorkReason.NEW_VOICE_SAME_STYLE))
            DiscoveryShelf.HIDDEN_GEMS -> listOf(rec(LINDBERG, WorkReason.FORGOTTEN_TREASURE, WorkReason.LITURGICAL_USE), rec(HAYDN, WorkReason.RARELY_PLAYED, WorkReason.SHORT_AND_SWEET))
            DiscoveryShelf.TRANSCRIPTIONS -> listOf(rec(ELGAR, WorkReason.TRANSCRIPTION_FITS), rec(GABRIELI, WorkReason.TRANSCRIPTION_FITS, WorkReason.VARIETY), rec(CHOPIN, WorkReason.TRANSCRIPTION_FITS), rec(FRANCK_PCF, WorkReason.LOVED_COMPOSER))
            DiscoveryShelf.NEXT_CHALLENGE -> listOf(rec(REUBKE, WorkReason.NEXT_CHALLENGE), rec(VIERNE, WorkReason.GENTLE_STRETCH))
        },
    )

    override suspend fun search(filter: DiscoveryFilter, online: Boolean): DiscoverySearchResult {
        searches += filter to online
        val q = filter.query.lowercase()
        val local = works.filter { w ->
            (q.isBlank() || w.title.lowercase().contains(q) || w.composer.lowercase().contains(q)) &&
                (filter.eras.isEmpty() || w.era in filter.eras) &&
                (filter.instruments.isEmpty() || w.instrumentation in filter.instruments) &&
                (filter.genres.isEmpty() || w.genres.any { it in filter.genres }) &&
                (filter.popularity.isEmpty() || w.popularity in filter.popularity) &&
                w.difficulty.level in filter.minLevel.toFloat()..filter.maxLevel.toFloat()
        }.map { rec(it, WorkReason.RIGHT_LEVEL) }
        if (!online) return DiscoverySearchResult(local, OnlineStatus.NOT_REQUESTED)
        if (liveStatus != OnlineStatus.OK) return DiscoverySearchResult(local, liveStatus)
        val liveWorks = listOf(rec(LIVE))
        return DiscoverySearchResult(local + liveWorks, OnlineStatus.OK, liveWorks.size)
    }

    override suspend fun details(work: CatalogWork) = if (work.source == WorkSource.IMSLP_LIVE) work.copy(year = "1880", instrumentationText = "organ") else work
    override suspend fun explain(work: CatalogWork) = rec(work, WorkReason.VARIETY)
    override fun copyright(work: CatalogWork) = CopyrightInfo(
        eu = if ((work.died ?: 2000) < 1956) CopyrightStatus.PUBLIC_DOMAIN else CopyrightStatus.PROBABLY_PROTECTED,
        canada = if ((work.died ?: 2000) < 1972) CopyrightStatus.PUBLIC_DOMAIN else CopyrightStatus.PROBABLY_PROTECTED,
        us = if (work.died == null) CopyrightStatus.UNKNOWN else CopyrightStatus.PUBLIC_DOMAIN,
        composerDied = work.died,
    )

    override suspend fun record(work: CatalogWork, action: DiscoveryAction) {
        recorded += work.key to action
        if (action == DiscoveryAction.LIKED || action == DiscoveryAction.DISMISSED) feedback.value = feedback.value + (work.key to action)
    }

    override suspend fun addToRepertoire(work: CatalogWork): Long {
        added += work.key
        repertoire.value = repertoire.value + work.key
        return 42L
    }

    override suspend fun setLevel(level: Float?) {
        levelSet = level
        tasteState.value = tasteState.value.copy(level = level ?: 8f, levelSource = if (level == null) LevelSource.REPERTOIRE else LevelSource.USER)
    }

    override suspend fun resetTaste() {
        resetCalled = true
        tasteState.value = TasteProfile()
    }

    companion object {
        private fun d(level: Float, source: DifficultySource = DifficultySource.CURATED_ESTIMATE, votes: Int = 0) = Difficulty(level, source, votes)

        fun rec(work: CatalogWork, vararg reasons: WorkReason) = WorkRecommendation(
            work, 0.8, reasons.toList(),
            mapOf("composer" to 0.4, "era" to 0.3, "level" to 0.25, "rarity" to 0.1, "unknownKey" to 0.9),
        )

        val BACH = CatalogWork(
            "Prelude and Fugue in A minor, BWV 543 (Bach, Johann Sebastian)", "Prelude and Fugue in A minor, BWV 543", "Bach, Johann Sebastian",
            1685, 1750, "German", Era.BAROQUE, "1715", "BWV 543", Instrumentation.ORGAN, "organ", setOf(Genre.PRELUDE_FUGUE),
            d(8f, DifficultySource.IMSLP_COMMUNITY, 5), 10, 180, Popularity.STAPLE,
        )
        val FRANCK = CatalogWork(
            "3 Chorals for Organ (Franck, César)", "Choral No. 3 in A minor", "Franck, César", 1822, 1890, "Belgian/French", Era.ROMANTIC,
            "1890", "FWV 40", Instrumentation.ORGAN, "organ", setOf(Genre.CHORALE_FANTASIA), d(9f), 13, 170, Popularity.STAPLE,
        )
        val VIERNE = CatalogWork(
            "24 Pièces de fantaisie (Vierne, Louis)", "Carillon de Westminster, Op. 54 No. 6", "Vierne, Louis", 1870, 1937, "French", Era.MODERN,
            "1927", "Op. 54", Instrumentation.ORGAN, "organ", setOf(Genre.CHARACTER_PIECE), d(10f), 7, 140, Popularity.KNOWN,
        )
        val BRUHNS = CatalogWork(
            "Praeludium in E minor 'Big' (Bruhns, Nicolaus)", "Praeludium in E minor 'Big'", "Bruhns, Nicolaus", 1665, 1697, "German", Era.BAROQUE,
            null, null, Instrumentation.ORGAN, "organ", setOf(Genre.PRELUDE), d(11f, DifficultySource.IMSLP_COMMUNITY, 2), 9, 150, Popularity.RARE,
        )
        val LINDBERG = CatalogWork(
            "Gammal fäbodpsalm från Dalarna (Lindberg, Oskar)", "Gammal fäbodpsalm från Dalarna", "Lindberg, Oskar", 1887, 1955, "Swedish", Era.MODERN,
            "1936", null, Instrumentation.ORGAN, "organ", setOf(Genre.CHORALE_SETTING), d(4f), 3, 40, Popularity.FORGOTTEN,
        )
        val HAYDN = CatalogWork(
            "Flötenuhr in F major, Hob.XIX:1 (Haydn, Joseph)", "Flötenuhr piece in F major", "Haydn, Joseph", 1732, 1809, "Austrian", Era.CLASSICAL,
            "1789", "Hob. XIX:1", Instrumentation.MECHANICAL_ORGAN, "mechanical organ", setOf(Genre.CHARACTER_PIECE), d(4f, DifficultySource.AUTO_ESTIMATE), 2, 32, Popularity.FORGOTTEN,
            transcription = TranscriptionAssessment(Feasibility.HIGH, listOf(R.MECHANICAL_ORGAN_ORIGINAL, R.ORNAMENTATION), listOf(A.AS_WRITTEN, A.MANUALS_ONLY)),
        )
        val REUBKE = CatalogWork(
            "The 94th Psalm, Organ Sonata in c minor (Reubke, Julius)", "Sonata on the 94th Psalm", "Reubke, Julius", 1834, 1858, "German", Era.ROMANTIC,
            "1857", null, Instrumentation.ORGAN, "organ", setOf(Genre.SONATA), d(13f, DifficultySource.IMSLP_COMMUNITY, 3), 25, 600, Popularity.KNOWN,
        )
        val ELGAR = CatalogWork(
            "Variations on an Original Theme 'Enigma', Op.36 (Elgar, Edward)", "Nimrod (Enigma Variations, Op. 36 No. 9)", "Elgar, Edward", 1857, 1934, "English", Era.ROMANTIC,
            "1899", "Op. 36", Instrumentation.ORCHESTRA, "orchestra", setOf(Genre.VARIATIONS), d(6f), 4, 43, Popularity.STAPLE,
            transcription = TranscriptionAssessment(
                Feasibility.HIGH, listOf(R.SUSTAINED_LINES, R.CHORDAL_TEXTURE, R.HISTORICAL_PRECEDENT, R.EXISTING_ORGAN_ARRANGEMENT),
                listOf(A.SWELL_FOR_DYNAMICS, A.BASS_TO_PEDAL, A.FULL_ORGAN_CHORDS), estimated = false, existingOrganArrangement = true,
            ),
        )
        val GABRIELI = CatalogWork(
            "Canzon in echo duodecimi toni à 10, Ch.180 (Gabrieli, Giovanni)", "Canzon in echo duodecimi toni à 10", "Gabrieli, Giovanni", 1557, 1612, "Italian", Era.RENAISSANCE,
            "1597", "Ch. 180", Instrumentation.BRASS, "2 brass choirs", setOf(Genre.CANZONA), d(5f, DifficultySource.AUTO_ESTIMATE), 4, 70, Popularity.RARE,
            transcription = TranscriptionAssessment(Feasibility.HIGH, listOf(R.POLYCHORAL, R.BRASS_IDIOM, R.FEW_VOICES), listOf(A.CHOIRS_ON_SEPARATE_MANUALS, A.TUTTI_SOLO_ON_TWO_MANUALS, A.TRUMPET_STOP_SOLO)),
        )
        val CHOPIN = CatalogWork(
            "Preludes, Op.28 (Chopin, Frédéric)", "Prelude in C minor, Op. 28 No. 20", "Chopin, Frédéric", 1810, 1849, "Polish", Era.ROMANTIC,
            "1839", "Op. 28", Instrumentation.PIANO, "piano", setOf(Genre.PRELUDE), d(5f), 2, 13, Popularity.STAPLE,
            transcription = TranscriptionAssessment(Feasibility.MEDIUM, listOf(R.KEYBOARD_ORIGINAL, R.CHORDAL_TEXTURE, R.PIANISTIC_FIGURATION), listOf(A.CHORDS_SUSTAINED, A.BASS_TO_PEDAL, A.SWELL_FOR_DYNAMICS)),
        )
        val FRANCK_PCF = CatalogWork(
            "Prélude, choral et fugue (Franck, César)", "Prélude, choral et fugue", "Franck, César", 1822, 1890, "Belgian/French", Era.ROMANTIC,
            "1884", "FWV 21", Instrumentation.PIANO, "piano", setOf(Genre.PRELUDE_FUGUE), d(11f), 17, 330, Popularity.KNOWN,
            transcription = TranscriptionAssessment(Feasibility.LOW, listOf(R.KEYBOARD_ORIGINAL, R.PIANISTIC_FIGURATION, R.DENSE_TEXTURE), listOf(A.ARPEGGIOS_TO_SUSTAINED_CHORDS, A.REDUCE_TEXTURE, A.CHORALE_ON_SOLO_STOP)),
        )
        val LIVE = CatalogWork(
            "Organ Sonata No.1, Op.30 (Merkel, Gustav Adolf)", "Organ Sonata No. 1", "Merkel, Gustav Adolf", 1827, 1885, null, Era.ROMANTIC,
            null, "Op. 30", Instrumentation.ORGAN, "", setOf(Genre.SONATA), d(8f, DifficultySource.AUTO_ESTIMATE), null, null, Popularity.FORGOTTEN, source = WorkSource.IMSLP_LIVE,
        )
        val ALL = listOf(BACH, FRANCK, VIERNE, BRUHNS, LINDBERG, HAYDN, REUBKE, ELGAR, GABRIELI, CHOPIN, FRANCK_PCF)

        val TASTE = TasteProfile(
            composers = mapOf("Bach, Johann Sebastian" to 3.2, "Franck, César" to 2.1, "Vierne, Louis" to 1.4, "Buxtehude, Dietrich" to 0.9),
            eras = mapOf(Era.BAROQUE to 3.5, Era.ROMANTIC to 2.6, Era.MODERN to 1.2, Era.CLASSICAL to 0.4),
            genres = mapOf(Genre.PRELUDE_FUGUE to 2.5, Genre.CHORALE_PRELUDE to 1.6, Genre.TOCCATA to 1.1, Genre.SYMPHONY to 0.6),
            level = 8f, levelSource = LevelSource.REPERTOIRE, transcriptionOpenness = 0.62, rarityAppetite = 0.48,
        )
    }
}
