package hu.voxbenedicta.repertoire.domain.discovery

import hu.voxbenedicta.repertoire.domain.engage.Era
import kotlin.math.abs
import kotlin.math.exp

/** What the recommender knows besides the taste. */
data class DiscoveryContext(
    /** Keys of works already in the repertoire. */
    val inRepertoire: Set<String> = emptySet(),
    /** Latest feedback state per work key (DISMISSED works are never recommended). */
    val feedback: Map<String, DiscoveryAction> = emptyMap(),
    /** Seed of the gentle daily rotation (e.g. the epoch day). */
    val seed: Long = 0,
    /** The musician's own nationality, if known (e.g. "Hungarian"). */
    val homeNationality: String? = null,
    /** Eras present in the repertoire. */
    val repertoireEras: Set<Era> = emptySet(),
)

/**
 * Ranks the catalog for one musician. Every recommendation says why (reasons, most important
 * first) and how its score was built (factors), so nothing is a black box. Deterministic for
 * a given seed; the seed rotates daily so the shelves feel alive without being random.
 */
object MusicRecommender {
    const val MAX_PER_COMPOSER = 2

    fun shelf(
        shelf: DiscoveryShelf,
        catalog: List<CatalogWork>,
        taste: TasteProfile,
        ctx: DiscoveryContext,
        limit: Int = 12,
    ): List<WorkRecommendation> {
        val candidates = catalog.filter { eligible(it, ctx) && fits(shelf, it, taste) }
        val scored = candidates.map { score(shelf, it, taste, ctx) }.sortedByDescending { it.score }
        return diversify(scored, limit)
    }

    /** Why this work for this musician (any work, not only shelf items). */
    fun explain(work: CatalogWork, taste: TasteProfile, ctx: DiscoveryContext): WorkRecommendation {
        val shelf = when {
            !work.isOrganOriginal -> DiscoveryShelf.TRANSCRIPTIONS
            work.difficulty.level - taste.level > 1.5f && work.difficulty.level - taste.level <= 4f -> DiscoveryShelf.NEXT_CHALLENGE
            work.popularity == Popularity.RARE || work.popularity == Popularity.FORGOTTEN -> DiscoveryShelf.HIDDEN_GEMS
            else -> DiscoveryShelf.FOR_YOU
        }
        return score(shelf, work, taste, ctx)
    }

    /**
     * Catalog search: every query word must appear (accent-insensitive) in the title, composer,
     * opus, tags, instrumentation or nationality; filters narrow; matches in the title rank first,
     * then the musician's taste breaks ties.
     */
    fun search(catalog: List<CatalogWork>, filter: DiscoveryFilter, taste: TasteProfile, ctx: DiscoveryContext, limit: Int = 60): List<WorkRecommendation> {
        val words = DiscoveryText.tokens(filter.query)
        return catalog.asSequence()
            .filter { matchesFilter(it, filter) }
            .mapNotNull { w ->
                val text = textScore(w, words) ?: return@mapNotNull null
                val rec = explain(w, taste, ctx)
                rec.copy(score = text + rec.score * 0.35, factors = rec.factors + ("match" to text))
            }
            .sortedByDescending { it.score }
            .take(limit)
            .toList()
    }

    fun matchesFilter(w: CatalogWork, f: DiscoveryFilter): Boolean {
        if (f.eras.isNotEmpty() && w.era !in f.eras) return false
        if (f.instruments.isNotEmpty() && w.instrumentation !in f.instruments) return false
        if (f.genres.isNotEmpty() && w.genres.none { it in f.genres }) return false
        if (f.popularity.isNotEmpty() && w.popularity !in f.popularity) return false
        val lvl = w.difficulty.level
        if (lvl < f.minLevel - 0.5f || lvl > f.maxLevel + 0.5f) return false
        return true
    }

