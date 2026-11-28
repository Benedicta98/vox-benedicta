package hu.voxbenedicta.repertoire.data.discovery

import hu.voxbenedicta.repertoire.data.db.AppDatabase
import hu.voxbenedicta.repertoire.data.db.toDomain
import hu.voxbenedicta.repertoire.data.db.toEntity
import hu.voxbenedicta.repertoire.data.repo.PieceDraft
import hu.voxbenedicta.repertoire.data.repo.RepertoireRepository
import hu.voxbenedicta.repertoire.data.settings.SettingsRepository
import hu.voxbenedicta.repertoire.data.util.TimeSource
import hu.voxbenedicta.repertoire.domain.discovery.CatalogCodec
import hu.voxbenedicta.repertoire.domain.discovery.CatalogFile
import hu.voxbenedicta.repertoire.domain.discovery.CatalogWork
import hu.voxbenedicta.repertoire.domain.discovery.CopyrightInfo
import hu.voxbenedicta.repertoire.domain.discovery.CopyrightRules
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryAction
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryContext
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryFeedback
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryFilter
import hu.voxbenedicta.repertoire.domain.discovery.DiscoverySearchResult
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryShelf
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryText
import hu.voxbenedicta.repertoire.domain.discovery.ImslpParser
import hu.voxbenedicta.repertoire.domain.discovery.MusicDiscoveryApi
import hu.voxbenedicta.repertoire.domain.discovery.MusicRecommender
import hu.voxbenedicta.repertoire.domain.discovery.OnlineStatus
import hu.voxbenedicta.repertoire.domain.discovery.TasteProfile
import hu.voxbenedicta.repertoire.domain.discovery.TasteProfiler
import hu.voxbenedicta.repertoire.domain.discovery.WorkRecommendation
import hu.voxbenedicta.repertoire.domain.discovery.WorkSource
import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.domain.model.Piece
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.shareIn
import kotlinx.coroutines.withContext
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.roundToInt

/**
 * Music Discovery: the bundled catalog, optional live IMSLP search, and the learning
 * recommender. Everything heavy runs off the main thread; shelves are flows that refresh
 * when the repertoire, the feedback or the day changes.
 */
