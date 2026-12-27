# Teszteredmények

2026. december 27. Környezet: Linux, Node.js 22, Chromium **szoftveres** WebGL-lel. A táblázatok a repóban lévő parancsokkal megismételhetők.

## Automatikus tesztek

`npm test`: 47 teszt, mind sikeres. `npm run check`: nincs típushiba.

| Terület | Mit ellenőriz |
|---|---|
| Választási matematika (9) | tankönyvi példák; a 2022-es és 2026-os hivatalos szavazatokból a hivatalos listás mandátumok; 3000 véletlen választáson a mandátumok összege; monotonitás |
| Gazdaság (6) | adósság- és népesedési azonosság; intézkedések nagyságrendje; 30 év világgazdaság; 25 éves államháztartási pálya |
| Megismételhetőség (5) | azonos mag és döntések → azonos világ; mentésből folytatás; visszajátszás a parancsnaplóból |
| Játékmenet (13) | teljes ciklus kampánytól a következő választásig; pártalapítás; koalíciós alku; tíz külföldi ország egy-egy ciklusa |
| Események és szövegek (4) | 20 év eseményváltozatossága három maggal, ok-okozati láncok; magyar toldalékolás |
| Televízió és hang (4) | minden műsortípus négy országban; húsz híradó ismétlődése; beszédszintézis és szájmozgás |
| Eszközök (6) | magyar utasítások értelmezése; nyelvi modell ténytartása; adatcsomagok; mentéskód |

A választási képlet ellenőrzése a listás mandátumokra vonatkozik. Az egyéni körzetek erőviszonyai becsült területi mintázatból jönnek, mert körzetszintű hivatalos adat nem állt rendelkezésre.

## Több évtizedes önálló futás

`npm run soak`, játékos nélkül, százalékban. Az adósság és a hiány a GDP arányában.

| Ország | Év | Növekedés | Infláció | Adósság | Hiány | Kormányok | Eltérő hírcím |
|---|---|---|---|---|---|---|---|
| Magyarország | 40 | −1,6 … 5,4 | 1,5–7,6 | 58,1–82,1 | 0,5–6,5 | 11 | 90% |
| Amerikai Egyesült Államok | 40 | −0,1 … 4,8 | 0,9–5,4 | 114,8–141,1 | 5,6–10,1 | 12 | 85% |
| Németország | 40 | −0,2 … 4,5 | 0,2–6,2 | 63,4–105,9 | 1,9–8,1 | 15 | 91% |
| Egyesült Királyság | 40 | 0,1–5,5 | 0,0–4,9 | 81,4–139,4 | 1,7–6,8 | 9 | 92% |
| Franciaország | 30 | −0,3 … 4,7 | 1,0–5,8 | 79,8–100,9 | 1,3–6,7 | 8 | 93% |
| Brazília | 30 | −1,6 … 7,9 | 0,5–5,1 | 67,6–150,2 | 4,0–17,4 | 9 | 83% |
| India | 30 | 1,8–6,5 | 2,5–7,4 | 46,5–119,1 | 4,1–15,8 | 7 | 91% |
| Dél-afrikai Köztársaság | 30 | 0,6–7,0 | 2,4–5,4 | 65,0–76,4 | 3,6–8,0 | 7 | 88% |
| Spanyolország | 30 | −0,2 … 5,1 | 0,8–5,1 | 95,3–113,3 | 2,1–7,3 | 11 | 89% |
| Kolumbia | 30 | −1,1 … 8,4 | 0,9–6,6 | 68,2–144,0 | 1,8–18,2 | 8 | 86% |
| Nigéria | 30 | −1,0 … 6,5 | 10,8–33,2 | 19,6–76,9 | 1,6–24,1 | 9 | 85% |
| Japán | 30 | −0,6 … 4,6 | 1,0–5,0 | 119,8–216,2 | 3,8–6,5 | 8 | 92% |
| Olaszország | 30 | −1,1 … 5,1 | 0,4–4,6 | 106,2–138,0 | 2,3–8,4 | 7 | 89% |
| Mexikó | 30 | 1,3–6,5 | 1,0–4,9 | 45,1–123,2 | 4,1–12,3 | 6 | 87% |
| Argentína | 30 | −4,6 … 5,6 | 10,2–73,1 | 0,0–55,0 | −11,7 … 4,6 | 8 | 83% |
| Törökország | 30 | −4,6 … 5,1 | 11,5–58,5 | 10,9–48,6 | 2,9–9,9 | 9 | 86% |
| Egyiptom | 30 | 0,1–6,6 | 11,2–28,3 | 0,0–103,0 | −6,5 … 8,0 | 6 | 92% |
| Kína | 30 | 0,6–5,2 | 0,2–4,9 | 47,0–134,7 | 4,2–14,8 | 1 | 92% |
| Indonézia | 30 | 1,7–7,2 | 0,3–4,9 | 44,3–116,3 | 1,6–15,2 | 7 | 91% |
| Fülöp-szigetek | 30 | 1,2–6,0 | 2,3–7,3 | 39,9–124,6 | 3,8–15,8 | 6 | 86% |

Egyik mutató sem futott el, nem keletkezett nem véges érték. Magyarország 40 éve néhány másodperc alatt lefut.

Ez a vizsgálat találta meg az államháztartási hibát: Brazíliában és Indonéziában a hiány korábban 30–60% fölé nőtt, mert a szegényebb államokban az intézkedések túl drágák voltak, és válság után sem fordultak vissza. A költségek azóta az állam méretéhez igazodnak, a képviselők nagy hiánynál nehezebben szavaznak meg fedezetlen kiadást, a hitelprogram pedig visszafordítja a legdrágább intézkedéseket.

## Kimenetelek szórása

`node tools/montecarlo.ts HUN 30 12`, a 2027. januári kiindulópontból, játékos nélkül.

- Az első választást 14 futásban a Tisza, 16-ban a Fidesz–KDNP nyerte.
- 91 választásból 40 után maradt hivatalban a kormányfő pártja.
- A győztes listás aránya 36% és 72% közé esett, a mediánja 53%.
- A futásokban 1–4 új párt alakult.

Ezek a modell tulajdonságai, nem jóslatok.

## Böngészős ellenőrzés

Képernyőképen átnézve: kezdőlap, földgömb, választókerületi térkép, minden panel, nyolc helyszín, minden műsortípus, választási éjszaka, 1440×860, 960×600 és 400×800 képpontos méretben. Programhiba nem maradt.

Az utolsó körben javított hibák: arcot eltakaró kézmozdulat, egymásra csúszó névcímkék, túlexponált pártközpont, „−0,0” változásjelzés, idegen nyelvű városnevek, üresnek tűnő nagy ülésterem.

## Amit nem lehetett ellenőrizni

- **Képsebesség valódi videokártyán.** A környezetben csak szoftveres megjelenítés van; a minőségválasztó automatika éles gépen nem volt kipróbálva.
- **Valódi telefon és Safari.** Mobilon csak emulált nézetet láttam.
- **A beszédhang minősége.** A hullámformát mérésekkel ellenőriztem, meghallgatni nem tudtam.
- **Éles nyelvi modell és Világbank-lekérés.** Mindkettő hálózati hívása utánzott válaszokkal tesztelt.
