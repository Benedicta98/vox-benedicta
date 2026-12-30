# `data/usa/geo.json` – a lapok térképi topológiája (gazda: `geo`)

Építő: `tools/data/us/build-geo.mjs` · olvasó: `src/usa/pack-geo.ts` · teszt: `tests/usa-data-geo.test.ts` ·
méret: **1 120 484 bájt** (keret: 1 150 000; gzip-pel kb. 778 KB) · állapotnap: 2026-12-30.

```
node tools/data/us/build-geo.mjs                         # kb. 11 másodperc; kétszer futtatva bájtra azonos kimenet (ellenőrizve)
node --test tests/usa-data-geo.test.ts                   # 7 teszt, kb. 1 másodperc
node_modules/.bin/tsc --noEmit
node tools/data/us/stage/census-geo/preview-geo.mjs      # ellenőrző képek a játék olvasóján át (kb. 7 másodperc)
```

Az építő a `codec.mjs` `STAGE` könyvtárából olvas (`US_STAGE` felülírja), hálózatot nem használ. Minden ellenőrzés `must`: ha bármelyik
megbukik, a fájl nem íródik ki. Kapcsolók kísérletezéshez: `GEO_DRY=1` (nem ír fájlt), `GEO_TOPO=<fájlnév>` (más topológiafájl a
`stage/census-geo` alól), `GEO_REPORT=<fájl>` (a részletes ellenőrző számok JSON-ban).

## 1. Mi van a fájlban

**Lap** (face): a 2020-as népszámlálási tömbök egy olyan halmaza, amelynek megyéje, 120. és 119. kongresszusi körzete, tagállami felső- és
alsóházi körzete azonos. A lapok sora rögzített: a `stage/faces_blocks.csv` sorai (14 441 sor; lapindex = sorindex). Az 50 tagállamot,
Columbia kerületet és Puerto Ricót fedik le. **Darab** (piece): rajzolható egység. A 0 … 14 440 darab maga a lap; utánuk 13 darab áll a négy
szigetterület (Amerikai Szamoa, Guam, Északi-Mariana-szigetek, Virgin-szigetek) 13 megyéjének, mert azoknak nincs tömbtáblájuk, tehát lapjuk
sincs. Összesen 14 454 darab egyetlen közös élű mozaikban, mind az öt dimenzió szerint (a szerződés tartalékmegoldásaira nem volt szükség).

| kulcs | tartalom | bájt |
|---|---|---|
| `meta` | változat, állapotnap, 6 forrás, 14 oszlopstátusz, 7 megjegyzés | 4 627 |
| `transform`, `bbox` | rács → vászon-km (`scale` 0,05 km, `translate` −2520, −1570); a vászon befoglaló téglalapja (−2520, −1570, 2250, 1570) | 70 |
| `nArcs`, `nPts` | 46 647 ív, 263 573 ívpont | 11 |
| `arcs` | az ívek (base64, varint, zigzag-különbségek rácsegységben) | 785 242 |
| `rings` | darabonként a gyűrűk ívlistái (base64, varint-jelek); 16 346 gyűrű, ebből 29 lyuk | 133 938 |
| `f` | a laptábla: `n`, `ctyN`, `cd120`, `cd119x`, `sldu`, `sldl`, `pop20`, `area`, `lab`, `labx`, `host` | 193 841 |
| `isl` | a 13 szigetterületi megye darabja: megyeindex, a küldött körzetindexe, szárazföldi terület | 243 |
| `st` | 56 tagállam: FIPS-kód, megyéinek száma a közös megyesorrendben, címkepont | 1 129 |
| `insets` | a hat betét kerete a felületnek (sokszög vászon-km-ben) | 560 |
| `albers` | a vetület: `R` és a hét keret állandói | 721 |

Koordináták: **vászon-kilométer** az összetett Albers-vetületben, x keletre, y **délre** nő. A fő keret az összefüggő 48 tagállam és a főváros;
betétben áll Alaszka (0,35-szörös), Hawaii, Puerto Rico a Virgin-szigetekkel, Guam (2-szeres), az Északi-Mariana-szigetek (0,6-szoros) és
Amerikai Szamoa (1,2-szeres). A rács egysége 0,05 km; a `places.json` pontjai ugyanezen a rácson állnak.

**Ívek** (`arcs`). Ívszám, majd ívenként fej = pontszám·2 + folytatás (sima varint), utána (dx, dy) zigzag-varint párok. A különbséglánc az
ívek között nem indul újra: az első pont az előző ív utolsó pontjához képest értendő; folytatás = 1 esetén az első pont azonos vele, ezért
nincs is leírva (28 977 ív ilyen). Az ívek az első használat sorrendjében és irányában állnak.

