# Teszteredmények

2026. december 28. Környezet: Linux, Node.js 22, Chromium **szoftveres** WebGL-lel. A táblázatok a repóban lévő parancsokkal megismételhetők.

## Automatikus tesztek

`npm test`: 244 teszt 27 fájlban, mind sikeres. `npm run check`: nincs típushiba. (A táblázat első tizenhat sora a korábbi szakaszok tesztjeit írja le; a második szakasz új tesztjei alatta állnak.)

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
| Élő politikai világ (8) | megüresedő mandátum és időközi választás a szabály szerinti napon; listás hely a pártnál marad; a krónika minden pártváltozást rögzít; mentés és visszajátszás közben is azonos |
| Hosszú próbajáték (4) | 10, 25 és 50 éves játék: a mutatók korlátok között maradnak, nincs választási hurok, nincs tartósan kormány nélküli állapot, a pártrendszer átrendeződik, a hírcímek nem ismétlődnek |
| Helyi és országos pálya (11) | a teljes út a helyi képviselőtől a miniszterelnökig; jelöltség, összeférhetetlenség, államtitkári és miniszteri felkérés, lemondás |
| Helyi élet (9) | helyi kampány, testületi ülés és szavazás, helyi koalíció, éves költségvetés, időközi helyi választás tízéves futásban |
| Országszabályok (8 teszt, 34 eset) | mind a tizennégy ország tizenkét éves játéka: a választások a szabály szerinti napokon, saját intézménynevekkel, magyar szabályok nélkül; archívum és felsőház |
| Történelmi kezdőpontok (9) | a hét kezdőpont hivatalos listás mandátumai a szavazatokból újraszámolva; korabeli kormány és képviselők; a régi választási rendszer |
| Elemző üzemmód (17) | hivatalos adatokból a kihirdetett eredmény; Monte-Carlo-futások ismételhetősége; visszamérés; a játék állapotától való függetlenség |
| Stúdiókiadás (10) | minden műsor ugyanabban a formátumban; valós személy nem szólal meg; a fiktív változatban egyetlen valós név vagy pártnév sem marad, a számok változatlanok |
| Illesztések (6) | kitalált szereplő nem kap ismert valós nevet (30 ezer generált név és egy húszéves játék); történelmi világban a fiktív kiadás nem tartalmaz korabeli nevet; EP-választás csak uniós tagországban; ellenséges pártok nem egyesülnek; a területi szórás ötven éven át megmarad; a kormányfőválasztáson nincs hiányzó |
| Nemzetközi kapcsolatok (22) | a minősített többség és az egyhangúság szabályai számpéldákon (55% és 65%, négytagú blokkoló kisebbség, a tartózkodás hatása); a kiinduló állapot csak dokumentált tételekből áll, mindegyikhez van forrás, a krónika üres; Koszovó ügyében az öt el nem ismerő tagállam nemmel szavaz; a csúcsnaptár a dokumentált házigazdákat és napokat követi, 2027-ben nincs NATO-csúcs; a szankció visszafogja, a feloldás lassan helyreállítja a kétoldalú kereskedelmet; energiaexportőr elleni szankció árat emel; egyetlen vétó elég az uniós rendszer lejártához; a játékos szankciót csak kiváltó okkal kezdeményezhet, uniós tagként a Tanács dönt, kívülállóként nemzeti rendszer lép életbe; a kormányfő vétója megakasztja az egyhangú döntést és rontja a viszonyt; a játszott ország vitájáról a kormány két körben dönt; a vita három fokozata és lezárása; uniós tagállam kereskedelmi vitája a többi tagállamot is érinti; az államcsőd átterjed a partnerekre és a sérülékeny országokra; a vándorlásban a világ népessége nem változik, a befogadás korlátja érvényesül; háború után ENSZ-szavazás és szankció következik; azonos mag azonos történetet ad, mentésből folytatva is; két egyidejű játszma nem hat egymásra; a régi mentés és két történelmi kezdőpont betölthető; a 2002-es kezdőponton a tíz 2004-es belépő tárgyaló országként indul (becsült, bizonytalanként jelölt állapot), és nyolc év alatt lezajlik a nagy bővítés; négy szimulált év egyetlen nemzetközi szövegében sincs valós személy neve |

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

