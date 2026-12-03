package hu.voxbenedicta.lifequest.domain

import hu.voxbenedicta.lifequest.domain.achievement.Achievement
import hu.voxbenedicta.lifequest.domain.achievement.AchievementCategory
import hu.voxbenedicta.lifequest.domain.achievement.AchievementEvaluator
import hu.voxbenedicta.lifequest.domain.achievement.LifeProgress
import hu.voxbenedicta.lifequest.domain.backup.BackupCodec
import hu.voxbenedicta.lifequest.domain.backup.BackupFile
import hu.voxbenedicta.lifequest.domain.backup.ExperienceB
import hu.voxbenedicta.lifequest.domain.backup.JournalB
import hu.voxbenedicta.lifequest.domain.backup.BackupFormatException
import hu.voxbenedicta.lifequest.domain.engage.DiscoveryKind
import hu.voxbenedicta.lifequest.domain.engage.ExperienceKind
import hu.voxbenedicta.lifequest.domain.engage.FeedbackAction
import hu.voxbenedicta.lifequest.domain.engage.LifeAnalyticsCalculator
import hu.voxbenedicta.lifequest.domain.engage.LifeAnticipationEngine
import hu.voxbenedicta.lifequest.domain.engage.LifeCollections
import hu.voxbenedicta.lifequest.domain.engage.LifeDiscovery
import hu.voxbenedicta.lifequest.domain.engage.LifeExperience
import hu.voxbenedicta.lifequest.domain.engage.LifeMemories
import hu.voxbenedicta.lifequest.domain.engage.LifeMemoryKind
import hu.voxbenedicta.lifequest.domain.engage.LifeRecInput
import hu.voxbenedicta.lifequest.domain.engage.LifeRecommender
import hu.voxbenedicta.lifequest.domain.engage.LifeSessionReporter
import hu.voxbenedicta.lifequest.domain.engage.RecFactor
import hu.voxbenedicta.lifequest.domain.engage.RecFeedback
import hu.voxbenedicta.lifequest.domain.engage.RecReason
import hu.voxbenedicta.lifequest.domain.engage.RecType
import hu.voxbenedicta.lifequest.domain.engage.Reflection
import hu.voxbenedicta.lifequest.domain.engage.ReflectionTag
import hu.voxbenedicta.lifequest.domain.engage.SessionOrigin
import hu.voxbenedicta.lifequest.domain.engage.UnlockKind
import hu.voxbenedicta.lifequest.domain.engage.Unlockable
import hu.voxbenedicta.lifequest.domain.habit.CompletionStats
import hu.voxbenedicta.lifequest.domain.model.ActivityLog
import hu.voxbenedicta.lifequest.domain.model.BranchTemplate
import hu.voxbenedicta.lifequest.domain.model.DailyState
import hu.voxbenedicta.lifequest.domain.model.LogSource
import hu.voxbenedicta.lifequest.domain.model.Project
import hu.voxbenedicta.lifequest.domain.model.ProjectStatus
import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.domain.model.QuestKind
import hu.voxbenedicta.lifequest.domain.model.Rarity
import hu.voxbenedicta.lifequest.domain.model.SkillBranch
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.domain.model.TimeOfDay
import hu.voxbenedicta.lifequest.domain.settings.NotificationSettings
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.ZoneOffset

class LifeEngineTest {
    private val today = LocalDate.of(2026, 11, 26)
    private val d = today.toEpochDay()
    private val now = d * 86_400_000 + 12 * 3_600_000

    private fun log(
        id: Long, q: Long?, day: Long, xp: Int = 10, branch: Long? = null, source: LogSource = LogSource.QUEST,
        tier: Tier? = Tier.NORMAL, minutes: Long = 0, origin: SessionOrigin = SessionOrigin.SELF, comeback: Boolean = false,
    ) = ActivityLog(
        id = id, timestamp = day * 86_400_000, epochDay = day, source = source, title = "t$id", questId = q, branchId = branch,
        tier = tier, xp = xp, durationSeconds = minutes * 60, origin = origin, comeback = comeback,
    )