**Gyűrűk** (`rings`). Darabonként fej: páratlan = egyetlen külső gyűrű (ívszám·2 + 1); páros = gyűrűszám·2, utána gyűrűnként
(ívszám·2 + lyuk-e). A gyűrű ívei jelek: páros 2n = n új ív a futó számláló szerint, előre irányban; páratlan 2d + 1 = a (számláló − 1 − d).
ív megfordítva (45 135 visszahivatkozás). Minden ívet pontosan egy darab jár be előre, és legfeljebb egy másik visszafelé. Körüljárás: a külső
gyűrű előjeles területe pozitív (a képernyőn az óramutató járásával egyező), a lyuké negatív. Alakzat nélküli darab feje 0.

**Laptábla** (`f`), a hosszú oszlopok `encInts` kódolással:

| oszlop | tartalom | egység, kódolás |
|---|---|---|
| `ctyN` | megyénként a lapok száma (3 235 érték); a lapok megye szerint rendezettek, ebből adódik a lap megyéje | darab |
| `cd120` | a 120. Kongresszus körzete: 0–434 a szavazati jogú körzetek gerincindexe, 435 + k a k. küldött (DC, AS, GU, MP, PR, VI); −1 = nincs | gerincindex, különbségkódolt |
| `cd119x` | a 119. Kongresszus körzete csak ott, ahol eltér a 120.-től (1 752 lap, 9 tagállam): `i` lapindexek, `v` értékek | gerincindex |
| `sldu`, `sldl` | tagállami felső- és alsóházi körzet (2026-os beosztás); −1 = nincs | gerincindex, különbségkódolt |
| `pop20` | népesség a 2020-as népszámlálás szerint | fő |
| `area` | szárazföldi terület | km², 0,001 pontossággal |
| `lab` | címkepont darabonként (lapok + szigetterületi megyék): 1 bájt, v·16 + u a darab befoglaló téglalapjának 16×16-os rácsán | base64 |
| `labx` | címkepont-kivétel keskeny alakzatra (1 darab): `i` darabindex, `x`, `y` rácsegységben | |
| `host` | gazdalap a 290 alakzat nélküli laphoz: `i` lapindexek, `h` = gazda − lap | |

A fájlban a „nincs” jele −1; az olvasó `Uint16Array` oszlopaiban 65535 (`NONE`).

## 2. Források

Mindegyik kiadója a U.S. Census Bureau; letöltve 2026-12-30; fajta: hivatalos. Licenc: közkincs (az Egyesült Államok szövetségi kormányának
műve). A TIGER/Line metaadatai szerint a termék nem áll szerzői jogi védelem alatt, de a forrást meg kell nevezni; javasolt felirat:
„Határok és földrajzi kapcsolatok: U.S. Census Bureau, TIGER/Line és kartográfiai határfájlok, 2025–2026.”

| azonosító | cím, tartalom | URL | változat |
|---|---|---|---|
| `tiger26` | TIGER/Line Shapefiles 2026: megyék (`COUNTY/tl_2026_us_county.zip`, 3 235 egység), a 120. Kongresszus körzetei (`CD/tl_2026_<SS>_cd120.zip`, 56 fájl), tagállami felsőházi (`SLDU/`, 52 fájl) és alsóházi (`SLDL/`, 50 fájl) körzetek | https://www2.census.gov/geo/tiger/TIGER2026/ | 2026 (kiadva 2026-10-06; a CD réteg 2026-11-09) |
| `tiger25cd` | TIGER/Line Shapefiles 2025: a 119. Kongresszus körzetei abban a 9 tagállamban, ahol a 120.-ra változtak (AL, CA, FL, LA, NC, OH, TN, TX, UT) | https://www2.census.gov/geo/tiger/TIGER2025/CD/ | 2025 (kiadva 2025-09-22) |
| `cb25` | Cartographic Boundary Files 2025: tagállamok, 1:500 000 – a partvonalra vágott körvonal; az `ALAND`, `AWATER` mező az ellenőrzéshez | https://www2.census.gov/geo/tiger/GENZ2025/shp/cb_2025_us_state_500k.zip | 2025. január 1-jei állapot (kiadva 2026-04-23) |
| `pl2020` | 2020 Census Redistricting Data (P.L. 94-171), földrajzi fejlécfájlok: a tömbök népessége (`POP100`) és szárazföldi területe (`AREALAND`) | https://www2.census.gov/programs-surveys/decennial/2020/data/01-Redistricting_File--PL_94-171/ | 2020. április 1. |
| `bef` | Block Equivalency Files: tömb → 120. Kongresszus (`2027/120-congressional-district-befs/cd120.zip`), 119. Kongresszus (`2025/119-congressional-district-befs/cd119.zip`), 2026-os tagállami körzetek (`2027/2026-state-legislative-bef/sld{u,l}26.zip`) | https://www2.census.gov/programs-surveys/decennial/rdo/mapping-files/ | 2026-10-07; a 119. Kongresszusé 2025 |
| `grfc` | Geographic Relationship File – Current, Connecticut: a 2020-as tömbök mai megyéje (a 9 tervezési régió) | https://www2.census.gov/geo/docs/maps-data/data/grf/2026/public_grfc_cur26_09.txt | 2026 |

A `pl2020`, a `bef` és a `grfc` a közös `stage/faces_blocks.csv`-n keresztül kerül a csomagba (a laptábla minden oszlopa abból való).

