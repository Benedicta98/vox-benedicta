package hu.voxbenedicta.lifequest.domain.engage

/** How an activity was started. Used only for the optional, local analytics. */
enum class SessionOrigin {
    /** The user chose it themselves. */
    SELF,
    /** From a suggestion card. */
    RECOMMENDATION,
    /** From Discovery mode. */
    DISCOVERY,
    /** From "Surprise me". */
    SURPRISE,
    /** Opened from an (optional) invitation. */
    NOTIFICATION;

    companion object {
        fun parse(value: String?): SessionOrigin = entries.firstOrNull { it.name == value } ?: SELF
    }
}

/**
 * Optional words for how an activity felt. Never rated, scored or rewarded — they only
 * help remember what feels good (and gently inform the suggestions).
 */
enum class ReflectionTag(val positive: Boolean?) {
    ENJOYABLE(true),
    IMMERSED(true),
    CURIOUS(true),
    SATISFIED(true),
    TIRING(false),
    NEUTRAL(null);

    companion object {
        fun parseSet(value: String?): Set<ReflectionTag> =
            value.orEmpty().split(',').mapNotNull { v -> entries.firstOrNull { it.name == v.trim() } }.toSet()

        fun encode(tags: Set<ReflectionTag>): String = tags.sortedBy { it.ordinal }.joinToString(",") { it.name }
    }
}

/** A short, optional reflection after a session or about a quest / main quest. */
data class Reflection(
    val id: Long = 0,
    val timestamp: Long,
    val epochDay: Long,
    val questId: Long? = null,
    val projectId: Long? = null,
    /** Start of the focus / flow session it belongs to (0 = a free note). */
    val sessionStartedAt: Long = 0,
    val tags: Set<ReflectionTag> = emptySet(),
    /** "What did I discover today?" */
    val discovered: String = "",
    /** "How did it feel?" */
    val feeling: String = "",
    val memorable: Boolean = false,
) {
    val isEmpty: Boolean get() = tags.isEmpty() && discovered.isBlank() && feeling.isBlank() && !memorable
}

enum class JournalTarget { QUEST, PROJECT }

/** The personal, optional journal of a quest, habit or main quest. */
data class PersonalJournal(
    val target: JournalTarget,
    val targetId: Long,
    /** Why is this important to me? */
    val why: String = "",
    /** What do I love about it? */
    val love: String = "",
    /** What is it like to do it? */
    val experience: String = "",
    val updatedAt: Long = 0,
) {
    val isEmpty: Boolean get() = why.isBlank() && love.isBlank() && experience.isBlank()
}

/** Moments shared with others or worth celebrating. */
enum class ExperienceKind {
    /** With friends or family. */
    TOGETHER,
    /** A teacher, coach or mentor. */
    MENTOR,
    /** A group, club or community event. */
    COMMUNITY,
    /** A life milestone: an exam, a race, a performance, a finished work. */
    CELEBRATION,
    OTHER;

    companion object {
        fun parse(value: String?): ExperienceKind = entries.firstOrNull { it.name == value } ?: OTHER
    }
}

data class LifeExperience(
    val id: Long = 0,
    val kind: ExperienceKind,
    val epochDay: Long,
    val title: String,
    val people: String = "",
    val note: String = "",
    val branchId: Long? = null,
    val projectId: Long? = null,
    val createdAt: Long = 0,
)

enum class FeedbackAction { ACCEPTED, DISMISSED }

/** A suggestion the user picked or set aside — the recommender's only learning signal. */
data class RecFeedback(
    val id: Long = 0,
    val type: RecType,
    val questId: Long?,
    val action: FeedbackAction,
    val timestamp: Long,
)
