package hu.voxbenedicta.repertoire.domain.discovery

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.put

/** One hit of `list=search`. [redirectTo] is set when the hit is only a redirect page. */
data class ImslpSearchHit(val title: String, val redirectTo: String?, val snippet: String)

data class ImslpSearchPage(val hits: List<ImslpSearchHit>, val nextOffset: Int?) {
    /** Distinct work page titles (redirects resolved, non-work pages dropped), in rank order. */
    val workTitles: List<String>
        get() = hits.map { it.redirectTo ?: it.title }.filter { DiscoveryText.splitPageTitle(it).second != null }.distinct()
}

/** One page of `prop=revisions|categories`. */
data class ImslpPage(
    val pageId: Long?,
    val title: String,
    val wikitext: String?,
    val categories: List<String>,
    val missing: Boolean = false,
)

data class ImslpPages(
    val pages: List<ImslpPage>,
    /** Requested title → final title (normalisation and redirects applied). */
    val resolved: Map<String, String>,
    /** Continuation parameters (e.g. clcontinue), empty when complete. */
    val continuation: Map<String, String>,
) {
    fun page(requested: String): ImslpPage? {
        val final = resolve(requested)
        return pages.firstOrNull { it.title == final }
    }

    fun resolve(requested: String): String {
        var t = requested.replace('_', ' ')
        repeat(3) { t = resolved[t] ?: return t }
        return t
    }
}

/** The *****WORK INFO***** section of a work page, plus the score licences. */
data class ImslpWorkInfo(
    val fields: Map<String, String>,
    val workTitle: String?,
    val alternativeTitle: String?,
    val opus: String?,
    val movements: Int?,
    /** Sum of "(N bars)" annotations of the movements, when every movement has one. */
    val bars: Int?,
    val year: String?,
    val firstPublished: Int?,
    val style: String?,
    val instrumentation: String?,
    val instrumentationDetail: String?,
    val tags: List<String>,
    val durationMinutes: Int?,
    val licenses: List<String>,
    val key: String?,
)

data class ImslpComposer(
    val name: String,
    val born: Int?,
    val died: Int?,
    val nationality: String?,
    val timePeriod: String?,
)

/**
 * Parses IMSLP's MediaWiki api.php JSON (MediaWiki 1.18: pages keyed by id, wikitext in
 * revisions[0]["*"], continuation in "query-continue") and IMSLP's page templates.
 */
object ImslpParser {
    private val json = Json { ignoreUnknownKeys = true; isLenient = true }
    private val tags = Regex("<[^>]+>")

    // ---- api.php -------------------------------------------------------------------------

    fun parseSearch(text: String): ImslpSearchPage {
        val root = json.parseToJsonElement(text) as? JsonObject ?: return ImslpSearchPage(emptyList(), null)
        val hits = (root.obj("query")?.get("search") as? JsonArray).orEmpty().mapNotNull { el ->
            val o = el as? JsonObject ?: return@mapNotNull null
            if ((o["ns"] as? JsonPrimitive)?.intOrNull?.let { it != 0 } == true) return@mapNotNull null
            val title = o.str("title") ?: return@mapNotNull null
            val snippet = unescape(tags.replace(o.str("snippet") ?: "", ""))
            val redirect = Regex("#REDIRECT\\s*\\[\\[([^\\]|]+)").find(snippet)?.groupValues?.get(1)?.trim()?.replace('_', ' ')
            ImslpSearchHit(title, redirect, snippet)
        }
        val next = root.obj("query-continue")?.obj("search")?.let { (it["sroffset"] as? JsonPrimitive)?.contentOrNull?.toIntOrNull() }
            ?: root.obj("continue")?.let { (it["sroffset"] as? JsonPrimitive)?.contentOrNull?.toIntOrNull() }
        return ImslpSearchPage(hits, next)
    }

