# `data/usa/people-fed.json` – a szövetségi szint valós személyei és dokumentált tisztségeik (gazda: `fed`)

Építő: `tools/data/us/build-people-fed.mjs` · olvasó: `src/usa/pack-people-fed.ts` · teszt: `tests/usa-data-people-fed.test.ts` ·
méret: **275 551 bájt** (keret: 340 000) · állapotnap: 2026-12-30 · a személytár 2 310 valós személyt tartalmaz.

```
node tools/data/us/build-people-fed.mjs          # kb. 1 másodperc; kétszer futtatva bájtra azonos kimenet
node --test tests/usa-data-people-fed.test.ts    # 17 teszt
node_modules/.bin/tsc --noEmit
```

Az építő hálózatot nem használ. Bemenetei a `codec.mjs` `STAGE` könyvtárában (`US_STAGE` felülírja) a `congress` és az
`executive-courts-ec` alkönyvtár és a `spine.json`; a `RAW` könyvtárból (`US_RAW`) egyetlen fájl
(`executive-courts-ec/wikipedia/List_of_justices_of_the_Supreme_Court_of_the_United_States.json`, a bírák születési évéhez); a kutatási
jegyzet és táblái a `tools/data/us/research` könyvtárból (`US_RESEARCH` felülírja). Minden ellenőrzés `must` (182 darab): ha bármelyik
megbukik, a fájl nem íródik ki. A futás végén az építő kiírja a sorok számát, a táblák méretét és az összes forráseltérést.

A játék 2027-01-01-jén indul: az első napon a **119. Kongresszus ül a 2026-12-31-i állapot szerint** (`C119`), a **120. Kongresszus
2027-01-03-án alakul meg** a megválasztott névsorral (`C120`). A házelnök és az ideiglenes szenátusi elnök 2027-01-03-i megválasztása
**nem dokumentált kimenetel**: a csomagban csak bejelentett jelöltek állnak, állapotjelzővel.

Valós személyről csak név, születési év, nem, azonosítók, párt, tisztség a dátumaival, bizottsági és vezetői poszt, dokumentált
csoporttagság és pontszám szerepel. Életrajzi szöveg, egészségi állapot, vizsgálat és a távozás oka nincs a fájlban (a források ilyen
mezőit az építő nem olvassa be a kimenetbe); kitalált vagy becsült személyi adat sincs: ami a forrásokban nincs meg, az üres.

## 1. Táblák

Indexek: tagállam 0…55 (a közös gerinc sorrendje: 50 tagállam és a főváros, majd AS, GU, MP, PR, VI); képviselőházi körzet 0…434 a
gerinc `cd119` sorrendjében (azonos a `cd120` sorrenddel – az építő ellenőrzi); küldötti hely 0…5 (DC, AS, GU, MP, PR, VI); szenátusi
hely 0…99 tagállam, azon belül osztály szerint. Napok: napsorszám (1970-01-01 = 0). Személy: a `P` tábla sorszáma, −1 = nincs.
Párt: a `par` lista sorszáma (D, R, I, PPD, L, DR, W, F, N), −1 = nincs.

| tábla | tartalom | sorok | bájt |
|---|---|---|---|
| `meta` | források, oszlopstátuszok, táblánkénti forrásazonosítók (`src`), a személysorok forráskódjai (`psrc`), a Voteview-hivatkozás (`cite.vv`), megjegyzések | – | 13 541 |
| `geo`, `par` | postai kódok; a 435 körzet tagállama és száma; a hat küldötti hely; kilenc pártkód angol és magyar névvel | 56 / 435 / 6 / 9 | 1 916 |
| `P` | személyek: `n` közismert név, `a` formális név (csak ha lényegesen eltér: 458 személynél), `b` születési év (0 = nincs), `x` nem (0 férfi, 1 nő, 2 nincs adat), `g` bioguide-azonosító számként (betű sorszáma × 1 000 000 + szám; 0 = nincs), `w` Wikidata-szám (0 = nincs), `d1`, `d2` DW-NOMINATE × 1000 (9999 = nincs), `src` forráskód 0…12 | 2 310 | ≈ 81 900 |
| `T` | a Kongresszus minden ciklusa, amely 1993-01-03 után ért véget: `p` személy, `k` = ((tagállam × 64 + körzet vagy osztály) × 2 + kamara) × 16 + párt, `s` első nap, `u` hossz napban | 8 328 (7 630 képviselői, 698 szenátusi) | 71 217 |
| `TH`, `TC`, `TA`, `TP` | a mandátum eredete (kinevezés, időközi választás); a független tag frakciója; pártváltás cikluson belül; az 1993 előtt kezdődött folyamatos szolgálat első napja | 53 / 20 / 49 / 403 | 6 584 |
| `C119` | a 119. Kongresszus 2026-12-31-én: `H` (435), `D` (6): személy, párt, frakció, futó ciklus, a szolgálat kezdete (`b`), ciklusszám (`n`); `S` (100): tagállam, osztály, személy, párt, frakció, futó ciklus; `vac` üres helyek; `long` négyéves ciklusú hely | 541 hely, 4 üres, 1 | 7 575 |
| `C120` | a 120. Kongresszus a megválasztás szerint (alakulás: 2027-01-03): `H`, `D`: személy, párt; `S`: személy, párt, frakció; `sp` bejelentett időközi szenátusi választás | 541 hely, 1 | 2 540 |
| `CL` | szenátusi osztályok: lejárati év, a következő rendes választás éve | 3 | 43 |
| `K`, `KM` | a 119. Kongresszus bizottságai (27 képviselőházi: 20 állandó, 3 külön, 4 közös; 27 szenátusi: 16 állandó, 4 külön vagy egyéb, 6 közös, 1 csoport) és tagságaik (894 + 445) | 54 / 1 339 | 15 327 |
| `LT`, `L`, `LHT`, `LH` | vezetői posztok kulccsal; betöltőik a 119. Kongresszusban (28 sor) és a 120.-ra megnevezettek (38 sor); korábbi vezetők időszakai. A `dscc` poszthoz (a Demokrata Szenátusi Kampánybizottság elnöke) itt nincs betöltő, csak a `history.json` kezdőnapi tábláiban | 38 / 66 / 33 / 157 | 9 148 |
| `CA`, `CM` | hét képviselőházi csoport és névsoraik (harmadlagos) | 7 / 522 | 2 773 |
| `EX` | elnökök (69 ciklus) és alelnökök (62 ciklus) 1789–2029 | 131 | 2 039 |
| `CP`, `CC`, `CE`, `ADM`, `CH` | 22 kormányposzt az utódlási sorrendben; betöltőik 2026-12-31-én; kilenc kormányzat 1977 óta; a Szenátus kabinetjelölési döntései (a forrás 241 sora; egy összevont, két nevet tartalmazó cella két sorra bontva); `CE`: a történelmi kezdőnapok nyolc kabinetrangú betöltője, akiknek ez a posztja máshol nem szerepel | 22 / 22 / 8 / 9 / 242 | 11 551 |
| `SC` | a Legfelsőbb Bíróság bírái 1789–2026, megbízatásonként | 121 (116 személy, 9 hivatalban) | 3 616 |
| `PEND` | dokumentált vagy bejelentett változások 2027-01-01 után | 5 | 334 |
| `miss` | a Kongresszus tagjai születési év, illetve nem nélkül | 7 / 1 | 53 |
| `NP` | kongresszusonkénti Nokken–Poole-pontszám (1. dimenzió × 1000) 1993 óta | 1 791 személy | – |
| `REC` | a források közti eltérések teljes listája | 40 | – |

