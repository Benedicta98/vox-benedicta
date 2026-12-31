"""README.md of the staged tables, with the numbers taken from the tables themselves"""
import sys; sys.path.insert(0,sys.argv[1])
from net import *
import csv,collections,subprocess
O=U+'/stage/hist2/mayors/'; rd=lambda f:list(csv.DictReader(open(O+f,encoding='utf-8')))
R=rd('mayors.csv');C=rd('conflicts.csv');A=rd('ambiguous.csv');V=rd('coverage.csv');D=rd('downloads.csv');I=rd('identity_candidates.csv'); H=[r for r in R if r['status']=='held']
S=json.load(open(TMP+'/snap_terms.json')); K={(r['geoid'],r['day']):r for r in R}; ctl=collections.Counter()
import re
ln=lambda n:re.sub(r',? (Jr|Sr|II|III|IV)\.?$','',n).split()[-1].strip('.,').lower()
diff=[]
for k,x in S.items():
    if x['kind'] in('control','single'):
        r=K[tuple(k.split('|'))]
        if x['kind']=='control' and r['status']!='held': continue
        ok=r['status']=='held' and ln(r['name'])==ln(x['name']); ctl[x['kind'],ok]+=1
        if not ok: diff.append(f"{r['city']} {r['usps']} {r['day']}: staged {r['name']} (since {r['since']}), article {x['name']} ({x['date']})")
