# `hist-fed.json` – költségvetés, adósságplafon és kongresszusi bizottságok a történelmi kezdőnapokon

Építő: `build-hist-fed.mjs` · olvasó: `src/usa/pack-hist-fed.ts` · teszt: `tests/usa-data-hist-fed.test.ts` · méret: 78 494 bájt (keret: 90 000) · állapotnap: 2026-12-31.
Futtatás: `node tools/data/us/build-hist-fed.mjs`. Bemenet: `$US_STAGE/hist2/{fiscal,committees}/`, valamint a kész `people-fed`, `rules` és `history` fájl (ezek újraépítése után ezt is futtatni kell). Hálózatot nem használ, két futás bájtra azonos.

A kezdőnapok: 2001, 2009, 2017, 2021 és 2025 január 21. (a 107., 111., 115., 117. és 119. Kongresszus). A költségvetési táblákban hatodikként 2027-01-01 is szerepel: ellenőrző nap, értékei a csomag mai tábláival egyeznek.
Személyekről csak semleges hivatali adat van itt (ki, milyen tisztségben, milyen párttal, mióta), a fájlban a Kongresszus személykulcsával, név nélkül.

## 1. Táblák és olvasók

| tábla | olvasó | sorok | minőség | tartalom |
|---|---|---:|---|---|
| `fis` | `histFiscal(day)` | 6 | mezőnként (`o`, `t`, `d`, `u`) | pénzügyi év, rendes törvények, ideiglenes finanszírozás, adósságplafon |
| `law` | `histFiscalLaws(day)` | 30 | `o`; a lejárat `o`, `t` vagy `d` | a pénzügyi év előirányzati törvényei és a hatályos plafon törvénye |
| `pend` | `histFiscalPending(day)` | 11 | 6 `o`, 5 `d` | már rögzített, a nap után lejáró határidők |
| `code` | `histCommitteeCodes()` | 43 | – | kód, kamara, fajta, korabeli angol nevek |
| `lead` | `histCommitteeLeaders(day)` | 412 | 66 `o`, 329 `t`, 17 `u` | elnök és rangidős kisebbségi tag |
| `ratio` | `histCommitteeRatios(day)` | 206 | 97 `t`, 27 `d`, 82 `u` | pártarány |
| `mem` | `histCommitteeMembers(day)`, `histCommitteeRosters(day)` | 3167 tag, 215 oldal | `t` | névsorok és dokumentáltságuk |
| `src`, `meta` | `histFedSource(id)`, `histFedMeta`, `histFedSourcesOf` | | | források |

Minden napos függvény csak pontos egyezésre ad sort; más napra üres lista, a `histFiscal` `null`. A bizottsági függvények 2027-01-01-re is üresek (az a nap a `fedCommittees()` dolga).
A jelzők zárt listája magyar szöveggel: `HIST_FED_FLAG_HU`.

### Költségvetés
- `fund`: `ok` (minden rendes törvény hatályban), `cr` (ideiglenes finanszírozás), `lapse` (hézag; egyik napon sem állt fenn). `crUntil`, `debtSuspUntil`, `lastDay`, `expires`: az **utolsó lefedett nap**.
- `fullYear` csak akkor nap, ha a finanszírozás az egész évre teljes (2001, 2021). 2009-ben három, 2017-ben egy, 2027-re két rendes törvény volt meg; ezek a `law` táblában állnak.
- 2001-ben 13 rendes törvény volt (tételesen megszámolva: `count_of_acts`), a többi napon 12.
- `debtSubjectBn`: a legutóbbi közölt érték, nem a kezdőnapi: az előző pénzügyi év vége, 2025-nél 2025-01-02. Összegek milliárd dollárban.
- `extraordinary` minden napon `u`. 2025-re az OMB csak hónapot ad, a napra nem.
- A `congress` és a `fy` a napból következik, ezért nincs külön minősítésük. Az előkészített `provides` szabad szöveg nincs átvéve; a törvény hivatalos angol címe igen.

