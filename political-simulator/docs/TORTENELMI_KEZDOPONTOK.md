# Történelmi kezdőpontok – Magyarország, 1990–2014

Állapot: **előkészítve, hiányos**. Hét korábbi kezdőnap indítható (1990, 1994, 1998, 2002, 2006, 2010, 2014), mindegyik az adott évi országgyűlési választás utáni kormány megalakulását követő napon. Ami forrásból igazolt, az be van töltve; amit a megnyitott források nem igazoltak, az kimaradt, és ebben a fájlban, valamint a játék kezdőképernyőjén a hiánylistán szerepel. A kezdőnap után minden a szimuláció terméke, nem történelmi tény.

A 2018-as, 2022-es és a két 2026-os kezdőpont változatlan (`src/institutions/modules/hungary.ts`).

## Kipróbálás

- Játékban: Új játszma → bármelyik mód a „Valóságalapú” kivételével → Tovább → „Történelmi kezdőpontok (előkészítve, hiányos)”. A kiválasztott kezdőpont alatt két lista áll: „Valós, forrással igazolt” és „Hiányzik vagy közelítés”.
- Kódból: `newGame({ seed: 'x', mode: 'observer', country: 'HUN', scenario: 'hu-1990-05' })`. Az azonosítók: `hu-1990-05`, `hu-1994-07`, `hu-1998-07`, `hu-2002-05`, `hu-2006-06`, `hu-2010-05`, `hu-2014-06`.
- Adatok újraépítése: `node tools/data/hu-history.mjs` (a fájl fejléce leírja a szükséges környezeti változókat és a letöltendő archívumot).

## Adatmodell

| Fájl | Tartalom |
|---|---|
| `data/hu/history/<év>.json` | Egy választási év: források, hivatalos eredmény, szabályok, megyei és választókerületi adatok, a kezdőpont leírása (pártok, mandátumok, kormány, makroadatok), jegyzetek és hiánylista. |
| `data/hu/history/people.json` | 1366 személy dokumentált tisztségei és képviselői megbízatásai (Wikidata), az 1990–2010-es kezdőpontokhoz. Értékelést, tulajdonságot, halálozási adatot nem tartalmaz. |
| `data/hu/history/world.json` | Csatlakozási napok: EU, NATO, euróövezet országonként; Magyarország saját csatlakozásai; szervezetek alapítási napja. |
| `tools/data/hu-history.mjs` | Építőprogram: a hivatalos archívumból és a lekérdezésekből előállítja a fenti fájlokat. |
| `src/institutions/modules/hu-history.ts` | A kezdőpontok a játék számára: `HIST_SCENARIOS`, a 2011 előtti intézményi keret (`HU89_INST`), a tagságok igazítása, a dokumentált pártközi együttműködések. |

Egy évfájl fő mezői: `sources` (minden blokk forrása URL-lel), `retrieved` (a lekérdezés napja), `election` (fordulók napja, részvétel, listák, `official`: a hivatalos mandátumösszesítő sorai, `computed`: a szavazatokból újraszámolt kiosztás és az eltérések), `rules` (törvény, mandátumszámok, küszöb), `counties`, `oevk` (176 körzet: győztes, jelölő szervezet, egyéni és listás szavazatok, székhely, koordináta), `scenario` (a játék kezdőpontja), `government` (kormányfő, miniszterek, államfő, házelnök, pártelnökök Wikidata-azonosítóval és kezdőnappal), `macro` (mutatónként az év és a Világbank-kód), `notes`, `missing`.

Új év felvétele: az építőprogram táblázataiba (`CFG`, `OFFICIAL`, `DATES`) egy-egy sor, majd a kapott adatfájl egy import-sorral a `hu-history.ts` `FILES` listájába. A világépítő, a választási szabályok és a kezdőképernyő az adatfájlból dolgozik, külön kódot nem igényel.

