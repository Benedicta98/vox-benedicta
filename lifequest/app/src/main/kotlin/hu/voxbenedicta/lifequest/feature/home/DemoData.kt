package hu.voxbenedicta.lifequest.feature.home

import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.domain.backup.BackupFile
import hu.voxbenedicta.lifequest.domain.backup.BranchB
import hu.voxbenedicta.lifequest.domain.backup.CustomAchB
import hu.voxbenedicta.lifequest.domain.backup.DayStateB
import hu.voxbenedicta.lifequest.domain.backup.ExperienceB
import hu.voxbenedicta.lifequest.domain.backup.JournalB
import hu.voxbenedicta.lifequest.domain.backup.ReflectionB
import hu.voxbenedicta.lifequest.domain.backup.LogB
import hu.voxbenedicta.lifequest.domain.backup.MilestoneB
import hu.voxbenedicta.lifequest.domain.backup.ProfileB
import hu.voxbenedicta.lifequest.domain.backup.ProjectB
import hu.voxbenedicta.lifequest.domain.backup.QuestB
import hu.voxbenedicta.lifequest.domain.backup.SubSkillB
import hu.voxbenedicta.lifequest.domain.model.BranchTemplate
import hu.voxbenedicta.lifequest.domain.model.Frequency
import hu.voxbenedicta.lifequest.domain.model.HabitStage
import hu.voxbenedicta.lifequest.domain.model.QuantityUnit
import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.domain.model.QuestKind
import hu.voxbenedicta.lifequest.domain.model.SkillBranch
import hu.voxbenedicta.lifequest.domain.model.SubSkill
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.domain.model.TierSpec
import hu.voxbenedicta.lifequest.domain.model.Tiers
import hu.voxbenedicta.lifequest.domain.model.TimeOfDay
import hu.voxbenedicta.lifequest.domain.xp.XpCalculator
import hu.voxbenedicta.lifequest.domain.xp.XpRules
import hu.voxbenedicta.lifequest.data.repo.DefaultNames
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.ZoneId
import kotlin.random.Random

/**
 * Optional sample world: habits (with a stacking chain), quests, main quests and about
 * six weeks of history — so every screen can be explored right away.
 */