    private val branches = listOf(
        SkillBranch(id = 1, name = "Body", iconKey = "run", hue = 0f, template = BranchTemplate.PHYSICAL),
        SkillBranch(id = 2, name = "Music", iconKey = "music", hue = 100f, template = BranchTemplate.MUSIC),
        SkillBranch(id = 3, name = "Rest", iconKey = "leaf", hue = 200f, template = BranchTemplate.REGENERATION),
    )

    private val habit = Quest(id = 1, title = "Stretch", kind = QuestKind.HABIT, branchId = 1, estimatedMinutes = 6)
    private val practice = Quest(id = 2, title = "Practice", kind = QuestKind.REPEATING, branchId = 2, estimatedMinutes = 30, favorite = true)
    private val fresh = Quest(id = 3, title = "Walk", kind = QuestKind.REPEATING, branchId = 3, estimatedMinutes = 20)
    private val quests = listOf(habit, practice, fresh)

    private fun input(
        completions: Map<Long, CompletionStats> = mapOf(1L to CompletionStats(total = 4, lastEpochDay = d - 1), 2L to CompletionStats(total = 20, lastEpochDay = d - 2)),
        state: DailyState? = null, minutes: Int? = null, personalized: Boolean = true, feedback: List<RecFeedback> = emptyList(),
        enjoyment: Map<Long, Int> = emptyMap(),
    ) = LifeRecInput(
        today = today, nowMillis = now, timeOfDay = TimeOfDay.ANY, quests = quests, completions = completions, branches = branches,
        projects = emptyList(), lastBranchDay = mapOf(1L to d - 1, 2L to d - 2), enjoyment = enjoyment, feedback = feedback,
        state = state, minutes = minutes, personalized = personalized,
    )

    // ───────── Recommender ─────────

    @Test
    fun recommenderOffersVariedExplainableCards() {
        val recs = LifeRecommender.recommend(input())
        assertTrue(recs.isNotEmpty())
        assertEquals(recs.size, recs.map { it.type }.distinct().size)
        assertEquals(recs.size, recs.map { it.questId }.distinct().size)
        for (r in recs) {
            assertTrue(r.reasons.isNotEmpty() && r.reasons.size <= 3)
            assertEquals(r.score, r.factors.values.sum(), 1e-9)
        }
        // Never-done quest in a resting area is a discovery.
        assertTrue(LifeRecommender.candidates(input()).any { it.type == RecType.DISCOVER && it.questId == 3L })
        assertTrue(LifeRecommender.candidates(input()).any { it.type == RecType.FAVORITE && it.questId == 2L })
    }

    @Test
    fun nearMilestoneAndQuickWinAreDetected() {
        val c = LifeRecommender.candidates(input())
        val near = c.first { it.type == RecType.NEAR_MILESTONE }
        assertEquals(1L, near.questId)
        assertEquals(5, near.milestone)
        assertEquals(1, near.toMilestone)
        val quick = c.first { it.type == RecType.QUICK_WIN }
        assertEquals(Tier.MINI, quick.tier)
        assertTrue(RecReason.SHORT_AND_DOABLE in quick.reasons)
    }

    @Test
    fun doneForNowQuestsAreNotSuggested() {
        val c = LifeRecommender.candidates(input(completions = mapOf(1L to CompletionStats(total = 4, lastEpochDay = d, today = 1))))
        assertTrue(c.none { it.questId == 1L })
    }

    @Test
    fun timeAvailableShrinksTierOrSkips() {
        val recs = LifeRecommender.candidates(input(minutes = 10))
        val practiceRec = recs.firstOrNull { it.questId == 2L }
        assertNotNull(practiceRec)
        assertEquals(Tier.MINI, practiceRec!!.tier) // 30 min → mini 10 min
        assertTrue(recs.all { (it.minutes ?: 0) <= 10 })
        assertTrue(LifeRecommender.candidates(input(minutes = 1)).isEmpty())
    }