A személytár összetétele a forráskód (`P.src`) szerint: 0 – a Kongresszus tagjai 1993 óta (1 803); 1 – a 120. Képviselőház új tagjai
(109); 2 – a 120. Szenátus új tagjai, akiknek még nincs bioguide-azonosítójuk (11); 3 – elnökök és alelnökök, akik 1993 óta nem voltak
a Kongresszus tagjai (75); 4 – csak kormánytagként szereplők a Fehér Ház oldaláról (14); 5 – bírák (115; William H. Taft az elnöki
sorával azonos); 6 – csak kormánytagként vagy jelöltként szereplők a Szenátus kabinetjelölési tábláiból (175); 7 – a Fehér Ház
kabinetfőnöke a Wikipédiáról (1); 8–12 – a történelmi kezdőnapok (2001, 2009, 2017, 2021, 2025) kabinetrangú betöltői, akik máshol nem
szerepelnek, a poszt Wikipédia-oldaláról (7 személy, a tábla végén; a nyolcadik betöltő, Andy Card, 1992-es miniszterként, Andrew Card Jr. néven már szerepelt, ezért nem kapott új sort: a korábbi 2 303 sor sorszáma nem változott, ezt az építő ellenőrzi). Egy személy egyszer szerepel: a kormánytagokat és a bírákat az építő név szerint azonosítja a
meglévő sorokkal (51 azonosítás a jelentésben, egy kézi: Richard Cheney = Dick Cheney); kétes névegyezés nem maradt.

## 2. Források

Mindegyik letöltve 2026-12-30-án. A `kind` a szerződés szerinti besorolás; a harmadlagos forrásból átvett érték csak a sor vagy a tábla
forrásazonosítójával együtt számít dokumentáltnak.

| id | kiadó | mi, melyik változat | URL | licenc | kind |
|---|---|---|---|---|---|
| `leg` | unitedstates/congress-legislators | legislators-current, legislators-historical, executive (YAML) | https://github.com/unitedstates/congress-legislators | CC0-1.0 | academic |
| `clerk` | Clerk of the U.S. House of Representatives | MemberData.xml, 119. Kongresszus (közzétéve 2026-12-22); Members oldal | https://clerk.house.gov/xml/lists/MemberData.xml | amerikai kormányzati mű, közkincs | official |
| `clerk120` | Clerk | a megválasztott képviselők nem hivatalos listája, 120. Kongresszus (2026-12-17) | https://clerk.house.gov/xml/lists/unofficial-120-member-elect-data.xml | közkincs | official |
| `clerksvc` | Clerk | Terms of Service for Members of the House of Representatives in the 119th Congress (2026-12-21) | https://clerk.house.gov/member_info/Terms_of_Service.pdf | közkincs | official |
| `senate` | U.S. Senate | senators_cfm.xml (2026-12-15), cvc_member_data.xml, bizottsági tagsági XML-ek, vezetői oldal | https://www.senate.gov/general/XML.htm | amerikai kormányzati mű | official |
| `vv` | Voteview (UCLA) | HSall_members.csv, DW-NOMINATE | https://voteview.com/ | hivatkozás kötelező (`meta.cite.vv`) | academic |
| `wp120` | Wikipedia | 120th United States Congress, 1394052985. változat | https://en.wikipedia.org/w/index.php?title=120th_United_States_Congress&oldid=1394052985 | CC BY-SA 4.0 | tertiary |
| `wd` | Wikidata | a 120. Kongresszus új tagjainak születési dátuma (P569) és neme (P21) | https://www.wikidata.org/ | CC0-1.0 | tertiary |
| `wpc` | Wikipedia | hét képviselőházi csoport oldalának taglistája (a változatszám a `CA` táblában) | https://en.wikipedia.org/w/index.php?title=Congressional_Progressive_Caucus&oldid=1390727408 (és a további hat oldal) | CC BY-SA 4.0 | tertiary |
| `research` | a projekt kutatási jegyzete | facts-federal-2026 (2026-12-30-án olvasott Wikipédia-változatok és hírek, megbízhatósági betűvel) | a jegyzet a forrásait változatszámmal sorolja fel; a `meta` a házelnök-választás oldalát adja meg (oldid=1392574301) | csak tények | tertiary |
| `nara` | National Archives | az elektori kollégium eredményei (az elnökök és alelnökök névalakja) | https://www.archives.gov/electoral-college/results | közkincs | official |
| `wh` | The White House | The Cabinet (az oldal 2026-10-01-jén módosult) | https://www.whitehouse.gov/administration/the-cabinet/ | amerikai kormányzati mű | official |
| `sencab` | U.S. Senate | kabinetjelölések, kilenc tábla 1977–2026 | https://www.senate.gov/legislative/nominations/Trump_47_cabinet.htm | amerikai kormányzati mű | official |
| `wpcab` | Wikipedia | Second cabinet of Donald Trump (1393775997), Cabinet of the United States (1385243396) | https://en.wikipedia.org/w/index.php?title=Second_cabinet_of_Donald_Trump&oldid=1393775997 | CC BY-SA 4.0 | tertiary |
| `wpwhcos`, `wpdci`, `wpcia`, `wpomb`, `wpdni` | Wikipedia | White House Chief of Staff (1392284066); Director of Central Intelligence (1391424196); Director of the Central Intelligence Agency (1390546772); Office of Management and Budget (1389727730); Director of National Intelligence (1392460393) | https://en.wikipedia.org/w/index.php?oldid=<változat> | CC BY-SA 4.0 | tertiary |
| `wpbio` | Wikipedia | hét tisztségviselő születési éve, valamint Andy Card és Andrew Card Jr. azonossága (1387400554, 1387409732, 1388048665, 1383148913, 1391414954, 1392487769, 1388959425, 1393637181) | https://en.wikipedia.org/w/index.php?oldid=<változat> | CC BY-SA 4.0 | tertiary |
| `senv117` | U.S. Senate | név szerinti szavazások, 117. Kongresszus, 1. ülésszak (a DNI megerősítésének napja 2021-ben) | https://www.senate.gov/legislative/LIS/roll_call_lists/vote_menu_117_1.xml | amerikai kormányzati mű | official |
| `scotus` | Supreme Court of the United States | Justices 1789 to Present | https://www.supremecourt.gov/about/members_text.aspx | amerikai kormányzati mű | official |
| `sennom` | U.S. Senate | Supreme Court Nominations (1789–Present) | https://www.senate.gov/legislative/nominations/SupremeCourtNominations1789present.htm | amerikai kormányzati mű | official |
| `wpj` | Wikipedia | List of justices of the Supreme Court of the United States (a változatszám a `meta.sources` sorában) | https://en.wikipedia.org/wiki/List_of_justices_of_the_Supreme_Court_of_the_United_States | CC BY-SA 4.0 | tertiary |

