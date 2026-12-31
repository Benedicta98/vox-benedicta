# `data/usa/people-state.json` – tagállami és helyi személyek, tagállami intézmények (gazda: `state`)

Építő: `tools/data/us/build-people-state.mjs` · olvasó: `src/usa/pack-people-state.ts` · teszt: `tests/usa-data-people-state.test.ts` ·
méret: **266 256 bájt** (keret: 340 000) · állapotnap: 2026-12-30 · a személytár 9 050 valós személyt tartalmaz.

```
node tools/data/us/build-people-state.mjs          # kb. 1 másodperc; kétszer futtatva bájtra azonos kimenet
node --test tests/usa-data-people-state.test.ts    # 17 teszt (kettő a units és a places csomag olvasójával vet össze; ha az nem tölthető be, kimarad)
node_modules/.bin/tsc --noEmit
```

Az építő hálózatot nem használ. Bemenetei a `codec.mjs` `STAGE` könyvtárában (`US_STAGE` felülírja) a `state-officials`, `local-officials`,
`census-geo` alkönyvtárak és a `spine.json`; a `RAW` könyvtárból (`US_RAW`) egyetlen fájl
(`state-officials/wikipedia/State_supreme_court.wikitext`, Oklahoma és Texas kettős sorához); a kutatási táblák a `tools/data/us/research`
könyvtárból (`US_RESEARCH` felülírja). Az `US_REPORT=<fájl>` változóval az építő a kiírt jelentést fájlba is menti. Minden ellenőrzés
`must`: ha bármelyik megbukik, a fájl nem íródik ki.

**Minden személyi adat harmadlagos forrásból származik** (Open States, Wikidata, Wikipedia, NGA, a projekt kutatási jegyzete). Hivatalos
tagállami névsor, választási jegyzőkönyv vagy bírósági névsor nem volt elérhető (a tagállami oldalakat a hálózati szabály tiltja). A 2026.
novemberi választások eredménye a források 2026-12-30-i állapota szerint szerepel; hivatalos eredményközlővel nem volt egyeztethető.
Kitalált vagy becsült személyi adat nincs a fájlban: ami a forrásokban nincs meg, az üres.

## 1. Táblák

Indexek: tagállam 0…55 (a közös gerinc FIPS-sorrendje: 50 tagállam és a főváros, majd AS, GU, MP, PR, VI), megye 0…3234, tagállami
körzetek a gerinc `sldu` (1 958) és `sldl` (4 873) sorrendjében. Napok: napsorszám (`Date.UTC(é, h−1, n) / 864e5`, 1970-01-01 = 0).
Személy: a `ppl` tábla sorszáma; −1 = nincs. Párt: a `par` lista sorszáma; a tömörített oszlopokban 36-os számjegy, `?` = nincs
dokumentált párt, `-` = betöltetlen hely.

| tábla | tartalom | sorok | bájt |
|---|---|---|---|
| `par` | pártkódok: D, R, I, NP, PNP, PPD, PIP, PD, G, FWD, L, AIP, IPM, DSA, PRG, O (egyéb: itt a Covenant párt) | 16 | 83 |
| `ppl` | személytár: név, születési év, nem, Wikidata-azonosító, az azonosítás alapja | 9 050 | 171 734 |
| `gov` | kormányzói hivatali idők 1989-től (a fővárosnál polgármesteri), pártváltások, a 2026-12-31-i hivatalban lévők, megválasztottak, újraválasztottak | 405 idő, 6 váltás, 56 + 56, 24, 14 | 6 771 |
| `off` | kormányzóhelyettes, főügyész, államtitkár, kincstárnok, számvevő 2026-12-31-én | 49 + 56 + 56 + 13 + 20 = 194 | 5 102 |
| `inc` | megválasztott utódok (nem kormányzók) | 25 | 492 |
| `ch` | kamarák: helyek, körzettartomány, évjárat, a 2027-re megválasztott összetétel | 108 | 7 507 |
| `mag` | a körzetek létszáma (hány helyet választ) a gerinc sorrendjében | 1 958 + 4 873 | 9 173 |
| `seat` | helyenként a személy és a párt | 7 484 | 17 628 |
| `xd` | a gerincen kívüli körzetek (lebegő, listás, elnöki, törzsi) | 47 | 1 195 |
| `lead` | kamarai vezetők | 47 | 909 |
| `ct` | legfelső fokú bíróságok | 52 | 3 121 |
| `city` | a legalább 50 000 lakosú 982 város és település vezetője | 982 (+3 utód) | 24 458 |
| `t50` | az 50 legnagyobb város polgármesterlistájának mezői | 50 | 761 |
| `cx` | megyei vezetők | 153 | 4 131 |
| `meta` | változat, állapotnap, 24 forrás, 125 oszlopstátusz, 16 megjegyzés | | 13 085 |

## 2. Források

