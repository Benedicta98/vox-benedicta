package hu.voxbenedicta.lifequest.domain.engage

import hu.voxbenedicta.lifequest.domain.model.BranchTemplate

/**
 * The style in which a finished main quest is celebrated, chosen by the life realm it grew in
 * (the LifeQuest counterpart of a piece's era in Repertoire Tracker). Each style has its own
 * light, motion and sound; the moments of the finale are the same.
 */
enum class FinaleStyle {
    /** Body and everyday life: a sunrise, warm rays and rising energy. */
    VITALITY,
    /** Knowledge, technology, career and finances: pages of light settling into order. */
    SCHOLAR,
    /** Relationships, home, rest and the mind: lanterns and a warm, gathering glow. */
    HEARTH,
    /** Music and creativity: a prism, colours fanning out into a new shape. */
    ARTISAN,
    /** Exploration and custom realms: a compass, a horizon and the open sky. */
    VOYAGE;

    companion object {
        fun of(template: BranchTemplate?): FinaleStyle = when (template) {
            BranchTemplate.PHYSICAL, BranchTemplate.EVERYDAY -> VITALITY
            BranchTemplate.KNOWLEDGE, BranchTemplate.TECHNOLOGY, BranchTemplate.CAREER, BranchTemplate.FINANCES -> SCHOLAR
            BranchTemplate.RELATIONSHIPS, BranchTemplate.ENVIRONMENT, BranchTemplate.REGENERATION, BranchTemplate.MIND -> HEARTH
            BranchTemplate.MUSIC, BranchTemplate.CREATIVITY -> ARTISAN
            BranchTemplate.EXPLORATION, null -> VOYAGE
        }
    }
}
