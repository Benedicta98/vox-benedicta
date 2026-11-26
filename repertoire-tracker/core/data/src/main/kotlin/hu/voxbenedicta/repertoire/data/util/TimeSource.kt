package hu.voxbenedicta.repertoire.data.util

import android.os.SystemClock
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

interface TimeSource {
    /** Wall-clock time in epoch milliseconds. */
    fun now(): Long

    /** Monotonic time in milliseconds (unaffected by clock changes). */
    fun elapsed(): Long

    fun zone(): ZoneId

    fun today(): LocalDate = dayOf(now())

    fun dayOf(millis: Long): LocalDate = Instant.ofEpochMilli(millis).atZone(zone()).toLocalDate()
}

object SystemTimeSource : TimeSource {
    override fun now(): Long = System.currentTimeMillis()
    override fun elapsed(): Long = SystemClock.elapsedRealtime()
    override fun zone(): ZoneId = ZoneId.systemDefault()
}

/** Adjustable clock for tests. */
class FakeTimeSource(var nowMillis: Long = 1_764_000_000_000L, var zoneId: ZoneId = ZoneId.of("UTC")) : TimeSource {
    var elapsedMillis: Long = 10_000L
    override fun now(): Long = nowMillis
    override fun elapsed(): Long = elapsedMillis
    override fun zone(): ZoneId = zoneId
    fun advance(millis: Long) {
        nowMillis += millis
        elapsedMillis += millis
    }
}