## 3. Az előkészített bemenetek újraépítése a nyers gyorsítótárból

Jelölés: `T` = `tools/data/us/stage/census-geo` (a tároló gyökeréből), `R` = a nyers gyorsítótár (`US_RAW`, alapértelmezés
`/tmp/claude-0/s/897627055868/scratchpad/us/raw`), `S` = az előkészített fájlok könyvtára (`US_STAGE`, alapértelmezés `…/us/stage`),
`W` = tetszőleges munkakönyvtár. Függőségek: Node ≥ 22.18, a tároló `mapshaper` (0.8.35) és `sharp` fejlesztői csomagja, `curl`, `unzip`,
Python 3 (csak szabványos könyvtár; a letöltött fájlokat olvasó szkriptek `-I` kapcsolóval futnak).

```
# 0. letöltés: a dl.sh a meglévő fájlt nem tölti le újra, kérésenként 0,5 mp szünetet tart; a gyorsítótár helye a szkript elején áll (B=…/raw/census-geo)
for l in 1 2 3 4 5 6 7 8; do $T/dl.sh $T/list$l.txt; done
#    a geo építőhöz ebből kell: list1 (kartográfiai államfájl; a tables.py bemenetei), list2 (120. Kongresszus), list4 (tömbmegfeleltetés),
#    list5 (GRF-C, Connecticut), list6 (megyék), list7 + list8 (tagállami körzetek mind a 102 fájlja és a 119. Kongresszus 9 fájlja)
#    a P.L. 94-171 fájlok ($R/census-people/dec2020/pl) a census-people család letöltőjével: tools/data/us/stage/census-people/dl_pl.sh

# 1. kicsomagolás: minden archívum saját könyvtárba, $R/census-geo/x/<név>/ alá (a bef és a gazetteer archívumai bef_, illetve gaz_ előtaggal)
cd $R/census-geo && for z in */*.zip; do sub=${z%%/*}; n=$(basename "$z" .zip); case $sub in bef) d=bef_$n;; gazetteer) d=gaz_$n;; *) d=$n;; esac; \
  [ -d x/$d ] || { mkdir -p x/$d && unzip -q -o "$z" -d x/$d; }; done

# 2. a lapok táblája (közös bemenet, minden építő ezt használja; a sorrendje rögzített)
$T/split_bef.sh $R/census-geo/x $W/bef                                         # a négy országos tömbmegfeleltetési fájl tagállamonként
python3 -I $T/faces.py $R/census-people/dec2020/pl $W/bef $R/census-geo/grf2026/public_grfc_cur26_09.txt $S/faces_blocks.csv

# 3. a census-geo család táblái: az építő a states.csv-t (hivatalos terület az ellenőrzéshez) és a counties.csv-t (a szigetterületi megyék területe) olvassa
python3 -I $T/overlaps.py $R/census-people/dec2020/pl $W/bef $R/census-geo/grf2026/public_grfc_cur26_09.txt $S/census-geo/overlaps    # kb. 4 perc
python3 -I $T/tables.py $R/census-geo $S/census-geo                            # states.csv, counties.csv, cd119.csv, cd120.csv, sldu.csv, sldl.csv, places.csv, …

# 4. a geometria két lépése, majd az építő és az ellenőrző képek
node --max-old-space-size=7000 $T/faces_mosaic.mjs                             # kb. 1,5 perc → $S/census-geo/mosaic/<SS>.json (56 fájl) és report.json
node --max-old-space-size=7000 $T/faces_topo.mjs                               # kb. 40 másodperc, ~2 GB memória → $S/census-geo/faces_topo.json
node tools/data/us/build-geo.mjs                                               # → data/usa/geo.json
node $T/preview-geo.mjs                                                        # → $S/geo-preview/*.png
```

A 3. lépés `tables.py` szkriptje az `overlaps.py` kimenete nélkül is lefut, de akkor a táblák népességoszlopai üresen maradnak; a `geo` építő
azokat nem olvassa, más építők viszont igen, ezért a közös `stage/census-geo` könyvtárba csak az `overlaps.py` után érdemes futtatni.
A `spine.json` közös bemenet, nem ennek a családnak a terméke. A 4. lépés mindhárom kimenete újrafuttatva bájtra azonos (ellenőrizve:
az 56 mozaikfájl, a `report.json`, a `faces_topo.json` és a `geo.json` is).

A `T` könyvtár tartalma:

