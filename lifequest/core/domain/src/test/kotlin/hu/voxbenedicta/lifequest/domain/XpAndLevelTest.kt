package hu.voxbenedicta.lifequest.domain

import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.domain.model.QuantityUnit
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.domain.model.XpPartKind
import hu.voxbenedicta.lifequest.domain.xp.LevelCurve
import hu.voxbenedicta.lifequest.domain.xp.Rank
import hu.voxbenedicta.lifequest.domain.xp.XpCalculator
import hu.voxbenedicta.lifequest.domain.xp.XpRules
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class XpAndLevelTest {
    private val rules = XpRules()
    private val plain = Quest(title = "Walk", difficulty = 1)

    @Test
    fun defaultTierValuesMatchSpec() {
        assertEquals(5, XpCalculator.forQuest(plain, Tier.MINI, null, rules).total)
        assertEquals(15, XpCalculator.forQuest(plain, Tier.NORMAL, null, rules).total)
        assertEquals(30, XpCalculator.forQuest(plain, Tier.EXTENDED, null, rules).total)
        assertEquals(100, XpCalculator.forProjectMilestone(rules).total)
        assertEquals(250, XpCalculator.forProjectComplete(rules).total)
    }

    @Test
    fun customQuestRewardScalesTiersProportionally() {
        val q = plain.copy(xpReward = 30)
        assertEquals(10, XpCalculator.tierXp(q, Tier.MINI, rules))
        assertEquals(30, XpCalculator.tierXp(q, Tier.NORMAL, rules))
        assertEquals(60, XpCalculator.tierXp(q, Tier.EXTENDED, rules))
    }

    @Test
    fun customRulesApply() {
        val r = XpRules(mini = 2, normal = 8, extended = 20)
        assertEquals(2, XpCalculator.forQuest(plain, Tier.MINI, null, r).total)
        assertEquals(20, XpCalculator.forQuest(plain, Tier.EXTENDED, null, r).total)
        val weird = XpRules(mini = -3, normal = 99_999).sanitized()
        assertEquals(0, weird.mini)
        assertEquals(XpRules.MAX, weird.normal)
    }

    @Test
    fun quantityXpIsAddedAndCappedTransparently() {
        val novel = plain.copy(unit = QuantityUnit.WORDS, xpPerUnit = 0.05)
        val r200 = XpCalculator.forQuest(novel, Tier.NORMAL, 200.0, rules)
        assertEquals(15 + 10, r200.total)
        assertEquals(listOf(XpPartKind.TIER, XpPartKind.QUANTITY), r200.parts.map { it.kind })
        // 5000 words would be 250 XP; the cap keeps it at 2 × tier XP (30).
        val huge = XpCalculator.forQuest(novel, Tier.NORMAL, 5000.0, rules)
        assertEquals(15 + 30, huge.total)
        assertTrue(huge.parts.first { it.kind == XpPartKind.QUANTITY }.detail.contains("max"))
        val uncapped = XpCalculator.forQuest(novel, Tier.NORMAL, 5000.0, rules.copy(quantityCapMultiplier = 0.0))
        assertEquals(15 + 250, uncapped.total)
    }

    @Test
    fun difficultyAddsAVisibleBonus() {
        val hard = plain.copy(difficulty = 5)
        val r = XpCalculator.forQuest(hard, Tier.NORMAL, null, rules)
        assertEquals(21, r.total) // 15 × 1.4
        assertEquals(6, r.parts.first { it.kind == XpPartKind.DIFFICULTY }.xp)
        assertEquals(15, XpCalculator.forQuest(hard, Tier.NORMAL, null, rules.copy(difficultyBonus = false)).total)
    }

    @Test
    fun xpIsNeverNegativeOrZero() {
        val r = XpRules(mini = 0, normal = 0, extended = 0)
        assertEquals(1, XpCalculator.forQuest(plain, Tier.MINI, null, r).total)
    }

    @Test
    fun quickLogXp() {
        assertEquals(5, XpCalculator.forQuickLog(0, rules).total)
        assertEquals(5 + 3, XpCalculator.forQuickLog(10, rules).total)
        assertEquals(5 + 6, XpCalculator.forQuickLog(15, rules).total)
        assertEquals(30, XpCalculator.forQuickLog(600, rules).total)
    }

    @Test
    fun levelCurvesAreMonotonicAndInvertible() {
        for (curve in listOf(LevelCurve.GLOBAL, LevelCurve.BRANCH, LevelCurve.SUBSKILL)) {
            for (l in 1..400) {
                val need = curve.xpRequiredFor(l)
                assertEquals(l, curve.levelFor(need).level)
                if (need > 0) assertEquals(l - 1, curve.levelFor(need - 1).level)
                assertTrue(curve.xpRequiredFor(l + 1) > need)
            }
        }
        assertEquals(100L, LevelCurve.GLOBAL.xpRequiredFor(2))
        assertEquals(2700L, LevelCurve.GLOBAL.xpRequiredFor(10))
        val info = LevelCurve.GLOBAL.levelFor(150)
        assertEquals(2, info.level)
        assertEquals(50L, info.xpIntoLevel)
        assertEquals(1, LevelCurve.GLOBAL.levelFor(-5).level)
    }

    @Test
    fun ranksFollowTheSpecTable() {
        assertEquals(Rank.BEGINNER, Rank.forLevel(1))
        assertEquals(Rank.EXPLORER, Rank.forLevel(5))
        assertEquals(Rank.PATHFINDER, Rank.forLevel(14))
        assertEquals(Rank.SEASONED, Rank.forLevel(15))
        assertEquals(Rank.WORLD_SHAPER, Rank.forLevel(40))
        assertEquals(Rank.MASTER, Rank.forLevel(74))
        assertEquals(Rank.LEGENDARY, Rank.forLevel(1000))
        assertEquals(Rank.EXPLORER, Rank.BEGINNER.next())
    }
}