Mentések: új kötelező mező nincs. A történelmi játék a `scenario` mezőről és a választási rendszer `hu89` fajtájáról ismerhető fel; a régi mentések változatlanul betölthetők.

## Források

Lekérdezés napja: 2026-12-28. Minden adatfájl `sources` blokkja tartalmazza a rá vonatkozó címeket.

| Mit | Forrás |
|---|---|
| Jegyzőkönyvi választási adatok 1990–2014 (jelöltek, listák, választókerületek, megyék) | Nemzeti Választási Iroda: `https://static.valasztas.hu/dyn/letoltesek/valasztasi_eredmenyek_1990-2024.zip` |
| Hivatalos mandátumösszesítő, 1990 | `https://static.valasztas.hu/v98stat/1990pmand.htm` |
| Hivatalos mandátumösszesítő, 1994 | `https://static.valasztas.hu/v98stat/1994pmand.htm` |
| Hivatalos mandátumösszesítő, 1998; a fordulók napja | `https://static.valasztas.hu/v98din2/l50.htm`, `https://static.valasztas.hu/v98din1/l50.htm` |
| Hivatalos mandátumösszesítő, 2002; a fordulók napja | `https://static.valasztas.hu/parval2002/so02/v02din2/l50.htm`, `https://static.valasztas.hu/parval2002/so02/v02din2/eredind.htm` |
| Hivatalos mandátumösszesítő, 2006; a fordulók napja | `https://static.valasztas.hu/parval2006/outroot/vdin2/hu/l50.htm`, `https://static.valasztas.hu/parval2006/outroot/vdin2/hu/eredind.htm` |
| Hivatalos mandátumösszesítő, 2010; a fordulók napja | `https://static.valasztas.hu/dyn/pv10/outroot/vdin2/hu/l50.htm`, `https://static.valasztas.hu/dyn/pv10/outroot/vdin1/hu/l50.htm` |
| Hivatalos mandátumösszesítő, 2014 | `https://static.valasztas.hu/dyn/pv14/szavossz/hu/l50.html` |
| 1989. évi XXXIV. törvény az országgyűlési képviselők választásáról (a 2002-ben hatályos szöveg, az NVI közzétételében) | `https://static.valasztas.hu/parval2002/esz/esz_hu/jog/tvk/1989.htm` |
| A választás napja 1990-ben, 1994-ben és 2014-ben | Wikidata: `https://www.wikidata.org/wiki/Q636414`, `https://www.wikidata.org/wiki/Q2306364`, `https://www.wikidata.org/wiki/Q4275093` (P585) |
| Képviselők (ciklus, frakció, egyéni választókerület), miniszterelnökök, miniszterek, államfők, házelnökök, közjogi tisztségviselők, pártelnökök, pártok alapítási éve | Wikidata (CC0), `https://www.wikidata.org/` – P39 a P580, P582, P2937, P4100, P768 minősítőkkel; P488; P571; P569; P21 |
| Nemzetközi tagságok és alapítási napok | Wikidata – P463 és P38 a kezdő dátummal, P571 |
| Makroadatok | Világbank, World Development Indicators: `https://api.worldbank.org/v2/country/HUN/indicator/<kód>?format=json&date=1988:2015&per_page=100`; áttekintő oldal: `https://data.worldbank.org/country/hungary`. Kódok: NY.GDP.MKTP.KD.ZG, FP.CPI.TOTL.ZG, SL.UEM.TOTL.NE.ZS, NY.GDP.MKTP.CD, PA.NUS.FCRF, SP.POP.TOTL, SP.POP.65UP.TO.ZS, SP.POP.0014.TO.ZS, GC.DOD.TOTL.GD.ZS, GC.REV.XGRT.GD.ZS, GC.NLD.TOTL.GD.ZS, FR.INR.DPST |

Nem sikerült megnyitni, ezért nem forrás: a Nemzeti Jogszabálytár (`njt.hu`: üres válasz), a `valtor.valasztas.hu` (403) és a `https://static.valasztas.hu/v98stat/index.htm` (404).

