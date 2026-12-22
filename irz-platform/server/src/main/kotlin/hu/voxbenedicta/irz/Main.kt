package hu.voxbenedicta.irz

import hu.voxbenedicta.irz.files.Backup
import hu.voxbenedicta.irz.files.SiteStore
import hu.voxbenedicta.irz.http.Services
import hu.voxbenedicta.irz.http.irz
import io.ktor.server.cio.CIO
import io.ktor.server.cio.CIOApplicationEngine
import io.ktor.server.engine.EmbeddedServer
import io.ktor.server.engine.embeddedServer
import org.slf4j.LoggerFactory
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.util.Timer
import kotlin.concurrent.schedule
import kotlin.system.exitProcess

private val log = LoggerFactory.getLogger("irz")

/** serve (default) · reset-link <email> · backups · restore <name> · demo · health */
fun main(args: Array<String>) {
    val config = Config.fromEnv()
    when (val what = args.firstOrNull() ?: "serve") {
        "serve" -> { if (config.restore.isNotEmpty()) stored(config).restoreOnce(config.restore); serve(config, open(config)).start(wait = true) }
        "reset-link" -> open(config).use { db ->
            val s = Services(config, db)
            val id = s.accounts.userIdByEmail(args.getOrNull(1).orEmpty()) ?: run { println("No such address."); exitProcess(1) }
            println(s.accounts.resetLink(null, id))
        }
        "backups" -> stored(config).list().forEach(::println)
        "restore" -> { val name = args.getOrNull(1) ?: run { println("Which one? See: irz backups"); exitProcess(1) }; stored(config).restore(name); println("Done: $name is back.") }
        "demo" -> open(config).use { Demo(Services(config, it)).fill().forEach(::println) }
        "health" -> {
            val r = runCatching { HttpClient.newHttpClient().send(HttpRequest.newBuilder(URI("http://127.0.0.1:${config.port}/api/health")).build(), HttpResponse.BodyHandlers.discarding()).statusCode() }.getOrDefault(0)
            exitProcess(if (r == 200) 0 else 1)
        }
        else -> { println("Unknown command: $what (serve, reset-link <email>, backups, restore <name>, demo, health)"); exitProcess(2) }
    }
}

private fun stored(config: Config): Backup {
    require(config.storeUrl.isNotEmpty() && config.linkKey.isNotEmpty()) { "IRZ_STORE_URL and IRZ_LINK_KEY are missing" }
    return Backup(config, SiteStore(config.storeUrl, config.linkKey))
}

private fun open(config: Config): Db {
    require(config.dbUrl.isNotEmpty()) { "IRZ_DB_URL is missing" }
    return Db.connect(config.dbUrl, config.dbUser, config.dbPassword, config.dbPool).also { it.migrate() }
}

fun serve(config: Config, db: Db): EmbeddedServer<CIOApplicationEngine, CIOApplicationEngine.Configuration> {
    val s = Services(config, db)
    if (s.accounts.needsSetup()) log.info("No teacher yet. Open {}/beallitas and use this code: {}", config.publicUrl, if (config.setupCode.isEmpty()) s.accounts.setupCode else "(IRZ_SETUP_CODE)")
    if (!config.secure && !config.origin.startsWith("http://localhost") && !config.origin.startsWith("http://127.0.0.1")) log.warn("IRZ_PUBLIC_URL is not https: passwords would travel unprotected, and the app cannot be installed")
    log.info("AI: {}", if (s.ai.provider == null) "off" else "${s.ai.provider.name}, daily ${config.ai.dailyPerUser} per person")
    // Once a day: files nobody refers to, uploads that broke off, logs past their time.
    Timer("upkeep", true).schedule(60_000L, 86_400_000L) { runCatching { upkeep(s) }.onFailure { log.warn("upkeep", it) } }
    return embeddedServer(CIO, port = config.port, host = "0.0.0.0") { irz(s) }
}

internal fun upkeep(s: Services) {
    s.materials.sweep()
    val old = System.currentTimeMillis() - 86_400_000L
    s.blobs.incoming.toFile().listFiles()?.filter { it.isFile && it.lastModified() < old }?.forEach { it.delete() }
    s.db.system {
        run("delete from sessions where expires_at < now()")
        run("delete from throttle where window_start < now() - interval '1 day'")
        run("delete from invitations where expires_at < now() - interval '30 days'")
        run("delete from audit_log where at < now() - interval '1 year'")
        run("delete from ai_usage where at < now() - interval '1 year'")
    }
    s.backup?.daily()
}
