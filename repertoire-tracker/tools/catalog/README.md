# Catalog build (Music Discovery)

Builds `app/src/main/assets/catalog/works.json` — the offline catalog behind Music Discovery —
from the curated list in `works.py`, verified against IMSLP.

| File | Role |
|---|---|
| `imslp_client.py` | Polite, cached `api.php` access (≥ 2.2 s between requests, disk cache, non-personal User-Agent) |
| `composers.py` | Exact IMSLP composer categories used for title look-ups |
| `fetch_members.py` | Step 1 (optional): lists each composer's work pages → `$IMSLP_CACHE/members.json` (to find exact titles) |
| `works.py` | The curated list: exact page titles + curator estimates (difficulty, popularity, length, bars, transcription assessment, tags) |
| `organ_levels.json` | Snapshot of the IMSLP Difficulty Project organ list (CC BY-SA 4.0) |
| `build_catalog.py` | Step 2: verifies titles (redirects resolved, missing pages dropped), reads WORK INFO, categories and composer data, writes the asset |
| `validate.py` | Checks the asset against the Kotlin enums and the CatalogWork contract |

```bash
cd repertoire-tracker
export IMSLP_CACHE=/path/to/cache        # re-runs are served from here
python3 tools/catalog/fetch_members.py   # only when looking for new titles
python3 tools/catalog/build_catalog.py
python3 tools/catalog/validate.py
```

IMSLP rules followed (see `docs/IMSLP_NOTES.md`): only `api.php` queries; never `Special:` pages,
`/images/`, `/imglnks/` or score files; one request at a time, ≥ 2.2 s apart (robots.txt asks for
2 s); responses cached. A full build from an empty cache takes about 70 requests (≈ 3 minutes).

Adding a work: find its exact page title (e.g. with `members.json`), add an `O(...)` (organ
original) or `X(...)` (other forces, with a transcription assessment) entry to `works.py`, rebuild,
validate. Mark nothing as IMSLP data that is not: estimates stay estimates.
