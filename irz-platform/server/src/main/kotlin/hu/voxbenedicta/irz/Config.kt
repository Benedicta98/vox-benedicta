package hu.voxbenedicta.irz

import java.net.URI
import java.net.URLDecoder
import java.nio.file.Path
import kotlin.io.path.Path

/** Everything that differs between two installations. Read from the environment only. */
data class Config(
    val port: Int = 8080,
    /** https://irz.example.hu — cookies, links and the origin check follow from it. */
    val publicUrl: String = "http://localhost:8080",
    val dbUrl: String = "",
    val dbUser: String = "",
    val dbPassword: String = "",
    val dataDir: Path = Path("data"),
    /** The built web app; null while developing the front end separately. */
    val webDir: Path? = null,
    /** Behind a reverse proxy that sets X-Forwarded-For. */
    val trustProxy: Boolean = false,
    /** Needed once, to create the first teacher; generated and logged when empty. */
    val setupCode: String = "",
    val maxUploadBytes: Long = 80L * 1024 * 1024,
    val learnerQuotaBytes: Long = 2L * 1024 * 1024 * 1024,
    /** Shown in the privacy notice. */
    val controllerName: String = "",
    val controllerContact: String = "",
    /** Shared with the website when the app is a part of it. Then nobody else gets an answer, whatever they find out about this server's address. */
    val linkKey: String = "",
    /** The website's storage, for hosts whose disk does not last. Empty: files stay on this disk. */
    val storeUrl: String = "",
    /** Days a daily copy of the database is kept in that storage. */
    val backupKeep: Int = 14,
    /** The name of a copy to put back at the next start, see Backup.restoreOnce. */
    val restore: String = "",
    val dbPool: Int = 10,
    val ai: AiConfig = AiConfig(),
) {
    val secure: Boolean get() = publicUrl.startsWith("https://")
    val origin: String get() = Regex("^https?://[^/]+").find(publicUrl)?.value ?: publicUrl

    companion object {
        fun fromEnv(env: Map<String, String> = System.getenv()): Config {
            fun s(k: String) = env[k]?.trim()?.takeIf { it.isNotEmpty() }
            val (url, user, password) = database(s("IRZ_DB_URL") ?: "", s("IRZ_DB_USER") ?: "", s("IRZ_DB_PASSWORD") ?: "")
            fun mb(k: String, default: Long) = (s(k)?.toLongOrNull() ?: default) * 1024 * 1024
            return Config(
                port = s("PORT")?.toIntOrNull() ?: 8080,
                publicUrl = (s("IRZ_PUBLIC_URL") ?: "http://localhost:8080").trimEnd('/'),
                dbUrl = url, dbUser = user, dbPassword = password,
                dataDir = Path(s("IRZ_DATA_DIR") ?: "data"),
                webDir = s("IRZ_WEB_DIR")?.let { Path(it) },
                trustProxy = s("IRZ_TRUST_PROXY") == "true",
                setupCode = s("IRZ_SETUP_CODE") ?: "",
                maxUploadBytes = mb("IRZ_MAX_UPLOAD_MB", 80), learnerQuotaBytes = mb("IRZ_LEARNER_QUOTA_MB", 2048),
                controllerName = s("IRZ_CONTROLLER_NAME") ?: "", controllerContact = s("IRZ_CONTROLLER_CONTACT") ?: "",
                linkKey = s("IRZ_LINK_KEY") ?: "", storeUrl = (s("IRZ_STORE_URL") ?: "").trimEnd('/'), backupKeep = s("IRZ_BACKUP_KEEP")?.toIntOrNull() ?: 14, restore = s("IRZ_RESTORE") ?: "", dbPool = s("IRZ_DB_POOL")?.toIntOrNull() ?: 10,
                ai = AiConfig(
                    provider = s("IRZ_AI_PROVIDER") ?: "", url = s("IRZ_AI_URL") ?: "", key = s("IRZ_AI_KEY") ?: "", model = s("IRZ_AI_MODEL") ?: "",
                    dailyPerUser = s("IRZ_AI_DAILY_PER_USER")?.toIntOrNull() ?: 20,
                    monthlyBudgetMicros = ((s("IRZ_AI_MONTHLY_BUDGET")?.toDoubleOrNull() ?: 10.0) * 1_000_000).toLong(),
                    inputPrice = s("IRZ_AI_INPUT_PRICE")?.toDoubleOrNull() ?: 0.0, outputPrice = s("IRZ_AI_OUTPUT_PRICE")?.toDoubleOrNull() ?: 0.0,
                ),
            )
        }

        /**
         * Hosts hand out the address as postgresql://user:password@host/name?…; Java wants its own form with the
         * login apart. Either is fine here. (Neon's "-pooler" address cannot take the settings a backup needs.)
         */
        internal fun database(given: String, user: String, password: String): Triple<String, String, String> {
            // Copied together with the command around it: psql 'postgresql://…'
            val url = given.trim().removePrefix("psql").trim().trim('\'', '"')
            if (!url.startsWith("postgres://") && !url.startsWith("postgresql://")) return Triple(url, user, password)
            val u = URI(url)
            fun plain(s: String) = URLDecoder.decode(s.replace("+", "%2B"), Charsets.UTF_8)
            val login = u.rawUserInfo.orEmpty().split(':', limit = 2)
            val query = u.rawQuery?.replace("channel_binding=", "channelBinding=")?.let { "?$it" } ?: ""
            val port = if (u.port > 0) ":${u.port}" else ""
            return Triple("jdbc:postgresql://${u.host.replace("-pooler.", ".")}$port${u.rawPath}$query", user.ifEmpty { plain(login[0]) }, password.ifEmpty { plain(login.getOrElse(1) { "" }) })
        }
    }
}

/** The key lives here, on the server, and nowhere else. An empty provider means: no AI, everything still works. */
data class AiConfig(
    val provider: String = "",
    val url: String = "",
    val key: String = "",
    val model: String = "",
    val dailyPerUser: Int = 20,
    val monthlyBudgetMicros: Long = 10_000_000,
    /** Price of a million tokens, in the currency of the budget. */
    val inputPrice: Double = 0.0,
    val outputPrice: Double = 0.0,
) {
    override fun toString() = "AiConfig(provider=$provider, model=$model, key=${if (key.isEmpty()) "none" else "set"})"
}
