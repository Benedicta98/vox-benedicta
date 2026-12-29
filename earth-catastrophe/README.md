# Earth: Catastrophe

Globális katasztrófa- és civilizációszimulátor. A Föld egésze folyamatosan futó világmodell:
a földrengés szökőárt kelt, a szökőár kikötőt és erőművet rombol, az áramhiány kórházakat
bénít meg, a kórházhiány miatt nő egy járvány halálozása, a hírcsatorna pedig mindezt a
szimuláció tényleges állapotából írja meg. Semmi nincs előre megírva.

**Minden, ami a játékban megjelenik, kitalált szimuláció.** Nem előrejelzés, nem valós
riasztás. A kórokozók kitaláltak, és csak játékmechanikai jellemzőik vannak.

A játék a *Global Political Simulator* magjára épül (közös véletlenszám-előállítás,
determinisztikus matematika, naptár, országazonosítók, Meridián hírcsatorna), hogy a két
világ később egy játékként futhasson. A politikai szimulátor egyetlen fájlját sem
módosítja. Részletek: [docs/POLITIKAI_ALAP.md](docs/POLITIKAI_ALAP.md).

## Indítás

Node 22 kell hozzá, más nem. Fordítási lépés nincs.

```bash
npm run dev            # játék a böngészőben: http://127.0.0.1:5173
npm test               # a teljes automata tesztkészlet
npm run sim -- run --scenario hist-2011-tohoku --days 20     # szimuláció ablak nélkül
npm run sim -- scenarios                                      # forgatókönyvek listája
npm run bench          # teljesítménymérés modulonként
npm run build          # futásidejű fájlok ellenőrzése, dist/manifest.json
npm run sim -- serve   # híd az Unreal Engine felé (127.0.0.1:8792)
```

A böngészős játék címsorában megadható a mag és a forgatókönyv:
`index.html?seed=7`, `index.html?scenario=hist-2004-indian-ocean`.

## Felépítés

| Könyvtár | Tartalom |
| --- | --- |
| `sim/` | A determinisztikus szimulációs mag. Böngészőben és Node alatt ugyanaz a kód fut. |
| `sim/foundation/` | A politikai szimulátorból *generált* közös alap (kézzel nem szerkesztendő). |
| `sim/modules/` | 23 modul: éghajlat, földtan, kozmikus veszélyek, időjárás, infrastruktúra, egészségügy, járvány, gazdaság, helyreállítás, válságkezelés. |
| `sim/scenarios/` | 23 forgatókönyv öt játékmódhoz. |
| `sim/news/`, `sim/assistant/` | A Meridián hírszerkesztőség és a természetes nyelvű asszisztens. Csak olvassák a szimulációt. |
| `sim/link/` | Kapcsolat a politikai szimulátorral. |
| `sim/bridge/` | Állapotfolyam külső megjelenítőnek (Unreal). |
| `app/` | Böngészős játék: 3D földgömb, helyi filmes nézet, panelek, idővonal, híradó. |
| `data/world/` | A világ adatcsomagja és a forrásjegyzék. |
| `tools/` | Fejlesztői kiszolgáló, parancssori szimulátor, mérés, adatfeldolgozás. |
| `unreal/` | Unreal Engine 5 projekt és hídbővítmény (forráskód). |
| `tests/` | Automata tesztek és böngészős képi ellenőrzések. |

## Állapot röviden

A három kategória részletes, pontról pontra vezetett jegyzéke:
[docs/FUNKCIOJEGYZEK.md](docs/FUNKCIOJEGYZEK.md). A mérések és a valós eseményekkel való
összevetés: [docs/TESZTEREDMENYEK.md](docs/TESZTEREDMENYEK.md).

**Elkészült és automata teszt igazolja:** a szimulációs mag, mind a 23 modul, a 31
eseménytípus, a láncreakciók, a mentés és visszajátszás, az idővonal-elágazás, a 23
forgatókönyv, a hírszerkesztőség, az asszisztens, a politikai kapcsolat, a híd és a
parancssori eszközök.

**Elkészült, és böngészőben kipróbáltam, de csak szoftveres megjelenítővel:** a 3D
földgömb, a helyi filmes nézet, az összes panel, asztali (1440×900) és telefonos
(412×915) méretben. Valódi videokártyán és valódi telefonon még senki nem futtatta.

**Megírva, de egyszer sem futott:** az Unreal Engine projekt és a hídbővítmény. Ebben a
környezetben nincs Unreal Engine, ezért a kódot sem lefordítani, sem megnyitni nem
lehetett, és Unreal által renderelt jelenet nem készült.

## Dokumentáció

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) – a modulok közös szerződése (angolul, a kód nyelvén)
- [docs/POLITIKAI_ALAP.md](docs/POLITIKAI_ALAP.md) – kapcsolat a Global Political Simulatorral
- [docs/ADATFORRASOK.md](docs/ADATFORRASOK.md) – adatforrások, licencek, vonatkozási évek
- [docs/WORLD_DATA.md](docs/WORLD_DATA.md) – az adatcsomag szerkezete
- [docs/BRIDGE_PROTOCOL.md](docs/BRIDGE_PROTOCOL.md), [docs/UNREAL.md](docs/UNREAL.md) – híd és Unreal projekt