| azonosító | kiadó és cím | URL | változat | licenc | fajta |
|---|---|---|---|---|---|
| `os` | Open States / Plural Policy: hivatalban lévő törvényhozók (52 CSV: 50 tagállam, DC, PR) | https://data.openstates.org/people/current/ | Last-Modified 2026-12-28…29 | CC0 1.0 | harmadlagos |
| `osm` | Open States: openstates-core körzetleírások (helyek száma körzetenként, OCD-azonosítók) | https://raw.githubusercontent.com/openstates/openstates-core/main/openstates/metadata/data/ | letöltve 2026-12-30 | MIT | harmadlagos |
| `tiger` | Census Bureau: TIGER/Line tagállami törvényhozási körzetek (2024-es határok, 2026-os blokkmegfeleltetés): GEOID és név | https://www2.census.gov/geo/tiger/ | 2024 / 2026 | közkincs | hivatalos |
| `cen` | Census Bureau: Vintage 2025 településszintű népességbecslés (az 50 000 fős küszöb) | https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/cities/totals/ | Vintage 2025 | közkincs | hivatalos |
| `nga` | National Governors Association: kormányzói adatlapok, korábbi kormányzók, a 2026-os választások oldala | https://www.nga.org/governors/ | letöltve 2026-12-30 | minden jog fenntartva – csak tények, szöveg nem került át | harmadlagos |
| `wd` | Wikidata: betöltött tisztségek (P39), településvezetők (P6), születési dátumok | https://www.wikidata.org/ | SPARQL, 2026-12-30 | CC0 1.0 | harmadlagos |
| `wp-gov` | Wikipedia (en): List of current United States governors | https://en.wikipedia.org/w/index.php?oldid=1393304370 | 2026-12-25 | CC BY-SA 4.0 | harmadlagos |
| `wp-ltgov` | Wikipedia (en): List of current United States lieutenant governors | https://en.wikipedia.org/w/index.php?oldid=1392077816 | 2026-12-17 | CC BY-SA 4.0 | harmadlagos |
| `wp-ag` | Wikipedia (en): State attorney general | https://en.wikipedia.org/w/index.php?oldid=1392442246 | 2026-12-19 | CC BY-SA 4.0 | harmadlagos |
| `wp-sos` | Wikipedia (en): Secretary of state (U.S. state government) | https://en.wikipedia.org/w/index.php?oldid=1391475041 | 2026-12-14 | CC BY-SA 4.0 | harmadlagos |
| `wp-court` | Wikipedia (en): State supreme courts in the United States | https://en.wikipedia.org/w/index.php?oldid=1391911532 | 2026-12-16 | CC BY-SA 4.0 | harmadlagos |
| `wp-leg` | Wikipedia (en): List of U.S. state legislatures (két állapot) | https://en.wikipedia.org/w/index.php?oldid=1393753929 és …oldid=1380459215 | 2026-12-28 és 2026-10-15 | CC BY-SA 4.0 | harmadlagos |
| `wp-m50` | Wikipedia (en): List of mayors of the 50 largest cities in the United States | https://en.wikipedia.org/w/index.php?oldid=1392127323 | 2026-12-17 | CC BY-SA 4.0 | harmadlagos |
| `wp-cex` | Wikipedia (en): County executive | https://en.wikipedia.org/w/index.php?oldid=1391713648 | 2026-12-15 | CC BY-SA 4.0 | harmadlagos |
| `wp-ib` | Wikipedia (en): város-, megye- és polgármester-szócikkek adatlapjai | https://en.wikipedia.org/ | 2026 végi változatok (a változatszám a stage-fájlok soraiban) | CC BY-SA 4.0 | harmadlagos |
| `wp-city` | Wikipedia (en): öt felülvizsgált polgármester szócikkei és listái (a változatszámok a fejlécben) | https://en.wikipedia.org/w/index.php?oldid=1393806694 | 2026 decemberi változat | CC BY-SA 4.0 | harmadlagos |
| `wp-gpr` | Wikipedia (en): List of governors of Puerto Rico | https://en.wikipedia.org/w/index.php?oldid=1393047597 | 2026 decemberi változat | CC BY-SA 4.0 | harmadlagos |
| `wp-gmp` | Wikipedia (en): List of governors of the Northern Mariana Islands | https://en.wikipedia.org/w/index.php?oldid=1391487611 | 2026 decemberi változat | CC BY-SA 4.0 | harmadlagos |
| `wp-gas` | Wikipedia (en): List of governors of American Samoa | https://en.wikipedia.org/w/index.php?oldid=1392885831 | 2026 decemberi változat | CC BY-SA 4.0 | harmadlagos |
| `wp-gky` | Wikipedia (en): List of governors of Kentucky | https://en.wikipedia.org/w/index.php?oldid=1392623491 | 2026 decemberi változat | CC BY-SA 4.0 | harmadlagos |
| `wp-gtn` | Wikipedia (en): List of governors of Tennessee | https://en.wikipedia.org/w/index.php?oldid=1393771670 | 2026 decemberi változat | CC BY-SA 4.0 | harmadlagos |
| `wp-up26` | Wikipedia (en): 2026 United States state legislative elections | https://en.wikipedia.org/w/index.php?oldid=1393989234 | 2026 decemberi változat | CC BY-SA 4.0 | harmadlagos |
| `ws-fix` | keresési összefoglalók a kétes cellákhoz (Pacific Island Times, Isla Public Media, Wikisource) | https://www.pacificislandtimes.com/post/cnmi-american-samoa-governors-join-republican-party | 2026-12-30 | csak tények | harmadlagos |
| `res` | a projekt kutatási jegyzete: `facts-states-2026.md` és CSV-táblái (2026-os eredmények, beiktatási napok; a sorok A/B/C megbízhatósági jelzéssel) | `research/facts-states-2026.md` | 2026-12-30 | tények | harmadlagos |

A Wikipedia- és NGA-oldalakról csak tények (név, párt, dátum, szám, kód) kerültek a fájlba, szöveg nem. A táblák `sid` mezője a tábla
forrásait sorolja fel; a soronkénti forrás a `src`, `ps`, `ss`, `fs`, `ds` oszlopokban van.

## 3. A stage-bemenetek újraépítése a nyers adatokból

A felderítő lépés szkriptjei változtatás nélküli másolatként itt vannak:

- `tools/data/us/stage/state-officials/` (27 fájl): `download.sh`, `run_all.sh`, `governors_compare.py`, `governors_current.py`,
  `governors_reconcile.mjs`, `governors_snapshots.py`, `nga_fetch_gov.sh`, `nga_former_list.py`, `nga_parse.py`, `nga_roster.py`,
  `officers_current.py`, `os_districts.py`, `os_people.py`, `os_probe.py`, `people_format.py`, `q_states.rq`, `size_estimate.py`, `txt.py`,
  `wd.mjs`, `wd_chambers.mjs`, `wd_governors.mjs`, `wd_offices.mjs`, `wd_positions.mjs`, `wp.mjs`, `wp_legislatures.py`, `wp_officers.py`,
  `wp_rev.mjs`.
