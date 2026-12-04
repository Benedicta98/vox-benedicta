package hu.voxbenedicta.lifequest.domain

import hu.voxbenedicta.lifequest.domain.achievement.Achievement
import hu.voxbenedicta.lifequest.domain.engage.FinaleStyle
import hu.voxbenedicta.lifequest.domain.engage.Unlockable
import hu.voxbenedicta.lifequest.domain.model.BranchTemplate
import hu.voxbenedicta.lifequest.domain.xp.Ascension
import hu.voxbenedicta.lifequest.domain.xp.Rank
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import hu.voxbenedicta.lifequest.domain.engage.LifeCollections
import hu.voxbenedicta.lifequest.domain.model.Rarity
import org.junit.Test

/** 4.0: which ceremony a real change earns. */
class CinematicDomainTest {
    @Test
    fun aLevelUpIsStagedByWhatChanged() {
        assertNull("no rise, no ceremony", Ascension.of(7, 7))
        assertEquals(Ascension.LEVEL, Ascension.of(6, 7))
        assertEquals("Pathfinder begins at 10", Ascension.RANK, Ascension.of(9, 10))
        assertEquals("several levels at once still one rank", Ascension.RANK, Ascension.of(8, 12))
        assertEquals("Master is the first great rank", Ascension.LEGENDARY, Ascension.of(49, 50))
        assertEquals(Ascension.LEVEL, Ascension.of(50, 51))
        assertEquals(Ascension.LEGENDARY, Ascension.of(99, 100))
        assertTrue(Rank.MASTER.isLegendary && !Rank.WORLD_SHAPER.isLegendary)
    }

    @Test
    fun aWorldOpensOnceWhenItsConditionIsFirstMet() {
        assertEquals(listOf(Unlockable.THEME_AURORA), Unlockable.newlyUnlockedWorlds(9, 10, emptyList()))
        assertEquals("already open", emptyList<Unlockable>(), Unlockable.newlyUnlockedWorlds(10, 11, emptyList()))
        assertEquals(listOf(Unlockable.THEME_ATLANTIS), Unlockable.newlyUnlockedWorlds(14, 16, emptyList()))
        val architect = Achievement.ARCHITECT.storageKey
        assertEquals(listOf(Unlockable.THEME_METROPOLIS), Unlockable.newlyUnlockedWorlds(3, 3, listOf(architect)))
        assertEquals(
            "a big jump opens each world it passes",
            listOf(Unlockable.THEME_AURORA, Unlockable.THEME_EMBER, Unlockable.THEME_ATLANTIS),
            Unlockable.newlyUnlockedWorlds(9, 20, emptyList()),
        )
        assertTrue("frames are not worlds", Unlockable.newlyUnlockedWorlds(1, 60, emptyList()).none { it.kind != hu.voxbenedicta.lifequest.domain.engage.UnlockKind.THEME })
    }

    @Test
    fun everyRealmHasAFinaleStyle() {
        val styles = BranchTemplate.entries.map { FinaleStyle.of(it) }.toSet() + FinaleStyle.of(null)
        assertEquals("every style is used", FinaleStyle.entries.toSet(), styles)
        assertEquals(FinaleStyle.VITALITY, FinaleStyle.of(BranchTemplate.PHYSICAL))
        assertEquals(FinaleStyle.ARTISAN, FinaleStyle.of(BranchTemplate.MUSIC))
        assertEquals("a custom realm sets out on a voyage", FinaleStyle.VOYAGE, FinaleStyle.of(null))
    }

    @Test
    fun aCardRisesOnlyAtItsThresholds() {
        assertNull("the first card appears quietly", LifeCollections.cardEvolution(0, 1))
        assertNull(LifeCollections.cardEvolution(4, 5))
        assertEquals(Rarity.COMMON to Rarity.RARE, LifeCollections.cardEvolution(9, 10))
        assertEquals(Rarity.RARE to Rarity.EPIC, LifeCollections.cardEvolution(49, 50))
        assertEquals(Rarity.EPIC to Rarity.LEGENDARY, LifeCollections.cardEvolution(249, 250))
        assertEquals(Rarity.LEGENDARY to Rarity.MYTHIC, LifeCollections.cardEvolution(999, 1000))
        assertNull("an undo never celebrates", LifeCollections.cardEvolution(10, 9))
    }
}
