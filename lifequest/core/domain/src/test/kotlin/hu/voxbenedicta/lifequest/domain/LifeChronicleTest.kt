package hu.voxbenedicta.lifequest.domain

import hu.voxbenedicta.lifequest.domain.chronicle.DayPart
import hu.voxbenedicta.lifequest.domain.chronicle.LifeChronicle
import hu.voxbenedicta.lifequest.domain.chronicle.LifeRecordKind
import hu.voxbenedicta.lifequest.domain.chronicle.PeriodKind
import hu.voxbenedicta.lifequest.domain.model.ActivityLog
import hu.voxbenedicta.lifequest.domain.model.LogSource
import hu.voxbenedicta.lifequest.domain.model.UnlockedAchievement
import hu.voxbenedicta.lifequest.domain.regen.SleepEntry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.ZoneOffset

class LifeChronicleTest {
    private val zone = ZoneOffset.UTC
    private val dec1 = LocalDate.of(2026, 12, 1).toEpochDay()
    private fun log(day: Long, xp: Int, branch: Long? = 1, quest: Long? = 10, source: LogSource = LogSource.QUEST, hour: Int = 9, secs: Long = 0) =
        ActivityLog(0, day * 86_400_000L + hour * 3_600_000L, day, source, "Q$quest", questId = quest, branchId = branch, xp = xp, durationSeconds = secs)

    @Test
    fun monthSummaryFromRealLogsNightsAndAchievements() {
        val logs = listOf(
            log(dec1, 30, 1, 10), log(dec1, 20, 2, 11), log(dec1 + 1, 15, 1, 10, LogSource.FOCUS, hour = 20, secs = 1800),
            log(dec1, 100, 2, null, LogSource.PROJECT_COMPLETE), log(dec1 - 3, 40, 1, 10),
        )
        val h = 3_600_000L
        val nights = listOf(
            SleepEntry(1, dec1 * 24 * h - 2 * h, dec1 * 24 * h + 6 * h, true),
            SleepEntry(2, (dec1 + 1) * 24 * h - 2 * h, (dec1 + 1) * 24 * h - 2 * h + 10 * 60_000L), // a tap, not a night
        )
        val ach = listOf(UnlockedAchievement("a", dec1 * 86_400_000L + 5), UnlockedAchievement("b", (dec1 - 40) * 86_400_000L))
        val s = LifeChronicle.summary(PeriodKind.MONTH, LocalDate.of(2026, 12, 15), logs, nights, ach, zone)
        assertEquals(165, s.xp)
        assertEquals(4, s.activities)
        assertEquals(2, s.activeDays)
        assertEquals(1800L, s.focusSeconds)
        assertEquals(1, s.mainQuestsCompleted)
        assertEquals(2L to 120, s.realms.first())
        assertEquals(10L to 2, s.topQuests.first())
        assertEquals(1, s.restNights)
        assertEquals(1, s.unwoundEvenings)
        assertEquals(1, s.achievements)
        assertEquals(DayOfWeek.TUESDAY, s.busiestWeekday)
        assertEquals(DayPart.MORNING, s.dayPart)
        assertEquals(dec1, s.highlights.first().epochDay)
        assertEquals(40, s.previousXp)
        assertTrue(LifeChronicle.summary(PeriodKind.MONTH, LocalDate.of(2026, 6, 1), logs, nights, ach, zone).isEmpty)
        val year = LifeChronicle.summary(PeriodKind.YEAR, LocalDate.of(2026, 12, 15), logs, nights, ach, zone)
        assertEquals(12, year.months.size)
        assertEquals(40, year.months[10])
        assertEquals(165, year.months[11])
    }

    @Test
    fun recordsOnlyFromWhatHappened() {
        assertTrue(LifeChronicle.records(emptyList()).isEmpty())
        val logs = listOf(log(dec1, 30, 1), log(dec1, 20, 2), log(dec1, 5, 3), log(dec1 + 8, 70, 1, source = LogSource.FOCUS, secs = 3600))
        val r = LifeChronicle.records(logs).associateBy { it.kind }
        assertEquals(70L, r.getValue(LifeRecordKind.BEST_DAY_XP).value)
        assertEquals(3L, r.getValue(LifeRecordKind.MOST_REALMS_IN_A_DAY).value)
        assertEquals(3L, r.getValue(LifeRecordKind.MOST_ACTIVITIES_IN_A_DAY).value)
        assertEquals(3600L, r.getValue(LifeRecordKind.LONGEST_FOCUS).value)
        assertEquals(2L, r.getValue(LifeRecordKind.MOST_ACTIVE_DAYS_IN_MONTH).value)
    }
}
