# Kétes cellák javítása (`pack-fixes`)

A motor építése közben kétesnek talált adatcellák felülvizsgálata. Érintett fájlok: `data/usa/rules.json`, `people-fed.json`, `people-state.json`. Állapotnap: 2026-12-30.
A javító szkript: `stage/fixes/apply.mjs` (gépfüggő útvonal: `U`; mindig a `.before-fixes` eredetiből indul).
A kimenet kézzel sehol nem módosult: a javítás az előkészített bemenetben áll (`$US_STAGE`), az eredeti mellette `<név>.before-fixes` néven, a fájlokat az építők állították elő újra.

**Források.** A tagállami alkotmányok és törvények hivatalos oldalait a hálózati beállítás elutasította, ezért elsődleges szöveget egyik tételnél sem lehetett megnyitni. Ami maradt: a Wikipedia rögzített
változatai és keresési összefoglalók (amelyek a hivatalos szövegre vagy a Ballotpedia, NCSL, Justia oldalára hivatkoznak; az oldalakat magukat nem nyitottuk meg). Az így javított cella betűje a szabálytáblában `c` (a minőségjele `t`),
a nem igazolható `u`. A `people-state.json` sorai harmadlagosak (`t`). Forrásjelek: `wsF` és `ws-fix` a keresési jegyzet, a többi a fájlok `meta.sources` listájában.

## 1. Áttekintés

| tétel | cella | régi érték | új érték | forrás | betű |
|---|---|---|---|---|---|
| 1 | AR `leg.limit.u` / `leg.limit.l` | `t2` / `t3` | `y12` / `y12` | `wptl` (1393114582), `wpARGA` (1391436605), `wsF` | c |
| 1 | SD `leg.limit.u` / `leg.limit.l` | `t2` / `t4` | `c4` / `c4` | `wptl`, `wpSDL` (1388752279), `wsF` | c |
| 1 | új kulcs: `leg.limit.ret` | – | 1: AZ AR CO FL LA ME MT NE OH SD; 0: CA MI MO NV ND OK | `wptl`; NV: `wsF` | c |
| 1, 11 | FL, NE, OH, LA, ME `leg.limit.*` | `t2`/`t4`, `t2`, `t2`/`t4`, `t3`/`t3`, `t4`/`t4` | `c2`/`c4`, `c2`, `c2`/`c4`, `c3`/`c3`, `c4`/`c4` | `wptl`; ME: `wsF` | c |
| 2 | `ch.up`: 26 felsőház és Észak-Dakota alsóháza (Nebraska már eddig is `h` volt) | `y` | `h`, új oszlop: `ch.nu` (soros helyek) | `wp-up26` (1393989234) | t |
| 3 | új kulcs: `gen.runoff.scope` | – | MS `sw`; GA, LA `all` | `wpMS20`, `wp16` | c |
| 4 | MD `exec.aud`, `exec.comp` | `x`, `e` | változatlan; új: `officerRuleKey` | `bos21` | o |
| 5 | MP `exec.ag` | `a` | `e` (2015-01-12 előtt `a`) | `wsF`, `wpMPAG` (1373633988) | c |
| 6 | AS `leg.u.stagger` | `e2` (`o`) | `p` | `wsF` | u |
| 7 | OR `exec.edu` | `e` | `a` (2012-06-29 előtt `e`) | `wpORSPI` (1390213502) | c |
| 8 | KY `gov.cts` | 2023-12-11 | 2023-12-12 | NGA beiktatási lista, `wp-gky` (1392623491) | t |
| 8 | TN `gov.cts` | 2019-01-19 | 2023-01-21 | `wp-gtn` (1393771670) | t |
| 8 | MS `gov.cts` | 2020-01-14 | 2024-01-09 | NGA beiktatási lista | t |
| 9 | TN, MP, IA beiktatás 2027-ben | 01-16, 01-11, 01-12 | változatlan | lásd lent | t; MP: d |
| 10 | nyolc kabinetrangú betöltő | nincs a csomagban | `CE` tábla (8 sor), hét új személy: 2303–2309. sor | `wpwhcos` `wpdci` `wpcia` `wpomb` `wpdni` | t |
| 10 | `dscc` vezetői poszt | nincs | a `LT` lista utolsó (38.) sora | – | – |
| 12 | NY `leg.u.seats` | 63 minden napra | 61 → 2003-01-01: 62 → 2013-01-01: 63 | `wsF`, `wpNYS` (1392710105) | c |
| 12 | ND `leg.u.seats` / `leg.l.seats` | 47 / 94 minden napra | 49 / 98 → 2002-12-01: 47 / 94 | `wsF` | c |
| 12 | RI `leg.u.seats` / `leg.l.seats` | 38 / 75 minden napra | 50 / 100 → 2003-01-07: 38 / 75 | `wsF` | c |
| 12 | WY `leg.u.seats` / `leg.l.seats` | 2022–2025: nincs adat | 30 / 60 → 2023-01-02: 31 / 62 | `bos21` (érték), `wsF` (nap) | o |
| 13 | PR kormányzó, 2019-08-02, 2021-01-02, 2025-01-02 kezdettel | `D`, `D`, `R` | `PNP` mindhárom | `wp-gpr` (1393047597) | t |
| 13 | AS kormányzó, 2013–2021 | `I` végig | `I`, 2016-tól `D` | `wp-gas` | t |
| 13 | MP kormányzó, 2006–2013 és 2013–2015 | `R` végig | `O` → 2011-01-05: `R`; `O` → 2013-09: `R` | `wp-gmp` | t |
| 13 | MP kormányzó, 2023–2025: a váltás napja | 2024-01-01 | 2024-12-23 | `ws-fix`, `wp-gmp` | t |

