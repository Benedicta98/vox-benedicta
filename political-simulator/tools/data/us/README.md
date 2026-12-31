# Az amerikai adatcsomag – újraépítés, források, ismert hiányok

A csomag tizennégy JSON-fájl a `data/usa/` könyvtárban (összesen **3 850 079 bájt**, keret: 4 200 000). A játék egyetlen felületen át olvassa:
`src/usa/data.ts`. Állapotnap: 2026-12-30 (a `hist-fed` és a `hist-offices` fájlé 2026-12-31); a hivatalban lévők a 2026-12-31-i állapotot mutatják. A 2027. januári események a csomagban
**előrejelzések** (dokumentált választási eredményből), nem megtörtént tények. A táblák, oszlopok és döntések leírása a fájlonkénti
`README-*.md` fájlokban van; itt a közös tudnivalók állnak.

## 1. Fájlok, méret, források

| fájl | bájt | keret | építő | kiadók (fajta) és licenc | oszlopstátusz (`doc` / `mixed` / `est`) | leírás |
|---|---:|---:|---|---|---|---|
| `geo.json` | 1 120 484 | 1 150 000 | `build-geo.mjs` | Census Bureau (hivatalos), közkincs | 11 / 0 / 3 | `README-geo.md` |
| `units.json` | 604 679 | 780 000 | `build-units.mjs` | Census Bureau (hivatalos), közkincs; Wikipédia (harmadlagos, négy helynév), CC BY-SA 4.0 | 51 / 4 / 0, és 1 `edit` (magyar nevek) | `README-units.md` |
| `lean.json` | 278 537 | 300 000 | `build-lean.mjs` | MIT Election Data and Science Lab (tudományos; a tárolóban nincs licencfájl, a Dataverse-kiadás CC0 jelzése nem ellenőrzött); FEC és Census Bureau (hivatalos), közkincs; T. McGovern megyei táblái 2020-ra és 2024-re (harmadlagos), MIT; Wikipédia (harmadlagos), CC BY-SA 4.0 | 20 / 13 / 30 | `README-lean.md` |
| `people-fed.json` | 275 551 | 340 000 | `build-people-fed.mjs` | House Clerk, Szenátus, Supreme Court, White House, NARA (hivatalos), közkincs; congress-legislators (gondozott), CC0; Voteview (tudományos becslés, hivatkozás kötelező); Wikidata, CC0, és Wikipédia, CC BY-SA 4.0 (harmadlagos) | 42 / 4 / 10 | `README-people-fed.md` |
| `people-state.json` | 266 256 | 340 000 | `build-people-state.mjs` | Open States (harmadlagos), CC0 és MIT; NGA (gondozott, csak tények); Wikidata, CC0, és Wikipédia, CC BY-SA 4.0 (harmadlagos); Census Bureau (hivatalos), közkincs | 114 / 4 / 7 | `README-people-state.md` |
| `rules.json` | 90 691 | 150 000 | `build-rules.mjs` | CSG Book of the States és NGA (gondozott, csak tények); NARA, FEC, CRS, OMB, Szenátus, Supreme Court, Census Bureau (hivatalos), közkincs; Wikipédia, Open States és keresési összefoglalók (harmadlagos) | 227 / 20 / 10, cellánként is jelölve | `README-rules.md` |
| `elections.json` | 132 933 | 230 000 | `build-elections.mjs` | NARA, FEC, House Clerk, Census Bureau (hivatalos), közkincs; MIT Election Lab (tudományos, licenc mint fent); congress-legislators, CC0; Wikipédia (harmadlagos; minden 2026-os eredmény), CC BY-SA 4.0 | 115 / 44 / 14 | `README-elections.md` |
| `places.json` | 345 093 | 360 000 | `build-places.mjs` | Census Bureau (hivatalos), közkincs | 38 / 8 / 1 | `README-places.md` |
| `economy.json` | 115 913 | 130 000 | `build-economy.mjs` | BEA, Census Bureau, OMB (hivatalos), közkincs; CSG (gondozott); Tax Foundation sajtó-összefoglalókból (harmadlagos, csak tények) | 105 / 37 / 0 | `README-places.md`, 2. szakasz |
| `names.json` | 50 376 | 60 000 | `build-names.mjs` | Census Bureau (hivatalos), közkincs | 12 / 0 / 0 | `README-places.md`, 3. szakasz |
| `hist-geo.json` | 128 377 | 240 000 | `build-hist-geo.mjs` | Census Bureau, Supreme Court (hivatalos), közkincs; Lewis–DeVine–Pitcher–Martis körzethatár-gyűjtemény (tudományos; MIT, a licenc szövege a `README-hist-geo.md` 2. szakaszában; hivatkozás: `histLinesCitation()`); congress-legislators, CC0 | 2 / 6 / 2, laponként: `gradeAt` | `README-hist-geo.md` |
| `history.json` | 145 261 | 170 000 | `build-history.mjs` | Census Bureau, House Clerk, Szenátus (hivatalos), közkincs; Klarner-adatsor (tudományos, csak tények); CSG (gondozott, csak tények); congress-legislators, CC0; Wikipédia és keresési összefoglalók (harmadlagos), CC BY-SA 4.0 | 10 / 5 / 0, soronként is jelölve | `README-history.md` |
| `hist-fed.json` | 78 494 | 90 000 | `build-hist-fed.mjs` | National Archives, OMB, Library of Congress (CRS), Szenátus, White House (hivatalos), közkincs; congress-legislators (gondozott), CC0; Wikipédia (harmadlagos), CC BY-SA 4.0 (csak tények) | 3 / 5 / 0, soronként is jelölve | `README-hist-fed.md` |
| `hist-offices.json` | 217 434 | 330 000 | `build-hist-offices.mjs` | Wikipédia (harmadlagos), CC BY-SA 4.0 (csak tények); Wikidata (harmadlagos), CC0; CSG a csomag szabálytábláján át (gondozott, csak tények) | 5 / 0 / 0, soronként is jelölve | `README-hist-offices.md` |