## Hosszú távú próbajátékok az egyesített motoron (10, 25 és 50 év)

`npm run longrun -- <ország> <évek> <magok száma> [forgatókönyv]`, játékos nélkül. A program minden játékban havonta ellenőrzi a világ szerkezetét (minden hivatkozás élő szereplőre és pártra mutat, a mandátumok száma a hatályos szabály szerinti), a fő mutatók korlátait, és hibakóddal áll le, ha egy szabály sérül. Összesen 98 játék futott: 24 a mai Magyarországról (8–8 mag 10, 25 és 50 évre), 26 a többi magyar kezdőpontról, 48 a tizennégy külföldi országról. **Hibás játék nem volt.** A 98 játékban nagyjából 700 parlamenti választás zajlott; egyik játékban sem volt három választás egy éven belül, és a leghosszabb idő működő kormány nélkül 130 nap volt.

A növekedés, az infláció és a hiány éves érték százalékban, az adósság és a hiány a GDP arányában; a tartományok a játékok szélső értékei.

| Kezdőpont | Játék | Győztesváltás | Leghosszabb győzelmi sor | Kormányok | A kezdő pártok mandátumaránya a végén | Új párt adott kormányfőt | Pártok a végén / összesen | Növekedés | Infláció | Adósság | Hiány | Eltérő hírcím | Leghosszabb idő működő kormány nélkül (nap) | Legtöbb választás egy évben |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Magyarország, 2026. december (10 év) | 8 | 5/8 | 2 | 3–4 | 85–99% | 0/8 | 3–8 / 10 | −3,3 … 6,6 | 1,0 … 7,9 | 71,5–82,2 | 0,7 … 6,7 | 86% | 31 | 1 |
| Magyarország, 2026. december (25 év) | 8 | 31/40 | 2 | 7–9 | 34–89% | 5/8 | 5–10 / 17 | −3,3 … 6,6 | 0,9 … 8,2 | 62,9–82,2 | 0,7 … 7,2 | 93% | 32 | 1 |
| Magyarország, 2026. december (50 év) | 8 | 68/89 | 4 | 14–19 | 27–74% | 7/8 | 8–11 / 23 | −3,3 … 6,7 | 0,4 … 8,2 | 57,4–82,2 | 0,7 … 11,9 | 88% | 130 | 2 |
| Magyarország, 1990 (25 év) | 2 | 10/10 | 1 | 7–8 | 34–69% | 2/2 | 10–11 / 17 | −1,3 … 7,6 | 1,0 … 17,1 | 59,2–77,1 | 1,7 … 8,8 | 88% | 32 | 1 |
| Magyarország, 1990 (50 év) | 2 | 21/22 | 2 | 16–16 | 17–30% | 2/2 | 11–11 / 22 | −1,8 … 7,6 | 1,0 … 17,1 | 56,3–77,1 | 1,7 … 8,8 | 89% | 32 | 1 |
| Magyarország, 1994 (25 év) | 2 | 9/10 | 2 | 8–9 | 75–77% | 1/2 | 8–9 / 18 | −4,6 … 6,3 | 0,8 … 22,5 | 66,9–88,5 | 2,2 … 13,2 | 87% | 30 | 1 |
| Magyarország, 1998 (25 év) | 2 | 10/10 | 1 | 8–8 | 59–67% | 0/2 | 8–9 / 17 | −3,0 … 4,8 | 1,0 … 18,3 | 59,5–73,8 | 3,1 … 7,0 | 93% | 29 | 1 |
| Magyarország, 2002 (25 év) | 2 | 10/10 | 1 | 7–7 | 17–31% | 2/2 | 9–11 / 18 | −1,5 … 5,7 | 1,5 … 9,1 | 57,7–67,3 | 2,4 … 6,5 | 89% | 32 | 1 |
| Magyarország, 2006 (25 év) | 2 | 10/10 | 1 | 7–7 | 73–78% | 0/2 | 8–9 / 14 | −1,8 … 4,7 | 1,4 … 8,0 | 65,0–78,8 | 1,8 … 7,5 | 93% | 31 | 1 |
| Magyarország, 2010 (25 év) | 2 | 6/10 | 3 | 7–8 | 59–89% | 2/2 | 9–9 / 14 | −6,7 … 5,1 | 1,7 … 6,8 | 63,9–83,3 | 0,9 … 6,6 | 94% | 32 | 1 |
| Magyarország, 2014 (25 év) | 2 | 7/10 | 3 | 8–9 | 65–93% | 1/2 | 8–11 / 12 | −3,0 … 6,6 | 1,1 … 7,3 | 74,0–99,0 | 1,8 … 10,1 | 93% | 32 | 1 |
| Magyarország, 2018 (25 év) | 2 | 4/10 | 6 | 7–10 | 22–72% | 2/2 | 6–8 / 13 | −1,4 … 6,7 | 1,2 … 7,2 | 61,2–74,6 | 0,8 … 7,5 | 92% | 32 | 1 |
| Magyarország, 2022 (25 év) | 4 | 9/20 | 4 | 7–8 | 72–94% | 0/4 | 8–10 / 19 | −1,8 … 6,0 | 1,6 … 10,7 | 64,1–76,6 | 1,3 … 8,1 | 93% | 30 | 1 |
| Magyarország, 2026. január (25 év) | 2 | 7/13 | 4 | 8–9 | 11–86% | 1/2 | 7–8 / 17 | −2,1 … 5,5 | 1,5 … 8,2 | 65,6–78,3 | 1,7 … 6,4 | 94% | 124 | 2 |
| Egyesült Államok (25 év) | 3 | 8/33 | 9 | 7–7 | 100–100% | 0/3 | 2–2 / 4 | −2,1 … 6,5 | −0,1 … 5,2 | 107,9–131,7 | 2,2 … 10,6 | 85% | 0 | 1 |
| Egyesült Államok (50 év) | 2 | 13/48 | 9 | 13–13 | 100–100% | 0/2 | 2–2 / 6 | −0,6 … 7,1 | −0,1 … 5,4 | 98,0–142,1 | 2,6 … 10,5 | 87% | 0 | 1 |
| Egyesült Királyság (25 év) | 3 | 7/12 | 4 | 6–11 | 51–98% | 1/3 | 9–11 / 17 | −1,3 … 5,8 | 0,4 … 5,0 | 90,8–140,8 | 1,1 … 12,1 | 89% | 43 | 1 |
| Egyesült Királyság (50 év) | 2 | 9/18 | 9 | 14–20 | 61–84% | 1/2 | 11–11 / 19 | −2,3 … 8,8 | 0,2 … 6,0 | 90,8–140,8 | 1,2 … 13,8 | 85% | 43 | 1 |
| Németország (25 év) | 3 | 11/15 | 3 | 7–8 | 67–87% | 0/3 | 9–11 / 14 | −1,2 … 5,3 | 0,6 … 6,3 | 62,5–89,9 | 1,7 … 8,5 | 89% | 26 | 1 |
| Németország (50 év) | 2 | 18/22 | 3 | 13–16 | 60–62% | 0/2 | 8–10 / 19 | −1,2 … 5,3 | −0,0 … 6,3 | 63,2–105,3 | 1,6 … 8,1 | 92% | 30 | 1 |
| Franciaország (25 év) | 3 | 10/13 | 4 | 6–8 | 95–100% | 0/3 | 5–9 / 12 | −1,0 … 5,3 | 0,6 … 5,5 | 72,3–101,5 | 1,6 … 6,1 | 89% | 46 | 1 |
| Franciaország (50 év) | 2 | 15/18 | 4 | 11–13 | 67–80% | 0/2 | 9–10 / 20 | −2,4 … 5,8 | 0,7 … 5,1 | 69,2–101,5 | 1,4 … 12,3 | 89% | 46 | 1 |
| Olaszország (25 év) | 3 | 5/12 | 5 | 6–6 | 100–100% | 0/3 | 5–7 / 10 | −1,0 … 4,9 | 1,0 … 5,3 | 81,1–136,1 | 1,1 … 7,4 | 89% | 30 | 1 |
| Spanyolország (25 év) | 3 | 10/15 | 2 | 14–15 | 100–100% | 0/3 | 5–6 / 9 | −0,8 … 5,8 | 0,7 … 6,1 | 77,2–110,3 | 0,8 … 7,5 | 86% | 75 | 1 |
| Lengyelország (25 év) | 3 | 7/18 | 6 | 8–10 | 94–100% | 0/3 | 5–7 / 9 | −0,5 … 4,6 | −0,7 … 5,5 | 50,6–87,1 | 1,7 … 6,5 | 89% | 32 | 1 |
| Ausztria (25 év) | 3 | 9/12 | 3 | 7–8 | 77–100% | 0/3 | 8–10 / 13 | −1,3 … 4,9 | 0,7 … 7,9 | 69,4–84,9 | 0,9 … 6,6 | 88% | 24 | 1 |
| Románia (25 év) | 3 | 10/15 | 3 | 8–9 | 64–93% | 0/3 | 8–9 / 14 | −0,1 … 6,7 | 0,4 … 7,2 | 50,9–116,7 | 2,5 … 13,9 | 88% | 36 | 1 |
| Szlovákia (25 év) | 3 | 15/18 | 2 | 9–9 | 51–86% | 1/3 | 10–11 / 15 | −0,6 … 6,0 | 0,2 … 7,3 | 60,6–83,2 | 1,4 … 8,2 | 88% | 28 | 1 |
| Csehország (25 év) | 3 | 8/15 | 5 | 7–8 | 91–95% | 0/3 | 6–7 / 13 | −1,3 … 6,1 | 0,1 … 6,9 | 36,8–94,1 | 2,0 … 9,2 | 89% | 32 | 1 |
| Kanada (25 év) | 3 | 10/18 | 3 | 8–11 | 99–100% | 0/3 | 4–4 / 8 | 0,1 … 5,6 | 0,4 … 6,1 | 53,9–72,0 | −0,8 … 6,1 | 86% | 43 | 1 |
| Japán (25 év) | 3 | 1/15 | 6 | 7–7 | 100–100% | 0/3 | 5–6 / 9 | −1,2 … 4,0 | 0,3 … 5,4 | 112,1–215,9 | 0,3 … 7,4 | 85% | 56 | 1 |
| Ausztrália (25 év) | 3 | 13/21 | 3 | 9–10 | 82–100% | 0/3 | 7–11 / 12 | 0,5 … 4,9 | −0,5 … 5,3 | 55,7–69,9 | 1,2 … 5,9 | 90% | 13 | 1 |

