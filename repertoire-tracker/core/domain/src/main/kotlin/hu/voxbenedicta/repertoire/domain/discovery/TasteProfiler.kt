package hu.voxbenedicta.repertoire.domain.discovery

import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.domain.model.Piece
import kotlin.math.ceil
import kotlin.math.pow
import kotlin.math.tanh

/**
 * Learns what the musician loves — from the repertoire they built and from what they do in
 * Music Discovery. Transparent (every number is shown in the "musical compass"), resettable
 * (feedback can be forgotten) and gentle (recent signals count more; nothing is final).
 */
object TasteProfiler {
    /** Feedback loses half its weight in this many days. */
    const val HALF_LIFE_DAYS = 60.0

    fun weight(action: DiscoveryAction): Double = when (action) {
        DiscoveryAction.ADDED -> 3.0
        DiscoveryAction.LIKED -> 2.0
        DiscoveryAction.OPENED_SCORE -> 1.0
        DiscoveryAction.VIEWED -> 0.3
        DiscoveryAction.SEARCHED -> 0.2
        DiscoveryAction.DISMISSED -> -2.0
    }

    /**
     * @param knownComposerKeys composer keys of the catalog, to map free-text repertoire names.
     * @param levelOverride the musician's own level (1–15), or null to learn it.
     */
    fun profile(
        pieces: List<Piece>,
        feedback: List<DiscoveryFeedback>,
        nowMillis: Long,
        knownComposerKeys: Set<String> = emptySet(),
        levelOverride: Int? = null,
    ): TasteProfile {
        val composers = HashMap<String, Double>()
        val eras = HashMap<Era, Double>()
        val genres = HashMap<Genre, Double>()
        val instruments = HashMap<Instrumentation, Double>()
        val repertoireComposers = HashSet<String>()

        // 1. The repertoire: what the musician chose to live with.
        for (p in pieces) {
            val w = pieceWeight(p)
            val ck = DiscoveryText.composerKeyMatching(p.composer, knownComposerKeys)
            if (ck.isNotEmpty()) {
                composers.merge(ck, w, Double::plus)
                repertoireComposers += ck
            }
            (p.era ?: Era.suggestFor(p.composer))?.let { eras.merge(it, w, Double::plus) }
            GenreGuesser.guess(p.fullTitle).forEach { genres.merge(it, w * 0.8, Double::plus) }
            // An organist's repertoire: pieces are played on the organ.
            instruments.merge(Instrumentation.ORGAN, w * 0.5, Double::plus)
        }

        // 2. Discovery feedback, recent signals first.
        val liked = HashSet<String>()
        var opennessSignal = 0.0
        var raritySignal = 0.0
        for (f in feedback) {
            val ageDays = ((nowMillis - f.timestamp).coerceAtLeast(0)) / 86_400_000.0
            val decay = 0.5.pow(ageDays / HALF_LIFE_DAYS)
            val w = weight(f.action) * decay
            val ck = DiscoveryText.composerKey(f.composer)
            if (ck.isNotEmpty()) composers.merge(ck, w, Double::plus)
            f.era?.let { eras.merge(it, w * 0.7, Double::plus) }
            f.genres.forEach { genres.merge(it, w * 0.6, Double::plus) }
            instruments.merge(f.instrumentation, w * 0.6, Double::plus)
            if (w > 0.5) {
                if (ck.isNotEmpty()) liked += ck
                f.era?.let { liked += "era:${it.name}" }
                f.genres.forEach { liked += "genre:${it.name}" }
                liked += "instr:${f.instrumentation.name}"
            }
            if (f.action != DiscoveryAction.VIEWED && f.action != DiscoveryAction.SEARCHED) {
                if (!f.instrumentation.organReady) opennessSignal += w
                when (f.popularity) {
                    Popularity.RARE -> raritySignal += w * 0.7
                    Popularity.FORGOTTEN -> raritySignal += w
                    Popularity.STAPLE -> raritySignal -= w * 0.5
                    else -> {}
                }
            }
        }

        // 3. Level: the hardest pieces the musician actually works on.
        val learnedLevel = levelFromRepertoire(pieces)
        val (level, source) = when {
            levelOverride != null -> levelOverride.toFloat().coerceIn(1f, 15f) to LevelSource.USER
            learnedLevel != null -> learnedLevel to LevelSource.REPERTOIRE
            else -> 6f to LevelSource.DEFAULT
        }

        return TasteProfile(
            composers = squash(composers),
            eras = squash(eras),
            genres = squash(genres),
            instruments = squash(instruments),
            level = level,
            levelSource = source,
            transcriptionOpenness = (0.5 + 0.5 * tanh(opennessSignal / 6.0)).coerceIn(0.05, 0.95),
            rarityAppetite = (0.5 + 0.5 * tanh(raritySignal / 6.0)).coerceIn(0.05, 0.95),
            likedKeys = liked,
            repertoireComposers = repertoireComposers,
            signals = pieces.size + feedback.size,
        )
    }

    /** Favourites, finished and deeply learned pieces say more about taste. */
    private fun pieceWeight(p: Piece): Double {
        var w = 1.0
        if (p.favorite) w += 1.0
        if (p.completedAt != null) w += 0.5
        w += p.stats.learnedFraction * 0.5
        if (p.archived) w *= 0.3
        return w
    }

    /**
     * Learned level on the 1–15 scale from the difficulty stars (1–5 → 2–14) of the pieces in
     * the repertoire, leaning towards the hardest ones that are really being learned.
     */
    fun levelFromRepertoire(pieces: List<Piece>): Float? {
        val rated = pieces.filter { it.difficulty != null && !it.archived }
        if (rated.isEmpty()) return null
        val levels = rated.map { p ->
            val base = Difficulty.fromStars(p.difficulty!!)
            // A piece barely started proves less than one that is learned.
            val confidence = 0.4 + 0.6 * p.stats.learnedFraction
            base to confidence
        }.sortedByDescending { it.first }
        val top = levels.take(ceil(levels.size / 2.0).toInt().coerceAtLeast(1).coerceAtMost(5))
        val sum = top.sumOf { it.first * it.second }
        val weights = top.sumOf { it.second }
        return (sum / weights).toFloat().coerceIn(1f, 15f)
    }

    /** Raw sums → −1…1 (diminishing returns, so one heavy composer cannot drown the rest). */
    private fun <K> squash(raw: Map<K, Double>): Map<K, Double> =
        raw.mapValues { (_, v) -> tanh(v / 3.0) }.filterValues { kotlin.math.abs(it) > 0.01 }
}
