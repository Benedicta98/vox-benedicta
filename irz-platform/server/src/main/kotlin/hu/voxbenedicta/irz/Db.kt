package hu.voxbenedicta.irz

import com.zaxxer.hikari.HikariConfig
import com.zaxxer.hikari.HikariDataSource
import java.sql.Connection
import java.sql.Date
import java.sql.PreparedStatement
import java.sql.ResultSet
import java.sql.Timestamp
import java.sql.Types
import java.time.Instant
import java.time.LocalDate
import java.util.UUID
import javax.sql.DataSource

/** One result row, read by column name. */
class Row(private val rs: ResultSet) {
    fun long(c: String): Long = rs.getLong(c)
    fun longOrNull(c: String): Long? = rs.getLong(c).takeUnless { rs.wasNull() }
    fun int(c: String): Int = rs.getInt(c)
    fun intOrNull(c: String): Int? = rs.getInt(c).takeUnless { rs.wasNull() }
    fun str(c: String): String = rs.getString(c) ?: ""
    fun strOrNull(c: String): String? = rs.getString(c)
    fun bool(c: String): Boolean = rs.getBoolean(c)
    fun bytes(c: String): ByteArray = rs.getBytes(c)
    fun uuidOrNull(c: String): UUID? = rs.getObject(c) as UUID?
    /** Milliseconds since 1970. */
    fun time(c: String): Long = rs.getTimestamp(c).time
    fun timeOrNull(c: String): Long? = rs.getTimestamp(c)?.time
    /** Days since 1970, as everywhere in the app. */
    fun day(c: String): Long = rs.getObject(c, LocalDate::class.java).toEpochDay()
    fun dayOrNull(c: String): Long? = rs.getObject(c, LocalDate::class.java)?.toEpochDay()
}

/** A value for a jsonb column. */
@JvmInline value class Json(val text: String)

/** Statements inside one transaction. Values only ever travel as parameters. */
class Tx(val c: Connection) {
    private fun prepare(sql: String, args: Array<out Any?>): PreparedStatement = c.prepareStatement(sql).also { st ->
        args.forEachIndexed { i, a ->
            when (a) {
                null -> st.setNull(i + 1, Types.NULL)
                is Json -> st.setObject(i + 1, a.text, Types.OTHER)
                is Instant -> st.setTimestamp(i + 1, Timestamp.from(a))
                is LocalDate -> st.setDate(i + 1, Date.valueOf(a))
                is Enum<*> -> st.setString(i + 1, a.name)
                else -> st.setObject(i + 1, a)
            }
        }
    }

    fun <T> list(sql: String, vararg args: Any?, map: (Row) -> T): List<T> = prepare(sql, args).use { st ->
        st.executeQuery().use { rs ->
            val row = Row(rs)
            buildList { while (rs.next()) add(map(row)) }
        }
    }

    fun <T> maybe(sql: String, vararg args: Any?, map: (Row) -> T): T? = list(sql, *args, map = map).firstOrNull()
    fun long(sql: String, vararg args: Any?): Long = prepare(sql, args).use { st -> st.executeQuery().use { rs -> rs.next(); rs.getLong(1) } }
    fun exists(sql: String, vararg args: Any?): Boolean = maybe(sql, *args) { true } ?: false
    fun run(sql: String, vararg args: Any?): Int = prepare(sql, args).use { it.executeUpdate() }
    /** For "insert … returning id". */
    fun insert(sql: String, vararg args: Any?): Long = long(sql, *args)
}

/**
 * The only way to the database. A request runs [asUser]: PostgreSQL itself then hides every row
 * that person has no right to, whatever the query says. [system] is for sign-in and upkeep.
 */
class Db(private val source: DataSource) : AutoCloseable {
    /** Set when the login could walk past row level security; transactions then step down to irz_app. */
    private var stepDown = false

    fun <T> asUser(userId: Long, block: Tx.() -> T): T = transaction { tx ->
        tx.exists("select set_config('app.user_id', ?, true), set_config('app.system', 'off', true)", userId.toString())
        if (stepDown) tx.c.createStatement().use { it.execute("set local role irz_app") }
        tx.block()
    }

    fun <T> system(block: Tx.() -> T): T = transaction { tx ->
        tx.exists("select set_config('app.system', 'on', true)")
        tx.block()
    }

    private fun <T> transaction(block: (Tx) -> T): T = source.connection.use { c ->
        c.autoCommit = false
        try {
            block(Tx(c)).also { c.commit() }
        } catch (e: Throwable) {
            runCatching { c.rollback() }
            throw e
        }
    }

    /** Brings the schema up to date and makes sure the row rules really bind this login. */
    fun migrate() {
        system {
            // Two servers starting at once must not migrate at once.
            exists("select pg_advisory_xact_lock(7164201)")
            run("create table if not exists schema_version (version text primary key, applied_at timestamptz not null default now())")
            for (v in VERSIONS) {
                if (exists("select 1 from schema_version where version = ?", v)) continue
                val sql = Db::class.java.getResource("/db/$v.sql")?.readText() ?: error("Missing migration $v")
                c.createStatement().use { it.execute(sql) }
                run("insert into schema_version (version) values (?)", v)
            }
            stepDown = maybe("select rolsuper or rolbypassrls as free from pg_roles where rolname = current_user") { it.bool("free") } ?: false
            if (stepDown) c.createStatement().use { st ->
                if (!exists("select 1 from pg_roles where rolname = 'irz_app'")) st.execute("create role irz_app nologin")
                // A hosted database's owner may create a role, yet has to allow itself to step into it.
                if (!exists("select 1 from pg_roles where rolname = current_user and rolsuper") && !exists("select pg_has_role(current_user, 'irz_app', 'set') as may where pg_has_role(current_user, 'irz_app', 'set')")) st.execute("grant irz_app to current_user with inherit false, set true")
                st.execute("grant usage on schema public to irz_app")
                st.execute("grant select, insert, update, delete on all tables in schema public to irz_app")
                st.execute("grant usage, select on all sequences in schema public to irz_app")
                // What a request never needs, it cannot reach.
                st.execute("revoke all on schema_version, throttle, sessions, invitations from irz_app")
                st.execute("revoke select, update, delete on audit_log from irz_app")
                st.execute("revoke select on users from irz_app")
                st.execute("grant select (id, email, name, role, is_admin, status, prefs, time_zone, consent_version, consent_at, created_at, last_seen_at) on users to irz_app")
            }
        }
        check(rowRulesHold()) { "Row level security does not bind the database login; refusing to start" }
    }

    /** Nobody (user 0) must see nothing. */
    fun rowRulesHold(): Boolean = asUser(0) {
        !exists("select 1 from works limit 1") && !exists("select 1 from journal limit 1") &&
            exists("select 1 from pg_class where relname = 'works' and relrowsecurity and relforcerowsecurity") &&
            !(maybe("select rolsuper or rolbypassrls as free from pg_roles where rolname = current_user") { it.bool("free") } ?: true)
    }

    override fun close() { (source as? AutoCloseable)?.close() }

    companion object {
        private val VERSIONS = listOf("V001__base")

        fun connect(url: String, user: String, password: String, pool: Int = 10): Db = Db(
            HikariDataSource(HikariConfig().apply {
                jdbcUrl = url
                username = user
                this.password = password
                maximumPoolSize = pool
                // None are held open without need: a hosted database may go to sleep when nobody is here.
                minimumIdle = 0
                idleTimeout = 120_000
                isAutoCommit = false
                connectionTimeout = 10_000
                initializationFailTimeout = 60_000
            }),
        )
    }
}
