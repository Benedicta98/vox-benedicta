# Teszteredmények

Állapot: 2026. december 29. Minden szám ebben a fájlban tényleges futásból származik.
Gép: felhős Linux-konténer, 4 processzormag, 15 GB memória, Node 22, videokártya nélkül.

## 1. Automata tesztek

`npm test` — 254 teszt 31 fájlban, kb. egy perc. Önmagában futtatva **251 sikeres, 3
kihagyott, 0 hibás**: a három kihagyott teszt a valódi politikai szimulátor kódját
igényli. Annak elérési útját megadva (`GPS_DIR=…/political-simulator npm test`) **mind a
254 sikeres**.

| Terület | Mit igazol |
| --- | --- |
| mag (`tests/core`) | Azonos magból azonos futás; mentés és visszatöltés után bitre azonos folytatás; idővonal-elágazás; hatásmodell; a politikai szimulátorból átvett alap egyezése; tiltott (nem determinisztikus) matematika kiszűrése a `sim/` teljes kódjában. |
| világ (`tests/world`) | Az adatcsomag szerkezete, országok, városok, rács, forrásjegyzék. |
| földtan, kozmikus | Földrengés, utórengés, vulkán, szökőár, földcsuszamlás, becsapódás, napvihar és láncolataik. |
| időjárás | Éghajlat, trópusi ciklon, zivatar, tornádó, hőhullám, hideg, hóvihar, aszály, erdőtűz, árvíz. |
| infrastruktúra, társadalom | Áramhálózat, távközlés, közlekedés, víz, ipar, ellátási lánc, gazdaság, helyreállítás, válságkezelés. |
| járvány | Hat kitalált kórokozó, hullámok, immunitás, kórházi terhelés, intézkedések, oltás. |
| hírek, asszisztens | A szövegek minden száma a szimulációból jön; magyar és angol megfogalmazás; kérdések értelmezése. |
| forgatókönyvek | Mind a 23 végigjátszható, minden előírt parancs elfogadva, nincs hibás szám. |
| híd | Állapotfolyam, parancsok, jelenetleíró, parancssori eszközök. |
| együttes futás | Egy teljes év determinisztikus; szumátrai láncreakció; VEI 7 kitörés lehűlése; világjárvány; napvihar; kitelepítés hatása; sebességkorlát. |

A politikai szimulátorral közös tesztek a valódi `political-simulator` kóddal
(`GPS_DIR=…`) is lefutnak: közös véletlenfolyam, közös naptár, országazonosítók, kétirányú
adatcsere.

## 2. Böngészős végigjátszás

`node tests/visual/play.mjs 5320 desktop` és `… phone` — fej nélküli Chromium, szoftveres
WebGL. A forgatókönyv: indítás, 40 nap gyorsítva, M 9,1 földrengés Szumátra előtt, két
nap, mind a 17 panel megnyitása, adatforrás-lista ellenőrzése, helyi nézet a legsúlyosabban
érintett városról, vissza a földgömbhöz.

| Méret | Eredmény |
| --- | --- |
| 1440×900 | Betöltés 3,7 s. Konzolhiba nincs. 822 hír keletkezett; a földrengés szökőárat keltett (kb. 255 ezer és 201 ezer áldozat). |
| 412×915, érintéssel | Konzolhiba nincs. A felső sáv két sorban elfér, a panelek alulról nyílnak. |

A végigjátszás végén a lap újratöltését is ellenőrzi: a mag és a naplózott parancsok
alapján a futás bitre azonos állapotban tér vissza (asztali és telefonos méretben is).

További böngészős ellenőrzések:

| Szkript | Eredmény |
| --- | --- |
| `tests/visual/local-life.mjs` | A helyi nézet életciklusa: nincs erőforrás-szivárgás újranyitáskor, megszakított felépítés, nyelvváltás, hiányzó képek, érintéses forgatás és nagyítás, megnyitás a valódi játékból mindkét méretben. Minden ellenőrzés sikeres. |
| `tests/visual/local.mjs` | 39 kép a helyi nézetről (nyugodt és éjszakai jelenetek, mind a kilenc veszélytípus, mind a hat kamera). Konzolhiba nincs. |
| `tests/visual/globe-behaviour.mjs` | A földgömb kezelése: kijelölés, húzás, görgő, érintés, rétegek, jelmagyarázat. 12-ből 12 sikeres. |

A képernyőképek a `tests/visual/out/` mappába kerülnek (a tárolóban nincsenek benne).

**Amit ez nem igazol:** valódi videokártyán és valódi telefonon a játék még nem futott. A
szoftveres megjelenítő lassú (a földgömb forgatás közben 80–240 ms képkockánként asztali
méretben), ebből a valós sebességre nem lehet következtetni.

## 3. Sebesség

Természetes év (8760 óra, kb. 1500 esemény) ablak nélkül: **0,79 ms óránként**, vagyis
egy szimulált év kb. 7 másodperc. Terhelt gépen 1,4–1,6 ms-ot is mértem.

## 4. Egy természetes év a modellben

Egy év beavatkozás nélkül, 3-as maggal: 1500 esemény, 60 911 halálos áldozat, 494 milliárd
dollár kár. Három mag átlagában az áldozatok száma 53–119 ezer között szórt. A valós
világban a természeti katasztrófák évente jellemzően néhány tízezer áldozatot és 200–400
milliárd dollár kárt okoznak, tehát a nagyságrend stimmel.