A congress-legislators közösségi, hivatalos iratokból gondozott nyílt adatkészlet; a szerződés három forrásfajtája közül az
`academic` áll hozzá a legközelebb, ezért ide soroltam. **A DW-NOMINATE a Voteview statisztikai becslése** a név szerinti
szavazásokból, nem hivatalos ideológiai besorolás; megjelenítésekor a hivatkozás kötelező, szövege a `meta.cite.vv` mezőben és a
`fedVoteviewCitation()` függvényben: „Lewis, Jeffrey B., Keith Poole, Howard Rosenthal, Adam Boche, Aaron Rudkin, and Luke Sonnet
(2026). Voteview: Congressional Roll-Call Votes Database. https://voteview.com/”.

## 3. A stage-bemenetek újraépítése a nyers adatokból

A felderítő szkriptek változatlan másolatai (a `cmp` szerint azonosak az eredetivel):

- `tools/data/us/stage/congress/`: `run_all.sh`, `get.sh`, `wiki.sh`, `yaml2json.py`, `parse_clerk.py`, `parse_senate.py`,
  `parse_legislators.py`, `parse_wiki120.py`, `fetch_newcomers.py`;
- `tools/data/us/stage/executive-courts-ec/`: `run_all.sh`, `get.sh`, `tables.py`, `parse_executive.py`, `parse_ec.py`,
  `build_ec_derived.py`, `parse_cabinet.py`, `parse_scotus.py` (a `tables.py`, `parse_executive.py`, `parse_ec.py` és
  `build_ec_derived.py` másolatát egy másik építő tette oda; azonosak az eredetivel).

Saját előkészítő szkript (nem felderítő másolat): `tools/data/us/stage/congress/stage_fed_house_service.py` – a Clerk szolgálati
táblázatát (PDF) alakítja táblává (`stage/congress/fed_house_service_119.csv`, 437 sor); a `pdftotext` program kell hozzá
(poppler-utils, itt 24.02.0). A lábjegyzeteket nem írja a táblába, semmit nem javít és nem pótol.

A másolt `run_all.sh` és `get.sh` fájlokban a felderítés abszolút útvonalai állnak (a másolat ezért dokumentáció); az alábbi parancsok
ugyanazokat a lépéseket a másolatokból futtatják. Ezeket lefuttattam egy üres ideiglenes stage-könyvtárba: az építő mind a 17
bemenete **bájtra azonos** lett a használt stage-fájlokkal. Azóta két bemenet jött hozzá: a `stage/hist/federal/cabinet.csv` (a kezdőnapok
kormánytáblája, `tools/data/us/stage/hist/federal/`) és a `stage/executive-courts-ec/cabinet_rank_persons.csv` (nyolc születési év, `README-fixes.md`).

```
B=tools/data/us/.work     # a raw és a stage könyvtár közös gyökere
C=tools/data/us/stage                            # a másolt szkriptek

# --- congress család (kb. 20 másodperc; hálózat nélkül, ha a gyorsítótár teljes)
R=$B/raw/congress; S=$B/stage/congress; mkdir -p $S/json
for f in legislators-current legislators-historical executive; do
  python3 -I $C/congress/yaml2json.py <a yaml csomag könyvtára> $R/legislators/$f.yaml $S/json/$f.json; done
python3 -I $C/congress/parse_clerk.py $R/clerk/MemberData.xml $R/clerk/unofficial-120-member-elect-data.xml $R/clerk/html/Members.html $S
python3 -I $C/congress/parse_senate.py $R/senate $S
python3 -I $C/congress/parse_legislators.py $S/json $R/voteview/HSall_members.csv $S
python3 -I $C/congress/parse_wiki120.py $R/wikipedia/120th_United_States_Congress.wikitext.json $S/people.csv $S/senate_roster_119.json $S
python3 -I $C/congress/fetch_newcomers.py $R/wikipedia/120th_United_States_Congress.wikitext.json $S $R/wikipedia $R/wikidata
python3 -I $C/congress/stage_fed_house_service.py $B/raw $B/stage

# --- executive-courts-ec család
R=$B/raw/executive-courts-ec; S=$B/stage/executive-courts-ec; mkdir -p $S/_work
for y in 1789 $(seq 1792 4 2024); do python3 -I $C/executive-courts-ec/tables.py $R/archives/ec/$y.html $S/_work/ec_$y.json >/dev/null; done
python3 -I $C/executive-courts-ec/parse_executive.py $R/congress-legislators/executive.yaml $S
python3 -I $C/executive-courts-ec/parse_ec.py $S/_work $S
python3 -I $C/executive-courts-ec/build_ec_derived.py $S $B/raw/census-people/apportionment/apportionment.csv
python3 -I -B $C/executive-courts-ec/parse_cabinet.py $R $S
python3 -I -B $C/executive-courts-ec/parse_scotus.py $R $S
```

Megjegyzések a parancsokhoz:

- A `yaml2json.py` első argumentuma az a könyvtár, amelyben a `yaml` csomag van. A felderítés egy helyben kicsomagolt PyYAML 6.0.5-öt
  használt (`tmp/congress/pylib`, 3,3 MB – ezt nem másoltam a tárba); a rendszer PyYAML 6.0.1 csomagjával, egy üres könyvtárat megadva
  ugyanaz a kimenet keletkezik (kipróbálva). A `parse_executive.py` a rendszer `yaml` csomagját, a `tables.py`, a `parse_cabinet.py` és
  a `parse_scotus.py` a `bs4` és az `lxml` csomagot használja.
- A `-B` kapcsoló azért kell a két utolsó parancshoz, mert a saját könyvtárukból töltik be a `tables.py` modult, és enélkül
  `__pycache__` könyvtárat írnának a tárba.
