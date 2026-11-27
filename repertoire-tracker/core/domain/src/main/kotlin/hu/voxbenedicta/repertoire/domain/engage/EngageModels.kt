package hu.voxbenedicta.repertoire.domain.engage

/** How a practice session was started. Used only for the optional, local analytics. */
enum class SessionOrigin {
    /** The musician picked the piece themselves. */
    SELF,
    /** From a recommendation card. */
    RECOMMENDATION,
    /** From Discovery mode. */
    DISCOVERY,
    /** From "Surprise me". */
    SURPRISE,
    /** Opened from an (optional) notification. */
    NOTIFICATION;

    companion object {
        fun parse(value: String?): SessionOrigin = entries.firstOrNull { it.name == value } ?: SELF
    }
}

/** Optional self-reported energy, used only to tailor suggestions. */
enum class Energy { LOW, NORMAL, HIGH }

/**
 * Optional words for how a practice felt. They are never rated, scored or rewarded —
 * they only help the musician (and the suggestions) remember what they enjoy.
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

/** A short, optional reflection after practice (per session and/or per piece). */
data class Reflection(
    val id: Long = 0,
    val sessionId: Long? = null,
    val pieceId: Long? = null,
    val timestamp: Long,
    val epochDay: Long,
    val tags: Set<ReflectionTag> = emptySet(),
    /** "What did I discover today?" */
    val discovered: String = "",
    /** "How did the practice feel?" */
    val feeling: String = "",
    /** The musician marked this practice as memorable. */
    val memorable: Boolean = false,
) {
    val isEmpty: Boolean get() = tags.isEmpty() && discovered.isBlank() && feeling.isBlank() && !memorable
}

/** The personal, optional journal of a piece. */
data class PieceJournal(
    val pieceId: Long,
    /** Why do I want to learn this piece? */
    val why: String = "",
    /** What do I love about it? */
    val love: String = "",
    /** What is it like to play it? */
    val experience: String = "",
    val updatedAt: Long = 0,
) {
    val isEmpty: Boolean get() = why.isBlank() && love.isBlank() && experience.isBlank()
}

/** Musical moments shared with others: lessons, playing together, performances. */
enum class ExperienceKind {
    LESSON,
    ENSEMBLE,
    PERFORMANCE,
    AUDIENCE,
    OTHER;

    companion object {
        fun parse(value: String?): ExperienceKind = entries.firstOrNull { it.name == value } ?: OTHER
    }
}

data class MusicalExperience(
    val id: Long = 0,
    val kind: ExperienceKind,
    val epochDay: Long,
    val title: String,
    val people: String = "",
    val note: String = "",
    val pieceId: Long? = null,
    val createdAt: Long = 0,
)

enum class FeedbackAction { ACCEPTED, DISMISSED }

/** The musician accepted or set aside a suggestion — the only signal the recommender learns from. */
data class RecFeedback(
    val id: Long = 0,
    val type: RecType,
    val pieceId: Long?,
    val action: FeedbackAction,
    val timestamp: Long,
)

/** Musical era of a piece (optional; used for the era collections). */
enum class Era {
    MEDIEVAL,
    RENAISSANCE,
    BAROQUE,
    CLASSICAL,
    ROMANTIC,
    MODERN,
    CONTEMPORARY,
    OTHER;

