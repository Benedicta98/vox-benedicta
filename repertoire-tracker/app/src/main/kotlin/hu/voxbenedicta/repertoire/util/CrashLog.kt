package hu.voxbenedicta.repertoire.util

import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Context
import android.os.Build
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.InputStream
import java.time.Instant

/**
 * A local record of the last crash, so a fault that only happens on one phone can still be
 * found. Two sources:
 *
 *  - the app's own: when the app is stopped by an unexpected error, the error's technical
 *    description (stack trace, app and Android version, phone model) is written to a private
 *    file before the system closes the app;
 *  - Android's own (Android 11+): what the system recorded about the app's earlier ends that
 *    the app could not write itself — a crash inside the phone's native drawing or audio code,
 *    the system closing the app for memory while it was on screen, or "not responding".
 *
 * On the next start the app shows the record once and offers to copy or share it. Nothing
 * leaves the phone on its own, and the record holds no repertoire, notes or other personal
 * content — only what the error itself says.
 */
object CrashLog {
    private const val FILE = "last_crash.txt"
    private const val PREFS = "crash_log"
    private const val KEY_SEEN = "seen_exit"
    private const val MAX_CHARS = 16_000
    private const val MAX_TOTAL = 30_000
    private const val MAX_TRACE_BYTES = 512 * 1024
    private const val MAX_SYSTEM_RECORDS = 3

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

    private fun device() = "Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT}) · ${Build.MANUFACTURER} ${Build.MODEL}"