    fun parsePages(text: String): ImslpPages {
        val root = json.parseToJsonElement(text) as? JsonObject ?: return ImslpPages(emptyList(), emptyMap(), emptyMap())
        val query = root.obj("query")
        val resolved = LinkedHashMap<String, String>()
        for (k in listOf("normalized", "redirects")) {
            (query?.get(k) as? JsonArray).orEmpty().forEach { el ->
                val o = el as? JsonObject ?: return@forEach
                val from = o.str("from"); val to = o.str("to")
                if (from != null && to != null) resolved[from.replace('_', ' ')] = to
            }
        }
        val pagesEl = query?.get("pages")
        val pageObjs: List<JsonObject> = when (pagesEl) {
            is JsonObject -> pagesEl.values.mapNotNull { it as? JsonObject }
            is JsonArray -> pagesEl.mapNotNull { it as? JsonObject }
            else -> emptyList()
        }
        val pages = pageObjs.mapNotNull { p ->
            val title = p.str("title") ?: return@mapNotNull null
            val rev = (p["revisions"] as? JsonArray)?.firstOrNull() as? JsonObject
            val content = rev?.str("*") ?: (rev?.obj("slots")?.obj("main")?.str("*")) ?: rev?.str("content")
            val cats = (p["categories"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonObject)?.str("title")?.removePrefix("Category:") }
            ImslpPage(
                pageId = (p["pageid"] as? JsonPrimitive)?.contentOrNull?.toLongOrNull(),
                title = title,
                wikitext = content,
                categories = cats,
                missing = p.containsKey("missing") || p.containsKey("invalid"),
            )
        }
        val cont = LinkedHashMap<String, String>()
        root.obj("query-continue")?.values?.forEach { v ->
            (v as? JsonObject)?.forEach { (k, x) -> (x as? JsonPrimitive)?.contentOrNull?.let { cont[k] = it } }
        }
        root.obj("continue")?.forEach { (k, x) -> (x as? JsonPrimitive)?.contentOrNull?.let { if (k != "continue") cont[k] = it } }
        return ImslpPages(pages, resolved, cont)
    }

    /**
     * The same response with each page's wikitext cut down to what the app reads (work info,
     * licences, composer data) — keeps the on-device cache small (work pages can be 100 kB).
     */
    fun compactPagesResponse(text: String): String {
        val parsed = parsePages(text)
        val out = buildJsonObject {
            put("query", buildJsonObject {
                put("redirects", buildJsonArray {
                    parsed.resolved.forEach { (from, to) -> add(buildJsonObject { put("from", from); put("to", to) }) }
                })
                put("pages", buildJsonObject {
                    parsed.pages.forEachIndexed { i, p ->
                        put((p.pageId ?: -(i + 1L)).toString(), buildJsonObject {
                            p.pageId?.let { put("pageid", it) }
                            put("title", p.title)
                            if (p.missing) put("missing", "")
                            p.wikitext?.let { w -> put("revisions", buildJsonArray { add(buildJsonObject { put("*", compactWikitext(w)) }) }) }
                            put("categories", buildJsonArray { p.categories.forEach { c -> add(buildJsonObject { put("title", "Category:$c") }) } })
                        })
                    }
                })
            })
        }
        return json.encodeToString(JsonObject.serializer(), out)
    }

    /** Keeps the WORK INFO block, the licence lines and composer template fields. */
    fun compactWikitext(w: String): String {
        val sb = StringBuilder()
        val info = w.indexOf("*****WORK INFO*****")
        Regex("\\|Copyright=([^\\n|]*)").findAll(w).map { it.groupValues[1].trim() }.filter { it.isNotEmpty() }.distinct()
            .forEach { sb.append("|Copyright=").append(it).append('\n') }
        if (info >= 0) {
            val end = w.indexOf("*****COMMENTS*****", info).takeIf { it > 0 } ?: w.indexOf("*****END", info).takeIf { it > 0 } ?: w.length
            sb.append("| ").append(w, info, end).append('\n')
        } else if ("Born Year" in w || "Died Year" in w || "Time Period" in w) {
            sb.append(w.take(4000))
        }
        return sb.toString()
    }

    // ---- page templates ------------------------------------------------------------------

    /** Template fields "|Name=value" (value up to the next field line), from [section] of [wikitext]. */
    fun fields(section: String): Map<String, String> {
        val out = LinkedHashMap<String, String>()
        var currentKey: String? = null
        val value = StringBuilder()
        fun flush() {
            currentKey?.let { k -> if (k !in out) out[k] = value.toString().trim() }
            value.setLength(0)
        }
        for (line in section.lines()) {
            val m = Regex("^\\|([A-Za-z][A-Za-z0-9 ./&'()-]*?)=(.*)$").find(line.trimEnd())
            if (m != null) {
                flush()
                currentKey = m.groupValues[1].trim()
                value.append(m.groupValues[2])
            } else if (currentKey != null) {
                value.append('\n').append(line)
            }
        }
        flush()
        return out
    }

