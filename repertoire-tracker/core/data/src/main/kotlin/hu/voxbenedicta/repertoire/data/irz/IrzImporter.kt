package hu.voxbenedicta.repertoire.data.irz

import android.net.Uri
import android.util.Base64
import hu.voxbenedicta.repertoire.domain.irz.Classifier
import hu.voxbenedicta.repertoire.domain.irz.IrzPackage
import hu.voxbenedicta.repertoire.domain.irz.IrzPackageCodec
import hu.voxbenedicta.repertoire.domain.irz.IrzPackageException
import hu.voxbenedicta.repertoire.domain.irz.Knowledge
import hu.voxbenedicta.repertoire.domain.irz.KnowledgeLink
import hu.voxbenedicta.repertoire.domain.irz.LinkRole
import hu.voxbenedicta.repertoire.domain.irz.Material
import hu.voxbenedicta.repertoire.domain.irz.MaterialFormat
import hu.voxbenedicta.repertoire.domain.irz.MaterialRole
import hu.voxbenedicta.repertoire.domain.irz.Perspective
import hu.voxbenedicta.repertoire.domain.irz.PkgKnowledge
import hu.voxbenedicta.repertoire.domain.irz.PkgMaterial
import hu.voxbenedicta.repertoire.domain.irz.PkgSection
import hu.voxbenedicta.repertoire.domain.irz.WorkLevel
import hu.voxbenedicta.repertoire.domain.irz.WorkSection
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.InputStream
import java.util.zip.ZipInputStream

data class PlanLevel(val ref: String, val name: String, val description: String = "", val bars: Int? = null, val existingId: Long? = null)

data class PlanMaterial(
    val title: String,
    val role: MaterialRole,
    val format: MaterialFormat,
    val perspective: Perspective? = null,
    val levelRef: String? = null,
    val file: StoredFile? = null,
    val url: String? = null,
    val note: String = "",
    val length: Long? = null,
    /** The work already has this very file. */
    val duplicate: Boolean = false,
    /** A score the app itself cannot read (it can still be opened elsewhere). */
    val unreadable: Boolean = false,
)

/** What an import would add. Nothing is attached to the work before the musician accepts it. */
data class ImportPlan(
    val source: String = "",
    /** The work the package names, when it does not look like this one. */
    val otherWork: String? = null,
    val sections: List<PkgSection> = emptyList(),
    val levels: List<PlanLevel> = emptyList(),
    val materials: List<PlanMaterial> = emptyList(),
    val knowledge: List<PkgKnowledge> = emptyList(),
    /** Files that could not be used, with the reason. */
    val problems: List<String> = emptyList(),
) {
    val isEmpty: Boolean get() = sections.isEmpty() && levels.isEmpty() && materials.isEmpty() && knowledge.isEmpty()

    operator fun plus(o: ImportPlan) = ImportPlan(
        source.ifEmpty { o.source }, otherWork ?: o.otherWork, (sections + o.sections).distinct(), (levels + o.levels).distinctBy { it.ref },
        materials + o.materials, (knowledge + o.knowledge).distinct(), problems + o.problems,
    )
}

/** Takes in files, folders of files (ZIP) and IRZ packages, whoever or whatever made them. */
class IrzImporter(private val repo: IrzRepository) {
    private val store get() = repo.store

    suspend fun analyse(uris: List<Uri>, target: Target): ImportPlan = withContext(Dispatchers.IO) {
        var plan = ImportPlan()
        for (u in uris) {
            val (name, mime) = store.describe(u)
            plan += guarded(name) { store.open(u).use { one(it, name, mime, target) } }
        }
        plan
    }

    /** Text from the clipboard: a package, a MusicXML document, or simply a text about the work. */
    suspend fun analyseText(text: String, title: String, target: Target): ImportPlan = withContext(Dispatchers.IO) {
        guarded(title) {
            when {
                IrzPackageCodec.looksLikePackage(text) -> fromPackage(IrzPackageCodec.decode(text), emptyMap(), target)
                Regex("<score-partwise|<score-timewise").containsMatchIn(text) -> loose(store.putText(text.trim(), "$title.musicxml"), null, target)
                text.isNotBlank() -> loose(store.putText(text.trim(), "$title.md"), null, target)
                else -> ImportPlan()
            }
        }
    }

    /** The work the material goes to, with what it already has. */
    data class Target(val pieceId: Long, val composer: String, val title: String, val levels: List<WorkLevel>, val materials: List<Material>)

    private suspend fun guarded(name: String, block: suspend () -> ImportPlan): ImportPlan = try {
        block()
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        ImportPlan(problems = listOf("$name: ${e.message ?: e.javaClass.simpleName}"))
    }