- `tools/data/us/stage/local-officials/` (28 fájl): `run_all.sh`, `p01_universe.py`, `p02_wikidata.mjs`, `p02b_labels.mjs`,
  `p02c_labels_any.mjs`, `p03_wp_pages.mjs`, `p04_wp_city_leads.mjs`, `p05_wd_heads.py`, `p06_wp_lists.py`, `p07_wd_counties.mjs`,
  `p08_dataverse_search.sh`, `p09_wp_infobox.py`, `p10_state_rules.py`, `p11_cities.py`, `p12_spotcheck.mjs`, `p13_wp_mayor_leads.mjs`,
  `p14_counties.py`, `p15_wp_county_leads.mjs`, `p16_wp_mayor_parse.py`, `p17_wp_county_infobox.py`, `p18_manifest.py`,
  `p19_wd_sheriff_da.mjs`, `fix_lookup.mjs`, `q_fips_places.rq`, `q_fix.rq`, `rules_data.py`, `wd.mjs`, `wpinfobox.py`.

A másolatok a felderítés munkakönyvtárának abszolút útvonalait tartalmazzák (az útvonalak listája: README.md, 5. szakasz; benne `raw/`,
`stage/`, `tmp/`). Más könyvtárban futtatáshoz ezeket kell átírni: a `download.sh` és a két `run_all.sh` elején a `B`, illetve `R` változót,
továbbá a `state-officials/wd.mjs` (`RAW`), `wp.mjs` (`RAWWP`), `governors_reconcile.mjs`, `wd_offices.mjs`, `wd_positions.mjs`,
`wd_chambers.mjs` és a `local-officials/wd.mjs` (`ROOT`) állandóit. A két `wd.mjs` a Wikimedia-kérések User-Agent szövegét a
`tools/data/wikidata.mjs` fájlból olvassa. A letöltött fájlokat olvasó Python `-I` kapcsolóval fut; a szkriptek csak a saját könyvtárukból
importálnak.

```
# 1. letöltés a nyers gyorsítótárba (meglévő fájlt nem tölt le újra; gazdánként kb. 0,5 másodperces szünet)
bash tools/data/us/stage/state-officials/download.sh
#    Open States 52 CSV + fejlécek · openstates-core körzetleírások · NGA-oldalak és a 2024. decemberi névsor PDF ·
#    Wikidata SPARQL-lekérdezések · Wikipedia-szócikkek wikiszövege változatszámmal

# 2. a state-officials stage-fájlok a gyorsítótárból (hálózat nélkül, ha a gyorsítótár teljes; pdftotext kell hozzá)
bash tools/data/us/stage/state-officials/run_all.sh

# 3. a local-officials teljes folyamata (a hálózati lépések gyorsítótárazottak; üres gyorsítótárral a Wikidata-lépés kb. 9 perc)
bash tools/data/us/stage/local-officials/run_all.sh
```

Az építő ezekből a stage-fájlokból olvas:

| stage-fájl | előállítója |
|---|---|
| `state-officials/governor_terms_reconciled.csv` (406 sor) | `governors_reconcile.mjs` (NGA + Wikidata egyeztetése) |
| `state-officials/governors_2026-12-30.csv` (55) | `governors_current.py` |
| `state-officials/wp_current_officers.csv`, `wp_state_supreme_courts.csv` | `wp_officers.py` |
| `state-officials/officers_2026-12-30.csv` | `officers_current.py` (a Wikipedia-táblák és a Wikidata összevetése) |
| `state-officials/wd_office_statements.csv` | `wd_offices.mjs` |
| `state-officials/os_chambers.csv` (102), `os_districts.csv` (6 913) | `os_districts.py` |
| `state-officials/legislators_current.csv` (7 445), `chamber_composition.csv` (102) | `os_people.py` |
| `state-officials/wp_legislature_composition.csv` (99), `wp_territorial_legislatures.csv` (9) | `wp_legislatures.py` |
| `local-officials/city_fixes.csv` (5; öt felülvizsgált várossor, `README-fixes.md` 2. rész) | `stage/hist2/fixes/apply.mjs` |
| `local-officials/cities_50k_mayors.csv` (982), `_wd_city_heads.csv` | `p11_cities.py`, `p05_wd_heads.py` |
| `local-officials/wp_mayors_top50.csv` (50) | `p06_wp_lists.py` |
| `local-officials/county_executives.csv`, `counties_heads.csv` | `p14_counties.py`, `p17_wp_county_infobox.py` |
| `census-geo/sldu.csv`, `sldl.csv`, `counties.csv` és a `spine.json` | a `census-geo` család és a közös gerinc (nem ennek a csomagnak a része) |
| `research/facts-states-2026.governors.csv`, `.legislatures.csv`, `.mayors-top50.csv` | a kutatási lépés táblái (nem a felderítő szkriptek kimenete) |

A `local-officials/run_all.sh` más családok fájljait is olvassa: a 982 egység körét a `census-people` nyers népességbecslése adja
(`raw/census-people/popest/2020-2025/cities/totals/sub-est2025.csv`), a megyeneveket a `stage/census-geo/counties.csv`; a
`census-governments` fájljai csak a `state_local_rules.csv`-hez kellenek, amelyet ez az építő nem használ.

## 4. Az építő ellenőrzései (mind teljesül)

- Kormányzók: 406 forrássor → 405 megszakítás nélküli hivatali idő (Paul Cellucci megbízott, majd megválasztott kormányzói sora egy
  szolgálat), 399 személy; minden egységnek pontosan egy hivatalban lévője van 2026-12-31-én; **az 50 tagállam 25 D / 25 R**;
  a megválasztottak beiktatása után **30 D / 20 R** (a 20 tagállami megválasztott kormányzó: 14 D, 6 R).