## 2. Tételenként

1. **Törvényhozási cikluskorlátok.** Arkansas: a 2020-as alkotmánymódosítás óta tizenkét egymást követő év, négyéves kihagyás után újra lehet indulni. Dél-Dakota: négy egymást követő kétéves ciklus mindkét házban.
   Az évben megadott korlát kódja `y` és az évek száma, nem ciklusszám (`README-rules.md`, 4. pont). Hogy a korlát egy életre szól-e, az új `leg.limit.ret` kulcs mondja meg. A forrás listája alapján öt további állam `t` kódja `c` lett;
   a ciklusok száma ezeknél nem változott. Dátumozott előzmények: AR `t2`/`t3` 1992-11-03-tól, `y16` 2014-11-04-től, `y12` 2021-01-01-től; CA `t2`/`t3` 2012-06-05-ig; MI `t2`/`t3` 2022-11-08-ig; ND `0` 2023-01-01-ig;
   OR `t2`/`t3` 2002-ig (azóta nincs korlát); ID 2002-ig, UT 2003-ig és WY 2004-ig nincs dokumentált érték (volt korlát, a mértéke itt nem kódolható).
   Kétely: a források nem mondják ki külön, hogy Arkansasban a két házban töltött évek összeadódnak-e; a kód az összevont olvasatot követi, mert a korábbi, tizenhat éves korlát is összevont volt.
2. **Részleges megújulás 2026-ban.** Alaszka szenátusában 20-ból 10 hely volt soron. Az `y` jel eddig minden olyan kamarán állt, ahol bármennyi hely soron volt; most `h` a részben megújuló 28 kamarán:
   AK 10/20, AR 17/35, CA 20/40, CO 18/35, DE 11/21, FL 20/40, HI 13/25, IL 39/59, IN 25/50, IA 25/50, KY 19/38, MO 17/34, MT 25/50, NE 24/49, NV 11/21, ND 24/47, OH 17/33, OK 24/48, OR 15/30, PA 25/50, TN 17/33, TX 16/31,
   UT 15/29, WA 24/49, WV 17/34, WI 17/33, WY 16/31, és Észak-Dakota alsóháza 47/94. Összevetés a Book of the States 2021 6.2 táblájának 2022-es osztályával: egy hely eltérés AR, CO, DE, HI, TX, UT, WY és Észak-Dakota alsóháza esetében
   (átosztás), máshol egyezik. Az olvasófelületen ezeknél `half` igaz, a helyek `up2026` értéke −1: hogy melyik hely volt soron, nincs a csomagban.