    /** Null when a query word is missing; otherwise higher for title / composer hits. */
    fun textScore(w: CatalogWork, words: List<String>): Double? {
        if (words.isEmpty()) return 0.0
        val title = DiscoveryText.fold(w.title)
        val composer = DiscoveryText.fold(w.composer + " " + w.composerDisplay)
        val rest = DiscoveryText.fold(listOfNotNull(w.opus, w.instrumentationText, w.nationality, w.year).joinToString(" ") + " " + w.tags.joinToString(" ") + " " + w.genres.joinToString(" ") { it.name.replace('_', ' ') })
        var score = 0.0
        for (word in words) {
            score += when {
                Regex("(^|[^\\p{L}\\p{N}])" + Regex.escape(word)).containsMatchIn(title) -> 1.0
                Regex("(^|[^\\p{L}\\p{N}])" + Regex.escape(word)).containsMatchIn(composer) -> 0.9
                word in title -> 0.6
                word in composer -> 0.5
                word in rest -> 0.4
                else -> return null
            }
        }
        if (title.startsWith(words.first())) score += 0.3
        return score / words.size
    }

    // ---- scoring ------------------------------------------------------------------------

    private fun eligible(w: CatalogWork, ctx: DiscoveryContext) =
        w.key !in ctx.inRepertoire && ctx.feedback[w.key] != DiscoveryAction.DISMISSED && ctx.feedback[w.key] != DiscoveryAction.ADDED

    private fun fits(shelf: DiscoveryShelf, w: CatalogWork, taste: TasteProfile): Boolean = when (shelf) {
        DiscoveryShelf.FOR_YOU -> w.difficulty.level <= taste.level + 3.5f
        DiscoveryShelf.HIDDEN_GEMS -> (w.popularity == Popularity.RARE || w.popularity == Popularity.FORGOTTEN) && w.difficulty.level <= taste.level + 4f
        DiscoveryShelf.TRANSCRIPTIONS -> !w.isOrganOriginal && w.transcription != null && w.transcription.feasibility != Feasibility.LOW
        DiscoveryShelf.NEXT_CHALLENGE -> w.difficulty.level > taste.level + 0.5f && w.difficulty.level <= taste.level + 3.5f
    }

    private fun gauss(x: Float, mu: Float, sigma: Float): Double = exp(-((x - mu) * (x - mu)) / (2.0 * sigma * sigma))

    private fun feasibilityValue(t: TranscriptionAssessment?): Double = when (t?.feasibility) {
        Feasibility.HIGH -> 1.0
        Feasibility.MEDIUM -> 0.65
        Feasibility.LOW -> 0.25
        null -> 0.0
    }

    /** A stable pseudo-random 0–1 per work and seed (the daily rotation). */
    fun rotation(key: String, seed: Long): Double {
        var h = key.hashCode().toLong() * 0x9E3779B97F4A7C15uL.toLong() + seed * 0xBF58476D1CE4E5B9uL.toLong()
        h = (h xor (h ushr 31)) * 0x94D049BB133111EBuL.toLong()
        h = h xor (h ushr 29)
        return ((h ushr 11) and 0xFFFFF).toDouble() / 0xFFFFF.toDouble()
    }