A források teljes listája (cím, URL, változat, letöltés napja) minden fájl `meta` részében és a `sources()` függvényben van. A forrásminőség betűi (`gradeOf`, `gradeAt`):
`o` hivatalos, `c` gondozott vagy tudományos, `x` külső tudományos becslés, `t` harmadlagos, `u` nem igazolt, `d` számított vagy becsült. Több forrásból való oszlop a leggyengébb betűt kapja;
a szabálycella az első forrásáét, mert az mondja ki az értéket, a többi csak ellenőrzés.

A kétesnek talált cellák javítása (régi és új érték, forrás, betű) és a motor gazdájának szóló lista: `README-fixes.md`.

**Történelmi kezdőnapok** (`histStarts()`): 2001, 2009, 2017, 2021 és 2025 január 21. A `hist-geo` a régi kongresszusi körzeteket adja a lapokon, a `history` a tagállami törvényhozások összetételét, a vezetőket, a kormányt, a függő tényeket és a
népességet, a `hist-fed` a költségvetés, az adósságplafon és a kongresszusi bizottságok állapotát, a `hist-offices` a tagállami tisztségviselőket és a 982 település polgármesterét. Az elnök, a Kongresszus tagjai (`fedSeatsOn`), a bírák, a kormányzók, a dátumozott szabályok (`ruleAt`) és az elnökválasztások a többi fájlban vannak.

## 2. Könyvtárak és környezeti változók

| változó | alapértelmezés | tartalom | a tárban? |
|---|---|---|---|
| `US_RAW` | `tools/data/us/.work/raw` | nyers letöltések (7,8 GB) | nem (`.gitignore`) |
| `US_STAGE` | `tools/data/us/.work/stage` | előkészített táblák (0,5 GB), köztük a közös gerinc: `spine.json`, `faces_blocks.csv` | nem |
| `US_RESEARCH` | `tools/data/us/research` | a 2026-os választások és tisztségek kutatási táblái (175 KB, csak tények) | igen |

A `.work/raw` és a `.work/stage` lehet szimbolikus hivatkozás is. Kell hozzá: Node ≥ 22.18, `npm ci` (mapshaper), Python 3 (`bs4`, `lxml`, `yaml`, `openpyxl`), `curl`, `unzip`, `pdftotext`.
A letöltött fájl nem megbízható adat: az olvasó Python mindig `-I` kapcsolóval fusson, és ne a letöltések könyvtárából.

**A tárból önmagában a csomag nem építhető újra**: a nyers és az előkészített fájlok nincsenek benne. Az előkészített könyvtár birtokában a 3. lépéstől bájtra azonos az eredmény; elölről kezdve
a kiadók közben frissített fájljai (Open States, Wikipédia, Wikidata, NGA, House Clerk) miatt eltérhet, és az építők `must` ellenőrzései ezt hibával jelzik.