3. **Mississippi második fordulója** csak a kormányzóra és a többi, egész tagállamban választott tagállami tisztségre vonatkozik (a 2020-as módosítás szavazólapszövege), a törvényhozási és a szövetségi helyekre nem.
4. **Maryland.** A két kulcs a forrás két külön oszlopa; a cellák helyesek. A tisztségviselők `U` jele számvevőt és pénzügyi ellenőrt is takar, ezt eddig semmi nem írta le. Az `officerRuleKey` a cím alapján adja a kulcsot.
5. **Az Északi-Mariana-szigetek főügyésze** a 2014-es választás óta választott tisztség, az első választott betöltő 2015-01-12-én lépett hivatalba. A 2021-es kézikönyv kinevezettet ír; a választott főügyész ténye ezzel összeegyeztethetetlen.
6. **Amerikai Szamoa felsőháza.** A négyéves megbízatást több forrás is kimondja (`leg.u.term` = 4 marad). A kézikönyv 6.2 táblája 2022-re és 2024-re is mind a 18 helyet írja, ez a négyéves ciklussal nem fér össze.
   A megyék a 2024-es általános választás évében választottak a 2025. januárban kezdődő ciklusra; hogy mind a 18 hely egyszerre jár le, azt egyik forrás sem mondja ki, ezért a `p` érték `u` betűs.
7. **Oregon.** A választott tanfelügyelői tisztséget egy 2011-es törvény megszüntette (hatály: 2012-06-29); a feladat a kormányzóé, aki a szenátus jóváhagyásával helyettest nevez ki.
8. **A futó ciklus kezdete.** Kentucky alkotmányos rendje a választás utáni ötödik kedd: 2023-12-12. Ugyanez a vizsgálat két további hibát mutatott: Tennessee és Mississippi sorában az első ciklus kezdete állt.
   Az építő most megáll, ha egy futó ciklus a ciklushossznál régebbi.
9. **Beiktatások 2027 januárjában.** Tennessee: 2027-01-16 (szombat, mint 2003, 2011, 2019 és 2023 januárjában; két szervezet 01-17-et ír, vasárnapot; a szenátusi hely `PEND` sora is 01-16). Északi-Mariana-szigetek: az alkotmány szerint
   január második hétfője, 2027-01-11 (a Wikipedia listájának 01-09-e szombat; a korábbi, 1990 óta választott kormányzók mind második hétfőn léptek be). Iowa: a ciklus az alkotmány szerint a január második hétfőjét követő kedden kezdődik, 2027-01-12;
   a korábbi pénteki napok az ünnepségeké.
10. **Kabinetrangú betöltők.** George Tenet, Andy Card (2001), Michael Hayden, Peter Orszag (2009), Reince Priebus (2017), Avril Haines, Ron Klain (2021), Susie Wiles (2025): poszt, hivatalba lépés napja, születési év. A személytábla végére kerültek
    (Andy Card nem: a szócikke szerint ő volt az 1992-ben megerősített közlekedési miniszter, akit a szenátusi tábla Andrew Card, Jr. néven közöl; a 2077. sor és az `x2fa93c7f` kulcs maradt, születési évet ezért nem kapott, a másik névalakja a valós nevek között van),
    a korábbi 2 303 sor sorszámát az építő ujjlenyomattal ellenőrzi. Kulcsuk a szokásos `x` + ujjlenyomat. A születési év azért kell, mert a CIA 2009-es igazgatója és Kansas egykori kormányzója azonos nevű, de két külön ember (1945, illetve 1944).
11. **Egyebek** a megnyitott forrásokból: a fenti öt `c` kód; három pártváltás napjának pontossága (RI 2013: év, WV 2017-08: hónap; eddig napra pontosnak látszott); a Wyoming-hézag megszűnt.
12. **Kamarai létszámok.** Az új létszám napja az új körzetekben választott törvényhozás első napja: New York január 1. (az alkotmány szerint a törvényhozási ciklus kezdete), Észak-Dakota december 1. a választás után, Rhode Island 2003. január
    első keddje, Wyoming január első hétfője. A körzetek száma és szerkezete (`leg.*.dist`, `leg.*.mmd`) ugyanígy dátumozott; Észak-Dakota 2002 és 2022 közötti 47 × 2-es alsóházi szerkezete `u` (az átmenet napja a 2022-es alkörzetekre nincs forrásból).
    A kezdő (0) nap ismeretlen kezdetet jelent: a sorok a kezdőnapokra érvényesek, a 2001 előtti létszámokat nem vizsgáltuk.
    Az összetételi tábla (`stage/hist/legislatures/composition.csv`) mind az öt napon, minden tagállami kamaránál a `ruleAt` értékével egyezik. Egyetlen kivétel Puerto Rico, amely nem tagállam: a szabálycella az alkotmányos alaplétszám (27 és 51),
    a kisebbségi pótmandátumokkal a tényleges létszám 28 (2001, felsőház), 31 és 54 (2009), 30 (2017, felsőház), 28 és 53 (2025).