- A `fetch_newcomers.py` két Wikidata-lekérdezése gyorsítótárazott (`raw/congress/wikidata/newcomers_120*.json`); hálózatot csak akkor
  használ, ha ezek hiányoznak.
- Melyik szkript melyik bemenetet adja: `yaml2json.py` → `json/executive.json`; `parse_clerk.py` → `house_roster_119.json`,
  `house_members_elect_120.json`, `house_committees_119.json`; `parse_senate.py` → `senate_roster_119.json`,
  `senate_committees_119.json`, `senate_leadership_119.json`; `parse_legislators.py` → `people.csv`, `terms.csv`; `parse_wiki120.py`
  → `senate_120_wikipedia.json`; `fetch_newcomers.py` → `newcomers_120_wikidata.json`; `stage_fed_house_service.py` →
  `fed_house_service_119.csv`; `parse_executive.py` → `presidents_vps.json`; `tables.py` + `parse_ec.py` + `build_ec_derived.py` →
  `ec_elections.json`; `parse_cabinet.py` → `cabinet_2026-12.json`, `cabinet_nominations_1977_2026.csv`; `parse_scotus.py` →
  `justices.json`.
- A nyers gyorsítótár feltöltése: `get.sh <url> <relatív útvonal>` (meglévő fájlt nem tölt le újra), a Wikipédia-szócikkekhez
  `wiki.sh "<cím>" <név>`. A szükséges nyers fájlok: `raw/congress/clerk/` (`MemberData.xml`,
  `unofficial-120-member-elect-data.xml`, `html/Members.html`, `Terms_of_Service.pdf`), `raw/congress/senate/` (`senators_cfm.xml`,
  `cvc_member_data.xml`, 27 `committee_memberships_*.xml`, `html/senators_leadership.htm`, `html/senators_Class_*.htm`),
  `raw/congress/legislators/*.yaml`, `raw/congress/voteview/HSall_members.csv`,
  `raw/congress/wikipedia/120th_United_States_Congress.wikitext.json`, `raw/congress/wikidata/newcomers_120*.json`;
  `raw/executive-courts-ec/archives/ec/<év>.html`, `congress-legislators/executive.yaml`, `whitehouse/the-cabinet.html`,
  `senate/cabinet/*_cabinet.html`, `senate/SupremeCourtNominations1789present.html`, `supremecourt/members_text.html`,
  `wikipedia/List_of_justices_of_the_Supreme_Court_of_the_United_States.json`. Az URL-ek a 2. szakasz táblájában vannak.
- A kutatási jegyzet felhasznált tényei (`research/facts-2026-notes.json`) és táblái (`research/facts-federal-2026-data/`: `senate_120th_roster.csv`,
  `senate_2026_elections.csv`, `house_120th_roster.csv`, `house_2026_districts.csv`, `caucus_members_wikipedia.csv`) kész bemenetek; a kutatás saját szkriptjei (`tmp/facts-federal-2026/`) nem tartoznak a két
  felderítő családhoz, ezeket nem másoltam.

## 4. Az építő ellenőrzései (mind teljesül)

- **Szenátus:** 100 hely; osztályok 33 / 33 / 34; minden tagállamnak két különböző osztályú helye van; lejárati évek 2031 / 2027 / 2029.
- **Képviselőház:** 435 szavazó és 6 nem szavazó hely mindkét Kongresszusban, a közös körzetsorrendben, hiány és ismétlés nélkül.
- **119. Kongresszus, 2026-12-31:** Szenátus 52 R / 46 D / 2 I (frakciók: 52 / 48); Képviselőház 217 R / 213 D / 1 I / 4 üres – a
  Clerk saját összesítőjével is egyezik –, a független képviselő a republikánus frakcióban ül; küldöttek 3 R / 3 D; üres helyek: CA-34,
  CO-4, FL-20, TX-23.
- **120. Kongresszus:** Képviselőház 260 D / 175 R, küldöttek 4 D / 2 R; Szenátus 54 D + 2 I / 44 R (frakciók: 56 / 44) – a Wikipédia
  saját összesítőjével is egyezik; egy személy sem szerepel két helyen.
- **Kilenc hivatalban lévő bíró** kilenc külön helyen; kinevezőik pártja 6 R / 3 D; 121 megbízatás, 116 személy; nincs átfedés egy
  helyen belül.
- **Születési év:** a 119. Kongresszus mind az 537 tagjának van; a 120. Kongresszus tagjai közül hétnek nincs – ők a `miss.b` listán
  állnak (`fedMissing().born`). Nem: egy megválasztott képviselőnek nincs (`miss.x`).
- A 119. Kongresszus minden tagjának van futó ciklusa a ciklustáblában, a hely tagállamában, a névsorral egyező párttal és frakcióval,
  és van DW-NOMINATE pontszáma.
- A Clerk szolgálati táblázatának 437 sora (431 + 5 + 1) egyértelműen azonosítja a 437 betöltött helyet, a pártja egyezik a névsoréval.
- Elnökök: 69 elnöki és 62 alelnöki ciklus, 80 személy; az elnöki sor 1789-04-30-tól 2029-01-20-ig hézag és átfedés nélkül tart (az
  első alelnöki ciklus 1789-04-21-én kezdődik).
- Kormány: 22 poszt mind betöltve; a Fehér Ház oldalán 21 tag; a kabinetjelölések táblája 241 sor.
- Vezetők: a házelnöki poszton a 120. Kongresszusra csak 2-es állapotú (bejelentett jelölt) sor áll, az ideiglenes szenátusi elnöknek
  nincs sora; a kutatási jegyzet megfelelő sorai „TBD” értékűek (ha megváltoznak, az építő megáll).
- A valós nevek listája (`fedRealNames()`): 3 347 névalak; minden személy közismert és formális neve benne van.
- Egyik nap-oszlopban sem esik valódi adat a hiányt jelző 0 értékre.
- A bemenetek mérete rögzített (például a congress-legislators 12 771 személy és 45 538 ciklus; 522 csoportsor; 441 megválasztott
  hely): ha egy forrás megváltozik, az építő megáll, és nem ír ki fájlt.