    @Test
    fun feedbackLearningAndPersonalizationSwitch() {
        val dismissed = List(6) { RecFeedback(type = RecType.DISCOVER, questId = 99, action = FeedbackAction.DISMISSED, timestamp = now - it * 3_600_000L) }
        val inp = input(feedback = dismissed)
        assertTrue(LifeRecommender.feedbackScore(RecType.DISCOVER, 3, inp) < 0.3)
        assertEquals(0.5, LifeRecommender.feedbackScore(RecType.DISCOVER, 3, inp.copy(personalized = false)), 1e-9)
        // Plain mode: no interest / enjoyment / learning contribution.
        val plain = LifeRecommender.candidates(input(personalized = false))
        assertTrue(plain.all { (it.factors[RecFactor.INTEREST] ?: 0.0) == 0.0 && (it.factors[RecFactor.LEARNING] ?: 0.0) == 0.0 })
        // Just-dismissed quest is pushed down.
        val justDismissed = listOf(RecFeedback(type = RecType.FAVORITE, questId = 2, action = FeedbackAction.DISMISSED, timestamp = now))
        assertTrue(LifeRecommender.feedbackScore(RecType.FAVORITE, 2, input(feedback = justDismissed)) < LifeRecommender.feedbackScore(RecType.FAVORITE, 1, input(feedback = justDismissed)))
    }

    @Test
    fun excludeAndStateNudges() {
        val all = LifeRecommender.recommend(input(), limit = 10)
        val first = all.first()
        val again = LifeRecommender.recommend(input(), limit = 10, exclude = setOf(first.key))
        assertTrue(again.none { it.key == first.key })
        assertTrue(LifeRecommender.stateNudge(RecType.QUICK_WIN, null, DailyState.LOW) > 0)
        assertTrue(LifeRecommender.stateNudge(RecType.DISCOVER, branches[2], DailyState.REST) > 0)
        assertTrue(LifeRecommender.stateNudge(RecType.DISCOVER, branches[0], DailyState.REST) < 0)
        val enjoyed = LifeRecommender.candidates(input(enjoyment = mapOf(2L to 3)))
        assertTrue(enjoyed.any { it.questId == 2L && RecReason.ENJOYED_BEFORE in it.reasons })
    }

    @Test
    fun recommendationsAreDeterministicPerDay() {
        assertEquals(LifeRecommender.recommend(input()), LifeRecommender.recommend(input()))
    }

    // ───────── Discovery ─────────

    @Test
    fun discoveryIdeasAndSurprise() {
        val completions = mapOf(1L to CompletionStats(total = 4, lastEpochDay = d - 20), 2L to CompletionStats(total = 20, lastEpochDay = d - 2))
        val ideas = LifeDiscovery.allIdeas(quests, completions, branches, emptyList(), mapOf(1L to d - 20, 2L to d - 2), today)
        assertTrue(ideas.any { it.kind == DiscoveryKind.NEW_QUEST && it.questId == 3L })
        assertTrue(ideas.any { it.kind == DiscoveryKind.REVISIT && it.questId == 1L })
        assertTrue(ideas.any { it.kind == DiscoveryKind.QUIET_AREA && it.questId == 1L })
        assertTrue(ideas.any { it.kind == DiscoveryKind.MINI_VERSION && it.tier == Tier.MINI })
        val picked = LifeDiscovery.ideas(quests, completions, branches, emptyList(), emptyMap(), today, seed = 1)
        assertEquals(picked.size, picked.map { it.kind }.distinct().size)
        val s = LifeDiscovery.surprise(quests, completions, branches, emptyList(), emptyMap(), today, seed = 7)
        assertNotNull(s)
        val excluded = LifeDiscovery.allIdeas(quests, completions, branches, emptyList(), emptyMap(), today).map { it.key }.toSet()
        assertNull(LifeDiscovery.surprise(quests, completions, branches, emptyList(), emptyMap(), today, seed = 7, exclude = excluded))
    }

