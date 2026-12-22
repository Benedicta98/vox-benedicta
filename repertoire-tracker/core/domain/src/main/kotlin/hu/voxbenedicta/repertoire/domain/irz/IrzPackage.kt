package hu.voxbenedicta.repertoire.domain.irz

import hu.voxbenedicta.repertoire.domain.model.Piece
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull

/**
 * The open exchange format for IRZ teaching material (see docs/IRZ_PACKAGE.md): plain JSON,
 * alone or in a ZIP next to its files. Any AI system, notation program or teacher can produce
 * it; the app depends on none of them. Reading is forgiving: unknown words fall back to
 * something sensible, and nothing is imported before the musician has seen the list.
 */
data class IrzPackage(
    val composer: String = "",
    val title: String = "",
    val bars: Int? = null,
    val source: String = "",
    val sections: List<PkgSection> = emptyList(),
    val levels: List<PkgLevel> = emptyList(),
    val materials: List<PkgMaterial> = emptyList(),
    val knowledge: List<PkgKnowledge> = emptyList(),
) {
    val isEmpty: Boolean get() = sections.isEmpty() && levels.isEmpty() && materials.isEmpty() && knowledge.isEmpty()
}

data class PkgSection(val name: String, val startBar: Int, val endBar: Int, val note: String = "")
data class PkgLevel(val ref: String, val name: String, val description: String = "", val bars: Int? = null, val original: Boolean = false)
data class PkgMaterial(
    val title: String,
    val role: MaterialRole,
    val format: MaterialFormat,
    val perspective: Perspective? = null,
    val levelRef: String? = null,
    /** Path inside the ZIP. */
    val file: String? = null,
    /** Inline text: a MusicXML document, an analysis, a task. */
    val content: String? = null,
    val base64: String? = null,
    val url: String? = null,
    val note: String = "",
)
data class PkgKnowledge(val type: KnowledgeType, val name: String, val pattern: String = "", val description: String = "", val startBar: Int? = null, val endBar: Int? = null)

class IrzPackageException(message: String) : Exception(message)

object IrzPackageCodec {
    const val FORMAT = "irz-package"
    const val VERSION = 1
    private val json = Json { isLenient = true; ignoreUnknownKeys = true }

    /** True if [text] looks like a package rather than any other JSON or prose. */
    fun looksLikePackage(text: String): Boolean = text.contains(FORMAT) || Regex("\"(levels|szintek|materials|anyagok)\"\\s*:").containsMatchIn(text)

    /** Reads a package from [text]; prose or a code fence around the JSON (as chat assistants answer) is ignored. */
    fun decode(text: String): IrzPackage {
        val start = text.indexOf('{')
        val end = text.lastIndexOf('}')
        if (start < 0 || end <= start) throw IrzPackageException("No package found in the text")
        val root = try {
            json.parseToJsonElement(text.substring(start, end + 1)) as? JsonObject
        } catch (e: Exception) {
            throw IrzPackageException("The package is not valid JSON: ${e.message?.lineSequence()?.first()?.take(160)}")
        } ?: throw IrzPackageException("The package is not a JSON object")
        root.int("version")?.let { if (it > VERSION) throw IrzPackageException("The package was made for a newer version ($it)") }
        val work = root["work"] as? JsonObject ?: root["mű"] as? JsonObject ?: JsonObject(emptyMap())
        val levels = root.list("levels", "szintek").mapIndexed { i, o ->
            PkgLevel(
                ref = o.str("id", "ref") ?: "${i + 1}", name = o.str("name", "név", "title") ?: "${i + 1}",
                description = o.str("description", "leírás").orEmpty(), bars = o.int("bars", "ütemek")?.takeIf { it in 1..Piece.MAX_BARS },
                original = o.bool("original", "eredeti") ?: false,
            )
        }.distinctBy { it.ref }
        val refs = levels.map { it.ref }.toSet()
        val materials = (root.list("materials", "anyagok") + root.list("tasks", "feladatok")).mapNotNull { o -> material(o, refs) }
        // Scores may also sit directly in a level.
        val inLevels = root.list("levels", "szintek").mapIndexedNotNull { i, o ->
            val content = o.str("musicxml", "score", "content") ?: return@mapIndexedNotNull null
            val l = levels.getOrNull(i) ?: return@mapIndexedNotNull null
            if (!content.contains('<')) return@mapIndexedNotNull null
            PkgMaterial(l.name, if (l.original) MaterialRole.ORIGINAL_SCORE else MaterialRole.LEVEL_SCORE, MaterialFormat.MUSICXML, levelRef = l.ref, content = content)
        }
        return IrzPackage(
            composer = work.str("composer", "szerző", "zeneszerző").orEmpty(),
            title = work.str("title", "cím").orEmpty(),
            bars = work.int("bars", "ütemek"),
            source = root.str("source", "forrás").orEmpty(),
            sections = root.list("sections", "szakaszok").mapNotNull { o ->
                val (a, b) = o.bars() ?: return@mapNotNull null
                PkgSection(o.str("name", "név", "title") ?: "${a + 1}–${b + 1}", a, b, o.str("note", "description", "megjegyzés").orEmpty())
            },
            levels = levels,
            materials = inLevels + materials,
            knowledge = root.list("knowledge", "tudáselemek").mapNotNull { o ->
                val name = o.str("name", "név", "title") ?: return@mapNotNull null
                val range = o.bars()
                PkgKnowledge(Classifier.knowledgeType(o.str("type", "típus").orEmpty() + " " + name), name, o.str("pattern", "képlet").orEmpty(), o.str("description", "leírás").orEmpty(), range?.first, range?.second)
            },
        )
    }