## A hivatalos mandátumszámok visszaadása

Az `src/institutions/electoral.ts` `hungarian89` függvénye az 1989. évi XXXIV. törvény listás kiosztását számolja: területi listák Hagenbach–Bischoff-kvótával, maradékhely csak a kvóta kétharmada fölött, a be nem töltött területi helyek az országos listára kerülnek, az országos lista d’Hondt-módszerrel a töredékszavazatokból. A jegyzőkönyvi adatokból újraszámolt eredmény és a hivatalos összesítő:

| Év | Területi lista | Országos lista | Egyéni | Megjegyzés |
|---|---|---|---|---|
| 1990 | egyezik (120) | egyezik (90) | 2 eltérés | Az archívum a szerencsi körzet győztesét MSZP-jelöltként tartja nyilván, a hivatalos összesítő a függetlenek között: független 5 helyett 6, MSZP 2 helyett 1. |
| 1994 | egyezik (125) | egyezik (85) | 2 eltérés | Az archívum szerint MDF 5, SZDSZ 16 egyéni mandátum; a hivatalos oldal egyéni oszlopában 4 és 17 áll, de az oldal saját „összesen” oszlopa (MDF 38, SZDSZ 69) az archívummal egyezik. |
| 1998 | egyezik (128) | egyezik (82) | egyezik | Az archívum nem tartalmazza a független jelöltek sorait; a szerencsi körzet független győztese a hiányzó szavazatokból következtetett. Két megyében az első forduló érvénytelen volt: ott a második forduló listás szavazatai számítanak (a törvény 8. §-a szerint). |
| 2002 | egyezik (140) | egyezik (70) | egyezik | |
| 2006 | egyezik (146) | egyezik (64) | egyezik | |
| 2010 | egyezik (146) | egyezik (64) | egyezik | |
| 2014 | – | – | – | A meglévő, 2011 utáni szabálykészlet érvényes; a kezdőpont a hivatalos összesítő mandátumszámaival indul (106 + 93 = 199). |

Modellfeltevés az újraszámolásban: a közös jelöltek töredékszavazatai az elsőként megnevezett jelölő szervezet országos listáját illetik. Ezzel mind a hat évben a hivatalos országos kiosztás adódik; egyenlő megosztással 1998-ban egy mandátumnyi eltérés lenne.

A küszöb: a megnyitott törvényszöveg (2002-es állapot) 5 százalékot ír elő egy pártra, 10-et kétpárti, 15-öt három- vagy többpárti közös listára. Az 1990-ben érvényes küszöböt megnyitott forrásból nem sikerült megerősíteni. Az 1990-es eredményben a legkisebb mandátumhoz jutott lista 6,46, a legnagyobb mandátum nélküli 3,68 százalékot kapott, tehát bármely e két érték közötti küszöb ugyanazt a kiosztást adja.

## Évenként: mi van betöltve

Mind a hét évre igaz: az országos, megyei és (2010-ig) választókerületi szavazatok, a részvétel és a mandátumok hivatalosak; a kormányfő, a miniszterek, az államfő és a házelnök Wikidata-azonosítóval és hivatali kezdőnappal szerepel; a makroadatok a választást megelőző év Világbank-adatai.

