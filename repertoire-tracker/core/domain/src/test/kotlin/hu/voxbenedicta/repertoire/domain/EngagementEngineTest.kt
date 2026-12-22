package hu.voxbenedicta.repertoire.domain

import hu.voxbenedicta.repertoire.domain.backup.BackupCodec
import hu.voxbenedicta.repertoire.domain.backup.BackupFile
import hu.voxbenedicta.repertoire.domain.engage.AnticipationEngine
import hu.voxbenedicta.repertoire.domain.engage.Collections
import hu.voxbenedicta.repertoire.domain.engage.DiscoveryEngine
import hu.voxbenedicta.repertoire.domain.engage.DiscoveryKind
import hu.voxbenedicta.repertoire.domain.engage.EngagementAnalyticsCalculator
import hu.voxbenedicta.repertoire.domain.engage.Energy
import hu.voxbenedicta.repertoire.domain.engage.Era
import hu.voxbenedicta.repertoire.domain.engage.ExperienceKind
import hu.voxbenedicta.repertoire.domain.engage.FeedbackAction
import hu.voxbenedicta.repertoire.domain.engage.MemoryKind
import hu.voxbenedicta.repertoire.domain.engage.MusicalExperience
import hu.voxbenedicta.repertoire.domain.engage.PieceJournal
import hu.voxbenedicta.repertoire.domain.engage.ProgressMemory
import hu.voxbenedicta.repertoire.domain.engage.Rarity
import hu.voxbenedicta.repertoire.domain.engage.RecFactor
import hu.voxbenedicta.repertoire.domain.engage.RecFeedback
import hu.voxbenedicta.repertoire.domain.engage.RecInput
import hu.voxbenedicta.repertoire.domain.engage.RecReason
import hu.voxbenedicta.repertoire.domain.engage.RecType
import hu.voxbenedicta.repertoire.domain.engage.Recommender
import hu.voxbenedicta.repertoire.domain.engage.Reflection
import hu.voxbenedicta.repertoire.domain.engage.ReflectionTag
import hu.voxbenedicta.repertoire.domain.engage.SessionOrigin
import hu.voxbenedicta.repertoire.domain.engage.SessionReporter
import hu.voxbenedicta.repertoire.domain.engage.UnlockKind
import hu.voxbenedicta.repertoire.domain.engage.Unlockable
import hu.voxbenedicta.repertoire.domain.milestone.Achievement
import hu.voxbenedicta.repertoire.domain.milestone.AchievementEvaluator
import hu.voxbenedicta.repertoire.domain.milestone.AchievementFacts
import hu.voxbenedicta.repertoire.domain.milestone.AchievementMetric
import hu.voxbenedicta.repertoire.domain.milestone.PieceMilestones
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.domain.model.PieceProgress
import hu.voxbenedicta.repertoire.domain.model.PracticeSession
import hu.voxbenedicta.repertoire.domain.model.ProgressEvent
import hu.voxbenedicta.repertoire.domain.model.ProgressTarget
import hu.voxbenedicta.repertoire.domain.model.SessionMode
import hu.voxbenedicta.repertoire.domain.model.SessionPieceTime
import hu.voxbenedicta.repertoire.domain.model.UnlockedAchievement
import hu.voxbenedicta.repertoire.domain.settings.NotificationSettings
import hu.voxbenedicta.repertoire.domain.xp.LevelSystem
import hu.voxbenedicta.repertoire.domain.xp.XpRules
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class EngagementEngineTest {
    private val today = 20_000L
    private val dayMs = 86_400_000L

    private fun piece(
        id: Long,
        bars: String,
        transitions: String = "",
        lastDay: Long? = today - 1,
        favorite: Boolean = false,
        category: PieceCategory = PieceCategory.ACTIVE,
        composer: String = "J. S. Bach",
    ) = Piece(
        id = id, composer = composer, title = "Piece $id", totalBars = bars.length, startEpochDay = today - 60,
        category = category, favorite = favorite, lastPracticedAt = lastDay?.let { it * dayMs + 3_600_000 },
        progress = PieceProgress.decode(bars.length, bars, bars, transitions, transitions),
    )

    private fun input(vararg pieces: Piece, feedback: List<RecFeedback> = emptyList(), personalized: Boolean = true, minutes: Int? = null, energy: Energy? = null) =
        RecInput(today, today * dayMs + 12 * 3_600_000, pieces.toList(), feedback = feedback, personalized = personalized, minutes = minutes, energy = energy)

    // ---- Recommender ------------------------------------------------------------------

    @Test
    fun nearMilestoneSuggestsExactlyTheMissingBars() {
        // 8 of 20 learned = 40 %; 50 % needs 2 more bars.
        val p = piece(1, "2".repeat(8) + "0".repeat(12))
        val c = Recommender.candidates(input(p)).first { it.type == RecType.NEAR_MILESTONE }
        assertEquals(50, c.milestone)
        assertEquals(2, c.barsToMilestone)
        assertEquals(8..9, c.range)
        assertTrue(RecReason.FEW_BARS_TO_MILESTONE in c.reasons)
    }

    @Test
    fun quickWinFinishesBarsInProgress() {
        val p = piece(1, "2222110000")
        val c = Recommender.candidates(input(p)).first { it.type == RecType.QUICK_WIN }
        assertEquals(4..5, c.range)
        assertTrue(c.minutes <= 10)
    }

    @Test
    fun setAsideSuggestionsWeighLessAndAcceptedOnesMore() {
        val p = piece(1, "2222110000")
        val base = Recommender.candidates(input(p)).first { it.type == RecType.QUICK_WIN }.score
        val now = today * dayMs + 12 * 3_600_000
        val dismissed = Recommender.candidates(input(p, feedback = listOf(RecFeedback(0, RecType.QUICK_WIN, 1, FeedbackAction.DISMISSED, now - 60_000))))
            .first { it.type == RecType.QUICK_WIN }.score
        val accepted = Recommender.candidates(input(p, feedback = List(4) { RecFeedback(0, RecType.QUICK_WIN, 2, FeedbackAction.ACCEPTED, now - 86_400_000L) }))
            .first { it.type == RecType.QUICK_WIN }
        assertTrue(dismissed < base)
        assertTrue(accepted.score > base)
        assertTrue(RecReason.YOU_LIKE_THIS_KIND in accepted.reasons)
    }

    @Test
    fun personalizationCanBeSwitchedOff() {
        val p = piece(1, "2222110000", favorite = true)
        val c = Recommender.candidates(input(p, personalized = false)).first()
        assertEquals(0.0, c.factors.getValue(RecFactor.INTEREST), 1e-9)
        assertEquals(0.0, c.factors.getValue(RecFactor.ENJOYMENT), 1e-9)
        assertEquals(0.0, c.factors.getValue(RecFactor.LEARNING), 1e-9)
        assertTrue(c.reasons.none { it == RecReason.YOU_LIKE_THIS_KIND || it == RecReason.FAVORITE_COMPOSER })
    }

    @Test
    fun suggestionsShrinkToTheAvailableTimeAndStayVaried() {
        val big = piece(1, "2".repeat(30) + "0".repeat(70))
        val c = Recommender.candidates(input(big, minutes = 5)).first { it.type == RecType.CONTINUE }
        assertTrue(c.minutes <= 5)
        assertTrue(RecReason.FITS_TIME in c.reasons)
        val recs = Recommender.recommend(input(big, piece(2, "1111000000"), piece(3, "0".repeat(16), lastDay = null)), limit = 5)
        assertEquals(recs.map { it.type }.distinct().size, recs.size)
        assertTrue(recs.groupBy { it.pieceId }.values.all { it.size <= 2 })
    }

    @Test
    fun lowEnergyPrefersQuickWinsOverNewTerritory() {
        val p = piece(1, "2222110000")
        val low = Recommender.candidates(input(p, energy = Energy.LOW))
        val high = Recommender.candidates(input(p, energy = Energy.HIGH))
        fun s(l: List<hu.voxbenedicta.repertoire.domain.engage.Recommendation>, t: RecType) = l.first { it.type == t }.score
        assertTrue(s(low, RecType.QUICK_WIN) - s(low, RecType.DISCOVER) > s(high, RecType.QUICK_WIN) - s(high, RecType.DISCOVER))
    }

    @Test
    fun rediscoverAppearsOnlyAfterARest() {
        val rested = piece(1, "2222222200", lastDay = today - 30)
        val fresh = piece(2, "2222222200", lastDay = today - 2)
        val all = Recommender.candidates(input(rested, fresh))
        assertTrue(all.any { it.type == RecType.REDISCOVER && it.pieceId == 1L })
        assertFalse(all.any { it.type == RecType.REDISCOVER && it.pieceId == 2L })
    }

    // ---- Discovery --------------------------------------------------------------------

    @Test
    fun discoveryOffersSmallConcreteIdeas() {
        val p = piece(1, "2222100000", transitions = "201000000")
        val ideas = DiscoveryEngine.ideas(listOf(p, piece(2, "0000", lastDay = null)), today)
        val kinds = ideas.map { it.kind }.toSet()
        assertTrue(DiscoveryKind.MOTION_CELL in kinds)
        assertTrue(DiscoveryKind.NEW_BAR in kinds)
        assertTrue(DiscoveryKind.FREE_PLAY in kinds)
        assertTrue(DiscoveryKind.CONNECT_TWO in kinds)
        assertTrue(DiscoveryKind.STABILIZE_BRIDGE in kinds)
        assertTrue(DiscoveryKind.OTHER_PIECE in kinds)
        assertTrue(ideas.all { it.range.count() <= 8 && it.minutes <= 10 })
        val connect = ideas.first { it.kind == DiscoveryKind.CONNECT_TWO }
        assertEquals(1..2, connect.range)
    }

    @Test
    fun surpriseIsDeterministicPerSeedAndCanBeSwapped() {
        val pieces = listOf(piece(1, "2222100000", transitions = "201000000"), piece(2, "2222222222"), piece(3, "0000", lastDay = null))
        val a = DiscoveryEngine.surprise(pieces, today, seed = 42)
        assertEquals(a, DiscoveryEngine.surprise(pieces, today, seed = 42))
        assertNotNull(a)
        val other = DiscoveryEngine.replacement(a!!, pieces, today, seed = 7)
        assertNotNull(other)
        assertNotEquals(a.key, other!!.key)
        assertNull(DiscoveryEngine.surprise(emptyList(), today, seed = 1))
    }

    // ---- Achievements 2.0 ---------------------------------------------------------------

    @Test
    fun legacyAchievementKeysAreUnchanged() {
        val keys = Achievement.entries.map { it.storageKey }.toSet()
        for (k in listOf("first_bar", "bars_100", "bars_250", "bars_500", "bars_1000", "bars_2500", "bars_5000", "first_piece", "pieces_5", "pieces_10", "pieces_25", "first_stable_piece", "first_performance_piece", "bridges_50", "bridges_250", "level_10", "level_25", "level_50")) {
            assertTrue(k, "ach:$k" in keys)
        }
        assertEquals(Achievement.entries.size, keys.size)
    }

    @Test
    fun contextAchievementsUseRealActivityCountersAndHiddenOnesStaySecret() {
        val pieces = listOf(piece(1, "3333", transitions = "222"))
        val facts = AchievementFacts.of(pieces, level = 2, counters = mapOf(
            AchievementMetric.DISCOVERY_SESSIONS to 5, AchievementMetric.RETURNS to 1, AchievementMetric.PERFORMANCES to 1,
        ))
        val sat = AchievementEvaluator.satisfied(facts)
        assertTrue(Achievement.CONTINUITY in sat)
        assertTrue(Achievement.CURIOUS_EXPLORER in sat)
        assertTrue(Achievement.NEW_CHAPTER in sat)
        assertTrue(Achievement.FIRST_CONCERT in sat)
        assertFalse(Achievement.IMMERSION in sat)
        assertFalse(Achievement.CONTINUITY in AchievementEvaluator.satisfied(facts, bridgingEnabled = false))
        val upcoming = AchievementEvaluator.upcoming(facts, emptySet(), true, limit = 50)
        assertTrue(upcoming.none { it.achievement.hidden })
        val progress = AchievementEvaluator.progress(facts, emptySet(), true)
        assertTrue(progress.first { it.achievement == Achievement.IMMERSION }.concealed)
        assertTrue(Achievement.entries.filter { it.hidden }.size >= 5)
        assertEquals(7, Achievement.entries.map { it.category }.distinct().size)
    }

    // ---- Session report ------------------------------------------------------------------

    private fun ev(piece: Long, idx: Int, from: Int, to: Int, prevMax: Int, newMax: Int, target: ProgressTarget = ProgressTarget.BAR) =
        ProgressEvent(0, piece, "b", today * dayMs, today, target, idx, from, to, prevMax, newMax, sessionId = 9)

    @Test
    fun sessionReportReconstructsBeforeAndAfter() {
        // After the session: bars 0-3 learned, bar 4 stable (it was already learned before).
        val p = piece(1, "2222300000", transitions = "200000000")
        val events = listOf(
            ev(1, 2, 1, 2, 1, 2), ev(1, 3, 0, 2, 0, 2), ev(1, 4, 2, 3, 2, 3),
            ev(1, 0, 1, 2, 1, 2, ProgressTarget.TRANSITION),
        )
        val unlocked = listOf(UnlockedAchievement(PieceMilestones.key(1, 50), 0, "b", 1), UnlockedAchievement(Achievement.FIRST_BAR.storageKey, 0, "b", null))
        val r = SessionReporter.build(9, SessionMode.FLOW, SessionOrigin.DISCOVERY, 900, mapOf(1L to 900L), events, listOf(p), XpRules(), unlocked, true)
        val d = r.pieces.single()
        assertEquals(3, d.learnedBefore)
        assertEquals(5, d.learnedAfter)
        assertEquals(0, d.stableBefore)
        assertEquals(1, d.stableAfter)
        assertEquals(2, r.newLearned)
        assertEquals(1, r.newStable)
        assertEquals(1, r.newStableTransitions)
        assertEquals(10 + 2 + 10 + 15 + 5, r.xp)
        assertEquals(listOf(1L to 50), r.milestones)
        assertEquals(listOf(Achievement.FIRST_BAR), r.achievements)
        assertTrue(r.hasProgress)
        assertEquals(LevelSystem.levelFor(XpRules().totalXp(listOf(p))).level, r.levelAfter.level)
        // 3.0: stars that ignite, and the map as it was before.
        assertEquals(listOf(2, 3), d.newlyLearnedBars)
        assertEquals(1, d.progressBefore!!.bars[2])
        assertEquals(0, d.progressBefore!!.bars[3])
        assertEquals(2, d.progressBefore!!.bars[4])
        assertEquals(1, d.progressBefore!!.transitions[0])
        assertEquals(Rarity.COMMON, d.rarityBefore)
        assertEquals(Rarity.COMMON, d.rarityAfter)
        assertFalse(d.rarityRaised)
    }

    @Test
    fun cardTransformationIsDetectedWhenThePieceIsCompleted() {
        val p = piece(1, "2222")
        val r = SessionReporter.build(9, SessionMode.FLOW, SessionOrigin.SELF, 600, mapOf(1L to 600L), listOf(ev(1, 3, 1, 2, 1, 2)), listOf(p), XpRules(), emptyList(), true)
        val d = r.pieces.single()
        assertEquals(Rarity.COMMON, d.rarityBefore)
        assertEquals(Rarity.RARE, d.rarityAfter)
        assertTrue(d.rarityRaised)
    }

    @Test
    fun mythicNeedsPerformanceReadinessPlusBridgesOrAStage() {
        val ready = piece(1, "4444", transitions = "222")
        val readyUnbridged = piece(2, "4444", transitions = "200")
        assertEquals(Rarity.MYTHIC, Collections.cardRarity(ready))
        assertEquals(Rarity.LEGENDARY, Collections.cardRarity(readyUnbridged))
        assertEquals(Rarity.MYTHIC, Collections.cardRarity(readyUnbridged, performed = true))
        assertEquals(Rarity.LEGENDARY, Collections.cardRarity(ready, bridging = false))
        assertEquals(Rarity.EPIC, Collections.cardRarity(piece(3, "3333", transitions = "222"), performed = true))
    }

    @Test
    fun emptySessionIsStillAReportWithoutJudgement() {
        val r = SessionReporter.build(1, SessionMode.FLOW, SessionOrigin.SELF, 120, mapOf(1L to 120L), emptyList(), listOf(piece(1, "0000")), XpRules(), emptyList(), true)
        assertFalse(r.hasProgress)
        assertEquals(0, r.xp)
        assertEquals(1, r.pieces.size)
    }

    // ---- Progress memory ------------------------------------------------------------------

    @Test
    fun replayRebuildsPastStatesAndMemoriesReflectRealHistory() {
        val start = today - 60
        val p = piece(1, "3333222200").copy(startEpochDay = start)
        val events = ArrayList<ProgressEvent>()
        fun add(day: Long, idx: Int, from: Int, to: Int, pm: Int, nm: Int) {
            events += ProgressEvent(0, 1, "b$day", day * dayMs, day, ProgressTarget.BAR, idx, from, to, pm, nm)
        }
        // Week one: bars 0-1 started (learning) — bar 0 learned only after 10 days.
        add(start, 0, 0, 1, 0, 1); add(start, 1, 0, 2, 0, 2)
        add(start + 10, 0, 1, 2, 1, 2)
        // Later growth.
        for (i in 2..7) add(today - 10, i, 0, 2, 0, 2)
        for (i in 0..3) add(today - 5, i, 2, 3, 2, 3)
        events.sortBy { it.timestamp }

        val then = ProgressMemory.progressAt(p, events, start + 6)
        assertEquals(1, then.bars.countAtLeast(2))
        assertEquals(1, then.bars[0])

        val memories = ProgressMemory.memories(listOf(p), events, today)
        val journey = memories.first { it.kind == MemoryKind.PIECE_JOURNEY }
        assertEquals(1, journey.valueThen)
        assertEquals(8, journey.valueNow)
        val hard = memories.first { it.kind == MemoryKind.HARD_SECTION }
        assertEquals(0..0, hard.range)
        assertEquals(10, hard.valueThen)
        val ba = memories.first { it.kind == MemoryKind.BEFORE_AFTER }
        assertEquals(2, ba.valueThen)
        assertEquals(8, ba.valueNow)
        assertNotNull(ba.progressThen)
        // "Sometimes": one day in three shows nothing.
        val shown = (0L until 30L).count { ProgressMemory.pickForToday(memories, today + it) != null }
        assertEquals(20, shown)
    }

    // ---- Collection, unlockables, anticipation -----------------------------------------------

    @Test
    fun collectionRarityFollowsRealProgress() {
        val pieces = listOf(
            piece(1, "1000"), piece(2, "2222"), piece(3, "3333"), piece(4, "4444"), piece(5, "0000"),
            piece(6, "2222", composer = "César Franck"),
        )
        val cards = Collections.pieceCards(pieces)
        assertEquals(5, cards.size)
        assertEquals(Rarity.LEGENDARY, cards.first().rarity)
        val bach = Collections.composers(pieces).first { it.composer == "J. S. Bach" }
        assertEquals(3, bach.completed)
        assertEquals(Rarity.EPIC, bach.rarity)
        val eras = Collections.eras(pieces).map { it.era }
        assertEquals(listOf(Era.BAROQUE, Era.ROMANTIC), eras)
        assertEquals(Era.CLASSICAL, Era.suggestFor("Carl Philipp Emanuel Bach"))
        assertEquals(Era.MODERN, Era.suggestFor("Maurice Duruflé"))
        assertNull(Era.suggestFor("Unknown Composer"))
    }

    @Test
    fun unlockablesNeedRealProgressAndFallBackSafely() {
        assertFalse(Unlockable.THEME_COSMIC_SYMPHONY.isUnlocked(9, emptySet()))
        assertTrue(Unlockable.THEME_COSMIC_SYMPHONY.isUnlocked(10, emptySet()))
        assertFalse(Unlockable.THEME_ARCANE_MANUSCRIPT.isUnlocked(99, emptySet()))
        assertTrue(Unlockable.THEME_ARCANE_MANUSCRIPT.isUnlocked(1, setOf(Achievement.FIRST_STABLE_PIECE.storageKey)))
        assertEquals(Unlockable.THEME_CELESTIAL_ARCHIVE, Unlockable.effective(UnlockKind.THEME, "golden_cathedral", 3, emptySet()))
        // 2.0 keys map to the 3.0 worlds with the same (or an easier) condition.
        assertEquals(Unlockable.THEME_CELESTIAL_ARCHIVE, Unlockable.parse(UnlockKind.THEME, "midnight"))
        assertEquals(Unlockable.THEME_COSMIC_SYMPHONY, Unlockable.parse(UnlockKind.THEME, "aurora"))
        assertEquals(Unlockable.THEME_ARCANE_MANUSCRIPT, Unlockable.parse(UnlockKind.THEME, "amethyst"))
        assertEquals(Unlockable.THEME_GOLDEN_CATHEDRAL, Unlockable.effective(UnlockKind.THEME, "ember", 20, emptySet()))
        assertEquals(Unlockable.THEME_ENCHANTED_FOREST, Unlockable.effective(UnlockKind.THEME, "forest", 35, emptySet()))
        assertEquals(7, Unlockable.entries.count { it.kind == UnlockKind.THEME })
        assertEquals(Unlockable.FRAME_GOLD, Unlockable.effective(UnlockKind.FRAME, "gold", 20, emptySet()))
        val pieces = listOf(piece(1, "2".repeat(9) + "0".repeat(11)))
        val level = LevelSystem.levelFor(800)
        val a = AnticipationEngine.compute(level, AchievementFacts.of(pieces, level.level), emptySet(), pieces, true)
        assertNotNull(a.nextTier)
        assertEquals(a.nextTier!!.minLevel - level.level, a.levelsToNextTier)
        assertEquals(1, a.nearSections.single().next.barsNeeded)
        assertTrue(a.nextUnlocks.isNotEmpty())
    }

    // ---- Analytics, notifications, backup --------------------------------------------------

    @Test
    fun analyticsCountOriginsReturnsAndFeelingsWithoutScreenTime() {
        val s = listOf(
            PracticeSession(1, today * dayMs, null, today - 2, SessionMode.FOCUS, 600, pieces = listOf(SessionPieceTime(1, 600)), origin = SessionOrigin.SELF),
            PracticeSession(2, today * dayMs + 1, null, today - 1, SessionMode.FLOW, 600, pieces = listOf(SessionPieceTime(1, 600)), origin = SessionOrigin.DISCOVERY),
            PracticeSession(3, today * dayMs + 2, null, today, SessionMode.FLOW, 300, pieces = listOf(SessionPieceTime(2, 300)), origin = SessionOrigin.NOTIFICATION),
        )
        val refl = listOf(Reflection(1, 1, 1, 0, today, setOf(ReflectionTag.ENJOYABLE, ReflectionTag.IMMERSED)), Reflection(2, 2, 1, 0, today, setOf(ReflectionTag.ENJOYABLE)))
        val a = EngagementAnalyticsCalculator.compute(s, emptyList(), refl, listOf(piece(1, "00"), piece(2, "00", composer = "Franck")), today)
        assertEquals(3, a.totalSessions)
        assertEquals(1, a.byOrigin[SessionOrigin.DISCOVERY])
        assertEquals(1, a.returnsToRepertoire)
        assertEquals(2, a.tagCounts[ReflectionTag.ENJOYABLE])
        assertEquals(2, a.piecesExplored30d)
        assertEquals(2f / 3f, a.selfStartedShare, 1e-6f)
        assertEquals("J. S. Bach" to 2, a.composerChoices.first())
    }

    @Test
    fun quietHoursMayWrapMidnight() {
        val n = NotificationSettings(quietStart = 22 * 60, quietEnd = 8 * 60)
        assertTrue(n.isQuiet(23 * 60))
        assertTrue(n.isQuiet(7 * 60))
        assertFalse(n.isQuiet(18 * 60))
        assertFalse(NotificationSettings(quietStart = 60, quietEnd = 60).isQuiet(60))
        assertEquals(7, NotificationSettings(maxPerWeek = 99).sanitized().maxPerWeek)
    }

    @Test
    fun backupV2RoundTripsAndV1StillLoads() {
        val p = piece(1, "2222", favorite = true).copy(era = Era.BAROQUE)
        val file = BackupFile(
            exportedAt = 1,
            pieces = listOf(BackupCodec.toBackup(p, null)),
            journals = listOf(BackupCodec.toBackup(PieceJournal(1, "why", "love", "feel", 5))),
            reflections = listOf(BackupCodec.toBackup(Reflection(3, null, 1, 10, today, setOf(ReflectionTag.CURIOUS), "found", "good", true))),
            experiences = listOf(BackupCodec.toBackup(MusicalExperience(4, ExperienceKind.PERFORMANCE, today, "Concert", "Choir", "", 1, 1))),
            feedback = listOf(BackupCodec.toBackup(RecFeedback(0, RecType.DISCOVER, 1, FeedbackAction.ACCEPTED, 9))),
        )
        val back = BackupCodec.decode(BackupCodec.encode(file))
        assertEquals(hu.voxbenedicta.repertoire.domain.backup.BackupFile.CURRENT_VERSION, back.version)
        val restored = BackupCodec.fromBackup(back.pieces.single(), null)
        assertTrue(restored.favorite)
        assertEquals(Era.BAROQUE, restored.era)
        assertEquals("love", BackupCodec.fromBackup(back.journals.single()).love)
        val r = BackupCodec.fromBackup(back.reflections.single(), setOf(1L), emptySet())
        assertEquals(setOf(ReflectionTag.CURIOUS), r.tags)
        assertTrue(r.memorable)
        assertNull(BackupCodec.fromBackup(back.experiences.single(), emptySet()).pieceId)
        assertEquals(RecType.DISCOVER, BackupCodec.fromBackup(back.feedback.single(), setOf(1L))!!.type)

        val v1 = """{"format":"repertoire-tracker-backup","version":1,"exportedAt":1,"pieces":[{"id":1,"composer":"A","title":"B","totalBars":2,"startEpochDay":1,"bars":"20"}],"sessions":[{"id":1,"startedAt":1,"epochDay":1,"totalSeconds":60,"pieces":[{"pieceId":1,"seconds":60}]}]}"""
        val old = BackupCodec.decode(v1)
        assertFalse(BackupCodec.fromBackup(old.pieces.single(), null).favorite)
        assertEquals(SessionOrigin.SELF, BackupCodec.fromBackup(old.sessions.single()).origin)
        assertTrue(old.journals.isEmpty())
    }
}