**Amit a futások megmutattak, és amit ezután javítottam** (a táblázat már a javított állapotot mutatja):

- **Elolvadó területi különbségek.** A körzetek közti eltérés 26 éves időállandóval a nullához tartott, ezért többségi rendszerben évtizedek múltán a győztes minden körzetet elvitt: az Egyesült Államokban 2064 és 2070 között 53–61 százaléknyi szavazat a helyek 97–100 százalékát adta. A területi mintázat most átalakul, de a szórása megmarad; ugyanabban a játékban 57 százalék szavazat 69–71 százalék mandátumot ad.
- **Bebetonozott kezdő erőviszony.** A 2022-es kezdőponton a kormánypárt mindkét vizsgált játékban hat választást nyert egymás után (0 győztesváltás 10 választásból). Okai: a kopás a hivatalban lévő kabinet beiktatásától számolt, nem a 2010 óta tartó kormányzástól; a kezdőnapi támogatottság örökre beépítve maradt; a széttagolt ellenzék pártjai nem fogtak össze. A javítás után négy játékban 20 választásból 9 győztesváltás volt.
- **Választási hurok.** Ritkán három választás követte egymást egy éven belül, és 300 napig nem volt működő kormány. Az ok: a kormányfőválasztáson is voltak véletlen hiányzók, ezért az egy-két fős többségű koalíció jelöltje rendre nem kapta meg a szükséges többséget. Ezeken a szavazásokon most minden képviselő jelen van, és a megismételt választás után a pártok eltűrik a legnagyobb párt kisebbségi kormányát.
- **Két könyvelési hiba:** pártegyesülés után egy még függő javaslat szavazási nyilvántartása a megszűnt pártra hivatkozott; ha a választás után nem alakult kormány, az archívum bejegyzése üresen maradt.

