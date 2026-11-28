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