    /** The report of [error] (pure apart from the device fields, for tests). */
    fun report(
        threadName: String,
        error: Throwable,
        version: String,
        now: Long = System.currentTimeMillis(),
        device: String = device(),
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

    // ---- Android's own record ----------------------------------------------------------------

    /** One of the system's records of how the app's process ended. */
    class Exit(
        val timestamp: Long,
        val reason: Int,
        val status: Int,
        val importance: Int,
        val description: String?,
        val pssKb: Long,
        val rssKb: Long,
        val trace: ByteArray? = null,
    )

    /** The record to show at this start: the app's own and/or the system's, or null. */
    class Pending(val text: String, internal val newestExit: Long)

    /** Is [e] an unexpected end worth telling the developer about? (A swipe from Recents is not.) */
    fun worthReporting(e: Exit): Boolean = when (e.reason) {
        ApplicationExitInfo.REASON_CRASH,
        ApplicationExitInfo.REASON_CRASH_NATIVE,
        ApplicationExitInfo.REASON_ANR,
        ApplicationExitInfo.REASON_INITIALIZATION_FAILURE,
        ApplicationExitInfo.REASON_EXCESSIVE_RESOURCE_USAGE,
        -> true
        // Closed by the system while it was on screen.
        ApplicationExitInfo.REASON_LOW_MEMORY,
        ApplicationExitInfo.REASON_SIGNALED,
        -> e.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
        else -> false
    }

    fun reasonName(reason: Int): String = when (reason) {
        ApplicationExitInfo.REASON_CRASH -> "crash (Java/Kotlin)"
        ApplicationExitInfo.REASON_CRASH_NATIVE -> "crash (native)"
        ApplicationExitInfo.REASON_ANR -> "not responding (ANR)"
        ApplicationExitInfo.REASON_INITIALIZATION_FAILURE -> "initialization failure"
        ApplicationExitInfo.REASON_EXCESSIVE_RESOURCE_USAGE -> "excessive resource usage"
        ApplicationExitInfo.REASON_LOW_MEMORY -> "closed for low memory"
        ApplicationExitInfo.REASON_SIGNALED -> "closed by signal"
        else -> "reason $reason"
    }

    /** The system's records as text (pure, for tests). */
    fun describe(exits: List<Exit>): String = buildString {
        for (e in exits) {
            appendLine("${Instant.ofEpochMilli(e.timestamp)} · ${reasonName(e.reason)} · status ${e.status} · importance ${e.importance} · PSS ${e.pssKb / 1024} MB · RSS ${e.rssKb / 1024} MB")
            e.description?.takeIf { it.isNotBlank() }?.let { appendLine(it) }
            e.trace?.takeIf { it.isNotEmpty() }?.let {
                appendLine(if (e.reason == ApplicationExitInfo.REASON_CRASH_NATIVE) Tombstone.describe(it) else String(it, Charsets.UTF_8).take(8_000))
            }
            appendLine()
        }
    }

    /** What to show at this start, if anything. */
    fun pending(context: Context, version: String): Pending? {
        val own = read(context)
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val seen = prefs.getLong(KEY_SEEN, 0L)
        val (fresh, newest) = systemExits(context, seen)
        if (own == null && fresh.isEmpty()) {
            if (newest > seen) prefs.edit().putLong(KEY_SEEN, newest).apply()
            return null
        }
        val text = buildString {
            if (own != null) {
                append(own.trimEnd())
            } else {
                appendLine("Repertoire Tracker $version")
                append(device())
            }
            if (fresh.isNotEmpty()) {
                appendLine()
                appendLine()
                appendLine("— Android's record —")
                append(describe(fresh).trimEnd())
            }
        }.take(MAX_TOTAL)
        return Pending(text, maxOf(newest, seen))
    }

    /** The record has been seen: neither part is shown again. */
    fun dismiss(context: Context, pending: Pending) {
        clear(context)
        runCatching {
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putLong(KEY_SEEN, pending.newestExit).apply()
        }
    }

    /** Records newer than [seen] worth reporting (newest first, traces read), and the newest record's time. */
    private fun systemExits(context: Context, seen: Long): Pair<List<Exit>, Long> {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return emptyList<Exit>() to seen
        return runCatching {
            val am = context.getSystemService(ActivityManager::class.java) ?: return emptyList<Exit>() to seen
            val infos = am.getHistoricalProcessExitReasons(context.packageName, 0, 16)
            val newest = infos.maxOfOrNull { it.timestamp } ?: seen
            val fresh = infos.asSequence()
                .filter { it.timestamp > seen }
                .map { it to Exit(it.timestamp, it.reason, it.status, it.importance, it.description, it.pss, it.rss) }
                .filter { worthReporting(it.second) }
                .sortedByDescending { it.first.timestamp }
                .take(MAX_SYSTEM_RECORDS)
                .map { (info, e) ->
                    val trace = if (e.reason == ApplicationExitInfo.REASON_CRASH_NATIVE || e.reason == ApplicationExitInfo.REASON_ANR) {
                        runCatching { info.traceInputStream?.use { it.readUpTo(MAX_TRACE_BYTES) } }.getOrNull()
                    } else null
                    Exit(e.timestamp, e.reason, e.status, e.importance, e.description, e.pssKb, e.rssKb, trace)
                }
                .toList()
            fresh to newest
        }.getOrDefault(emptyList<Exit>() to seen)
    }

    private fun InputStream.readUpTo(max: Int): ByteArray {
        val out = ByteArrayOutputStream()
        val buf = ByteArray(8192)
        var total = 0
        while (total < max) {
            val n = read(buf, 0, minOf(buf.size, max - total))
            if (n < 0) break
            out.write(buf, 0, n)
            total += n
        }
        return out.toByteArray()
    }
}

/**
 * Reads the parts of an Android tombstone (the system's protobuf record of a native crash)
 * that say where it happened: the signal, the abort message, the crashing thread's
 * backtrace and the process's last log lines. Falls back to the record's readable text when
 * the layout is not the expected one.
 */
internal object Tombstone {
    private class Field(val number: Int, val varint: Long, val bytes: ByteArray?)