| fájl | eredet | szerep |
|---|---|---|
| `dl.sh`, `list1.txt` … `list7.txt` | felderítő szkript, **változatlan másolat** | gyorsítótárazott letöltés; a listák sorai: `<alkönyvtár> <URL>` |
| `split_bef.sh`, `overlaps.py`, `tables.py` | felderítő szkript, változatlan másolat | a tömbmegfeleltetési fájlok felbontása; népességi átfedések; a család táblái |
| `faces.py` | felderítő szkript (`tmp/faces/`), változatlan másolat | a lapok táblája (`faces_blocks.csv`) |
| `proj.mjs` | felderítő szkript, változatlan másolat | a felderítés vetülete; az építő ehhez méri a sajátját |
| `list8.txt` | saját | 111 URL: a tagállami körzetek mind a 102 TIGER 2026 fájlja (ebből 5 már megvolt) és a 119. Kongresszus 9 fájlja |
| `frames.mjs` | saját | a vetület keretei, a rács, a keretenkénti vágás (`KEEP`) és a betétek keretei (`INSETS`) |
| `faces_mosaic.mjs` | saját | 1. lépés: tagállamonként a lapok pontos mozaikja |
| `faces_topo.mjs` | saját | 2. lépés: országos közös élű topológia, apró darabok beolvasztása, változó tűrésű egyszerűsítés |
| `preview-geo.mjs` | saját | ellenőrző képek a `src/usa/pack-geo.ts` olvasón keresztül |

## 4. Hogyan készül a geometria

**1. lépés – mozaik tagállamonként (`faces_mosaic.mjs`).** A megyék (TIGER 2026), a 120. Kongresszus körzetei, a tagállami felső- és alsóházi
körzetek (TIGER 2026), valamint – a 9 érintett tagállamban – a 119. Kongresszus körzetei (TIGER 2025) vonalainak uniója (`mapshaper -union`),
levágva a 2025-ös kartográfiai államfájl összeolvasztott körvonalára (`-clip`), majd darabokra bontva. Minden darab a (megye, cd120, sldu,
sldl, cd119) kódjai alapján kap lapot a `faces_blocks.csv`-ből. Az a darab, amelynek kódkombinációja a tömbtáblában nem létezik (két évjárat
eltérő vonalai közti szilánk; körzethatárral kettévágott tömb, amelyet a Census egészben számol egy körzethez), vagy amelynek lapja vízi
(`ZZ`/`ZZZ` kód) vagy szárazföld nélküli, a szomszédjába olvad: abba a már besorolt szomszédba, amellyel a legtöbb kódja egyezik (a megye a
legerősebb), holtversenyben a hosszabb közös határ, majd a kisebb lapindex dönt. Számok: 24 467 darab; 3 631 beolvadt (1 801 km²; ebből
20 darab nagyobb 0,5 km²-nél, együtt 1 765 km²: a törvényhozási körzetekből kihagyott nagy belvizek, például a Pontchartrain-tó Louisianában
és a Winnebago-tó Wisconsinban); 1 darab (0,15 km²) besorolt szomszéd nélkül maradt ki. A lapok ezután a vászonra vetülnek, és a 0,05 km-es
rácsra igazodnak (17 972 326 forráspontból 10 717 627 rácspont). A `report.json` laponként a pontos, egyszerűsítés előtti területet is rögzíti.

**2. lépés – országos topológia és egyszerűsítés (`faces_topo.mjs`).** Az 56 mozaik egyesül és megtisztul (`-clean gap-width=0`: az átfedések
és az összecsukódott sávok eltűnnek, a valódi rések – szorosok, öblök – megmaradnak): 26 465 darab, 5 485 585 pont. Utána:

- *Tűrés.* Te = clamp(√(a lapot tartalmazó legkisebb egység – megye vagy körzet – vászon-területe) / 40; 0,1; 0,8) km. A lap tűrése
  T = clamp(min(Te, √(a lap legnagyobb darabjának vászon-területe) / 6); 0,1; 0,8) km: sűrű városi körzetben 0,1 km, ritkán lakott vidéken
  0,8 km, de egy kis lap a saját méretéhez képest is felismerhető marad. Közös íven a finomabb érték győz. A szigetterületek tűrése 0,15 km.
- *Apró darabok.* Egy lap nem legnagyobb darabja a szomszédjába olvad, ha vászon-területe kisebb, mint Te² (9 492 darab; 8 802 beolvadt,
  690 szabadon álló apró sziget – 116,9 vászon-km² – kimaradt). A lap legnagyobb darabja csak akkor olvad be, ha kisebb 0,02 km²-nél
  (2·0,1²): ilyenkor a lap alakzat nélkül marad (135 lap), és a `host` rögzíti, melyik szomszédba olvadt.
- *Egyszerűsítés.* `mapshaper -simplify weighted keep-shapes variable interval=T` (súlyozott Visvalingam), majd újabb tisztítás és a pontok
  rácsra kerekítése. Eredmény: 14 162 alakzat, 46 727 ív, 264 865 pont.

**3. lépés – az építő (`build-geo.mjs`).** A gyűrűk pontjaiból saját, maximális íveket épít (csomópont ott van, ahol egy pontnak kettőnél több
különböző szomszédja van), egységesíti a körüljárást, elhagyja a pontosan egy egyenesbe eső belső pontokat (1 211), és bezárja az apró
réseket: a darabok uniójának 0,02 km²-nél kisebb lyukát az a szomszédos darab kapja meg, amelyik a leghosszabb élen határos vele (1 rés,
0,0063 km², McLean megye, Illinois – a rácsra kerekítés hagyta három lap találkozásánál). Ezután kódol, számol címkepontokat és gazdalapot, és
lefuttatja az ellenőrzéseket.