### Vezetők
- `held` 403, `vacant` 5 (2021: SSAF00, SSBU00, SSHR00 elnöke, SLIA00 rangidős tagja; 2025: SO00 rangidős tagja), `u` 4 (három 2001-es rangidős tag és a 2021-es SLIN00 elnöke).
- **2001, Képviselőház:** a Ház a kisebbségi tagok többségét a kezdőnapig még nem választotta meg. 13 rangidős tag `held`, `u` minősítéssel (`unverified`; `designated_not_elected`): a szolgálata 2001 előtt kezdődött, a nap előtt és után is dokumentált. ED00, FA00 és II00 rangidős tagja `u`, személy nélkül: ott a kezdet „2001”, nap nélkül.
  Az IG00 rangidős tagját egyetlen forrás adja (`t`), kezdet nélkül.
- **2021, Szenátus:** a bizottságok a kezdőnapon még nem alakultak újjá, az elnökök és rangidős tagok a 116. Kongresszuséi (`carried_over`, `not_yet_organised`). Az elnökök ezért republikánusok, noha a többség már demokrata; az új rendről szóló határozat 2021-02-03-i.
- **2021, SLIN00 elnöke: `u`, személy nélkül** (`holder_u`, `acting_not_stored`). A bizottság két idézett lapja (`1001878198`, a kezdőnapé, és `1392715816`) megbízott elnököt nevez meg a napra; a csomag megbízottat nem nevez meg. Az előkészített tábla a nevet az `acting` jelzővel őrzi. A többi vezető lapjain az „acting” és „interim” szó egyetlen más kezdőnapi tisztségre vonatkozik: a következő sorra.
- 2009, Szenátus: a szervező határozatokat éppen a kezdőnapon fogadták el; a változott tisztségek kezdete az a nap (`d`).
- A 2017-es BU00 elnökét két forrás elnökként nevezi meg (köztük a bizottság kezdőnapi lapja, `760766254`), a 115. Kongresszus lapja (`1389317521`) ideiglenesként (`interim_on_one_page`). A sor `held`, mert a napra keltezett lap elnököt ír; `n` = 2, az eltérő lapot nem számolja. A tagokat megválasztó házhatározat összefoglalója (H. Res. 6) az elnöki jelleget nem közli.
- `since` a dokumentált pontossággal: év (`y`) vagy nap (`d`), hónapos adat nincs. `n`: a betöltőt megerősítő források száma; a Wikipédia-lapok külön lapok, de nem függetlenek egymástól (`wikipedia_only`).
- Párt és oldal: minden vezető pártja a `fedSeatsOn` szerinti helyé. Független, a demokratákkal ülő vezetők: 2009 SSGA00 elnöke, 2017 és 2021 SSBU00, 2025 SSHR00 rangidős tagja.

### Arányok
- A források egyike sem közöl arányt: minden szám egy névsor megszámlálása, az üres helyekkel együtt.
- `doc` (97): az előkészített `adopted` (79) és `carried_over_from_116th` (18) sorok. `est` (27): `partial` vagy `u` sor, amelyhez van más időpontú szám. `u` (82): minden egyéb, köztük a 2001-es szenátusi `equal` sorok: a két oldal egyenlő volt (szenátusi határozat, `equal` jelző), de a helyek száma nem dokumentált.
- A hiányos névsorból számolt (`partial`) számot a fájl nem tartalmazza: túl alacsony és túl magas is lehet.
- Hat `doc` sor kiegészített, későbbi lapváltozatból való (`from_later_page`): 2009 IF00 36:23, RU00 9:4, SSSB00 11:8; 2017 FA00 26:21, IG00 13:9, WM00 24:16.
- `majParty` 2021-ben a Szenátusban az előző Kongresszus többsége (R).

| nap | `doc` | `est` | `u` |
|---|---:|---:|---:|
| 2001 | 0 | 0 | 40 |
| 2009 | 26 | 13 | 3 |
| 2017 | 29 | 12 | 0 |
| 2021 | 19 | 2 | 20 |
| 2025 | 23 | 0 | 19 |