## 3. Teljes újraépítés

1. **Letöltés** – családonként a `stage/<család>/` letöltője, az URL-ek a fájlonkénti leírásokban:
   `census-geo/dl.sh` (`list1…8.txt`), `census-people/{dl_acs,dl_pl,get}.sh`, `census-governments/dl.sh`, `congress/{get,wiki}.sh`, `executive-courts-ec/get.sh`, `economy/fetch.sh`,
   `state-officials/download.sh`, `state-rules-government/wp_fetch.py`, `state-rules-elections/wpfetch.mjs`. Az `election-results` családnak nincs letöltő szkriptje (URL-lista: `README-lean.md` és `README-elections.md`).
2. **Előkészítés** (`raw` → `stage`), ebben a sorrendben, mert a későbbiek a korábbiakat olvassák:
   1. közös gerinc: `census-people/upstream/` (`split_bef.sh`, `overlaps.py`, `tables.py`, majd `shared/spine.py`, `shared/faces.py`) – `README-units.md`, 3. szakasz;
   2. `census-geo` geometria (`faces_topo.mjs`, `faces_mosaic.mjs`) – `README-geo.md`, 3. szakasz;
   3. `census-people`, `census-governments`, `economy` – `README-units.md`, 3. és `README-places.md`, 4. szakasz;
   4. `executive-courts-ec`, `congress` – `README-people-fed.md`, 3. szakasz;
   5. `election-results` – `README-lean.md` és `README-elections.md`, 3. szakasz;
   6. `state-officials`, `local-officials` – `README-people-state.md`, 3. szakasz;
   7. `state-rules-government`, `state-rules-elections` – `README-rules.md`, 13. szakasz;
   8. `hist/{cd-lines,legislatures,federal,population}` – `README-hist-geo.md` és `README-history.md`. Ezek a kész csomagot is olvassák (az eltérések összevetéséhez), ezért az első teljes építés után futnak;
   9. `fixes/apply.mjs` – a kétes cellák javítása az előkészített táblákban (`README-fixes.md`): a `state-rules-government` és a `state-officials` után, a `rules`, a `people-fed` és a `people-state` építő előtt;
   10. `hist2/{fiscal,committees,officers,mayors}` – `README-hist-fed.md` és `README-hist-offices.md`. Ezek is olvassák a kész csomagot;
   11. `hist2/fixes/apply.mjs <US_STAGE>` – a tisztségviselői tábla által cáfolt szabálycellák és öt mai polgármesteri sor javítása (`README-fixes.md`, második rész), a `rules` és a `people-state` építő előtt;
   12. `hist2/fixes/review.py <U>` – a kész csomag ellenőrzése utáni javítások a polgármesteri, a tisztségviselői és a bizottsági táblában (`README-fixes.md`, harmadik rész), a `hist-fed` és a `hist-offices` építő előtt.
3. **Építők** (hálózat nélkül, ebben a sorrendben: a `places` a kész `geo.json`-t olvassa; a `people-fed` a `stage/hist/federal/cabinet.csv` táblát is;
   a `hist-geo` a `geo`, `units`, `elections` és `people-fed` fájlt; utána a `history`, amely a teljes felületet olvassa, végül a `hist-fed` és a `hist-offices`. A `rules`, `people-fed`, `people-state` vagy `units` változása után a `history`, a `hist-fed` és a `hist-offices` fájlt is újra kell építeni.
   A `history` és a `hist-offices` építője a közös olvasófelületet tölti be, amely mind a tizennégy fájlt importálja: ezeknek a futás előtt létezniük kell, legalább a tárban lévő változatban; a `hist-offices` a saját korábbi személyeit nem tekinti meglévőnek):

   ```
   for b in geo units lean places people-fed people-state rules elections economy names hist-geo history hist-fed hist-offices; do node tools/data/us/build-$b.mjs || break; done
   ```
   Időbélyeg és abszolút útvonal nem kerül a kimenetbe, ezért változatlan bemenettel a fájlok bájtra azonosak (`sha256sum data/usa/*.json`).