A tűrés hangolása (D = a Te osztója, B = felső korlát, F = a lapméret osztója; a többi paraméter azonos):

| D | B (km) | F | pontok | `geo.json` (bájt) |
|---|---|---|---|---|
| 20 | 2,0 | 4 | 172 986 | 884 869 |
| 30 | 1,2 | 5 | 217 234 | 1 002 409 |
| 36 | 1,0 | 6 | 242 566 | 1 067 140 |
| 40 | 1,0 | 6 | 255 525 | 1 100 188 |
| **40** | **0,8** | **6** | **263 577** | **1 119 693** (a választott; a rés bezárása és a fejléc bővítése után 263 573 pont, 1 120 484 bájt) |
| 45 | 1,5 | 6 | 267 293 | 1 130 065 |
| 40 | 0,6 | 6 | 283 153 | 1 168 861 (a kereten felül) |

## 5. Az oszlopok státusza

| oszlop | státusz | megjegyzés |
|---|---|---|
| `arcs`, `rings` | `doc` | hivatalos TIGER/Line határok, generalizálva (tűrés 0,1–0,8 km) és a kartográfiai partvonalra vágva |
| `f.cty`, `f.cd120`, `f.cd119`, `f.sldu`, `f.sldl` | `doc` | a tömbök hivatalos besorolása (tömbmegfeleltetési fájlok; Connecticutban GRF-C) |
| `f.pop20`, `f.area` | `doc` | a tömbök `POP100`, illetve `AREALAND` értékeinek összege (P.L. 94-171) |
| `isl.cty`, `isl.area` | `doc` | a megye `ALAND` mezője (TIGER 2026) |
| `f.lab`, `st.lab` | `est` | számított belső pont, nem a Census belső pontja |
| `f.host` | `est` | számított megjelenítési segédadat |

Az `insets` és az `albers` elrendezési állandó, nem forrásadat, ezért nincs státusza.

## 6. Döntések, ahol a szerződés választást hagyott

- **Rács és vászon.** 0,05 km-es rács; a keretek a felderítés `proj.mjs`-ével azonosak, egy kivétellel (8. szakasz). A `places` építő a fő, az
  alaszkai és a hawaii keret állandóit másolja, és futás közben ellenőrzi az egyezést a `frames.mjs`-sel és a `geo.json`-nal, ezért ez a három
  keret és a `transform`, `albers.R`, `albers.frames[].{id,lat1,lat2,lon0,lat0,k,dx,dy}`, `insets[].{fips,poly}` mezők neve nem változhat
  a `places.json` újraépítése nélkül.
- **Partvonal.** A 2025-ös kartográfiai államfájl 1:500 000-es körvonala. Ez a szárazföldet és a belvizeket (tavak, folyók) tartalmazza, a parti
  vizeket, a felségvizeket és a Nagy-tavak vizét nem. A lapok alakzata ezért belvizet is tartalmaz; a szárazföldi terület az `f.area`.
- **Szigetterületek.** Megyénként egy darab a laptábla után (`isl`), hogy a térképen megjelenjenek; körzetük a küldötté, törvényhozási körzetük
  a csomagban nincs.
- **Keretenkénti vágás** (`frames.mjs`, `KEEP`): lásd a 9. szakaszt.
- **Betétkeretek.** Az alakzatok befoglalói kb. 8–15 km ráhagyással; Alaszkáé lépcsős, mert a bal felső sarkában áll a három csendes-óceáni
  terület oszlopa. Az építő az egyszerűsítés előtti mozaik minden pontjára ellenőrzi, hogy a saját keretében van.
- **Címkepont.** A darab befoglaló téglalapjának 16×16-os rácsán az a belső pont, amely a legmesszebb van a határtól (1 bájt); ha a rácsnak
  nincs belső pontja, a 128×128-as rács legjobb pontja kerül a kivételek közé (1 darab). A tagállam címkepontja a legnagyobb összefüggő
  részének belső pontja egy 64×64-es rácson.
- **Gazdalap.** Az egyszerűsítés előtt beolvadt lapnál az a szomszéd, amelybe olvadt; a többinél ugyanabban a megyében a legtöbb közös
  körzetkódú, azon belül a legnépesebb rajzolható lap.
- **Kódolás.** A megye futáshosszként, a 119. Kongresszus ritka kivétellistaként áll; az ívek és a gyűrűk kódolása a 8. szakaszban.

## 7. Ellenőrzések

Az építőben (`must`), a végleges futás számaival:

- a laptábla 14 441 sor; a népesség összege **334 735 155**; minden sor kódja megvan a gerincben, a lapok megye szerint rendezettek;
- rétegek: lap nélküli megye pontosan a 13 szigetterületi megye; lap nélküli kongresszusi körzet pontosan a négy szigetterület küldötte
  (436, 437, 438, 440); minden felső- (1 958) és alsóházi (4 873) körzetnek van lapja; minden lappal rendelkező egységnek van rajzolható lapja;
