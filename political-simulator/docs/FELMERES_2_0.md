# Technikai felmérés a 2.0-s fejlesztés előtt

Készült: 2026. december 28. A felmérés a `claude/dazzling-johnson-iz0s87` ág `08e37bd` állapotát írja le; a 2.0 erre épül a `claude/gps-2-0` ágon. A meglévő ágak és mentések érintetlenek.

## Ami megvan és működik

| Rész | Állapot |
|---|---|
| Szimulációs mag | TypeScript, külső futásidejű függőség nélkül. Megismételhető: azonos mag és döntések → bitre azonos világ. Alrendszerenként külön véletlenforrás. |
| Világ | 226 ország egyszerre él (gazdaság, választások, kormányváltás, diplomácia). Tíz országon cikluspróba fut. |
| Magyarország | Hivatalos körzethatárok (106), 2022-es és 2026-os eredmények, KSH vármegyei mutatók, hatályos választási szabályok. Négy kezdőnap: 2018. május, 2022. május, 2026. január, 2027. január. |
| Politika | Pártok, frakciók, kampány, választás, kormányalakítás, törvényhozás, költségvetés, 13 tárca, eseményszálak 27 fajtával. |
| Megjelenítés | Saját WebGL2-megjelenítő: földgömb, parlament, kormányülés, iroda, tévéstúdió, stilizált szereplők. |
| Meridián TV (web) | Híradó, választási műsor, vita, interjú; a grafika és a szöveg a szimuláció állapotából készül. |
| Mentés | A világ egyetlen JSON; automatikus mentés, mentéskód, visszajátszás. Adatcsomagok forráshoz kötve, visszavonhatóan. |
| Unreal (a felhasználó gépén) | Meridián stúdió, eredménygrafika, 45 másodperces bemutató, élő kapcsolat a webes játékkal. Három commit a `claude/unreal-integracio` ágon, csak a gépen; nincs feltöltve. |
| Tesztek | 51 automatikus teszt, típusellenőrzés hibátlan. |

## Hiányok a 2.0 céljaihoz képest

1. **Valós személyek.** A játék minden szereplője kitalált volt. Nem volt személyi adatbázis, sem időben változó tisztségnyilvántartás.
2. **Portrék.** Nincs képkezelés; a szereplőket monogram és stilizált 3D-figura jelöli.
3. **Önkormányzatok.** A helyi választás egyetlen országos esemény, települési adat és helyi kormányzás nélkül. Nincs települési térkép.
4. **Nemzetközi modulok.** Magyarországon kívül minden ország ugyanazt az általános modellt használja, saját intézményi részletek nélkül.
5. **Arculat és navigáció.** Tíz menüpont; a 2.0 tizenötöt kér, új vizuális rendszerrel.
6. **Történeti kezdőnapok pontossága.** A 2018-as és 2022-es kezdőnap a 2026-os körzetbeosztást használja.

## Kockázatok és korlátok

- **Adatforrás-elérés.** A felhős munkakörnyezet csak engedélyezett gépeket ér el. A Wikidata, a Wikimedia Commons, az NVI, a KSH és a Nemzeti Jogszabálytár elérhető; a parlament.hu, a kormany.hu és a magyar Wikipédia nem.
- **Portrék letöltése.** A Wikimedia a képletöltést azonosítható kapcsolattartási címhez köti. Ezt a felhasználó döntése nélkül nem adom meg (a projekt címét fedné fel egy külső szolgáltatásnak).
- **Unreal.** A felhős munkamenet nem éri el a felhasználó gépét; az Unreal-lépések csak a gépen futó munkamenetben végezhetők el.
- **Méret.** A játék egyetlen HTML-fájl (2,5 MB). A portrék és a települési adatok ezt növelik; a cél, hogy 12 MB alatt maradjon, és telefonon is betöltsön.
- **Valós személyek kezelése.** Tény és szimuláció szétválasztása kötelező: a játék valós személyről nem állíthat jellemvonást, visszaélést vagy halálesetet.

## Döntések

- Az adatok forrása elsődlegesen a Wikidata (CC0) és a hivatali nyilvántartások; ahol hiányos, forrásmegjelöléssel ellátott kézi sor egészíti ki. Kitalált adat nem pótol hiányt: ahol nincs adat, a játék ezt kiírja.
- A valós személy adatlapja két részre oszlik: dokumentált pálya (forrással) és játékbeli adatok (szabályból számított paraméterek).
- A korábbi mentések betölthetők maradnak: az új mezők mind elhagyhatók.
- A működő, megosztott oldal nem íródik felül; a 2.0 külön fájlként készül.

## Sorrend

A megrendelés szerinti tíz lépés. Állapotukat a [funkciójegyzék](FUNKCIOJEGYZEK.md) követi.