    private fun material(o: JsonObject, refs: Set<String>): PkgMaterial? {
        val content = o.str("content", "text", "tartalom", "musicxml")
        val file = o.str("file", "fájl")
        val url = o.str("url", "link")?.takeIf { it.startsWith("https://") || it.startsWith("http://") }
        val base64 = o.str("base64")
        if (content.isNullOrBlank() && file == null && url == null && base64 == null) return null
        val format = o.str("format", "formátum")?.let { f -> MaterialFormat.entries.firstOrNull { it.name.equals(f, true) } }
            ?: when {
                file != null -> MaterialFormat.ofFileName(file)
                content != null && Regex("<score-partwise|<score-timewise").containsMatchIn(content) -> MaterialFormat.MUSICXML
                content != null -> MaterialFormat.TEXT
                base64 != null -> MaterialFormat.OTHER
                else -> MaterialFormat.LINK
            }
        val title = o.str("title", "name", "cím", "név") ?: file?.substringAfterLast('/') ?: url ?: return null
        val perspective = o.str("perspective", "nézőpont")?.let { Classifier.perspective(it) }
        val level = o.str("level", "szint")?.takeIf { it in refs }
        val role = Classifier.role(o.str("role", "szerep").orEmpty()) ?: Classifier.role(title)
            ?: when {
                level != null && format.let { it.readable || it == MaterialFormat.PDF } -> MaterialRole.LEVEL_SCORE
                perspective == Perspective.COMPOSE -> MaterialRole.COMPOSITION_TASK
                perspective == Perspective.IMPROVISE -> MaterialRole.IMPROVISATION_MODEL
                perspective == Perspective.LISTEN -> MaterialRole.EAR_TRAINING
                format.timed -> MaterialRole.REFERENCE_RECORDING
                else -> MaterialRole.OTHER
            }
        return PkgMaterial(title, role, format, perspective, level, file, content, base64, url, o.str("note", "description", "megjegyzés").orEmpty())
    }

    // ---- forgiving JSON access ----

    private fun JsonObject.any(vararg keys: String): JsonElement? {
        for (k in keys) this[k]?.takeIf { it !is JsonNull }?.let { return it }
        return null
    }
    private fun JsonObject.str(vararg keys: String): String? = (any(*keys) as? JsonPrimitive)?.contentOrNull?.trim()?.takeIf { it.isNotEmpty() }
    private fun JsonObject.int(vararg keys: String): Int? = (any(*keys) as? JsonPrimitive)?.let { p -> p.doubleOrNull?.toInt() ?: p.contentOrNull?.trim()?.toIntOrNull() }
    private fun JsonObject.bool(vararg keys: String): Boolean? = (any(*keys) as? JsonPrimitive)?.booleanOrNull
    private fun JsonObject.list(vararg keys: String): List<JsonObject> = (any(*keys) as? JsonArray)?.mapNotNull { it as? JsonObject }.orEmpty()

    /** "from"/"to", or "bars": [9, 14] / "9-14" / 9 — 1-based in the file, 0-based here. */
    private fun JsonObject.bars(): Pair<Int, Int>? {
        val from = int("from", "start", "startBar", "tól")
        val pair = if (from != null) from to (int("to", "end", "endBar", "ig") ?: from) else when (val b = any("bars", "ütemek")) {
            is JsonArray -> b.mapNotNull { (it as? JsonPrimitive)?.doubleOrNull?.toInt() }.let { l -> if (l.isEmpty()) null else l.first() to l.last() }
            is JsonPrimitive -> Regex("\\d+").findAll(b.contentOrNull.orEmpty()).map { it.value.toIntOrNull() ?: 0 }.toList().let { l -> if (l.isEmpty()) null else l.first() to l.getOrElse(1) { l.first() } }
            else -> null
        } ?: return null
        val (a, b) = pair
        if (a < 1 || b < a || b > Piece.MAX_BARS) return null
        return a - 1 to b - 1
    }
}

