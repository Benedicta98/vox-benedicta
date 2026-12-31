# `history.json` – az öt történelmi kezdőnap tényei és a népesség 2000 óta

Építő: `build-history.mjs` · olvasó: `src/usa/pack-history.ts` · teszt: `tests/usa-data-history.test.ts` · méret: 145 261 bájt (keret: 170 000).
Futtatás: `node tools/data/us/build-history.mjs`. Bemenet: `$US_STAGE/hist/{legislatures,federal,population}/`; hálózatot nem használ, két futás bájtra azonos.

A kezdőnapok (egy-egy elnöki ciklus első teljes napja): 2001, 2009, 2017, 2021 és 2025 január 21.; a 107., 111., 115., 117. és 119. Kongresszus.
Minden kezdőnaphoz kötött sor azt mondja, ami **azon a napon dokumentált tény** volt. Egyetlen kivétel a 2020-as népszámlálás szerinti mandátumelosztás a 2021-es kezdőnap függő tényei közt: 2021-04-26-án tették közzé (`published_after_start`). A személyekről csak semleges hivatali adat áll itt: ki milyen posztot töltött be, milyen párttal, mióta.

## 1. Táblák és olvasók

| tábla | olvasó | sorok | minőség | tartalom |
|---|---|---:|---|---|
| `start` | `histStarts`, `histStartAt` | 5 | – | nap, Kongresszus, a hatályos mandátumelosztás népszámlálása, a népességbecslés éve, az utolsó elnökválasztás |
| `leg` | `histLegComposition(day)` | 534 | 190 `c`, 308 `t`, 36 `d` | kamarák létszáma, pártjai, üres helyei, irányítása |
| `lead` | `histLeaders(day)` | 161 | 30 `o`, 131 `t` | kongresszusi és pártvezetői posztok betöltői |
| `cab` | `histCabinet(day)` | 110 | 75 `o`, 35 `t` | 22 kabinetposzt × 5 nap |
| `pend` | `histPending(day)` | 44 | 8 `o`, 1 `c`, 35 `t` | eldöntött, de később hatályosuló tények |
| `seat` | `histSeatNotes(day)` | 16 | soronként | betöltetlen és kétes szövetségi helyek |
| `pop.st`, `pop.cen` | `histStatePop(év, fajta)` | 27 + 3 év × 56 | `o` | tagállami becslés 2000–2026; népszámlálás 2000, 2010, 2020 |
| `pop.cty` | `histCountyPop(év)`, `histCountyPopFlags`, `histCountyPopGrades` | 6 év × 3235 | `o`; `sum` és `alloc` jelzővel `d` | megyei becslés 2000, 2008, 2010, 2016, 2020, 2024 |
| `pop.v18`, `pop.vt` | `histVotingAge(év, fajta)` | 26 + 1 év × 52 | becslés `d`, népszámlálás `o` | 18 éven felüliek és ugyanannak a fájlnak a teljes népessége |
| `src`, `meta` | `histSource(id)`, `historyMeta`, `historySourcesOf` | | | források |

A megadott napra vonatkozó függvények csak a pontos kezdőnapra adnak sort, minden más napra üres listát.
A személyek a szövetségi személytár állandó kulcsával szerepelnek a fájlban; a közös sorszámot (`gi`) az olvasó keresi ki, így a személytár bővítése nem rontja el a sorokat.

### Törvényhozások
- `ch`: az egyetlen kamara is `U` (NE, DC, GU, VI). `by`: csak a legalább egy hellyel bíró pártok; a felsorolt helyek és a `vacant` összege mindig a `seats`.
- Pártkód csak meglévő kód lehet, a saját tagállamában ellenőrizve: `Independent` → `I`; `PNP`, `PPD`, `PIP`, `PD` (PR); `Progressive` → `PRG` (VT); `Green` → `G`; `Lib` → `L`; `Independence` → `IPM` (csak MN, ilyen sor nincs).
  Minden más címke `O`, az eredeti alak a `lab` mezőben: `MVC`, `Covenant`, `ICM`, `Independent Party`, `non-major` (az adatkészlet egyetlen „egyéb” száma), New York `Independence` helye.
- Pártonkívüli kamara (NE, AS): `by` üres, `vacant` −1.
- Az akkori létszám eltérhet a maitól: 2001 NY felsőház 61, ND 49 / 98, RI 50 / 100; 2009 NY felsőház 62. Az építő csak ezt a hat eltérést engedi meg a szabálytáblához képest.
  A területeknél az eltérés megengedett, mert a Puerto Ricó-i kamarák mérete választásonként változott: felsőház 28, 31, 30, 27, 28; alsóház 2009-ben 54, 2025-ben 53.
