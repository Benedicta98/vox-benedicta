package hu.voxbenedicta.repertoire.domain.export

import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PracticeSession
import hu.voxbenedicta.repertoire.domain.model.ProgressEvent
import hu.voxbenedicta.repertoire.domain.model.ProgressTarget
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/** Minimal RFC 4180 CSV writer. */
object Csv {
    const val BOM = "﻿"
    private const val EOL = "\r\n"

    fun escape(value: Any?): String {
        val s = when (value) {
            null -> ""
            is Double -> if (value.isNaN()) "" else "%.2f".format(java.util.Locale.ROOT, value)
            is Float -> if (value.isNaN()) "" else "%.2f".format(java.util.Locale.ROOT, value)
            else -> value.toString()
        }
        val needsQuotes = s.any { it == ',' || it == '"' || it == '\n' || it == '\r' } ||
            s.startsWith(' ') || s.endsWith(' ')
        return if (needsQuotes) "\"" + s.replace("\"", "\"\"") + "\"" else s
    }

    fun row(values: List<Any?>): String = values.joinToString(",") { escape(it) }

    /** Full document with UTF-8 BOM (so spreadsheet apps detect accented characters). */
    fun document(header: List<String>, rows: List<List<Any?>>): String = buildString {
        append(BOM)
        append(row(header)).append(EOL)
        for (r in rows) append(row(r)).append(EOL)
    }

    /** Parses CSV produced by [document] (used by tests and for round-trip checks). */
    fun parse(text: String): List<List<String>> {
        val src = text.removePrefix(BOM)
        val rows = ArrayList<List<String>>()
        var field = StringBuilder()
        var row = ArrayList<String>()
        var i = 0
        var inQuotes = false
        while (i < src.length) {
            val c = src[i]
            if (inQuotes) {
                if (c == '"') {
                    if (i + 1 < src.length && src[i + 1] == '"') {
                        field.append('"'); i++
                    } else {
                        inQuotes = false
                    }
                } else {
                    field.append(c)
                }
            } else {
                when (c) {
                    '"' -> inQuotes = true
                    ',' -> { row.add(field.toString()); field = StringBuilder() }
                    '\r' -> {}
                    '\n' -> {
                        row.add(field.toString()); field = StringBuilder()
                        rows.add(row); row = ArrayList()
                    }
                    else -> field.append(c)
                }
            }
            i++
        }
        if (field.isNotEmpty() || row.isNotEmpty()) {
            row.add(field.toString()); rows.add(row)
        }
        return rows
    }
}

object CsvExporter {
    private val dateFmt = DateTimeFormatter.ISO_LOCAL_DATE
    private val dateTimeFmt = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm")

    private fun date(epochDay: Long) = LocalDate.ofEpochDay(epochDay).format(dateFmt)
    private fun dateTime(millis: Long?, zone: ZoneId) =
        millis?.let { Instant.ofEpochMilli(it).atZone(zone).format(dateTimeFmt) }

    fun repertoire(
        pieces: List<Piece>,
        practiceSecondsByPiece: Map<Long, Long>,
        zone: ZoneId = ZoneId.systemDefault(),
    ): String {
        val header = listOf(
            "id", "composer", "title", "movement", "category", "archived", "start_date",
            "total_bars", "target_tempo", "difficulty",
            "bars_learning", "bars_learned", "bars_stable", "bars_performance_ready",
            "learned_percent", "stable_percent", "performance_percent",
            "transitions_total", "transitions_stable", "transitions_percent",
            "practice_minutes", "last_practiced", "completed_at", "notes", "favorite", "era",
        )
        val rows = pieces.map { p ->
            val s = p.stats
            listOf(
                p.id, p.composer, p.title, p.movement, p.category.name, p.archived, date(p.startEpochDay),
                p.totalBars, p.targetTempo, p.difficulty,
                s.started, s.learned, s.stable, s.performanceReady,
                s.learnedPercent, s.stablePercent, s.performancePercent,
                s.totalTransitions, s.stableTransitions, s.transitionPercent,
                (practiceSecondsByPiece[p.id] ?: 0L) / 60,
                dateTime(p.lastPracticedAt, zone), dateTime(p.completedAt, zone), p.notes, p.favorite, p.era?.name,
            )
        }
        return Csv.document(header, rows)
    }

