package hu.voxbenedicta.repertoire

import hu.voxbenedicta.repertoire.notify.Invitations
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Invitations stay rare: a weekly budget and spacing between them. */
class InvitationRulesTest {
    private val day = 86_400_000L
    private val now = 1_800_000_000_000L

    @Test
    fun weeklyBudgetIsRespected() {
        assertTrue(Invitations.allowed(emptyList(), now, maxPerWeek = 2))
        assertFalse(Invitations.allowed(listOf(now - 5 * day, now - 4 * day), now, maxPerWeek = 2))
        // Older than a week no longer counts.
        assertTrue(Invitations.allowed(listOf(now - 8 * day, now - 9 * day), now, maxPerWeek = 2))
    }

    @Test
    fun invitationsAreSpacedOut() {
        // With 2 per week the next one waits ~3 days; with 7 per week, one day.
        assertFalse(Invitations.allowed(listOf(now - 1 * day), now, maxPerWeek = 2))
        assertTrue(Invitations.allowed(listOf(now - 4 * day), now, maxPerWeek = 2))
        assertTrue(Invitations.allowed(listOf(now - 1 * day), now, maxPerWeek = 7))
        assertFalse(Invitations.allowed(listOf(now - day / 3), now, maxPerWeek = 7))
    }
}
