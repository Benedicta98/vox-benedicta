package hu.voxbenedicta.repertoire.domain.discovery

import java.text.Normalizer

/** Text helpers shared by the catalog, the IMSLP parser and the recommender. */
object DiscoveryText {
    private val marks = Regex("\\p{Mn}+")
    private val nonWord = Regex("[^\\p{L}\\p{N}]+")

    /** Lower-case, accents removed ("Präludium" → "praludium", "Saint-Saëns" → "saint-saens"). */
    fun fold(text: String): String =
        marks.replace(Normalizer.normalize(text, Normalizer.Form.NFD), "").lowercase()
            .replace('ß', 's').replace('ø', 'o').replace('æ', 'a').replace('œ', 'o').replace('ł', 'l')

    /** Folded words (letters and digits only). */
    fun tokens(text: String): List<String> = fold(text).split(nonWord).filter { it.isNotBlank() }

    private val particles = setOf("van", "von", "de", "der", "den", "di", "da", "du", "le", "la", "del", "della", "ten", "zu")

    /**
     * A stable key for a composer: the folded surname. Works for both the IMSLP form
     * ("Grigny, Nicolas de") and free text ("Nicolas de Grigny", "J. S. Bach").
     */
    fun composerKey(name: String): String {
        val n = name.trim()
        if (n.isEmpty()) return ""
        val surname = if (',' in n) n.substringBefore(',') else {
            val words = n.split(' ').filter { it.isNotBlank() }
            words.lastOrNull { fold(it) !in particles && !it.endsWith(".") } ?: words.last()
        }
        return fold(surname).trim().replace(Regex("\\s+"), " ")
    }

    /**
     * The composer key of [freeText] matched against [known] keys when possible
     * ("Felix Mendelssohn Bartholdy" → "mendelssohn" if that is a known key).
     */
    fun composerKeyMatching(freeText: String, known: Set<String>): String {
        val direct = composerKey(freeText)
        if (direct in known || known.isEmpty()) return direct
        val folded = fold(freeText)
        // Hyphenated or multi-word surnames first, then single words.
        known.filter { it.length >= 3 && Regex("(^|[^\\p{L}])" + Regex.escape(it) + "($|[^\\p{L}])").containsMatchIn(folded) }
            .maxByOrNull { it.length }?.let { return it }
        return direct
    }

    /** "Bach, Johann Sebastian" → "Johann Sebastian Bach". */
    fun displayName(imslpName: String): String =
        imslpName.split(", ", limit = 2).let { if (it.size == 2) "${it[1]} ${it[0]}" else imslpName }

    /** Splits an IMSLP page title "Title (Surname, Given)" into title and composer. */
    fun splitPageTitle(pageTitle: String): Pair<String, String?> {
        val t = pageTitle.trim()
        if (!t.endsWith(")")) return t to null
        var depth = 0
        for (i in t.length - 1 downTo 0) {
            when (t[i]) {
                ')' -> depth++
                '(' -> {
                    depth--
                    if (depth == 0) {
                        val composer = t.substring(i + 1, t.length - 1).trim()
                        val title = t.substring(0, i).trim()
                        return if (title.isEmpty() || composer.isEmpty()) t to null else title to composer
                    }
                }
            }
        }
        return t to null
    }

    /** The IMSLP page title from a work page URL (https://imslp.org/wiki/Title_(Composer)), or null. */
    fun pageTitleFromUrl(url: String?): String? {
        if (url == null) return null
        val marker = "imslp.org/wiki/"
        val i = url.indexOf(marker)
        if (i < 0) return null
        val raw = url.substring(i + marker.length).substringBefore('#').substringBefore('?')
        if (raw.isBlank()) return null
        return runCatching { java.net.URLDecoder.decode(raw.replace("+", "%2B"), "UTF-8") }.getOrNull()?.replace('_', ' ')
    }
}