**Ami gyenge maradt:**

- Az Egyesült Királyságban a győztes mandátumaránya széttagolt mezőnyben túl nagy (35 százalék szavazatból a helyek 93 százaléka; a valóságban 2024-ben 34 százalékból 63 százalék lett). A kisebb pártoknak a modellben nincs elég erős területi bázisuk.
- Japánban a kormánypárt 15 választásból 14-et megnyert, az Egyesült Államokban egy párt akár kilenc képviselőházi választást is nyer egymás után. Ezek nem lehetetlenek, de egyhangúak.
- A pártoknak nincs világnézeti tengelyük: az összefogást a szavazótábor összetétele, a programvállalások és a pártok viszonya dönti el, ezért előfordulhat a valóságban valószínűtlen páros.
- A történelmi kezdőpontokon a külföldi világ a mai; a futások ezért csak a magyar belpolitika alakulását mérik.
- A játékok száma kezdőpontonként 2–8: ez hibakeresésre elég, eloszlások pontos becslésére nem.

### Böngészős ellenőrzés az egyesített builden

1440 × 900-as és 390 × 800-as nézetben, szoftveres megjelenítéssel, oldalhiba nélkül: a mai magyar játék négy év után (Világ, Ország, Parlament, Kormány, Választási naptár, Idővonal, Archívum, Modulok, Politikusok, Tévé, Önkormányzatok, Stúdiókiadás), az Egyesült Államok három év után, az 1998-as kezdőpont két év után (a Modulok fül „Történelmi kezdőpont” szakaszával és egy korabeli politikus adatlapjával), valamint az Elemző üzemmód mind a hat füle. Vízszintes túlcsordulás egyik nézetben sem volt.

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
- **Az Unreal-oldali műsorok.** Az új műsorok stúdiókiadását (formátum, két névváltozat) itt teszt ellenőrzi, de a lejátszásuk az Unreal-stúdióban nem készült el: a felhasználó gépe ebben a szakaszban nem volt csatlakoztatva.
- **A helyi és a külföldi szabályok egy része.** A jogszabálytár innen nem volt elérhető; amit nem tudtam jogszabályszövegből igazolni, azt a HELYI_ES_ORSZAGOS_PALYA.md és az ORSZAGMODULOK.md „modell” vagy „nem igazolt” jelöléssel sorolja fel.
- **Játék közbeni kézi próba.** Az új felületeket böngészőben megnyitottam és képernyőképen megnéztem; hosszabb, kézzel vezetett játszmát (például egy teljes helyi pályát a felületen végigkattintva) nem játszottam le, azt a tesztek a parancsokon keresztül járják végig.
- **Képsebesség valódi videokártyán.** A környezetben csak szoftveres megjelenítés van; a minőségválasztó automatika éles gépen nem volt kipróbálva.
- **Valódi telefon és Safari.** Mobilon csak emulált nézetet láttam.
- **A beszédhang minősége.** A hullámformát mérésekkel ellenőriztem, meghallgatni nem tudtam.
- **Éles nyelvi modell.** A hálózati hívás utánzott válaszokkal tesztelt.