- **Nincs sora** (nem találtunk forrást): 2001 – Amerikai Szamoa, Északi-Mariana-szigetek, Virgin-szigetek; 2009 – az Északi-Mariana-szigetek felsőháza.
- Nem dokumentált irányítás (`control` üres, a pártonkívülieken túl): alaszkai alsóház 2021, minnesotai alsóház 2025, Északi-Mariana-szigetek alsóháza 2021.
- `note`: a `tie…` kódok csak egyenlő helyszámnál állhatnak. Minnesota alsóháza 2025: 66 D, 67 R, 1 üres hely; az irányítás aznap vitatott volt (`control_disputed_on_the_start_day`), ezért a `control` üres.
- `conf`: csak azonos pártmegoszlású forrás. Puerto Ricónál a teljes megoszlás számít, nem az összeg; ahol a forrás egyetlen „egyéb” számot ad (`bos2021`), ott a PNP, a PPD és a többiek összege.
- Puerto Rico, 2021 felsőház: 12 PPD, 10 PNP (a kamara lapjának 2021-01-19-i változata, a Book of the States 2021 és két további lap); a választási összesítő lap 13–9-et ír. 2025 alsóház: 51 választott és két, a kisebbségi pártoknak adott hely (mindkettő PIP);
  az utolsó hozzáadott tag hivatalba lépésének napja (2025-01-08) keresési összefoglalóból ismert. 2001 alsóház: 29–21–1, egy másik lap 30–20–1-et ír.
- Massachusetts alsóháza 2025: egy dokumentált üres hely; a kamara 2025-01-13-i lapja kettőt jelez (132 D, 25 R, 1 független, 2 üres), a másodikra nincs dátumozott forrás.
- `flag`: `asof_year` / `asof_month` / `asof_election` (a szám az ülésszakra, a hónapra, illetve a választásra dokumentált), `event_adjusted` (dokumentált megüresedéssel vagy párttagság-változással kiigazítva), `single_source`,
  `other_detail_from_second_source`, `disputed_second_figure` (9 sor: egy másik, hasonló rangú forrás más számot ad), `end_of_vacancy_not_documented`, `start_of_vacancy_not_documented`, `one_vacancy_possible` (6 sor), `day_of_one_vacancy_disputed`, `party_split_disputed` és hasonlók.

### Vezetők és kormány
- `since` csak napra pontos adatnál szám; ha a forrás csak évet ad, `null`, és az év a `sinceIso` mezőben áll. A házelnöknél a megválasztás napja az adott Kongresszusra.
- Több betöltője van egyszerre: 2017 és 2021 `sdcd`, `sdcv`; 2025 `sdcv`, `sdds`. A csomag vezetői története egy posztra egy személyt ad: 2025-ben a `sdcv` (`W000817`) és a `sdds` (`S001194`) további betöltő csak itt szerepel.
- Új posztkulcs: `dscc`. Az alelnök (`pos`) az alelnöki ciklusokból ellenőrzött, mert a csomag vezetői történetében nincs sora.
- `status`: `in` hivatalban, `cont` az előző kormányból maradt, `vac` nincs beiktatott vezetője, `none` a poszt még nem létezett. Megbízott vezetőt a tábla nem nevez meg; `acting` = a forrás ideiglenes vezetőt mutat, `acting_u` = nem dönthető el, hogy üres vagy megbízott vezeti.
- `not_in_pack`: a betöltő dokumentált, de nem személye a csomagnak (`gi` −1). A nyolc ilyen sort (CIA 2001 és 2009, WHCOS 2001, 2017, 2021 és 2025, OMB 2009, DNI 2021) az építő név szerint oldja fel a szövetségi személytárból;
  a személyek felvétele után ilyen jelző nem marad. Ha egy névre két személy illik, az építő figyelmeztetést ír ki, és a poszthoz felvett, azonos nevű személyt választja (ma nincs ilyen).

### Függő tények
- Fajták: `apportionment`, `appointed_senator`, `senate_appointment`, `house_special`, `announced_departure`, `contested_election`, `state_rule`. A részleges dátum pontossága az `…Iso` mezőben látszik; a napsorszám csak teljes napnál van meg.
- `state_rule` értéke: a kutatási tábla értéke (RI), különben a szabálytábla azon változása, amelynek napja a sor hatályával vagy – ha a szabálytábla az elfogadás napját írja (NY `avr`) – a döntés napjával azonos. Egy sornál nincs ilyen változás
  (LA `prim.type.house`), ott az érték `null`.
- `published_after_start`: a 2020-as népszámlálás szerinti elosztást 2021-04-26-án tették közzé. A számlálás a kezdőnap előtti, az eredmény nem volt ismert; a motor dönt a használatáról.
- `decided_u`: a döntés napja nem dokumentált (CA-32 2001, LA-2 2021). A LA-2 lapja a kormányzói kiírást 2021-01-21-i megtekintéssel idézi (`decision_seen_by_start`), ezért a napjai megmaradtak.

