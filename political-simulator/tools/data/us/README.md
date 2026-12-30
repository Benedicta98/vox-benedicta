# Az amerikai adatcsomag – újraépítés, források, ismert hiányok

A csomag tíz JSON-fájl a `data/usa/` könyvtárban (összesen **3 268 338 bájt**, keret: 4 200 000). A játék egyetlen felületen át olvassa:
`src/usa/data.ts`. Állapotnap: 2026-12-30; a hivatalban lévők a 2026-12-31-i állapotot mutatják. A 2027. januári események a csomagban
**előrejelzések** (dokumentált választási eredményből), nem megtörtént tények. A táblák, oszlopok és döntések leírása a fájlonkénti
`README-*.md` fájlokban van; itt a közös tudnivalók állnak.

## 1. Fájlok, méret, források

| fájl | bájt | keret | építő | kiadók (fajta) és licenc | oszlopstátusz (`doc` / `mixed` / `est`) | leírás |
|---|---:|---:|---|---|---|---|
| `geo.json` | 1 120 484 | 1 150 000 | `build-geo.mjs` | Census Bureau (hivatalos), közkincs | 11 / 0 / 3 | `README-geo.md` |
| `units.json` | 604 679 | 780 000 | `build-units.mjs` | Census Bureau (hivatalos), közkincs; Wikipédia (harmadlagos, négy helynév), CC BY-SA 4.0 | 51 / 4 / 0, és 1 `edit` (magyar nevek) | `README-units.md` |
| `lean.json` | 278 537 | 300 000 | `build-lean.mjs` | MIT Election Data and Science Lab (tudományos; a tárolóban nincs licencfájl, a Dataverse-kiadás CC0 jelzése nem ellenőrzött); FEC és Census Bureau (hivatalos), közkincs; T. McGovern megyei táblái 2020-ra és 2024-re (harmadlagos), MIT; Wikipédia (harmadlagos), CC BY-SA 4.0 | 20 / 13 / 30 | `README-lean.md` |
| `people-fed.json` | 272 474 | 340 000 | `build-people-fed.mjs` | House Clerk, Szenátus, Supreme Court, White House, NARA (hivatalos), közkincs; congress-legislators (gondozott), CC0; Voteview (tudományos becslés, hivatkozás kötelező); Wikidata, CC0, és Wikipédia, CC BY-SA 4.0 (harmadlagos) | 41 / 4 / 10 | `README-people-fed.md` |
| `people-state.json` | 263 369 | 340 000 | `build-people-state.mjs` | Open States (harmadlagos), CC0 és MIT; NGA (gondozott, csak tények); Wikidata, CC0, és Wikipédia, CC BY-SA 4.0 (harmadlagos); Census Bureau (hivatalos), közkincs | 113 / 4 / 7 | `README-people-state.md` |
| `rules.json` | 84 480 | 150 000 | `build-rules.mjs` | CSG Book of the States és NGA (gondozott, csak tények); NARA, FEC, CRS, OMB, Szenátus, Supreme Court, Census Bureau (hivatalos), közkincs; Wikipédia, Open States és keresési összefoglalók (harmadlagos) | 224 / 21 / 10, cellánként is jelölve | `README-rules.md` |
| `elections.json` | 132 933 | 230 000 | `build-elections.mjs` | NARA, FEC, House Clerk, Census Bureau (hivatalos), közkincs; MIT Election Lab (tudományos, licenc mint fent); congress-legislators, CC0; Wikipédia (harmadlagos; minden 2026-os eredmény), CC BY-SA 4.0 | 115 / 44 / 14 | `README-elections.md` |
| `places.json` | 345 093 | 360 000 | `build-places.mjs` | Census Bureau (hivatalos), közkincs | 38 / 8 / 1 | `README-places.md` |
| `economy.json` | 115 913 | 130 000 | `build-economy.mjs` | BEA, Census Bureau, OMB (hivatalos), közkincs; CSG (gondozott); Tax Foundation sajtó-összefoglalókból (harmadlagos, csak tények) | 105 / 37 / 0 | `README-places.md`, 2. szakasz |
| `names.json` | 50 376 | 60 000 | `build-names.mjs` | Census Bureau (hivatalos), közkincs | 12 / 0 / 0 | `README-places.md`, 3. szakasz |

A források teljes listája (cím, URL, változat, letöltés napja) minden fájl `meta` részében és a `sources()` függvényben van. A forrásminőség betűi (`gradeOf`, `gradeAt`):
`o` hivatalos, `c` gondozott vagy tudományos, `x` külső tudományos becslés, `t` harmadlagos, `u` nem igazolt, `d` számított vagy becsült. Több forrásból való oszlop a leggyengébb betűt kapja;
a szabálycella az első forrásáét, mert az mondja ki az értéket, a többi csak ellenőrzés.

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
   7. `state-rules-government`, `state-rules-elections` – `README-rules.md`, 13. szakasz.
3. **Építők** (hálózat nélkül; a `places` a kész `geo.json`-t olvassa, a többi egymástól független):

   ```
   for b in geo units lean places people-fed people-state rules elections economy names; do node tools/data/us/build-$b.mjs || break; done
   ```
   Időbélyeg és abszolút útvonal nem kerül a kimenetbe, ezért változatlan bemenettel a fájlok bájtra azonosak (`sha256sum data/usa/*.json`).
4. **Ellenőrzés**:

   ```
   node --test tests/usa-data*.test.ts tests/usa-core.test.ts tests/usa-layers.test.ts
   node_modules/.bin/tsc --noEmit
   ```
   A fájlonkénti tesztek egy-egy táblát, a `usa-data.test.ts` a fájlok egymáshoz illeszkedését vizsgálja a közös olvasófelületen át.

**Betöltési idő – elfogadott határ: 50 ms** a teljes csomagra egy új folyamatban, egy fájlba építve (mért érték: 35–38 ms, szinte teljes egészében a 3,3 MB adat beolvasása).
A kisebb érték a játék építésének módosítását, igény szerinti adatbetöltést kívánna. A táblákból képzett mutatók mind lusták; a teszt a legjobb mérésre 60 ms-nál jelez hibát (tartalék a párhuzamos futás miatt).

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
- Születési év vagy nem: hét új képviselő, a csak kormánytagként szereplő 190 személy, 115 bíró neme; a tagállami bíróságok tagjai név szerint.
- Kormánytagok távozásának napja; 1977 előtti kormányok; a kongresszusi vezetők névsora a 2000-es évek előtt.
- Azonosság: 143 személy szerepelt mindkét személytárban és egy sorszámot kapott (19 tételesen dokumentált bizonyítékkal, `DOC_SAME`); két azonos nevű pár dokumentáltan két külön ember (`DOC_DIFFERENT`).
  Öt pár azonossága nem bizonyított, ezek külön személyek maradtak (`realUnresolved`): Mike Johnson, Sonny Perdue, Jennifer Granholm, Eddie Calvo / Edward Calvo, Pat Long / Patrick Long.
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
- Korábbi körzettérképek a 119. Kongresszus előtt: történelmi kezdőévhez nincs dokumentált adat.

**Szabályok**
- Teljesen nem igazolt kulcsok (a játék modellfeltevésként mutatja): `budget.bal`, `leg.vac`, `muni.part`, `muni.time`, `sb.part`, `veto.amend`; a területek és a főváros sok kulcsa üres.
- A tagállami szabályok korábbi állapota ott, ahol a források nem rögzítenek változást; hitelesítési határidők, aláírási küszöbök, a szavazólapra kerülés feltételei.