class DiscoveryRepository(
    private val db: AppDatabase,
    private val settings: SettingsRepository,
    private val repertoire: RepertoireRepository,
    private val time: TimeSource,
    private val scope: CoroutineScope,
    /** Reads assets/catalog/works.json (null when missing). */
    private val catalogLoader: suspend () -> String?,
    /** Null = no network at all (live search reports DISABLED). */
    private val client: ImslpClient? = null,
    /** The musician's nationality for "from your country" (e.g. "Hungarian"), if known. */
    private val homeNationality: () -> String? = { null },
) : MusicDiscoveryApi {

    private val dao = db.discoveryDao()

    private val catalogFile = scope.async(Dispatchers.IO, start = CoroutineStart.LAZY) {
        val text = runCatching { catalogLoader() }.getOrNull()
        text?.let { runCatching { CatalogCodec.decode(it) }.getOrNull() }
            ?: CatalogFile(1, null, CatalogCodec.DEFAULT_ATTRIBUTION, emptyList())
    }

    private suspend fun catalogNow(): List<CatalogWork> = catalogFile.await().works

    override val catalog: Flow<List<CatalogWork>> = flow { emit(catalogNow()) }

    override val attribution: Flow<String> = flow { emit(catalogFile.await().attribution) }

    private val feedback: Flow<List<DiscoveryFeedback>> =
        dao.observeAll().map { rows -> rows.mapNotNull { it.toDomain() } }.distinctUntilChanged()

    override val feedbackState: Flow<Map<String, DiscoveryAction>> = feedback.map { latestState(it) }.distinctUntilChanged()

    private data class Inputs(
        val catalog: List<CatalogWork>,
        val pieces: List<Piece>,
        val feedback: List<DiscoveryFeedback>,
        val level: Int?,
        val day: Long,
    )

    private val inputs: Flow<Inputs> = combine(
        catalog, repertoire.pieces, feedback, settings.settings.map { it.discoveryLevel }.distinctUntilChanged(), dayTicker(),
    ) { c, p, f, l, d -> Inputs(c, p, f, l, d) }
        .shareIn(scope, SharingStarted.WhileSubscribed(5_000), 1)

    private data class Model(val taste: TasteProfile, val ctx: DiscoveryContext, val catalog: List<CatalogWork>)

    private val model: Flow<Model> = inputs.map { buildModel(it) }
        .flowOn(Dispatchers.Default)
        .shareIn(scope, SharingStarted.WhileSubscribed(5_000), 1)

    override val taste: Flow<TasteProfile> = model.map { it.taste }.distinctUntilChanged()

    override val inRepertoire: Flow<Set<String>> = model.map { it.ctx.inRepertoire }.distinctUntilChanged()

    override fun shelf(shelf: DiscoveryShelf, limit: Int): Flow<List<WorkRecommendation>> =
        model.map { m -> MusicRecommender.shelf(shelf, m.catalog, m.taste, m.ctx, limit) }
            .flowOn(Dispatchers.Default)
            .distinctUntilChanged()

    private suspend fun currentModel(): Model = withContext(Dispatchers.Default) {
        buildModel(Inputs(catalogNow(), repertoire.getAllPieces(), dao.getAll().mapNotNull { it.toDomain() }, settings.current.discoveryLevel, time.today().toEpochDay()))
    }

    private fun buildModel(i: Inputs): Model {
        val known = i.catalog.mapTo(HashSet()) { DiscoveryText.composerKey(it.composer) }
        val taste = TasteProfiler.profile(i.pieces, i.feedback, time.now(), known, i.level)
        val ctx = DiscoveryContext(
            inRepertoire = matchRepertoire(i.pieces, i.catalog),
            feedback = latestState(i.feedback),
            seed = i.day,
            homeNationality = homeNationality(),
            repertoireEras = i.pieces.mapNotNull { it.era ?: Era.suggestFor(it.composer) }.toSet(),
        )
        return Model(taste, ctx, i.catalog)
    }

    // ---- search & details ----------------------------------------------------------------

    private val liveDetails = ConcurrentHashMap<String, CatalogWork>()

    override suspend fun search(filter: DiscoveryFilter, online: Boolean): DiscoverySearchResult {
        val m = currentModel()
        val local = withContext(Dispatchers.Default) { MusicRecommender.search(m.catalog, filter, m.taste, m.ctx) }
        val status = when {
            !online -> OnlineStatus.NOT_REQUESTED
            client == null || !settings.current.onlineCatalog -> OnlineStatus.DISABLED
            DiscoveryText.tokens(filter.query).isEmpty() -> OnlineStatus.NOT_REQUESTED
            else -> null
        }
        if (status != null) return DiscoverySearchResult(local, status, 0)
        val live = liveSearch(filter, m)
        return when (live) {
            is ImslpResult.Ok -> DiscoverySearchResult(local + live.value, OnlineStatus.OK, live.value.size)
            is ImslpResult.Failed -> DiscoverySearchResult(local, live.status, 0)
        }
    }

    private suspend fun liveSearch(filter: DiscoveryFilter, m: Model): ImslpResult<List<WorkRecommendation>> {
        val c = client ?: return ImslpResult.Failed(OnlineStatus.DISABLED)
        val organOnly = filter.instruments.isNotEmpty() && filter.instruments.all { it.organReady }
        val q = filter.query.trim() + if (organOnly && "organ" !in DiscoveryText.fold(filter.query)) " organ" else ""
        val hits = when (val r = c.search(q, 20)) {
            is ImslpResult.Ok -> r.value
            is ImslpResult.Failed -> return r
        }
        val catalogKeys = m.catalog.mapTo(HashSet()) { it.key }
        val titles = hits.workTitles.filter { it !in catalogKeys }.take(LIVE_DETAILS)
        if (titles.isEmpty()) return ImslpResult.Ok(emptyList(), true)
        val works = when (val r = details(titles)) {
            is ImslpResult.Ok -> r.value
            is ImslpResult.Failed -> return r
        }
        val recs = withContext(Dispatchers.Default) {
            works.filter { it.key !in catalogKeys && MusicRecommender.matchesFilter(it, filter) }
                .map { MusicRecommender.explain(it, m.taste, m.ctx) }
        }
        return ImslpResult.Ok(recs, false)
    }

    /** Live works for page titles, with their composers' dates — one request for all of them. */
    private suspend fun details(titles: List<String>): ImslpResult<List<CatalogWork>> {
        val cached = titles.mapNotNull { liveDetails[it] }
        val missing = titles.filter { !liveDetails.containsKey(it) }
        if (missing.isEmpty()) return ImslpResult.Ok(cached, true)
        val c = client ?: return ImslpResult.Failed(OnlineStatus.DISABLED)
        val composers = missing.mapNotNull { DiscoveryText.splitPageTitle(it).second }.distinct().map { "Category:$it" }
        val pages = when (val r = c.pages((missing + composers).take(50))) {
            is ImslpResult.Ok -> r.value
            is ImslpResult.Failed -> return r
        }
        val out = ArrayList<CatalogWork>()
        for (t in titles) {
            liveDetails[t]?.let { out += it; continue }
            val page = pages.page(t) ?: continue
            if (page.missing || page.wikitext == null) continue
            val composerName = DiscoveryText.splitPageTitle(page.title).second
            val composerPage = composerName?.let { pages.page("Category:$it") }
            val composer = composerPage?.let { ImslpParser.composer(it.title, it.wikitext) }
            val work = ImslpParser.toCatalogWork(page, composer)
            liveDetails[t] = work
            liveDetails[work.key] = work
            out += work
        }
        return ImslpResult.Ok(out, false)
    }

    override suspend fun details(work: CatalogWork): CatalogWork {
        if (work.source == WorkSource.CATALOG) return work
        liveDetails[work.key]?.let { return it }
        if (client == null || !settings.current.onlineCatalog) return work
        return when (val r = details(listOf(work.key))) {
            is ImslpResult.Ok -> r.value.firstOrNull() ?: work
            is ImslpResult.Failed -> work
        }
    }

    override suspend fun explain(work: CatalogWork): WorkRecommendation {
        val m = currentModel()
        return withContext(Dispatchers.Default) { MusicRecommender.explain(work, m.taste, m.ctx) }
    }

    override fun copyright(work: CatalogWork): CopyrightInfo = CopyrightRules.evaluate(work, time.today().year)

    // ---- learning & actions --------------------------------------------------------------

    override suspend fun record(work: CatalogWork, action: DiscoveryAction) {
        dao.insert(
            DiscoveryFeedback(
                workKey = work.key, composer = work.composer, era = work.era, genres = work.genres,
                instrumentation = work.instrumentation, action = action, timestamp = time.now(), popularity = work.popularity,
            ).toEntity(),
        )
        if (dao.count() > MAX_FEEDBACK + 200) dao.trim(MAX_FEEDBACK)
    }

    override suspend fun addToRepertoire(work: CatalogWork): Long {
        val pieces = repertoire.getAllPieces()
        val catalog = catalogNow()
        existingPieceFor(work, pieces, catalog)?.let { return it.id }
        val bars = (work.barsEstimate ?: ImslpParser.estimateBars(work.genres, work.movements, work.durationMinutes)).coerceIn(1, Piece.MAX_BARS)
        val id = repertoire.savePiece(
            PieceDraft(
                composer = work.composerDisplay,
                title = titleWithOpus(work),
                totalBars = bars,
                difficulty = work.difficulty.stars,
                startEpochDay = time.today().toEpochDay(),
                era = work.era,
                sourceUrl = work.imslpUrl,
            ),
        )
        record(work, DiscoveryAction.ADDED)
        return id
    }

    override suspend fun setLevel(level: Float?) {
        settings.update { it.copy(discoveryLevel = level?.roundToInt()?.coerceIn(1, 15)) }
    }

    override suspend fun resetTaste() {
        dao.deleteAll()
        liveDetails.clear()
    }

    // ---- helpers ---------------------------------------------------------------------------

    private fun dayTicker(): Flow<Long> = flow {
        while (true) {
            emit(time.today().toEpochDay())
            kotlinx.coroutines.delay(60_000)
        }
    }.distinctUntilChanged()

    companion object {
        /** How many live results get full details (one extra request in total). */
        const val LIVE_DETAILS = 10
        const val MAX_FEEDBACK = 2_000

        /** Latest LIKED / DISMISSED / ADDED per work (viewing or opening does not change the state). */
        fun latestState(feedback: List<DiscoveryFeedback>): Map<String, DiscoveryAction> {
            val out = HashMap<String, DiscoveryAction>()
            for (f in feedback.sortedBy { it.timestamp }) {
                if (f.action == DiscoveryAction.LIKED || f.action == DiscoveryAction.DISMISSED || f.action == DiscoveryAction.ADDED) out[f.workKey] = f.action
            }
            return out
        }

        fun titleWithOpus(work: CatalogWork): String {
            val opus = work.opus?.substringBefore(';')?.trim()?.takeIf { it.isNotEmpty() } ?: return work.title
            return if (DiscoveryText.fold(work.title).contains(DiscoveryText.fold(opus))) work.title else "${work.title}, $opus"
        }

        private val catalogNumber = Regex("\\b(bwv|buxwv|hwv|swwv|kv|k|op|opus|wq|h|d|s|fwv|rv|hob|woo|bc)\\.?\\s*([0-9][0-9a-z/:.-]*)")

        private fun catalogNumbers(text: String): Set<String> =
            catalogNumber.findAll(DiscoveryText.fold(text)).map { (if (it.groupValues[1] == "opus") "op" else it.groupValues[1]) + it.groupValues[2].trimEnd('.') }.toSet()

        private fun titleKey(text: String) = DiscoveryText.tokens(text).joinToString(" ")

        /** Does [piece] look like [work]? (score link, same title, or same catalogue number by the same composer) */
        fun matches(piece: Piece, work: CatalogWork, knownComposers: Set<String>): Boolean {
            if (piece.sourceUrl != null) {
                val linked = DiscoveryText.pageTitleFromUrl(piece.sourceUrl)
                if (linked == work.key || piece.sourceUrl == work.imslpUrl) return true
            }
            if (DiscoveryText.composerKeyMatching(piece.composer, knownComposers) != DiscoveryText.composerKey(work.composer)) return false
            val pt = titleKey(piece.fullTitle)
            if (pt == titleKey(work.title) || titleKey(piece.title) == titleKey(work.title) || pt == titleKey(titleWithOpus(work))) return true
            val numbers = catalogNumbers(work.title + " " + (work.opus ?: ""))
            return numbers.isNotEmpty() && catalogNumbers(piece.fullTitle).any { it in numbers }
        }

        fun matchRepertoire(pieces: List<Piece>, catalog: List<CatalogWork>): Set<String> {
            val out = HashSet<String>()
            val known = catalog.mapTo(HashSet()) { DiscoveryText.composerKey(it.composer) }
            for (p in pieces) DiscoveryText.pageTitleFromUrl(p.sourceUrl)?.let { out += it }
            for (w in catalog) if (w.key !in out && pieces.any { matches(it, w, known) }) out += w.key
            return out
        }

        fun existingPieceFor(work: CatalogWork, pieces: List<Piece>, catalog: List<CatalogWork>): Piece? {
            val known = catalog.mapTo(HashSet()) { DiscoveryText.composerKey(it.composer) }
            return pieces.firstOrNull { matches(it, work, known) }
        }
    }
}