    @Test
    fun chainIdeaAfterAnchorDone() {
        val second = Quest(id = 4, title = "Breathe", kind = QuestKind.HABIT, anchorQuestId = 1, estimatedMinutes = 3)
        val c = mapOf(1L to CompletionStats(total = 5, lastEpochDay = d, today = 1))
        val ideas = LifeDiscovery.allIdeas(quests + second, c, branches, emptyList(), emptyMap(), today)
        assertTrue(ideas.any { it.kind == DiscoveryKind.NEXT_IN_CHAIN && it.questId == 4L })
    }

    // ───────── Achievements 2.0 ─────────

    @Test
    fun legacyKeysAreKeptAndEveryAchievementHasCategory() {
        val legacy = listOf(
            "first_step", "adventurer", "explorer", "seasoned", "persistent_creator", "legendary_traveler", "habit_builder", "habit_master",
            "habit_legend", "versatile", "world_builder", "restarter", "balance", "first_focus", "level_10", "level_25", "level_50", "level_100",
        )
        for (k in legacy) assertNotNull(k, Achievement.fromStorageKey("ach:$k"))
        assertEquals(Achievement.entries.size, Achievement.entries.map { it.key }.distinct().size)
        assertTrue(AchievementCategory.entries.all { c -> Achievement.entries.any { it.category == c } })
        assertTrue(Achievement.entries.any { it.hidden })
    }

    @Test
    fun newMetricsCountRealActivity() {
        val stacked = Quest(id = 4, title = "Breathe", kind = QuestKind.HABIT, anchorQuestId = 1)
        val logs = listOf(
            log(1, 2, d - 40, branch = 2, source = LogSource.FOCUS, minutes = 50),
            log(2, 2, d - 5, branch = 2, source = LogSource.FOCUS, minutes = 25, origin = SessionOrigin.DISCOVERY),
            log(3, 1, d - 4, branch = 1, tier = Tier.MINI),
            log(4, 4, d - 4, branch = 1, tier = Tier.MINI),
            log(5, 3, d - 3, branch = 3, origin = SessionOrigin.SURPRISE),
        )
        val p = LifeProgress.compute(logs, quests + stacked, emptyList())
        assertEquals(2, p.deepFocusSessions)
        assertEquals(1, p.immersionSessions)
        assertEquals(2, p.discoverySessions)
        assertEquals(2, p.miniCompletions)
        assertEquals(1, p.chainDays)
        assertEquals(3, p.varietyWeek)
        assertEquals(1, p.returns) // 35-day gap
        assertEquals(1, p.rediscoveredQuests) // quest 2 after 35 days
        val s = AchievementEvaluator.satisfied(p, emptyList())
        assertTrue(Achievement.IMMERSION.storageKey in s)
        assertTrue(Achievement.CHAIN_LINK.storageKey in s)
        assertTrue(Achievement.NEW_CHAPTER.storageKey in s)
        assertTrue(Achievement.REDISCOVERY.storageKey in s)
        assertFalse(Achievement.CURIOUS_EXPLORER.storageKey in s)
    }

    @Test
    fun experiencesUnlockConnectionAchievements() {
        val ex = listOf(
            LifeExperience(kind = ExperienceKind.TOGETHER, epochDay = d, title = "Hike"),
            LifeExperience(kind = ExperienceKind.CELEBRATION, epochDay = d, title = "Graduation"),
        )
        val p = LifeProgress.compute(emptyList(), emptyList(), emptyList(), ex)
        val s = AchievementEvaluator.satisfied(p, emptyList())
        assertTrue(Achievement.CONNECTION.storageKey in s)
        assertTrue(Achievement.LIFE_MILESTONE.storageKey in s)
        assertFalse(Achievement.COMMUNITY_SPIRIT.storageKey in s)
    }

    // ───────── Session report ─────────