    fun score(shelf: DiscoveryShelf, w: CatalogWork, taste: TasteProfile, ctx: DiscoveryContext): WorkRecommendation {
        val ck = DiscoveryText.composerKey(w.composer)
        val composerAff = taste.composers[ck] ?: 0.0
        val eraAff = w.era?.let { taste.eras[it] } ?: 0.0
        val genreAff = w.genres.mapNotNull { taste.genres[it] }.maxOrNull() ?: 0.0
        val instrAff = taste.instruments[w.instrumentation] ?: 0.0
        val level = w.difficulty.level
        val knownComposer = ck in taste.repertoireComposers
        val organ = w.isOrganOriginal
        val feas = feasibilityValue(w.transcription)
        val openness = taste.transcriptionOpenness
        val rare = w.popularity == Popularity.RARE || w.popularity == Popularity.FORGOTTEN
        val jitter = rotation(w.key, ctx.seed) * 0.08
        val f = LinkedHashMap<String, Double>()

        when (shelf) {
            DiscoveryShelf.FOR_YOU -> {
                f["composer"] = 0.30 * composerAff
                f["era"] = 0.20 * eraAff
                f["genre"] = 0.15 * genreAff
                f["level"] = 0.25 * gauss(level, taste.level, 2f)
                f["instrument"] = 0.05 * instrAff
                f["popularity"] = when (w.popularity) {
                    Popularity.STAPLE -> 0.06; Popularity.KNOWN -> 0.04; Popularity.RARE -> 0.02; Popularity.FORGOTTEN -> 0.0
                } + if (rare) (taste.rarityAppetite - 0.5) * 0.2 else 0.0
                f["novelty"] = if (!knownComposer && eraAff > 0.2) 0.05 else 0.0
                if (!organ) f["transcription"] = -(1.0 - (0.4 + 0.6 * openness) * feas) * 0.35
            }
            DiscoveryShelf.HIDDEN_GEMS -> {
                f["era"] = 0.25 * eraAff
                f["genre"] = 0.20 * genreAff
                f["composer"] = 0.10 * composerAff
                f["novelty"] = if (!knownComposer) 0.10 else 0.0
                f["level"] = 0.25 * gauss(level, taste.level, 2.5f)
                f["popularity"] = if (w.popularity == Popularity.FORGOTTEN) 0.08 else 0.04
                f["appetite"] = (taste.rarityAppetite - 0.5) * 0.1
                if (!organ) f["transcription"] = -(1.0 - (0.7 + 0.3 * openness) * feas) * 0.25
            }
            DiscoveryShelf.TRANSCRIPTIONS -> {
                f["feasibility"] = 0.35 * feas
                f["era"] = 0.20 * eraAff
                f["composer"] = 0.15 * composerAff
                f["genre"] = 0.15 * genreAff
                f["level"] = 0.15 * gauss(level, taste.level, 2.5f)
                f["existing"] = if (w.transcription?.existingOrganArrangement == true) 0.05 else 0.0
                f["openness"] = (openness - 0.5) * 0.2
            }
            DiscoveryShelf.NEXT_CHALLENGE -> {
                f["style"] = 0.35 * maxOf(eraAff, composerAff, genreAff, 0.0)
                f["challenge"] = 0.35 * gauss(level, taste.level + 2f, 1f)
                f["popularity"] = if (w.popularity == Popularity.STAPLE || w.popularity == Popularity.KNOWN) 0.1 else 0.03
                f["organ"] = if (organ) 0.08 else -0.1 * (1 - feas)
            }
        }
        f["rotation"] = jitter
        val score = f.values.sum()
        return WorkRecommendation(w, score, reasons(shelf, w, taste, ctx, composerAff, eraAff, genreAff, knownComposer), f)
    }

