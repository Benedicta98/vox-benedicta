# `data/usa/hist-geo.json` – korábbi kongresszusi körzetbeosztások a lapokon

Építő: `tools/data/us/build-hist-geo.mjs` · olvasó: `src/usa/pack-hist-geo.ts` · teszt: `tests/usa-data-hist-geo.test.ts` ·
méret: **128 377 bájt** (keret: 240 000) · állapotnap: 2026-12-30.

```
node tools/data/us/build-hist-geo.mjs          # kétszer futtatva bájtra azonos kimenet (ellenőrizve)
node --test tests/usa-data-hist-geo.test.ts    # 7 teszt
```

Az építő a `$US_STAGE/hist/cd-lines/` tábláit és a kész `geo`, `units`, `elections`, `people-fed` fájlt olvassa (az utóbbi kettőt csak
ellenőrzéshez), hálózatot nem használ. Minden ellenőrzés `must`: ha bármelyik megbukik, a fájl nem íródik ki.

## 1. Tartalom

A 2001., 2009., 2017. és 2021. január 21-i kezdőnap Kongresszusának (107., 111., 115., 117.) körzetei a csomag 14 441 lapján. A 119. Kongresszus
nincs tárolva: a `histPlan(119)` a `geo.json` pontos `cd119` oszlopából áll elő, ott nincs osztott lap.

| rész | tartalom |
|---|---|
| `z` | a 462 lakatlan lap indexe (`i`) és fajtája (`w`: 0 szárazföldi, 343 lap; 1 csak vízterület, 119 lap) |
| `P[<Kongresszus>]` | egy beosztás: `n` (körzetek tagállamonként), `gr` (minőség tagállamonként, `-` = nincs hely), `fl` (jelek), `src` (fő forrás), a lapok és a körzetek oszlopai |
| … `g`, `v` | a lap legnagyobb részének körzetszáma futáshosszal: hány lap után és mennyivel változik |
| … `si`, `sd`, `sv` | az osztott lapok második része: lap, körzetszám, érték |
| … `xi`, `xd`, `xv` | a harmadik és minden további rész, ugyanígy |
| … `ei`, `ed` | részek arány nélkül: a körzet csak lakatlan tömbökkel (lakatlan lapon a terület egy húszezredénél kisebb darabbal) érinti a lapot |
| … `near` | lapok, amelyek egyik tömbjét sem fedi körzet a határfájlban; a legközelebbi körzetet kapták |
| … `pop` | a körzetek 2020-as népessége, fő |
| `lc` | 147 határváltozás a 107. és a 119. Kongresszus között: `f` (mettől), `st`, `s` (átsorolt népesség, 0,001 %), `m` (csekély), `a`, `b` (körzetek száma előtte, utána) |

**Az érték** lakott lapon a rész **népessége, fő** (nem kerekített arány), lakatlan lapon a terület tízezredrésze. Az első rész nincs tárolva, mert a lap
egészéből a többi rész levonásával adódik: a részek összege ezért mindig pontosan 1, a körzetek népessége lakosra pontos.
A körzetszám 1…n; az egyetlen körzet és a küldötti hely száma 1 (az előkészített táblákban és a `FedTerm.n` mezőben 0).

### Jelek (`HIST_FLAG_HU`)

| kulcs | hol | jelentés |
|---|---|---|
| `nc107_plan1997` | 107., Észak-Karolina | a hivatalos iratok eltérnek abban, melyik terv volt hatályos 2000 novemberében; itt az 1997-es terv áll (lásd 5.) |
| `nc117_one_source` | 117., Észak-Karolina | a 2020-ra átrajzolt határoknak egyetlen digitális forrása van; minőség: `c` |
| `minor` | 115.: Minnesota; 117.: Colorado, Minnesota | a tagállam legutóbbi határváltozása hivatalosan közölt, 0,05 % alatti kiigazítás |
| `delegate` | főváros, Puerto Rico | szavazati jog nélküli képviselet |
| `no_faces` | a négy szigetterület | nincs laptáblájuk, a sor a helylistán és az egész terület népességén alapul; minőség: `d` |

## 2. Források

