package hu.voxbenedicta.lifequest.domain.xp

import hu.voxbenedicta.lifequest.domain.model.Quest
import hu.voxbenedicta.lifequest.domain.model.Tier
import hu.voxbenedicta.lifequest.domain.model.XpPart
import hu.voxbenedicta.lifequest.domain.model.XpPartKind
import kotlinx.serialization.Serializable
import kotlin.math.floor
import kotlin.math.roundToInt

/** Fully customizable reward values. XP is never negative and never taken away as a penalty. */
@Serializable
data class XpRules(
    val mini: Int = 5,
    val normal: Int = 15,
    val extended: Int = 30,
    val projectMilestone: Int = 100,
    val projectComplete: Int = 250,
    val quickBase: Int = 5,
    /** Quick log: extra XP per started 10 minutes. */
    val quickPerTenMinutes: Int = 3,
    val quickMax: Int = 30,
    /** Difficulty 1…5 adds 0 %…40 % on top. */
    val difficultyBonus: Boolean = true,
    /** Quantity XP is capped at this multiple of the tier XP (keeps "more" from becoming "too much"). 0 = no cap. */
    val quantityCapMultiplier: Double = 2.0,
) {
    fun sanitized() = copy(
        mini = mini.coerceIn(0, MAX), normal = normal.coerceIn(0, MAX), extended = extended.coerceIn(0, MAX),
        projectMilestone = projectMilestone.coerceIn(0, MAX * 10), projectComplete = projectComplete.coerceIn(0, MAX * 10),
        quickBase = quickBase.coerceIn(0, MAX), quickPerTenMinutes = quickPerTenMinutes.coerceIn(0, MAX), quickMax = quickMax.coerceIn(0, MAX),
        quantityCapMultiplier = quantityCapMultiplier.coerceIn(0.0, 100.0),
    )

    companion object {
        const val MAX = 1000
    }
}

data class XpResult(val total: Int, val parts: List<XpPart>)

object XpCalculator {

    /** XP of the chosen tier before quantity and difficulty. */
    fun tierXp(quest: Quest, tier: Tier, rules: XpRules): Int {
        val normal = quest.xpReward ?: rules.normal
        if (quest.xpReward == null) {
            return when (tier) {
                Tier.MINI -> rules.mini
                Tier.NORMAL -> rules.normal
                Tier.EXTENDED -> rules.extended
            }
        }
        if (rules.normal <= 0) return normal
        return when (tier) {
            Tier.MINI -> (normal.toDouble() * rules.mini / rules.normal).roundToInt()
            Tier.NORMAL -> normal
            Tier.EXTENDED -> (normal.toDouble() * rules.extended / rules.normal).roundToInt()
        }.coerceAtLeast(0)
    }

    fun difficultyMultiplier(difficulty: Int): Double = 1.0 + (difficulty.coerceIn(1, 5) - 1) * 0.1

    /**
     * XP for completing [quest] at [tier] with an optional actual [amount] (in the quest's unit).
     * Every part is reported so the UI can show exactly how the total was formed.
     */
    fun forQuest(quest: Quest, tier: Tier, amount: Double?, rules: XpRules): XpResult {
        val parts = ArrayList<XpPart>()
        val base = tierXp(quest, tier, rules)
        parts += XpPart(XpPartKind.TIER, base, tier.name)
        var subtotal = base.toDouble()
        if (quest.xpPerUnit > 0 && amount != null && amount > 0) {
            var q = amount * quest.xpPerUnit
            val cap = if (rules.quantityCapMultiplier > 0) maxOf(base, 1) * rules.quantityCapMultiplier else Double.MAX_VALUE
            val capped = q > cap
            if (capped) q = cap
            val qi = floor(q).toInt()
            if (qi > 0) {
                parts += XpPart(XpPartKind.QUANTITY, qi, "${trim(amount)}×${trim(quest.xpPerUnit)}" + if (capped) " (max)" else "")
                subtotal += qi
            }
        }
        if (rules.difficultyBonus && quest.difficulty > 1) {
            val bonus = (subtotal * (difficultyMultiplier(quest.difficulty) - 1.0)).roundToInt()
            if (bonus > 0) {
                parts += XpPart(XpPartKind.DIFFICULTY, bonus, "×${trim(difficultyMultiplier(quest.difficulty))}")
                subtotal += bonus
            }
        }
        var total = subtotal.roundToInt()
        if (total < 1) {
            parts += XpPart(XpPartKind.MINIMUM, 1 - total)
            total = 1
        }
        return XpResult(total, parts)
    }

