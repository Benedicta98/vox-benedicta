package hu.voxbenedicta.repertoire.domain.discovery

import hu.voxbenedicta.repertoire.domain.engage.Era
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put

/** The bundled catalog file (assets/catalog/works.json). */
data class CatalogFile(
    val version: Int,
    val generated: String?,
    val attribution: String,
    val works: List<CatalogWork>,
    /** Entries that could not be read (missing key/title/composer). */
    val skipped: Int = 0,
)

/**
 * Reads and writes the catalog JSON (schema in DiscoveryModels.kt). Reading is tolerant:
 * unknown enum values fall back (instrument → OTHER, genre → OTHER, era → null, popularity →
 * KNOWN), numbers may be quoted, missing difficulty is estimated (and marked as such).
 */
object CatalogCodec {
    const val DEFAULT_ATTRIBUTION =
        "Work data: IMSLP (imslp.org), CC BY-SA 4.0. Difficulty levels marked as community levels come from the IMSLP " +
            "Difficulty Project; every other difficulty, transcription, popularity and length value is an estimate."

    private val json = Json { ignoreUnknownKeys = true; isLenient = true; prettyPrint = false }

    fun decode(text: String): CatalogFile {
        val root = json.parseToJsonElement(text)
        val obj = root as? JsonObject
        val arr = (obj?.get("works") as? JsonArray) ?: (root as? JsonArray) ?: JsonArray(emptyList())
        var skipped = 0
        val works = arr.mapNotNull { el -> (el as? JsonObject)?.let(::work).also { if (it == null) skipped++ } }
        // One entry per key (the first wins).
        val seen = HashSet<String>()
        val unique = works.filter { seen.add(it.key) }
        return CatalogFile(
            version = obj?.int("version") ?: 1,
            generated = obj?.str("generated"),
            attribution = obj?.str("attribution")?.takeIf { it.isNotBlank() } ?: DEFAULT_ATTRIBUTION,
            works = unique,
            skipped = skipped + (works.size - unique.size),
        )
    }

    fun decodeWorks(text: String): List<CatalogWork> = decode(text).works

    fun encode(file: CatalogFile): String = json.encodeToString(JsonObject.serializer(), buildJsonObject {
        put("version", file.version)
        file.generated?.let { put("generated", it) }
        put("attribution", file.attribution)
        put("works", buildJsonArray { file.works.forEach { add(encodeWork(it)) } })
    })

    fun encodeWork(w: CatalogWork): JsonObject = buildJsonObject {
        put("key", w.key); put("title", w.title); put("composer", w.composer)
        w.born?.let { put("born", it) }; w.died?.let { put("died", it) }
        w.nationality?.let { put("nationality", it) }
        w.era?.let { put("era", it.name) }
        w.year?.let { put("year", it) }; w.opus?.let { put("opus", it) }
        put("instrumentation", w.instrumentation.name); put("instrumentationText", w.instrumentationText)
        put("genres", buildJsonArray { w.genres.forEach { add(JsonPrimitive(it.name)) } })
        put("difficulty", buildJsonObject {
            put("level", w.difficulty.level); put("source", w.difficulty.source.name); put("votes", w.difficulty.votes)
            if (w.difficulty.spread > 0f) put("spread", w.difficulty.spread)
        })
        w.durationMinutes?.let { put("durationMinutes", it) }
        w.barsEstimate?.let { put("barsEstimate", it) }
        put("popularity", w.popularity.name)
        if (w.popularityEstimated) put("popularityEstimated", true)
        val tr = w.transcription
        put("transcription", if (tr == null) JsonNull else buildJsonObject {
            put("feasibility", tr.feasibility.name)
            put("reasons", buildJsonArray { tr.reasons.forEach { add(JsonPrimitive(it.name)) } })
            put("approaches", buildJsonArray { tr.approaches.forEach { add(JsonPrimitive(it.name)) } })
            put("estimated", tr.estimated)
            put("existingOrganArrangement", tr.existingOrganArrangement)
        })
        put("tags", buildJsonArray { w.tags.forEach { add(JsonPrimitive(it)) } })
        w.movements?.let { put("movements", it) }
        w.firstPublished?.let { put("firstPublished", it) }
        if (w.scoreLicenses.isNotEmpty()) put("scoreLicenses", buildJsonArray { w.scoreLicenses.forEach { add(JsonPrimitive(it)) } })
        if (w.source != WorkSource.CATALOG) put("source", w.source.name)
    }