| Típus | Esemény/év | Áldozat/év | Legsúlyosabb |
| --- | ---: | ---: | ---: |
| trópusi ciklon | 75 | 30 810 | 9 096 |
| hőhullám | 32 | 23 719 | 12 663 |
| árvíz | 132 | 4 513 | 2 052 |
| hideghullám | 10 | 734 | 301 |
| földcsuszamlás | 24 | 261 | 50 |
| földrengés | 97 | 208 | 157 |
| erdőtűz | 380 | 13 | 1 |

## 5. Történelmi rekonstrukciók a dokumentált eseményekhez mérve

A forgatókönyvek elvont, oktatási célú rekonstrukciók: a mai világ adataival futnak, nem
az akkorival. A cél a nagyságrend, nem a pontos szám.

| Forgatókönyv | A modell | Dokumentált | Megjegyzés |
| --- | ---: | ---: | --- |
| 2004, Indiai-óceán | 283 ezer áldozat (ebből szökőár 230 ezer) | kb. 228 ezer | A rengés maga túl sok áldozatot ad. |
| 2011, Tóhoku | 14,8 ezer; 340 Mrd USD | kb. 19,7 ezer; 235 Mrd USD | Az áldozatszám jó, a kár magas. |
| 2010, Haiti | 49,9 ezer | 46–316 ezer (vitatott) | A becslések alsó szélén. |
| 1991, Pinatubo | 9,0 ezer | kb. 850 | **Tízszeres túlbecslés** a sikeres valós kitelepítéshez képest. |
| 2010, Eyjafjallajökull | 1 áldozat, légi közlekedés leáll | 0 | Rendben. |
| 2005, Katrina | 153; 74 Mrd USD | kb. 1 800; 125 Mrd USD | **Az áldozatszám tizede a valósnak.** Válasz nélküli változatban 4 121. |
| 2013, Haiyan | 2,0 ezer | kb. 6,3 ezer | Alulbecslés. |
| 2003, európai hőhullám | 33 ezer | kb. 70 ezer | Alulbecslés, a nagyságrend jó. |
| 2013, Cseljabinszk | 0 | 0 (kb. 1 500 sérült) | Rendben. |
| 1908, Tunguzka (mai népességgel) | 49 | 0–3 | Ma a térség lakottabb. |

Kalibrálás előtt ugyanezek: Tóhoku 148 ezer, Pinatubo 103 ezer, Katrina 6, Haiyan 607.

## 6. Nagy földrengések városok alatt

Ellenőrző futások a végső beállítással. Ez a modell leggyengébb pontja: a kimenetel túl
erősen függ az ország egy főre jutó GDP-jéből számolt ellenálló képességétől.

| Eset | A modell | Valós vagy szakértői becslés | Ítélet |
| --- | ---: | --- | --- |
| Tokió, M 8,3 az öböl alatt | 99 ezer; 1 655 Mrd USD | Kantó 1923: 105 ezer | jó |
| Tokió, M 7,3 | 1,2 ezer; 232 Mrd USD | hivatalos forgatókönyv: 6–23 ezer | alacsony |
| Kóbe, M 6,9 | 740; 139 Mrd USD | 1995: 6,4 ezer; 100 Mrd USD | áldozatszám alacsony |
| Los Angeles, M 7,8 | 1,0 ezer; 622 Mrd USD | ShakeOut: 1,8 ezer; 213 Mrd USD | kár magas |
| Isztambul, M 7,5 | 2,7 ezer | becslések: 30–90 ezer | **túl alacsony** |
| Teherán, M 7,2 | 293 ezer | becslések: 100 ezer fölött | magas |
| Katmandu, M 7,8 | 129 ezer | 2015: 9 ezer | **túl magas** |
| Szecsuán, M 7,9 | 6,6 ezer | 2008: 87 ezer | **túl alacsony** |
| Kahramanmaraş, M 7,8 | 27 ezer | 2023: 59 ezer | alacsony, nagyságrend jó |
| Christchurch, M 6,2 | 1 | 2011: 185 | túl alacsony |

A hiba oka ismert: a közepes jövedelmű országok (Törökország, Kína) épületállományát a
modell túl biztonságosnak, a legszegényebbekét túl törékenynek veszi. A javításhoz
országonkénti épületállomány-adat kell a GDP-ből számolt egyetlen mutató helyett.

## 7. Ami nem volt tesztelhető

- **Unreal Engine.** A projekt és a hídbővítmény C++ és Python forrása megvan, de ebben a
  környezetben nincs Unreal Engine, így sem lefordítva, sem megnyitva nem volt. Unreal
  által renderelt jelenet nem készült. A híd Node-oldala tesztelt (46 teszt).
- **Valódi videokártya, valódi telefon, hang.** A felolvasás a böngésző beépített
  beszédszintézisét használja; fej nélküli böngészőben ez nem hallgatható meg.
- **Teljes összekapcsolt játék a politikai szimulátorral.** A kapcsolati réteg tesztelt,
  de a politikai szimulátor oldalán az illesztőmodul nincs beépítve, mert azt a projektet
  nem módosíthatom.
