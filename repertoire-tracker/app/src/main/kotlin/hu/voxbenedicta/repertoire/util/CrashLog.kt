package hu.voxbenedicta.repertoire.util

import android.content.Context
import android.os.Build
import java.io.File
import java.time.Instant

/**
 * A local record of the last crash, so a fault that only happens on one phone can still be
 * found: when the app is stopped by an unexpected error, the error's technical description
 * (stack trace, app and Android version, phone model) is written to a private file before the
 * system closes the app. On the next start the app shows it and offers to copy or share it.
 *
 * Nothing leaves the phone on its own, and the record holds no repertoire, notes or other
 * personal content — only what the error itself says.
 */
object CrashLog {
    private const val FILE = "last_crash.txt"
    private const val MAX_CHARS = 16_000

    @Volatile private var installed = false

    fun install(context: Context, version: String) {
        if (installed) return
        installed = true
        val dir = context.applicationContext.filesDir
        val previous = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, error ->
            runCatching { File(dir, FILE).writeText(report(thread.name, error, version)) }
            if (previous != null) previous.uncaughtException(thread, error) else throw error
        }
    }

    /** The report of [error] (pure apart from the device fields, for tests). */
    fun report(
        threadName: String,
        error: Throwable,
        version: String,
        now: Long = System.currentTimeMillis(),
        device: String = "Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT}) · ${Build.MANUFACTURER} ${Build.MODEL}",
    ): String = buildString {
        appendLine("Repertoire Tracker $version")
        appendLine(device)
        appendLine("Thread: $threadName · ${Instant.ofEpochMilli(now)}")
        appendLine()
        append(error.stackTraceToString())
    }.take(MAX_CHARS)

    fun read(context: Context): String? =
        runCatching { File(context.filesDir, FILE).takeIf { it.exists() }?.readText()?.takeIf { it.isNotBlank() } }.getOrNull()

    fun clear(context: Context) {
        runCatching { File(context.filesDir, FILE).delete() }
    }
}
