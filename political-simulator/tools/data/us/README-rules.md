# `data/usa/rules.json` – intézményi és választási szabályok (gazda: `rules`)

Építő: `tools/data/us/build-rules.mjs` · olvasó és kulcskatalógus: `src/usa/pack-rules.ts` · teszt: `tests/usa-data-rules.test.ts` ·
méret: **90 691 bájt** (keret: 150 000) · állapotnap: 2026-12-30.

```
node tools/data/us/build-rules.mjs          # ≈0,4 másodperc; kétszer futtatva bájtra azonos kimenet
node --test tests/usa-data-rules.test.ts    # 13 teszt
node_modules/.bin/tsc --noEmit
```

Bemenetek (hálózat nélkül): a `codec.mjs` `STAGE` könyvtára (`US_STAGE` felülírja) és a 2025–2026-os kutatási jegyzetek a `tools/data/us/research`
könyvtárból (`US_RESEARCH` felülírja). Nyers fájlt az építő nem olvas. Minden ellenőrzés `must`: ha bármelyik megbukik, a fájl nem íródik ki.

| előkészített fájl | mire való |
|---|---|
| `spine.json` | a közös egységsorrend (56 egység, FIPS-sorrend) |
| `state-rules-government/state_rules.json` | kormányzati szabályok egységenként (93 kulcs, 4 352 cella, bizonyítási szinttel és évjárattal) |
| `state-rules-government/bos2021/bos2021_state_rules.json`, `bos2021_rows.json`, `bos2021_footnotes.json` | a Book of the States 2021 tábláinak sorai és lábjegyzetei: az építő innen kódolja azt, amit az összevont tábla csak lábjegyzetjellel jelöl |
| `state-rules-government/dated_fixes.csv` | dátumozott korábbi értékek (57 sor): kamarai létszámok, törvényhozási cikluskorlátok, tagállami tisztségek (`README-fixes.md`) |
| `state-rules-elections/state_election_rules.json` | választási szabályok (51 egység × 31 tétel, változáslistákkal) |
| `state-rules-elections/fec_primary_dates_2012_2026.csv` | az FEC előválasztási naptárai (670 sor) |
| `state-rules-elections/pres_nominating_contests_wikipedia.csv` | elnökjelölő versenyek 2012–2024 (364 sor) |
| `local-officials/state_local_rules.csv` | helyi szabályok (51 sor, 39 oszlop, cellánkénti bizonyítással) |
| `executive-courts-ec/institutional_rules.json` | az 52 szövetségi szabály (hivatkozással és a megnyitott szöveg jelzésével) |
| `executive-courts-ec/ec_elections.json`, `electors_by_state.json`, `justices.json`, `funding_gaps_crs_summary.json` | az elektori testület választásonkénti adatai, az elektorok száma, a bírák kinevezése (a 2017-es szabályváltás hónapjához), a finanszírozási szünetek |
| `executive-courts-ec/vetoes_by_president.csv`, `cloture_by_congress.csv`, `impeachment_trials.csv`, `shutdowns_wikipedia.csv`, `debt_limit_history.csv` | szövetségi számsorok |
| `congress/terms.csv` | a Ház szavazati jog nélküli tagjainak ciklusai (csak a `house.deleg` és az MP `status.cong` történetéhez) |
| `research/facts-states-2026.md`, `facts-federal-2026.md`, `facts-states-2026.ballot-measures-2026.csv`, `facts-states-2026.redistricting.csv` | 2025–2026-os változások, népszavazások, új térképek |

## 1. A fájl felépítése

Egyetlen tömör JSON. A hosszú oszlopok a közös kódolók (`encInts`, `encStrs`) szerint állnak, a rövidek sima tömbök vagy soronként egy karakteres
szövegek. Egységsorrend: a közös gerinc 56 egysége (`st.u` megismétli a postai kódokat, a teszt a gerinchez méri).

| tábla | tartalom | sorok | bájt |
|---|---|---|---:|
| `meta` | változat, állapotnap, 73 forrás, 257 státuszkulcs, 6 megjegyzés | | 23 663 |
| `st` | tagállami cellák kulcsonként 56 egységre: `keys`, `t` (típus), `dom` (értékkészlet), `v` (értékek), `p` (bizonyítási betűk), `s` (forráscsoport-index) | 139 kulcs × 56 = 7 784 cella | 39 831 |
| `ss` | forráscsoportok: `[évjárat, forrásindex…]` | 140 | 1 463 |
| `ch` | tagállami változáslista (korábbi értékek): kulcs, egység, kezdet, vég, érték, betű, forráscsoport | 255 | 4 443 |
| `fed` | szövetségi cellák: `keys`, `t`, `dom`, `v`, `p`, `s`, `r` (az értéket igazoló szövetségi szabályok azonosítói) | 66 kulcs | 2 497 |
| `fch` | szövetségi változáslista | 14 | 375 |
| `ir` | az 52 előkészített szövetségi szabály: azonosító, témakör, jogszabályhely, megnyitott-e az elsődleges szöveg, forrás | 52 | 3 176 |
| `succ` | az elnöki utódlás sorrendje tisztségkódokkal | 18 | 117 |
| `nom` | elnökjelölő versenyek 2012–2024: év, párt, egység, nap, fajta, részvételi kör, küldöttek, elosztási kódok, küszöb | 364 | 5 569 |
| `fecp` | FEC: elnöki előválasztás és jelölőgyűlés napja pártonként, 2012, 2016, 2020, 2024 | 4 év × 56 × 2 párt | 1 947 |
| `fecc` | FEC: kongresszusi előválasztás és pótválasztás napja, 2012–2026; `x`: további dátumok hatókörrel | 8 év × 56, + 5 | 2 076 |
| `debt` | az adósságplafon törvényei (OMB 7.3. tábla): elfogadás, hatály, összeg milliárd dollárban, felfüggesztés vége | 124 | 1 393 |
| `gaps`, `shut` | finanszírozási szünetek 1996 óta (CRS); leállások 1980 óta (Wikipedia) | 8; 13 | 215; 254 |
| `veto`, `clot`, `imp` | vétók elnökönként 1789–2026; vitalezárási indítványok kongresszusonként (65.–119.); szenátusi vádeljárások | 47; 55; 22 | 605; 371; 147 |
| `maps`, `mapTry` | a 2025–2026-ban újrarajzolt kongresszusi térképek (9 állam); meghiúsult vagy függő kísérletek | 9; 10 | 196; 89 |
| `bm` | a 2026-os intézményi tárgyú tagállami népszavazások eredménye, a megváltoztatott szabálykulccsal | 53 | 2 115 |

A csomag szöveget csak nevekben és kódokban tartalmaz (források címe, szabályazonosítók, jogszabályhelyek, a népszavazási kérdések megnevezése);
forrásból átvett leíró szöveg nincs benne. A lábjegyzetek és a források megjegyzései az előkészített táblákban maradnak.

## 2. Források (`meta.sources`)