    private suspend fun one(input: InputStream, name: String, mime: String?, target: Target): ImportPlan {
        val ext = name.substringAfterLast('.', "").lowercase()
        return when {
            ext == "json" || mime == "application/json" -> fromPackage(IrzPackageCodec.decode(input.readText()), emptyMap(), target)
            ext == "zip" || ext == "irz" || (mime == "application/zip" && ext != "mxl") -> archive(input, target)
            else -> loose(store.put(input, name, mime), mime, target)
        }
    }

    private fun InputStream.readText(): String {
        val bytes = readBytesLimited(MAX_PACKAGE)
        return String(bytes, Charsets.UTF_8).removePrefix("\uFEFF")
    }

    private fun InputStream.readBytesLimited(max: Int): ByteArray {
        val out = java.io.ByteArrayOutputStream()
        val buf = ByteArray(32 * 1024)
        while (true) {
            val n = read(buf)
            if (n < 0) break
            out.write(buf, 0, n)
            if (out.size() > max) throw IrzPackageException("The package text is too large")
        }
        return out.toByteArray()
    }

    private suspend fun archive(input: InputStream, target: Target): ImportPlan {
        var pkg: IrzPackage? = null
        val files = LinkedHashMap<String, StoredFile>()
        val problems = ArrayList<String>()
        val zip = ZipInputStream(input.buffered())
        var count = 0
        while (true) {
            val e = zip.nextEntry ?: break
            val path = e.name.replace('\\', '/').trimStart('/')
            val base = path.substringAfterLast('/')
            if (e.isDirectory || base.isEmpty() || base.startsWith(".") || path.startsWith("__MACOSX")) continue
            if (++count > MAX_ENTRIES) { problems += "ZIP: > $MAX_ENTRIES"; break }
            if (base.equals("irz.json", true) || pkg == null && base.endsWith(".json", true)) {
                val text = zip.readText()
                if (IrzPackageCodec.looksLikePackage(text)) { pkg = IrzPackageCodec.decode(text); continue }
            } else {
                try { files[path] = store.put(zip, base) } catch (x: java.io.IOException) { problems += "$base: ${x.message}" }
            }
        }
        if (count == 0) throw IrzPackageException("The archive is empty or damaged")
        val plan = pkg?.let { fromPackage(it, files, target) }
            ?: files.values.fold(ImportPlan()) { acc, f -> acc + loose(f, null, target) }
        return plan.copy(problems = plan.problems + problems)
    }

    private fun resolveFormat(f: StoredFile, mime: String?): MaterialFormat {
        val byName = MaterialFormat.ofFileName(f.originalName).takeIf { it != MaterialFormat.OTHER } ?: MaterialFormat.ofMime(mime ?: f.mime)
        // ".xml" can be anything; only a score is a score.
        return if (byName == MaterialFormat.MUSICXML && !MaterialProbe.isMusicXml(store.file(f.name))) MaterialFormat.TEXT else byName
    }

    private suspend fun loose(f: StoredFile, mime: String?, target: Target): ImportPlan {
        val format = resolveFormat(f, mime)
        if (format == MaterialFormat.TEXT && f.size < MAX_PACKAGE) {
            val text = store.file(f.name).readText()
            if (IrzPackageCodec.looksLikePackage(text) && text.contains('{')) runCatching { IrzPackageCodec.decode(text) }.getOrNull()?.takeIf { !it.isEmpty }?.let { return fromPackage(it, emptyMap(), target) }
        }
        val role = Classifier.roleOfFile(f.originalName, format)
        val title = f.originalName.substringBeforeLast('.', f.originalName).replace('_', ' ').trim()
        val number = Classifier.level(f.originalName)
        val level = number?.let { n -> PlanLevel("#$n", title, existingId = target.levels.sortedBy { it.position }.getOrNull(n - 1)?.id) }
        return ImportPlan(levels = listOfNotNull(level), materials = listOf(material(f, title, role, format, null, level?.ref, "", target)))
    }

    private fun material(f: StoredFile, title: String, role: MaterialRole, format: MaterialFormat, p: Perspective?, levelRef: String?, note: String, target: Target): PlanMaterial {
        val length = MaterialProbe.length(store.file(f.name), format)
        return PlanMaterial(
            title, role, format, p, levelRef, f, null, note, length,
            duplicate = target.materials.any { it.fileName == f.name }, unreadable = format.readable && length == null,
        )
    }

