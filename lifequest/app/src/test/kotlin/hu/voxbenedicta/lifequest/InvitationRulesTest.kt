package hu.voxbenedicta.lifequest

import hu.voxbenedicta.lifequest.domain.settings.NotificationSettings
import hu.voxbenedicta.lifequest.notify.InvitationRules
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class InvitationRulesTest {
    private val day = 86_400_000L
    private val now = 20_000 * day + 18 * 3_600_000L
    private val on = NotificationSettings(enabled = true, maxPerWeek = 2, quietStart = 22 * 60, quietEnd = 8 * 60)

    @Test
    fun offOrQuietMeansNothing() {
        assertFalse(InvitationRules.allowed(emptyList(), now, 18 * 60, on.copy(enabled = false)))
        assertFalse(InvitationRules.allowed(emptyList(), now, 23 * 60, on))
        assertFalse(InvitationRules.allowed(emptyList(), now, 7 * 60, on))
        assertFalse(InvitationRules.allowed(emptyList(), now, 18 * 60, on.copy(dailyNudge = false, activeQuestNudge = false, milestoneNudge = false, discoveryNudge = false)))
        assertTrue(InvitationRules.allowed(emptyList(), now, 18 * 60, on))
    }

    @Test
    fun weeklyBudgetAndSpread() {
        assertEquals(3, InvitationRules.minGapDays(2))
        assertEquals(7, InvitationRules.minGapDays(1))
        assertEquals(1, InvitationRules.minGapDays(7))
        // Sent yesterday: too soon for 2/week.
        assertFalse(InvitationRules.allowed(listOf(now - day), now, 18 * 60, on))
        // Sent 3 days ago (alarm drifted a few minutes): fine.
        assertTrue(InvitationRules.allowed(listOf(now - 3 * day + 10 * 60_000), now, 18 * 60, on))
        // Budget used up within the week.
        assertFalse(InvitationRules.allowed(listOf(now - 6 * day, now - 3 * day), now, 18 * 60, on))
        // Old sends fall out of the window.
        assertTrue(InvitationRules.allowed(listOf(now - 9 * day, now - 8 * day), now, 18 * 60, on))
        assertTrue(InvitationRules.allowed(listOf(now - day), now, 18 * 60, on.copy(maxPerWeek = 7)))
    }

    @Test
    fun habitRemindersRespectQuietHoursOnly() {
        assertTrue(InvitationRules.habitAllowed(9 * 60, on))
        assertFalse(InvitationRules.habitAllowed(23 * 60, on))
        assertFalse(InvitationRules.habitAllowed(9 * 60, on.copy(habitReminders = false)))
    }

    @Test
    fun encodeKeepsOnlyTheLastWeek() {
        val text = InvitationRules.encode(listOf(now - 10 * day, now - 2 * day, now), now)
        assertEquals(listOf(now - 2 * day, now), InvitationRules.decode(text))
        assertTrue(InvitationRules.decode(null).isEmpty())
        assertTrue(InvitationRules.decode("x,").isEmpty())
    }
}
