package hu.voxbenedicta.repertoire.feature.home

import hu.voxbenedicta.repertoire.domain.backup.BackupFile
import hu.voxbenedicta.repertoire.domain.backup.EventBackup
import hu.voxbenedicta.repertoire.domain.backup.PieceBackup
import hu.voxbenedicta.repertoire.domain.backup.SessionBackup
import hu.voxbenedicta.repertoire.domain.backup.SessionPieceBackup
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import java.time.LocalDate
import java.time.ZoneId
import kotlin.random.Random

/**
 * Builds a realistic sample repertoire (organ literature) with ~4 months of history,
 * so a new user can explore every screen before entering their own pieces.
 */
object DemoData {

    private data class Spec(
        val composer: String,
        val title: String,
        val movement: String,
        val bars: Int,
        val category: PieceCategory,
        val learned: Float,
        val stable: Float,
        val perf: Float,
        val startDaysAgo: Int,
        val endDaysAgo: Int,
        val tempo: Int?,
        val difficulty: Int?,
    )

    private val specs = listOf(
        Spec("J. S. Bach", "Toccata und Fuge d-Moll", "BWV 565", 143, PieceCategory.ACTIVE, 0.64f, 0.33f, 0.09f, 38, 0, 84, 4),
        Spec("César Franck", "Choral No. 3 a-Moll", "", 186, PieceCategory.ACTIVE, 0.37f, 0.12f, 0f, 30, 0, 96, 5),
        Spec("Maurice Duruflé", "Prélude et fugue sur le nom d'Alain", "Prélude", 128, PieceCategory.ACTIVE, 0.19f, 0.03f, 0f, 16, 1, 120, 5),
        Spec("Louis Vierne", "Symphonie No. 1", "Final", 222, PieceCategory.CONCERT_READY, 1f, 1f, 0.86f, 125, 45, 132, 4),
        Spec("Charles-Marie Widor", "Symphonie No. 5", "Toccata", 211, PieceCategory.MAINTAINED, 1f, 1f, 1f, 160, 70, 118, 4),
        Spec("J. S. Bach", "Präludium und Fuge e-Moll", "BWV 548 – Präludium", 137, PieceCategory.LATER, 0f, 0f, 0f, 2, 2, null, 4),
    )