    /** One work, or null when it lacks the essentials. */
    fun work(o: JsonObject): CatalogWork? {
        val key = o.str("key")?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        val split = DiscoveryText.splitPageTitle(key)
        val title = o.str("title")?.trim()?.takeIf { it.isNotEmpty() } ?: split.first
        val composer = o.str("composer")?.trim()?.takeIf { it.isNotEmpty() } ?: split.second ?: return null
        val instrumentation = enumOr(o.str("instrumentation"), Instrumentation.OTHER)
        val era = o.str("era")?.let { name -> Era.entries.firstOrNull { it.name.equals(name.trim(), true) } }
        val genres = o.strings("genres").map { enumOr(it, Genre.OTHER) }.toCollection(LinkedHashSet())
        val movements = o.int("movements")
        val duration = o.int("durationMinutes")
        val difficulty = difficulty(o["difficulty"]) ?: DifficultyEstimator.estimate(title, genres, era, instrumentation, movements, duration)
        val transcription = (o["transcription"] as? JsonObject)?.let { t ->
            val existing = t.bool("existingOrganArrangement") ?: false
            TranscriptionAssessment(
                feasibility = enumOr(t.str("feasibility"), Feasibility.MEDIUM),
                reasons = t.strings("reasons").mapNotNull { enumOrNull<TranscriptionReason>(it) }.distinct(),
                approaches = t.strings("approaches").mapNotNull { enumOrNull<TranscriptionApproach>(it) }.distinct(),
                estimated = t.bool("estimated") ?: !existing,
                existingOrganArrangement = existing,
            )
        } ?: if (!instrumentation.organReady && o["transcription"] !is JsonNull) {
            // A non-organ work without an assessment gets an (estimated) one.
            TranscriptionEstimator.assess(instrumentation, genres, era, title + " " + (o.str("instrumentationText") ?: ""))
        } else null
        return CatalogWork(
            key = key,
            title = title,
            composer = composer,
            born = o.int("born"),
            died = o.int("died"),
            nationality = o.str("nationality")?.takeIf { it.isNotBlank() },
            era = era,
            year = o.str("year")?.takeIf { it.isNotBlank() },
            opus = o.str("opus")?.takeIf { it.isNotBlank() },
            instrumentation = instrumentation,
            instrumentationText = o.str("instrumentationText") ?: "",
            genres = genres,
            difficulty = difficulty,
            durationMinutes = duration,
            barsEstimate = o.int("barsEstimate")?.takeIf { it > 0 },
            popularity = enumOr(o.str("popularity"), Popularity.KNOWN),
            transcription = if (instrumentation.organReady) null else transcription,
            tags = o.strings("tags"),
            source = enumOr(o.str("source"), WorkSource.CATALOG),
            movements = movements,
            firstPublished = o.int("firstPublished"),
            scoreLicenses = o.strings("scoreLicenses"),
            popularityEstimated = o.bool("popularityEstimated") ?: false,
        )
    }

    private fun difficulty(el: JsonElement?): Difficulty? = when (el) {
        is JsonPrimitive -> el.floatOrNull()?.let { Difficulty(it.coerceIn(1f, 15f), DifficultySource.CURATED_ESTIMATE) }
        is JsonObject -> el.float("level")?.let { level ->
            Difficulty(
                level = level.coerceIn(1f, 15f),
                source = enumOr(el.str("source"), DifficultySource.CURATED_ESTIMATE),
                votes = el.int("votes") ?: 0,
                spread = el.float("spread") ?: 0f,
            )
        }
        else -> null
    }

    // ---- tolerant JSON helpers ---------------------------------------------------------

    private fun JsonPrimitive.floatOrNull(): Float? = doubleOrNull?.toFloat() ?: contentOrNull?.trim()?.toFloatOrNull()
    private fun JsonObject.str(k: String): String? = (this[k] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.contentOrNull
    private fun JsonObject.int(k: String): Int? = (this[k] as? JsonPrimitive)?.let { it.intOrNull ?: it.floatOrNull()?.toInt() ?: it.contentOrNull?.trim()?.toIntOrNull() }
    private fun JsonObject.float(k: String): Float? = (this[k] as? JsonPrimitive)?.floatOrNull()
    private fun JsonObject.bool(k: String): Boolean? = (this[k] as? JsonPrimitive)?.contentOrNull?.lowercase()?.let { if (it == "true") true else if (it == "false") false else null }
    private fun JsonObject.strings(k: String): List<String> = when (val v = this[k]) {
        is JsonArray -> v.mapNotNull { (it as? JsonPrimitive)?.contentOrNull?.trim()?.takeIf { s -> s.isNotEmpty() } }
        is JsonPrimitive -> v.contentOrNull?.split(';', ',')?.map { it.trim() }?.filter { it.isNotEmpty() } ?: emptyList()
        else -> emptyList()
    }

    private inline fun <reified E : Enum<E>> enumOrNull(name: String?): E? =
        name?.trim()?.let { n -> enumValues<E>().firstOrNull { it.name.equals(n, ignoreCase = true) } }

    private inline fun <reified E : Enum<E>> enumOr(name: String?, fallback: E): E = enumOrNull<E>(name) ?: fallback

    @Suppress("unused")
    private fun JsonElement.objOrNull(): JsonObject? = runCatching { jsonObject }.getOrNull()

    @Suppress("unused")
    private fun JsonElement.arrOrNull(): JsonArray? = runCatching { jsonArray }.getOrNull()
}