- alakzat nélküli megye pontosan kettő: Rose-sziget (60030) és Swains-sziget (60040);
- terület: a kódolt alakzat és a pontos mozaik eltérése tagállamonként legfeljebb 0,13 %, a szigetterületeken legfeljebb 1,29 % (korlát: 2 %);
  a lapok szárazföldi területének összege a hivatalostól legfeljebb 0,26 %-kal tér el (korlát: 0,5 %); a 21 tengerpart és Nagy-tavak nélküli egységben a mozaik
  a hivatalos teljes területtől (szárazföld + víz) legfeljebb 0,28 %-kal tér el; a többiben a szárazföld 98 %-a és a teljes terület 102 %-a közé
  esik (kivétel: Északi-Mariana-szigetek, lásd lent);
- a vetület a `proj.mjs`-ével azonos (10 pont × 56 tagállam, eltérés < 10⁻⁹ km), Amerikai Szamoa keretének eltolását kivéve;
- a hat betétkeret páronként diszjunkt; a betétes tagállamok minden pontja a saját keretében van (ráhagyás legalább 7,8 km), a fő keret egyetlen
  pontja sem esik betétbe (legalább 31,2 km);
- síkbeli következetesség: a darabok uniójában nincs lyuk; a 216 926 ívszakasz között nincs kereszteződés, szakasz belsejét érintő pont vagy
  egymást fedő szakasz; minden ívet pontosan egy darab jár be előre és legfeljebb egy visszafelé;
- a kódolt ívek és gyűrűk visszafejtve pontosan a forrást adják; a kimenet legfeljebb 1 150 000 bájt.

A teszt (`tests/usa-data-geo.test.ts`, 7 teszt) az olvasón keresztül ugyanezeket az összegeket ellenőrzi, továbbá kézzel ellenőrzött értékeket:
hivatalos 2020-as népesség tíz tagállami szintű egységre és hét megyére (például Los Angeles megye 10 014 009, Loving megye 64, Kalawao megye 82 fő),
Montana két körzete (542 112 és 542 113 fő), az alsóház nélküli lapok népessége (Nebraska 1 961 504 + Columbia kerület 689 545), a
`faces_blocks.csv` négy sora, a vetület öt pontja egy független (Snyder-képletek szerinti) számításból, 25 ismert hely pontkeresése
(Anchorage, Honolulu, San Juan, Hagåtña, Pago Pago, Saipan, Rota, a Virgin-szigetek három szigete; a Mexikói-öböl és a Michigan-tó üres),
tagállamok szomszédsága (Missouri és Tennessee nyolc-nyolc szomszédja; Arizona és Colorado nem szomszéd), valamint a Wyoming–Colorado
(≈ 420 km) és a Colorado–Kansas (≈ 334 km) határ hossza. Külön, egyszeri ellenőrzésként a laptábla mind a 14 441 sora egyezett a
`faces_blocks.csv`-vel az olvasón át (0 eltérés).

**Terület a hivatalos szárazföldi területhez mérve.** A szerződés 2 %-os próbája 27 egységben teljesül az 56-ból. A többiben az alakzat a
körvonalon belüli belvíz miatt nagyobb: DC +11,8 %, LA +9,0 %, FL +8,6 %, RI +6,0 %, ME +5,9 %, MD +5,8 %, MN +5,7 %, NJ +5,5 %, MA +4,7 %,
VT +4,1 %, NY +3,8 %, SC +3,5 %, NH +3,4 %, WI +3,3 %, GU +3,3 %, DE +3,1 %, CT +2,9 %, UT +2,7 %, MI +2,7 %, VA +2,4 %, AR +2,3 %,
KY +2,3 %, TN +2,2 %, ND +2,2 %, AK +2,1 %, GA +2,1 %, AL +2,1 %, NC +2,0 %; az Északi-Mariana-szigeteken −12,7 % (négy kimaradó sziget).
Példa: Texas alakzata 688 175 km², hivatalos szárazföldje 676 660 km², hivatalos vízterülete (a parti vizekkel együtt) 19 008 km²; Wyomingé
252 886, 251 458, illetve 1 868 km². Az összes alakzat együtt 9 334 830 km², a hivatalos szárazföldi terület 9 162 496 km² (+1,9 %).

## 8. Eltérések a szerződéstől

1. **Ívkódolás.** A `src/geo/topology.ts` kódolásának tömörebb változata (lásd 1. szakasz): a különbséglánc nem indul újra ívenként, a láncolt
   kezdőpont nincs leírva, az ívszám és az ívfej sima varint. A `topology.ts` `arcs()` függvénye ezt a folyamot nem olvassa; az olvasó a
   `pack-geo.ts` `arcs()`, amely ugyanolyan alakú eredményt ad (ívenként `Float64Array`). Ok (mérve): a szigorú formátumban, ívenként abszolút
   kezdőponttal ugyanez az ívfolyam 1 074 916 bájt volna a 785 240 helyett (+289 676), a fájl 1 410 160 bájt – a keretbe csak a pontok mintegy
   harmadának elhagyásával férne be.