| Kezdőpont | Kezdőnap | Választás (1. / 2. forduló) | Részvétel | Kormányfő (hivatalban) | Kormánypártok | Államfő | Házelnök | Valós képviselő a kezdőnapi világban |
|---|---|---|---|---|---|---|---|---|
| hu-1990-05 | 1990-05-24 | 1990-03-25 / nincs forrás | 65,09% | Antall József (1990-05-23) | MDF, FKGP, KDNP | Göncz Árpád (1990-05-02-től, a megbízatás vége a forrásban 1990-08-02) | Göncz Árpád | 383 / 386 |
| hu-1994-07 | 1994-07-16 | 1994-05-08 / 1994-05-29 | 68,92% | Horn Gyula (1994-07-15) | MSZP, SZDSZ | Göncz Árpád (1995-08-02-ig) | Gál Zoltán | 379 / 386 |
| hu-1998-07 | 1998-07-09 | 1998-05-10 / 1998-05-24 | 56,26% | Orbán Viktor (1998-07-08) | Fidesz, FKGP, MDF | Göncz Árpád (2000-08-03-ig) | Áder János | 383 / 386 |
| hu-2002-05 | 2002-05-28 | 2002-04-07 / 2002-04-21 | 70,53% | Medgyessy Péter (2002-05-27) | MSZP, SZDSZ | Mádl Ferenc (2005-08-04-ig) | Szili Katalin | 385 / 386 |
| hu-2006-06 | 2006-06-10 | 2006-04-09 / 2006-04-23 | 67,83% | Gyurcsány Ferenc (2004-09-29) | MSZP, SZDSZ | Sólyom László (2010-08-05-ig) | Szili Katalin | 386 / 386 |
| hu-2010-05 | 2010-05-30 | 2010-04-11 / 2010-04-25 | 64,38% | Orbán Viktor (2010-05-29) | Fidesz–KDNP | Sólyom László (2010-08-05-ig) | Schmitt Pál | 384 / 386 |
| hu-2014-06 | 2014-06-07 | 2014-04-06 | 61,73% | Orbán Viktor (2010-05-29) | Fidesz–KDNP | Áder János (2017-05-09-ig) | Kövér László | 198 / 199 (a meglévő adatbázisból) |

Mandátumok a kezdőnapon (a közös jelöltek és közös listák megosztása a körzet képviselőjének dokumentált kezdőnapi frakciója szerint; ahol ez becslés, ott jelölve):

| Év | Mandátumok |
|---|---|
| 1990 | MDF 165, SZDSZ 94, FKGP 44, MSZP 34, Fidesz 22, KDNP 21, Agrárszövetség 1, egyéb és független 5 |
| 1994 | MSZP 209, SZDSZ 69, MDF 38, FKGP 26, KDNP 22, Fidesz 20, Agrárszövetség 1, egyéb 1 |
| 1998 | Fidesz 149, MSZP 134, FKGP 48, SZDSZ 24, MDF 16, MIÉP 14, egyéb 1. A hivatalos összesítő a Fidesz–MDF közös jelöltek 50 mandátumát együtt közli; a két párt közötti megosztás a Wikidata frakcióadataiból származik, hivatalos forrással nincs ellenőrizve. |
| 2002 | MSZP 178, Fidesz 164 (becslés), MDF 23 (becslés), SZDSZ 20, egyéb 1. A Fidesz–MDF közös lista és a közös jelöltek 188 mandátumának megosztása a kezdőnapi frakciók szerinti becslés. |
| 2006 | MSZP 190, Fidesz–KDNP 164, SZDSZ 20, MDF 11, egyéb 1 |
| 2010 | Fidesz–KDNP 263, MSZP 59, Jobbik 47, LMP 16, egyéb 1 |
| 2014 | Fidesz–KDNP 133, MSZP 29 (becslés), Jobbik 23, LMP 5, egyéb 9 (becslés). A közös lista 38 mandátumából a DK, az Együtt, a PM és a Liberálisok képviselői a forrás szerint a kezdőnapon függetlenek: az „Egyéb” csoportban szerepelnek. |

Dokumentált pártelnökök a kezdőnapon (a többi párt élén kitalált szereplő áll): 1990: MSZP – Nyers Rezső. 1994: MSZP – Horn Gyula, Fidesz – Orbán Viktor. 1998: MSZP – Horn Gyula, Fidesz – Orbán Viktor. 2002: MSZP – Kovács László, Fidesz – Pokorni Zoltán. 2006: MSZP – Hiller István, Fidesz – Orbán Viktor. 2010: MSZP – Lendvai Ildikó, Fidesz – Orbán Viktor, Jobbik – Vona Gábor. 2014: a meglévő adatbázis szerint (MSZP, Fidesz, LMP, Jobbik).