A teszt ugyanezeket az összegeket az olvasón át számolja újra, és kézzel, a forrásfájlokból ellenőrzött értékeket is vizsgál (például:
Sanders −0,546 / −0,429 és Johnson 0,566 / 0,033 a Voteview nyers sorából; Rubio 99–0, Bessent 68–29, Hegseth 51–50 a Szenátus
táblájából; Hoyer 1981-05-19, Pelosi 1987-06-02, Pallone 1988-11-08 a Clerk szolgálati táblázatából; a négy üres hely elődei és a
megüresedés napjai a Clerk névsorából; Jay, Marshall, Rehnquist, Roberts és Jackson esküje a supremecourt.gov listájáról). A ciklusokból
számolt névsorok a történelmi kezdőévekhez: 1993-01-06 Képviselőház 258 D / 176 R / 1 I, Szenátus 57 / 43; 1995-06-01 Képviselőház
231 R / 203 D / 1 I, Szenátus 54 / 46; 2001-01-01: 432 + 5 / 100; 2009-01-01: 434 + 5 / 99; 2017-01-01: 433 + 6 / 100; 2021-01-01:
430 + 6 / 100; 2025-01-01: 429 + 6 / 100; 2026-12-31: 431 + 6 / 100 (azonos a hivatalos névsorokkal).

## 5. Az oszlopok státusza

`doc` = forrásból átvett érték; `est` = becslés vagy szabállyal származtatott érték; `mixed` = soronként eltér (a sor jelzőoszlopa vagy
a megjegyzés mondja meg). Ugyanez gépi formában a `meta.status` mezőben van.

| oszlop | státusz | megjegyzés |
|---|---|---|
| `par`, `geo` | doc | a magyar pártnevek saját fordítások (`hu`: est) |
| `P.n`, `P.a`, `P.g`, `P.w`, `P.src` | doc | a forrás a `P.src` kódból a `meta.psrc` táblán át |
| `P.b`, `P.x` | doc | 0, 3 kód: congress-legislators; 1, 2 kód: Wikidata (harmadlagos); 5 kód: születési év a Wikipédiáról (harmadlagos), nem nincs; 4, 6, 7 kód: nincs adat |
| `P.d1`, `P.d2`, `NP` | est | a Voteview becslése, nyers érték × 1000; a hivatkozás kötelező |
| `T.p`, `T.k`, `T.s`, `T.u`, `TH`, `TC`, `TA` | doc | congress-legislators |
| `TP` | est | a teljes ciklustörténetből, a 31 napos hézagszabállyal |
| `C119.H`, `C119.D` | doc | Clerk névsor; `b`, `n`: Clerk szolgálati táblázat; `t`: a congress-legislators futó ciklusa |
| `C119.S` | doc | senate.gov; `t`: congress-legislators |
| `C119.vac` | doc | Clerk |
| `C119.long` | est | a négyéves ciklus ténye harmadlagos (kutatási jegyzet), a zárónap számolt |
| `C120.H`, `C120.D` | doc | a Clerk nem hivatalos megválasztott-listája |
| `C120.S`, `C120.sp` | doc | harmadlagos (Wikipédia, kutatási jegyzet) |
| `CL.exp` / `CL.next` | doc / est | a lejárati év a senate.gov osztályoldalairól; a következő választás éve az osztályból számolt |
| `K` | doc | `K.ratio`: mixed – képviselőházi arány hivatalos (doc), szenátusi a felsorolt tagokból számolt (est); `K.rank`: mixed – a szenátusi rangidős kisebbségi tag a forrás megjelölése (doc), a képviselőházi a kisebbségi lista első helye (est) |
| `KM` | doc | Clerk, senate.gov |
| `LT`, `L` | doc | a sor ötödik eleme a forrás; a 120. Kongresszus sorai harmadlagosak, állapotjelzővel |
| `LHT`, `LH` | doc | `LH.end`: mixed – a sor ötödik eleme 1, ha a véget szabály adta |
| `CA`, `CM` | doc | harmadlagos (Wikipédia, a változatszám a `CA` sorában) |
| `EX` | doc | congress-legislators executive.yaml; a névalak a NARA listájáról |
| `CP`, `CC`, `CE`, `ADM`, `CH` | doc | `CC`: a betöltő és a megerősítés forrása soronként; a hivatalba lépés napja harmadlagos |
| `SC` | doc | `SC.seat`: est (a Szenátus „To Replace” oszlopának láncolása, nem hivatalos számozás) |
| `PEND` | mixed | soronként állapot (`doc`, `ann`, `exp`), megbízhatósági betű és forrás |
| `miss`, `REC` | doc | – |

## 6. A névsorforrások egyeztetése – minden eltérés

A 119. Kongresszus névsorát három forrás adja: a Clerk (Képviselőház), a senate.gov (Szenátus) és a congress-legislators (mindkettő).
**A betöltött helyeken a személy, a hely, a párt, a frakció és – ahol a Clerk közli – az eskü napja egyetlen esetben sem tér el**; a
congress-legislators 2026-12-31-én futó ciklusai pontosan a két hivatalos névsor 537 tagját adják. A 120. Kongresszusnál a Clerk
megválasztott-listáját hely szerint vetettem össze a Wikipédia névsorával (441 sor) és 2026-os választási táblájával (440 sor; Puerto
Rico helye nem volt választáson). Egy név akkor számít azonosnak, ha a személy valamelyik ismert névalakja (a közismert, a formális vagy
a Clerk által írt alak) ékezettől, írásjeltől és utótagtól eltekintve megegyezik a másik forráséval – a Clerk formális és a Wikipédia
közismert alakja (például Harold, illetve Hal Rogers) tehát nem eltérés, a csomag mindkettőt hordozza. Így a névsor mind a 441 helyén
azonos a személy (6 pártjelölés tér el); a választási táblában 438 azonos, 1 helyen csak az első és az utolsó névelem egyezik, 1 helyen
becenév áll. Az összes eltérés a `REC` táblában van (`fedReconciliation()`), itt teljes egészében:

**119. Képviselőház – az előd távozásának napja (Clerk ↔ a congress-legislators ciklusvége), 6 sor:**
CA-1: 2026-01-06 ↔ 2026-01-05 · FL-1: 2025-01-03 ↔ 2024-11-13 · GA-13: 2026-04-22 ↔ 2026-04-21 · OK-1: 2026-11-27 ↔ 2026-11-30 ·
TN-7: 2025-07-20 ↔ 2025-07-21 · TX-18: 2025-03-05 ↔ 2025-03-04. Ezek ma betöltött helyek: a csomag a ciklustáblában a
congress-legislators napját hordozza. A Clerk napja csak a négy ma is üres helynél szerepel (`C119.vac`); ott a két forrás egyezik.

**119. Képviselőház – a jelenlegi szolgálat kezdete (Clerk szolgálati táblázat ↔ a cikluslánc első napja), 3 sor:**
MD-5: 1981-05-19 ↔ 1981-01-05 · CA-11: 1987-06-02 ↔ 1987-01-06 · NJ-6: 1988-11-08 ↔ 1987-01-06. Ezeknél a congress-legislators a
ciklus közben kezdődött első mandátumot a Kongresszus első napjától rögzíti. A további 434 helyből 289-en a két érték azonos, 145-ön a
Clerk napja legfeljebb 50 nappal korábbi – ez nem adateltérés, hanem eltérő meghatározás: a Clerk a rendes ciklust január 3-tól (90 hely),
az időközi választáson nyert mandátumot a választás napjától számítja, a ciklustábla pedig az alakuló ülés, illetve az eskü napjától. A
helyek `since` mezője a Clerk értéke.

