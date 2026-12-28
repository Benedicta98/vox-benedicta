# Kiadás az Unreal-stúdiónak

Ez a mappa a szimulátor oldali kiadást tartalmazza. Az Unreal-projekt és a stúdióhíd a `claude/unreal-integracio` ágon van
(`political-simulator-unreal/`); itt csak az a kód áll, amelynek a 2.0-s motorra van szüksége.

## Önkormányzati választási éjszaka

```
npm run unreal:local -- [mag] [forgatókönyv] [kimenet.json]
```

Alapértelmezés: `onk-este` mag, `hu-2026-12` forgatókönyv (a játék 2027. január 1-jén indul, az első önkormányzati választás
2029. június 10.), kimenet `show_local_night.json`. A `sample/show_local_night.json` ennek a futásnak az eredménye.
Egy korábbi idővonal: `npm run unreal:local -- regi hu-2018-05 show_2019.json` (a 2019. októberi, szimulált választás).

A fájl a stúdióhíd szerződését követi (`format: gps-studio`, `version: 1`), `kind: local-election-night`. A mezők neve és
egysége megegyezik az országgyűlési választási műsoréval (`show_night.json`), a jelentésük:

| Mező | Jelentés az önkormányzati műsorban |
|---|---|
| `source` | mindig `simulated`, felirat: SZIMULÁCIÓ; ezt a képernyőn ki kell írni |
| `count` | a számlálás hossza másodpercben; a `t` időponthoz a `t / count` feldolgozottsági állás tartozik |
| `parties` | jelölő szervezetek és tömbök, a független és a helyi szervezet is |
| `constituencies` | a tízezer lakos fölötti települések és a fővárosi kerületek (166), földrajzi koordinátával és az előző polgármester jelölőjével |
| `seatsTotal` | a megválasztandó polgármesterek száma; `seatsMajority`, `seatsTwoThirds`, `threshold` itt 0 |
| `units` | a grafikák feliratai (`polgármester`, `jelölő szervezet`, `település`) |
| `frames[]` | pillanatkép másodpercenként: `counted`, `rows` (megválasztott polgármesterek jelölő szerint: `seats` = darab, `share` = az eldőlt székek aránya), `mayorsDone`, `townsDone`, `districtsDone`, `flips`, `countiesFinal`, `capital` (a főpolgármester-választás részeredménye és a közgyűlés becsült helyei) |
| `calls[]` | a nagyobb települések eldőlt polgármester-választásai: időpont, település, jelölő, különbség, `flip` (más tömb nyert), `kept` (maradt a polgármester), `shown` (a képernyőre írható név) |
| `cues[]` | megszólalások: szöveg, beszélő, ajánlott kamera, képernyő (`screen`), cím, alcím, kártyák; `counted` = a feldolgozottság a megszólalás pillanatában |
| `capital`, `counties` | a főváros és a tizenkilenc vármegyei közgyűlés végeredménye; a vármegyéknél `finalAt` az az időpont (mp), amelytől a közgyűlés összetétele végleges (a térkép ettől kezdve színezhető), `tied` pedig azt jelzi, hogy az élen holtverseny van (az első két lista ugyanannyi helyet szerzett: ilyenkor a vármegye egyik lista színét sem kapja) |
| `previous` | az előző választás: ha az is a játékban zajlott, a megoszlással; különben csak a hivatalos részvétel |

### Valós személyek neve a kiadásban

A kiadásnak két változata van, ugyanabból a szimulált választásból:

- `sample/show_local_night.json` (alapértelmezés): a hivatalban maradt polgármester neve csak akkor szerepel, ha adat igazolja, hogy a játék kezdőnapján hivatalban volt; a többi helyen „a hivatalban lévő polgármester” áll. Az új (szimulált) polgármesterek kitalált szereplők.
- `sample/show_local_night_nevek_nelkul.json`: egyetlen valós személy neve sem szerepel benne (a főpolgármesteré sem). Ez készül a negyedik paraméterrel: `node tools/unreal/local-show.ts onk-este hu-2026-12 kimenet.json nevek-nelkul`.

Videóba kiírt (a játékból kikerülő) felvételhez a nevek nélküli változat az óvatosabb választás; melyik készüljön, azt a felhasználó dönti el. A két fájl számai azonosak, a mondatok hossza miatt az időpontok legfeljebb egy-két másodperccel térnek el. A mintafájlokat teszt őrzi: ha a motor változik, a `tests/unrealshow.test.ts` jelzi, hogy újra kell őket készíteni.

## Amit a kiadás garantál (tesztek: `tests/unrealshow.test.ts`)

- A mondatokat és a grafikák adatait ugyanaz a kód adja, amely a böngészős adást: a kártyákon ugyanaz a szám áll, mint a
  mondatban, és mindkettő a megszólalás pillanatának feldolgozottságához tartozik.
- A számlálás 0-ról 100 százalékra jut; az utolsó képkocka megegyezik a játék állapotával.
- Politikus nem szólal meg: a szereplők a csatorna két kitalált munkatársa.
- A hivatalban maradt valós polgármester neve csak akkor szerepel, ha adat igazolja, hogy a játék kezdőnapján is ő volt
  hivatalban; különben a `shown` mező és a szöveg „a hivatalban lévő polgármester”.
- Ugyanabból az állapotból mindig ugyanaz a fájl készül.

## Ami nincs kész

Az Unreal-jelenet, amely ezt a fájlt lejátssza, nincs elkészítve: ehhez az Unreal Engine-t futtató gép kell. A meglévő stúdió
az országgyűlési műsor mezőit olvassa; az önkormányzati műsorhoz a feliratokat (`units`), a települések térképét
(`constituencies` koordinátái) és a főváros külön grafikáját kell az Unreal oldalán bekötni.