4. **Ellenőrzés**:

   ```
   node --test tests/usa-data*.test.ts tests/usa-core.test.ts tests/usa-layers.test.ts
   node_modules/.bin/tsc --noEmit
   ```
   A fájlonkénti tesztek egy-egy táblát, a `usa-data.test.ts` a fájlok egymáshoz illeszkedését vizsgálja a közös olvasófelületen át.

**Betöltési idő – elfogadott határ: 50 ms** a teljes csomagra egy új folyamatban, egy fájlba építve (mért érték tíz fájllal: 35–38 ms; tizenkét és tizennégy fájl erősen terhelt gépen, 60 mérés legjobbika: 48, illetve 50 ms falióra, 37, illetve 42 ms processzoridő; szinte teljes egészében a 3,85 MB adat beolvasása).
A kisebb érték a játék építésének módosítását, igény szerinti adatbetöltést kívánna. A táblákból képzett mutatók mind lusták; a teszt akkor jelez hibát, ha a legjobb mérés 60 ms falióra és 50 ms processzoridő fölött is van (tartalék a párhuzamos futás miatt).

## 4. A kutatási táblák (`research/`)

A 2026-os választások kimenetelét, a 120. Kongresszus névsorát, a kormányzókat, a nagyvárosi polgármestereket, a népszavazásokat és a körzethatárok változását tartalmazó táblák. Forrásuk a Wikipédia és
a sajtó gyűjtött eredménye: **harmadlagos**, a hitelesített végeredmény nem ellenőrzött. A táblákból kimaradtak a szöveges megjegyzések (köztük a távozások oka); a `facts-2026-notes.json` a jegyzetekből
felhasznált egyes értékeket adja. A népszavazási táblában a leírás helyén egyetlen levezetett jelző áll (`amends_constitution`: a javaslat az alkotmányt módosítja-e), mert az építő csak ezt használta.

## 5. Gépfüggő útvonalak az előkészítő szkriptekben

A `stage/` szkriptjei a felderítés változatlan másolatai; ezekben a munkakönyvtár abszolút útvonala áll, ezért más gépen futtatás előtt át kell írni:

| fájl | mit |
|---|---|
| `census-geo/dl.sh` | `B` |
| `census-governments/dl.sh`; `p08_elected_officials_1992.py` | `R`, `L`; a `sys.path` sora |
| `congress/get.sh`, `wiki.sh`; `run_all.sh` | `RAW`; `B` |
| `executive-courts-ec/get.sh`, `run_all.sh` | `B` |
| `economy/run_all.sh` | `B` |
| `local-officials/run_all.sh`; `wd.mjs` | `R`; `ROOT` és a `wikidata.mjs` helye |
| `state-officials/download.sh`, `run_all.sh`; `wd.mjs`; `wp.mjs` | `B`; `RAW` és a `wikidata.mjs` helye; `RAWWP` |
| `hist/cd-lines/facts.mjs`; `hist/federal/pack_export.mjs`; `hist/legislatures/pack.mjs` | a `data.ts` helye (4., 3., illetve 2. sor) |
| `hist/legislatures/get.sh`, `run.sh`; `fixes/apply.mjs` | `U` |
| `hist2/fiscal/check_pack.mjs`; `hist2/committees/pack_dump.mts`; `hist2/officers/{pack_dump,check_pack}.mts`; `hist2/mayors/s00_cities.mts` | a `data.ts` helye |
| `hist2/committees/{showsum,showres}.py`; `hist2/mayors/{run.sh,net.py}` | a munkakönyvtár, illetve a letöltések könyvtára |
| `state-officials/wd_offices.mjs`, `governors_reconcile.mjs`, `wd_positions.mjs`, `wd_chambers.mjs` | `STAGE`, illetve a sorokba írt útvonalak |

Az építőkben, a `codec.mjs`-ben és az adatfájlokban nincs ilyen útvonal.

## 6. Ismert hiányok („nincs dokumentált adat”)

A felület ezeket hiányként mutatja, a motor legfeljebb jelölt modellfeltevéssel pótolhatja. A részletes lista a fájlonkénti leírások „Hiányok” szakaszában van.

**Személyek**
- A 2026 novemberében megválasztott tagállami törvényhozók név szerint 54 kamarában (a névsor még a leköszönőké), további 3 kamarában (Nebraska, Iowa és Wyoming szenátusa) az évjárat nem dönthető el;
  a pártonkénti összeg 2027-re megvan. A kamarák 2027-es alakuló napja és a tagok hivatalba lépésének napja sehol nincs meg.