13. **A kormányzó pártja** mindig a tisztségben viselt párt az adott napon.
    - Puerto Rico: a helyi párt áll minden ciklusnál. Országos párthoz tartozásnak nincs mezője, ezért az nem került át.
    - Amerikai Szamoa 2017-01-21: `D` (2012-ben függetlenként választották, 2016-tól demokrata; a pontos nap nem ismert, a váltás éves pontosságú). 2025-01-21: `R` marad (2024. decemberi bejelentés; a 2025-01-17-i listaváltozat még a régi jelölést mutatta).
    - Északi-Mariana-szigetek 2025-01-21: `R` marad (2024-12-23 óta), a listaváltozat itt is elavult volt. 2009-01-21: a kormányzó a Covenant párt tagja volt, amelynek nincs kódja: `O`.
    - Arizona 2009-01-21 (`R`, az új kormányzó aznap lépett be) és Nyugat-Virginia 2017-01-21 (`D`, a váltás 2017 augusztusában volt): a csomag helyes, az eltérés az összehasonlító lista napjából adódik.

## 3. A motor gazdájának: megváltozott olvasott értékek

- `stRule('leg.limit.*')`: a `termLimit` Arkansasban 2 → 3 (szenátus) és 3 → 6 (képviselőház), Dél-Dakota szenátusában 2 → 4 ciklus; a többi `t` → `c` kódváltás száma azonos. A `y16` kód is előfordul (2014–2020, Arkansas).
- `exec.ag` MP: kinevezett → választott; `exec.edu` OR: választott → kinevezett. A `gen.runoff.scope` = `sw` Mississippiben kiváltja a motor eddigi modellfeltevését.
- `leg.u.stagger` AS: `e2` → `p` (a választási évek a négyéves megbízatással együtt változatlanok: 2024, 2028).
- `governorRows()`: PR pártja a 2027-01-01-i kezdőnapon `R` → `PNP`; KY, TN, MS `termStart` napja. A pártkódok között megjelent az `O` a kormányzóknál (csak MP, 2006–2013).
- `legSeats().up2026`: 27 kamarában 1 → −1; `chamberInfo().half` ezeknél igaz. A soros helyek száma: `stateChambers()[sor].seatsUp2026`.
- Közös sorszám (`gi`): a csak tagállami személyek sorszáma héttel nőtt, mert a szövetségi személytár elöl áll. A `realKey` kulcsok mind változatlanok.

## 4. Előkészített bemenetek

| fájl | változás |
|---|---|
| `state-rules-government/state_rules.json` | 16 módosított cella (a régi érték a cella `alt` listájában), 16 új (`leg.term_limit_return`) |
| `state-rules-government/dated_fixes.csv` | új: 47 dátumozott korábbi érték (`key,st,from,to,value,proof,src`) |
| `state-officials/governor_terms_reconciled.csv` | 10 sor: párt, a pártváltás napja és pontossága (`ÉÉÉÉ`, `ÉÉÉÉ-HH`, `ÉÉÉÉ-HH-NN`) |
| `state-officials/governors_2026-12-30.csv` | 3 sor: `current_term_start` (KY, MS, TN) |
| `state-officials/seats_up_2026.csv` | új: 99 kamara soros helyei 2026 novemberében |
| `executive-courts-ec/cabinet_rank_persons.csv` | új: nyolc születési év a szócikk változatszámával |
| `hist/federal/cabinet.csv` | változatlan, a `people-fed` építő új bemenete |

A letöltött lapok és a keresési jegyzet a `$US_RAW/hist/fix/` alatt vannak (`wikipedia/`, `websearch/notes.md`), nincsenek a tárban. A régi bemenettel az új építők, az új bemenettel a régi építők megállnak.

---

# Második rész: a történelmi tisztségviselői és polgármesteri tábla által cáfolt cellák (`hist-offices`)

Állapotnap: 2026-12-31. A javító szkript: `stage/hist2/fixes/apply.mjs` (`node apply.mjs <US_STAGE>`; mindig a `.before-hist2` eredetiből indul). Érintett fájlok: `rules.json`, `people-state.json`.
A tagállami alkotmányok, törvények és a szövetségi törvénytár oldalait a hálózati beállítás elutasította: minden új érték a Wikipedia rögzített változatain és (`wsH`) keresési összefoglalókon alapul, ezért a cellák betűje `c`, a minőségjelük `t`.
Kivétel Indiana korábbi értéke, amelyet a Book of the States mond ki (`o`, minőségjele `c`).

## 1. Szabálycellák

