package hu.voxbenedicta.lifequest.domain.defaults

import hu.voxbenedicta.lifequest.domain.model.BranchTemplate

/** Default life areas and their sub-skills. Names are resolved from localized resources by key. */
data class BranchDefault(val template: BranchTemplate, val iconKey: String, val hue: Float, val subskills: List<String>)

object DefaultContent {
    val BRANCHES = listOf(
        BranchDefault(BranchTemplate.PHYSICAL, "fitness", 8f, listOf("training", "mobility", "walking", "exercise", "nutrition", "recovery")),
        BranchDefault(BranchTemplate.MUSIC, "music", 268f, listOf("instrument", "repertoire", "improvisation", "listening", "theory")),
        BranchDefault(BranchTemplate.CREATIVITY, "palette", 318f, listOf("novel", "composition", "film_score", "ideas", "creative_projects")),
        BranchDefault(BranchTemplate.KNOWLEDGE, "book", 42f, listOf("reading", "languages", "research", "learning")),
        BranchDefault(BranchTemplate.TECHNOLOGY, "code", 196f, listOf("programming", "app_dev", "ai_tools", "tech_projects")),
        BranchDefault(BranchTemplate.RELATIONSHIPS, "people", 340f, listOf("friends", "family", "meeting_people", "community")),
        BranchDefault(BranchTemplate.ENVIRONMENT, "home", 150f, listOf("tidying", "cleaning", "errands", "surroundings")),
        BranchDefault(BranchTemplate.REGENERATION, "spa", 172f, listOf("rest", "sleep", "relaxation", "free_time")),
    )

    /**
     * 3.0: further realms a life can grow — offered in the skill trees, added only on request,
     * so a new world is never cluttered.
     */
    val EXTRA_REALMS = listOf(
        BranchDefault(BranchTemplate.CAREER, "target", 222f, listOf("deep_work", "professional_skills", "networking", "career_steps")),
        BranchDefault(BranchTemplate.FINANCES, "wallet", 110f, listOf("budget", "saving", "money_knowledge", "financial_planning")),
        BranchDefault(BranchTemplate.MIND, "mind", 248f, listOf("meditation", "journaling", "gratitude", "calm")),
        BranchDefault(BranchTemplate.EVERYDAY, "sun", 28f, listOf("morning_routine", "self_care", "meals", "hydration")),
        BranchDefault(BranchTemplate.EXPLORATION, "explore", 72f, listOf("travel", "new_places", "nature", "culture")),
    )

    /** Every realm template with its defaults (the eight originals first). */
    val ALL_REALMS: List<BranchDefault> get() = BRANCHES + EXTRA_REALMS

    /** Sub-skill that Repertoire Tracker activity is credited to. */
    const val REPERTOIRE_SUBSKILL = "repertoire"
}