    private suspend fun fromPackage(p: IrzPackage, files: Map<String, StoredFile>, target: Target): ImportPlan {
        val problems = ArrayList<String>()
        val used = HashSet<String>()
        val original = p.levels.filter { it.original }.map { it.ref }.toSet()
        val materials = ArrayList<PlanMaterial>()
        for (m in p.materials) {
            try {
                val stored = store(m, files, used)
                // The original is not a level of its own: its score is the work's score.
                val role = if (m.levelRef in original && m.role == MaterialRole.LEVEL_SCORE) MaterialRole.ORIGINAL_SCORE else m.role
                val ref = m.levelRef?.takeIf { it !in original }
                materials += if (stored == null) {
                    if (m.url == null) { problems += "${m.title}: ${m.file}"; continue }
                    PlanMaterial(m.title, role, if (m.format == MaterialFormat.OTHER) MaterialFormat.LINK else m.format, m.perspective, ref, null, m.url, m.note)
                } else {
                    val format = if (m.format == MaterialFormat.OTHER || m.format == MaterialFormat.LINK) resolveFormat(stored, null) else m.format
                    material(stored, m.title, role, format, m.perspective, ref, m.note, target)
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                problems += "${m.title}: ${e.message ?: e.javaClass.simpleName}"
            }
        }
        // Files the package brought but did not mention are offered too.
        val rest = files.filterKeys { it !in used }.values.fold(ImportPlan()) { acc, f -> acc + loose(f, null, target) }
        val levels = p.levels.filter { !it.original }.map { l ->
            PlanLevel(l.ref, l.name, l.description, l.bars, target.levels.firstOrNull { it.name.equals(l.name, ignoreCase = true) }?.id)
        }
        fun key(s: String) = s.lowercase().filter { it.isLetterOrDigit() }
        val other = "${p.composer}: ${p.title}".takeIf {
            p.title.isNotBlank() && !key(target.title).contains(key(p.title)) && !key(p.title).contains(key(target.title))
        }
        return ImportPlan(p.source, other, p.sections, levels, materials, p.knowledge, problems) + rest
    }

    private suspend fun store(m: PkgMaterial, files: Map<String, StoredFile>, used: MutableSet<String>): StoredFile? {
        m.file?.let { path ->
            val key = files.keys.firstOrNull { it == path.trimStart('/', '.') } ?: files.keys.firstOrNull { it.substringAfterLast('/').equals(path.substringAfterLast('/'), true) }
            if (key != null) { used += key; return files.getValue(key) }
        }
        val safe = m.title.replace(Regex("[\\\\/:*?\"<>|\\n\\r]"), " ").trim().take(80).ifEmpty { "anyag" }
        m.content?.let { return store.putText(it, "$safe.${if (m.format == MaterialFormat.MUSICXML) "musicxml" else "md"}") }
        m.base64?.let { b ->
            val bytes = try { Base64.decode(b.substringAfter("base64,"), Base64.DEFAULT) } catch (e: IllegalArgumentException) { throw IrzPackageException("base64") }
            val ext = m.file?.substringAfterLast('.', "") ?: m.format.extensions.firstOrNull().orEmpty()
            return store.put(bytes.inputStream(), "$safe.$ext")
        }
        return null
    }

    /** Attaches what was accepted. Existing levels, sections and ideas of the same name are used, not doubled. */
    suspend fun commit(plan: ImportPlan, pieceId: Long): Int {
        var added = 0
        val levelIds = HashMap<String, Long>()
        for (l in plan.levels) {
            levelIds[l.ref] = l.existingId ?: repo.addLevel(pieceId, l.name, l.description, l.bars).also { added++ }
        }
        val before = repo.backup()
        for (s in plan.sections) {
            if (before.sections.any { it.pieceId == pieceId && it.startBar == s.startBar && it.endBar == s.endBar && it.name.equals(s.name, true) }) continue
            repo.saveSection(WorkSection(0, pieceId, s.name, s.startBar, s.endBar, s.note)); added++
        }
        for (m in plan.materials) {
            repo.addMaterial(
                Material(
                    pieceId = pieceId, levelId = m.levelRef?.let { levelIds[it] }, role = m.role, format = m.format, perspectiveOverride = m.perspective,
                    title = m.title, note = m.note, fileName = m.file?.name, originalName = m.file?.originalName.orEmpty(), sizeBytes = m.file?.size ?: 0,
                    url = m.url, source = plan.source, length = m.length,
                ),
            )
            added++
        }
        for (k in plan.knowledge) {
            val known = before.knowledge.firstOrNull { it.type == k.type && it.name.equals(k.name, true) }
            val link = KnowledgeLink(0, known?.id ?: 0, pieceId, null, LinkRole.MET, k.startBar, k.endBar)
            if (known == null) repo.saveKnowledge(Knowledge(0, k.type, k.name, k.pattern, k.description), link)
            else if (before.links.none { it.knowledgeId == known.id && it.pieceId == pieceId && it.startBar == k.startBar }) repo.addLink(link)
            added++
        }
        return added
    }

    /** The musician said no: files taken in only for the preview go away again. */
    suspend fun discard(plan: ImportPlan) = withContext(Dispatchers.IO) {
        val kept = repo.backup().materials.mapNotNull { it.fileName }.toSet()
        plan.materials.mapNotNull { it.file?.name }.filter { it !in kept }.forEach { store.delete(it) }
    }

    companion object {
        private const val MAX_PACKAGE = 32 * 1024 * 1024
        private const val MAX_ENTRIES = 500
    }
}
