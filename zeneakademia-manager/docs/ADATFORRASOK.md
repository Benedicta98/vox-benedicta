# Adatforrások – Zeneakadémia Manager

Ez a dokumentum a játék **kiegészítő, Wikidata-alapú** adatbázisát írja le: honnan származik, mit tartalmaz, mit nem, és hogyan építhető újra.

> **A dokumentált adatok elsődleges rétege a többforrású kutatás** (hivatalos intézményi lapok és dokumentumok, nyilvántartások, sajtó, lexikon; minden adat forrással, lekérési nappal, érvényességi időszakkal és szó szerinti idézettel). Ezt a [KUTATAS.md](KUTATAS.md) és a [kutatas/lefedettseg.md](kutatas/lefedettseg.md) írja le. A játék a forrásrangsor szerint dolgozik: hivatalos forrás → több független forrás → egy forrás → az itt leírt kézi sorok → Wikidata. Ahol a kutatási rétegnek és a Wikidatának ugyanarról a tényről van sora, a kutatott sor érvényes.

A dokumentált adat és a játék által generált tartalom külön él. A `data/` könyvtár alábbi fájljai kizárólag dokumentált tényt tartalmaznak (`"status": "dokumentált"`): személyiségjegy, képességérték, értékelés, játékmechanikai szám nincs bennük. Ezeket a szimuláció állítja elő, és nem tényként kezeli.

Lekérdezés napja: **2026-12-29**.

## 1. Források

