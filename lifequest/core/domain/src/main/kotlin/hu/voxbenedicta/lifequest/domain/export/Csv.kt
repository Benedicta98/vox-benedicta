package hu.voxbenedicta.lifequest.domain.export

import hu.voxbenedicta.lifequest.domain.model.ActivityLog
import hu.voxbenedicta.lifequest.domain.model.Project
import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.domain.model.SkillBranch
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/** Minimal RFC 4180 CSV writer/reader. */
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
    private val dt = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm")

    fun activityLog(logs: List<ActivityLog>, branches: Map<Long, String>, zone: ZoneId = ZoneId.systemDefault()): String =
        Csv.document(
            listOf("time", "date", "title", "source", "branch", "tier", "amount", "unit", "minutes", "xp", "xp_breakdown", "note", "external_id", "origin"),
            logs.sortedBy { it.timestamp }.map { l ->
                listOf(
                    Instant.ofEpochMilli(l.timestamp).atZone(zone).format(dt), LocalDate.ofEpochDay(l.epochDay).toString(),
                    l.title, l.source.name, l.branchId?.let { branches[it] }, l.tier?.name, l.amount, l.unit.name,
                    l.durationSeconds / 60, l.xp, l.breakdown.joinToString(" + ") { "${it.kind}:${it.xp}" }, l.note, l.externalId, l.origin.name,
                )
            },
        )

    fun quests(quests: List<Quest>, branches: Map<Long, String>, completions: Map<Long, Int>, xp: Map<Long, Long>): String =
        Csv.document(
            listOf("id", "title", "kind", "branch", "unit", "mini", "normal", "extended", "xp_reward", "difficulty", "frequency", "habit_stage", "completions", "xp_earned", "archived"),
            quests.map { q ->
                listOf(
                    q.id, q.title, q.kind.name, q.branchId?.let { branches[it] }, if (q.unit.name == "CUSTOM") q.customUnit else q.unit.name,
                    q.tiers.mini.amount ?: q.tiers.mini.label, q.tiers.normal.amount ?: q.tiers.normal.label, q.tiers.extended.amount ?: q.tiers.extended.label,
                    q.xpReward, q.difficulty, q.frequency.type.name, if (q.isHabit) q.stage.name else null,
                    completions[q.id] ?: 0, xp[q.id] ?: 0, q.archived,
                )
            },
        )

    fun projects(projects: List<Project>, percent: Map<Long, Int>, branches: Map<Long, String>): String =
        Csv.document(
            listOf("id", "title", "branch", "status", "percent", "target", "unit", "created", "completed"),
            projects.map { p ->
                listOf(
                    p.id, p.title, p.branchId?.let { branches[it] }, p.status.name, percent[p.id] ?: 0, p.targetAmount,
                    if (p.unit.name == "CUSTOM") p.customUnit else p.unit.name,
                    LocalDate.ofEpochDay(p.createdAt / 86_400_000).toString(), p.completedAt?.let { LocalDate.ofEpochDay(it / 86_400_000).toString() },
                )
            },
        )

    fun branchNames(branches: List<SkillBranch>) = branches.associate { it.id to it.name }

    /** The personal journal, reflections and experiences in one sheet. */
    fun journal(
        journals: List<hu.voxbenedicta.lifequest.domain.engage.PersonalJournal>,
        reflections: List<hu.voxbenedicta.lifequest.domain.engage.Reflection>,
        experiences: List<hu.voxbenedicta.lifequest.domain.engage.LifeExperience>,
        questNames: Map<Long, String>,
        projectNames: Map<Long, String>,
        zone: ZoneId = ZoneId.systemDefault(),
    ): String {
        val header = listOf("type", "date", "target", "name", "kind_or_tags", "title_or_question", "text", "people", "memorable")
        val rows = ArrayList<List<Any?>>()
        fun time(ms: Long) = if (ms > 0) Instant.ofEpochMilli(ms).atZone(zone).format(dt) else null
        for (j in journals) {
            val name = if (j.target == hu.voxbenedicta.lifequest.domain.engage.JournalTarget.QUEST) questNames[j.targetId] else projectNames[j.targetId]
            val target = "${j.target.name.lowercase()}:${j.targetId}"
            if (j.why.isNotBlank()) rows += listOf("journal", time(j.updatedAt), target, name, null, "why", j.why, null, null)
            if (j.love.isNotBlank()) rows += listOf("journal", time(j.updatedAt), target, name, null, "love", j.love, null, null)
            if (j.experience.isNotBlank()) rows += listOf("journal", time(j.updatedAt), target, name, null, "experience", j.experience, null, null)
        }
        for (r in reflections.sortedBy { it.timestamp }) {
            val text = listOf(r.discovered, r.feeling).filter { it.isNotBlank() }.joinToString(" | ")
            rows += listOf("reflection", time(r.timestamp), r.questId?.let { "quest:$it" }, r.questId?.let { questNames[it] }, r.tags.joinToString(";") { it.name }, null, text, null, r.memorable)
        }
        for (e in experiences.sortedBy { it.epochDay }) {
            rows += listOf("experience", LocalDate.ofEpochDay(e.epochDay).toString(), e.projectId?.let { "project:$it" }, e.projectId?.let { projectNames[it] }, e.kind.name, e.title, e.note, e.people, null)
        }
        return Csv.document(header, rows)
    }
}
