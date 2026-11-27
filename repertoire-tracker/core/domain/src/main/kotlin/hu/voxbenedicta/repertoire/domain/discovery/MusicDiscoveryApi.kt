package hu.voxbenedicta.repertoire.domain.discovery

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOf

/**
 * Everything the Music Discovery screens need — the seam between the UI and the engine.
 * Implemented in core/data (bundled catalog + IMSLP client + learning); faked in UI tests.
 */
interface MusicDiscoveryApi {
    /** The bundled, curated catalog. */
    val catalog: Flow<List<CatalogWork>>

    /** The learned taste (transparent; shown in "Your musical compass"). */
    val taste: Flow<TasteProfile>

    /** Latest LIKED / DISMISSED / ADDED state per work key. */
    val feedbackState: Flow<Map<String, DiscoveryAction>>

    /** Catalog keys (or live IMSLP page titles) already in the repertoire. */
    val inRepertoire: Flow<Set<String>>

    /** Ranked recommendations for one shelf; refreshes when the taste or the repertoire changes. */
    fun shelf(shelf: DiscoveryShelf, limit: Int = 12): Flow<List<WorkRecommendation>>

    /**
     * Searches the catalog, and IMSLP itself when [online] is true and the user allows it
     * (settings.onlineCatalog). Live results are marked [WorkSource.IMSLP_LIVE].
     */
    suspend fun search(filter: DiscoveryFilter, online: Boolean): DiscoverySearchResult

    /** Fills in a live result (work info from IMSLP, estimates for the rest). Cached. */
    suspend fun details(work: CatalogWork): CatalogWork

    /** Why this work for this musician (works for any work, not only shelf items). */
    suspend fun explain(work: CatalogWork): WorkRecommendation

    /** Composer-based public-domain indication per region (editions may differ). */
    fun copyright(work: CatalogWork): CopyrightInfo

    /** Learns from what the musician does. */
    suspend fun record(work: CatalogWork, action: DiscoveryAction)

    /** Adds the work to the repertoire (title, composer, era, stars, bars, IMSLP link); returns the piece id. */
    suspend fun addToRepertoire(work: CatalogWork): Long

    /** Pins the technical level (1–15); null = learn it from the repertoire. */
    suspend fun setLevel(level: Float?)

    /** Forgets everything learned from feedback. */
    suspend fun resetTaste()

    /** Attribution line of the bundled catalog (IMSLP, CC BY-SA 4.0; estimates marked). */
    val attribution: Flow<String> get() = flowOf(CatalogCodec.DEFAULT_ATTRIBUTION)
}

enum class OnlineStatus { NOT_REQUESTED, DISABLED, OK, OFFLINE, RATE_LIMITED, ERROR }

data class DiscoverySearchResult(
    val results: List<WorkRecommendation>,
    val online: OnlineStatus = OnlineStatus.NOT_REQUESTED,
    /** How many results came from IMSLP live. */
    val liveCount: Int = 0,
)

/** Placeholder until the engine is wired in; also handy in previews. */
object UnavailableMusicDiscovery : MusicDiscoveryApi {
    override val catalog: Flow<List<CatalogWork>> = flowOf(emptyList())
    override val taste: Flow<TasteProfile> = flowOf(TasteProfile())
    override val feedbackState: Flow<Map<String, DiscoveryAction>> = flowOf(emptyMap())
    override val inRepertoire: Flow<Set<String>> = flowOf(emptySet())
    override fun shelf(shelf: DiscoveryShelf, limit: Int): Flow<List<WorkRecommendation>> = flowOf(emptyList())
    override suspend fun search(filter: DiscoveryFilter, online: Boolean) = DiscoverySearchResult(emptyList(), OnlineStatus.DISABLED)
    override suspend fun details(work: CatalogWork) = work
    override suspend fun explain(work: CatalogWork) = WorkRecommendation(work, 0.0, emptyList())
    override fun copyright(work: CatalogWork) = CopyrightInfo(CopyrightStatus.UNKNOWN, CopyrightStatus.UNKNOWN, CopyrightStatus.UNKNOWN, work.died)
    override suspend fun record(work: CatalogWork, action: DiscoveryAction) {}
    override suspend fun addToRepertoire(work: CatalogWork): Long = -1
    override suspend fun setLevel(level: Float?) {}
    override suspend fun resetTaste() {}
}