Makroadatok (Világbank; a választást megelőző év):

| Év (adatév) | Növekedés | Infláció | Betéti kamat | Munkanélküliség | Központi adósság / GDP | Hiány / GDP | GDP (Mrd USD) | Ft/USD | Népesség |
|---|---|---|---|---|---|---|---|---|---|
| 1990 (1989) | 0,74% | 17,1% | 23,7% (1990) | 1,7% (1990) | 71,0% (1991) | 1,74% | 30,4 | 59,07 | 10 481 719 |
| 1994 (1993) | −0,58% | 22,5% | 15,0% | 12,1% | 85,8% | 8,44% | 40,3 | 91,93 | 10 357 523 |
| 1998 (1997) | 2,98% | 18,3% | 17,7% | 8,99% | 67,5% | 5,52% | 47,4 | 186,79 | 10 290 486 |
| 2002 (2001) | 4,06% | 9,14% | 8,98% | 5,67% | 59,9% | 4,11% | 53,8 | 286,49 | 10 187 576 |
| 2006 (2005) | 4,30% | 3,56% | 6,41% | 7,19% | 65,8% | 7,25% | 113,1 | 199,58 | 10 087 065 |
| 2010 (2009) | −6,74% | 4,21% | 8,14% | 10,03% | 82,0% | 4,37% | 130,8 | 202,34 | 10 022 650 |
| 2014 (2013) | 2,03% | 1,73% | 3,77% | 10,18% | 96,0% | 5,07% | 135,6 | 223,70 | 9 872 734 |

Becslés, illetve modellfeltevés a makroadatokban: 1990-nél három mutató a legközelebbi elérhető évből való (zárójelben). A jegybanki alapkamat nincs a forrásban, a betéti kamatláb helyettesíti. Az adósság, a bevétel és az egyenleg a központi kormányzatra vonatkozik, ami eltér a később használt kormányzati szektor szerinti mutatóktól. A munkanélküliség egyensúlyi szintjének 3 százalékos alsó korlátja modellfeltevés.

## A 2011 előtti választási rendszer a játékban (`hu89`)

Új választási fajta; a meglévő fajták eredménye nem változott. A szabályok a törvényszövegből:

- 386 mandátum: 176 egyéni választókerület, 152 területi listás hely húsz területi választókerületben (megyénként a törvény melléklete szerint), legalább 58 országos listás hely.
- Egyéni választókerület: az első forduló érvényes, ha a választók több mint fele szavazott, és eredményes, ha egy jelölt megszerzi az érvényes szavazatok több mint felét. A második fordulóban a legalább 15 százalékot elért, de legalább a három legtöbb szavazatot kapott jelölt indulhat; a legtöbb szavazat nyer.
- Területi lista: kvóta = érvényes szavazatok / (mandátumok + 1); maradékhely csak a kvóta kétharmadát meghaladó maradékra jár; a be nem töltött hely az országos listára kerül.
- Országos lista: d’Hondt-módszer a töredékszavazatokból (a vesztes egyéni jelöltek szavazatai és a területi listák fel nem használt szavazatai).
- Küszöb: 5 százalék, kétpárti közös listánál 10, három- vagy többpártinál 15.

Egyszerűsítések (modell):