    @Test
    fun sessionReportReconstructsBefore() {
        val history = (1..9).map { log(it.toLong(), 1, d - 30 + it, xp = 15, branch = 1) }
        val session = listOf(log(100, 1, d, xp = 15, branch = 1, source = LogSource.FOCUS, minutes = 6), log(101, 2, d, xp = 40, branch = 2, source = LogSource.FOCUS, minutes = 30))
        val r = LifeSessionReporter.build(SessionOrigin.RECOMMENDATION, 36 * 60, session, history + session, quests, emptyList(), listOf("ach:first_focus"))
        assertEquals(55, r.xp)
        assertEquals(2, r.items.size)
        assertEquals(10, r.items.first { it.questId == 1L }.completionsAfter)
        assertTrue(r.habitMilestones.contains(1L to 10))
        assertEquals(listOf(2L, 1L), r.branches.map { it.branchId })
        assertEquals(LifeProgress.compute(history, quests, emptyList()).level, r.levelBefore)
        assertTrue(r.saved && r.hasProgress)
        val empty = LifeSessionReporter.build(SessionOrigin.SELF, 30, emptyList(), history, quests, emptyList(), emptyList())
        assertFalse(empty.saved)
        assertEquals(0, empty.xp)
    }

    // ───────── Memories / collection / anticipation / analytics ─────────

    @Test
    fun memoriesComeFromRealHistory() {
        val logs = ArrayList<ActivityLog>()
        var id = 1L
        // Habit: 2 times in first week, pause of 20 days, then 6 more.
        logs += log(id++, 1, d - 60, branch = 1); logs += log(id++, 1, d - 58, branch = 1)
        for (k in 0 until 6) logs += log(id++, 1, d - 38 + k * 3, branch = 1, xp = 30)
        val done = Project(id = 5, title = "Garden", status = ProjectStatus.COMPLETED, completedAt = LocalDate.ofEpochDay(d - 30).atStartOfDay().toInstant(ZoneOffset.UTC).toEpochMilli())
        val m = LifeMemories.memories(logs, quests, listOf(done), branches, d, ZoneOffset.UTC)
        val journey = m.first { it.kind == LifeMemoryKind.HABIT_JOURNEY }
        assertEquals(2L, journey.valueThen)
        assertEquals(8L, journey.valueNow)
        assertTrue(m.any { it.kind == LifeMemoryKind.ON_THIS_DAY && it.projectId == 5L })
        assertTrue(m.any { it.kind == LifeMemoryKind.FIRST_PROJECT })
        assertTrue(m.any { it.kind == LifeMemoryKind.RETURNED_HABIT && it.valueThen == 20L && it.valueNow == 6L })
        assertTrue(m.any { it.kind == LifeMemoryKind.MONTH_GROWTH })
        val picks = (0 until 9).map { LifeMemories.pickForToday(m, d + it) }
        assertTrue(picks.any { it == null } && picks.any { it != null })
    }

    @Test
    fun collectionRarityFollowsCompletions() {
        assertNull(LifeCollections.cardRarity(0))
        assertEquals(Rarity.COMMON, LifeCollections.cardRarity(1))
        assertEquals(Rarity.RARE, LifeCollections.cardRarity(10))
        assertEquals(Rarity.MYTHIC, LifeCollections.cardRarity(1000))
        assertEquals(9 to Rarity.RARE, LifeCollections.nextCardStep(1))
        val logs = (1..12).map { log(it.toLong(), 1, d - it, branch = 1) }
        val p = LifeProgress.compute(logs, quests, emptyList())
        val cards = LifeCollections.questCards(quests, p)
        assertEquals(listOf(1L), cards.map { it.quest.id })
        assertEquals(Rarity.RARE, cards.first().rarity)
        assertEquals(1, LifeCollections.branches(branches, quests, p).size)
    }