A becslések számai és a megszámolt lapváltozat napja (a fájlban csak a változat azonosítója áll; a 2021-es kettő a kezdőnap előtti, az előző Kongresszusé: `former_congress_count`):
- 2009: AG00 28:19 (2009-03-19), AS00 36:25 (2009-04-06), BA00 42:30 (2009-04-07), BU00 24:14 (2009-03-26), FA00 29:19 (2009-04-07), GO00 22:16 (2009-04-10), HM00 21:13 (2009-03-23), SM00 17:11 (2009-02-05), SY00 26:16 (2009-04-04), WM00 26:15 (2009-04-13), IG00 13:9 (2009-04-06), SPAG00 12:9 (2009-03-23), GW00 9:6 (2009-03-22).
- 2017: AS00 34:30 (2017-03-25), BA00 32:28 (2017-03-19), BU00 22:14 (2017-02-27), ED00 24:17 (2017-03-01), GO00 24:19 (2017-03-16), IF00 31:24 (2017-03-02), II00 25:18 (2017-03-06), SM00 13:9 (2017-03-19), SO00 5:5 (2017-03-19), SY00 22:16 (2017-03-04), VR00 14:10 (2017-03-05), SSJU00 11:9 (2017-03-27).
- 2021: SLET00 4:3 (2020-11-15), SSAS00 14:13 (2020-12-03).

### Névsorok
- 2009: 875, 2017: 1134, 2021: 13 (csak RU00), 2025: 1145 tag; 2001-re nincs. A `rank` a forrás felsorolásának sorszáma; aki a napon nem volt tagja a kamarának, kimaradt.
- `part` / `partial`: hiányos vagy pontatlan névsor: másnak is lehetett helye, és az előző Kongresszus tagja is szerepelhet benne (2009: AS00, BA00 és WM00 névsora több tagot sorol fel, mint a későbbi szám). `histCommitteeRosters`: bizottságonként és oldalanként `full`, `part` vagy `u`, a névsor napjával.
- 2009, Szenátus: a kezdőnapi határozat szerinti névsorok 2009. január 21. és február 6. közötti lapváltozatokból valók (`after_resolution`); a kezdőnapnál későbbi lapok napját a fájl nem adja meg (`asOf` = `null`). A névsor napja csak a lapé, nem a kinevezésé.
- A 2009-es SO00 többségi oldala (5 sor) nincs tárolva: valószínűleg az előző Kongresszusé (`former_congress_roster`).
- `vice`: a forrás alelnökként (vagy a kisebbség alelnökeként) jelöli; a hiánya nem állít semmit.

## 2. Mi maradt ki
- Kezdőnap utáni tudás: a 2001-es kisebbségi választás és a 2021-es szenátusi szervezés napja, a később betöltött helyek, a 2026-os és az egész Kongresszusra vett arányok.
- Munkajegyzetek (javítás ténye, régi szám, eltérések részletei), a névsorokból a szerepmegjelölés az alelnökökön túl (az elnök és a rangidős tag a `lead` táblában van).
- A névvel azonosított forrásjelek helyett (`bio:…`) a lapváltozat száma áll; a Wikipédia-források egységesen `wp-<változat>` alakúak.

## 3. Források

| forrás | mire | licenc |
|---|---|---|
| National Archives, Office of the Federal Register: a kihirdetett törvények listái (archives.gov) | törvények száma, címe, napja | közkincs |
| Library of Congress, Congressional Research Service: összefoglalók (api.congress.gov) | a finanszírozás tartalma és lejárata; bizottsági határozatok | közkincs |
| OMB: Historical Tables 7.2 és 7.3, Analytical Perspectives 11. fejezet (whitehouse.gov) | adósságplafon, plafon alá tartozó adósság | közkincs |
| White House: a H.R. 1520 aláírásáról szóló közlemény | 2027-es ideiglenes finanszírozás | közkincs |
| U.S. Senate Historical Office: bizottsági elnökök listája (senate.gov) | szenátusi elnökök | közkincs |
| unitedstates/congress-legislators, `committees-historical.yaml` | korabeli nevek | CC0-1.0 |
| Wikipédia, rögzített lapváltozatok (a listájuk a fájl `src` táblájában) | bizottsági vezetők, névsorok, keresztellenőrzés | CC BY-SA 4.0, csak tények |