1. A második forduló nem külön szavazás: a kiesett jelöltek szavazóinak 72 százaléka szavaz tovább a pártok közelsége szerint; a harmadik és további helyről induló jelöltek szavazóinak fele a két első jelölt egyikére szavaz át. A végeredményre ±0,8 százalékpont szórású véletlen eltérés rakódik.
2. Visszalépés: a harmadik vagy hátrébb álló jelölt visszalép, ha a pártja szoros viszonyban van a két első jelölt valamelyikének pártjával; szavazóinak 80 százaléka a szövetségesre szavaz. A „szoros viszony” kezdőértéke a dokumentált együttműködésekből származik (közös kormány a kezdőnapon, közös jelöltek vagy közös lista a legutóbbi választáson, közös kormány az előző betöltött kezdőnapon); az együttműködés ténye forrásból való, a hozzá rendelt szám modellérték.
3. Nincs modellezve: a közös jelöltállítás, a második forduló 25 százalékos érvényességi küszöbe, az érvénytelen első forduló utáni teljes újraindulás, a területi lista érvényességi feltétele, az időközi választás.
4. A töredékszavazat mindig az első forduló szavazata (érvénytelen első fordulónál is).
5. Független jelölt és az „Egyéb” gyűjtősor a szimulált választáson nem szerez egyéni mandátumot, és listás mandátumot sem kaphat.
6. Minden szimulált választáson 5 százalékos a küszöb. A választás napja a játék saját szabálya szerint a negyedik év áprilisának második vasárnapja; a két forduló eredménye egy napon születik meg.
7. A 176 körzet beosztása és választói létszáma a kezdőév hivatalos adata, a játék során nem változik.

Visszamérés: a kezdőnapi világban (amelynek körzetenkénti támogatottsága a hivatalos listás eredményre van hangolva) nyolc véletlen maggal újra lefuttatott választás átlaga a hivatalos mandátumszámokhoz képest. A játék szavazatmodellje kampányzajt is tartalmaz, ezért ez nem a kiosztó függvény, hanem a teljes játékmodell próbája.

| Év | Hivatalos → modell átlaga (eltérés) |
|---|---|
| 1990 | MDF 165 → 161,1 (−3,9); SZDSZ 94 → 89,6 (−4,4); FKGP 44 → 54,4 (+10,4); MSZP 34 → 31,4 (−2,6); Fidesz 22 → 24,0 (+2,0); KDNP 21 → 24,5 (+3,5); egyéb 5 → 0 |
| 1994 | MSZP 209 → 220,5 (+11,5); SZDSZ 69 → 68,9 (−0,1); MDF 38 → 33,6 (−4,4); FKGP 26 → 25,8; KDNP 22 → 18,1 (−3,9); Fidesz 20 → 19,1 |
| 1998 | MSZP 134 → 136,6 (+2,6); Fidesz 149 → 177,8 (+28,8); MDF 16 → 0 (−16); FKGP 48 → 41,4 (−6,6); SZDSZ 24 → 17,4 (−6,6); MIÉP 14 → 12,9. A Fidesz és az MDF együtt 165 → 177,8. |
| 2002 | MSZP 178 → 201,4 (+23,4); Fidesz 164 → 161,6; MDF 23 → 8,3 (−14,7); SZDSZ 20 → 14,8 (−5,2) |
| 2006 | MSZP 190 → 193,0; Fidesz–KDNP 164 → 172,5 (+8,5); SZDSZ 20 → 14,1 (−5,9); MDF 11 → 6,4 (−4,6) |
| 2010 | Fidesz–KDNP 263 → 264,6; MSZP 59 → 55,6; Jobbik 47 → 48,1; LMP 16 → 17,6 |

A legnagyobb eltérések oka: a közös jelöltek hiánya (az MDF 1998-ban és 2002-ben közös jelöltekkel szerzett egyéni mandátumot, a modellben önállóan nem nyer körzetet), a második forduló valós átszavazási és részvételi mintái (2002), valamint az, hogy a modellben a kis pártok és a függetlenek nem nyernek egyéni körzetet. A mandátumok összege mindig 386.

## Jogszabályváltozások a szimulációban