- Nebraska tagjainak pártja (hivatalosan pártonkívüliek), a félig megújuló kamarákban az, hogy mely helyek voltak soron.
- Amerikai Szamoa, Guam, az Északi-Mariana-szigetek és a Virgin-szigetek törvényhozóinak névsora.
- A 120. Kongresszus házelnöke és ideiglenes szenátusi elnöke; Tennessee megüresedő szenátori helyének betöltője; a négy üres képviselői hely időközi választásának napja.
- Születési év vagy nem: hét új képviselő, a hét kezdőnapi kabinetrangú betöltő neme, a csak kormánytagként szereplő 190 személy, 115 bíró neme; a tagállami bíróságok tagjai név szerint.
- Kormánytagok távozásának napja; 1977 előtti kormányok; a kongresszusi vezetők névsora a 2000-es évek előtt.
- Kabinetrangú posztok (kabinetfőnök, EPA, OMB, DNI, CIA, USTR, SBA) betöltői csak az öt történelmi kezdőnapra és 2026 végére (`histCabinet`, `cabinetSeats`). A 2009-es kabinetfőnök posztja a pályájában (`realTerms`) nem szerepel, csak a kezdőnapi kormánytáblában.
- A tagállami törvényhozók névsora a történelmi kezdőnapokra: csak a kamarák pártösszetétele van meg. A megyei vezetőké sincs meg.
- A történelmi kezdőnapok tisztségviselői és polgármesterei közül 2 344 csak a `hist-offices` fájlban szerepel: születési év és nem nincs róluk. 69 közülük névkulcsában egyezik egy másik személlyel, és külön ember maradt; négyet, aki ugyanabban a tagállamban viselt hivatalt, a `realUnresolved()` is felsorol.
- Azonosság: 143 személy szerepelt mindkét személytárban és egy sorszámot kapott (19 tételesen dokumentált bizonyítékkal, `DOC_SAME`); két azonos nevű pár dokumentáltan két külön ember (`DOC_DIFFERENT`).
  Kilenc pár azonossága nem bizonyított, ezek külön személyek maradtak (`realUnresolved`): Mike Johnson, Sonny Perdue, Jennifer Granholm, Eddie Calvo / Edward Calvo, Pat Long / Patrick Long, valamint a történelmi kezdőnapokról Bob Archuleta, John Argoudelis, David Haubert, Edward P. Romaine.
- Egykori miniszterek távozásának napja és a leköszönő évjáratú tagállami névsorok választáson átesett helyeinek sorsa: `endStatus: 'unknown'`, nem „hivatalban lévő”.
- A 2026 novemberében megválasztott tagállami tisztségviselők közül csak 22 kormányzóhelyettes, 1 főügyész, 1 államtitkár és 1 számvevő ismert; a másik tisztségbe lépők után megüresedő helyek betöltője nincs meg.
- 181 városvezetőnél a források más-más nevet adnak; közülük 153 `m` megbízhatóságú, ezek névvel nem ültethetők be (`seatable`).
- 2002 decemberében Alaszkában egy szenátusi ciklus záró napja a forrásban 17 nappal későbbi, mint ugyanannak a személynek a kormányzói beiktatása (a forrás napjai változatlanok).
- Seriffek, ügyészek, városi és megyei testületek, iskolaszékek tagjai; 63 megyei vezető és 108 városvezető neve.

**Választások és pártállás**
- Megyén belüli elnökválasztási eredmény: a lapok, a kongresszusi és a tagállami körzetek pártállása **modellbecslés**; a területeken nincs adat.
- A 2020-as és 2024-es megyei eredmények harmadlagos forrásból valók; Alaszka borough-jai, Connecticut régiói 2000–2020 között és New York 2004-es és 2012-es megyei sora becslés.
- A települések pártállása (`placeLean`) becslés és gyenge pontosságú: csak a legalább 25 000 lakosú helyekre készül, elővárosokban 20 százalékpontnál is többet tévedhet.
- A rangsorolásos választások végső fordulója: ME-2 és Alaszka 2022, Alaszka 2024 (csak az első forduló, `firstRound`).
- Részvétel 2022-ben; képviselőházi körzeteredmények és szenátusi versenyek 2012 előtt; elnökválasztás tagállamonként 1976 előtt; minden 2026-os szavazatszám.
- A 119. Kongresszus körzeteinek neve és társadalmi profilja.