    private fun decode(b: ByteArray): List<Field>? {
        val out = ArrayList<Field>()
        var i = 0
        fun varint(): Long {
            var shift = 0
            var result = 0L
            while (true) {
                if (i >= b.size || shift > 63) throw IllegalArgumentException("varint")
                val x = b[i++].toInt() and 0xff
                result = result or ((x and 0x7f).toLong() shl shift)
                if (x and 0x80 == 0) return result
                shift += 7
            }
        }
        return runCatching {
            while (i < b.size) {
                val key = varint()
                val number = (key ushr 3).toInt()
                if (number <= 0) return null
                when ((key and 7).toInt()) {
                    0 -> out += Field(number, varint(), null)
                    1 -> { if (i + 8 > b.size) return null; var v = 0L; for (k in 0 until 8) v = v or ((b[i + k].toLong() and 0xff) shl (8 * k)); i += 8; out += Field(number, v, null) }
                    2 -> { val len = varint().toInt(); if (len < 0 || i + len > b.size) return null; out += Field(number, 0, b.copyOfRange(i, i + len)); i += len }
                    5 -> { if (i + 4 > b.size) return null; var v = 0L; for (k in 0 until 4) v = v or ((b[i + k].toLong() and 0xff) shl (8 * k)); i += 4; out += Field(number, v, null) }
                    else -> return null
                }
            }
            out
        }.getOrNull()
    }

    private fun List<Field>.str(n: Int): String? = firstOrNull { it.number == n && it.bytes != null }?.bytes?.toString(Charsets.UTF_8)
    private fun List<Field>.num(n: Int): Long? = firstOrNull { it.number == n && it.bytes == null }?.varint
    private fun List<Field>.msg(n: Int): List<Field>? = firstOrNull { it.number == n && it.bytes != null }?.bytes?.let(::decode)
    private fun List<Field>.msgs(n: Int): List<List<Field>> = filter { it.number == n && it.bytes != null }.mapNotNull { decode(it.bytes!!) }

    fun describe(bytes: ByteArray): String {
        val structured = runCatching { structured(bytes) }.getOrNull()
        return if (!structured.isNullOrBlank()) structured else readable(bytes)
    }

    private fun structured(bytes: ByteArray): String? {
        val t = decode(bytes) ?: return null
        val tid = t.num(6)
        val threads = t.msgs(16).mapNotNull { entry -> entry.msg(2)?.let { (entry.num(1) ?: -1L) to it } }
        val crashing = threads.firstOrNull { it.first == tid }?.second ?: threads.firstOrNull()?.second ?: return null
        val frames = crashing.msgs(4)
        if (frames.isEmpty()) return null
        return buildString {
            t.msg(10)?.let { s ->
                append("signal ${s.num(1) ?: "?"} (${s.str(2) ?: "?"}), code ${s.num(3) ?: "?"} (${s.str(4) ?: "?"})")
                s.num(9)?.let { append(", fault addr 0x${java.lang.Long.toHexString(it)}") }
                appendLine()
            }
            t.str(14)?.takeIf { it.isNotBlank() }?.let { appendLine("Abort message: $it") }
            t.msgs(15).mapNotNull { it.str(1) }.forEach { appendLine("Cause: $it") }
            appendLine("Thread \"${crashing.str(2) ?: "?"}\" (tid ${tid ?: "?"}):")
            frames.take(48).forEachIndexed { k, f ->
                val fn = f.str(4)?.takeIf { it.isNotBlank() }?.let { " ($it+${f.num(5) ?: 0})" } ?: ""
                appendLine("  #%02d pc %016x  %s%s".format(k, f.num(1) ?: 0L, f.str(6) ?: "?", fn))
            }
            val logs = t.msgs(18).flatMap { it.msgs(2) }.takeLast(30)
            if (logs.isNotEmpty()) {
                appendLine("Last log lines:")
                logs.forEach { l -> appendLine("  ${l.str(1) ?: ""} ${l.str(5) ?: ""}: ${(l.str(6) ?: "").trimEnd()}") }
            }
        }
    }

    /** Every readable run of text in the record, once each (a last resort). */
    fun readable(bytes: ByteArray, maxLines: Int = 160): String {
        val seen = LinkedHashSet<String>()
        val sb = StringBuilder()
        fun flush() {
            if (sb.length >= 5) seen += sb.toString()
            sb.setLength(0)
        }
        for (b in bytes) {
            val ch = b.toInt() and 0xff
            if (ch in 0x20..0x7e) sb.append(ch.toChar()) else flush()
            if (seen.size >= maxLines) break
        }
        flush()
        return seen.take(maxLines).joinToString("\n").take(8_000)
    }
}