    fun practiceLog(
        sessions: List<PracticeSession>,
        pieceNames: Map<Long, String>,
        zone: ZoneId = ZoneId.systemDefault(),
    ): String {
        val header = listOf("session_id", "date", "started", "ended", "mode", "origin", "piece_id", "piece", "minutes", "session_total_minutes", "note")
        val rows = ArrayList<List<Any?>>()
        for (s in sessions.sortedBy { it.startedAt }) {
            if (s.pieces.isEmpty()) {
                rows += listOf(s.id, date(s.epochDay), dateTime(s.startedAt, zone), dateTime(s.endedAt, zone), s.mode.name, s.origin.name, null, null, 0, s.totalSeconds / 60.0, s.note)
            }
            for (p in s.pieces) {
                rows += listOf(
                    s.id, date(s.epochDay), dateTime(s.startedAt, zone), dateTime(s.endedAt, zone), s.mode.name, s.origin.name,
                    p.pieceId, pieceNames[p.pieceId], p.seconds / 60.0, s.totalSeconds / 60.0, s.note,
                )
            }
        }
        return Csv.document(header, rows)
    }

    fun progressLog(
        events: List<ProgressEvent>,
        pieceNames: Map<Long, String>,
        zone: ZoneId = ZoneId.systemDefault(),
    ): String {
        val header = listOf("time", "piece_id", "piece", "kind", "bar", "from", "to", "first_time")
        val rows = events.sortedBy { it.timestamp }.map { e ->
            val (from, to) = when (e.target) {
                ProgressTarget.BAR -> BarState.fromLevel(e.fromLevel).name to BarState.fromLevel(e.toLevel).name
                ProgressTarget.TRANSITION -> TransitionState.fromLevel(e.fromLevel).name to TransitionState.fromLevel(e.toLevel).name
            }
            val bar = when (e.target) {
                ProgressTarget.BAR -> "${e.index + 1}"
                ProgressTarget.TRANSITION -> "${e.index + 1}-${e.index + 2}"
            }
            listOf(dateTime(e.timestamp, zone), e.pieceId, pieceNames[e.pieceId], e.target.name, bar, from, to, e.newMax > e.prevMax)
        }
        return Csv.document(header, rows)
    }

    /** The personal musical journal: piece journals, reflections and shared experiences. */
    fun journal(
        journals: List<hu.voxbenedicta.repertoire.domain.engage.PieceJournal>,
        reflections: List<hu.voxbenedicta.repertoire.domain.engage.Reflection>,
        experiences: List<hu.voxbenedicta.repertoire.domain.engage.MusicalExperience>,
        pieceNames: Map<Long, String>,
        zone: ZoneId = ZoneId.systemDefault(),
    ): String {
        val header = listOf("type", "date", "piece_id", "piece", "kind_or_tags", "title_or_question", "text", "people", "memorable")
        val rows = ArrayList<List<Any?>>()
        for (j in journals) {
            val day = dateTime(j.updatedAt.takeIf { it > 0 }, zone)
            if (j.why.isNotBlank()) rows += listOf("journal", day, j.pieceId, pieceNames[j.pieceId], null, "why", j.why, null, null)
            if (j.love.isNotBlank()) rows += listOf("journal", day, j.pieceId, pieceNames[j.pieceId], null, "love", j.love, null, null)
            if (j.experience.isNotBlank()) rows += listOf("journal", day, j.pieceId, pieceNames[j.pieceId], null, "experience", j.experience, null, null)
        }
        for (r in reflections.sortedBy { it.timestamp }) {
            val text = listOf(r.discovered, r.feeling).filter { it.isNotBlank() }.joinToString(" | ")
            rows += listOf(
                "reflection", dateTime(r.timestamp, zone), r.pieceId, r.pieceId?.let { pieceNames[it] },
                r.tags.joinToString(";") { it.name }, null, text, null, r.memorable,
            )
        }
        for (e in experiences.sortedBy { it.epochDay }) {
            rows += listOf(
                "experience", date(e.epochDay), e.pieceId, e.pieceId?.let { pieceNames[it] },
                e.kind.name, e.title, e.note, e.people, null,
            )
        }
        return Csv.document(header, rows)
    }
}