/** Guesses what a file or a word means. The musician can always change the result. */
object Classifier {
    private fun norm(s: String): String = java.text.Normalizer.normalize(s.lowercase(), java.text.Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").replace('_', ' ').replace('-', ' ')

    fun role(text: String): MaterialRole? {
        MaterialRole.entries.firstOrNull { it.name.equals(text.trim(), true) }?.let { return it }
        val t = norm(text)
        fun has(vararg w: String) = w.any { t.contains(it) }
        return when {
            has("reduk", "reduct", "harmoniai vaz", "figured bass", "szamozott basszus") -> MaterialRole.HARMONIC_REDUCTION
            has("improvi", "rogton") -> MaterialRole.IMPROVISATION_MODEL
            has("kompozic", "zeneszerz", "composition", "composing", "irasfeladat", "harmonizal") -> MaterialRole.COMPOSITION_TASK
            has("hallas", "ear train", "eartrain", "solfe", "szolfe", "diktal", "dictat") -> MaterialRole.EAR_TRAINING
            has("interpret", "eloado", "eloadas", "performance guide", "ornament", "diszit") -> MaterialRole.INTERPRETATION_GUIDE
            has("elemz", "analys", "analiz", "formai") -> MaterialRole.ANALYSIS
            has("referenc", "reference") -> MaterialRole.REFERENCE_RECORDING
            has("sajat felvet", "my take", "own record", "felvetelem") -> MaterialRole.OWN_RECORDING
            level(text) != null -> MaterialRole.LEVEL_SCORE
            has("eredeti", "original", "urtext") -> MaterialRole.ORIGINAL_SCORE
            else -> null
        }
    }

    /** "3. szint.musicxml", "level_3", "L3 basszusvonal", "03-vaz" → 3 */
    fun level(name: String): Int? {
        val t = norm(name.substringBeforeLast('.', name))
        val m = Regex("(?:szint|level|lvl)\\s*0*(\\d{1,2})").find(t) ?: Regex("0*(\\d{1,2})\\s*\\.?\\s*(?:szint|level)").find(t) ?: Regex("(?:^|\\s)l0*(\\d{1,2})(?:\\s|$)").find(t)
        return m?.groupValues?.get(1)?.toIntOrNull()?.takeIf { it in 1..99 }
    }

    /** The role a plain file most probably has. */
    fun roleOfFile(name: String, format: MaterialFormat): MaterialRole = role(name.substringBeforeLast('.', name)) ?: when {
        format.timed -> MaterialRole.REFERENCE_RECORDING
        format.readable || format == MaterialFormat.PDF || format == MaterialFormat.IMAGE -> MaterialRole.ORIGINAL_SCORE
        format == MaterialFormat.TEXT -> MaterialRole.ANALYSIS
        else -> MaterialRole.OTHER
    }

    fun perspective(text: String): Perspective? {
        val t = norm(text)
        return when {
            t.contains("improv") || t.contains("rogton") -> Perspective.IMPROVISE
            t.contains("compos") || t.contains("komp") || t.contains("irom") || t.contains("zeneszerz") -> Perspective.COMPOSE
            t.contains("listen") || t.contains("hall") || t.contains("elemz") || t.contains("analy") || t.contains("ear") -> Perspective.LISTEN
            t.contains("play") || t.contains("jatsz") || t.contains("eload") || t.contains("perform") -> Perspective.PLAY
            else -> null
        }
    }

    fun knowledgeType(text: String): KnowledgeType {
        KnowledgeType.entries.firstOrNull { text.trim().startsWith(it.name, true) }?.let { return it }
        val t = norm(text)
        fun has(vararg w: String) = w.any { t.contains(it) }
        return when {
            has("szekvenc", "sequence") -> KnowledgeType.SEQUENCE
            has("kadenc", "cadence", "zarlat") -> KnowledgeType.CADENCE
            has("modul") -> KnowledgeType.MODULATION
            has("tema", "subject", "ellenszolam") -> KnowledgeType.FUGUE_SUBJECT
            has("ellenpont", "counterpoint", "kanon", "canon") -> KnowledgeType.COUNTERPOINT
            has("ritm", "rhythm") -> KnowledgeType.RHYTHM
            has("motiv", "motif") -> KnowledgeType.MOTIVIC
            has("forma", "form") -> KnowledgeType.FORM
            has("interpret", "artikul", "agogik", "eloado") -> KnowledgeType.INTERPRETATION
            has("technik", "techni", "ujjrend", "finger", "pedal") -> KnowledgeType.TECHNIQUE
            else -> KnowledgeType.HARMONIC_SCHEMA
        }
    }
}

/** A request the musician can give to any AI system to get a package back. */
object IrzPrompt {
    fun build(piece: Piece, sections: List<WorkSection>, levels: List<WorkLevel>, wish: String, hungarian: Boolean): String {
        val sec = sections.joinToString("\n") { "- ${it.name}: ${it.startBar + 1}–${it.endBar + 1}" }
        val lev = levels.sortedBy { it.position }.joinToString("\n") { "- ${it.name}${if (it.description.isBlank()) "" else ": ${it.description}"}" }
        val sample = """
{
  "format": "irz-package",
  "version": 1,
  "source": "…",
  "work": { "composer": "${esc(piece.composer)}", "title": "${esc(piece.fullTitle)}", "bars": ${piece.totalBars} },
  "sections": [ { "name": "…", "from": 1, "to": 8 } ],
  "levels": [ { "id": "L1", "name": "…", "description": "…" } ],
  "materials": [
    { "title": "…", "role": "LEVEL_SCORE", "level": "L1", "content": "<score-partwise>…</score-partwise>" },
    { "title": "…", "role": "ANALYSIS", "content": "…" }
  ],
  "knowledge": [ { "type": "SEQUENCE", "name": "…", "pattern": "…", "description": "…", "bars": [9, 14] } ]
}""".trim()
        val roles = MaterialRole.entries.filter { it != MaterialRole.OWN_RECORDING && it != MaterialRole.OTHER }.joinToString(", ") { it.name }
        val types = KnowledgeType.entries.joinToString(", ") { it.name }
        return if (hungarian) buildString {
            appendLine("Integrált Repertoáralapú Zenetanulási (IRZ) tananyagot kérek ehhez a műhöz:")
            appendLine("${piece.composer}: ${piece.fullTitle} – ${piece.totalBars} ütem.")
            if (sec.isNotEmpty()) { appendLine(); appendLine("Szakaszok (ütemszámmal):"); appendLine(sec) }
            if (lev.isNotEmpty()) { appendLine(); appendLine("Meglévő szintjeim:"); appendLine(lev) }
            if (wish.isNotBlank()) { appendLine(); appendLine("Amit most szeretnék: ${wish.trim()}") }
            appendLine()
            appendLine("Szempontok:")
            appendLine("- Négy nézőpont ugyanarról a zenéről: hangszeres játék, zeneszerzés és harmonizálás, improvizáció, hallás és elemzés.")
            appendLine("- A szintek száma a műhöz igazodjon; minden szint a teljes zenei folyamatot adja, az eredetivel azonos ütemszámmal.")
            appendLine("- Amiben nem vagy biztos (például egy ütem pontos tartalmában), azt írd meg a megjegyzésben, ne találd ki.")
            appendLine()
            appendLine("A választ egyetlen JSON objektumként add, pontosan ebben a formában (az ütemszámok 1-től indulnak):")
            appendLine(sample)
            appendLine("A \"role\" értéke lehet: $roles.")
            append("A \"type\" értéke lehet: $types.")
        } else buildString {
            appendLine("Please prepare Integrated Repertoire-based Music Learning (IRZ) material for this work:")
            appendLine("${piece.composer}: ${piece.fullTitle} – ${piece.totalBars} bars.")
            if (sec.isNotEmpty()) { appendLine(); appendLine("Sections (bar numbers):"); appendLine(sec) }
            if (lev.isNotEmpty()) { appendLine(); appendLine("The levels I already have:"); appendLine(lev) }
            if (wish.isNotBlank()) { appendLine(); appendLine("What I would like now: ${wish.trim()}") }
            appendLine()
            appendLine("Please keep in mind:")
            appendLine("- Four perspectives on the same music: playing, composing and harmonising, improvising, hearing and analysing.")
            appendLine("- Let the work decide how many levels there are; every level gives the whole musical course with the original's number of bars.")
            appendLine("- If you are unsure of something (the exact content of a bar, for example), say so in the note instead of inventing it.")
            appendLine()
            appendLine("Answer with a single JSON object in exactly this form (bar numbers start at 1):")
            appendLine(sample)
            appendLine("\"role\" can be: $roles.")
            append("\"type\" can be: $types.")
        }
    }

    private fun esc(s: String) = s.replace("\\", "\\\\").replace("\"", "\\\"")
}