**119. Szenátus:** nincs eltérés (0 sor).

**120. Szenátus, 2 sor:** MN-1 és MN-2 pártjelölése a Wikipédián DFL, a csomag kódja D.

**120. Képviselőház, 9 sor:** MN-1 … MN-5 pártjelölése: Clerk D ↔ Wikipédia DFL (5 sor) · Puerto Rico: Clerk D ↔ Wikipédia PPD/D ·
AZ-8 név: Clerk „Abraham J. Hamadeh” ↔ választási tábla „Abe Hamadeh” (ugyanaz a személy, becenévvel) · AS névalak: Clerk „Aumua Amata Coleman Radewagen” ↔ „Amata
Radewagen” · Puerto Rico ciklusa: a Clerk megválasztott-listája 2026-11-03-i megválasztást, a congress-legislators 2027-01-03-i
ciklusvéget közöl ↔ a kutatási jegyzet szerint a ciklus négyéves, a hely 2026-ban nem volt választáson (a ciklus vége 2029-01-03). A
csomag az utóbbit követi (`C119.long`), mert a Clerk listája minden helyre egységesen ugyanazt a választási napot írja.

**Bizottságok – hivatalos helyarány ↔ felsorolt tagok, 6 sor:** AG00 29/25 ↔ 29/24 · GO00 26/21 ↔ 25/21 · II00 25/20 ↔ 24/20 ·
WM00 26/19 ↔ 25/18 · IG00 15/12 ↔ 15/11 · QJ00 5/3 ↔ 5/2 (betöltetlen bizottsági helyek).

**Vezetők, 1 sor:** House Republican Policy Committee Chair – a hivatalos névsor szerint Jay Obernolte, a congress-legislators nyitott
sora szerint Kevin Hern. A csomag a hivatalos névsort követi; a korábbi vezetők táblájában a nyitott sort az építő szabállyal zárja le
(2026-11-30, jelzőbittel).

**Csoportlisták, 9 sor:** a kutatási tábla hét sorában a tag neve mellett téves 120. kongresszusi hely áll (névrokon vagy más személy
helye); az építő név szerint azonosít: CPC „Texas-35” → Chuy García · CPC „North Carolina-1” → Danny Davis · NDC „Minnesota-1” → Julie
Johnson · RSC „Utah-2” → Barry Moore · RSC „Illinois-15” → Max Miller · RSC „Texas-22” → Troy Nehls · HFC „Utah-2” → Barry Moore.
A megválasztott új tagok száma a listán: BDC – kutatási jegyzet 11 ↔ név szerint 14; HFC – 9 ↔ 3.

**Kormány, 2 sor:** az energiaügyi miniszter hivatalba lépése: 2025-02-03 ↔ a másik Wikipédia-oldalon „4 Feb” · OMB névalak: Fehér Ház
„Russ Vought” ↔ Wikipédia „Russell Vought”.

**Függő változások, 1 sor:** MN-3 megüresedése: a Wikipédia-névsor megjegyzése szerint a képviselő 2027-01-03-ig tag ↔ a kutatási
jegyzet szerint 2027-01-04-én lép át a Szenátusba (a csomag: 2027-01-04).

A források további sajátosságai, amelyek nem eltérések, de az értelmezéshez kellenek:

- A congress-legislators vezetői sorai átfedhetnek (az ideiglenes szenátusi elnöknél 2021–2025 között), a szenátusi többségi
  frakcióvezető-helyettes sorában 2019–2021 között hézag van, az „Assistant …” megnevezések kulcs nélkül maradtak.
- A szenátusi bizottsági XML a két független szenátort D párttal írja; a csomag pártja a névsorból (I), frakciója D.
- A Clerk fájljában Amerikai Szamoa helykódja `AQ00`; a csomag a postai kódot (AS) használja.
- A felderítés katalógusa 12 bioguide nélküli új szenátort említ, a stage-fájlban 11 van; a csomag a fájlt követi.
- A Clerk és a kutatás fájljai a távozás okát is közlik; ezt az építő szándékosan nem veszi át.
- A Szenátus kabinettáblájában egy nyilvánvaló elírás van (Tom Vilsack megerősítése: „Feb 23, 3021”); az építő 2021-02-23-ként olvassa,
  és megáll, ha a sor megváltozik. Az összevont „Marty Walsh Julie Su” cellát két sorra bontja (a második sorban nincs dátum). Mindkét
  beavatkozás a `meta.notes` listában is szerepel.

## 7. Ahol a szerződés választást hagyott

- **Kezdő névsor:** a 119. Kongresszus 2026-12-31-i állapota; a 120. megalakulása `PEND` sor (`congress`, 2027-01-03, `doc`). A „jelenlegi
  tag” jelzőt nem tárolom külön: `fedMembers(119)` adja.
- **A 120. Kongresszus vezetői (`L`):** állapot 0 = hivatalban (az alelnök mint a Szenátus elnöke); 1 = a frakció megválasztotta; 2 =
  bejelentett jelölt (a házelnöki posztra mindkét párt jelöltje); 3 = csak a Wikipédia nevezi meg. Az ideiglenes szenátusi elnöknek
  nincs sora. A `fedLeaderRows()` csak a 0 és 1 állapotú sorokat adja vissza.
- **Névalak:** `n` a közismert alak (a forrásokban rögzített Wikipédia-cím; ennek híján becenév + családnév; az elnököknél a NARA
  alakja), `a` a formális alak, ha lényegesen eltér. A `fedRealNames()` mindkettőt, a „keresztnév családnév” rövidítést, az idézőjeles
  becenevet és az ékezet nélküli változatot is tartalmazza, mert a motor pontos szövegegyezéssel zár ki neveket.
- **A szolgálat kezdete (`since`):** képviselői helyen a Clerk dokumentált értéke; szenátusi helyen a cikluslánc eleje (becslés: azonos
  kamara és tagállam, legfeljebb 31 nap hézag; a csomag ciklusai között 18 napnál hosszabb és 217 napnál rövidebb hézag nincs).
- **Puerto Rico:** a képviselő (Resident Commissioner) ciklusa négyéves; a hely mindkét Kongresszusban a 2025-01-03 → 2029-01-03
  ciklust mutatja, a ciklustábla a forrás kongresszusonkénti rekordját. A választási szabály a szabálycsomag dolga.
