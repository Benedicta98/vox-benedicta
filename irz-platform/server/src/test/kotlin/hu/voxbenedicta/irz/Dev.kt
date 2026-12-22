package hu.voxbenedicta.irz

import hu.voxbenedicta.irz.http.Services
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres
import java.io.File

/**
 * `./gradlew dev`: the whole server on this machine, with its own PostgreSQL and invented people.
 * Data stays under build/dev until that directory is deleted.
 */
fun main() {
    val home = File("build/dev").absoluteFile.apply { mkdirs() }
    val pg = EmbeddedPostgres.builder().setDataDirectory(File(home, "pg")).setCleanDataDirectory(false).setPort(System.getenv("IRZ_DEV_PG_PORT")?.toInt() ?: 5433).start()
    val env = System.getenv()
    val config = Config.fromEnv(
        mapOf("IRZ_DATA_DIR" to File(home, "data").path, "IRZ_WEB_DIR" to File("../web/dist").absolutePath, "IRZ_CONTROLLER_NAME" to "Minta Tanár (fejlesztői példány)", "IRZ_CONTROLLER_CONTACT" to "tanar@pelda.hu") +
            env + mapOf("IRZ_DB_URL" to pg.getJdbcUrl("postgres", "postgres"), "IRZ_DB_USER" to "postgres"),
    )
    val db = Db.connect(config.dbUrl, "postgres", "").also { it.migrate() }
    Demo(Services(config, db)).fill().forEach { println("  $it") }
    println("  ${config.publicUrl}")
    serve(config, db).start(wait = true)
}