2. **Gyűrűk.** Nem sima ívazonosító-listák, hanem futás/visszahivatkozás jelek (az ívek az első használat sorrendjében állnak).
3. **A laptábla oszlopai.** A megye futáshossz (`ctyN`), a 119. Kongresszus ritka kivétellista (`cd119x`); a „nincs” jele a fájlban −1, az
   olvasóban 65535.
4. **Szigetterületi darabok.** A mozaik 13 darabja nem a `faces_blocks.csv` sora (darabindex ≥ a lapok száma).
5. **Területi próba.** A „tagállamonként a hivatalos szárazföldi terület 2 %-án belül” próba a kartográfiai körvonal belvizei miatt csak 27
   egységben teljesül; helyette az építő a 7. szakasz szigorúbb, a körvonal természetéhez illő próbáit futtatja.
6. **Amerikai Szamoa kerete.** dx = −2210, dy = 850 (a `proj.mjs`-ben −2150, 950): az eredeti helyen a Manu‘a-szigetek az alaszkai betétbe
   estek volna. A `places.json`-t nem érinti (ott nincs szamoai pont).
7. **A keretekből kimaradó szigetek** (9. szakasz) – a területük és népességük a táblákban megvan, csak az alakzatuk hiányzik.
8. **Apró alakzatok.** 290 lapnak nincs alakzata; 690 szabadon álló apró sziget kimaradt, a lapok apró különálló darabjai a szomszédba olvadtak;
   egy 0,0063 km²-es rés be lett zárva.

## 9. Hiányok – amit a játéknak „nincs dokumentált adat” felirattal vagy külön jelöléssel kell mutatnia

- **Szigetterületek (AS, GU, MP, VI).** Nincs lapjuk: a laptábla népességet, szárazföldi területet és törvényhozási körzetet nem ad róluk
  (`pieceUnits('sldu' | 'sldl')` értéke `NONE`). A megyénél finomabb bontás és a tagállami törvényhozási körzetek térképe: nincs dokumentált adat.
- **Rose-sziget (60030) és Swains-sziget (60040).** A megye sora megvan, alakzata nincs (a kereten kívül esnek); a térképen nem mutathatók.
- **Kimaradó szigetek.** Niihau, Lehua, Kaula és az Északnyugati Hawaii-szigetek (a közös Hawaii- és Alaszka-keretben Niihau az alaszkai „nyél”
  déli csücskére esne; Niihau lakói a lapjuk Kauai szigeti részén jelennek meg); Agrihan, Asuncion, Maug és Farallon de Pajaros (lakatlan,
  Északi-Mariana-szigetek); Rose-atoll és Swains-sziget.
- **Alakzat nélküli lapok (290, összesen 1 421 fő, 2,86 km² szárazföld).** 135 apró lap az egyszerűsítés előtt beolvadt (1 370 fő); 80 vízi lap
  szárazföld nélkül; 5 vízi kódú lap kevés szárazfölddel; 39 szárazföld nélküli lap; 6 lapnak a határvonalak uniójában nincs megfelelő darabja
  (31 fő); 25 a rácson elfajult (20 fő). A legnépesebb egy 330 lakosú manhattani tömb. A térképen a gazdalap alakzatában jelennek meg
  (`faceHost`, `hostedFaces`); a gazda körzetkódjai eltérhetnek (megye 286, cd120 245, sldu 142, sldl 125 esetben egyezik a 290-ből), ezért
  minden összesítés a laptáblából készüljön, ne az alakzatokból.
- **Belvizek.** A tavak és folyók nincsenek kivágva, vízrajzi réteg nincs a csomagban; az alakzat területe (`shapeKm2`) nem szárazföldi terület.
- **Korábbi körzethatárok.** Csak a 119. és a 120. Kongresszus, valamint a 2026-os tagállami körzetek vonalai vannak meg; korábbi kezdőévek
  körzettérképe: nincs dokumentált adat.
- **Vízen átívelő szomszédság.** Az `adjacency()` csak közös határvonalat ismer; a szigetek és a betétek kapcsolatait (híd, komp) nem tartalmazza.
- **Generalizálás.** A 0,1–0,8 km-es tűrésnél kisebb részletek nem látszanak; az alakzatok tájékoztató jellegűek, nem jogi határleírások.

## 10. Az olvasó (`src/usa/pack-geo.ts`)

Minden visszafejtés az első használatkor történik (import idején nincs munka); a visszaadott típusos tömbök közös gyorsítótárak, nem
módosíthatók. Minden geometriai függvény **darabindexet** vár; a koordináta vászon-km.

