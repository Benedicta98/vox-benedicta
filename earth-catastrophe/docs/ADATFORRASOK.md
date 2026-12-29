# Adatforrások és becslések

Az adatok állása: 2026. december 28. (letöltés napja). A dokumentum a `data/world/world.json` világcsomag és az `app/assets/` képi anyagának minden forrását felsorolja. Ugyanez géppel olvashatóan a `data/world/world.meta.json` fájlban van: forrásonként licenc, évjárat, hivatkozási szöveg, letöltési nap és SHA-256 ellenőrző összeg (`sources`), értékenként pedig a tárgyév (`indicatorYears`).

Háromféle adat van:

- *dokumentált*: forrása és éve van;
- *becsült*: a forrásokban nincs használható érték, ezért képlet vagy régi adat pótolja. Az ország `estimated` listája név szerint megadja, melyik mező ilyen;
- *szimulált*: a játszmában keletkezik. Ez nem része a csomagnak.

## Források

| Adatkészlet | Kiadó | Változat | Licenc | Mire vonatkozik (évjárat) | Letöltve |
|---|---|---|---|---|---|
| [Natural Earth](https://github.com/nvkelso/natural-earth-vector), 1:10m, 1:50m, 1:110m | Natural Earth (NACIS) | 5.2.0-pre, `ca96624a` | közkincs | határok: a 2022-es kiadás; városok lakossága: 2010 körül; repülőterek, kikötők: a forrás nem közöl évet | 2026-12-28 |
| [PB2002 lemezhatárok](https://github.com/fraxen/tectonicplates) | Peter Bird; átalakítás: Hugo Ahlenius, Nordpil | `339b0c56` | ODC-By 1.0 | 2003-as modell | 2026-12-28 |
| [Terrain Tiles (Terrarium)](https://registry.opendata.aws/terrain-tiles/), 4. és 6. nagyítási szint | Mapzen / Tilezen; mérés: USGS, NOAA | v1.1, 2017. november | közkincs ezen a két szinten (lásd lent) | GMTED2010: 2010; ETOPO1: 2009 | 2026-12-28 |
| [World Development Indicators](https://data.worldbank.org/) | Világbank | 2026-12-16-i kiadás | CC BY 4.0 | országonként a legfrissebb érték | 2026-12-28 |
| [The World Factbook, factbook.json](https://github.com/factbook/factbook.json) | CIA; tükör: factbook.json | utolsó állapot, 2026. február, `144d6977` | közkincs (a tükör: CC0) | értékenként, többnyire 2021–2024 | 2026-12-28 |
| [Global Power Plant Database](https://datasets.wri.org/dataset/globalpowerplantdatabase) | World Resources Institute és társai | 1.3.0, `7a91cfbb` | CC BY 4.0 | 2021-es kiadás; a teljesítmények éve főleg 2017–2019, a sorok többségénél hiányzik; már nem tartják karban | 2026-12-28 |
| [Wikidata](https://www.wikidata.org/): vulkánok, fővárosok | Wikidata-közösség | élő lekérdezés | CC0 | a letöltés napja | 2026-12-28 |
| [NASA Blue Marble, Black Marble](https://earthobservatory.nasa.gov/) a Wikimedia Commonsról | NASA Earth Observatory, NOAA | 3840 képpontos változat | közkincs | nappal: 2002; éjszaka: 2012 | 2026-12-28 |

A GitHubról származó források egy-egy rögzített állapotra (commitra) mutatnak, ezért az újraépítés ugyanazokat a bájtokat tölti le. A Factbook ugyanaz a commit, amelyet a politikai szimulátor használ.

**Licenc szerint mindegyik használható**, kereskedelmi célra és a feldolgozott csomag továbbadására is. ODbL vagy más, azonos licencű továbbadást előíró forrás nincs köztük.

### Kötelező hivatkozások

A CC BY 4.0 és az ODC-By 1.0 előírja, hogy a kész program is feltüntesse a forrást. A szövegek:

- The World Bank: World Development Indicators (CC BY 4.0); original data: WHO, OECD, ITU, ICAO, UN Population Division, national statistical offices. Modified: most recent value per country, rounded, gaps filled.
- Global Energy Observatory, Google, KTH Royal Institute of Technology in Stockholm, Enipedia, World Resources Institute: Global Power Plant Database v1.3.0 (CC BY 4.0). Modified: selection, aggregation, corrected locations.
- Plate boundaries: Peter Bird (2003), An updated digital model of plate boundaries, Geochemistry Geophysics Geosystems 4(3), 1027, doi:10.1029/2001GC000252; digital conversion by Hugo Ahlenius, Nordpil. Made available under the Open Data Commons Attribution License (ODC-By 1.0).

Nem kötelező, de illő, illetve a kiadó kéri:

- Made with Natural Earth.
- GMTED2010 data courtesy of the U.S. Geological Survey. ETOPO1: DOC/NOAA/NESDIS/NCEI. Terrain Tiles by Mapzen / Tilezen.
- Imagery: NASA Earth Observatory. Night lights: Suomi NPP VIIRS data courtesy of Chris Elvidge, NOAA National Geophysical Data Center.
- CIA World Factbook. Wikidata (CC0).

### A licencek ellenőrzése

| Forrás | Mi alapján |
|---|---|
| Natural Earth, PB2002, Global Power Plant Database, Factbook | a letöltött tárolók licencfájlja vagy README-je |
| Világbank | a mutatók metaadata az API-ban: mind a 11 mutatónál „CC BY-4.0”, a WHO, az ITU és az ICAO adatainál is |
| Terrain Tiles | A csempekészlet magasabb nagyításnál vegyes licencű (osztrák, brit, norvég, új-zélandi, ausztrál és más országos adatok). Minden csempe fejléce megnevezi a saját forrásait. Mind a 4352 felhasznált csempét lekérdeztük: csak GMTED2010 és ETOPO1 van bennük, mindkettő közkincs. Megismételhető: `python3 tools/geodata/check_terrain_sources.py` |
| NASA-képek | a Wikimedia Commons licencmezője („Public domain”); a letöltő csak közkincs vagy CC0 jelölésű képet fogad el. A NASA saját oldala ebből a fejlesztői környezetből nem volt elérhető, ott nem ellenőriztük |
| Wikidata | a Wikidata adatai egységesen CC0 alatt jelennek meg (általános ismeret, a feltételek oldalát most nem töltöttük le) |

A NASA jelképei és a kiadók neve nem használhatók úgy, mintha támogatnák a játékot.

## Országok

240 bejegyzés: minden szuverén állam és a lakott területek. A politikai szimulátor mind a 197 szuverén országa megvan.

| Mező | Forrás és számítás |
|---|---|
| `iso3`, `iso2`, `name`, `continent`, `subregion`, `lat`, `lon` | Natural Earth 1:50m; a koordináta a felirat helye. Koszovó kódja XKX |
| `nameHu` | Natural Earth; futás közben a politikai szimulátor magyar neve írja felül |
| `areaKm2` | az 1:50m-es körvonal gömbi területe, ezért néhány százalékkal eltérhet a hivatalos területtől |
| `neighbors` | közös határvonal az 1:50m-es térképen |
| `pop`, `popYear` | Világbank `SP.POP.TOTL`: 215 ország, 2025; 25 területnél (köztük Tajvan és a Vatikán) Natural Earth, 2011–2020 |
| `gdpUsd`, `gdpYear` | Világbank `NY.GDP.MKTP.CD` (folyó áras USD): 211; Factbook, hivatalos árfolyamon: 10 (Tajvan, Észak-Korea, Eritrea, Dél-Szudán és kis területek); Natural Earth: 16; becsült: 3 (Vatikán, Pitcairn, Déli-Georgia) |
| `incomeGroup` | Világbank-besorolás, hiányában Natural Earth |
| `bedsPer1000` | Világbank `SH.MED.BEDS.ZS` (WHO) |
| `physiciansPer1000` | Világbank `SH.MED.PHYS.ZS` (WHO, OECD) |
| `urbanPct` | Világbank `SP.URB.TOTL.IN.ZS` (ENSZ) |
| `electricityAccessPct` | Világbank `EG.ELC.ACCS.ZS` |
| `internetPct` | Világbank `IT.NET.USER.ZS` (ITU) |
| `airPassengers` | Világbank `IS.AIR.PSGR` (ICAO): az országban bejegyzett légitársaságok utasai, nem a repülőterek forgalma |
| `agriGdpPct` | Világbank `NV.AGR.TOTL.ZS` |
| `tradeGdpPct` | Világbank `NE.TRD.GNFS.ZS`: export és import összege a GDP százalékában |
| `lifeExpectancy` | Világbank `SP.DYN.LE00.IN` (ENSZ) |
| `capitalCity` | a főváros sorszáma a városlistában, vagy −1 |
| `capitalPlace` | nem kötelező mező: a főváros neve és helye, ha nincs benne a városlistában (22 ország; Natural Earth vagy Wikidata) |

### Hogyan pótoljuk a hiányzó értéket

A kilenc mutatónál sorrendben az első, amelyik megvan:

1. a Világbank legfrissebb értéke, ha 2000 utáni;
2. a Factbook értéke, ha 2000 utáni (a kereskedelemnél az export és az import összege);
3. az ágyszámnál, az orvosszámnál és a mezőgazdaság arányánál a Világbank 1990–1999-es értéke, **becsültként jelölve**;
4. a térség mediánja, ennek híján a jövedelmi csoporté, végül a világé, **becsültként jelölve**. A légi utasok számánál a medián egy főre vonatkozik.

A GDP-nél a Factbook a 2020 előtti világbanki értéket is felváltja, ha frissebb. A 2400 ország–mutató párból (240 ország, a GDP és a kilenc mutató) 284 becsült.

Öt forrásértéket kézzel kizártunk, mert nyilvánvalóan hibás vagy ellenőrizhetetlen: Venezuela mezőgazdasági aránya (0%), az Amerikai Virgin-szigetek ágyszáma (18,7), Új-Kaledónia és Koszovó orvosszáma a Factbookban, Jemen GDP-je a Factbookban. Az indoklás a `world.meta.json` `indicatorGapFill.rejected` listájában áll.

**Becsült kórházi ágyszámú szuverén országok:** Dél-Szudán, Koszovó, Liechtenstein, Salamon-szigetek, Tajvan, Vatikán. Tajvan értéke (10,59) a kelet-ázsiai medián; Japán és Korea miatt valószínűleg túl magas.

**Régi, de jelöletlen értékek.** A 2000 és 2014 közötti mérés dokumentált adatnak számít, ezért nincs az `estimated` listán. Az ágyszámnál 38 ország értéke 2015 előtti (például Nigériáé 2004-es, a Kongói Demokratikus Köztársaságé 2006-os). Az évet minden értéknél az `indicatorYears` adja meg.

## Városok

1634 város a Natural Earth 1:10m-es településrétegéből: minden 300 ezernél népesebb hely, a fővárosi besorolású helyek, és az egymilliónál népesebb országokból legalább kettő, ha a forrásban van annyi.

- **Lakosság (`pop`)**: a `POP_MAX` mező, vagyis a városi agglomeráció. **Ez 2010 körüli adat**: az ENSZ-becsléssel is ellátott 590 nagyvárosból 567-nél azonos a 2010-es értékkel. A gyorsan növő városok (Lagos, Kinshasa, Dakka) ma jóval nagyobbak. Mivel az ország lakossága 2025-ös, a különbség a szimulációban vidéki lakosságként jelenik meg.
- Ha egy ország városainak összege meghaladná az ország lakosságát, a városokat arányosan csökkentjük. Ez egyedül a Vatikánnál fordul elő.
- **Főváros (`capital`)**: a Natural Earth fővárosi besorolása. Ahol több ilyen hely van, a hivatalos vagy a kormányzati székhelyet választottuk: Porto-Novo, Yamoussoukro, Nepjida, Dodoma, Pretoria, Rámalláh. Burundi fővárosa 2019 óta Gitega, de az a városlistából kimarad; ott Bujumbura maradt a `capitalCity`, Gitega a `capitalPlace`.
- **Tengerparti (`coastal`)**: legfeljebb 25 km-re van az 1:10m-es partvonaltól.
- **Nyílt tenger aránya (`seaOpen`, 0–1)**: **számított érték**, nem forrásadat. A városhoz legközelebbi tengerponttól 3 fokonként, 120 irányban vizsgáljuk, hogy 10 és 400 km között van-e szárazföld; a mező a szabad irányok aránya. A maszk 0,05 fokos (kb. 5,5 km), a Natural Earth 1:50m-es térképéből; az egyetlen képpontnyi sziget víznek, a tó szárazföldnek számít. Egyenes, nyílt parton a legnagyobb érték 0,5 körüli. Mélyen öbölben fekvő városnál 0 közeli (Tokió 0,02), a parttól távoli városnál 0. A távoli szigetek is árnyékolnak, ezért Miami értéke a Bahamák és Kuba miatt csak 0,15.
- **Magasság (`elev`)**: a domborzati modellből, nem hivatalos városi adat.
- Kazahsztán fővárosának nevét Asztanára javítottuk (a forrásban még Nur-Szultan).

## Rács (360 × 180 cella, egyfokos)

| Réteg | Forrás és számítás |
|---|---|
| `elevation`, `elevMax`, `ruggedness` | Terrain Tiles, 6. szint: cellánkénti átlag, legnagyobb érték és szórás. Grönlandon és az Antarktiszon a 6. szint a jég alatti kőzetet mutatja, ezért a jégfelszín a 4. szintből való. A 85,05 foknál magasabb szélességen nincs csempe: ott a legszélső sorból kiinduló **becslés** áll |
| `landFrac` | Natural Earth 1:50m, 0,05 fokos mintavétellel; a tavak víznek számítanak, az antarktiszi selfjég szárazföldnek |
| `country` | a cella szárazföldjének többségi tulajdonosa. A nagyon kis államoknak nincs saját cellájuk |
| `coastDistKm` | távolság a legközelebbi parttól. Az 1:50m-es térképről hiányoznak a legkisebb szigetek, ezért a Csendes-óceán déli részén néhány száz km-rel nagyobb lehet a valósnál |
| `plate`, `boundaryDistKm`, `boundaryType` | PB2002. A szubdukció külön osztály; ütközés: CCB és OCB; széttartó: OSR és CRB; transzform: OTF és CTF |

## Lemezek és vulkánok

- **Lemezek**: mind az 52 PB2002-lemez, 1582 határszakasz. A modell 2003-as.
- **Vulkánok**: 1161 tétel a Wikidatából: a vulkánként besorolt helyek közül azok, amelyeknek van száma a Smithsonian Intézet vulkánprogramjában (975), vagy legalább nyolc nyelven van Wikipédia-szócikkük. Kimaradnak a tenger alatti, a kialudt és az iszapvulkánok.
- A `kind` a Wikidata besorolása; 676 tételnél csak „volcano”. A magasság 166 vulkánnál a domborzati modellből becsült.
- **Hiányos**: a szigetként vagy kalderaként besorolt vulkánok nincsenek benne, például a Santorini, a Campi Flegrei, a Stromboli, a Whakaari, a Toba és a Rabaul. A bővített lekérdezés (`--extended-volcanoes`) ezeket pótolja, de megváltoztatja a vulkánok számát és sorszámát, ezért a kiadott csomag nem használja.

## Infrastruktúra

- **Repülőterek (874) és kikötők (1081)**: Natural Earth 1:10m. A katonai repülőterek kimaradnak. A `rank` a térképi fontosság, nem forgalmi adat. A lista nem teljes: hiányzik például Keflavík.
- **`city`**: a névadó város 30 km-en belül; ha nincs, a legnagyobb népesség / (távolság + 5 km)² értékű hazai város, repülőtérnél 60, kikötőnél 40 km-en belül; különben −1. Ez **számított hozzárendelés**, nem forrásadat.
- **`country`**: nem kötelező mező, a hely szerinti ország.
- **Erőművek (3245)**: a Global Power Plant Database legalább 500 MW-os és összes atomerőműve. A 2020 után épült és a bezárt erőművek (például a német atomerőművek) állapota nem követi a jelent.
- A forrás Hongkong, Makaó, Puerto Rico, Guam és két koszovói erőmű adatait az anyaországhoz, illetve Szerbiához írja; ezeket a hely szerint soroltuk át (57 tétel). Egy spanyol erőmű (Escombreras) elírt szélességét javítottuk.
- **Energiamix (`countryEnergyMix`)**: a beépített teljesítmény aránya mind a 34 936 tételből, nem a megtermelt áramé.
- **Folyók**: Natural Earth 1:50m, a két legfontosabb osztály, egyszerűsített vonallal. A magyar nevek egy része kézi fordítás.

## Képi anyag (`app/assets/`)

| Fájl | Forrás |
|---|---|
| `earth_day.jpg` | [NASA Blue Marble, 2002](https://commons.wikimedia.org/wiki/File:Whole_world_-_land_and_oceans.jpg), 3840 képpontról 4096-ra nagyítva |
| `earth_night.jpg` | [NASA Black Marble, 2012](https://commons.wikimedia.org/wiki/File:The_earth_at_night.jpg), 3840 képpontról 4096-ra nagyítva |
| `relief_4096x2048.png` | Terrain Tiles; a szárazföldmaszk Natural Earth |
| `borders_*`, `coast_*`, `admin1_lines`, `lakes`, `rivers`, `countries_50m` (JSON) | Natural Earth, egyszerűsítve |

Az éjszakai fények 2012-esek, nem követik a szimuláció vagy a jelen állapotát.

## Vitatott területek

A csomag a Natural Earth alapváltozatát követi, amely a tényleges ellenőrzést mutatja. Ez nem állásfoglalás.

- A **Krím** a csomagban Oroszországhoz tartozik (Szevasztopol és Szimferopol is). A politikai szimulátor Ukrajnához sorolja, a két játék tehát itt **eltér**.
- **Szomáliföld** és **Észak-Ciprus** külön bejegyzés, a politikai szimulátorban Szomáliához, illetve Ciprushoz tartoznak. A Világbank szomáliai adata a jelek szerint Szomáliföldet is tartalmazza, így annak 5,1 millió lakosa kétszer szerepel (a világ népességének 0,06%-a).

## Újraépítés és ellenőrzés

| Parancs | Mit csinál |
|---|---|
| `npm run geodata` | mindent újraépít. A letöltések a `tools/geodata/.cache` mappába kerülnek (kb. 330 MB, nincs a tárolóban), és csak egyszer töltődnek le |
| `python3 tools/geodata/build_world.py --offline --out MAPPA` | próbaépítés külön mappába, hálózat nélkül |
| `python3 tools/geodata/validate_world.py` | ellenőrzi a csomagot, a képeket, a forrásjegyzéket és ezt a dokumentumot. `--out MAPPA` a próbaépítést nézi |
| `node --test "tests/world/*.test.js"` | független tények: népesség, szárazföld aránya, ismert városok, fővárosok, vulkánok, erőművek |

Azonos gyorsítótárból az eredmény bájtra azonos. Üres gyorsítótárnál a Világbank és a Wikidata friss adatot ad, ezért az eredmény eltérhet; a többi forrás rögzített. A Python-csomagok változata a `tools/geodata/requirements.txt` fájlban van. Minden fájl egy lépésben cserélődik, félkész csomag nem marad.

**Az országok és a városok száma, sorrendje nem változhat**, mert a mentések és a többi modul sorszámmal hivatkozik rájuk. Teszt őrzi.

## Nyitott kérdések

- A városok lakosságának frissítése a sorrendet is megváltoztatná, ezért nem történt meg.
- 25 kis terület népessége és 16 GDP-je régi (Natural Earth). A Natural Earth GDP-adatainak egy része valószínűleg vásárlóerő-paritáson számolt.
- Tajvan GDP-je (611 milliárd USD, 2023) a Factbookból való, és valószínűleg alacsonyabb a ténylegesnél. Második forrással nem vetettük össze.
- Egyenlítői-Guinea új fővárosa a Wikidata szerint Ciudad de la Paz; a csomagban Malabo maradt, mert ezt más forrással nem ellenőriztük.
- A fővárosokat a Wikidatával és a politikai szimulátor adataival vetettük össze. A többi 1600 várost, a repülőtereket, a kikötőket és az erőműveket csak szúrópróbával és szabályokkal ellenőriztük.
