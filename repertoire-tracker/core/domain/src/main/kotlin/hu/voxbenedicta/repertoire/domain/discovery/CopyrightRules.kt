package hu.voxbenedicta.repertoire.domain.discovery

/**
 * A composer-based public-domain *indication* per region, following IMSLP's own summary
 * ("Copyright Made Simple"). It is never legal advice: editions, arrangements and
 * posthumous publications can carry their own rights, and countries differ.
 *
 * - EU: life + 70 years, counted from the end of the year of death → PD if died ≤ year − 71.
 * - Canada: life + 50 for authors who died before 1972; life + 70 (not retroactive) after →
 *   PD if died ≤ 1971, otherwise from year ≥ died + 71.
 * - US: works published more than 95 years ago are PD (in 2026: published before 1931).
 *   Unpublished/unknown publication: PD only when composed that long ago and the composer
 *   died more than 70 years ago; otherwise unknown.
 */
object CopyrightRules {
    /** A composer born this long ago is certainly no longer alive (when no death year is known). */
    private const val CERTAINLY_DEAD_AFTER_BIRTH = 130

    fun evaluate(work: CatalogWork, year: Int): CopyrightInfo {
        val died = work.died ?: work.born?.takeIf { it <= year - CERTAINLY_DEAD_AFTER_BIRTH - 71 }?.let { it + CERTAINLY_DEAD_AFTER_BIRTH }
        val composed = firstYear(work.year)
        val caveats = mutableListOf(CopyrightCaveat.EDITIONS_MAY_DIFFER)
        if (!work.isOrganOriginal) caveats += CopyrightCaveat.ARRANGEMENT_HAS_OWN_RIGHTS
        if (died == null) caveats += CopyrightCaveat.DATES_UNKNOWN
        val eu = when {
            died == null -> CopyrightStatus.UNKNOWN
            died <= year - 71 -> CopyrightStatus.PUBLIC_DOMAIN
            else -> CopyrightStatus.PROBABLY_PROTECTED
        }
        val canada = when {
            died == null -> CopyrightStatus.UNKNOWN
            died <= 1971 -> CopyrightStatus.PUBLIC_DOMAIN
            year >= died + 71 -> CopyrightStatus.PUBLIC_DOMAIN
            else -> CopyrightStatus.PROBABLY_PROTECTED
        }
        val usCutoff = year - 95
        val us = when {
            work.firstPublished != null && work.firstPublished < usCutoff -> CopyrightStatus.PUBLIC_DOMAIN
            work.firstPublished == null && composed != null && composed < usCutoff && died != null && died <= year - 71 -> CopyrightStatus.PUBLIC_DOMAIN
            work.firstPublished != null && work.firstPublished >= 1978 && died != null && died > year - 71 -> CopyrightStatus.PROBABLY_PROTECTED
            else -> CopyrightStatus.UNKNOWN
        }
        // EU publisher right: 25 years for a work first published after the composer's death.
        if (died != null && work.firstPublished != null && work.firstPublished > died && work.firstPublished > year - 26) {
            caveats += CopyrightCaveat.POSTHUMOUS_PUBLICATION_RIGHT
        }
        if (died != null && died > year - 101 && eu == CopyrightStatus.PUBLIC_DOMAIN) caveats += CopyrightCaveat.LONGER_TERMS_IN_SOME_COUNTRIES
        return CopyrightInfo(eu, canada, us, work.died, caveats)
    }

    /** First plausible year in free text ("1730 ca.", "1884-85", "ca.1700?"). */
    fun firstYear(text: String?): Int? {
        if (text == null) return null
        return Regex("(1[0-9]{3}|20[0-9]{2})").find(text)?.value?.toInt()
    }
}