Az előkészítő szkriptek változatlan másolata: `stage/hist2/fiscal/`, `stage/hist2/committees/`; utánuk a két vezetői sort javító `stage/hist2/fixes/review.py` fut (`README-fixes.md`, harmadik rész). Géphez kötött útvonal van bennük: `fiscal/check_pack.mjs` 2. sor és `committees/pack_dump.mts` 2. sor (a `data.ts` helye), `committees/showsum.py` és `committees/showres.py` 2. sor (a letöltések könyvtára).

## 4. Ellenőrzések (az építő megáll, ha valamelyik nem teljesül)
- Hat nap; 33 összevetés a `debtLimitAt`, a `fundingGaps` és a szabálytábla `fund.*` celláival: mind egyezik. Egyik törvény, döntés vagy közölt érték sem későbbi a napjánál; minden határidő a nap utáni, és a saját törvényéé.
- Minden vezető és névsori tag személye a csomagnak, a napon az adott kamarában ül, a hely pártjával; az elnök a többségi, a rangidős tag a kisebbségi oldalé (2021-ben a Szenátusban az előző Kongresszus oldalai szerint).
- Névsor és arány: tagok + üres helyek = `doc` arány, négy kivétellel, ahol az arány kiegészített lapról való, a napi névsor pedig hiányos: 2009 IF00 (kisebbség 21/23), 2017 FA00 (többség 25/26), WM00 (kisebbség 15/16), IG00 (többség 10/13).
- Minden vezető szerepel a saját oldala névsorában, ahol van névsor. A névsorok közt egy tag oldala tér el a ciklustáblától: `S001177` (II00, 2009), független küldött, akit a forrás a többséggel sorol fel.
- Ismeretlen jelző, forrás, mező vagy bizottság hibát ad. A fejléc oszloponkénti forráslistája (`meta.src`) pontosan azokat a forrásokat tartalmazza, amelyekre az oszlop sorai hivatkoznak.
- A `law` oszlop állapota `mixed`, mert 11 lejárat levezetett (a 2001-es pénzügyi év tíz rendes törvénye és a 116-260); a törvények adatai mind hivatalosak, a soronkénti jel dönt.
- **Első hívás.** A saját tábla visszafejtése kevés: ha a szövetségi személytár már felépült, minden lekérdezés processzorideje 5 ms alatt van (mért legjobb érték 0,4–3,8 ms). Hideg folyamatban a `histCommitteeLeaders` és a `histCommitteeMembers` a személytárat (`fedRowByKey`), a `histCommitteeCodes` a mai bizottságokat is felépíti: erősen terhelt gépen 80–100, illetve 11 ms.
  Ez a `people-fed` egyszeri költsége: időérzékeny lépés előtt a motor építse fel a személytárat.

## 5. Hiányok és kétségek
- Nincs dokumentált adat: rendkívüli intézkedések; a plafon alá tartozó adósság a napra; 2001-ből arány és névsor; 82 arány; három 2001-es rangidős tag; a szenátusi hírszerzési bizottság elnöke 2021-ben.
- Egyetlen forrás: a 2009-es finanszírozás lejárata (2009-03-06). A 2021-es, már felváltott ideiglenes törvények lejárata csak a Wikipédiából ismert.
- A Wikipédia három, egy napnál rövidebb hézagot említ (2020-10-01, 2020-12-22, 2024-12-21), amelyek a csomag CRS-alapú táblájában nincsenek; a csomag táblája érvényes.
- A képviselőházi elnökök és a kisebbségi vezetők többsége csak Wikipédia-lapokon alapul; a hivatalos képviselőházi lista nem volt elérhető.
- Nem szerepelnek: közös bizottságok, a szenátusi kábítószerügyi csoport, a 2021-es ideiglenes képviselőházi különbizottságok, az albizottságok. A `GW00` magyar neve saját fordítás.