snapall=json.load(open(TMP+'/snaps.json')); todo=json.load(open(TMP+'/snap_todo.json')); left=[t for t in todo if t[0]+'|'+t[1] not in snapall]
rows={r['geoid']:int(r['city_row']) for r in R}; opn=[rows[t[0]] for t in left if t[2]=='open']
J=json.load(open(TMP+'/snap_rejected.json')); OK=json.load(open(TMP+'/snap_ok.json')); why=collections.Counter(x['why'] for x in J.values())
flg=collections.Counter(f for r in H for f in r['flags'].split())
u=collections.Counter(r['day'] for r in R if r['status']=='u')
t=f"""# Mayors on the five historical start days (staged table)

Task `mayors` of `spec/hist2-research.md`. Days: 2001-01-21, 2009-01-21, 2017-01-21, 2021-01-21, 2025-01-21. Built 2026-12-31.
The {len(R)//5} places are exactly those of the pack's `mayorRows()` (same order: population 2025, descending; `city_row` = row of `cityHeads()`, `place` = index of `placeNames()`, `st` = the pack's state index).

## Files
| file | rows | content |
|---|---|---|
| `mayors.csv` | {len(R)} | one row per day and place; `status` `held` ({len(H)}) or `u` ({len(R)-len(H)}, no documented holder) |
| `coverage.csv` | {len(V)} | per day and population class: expected, two sources, one source, missing, conflicts, derived, acting, snapshot only |
| `conflicts.csv` | {len(C)} | disagreements between sources: field `holder` {sum(r['field']=='holder' for r in C)}, `since` {sum(r['field']=='since' for r in C)}, `party` {sum(r['field']=='party' for r in C)} |
| `ambiguous.csv` | {len(A)} | the dated statements behind cells that stay `u` although candidates are known (handover in the start year without a day, or a start without an end) |
| `identity_candidates.csv` | {len(I)} | same name and state as a person of the pack, identity not provable from the article |
| `downloads.csv` | {len(D)} | every download: file under `raw/hist2/mayors/`, host, time, size, sha256, licence (full URLs and POST parameters: `raw/hist2/mayors/downloads.jsonl`) |

## Columns of `mayors.csv`
- `name` as the source writes it (the office title and lifespan in the same cell cut off); `person_key` with `key_type` (same format as the other hist2 tables since the correction round): `pack` = `r` + `realKey()` of the pack (Bioguide id, Wikidata id or `x...`), `wikidata` = `r` + Wikidata id of a person not in the pack, `provisional` = `m<geoid>-<name>` (without `r`; no identifier found; the pack builder should give it its own hash key). Counts: {dict(collections.Counter(r['key_type'] for r in H))}.
- `party`: pack codes; empty = not documented ({sum(not r['party'] for r in H)} rows). It is an affiliation given by the source, not a ballot label: `nonpartisan_office` (from the pack's 2027 row, only known for the 50 largest cities) and `listed_nonpartisan` (the list itself says nonpartisan) are flags. `party_source` names the source used.
- `since`: first day of the continuous service that includes the start day; ISO with reduced precision (`since_precision` day/month/year). Empty with `since_grade` `u` where only a dated article revision proves the holder ({sum(not r['since'] for r in H)} rows). It may be the election day in Wikidata-only rows (Wikidata editors often enter it): treat `since_source` = `WD` as the weakest.
- `office_title`, `form`: copied from the pack's 2027 row. The office is always the one the 2027 row describes (mayor; town or township supervisor; village president).
- `chosen_by_now`, `chosen_by_source`: `council` (with `_yearly` where the text says so), `direct` or empty, as the city's article of December 2026 states it (`wp:` revision). It describes the present, not the historical day; empty = no clear statement found.
- `how`: `definite` (dates of at least one source enclose the day), `combined` (year-precise dates of agreeing sources enclose it together), `only_possible` (year-precise dates, the neighbour in office is documented on the other side of the day), `changeover` (grade `d`: predecessor and successor share the start year; every documented changeover of the city both before and after that year falls on the same side of 21 January), `snapshot` (only dated article revisions), `corrected` (decided by hand, list in `corrections.py`; the source is named in the row).
- `n_sources` counts kinds of source, `sources` lists them: `WL` mayor list (list page, navbox or list inside the city article), `BIO` infobox of the person's article, `ART` dated sentence, succession box or city article, `EL` two consecutive election articles (winner of one = incumbent at the next), `WD` Wikidata P6/P39, `SNAP` infobox of the city article in the revision online on the start day, repeated by a second, later revision (both ids and dates in the row), `P27` the pack's own 2027 row (never counted as a second source). `Page@revision` identifies the Wikipedia revision.
- `flags` of `u` rows: `ambiguous_dates`, `unverified` with the reason (`article_not_confirmed=...`, `open_wikidata_claim_only`, `long_wikidata_claim_only`); `sources` then names the pages that disagree. Flags of `held` rows: {', '.join(f'`{k}` {v}' for k,v in sorted(flg.items()))}.

## Sources
| id | source | grade | licence |
|---|---|---|---|
| WL, BIO, ART, EL, SNAP | Wikipedia (en), revisions as named in each row, fetched 2026-12-31 through `en.wikipedia.org/w/api.php` | t | CC BY-SA 4.0 (facts only) |
| WD | Wikidata: P6 of the city, P39 of the persons, P102 party; `query.wikidata.org`, 2026-12-31 | t | CC0 1.0 |
| base | `stage/local-officials/_universe_step1.csv`, `_wd_base.json`, `cities_50k_mayors.csv` (place, Wikidata id and article of each city; 2027 row) and the pack through `src/usa/data.ts` (read only) | - | - |

"Two sources" means two different kinds of record. They are not independent in the strict sense: list pages, biographies and Wikidata are written by overlapping communities and often cite the same press reports. No official source is in the table.

## Method
1. `s00` exports the pack's places and persons. `s01`, `s03`, `s08` fetch lists of mayors (categories by state plus title patterns) and city articles; `s02` Wikidata statements with date precision; `s04`, `s09`, `s12` the lead sections of the mayors' articles (category members, sitelinks, links in the lists, full-text search); `s11` election articles 1996-2025; `s13`, `s15` dated revisions of city articles (A = online on the start day, B = 30, C = 130, D = 400 days later); one part of the C revisions was downloaded by the verifier and is kept as infobox lines (`raw/hist2/mayors/later_verifier.json`).
2. `s05`, `s06`, `s10`, `s14` turn them into dated terms (tables with merged cells, bullets, navboxes, infoboxes, sentences).
3. `s07` clusters the names of a city into persons (article, Wikidata id, or surname plus compatible given name), reads each source for the day (start <= d0 < end), and counts agreeing sources. 1 January in Wikidata is read as "year only". An open-ended Wikidata or infobox statement proves nothing after 400 days unless the person still holds the office in the pack's 2027 row. A year-only handover in the start year itself is left `u` unless another source settles it.
4. Rules for dated articles (`s16`): A must name the person and a different later revision must repeat the name; if B or C name somebody else the cell stays `u`, unless a dated source shows that the successor started after the start day; a stated term end before the start day rejects the name unless a later revision gives a new term. A dated list beats an article. Where the council chooses the mayor, and in all California cities, a Wikidata statement without an end, or over more than two and a half years, is not accepted as the only support. Start dates of the 2027 row carry no more precision than the Wikidata statement behind them.
5. `corrections.py` holds the cells decided by hand, each with its page revision.
6. Conflicts: most kinds of source win; on a tie a dated statement beats an open or year-only one, then WL, BIO, ART, EL, WD, SNAP. Both values are kept in `conflicts.csv`.
Rebuild offline: `hist2/scripts/mayors/run.sh`, which also runs `s20_check.py`, this README and `s22_cross.py` (keys across the hist2 tables).

## Coverage
| day | class | expected | two | one | missing | of the one-source cells snapshot only |
|---|---|---|---|---|---|---|
"""+''.join(f"| {v['day']} | {v['size_class']} | {v['expected']} | {v['two_sources']} | {v['one_source']} | {v['missing']} | {v['snapshot_only']} |\n" for v in V)+f"""
Missing cells by day: {dict(u)}. Of these, {sum(r['flags']!='' for r in R if r['status']=='u')} have known candidates in `ambiguous.csv`.
Dated article revisions read: {len(snapall)} (B) + {sum(len(json.load(open(TMP+f'/snaps_{w}.json'))) for w in 'acd')} (A, C, D). Cells with a confirmed article: {len(OK)}; rejected: {len(J)} ({', '.join(f'{k} {v}' for k,v in sorted(why.items()))}).

## Checks
- Verification round (seed 20270131): 88 sampled cells with dated sources against the city article: 81 agreed, 1 wrong (corrected), 2 where the dated list supports the table, 4 without a usable name. Of the 35 wrong cells listed by the verifier 22 now carry a documented holder and 13 are `u`; of the 82 article cells contradicted by a later revision 68 are `u`, 10 carry another holder and 4 keep the name (two spelling or empty-field cases, two handovers documented after the start day). The +30-day articles alone are no longer a source for any cell. Three `corrected` rows of grade `d` (Middletown NJ 2009, Vineland NJ and Howell NJ 2017) read a stated term back from an article of July; they are the only ones without a source dated by the start day that names the holder, apart from lists and biographies.
"""+"""- `s20_check.py`: no duplicate day and place, no `since` after the start day, every `pack` key exists in the pack, no person under two keys in one city, no key in two cities, no start day finer than its source, no article dated after the start day as the only support. `s22_cross.py`: no QID with two keys and no key with two QIDs in officers, mayors and committee leaders.
- Hindsight: only terms that include the start day are staged; the names in `ambiguous.csv` include people who took office later in the start year and must not be seated from it.

## Gaps
- 2001 has no dated article revisions (the encyclopedia had just started), so smaller places are thin.
- The pack's places include about 60 townships (Illinois, Indiana) and New York towns; sources rarely list their supervisors.
- City sites were not tried (brief). Sources of official grade would be the cities' own lists.
- One-source cells resting on a list or a biography below the 150 largest places were not compared with dated articles.
- `u` cells with `another_name_within_130_days`: probably a handover shortly before or after the start day (often December in California, spring elsewhere); the row names all candidates, none is proved for the day.
- `since` is missing for the holders proved only by a dated article; term limits cannot be derived for them. It is not to be guessed from the next lower start day.
- An article that nobody updated for more than 130 days passes the two-revision test, so `snapshot` rows remain the weakest `held` rows, above all where `chosen_by_now` is `council` or in California (example found by hand: Laguna Niguel 2017 and 2021, now `u`).
- `vacant_in_dated_article` (status `u`): the article of the following month calls the office vacant; whether it was vacant on the start day itself is not proved.
- Client name: every request, also to Wikimedia hosts, carried `GPS-data-builder/2.0 (open-source political simulation; data tool)`, except two test requests at the start that carried the string of `wikidata.mjs`; the string with the project address was not used further, to keep account names out of request headers.
"""
open(O+'README.md','w').write(t); print(len(t),ctl,len(left))
