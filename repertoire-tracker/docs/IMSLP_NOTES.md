# IMSLP research notes (verified 2026-11-27 from imslp.org)

- IMSLP:API page: only documents API.ISCR.php work/people lists:
  https://imslp.org/imslpscripts/API.ISCR.php?account=worklist/disclaimer=accepted/sort=id/type=2/start=0/retformat=json
  (type=1 people, type=2 works; paged with start=, 1000 entries/page; JSON object keyed "0".."999";
  entry: id "Title (Composer)", type, parent "Category:Composer", intvals{composer, worktitle, icatno, pageid}, permlink).
- MediaWiki api.php (MediaWiki 1.18.1) works: list=search (DB search on wikitext; no CirrusSearch, no incategory:),
  prop=revisions&rvprop=content (wikitext in "*", pages keyed by pageid, formatversion=2 unsupported),
  prop=categories, list=categorymembers (e.g. Category:For organ, cmstartsortkeyprefix).
- Work page wikitext: {{#fte:imslppage ... *****FILES***** {{#fte:imslpfile |File Description |Editor |Publisher Information
  |Copyright=Public Domain / Creative Commons ... }} ... *****WORK INFO***** |Work Title= |Alternative Title= |Opus/Catalogue Number=
  |Number of Movements/Sections= |Year/Date of Composition= |Year of First Publication= |Piece Style= |Instrumentation= |Tags= }}
- Categories on work pages: composer, style ("Romantic"), genres ("Preludes","Chorales","Fugues"), "For organ",
  "Scores featuring the organ", "For piano", "For orchestra (arr)", "Pages with arrangements".