| azonosító | kiadó és cím | URL | licenc | fajta |
|---|---|---|---|---|
| `sf1geo2000` | Census Bureau, Census 2000 SF1, földrajzi fejléc (`CD106` mező) | https://www2.census.gov/census_2000/datasets/Summary_File_1/ | közkincs | hivatalos |
| `rel0010`, `rel1020` | Census Bureau, tömbmegfeleltetés 2000–2010 és 2010–2020 | https://www2.census.gov/geo/docs/maps-data/data/rel/t00t10/, …/rel2020/t10t20/ | közkincs | hivatalos |
| `prevgenz107`, `prevgenz` | Census Bureau, általánosított határfájlok, 106.–110. Kongresszus | https://www2.census.gov/geo/tiger/PREVGENZ/cd/ | közkincs | hivatalos |
| `tl2010_cd111`, `tl2016_cd115`, `tl2020_cd116`, `tl_other` | Census Bureau, TIGER/Line | https://www2.census.gov/geo/tiger/ | közkincs | hivatalos |
| `cb2023` | Census Bureau, 1 : 500 000 határfájl (118., Minnesota) | https://www2.census.gov/geo/tiger/GENZ2023/shp/ | közkincs | hivatalos |
| `bef`, `bef119` | Census Bureau, Block Equivalency Files | https://www2.census.gov/programs-surveys/decennial/rdo/mapping-files/ | közkincs | hivatalos |
| `pl2020`, `ia20` | Census Bureau, 2020-as népszámlálás (P.L. 94-171; szigetterületek) | https://www2.census.gov/programs-surveys/decennial/2020/data/ | közkincs | hivatalos |
| `lewis_nc117` | Lewis, DeVine, Pitcher, Martis (2013): Digital Boundary Definitions of U.S. Congressional Districts, 1789-2012 | https://github.com/JeffreyBLewis/congressional-district-boundaries | MIT, szövege lent | tudományos |
| `leg` | unitedstates/congress-legislators | https://github.com/unitedstates/congress-legislators | CC0 | gondozott |
| `tgr2002_doc`; `us526`, `us529`, `us532` | TIGER/Line 2002 leírása; Supreme Court, 526 U.S. 541, 529 U.S. 1014, 532 U.S. 234 | https://www2.census.gov/geo/tiger/TIGER2002/techdoc/tgr2002.pdf; https://www.supremecourt.gov/opinions/boundvolumes/ | közkincs | hivatalos |

