# Politikai alap: kapcsolat a Global Political Simulatorral

Az Earth: Catastrophe alapja a Global Political Simulator (a továbbiakban: politikai szimulátor, `political-simulator/`). A két játék külön mappában él, de ugyanarra a magra épül, ezért később egyetlen játékká kapcsolható össze. A politikai szimulátor fájljait ez a projekt csak olvassa, nem módosítja.

## Mi közös

| Közös elem | A politikai szimulátorban | Az Earth: Catastrophe-ban |
|---|---|---|
| Véletlenfolyamok | `src/core/rng.ts`, `rngOf(w, folyam)` | `sim/foundation/rng.js`; a `sim.rng('név')` pontosan az `rngOf(w, 'earth:név')` folyam |
| Determinisztikus matematika | `src/core/dmath.ts` | `sim/foundation/dmath.js`, kiegészítve szögfüggvényekkel (`sim/core/dmath.js`) |
| Naptár | `src/core/calendar.ts`, `w.day` (1970. január 1. = 0) | `sim.day` ugyanez a napsorszám; egy politikai nap 24 lépés (óra) |
| Állapot-ujjlenyomat | `src/core/hash.ts` | `sim/foundation/hash.js` |
| Országazonosítók és magyar országnevek | `data/world/countries.json` (231 sor, 197 szuverén) | minden ország `gpsId` mezője, `world.byGps` |
| Gazdasági sokkok | `addShock(w, kulcs, v, felezési idő, ország)` | a napi hatáscsatorna `shocks` tételei ugyanezekkel az argumentumokkal |
| Hírek | `news(w, {topic, title, body, w, tone, country})` | a napi hatáscsatorna `news` tételei ugyanebben a szerkezetben |
| Tévécsatorna | Meridián (`src/tv`) | ugyanez a csatorna; a műsorok a `gps-studio` stúdióformátumra készülnek |

A `sim/foundation/` mappát a `tools/sync-foundation.js` állítja elő a politikai szimulátor forrásából: a típusjelöléseket eltávolítja, a kódot egyébként betűre átveszi, és a `SOURCE.json` fájlba beírja, melyik változatból (commitból) dolgozott. Ha a politikai szimulátor magja változik, a parancs újrafuttatása frissíti az alapot; egy teszt jelez, ha a kettő eltér.

```bash
node tools/sync-foundation.js            # frissítés (forrás: $GPS_DIR, ../political-simulator vagy az origin/claude/gps-2-0 ág)
node tools/sync-foundation.js --check    # csak ellenőrzés
```

## Hogyan hat egymásra a két világ

**A katasztrófák hatása a politikára.** A `PoliticalFeed` (`sim/link/political.js`) minden szimulált napból hatáscsatornát készít:

- `shocks`: országonkénti gazdasági sokkok a politikai szimulátor 17 sokkcsatornáján (kínálat, kereslet, energia, infláció, bizalom, munkanélküliség, egészségügy, lakhatás, hiány, kereskedelem, kockázati felár, infrastruktúra és a többi). A mértékek a politikai szimulátor saját eseményeihez igazodnak: ott egy térségi katasztrófa −0,004·súlyosság kínálati sokk hat hónapos felezési idővel, a szigorú járványügyi korlátozás −0,022 keresleti sokk. Ezek modellfeltevések, a `SHOCK_MODEL` táblában egy helyen állíthatók.
- `news`: a súlyos események hírei (kezdet és mérleg), magyarul, a politikai szimulátor hírformátumában.
- `deaths`: országonkénti halálozás, amelyet a politikai világ népessége megkap.
- `decisions`: azok a válságok, amelyek kormányzati döntést kívánnak. Ezeket a politikai szimulátor egyelőre nem tudja fogadni; lásd a nyitott pontokat.

**A politika hatása a katasztrófákra.** A `politicalSnapshot(w)` kiolvassa a politikai világból az országok közbizalmát, stabilitását, egészségügyi és infrastrukturális szintjét, kormányzati kapacitását és a háborúkat. A szimuláció moduljai ezt a `sim.politics(ország)` hívással érik el: ettől függ a válságkezelés gyorsasága, a kórházi tartalék, a járványügyi intézkedések betartása és az újjáépítés üteme. Ha nincs összekapcsolt politikai világ, ugyanez a hívás az adatcsomagból számolt helyettesítő értékeket ad, így a játék önállóan is fut.

**Közös futás.** Az `EarthLink` a politikai világ magjáról és kezdőnapjáról indítja az Earth-szimulációt, és minden politikai nap után 24 lépést tesz. A közös mentés Earth-része (`toIsland()`) a politikai világ `earth` mezőjébe kerülhet.

## Mit igazol teszt

A `tests/link/gps-live.test.js` a valódi politikai szimulátor kódját futtatja (`newGame`, `tick`, `addShock`, `news`), módosítás nélkül:

1. Az Earth-szimuláció a politikai világ magjáról és napjáról indul, és a politikai világ mind a 197 országát megtalálja a térképen.
2. Ha a Földön semmi nem történik, a politikai világ 120 nap után bitre ugyanaz, mint egyedül futtatva: a kapcsolat semleges.
3. Egy pusztító japán földrengés után a politikai világban megjelenik a hír, csökken a népesség, alacsonyabb a reálkibocsátás és magasabb az államadósság, mint a nyugodt futásban; a közös futás kétszer egymás után bitre azonos.

```bash
GPS_DIR=/út/a/political-simulator node --test tests/link/gps-live.test.js
```

## Nyitott pontok az összekapcsoláshoz

- A politikai szimulátor oldalán egy rövid illesztőmodul kell (a `src/diplomacy/index.ts` mintájára: `initEarth(w)`, napi `dayEarth(w)` a `tick` végén), amely az `EarthLink`-et hívja. Ezt ez a projekt nem írja bele a politikai szimulátorba; a jóváhagyásodra vár.
- A politikai szimulátor `disaster` és `epidemic` eseményszála ma maga sorsolja a típust és a súlyosságot. Ahhoz, hogy a Föld-szimuláció valódi eseményéből induljon kormányzati döntés, a szálnak előre megadott adatot is el kell fogadnia. A hatáscsatorna `decisions` listája ehhez már szállítja az adatot.
- Közös játékban a politikai szimulátor saját, véletlenszerű katasztrófa- és járványszálait ki kell kapcsolni, különben kétszer számolnánk.
- A politikai szimulátor a fókuszországot részletesen (térségek, választókerületek), a többit összevontan kezeli. A katasztrófák térségi hatása (melyik megyét érte) a fókuszországban még nincs átadva, csak országos szinten.
- A Meridián stúdióformátumú műsorkiadás az Earth-oldali hírszerkesztőség feladata; állapota a funkciójegyzékben követhető.