    fun build(today: LocalDate, zone: ZoneId, seed: Int = 2026): BackupFile {
        val rnd = Random(seed)
        val pieces = ArrayList<PieceBackup>()
        val events = ArrayList<EventBackup>()
        val dayLearned = HashMap<Pair<Long, Long>, Int>() // (day, piece) -> learned
        val dayStable = HashMap<Pair<Long, Long>, Int>()
        val todayDay = today.toEpochDay()

        specs.forEachIndexed { idx, s ->
            val id = idx + 1L
            val n = s.bars
            val bars = IntArray(n)
            val nLearned = (n * s.learned).toInt()
            val nStable = (n * s.stable).toInt()
            val nPerf = (n * s.perf).toInt()
            // Learn roughly from the beginning, with a few islands (non-linear learning is fine).
            val order = (0 until n).sortedBy { it + rnd.nextInt(-6, 7) * if (s.learned < 1f) 1 else 0 }
            val learnedSet = order.take(nLearned)
            val started = order.drop(nLearned).take((n * 0.06f).toInt().coerceAtMost(n - nLearned))
            for (b in learnedSet) bars[b] = 2
            for (b in learnedSet.take(nStable)) bars[b] = 3
            for (b in learnedSet.take(nPerf)) bars[b] = 4
            if (s.learned in 0.01f..0.99f) for (b in started) bars[b] = 1

            val span = (s.startDaysAgo - s.endDaysAgo).coerceAtLeast(1)
            fun dayFor(fraction: Float): Long = todayDay - s.startDaysAgo + (fraction * span).toLong().coerceIn(0, span.toLong())
            var ts = 0L
            for ((rank, b) in learnedSet.withIndex()) {
                val f = rank.toFloat() / learnedSet.size.coerceAtLeast(1)
                val dLearn = dayFor(f * 0.85f)
                fun ev(day: Long, from: Int, to: Int) {
                    val millis = LocalDate.ofEpochDay(day).atTime(17, 0).atZone(zone).toInstant().toEpochMilli() + (ts++ * 1000)
                    events += EventBackup(id, "demo-$id-$day", millis, day, 0, b, from, to, from, to, null)
                }
                ev(dLearn, 0, 2)
                dayLearned.merge(dLearn to id, 1, Int::plus)
                if (bars[b] >= 3) {
                    val dStable = (dLearn + 3 + rnd.nextInt(8)).coerceAtMost(todayDay)
                    ev(dStable, 2, 3)
                    dayStable.merge(dStable to id, 1, Int::plus)
                    if (bars[b] >= 4) ev((dStable + 4 + rnd.nextInt(10)).coerceAtMost(todayDay), 3, 4)
                }
            }
            for (b in started) {
                if (bars[b] != 1) continue
                val day = todayDay - rnd.nextInt(0, 3)
                val millis = LocalDate.ofEpochDay(day).atTime(18, 0).atZone(zone).toInstant().toEpochMilli() + b
                events += EventBackup(id, "demo-$id-s$day", millis, day, 0, b, 0, 1, 0, 1, null)
            }
            // Transitions: stabilised between consecutive stable bars.
            val tr = CharArray((n - 1).coerceAtLeast(0)) { '0' }
            for (i in 0 until n - 1) {
                if (bars[i] >= 3 && bars[i + 1] >= 3) {
                    tr[i] = '2'
                    val day = dayFor(0.9f).coerceAtMost(todayDay)
                    val millis = LocalDate.ofEpochDay(day).atTime(19, 0).atZone(zone).toInstant().toEpochMilli() + i
                    events += EventBackup(id, "demo-$id-t$day", millis, day, 1, i, 0, 2, 0, 2, null)
                } else if (bars[i] >= 2 && bars[i + 1] >= 2) {
                    tr[i] = '1'
                }
            }
            val barString = bars.joinToString("")
            val completedAt = if (s.learned >= 1f) {
                LocalDate.ofEpochDay(dayFor(0.85f)).atTime(20, 0).atZone(zone).toInstant().toEpochMilli()
            } else {
                null
            }
            val lastPracticed = if (s.learned > 0f) LocalDate.ofEpochDay(todayDay - s.endDaysAgo).atTime(18, 30).atZone(zone).toInstant().toEpochMilli() else null
            pieces += PieceBackup(
                id = id, composer = s.composer, title = s.title, movement = s.movement, totalBars = n,
                targetTempo = s.tempo, difficulty = s.difficulty, notes = "",
                category = s.category.name, startEpochDay = todayDay - s.startDaysAgo,
                archived = false, createdAt = LocalDate.ofEpochDay(todayDay - s.startDaysAgo).atStartOfDay(zone).toInstant().toEpochMilli(),
                updatedAt = lastPracticed ?: 0, lastPracticedAt = lastPracticed, completedAt = completedAt, sortOrder = idx,
                bars = barString, barMax = barString, transitions = String(tr), transitionMax = String(tr),
            )
        }

        // Practice sessions consistent with the progress (~7–11 bars per hour, getting faster).
        val sessions = ArrayList<SessionBackup>()
        var sid = 1L
        val days = (dayLearned.keys + dayStable.keys).map { it.first }.distinct().sorted()
        for (day in days) {
            val piecesThatDay = (dayLearned.keys + dayStable.keys).filter { it.first == day }.map { it.second }.distinct()
            val parts = piecesThatDay.map { pid ->
                val learned = dayLearned[day to pid] ?: 0
                val stable = dayStable[day to pid] ?: 0
                val speed = 6.5 + 4.0 * (1.0 - (todayDay - day).coerceAtMost(160) / 160.0)
                val secs = ((learned / speed + stable / 30.0) * 3600).toLong().coerceAtLeast(600) + rnd.nextLong(0, 600)
                SessionPieceBackup(pid, secs)
            }
            val total = parts.sumOf { it.seconds }
            val start = LocalDate.ofEpochDay(day).atTime(16, 30).atZone(zone).toInstant().toEpochMilli()
            sessions += SessionBackup(
                id = sid++, startedAt = start, endedAt = start + total * 1000, epochDay = day,
                mode = if (parts.size > 1) SessionMode.INTERLEAVING.name else SessionMode.FOCUS.name,
                totalSeconds = total, pieces = parts,
            )
        }

        return BackupFile(
            exportedAt = System.currentTimeMillis(),
            appVersion = "demo",
            pieces = pieces,
            events = events.sortedBy { it.timestamp },
            sessions = sessions,
        )
    }
}