## 2. Mi maradt ki, mert csak később derült ki
| előkészített oszlop vagy jelző | döntés |
|---|---|
| vezetők `to` oszlopa, `conflict_to` | kimaradt: a poszt vége a kezdőnap után van |
| kormány `first_holder_from=…` | kimaradt: a később létrehozott poszt első betöltésének napja |
| helyek `no_seat_before_2009` | új neve `no_seat` |
| kinevezett szenátorok `effective` napja (MO-1, CA-3, OH-3, FL-3) és a `page_lists_no_election` jelző (DE-2, IL-3) | **mind kimaradt**: a Szenátus lapjának ez az oszlopa a kezdőnap utáni választásokról szól, ezért a nap megléte és hiánya is utólagos tudás; mindegyik sor egyformán `effective_u` |
| `senate_appointment` CO-3 `effective=oath` | kimaradt: a kezdőnap utáni eskü napja |
| `announced_departure` PA-9 `effective`, `special_election_set_after_start`, `effective_day_conflict` | kimaradt: a távozás megvalósult napja (három forrás három napot ad) |
| CA-32 2001 két választási napja | kimaradt: az egyetlen forrás a megtartott választást írja le, a kiírást nem idézi |
| `effective=realised_day` (AK, CA, WV `avr`), `effective=first_election_in_pack` (MS `gen.runoff`) | a hatály ismeretlen |
| ME `rcv` 2018-06 | `2018`: a forrás szerint „2018-tól”, a június az első tényleges alkalmazás |
| `later_rule_change_after_start`, `pack_change_day=…` (LA, NY) | kimaradt; a sor az elfogadáskori állapotot adja (`as_enacted`) |
| megyei becslés 2001, 2009, 2017, 2021 nyarára | kimaradt: a kezdőnap utáni időpont, a kezdőállapothoz nem kell. A 2025-ös sor a `units.json`-ban van (`countyPop2025`) |

Nem utólagos tudás, csak munkaközi adat, ezért maradt ki: nevek (a kulcs elég), bioguide-oszlop, `pack_holder`, `new_key`, `dates_from` (a forrás a `src` listába került), `unmarked_temporary_row`, `credentials_in_order`, `sizes_confirmed_by`,
`not_in_pack_rule_table`, az eltérések táblái (`conflicts.csv`), a `count` sorok (az építő és a teszt ellenőrzésre használja).

Megmaradt korlát: a **népességi** sorozat az adott július 1-jére vonatkozik, de a 2000–2009-es és 2010–2019-es értékeket az évtized lezárása után számolták ki. Ez a napra vonatkozó legjobb dokumentált érték, nem az, ami akkor nyomtatásban megvolt.
A tagállami és a szavazókorú tábla kezdőnap utáni éveket is tartalmaz: a motor csak a `popYear` évig olvassa kezdőállapotként. A `src` forráscímei és címei között vannak kezdőnap utáni kiadványok.

## 3. Népesség: a kiadások
- 2000–2009 és 2010–2019: népszámlálások közti végleges sorozat. 2020-tól a tagállami adat a 2026-os, a megyei és a korcsoportos a 2025-ös kiadás; ezért 2020-ban és 2024-ben a megyék összege kissé eltér a tagállami számtól
  (a legnagyobb: Florida 2024, −115 362). Mindkettő úgy áll itt, ahogy közzétették. A 2009/2010-es és a 2019/2020-as illesztésnél a különbség nem tiszta növekedés.
- Megyék: a mai megyebeosztás szerint. `recode` ugyanaz a terület régi kóddal; `sum` teljes részek összege (Connecticut 9 régiója 2020 előtt, Bedford); `alloc` becsült megosztás (AK Chugach és Copper River, Petersburg és Prince of Wales–Hyder, 2000 és 2008).
- Szigetterületek (AS, GU, MP, VI): csak népszámlálás van. A tagállami becslés `NaN`; a megyei sorban 2000, 2010, 2020 a népszámlálási szám (`census`), 2008, 2016, 2024 `NaN` (`none`).
- Szavazókorúak: 2000–2025, 50 tagállam, DC és Puerto Rico. Aránynál a `total` a nevező. Az állampolgárságot a forrás nem méri, ezért ez nem a választójogosultak száma. 2026-ra nincs adat.
- A 2020-as megyei népszámlálási számok a `pop2020('cty')` függvényben vannak; Connecticut két régiójában az előkészített tábla 363 fővel máshogy oszt, ott a csomag értéke érvényes.