- 2011. évi CCIII. törvény: a 2011 előtti szabályokkal indult játékban a 2012. január 1-jén vagy utána tartott első országgyűlési választás már az új rendszerben zajlik (199 mandátum, 106 egyéni választókerület, 93 országos listás hely, egy forduló). A törvény elfogadásának napja (2011. december 23.) a játék meglévő, forrással ellátott ténylistájából való; az, hogy a váltás az első 2012 utáni választáson történik, modellszabály. A 106 körzet a mai (2024-es) beosztás; a pártok körzeti alapszintje a megyén belüli régi körzetek választókkal súlyozott átlaga (modell).
- Önkormányzati választás: a játék szabálya szerint először 2014 őszén van. Addig a helyi réteg „nincs adat” állapotban áll, és ezt az Önkormányzatok képernyő kiírja; korabeli települési eredmény nincs betöltve.
- Európai parlamenti választás csak akkor van, ha Magyarország a kezdőnapon már uniós tag (2006-os, 2010-es, 2014-es kezdőpont).
- A küszöb 1994 előtti értéke és a törvény 1994 és 2010 közötti kisebb módosításai nincsenek külön modellezve.

## Ami hiányzik vagy közelítés

Minden kezdőpontra:

- Helyi önkormányzatok: nincs korabeli adat betöltve.
- Külvilág: a mai országok a mai gazdasági adataikkal; a korabeli államok (például a Szovjetunió, Csehszlovákia, Jugoszlávia) és a korabeli gazdasági adatok nincsenek betöltve. A külföldi vezetők közül csak az szerepel névvel, akinek a hivatali ideje a kezdőnapra dokumentált.
- Nemzetközi szervezetek: külföldi országoknál csak az EU-, a NATO- és az eurótagság van betöltve a kezdőnap szerint; Magyarországnál az ENSZ, az Európa Tanács, a WTO, az OECD, a NATO, az EU és a schengeni övezet a dokumentált csatlakozási nappal. A többi szervezet tagsága a történelmi kezdőpontokon nem szerepel. Az EU-tagság 1993 előtt az Európai Közösségek tagságát jelenti. Az euró bevezetésénél a forrás egyes országoknál 1999-et, másoknál 2002-t ad meg.
- Magyarország NATO- és EU-csatlakozása a szimulációban nem történik meg: nincs rá mechanika.
- A megyék gazdasági és népességszerkezeti mutatói mai KSH-adatok; a megyék népessége a korabeli választói létszám arányában osztja fel az ország népességét.
- Pártelnökök: csak a napra pontosan dokumentáltak valósak; a többi párt élén kitalált szereplő áll (a valós képviselők mellettük, a saját dokumentált tisztségükkel szerepelnek). A pártok alapítási éve több kisebb pártnál nincs a forrásban.
- Jegybankelnök, legfőbb ügyész, az Alkotmánybíróság és az Állami Számvevőszék elnöke: ahol a kezdőnapra nincs a forrásban, kitalált szereplő áll a helyén (évenként az adatfájl `missing` mezője sorolja fel).
- A játék tárcái nem egyeznek a korabeli minisztériumokkal: a miniszterek a legközelebbi tárcához kerülnek (modell-megfeleltetés, a korabeli megnevezés a kormányképernyőn látszik). Amelyik tárcához nincs dokumentált miniszter, ott párton kívüli kitalált szereplő áll.
- A pártok város–vidék mutatója a körzeti listás eredményekből számított modellparaméter; a pártoknak nincs betöltött ideológiai helyzete.

Csak az 1990–2010-es kezdőpontokra:

