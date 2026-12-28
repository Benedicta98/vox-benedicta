# Teszteredmények

2026. december 27. Környezet: Linux, Node.js 22, Chromium **szoftveres** WebGL-lel. A táblázatok a repóban lévő parancsokkal megismételhetők.

## Automatikus tesztek

`npm test`: 114 teszt, mind sikeres. `npm run check`: nincs típushiba.

| Terület | Mit ellenőriz |
|---|---|
| Választási matematika (10) | tankönyvi példák; a 106 körzet nyers hivatalos szavazataiból a kihirdetett 2026-os eredmény, töredékszavazatokkal és kvótával; a 2022-es listás mandátumok; a kiinduló támogatottság egyezése a dokumentálttal; 3000 véletlen választáson a mandátumok összege; monotonitás |
| Gazdaság (6) | adósság- és népesedési azonosság; intézkedések nagyságrendje; 30 év világgazdaság; 25 éves államháztartási pálya |
| Megismételhetőség (5) | azonos mag és döntések → azonos világ; mentésből folytatás; visszajátszás a parancsnaplóból |
| Játékmenet (13) | teljes ciklus kampánytól a következő választásig; pártalapítás; koalíciós alku; tíz külföldi ország egy-egy ciklusa |
| Események és szövegek (4) | 20 év eseményváltozatossága három maggal, ok-okozati láncok; magyar toldalékolás |
| Televízió és hang (4) | minden műsortípus négy országban; húsz híradó ismétlődése; beszédszintézis és szájmozgás |
| Eszközök (6) | magyar utasítások értelmezése; nyelvi modell ténytartása; adatcsomagok; mentéskód |
| Valós személyek (9) | az adatbázis következetessége (egyedi azonosító, érvényes időszak, forrás); a négy kezdőnapon egy kormányfő és egy államfő; a kezdő kormány, képviselők és intézményvezetők a dokumentált tisztségviselők; valós személynek nincs jellemvonása; 24 éves futásban valós személy nem lesz visszaélési ügy alanya és nem kap halálhírt; mentésből folytatva azonos eredmény; a világ vezetőinél minden személynek van neve, az első hullám országaiban minden kezdőnapon van dokumentált vezető, a 2018-as kezdés az akkori vezetőket mutatja, az átfedő bejegyzések közül a lezárt számít, az ügyvivő és a bizonytalan adat jelölve van |
| Önkormányzatok (11) | a 3177 település adatainak következetessége (szavazatszámok, testületi helyek, kerületi győztesek); a hivatalos mandátumok újraszámolása a szavazatokból: 19 vármegyei lista 2014-ben, 2019-ben és 2024-ben, a települési kompenzációs listák 2014-ben (169) és 2024-ben (166), a fővárosi kompenzációs lista 2014-ben (d'Hondt), a fővárosi lista 2024-ben; a 2014-es és a 2019-es eredmény hivatalos ellenőrző pontjai (főpolgármester, részvétel, közgyűlési helyek); testületi és közgyűlési létszám a lakosságszámból; a főváros időben változó szabálya és a választás napja; a szimulált választás megismételhetősége, mentés utáni folytatása és érzékenysége az országos erőviszonyokra; a 2018-as kezdés a 2014-es, a 2022-es a 2019-es hivatalos állapotból indul, későbbi valós adat nélkül; az ismert polgármester-változások a kezdőállapotban (utód, betöltetlen tisztség, időközi eredmény) és a változásfájl következetessége; hat egymást követő választás 2054-ig, és négy a 2018-as kezdésből 2034-ig |
| Választási naptár és tagságok (7) | a naptárban jelzett napokon a játék valóban megtartja a parlamenti, európai parlamenti, önkormányzati és államfőválasztást (Magyarország 2027–2031, Németország, Franciaország, Egyesült Államok, Lengyelország); a 2018-as kezdés dátumai; az EU-, NATO- és euróövezeti tagság a kezdőnap szerint |
| Portrék (3) | a jegyzék mind az 1014 képe az adatbázis egy személyéhez tartozik, és a Wikidata szerinti arcképe; a licenc szabad, van szerző és forrásoldal; az atlaszkészítő mesterséges tesztképeken egységes méretre vág, a megadott arcra igazít, a többarcú és az arc nélküli fekvő képet kihagyja, a hiányzó képet jelenti; az atlaszbeli hely háttérpozícióként helyesen számolódik |
| Kiadás az Unreal-stúdiónak (7) | a szerződés mezői megvannak, a fájl szimulációként jelölt, JSON-ban hiánytalan és ismételhető; a megszólalások nem fedik egymást, a számlálás 0-ról 100 százalékra jut, az utolsó képkocka a játék állapota, mind a 166 nagyobb település pontosan egyszer dől el; a kártyák számai megegyeznek a megszólalás pillanatának állásával; a meg nem erősített valós polgármester neve sehol nem szerepel a fájlban |
| Országmodulok (3) | az első hullám húsz országa létezik; a besorolás a meglévő adatokból következik, hiányos modul nem kap „részletes” címkét, a hiányzó területek mindenhol jelölve vannak; a külföldi állam- és kormányfő a kezdőnaphoz tartozik (2018-ban más, mint 2027-ben); a forrásolt eredmények mandátumösszege megegyezik a törvényhozás létszámával 18 országban; a játék kiinduló összetétele ezekből áll elő; az elavult spanyol adat jelölve van |
| Önkormányzati választási éjszaka (7) | a feldolgozottság csak nő, kimondott eredmény nem változik, a végén pontosan a szimulált végeredmény áll; minden mondat számai megegyeznek a mellé kerülő grafika adataival; a műsor megismételhető és mentés után is ugyanaz; régi mentéshez és más választáshoz nem indul; a 2019-es játékbeli választás a 2014-es hivatalos állapothoz mér, a napon hatályos fővárosi szabállyal, a kezdőnap utáni valós választásra nem hivatkozik; valós polgármester neve csak igazolt kezdőnapi tisztséggel hangzik el; névelő a betűszavak előtt |
| Önkormányzati kormányzás (8) | mind a 167 modellezett önkormányzatnak van kiinduló állapota a korlátokon belül; a bevételek és a kiadások összege egyezik, a működés nem hiányos; az elhanyagolt terület tíz év alatt leromlik, a kiemelt javul, és a változás lassú; a magasabb iparűzési adó több bevételt, de gyengébb helyi gazdaságot hoz; a beruházások szabályai (legfeljebb kettő egyszerre, hitelnél az adósság nő, túl nagy adósságnál nincs hitel); a település állapota hat a polgármester újraválasztására, az országos visszahatás korlátos; 25 éves futás után is korlátosak az értékek, az eredmény ismételhető; régi mentés a kormányzási adatok nélkül is működik; helyi hír csak a fővárosról, a megyei jogú városokról és a játékos településéről készül |
| Helyi pálya (8) | a játékos országos tisztség nélkül indul, csak a modellezett településeken; a jelöltséghez a törvény szerinti számú ajánlás kell; a választáson az ismertebb jelölt több szavazatot kap, a győztes hivatalba lép, a vesztes nem; a párttag a párt egyetlen jelöltje; a hivatalban lévő polgármester külön jelentkezés nélkül újraindul; az adókulcs nem lehet 2% felett; többség nélkül a döntés csak részben megy át; a helyi ügyek határidő után maguktól lezárulnak, és megállítják a játékot; pártalapítás helyi bázissal, tisztújítás; miniszterelnökként megszűnik a polgármesteri tisztség; a parancsnaplóból és mentésből ugyanaz a világ áll elő; 25 éves futás hibátlan |

A hivatalos adatok beépítése egy régebbi hibát is megmutatott: a pártvezetők kezdő népszerűsége eltolta a kiinduló arányokat (a Fidesz–KDNP 2022-ben 59,5%-ról indult a dokumentált 54% helyett). Javítva, teszt őrzi.

Pártok összevonása: 24 országban, 48 játszmában (összesen kb. 245 ezer szimulált nap) 161 véletlen összevonás, kampány és kormányalakítás közben is. Hiba és elveszett képviselő nem volt; az új párt országos aránya négy tizedesjegyig megegyezett a tagpártokéval. A 2018-as magyar helyzetből a teljes ellenzéket összevonva a következő választás nyílt: 12 véletlen futásból 7-szer az ellenzék, 5-ször a kormánypárt szerzett többséget. Ez a modell viselkedése, nem előrejelzés: azzal számol, hogy minden szavazó követi az új pártot.

### Portrék: amit a képeken megnéztem

- A teljes magyar képtáblát (245 kép) és a külföldi képtábla felét megnéztem: a kivágások egy arcot mutatnak, középre igazítva. Az arckeresés előtti változatban több képen két ember látszott; ezek most kimaradnak vagy a legnagyobb arcra igazodnak. Néhány képen a kép szélén részben látszik egy másik ember.
- Böngészőben (1440×900 és 390×800, 0 programhiba): a Politikusok listájában a valós személyek arcképe jelenik meg (a 2027-es kezdésnél az első 45 sorból 33-nál), az adatlapon a nagy kép alatt a szerző és a licenc áll hivatkozással; akinek nincs képe (például Magyar Péter, licenc miatt), ott monogram látszik.


## Több évtizedes önálló futás

`npm run soak`, játékos nélkül, százalékban. Az adósság és a hiány a GDP arányában.

| Ország | Év | Növekedés | Infláció | Adósság | Hiány | Kormányok | Eltérő hírcím |
|---|---|---|---|---|---|---|---|
| Magyarország | 40 | −1,4 … 5,2 | 1,7–7,3 | 60,9–80,1 | 1,4–6,9 | 11 | 88% |
| Amerikai Egyesült Államok | 40 | −0,2 … 5,3 | 0,3–4,6 | 114,8–165,6 | 5,2–10,6 | 11 | 82% |
| Németország | 40 | −1,4 … 5,4 | 0,3–6,4 | 62,2–102,5 | 1,8–9,9 | 14 | 91% |
| Egyesült Királyság | 40 | −0,5 … 5,5 | 1,0–4,7 | 86,6–140,3 | 2,7–7,1 | 9 | 91% |
| Spanyolország | 40 | −0,5 … 5,1 | 0,9–5,6 | 89,3–107,3 | 1,3–6,6 | 12 | 89% |
| Franciaország | 30 | 0,1–5,6 | 0,9–5,4 | 84,3–101,5 | 1,6–7,1 | 9 | 91% |
| Olaszország | 30 | −1,1 … 4,7 | 1,4–4,8 | 100,2–136,0 | 2,5–7,2 | 8 | 91% |
| Brazília | 30 | −2,5 … 8,6 | 0,7–5,0 | 51,0–135,9 | 4,3–18,3 | 9 | 84% |
| India | 30 | 1,6–7,8 | 2,3–6,0 | 46,5–119,6 | 4,1–15,3 | 7 | 91% |
| Dél-afrikai Köztársaság | 30 | 0,7–7,2 | 2,2–6,3 | 68,9–76,4 | 3,2–9,1 | 8 | 88% |
| Kolumbia | 30 | −1,8 … 8,2 | 0,8–5,1 | 63,8–121,1 | 1,6–17,7 | 8 | 84% |
| Nigéria | 30 | −1,8 … 7,9 | 10,5–23,0 | 19,6–76,9 | 4,5–17,3 | 9 | 87% |
| Japán | 30 | 0,1–4,0 | −0,1 … 5,2 | 118,1–216,1 | 2,0–7,2 | 8 | 92% |
| Mexikó | 30 | 0,1–6,7 | −0,1 … 5,9 | 45,1–115,6 | 4,1–16,0 | 6 | 88% |
| Argentína | 30 | −4,0 … 6,2 | 13,3–120,0 | 0,0–55,0 | −12,8 … 3,7 | 8 | 84% |
| Törökország | 30 | −1,6 … 4,9 | 11,7–34,9 | 17,2–33,1 | 3,2–5,8 | 7 | 89% |
| Egyiptom | 30 | 1,8–6,4 | 11,5–15,1 | 16,1–103,0 | 1,2–7,7 | 7 | 90% |
| Kína | 30 | 0,8–5,1 | 0,1–4,9 | 47,0–136,9 | 4,2–15,4 | 1 | 90% |
| Indonézia | 30 | 1,7–7,2 | 0,2–5,1 | 44,5–106,7 | 1,5–15,8 | 8 | 89% |
| Fülöp-szigetek | 30 | −0,8 … 7,0 | 1,7–7,7 | 39,9–134,4 | 4,0–18,9 | 6 | 87% |

Egyik mutató sem futott el, nem keletkezett nem véges érték. Magyarország 40 éve néhány másodperc alatt lefut.

Ez a vizsgálat találta meg az államháztartási hibát: Brazíliában és Indonéziában a hiány korábban 30–60% fölé nőtt, mert a szegényebb államokban az intézkedések túl drágák voltak, és válság után sem fordultak vissza. A költségek azóta az állam méretéhez igazodnak, a képviselők nagy hiánynál nehezebben szavaznak meg fedezetlen kiadást, a hitelprogram pedig visszafordítja a legdrágább intézkedéseket.

## Kimenetelek szórása

`node tools/montecarlo.ts HUN 30 12`, a 2027. januári kiindulópontból, játékos nélkül.

- Az első választást 19 futásban a Tisza, 11-ben a Fidesz–KDNP nyerte.
- 93 választásból 32 után maradt hivatalban a kormányfő pártja.
- A győztes listás aránya 36% és 75% közé esett, a mediánja 52%.
- A futásokban 1–4 új párt alakult.

Ezek a modell tulajdonságai, nem jóslatok.

## Böngészős ellenőrzés

Képernyőképen átnézve: kezdőlap, földgömb, választókerületi térkép, minden panel, nyolc helyszín, minden műsortípus, választási éjszaka, 1440×860, 960×600 és 400×800 képpontos méretben. Programhiba nem maradt. A Világbank-lekérés élesben, a játék felületéről is lefutott (1387 érték, 0 eltérés a beépítettől).

Az utolsó körben javított hibák: túlexponált arcok az irodában, levágott pártnevek a tévés grafikán, képből kilógó országtérkép, arcot eltakaró kézmozdulat, egymásra csúszó névcímkék, túlexponált pártközpont, „−0,0” változásjelzés, idegen nyelvű városnevek, üresnek tűnő nagy ülésterem.

### 2.0, 5–6. lépés

Új arculat: sötét és világos téma, széles és keskeny oldalmenü, mobil nézet, játékosként és megfigyelőként, 1440×860 és 390×800 képpontos méretben; programhiba nem volt. Az önkormányzati választás éjszakája a böngészőben végigfutott (2029-es szimulált választás, 15 képkocka asztali, 6 mobil méretben), utána a parlamenti választás éjszakája is (2030), programhiba nélkül. A képek alapján javított hibák: a vezérlőgombok takarták a feliratot, a térkép jelmagyarázata kilógott a képből, mobilon az ábra a csatorna feliratai alá csúszott, a városi eredménykártyán két felirat egymásra írt, a beállítások ikonja a témaváltóra hasonlított.

### 2.0, 3. lépés (2014-es és 2019-es eredmény, polgármester-változások)

A 2018-as kezdésből, 1440×900 és 390×800 képpontos méretben: Önkormányzatok áttekintés, településlap változással (Hódmezővásárhely), betöltetlen tisztséggel (Budapest VIII. kerület) és változás nélkül (Debrecen, Szeged), Főváros, az Archívum fül mindhárom évre, Szabályok; a játék 2019. október 14-ig futtatva, utána a szimulált választás áttekintése és az önkormányzati választás éjszakája a Meridiánon. Programhiba nem volt. A képek alapján javított hibák: a hat fül nem fért ki a panelbe (az utolsó nem látszott), az élő adás órája rálógott a stúdiófal grafikájának címére, a kerületeket sorszámmal nem lehetett megtalálni, levágott felirat a jelmagyarázatban, kilógó táblázatfejléc. A szimulált 2019-es műsor szövegét teljes egészében végigolvastam két véletlen maggal.

## Böngészős ellenőrzés: országmodulok és polgármesterlista (2.0, 8. lépés eleje)

1440×900 és 390×800 képpontos ablakban, programhiba nélkül:

- Világ → Modulok: 21 soros táblázat görgetés nélkül kifér; Spanyolországnál „Elavult” jelzés a 2026. novemberi választás miatt; Németország adatlapján a forrás és a becsült arányok megnevezve.
- Politikusok → Polgármesterek (2027-es kezdés): 3177 település, 3145 dokumentált polgármester, 32 helyen betöltetlen vagy nem megállapítható; keresés névre (Karácsony) és településre (Szeged); a debreceni sorra kattintva a település adatlapja nyílik meg.
- 2018-as kezdés, a szimulált 2019-es választás után: 2441 dokumentált és 736 kitalált polgármester, külön jelöléssel.

### Helyi pálya és önkormányzati kormányzás: böngészős ellenőrzés

1440×900 és 390×800 képponton, 0 programhibával, a felület gombjaival végigjátszva: új játszma a „Helyi pálya” választásával (Gödöllő, független), heti teendő, korai jelentkezés elutasítása az ajánlások hiánya miatt, majd a választás a valódi időléptetéssel (a próbákban a játékos 32–44%-kal polgármester lett), a Település fül (költségvetés, feladatok, beruházások, döntések), az adókulcs módosítása csúszkával, beruházás indítása (a próbák egy részében a pályázat nem nyert), helyi ügy eldöntése, a település lapja az Önkormányzatok menüben, a főváros lapja, pártalapítás. A képernyőképeket megnéztem.

Amit a képeken javítottam: a 3D-s névtábla a megválasztott polgármesternél is „helyi politikust” írt; a költségvetés csempéje két sorba tört; a helyi játékosnál fölöslegesen jelent meg a kabinetfőnöki sáv.

Nem próbáltam ki böngészőben: főpolgármester-jelöltség, vármegyei lista, tisztújítás, vereség utáni állapot (ezeket csak az automatikus tesztek fedik le).

## Amit nem lehetett ellenőrizni

- **Az Unreal-jelenet.** Az önkormányzati választási este Unreal-jelenetét a felhasználó gépén futó munkamenet építette és ellenőrizte; a munkája nincs feltöltve a GitHubra, ezért a jelentését innen nem tudtam ellenőrizni. Két, általa jelzett adathibát (vármegyei holtverseny, túl korán bemondott végeredmény) a minta-adásfájl régi és új változatának összevetésével igazoltam és javítottam.
- **A helyi modell kiegyensúlyozottsága.** A költségvetési modell értékeit néhány településen néztem meg (Budapest 535, Debrecen 103, Szeged 83, Gödöllő 15 milliárd forint körül 2027-ben); valós költségvetésekkel nem vetettem össze.
- **Az időközi választások teljes köre.** A 2014 és 2025 közötti polgármester-váltásokról nincs teljes, géppel olvasható hivatalos forrásom; a Wikidatából átvett adatokat a nagyobb városoknál szúrópróbával (Hódmezővásárhely, Salgótarján, Győr, Budapest VIII. kerület) vetettem össze a köztudott tényekkel, a többit nem.
- **Képsebesség valódi videokártyán.** A környezetben csak szoftveres megjelenítés van; a minőségválasztó automatika éles gépen nem volt kipróbálva.
- **Valódi telefon és Safari.** Mobilon csak emulált nézetet láttam.
- **A beszédhang minősége.** A hullámformát mérésekkel ellenőriztem, meghallgatni nem tudtam.
- **Éles nyelvi modell.** A hálózati hívás utánzott válaszokkal tesztelt.
