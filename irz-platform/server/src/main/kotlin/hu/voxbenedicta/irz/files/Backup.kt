package hu.voxbenedicta.irz.files

import hu.voxbenedicta.irz.Config
import org.slf4j.LoggerFactory
import java.net.URI
import java.nio.file.Files
import java.nio.file.Path
import java.time.LocalDate
import java.time.ZoneOffset
import java.util.concurrent.TimeUnit

/**
 * A daily copy of the database in the site's store, for hosts without a disk of their own.
 * (Next to Docker's own volumes, deploy/backup.sh does this together with the files.)
 */
class Backup(private val config: Config, private val store: SiteStore) {
    private val log = LoggerFactory.getLogger("backup")
    private fun nameOf(day: LocalDate) = "backup/irz-$day.dump"

    /** At most one a day, however often a sleepy server is started anew. */
    fun daily(today: LocalDate = LocalDate.now(ZoneOffset.UTC)) {
        val there = store.list("backup")
        if ("irz-$today.dump" in there) return
        save(nameOf(today))
        there.filter { n -> runCatching { LocalDate.parse(n.removePrefix("irz-").removeSuffix(".dump")) }.getOrNull()?.isBefore(today.minusDays(config.backupKeep.toLong())) == true }.forEach { store.delete("backup/$it") }
    }

    private fun save(name: String) {
        val file = Files.createTempFile("irz", ".dump")
        try {
            // The rules hide every row even from the owner; the dump has to say that it is upkeep.
            pg("pg_dump", "-c app.system=on", "-Fc", "--no-owner", "--no-privileges", "--enable-row-security", "-f", file.toString())
            store.put(name, file)
            log.info("saved {} ({} kB)", name, Files.size(file) / 1024)
        } finally { Files.deleteIfExists(file) }
    }

    fun list(): List<String> = store.list("backup").filter { it.endsWith(".dump") && !it.startsWith("restored-") }.sorted()

    fun fetch(name: String, to: Path) { require(store.get("backup/$name", to)) { "No such backup: $name" } }

    /** Puts a saved state back over what is there now. The state being replaced is saved first. */
    fun restore(name: String) {
        val file = Files.createTempFile("irz", ".dump")
        try {
            fetch(name, file)
            save("backup/before-restore-${System.currentTimeMillis() / 1000}.dump")
            pg("psql", "-c client_min_messages=warning", "-v", "ON_ERROR_STOP=1", "-qc", "drop schema public cascade; create schema public")
            pg("pg_restore", "-c client_min_messages=warning", "--no-owner", "--no-privileges", "--exit-on-error", "-d", url.path.trimStart('/'), file.toString())
        } finally { Files.deleteIfExists(file) }
    }

    /**
     * For a host without a shell: IRZ_RESTORE names the copy, and the next start puts it back.
     * Once only, however often the server starts afterwards; "irz-2026-12-20.dump#2" asks for the same copy again.
     */
    fun restoreOnce(asked: String) {
        val mark = "backup/restored-${asked.replace('#', '-')}"
        if (store.has(mark)) return
        restore(asked.substringBefore('#'))
        val file = Files.createTempFile("irz", ".mark")
        try { Files.writeString(file, LocalDate.now(ZoneOffset.UTC).toString()); store.put(mark, file) } finally { Files.deleteIfExists(file) }
        log.info("{} is back; IRZ_RESTORE can be removed", asked)
    }

    private val url = URI(config.dbUrl.removePrefix("jdbc:"))
    private fun pg(vararg command: String) {
        val p = ProcessBuilder(command[0], *command.drop(2).toTypedArray()).redirectErrorStream(true)
        val asked = url.query.orEmpty().split('&').filter { '=' in it }.associate { it.substringBefore('=') to it.substringAfter('=') }
        p.environment() += mapOf("PGHOST" to url.host, "PGPORT" to (if (url.port > 0) url.port else 5432).toString(), "PGDATABASE" to url.path.trimStart('/'), "PGUSER" to config.dbUser, "PGPASSWORD" to config.dbPassword, "PGOPTIONS" to command[1])
        asked["sslmode"]?.let { p.environment()["PGSSLMODE"] = it }
        asked["channelBinding"]?.let { p.environment()["PGCHANNELBINDING"] = it }
        val run = p.start()
        val said = run.inputStream.bufferedReader().readText()
        if (!run.waitFor(10, TimeUnit.MINUTES)) { run.destroyForcibly(); error("${command[0]} did not finish") }
        check(run.exitValue() == 0) { "${command[0]}: ${said.trim().take(500)}" }
    }
}
