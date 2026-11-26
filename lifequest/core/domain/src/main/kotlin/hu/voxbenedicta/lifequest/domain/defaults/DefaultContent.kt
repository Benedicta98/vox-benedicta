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

    /** Sub-skill that Repertoire Tracker activity is credited to. */
    const val REPERTOIRE_SUBSKILL = "repertoire"
}