- Megválasztott kormányzók: a Wikidata 20 jövőbeli hivatali idejének személye és pártja egyezik az NGA választási oldalának győztesével,
  a személy és a beiktatás napja a kutatási táblával (20/20 nap egyezik; az NGA beiktatási napot nem közöl); a három terület és a főváros
  megválasztott vezetője az NGA oldaláról, illetve a kutatási táblából, a napjuk a kutatási táblából való.
- Tisztségviselők: 49 + 56 + 56 Wikipedia-sor; a Wikidata 118 esetben ugyanazt a személyt adja, 8-ban mást, 35-ben nincs sora.
- Törvényhozás: 102 Open States-kamara, 6 913 körzet, 7 445 képviselő; **99 tagállami kamara, 1 973 + 5 413 = 7 386 szavazati jogú hely**
  (Nebraska egykamarás, 49 hely); kamaránként a helyek, a tagok, a betöltetlen helyek, a D, az R, az egyéb és a szavazati jog nélküli
  tagok száma egyezik a `chamber_composition.csv` sorával (összesen 3 499 D, 3 774 R, 74 egyéb, 39 betöltetlen); minden gerincbeli körzetnek
  legalább egy helye van; minden hely gerincbeli körzethez tartozik vagy fel van sorolva; a 2027-re megválasztott összetétel kamaránként
  kiadja a létszámot, a két forrás (Wikipedia-tábla, kutatási tábla) D és R száma egyezik – Alaszka két kamaráját kivéve, ahol a
  Wikipedia-tábla a koalíció és az ellenzék létszámát közli (összesen 3 860 D, 3 486 R, 27 független, 1 zöld, 8 Vermonti Haladó,
  4 betöltetlen = 7 386).
- A kód szerinti körzet-megfeleltetést a TIGER körzetnév is igazolja (a név utolsó tagja a körzet száma vagy betűjele).
- Bíróságok: 52 bíróság, 346 bírói hely; ahol van pártmegoszlás (45), az összege a létszám.
- Városok: 982 sor (824 bejegyzett hely + 158 megyerész), egyedi azonosítókkal; az 50-es lista minden sora egyetlen városi sorhoz köthető,
  polgármestere, pártja és hivatalba lépése egyezik a várostáblával és a kutatási táblával; **41 D / 7 R / 2 független**.
- Megyék: 123 választott megyei vezetői tisztség, mind létező megyéhez kötve.
- Minden oszlopnak van státusza; a fájl a kereten belül van.

## 5. Az oszlopok státusza

„Dokumentált” = megnevezett forrásból, változtatás nélkül. „Becslés” = az építő vagy a felderítő lépés következtetése; a módszer a
`meta.notes`-ban. „Vegyes” = soronkénti státuszoszlop dönt. A kulcs-, sorszám-, tartomány-, forrásjelző- és pontosságoszlopok, valamint
a címszótárak státusza „doc” (a dokumentált sorokból gépiesen következnek); ezeket az alábbi lista nem ismétli.