    @Test
    fun unlockablesAndAnticipation() {
        assertTrue(Unlockable.FRAME_CLASSIC.isUnlocked(1, emptySet()))
        assertFalse(Unlockable.FRAME_GOLD.isUnlocked(19, emptySet()))
        assertEquals(Unlockable.THEME_MIDNIGHT, Unlockable.effective(UnlockKind.THEME, "amethyst", 50, emptySet()))
        assertEquals(Unlockable.THEME_AMETHYST, Unlockable.effective(UnlockKind.THEME, "amethyst", 1, setOf(Achievement.BALANCE.storageKey)))
        val logs = (1..4).map { log(it.toLong(), 1, d - it, branch = 1) }
        val p = LifeProgress.compute(logs, quests, emptyList())
        val a = LifeAnticipationEngine.compute(p, quests, branches, emptySet())
        assertEquals(1, a.nearHabits.size)
        assertEquals(1, a.nearHabits.first().remaining)
        assertTrue(a.nextUnlocks.isNotEmpty())
        assertTrue(a.upcomingAchievements.none { it.builtIn?.hidden == true })
        assertNotNull(a.nextRank)
    }

    @Test
    fun analyticsNeverCountAppUsage() {
        val logs = listOf(
            log(1, 1, d, branch = 1, origin = SessionOrigin.RECOMMENDATION),
            log(2, 2, d - 1, branch = 2, source = LogSource.FOCUS, minutes = 30, origin = SessionOrigin.NOTIFICATION, comeback = true),
            log(3, null, d, branch = 2, source = LogSource.PROJECT_MILESTONE),
        )
        val refl = listOf(Reflection(timestamp = now, epochDay = d, tags = setOf(ReflectionTag.ENJOYABLE, ReflectionTag.CURIOUS)))
        val a = LifeAnalyticsCalculator.compute(logs, refl, emptyList(), d)
        assertEquals(2, a.totalActivities)
        assertEquals(0.5f, a.selfStartedShare, 1e-6f)
        assertEquals(1, a.comebacks)
        assertEquals(30L, a.focusMinutes30d)
        assertEquals(2, a.branchesExplored30d)
        assertEquals(1, a.tagCounts[ReflectionTag.ENJOYABLE])
        assertEquals(12, a.weeks.size)
        assertEquals(2, a.weeks.last().activities)
    }

    // ───────── Settings / backup ─────────

    @Test
    fun quietHoursWrapMidnight() {
        val n = NotificationSettings(quietStart = 22 * 60, quietEnd = 8 * 60)
        assertTrue(n.isQuiet(23 * 60))
        assertTrue(n.isQuiet(7 * 60))
        assertFalse(n.isQuiet(12 * 60))
        assertEquals(7, n.copy(maxPerWeek = 50).sanitized().maxPerWeek)
    }

    @Test
    fun backupV2RoundTripAndOldVersionStillReads() {
        val f = BackupFile(
            exportedAt = 1, journals = listOf(JournalB("QUEST", 1, why = "health")),
            experiences = listOf(ExperienceB(1, "TOGETHER", d, "Hike")),
        )
        val back = BackupCodec.decode(BackupCodec.encode(f))
        assertEquals("health", back.journals.first().why)
        assertEquals(hu.voxbenedicta.lifequest.domain.backup.BackupFile.VERSION, back.version)
        val v1 = """{"format":"lifequest-backup","version":1,"exportedAt":5,"quests":[{"id":1,"title":"q","kind":"HABIT"}],"logs":[{"id":1,"timestamp":1,"epochDay":1,"source":"QUEST","title":"q","questId":1,"xp":5}]}"""
        val old = BackupCodec.decode(v1)
        assertFalse(old.quests.first().favorite)
        assertEquals("SELF", old.logs.first().origin)
        assertTrue(old.journals.isEmpty())
        try {
            BackupCodec.decode(BackupCodec.encode(f.copy(journals = f.journals + f.journals)))
            throw AssertionError("expected failure")
        } catch (_: BackupFormatException) {
        }
    }
}