object DemoData {
    fun build(
        today: LocalDate,
        zone: ZoneId,
        existingBranches: List<SkillBranch>,
        existingSubs: List<SubSkill>,
        names: DefaultNames,
        text: (Int) -> String = { "" },
        seed: Int = 7,
    ): BackupFile {
        val rnd = Random(seed)
        val todayDay = today.toEpochDay()
        fun millis(day: Long, hour: Int, minute: Int = 0) = LocalDate.ofEpochDay(day).atTime(hour, minute).atZone(zone).toInstant().toEpochMilli()

        // Areas: keep the user's current ones, or create the defaults.
        val branches = if (existingBranches.isNotEmpty()) existingBranches else
            hu.voxbenedicta.lifequest.domain.defaults.DefaultContent.BRANCHES.mapIndexed { i, d ->
                SkillBranch(i + 1L, names.branch(d.template), "", d.iconKey, d.hue, d.template, i, false, 0)
            }
        val subs = if (existingSubs.isNotEmpty() && existingBranches.isNotEmpty()) existingSubs else {
            var id = 1L
            hu.voxbenedicta.lifequest.domain.defaults.DefaultContent.BRANCHES.flatMapIndexed { i, d ->
                d.subskills.mapIndexed { j, k -> SubSkill(id++, i + 1L, names.subskill(k), k, j) }
            }
        }
        fun b(t: BranchTemplate) = branches.first { it.template == t }.id
        fun s(key: String) = subs.firstOrNull { it.templateKey == key }?.id

        var qid = 0L
        val quests = ArrayList<Quest>()
        fun q(
            title: Int, kind: QuestKind, branch: BranchTemplate, sub: String?, icon: String, unit: QuantityUnit, tiers: Tiers,
            est: Int?, perUnit: Double = 0.0, freq: Frequency = Frequency.FLEXIBLE, tod: TimeOfDay = TimeOfDay.ANY, trigger: Int? = null,
            anchor: Long? = null, stage: HabitStage = HabitStage.NEW, project: Long? = null, diff: Int = 2, reward: Int? = null,
            reminder: Int? = null, deadline: Long? = null,
        ): Long {
            val id = ++qid
            quests += Quest(
                id = id, title = text(title), kind = kind, branchId = b(branch), subskillId = sub?.let { s(it) }, projectId = project,
                iconKey = icon, estimatedMinutes = est, unit = unit, tiers = tiers, xpPerUnit = perUnit, frequency = freq,
                deadlineEpochDay = deadline, difficulty = diff, sortOrder = id.toInt(), createdAt = millis(todayDay - 46, 9),
                timeOfDay = tod, reminderMinuteOfDay = reminder, triggerText = trigger?.let { text(it) } ?: "", anchorQuestId = anchor,
                rewardText = reward?.let { text(it) } ?: "", stage = stage,
            )
            return id
        }
        fun t(mini: Double?, normal: Double?, ext: Double?, miniLabel: Int? = null) =
            Tiers(TierSpec(mini, miniLabel?.let { text(it) } ?: ""), TierSpec(normal), TierSpec(ext))

        // Projects
        val novel = 1L; val suite = 2L; val app = 3L; val chorale = 4L
        val projects = listOf(
            ProjectB(novel, text(R.string.demo_p_novel), text(R.string.demo_p_novel_desc), b(BranchTemplate.CREATIVITY), "story", unit = "WORDS", targetAmount = 80_000.0, createdAt = millis(todayDay - 45, 10)),
            ProjectB(suite, text(R.string.demo_p_suite), "", b(BranchTemplate.MUSIC), "score", createdAt = millis(todayDay - 30, 10)),
            ProjectB(app, text(R.string.demo_p_app), "", b(BranchTemplate.TECHNOLOGY), "code", createdAt = millis(todayDay - 25, 10)),
            ProjectB(chorale, text(R.string.demo_p_chorale), "", b(BranchTemplate.MUSIC), "piano", status = "COMPLETED", createdAt = millis(todayDay - 60, 10), completedAt = millis(todayDay - 18, 19)),
        )
        val milestones = listOf(
            MilestoneB(1, novel, text(R.string.demo_m_chapter), done = true, doneAt = millis(todayDay - 20, 21)),
            MilestoneB(2, novel, text(R.string.demo_m_10k), done = false),
            MilestoneB(3, novel, text(R.string.demo_m_midpoint), done = false),
            MilestoneB(4, suite, text(R.string.demo_m_theme), done = true, doneAt = millis(todayDay - 12, 20)),
            MilestoneB(5, suite, text(R.string.demo_m_premiere), done = false),
        )

        // Habits — a stacking chain: after breakfast → short movement → walk
        val move = q(R.string.demo_h_move, QuestKind.HABIT, BranchTemplate.PHYSICAL, "exercise", "fitness", QuantityUnit.MINUTES, t(null, 10.0, 20.0, R.string.demo_one_exercise), 10, freq = Frequency.DAILY, tod = TimeOfDay.MORNING, trigger = R.string.demo_tr_breakfast, stage = HabitStage.BUILDING, reward = R.string.demo_rw_coffee, reminder = 8 * 60)
        val walk = q(R.string.demo_h_walk, QuestKind.HABIT, BranchTemplate.PHYSICAL, "walking", "walk", QuantityUnit.KM, t(0.5, 2.0, 5.0), 25, perUnit = 2.0, freq = Frequency.timesPerWeek(4), tod = TimeOfDay.MORNING, anchor = move, stage = HabitStage.EXPLORING)
        val read = q(R.string.demo_h_read, QuestKind.HABIT, BranchTemplate.KNOWLEDGE, "reading", "book", QuantityUnit.PAGES, t(2.0, 5.0, 20.0), 15, perUnit = 0.5, freq = Frequency.DAILY, tod = TimeOfDay.EVENING, trigger = R.string.demo_tr_teeth, stage = HabitStage.PRACTICED)
        val organ = q(R.string.demo_h_organ, QuestKind.HABIT, BranchTemplate.MUSIC, "instrument", "piano", QuantityUnit.BARS, t(1.0, 4.0, 8.0), 20, perUnit = 1.0, freq = Frequency.timesPerWeek(5), tod = TimeOfDay.MIDDAY, trigger = R.string.demo_tr_lunch, stage = HabitStage.BUILDING, diff = 3)
        val creative = q(R.string.demo_h_creative, QuestKind.HABIT, BranchTemplate.CREATIVITY, "creative_projects", "palette", QuantityUnit.MINUTES, t(5.0, 15.0, 45.0), 15, freq = Frequency.weekdays(DayOfWeek.MONDAY, DayOfWeek.WEDNESDAY, DayOfWeek.FRIDAY, DayOfWeek.SUNDAY), tod = TimeOfDay.EVENING, trigger = R.string.demo_tr_dinner, stage = HabitStage.EXPLORING)
        val water = q(R.string.demo_h_water, QuestKind.HABIT, BranchTemplate.PHYSICAL, "nutrition", "water", QuantityUnit.GLASSES, t(1.0, 4.0, 8.0), 2, perUnit = 0.5, freq = Frequency.DAILY, stage = HabitStage.ROUTINE, diff = 1)
        val sleep = q(R.string.demo_h_sleep, QuestKind.HABIT, BranchTemplate.REGENERATION, "sleep", "sleep", QuantityUnit.NONE, t(null, null, null), 10, freq = Frequency.DAILY, tod = TimeOfDay.EVENING, anchor = read, stage = HabitStage.NEW, diff = 1)

        // Quests
        val words = q(R.string.demo_q_words, QuestKind.REPEATING, BranchTemplate.CREATIVITY, "novel", "write", QuantityUnit.WORDS, t(20.0, 200.0, 1000.0), 20, perUnit = 0.05, project = novel, diff = 3)
        val tidy = q(R.string.demo_q_tidy, QuestKind.DAILY, BranchTemplate.ENVIRONMENT, "tidying", "box", QuantityUnit.PIECES, t(1.0, 5.0, 15.0), 10, diff = 1)
        val bars = q(R.string.demo_q_bars, QuestKind.REPEATING, BranchTemplate.MUSIC, "repertoire", "score", QuantityUnit.BARS, t(1.0, 2.0, 8.0), 15, perUnit = 2.0, project = suite)
        val lang = q(R.string.demo_q_language, QuestKind.DAILY, BranchTemplate.KNOWLEDGE, "languages", "language", QuantityUnit.MINUTES, t(3.0, 10.0, 25.0), 10)
        val friend = q(R.string.demo_q_friend, QuestKind.WEEKLY, BranchTemplate.RELATIONSHIPS, "friends", "people", QuantityUnit.NONE, t(null, null, null), 20, freq = Frequency.timesPerWeek(1))
        q(R.string.demo_q_bills, QuestKind.ONE_TIME, BranchTemplate.ENVIRONMENT, "errands", "errand", QuantityUnit.NONE, t(null, null, null), 30, deadline = todayDay + 5)
        q(R.string.demo_q_ai, QuestKind.SIDE, BranchTemplate.TECHNOLOGY, "ai_tools", "ai", QuantityUnit.MINUTES, t(10.0, 30.0, 60.0), 30)
        val restQ = q(R.string.demo_q_rest, QuestKind.SIDE, BranchTemplate.REGENERATION, "rest", "spa", QuantityUnit.MINUTES, t(10.0, 30.0, 90.0), 30, diff = 1)
        q(R.string.demo_q_proto, QuestKind.ONE_TIME, BranchTemplate.TECHNOLOGY, "app_dev", "devices", QuantityUnit.NONE, t(null, null, null), 60, project = app, diff = 4)
        val ideas = q(R.string.demo_q_ideas, QuestKind.ONE_TIME, BranchTemplate.TECHNOLOGY, "app_dev", "idea", QuantityUnit.NONE, t(null, null, null), 30, project = app)
        q(R.string.demo_q_tests, QuestKind.ONE_TIME, BranchTemplate.TECHNOLOGY, "app_dev", "build", QuantityUnit.NONE, t(null, null, null), 45, project = app)
        val harmony = q(R.string.demo_q_harmony, QuestKind.ONE_TIME, BranchTemplate.MUSIC, "composition", "score", QuantityUnit.NONE, t(null, null, null), 60, project = suite, diff = 4)

        // History
        val rules = XpRules()
        val byId = quests.associateBy { it.id }
        val logs = ArrayList<LogB>()
        var lid = 0L
        val lastDay = HashMap<Long, Long>()
        // A separate generator, so the sample history itself stays the same as in 1.0.
        val originRnd = Random(seed + 1)
        fun log(questId: Long, day: Long, hour: Int, tier: Tier, amount: Double? = null) {
            val qq = byId.getValue(questId)
            val a = amount ?: qq.tiers.of(tier).amount
            val xp = XpCalculator.forQuest(qq, tier, a, rules)
            val comeback = lastDay[questId]?.let { day - it >= 7 } ?: false
            lastDay[questId] = day
            logs += LogB(
                ++lid, millis(day, hour, rnd.nextInt(60)), day, "QUEST", qq.title, qq.id, qq.projectId, qq.branchId, qq.subskillId,
                tier.name, a, qq.unit.name, ((qq.estimatedMinutes ?: 10) * 60L * when (tier) { Tier.MINI -> 1; Tier.NORMAL -> 3; Tier.EXTENDED -> 6 } / 3),
                xp.total, xp.parts, comeback = comeback,
                origin = when (originRnd.nextInt(12)) { 0 -> "DISCOVERY"; 1 -> "RECOMMENDATION"; 2 -> "SURPRISE"; else -> "SELF" },
            )
        }
        fun pickTier(): Tier = when (rnd.nextInt(10)) { in 0..2 -> Tier.MINI; in 3..7 -> Tier.NORMAL; else -> Tier.EXTENDED }
        for (d in (todayDay - 44)..(todayDay - 1)) {
            if (rnd.nextFloat() < 0.75f) log(move, d, 8, pickTier())
            if (rnd.nextFloat() < 0.45f) log(walk, d, 9, pickTier())
            if (rnd.nextFloat() < 0.7f) log(read, d, 22, pickTier())
            // Organ: a ten-day break in the middle, then a warm comeback
            if (d !in (todayDay - 26)..(todayDay - 17) && rnd.nextFloat() < 0.7f) log(organ, d, 13, pickTier())
            if (LocalDate.ofEpochDay(d).dayOfWeek in setOf(DayOfWeek.MONDAY, DayOfWeek.WEDNESDAY, DayOfWeek.FRIDAY, DayOfWeek.SUNDAY) && rnd.nextFloat() < 0.6f) log(creative, d, 20, pickTier())
            if (rnd.nextFloat() < 0.85f) log(water, d, 15, pickTier())
            if (rnd.nextFloat() < 0.35f) log(words, d, 21, pickTier(), amount = (100 + rnd.nextInt(900)).toDouble())
            if (rnd.nextFloat() < 0.4f) log(tidy, d, 18, pickTier())
            if (rnd.nextFloat() < 0.3f) log(bars, d, 14, pickTier())
            if (rnd.nextFloat() < 0.5f) log(lang, d, 7, pickTier())
            if (LocalDate.ofEpochDay(d).dayOfWeek == DayOfWeek.SATURDAY) log(friend, d, 17, Tier.NORMAL)
            if (rnd.nextFloat() < 0.15f) log(restQ, d, 16, Tier.NORMAL)
            if (rnd.nextFloat() < 0.4f) log(sleep, d, 23, Tier.NORMAL)
        }
        // Today: a couple of things done already
        log(move, todayDay, 8, Tier.NORMAL)
        log(water, todayDay, 10, Tier.MINI)
        // One-time tasks done once
        log(ideas, todayDay - 20, 19, Tier.NORMAL)
        log(harmony, todayDay - 6, 20, Tier.EXTENDED)
        // Project awards
        logs += LogB(++lid, millis(todayDay - 20, 21), todayDay - 20, "PROJECT_MILESTONE", "${text(R.string.demo_p_novel)} — ${text(R.string.demo_m_chapter)}", projectId = novel, branchId = b(BranchTemplate.CREATIVITY), xp = 100, externalId = "ms:1")
        logs += LogB(++lid, millis(todayDay - 12, 20), todayDay - 12, "PROJECT_MILESTONE", "${text(R.string.demo_p_suite)} — ${text(R.string.demo_m_theme)}", projectId = suite, branchId = b(BranchTemplate.MUSIC), xp = 100, externalId = "ms:4")
        logs += LogB(++lid, millis(todayDay - 18, 19), todayDay - 18, "PROJECT_COMPLETE", text(R.string.demo_p_chorale), projectId = chorale, branchId = b(BranchTemplate.MUSIC), xp = 250, externalId = "pc:4")
        logs.sortBy { it.timestamp }

        return BackupFile(
            exportedAt = System.currentTimeMillis(),
            appVersion = "demo",
            profile = ProfileB("", null, 42f, millis(todayDay - 46, 9)),
            branches = branches.map { BranchB(it.id, it.name, it.description, it.iconKey, it.hue, it.template?.name, it.sortOrder, it.archived, it.createdAt) },
            subskills = subs.map { SubSkillB(it.id, it.branchId, it.name, it.templateKey, it.sortOrder) },
            quests = quests.map { qq ->
                QuestB(
                    qq.id, qq.title, qq.description, qq.kind.name, qq.branchId, qq.subskillId, qq.projectId, qq.iconKey, qq.xpReward, qq.estimatedMinutes,
                    qq.unit.name, qq.customUnit, qq.tiers, qq.xpPerUnit, qq.frequency, qq.deadlineEpochDay, qq.difficulty, qq.archived, qq.sortOrder,
                    qq.createdAt, qq.updatedAt, qq.timeOfDay.name, qq.reminderMinuteOfDay, qq.triggerText, qq.anchorQuestId, qq.rewardText, qq.note, qq.stage.name,
                    favorite = qq.id == organ || qq.id == read,
                )
            },
            projects = projects,
            milestones = milestones,
            logs = logs,
            customAchievements = listOf(CustomAchB(1, text(R.string.demo_ca_title), text(R.string.demo_ca_desc), "book", "RARE", "QUEST_COMPLETIONS", 30, refId = read)),
            dayStates = listOf(DayStateB(todayDay, "NORMAL")),
            journals = listOf(JournalB("QUEST", organ, why = text(R.string.demo_j_why), love = text(R.string.demo_j_love), updatedAt = millis(todayDay - 30, 20))),
            reflections = listOf(
                ReflectionB(1, millis(todayDay - 3, 14), todayDay - 3, questId = organ, tags = "ENJOYABLE,IMMERSED", discovered = text(R.string.demo_r_discovered), memorable = true),
                ReflectionB(2, millis(todayDay - 1, 22), todayDay - 1, questId = read, tags = "CURIOUS", feeling = text(R.string.demo_r_feeling)),
            ),
            experiences = listOf(
                ExperienceB(1, "TOGETHER", todayDay - 9, text(R.string.demo_e_hike), people = text(R.string.demo_e_people), branchId = b(BranchTemplate.PHYSICAL), createdAt = millis(todayDay - 9, 20)),
                ExperienceB(2, "CELEBRATION", todayDay - 18, text(R.string.demo_e_concert), branchId = b(BranchTemplate.MUSIC), projectId = chorale, createdAt = millis(todayDay - 18, 22)),
            ),
        )
    }
}