| oszlop | tartalom, egység, lépték | státusz |
|---|---|---|
| `ppl.n` | név a forrás írásmódjával | dokumentált |
| `ppl.b` | születési év − 1960; −64 = nincs | dokumentált (Open States, Wikidata, NGA) |
| `ppl.x` | nem: 0 férfi, 1 nő, 2 a forrás más értéket közöl, 3 nincs | dokumentált |
| `ppl.q` | Wikidata-azonosító száma; 0 = nincs | dokumentált |
| `ppl.k` | több forrássor egy személlyé vonásának alapja (0–3) | **becslés** (lásd 7. pont) |
| `gov.t.st/p/s/e/par` | hivatali idő: tagállam, személy, első nap, az utód kezdőnapja (−1 = nyitott), párt a kezdetkor | dokumentált (Wikidata + NGA) |
| `gov.sw` | pártváltás hivatali időn belül: [sor, nap, új párt, pontosság]; a negyedik elem csak hónapra (1) vagy évre (2) pontos napnál áll, ilyenkor a nap az időszak első napja | dokumentált (Wikidata keltezett párttagság; AS és MP: a Wikipedia kormányzólistái, 2024-12-23: sajtóhír) |
| `gov.cur`, `gov.cts` | a 2026-12-31-i hivatalban lévő sora; a futó ciklus első napja (−1 a fővárosnál) | dokumentált (NGA; KY, MS, TN javítva: `README-fixes.md`) |
| `gov.el.p/par` | megválasztott kormányzó, párt | dokumentált (NGA, kutatási tábla) |
| `gov.el.s` | a beiktatás napja | **vegyes**: `gov.el.ds` = `w` Wikidata (20), `i` Wikipedia a kutatási jegyzeten át (GU, VI, DC), `r` szabály (MP) |
| `gov.re.s` | újraválasztott kormányzó új ciklusának első napja | **vegyes**: `gov.re.ds` = `i` vagy `r` |
| `off.p/par/s/sel/act/te/tn/ti` | tisztségviselő, párt, hivatalba lépés, kiválasztási mód, megbízott-e, a megbízatás végének éve és megjegyzése, cím | dokumentált (Wikipedia-táblák; kincstárnok és számvevő: csak Wikidata) |
| `inc.p/par` | megválasztott utód, párt (csak ha más tisztségéből dokumentált) | dokumentált |
| `inc.s` | a hivatalba lépés napja | **vegyes**: `inc.ds` = `w` Wikidata (10), `r` a kormányzó beiktatásának napja (15) |
| `ch.n`, `ch.nv` | szavazati jogú helyek; szavazati jog nélküli tagok | dokumentált |
| `ch.vin` | a névsor évjárata | **becslés** (lásd 6. pont) |
| `ch.e27`, `ch.e27v`, `ch.alt`, `ch.coal`, `ch.up`, `ch.nu` | a 2027-re megválasztott összetétel, benne betöltetlen helyek, a második forrás eltérő számai, koalíció, volt-e választás 2026-ban (`y` minden helyre, `h` a helyek egy részére, `n` nem), és hány hely volt soron | dokumentált, harmadlagos (`ch.e27s`: `d` két forrás egyezik, `c` eltérnek, `a` pártonkívüli testület tagjainak pártkötődése, `t` területi tábla) |
| `ch.nm`, `ch.ti` | a kamara neve, a tagok címe | dokumentált |
| `mag.u`, `mag.l` | a körzet helyeinek száma | dokumentált (Open States körzetleírás + TIGER) |
| `seat.p`, `seat.par` | a hely betöltője és pártja | dokumentált (Open States) |
| `xd.lab`, `xd.n` | gerincen kívüli körzet címkéje, helyei | dokumentált |
| `xd.cty` | a lebegő körzet megyéje a körzet nevéből | **becslés** |
| `lead.p` | kamarai vezető | **vegyes**: `lead.m` = `e` pontos név (35), `r` névszabály (12) |
| `lead.s` | a vezetői tisztség kezdete | dokumentált (Wikidata) |
| `lead.pre` | a vezetői állítás a választás előtti-e, miközben a névsor már az új tagoké | **becslés** |
| `ct.nm/n/bd/cj/cjy/sel/ty/ra` | bíróság neve, létszáma, pártmegoszlása [D, R, független, betöltetlen] vagy `null`, elnöke, az elnökség kezdőéve, kiválasztás, ciklushossz (−1 = élethosszig), nyugdíjkorhatár | dokumentált (Wikipedia) |
| `city.p/par/s/t/f/nj/ne`, `city.inc` | vezető, pártmegjelölés, hivatalba lépés, cím, az önkormányzat formája, jogi pártonkívüliség, következő választás, megnevezett utód | dokumentált (soronkénti forrásjel: `ps`, `ss`, `fs`) |
| `city.c` | megbízhatósági betű (h, m, l, n) | **becslés** (az egyező források száma) |
| `city.cn` | a vezető nevének forrásütközése: `-` nincs (725 sor), `r` megoldott (76), `u` megoldatlan (181) | **becslés**: a felderítő megjegyzéseiből képzett szabály. `r`, ha a felderítő feloldotta, vagy az eltérés írásváltozat, becenév, a hivatalban lévő kezdőnapja előtti állítás, vagy 1936 előtt született (nyilvánvalóan korábbi) személy; minden más `u` |
| `t50.row`, `t50.el` | a lista sorrendje, a megnyert választások évei | dokumentált |
| `cx.t/p/par/s` | megyei vezetői tisztség, betöltője, pártja, hivatalba lépése | dokumentált |
| `cx.cf` | megbízhatósági betű | **becslés** |

## 6. Törvényhozások: vegyes évjárat és körzet-megfeleltetés

**Évjárat.** Az Open States 2026-12-28…29-i névsora vegyes: ahol az új ciklus novemberben vagy decemberben kezdődött, már a 2026-ban
megválasztott tagok szerepelnek, máshol még a leköszönők. A `ch.vin` jelzést a felderítő lépés a névsor pártonkénti összegéből és a Wikipedia
törvényhozási táblájának két állapotából (2026-10-15, 2026-12-28) vezette le, ezért becslés. Az építő ezt a kutatási tábla választás előtti
(`dem_before`, `rep_before`) és utáni (`dem_2027`, `rep_2027`) számaival pontosítja: a kisebb eltérésű állapot évjáratát adja; ahol a két állapot azonos,
a másik kamara egyértelmű (legalább 5 hellyel eldőlő) évjáratát veszi át (`q` vagy `o`); ahol a kamara csak néhány hellyel dőlne el, és a másik kamara
egyértelműen ellentmond, a jelzés `u` (Iowa szenátusa). Az építő ellenőrzi, hogy a mindkét kamarában egyértelmű 14 tagállamban a két évjárat azonos. A jelzést a `ch.up` oszloppal (volt-e rendes
választás 2026 novemberében) együtt kell olvasni; erre szolgál az olvasó `chamberVintageHu()` függvénye.

| a 99 tagállami kamara | db | a játékban |
|---|---|---|
| volt választás, a névsor már a megválasztott tagoké (`p` 21, `q` 10) | 31 | a 2026-ban megválasztott tagok |
| volt választás, a névsor a leköszönő tagoké (`o`) | 54 | a leköszönő tagok; a megválasztottak neve **nincs dokumentálva** |
| volt választás, az évjárat nem dönthető el (`s` 1: Wyoming szenátusa; `u` 2: Iowa szenátusa, Nebraska) | 3 | nem dönthető el |
| nem volt rendes választás (`s` 9, `p` 1: Louisiana alsóháza, `o` 1: Mississippi szenátusa) | 11 | a hivatalban lévő tagok |

A felderítő katalógus „47 leköszönő évjáratú kamarája” tehát 46 választáson átesett kamara és Mississippi szenátusa, ahol nem volt
választás (ez a felderítő jelzés volt; az építő pontosítása után 54 a leköszönő évjáratú kamara; a névsor Mississippiben a tábla korábbi állapotával egyezik). A megválasztott tagokat az építő sehol nem találja ki: a 2027-re megválasztott
összetétel csak pártonkénti összeg (`ch.e27`), a Wikipedia-táblából és a kutatási táblából. Két kamarában a két forrás eltér, mindkét szám
szerepel: Georgia alsóháza 92–88 (másik forrás: 91–89), Texas alsóháza 82–67 és 1 betöltetlen (másik forrás: 83–67). Nebraska pártonkívüli
törvényhozásánál a 18 D / 30 R / 1 független a tagok pártkötődése harmadik fél szerint (`e27s` = `a`), a névsorban mind a 49 tag
pártonkívüli (NP). Alaszkánál a forrás a kormányzó koalíciót is közli (`ch.coal`: alsóház 25–15, szenátus 11–9).