| cella | régi olvasat | új érték | a váltás napja | forrás |
|---|---|---|---|---|
| FL `exec.edu` | `a` minden napon | előtte `e` | 2003-01-07 | `wpFLDOE` (1377843862), `wpFLA8` (1386375971), `wsH` |
| FL `exec.sos` | `a` minden napon | előtte `e` | 2003-01-07 | `wpFLA8`, `wpFLDOE`, `wsH` |
| FL `exec.comp` | `e` minden napon | előtte `e`, utána **`x`** (a mai cella is) | 2003-01-07 | `wpFLCFO` (1390154614), `wpFLA8`, `wpFLDOE` |
| MN `exec.treas` | `a` minden napon | előtte `e` | 2003-01-06 | `wpMNT` (1375782148), `wpMNA2` (1382551126) |
| NJ `gov.lg`, `gov.lg.elect` | `1`, `j` minden napon | előtte `0`, `n` | 2009-11-03 (az első választás napja, mint Arizonánál) | `wpNJLG` (1386843485) |
| NJ `gov.succ` | `lg` minden napon | előtte `ps` | 2010-01-19 (az első hivatalba lépés) | `wpNJLG` |
| GU `exec.ag` | `e` minden napon | előtte `a` | 2003-01-06 (az első választott főügyész hivatalba lépése) | `wpGUAG` (1383625652), `wpGUM` (1386399068) |
| IN `exec.edu` | `e` 2021 végéig (pontatlan dátum), utána `a` (`u`) | előtte `e`, utána `a` (`c`) | 2021-01-11 | `wpINSPI` (1390889553), `wsH`; a régi érték: `bos21` |
| DC `exec.ag` | nem volt cella | előtte `a`, utána `e` (a mai cella is) | 2015-01-02 (az első választott főügyész hivatalba lépése) | `wpDCAG` (1373621505) |

- A New Jersey-i sor (`gov.succ`) nem szerepelt a kutatási listában: a kormányzóhelyettes nélküli években az utód nem lehetett kormányzóhelyettes, a cikk a szenátus elnökét nevezi meg.
- Florida pénzügyi ellenőrét a kézikönyv azért írta választottnak, mert a pénzügyi vezetőt mindkét oszlopban feltünteti; a tisztséget a kincstárnokéval vonták össze (`exec.treas` = `e` változatlan).
- A változás napja mindenütt napra dokumentált. A 2001 előtti időszakot nem vizsgáltuk: a `0` kezdet ismeretlen kezdetet jelent.
- Ellenőrzés: a `build-hist-offices.mjs` megáll, ha a tisztségviselői tábla 1 655 dokumentált módú cellájának bármelyike eltér a `ruleAt` értékétől.

## 2. Mai polgármesteri sorok (`cityHeads()`, `mayorRows()`)

| település | régi vezető, kezdet, jel | új vezető, kezdet, jel | bizonyíték (Wikipedia-változat) |
|---|---|---|---|
| Alhambra CA (0600884) | Jeffrey Koji Maloney, 2016-11-01, `h-` | ugyanaz, **nincs dokumentált kezdet**, `h-` | a testület tagjai egymást váltva polgármesterek; 2025-01-21-én Noya Wang volt az (1270782460), 2026-05-05-én a város oldalára hivatkozva Maloney (1352722226), és így áll 2026-12-30-án (1393975476). A 2016-os dátum nem ezé a megbízatásé |
| Johnson City TN (4738320) | Todd Fowler, 2022-12-15, `h-` | ugyanaz, **2026-12** (hónap), `mr` | a lista szerint 2022–2024 között volt először polgármester, utána ketten követték (1332970232); a szócikk 2026-12-09-én még az elődöt (1390469407), 2026-12-18-án őt nevezi meg (1392299068) |
| Odessa TX (4853388) | Javier Joven, 2021-12-15, `l-` | **Cal Hendrick, 2024** (év), `mr` | a polgármesterek listája (1392151352), a szócikk 2024-12-05 óta (1261275984) és ma (1393794517); az eskü napja nincs forrásból |
| Richardson TX (4861796) | Amir Omar, 2023-05-01, `l-` | ugyanaz, **2025-05-13**, `h-` | a polgármester szócikke (1390562354); 2025-01-21-én még Bob Dubey volt hivatalban (1270795341) |
| Vacaville CA (0681554) | Ron Rowlett, 2018-11-01, `l-` | **Sarah Chapman, 2026-12** (hónap), `mr` | a szócikk szerint 2026-ban választották meg, 2026-12-13 óta ő áll benne (1391215522, 1393806694), addig John Carli (1391214622); az eskü napja nincs forrásból |