- **Minnesota 1. osztályú szenátusi helye:** az alakuláskor még a távozó szenátor ül ott; a lemondás (2027-01-03), a kinevezés
  (2027-01-04) és az MN-3 megüresedése `PEND` sor (`ann`), az időközi választás napja (2027-11-02) a `C120.sp` táblában van.
- **Tennessee 1. osztályú helye:** a megüresedés várható napja a kormányzói beiktatásé (2027-01-16: kutatási kormányzótábla és Wikidata; a szenátusi helyekről
  szóló kutatási jegyzet 2027-01-17-et ír, az eltérés a `REC` listában áll), az utód nincs megnevezve: `PEND` sor `exp` állapottal, a
  betöltést a motor szimulálja. Az időközi választásnak nincs pontos napja a forrásokban, ezért nem szerepel.
- **Kormány:** 22 poszt = a 15 minisztérium az utódlási sorrendben, a Fehér Ház kabinetfőnöke és hat kabinetrangú poszt (EPA, OMB,
  DNI, CIA, USTR, SBA). A `basis` mező: 0 = a szenátusi megerősítés dokumentált; 1 = a Fehér Ház oldala nevezi meg, a megerősítés napja
  nincs előkészítve; 2 = csak harmadlagos forrás (a kabinetfőnök, akit a Fehér Ház oldala nem sorol fel). A `since` a hivatalba lépés
  napja (harmadlagos), ennek híján a megerősítésé. A források megjegyzései és indoklásai nem kerülnek a csomagba.
- **A kormány története:** csak a Szenátus döntései (`CH`). Történelmi napra kormányösszetételt a csomag nem állít: a
  `fedLastConfirmedOn(nap)` azt adja meg, kit erősítettek meg utoljára az adott poszton a hivatalban lévő kormányzat alatt – ez nem
  állítás arról, hogy az illető azon a napon még hivatalban volt. Kivétel a `CE` tábla (`fedCabinetRankHolders()`): nyolc kabinetrangú tisztségviselőről
  mondja ki, hogy az adott kezdőnapon betöltötte a posztot, a hivatalba lépés napjával. Az öt kezdőnap teljes kormánytáblája a `history.json` része.
- **Nem került a csomagba:** albizottságok (109 + 70), a Szenátus nem szenátor tisztviselői, a bizottsági elnökök vezetői sorként (a
  `K` táblában vannak), a csoportok elnökei.
- **Magyar megnevezések** (pártok, bizottságok, posztok, csoportok): saját fordítások, nem forrásadatok (`hu`: est).
- **Hiányzó nap:** a JSON-ban 0, az olvasóban `null`.

## 8. Ismert hiányok – a játék „nincs dokumentált adat” szöveget mutat

- **Születési év:** hét megválasztott új képviselőnek nincs (Chris Gober, Patty García, Leticia Gutierrez, Johnny Garcia, Nancy Lacore,
  Austin Rogers, Jessica Hart Steinmann); **nem:** Jessica Hart Steinmann (TX-8), neki Wikidata-azonosítója sincs. A csak kormánytagként
  szereplő 190 személynek sem születési éve, sem neme nincs, a hét csak kezdőnapi betöltőként szereplő személynek neme nincs; a 115 bírónak neme nincs.
- **Azonosítók:** a 11 új szenátornak még nincs bioguide-azonosítója; az elnökök és alelnökök közül 25-nek nincs Wikidata-száma.
- **DW-NOMINATE:** a 120. Kongresszus új tagjainak és a nem törvényhozóknak nincs pontszámuk (1 838 személynek van; 49 személyé a nyers
  `HSall_members.csv` fájlból, bioguide szerint). Kongresszusonkénti Nokken–Poole-pontszám 1 791 személyhez van a 103. Kongresszustól (`NP` tábla,
  `fedNokkenPoole`); mindkettő külső becslés (Voteview), a hivatkozás kötelező. 1993 előtti kongresszusi pontszám nincs a csomagban.
- **A 120. Kongresszus házelnöke és ideiglenes szenátusi elnöke:** nem dokumentált (csak jelöltek, illetve semmi).
- **Tennessee leendő szenátora** és az MN-3 időközi választásának napja: nincs megnevezve, illetve kitűzve.
- **A négy üres képviselői hely** (CA-34, CO-4, FL-20, TX-23) időközi választásának napja nincs az előkészített forrásokban.
- **Kormány:** öt kabinetrangú tisztviselő (EPA, OMB, CIA, USTR, SBA) megerősítésének napja és szavazata nincs előkészítve; a DNI
  megerősítésének napja harmadlagos, szavazat nélkül. A kormány történetéből hiányzik a távozás napja, a megbízott vezetők, a
  kabinetrangú posztok (a `CE` nyolc sora kivételével) és minden 1977 előtti adat – a kezdőnapok kormánya a `history.json`-ban van.
- **Korábbi vezetők (`LH`):** a forrás nem teljes – a legkorábbi sor posztonként: képviselőházi kisebbségi frakcióvezető-helyettes
  2003, szenátusi kisebbségi frakcióvezető-helyettes 2005, szenátusi többségi és kisebbségi vezető és többségi frakcióvezető-helyettes
  2007, házelnök, képviselőházi többségi és kisebbségi vezető és többségi frakcióvezető-helyettes 2011, ideiglenes szenátusi elnök 2015,
  a pártposztok 2019 vagy később. A `fedLeaderOn()` ezek előtt −1-et ad (például a 2009-es kezdőév házelnöke nem dokumentált).
- **Bizottságok:** a szenátusi helyarány a felsorolt tagokból számolt; a képviselőházi rangidős kisebbségi tag származtatott; négy közös
  bizottsági félnek (IT00, JP00, JSEC00, JSLC00) nincs megjelölt elnöke, tizennégy testületnek nincs rangidős kisebbségi tagja a
  forrásban (−1).
- **Csoportok:** az RSC, a HFC és az RGG nem ad ki hivatalos taglistát (sajtóból összeállított Wikipédia-listák; az RSC listája 150 név
  a közölt 188-ból); a 120. Kongresszusra egyik csoport sem tett közzé névsort; a CBC, a CHC, a Main Street Caucus és a Hispanic
  Conference tagjairól nincs személyenkénti adat. A listákon négy olyan sor van, amelynek személye 2026-12-31-én már nem tag, és a 120.
  Kongresszusba sem választották meg.
- **A mandátum eredete (`how`):** a forrás csak a szenátusi kinevezést és időközi választást jelöli; a képviselőházi időközi
  választásokat nem.
