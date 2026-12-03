package hu.voxbenedicta.lifequest.domain.model

/** Quest types. Projects ("main quests") are a separate entity; their sub-tasks are quests with a projectId. */
enum class QuestKind { ONE_TIME, REPEATING, DAILY, WEEKLY, HABIT, SIDE }

enum class QuantityUnit { NONE, MINUTES, REPS, PAGES, WORDS, BARS, GLASSES, KM, PIECES, CUSTOM }

/** The three freely definable completion sizes. A mini completion is full-value progress. */
enum class Tier { MINI, NORMAL, EXTENDED }

enum class TimeOfDay { ANY, MORNING, MIDDAY, AFTERNOON, EVENING }

/** Self-assessed habit stage — never advanced automatically by the app. */
enum class HabitStage { NEW, EXPLORING, BUILDING, PRACTICED, STRENGTHENED, ROUTINE }

enum class ProjectStatus { ACTIVE, PAUSED, COMPLETED, ARCHIVED }

enum class LogSource { QUEST, QUICK, FOCUS, PROJECT_MILESTONE, PROJECT_COMPLETE, EXTERNAL }

enum class Rarity { COMMON, RARE, EPIC, LEGENDARY, MYTHIC }

enum class DailyState { LOW, NORMAL, HIGH, CREATIVE, REST, CUSTOM }

enum class FrequencyType { FLEXIBLE, DAILY, TIMES_PER_WEEK, WEEKDAYS, EVERY_N_DAYS }

/** Built-in life areas; custom branches have no template. Used for colors, icons and mood matching. */
enum class BranchTemplate {
    PHYSICAL, MUSIC, CREATIVITY, KNOWLEDGE, TECHNOLOGY, RELATIONSHIPS, ENVIRONMENT, REGENERATION,
    // 3.0: further realms of a whole life (offered, never forced).
    CAREER, FINANCES, MIND, EVERYDAY, EXPLORATION,
}

inline fun <reified E : Enum<E>> parseEnum(value: String?, default: E): E =
    enumValues<E>().firstOrNull { it.name == value } ?: default