    fun workInfo(wikitext: String): ImslpWorkInfo {
        val start = wikitext.indexOf("*****WORK INFO*****")
        val section = if (start >= 0) {
            val end = wikitext.indexOf("*****COMMENTS*****", start).takeIf { it > 0 } ?: wikitext.indexOf("*****END", start).takeIf { it > 0 } ?: wikitext.length
            wikitext.substring(start, end)
        } else ""
        val f = fields(section)
        fun v(k: String) = f[k]?.let { clean(it) }?.takeIf { it.isNotBlank() }
        val movementsText = f["Number of Movements/Sections"].orEmpty()
        val header = f["Movements Header"].orEmpty()
        val movements = Regex("^\\s*(\\d{1,3})").find(clean(header))?.groupValues?.get(1)?.toIntOrNull()
            ?: Regex("^\\s*(\\d{1,3})").find(clean(movementsText))?.groupValues?.get(1)?.toIntOrNull()
            ?: movementsText.lines().count { it.trimStart().startsWith("#") || it.contains("#subitem") }.takeIf { it > 0 }
        val barParts = Regex("\\((\\d{1,4}) bars?\\)").findAll(movementsText).map { it.groupValues[1].toInt() }.toList()
        val bars = barParts.takeIf { it.isNotEmpty() && (movements == null || it.size >= movements) }?.sum()
        val licenses = Regex("\\|Copyright=([^\\n|]*)").findAll(wikitext).map { it.groupValues[1].trim() }
            .filter { it.isNotEmpty() }.distinct().sortedWith(compareBy({ if (it.startsWith("Public Domain")) 0 else 1 }, { it }))
            .toList()
        return ImslpWorkInfo(
            fields = f,
            workTitle = v("Work Title"),
            alternativeTitle = v("Alternative Title"),
            opus = v("Opus/Catalogue Number"),
            movements = movements,
            bars = bars,
            year = v("Year/Date of Composition"),
            firstPublished = CopyrightRules.firstYear(v("Year of First Publication")),
            style = v("Piece Style"),
            instrumentation = v("Instrumentation"),
            instrumentationDetail = v("InstrDetail"),
            tags = v("Tags")?.split(';')?.map { it.trim() }?.filter { it.isNotEmpty() } ?: emptyList(),
            durationMinutes = v("Average Duration")?.let(::minutes),
            licenses = licenses.map { it.trim() }.distinct(),
            key = v("Key"),
        )
    }

    /** Composer category page ({{#imslpcomposer:…}} or {{#fte:person …}}). */
    fun composer(name: String, wikitext: String?): ImslpComposer {
        val f = fields(wikitext.orEmpty().replace(Regex("\\|(?=[A-Z][A-Za-z ]+=)"), "\n|"))
        fun year(k: String) = f[k]?.let { Regex("-?\\d{3,4}").find(clean(it))?.value?.toIntOrNull() }
        return ImslpComposer(
            name = name.removePrefix("Category:"),
            born = year("Born Year"),
            died = year("Died Year"),
            nationality = f["Nationality"]?.let { clean(it) }?.takeIf { it.isNotBlank() },
            timePeriod = f["Time Period"]?.let { clean(it) }?.takeIf { it.isNotBlank() },
        )
    }