/** Guesses genres from titles and IMSLP genre categories / tags (multilingual). */
object GenreGuesser {
    private val rules: List<Pair<Regex, Genre>> = listOf(
        "trio ?sonat|triosonat" to Genre.TRIO_SONATA,
        "chorale ?prelude|choralvorspiel|choral ?prelude|orgelbuchlein|chorale preludes" to Genre.CHORALE_PRELUDE,
        "chorale ?fantasi|choralfantasie|choral ?fantasi" to Genre.CHORALE_FANTASIA,
        "prelude and fugue|praludium und fuge|prelude et fugue|prelude & fugue|preludes and fugues|praeludium und fuge|prelude, fugue" to Genre.PRELUDE_FUGUE,
        "passacag" to Genre.PASSACAGLIA,
        "chacon|ciacon" to Genre.CHACONNE,
        "toccat" to Genre.TOCCATA,
        "fantasi|fantaisie|fantasy|phantasie" to Genre.FANTASIA,
        "fugue|fuga|fuge|fughett" to Genre.FUGUE,
        "prelud|praelud|praeamb|preamb|preludio" to Genre.PRELUDE,
        "partita|variation|variazion|diferencias|veranderung" to Genre.VARIATIONS,
        "pastoral" to Genre.PASTORALE,
        "\\bnoel|\\bnoels" to Genre.NOEL,
        "symphon|sinfonie\\b" to Genre.SYMPHONY,
        "sinfonia" to Genre.SINFONIA,
        "sonat" to Genre.SONATA,
        "suite|ordre\\b" to Genre.SUITE,
        "\\bmass\\b|\\bmasses\\b|\\bmesse\\b|\\bmissa\\b|messe pour" to Genre.MASS,
        "hymn|himnus" to Genre.HYMN,
        "rhapsod" to Genre.RHAPSODY,
        "de concert|concert piece|konzertstuck|concertstuck|piece de concert|concert variations" to Genre.CONCERT_PIECE,
        "concerto|konzert\\b|concertos" to Genre.CONCERTO,
        "march|marsch|marche\\b|\\bmarcia" to Genre.MARCH,
        "canon|kanon" to Genre.CANON,
        "motet|motett" to Genre.MOTET,
        "\\baria\\b|\\bair\\b|\\barias\\b|\\bairs\\b" to Genre.ARIA,
        "chorus|choeur|\\bchor\\b|choruses" to Genre.CHORUS,
        "canzon" to Genre.CANZONA,
        "etude|study|studien|studies|etudes" to Genre.ETUDE,
        "\\bdance|tanz|menuet|minuet|gavotte|bourree|gigue|sarabande|allemande|courante|waltz|valse|mazurka|polonaise" to Genre.DANCE,
        "\\bsong\\b|\\bsongs\\b|\\blied|lieder|chanson" to Genre.SONG,
        "\\bchoral\\b|\\bchorale\\b|\\bchorales\\b|\\bchorals\\b" to Genre.CHORALE_SETTING,
        "method|schule|ecole|exercises|ubungen" to Genre.METHOD,
        "verset|versets|magnificat|offertoire|elevation|communion|sortie|postlude" to Genre.CHARACTER_PIECE,
        "piece heroique|piece d'orgue|pieces|stucke|nocturne|romance|reverie|meditation|cantabile|scherzo|impromptu|intermezzo|elegie|elegy|caprice|carillon" to Genre.CHARACTER_PIECE,
    ).map { (pattern, genre) -> Regex(pattern) to genre }

    /** Genres found in [text] (title, tags or category names). */
    fun guess(text: String): Set<Genre> {
        val folded = DiscoveryText.fold(text)
        val out = LinkedHashSet<Genre>()
        for ((re, g) in rules) if (re.containsMatchIn(folded)) out += g
        // "Prelude and Fugue" is one genre, not three.
        if (Genre.PRELUDE_FUGUE in out) { out -= Genre.PRELUDE; out -= Genre.FUGUE }
        if (Genre.CHORALE_PRELUDE in out || Genre.CHORALE_FANTASIA in out) { out -= Genre.CHORALE_SETTING; out -= Genre.PRELUDE; out -= Genre.FANTASIA }
        if (Genre.TRIO_SONATA in out) out -= Genre.SONATA
        if (Genre.SINFONIA in out) out -= Genre.SYMPHONY
        return out
    }

    /** Genres from a title + IMSLP genre categories (categories win when present). */
    fun from(title: String, categories: Collection<String> = emptyList(), tags: Collection<String> = emptyList()): Set<Genre> {
        val fromMeta = guess((categories + tags).joinToString(" ; "))
        val fromTitle = guess(title)
        val all = LinkedHashSet<Genre>().apply { addAll(fromTitle); addAll(fromMeta) }
        if (Genre.PRELUDE in all && Genre.FUGUE in all && (Genre.PRELUDE_FUGUE in fromTitle || Genre.PRELUDE_FUGUE in fromMeta || "and" in DiscoveryText.tokens(title) || "und" in DiscoveryText.tokens(title) || "et" in DiscoveryText.tokens(title))) {
            all -= Genre.PRELUDE; all -= Genre.FUGUE; all += Genre.PRELUDE_FUGUE
        }
        if (Genre.CHORALE_PRELUDE in all) all -= Genre.CHORALE_SETTING
        if (Genre.TRIO_SONATA in all) all -= Genre.SONATA
        return all
    }
}