## 4. Források
| forrás | azonosító | licenc | mihez |
|---|---|---|---|
| U.S. Census Bureau, népességbecslések (`www2.census.gov/programs-surveys/popest/`) és népszámlálási fájlok (`www2.census.gov/census_2000/`, `…/decennial/2020/`) | `co00int`, `sub20int`, `co25`, `nst20int`, `nst26`, `ag00`, `ag20`, `ag25` … | közkincs | népesség |
| U.S. Census Bureau, Statistical Abstract 2002, 2010, 2011 (az NCSL számai) | `sa2002`, `sa2010`, `sa2011` | közkincs | törvényhozások, ellenőrzés |
| U.S. Census Bureau, mandátumelosztás 2000, 2020 | `census-…` | közkincs | függő tények |
| C. Klarner, State Partisan Balance Data, a `csppData` 0.2.61 csomagból (`github.com/correlatesstatepolicy/csppData`) | `klarner` | GPL-3 csomag, csak tények | törvényhozások 2001, 2009 |
| Council of State Governments, Book of the States 2021 | `bos2021` | csak tények | ellenőrzés |
| Clerk of the House (`clerk.house.gov`), Senate (`www.senate.gov`) | `clerk-…`, `sen-…` | közkincs | vezetők, kormány, helyek, kinevezések |
| `unitedstates/congress-legislators` | `congress-legislators` | CC0 | helyek, vezetők napjai |
| English Wikipedia, rögzített lapváltozatok | `wp-<változat>`, `wp-<rövid név>`; `wpr-…` a szabálytáblához letöltött lap, változatszám nélkül | CC BY-SA 4.0, csak tények | törvényhozások 2017–2025, vezetők, függő tények |
| webes keresések összefoglalói (a megnevezett oldalakat nem nyitottuk meg) | `ws-…` | csak tények | egyes megüresedések, szabályok |

Minden letöltés napja 2026-12-30. A tételes lista címmel és hivatkozással a fájlban van (`histSource`); a fejlécben a Wikipédia és a keresések egy-egy összevont sort kapnak. Két keresési hivatkozásból a személynevet tartalmazó rész kimaradt (`ws-la2001`, `ws-wa16`).

Az előkészítő szkriptek változatlan másolatai: `stage/hist/{legislatures,federal,population}/`. Gépfüggő útvonal bennük: `legislatures/get.sh`, `legislatures/run.sh` (`U`), `legislatures/pack.mjs` és `federal/pack_export.mjs` (az alkalmazás helye).

## 5. Ellenőrzések
Az építő (`must`) és a teszt is nézi: pontosan öt nap; minden tagállam mindkét kamarája (Nebraska egy) mind az öt napon; létszám = pártok + üres helyek; a kamarák mérete a szabálytáblával, a hat tételes kivétellel; az állapot dátuma nem későbbi a kezdőnapnál;
minden vezető a megfelelő kamarában ül, a pártja a csomagéval egyezik; ahol a csomagnak van betöltője, ugyanaz a személy; a megerősített miniszterek (7, 7, 2, 0, 1) személy és nap szerint egyeznek a kormánytörténettel;
a House és a Senate pártösszegei a hivatalos nyitó számokkal a dokumentált kiigazítások után; a betöltetlen helyek teljes listája; a tagállami becslés 2020–2026 és a 2020-as népszámlálás azonos a `units.json`-nal; a megyék összege 2020 előtt pontosan a tagállami szám; a mandátumelosztás népessége nem kisebb a lakónépességnél.
Csak az építő nézi: a 2025-ös megyei sor egyezik a `countyPop2025` értékeivel; ismeretlen jelző, forrás vagy személykulcs hibát ad; a kormányzók eltérési tábláján a közös felület pártja a két dokumentált érték egyike.

Az értékek más fájlokból is következnek (`people-fed`, `rules`, `units`), ezért ezek újraépítése után ezt az építőt is futtatni kell.

## 6. Hiányok és kétségek
- A 2017–2025-ös törvényhozási számok harmadlagos forrásúak; egy lapon sem jelölt megüresedés hiányozhat. A 2001-es és 2009-es számok az ülésszakra, nem a napra dokumentáltak.
- A House vezetői a házelnök kivételével harmadlagos forrásúak. Kezdőnap nélkül: `hmin` 2001, `hmaj` és `hmin` 2009, `sdcw` 2025.
- Eltérő források: `srcv` 2009 és `sdcd` 2021 egyik betöltője (`conflict` jelző).
- A kezdőnap előtt elfogadott, később hatályos tagállami szabályok listája nem teljes. A louisianai LA-5 2021-es választásának csak az első fordulója dokumentált, a LA-2-nek a feltételes második is: ebből a különbségből nem következik semmi.
- `MO-1`, `CA-3`, `OH-3`, `FL-3`: hogy a kinevezés meddig tart, tagállami törvény kérdése; a csomag nem mondja meg.