| azonosító | kiadó | cím | fajta | licenc |
|---|---|---|---|---|
| `bos21` | The Council of State Governments | [The Book of the States 2021 (vol. 53)](https://www.nga.org/wp-content/uploads/2022/10/CSG-book-of-the-states-2021.pdf) | official | csak tények, szöveg nélkül |
| `nga26` | National Governors Association | [Governors Roster (PDF) and Gubernatorial Elections page](https://www.nga.org/governors/elections/) | official | csak tények, szöveg nélkül |
| `stc25` | U.S. Census Bureau | [Annual Survey of State Government Tax Collections, FY2025](https://www2.census.gov/programs-surveys/stc/) | official | közkincs (szövetségi kormányzati mű) |
| `asfin` | U.S. Census Bureau | [Annual Survey of State Government Finances, technical documentation 2024](https://www2.census.gov/programs-surveys/state/) | official | közkincs (szövetségi kormányzati mű) |
| `tiger26` | U.S. Census Bureau | [TIGER/Gazetteer 2026 state legislative districts (district counts)](https://www2.census.gov/geo/tiger/) | official | közkincs (szövetségi kormányzati mű) |
| `osmeta` | Open States / Plural Policy | [Open States metadata (openstates-core)](https://raw.githubusercontent.com/openstates/openstates-core/) | tertiary | MIT |
| `wpcmp` | Wikipedia | [Comparison of U.S. state and territory governments](https://en.wikipedia.org/w/index.php?oldid=1388590579) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wptl` | Wikipedia | [Term limits in the United States](https://en.wikipedia.org/w/index.php?oldid=1393114582) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wsG` | keresési összefoglalók (KFF, CBPP, Tax Foundation, Ballotpedia, tagállami oldalak) | state-rules-government: web search log | tertiary | csak tények, szöveg nélkül |
| `nara-allocation` | National Archives (NARA) | [Electoral College: allocation](https://www.archives.gov/electoral-college/allocation) | official | közkincs (szövetségi kormányzati mű) |
| `fec-pdates` | Federal Election Commission | [Presidential and congressional primary dates 2012–2026](https://www.fec.gov/resources/cms-content/documents/) | official | közkincs (szövetségi kormányzati mű) |
| `crs-IF11907` | Congressional Research Service | [In Focus IF11907 v5 (16 Jul 2024)](https://api.congress.gov/v3/crsreport/IF11907) | official | közkincs (szövetségi kormányzati mű) |
| `crs-IN11053` | Congressional Research Service | [CRS Insight IN11053 v7 (4 Mar 2026)](https://api.congress.gov/v3/crsreport/IN11053) | official | közkincs (szövetségi kormányzati mű) |
| `crs-IF13082` | Congressional Research Service | [CRS In Focus IF13082 v5 (23 Dec 2026)](https://api.congress.gov/v3/crsreport/IF13082) | official | közkincs (szövetségi kormányzati mű) |
| `crs-IF11477` | Congressional Research Service | [CRS In Focus IF11477 v5 (10 Jul 2026)](https://api.congress.gov/v3/crsreport/IF11477) | official | közkincs (szövetségi kormányzati mű) |
| `wp17` | Wikipedia | [United States Electoral College](https://en.wikipedia.org/w/index.php?oldid=1393955719) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wp08` | Wikipedia | [National Popular Vote Interstate Compact](https://en.wikipedia.org/w/index.php?oldid=1393993194) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wp10` | Wikipedia | [Open primaries in the United States](https://en.wikipedia.org/w/index.php?oldid=1390545103) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wp11` | Wikipedia | [Primary election](https://en.wikipedia.org/w/index.php?oldid=1383751060) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wp16` | Wikipedia | [Two-round system](https://en.wikipedia.org/w/index.php?oldid=1389419000) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wp03` | Wikipedia | [Blanket primary](https://en.wikipedia.org/w/index.php?oldid=1389351132) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wp12` | Wikipedia | [Ranked-choice voting in the United States](https://en.wikipedia.org/w/index.php?oldid=1393111106) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wp04` | Wikipedia | [Election recount](https://en.wikipedia.org/w/index.php?oldid=1389030873) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wp07` | Wikipedia | [Legislative vacancy (United States)](https://en.wikipedia.org/w/index.php?oldid=1393927403) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wp18` | Wikipedia | [United States Senate](https://en.wikipedia.org/w/index.php?oldid=1392192109) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wp13` | Wikipedia | [Redistricting commission](https://en.wikipedia.org/w/index.php?oldid=1393009781) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wp01` | Wikipedia | [2025–2026 United States redistricting](https://en.wikipedia.org/w/index.php?oldid=1392866746) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wp02` | Wikipedia | [2026 United States ballot measures](https://en.wikipedia.org/w/index.php?oldid=1393375665) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wp06` | Wikipedia | [Initiatives and referendums in the United States](https://en.wikipedia.org/w/index.php?oldid=1390545054) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wp21` | Wikipedia | [Voter registration in the United States](https://en.wikipedia.org/w/index.php?oldid=1388659482) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wp20` | Wikipedia | [Voter identification laws in the United States](https://en.wikipedia.org/w/index.php?oldid=1392676183) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wp09` | Wikipedia | [Off-year election](https://en.wikipedia.org/w/index.php?oldid=1389606264) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wp14` | Wikipedia | [Retention election](https://en.wikipedia.org/w/index.php?oldid=1355141997) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wp19` | Wikipedia | [United States presidential primary](https://en.wikipedia.org/w/index.php?oldid=1387242952) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wp15` | Wikipedia | [Superdelegate](https://en.wikipedia.org/w/index.php?oldid=1388634693) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wsE` | keresési összefoglalók (NCSL, Ballotpedia, tagállami hivatalok) | state-rules-elections: web search notes 2026-12-30 | tertiary | csak tények, szöveg nélkül |
| `isd12` | U.S. Census Bureau | [Individual State Descriptions: 2012 (G12-CG-ISD)](https://www2.census.gov/govs/cog/2012isd.pdf) | official | közkincs (szövetségi kormányzati mű) |
| `cog92` | U.S. Census Bureau | [1992 Census of Governments, Vol. 1 No. 2, Popularly Elected Officials, Appendix A](https://www2.census.gov/programs-surveys/apes/tables/gc92-1-2.pdf) | official | közkincs (szövetségi kormányzati mű) |
| `wpSh` | Wikipedia | [Sheriff (United States)](https://en.wikipedia.org/w/index.php?oldid=1391909666) (letöltve: 2026-12-16) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wpDa` | Wikipedia | [District attorney](https://en.wikipedia.org/w/index.php?oldid=1385003200) (letöltve: 2026-11-11) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wpCe` | Wikipedia | [County executive](https://en.wikipedia.org/w/index.php?oldid=1391713648) (letöltve: 2026-12-15) | tertiary | CC BY-SA 4.0 (csak tények) |
| `const` | National Archives (NARA) | [Constitution of the United States: transcription](https://www.archives.gov/founding-docs/constitution-transcript) | official | közkincs (szövetségi kormányzati mű) |
| `amend` | National Archives (NARA) | [Constitution: Amendments 11–27](https://www.archives.gov/founding-docs/amendments-11-27) | official | közkincs (szövetségi kormányzati mű) |
| `usc3` | National Archives (NARA) | [Electoral College provisions: 3 U.S.C. ch. 1 as amended by the Electoral Count Reform Act of 2022](https://www.archives.gov/electoral-college/provisions) | official | közkincs (szövetségi kormányzati mű) |
| `naraEC` | National Archives (NARA) | [Electoral College: allocation, electors](https://www.archives.gov/electoral-college/allocation) | official | közkincs (szövetségi kormányzati mű) |
| `senate` | U.S. Senate | [Powers and procedures pages; veto, cloture and impeachment counts](https://www.senate.gov/about/powers-procedures.htm) | official | közkincs (szövetségi kormányzati mű) |
| `crsGap` | Congressional Research Service | [RS20348 Federal Funding Gaps: A Brief Overview, v49 (2026-05-26), summary](https://api.congress.gov/v3/crsreport/RS20348) | official | közkincs (szövetségi kormányzati mű) |
| `omb27` | Office of Management and Budget | [Historical Tables FY2027: introduction and Table 7.3 (statutory debt limits)](https://www.whitehouse.gov/omb/information-resources/budget/historical-tables/) | official | közkincs (szövetségi kormányzati mű) |
| `cen20` | U.S. Census Bureau | [2020 Census apportionment table](https://www2.census.gov/programs-surveys/decennial/2020/data/apportionment/) | official | közkincs (szövetségi kormányzati mű) |
| `cl` | unitedstates/congress-legislators | [legislators-current, legislators-historical (YAML): terms of the non-voting members of the House](https://github.com/unitedstates/congress-legislators) | academic | CC0-1.0 |
| `scotus` | Supreme Court of the United States | [Members of the Court](https://www.supremecourt.gov/about/members_text.aspx) | official | közkincs (szövetségi kormányzati mű) |
| `wpShut` | Wikipedia | [Government shutdowns in the United States](https://en.wikipedia.org/w/index.php?oldid=1393098669) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wpNom` | Wikipedia | [Democratic and Republican Party presidential primaries 2012–2024 (7 pages)](https://en.wikipedia.org/wiki/United_States_presidential_primary) | tertiary | CC BY-SA 4.0 (csak tények) |
| `rs26` | GPS kutatási jegyzet (Wikipedia, Ballotpedia, AP, NCSL alapján) | [facts-states-2026, facts-federal-2026: 2025–2026 changes](https://en.wikipedia.org/wiki/2026_United_States_ballot_measures) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wpARGA` | Wikipedia | [Arkansas General Assembly](https://en.wikipedia.org/w/index.php?oldid=1391436605) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wpSDL` | Wikipedia | [South Dakota Legislature](https://en.wikipedia.org/w/index.php?oldid=1388752279) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wpNDS` | Wikipedia | [North Dakota Senate](https://en.wikipedia.org/w/index.php?oldid=1389445713) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wpNYS` | Wikipedia | [New York State Senate](https://en.wikipedia.org/w/index.php?oldid=1392710105) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wpORSPI` | Wikipedia | [Oregon Superintendent of Public Instruction](https://en.wikipedia.org/w/index.php?oldid=1390213502) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wpMPAG` | Wikipedia | [Attorney General of the Northern Mariana Islands](https://en.wikipedia.org/w/index.php?oldid=1373633988) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wpMS20` | Wikipedia | [2020 Mississippi elections](https://en.wikipedia.org/w/index.php?oldid=1385026928) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wsF` | keresési összefoglalók (Ballotpedia, NCSL, Justia, tagállami oldalak) | pack-fixes: web search notes 2026-12-30 | tertiary | csak tények, szöveg nélkül |
| `wpFLA8` | Wikipedia | [1998 Florida Amendment 8](https://en.wikipedia.org/w/index.php?oldid=1386375971) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wpFLDOE` | Wikipedia | [Florida Department of Education](https://en.wikipedia.org/w/index.php?oldid=1377843862) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wpFLCFO` | Wikipedia | [Chief Financial Officer of Florida](https://en.wikipedia.org/w/index.php?oldid=1390154614) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wpMNT` | Wikipedia | [Minnesota State Treasurer](https://en.wikipedia.org/w/index.php?oldid=1375782148) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wpMNA2` | Wikipedia | [1998 Minnesota Amendment 2](https://en.wikipedia.org/w/index.php?oldid=1382551126) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wpGUAG` | Wikipedia | [Attorney General of Guam](https://en.wikipedia.org/w/index.php?oldid=1383625652) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wpGUM` | Wikipedia | [Douglas Moylan](https://en.wikipedia.org/w/index.php?oldid=1386399068) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wpDCAG` | Wikipedia | [Attorney General for the District of Columbia](https://en.wikipedia.org/w/index.php?oldid=1373621505) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wpNJLG` | Wikipedia | [Lieutenant Governor of New Jersey](https://en.wikipedia.org/w/index.php?oldid=1386843485) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wpINSPI` | Wikipedia | [Indiana Superintendent of Public Instruction](https://en.wikipedia.org/w/index.php?oldid=1390889553) | tertiary | CC BY-SA 4.0 (csak tények) |
| `wsH` | keresési összefoglalók (Florida alkotmánya, legiscan, Ballotpedia News, Chalkbeat) | hist-offices: web search notes 2026-12-31 | tertiary | csak tények, szöveg nélkül |

- A `kind` értékei: `official`, `academic` (`cl`, mint a szövetségi személycsomagban) és `tertiary`. **Besorolási döntés:** a Book of the States 2021 (`bos21`, a tagállami
  kormányok tanácsának kiadványa, tagállami hivatalok felméréseiből) és az NGA kormányzói adatai (`nga26`) `official` besorolást kaptak; a Wikipedia,
  az Open States metaadatai, a keresési összefoglalók és a kutatási jegyzet `tertiary`.
- A `wsG`, a `wsE`, a `wsF` és a `wsH` forrásnak nincs URL-je: a felderítők keresési összefoglalói (NCSL, Ballotpedia, tagállami hivatalok oldalai nem voltak megnyithatók),
  az ezekre támaszkodó cellák betűje legfeljebb `c`.
- Három helyi tárgyú Wikipedia-oldal letöltési napja korábbi (2026-11-11 … 2026-12-16), a többi forrásé 2026-12-30.
- Licenc: a szövetségi kormányzati művek közkincsek; a Book of the States, az NGA és a Wikipedia anyagából csak tények kerültek a csomagba, szöveg nem.

## 3. Bizonyítási betű, állapot, évjárat

Minden cellának bizonyítási betűje és forráscsoportja van (`st.p`, `st.s`, illetve `fed.p`, `fed.s`):

| betű | jelentés | az olvasó `status` mezője | megjelenítés |
|---|---|---|---|
| `o` | megnyitott hivatalos vagy elsődleges forrásból kódolt érték | `doc` | dokumentált |
| `c` | másodlagos vagy harmadlagos forrás erősíti meg (Wikipedia rögzített változata, Open States, keresési összefoglaló, kutatási jegyzet) | `doc` | dokumentált, a forrás fajtájával |
| `u` | nem igazolt (a felderítő háttértudása; a forrás nem volt megnyitható) | `est` | modellfeltevés, soha nem dokumentált szabály |
| `-` | nincs dokumentált adat | `none` | „nincs dokumentált adat”; az érték helyén a katalógus alapértéke áll, modellfeltevésként |
| `n` | a kulcs az egységben nem értelmezhető (például alsóházi kulcs egykamarás törvényhozásnál) | `na` | nem értelmezhető |

- Az előkészített táblák szintjei így képződnek le: `opened` → `o`, ha a cella **első** forrása (amelyik az értéket kimondja) hivatalos, különben `c`; az ellenőrzésre használt további források nem javítják a betűt
  (például a `prim.runoff` küszöbe a Wikipédiából való, a FEC csak a pótválasztás napjait közli); `confirmed` → `c`; `unverified` → `u`.
- A `ruleGrade()` a motor minőségbetűit adja, szintén az első forrás szerint: `o` megnyitott kormányzati forrás; `c` megerősített kormányzati forrás, vagy gondozott gyűjtemény (CSG, NGA, congress-legislators);
  `t` harmadlagos; `u` nem igazolt. A közös olvasó (`ruleCell`) ugyanezt a függvényt használja.
  A mai tagállami cellák megoszlása: o 1 269, c 3 736, t 1 338, u 369; a szövetségieké: o 46, c 5, t 11, u 4.
- **Évjárat** (`asOf`, a forráscsoport első eleme): az az év, amelynek állapotát a forrás rögzíti. A kormányzati cellák többsége 2021-es (Book of the States 2021);
  amit későbbi forrás megerősített vagy módosított, az 2026-os. A helyi szabályok évjárata 1992 (a választott tisztségek népszámlálása) és 2012 (megyei testületek,
  iskolaszékek). Az alkotmány szövegéből kódolt cellák évjárata 1992 (a 27. kiegészítés ratifikálásának éve). Az `ec.size`, az `ec.maj` és a `pres.term`
  évjárata az az első választás, amelytől a NARA választásonkénti táblái megszakítás nélkül a mai értéket mutatják (1964, 1964, 1796).
  Arizona `gov.lg` és `gov.succ` cellájának évjárata 2027 (az első kormányzóhelyettest 2026. november 3-án választották, 2027 januárjában lép hivatalba).
- `meta.status`: kulcsonként `doc` (minden kitöltött cella `o` vagy `c`), `est` (minden kitöltött cella `u`), `mixed`. A státuszkulcsok alakja: `st.<kulcs>`,
  `fed.<kulcs>`, `ch.v`, `fch.v`, a többi táblánál `<tábla>.<oszlop>` vagy a tábla neve. Teljesen nem igazolt kulcsok: `veto.amend`, `budget.bal`, `leg.vac`,
  `sb.part`, `muni.part`, `muni.time`; szövetségi: `house.size.act`, `reconcile`, `budget.due`, `scotus.quorum`.

## 4. Tagállami kulcskatalógus (`RULE_KEYS`, 139 kulcs)

A kódok magyar feliratai a katalógusban állnak (`RULE_KEYS[kulcs].dom`); a táblázat csak a kódokat sorolja fel. Típusok: szám (`n`), igen/nem (`b`: 1/0),
felsorolás (`e`), szabad kód (`x`: évszám, hónap–nap, körzetszerkezet). Az **alapérték** az 50 tagállam leggyakoribb értéke: ez áll a cella helyén, ha nincs
dokumentált adat. Oszlopok: `o`, `c`, `u` a kitöltött cellák száma betűnként, `–` adat nélkül, `n` nem értelmezhető (összesen 56); „vált.” a változáslista
sorainak száma. Összesen 6 713 kitöltött cella (o 4 997, c 1 348, u 368), 653 adat nélkül, 418 nem értelmezhető.

| kulcs | megnevezés | értékek | alap | o | c | u | – | n | évjárat | vált. |
|---|---|---|---|---:|---:|---:|---:|---:|---|---:|
| **Jogállás** | | | | | | | | | | |
| `status` | Jogállás | `s` `d` `t` | `s` | 56 | 0 | 0 | 0 | 0 | 2026 |  |
| `status.cong` | Képviselet a Kongresszusban | `0` `v` `d` `r` | `v` | 50 | 0 | 6 | 0 | 0 | 1992, 2026 | 1 |
| `status.pres` | Elektorokat állít az elnökválasztáson | `1` `0` | `1` | 51 | 0 | 5 | 0 | 0 | 1992, 2026 |  |
| **Kormányzó** | | | | | | | | | | |
| `gov.title` | A végrehajtó hatalom vezetője | `g` `m` | `g` | 56 | 0 | 0 | 0 | 0 | 2021, 2026 |  |
| `gov.term` | A kormányzó hivatali ideje | szám (év) | `4` | 55 | 0 | 1 | 0 | 0 | 2021, 2026 |  |
| `gov.limit` | A kormányzó újraválaszthatósága | `0` `1c` `2c` `2a` `2in12` `2in16` `2u` | `2c` | 55 | 1 | 0 | 0 | 0 | 2021, 2026 | 3 |
| `gov.cycle` | A kormányzóválasztás éve | `m` `p` `ob` `oa` `e2` | `m` | 55 | 0 | 1 | 0 | 0 | 2021, 2026 |  |
| `gov.lg` | Van kormányzóhelyettes | `1` `0` | `1` | 54 | 1 | 0 | 1 | 0 | 2021, 2027 | 2 |
| `gov.lg.elect` | A kormányzóhelyettes megválasztása | `j` `s` `x` `n` | `j` | 52 | 3 | 0 | 1 | 0 | 2021, 2026 | 3 |
| `gov.succ` | A kormányzó első utódja | `lg` `ps` `ss` `sp` | `lg` | 54 | 1 | 0 | 1 | 0 | 2021, 2027 | 2 |
| `gov.budget` | A kormányzó szerepe a költségvetés előkészítésében | `f` `s` | `f` | 55 | 0 | 0 | 1 | 0 | 2021 |  |
| **Vétó** | | | | | | | | | | |
| `veto.item` | Tételes vétó | `1` `0` | `1` | 55 | 0 | 0 | 1 | 0 | 2021 |  |
| `veto.item.amt` | Tételes vétó az előirányzati törvények összegeire | `1` `0` | `1` | 55 | 0 | 0 | 1 | 0 | 2021 |  |
| `veto.item.lang` | Tételes vétó az előirányzati törvények szövegére | `1` `0` | `0` | 52 | 0 | 0 | 4 | 0 | 2021 |  |
| `veto.amend` | Módosító javaslattal visszaküldhető törvény (módosító vétó) | `1` `0` | `0` | 0 | 0 | 7 | 49 | 0 | 2026 |  |
| `veto.days` | A kormányzó határideje az ülésszak alatt | szám (nap) | `10` | 55 | 0 | 0 | 1 | 0 | 2021 |  |
| `veto.days.adj` | Határidő az ülésszak után (lejártával a javaslat aláírás nélkül törvény lesz) | szám (nap) | `10` | 41 | 0 | 0 | 15 | 0 | 2021 |  |
| `veto.pocket` | Zsebvétó (az ülésszak után aláírás nélkül elhal a javaslat) | `1` `0` | `0` | 48 | 1 | 0 | 7 | 0 | 2021, 2026 | 1 |
| `veto.pocket.days` | A zsebvétó határideje az ülésszak után | szám (nap) | `10` | 13 | 0 | 0 | 7 | 36 | 2021 | 1 |
| `veto.override` | A vétó felülbírálásához szükséges többség mindkét házban | `1/2` `3/5` `2/3` `3/4` | `2/3` | 55 | 0 | 0 | 1 | 0 | 2021 |  |
| `veto.override.base` | A felülbírálási többség alapja | `e` `p` | `e` | 55 | 0 | 0 | 1 | 0 | 2021 |  |
| **Törvényhozás** | | | | | | | | | | |
| `leg.name` | A törvényhozás neve | `l` `ga` `gc` `la` `c` | `l` | 4 | 52 | 0 | 0 | 0 | 2026 |  |
| `leg.u.name` | A felsőház neve | `s` `l` `c` | `s` | 56 | 0 | 0 | 0 | 0 | 2021 |  |
| `leg.l.name` | Az alsóház neve | `h` `a` `d` `ga` | `h` | 52 | 0 | 0 | 0 | 4 | 2021 |  |
| `leg.uni` | Egykamarás törvényhozás | `1` `0` | `0` | 56 | 0 | 0 | 0 | 0 | 2021 |  |
| `leg.np` | Pártjelölés nélkül választott törvényhozás | `1` `0` | `0` | 56 | 0 | 0 | 0 | 0 | 2021 |  |
| `leg.u.seats` | A felsőház helyeinek száma | szám (hely) | `35` | 55 | 1 | 0 | 0 | 0 | 2021, 2026 | 5 |
| `leg.l.seats` | Az alsóház helyeinek száma | szám (hely) | `100` | 51 | 1 | 0 | 0 | 4 | 2021, 2026 | 3 |
| `leg.u.dist` | A felsőházi körzetek száma | szám (körzet) | `35` | 52 | 0 | 0 | 4 | 0 | 2026 | 5 |
| `leg.l.dist` | Az alsóházi körzetek száma | szám (körzet) | `100` | 50 | 0 | 0 | 2 | 4 | 2026 | 4 |
| `leg.u.term` | A felsőházi megbízatás hossza | szám (év) | `4` | 56 | 0 | 0 | 0 | 0 | 2021 |  |
| `leg.l.term` | Az alsóházi megbízatás hossza | szám (év) | `2` | 52 | 0 | 0 | 0 | 4 | 2021 |  |
| `leg.u.term2` | A felsőházban kétéves megbízatás is előfordul (a körzetek újrarajzolásához igazodva) | `1` `0` | `0` | 3 | 4 | 0 | 49 | 0 | 2021, 2026 |  |
| `leg.u.stagger` | A felsőházi választások rendje | `244` `h` `e2` `p` `m` `ob` `a244` `o244` | `h` | 54 | 0 | 2 | 0 | 0 | 2021, 2026 |  |
| `leg.l.stagger` | Az alsóházi választások rendje | `e2` `m` `ob` `o2` `h` `p` | `e2` | 52 | 0 | 0 | 0 | 4 | 2021 |  |
| `leg.limit.u` | Cikluskorlát a felsőházban | `0` `t2` `t3` `t4` `t6` `c2` `c3` `c4` `y12` `y16` | `0` | 0 | 50 | 0 | 6 | 0 | 2026 | 9 |
| `leg.limit.l` | Cikluskorlát az alsóházban | `0` `t2` `t3` `t4` `t6` `c2` `c3` `c4` `y12` `y16` | `0` | 0 | 49 | 0 | 3 | 4 | 2026 | 9 |
| `leg.limit.ret` | A törvényhozási cikluskorlát elérése után, kihagyással újra megválasztható (0 = a korlát egy életre szól) | `1` `0` | `1` | 0 | 16 | 0 | 6 | 34 | 2026 | 1 |
| `leg.session` | Az ülésszakok rendje | `a` `b` `o` | `a` | 56 | 0 | 0 | 0 | 0 | 2021 |  |
| `leg.sess.days` | A rendes ülésszak hosszának korlátja páratlan évben vagy általában (0 = nincs korlát) | szám (nap) | `0` | 47 | 0 | 0 | 9 | 0 | 2021 |  |
| `leg.sess.days2` | A rendes ülésszak hosszának korlátja páros évben, ha eltér | szám (nap) | `0` | 12 | 0 | 0 | 9 | 35 | 2021 |  |
| `leg.sess.unit` | Az ülésszakkorlát egysége | `c` `l` | `c` | 31 | 0 | 0 | 9 | 16 | 2021 |  |
| `leg.budget.vote` | A költségvetés elfogadásához szükséges többség | `1/2` `3/5` `2/3` `3/4` | `1/2` | 50 | 0 | 0 | 6 | 0 | 2021 |  |
| `leg.tax.super` | Minősített többség az adóemeléshez | `0` `1/2` `3/5` `2/3` `3/4` | `0` | 0 | 8 | 8 | 40 | 0 | 2026 | 1 |
| `leg.u.mmd` | A felsőházi körzetek szerkezete (körzetek száma x körzetenkénti helyek száma, szóközzel elválasztva; pl. 35x1 = 35 egyéni körzet) | kód | `–` | 47 | 5 | 0 | 4 | 0 | 2021, 2026 | 5 |
| `leg.l.mmd` | Az alsóházi körzetek szerkezete (körzetek száma x körzetenkénti helyek száma, szóközzel elválasztva; pl. 30x2 = 30 kétmandátumos körzet) | kód | `–` | 39 | 10 | 0 | 3 | 4 | 2021, 2026 | 4 |
| **Választott tagállami tisztségek** | | | | | | | | | | |
| `exec.ag` | A tagállami főügyész kiválasztása | `e` `l` `a` `x` | `e` | 54 | 2 | 0 | 0 | 0 | 2021, 2026 | 3 |
| `exec.sos` | Az államtitkár kiválasztása | `e` `l` `a` `x` | `e` | 55 | 0 | 0 | 1 | 0 | 2021 | 1 |
| `exec.treas` | A kincstárnok kiválasztása | `e` `l` `a` `x` | `e` | 55 | 0 | 0 | 1 | 0 | 2021 | 1 |
| `exec.aud` | A számvevő kiválasztása | `e` `l` `a` `x` | `e` | 55 | 0 | 0 | 1 | 0 | 2021 |  |
| `exec.comp` | A pénzügyi ellenőr kiválasztása | `e` `l` `a` `x` | `a` | 54 | 1 | 0 | 1 | 0 | 2021, 2026 | 1 |
| `exec.edu` | Az oktatási vezető kiválasztása | `e` `l` `a` `x` | `a` | 53 | 2 | 0 | 1 | 0 | 2021, 2026 | 3 |
| `exec.agri` | A mezőgazdasági biztos kiválasztása | `e` `l` `a` `x` | `a` | 55 | 0 | 0 | 1 | 0 | 2021 |  |
| `exec.ins` | A biztosítási biztos kiválasztása | `e` `l` `a` `x` | `a` | 55 | 0 | 0 | 1 | 0 | 2021 |  |
| `exec.labor` | A munkaügyi biztos kiválasztása | `e` `l` `a` `x` | `a` | 55 | 0 | 0 | 1 | 0 | 2021 |  |
| `exec.util` | A közműfelügyeleti bizottság kiválasztása | `e` `l` `a` `x` | `a` | 54 | 0 | 0 | 2 | 0 | 2021 |  |
| **Bíróságok** | | | | | | | | | | |
| `court.seats` | A tagállami legfelsőbb bíróság bíráinak száma | szám (fő) | `7` | 51 | 1 | 0 | 4 | 0 | 2021, 2026 |  |
| `court.crim` | A külön büntetőügyi legfelsőbb bíróság bíráinak száma (0 = nincs ilyen bíróság) | szám (fő) | `0` | 51 | 1 | 0 | 4 | 0 | 2021, 2026 |  |
| `court.term` | A legfelsőbb bírósági megbízatás hossza (0 = nincs meghatározott ciklus) | szám (év) | `6` | 52 | 0 | 0 | 4 | 0 | 2021 |  |
| `court.tenure` | A bírói megbízatás jellege | `t` `a` `l` `i` | `t` | 52 | 0 | 0 | 4 | 0 | 2021 |  |
| `court.sel` | A legfelsőbb bírósági bírák kiválasztása teljes ciklusra | `gn` `gnl` `gne` `gl` `ge` `gu` `np` `pe` `la` `re` `jn` `cs` | `gn` | 51 | 0 | 0 | 5 | 0 | 2021 |  |
| `court.ret` | A bírák megtartásának módja a ciklus végén | `gn` `gnl` `gne` `gl` `ge` `gu` `np` `pe` `la` `re` `jn` `cs` | `re` | 47 | 0 | 0 | 9 | 0 | 2021 |  |
| `court.vac` | A megüresedett bírói hely betöltése | `gn` `gnl` `gne` `gl` `ge` `gu` `np` `pe` `la` `re` `jn` `cs` | `gn` | 50 | 0 | 0 | 6 | 0 | 2021 |  |
| `court.basis` | A bírák választási alapja | `sw` `ds` `m` | `sw` | 52 | 0 | 0 | 4 | 0 | 2021 |  |
| `court.cj` | A főbíró kiválasztása | `c` `e` `s` `g` `j` `l` | `c` | 52 | 0 | 0 | 4 | 0 | 2021 |  |
| `court.retire` | Kötelező bírói nyugdíjkorhatár (0 = nincs) | szám (életév) | `0` | 0 | 44 | 6 | 6 | 0 | 2016, 2026 |  |
| `jud.ret` | Megtartó bírói szavazások | `0` `a` `b` | `0` | 0 | 51 | 0 | 5 | 0 | 2026 |  |
| `jud.ret.pct` | A megtartáshoz szükséges igen arány | szám (%) | `50` | 0 | 1 | 0 | 23 | 32 | 2026 |  |
| **Alkotmány és közvetlen demokrácia** | | | | | | | | | | |
| `const.year` | A hatályos alkotmány elfogadásának éve | szám | `0` | 52 | 1 | 0 | 3 | 0 | 2021, 2026 |  |
| `const.amends` | Az elfogadott alkotmánymódosítások száma | szám (db) | `0` | 53 | 0 | 0 | 3 | 0 | 2021 |  |
| `amend.vote` | A törvényhozás többsége alkotmánymódosítás javaslásához | `1/2` `3/5` `2/3` `3/4` `x` | `2/3` | 53 | 0 | 0 | 3 | 0 | 2021 |  |
| `amend.sessions` | Két egymást követő ülésszak szükséges a javaslathoz | `0` `1` `a` | `0` | 53 | 0 | 0 | 3 | 0 | 2021 |  |
| `amend.ratify` | Az alkotmánymódosítás megerősítése népszavazáson | `m` `e` `eg` `p55` `p60` `p67` `n` `me60` | `m` | 53 | 0 | 0 | 3 | 0 | 2021 |  |
| `init.con` | Alkotmánymódosító választói kezdeményezés | `0` `d` `i` `b` `o` | `0` | 53 | 2 | 0 | 1 | 0 | 2021, 2026 |  |
| `init.stat` | Törvényalkotó választói kezdeményezés | `0` `d` `i` `b` | `0` | 54 | 1 | 0 | 1 | 0 | 2021, 2026 |  |
| `ref.veto` | Elfogadott törvény ellen népszavazás kezdeményezhető | `1` `0` | `0` | 53 | 2 | 0 | 1 | 0 | 2021, 2026 |  |
| `ref.leg` | A törvényhozás népszavazásra bocsáthat törvényt | `1` `0` | `0` | 53 | 2 | 0 | 1 | 0 | 2021, 2026 |  |
| `ref.con` | A törvényhozás népszavazásra bocsáthat alkotmánymódosítást | `1` `0` | `1` | 0 | 51 | 0 | 5 | 0 | 2026 |  |
| `recall` | Tagállami tisztségviselők visszahívhatók | `1` `0` | `0` | 51 | 0 | 2 | 3 | 0 | 2021, 2026 |  |
| `conv` | Az alkotmány rendelkezik alkotmányozó gyűlésről | `1` `0` | `1` | 53 | 0 | 0 | 3 | 0 | 2021 |  |
| `conv.vote` | A törvényhozás többsége az alkotmányozó gyűlés összehívásához | `1/2` `3/5` `2/3` `3/4` | `2/3` | 40 | 0 | 0 | 16 | 0 | 2021 |  |
| `conv.pop` | Népszavazás az alkotmányozó gyűlés összehívásáról | `0` `m` `e` `p67` `me60` | `m` | 40 | 0 | 0 | 16 | 0 | 2021 |  |
| `conv.period` | Kötelező időszakos népszavazás az alkotmányozó gyűlésről (ennyi évente; 0 = nincs) | szám (év) | `0` | 53 | 0 | 0 | 3 | 0 | 2021 |  |
| `conv.q` | Az időszakos kérdés legutóbbi feltevésének éve | szám | `0` | 14 | 0 | 0 | 4 | 38 | 2021 |  |
| **Költségvetés és adók** | | | | | | | | | | |
| `fy.start` | A tagállami pénzügyi év kezdőhónapja | szám (hónap) | `7` | 51 | 0 | 0 | 5 | 0 | 2021, 2025 |  |
| `budget.cycle` | Költségvetési ciklus | `a` `b` | `a` | 51 | 0 | 0 | 5 | 0 | 2021 |  |
| `budget.bal` | Kiegyensúlyozott költségvetés követelménye | `1` `0` | `1` | 0 | 0 | 50 | 6 | 0 | 2026 |  |
| `tax.inc` | Személyi jövedelemadó-bevétele van (2025-ös pénzügyi év) | `1` `0` | `1` | 50 | 0 | 0 | 6 | 0 | 2025 |  |
| `tax.sales` | Általános forgalmiadó-bevétele van (2025-ös pénzügyi év) | `1` `0` | `1` | 50 | 0 | 0 | 6 | 0 | 2025 |  |
| `tax.corp` | Társaságijövedelemadó-bevétele van (2025-ös pénzügyi év) | `1` `0` | `1` | 50 | 0 | 0 | 6 | 0 | 2025 |  |
| `tax.inc.top` | A személyi jövedelemadó legfelső kulcsa | szám (%) | `0` | 47 | 3 | 0 | 6 | 0 | 2021, 2026 | 6 |
| `tax.sales.rate` | A tagállami forgalmi adó kulcsa | szám (%) | `0` | 51 | 0 | 0 | 5 | 0 | 2021 |  |
| `tax.corp.top` | A társasági jövedelemadó legfelső kulcsa | szám (%) | `0` | 47 | 2 | 0 | 7 | 0 | 2021, 2026 | 4 |
| `medicaid` | Kiterjesztette a Medicaid programot | `1` `0` | `1` | 0 | 51 | 0 | 5 | 0 | 2026 |  |
| **Választási rendszer** | | | | | | | | | | |
| `ec.alloc` | Az elektorok elosztása | `w` `d` | `w` | 51 | 0 | 0 | 0 | 5 | 2026 | 2 |
| `npv` | Tagja az országos népszavazati megállapodásnak (NPVIC) | `1` `0` | `0` | 0 | 51 | 0 | 0 | 5 | 2026 | 19 |
| `prim.type` | Az előválasztás fajtája (tagállami tisztségek) | `o` `c` `m` `s` `t2` `t4` `j` `b` `pp` `po` | `o` | 0 | 51 | 0 | 5 | 0 | 2026 | 15 |
| `prim.type.sen` | Az előválasztás fajtája (szövetségi szenátor) | `o` `c` `m` `s` `t2` `t4` `j` `b` `pp` `po` | `o` | 0 | 51 | 0 | 5 | 0 | 2026 | 18 |
| `prim.type.house` | Az előválasztás fajtája (szövetségi képviselő) | `o` `c` `m` `s` `t2` `t4` `j` `b` `pp` `po` | `o` | 0 | 50 | 1 | 5 | 0 | 2026 | 18 |
| `prim.reg` | A választók a regisztrációkor pártot jelölnek meg | `1` `0` | `1` | 0 | 51 | 0 | 5 | 0 | 2026 |  |
| `prim.runoff` | Második forduló az előválasztáson, ha senki sem éri el ezt az arányt (0 = nincs) | szám (%) | `0` | 0 | 51 | 0 | 5 | 0 | 2026 | 2 |
| `gen.runoff` | Második forduló az általános választáson, ha senki sem éri el ezt az arányt (0 = nincs) | szám (%) | `0` | 0 | 5 | 46 | 5 | 0 | 2026 | 3 |
| `gen.runoff.scope` | Az általános választás második fordulójának köre | `sw` `all` | `all` | 0 | 3 | 0 | 5 | 48 | 2026 |  |
| `gen.runoff.wk` | Az általános választás második fordulója ennyi héttel később | szám (hét) | `4` | 0 | 1 | 0 | 7 | 48 | 2026 | 1 |
| `rcv` | Rangsoros szavazás | `0` `s` `x` `b` | `0` | 0 | 51 | 0 | 5 | 0 | 2026 | 23 |
| `prim.month.mid` | A kongresszusi előválasztás hónapja félidős évben (a 2026-os ciklus szerint) | szám (hónap) | `6` | 53 | 0 | 0 | 0 | 3 | 2026 |  |
| `prim.month.pres` | A kongresszusi előválasztás hónapja elnökválasztási évben (a 2024-es ciklus szerint) | szám (hónap) | `6` | 53 | 0 | 0 | 1 | 2 | 2024 |  |
| `recount.auto` | Automatikus újraszámlálás | `0` `t` `m` `v` | `0` | 0 | 50 | 1 | 5 | 0 | 2026 |  |
| `recount.pct` | Az automatikus újraszámlálás küszöbe (a különbség aránya) | szám (%) | `0.5` | 0 | 16 | 0 | 5 | 35 | 2026 |  |
| `recount.req` | Kérhető újraszámlálás | `0` `a` `m` `x` | `a` | 0 | 50 | 0 | 6 | 0 | 2026 |  |
| `recount.req.pct` | A kérhető újraszámlálás küszöbe (a különbség aránya) | szám (%) | `0.5` | 0 | 20 | 0 | 8 | 28 | 2026 |  |
| `sen.vac` | Megüresedett szövetségi szenátori hely betöltése | `a` `x` `s` | `a` | 49 | 1 | 0 | 0 | 6 | 2024, 2026 | 4 |
| `sen.vac.party` | A kinevezett szenátor pártkötöttsége | `0` `p` `l` `r` | `0` | 49 | 1 | 0 | 0 | 6 | 2024, 2026 | 4 |
| `leg.vac` | Megüresedett törvényhozási hely betöltése | `s` `g` `c` `p` `k` `h` | `s` | 0 | 0 | 51 | 5 | 0 | 2026 |  |
| `red.cong` | A kongresszusi körzetek megrajzolója | `1` `l` `c` | `l` | 50 | 0 | 0 | 0 | 6 | 2026 | 5 |
| `red.leg` | A törvényhozási körzetek megrajzolója | `l` `c` | `l` | 0 | 50 | 0 | 5 | 1 | 2026 | 4 |
| `red.mid` | Az évtized közbeni újrarajzolás tilalma | `0` `tl` `tb` `jl` `jc` | `0` | 0 | 51 | 0 | 5 | 0 | 2026 |  |
| **A szavazás rendje** | | | | | | | | | | |
| `avr` | Automatikus választói regisztráció | `1` `0` | `0` | 0 | 51 | 0 | 5 | 0 | 2026 | 25 |
| `sdr` | Aznapi regisztráció | `1` `0` | `0` | 0 | 51 | 0 | 5 | 0 | 2026 | 24 |
| `mail` | Levélszavazás | `a` `g` `n` | `n` | 51 | 0 | 0 | 5 | 0 | 2026 | 9 |
| `early` | Előzetes személyes szavazás | `y` `n` `x` | `y` | 0 | 51 | 0 | 5 | 0 | 2026 |  |
| `vid` | Személyazonosítás a szavazáskor | `0` `n` `p` `sn` `sp` `pr` | `p` | 0 | 51 | 0 | 5 | 0 | 2026 | 1 |
| `odd` | Tagállami választások páratlan években | `0` `g` `b` | `0` | 0 | 51 | 0 | 5 | 0 | 2026 |  |
| **Megyék, városok, iskolakörzetek** | | | | | | | | | | |
| `cty.unit` | A megyei szintű egység | `0` `c` `b` `p` `x` | `c` | 51 | 0 | 0 | 5 | 0 | 2012 |  |
| `cty.body` | A megyei testület neve | `0` `bcc` `bos` `cc` `ccl` `asm` `qc` `lc` `cb` `bc` `fc` `pj` `cbc` `bcf` `clb` `ct` `aj` `cbs` | `bcc` | 51 | 0 | 0 | 5 | 0 | 2012 |  |
| `cty.exec` | Választott megyei vezető | `0` `a` `s` `n` | `0` | 0 | 48 | 3 | 5 | 0 | 2026 |  |
| `sheriff.sel` | A seriff kiválasztása | `0` `e` `x` | `e` | 42 | 7 | 2 | 5 | 0 | 1992, 2026 |  |
| `sheriff.term` | A seriff hivatali ideje | szám (év) | `4` | 42 | 2 | 2 | 5 | 5 | 1992, 2026 |  |
| `da.title` | A helyi ügyész címe | `da` `dag` `pa` `ca` `cpa` `cp` `sa` `sta` `ag` `cwa` `cs` | `da` | 45 | 5 | 1 | 5 | 0 | 1992, 2026 |  |
| `da.sel` | A helyi ügyész kiválasztása | `e` `s` `a` `m` | `e` | 45 | 6 | 0 | 5 | 0 | 1992, 2026 |  |
| `da.term` | A helyi ügyész hivatali ideje | szám (év) | `4` | 43 | 0 | 7 | 6 | 0 | 1992, 2026 |  |
| `da.unit` | Az ügyész illetékességi területe | `c` `j` `r` `s` `d` `m` | `c` | 42 | 0 | 9 | 5 | 0 | 1992, 2026 |  |
| `sb.sel` | Az iskolaszékek kiválasztása | `e` `x` `m` `a` | `e` | 46 | 0 | 5 | 5 | 0 | 2012, 2026 |  |
| `sb.part` | Az iskolaszéki választások pártjellege | `n` `p` `mn` `mp` `m` | `n` | 0 | 0 | 50 | 5 | 1 | 2026 |  |
| `muni.part` | A városi választások pártjellege | `n` `p` `mn` `mp` `m` | `n` | 0 | 0 | 51 | 5 | 0 | 2026 |  |
| `muni.time` | A városi választások időzítése | `o` `e` `v` | `v` | 0 | 0 | 51 | 5 | 0 | 2026 |  |
| `twp.n` | Községi (town és township) önkormányzatok száma (2012) | szám (db) | `0` | 51 | 0 | 0 | 5 | 0 | 2012 |  |
| `sd.n` | Önálló iskolakörzeti önkormányzatok száma (2012) | szám (db) | `0` | 51 | 0 | 0 | 5 | 0 | 2012 |  |
| `sd.dep` | Más önkormányzathoz tartozó iskolarendszerek száma (2012) | szám (db) | `0` | 51 | 0 | 0 | 5 | 0 | 2012 |  |

Megjegyzések egyes kulcsokhoz:

- `leg.u.mmd`, `leg.l.mmd`: körzetszerkezet „körzetek száma x körzetenkénti helyek” alakban, szóközzel elválasztott tagokkal (például `40x1 1x13`). Az `Nx1` érték
  **levezetett cella** ott, ahol a helyek és a körzetek dokumentált száma megegyezik (felsőház 48, alsóház 40 egység); a többi a forrás többmandátumos adata.
  Puerto Rico két cellájának helyösszege (28, illetve 53) eltér a létszámcellától (27, 51): a forrás a pótmandátumokkal együtt számol, az építő nem igazít rajta.
  Idaho alsóháza (70 hely, 35 körzet) adat nélkül marad, mert a forrás nem ad bontást.
- `leg.sess.days`, `leg.sess.days2`, `leg.sess.unit`: az ülésszak hosszának korlátja (0 = nincs korlát); ahol a páratlan és a páros évek eltérnek, ott az első a
  páratlan, a második a páros évé; egység: naptári nap (`c`) vagy ülésnap (`l`).
- `tax.inc`, `tax.sales`, `tax.corp`: a Census Bureau 2025-ös pénzügyi évi adóbeszedési táblájában szerepel-e bevétel az adónemből (nem jogszabályi cella).
  A kulcsok (`tax.inc.top`, `tax.sales.rate`, `tax.corp.top`) a Book of the States 2021 értékei, öt cellában 2026-os felülírással.
- `prim.month.mid`, `prim.month.pres`: az FEC utolsó félidős (2026), illetve elnökválasztási (2024) ciklusának kongresszusi előválasztási hónapja.
- `sdr`: Észak-Karolinában csak az előzetes szavazás idején lehet aznap regisztrálni (a cella értéke így is 1); Massachusetts értéke a 2026. november 3-i
  népszavazás óta 1. A 24 igen értékből ezért 21 állam és a főváros enged a választás napján is regisztrálni.
- `muni.time` `v` kódja gyűjtőérték („változó”); a három helyi pártossági és időzítési kulcs minden cellája nem igazolt.
- A katalógus tagállami és szövetségi kulcsnevei öt helyen egyeznek (`amend.ratify`, `fy.start`, `veto.days`, `veto.override`, `veto.pocket`): a két névtér külön áll.

**A törvényhozási cikluskorlát kódolása** (`leg.limit.u`, `leg.limit.l`, `leg.limit.ret`):
- `c2`, `c3`, `c4` egymást követő ciklusok, `t2` … `t6` a ciklusok száma összesen (Montanában: tizenhat évből legfeljebb nyolc). A ciklus hossza a `leg.u.term`, `leg.l.term`.
- `y12`, `y16`: évben megadott korlát, amely a két házban eltöltött éveket együtt számolja. Nem számoljuk át ciklusra, mert a két ház ciklusa eltérő hosszú lehet; ha az olvasónak ciklusszám kell,
  az évek és a ház ciklushosszának hányadosa lefelé kerekítve (Arkansas: a szenátusban 3, a képviselőházban 6 ciklus).
- `leg.limit.ret`: 1, ha a korlát csak a megszakítás nélküli (vagy egy csúszó időablakba eső) szolgálatra szól, tehát kihagyás után vissza lehet térni; 0, ha egy életre szól. A kihagyás hossza nincs kódolva
  (Arkansas, Colorado, Nebraska: négy év; Dél-Dakota: két év). Arkansasban a 2021 előtt megválasztottakra a korábbi tizenhat éves korlát él tovább: ez az átmeneti szabály nincs kódolva.
- `gen.runoff.scope`: `sw` csak az egész tagállamban választott tagállami tisztségekre (Mississippi: a kormányzóra és a többi országos tagállami tisztségre, a törvényhozási és a szövetségi helyekre nem), `all` a törvényhozási és kongresszusi helyekre is.

**Számvevő és pénzügyi ellenőr.** Az `exec.aud` a számvevő (auditor), az `exec.comp` a pénzügyi ellenőr (comptroller, controller) tisztsége, a Book of the States 4.10 táblájának két külön oszlopa.
A tisztségviselők tábláján (`stateOfficers`) mindkettő az `U` jelet kapja; hogy a sor melyik kulcshoz tartozik, az `officerRuleKey` mondja meg a cím alapján. Pénzügyi ellenőr áll az `U` sorban: CA, CT, IL, MD, NY, SC, TX.
Marylandben választott számvevő nincs (`exec.aud` = `x`), a választott tisztség a pénzügyi ellenőré (`exec.comp` = `e`); New Yorkban ugyanaz a tisztségviselő látja el mindkettőt, ezért mindkét cella `e`.

## 5. Változáslisták és történelmi kezdőnapok

A `ch` és az `fch` tábla **korábbi értékeket** tárol: `[f, t)` időszak ééééhhnn alakban, az időszak értéke, betűje és forrása. `f = 0` ismeretlen kezdet;
00 hónap vagy nap azt jelenti, hogy a forrás csak évet vagy hónapot ad; üres érték = a korábbi érték nincs dokumentálva. A `t` után a következő sor vagy a mai cella érvényes.

Tagállami sorok kulcsonként (255 sor): `status.cong` 1 (MP); `gov.limit` 3 (LA ND); `gov.lg` 2 (AZ NJ); `gov.lg.elect` 3 (AZ NJ SC); `gov.succ` 2 (AZ NJ); `veto.pocket` 1 (NM); `veto.pocket.days` 1 (NM); `leg.u.seats` 5 (NY ND RI WY); `leg.l.seats` 3 (ND RI WY); `leg.u.dist` 5 (NY ND RI WY); `leg.l.dist` 4 (ND RI WY); `leg.limit.u` 9 (AR CA ID MI ND OR UT WY); `leg.limit.l` 9 (AR CA ID MI ND OR UT WY); `leg.limit.ret` 1 (AR); `leg.tax.super` 1 (IA); `leg.u.mmd` 5 (NY ND RI WY); `leg.l.mmd` 4 (ND RI WY); `exec.ag` 3 (DC GU MP); `exec.sos` 1 (FL); `exec.treas` 1 (MN); `exec.comp` 1 (FL); `exec.edu` 3 (FL IN OR); `tax.inc.top` 6 (IN MT NC); `tax.corp.top` 4 (NJ NC); `ec.alloc` 2 (ME NE); `npv` 19 (CA CO CT DE DC HI IL ME MD MA MN NJ NM NY OR RI VT VA WA); `prim.type` 15 (AK CA CO ID LA ME NM NC WA WY); `prim.type.sen` 18 (AK CA CO ID LA ME NM NC WA WY); `prim.type.house` 18 (AK CA CO ID LA ME NM NC WA WY); `prim.runoff` 2 (NC); `gen.runoff` 3 (GA MS); `gen.runoff.wk` 1 (GA); `rcv` 23 (AL AK AR DC FL HI ID IN IA KS KY LA ME MS MO MT ND OH OK SD TN WV WY); `sen.vac` 4 (KY MA OR); `sen.vac.party` 4 (KY OK OR); `red.cong` 5 (CA CO MI NY VA); `red.leg` 4 (CA CO MI VA); `avr` 25 (AK CA CO CT DE DC GA HI IL ME MD MA MI MN NV NJ NM NY OR PA RI VT VA WA WV); `sdr` 24 (CA CO CT DC HI ID IL IA ME MD MA MI MN MT NV NH NM NC UT VT VA WA WI WY); `mail` 9 (CA CO DC HI NV OR UT VT WA); `vid` 1 (NV).

**Olvasási szabály (döntés).** Ahol a forrás a változásnak csak az évét (hónapját) adja meg, az olvasó a megnevezett év (hónap) végéig a **korábbi** értéket adja
`exact: false` jelzéssel és `est` állapottal, az új értéket az `alt` mezőben, és a következő év (hónap) első napjától az újat. Ok: a 2021-es és a 2025-ös kezdőévre eső
ilyen változások (8, illetve 11 cella: Georgia négyhetes pótválasztása, Kentucky és Oklahoma betöltési szabálya, az állandó levélszavazási törvények, Hawaii
automatikus regisztrációja; a rangsorolásos szavazás hat tilalma, Új-Mexikó előválasztása, Oregon betöltési törvénye) év közben
elfogadott törvények, tehát január 1-jén még a régi érték volt érvényben.

**Visszavetítés.** A változási sor nélküli cella az évjárata előtti napokra a mai értéket adja `back: true` jelzéssel és `est` állapottal: a forrás az évjárat
állapotát rögzíti, a korábbi évekre az állandóság csak modellfeltevés (a választási forráskatalógus előírása szerint). Ahol a változáslista sora szerint a
korábbi érték nem dokumentált (például Idaho, Utah és Wyoming azóta megszűnt törvényhozási cikluskorlátja 2001-ben), ott az állapot `none`.

A cellák állapota a kezdőnapokon (`stRuleAt`, 139 × 56 = 7 784 cella; a szövetségi sorban 66 kulcs, `fedRuleAt`):

| nap | dokumentált | modellfeltevés (ebből visszavetített) | nincs adat | nem értelmezhető | a maitól eltérő érték | pontatlan dátumú | szövetségi: doc / est / none / na |
|---|---:|---:|---:|---:|---:|---:|---|
| 2001-01-01 | 542 | 6 160 (6 137) | 665 | 417 | 195 | 0 | 43 / 18 / 5 / 0 |
| 2009-01-01 | 550 | 6 159 (6 137) | 658 | 417 | 166 | 0 | 43 / 18 / 5 / 0 |
| 2017-01-01 | 857 | 5 852 (5 834) | 658 | 417 | 127 | 1 | 42 / 18 / 5 / 1 |
| 2021-01-01 | 4 110 | 2 602 (2 587) | 655 | 417 | 85 | 8 | 42 / 18 / 5 / 1 |
| 2025-01-01 | 4 455 | 2 253 (2 240) | 659 | 417 | 26 | 11 | 44 / 16 / 5 / 1 |
| 2027-01-01 | 6 344 | 369 (0) | 653 | 418 | 1 | 1 | 62 / 4 / 0 / 0 |

Vagyis a 2021 előtti kezdőnapokon a tagállami szabályok túlnyomó része visszavetített feltevés: dokumentált történet csak ott van, ahol a források változást
rögzítenek. Az alapértelmezett kezdőnapon (2027. január 1.) egyetlen cella tér el a mai értéktől: Arizona `gov.succ` kulcsa (a kormányzóhelyettes januári
hivatalba lépéséig a régi utódlási rend, pontatlan jelöléssel).

## 6. Szövetségi kulcsok (`FED_RULE_KEYS`, 66 kulcs)

A szövetségi alapérték a dokumentált mai érték. Az érték minden kulcsnál az előkészített szabályszövegből ellenőrzött: az építő mintával illeszti a
`institutional_rules.json` megfelelő szabályára, és megáll, ha a szöveg nem igazolja. Törtek: `1/2`, `3/5`, `2/3`, `3/4`, `1/5` (`ruleFraction`); dátumminták:
`hh-nn`, `éééé-hh-nn`, `feb-mon1`, `nov-tue-after-mon1`, `dec-tue-after-wed2`, `dec-mon-after-wed2` (`ruleDate`).

| kulcs | csoport | megnevezés | mai érték | betű | forrás | évjárat | korábbi értékek |
|---|---|---|---|---|---|---|---|
| `states` | Kongresszus | A tagállamok száma | `50` | o | const | 1992 |  |
| `house.size` | Kongresszus | A képviselőház szavazati jogú helyeinek száma | `435` | c | cen20 | 2026 | … – 1929: nincs adat (c) |
| `house.size.law` | Kongresszus | A létszámot rögzítő törvény éve | `1929` | c | cen20 | 2026 |  |
| `house.size.act` | Kongresszus | A 435 fős létszámot először megállapító törvény éve | `1911` | u | – | 2026 |  |
| `house.deleg` | Kongresszus | Szavazati jog nélküli küldöttek száma | `6` | c | cen20 | 2026 | … – 1981-01-05: nincs adat (c); 1981-01-05 – 2009-01-06: `5` (c) |
| `house.term` | Kongresszus | A képviselői megbízatás hossza | `2` | o | const | 1992 |  |
| `senate.size` | Kongresszus | A szenátus létszáma | `100` | o | const | 1992 |  |
| `senate.term` | Kongresszus | A szenátori megbízatás hossza | `6` | o | const | 1992 |  |
| `senate.classes` | Kongresszus | Szenátusi osztályok száma (kétévente egy osztály helyeiről választanak) | `3` | o | const | 1992 |  |
| `senate.vac` | Kongresszus | Megüresedett szenátori hely | `g` | o | amend | 1992 |  |
| `vp.tie` | Kongresszus | Az alelnök szavazategyenlőségnél dönt a szenátusban | `1` | o | const | 1992 |  |
| `quorum` | Kongresszus | Határozatképesség a két házban | `1/2` | o | const | 1992 |  |
| `expel` | Kongresszus | Tag kizárásához szükséges többség | `2/3` | o | const | 1992 |  |
| `pres.term` | Elnök | Az elnöki megbízatás hossza | `4` | o | usc3, naraEC | 1796 |  |
| `pres.limit` | Elnök | Ennyiszer választható meg az elnök | `2` | o | amend | 1992 |  |
| `pres.start` | Elnök | Az elnöki megbízatás kezdőnapja (hh-nn) | `01-20` | o | amend | 1992 |  |
| `cong.start` | Kongresszus | A kongresszusi megbízatás kezdőnapja (hh-nn) | `01-03` | o | amend | 1992 |  |
| `veto.override` | Elnök | Az elnöki vétó felülbírálása mindkét házban | `2/3` | o | const | 1992 |  |
| `veto.days` | Elnök | Az elnök határideje az aláírásra (vasárnapok nélkül) | `10` | o | const | 1992 |  |
| `veto.pocket` | Elnök | Zsebvétó (ha a Kongresszus elnapolása megakadályozza a visszaküldést) | `1` | o | const | 1992 |  |
| `impeach.house` | Kongresszus | Vádemelés a képviselőházban | `1/2` | o | senate, const | 2026 |  |
| `impeach.senate` | Kongresszus | Elítélés a szenátusban (a jelen lévők aránya) | `2/3` | o | const | 1992 |  |
| `confirm` | Kongresszus | Kinevezések megerősítése a szenátusban | `1/2` | o | const | 1992 |  |
| `treaty` | Kongresszus | Szerződések jóváhagyása a szenátusban (a jelen lévők aránya) | `2/3` | o | const | 1992 |  |
| `cloture.leg` | Kongresszus | A vita lezárása törvényjavaslatnál (az összes szenátor aránya) | `3/5` | o | senate | 2026 | … – 1917: nincs adat (o); 1917 – 1975: `2/3` (o) |
| `cloture.nom` | Kongresszus | A vita lezárása kinevezésnél | `1/2` | o | senate | 2026 | … – 1975: nincs adat (c); 1975 – 2013: `3/5` (c) |
| `cloture.sc` | Kongresszus | A vita lezárása legfelsőbb bírósági jelöltnél | `1/2` | o | senate | 2026 | … – 1975: nincs adat (c); 1975 – 2017-04: `3/5` (c) |
| `reconcile` | Kongresszus | Költségvetési egyeztető törvény elfogadása a szenátusban | `1/2` | u | – | 2026 |  |
| `approps.n` | Kongresszus | Rendes előirányzati törvények száma évente | `12` | c | crsGap | 2026 |  |
| `budget.due` | Elnök | Az elnöki költségvetési javaslat határideje (dátumminta) | `feb-mon1` | u | – | 2026 |  |
| `fy.start` | Kongresszus | A szövetségi pénzügyi év kezdőhónapja | `10` | o | omb27 | 2026 | … – 1976-10-01: `7` (o) |
| `amend.prop` | Alkotmánymódosítás | Alkotmánymódosítás javaslása a Kongresszus mindkét házában | `2/3` | o | const | 1992 |  |
| `amend.conv` | Alkotmánymódosítás | Alkotmányozó konvenció összehívása (a tagállami törvényhozások aránya) | `2/3` | o | const | 1992 |  |
| `amend.ratify` | Alkotmánymódosítás | Megerősítés (a tagállamok aránya) | `3/4` | o | const | 1992 |  |
| `amendments` | Alkotmánymódosítás | Az alkotmánykiegészítések száma | `27` | o | amend | 1992 |  |
| `a25.vp` | Elnök | Új alelnök megerősítése mindkét házban (25. kiegészítés) | `1/2` | o | amend | 1992 |  |
| `a25.4` | Elnök | Az elnök akadályoztatásának kimondása vita esetén, mindkét házban (25. kiegészítés) | `2/3` | o | amend | 1992 |  |
| `ec.size` | Elektori kollégium | Az elektorok száma | `538` | o | naraEC | 1964 |  |
| `ec.maj` | Elektori kollégium | A győzelemhez szükséges elektori szavazatok száma | `270` | o | naraEC | 1964 |  |
| `ec.dc` | Elektori kollégium | Columbia kerület elektorainak száma | `3` | o | amend | 1992 |  |
| `ec.cont.h` | Elektori kollégium | Elektori többség híján az elnököt a képviselőház választja | `st` | o | amend | 1992 |  |
| `ec.cont.top` | Elektori kollégium | A képviselőház a legtöbb elektori szavazatot kapott ennyi jelölt közül választ | `3` | o | amend | 1992 |  |
| `ec.cont.quorum` | Elektori kollégium | Határozatképesség ilyenkor (a tagállamok aránya) | `2/3` | o | amend | 1992 |  |
| `ec.cont.vp` | Elektori kollégium | A szenátus ennyi jelölt közül választ alelnököt | `2` | o | amend | 1992 |  |
| `ec.day` | Elektori kollégium | A választás napja (dátumminta) | `nov-tue-after-mon1` | o | usc3 | 2026 |  |
| `ec.meet` | Elektori kollégium | Az elektorok szavazásának napja (dátumminta) | `dec-tue-after-wed2` | o | usc3 | 2026 | … – 2022: `dec-mon-after-wed2` (u) |
| `ec.cert` | Elektori kollégium | Az elektorok igazolásának határideje az elektorok ülése előtt | `6` | o | usc3 | 2026 |  |
| `ec.count` | Elektori kollégium | Az elektori szavazatok megszámlálása a Kongresszusban (hh-nn) | `01-06` | o | usc3 | 2026 |  |
| `ec.object` | Elektori kollégium | Kifogáshoz szükséges támogatás mindkét házban | `1/5` | o | usc3 | 2026 | … – 2022: `1m` (u) |
| `ec.bind` | Elektori kollégium | Az elektorok kötöttsége | `b` | o | naraEC | 2026 |  |
| `scotus.size` | Szövetségi bíróságok | A Legfelsőbb Bíróság bíráinak száma | `9` | c | scotus | 2026 | … – 1869: nincs adat (c) |
| `scotus.quorum` | Szövetségi bíróságok | A Legfelsőbb Bíróság határozatképessége | `6` | u | – | 2026 |  |
| `judges.tenure` | Szövetségi bíróságok | A szövetségi bírák megbízatása | `l` | o | const | 1992 |  |
| `debt.limit` | Kongresszus | A törvényi adósságplafon | `41104` | o | omb27 | 2026 |  |
| `debt.susp` | Kongresszus | Az adósságplafon fel van függesztve | `0` | o | omb27 | 2026 |  |
| `fund.fy` | Kongresszus | A folyó pénzügyi év | `2027` | c | rs26 | 2026 |  |
| `fund.status` | Kongresszus | A szövetségi kormány finanszírozása | `cr` | c | rs26 | 2026 |  |
| `fund.until` | Kongresszus | Az ideiglenes finanszírozás lejárta (éééé-hh-nn) | `2027-03-19` | c | rs26 | 2026 |  |
| `house.vac` | Kongresszus | Megüresedett képviselőházi hely | `s` | c | wp07 | 2026 |  |
| `dnc.alloc` | Elnökjelölés | A demokrata küldöttek elosztása | `p` | c | wp19, wp15 | 2026 |  |
| `dnc.thr` | Elnökjelölés | A demokrata küldöttszerzés küszöbe | `15` | c | wp19, wp15 | 2026 |  |
| `dnc.auto1` | Elnökjelölés | Az automatikus küldöttek szavaznak a demokrata konvenció első fordulójában | `0` | c | wp19, wp15 | 2026 | … – 2018-08-25: `1` (c) |
| `rnc.alloc` | Elnökjelölés | A republikánus küldöttek elosztása | `x` | c | wp19, wp15 | 2026 |  |
| `npv.members` | Elektori kollégium | Az országos népszavazati megállapodás (NPVIC) tagjainak száma | `19` | c | wp08 | 2026 |  |
| `npv.ev` | Elektori kollégium | Az NPVIC tagjainak elektori szavazatai | `222` | c | wp08 | 2026 |  |
| `npv.need` | Elektori kollégium | Az NPVIC hatálybalépéséhez szükséges elektori szavazatok | `270` | c | wp08 | 2026 |  |

- `debt.limit` (milliárd dollár) és `debt.susp`: korábbi napra az OMB 7.3. táblájának 124 sorából (`debtLimitAt`); felfüggesztés idején a `debt.limit` állapota `na`.
- `fund.fy`, `fund.status`, `fund.until`, `npv.members`, `npv.ev`: a csomag állapotnapjának pillanatképe; 2026 előtti napra `none` (nem vetíthető vissza).
  A megállapodás tagjai bármely napra a tagállami `npv` kulcs napra pontos változáslistájából számolhatók.
- `house.deleg`: 1981. január 5. és 2009. január 6. között öt (a tagnyilvántartás ciklusai szerint), előtte nincs dokumentálva.
- Nem igazolt (`u`) korábbi értékek: `ec.meet` és `ec.object` 2022 előtt (az elektorok ülésének régi napja; egy képviselő és egy szenátor kifogása): a felderítő
  háttértudása. A `house.size.act` (1911), a `reconcile`, a `budget.due` és a `scotus.quorum` mai cellája szintén `u`.
- A `cloture.sc` 2017-es váltásának hónapja (április) a bírák előkészített táblájából következik; a `cloture.nom` 2013-as váltása csak évre ismert.

## 7. További táblák

- **Elnökjelölő naptár (`nom`, Wikipedia, harmadlagos):** soronként év, párt, egység (56 = a külföldön élő demokraták), nap, fajta (`P` előválasztás, `C` jelölőgyűlés,
  `V` pártgyűlés vagy konvenció, `X` elmaradt, `?` ismeretlen), részvételi kör, küldöttek száma, az egész egységre szóló és a körzeti elosztás kódja, küszöb.
  Sorok: 2012 R 54; 2016 D 59, R 55; 2020 D 57, R 25; 2024 D 56, R 58 (egy egységnek két sora is lehet). **Hiányzik** a 2012-es demokrata naptár és a 2020-as
  republikánus versenyek többsége (31 egység); a 2012-es republikánus sorból Észak-Dakota és MP, a 2016-osból MP, a 2024-es demokrata sorból Delaware és Florida.
  Nap nélküli sor: 2020 R Észak-Dakota (a forrás nem ad napot), 2024 R Delaware és Dél-Dakota (elmaradt versenyek).
  Részvételi kör csak 2012 R és 2016, elosztási kód csak 2012 R és 2016 R, küszöb csak 2016 R sorokban van. A küldöttösszegek: 2024 R 2 429, 2016 D 4 051,
  2020 D 3 979 (a források saját összegeivel egyeznek); 2016 R 2 463 (a 2 472-ből), 2012 R 2 249 (a 2 286-ból), 2024 D 3 706 (hiányos).
- **FEC-naptár (`fecp`, `fecc`, hivatalos):** elnöki előválasztás és jelölőgyűlés napja pártonként 2012–2024; kongresszusi előválasztás és pótválasztás napja
  2012–2026 (8 év × 56 egység = 448 cella; MP hiányzik a 2012-es és a 2014-es táblából: `none`). Öt további dátum hatókörrel (`H` képviselőházi helyek, `D` a körzetek
  egy része): Észak-Karolina 2016 (június 7.), New York 2022 (augusztus 23.), Alabama 2026 (augusztus 11., a körzetek egy része), Louisiana 2026 (a képviselőházi
  helyek novemberi közös fordulója és december 12-i pótválasztása).
- **Új térképek (`maps`):** TX 2025-08-29, NC 2025-10-22, OH 2025-10-31, CA 2025-11-04, UT 2025-11-10, FL 2026-05-04, TN 2026-05-07, LA 2026-05-29, AL 2026-06-02;
  ki fogadta el (`L` törvényhozás, `C` bizottság, `J` bíróság) és miért (kódok: `RULE_CODES_HU.mapWhy`). `mapTry`: tíz meghiúsult vagy függő kísérlet.
- **Népszavazások (`bm`):** a kutatási tábla 164 sorából az 53 intézményi tárgyú; 33 elfogadott. Öt sor módosít szabálycellát: IA `leg.tax.super` = `2/3`,
  LA `gov.limit` = `2a`, MA `sdr` = 1, NV `vid` = `pr`, NM `veto.pocket` = 0. A küszöb alatt maradt két kérdés (Colorado, 51,15% az 55%-os küszöbnél; New Hampshire,
  64,77% a kétharmadosnál) elutasítottként szerepel. A Virginiában 2026 áprilisában elfogadott, majd érvénytelenített módosítás nem változtat cellát.
- **Szövetségi számsorok:** vétók (47 elnöki időszak; 1 534 rendes, 1 066 zsebvétó, 113 felülbírált), vitalezárás (55 kongresszus; 3 224 indítvány, 2 656 szavazás,
  1 890 lezárás), vádeljárások (22: 8 elítélés – mind bíró –, 9 felmentés, 3 lemondás, 2 megszüntetett eljárás), finanszírozási szünetek (8; a két 1996-osnak
  csak a hossza ismert), leállások (13), utódlási sorrend (18 tisztség).

## 8. Az olvasó (`src/usa/pack-rules.ts`)

A motor kulcsai a csomag kulcsai (a motor `rules.ts` modulja a `StRuleKey` és a `FedRuleKey` típust veszi át, és csak a szimulációban létező kulcsokat tesz hozzá).
Minden dekódolás lusta és gyorsítótárazott; az olvasó nem ír állapotot.

| függvény | mit ad |
|---|---|
| `RULE_KEYS`, `FED_RULE_KEYS` | kulcs → `{hu, t, grp, unit?, dom?, def}`: magyar megnevezés, típus, csoport, mértékegység, értékkészlet magyar feliratokkal, alapérték |
| `stRuleCell(st, key)`, `fedRuleCell(key)` | a mai cella: `{v, proof, status, asOf, src}` (`v` `null`, ha nincs adat vagy nem értelmezhető) |
| `stRuleValue(st, key)`, `fedRuleValue(key)` | a mai érték, hiány esetén a katalógus alapértéke |
| `stRuleAt(st, key, day)`, `fedRuleAt(key, day)` | az érték egy adott napon: `{v, status, exact, alt, back, hist, proof, src, asOf}` |
| `ruleGrade(cella vagy napi érték)` | a motor minőségbetűje az első forrás szerint (`o`, `c`, `t`, `u`) vagy `null`, ha nincs forrás |
| `stRuleChanges(key?, st?)`, `fedRuleChanges(key?)` | a változáslista sorai napsorszámos határokkal (`lo`, `hi`, `soft`) |
| `stRuleColumn(key)`, `stRuleProofs(key)`, `stRuleKeys()`, `fedRuleKeys()`, `isStRuleKey`, `isFedRuleKey`, `fedRuleRefs(key)` | oszlopok, betűk, kulcslisták, az igazoló szövetségi szabályok |
| `ruleLabel(def, v)`, `ruleFraction(kód)`, `ruleDate(kód, év)`, `sameWeekdayInYear(nap, év)` | magyar felirat; tört számként; dátumminta napsorszámként; ugyanaz a sorszámú hétköznap egy másik évben |
| `rulesMeta()`, `ruleSource(id)`, `ruleStates()`, `ruleStateIndex(usps)` | fejléc, forrás, egységek |
| `institutionalRules()`, `successionOrder()`, `fundingGaps()`, `shutdowns()`, `debtLimitHistory()`, `debtLimitAt(day)`, `vetoCounts()`, `clotureCounts()`, `impeachmentTrials()` | szövetségi táblák |
| `nominatingContests(year?, party?)`, `presidentialContestDates(st, year, party)`, `congressionalPrimaryDates(st, year)` | jelölési naptár és előválasztási napok |
| `midDecadeMaps()`, `mapAttempts()`, `ruleMeasures2026()` | új térképek, kísérletek, népszavazások |
| `RULE_GROUPS`, `RULE_CODES_HU`, `SUCCESSION_HU`, `RULE_FRACTION_HU`, `RULE_PATTERN_HU` | magyar feliratok a csoportokhoz és a táblák kódjaihoz |

Tudnivalók az illesztéshez:

- **Kezdőnapi érték:** `stRuleAt(st, key, us.d0)` és `fedRuleAt(key, us.d0)`. A `status` leképezése: `doc` → dokumentált; `est` → modellfeltevés (nem igazolt, pontatlan
  dátumú vagy visszavetített érték); `none` és `na` → nincs forrás (`proof: null`), a `v` ilyenkor a katalógus alapértéke vagy a mai érték, modellfeltevésként.
  A `ruleGrade()` `null` eredményét a motor `u` minőségként kezelje. A forrásazonosító `src[0]`, az évjárat `asOf`.
- **A főváros és a területek:** az alapértékek tagállamra jellemzők. A District of Columbia 47 kulcsánál nincs adat (kormányzóhelyettes, vétó, választott
  tisztségek, bíróság kiválasztása, alkotmány, adók): ezeknél az alapérték a fővárosra nem igaz, a motor az állapotot nézze, ne az értéket. A területeknél
  a választási és a helyi kulcsok hiányoznak.
- **Előválasztási napok:** a dokumentált évek (kongresszusi: 2012–2026, elnöki: 2012–2024) állapota `doc`; más évre az azonos fajtájú (félidős vagy elnökválasztási)
  legközelebbi dokumentált ciklus napjának megfelelő sorszámú hétköznapja, `est` állapottal (modellbecslés). Jövőbeli évre, ha az azonos fajtájú utolsó ciklusban
  nem volt előválasztás, de 2026-ban volt, a 2026-os minta érvényes (Louisiana). Páratlan évre és elnöki versenynél nem elnökválasztási évre `none`.
  A `nominatingContests` sorai éven és párton belül nap szerint rendezettek, a nap nélküli sorok elöl állnak.
- **Hibák:** ismeretlen kulcsra `Error('ismeretlen szabálykulcs: …')`, tartományon kívüli egységre `RangeError`.
- A modul nem exportál `RULES`, `RuleDef`, `RuleKey`, `stRule`, `fedRule`, `ruleInfo`, `setRule` nevet (ezek a motor nevei), sem `ballotMeasures2026`-ot
  (az a választási csomagé; itt `ruleMeasures2026`).

## 9. Döntések és eltérések a szerződéstől

1. **A változáslista olvasási szabálya** (5. pont): csak évre vagy hónapra ismert változásnál a régi érték áll az év (hónap) végéig, pontatlan jelöléssel.
2. **Visszavetítés:** változási sor nélküli cella az évjárata előtt `est` (`back`), nem `doc`.
3. **A 2026-os népszavazások hatálya:** a cellát módosító öt népszavazás a szavazás napjától (2026-11-03) számít; a hatálybalépés napja nincs dokumentálva.
4. **Forrásütközéseknél** az építő egy értéket választ (10. pont); a másik érték nincs a csomagban, csak itt és az építő jelentésében.
5. **Levezetett cellák:** az egymandátumos körzetszerkezet (`Nx1`) és a `prim.month.*` hónapok az FEC napjaiból; a `house.size.act` és két 2022 előtti
  szövetségi érték háttértudás (`u`).
6. **Besorolás:** `bos21` és `nga26` `official`, `cl` `academic`. A közös olvasó (`src/usa/data.ts`) a CSG és az NGA kiadványait – mert nem kormányzati szervek, hanem
   a tagállami kormányok szövetségei – gondozott gyűjteményként (`c`) minősíti, hogy ugyanaz a kiadó minden csomagban azonos betűt kapjon.
7. **Kódolási egyszerűsítések:** Alaszkában a bevételi törvények háromnegyedes vétófelülírása és Illinoisban a csökkentett tételek egyszerű többsége nincs kódolva
  (a `veto.override` az általános szabály); a `leg.tax.super` hatóköre (mely adókra vonatkozik) nincs kódolva; a visszaszámlálási küszöbnél a szavazatszámban
  megadott és a tisztségenként eltérő feltételek kimaradtak (10. pont).
8. **A kijelölt bemeneteken kívül** az építő a `congress/terms.csv` fájlt is olvassa (a `house.deleg` két történeti sorához és az MP `status.cong` sorához);
  a három NARA-évjárat a kijelölt `executive-courts-ec` család `ec_elections.json` fájljából való.
9. **Az országos számok** mind egyeznek a forráskatalógusok ellenőrzött számaival; kényszerített egyezés nincs (12. pont).

## 10. Kódolás: felülírások, ütközések, lábjegyzetek, nem kódolt cellák

**Felülírások (15)** – újabb forrás írja felül az előkészített értéket; ahol ismert, a régi érték a változáslistába kerül:
IN `tax.inc.top` 2,95; MT `tax.inc.top` 5,65; NC `tax.inc.top` 3,99; NJ `tax.corp.top` 11,5; NC `tax.corp.top` 2; LA `prim.type.sen` `s`;
LA `prim.type.house` `s` (nem igazolt); OR `sen.vac` `x`; OR `sen.vac.party` `p`; MA `sdr` 1; LA `gov.limit` `2a`; NM `veto.pocket` 0; IA `leg.tax.super` `2/3`; IA `rcv` `b`.

**Forrásütközések (6)** – a választott érték áll elöl, a másik forrás értéke utána:
MN `leg.u.stagger` `a244` ≠ `p`; MS `init.con` `o` (elavult, nem használható) ≠ `i`; NM `ref.veto` 1 ≠ 0; ID `ref.leg` 0 ≠ 1; OR `sen.vac` `x` ≠ `s`; IA `rcv` `b` ≠ `0`.

**Lábjegyzetből kódolt cellák (29)** – az összevont tábla csak lábjegyzetjelet ad, az érték a lábjegyzetből vagy a tábla sorából való:
`veto.pocket` CT, NE, RI = 0; `leg.u.term` IL = 4; `leg.session` DC, ME, NC = `b`, GU = `a`; `leg.sess.days` AR 60/30, OR 160/35;
`amend.vote` CT `3/4`, HI `2/3`, NJ `3/5`, OR `1/2`, TN `2/3`, VT `x`; `amend.sessions` CT, HI, NJ = `a`; `amend.ratify` HI `e`, IL `me60`, TN `eg`;
`conv.vote` GA, LA, ME, SC, VA `2/3`, SD `3/4`; `conv.pop` IL `me60`.

**Részben kódolt cellák (30)** – a kódolt érték a főszabály, a kihagyott rész itt áll:

| kulcs | egységek | mi maradt ki |
|---|---|---|
| `leg.sess.days` | AL, LA | az ülésnapokat befoglaló naptári időablak (105, illetve 85 és 60 nap) |
| `leg.sess.days` | AK | a törvényi 90 napos korlát (a kódolt érték az alkotmányos 121 nap) |
| `leg.sess.days` | IN | a rögzített záró dátumok (április 29., március 14.) |
| `leg.sess.days` | MS | a kormányzóválasztás utáni év 125 napos ülésszaka (a kódolt érték 90 nap) |
| `leg.sess.days` | ND, WY | a kétéves időszakra szóló összkorlát |
| `leg.sess.days` | AS | évente két, egyenként 45 ülésnapos ülésszak |
| `leg.tax.super` | AR, FL, KY, MI, MO, OK, WI, IA | a hatókör: mely adókra, mely ülésszakokra vonatkozik, kiváltható-e népszavazással |
| `conv.pop` | KY, NE | a többséghez kötött további feltétel (a lábjegyzet részvételi küszöbe) |
| `recount.req.pct` | DE, IA, ID, IL, ME, MN, MO, NC, SD, UT, VA, VT | a szavazatszámban megadott vagylagos küszöb és a tisztségenként eltérő százalék (a kódolt érték az első százalék) |

**Nem kódolható cellák (32)** – adat nélkül maradnak (`-`):

| kulcs | egységek | ok |
|---|---|---|
| `veto.item.lang` | CO, MN, WV | csak lábjegyzetjel, a lábjegyzet nem ad egyértelmű igen/nem választ |
| `veto.pocket` (és `veto.pocket.days`) | ME, MD, MN, VT | lábjegyzetjel vagy két határidő, a zsebvétó léte nem dönthető el |
| `veto.days.adj` | MN, NY, SC, TN | lábjegyzetjel vagy két szám |
| `leg.sess.days` (és `days2`, `unit`) | AZ, CT, DE, ME, MA, MO, OK, SC, PR | záró dátum vagy lábjegyzet napszám helyett |
| `leg.budget.vote` | LA | csak lábjegyzetjel |
| `conv.vote` | AK, FL, HI, AS | nincs rendelkezés vagy csak lábjegyzetjel |
| `conv.pop` | AK, AZ, OK, OR | csak lábjegyzetjel |
| `tax.inc.top` | NH | a jövedelemadó csak osztalékra és kamatra vonatkozott |
| `tax.corp.top` | OH, TX | bruttó bevételi, illetve árrésadó (nincs társaságiadó-kulcs) |

## 11. Hiányok: amit a játéknak „nincs dokumentált adat”-ként kell mutatnia

- **District of Columbia (47 kulcs adat nélkül):** `gov.lg`, `gov.lg.elect`, `gov.succ`, `gov.budget`, minden `veto.*`, `leg.u.term2`, `leg.limit.u`, `leg.limit.ret`, `leg.tax.super`,
  az `exec.ag` kivételével minden `exec.*`, `court.sel`, `court.ret`, `court.vac`, `court.retire`, `const.*`, `amend.*`, `conv*`, `budget.bal`, `tax.inc`, `tax.sales`, `tax.corp`, `recount.req`,
  `recount.req.pct`. Nem igazolt (`u`) a fővárosnál a `status.cong`, a polgármester ciklusa (`gov.term`, `gov.cycle`), a `recall`, a `gen.runoff`, a `recount.auto`,
  a `leg.vac` és hét helyi kulcs.
- **Területek (AS, GU, MP, PR, VI):** kitöltött kulcs 55, 41, 55, 68, 45 a 139-ből. Hiányzik minden választási kulcs (előválasztás, pótválasztás, rangsorolás,
  visszaszámlálás, regisztráció, levélszavazás, igazolvány; kivéve az FEC szerinti `prim.month.*`), minden helyi kulcs, a `fy.start`, a `budget.*`, az adókulcsok,
  a `medicaid`, a `ref.con`, a `leg.budget.vote`; AS, GU, MP, VI esetében a bírósági kulcsok és a körzetszerkezet; GU és VI esetében az alkotmányos kulcsok.
  A `status.cong` és a `status.pres` a területeknél nem igazolt (`u`).
- **Ritkán kitöltött kulcsok:** `veto.amend` (csak AL, IL, MA, MT, NJ, SD, VA; mind `u`), `leg.u.term2` (AR, DE, FL, IL, MN, NJ, TX), `leg.tax.super` (16 állam),
  `jud.ret.pct` (csak NM), `gen.runoff.wk` (LA és MS hiányzik), `prim.month.pres` (LA), `recount.req.pct` (LA, RI), `da.term` (AK), `exec.util` (IN), `court.ret`
  (MA, NH, RI, PR), `court.vac` (MA), `conv.vote` és `conv.pop` (16–16 egység), `leg.l.mmd` (ID), valamint a 10. pont nem kódolható cellái.
- **Teljesen nem igazolt kulcsok (a játék modellfeltevésként mutatja):** `budget.bal` (50), `leg.vac` (51), `muni.part` (51), `muni.time` (51), `sb.part` (50),
  `veto.amend` (7); túlnyomórészt nem igazolt: `gen.runoff` (46 a 51-ből). Részben: `leg.tax.super` (8), `da.unit` (9), `da.term` (7), `court.retire` (6), `sb.sel` (5).
- **Nincs kulcs, mert nincs előkészített adat:** tagállami hitelesítési határidők, aláírási küszöbök a kezdeményezésekhez, az időközi választások időzítése,
  indoklás nélküli levélszavazás államonként, közös jelölés (fúzió), a vesztes előválasztási jelölt indulási tilalma, a szavazólapra kerülés feltételei,
  a törvényhozási ciklusok kezdőnapja, a Book of the States 6.2. táblája. A motor ezeket saját, modellfeltevésként jelölt kulcsokkal kezeli.
- **Történet:** a 2012 előtti előválasztási napok, a 2012-es demokrata és a legtöbb 2020-as republikánus jelölőverseny, valamint minden olyan tagállami szabály
  korábbi állapota, amelyről a források nem rögzítenek változást (5. pont táblázata).

## 12. Ellenőrzések (az építő `must` feltételei és a teszt)

Az építő jelentése (`ellenőrizve – …`) szerint a forráskatalógusok igazolt számai mind egyeznek:

- a győztes mindent visz: 49 (48 állam és a főváros); kerületi elektorelosztás: ME, NE; a megállapodás tagjai: 19 egység, 222 elektor;
- törvényhozási cikluskorlát: 16 állam (AZ AR CA CO FL LA ME MI MO MT NE NV ND OH OK SD); félidős évben választott kormányzó: 36; kétéves kormányzói ciklus: NH, VT;
  korlát nélküli kormányzó: 13 állam; kormányzóhelyettes nélkül: ME, NH, OR, WY, PR;
- előválasztási pótválasztás: AL AR GA LA MS NC OK SC SD TX; általános pótválasztás: GA LA MS; a rangsorolásos szavazás tilalma: 19; az egész államban: AK, DC, ME;
- törvényhozási helyek (50 állam): 1 973 + 5 413 = 7 386; egykamarás: DC, NE, GU, VI; tételes vétó: 44 állam;
- választott seriff: 46 állam (négyéves ciklus: 43); választott tagállami főügyész: 43; megtartó bírói választás: 19;
- automatikus regisztráció: 25; aznapi regisztráció: 24 (Massachusetts 2026-os szabályával); levélszavazás minden választáson: 8 egység, Vermonttal 9; előzetes szavazás: 48;
- egykörzetes államok: AK DE ND SD VT WY; kongresszusi körzetbizottság: 11; törvényi kezdeményezés: 22, alkotmányos: 18; visszahívás: 19 állam;
  népszavazási minősített többség: CO, FL, IL, NH;
- az előválasztási hónapok az FEC utolsó ciklusaival egyeznek (53–53 egység); az 52 szövetségi szabály mind forráshoz kötött;
- a NARA-évjáratok: 1964, 1964, 1796; a szavazati jog nélküli tagok: öt egység 1981-01-05-től, hat 2009-01-06-tól.

További kemény feltételek: minden érték a kulcs értékkészletében van; `o` betű csak hivatalos forrással; a változáslista időszakai kulcsonként és egységenként
rendezettek és nem fedik egymást; a bemeneti táblák sorszáma rögzített (51, 52, 164, 364, 670, 128 sor); a fájl legfeljebb 150 000 bájt.
A teszt (13 eset) ezeken felül az olvasót méri: a katalógus és az adat egyezését (kulcsok, típusok, értékkészletek, alapértékek), a cellák számát, kézzel ellenőrzött
tagállami értékeket, a változáslista olvasását a kezdőnapokon, a szövetségi értékeket és dátummintákat (a mag naptárával összevetve), a táblák összegeit.

## 13. Az előkészített táblák újraépítése a nyers gyorsítótárból

A felderítők parancsfájljai változatlan másolatok (bájtra egyeznek az eredetivel). Futtatás a parancsfájlok könyvtárából, `python3 -I` kapcsolóval;
`R` a nyers gyorsítótár, `S` az előkészített könyvtár.

`tools/data/us/stage/state-rules-government/` (12 fájl): `bos_extract.py`, `bos_pages.py`, `bos_rows.py`, `build_rules.py`, `nga_rules.py`, `openstates_meta.py`,
`show.py`, `stc_presence.py`, `titles1.txt`, `titles2.txt`, `wp_fetch.py`, `wp_tables.py`. Nem másolt: a három letöltési napló.

```
F=state-rules-government
pdftotext -layout $R/$F/nga/CSG-book-of-the-states-2021.pdf $S/$F/bos2021/bos2021_layout.txt
python3 -I bos_pages.py   $S/$F/bos2021/bos2021_layout.txt $S/$F/bos2021/tables
python3 -I bos_rows.py    $S/$F/bos2021/tables $S/$F/bos2021/bos2021_rows.json
python3 -I bos_extract.py $S/$F/bos2021/bos2021_rows.json $S/$F/bos2021/tables $S/$F/bos2021/bos2021_state_rules.json \
                          $S/$F/bos2021/bos2021_state_rules.csv $S/$F/bos2021/bos2021_footnotes.json
python3 -I openstates_meta.py $R/state-officials/openstates-core $S/$F/openstates_chambers.csv
python3 -I stc_presence.py $S/census-governments/stc_historical.csv $S/$F/census_stc_fy2025_tax_presence.csv
pdftotext -layout $R/state-officials/nga/Governors-Roster-2024-12.pdf $S/$F/nga_roster.txt
python3 -I nga_rules.py   $S/$F/nga_roster.txt $R/state-officials/nga/elections.html $S/$F/nga_governor_rules.csv
python3 -I wp_fetch.py    $R/$F/wikipedia "Comparison of U.S. state and territory governments"   # csak ha az oldal hiányzik a gyorsítótárból
python3 -I wp_tables.py   $S/$F/wikipedia $R/$F/wikipedia/Comparison_of_U.S._state_and_territory_governments.json \
                          $R/state-rules-elections/wikipedia/Term_limits_in_the_United_States.json
python3 -I build_rules.py $S/$F $S/census-geo $S/$F      # -> state_rules.json; „keys 93 cells 4352”
```

`tools/data/us/stage/state-rules-elections/` (7 fájl): `build_state_rules.py`, `dumptext.py`, `parse_fec_pdates.py`, `stage_nominating.py`, `usstates.py`,
`wpfetch.mjs`, `wptables.py`. Nem másolt: a `txt/` könyvtár 54 kivont szövegfájlja (a `build_state_rules.py` állítja elő).

```
F=state-rules-elections
node    wpfetch.mjs $R/$F/wikipedia "<oldalcím>" …                 # csak ha egy oldal hiányzik a gyorsítótárból
python3 -I parse_fec_pdates.py $R/$F/fec $S/$F/fec_primary_dates_2012_2026.csv        # pdftotext kell hozzá
python3 -I stage_nominating.py $R/$F/wikipedia $S/$F/pres_nominating_contests_wikipedia.csv
python3 -I build_state_rules.py <a gyorsítótár gyökere>           # -> state_election_rules.json; megáll, ha egy idézett mondat eltűnt
```

A másik három család parancsfájljai a gazdáik másolatában állnak: `tools/data/us/stage/local-officials/run_all.sh` (benne a `p10_state_rules.py` és a
`rules_data.py`: a `state_local_rules.csv`), `tools/data/us/stage/executive-courts-ec/run_all.sh` (a szövetségi szabályok és számsorok),
`tools/data/us/stage/congress/run_all.sh` (a `terms.csv`). A letöltő parancsfájlok a projekt meglévő felhasználóiügynök-szövegét használják, a gyorsítótárat nem kerülik meg.