- **A szolgálat kezdete a Szenátusban és a történelmi névsorokban** becslés; a ciklustábla kezdőnapja az alakuló ülés vagy az eskü
  napja, néhány régi, ciklus közben kezdődött mandátumnál a Kongresszus első napja (lásd a 6. szakasz három sorát).
- **A távozás oka** szándékosan sehol nem szerepel.

## 9. Tudnivalók az olvasóról (`src/usa/pack-people-fed.ts`)

Betöltéskor nem végez munkát; minden tábla az első híváskor épül fel, és gyorsítótárazott (a 119. Kongresszus helyei kb. 15 ms).
A visszaadott tömbök és objektumok közösek: a hívó ne módosítsa őket.

- **Személyek:** `fedPeople()`, `fedPersonCount()`, `fedPerson(row)` → `{row, name, formal, born (0 = nincs), sex (0 férfi, 1 nő,
  2 nincs adat), bioguide ('' = nincs), wikidata ('' = nincs), src}`; `fedRowByBioguide(id)` (−1 = nincs); `fedPersonSources(row)`;
  `fedNominate(row)` → `[dim1, dim2]` vagy `null`; `fedVoteviewCitation()`; `fedMissing()` → `{born, sex}` személysorok.
- **Ciklusok 1993 óta:** `fedTerms(row)`, `fedAllTerms()` → `{i, row, ch 'H'|'S', st, n, party, caucus, start, end, how, spans}`
  (`end` a ciklus utáni első nap; `how`: 1 kinevezés, 2 időközi választás, 0 = a forrás nem jelöli); `fedTermParty(t, nap)` a cikluson
  belüli pártváltással; `fedServiceStart(t)` (becslés); `fedSeatsOn(nap)` a történelmi kezdőévek névsorához (a betöltetlen helyek nem
  szerepelnek, a körzetszám az akkori beosztás szerinti).
- **Helyek:** `fedHouse(c)`, `fedDelegates(c)`, `fedSenate(c)` (c = 119 vagy 120) → `{key, ch, st, usps, n, row (−1 = üres), party,
  caucus, since, termCount, termStart, termEnd, how}`, szenátusi helynél még `{cls, expires, next, special}`. A kulcsok a motor
  tisztségkulcsai: `H:<ST>-<n>` (egyetlen körzetnél n = 0), `D:<ST>`, `S:<ST>-<osztály>`. `fedCongressDay(c)`, `fedVacancies()`,
  `fedMembers(c)` (személysorok halmaza), `fedSpecialElections()`.
- **Bizottságok:** `fedCommittees()` → `{code, ch, type, en, hu, maj, min, chair, ranking, vice, pair, members[{row, side, rank}]}`;
  `fedCommitteesOf(row)`.
- **Vezetők:** `fedLeadPosts()` (37 kulcs; a motor nyolc kulcsa – `spk`, `hmaj`, `hmin`, `hwh`, `smaj`, `smin`, `swh`, `ppt` – köztük
  van; a `hwh` és az `swh` a többségi, a `hmwh` és az `smwh` a kisebbségi frakcióvezető-helyettes); `fedLeadership(c?)` →
  `{congress, key, ch, side, hu, row, status, src}`; `fedLeaderRows(c, key)` csak a hivatalban lévő vagy megválasztott betöltőket adja
  (a 120. Kongresszus `spk` és `ppt` kulcsára üres tömb); `fedLeadershipHistory()`, `fedLeaderOn(key, nap)` (−1 = nem dokumentált).
- **Csoportok:** `fedCaucuses()` → `{code, en, hu, side, n119, n120, listPublic, rev, members}`; `fedCaucusesOf(row)`. A listák a
  119. Kongresszus tagságát tükrözik; a BDC listáján 14, a HFC listáján 3 megválasztott új tag is szerepel.
- **Elnökök:** `fedExecTerms()` → `{row, office 'P'|'VP', party, start, end, how 'el'|'succ'|'app'}`; `fedPresidentOn(nap)`,
  `fedVicePresidentOn(nap)`.
- **Kormány:** `fedCabPosts()`, `fedCabinet()` (2026-12-31, az utódlási sorrendben; `stt` mind a 22 poszton `'conf'`),
  `fedCabinetHistory()`, `fedLastConfirmedOn(nap)` (`null` 1977-01-20 előtt), `fedCabinetRankHolders()` (`{day, post, row, since, confirmed, src}`, 8 sor).
- **Bíróság:** `fedJustices()` → `{row, seat, chief, by, byParty, oath, end, nominated, confirmed, yeas, nays, oathMark}`;
  `fedSittingJustices()`; `fedCourtOn(nap)`.
- **Függő változások:** `fedPending(kezdőnap)` → `{day, kind, key, office, action, row, status 'doc'|'ann'|'exp', conf, src}`; öt sor:
  a 120. Kongresszus megalakulása (2027-01-03, doc), Minnesota három sora (2027-01-03 és 2027-01-04, ann), Tennessee (2027-01-16, exp).
- **Valós nevek:** `fedRealNames()` → 3 355 névalak rendezve, a motor `knownRealNames()` halmazához.
- **Forráseltérések:** `fedReconciliation()` → `{scope, key, field, a, b}` (40 sor); a fejléc: `fedMeta()`, `fedStates()`,
  `fedParties()`. A státusz és a forrás táblánként a `fedMeta().status`, illetve a `fedMeta().src` mezőben, személyenként a
  `fedPersonSources(row)` függvényben érhető el.
- **Állandó kulcs a mentésekhez:** `fedPersonKey(row)` és `fedRowByKey(key)` (−1 = nincs). A recept nem függ a sorok sorrendjétől:
  (1) a bioguide-azonosító, ha van (1 974 személy); (2) különben a Wikidata-azonosító (18 személy); (3) különben `x` + a
  `<név kulcsalakja>|<születési év vagy 0>|<az első tisztség jele>@<napsorszáma>|US` szöveg 32 bites FNV-1a értéke nyolc hexadecimális
  számjeggyel (323 személy: 197 kormánytag, 115 bíró, 11 elnök vagy alelnök). A név kulcsalakja: a közismert név ékezetek nélkül,
  kisbetűvel, a betűn és számon kívüli jelek helyén egy-egy szóközzel. Az első tisztséget a `fedFirstOffice(row)` adja (`P`, `VP`, `J`,
  `C:<posztkód>`, `H:<ST>`, `S:<ST>`; a legkorábbi nap, azonos napon a jel ábécérendje dönt). Példa: Stephen Miller →
  `stephen miller|0|C:WHCOS@20766|US` → `x88d7a503`. A 2 310 kulcs egyedi, ütközést nem kellett feloldani. A 3. eset kulcsa megváltozik,
  ha a forrás névalakja vagy az első dokumentált tisztség változik.