    /** Builds a [CatalogWork] for a live page; everything IMSLP does not say is estimated. */
    fun toCatalogWork(page: ImslpPage, composer: ImslpComposer? = null): CatalogWork {
        val (pageTitleOnly, composerFromTitle) = DiscoveryText.splitPageTitle(page.title)
        val info = page.wikitext?.let { workInfo(it) }
        val cats = page.categories
        val composerName = composerFromTitle ?: composer?.name ?: ""
        val title = pageTitleOnly
        val instrText = listOfNotNull(info?.instrumentation, info?.instrumentationDetail).joinToString(", ")
        val instrumentation = InstrumentationClassifier.classify(instrText, cats)
        val era = EraGuess.fromStyle(info?.style)
            ?: cats.firstNotNullOfOrNull { c -> EraGuess.fromStyle(c.removeSuffix(" style")).takeIf { c.endsWith(" style") } }
            ?: EraGuess.fromStyle(composer?.timePeriod)
            ?: EraGuess.fromYear(CopyrightRules.firstYear(info?.year))
        val genreCats = cats.filter { c -> !c.startsWith("For ") && !c.contains('/') && !c.startsWith("Scores") && !c.startsWith("Pages") && !c.startsWith("Recordings") && !c.startsWith("Works ") && !c.startsWith("Manuscripts") && !c.startsWith("Composers") && c != composerName }
        val genres = GenreGuesser.from(info?.workTitle ?: title, genreCats, info?.tags.orEmpty()).ifEmpty { setOf(Genre.OTHER) }
        val difficulty = DifficultyEstimator.estimate(title, genres, era, instrumentation, info?.movements, info?.durationMinutes)
        val transcription = TranscriptionEstimator.assess(instrumentation, genres, era, "$title $instrText ${info?.tags.orEmpty().joinToString(" ")}", cats)
        return CatalogWork(
            key = page.title,
            title = title,
            composer = composerName,
            born = composer?.born,
            died = composer?.died,
            nationality = composer?.nationality,
            era = era,
            year = info?.year,
            opus = info?.opus,
            instrumentation = instrumentation,
            instrumentationText = instrText,
            genres = genres,
            difficulty = difficulty,
            durationMinutes = info?.durationMinutes,
            barsEstimate = info?.bars ?: estimateBars(genres, info?.movements, info?.durationMinutes),
            popularity = PopularityEstimator.guess(cats),
            transcription = transcription,
            tags = info?.tags.orEmpty().filter { it.length > 3 },
            source = WorkSource.IMSLP_LIVE,
            movements = info?.movements,
            firstPublished = info?.firstPublished,
            scoreLicenses = info?.licenses.orEmpty(),
            popularityEstimated = true,
        )
    }

    /** A rough bar count (adjustable after adding): ~16 bars per minute, or by genre. */
    fun estimateBars(genres: Set<Genre>, movements: Int?, durationMinutes: Int?): Int {
        if (durationMinutes != null && durationMinutes > 0) return (durationMinutes * 16).coerceIn(16, 1200)
        val perMovement = when {
            Genre.CHORALE_PRELUDE in genres || Genre.HYMN in genres || Genre.CHORALE_SETTING in genres -> 30
            Genre.PRELUDE_FUGUE in genres -> 140
            Genre.TOCCATA in genres || Genre.PASSACAGLIA in genres || Genre.FANTASIA in genres -> 120
            Genre.SONATA in genres || Genre.SYMPHONY in genres || Genre.SUITE in genres -> 90
            Genre.TRIO_SONATA in genres -> 100
            else -> 80
        }
        return (perMovement * (movements ?: 1).coerceIn(1, 12)).coerceIn(16, 1200)
    }

    // ---- text ------------------------------------------------------------------------------

    /** Strips wiki markup: templates, links, bold/italic, HTML. */
    fun clean(raw: String): String {
        var s = raw
        s = Regex("\\{\\{K\\|([^}|]*)\\}\\}").replace(s) { it.groupValues[1] }
        s = Regex("\\{\\{[Kk]ey\\|([^}|]*)\\}\\}").replace(s) { it.groupValues[1] }
        repeat(3) { s = Regex("\\{\\{[^{}]*\\}\\}").replace(s, "") }
        s = Regex("\\[\\[(?:[^\\]|]*\\|)?([^\\]]*)\\]\\]").replace(s) { it.groupValues[1] }
        s = Regex("\\[https?://\\S+\\s*([^\\]]*)\\]").replace(s) { it.groupValues[1] }
        s = s.replace("'''", "").replace("''", "")
        s = tags.replace(s, " ")
        return unescape(s).replace(Regex("[ \\t]+"), " ").trim()
    }

    private fun minutes(text: String): Int? {
        val t = text.lowercase()
        Regex("(\\d{1,3}):(\\d{2})").find(t)?.let { return it.groupValues[1].toInt() + if (it.groupValues[2].toInt() >= 30) 1 else 0 }
        Regex("(\\d{1,3})\\s*(min|minutes|')").find(t)?.let { return it.groupValues[1].toInt() }
        return Regex("^(\\d{1,3})$").find(t.trim())?.groupValues?.get(1)?.toInt()
    }

    private fun unescape(s: String) = s.replace("&amp;", "&").replace("&quot;", "\"").replace("&#039;", "'").replace("&lt;", "<").replace("&gt;", ">").replace("&nbsp;", " ")

    private fun JsonObject.obj(k: String): JsonObject? = this[k] as? JsonObject
    private fun JsonObject.str(k: String): String? = (this[k] as? JsonPrimitive)?.contentOrNull
}