| függvény | eredmény |
|---|---|
| `geoMeta()`, `faceCount()`, `pieceCount()`, `geoBounds()`, `geoTransform()`, `stateFips()` | fejléc; 14 441; 14 454; a vászon; a rács; az 56 FIPS-kód |
| `arcCount()`, `arcs()` | a visszafejtett ívek: ívenként `Float64Array` [x, y, …] |
| `hasShape(p)`, `faceRings(p)`, `ringHoles(p)`, `facePolys(p)` | a darab gyűrűi előjeles ívazonosítókkal (`~id` = megfordítva); lyuk-jelzők; sokszögekre bontva |
| `ringPoints(ids)`, `ringArea(pts)` | egy gyűrű pontjai; előjeles terület (külső: pozitív) |
| `outline(pieces)`, `unitOutline(layer, unit)` | darabok uniójának határa ívkioltással, zárt gyűrűkként |
| `pieceUnits(layer)`, `faceUnits(layer)`, `layerSize(layer)`, `unitPieces(layer, unit)`, `countyState()` | egységindex darabonként (`Uint16Array`, `NONE` = 65535); a réteg mérete; az egység darabjai |
| `facePop20()`, `faceLandKm2()`, `islandPieces()` | népesség és szárazföldi terület laponként (hossz: `faceCount()`); a szigetterületi megyék |
| `faceHost()`, `shapelessFaces()`, `hostedFaces(p)` | gazdalap; az alakzat nélküli lapok; egy lap vendégei |
| `arcSides()`, `borderArcs(unitOf, outer)`, `adjacency()` | az ívek két oldala; határívek tetszőleges beosztáshoz; szomszédság valós km-ben |
| `project(lon, lat, fips)`, `unproject(x, y)`, `insetAt(x, y)`, `frames()`, `insets()`, `pieceScale()` | vetület oda és vissza; a betét a vászon egy pontjában; nagyítás darabonként |
| `pieceBoxes()`, `shapeKm2(p)`, `pieceContains(p, x, y)`, `pieceAt(x, y)`, `labelPoint(p)`, `stateLabel(st)` | befoglaló téglalapok; alakzatterület valós km²-ben; pontkeresés (10 km-es rácsindex); címkepontok |

Rétegek (`GeoLayer`): `st`, `cty`, `cd120`, `cd119`, `sldu`, `sldl`. Az indexek a közös gerinc indexei: tagállam 0–55 (FIPS-sorrend), megye
0–3234, kongresszusi körzet 0–434 és a küldöttek 435–440 (DC, AS, GU, MP, PR, VI), felsőház 0–1957, alsóház 0–4872.

Tudnivalók az illesztéshez:

- Új körzetbeosztás kirajzolása: `borderArcs(unitOf)` a vonalakhoz (`unitOf[darab]` tetszőleges azonosító), `outline(darabok)` a kitöltéshez.
- A `project` a tagállam FIPS-kódja szerint választ keretet (ismeretlen kód a fő keretbe kerül); a kód nélküli földrajzi pont keretét a hívónak
  kell eldöntenie. Az `unproject` a vászon pontjának helye szerint dönt.
- A `facePop20()` és a `faceLandKm2()` hossza `faceCount()`: a szigetterületi darabokra nem indexelhető (azok területe: `islandPieces()`).
- A `labelPoint` az alakzat nélküli lapnál a gazdalap pontját adja; az alakzat nélküli szigetterületi megyénél `[NaN, NaN]`.
- A `pieceAt` −1-et ad a tengeren, a Nagy-tavakon és a betétek közti üres vásznon; a belvíz a lapjához tartozik. 500 000 keresés 0,2–0,5 mp.
- Az `adjacency()` hosszai az egyszerűsített vonalon mért valós kilométerek; az alakzat nélküli lap egyetlen szomszédja a gazdalapja, 0 km-rel.

## 11. Ellenőrző képek

A `preview-geo.mjs` a játék olvasóján (visszafejtés, határkioltás, pontkeresés) keresztül rajzol; a képeket megnéztem. Hely:
`/tmp/claude-0/s/897627055868/scratchpad/us/stage/geo-preview/` (`$S/geo-preview/`).

| fájl | tartalom |
|---|---|
| `national-state.png`, `national-cd120.png`, `national-faces.png` | országos nézet tagállam, kongresszusi körzet, illetve lap szerint színezve; a betétek kereteivel és a címkepontokkal |
| `metro-houston-sldl.png`, `metro-houston-centre-sldl.png`, `metro-losangeles-sldl.png`, `metro-newyork-sldl.png`, `metro-chicago-sldl.png` | sűrű nagyvárosi térségek alsóházi körzet szerint |
| `metro-houston-cd119.png`, `metro-houston-cd120.png` | a 119. és a 120. Kongresszus körzetei Houstonban (átrajzolt térség) |
| `inset-alaska-sldl.png`, `inset-hawaii-sldl.png`, `inset-puertorico-vi-sldl.png`, `inset-guam-cnmi-samoa-county.png` | a betétek |
| `rural-kansas-sldl.png`, `rural-county-zoom-sldl.png`, `newengland-sldl.png` | ritkán lakott vidék; egy megye közelről; Új-Anglia sok apró körzete |
| `outline-michigan.png`, `outline-tx18-cd120.png` | határkioltás: egy tagállam, illetve egy kongresszusi körzet körvonala |
| `pick-houston.png` | a pontkeresés rasztere a határívekkel együtt |