**Terület, társadalom, gazdaság**
- A négy szigetterület (AS, GU, MP, VI) lapjai, törvényhozási körzethatárai, éves népességbecslései; Rose-sziget és Swains-sziget alakzata.
- Lapszintű társadalmi összetétel: a lapok a legkisebb dokumentált egységük értékét kapják; az átrajzolt 139 + 37 + 26 körzet profilja becslés.
- Települési profil 25 000 lakos alatt; 11 város dokumentált pontja a szomszédos megyébe esik (a megyét a `placeCol('cty')` adja).
- De Baca megye (NM) jövedelme; a tagállami közszféra bértömege négy egységnél; elnyomott névmegoszlási cellák.
- Kongresszusi körzethatár a 107., 111., 115. és 117. Kongresszusra van (`histPlan`), a lapokra vetítve, 2020-as népességgel; a köztes Kongresszusoké, a korabeli körzetnépesség és a régi **tagállami törvényhozási** körzetek nincsenek a csomagban.
- A 107. Kongresszus besorolása becsült eltérése legfeljebb a népesség 0,06 %-a (Hawaii 0,56 %, New York 0,37 %); Észak-Karolina 107. kongresszusi tervét a hivatalos iratok eltérően nevezik meg, a 117.-ét egyetlen tudományos forrás adja.

**Történelmi kezdőnapok** (részletesen: `README-history.md`, `README-hist-geo.md`)
- Nincs kamarasor: 2001 – Amerikai Szamoa, Északi-Mariana-szigetek, Virgin-szigetek; 2009 – az Északi-Mariana-szigetek felsőháza. Nem dokumentált az irányítás: Alaszka alsóháza és az Északi-Mariana-szigetek alsóháza 2021, Minnesota alsóháza 2025.
- A 2017–2025-ös kamarai számok harmadlagos forrásúak; a 2001-es és 2009-es számok többnyire csak az ülésszak évére keltezettek; kilenc sornál egy második forrás más számot ad, hat sornál egy további üres hely lehetséges.
- A kezdőnapon már elfogadott, de később hatályos tagállami szabályok listája nem teljes; több döntés napja vagy hatálya nem ismert (`decided_u`, `effective_u`).
- 2020-tól a megyei (2025-ös) és a tagállami (2026-os) becslés más kiadás, összegük eltér. A népességi és a szavazókorú sorozat a kezdőnapnál későbbi éveket is tartalmaz: a motor csak a `popYear` évig olvashat.

- Költségvetés: hogy a plafon miatt alkalmaztak-e rendkívüli intézkedést, egyik napra sincs dokumentálva; a plafon alá tartozó adósság a legutóbbi közölt érték, nem a kezdőnapi.
- Bizottságok: egyetlen forrás sem közöl arányt, minden szám névsor megszámlálása; 82 arány ismeretlen (köztük mind a 40 a 2001-es napon), 27 későbbi névsorból való becslés. Névsor 2001-re nincs, 2021-re csak a képviselőházi szabálybizottságé. Három 2001-es kisebbségi vezető és a szenátusi hírszerzési bizottság 2021-es elnöke (megbízott vezette) ismeretlen, tizenhárom nem igazolt. A 2021-es szenátusi vezetők az előző Kongresszuséi (`carried_over`).
- Tisztségviselők: Washington a főügyész kivételével ismeretlen; a nem választott és a nem létező tisztségek többségénél a mód a szabálytáblából való, a napra nincs külön ellenőrizve (`rule_value_not_dated`).
- Polgármesterek: 4 910 cellából 1 310 ismeretlen (2001-ben 567, utána 165–239 naponként). Hivatalos forrás egyik tisztségviselői vagy polgármesteri sornál sincs; sok kezdet csak évre vagy hónapra ismert, vagy hiányzik. A pályákban (`realTerms`) ezek kezdőnap nélkül állnak, a zárónapjuk mind ismeretlen.

**Szabályok**
- Teljesen nem igazolt kulcsok (a játék modellfeltevésként mutatja): `budget.bal`, `leg.vac`, `muni.part`, `muni.time`, `sb.part`, `veto.amend`; a területek és a főváros sok kulcsa üres.
- A tagállami szabályok korábbi állapota ott, ahol a források nem rögzítenek változást; hitelesítési határidők, aláírási küszöbök, a szavazólapra kerülés feltételei.