| Forrás | Mit ad | Licenc |
|---|---|---|
| Többforrású kutatás (`data/research/`) | vezetők, tisztségviselők, szervezeti egységek, létszámok, oktatók, képzések, módszerek, történet, partnerek mind a tizenhat intézményről | a források a sajátjuk; a tárolóban az adat, a forrás adatai és rövid idézet van (lásd [KUTATAS.md](KUTATAS.md)) |
| [Wikidata](https://www.wikidata.org/) SPARQL-végpontja (`query.wikidata.org`) | az e dokumentumban leírt személyi és intézményi törzsadatok (születési adat, tanulmányok, munkahelyek, díjak, tanár–tanítvány kapcsolatok) | CC0 1.0 (közkincs) |
| Kézi sorok (`MANUAL` tábla a `tools/data/people.mjs` fájlban) | a Liszt Ferenc Zeneművészeti Egyetem vezetői 1875-től, mert a Wikidata csak egyetlen rektori állítást tartalmaz | a magyar Wikipédia „Liszt Ferenc Zeneművészeti Egyetem” szócikkének „Igazgatók, főigazgatók és rektorok” listája (CC BY-SA 4.0), lekérdezve 2026-12-29 (lásd 6. pont) |

A Wikidata-alapú folyamat (`npm run data`) a Wikipédia szövegét gépi úton nem használja; egyetlen helyen kézzel vettünk át belőle adatot: a Zeneakadémia vezetőinek névsorát és évszámait a magyar szócikk listájából (6. pont), forrásmegjelöléssel. A Wikidata adatai CC0 alatt állnak, forrásmegjelölés nélkül is felhasználhatók; a fájlok fejléce ennek ellenére megnevezi a forrást és a lekérdezés napját.

**Nem nyilvános hallgatói adatot a folyamat nem gyűjt.** Csak az szerepel, akinek nyilvános Wikidata-eleme van; hallgatói névsor, tanulmányi nyilvántartás vagy más zárt forrás nem kerül be. A hiányzó szereplőket a játék generált karakterekkel pótolja.

## 2. Fájlok és darabszámok

| Fájl | Tartalom | Méret | Személy | Tanulmány (`edu`) | Munkahely (`emp`) | Tisztség (`pos`) | Díj (`awd`) | Tanár–tanítvány (`stu`) |
|---|---|---|---|---|---|---|---|---|
| `data/people/lfze.json` | mindenki, akit a Wikidata a Liszt Ferenc Zeneművészeti Egyetemhez (Q847099) köt, és az intézmény kézi sorokkal pótolt vezetői | 510 909 bájt | 1484 | 2225 | 482 | 82 | 1735 | 993 |
| `data/people/intl.json` | a tizenöt külföldi intézmény tanárai, legismertebb növendékei és vezetői | 1 077 619 bájt | 5006 | 3250 | 3740 | 49 | 4059 | 1813 |
| `data/inst/institutions.json` | a tizenhat intézmény törzsadatai | 5 735 bájt | – | – | – | – | – | – |

A két személyi fájl nem fed át: aki az `lfze.json`-ban szerepel, az `intl.json`-ban nem ismétlődik (külföldi tanulmányai és munkahelyei az `lfze.json`-beli soraiban vannak).

### A Liszt Ferenc Zeneművészeti Egyetem köre (`lfze.json`)

- 1484 személy: 1436 főnél van „itt tanult” (P69), 146 főnél „itt dolgozott” (P108) állítás, 102 főnél mindkettő; négy személy (Ujfalussy József, Mihalovich Ödön, Kutnyánszky Csaba, Farkas Gábor) csak a kézi vezetői sor révén szerepel, közülük Farkas Gábornak nincs azonosítható Wikidata-eleme (`nowd`).
- Születési dátum 1451 főnél van (1365 napra pontos), halálozási 895 főnél; nem: 1026 férfi, 458 nő.
- Tanulmánysor összesen 2225, ebből keltezett (van kezdő vagy záró dátuma) 1570, keltezetlen 655. Az egyetemre mutató tanulmánysor 1469: keltezett 1096, keltezetlen 373. Fokozat vagy szak megjelölése 215 soron van.
- Munkahelysor összesen 482, ebből keltezett 191, keltezetlen 291. Az egyetemre mutató munkahelysor 147: keltezett 39, **keltezetlen 108**. Szerepkör 15 soron van.
- Tisztségsor 82, ebből 19 kézi (az egyetem vezetői) és 1 a Wikidata rektori állítása, amelynek a záró éve kézi forrásból való.
- Díj 1735 (1656 évszámmal), 630 személynél.
- Tanár–tanítvány kapcsolat 993, 449 személynél: 701 kapcsolat a fájlban szereplő tanárra mutat, 292 a fájlon kívülire (ők az `others` táblában vannak: 215 fő).
- Tagság 223, hivatkozott szervezet (`orgs`) 370.
- Szakkód nélküli személy 50 (színészek, rendezők, orvosok, illetve csak „zenész” megjelölésűek); ők a fájlban maradnak, `"maj": []` értékkel.

### Intézményenkénti számok

A „Wikidata” oszlop az intézményhez kötött emberek száma a Wikidatában; a többi oszlop azt mutatja, hogy a két személyi fájlban együtt hány személynek, illetve sornak van köze az intézményhez.

| id | Wikidata-elem | Alapítás | Wikidata: tanult / dolgozott | Fájlokban: személy (tanult / dolgozott) | Tanulmánysor (keltezett) | Munkahelysor (keltezett) |
|---|---|---|---|---|---|---|
| `lfze` | Q847099 | 1875 | 1436 / 146 | 1480 (1436 / 146) | 1469 (1096) | 147 (39) |
| `mdw` | Q686522 | 1817 | 1063 / 355 | 469 (257 / 317) | 258 (33) | 318 (18) |
| `moz` | Q871369 | 1841 | 267 / 167 | 249 (124 / 138) | 124 (10) | 138 (8) |
| `ram` | Q1144673 | 1822 | 856 / 326 | 431 (205 / 326) | 205 (7) | 326 (10) |
| `rcm` | Q304985 | 1882 | 795 / 209 | 344 (214 / 209) | 214 (15) | 211 (25) |
| `juil` | Q503246 | 1905 | 1790 / 368 | 483 (255 / 332) | 257 (22) | 332 (27) |
| `curtis` | Q60450 | 1924 | 386 / 86 | 202 (141 / 86) | 141 (7) | 86 (8) |
| `cnsmdp` | Q463055 (+ Q2994538) | 1795 | 2606 / 681 | 806 (598 / 670) | 598 (36) | 693 (96) |
| `mosc` | Q215539 | 1866 | 1860 / 586 | 650 (439 / 555) | 440 (63) | 558 (55) |
| `hmt` | Q312578 | 1843 | 1842 / 306 | 428 (241 / 283) | 242 (185) | 283 (118) |
| `udk` | Q55038 | 1696 | 673 / 555 | 346 (126 / 231) | 126 (14) | 231 (13) |
| `siba` | Q518851 | 1882 | 398 / 33 | 145 (122 / 33) | 125 (27) | 33 (8) |
| `chopin` | Q1340262 | 1810 | 553 / 287 | 383 (191 / 287) | 193 (26) | 289 (20) |
| `hamu` | Q12020877 (+ Q414221) | 1945 | 299 / 34 | 135 (117 / 33) | 118 (7) | 33 (3) |
| `nec` | Q1347162 | 1867 | 464 / 172 | 286 (132 / 172) | 132 (5) | 172 (6) |
| `geidai` | Q1153515 | 1949 | 1945 / 132 | 165 (141 / 53) | 141 (5) | 53 (4) |

A nemzetközi fájl (`intl.json`) egészében: tanulmánysor 3250 (keltezett 420), munkahelysor 3740 (keltezett 418), díj 4059 (1739 évszámmal), tanár–tanítvány kapcsolat 1813 (1074 személynél).

## 3. Felhasznált Wikidata-tulajdonságok

| Mire | Tulajdonság |
|---|---|
| Kiválasztás | P31 = Q5 (ember); P69 (tanulmányok helye), P108 (munkáltató) |
| Név | címke magyarul, ennek híján angolul, majd többnyelvű (`mul`), végül más latin betűs nyelven |
| Születés, halál | P569, P570 a dátum pontosságával (napra pontos: `éééé-hh-nn`; évre vagy hónapra pontos: `éééé`; ennél durvább kimarad) |
| Nem | P21 |
| Ismertség | a kapcsolódó wikiszócikkek száma (`wikibase:sitelinks`) |
| Foglalkozás, hangszer | P106, P1303 – ezekből készül a `maj` szakkód és az `occ` lista |
| Műfaj, tagság | P136, P463 |
| Tanulmány | P69, minősítők: P580 (kezdet), P582 (vég), P585 (időpont), P512 (fokozat), P812 (szak) |
| Munkahely | P108, minősítők: P580, P582, P585, szerepkör: P39, P794 vagy P2868 |
| Tisztség | P39, minősítők: P580, P582; a szervezet: P642, P108, P1001 vagy P2389 |
| Intézményvezető | az intézmény elemén: P1075 (rektor), P1037 (vezető/igazgató), P488 (elnök), P580 és P582 minősítővel |
| Díj | P166, minősítő: P585 (év) |
| Tanár–tanítvány | P1066 (tanára) a személyen és fordítva P802 (tanítványa) a tanáron |
| Intézmény | címke; P571 (alapítás, a legkorábbi év); P625 (koordináta); P856 (honlap); P2196 (hallgatói létszám) és P1128 (alkalmazottak száma), a legfrissebb keltezett érték (P585); P131, P159, P276 (a város ellenőrzéséhez) |
| Csak rendezéshez | az elem magyar és angol leírása (`schema:description`) – a szakkódok sorrendjét segíti, a fájlokba nem kerül be |

Az elavultnak jelölt (deprecated) állítások kimaradnak. A lekérdezések mindig konkrét elemhez horgonyoznak (az intézmény eleméhez vagy legfeljebb 150 személy felsorolásához), egymás után futnak, teljes adatbázist pásztázó szűrés nincs bennük.

## 4. A mezők jelentése

### Személyi fájlok (`lfze.json`, `intl.json`)

Fejléc: `status`, `source`, `url`, `retrieved` (a lekérdezés napja), `inst` (csak az `lfze.json`-ban), `note`, `counts` (darabszámok), `orgs` (a sorokban hivatkozott szervezetek neve elemszám szerint), `others` (csak az `lfze.json`-ban: a tanárként hivatkozott, de a fájlban nem szereplő személyek neve, születési és halálozási éve), `people`.

Egy személy:

| Mező | Jelentés |
|---|---|
| `q` | Wikidata-elem |
| `n` | név: magyar címke, ennek híján angol (majd más latin betűs) |
| `en` | angol címke, ha eltér az `n`-től |
| `b`, `d` | születés, halál (`éééé-hh-nn` vagy `éééé`); hiányzik, ha nem ismert |
| `x` | nem: 0 férfi, 1 nő; hiányzik, ha nem ismert vagy más |
| `sl` | a kapcsolódó wikiszócikkek száma |
| `maj` | szakkódok (lásd 5. pont); üres lista, ha nincs zenei kód |
| `occ` | a foglalkozások magyar neve, legfeljebb hat (csak az `lfze.json`-ban) |
| `gen` | a műfajok magyar neve, legfeljebb négy (csak az `lfze.json`-ban, ha van) |
| `o` | pályasorok, ebben a sorrendben: `edu`, `emp`, `pos`, `awd`, `stu`, `mem` |

Pályasorok (az ismeretlen dátum `null`):

- `["edu", iskola eleme, kezdet, vég, {deg, maj}]` – tanulmány; az ötödik elem csak akkor van, ha a fokozat (`deg`) vagy a szak (`maj`) ismert. Ha az állításon csak időpont (P585) van, az kezdet és vég egyaránt; ha kezdet és időpont van, az időpont a vég (az oklevél éve).
- `["emp", szervezet eleme, kezdet, vég, {role}]` – munkahely; az ötödik elem csak ismert szerepkörnél.
- `["pos", a tisztség neve, kezdet, vég, {of, …}]` – tisztség; `of` a szervezet eleme, ha ismert. A kézi sorok jelölése: `manual: true`, `y: true` (csak évre pontos), `src` (a forrás megnevezése). Ha a sor a Wikidatából való, de a záró éve kézi forrásból, a jelölés `endManual: true` és `src`; a tisztséget megnevező munkahelysoron ilyenkor `roleTo` adja meg a tisztség végét, a munkaviszony maga nyitva marad. A Wikidata-elem nélküli személy rekordján `nowd: true` áll, az azonosítója nem Q-szám.
- `["awd", a díj neve, év]`.
- `["stu", a tanár eleme]` – a személy tanára.
- `["mem", a szervezet neve]` – tagság, legfeljebb öt (csak az `lfze.json`-ban).

Az `intl.json` sorai szűkebbek: csak a tizenhat intézményre mutató `edu`, `emp` és `pos` sorok, csak a két fájlban szereplő tanárokra mutató `stu` sorok és legfeljebb három díj (a legtöbb wikiszócikkel rendelkező, egymástól különböző díjak).

### Intézmények (`institutions.json`)

`id` (a játék azonosítója), `q` (Wikidata-elem), `alt` (ugyanannak az intézménynek másik eleme, ha van), `n` és `en` (magyar és angol címke; magyar híján az angol áll mindkettőben), `city` és `cityEn`, `cityManual` (igaz, ha a Wikidata helymegjelölése a várost nem igazolja), `iso` (ISO 3166-1 alpha-3, rögzített), `founded` (év), `lat`, `lon`, `web`, `students` és `studentsYear` (a legfrissebb keltezett hallgatói létszám és éve), `staff`, `people.edu` és `people.emp` (a Wikidatában az intézményhez kötött emberek száma).

## 5. A szakkódok (`maj`) képzése

A `maj` nem Wikidata-adat, hanem abból képzett besorolás: a foglalkozások (P106) és hangszerek (P1303) **angol** nevére illesztett minták adják. A kódok: `piano`, `organ`, `harpsichord`, `harp`, `guitar`, `accordion`, `cimbalom`, `violin`, `viola`, `cello`, `bass`, `flute`, `oboe`, `clarinet`, `bassoon`, `sax`, `horn`, `trumpet`, `trombone`, `tuba`, `perc`, `voice`, `choir`, `conducting`, `composition`, `musicology`, `pedagogy`, `church`, `folk`, `jazz`, `early`.

A sorrend rögzített szabályt követ, mert a SPARQL-végpont nem adja vissza az állítások lapon látható sorrendjét: elöl azok a kódok, amelyeket az elem magyar vagy angol leírása is említ (az említés sorrendjében; az a leírás vezet, amelyik több kódot említ, egyezésnél a magyar), utánuk a többi foglalkozás, majd a hangszerek az elemszám növekvő rendjében. A `pedagogy` a végére kerül, hacsak nem az egyetlen kód. A leírás csak rendez, kódot nem ad hozzá.

A besorolás tehát gépi: az első kód jó közelítése a fő szaknak, de nem dokumentált tény.

## 6. Kézi sorok – a Zeneakadémia vezetői

A Wikidata az egyetem vezetői közül egyetlen állítást tartalmaz: Vigh Andrea rektor 2013. november 1-jétől, záró dátum nélkül. A teljes vezetői sort ezért kézi tábla adja (`MANUAL`, `tools/data/people.mjs`).

**Forrás.** A magyar Wikipédia „Liszt Ferenc Zeneművészeti Egyetem” szócikkének „Igazgatók, főigazgatók és rektorok” listája (<https://hu.wikipedia.org/wiki/Liszt_Ferenc_Zeneművészeti_Egyetem>, CC BY-SA 4.0), lekérdezve 2026. december 29-én. A névsor és az évszámok a listából valók. A tisztség megnevezése a szócikk szövegét követi, ahol az megadja (Erkel: igazgató; Dohnányi 1934-től: főigazgató; Zathureczky: igazgató; Ujfalussytól: rektor); a többi sorban a lista címének megfelelő korszakos megnevezés áll, ezt a lista személyenként nem közli. Liszt Ferenc elnöksége a szócikk történeti fejezetéből való.

Minden kézi sor jelölése: `{"of": "Q847099", "manual": true, "y": true, "src": "kézi sor: a magyar Wikipédia „Liszt Ferenc Zeneművészeti Egyetem” szócikkének vezetőlistája szerint (lekérdezve: 2026-12-29)"}`.

| Név | Tisztség | Időszak | Wikidata-elem | Megjegyzés |
|---|---|---|---|---|
| Liszt Ferenc | elnök | 1875–1886 | Q41309 | testületi elnök; az intézmény vezetőjének ugyanarra az évre az igazgató számít |
| Erkel Ferenc | igazgató | 1875–1887 | Q316820 | |
| Mihalovich Ödön | igazgató | 1887–1919 | Q294066 | a Wikidata nem köti az egyetemhez |
| Dohnányi Ernő | főigazgató | 1919 | Q78532 | |
| Hubay Jenő | főigazgató | 1919–1934 | Q709178 | |
| Dohnányi Ernő | főigazgató | 1934–1943 | Q78532 | |
| Zathureczky Ede | igazgató | 1943–1957 | Q1415302 | |
| Szabolcsi Bence | az igazgatótanács elnöke | 1957–1958 | Q43855 | háromtagú igazgatótanács; a játékban az elnök számít vezetőnek |
| Szabó Ferenc | az igazgatótanács tagja | 1957–1958 | Q898138 | testületi tag, nem vezetői sor |
| Kadosa Pál | az igazgatótanács tagja | 1957–1958 | Q389262 | testületi tag, nem vezetői sor |
| Szabó Ferenc | főigazgató | 1958–1967 | Q898138 | zeneszerző (1902–1969) |
| Kovács Dénes | rektor | 1967–1980 | Q463003 | hegedűművész (1930–2005) |
| Ujfalussy József | rektor | 1980–1988 | Q246358 | a Wikidata nem köti az egyetemhez |
| Soproni József | rektor | 1988–1994 | Q607696 | |
| Lantos István | rektor | 1994–1997 | Q4254034 | |
| Falvai Sándor | rektor | 1997–2004 | Q368112 | |
| Batta András | rektor | 2004–2013 | Q791364 | a szócikk szerint 2013 őszéig |
| Vigh Andrea | rektor | 2013–2023 | Q13360943 | nem új sor: a Wikidata 2013. november 1-jén kezdődő, nyitott végű sora kapta meg a záró évet (`endManual`) |
| Kutnyánszky Csaba | rektori feladatokkal megbízott rektorhelyettes | 2023–2025 | Q85969931 | a Wikidata-elemen nincs születési dátum, és az egyetemhez sem köti |
| Farkas Gábor | rektor | 2025– | nincs azonosítható elem | kézi személy (`nowd`), lásd alább |

**Azonosítás.** A személyeket név szerint kerestük: előbb az egyetemhez kötött személyek magyar címkéje között (ahol kellett, a születési évvel szűkítve), aztán pontos címke szerint a zenei foglalkozású emberek között.

**Farkas Gábor.** A lista szerint 2025-től ő az egyetem rektora; a szócikk a kinevezésről egy 2025. május 15-i sajtóhírre hivatkozik. A Wikidatában ilyen névvel botanikus, építész, politikus, történész, író, zenei producer és egy adat nélküli elem található; a zongoraművészt egyikkel sem lehet megbízhatóan azonosítani, és a magyar Wikipédián sincs róla szócikk. Ezért kézi személyként szerepel, kizárólag a listában közölt adatokkal: név, szakterület (zongoraművész) és a tisztség. Születési éve nincs az adatbázisban; a játék az életkorát szimulációs feltevésként kezeli, és az adatlapon így is jelöli.

**A 2013-as váltás.** A játszmák szeptember 1-jén indulnak. A napra pontos kezdetű tisztség csak akkor számít, ha a kezdőnapig megkezdődött, ezért a 2013-as kezdőévben az egyetem élén Batta András áll (a szócikk szerint 2013 őszéig volt rektor), Vigh Andrea megbízatása pedig csak november 1-jén kezdődik.

**Amit ez az egyeztetés nem fed le.** A forrás lexikonszócikk, nem az intézmény hivatalos története; azzal nem vetettük össze. A szócikk változatának azonosítóját nem rögzítettük, csak a lekérdezés napját. A tisztségek pontos megnevezése több sorban korszakos megnevezés, nem forrásból vett adat.

## 7. A nemzetközi kör válogatása

Intézményenként bekerül:

1. mindenki, akinek az intézmény a munkáltatója (P108);
2. az intézményben tanultak (P69) közül a 115 legtöbb wikiszócikkel rendelkező személy (azonos számnál a kisebb elemszámú);
3. az intézmény elemén rögzített vezetők (rektor, igazgató, elnök).

A cél eredetileg 220 növendék volt intézményenként; a szám azért 115, hogy a fájl 1,1 MB alatt maradjon.

Szűrések:

- **Vegyes intézmények.** A `mdw`, `moz`, `juil`, `cnsmdp`, `hmt`, `udk`, `hamu` és `geidai` eleme más művészeti ágakat is felölel (színház, tánc, film, képzőművészet), ezért innen csak a zenei pályájúak kerülnek be: akinek a pedagógián kívül van szakkódja, vagy a foglalkozása kifejezetten zenei. Akinek színészi, táncos, filmes vagy képzőművészeti foglalkozása is van, annál a puszta „zenész” vagy „énekes” megjelölés nem elég. A tisztán zenei intézményekből (`ram`, `rcm`, `curtis`, `mosc`, `siba`, `chopin`, `nec`) mindenki bekerül, szakkód nélkül is.
- **Latin betűs név.** Akinek sem magyar, sem angol, sem többnyelvű, sem más latin betűs nyelvű címkéje nincs, kimarad. A tanárok közül ez a moszkvai konzervatórium 31 oktatóját érinti (jellemzően csak orosz címkéjük van); a növendékek rangsorában az ilyen személyek helyére a következő lép.
- **Vezetők.** Az intézmény elemén rögzített vezetők a szűréstől függetlenül bekerülnek.

| id | Bekerült tanár | Kimaradt: nem zenei pályájú | Kimaradt: latin betűs címke nélkül |
|---|---|---|---|
| `mdw` | 316 | 39 | 0 |
| `moz` | 138 | 29 | 0 |
| `ram` | 326 | 0 | 0 |
| `rcm` | 209 | 0 | 0 |
| `juil` | 331 | 37 | 0 |
| `curtis` | 86 | 0 | 0 |
| `cnsmdp` | 670 | 11 | 0 |
| `mosc` | 555 | 0 | 31 |
| `hmt` | 283 | 23 | 0 |
| `udk` | 231 | 324 | 0 |
| `siba` | 33 | 0 | 0 |
| `chopin` | 287 | 0 | 0 |
| `hamu` | 33 | 1 | 0 |
| `nec` | 172 | 0 | 0 |
| `geidai` | 53 | 79 | 0 |

A számok az `lfze.json`-ban szereplő személyeket is tartalmazzák; ők a nemzetközi fájlban nem ismétlődnek.

Két intézménynek két Wikidata-eleme van (`alt`):

- **Párizs (`cnsmdp`).** A fő elem a Q463055 (Conservatoire de Paris), a másik a Q2994538 (Conservatoire national supérieur de musique et de danse); a személyek mindkettőnél számítanak. A sorok azt az elemet őrzik, amelyiken az állítás a Wikidatában áll.
- **Prága (`hamu`).** A fő elem a zenei és táncművészeti kar (Q12020877), a másik a teljes Előadóművészeti Akadémia (Q414221), amelyhez a színház- és filmművészeti kar is tartozik. A tágabb elemből csak a zenei pályájúak számítanak (a létszámokban is), és a hallgatói, illetve alkalmazotti létszám nem onnan származik.

### Dokumentált intézményvezetők a külföldi intézményeknél

Az alábbi tábla azt mutatja, mit ad a Wikidata önmagában. A játék a vezetőket a kutatási rétegből veszi: ott mind a tizenhat intézménynek van forrásolt vezetői sora (összesen több mint háromszáz megbízás), a Wikidata-sorok csak a kutatás által le nem fedett időszakokban érvényesek.

| id | Vezetők a fájlban | Időszak |
|---|---|---|
| `mdw` | 3 rektor, 1 igazgató | igazgató 1893-tól (záró év nélkül); rektorok 1996–2002, 2002–2015, 2015-től |
| `moz` | 1 rektor | 2026. április 1-jétől |
| `rcm` | 1 igazgató | 1993–2005 |
| `cnsmdp` | 16 igazgató, 1 elnök | 1822–1896, 1905–1956, 1962–1992, 2000–2019 (2009–2010 között szünettel), 2020-tól; elnök 2020-tól |
| `mosc` | 9 igazgató | 1866–1931, folyamatosan |
| `udk` | 1 rektor, 1 elnök | rektor 2020-tól; az elnök dátum nélkül |
| `chopin` | 3 rektor | 2012-ig (kezdő év nélkül), 2016–2024, 2024-től |
| `hamu` | 1 rektor | 2013-tól – a teljes akadémia (Q414221) rektora |
| `geidai` | 1 elnök | 2016-tól |
| `ram`, `juil`, `curtis`, `hmt`, `siba`, `nec` | nincs | – |

## 8. Ismert hiányok és korlátok

- **Az egyetem vezetői.** (A játék a vezetői sort a kutatási rétegből veszi, a hivatalos intézménytörténeti lappal egyeztetve; az alábbi a Wikidata-alapú rétegre vonatkozik.) A Wikidatában egyetlen rektori állítás van (Vigh Andrea, 2013. november 1-jétől; az állítás forrása az intézmény 2013-as híre), záró dátum nélkül. A vezetői sort ezért kézi sorok adják a magyar Wikipédia szócikkének listája szerint (6. pont); ez lexikonforrás, a hivatalos intézménytörténettel nem vetettük össze. A jelenlegi rektornak nincs azonosítható Wikidata-eleme: róla csak a név, a szakterület és a tisztség szerepel. A többi intézménynél a vezetői adat továbbra is csak a Wikidatából jön, ezért ott él az óvatossági szabály: záró dátum nélküli vezetői bejegyzést a játék legfeljebb nyolc évig (két szokásos négyéves ciklus) fogad el a kezdőnapon érvényes tényként (`OPEN_MAX`, `src/data/db.ts`); a régebbi lezáratlan adat helyett generált vezető áll az intézmény élén, és a felület megmondja, mi az adatbázis utolsó vezetői adata, és miért nem használja. A 2026-os kezdőévben ez három intézményt érint (Bécs: 2015-ös, Prága: 2013-as, Tokió: 2016-os lezáratlan bejegyzés); a szabály olyan vezetőt is kihagyhat, aki a valóságban ma is hivatalban van.
- **Keltezetlen munkaviszonyok.** Az egyetemre mutató 147 munkahelysorból 108-nak nincs dátuma, a nemzetközi fájl 3740 munkahelysorából 3322-nek. A tanári pálya időbeli elhelyezéséhez a születési és halálozási dátum, illetve a tanulmányok ideje ad támpontot.
- **Keltezetlen tanulmányok.** Az egyetemre mutató 1469 tanulmánysorból 373 keltezetlen; a külföldi intézményeknél az arány sokkal rosszabb (3250 sorból 2830 keltezetlen).
- **Tisztségek.** Tanszékvezetői, dékáni, rektorhelyettesi megbízatásokat a Wikidata alig rögzít; a 82 tisztségsor nagy része országgyűlési képviselőség vagy dátum nélküli „egyetemi tanár”.
- **Létszámadatok.** Az egyetemnek nincs hallgatói és alkalmazotti létszáma a Wikidatában (`students`, `staff`: `null`). Több intézmény adata régi (Moszkva: 1900; Tokió: 2009) vagy keltezetlen.
- **Lefedettség.** A Wikidata azt tartalmazza, akiről valaki elemet készített: a régebbi nemzedékek, a szólisták és a zeneszerzők felülreprezentáltak, a zenekari művészek, a tanárok és a közelmúlt végzősei alul. A 146 dokumentált oktató a valós tanári karnak töredéke.
- **Foglalkozások.** A Wikidata foglalkozáslistái egyenetlenek (előadóknál gyakori a „zeneszerző”, „hangszerelő” megjelölés), ezért a `maj` első kódja nem mindig a valós főszak.
- **Nevek.** A magyar címke magyar névsorrendet követ; magyar címke híján az angol (nyugati névsorrendű) vagy más latin betűs címke áll. A nemzetközi fájlban 5006 személyből 219-nek van az `n`-től eltérő angol neve, a többinél a név eleve az angol címke.
- **Városok.** A Curtis Institute elemén a Wikidata csak az államot (Pennsylvania) adja meg, a város (Philadelphia) rögzített érték (`cityManual`).
- **Prága.** A zenei kar elemének nincs magyar címkéje, ezért a neve angolul szerepel; a rektor a teljes akadémiáé.
- **Fordított időszak.** Egy tanulmánysor kezdete a Wikidatában későbbi a végénél; a sor megmaradt, dátum nélkül.
- **Díjak éve.** A Wikidata a jövőre vonatkozó vagy téves évszámot is tartalmazhat; a fájl a forrás értékét közli.

## 9. Újraépítés

A `zeneakademia-manager` könyvtárból:

```
npm run data
```

Ez a `node tools/data/people.mjs` parancsot futtatja. Proxy mögött a `NODE_USE_ENV_PROXY=1` környezeti változó kell; a `GPS_CACHE` változóval megadható a gyorsítótár könyvtára (alapértelmezés: a rendszer ideiglenes könyvtára alatt `gps-wd`):

```
NODE_USE_ENV_PROXY=1 GPS_CACHE=/útvonal/a/gyorsítótárhoz npm run data
```

Tudnivalók:

- A program a GPS közös Wikidata-segédjét használja (`political-simulator/tools/data/wikidata.mjs`): ez adja a gyorsítótárat, a lekérdezések közötti szünetet és az ismétlést. A politikai szimulátor fájljaihoz a folyamat nem nyúl.
- Gyorsítótár nélkül 416 lekérdezés fut le egymás után, nagyjából 15–25 perc alatt; gyorsítótárból egy percen belül. A végpont erősen korlátoz: a lekérdezéseket nem szabad párhuzamosítani.
- A kimenet determinisztikus: a személyek elemszám szerint rendezettek, soronként egy személy, rögzített kulcssorrenddel; azonos Wikidata-állapotból bájtra azonos fájlok készülnek.
- A futás végén a program ellenőriz (nincs ismétlődő személy, minden hivatkozott szervezetnek van neve, minden tanár megtalálható, a dátumok alakja helyes), kiírja az intézményenkénti összesítést és a kézi sorok tábláját az azonosított elemekkel; hiba esetén leáll.
- Friss adathoz a gyorsítótárat törölni kell. Frissítés után a 2. és 7. pont számai változhatnak; a kézi sorok tábláját a kimenet alapján érdemes újra átnézni.
- Új intézmény az `INST` táblába, új kézi sor a `MANUAL` táblába vehető fel. A növendékek intézményenkénti száma a `TOP` állandó.