    companion object {
        fun parse(value: String?): Era? = entries.firstOrNull { it.name == value }

        /** A friendly default for well-known composers; the musician can always change it. */
        fun suggestFor(composer: String): Era? {
            val key = composer.lowercase()
            return KNOWN.entries.firstOrNull { (name, _) -> key.contains(name) }?.value
        }

        private val KNOWN: Map<String, Era> = linkedMapOf(
            // Order matters: more specific names first.
            "c. p. e. bach" to Era.CLASSICAL, "c.p.e. bach" to Era.CLASSICAL, "carl philipp emanuel" to Era.CLASSICAL,
            "machaut" to Era.MEDIEVAL, "hildegard" to Era.MEDIEVAL, "pérotin" to Era.MEDIEVAL, "perotin" to Era.MEDIEVAL,
            "josquin" to Era.RENAISSANCE, "palestrina" to Era.RENAISSANCE, "byrd" to Era.RENAISSANCE, "lasso" to Era.RENAISSANCE,
            "dowland" to Era.RENAISSANCE, "sweelinck" to Era.RENAISSANCE, "cabezón" to Era.RENAISSANCE, "frescobaldi" to Era.BAROQUE,
            "offenbach" to Era.ROMANTIC, "bach" to Era.BAROQUE, "händel" to Era.BAROQUE, "handel" to Era.BAROQUE, "haendel" to Era.BAROQUE,
            "buxtehude" to Era.BAROQUE, "pachelbel" to Era.BAROQUE, "vivaldi" to Era.BAROQUE, "scarlatti" to Era.BAROQUE,
            "couperin" to Era.BAROQUE, "rameau" to Era.BAROQUE, "telemann" to Era.BAROQUE, "purcell" to Era.BAROQUE,
            "corelli" to Era.BAROQUE, "bruhns" to Era.BAROQUE, "böhm" to Era.BAROQUE, "de grigny" to Era.BAROQUE,
            "haydn" to Era.CLASSICAL, "mozart" to Era.CLASSICAL, "clementi" to Era.CLASSICAL, "beethoven" to Era.CLASSICAL,
            "schubert" to Era.ROMANTIC, "mendelssohn" to Era.ROMANTIC, "schumann" to Era.ROMANTIC, "chopin" to Era.ROMANTIC,
            "liszt" to Era.ROMANTIC, "brahms" to Era.ROMANTIC, "franck" to Era.ROMANTIC, "rheinberger" to Era.ROMANTIC,
            "widor" to Era.ROMANTIC, "vierne" to Era.ROMANTIC, "guilmant" to Era.ROMANTIC, "saint-saëns" to Era.ROMANTIC,
            "saint-saens" to Era.ROMANTIC, "reger" to Era.ROMANTIC, "tchaikovsky" to Era.ROMANTIC, "csajkovszkij" to Era.ROMANTIC,
            "grieg" to Era.ROMANTIC, "dvořák" to Era.ROMANTIC, "dvorak" to Era.ROMANTIC, "rachmaninoff" to Era.ROMANTIC,
            "rachmaninov" to Era.ROMANTIC, "fauré" to Era.ROMANTIC, "faure" to Era.ROMANTIC, "boëllmann" to Era.ROMANTIC,
            "boellmann" to Era.ROMANTIC, "elgar" to Era.ROMANTIC, "mahler" to Era.ROMANTIC, "puccini" to Era.ROMANTIC,
            "verdi" to Era.ROMANTIC, "wagner" to Era.ROMANTIC, "erkel" to Era.ROMANTIC,
            "debussy" to Era.MODERN, "ravel" to Era.MODERN, "satie" to Era.MODERN, "bartók" to Era.MODERN, "bartok" to Era.MODERN,
            "kodály" to Era.MODERN, "kodaly" to Era.MODERN, "duruflé" to Era.MODERN, "durufle" to Era.MODERN,
            "messiaen" to Era.MODERN, "alain" to Era.MODERN, "dupré" to Era.MODERN, "dupre" to Era.MODERN,
            "langlais" to Era.MODERN, "tournemire" to Era.MODERN, "hindemith" to Era.MODERN, "prokofiev" to Era.MODERN,
            "prokofjev" to Era.MODERN, "shostakovich" to Era.MODERN, "sosztakovics" to Era.MODERN, "stravinsky" to Era.MODERN,
            "sztravinszkij" to Era.MODERN, "poulenc" to Era.MODERN, "gershwin" to Era.MODERN, "britten" to Era.MODERN,
            "ligeti" to Era.CONTEMPORARY, "kurtág" to Era.CONTEMPORARY, "kurtag" to Era.CONTEMPORARY, "pärt" to Era.CONTEMPORARY,
            "glass" to Era.CONTEMPORARY, "reich" to Era.CONTEMPORARY, "einaudi" to Era.CONTEMPORARY,
            "escaich" to Era.CONTEMPORARY, "rutter" to Era.CONTEMPORARY, "whitacre" to Era.CONTEMPORARY,
        )
    }
}

/** Rarity used by achievements, collection cards and unlockables. */
/** Visual rarity — always earned by real musical progress, never by chance. */
enum class Rarity { COMMON, RARE, EPIC, LEGENDARY, MYTHIC }