- Composer category wikitext: {{#imslpcomposer: |Born Year= |Died Year= |Nationality= |Time Period= ...}}
- robots.txt: Disallow /index.php, /wiki/Special:, /images/, /imglnks/, /wiki/File:, ...; Crawl-delay: 2.
  -> apps should not fetch Special: pages or files automatically; open the work page for downloads; >= 2 s between requests.
- No difficulty field in work metadata. IMSLP Difficulty Project (Special:DiffPage/DiffMain/13, "Organ Pieces by Level"):
  community votes, level 1 = RCM preparatory, 2-11 = RCM 1-10, 12 = ARCT, 15 = hardest; 244 organ works voted (mostly Bach).
  Site content licence: CC BY-SA 4.0 (footer). Used only as a static, attributed snapshot for curated catalog entries.
- General disclaimer: items are PD or licensed; copyright differs by country; IMSLP checks Canada, US, EU, Taiwan;
  determinations may be wrong; check your own country's law.
- Copyright Made Simple: Canada PD if last author died before 1972 (life+70 from 2023, non-retroactive);
  US PD if published before 1931; EU (life+70) PD if last surviving composer/arranger/editor/librettist died before 1956;
  EU: posthumously first published works may have 25 years publisher right; editions: up to 30 years in some EU countries
  (IMSLP observes 25 years); France/Spain longer terms.

## Catalog

- Asset: `app/src/main/assets/catalog/works.json` (222 works, 119 composers; sources in
  `app/src/main/assets/catalog/ATTRIBUTION.md`); built by `tools/catalog/` (see its README).
- Every key is an exact, verified IMSLP page title (redirects resolved at build time); a full build
  costs about 70 `api.php` requests, sequential, ≥ 2.2 s apart, cached on disk.
- From IMSLP: titles, composer dates and nationality, year, opus, instrumentation text, period
  (Piece Style; "Early 20th century" → MODERN, "Modern" → CONTEMPORARY, with documented curator
  overrides in `works.py`), and the "For organ (arr)" category / "For Organ" file sections
  (→ `existingOrganArrangement`).
- From the IMSLP Difficulty Project snapshot (organ list): 44 community levels (`IMSLP_COMMUNITY`).
- Curated estimates, always marked: all other difficulty levels (`CURATED_ESTIMATE`), popularity,
  duration, bar counts (null for collections), tags and transcription assessments.
- Composer selection favours authors who died before 1956 (public domain in the EU); US status
  still depends on first publication (before 1931), editions may carry their own rights.

## How the app uses IMSLP (technical, 3.0)

Code: `core/domain/.../discovery/` (pure Kotlin, unit-tested against real api.php answers in
`core/domain/src/test/resources/imslp/`) and `core/data/.../discovery/` (network, cache, repository).

### Endpoints (the only ones)
| Purpose | Request (`https://imslp.org/api.php?…&format=json`) |
|---|---|
| Live search | `action=query&list=search&srsearch=<words>&srnamespace=0&srlimit=20` |
| Work + composer details | `action=query&prop=revisions\|categories&rvprop=content&redirects=1&cllimit=max&titles=<Work page>\|Category:<Composer>…` (≤ 50 titles, one request for a whole result page) |

Never requested: `Special:` pages, `/images/`, `/imglnks/`, `File:` pages, score PDFs, `index.php`.
Scores are reached only by opening the work page (`CatalogWork.imslpUrl`) in the browser, where
IMSLP shows its own licence and disclaimer.

### Politeness
- `ImslpClient` serialises requests behind one mutex and keeps **≥ 2 s** between them
  (robots.txt `Crawl-delay: 2`). A search costs at most 2 requests (search + one batched details call).
- User-Agent `RepertoireTracker/3.0 (Android; IMSLP discovery)`: no personal data, no account.
- `ResponseCache`: one file per request URL in `cacheDir/imslp`, TTL 7 days, 4 MB cap (LRU).
  Work-page answers are compacted before caching (`ImslpParser.compactPagesResponse`: WORK INFO,
  licence lines, composer fields, categories), so a 100 kB page becomes a few kB.
- Live search is optional: `AppSettings.onlineCatalog` (default on) plus the screen's own online
  toggle. Offline, rate-limited (HTTP 429/503) and failed requests degrade to catalog-only results
  with `OnlineStatus.OFFLINE / RATE_LIMITED / ERROR`; nothing crashes.

### What comes from IMSLP and what is estimated
| Field | Source | Marked as |
|---|---|---|
| Title, composer, opus, year, first publication, style/era, instrumentation, movements, licences, categories | IMSLP page (live) or the curated catalog | — |
| Composer born/died/nationality | IMSLP composer category | — |
| Difficulty (1–15, IMSLP organ scale) | IMSLP Difficulty Project votes (catalog only) | `DifficultySource.IMSLP_COMMUNITY` |
| Difficulty otherwise | curator / `DifficultyEstimator` (genre, era, texture, title cues, length) | `CURATED_ESTIMATE` / `AUTO_ESTIMATE` (+ `spread`) |
| Transcription feasibility, reasons, approaches | `TranscriptionEstimator` (texture, genre, era) | `estimated = true`; `false` only when IMSLP lists an organ arrangement ("For organ (arr)") |
| Popularity | curator / `PopularityEstimator` (arrangements, recordings, publishers) | `popularityEstimated = true` for live works |
| Bar count | sum of "(N bars)" on the IMSLP page, else ~16 bars/min or by genre | always adjustable after adding |

### Copyright indication (`CopyrightRules`)
Composer-based only, per region, following IMSLP's "Copyright Made Simple": EU PD if the composer
died ≤ year − 71; Canada PD if died ≤ 1971 or ≥ 71 years ago; US PD if first published more than
95 years ago (or composed that long ago with the composer dead for more than 70 years), otherwise
unknown. Every result carries caveats (`EDITIONS_MAY_DIFFER` always; `ARRANGEMENT_HAS_OWN_RIGHTS`
for transcriptions; `POSTHUMOUS_PUBLICATION_RIGHT`; `DATES_UNKNOWN`; `LONGER_TERMS_IN_SOME_COUNTRIES`).
The UI must present it as an indication, never as legal advice.

### Learning (`TasteProfiler`, `MusicRecommender`)
Taste = repertoire (composers, eras, genres from titles, difficulty stars → level) + Discovery
feedback (`discovery_feedback` table, schema 3) with a 60-day half-life: ADDED +3, LIKED +2,
OPENED_SCORE +1, VIEWED +0.3, SEARCHED +0.2, DISMISSED −2. Openness to transcriptions and appetite
for rarities are learned from the same signals. Shelves: FOR_YOU, HIDDEN_GEMS (rare/forgotten),
TRANSCRIPTIONS (feasibility ≥ medium), NEXT_CHALLENGE (level +0.5…+3.5). Works in the repertoire,
dismissed or added are excluded; at most 2 works per composer; a daily seed rotates near-ties. Every
recommendation carries `reasons` (most important first) and `factors` (score parts) for the
"why?" sheet. `resetTaste()` deletes all feedback; the level can be pinned (`discoveryLevel`).