    private fun reasons(
        shelf: DiscoveryShelf, w: CatalogWork, taste: TasteProfile, ctx: DiscoveryContext,
        composerAff: Double, eraAff: Double, genreAff: Double, knownComposer: Boolean,
    ): List<WorkReason> {
        val r = ArrayList<Pair<WorkReason, Double>>()
        val delta = w.difficulty.level - taste.level
        val ck = DiscoveryText.composerKey(w.composer)
        val likedFeedback = ck in taste.likedKeys || w.genres.any { "genre:${it.name}" in taste.likedKeys }
        if (shelf == DiscoveryShelf.NEXT_CHALLENGE) r += WorkReason.NEXT_CHALLENGE to 1.0
        if (shelf == DiscoveryShelf.TRANSCRIPTIONS || !w.isOrganOriginal) {
            if (w.transcription != null && w.transcription.feasibility != Feasibility.LOW) r += WorkReason.TRANSCRIPTION_FITS to (if (shelf == DiscoveryShelf.TRANSCRIPTIONS) 0.95 else 0.5)
        }
        if (w.popularity == Popularity.FORGOTTEN) r += WorkReason.FORGOTTEN_TREASURE to (if (shelf == DiscoveryShelf.HIDDEN_GEMS) 0.97 else 0.6)
        if (w.popularity == Popularity.RARE) r += WorkReason.RARELY_PLAYED to (if (shelf == DiscoveryShelf.HIDDEN_GEMS) 0.9 else 0.45)
        if (composerAff > 0.25) r += WorkReason.LOVED_COMPOSER to 0.6 + composerAff * 0.3
        if (likedFeedback && composerAff <= 0.25) r += WorkReason.YOU_LIKED_SIMILAR to 0.7
        if (!knownComposer && eraAff > 0.2) r += WorkReason.NEW_VOICE_SAME_STYLE to 0.55 + eraAff * 0.2
        else if (eraAff > 0.25) r += WorkReason.FAVOURITE_ERA to 0.5 + eraAff * 0.2
        if (genreAff > 0.25) r += WorkReason.FAVOURITE_GENRE to 0.45 + genreAff * 0.2
        when {
            shelf == DiscoveryShelf.NEXT_CHALLENGE -> {}
            abs(delta) <= 1.5f -> r += WorkReason.RIGHT_LEVEL to 0.5
            delta > 1.5f && delta <= 3.5f -> r += WorkReason.GENTLE_STRETCH to 0.5
        }
        if (w.isOrganOriginal && taste.transcriptionOpenness < 0.35) r += WorkReason.ORGAN_READY_ORIGINAL to 0.3
        if (w.durationMinutes != null && w.durationMinutes <= 5) r += WorkReason.SHORT_AND_SWEET to 0.35
        val liturgical = w.genres.any { it in LITURGICAL } || w.tags.any { DiscoveryText.fold(it).let { t -> "liturg" in t || "communion" in t || "offertor" in t } }
        if (liturgical) r += WorkReason.LITURGICAL_USE to 0.4
        val home = ctx.homeNationality
        if (home != null && w.nationality != null && DiscoveryText.fold(w.nationality).contains(DiscoveryText.fold(home))) r += WorkReason.FROM_YOUR_COUNTRY to 0.65
        if (w.popularity == Popularity.STAPLE && !knownComposer && shelf == DiscoveryShelf.FOR_YOU) r += WorkReason.STAPLE_TO_KNOW to 0.4
        if (w.era != null && w.era !in ctx.repertoireEras && ctx.repertoireEras.isNotEmpty() && shelf != DiscoveryShelf.NEXT_CHALLENGE) r += WorkReason.VARIETY to 0.3
        if (r.isEmpty()) r += (if (w.popularity == Popularity.STAPLE) WorkReason.STAPLE_TO_KNOW else WorkReason.VARIETY) to 0.1
        return r.sortedByDescending { it.second }.map { it.first }.distinct().take(4)
    }

    private val LITURGICAL = setOf(Genre.CHORALE_PRELUDE, Genre.CHORALE_FANTASIA, Genre.HYMN, Genre.MASS, Genre.NOEL, Genre.CHORALE_SETTING, Genre.MOTET)

    /** Greedy pick with diversity: at most [MAX_PER_COMPOSER] per composer, gentle penalties for repeats. */
    fun diversify(sorted: List<WorkRecommendation>, limit: Int): List<WorkRecommendation> {
        val picked = ArrayList<WorkRecommendation>()
        val perComposer = HashMap<String, Int>()
        val perGenre = HashMap<Genre, Int>()
        val pool = sorted.toMutableList()
        while (picked.size < limit && pool.isNotEmpty()) {
            var bestIdx = -1
            var best = Double.NEGATIVE_INFINITY
            for ((i, rec) in pool.withIndex()) {
                val ck = DiscoveryText.composerKey(rec.work.composer)
                val c = perComposer[ck] ?: 0
                if (c >= MAX_PER_COMPOSER) continue
                val g = rec.work.genres.firstOrNull()
                val adj = rec.score - 0.08 * c - (if (g != null && (perGenre[g] ?: 0) >= 2) 0.05 else 0.0)
                if (adj > best) { best = adj; bestIdx = i }
                // The list is sorted: nothing further down can beat an unpenalised candidate.
                if (c == 0 && (g == null || (perGenre[g] ?: 0) < 2)) break
            }
            if (bestIdx < 0) break
            val rec = pool.removeAt(bestIdx)
            picked += rec
            perComposer.merge(DiscoveryText.composerKey(rec.work.composer), 1, Int::plus)
            rec.work.genres.firstOrNull()?.let { perGenre.merge(it, 1, Int::plus) }
        }
        return picked
    }
}