**Körzet-megfeleltetés** (Open States körzetcímke → TIGER GEOID a gerincben), helyek szerint a 7 480 szavazati jogú helyre
(7 386 tagállami + 13 fővárosi + 81 Puerto Ricó-i):

| mód | helyek | körzetcímkék | szabály |
|---|---|---|---|
| pontos | 6 600 | 6 307 | szám → háromjegyű kód (`8` → `008`); szám és betű → kétjegyű szám és betű (`1A` → `01A`: Maryland, Minnesota, Észak- és Dél-Dakota alkörzetei); egyetlen betű → `00A` (Alaszka szenátusa); a címke betűre azonos a TIGER névvel (a főváros kerületei). A találatot a TIGER név utolsó tagja is igazolja. |
| szabály szerint | 792 | 559 | Idaho alsóháza: az `1A` és `1B` címke az 1. körzet két helye (70 hely); névegyeztetés írásjelek, „and”/„&”, „District” utótag és sorszámnevek egységesítésével: Massachusetts szenátusa 40 és alsóháza 160, Vermont szenátusa 30 és alsóháza 150, New Hampshire alsóházának alapkörzetei 342 hely |
| nincs TIGER körzet (felsorolva az `xd` táblában) | 88 | 43 | New Hampshire 39 lebegő körzete (58 hely; több alapkörzetet fednek, határuk nincs a TIGER-ben); a fővárosi tanács elnöke (1) és 4 listás helye; Puerto Rico szenátusának 12 és alsóházának 13 listás helye |
| szavazati jog nélkül (felsorolva) | 4 | 4 | Maine törzsi képviselői (Houlton Band of Maliseet Indians, Mi'kmaq Nation, Passamaquoddy Tribe, Penobscot Nation) |

Egyetlen hely sincs találgatással körzethez rendelve. A többfős körzetek (Arizona, New Jersey, Washington, Idaho, Észak- és Dél-Dakota
alsóháza, Maryland három-, két- és egyfős körzetei, Nyugat-Virginia és Vermont szenátusa, New Hampshire és Vermont alsóháza, Puerto Rico
szenátusának nyolc kétfős körzete) a `mag` oszlopban kapják a létszámukat. A helyek sorrendje kamaránként: a gerinc körzetsorrendje,
körzeten belül a tagok vezetéknév szerint, a betöltetlen helyek a körzet végén; utána a gerincen kívüli körzetek (lebegő, elnöki, listás,
törzsi). A helysorszám (`seatNo`) ezért nem hivatalos helyszám – kivéve Idahót, ahol az 1. hely az A, a 2. a B.

Névsor nélküli testületek: Amerikai Szamoa két háza, Guam, az Északi-Mariana-szigetek két háza és a Virgin-szigetek törvényhozása; ezeknél
csak a létszám és a Wikipedia-tábla 2026-12-28-i pártmegoszlása szerepel (`e27s` = `t`). Puerto Rico szenátusánál a tábla (19 PNP, 5 PPD,
2 PIP, 1 PD, 1 független) és az Open States névsora (18 PNP, 6 PPD, 2 PIP, 2 független) eltér; mindkettő a fájlban van.

**Kamarai vezetők.** Csak az a Wikidata-állítás került be, amelynek személye a kamara névsorának tagjaként azonosítható: 47 sor
(33 házelnök, 6 szenátusi elnök, 8 ideiglenes elnök; 3 jövőbeli kezdetű: Michigan és Wisconsin megválasztott házelnöke, Ohio szenátusának
megválasztott ideiglenes elnöke). Elvetve 5: New Hampshire szenátusi elnöke és Pennsylvania szenátusának ideiglenes elnöke (választás előtti
állítás, a megválasztott tagság többsége más párté), New Hampshire és Nevada házelnöke (nem tagja a névsornak), Ohio házelnöke (kézi kizárás:
az állítás az építő tudomása szerint 2025 januárja óta elavult; a gyorsítótárból nem ellenőrizhető). Ezeknél a tisztség „nincs dokumentált
adat”. A `lead.pre` jelzés: 11 sornál 1 (választás előtti állítás, a névsor már az új tagoké – a vezető személye változhatott), 0 sornál nem
dönthető el.

## 7. Személyazonosság

Egy személy egy sor a `ppl` táblában. Több forrássort az építő csak három esetben von össze (`ppl.k`):

- `1` – közös Wikidata-azonosító (10 személy);
- `2` – azonos névkulcs ugyanabban a tagállamban, **kézzel átnézett listáról** (az építő `REVIEWED` listája, 24 tétel, pl. Kansas megválasztott
  kormányzója = a 8. körzet szenátora; Union City polgármestere = New Jersey 33. körzetének szenátora, azonos születési évvel), vagy a kamarai
  vezető pontos neve a kamara névsorában (összesen 59 személy);
- `3` – kamarai vezető névszabállyal: azonos vezetéknév, és a keresztnév első három betűje egyetlen tagra illik (12 személy).

Minden más névegyezést az építő külön személyként hagy, és a jelentésben felsorol (16 közel azonos nevű csoport, mind különböző személy vagy
nem ellenőrizhető). Nem ellenőrizhető, ezért nincs összevonva: Guam korábbi kormányzója (Eddie Calvo, 1961) és megválasztott
kormányzóhelyettese (Edward Calvo). A törvényhozók egymástól mind különböző személyek (7 445). 48 pontosan azonos név több tagállamban
is előfordul, ezek mind külön személyek (külön sorok); a `realNames()` minden nevet egyszer ad vissza (8 997 név), és mellettük a rövidített és a becenévvel képzett alakokat (összesen 9 629).

Születési év: 4 297 személynél; nem: 7 981-nél (5 297 férfi, 2 684 nő), 17-nél a forrás más értéket közöl, 1 050-nél nincs adat;
Wikidata-azonosító: 1 115-nél. Öt kormányzó születési éve eltér az NGA és a Wikidata szerint: a Wikidata éve szerepel.

## 8. Ahol a szerződés választást hagyott

- A megválasztott kormányzók táblája **24 soros**: a 23 megválasztott kormányzó (20 tagállam, GU, MP, VI) és a főváros megválasztott
  polgármestere, mert a főváros polgármesterei a kormányzói táblában szerepelnek. A 30 D / 20 R ellenőrzés az 50 tagállamra vonatkozik.
- A 20 Wikidata-dokumentált megválasztott kormányzó jövőbeli hivatali ideje a hivatali idők táblájában is szerepel (kezdőnap 2026-12-31 után).
- Az újraválasztottak táblájában 14 sor van a 15 újraválasztott kormányzóból: Hawaii kormányzója 2026-12-07-én már megkezdte új ciklusát
  (ezt a `gov.cts` mutatja).
- Összetett pártcímkénél az első (helyi) párt számít; a minnesotai DFL = D. Puerto Rico kormányzóinál mindig a helyi párt áll (PNP, PPD),
  ahogyan a törvényhozás táblájában; az NGA két személynél az országos pártot közli (D, R), erre nincs mező. Az Északi-Mariana-szigeteken a Covenant párt jele `O`.
- A részben megújuló kamarák (27 felsőház és Észak-Dakota alsóháza) `ch.up` jele `h`, a soros helyek száma a `ch.nu` (Wikipedia, a 2026-os törvényhozási választások táblája);
  az építő a Book of the States 2021 osztálylétszámaival veti össze (eltérés legfeljebb egy hely). Hogy mely helyek voltak soron, nincs a csomagban.
- Az `U` tisztségjel számvevőt vagy pénzügyi ellenőrt (comptroller, controller) jelent; a sor szabálykulcsát (`exec.aud` vagy `exec.comp`) az `officerRuleKey` adja a cím alapján (pénzügyi ellenőr: CA, CT, IL, MD, NY, SC, TX).
- A megválasztott kormányzóhelyettesek pártját az építő nem vezeti le a közös listából: csak akkor adja meg, ha a személy más, e fájlban
  szereplő tisztségéből dokumentált (6 a 25-ből).
- Az 50-es polgármesterlista következő választási évét a kutatási tábla négy helyen frissíti a 2026-os eredmény alapján (Louisville, Raleigh,
  Oakland, Washington; `t50.fix`).
- A megyei táblában a 123 választott megyei vezetői tisztség mellett 30 további megye szerepel, ahol a megye Wikipedia-adatlapja megnevez egy
  választott vezetőt (megyei bíró, testületi elnök); ezeket az `x` = 0 jelzi. Hat kinevezett hivatalvezető (manager, administrator, chief
  executive officer, executive director) kimaradt.
- Kincstárnok és számvevő csak ott szerepel, ahol a Wikidata egyetlen, ellentmondásmentes, nyitott végű állítást ad (13 + 20). Öt állítást az
  építő elvetett: Idaho számvevője (ugyanaz a személy más tagállam azonos tisztségénél is szerepel), Nyugat-Virginia számvevője (a személynek
  későbbi tisztsége van), New Jersey kincstárnoka (lezárt állítása is van ugyanerre az időre), Oregon kincstárnoka (a Wikipedia-tábla szerint
  azóta más tisztséget tölt be), Észak-Karolina kincstárnoka (kézi kizárás: az építő tudomása szerint 2025 januárja óta elavult állítás; a
  gyorsítótárból nem ellenőrizhető).
- Három város vezetője kimaradt, mert az egyetlen forrás hibás Wikidata-állítás: Vista (Kalifornia; nem amerikai párt – tévesen kapcsolt
  elem), St. George (Utah; születési év 1884), Manchester (Connecticut; születési év 1930).

## 9. Ismert hiányok – a játék „nincs dokumentált adat” szöveget mutat

- A leköszönő évjáratú 54 kamara (és a 3 eldönthetetlen évjáratú: Nebraska, valamint Iowa és Wyoming szenátusa) 2026-ban megválasztott tagjai név szerint. Pótlás: az Open States
  fájljainak újbóli letöltése a 2027. januári alakuló ülések után (`download.sh` 1. lépés), majd `run_all.sh` és az építő.
- A törvényhozási helyek betöltésének napja (az Open States nem közli): a `chamberSeats().since` mindenütt −1.
- A területi törvényhozások tagjai név szerint (Amerikai Szamoa, Guam, Északi-Mariana-szigetek, Virgin-szigetek).
- A legfelső fokú bíróságok bírái név szerint; az elnök neve 51 bíróságnál van meg (Coloradónál nincs), a pártmegoszlás 45-nél (nincs:
  Arkansas, Kentucky, Montana, Nevada, Dél-Karolina, Virginia, Wisconsin). A bírósági elnökök születési éve és neme 47-nél hiányzik.
- Tanfelügyelők; többségi és kisebbségi vezetők; a kamarai vezetők ott, ahol nincs sor (a 99 tagállami kamarából 57-ben nincs dokumentált
  vezető; a fővárosi tanács és Puerto Rico két háza vezetője sincs meg).
- Kincstárnok csak 13, számvevő csak 20 egységnél szerepel; pártjuk és kiválasztási módjuk sehol sincs dokumentálva.
- A megválasztott utódok (22 kormányzóhelyettes, 1 főügyész, 1 államtitkár, 1 számvevő) pártja 19 esetben. Hét egységnek nincs
  kormányzóhelyettese (AZ, ME, NH, OR, WY, DC, PR): ez nem hiány.
- New Hampshire lebegő körzeteinek területe (csak a megyéjük ismert).
- Városok: 108 egységnél nincs megnevezett vezető; pártmegjelölés 595-nél, hivatalba lépés 550-nél, a tisztség címe 99 megnevezett vezetőnél,
  az önkormányzat formája 251-nél hiányzik; a jogi pártonkívüliség és a következő választás éve csak az 50 legnagyobb városra dokumentált;
  a polgármesterek neme szinte sehol (7), születési éve 183-nál van meg.
- Két személynek (Odessa és Vacaville korábbi polgármestere) a mai állapotban nincs tisztsége: a sorszámuk és a kulcsuk maradt, mert a `hist-offices.json` 2021-es sorai rájuk hivatkoznak.
- Városok, forrásütközés: 181 sorban a források más-más vezetőt neveznek meg (22 `h`, 153 `m`, 5 `l`, 1 `n` megbízhatóságú). A csomag a legjobban alátámasztott nevet adja, de a `h` nélküli megoldatlan sorokat
  a motor nem ültetheti be névvel (`mayorRows().seatable`).
- **Utódok:** a 2026 novemberében megválasztott főügyészek, államtitkárok, kincstárnokok és számvevők közül csak három ismert (1–1 főügyész, államtitkár és számvevő). Ahol nincs `inc` sor, ott az utód
  **nem dokumentált** – ez nem jelenti, hogy a hivatalban lévő marad. A másik tisztségbe lépők megüresedő helyét a közös olvasó vezeti le (`pendingTransitions()`, `out` sorok, `d` minőség).
- Megyék: a 123 tisztségből 63 betöltője nincs megnevezve; párt 49, hivatalba lépés 10 sornál van.
- Seriffek, ügyészek, megyei és városi testületi tagok, iskolaszéki tagok: nincs forrás, a csomag nem tartalmazza őket.
- A kormányzói hivatali idők a forrás napjaival szerepelnek: öt átadásnál a két sor 1–4 nappal átfedi egymást (DC 2007, HI 1994, MT 1993,
  RI 1995, AS 2021), kettőnél 3–4 nap hézag van (NJ 2002, SD 2003). Egy adott nap kormányzója: az utolsó sor, amelynek kezdőnapja nem
  későbbi a napnál. Két hivatali időnek nincs dokumentált pártja.

## 10. Tudnivalók az olvasóról (`src/usa/pack-people-state.ts`)

- Minden lekérdezés lusta és gyorsítótárazott; a visszaadott tömböket nem szabad módosítani.
- `realNames()`: a csomag minden valós személyneve egyszer (a kitalált nevek ellenőrzéséhez), a forrás írásmódjával (középső kezdőbetű, „Jr.” utótag, idézőjeles becenév előfordul), továbbá
  a `nameForms()` alakjai: „keresztnév vezetéknév”, becenév + vezetéknév, mind ékezet nélkül is. Az összehasonlító kulcsot a hívó képezi. A név elé írt címet (Mayor, Dr., Hon. …) az építő levágja.
- `statePerson(row)`: `{ name, born (0 = nincs), sex (0 férfi, 1 nő, 2 más, 3 nincs), qid (0 = nincs), link }`. Más csomag személyeihez
  (pl. a szövetségi törvényhozókhoz, akik közül többen megválasztott kormányzók) a Wikidata-azonosító vagy a név köt.
- `governorsNow()` 56 elemű, tagállamindex szerint; `governorsElect()` 24 sor (benne a főváros); `governorTerms()` a 20 jövőbeli hivatali időt
  is tartalmazza; `governorPartyOn(term, day)` a hivatali időn belüli pártváltást is követi.
- `stateChambers()` 108 sor; `stateChamberRow(st, 'U' | 'L')` (Nebraska és az egykamarás testületek: `'U'`); `chamberSeats(row)` a helyek a fenti
  sorrendben: `district` gerincindex vagy −1, `extra` az `extraDistricts()` sora vagy −1, `person` −1 = betöltetlen, `since` mindig −1.
  `districtMagnitudes('U' | 'L')` a gerinc teljes hosszában ad létszámot (a főváros 8 és Puerto Rico 8 + 40 körzete is benne van).
- `cityHeads()` csökkenő 2025-ös népesség szerint; a `geoid` 7 jegyű (bejegyzett helynél tagállam + helykód, megyerésznél a megyerész kódja),
  a `unitKind` `p` vagy `m`; a `confidence` mellett a `conflict` (`-`, `r`, `u`) külön mező, mert `h` és `m` megbízhatóság mellett is lehet megoldatlan ütközés; a `places.json` soraihoz a `placeIndexByGeoid(geoid)` köti (mind a 982 azonosító megvan ott – a teszt
  ellenőrzi). `top50Mayors()[i].city` a `cityHeads()` sora.
- `countyHeads()` megyeindex szerint növekvő; `executiveOffice` jelzi, hogy a megye szerepel-e a 123 választott megyei vezetői tisztség között.
- A magyar megnevezések: `STATE_PARTY_HU`, `STATE_OFFICE_HU`, `SELECTION_HU`, `TERM_NOTE_HU`, `VINTAGE_HU` és `chamberVintageHu()`,
  `ELECTED_STATUS_HU`, `EXTRA_KIND_HU`, `LEADER_HU`, `COURT_SELECTION_HU`, `CITY_TITLE_HU`, `FORM_HU`, `CONFIDENCE_HU`, `CITY_CONFLICT_HU`, `CITY_SOURCE_HU`,
  `DATE_STATUS_HU`, `DATE_PRECISION_HU`, `PERSON_LINK_HU`, `STATE_SEX_HU`.