    /** Quick log of a free activity ("did 20 minutes of reading"). */
    fun forQuickLog(minutes: Int, rules: XpRules): XpResult {
        val tens = ((minutes.coerceAtLeast(0) + 9) / 10)
        val time = tens * rules.quickPerTenMinutes
        val raw = rules.quickBase + time
        val total = raw.coerceAtMost(maxOf(rules.quickMax, rules.quickBase)).coerceAtLeast(1)
        val parts = listOf(XpPart(XpPartKind.QUICK_BASE, rules.quickBase)) +
            if (total - rules.quickBase > 0) listOf(XpPart(XpPartKind.QUICK_TIME, total - rules.quickBase, "$minutes")) else emptyList()
        return XpResult(total, parts)
    }

    fun forProjectMilestone(rules: XpRules) = XpResult(rules.projectMilestone, listOf(XpPart(XpPartKind.MILESTONE, rules.projectMilestone)))

    fun forProjectComplete(rules: XpRules) = XpResult(rules.projectComplete, listOf(XpPart(XpPartKind.PROJECT_COMPLETE, rules.projectComplete)))

    private fun trim(d: Double): String = if (d == floor(d)) d.toLong().toString() else "%.2f".format(java.util.Locale.ROOT, d).trimEnd('0').trimEnd('.')
}

data class LevelInfo(val level: Int, val totalXp: Long, val levelStartXp: Long, val nextLevelXp: Long) {
    val xpIntoLevel: Long get() = totalXp - levelStartXp
    val xpForLevel: Long get() = nextLevelXp - levelStartXp
    val xpToNext: Long get() = (nextLevelXp - totalXp).coerceAtLeast(0)
    val fraction: Float get() = if (xpForLevel <= 0) 1f else (xpIntoLevel.toFloat() / xpForLevel).coerceIn(0f, 1f)
}

/** Quadratic curve: cumulative XP for level L = a·n² + b·n with n = L − 1. Never ends. */
class LevelCurve(private val a: Long, private val b: Long, val maxLevel: Int = 9999) {
    fun xpRequiredFor(level: Int): Long {
        val n = (level.coerceIn(1, maxLevel) - 1).toLong()
        return a * n * n + b * n
    }

    fun levelFor(totalXp: Long): LevelInfo {
        val xp = totalXp.coerceAtLeast(0)
        var level = ((-b + kotlin.math.sqrt(b.toDouble() * b + 4.0 * a * xp)) / (2.0 * a)).toInt() + 1
        level = level.coerceIn(1, maxLevel)
        while (level < maxLevel && xpRequiredFor(level + 1) <= xp) level++
        while (level > 1 && xpRequiredFor(level) > xp) level--
        val start = xpRequiredFor(level)
        val next = if (level >= maxLevel) start else xpRequiredFor(level + 1)
        return LevelInfo(level, xp, start, next)
    }

    companion object {
        /** Level 2 at 100 XP, level 10 at 2 700, level 50 at ≈64 000, level 100 at ≈252 000. */
        val GLOBAL = LevelCurve(25, 75)
        /** Life areas level up faster than the character. */
        val BRANCH = LevelCurve(15, 60)
        val SUBSKILL = LevelCurve(10, 40)
        /** Habit / project progress levels (shown on their own maps). */
        val ITEM = LevelCurve(10, 30)
    }
}

enum class Rank(val minLevel: Int) {
    BEGINNER(1), EXPLORER(5), PATHFINDER(10), SEASONED(15), WORLD_TRAVELER(20), PATH_BUILDER(25),
    CREATOR(30), WORLD_SHAPER(40), MASTER(50), PIONEER(75), LEGENDARY(100);

    fun next(): Rank? = entries.getOrNull(ordinal + 1)

    /** The great ranks (level 50 and beyond) are celebrated as legendary. */
    val isLegendary: Boolean get() = this >= MASTER

    companion object {
        fun forLevel(level: Int): Rank = entries.last { level >= it.minLevel }
    }
}

/**
 * How a level-up is staged: a plain new level, a new rank (the rank changed) or a legendary
 * rank (one of the great ranks). Each has its own ceremony, sound and haptic.
 */
enum class Ascension {
    LEVEL, RANK, LEGENDARY;

    companion object {
        /** The ascension from [before] to [after], or null when the level did not rise. */
        fun of(before: Int, after: Int): Ascension? {
            if (after <= before) return null
            val from = Rank.forLevel(before.coerceAtLeast(1))
            val to = Rank.forLevel(after)
            return when {
                to == from -> LEVEL
                to.isLegendary -> LEGENDARY
                else -> RANK
            }
        }
    }
}
