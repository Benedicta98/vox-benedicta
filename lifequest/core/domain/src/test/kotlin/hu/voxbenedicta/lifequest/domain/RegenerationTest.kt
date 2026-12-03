package hu.voxbenedicta.lifequest.domain

import hu.voxbenedicta.lifequest.domain.regen.Regeneration
import hu.voxbenedicta.lifequest.domain.regen.RestMilestone
import hu.voxbenedicta.lifequest.domain.regen.SleepEntry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RegenerationTest {
    private val h = 3_600_000L
    private fun night(day: Int, hours: Double, windDown: Boolean = false) =
        SleepEntry(day.toLong(), day * 24 * h + 22 * h, (day * 24 * h + 22 * h + hours * h).toLong(), windDown)

    @Test
    fun onlyPlausibleNightsCount() {
        assertTrue(Regeneration.counts(night(1, 7.5)))
        assertFalse(Regeneration.counts(night(1, 0.2))) // an accidental tap
        assertFalse(Regeneration.counts(night(1, 20.0))) // a forgotten morning
        assertFalse(Regeneration.counts(SleepEntry(1, 0, null)))
    }

    @Test
    fun milestonesOnlyGrow_andNothingIsScored() {
        val entries = (1..8).map { night(it, if (it % 2 == 0) 8.0 else 6.5, windDown = it > 5) } + night(9, 0.1)
        val s = Regeneration.status(entries)
        assertEquals(8, s.nights)
        assertEquals(3, s.unwoundEvenings)
        assertEquals(listOf(RestMilestone.FIRST_NIGHT, RestMilestone.FIRST_WEEK), s.reached)
        assertEquals(RestMilestone.THREE_WEEKS, s.next)
        // Average of the last seven counted nights: 4 × 8 h + 3 × 6.5 h.
        assertEquals(((4 * 8 * 60) + (3 * 390)) / 7, s.averageMinutes)
        assertEquals(8L, s.lastNight!!.id)
        assertNull(s.open)
    }

    @Test
    fun anOpenNightIsTrackedAndCanGoStale() {
        val open = SleepEntry(5, 100 * h, null, true)
        val s = Regeneration.status(listOf(night(1, 7.0), open))
        assertEquals(open, s.open)
        assertFalse(Regeneration.isStale(open, 100 * h + 9 * h))
        assertTrue(Regeneration.isStale(open, 100 * h + 21 * h))
        assertTrue(Regeneration.isEvening(22))
        assertTrue(Regeneration.isEvening(1))
        assertFalse(Regeneration.isEvening(15))
    }
}