- Az alkotmányos szabályok (az államfő választása és vétója, a kormányfő megválasztása, a bizalmatlansági indítvány, az alkotmánymódosítás) a mai modulból átvett modellfeltevések; a korabeli alkotmányszöveggel nincsenek ellenőrizve.
- A 176 körzet határai nincsenek betöltve: a térkép a mai körzethatárokat rajzolja, mindegyiken a hozzá legközelebbi korabeli körzet eredményével.
- Korabeli portré nincs; akinek a mai adatbázisban van képe, annál mai fénykép jelenik meg.
- A kezdőnapi országos támogatottság a körzetenkénti hivatalos listás arányokból a modell részvételi súlyaival összegzett érték, ezért pártonként néhány tized százalékponttal eltér a hivatalos országos listás eredménytől (a legnagyobb mért eltérés 0,44 százalékpont: SZDSZ, 1990). A kezdőnapi választási jegyzőkönyv (Választások képernyő) a hivatalos számokat mutatja.
- 1998: Hajdú-Bihar és Szabolcs-Szatmár-Bereg megyében az első forduló érvénytelen volt, a hivatalos listás eredmény ott a második fordulóé. Ehhez körzeti bontás nincs az archívumban, ezért e két megye körzeti kiinduló arányai az első fordulós körzeti arányoknak a megyei hivatalos eredményhez igazított változatai (becslés).
- 1990: a második forduló napja nincs a megnyitott forrásokban. A KDNP azért szerepel kormánypártként, mert Surján László miniszter a forrás szerint 1990-09-11-től a párt frakciójának tagja (következtetés). 1990-ben az érvényes küszöb értéke nincs megerősítve.
- A képviselői helyek közül néhányhoz a forrás nem ad a kezdőnapra érvényes megbízatást (évenként 0–7 hely): ezeken „nincs adat” áll, kitalált képviselő nem kerül a helyükre.

Csak a 2014-es kezdőpontra:

- A körzetenkénti kiinduló támogatottság megyei szintről becsült, ezért a kezdőnapi országos támogatottság pártonként legfeljebb 1,2 százalékponttal eltér a hivatalos listás aránytól; az archívum listás állománya a nemzetiségi listák szavazatait nem tartalmazza, ezért a listás arányok a pártlistákra leadott szavazatok arányai.
- A törvényszöveget ebben az adatépítésben nem lehetett megnyitni; a 106 + 93 mandátumot a hivatalos összesítő igazolja, a kiosztás a játék meglévő szabálykészlete.

Ismert korlátok a felületen (a történelmi kezdőpontok saját fájljain kívül eső képernyők):

- A választási naptár 2004 előtti játékban is mutat európai parlamenti választást, és megnyílik hozzá a kampány; a választás maga nem zajlik le.
- A Saját ország → Modul fül a mai magyar modul állapotát írja le, nem a történelmi kezdőpontét; az Intézmények fülön a választási rendszer megnevezése üres.
- A politikusok „Pálya” füle a kezdőnap utáni dokumentált tisztségeket is felsorolja, és a mai adatbázisban is szereplő személyeknél a korabeli megbízatások egy része hiányzik a listából.
- Egyes feliratok mai szóhasználatúak (például „vármegye”), és a külvilág képernyői mai országokat mutatnak.
- A játék közben létrejövő kitalált szereplő kaphat olyan nevet, amilyet egy valós személy is visel; a kezdőnapon ezt a program kiszűri, később nem.

## Tesztek

`node --test --test-reporter=dot tests/history.test.ts` – kilenc teszt: a hét adatfájl forrásai és készültségi jelölése; a területi és az országos listás mandátumok egyezése a hivatalos összesítővel mind a hat 2011 előtti évben (az egyéni ág 1998-tól teljes egyezéssel); a kiosztó függvény határesetei; a kezdőnapi világ korhűsége (pártok, mandátumok, kormány, tagságok, későbbi párt hiánya); valós személy csak a dokumentált tisztségében és annak idején szerepel; mind a hét kezdőpont lefut négy évet épeszű mutatókkal; a 2011-es reform átváltása; ugyanaz a mag ugyanazt a világot adja, a mentés visszatöltve ugyanúgy folytatódik, a meglévő négy kezdőpont érintetlen; játékosként is elindul.

Felügyelet nélküli tízéves futás mind a hét kezdőpontról, két-két maggal: összeomlás nélkül, a növekedés −6,7 és 5,3 százalék, az infláció 0,8 és 22,5 százalék, a munkanélküliség 1,7 és 15,5 százalék, az adósság 58,6 és 98,2 százalék között maradt (a szélső értékek részben a kezdőnapi, dokumentált adatok).