- A két hónapra pontos kezdet a szócikk váltásából következik: az utolsó változat, amely az elődöt nevezi meg, és az első, amely az utódot, ugyanarra a hónapra esik, az őszi választás után. A nap ismeretlen.
- Az új vezetőknek nincs dokumentált pártmegjelölésük. Az elődöket a csomag megtartja a régi sorszámukon (a 2021-es kezdőnap polgármesterei); a két új személy a 9 048. és a 9 049. sor.
- Következmény: Odessa, Richardson és Vacaville sora mostantól névvel beültethető (`seatable`), mert a megbízhatóság nem `l`.

## 3. A motor gazdájának: mit olvas másként a 2027-01-01-i kezdőnap

- `ruleAt`: FL `exec.comp` `e` → `x` (a motor a floridai számvevői helyet eddig is külön kezelte); DC `exec.ag` alapértelmezett `e` → dokumentált `e`; IN `exec.edu` értéke `a` maradt, betűje `u` → `c`.
- `mayorRows()`: a fenti öt sor. `realCount()`: +2 a két új polgármesterrel (minden korábbi sorszám és kulcs változatlan), és további 2 344 a `hist-offices.json` személyeivel.

## 4. Előkészített bemenetek

| fájl | változás |
|---|---|
| `state-rules-government/state_rules.json` | FL `exec.comptroller`, IN `exec.education` módosítva, DC `exec.ag` új |
| `state-rules-government/dated_fixes.csv` | 47 → 57 sor |
| `local-officials/city_fixes.csv` | új: öt sor; a `cities_50k_mayors.csv` változatlan |

A letöltött lapok és a keresési jegyzet: `$US_RAW/hist2/pack/` (`wikipedia/`, `websearch/notes.md`).

---

# Harmadik rész: a kész `hist-fed` és `hist-offices` független ellenőrzése utáni javítások

Szkript: `stage/hist2/fixes/review.py` (`python3 -I review.py <U>`; mindig a `.before-review` eredetiből indul, hálózatot nem használ, a már letöltött lapváltozatokat olvassa). A mai állapot (2027-01-01) egyetlen celláját sem érinti.

| tábla | változás |
|---|---|
| `hist2/mayors/mayors.csv` | 20 cella pártja (lent); két személy kulcsa a csomag meglévő kulcsára |
| `hist2/officers/officers.csv` | egy személy kulcsa; két sor (2009 MA `TR`, 2021 MP `LG`) új `party_conflict` jelzője; a pártok változatlanok |
| `hist2/mayors/party_dated.csv`, `hist2/officers/party_dated.csv` | új: az idézett életrajzok évszámos pártadatai és amit a kezdőnapra adnak (88, illetve 57 sor); az építő ezzel veti össze a tárolt pártot |
| `hist2/mayors/name_variants.csv` | új: egy eltérő írásmód (Buena Park 2009) |
| `hist2/committees/committee_leaders.csv` | 2021 SLIN00 elnöke `acting` jelzőt kapott (a csomagban `u`), 2017 BU00 elnökénél a megerősítő források száma 3 → 2 |

| település, nap | régi párt | új párt | az életrajz változata |
|---|---|---|---|
| Las Vegas NV 2001; 2009 | I; I | D; nincs | 1388480230 |
| New York NY 2009 | R | I | 1393447420 |
| Miami FL 2009 | I | D | 1391688029 |
| Las Cruces NM 2009, 2017, 2021 | I | D | 1379462169 |
| Quincy MA 2009, 2017 | I | D | 1390298387 |
| Cranston RI 2009, 2017 | I | R | 1391638639 |
| Warren MI 2017, 2021 | D | I | 1393100241 |
| Boynton Beach FL 2017; 2021 | D; D | R; I | 1380981831 |
| Waukesha WI 2017; 2021 | I; I | R; nincs | 1352677263 |
| North Las Vegas NV 2021 | R | nincs | 1365626878 |
| Scranton PA 2021 | D | nincs | 1392824726 |
| Detroit MI 2025 | D | I | 1393240631 |

Szabály: az évszámos pártadat dönt; ha a váltás éve a kezdőnap éve és napja nincs, a párt nem dokumentált. A polgármesterlisták évszámos pártcímkéi (`listpages`) és a Wikidata keltezett párttagságai között nincs további eltérés.