A Lewis-gyűjtemény hivatkozása (`histLinesCitation()`), a 117. Kongresszus észak-karolinai körzeteinél feltüntetendő: „Jeffrey B. Lewis, Brandon DeVine, Lincoln Pitcher, and Kenneth C. Martis.
(2013) Digital Boundary Definitions of U.S. Congressional Districts, 1789-2012. [Data file and code book]. Retrieved from http://cdmaps.polisci.ucla.edu
(GeoJSON files: https://github.com/JeffreyBLewis/congressional-district-boundaries) on 2026-12-30.” Ez a szerzők kért alakja a tényleges letöltési hellyel kiegészítve: a gyűjtemény saját oldala nem volt elérhető, a fájlok a GitHub-tárból valók.
A tár `LICENSE` fájlja (letöltve: 2026-12-30) az MIT-licenc; a csomag csak a körzethatárokból számított népességarányokat tartalmazza, a szöveg ezek mellett áll:

```
MIT License

Copyright (c) 2013-2018 Jeffrey B. Lewis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```


Oszlopstátusz: a körzetek száma dokumentált (`doc`); a lapok és a körzetnépesség oszlopai vegyesek (`mixed`), mert Észak-Karolina 117. kongresszusi, a `near` lapok és a szigetterületek
sorai gyengébb minőségűek (soronként: `histFaceGrade`, `histDistricts().grade`); a határváltozás aránya számított (`est`). A betű a **vonalak** minősége, a tömbök besorolása mindig számítás.

## 3. Módszer

1. Az előkészítő szkriptek (`stage/hist/cd-lines/`, változatlan másolat) minden 2020-as tömböt besorolnak: a 111., 115. és 117. Kongresszusnál a tömb belső pontja szerint a határfájlba,
   a 107.-nél a 2000-es tömbök hivatalos körzetkódját vezetik át a két megfeleltetési fájlon. A 117. Kongresszus a 116. határfájlja, Észak-Karolina kivételével, ahol 2020-ra új határok készültek.
2. A lapok részei a tömbök összegei (`cd<NNN>_parts.csv`): kerekítés és elhagyás nélkül.
3. Lakatlan lapon az arány a szárazföldi területé, szárazföld nélkül a vízterületé. A vízterületi lapok részeinek pontos vízfelülete a `water_parts.csv` táblában van
   (`stage/hist/cd-lines/water.py`; 65 sor); becsült megosztás nincs. Egyetlen ilyen lapon osztozik kettőnél több körzet (3670., Illinois), ennek ellenőrzött arányait a teszt rögzíti.
4. A nulla arányú részek nem szerepelnek a `histPlan` oszlopaiban, külön listában vannak (`histEmptyParts`).

**Gépfüggő útvonal** a szkriptekben: `facts.mjs` 4. sora (a csomag olvasójának abszolút útvonala); a többi paraméterben kapja a könyvtárakat (`run_all.sh <munkakönyvtár> <alkalmazás>`).

## 4. A közelítés mértéke

| | 107. | 111. | 115. | 117. |
|---|---:|---:|---:|---:|
| osztott lakott lapok | 2 165 | 2 265 | 2 027 | 1 872 |
| ezek népessége | 113 159 726 | 117 506 204 | 102 560 479 | 96 281 383 |
| … a 334 735 155 lakos arányában | 33,81 % | 35,10 % | 30,64 % | 28,76 % |
| harmadik és további részek népessége | 1 816 041 | 2 198 725 | 1 311 233 | 1 263 474 |
| … arány | 0,543 % | 0,657 % | 0,392 % | 0,377 % |
| legnagyobb ilyen arány egy lakott lapon | 33,5 % | 40,7 % | 32,2 % | 32,6 % |
| legtöbb rész egy lapon (mindegyiknél: a legtöbb, arányt kapott rész) | 6 | 5 | 6 | 6 |
| arány nélküli részek | 606 | 686 | 584 | 352 |
| `near` lapok (lakatlan vízterület) | 0 | 14 | 7 | 7 |

- **A harmadik részt nem szabad elhagyni.** Csak két résszel 17 / 19 / 7 / 8 körzet népessége tévedne 5 %-nál többet, a legrosszabb (a 111. Kongresszus CA-33 körzete) 24 %-ot.
- A lapon belül nincs adat arról, hol húzódik a régi határ: a felosztás népességarány, nem térkép. Más mennyiség (például szavazatok) felosztása ezzel az aránnyal modellfeltevés.
- A tömbök besorolásának hibája az azonos módszerrel ellenőrzött 119. Kongresszusnál 734 fő (0,0002 %); a 107. átvezetésénél legfeljebb 0,062 % (Hawaii 0,56 %, New York 0,37 %).
- Az itteni osztott lapok aránya kissé nagyobb, mint az előkészített tábla összesítőjében, mert az 0,005 % alatti második részeket is számolja.

## 5. Ellenőrzések

Az építőben: a laptábla sorrendje, tagállama és népessége a csomagé; a körzetek száma minden tagállamban az 1990-es, 2000-es, 2010-es, 2010-es helykiosztásé (`seatsByCensus`), összesen 435; a címkék és
azonosítók a `cdLabels()` szabályát követik; a kezdőnapon hivatalban lévő minden képviselő körzete létezik, az üres helyek CA-32; IL-5; nincs; LA-2, LA-5, NY-22; a Kongresszus alatt valaha betöltött helyek
listája pontosan a körzetlista; a kódolt oszlopokból visszafejtett körzetnépesség **lakosra** egyezik a `cd<NNN>_districts.csv` értékével; a második rész egyezik a `cd<NNN>_faces.csv` négy tizedesre kerekített arányával.
A teszt ugyanezt az olvasón át ellenőrzi, továbbá a 119. Kongresszust a `cd119` oszloppal, a visszafejtés idejét (legfeljebb 15 ms) és azt, hogy importkor semmi nem bomlik ki.

**Észak-Karolina, 107. Kongresszus.** A Census Bureau 107. kongresszusi határfájlja és a 2000-es tömbök kódja az 1997-es tervet tartalmazza, és a Supreme Court 2000. március 16-án felfüggesztette az e terv elleni ítélet
végrehajtását (529 U.S. 1014). Egy későbbi határozat szövege (532 U.S. 234) szerint viszont az eljárás alatt az 1998-as terv volt érvényben; az 1998-as választást azzal tartották. A csomag az 1997-es tervet használja.

## 6. Hiányok és korlátok

- **Minden népesség 2020-as**, a régi körzeteké is; a 107. Kongresszus körzetei így a tagállami átlagtól −42 % és +68 % között térnek el. A körzetek korabeli népessége és társadalmi összetétele nincs meg.
- A 119. Kongresszusnál nyolc lakatlan vízterületi lapot a hivatalos fájl egyik körzethez sem sorol: ott `d1` = 0. A korábbi Kongresszusoknál ezek közelítő besorolást kaphattak (`near`).
- A négy szigetterületnek nincs lapja. Az Északi-Mariana-szigeteknek a 107. Kongresszusban nem volt küldötte (`n` = 0).
- A 117. Kongresszus észak-karolinai határait csak szemre lehetett összevetni a Census Bureau PDF-térképével. A 115. Kongresszus virginiai körzeteinek 2,6 %-os eltérése (VA-2, VA-3) megmagyarázatlan.
- A határváltozások listája az átszámozást is változásnak veszi. A 111. Kongresszusig a 0,5 %, utána a 0,05 % alatti eltérés mérési zaj, ezért nincs a listában (kivéve a hivatalosan közölt csekély kiigazításokat).
- A lista a kezdőnapok utáni változásokat is tartalmazza: ezek a kezdőnapon **még nem ismertek**, a motor nem használhatja fel őket.
- A közbeeső Kongresszusok (108.–110., 112.–114., 116., 118.) beosztása nincs a csomagban.
