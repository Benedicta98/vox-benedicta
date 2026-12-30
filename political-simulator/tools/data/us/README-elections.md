# `data/usa/elections.json` – választási történet (gazda: `hist`)

Építő: `tools/data/us/build-elections.mjs` · olvasó: `src/usa/pack-elections.ts` (benne az `apportion(pops, seats)`) ·
teszt: `tests/usa-data-elections.test.ts` · méret: **132 933 bájt** (keret: 230 000) · állapotnap: 2026-12-30.

```
node tools/data/us/build-elections.mjs          # 1–2 másodperc; kétszer futtatva bájtra azonos kimenet
node --test tests/usa-data-elections.test.ts    # 14 teszt
node_modules/.bin/tsc --noEmit
```

Bemenetek (hálózat nélkül): a `codec.mjs` `STAGE` könyvtára (`US_STAGE` felülírja), a 2026-os kutatási táblák a `tools/data/us/research`
könyvtárból (`US_RESEARCH` felülírja), és **három nyers fájl** a `RAW` könyvtárból (`US_RAW`):
`election-results/medsl-github/constituency-returns_1976-2016-president.csv` (az 1976–2000-es elnökválasztási összegek, 5.8),
`…_1976-2018-house.csv` és `…_1976-2018-senate.csv` (a hivatalban lévők és a 2008–2018-as sorok ellenőrzése, 5.10–5.11).
Minden ellenőrzés `must`: ha bármelyik megbukik, a fájl nem íródik ki.

## 1. Táblák

Területi sorrend: a közös gerinc (`stage/spine.json`, `st`). Az állami mátrixok az **első 51 egységet** (50 állam + DC, FIPS-sorrend)
tartalmazzák; minden hivatkozás gerincindex. A hosszú oszlopok `encInts` / `encStrs` kódolásúak, a rövidek sima tömbök vagy
soronként egy karakteres szövegek.

| tábla | tartalom | sorok | bájt |
|---|---|---|---|
| `ec` | elektori kollégium 1789–2024: évenkénti fejadatok, elnök- és alelnökjelöltek országos szavazatai, államonkénti elnöki és alelnöki szavazatok, eltérések | 60 választás, 160 elnökjelölt-sor, 142 alelnökjelölt-sor, 2 356 állami sor, 2 480 elnöki és 2 349 alelnöki szavazattétel, 136 eltérés | 34 160 |
| `ea` | elektorok száma helykiosztási időszakonként (az időszak utolsó választásán) | 23 időszak × 51 | 2 066 |
| `app` | a Ház helykiosztása 1789–2020, kiosztási népesség 1910–2020, a 2020-as hivatalos elsőbbségi lista (51.–445. hely) | 25 × 51, 12 × 51, 395 | 7 585 |
| `pres` | elnökválasztási szavazatok államonként 1976–2024 (D, R, összes, legnagyobb harmadik jelölt névvel; forrás évenként) | 13 × 51 = 663 | 13 122 |
| `house` | képviselőházi választás körzetenként 2012–2024 (nyertes pártja, előző birtokos, D és R arány, összes szavazat, jelzők) | 7 × 435 | 37 248 |
| `senate` | szenátusi választás versenyenként 2012–2024 (rendes és időközi, osztállyal) | 244 | 4 372 |
| `hagg`, `sagg` | országos összesítő ciklusonként 1976–2024: mandátumok, szavazatok, szavazatszám nélküli versenyek, induló és újraválasztott hivatalban lévők, pártváltások, szoros és nagy különbségű versenyek, a Háznál körzeti kilengés | 25 + 25 | 2 604 + 2 318 |
| `oth` | azonosítható harmadik párti és független győztesek 1976–2024 (név, a forrás címkéje) | 19 | 762 |
| `y26` | 2026: szenátusi versenyek (35; győztes, második helyezett), kormányzóválasztások (40: 36 állam, DC polgármestere, GU, MP, VI), a Ház helyei egységenként és országos adatai | | 2 828 |
| `mid` | félidős mérleg 1946–2026 (az elnök pártjának változása a két házban; a Háznál a csomag saját győztesszámaiból is) | 21 | 734 |
| `turn` | országos részvétel 1976–2024 (legmagasabb tisztségre leadott szavazat, szavazókorú népesség) | 24 (2022 hiányzik) | 881 |
| `bench` | kalibrációs mércék a `benchmarks.json` kulcsaival, a legtöbb érték a csomag javított soraiból számolva; évenkénti elnökválasztási, megyei és szenátusi–elnökválasztási sorok | | 6 292 |
| `bm` | a 2026-os tagállami népszavazások | 164 | 4 557 |
| `meta` | változat, állapotnap, 12 forrás, 172 oszlopstátusz, 16 megjegyzés | | 12 504 |

## 2. Források

| azonosító | kiadó és cím | URL | változat | licenc | fajta |
|---|---|---|---|---|---|
| `nara` | National Archives: Electoral College Results 1789–2024 (60 oldal) | https://www.archives.gov/electoral-college/results | letöltve 2026-12-30 | közkincs (szövetségi mű) | hivatalos |
| `census-app` | Census Bureau: 2020 Census Apportionment Results (1., A, C2 tábla, elsőbbségi értékek), CPH-2-1 3. tábla (1789–2010) | https://www2.census.gov/programs-surveys/decennial/2020/data/apportionment/ | 2021-04-26 | közkincs | hivatalos |
| `fec` | Federal Election Commission: Federal Elections 2002–2022 (Ház, Szenátus), 2004–2024 (elnök) | https://www.fec.gov/introduction-campaign-finance/election-results-and-voting-information/ | letöltve 2026-12-30 | közkincs | hivatalos |
| `clerk` | Clerk of the House: Statistics of the Presidential and Congressional Election, 2024 | https://clerk.house.gov/member_info/electionInfo/ | letöltve 2026-12-30 | közkincs | hivatalos |
| `medsl` | MIT Election Data and Science Lab: constituency returns 1976–2018 (GitHub-kiadás, a Clerk adataiból) | https://github.com/MEDSL/constituency-returns | letöltve 2026-12-30 | a tárolóban nincs licencfájl (a Dataverse-kiadás CC0 – ellenőrizetlen) | egyetemi |
| `legislators` | unitedstates/congress-legislators: a választás napján hivatalban lévők névsora (levezetett tábla) | https://github.com/unitedstates/congress-legislators | letöltve 2026-12-30 | CC0 1.0 | egyetemi |
| `cps` | Census Bureau, CPS Voting and Registration, A-1 idősor (szavazókorú népesség) | https://www2.census.gov/programs-surveys/cps/tables/time-series/voting-historical-time-series/a1.xlsx | letöltve 2026-12-30 | közkincs | hivatalos |
| `wp-senate26`, `wp-house26`, `wp-gov26`, `wp-midterm`, `wp-ballot26` | Wikipédia: 2026 United States Senate elections (1394001959), House of Representatives elections (1393874362), gubernatorial elections (1393674492), United States midterm election (1391222867), 2026 United States ballot measures | https://en.wikipedia.org/ (a pontos változat a `meta.sources`-ban) | a zárójeles változatszám | CC BY-SA 4.0 | harmadlagos |

A Wikipédiából csak tények (nevek, számok, kódok) kerülnek a fájlba, szöveg nem.

## 3. A szakaszolt bemenetek újraépítése a nyers gyorsítótárból

`R` = `RAW`, `S` = `STAGE` (lásd `codec.mjs`); a Python mindig `-I` kapcsolóval fut.

**executive-courts-ec** (a felhasznált felderítő szkriptek változatlan másolata: `tools/data/us/stage/executive-courts-ec/`:
`tables.py`, `parse_executive.py`, `parse_ec.py`, `build_ec_derived.py`):

```
mkdir -p $S/executive-courts-ec/_work
for y in 1789 $(seq 1792 4 2024); do python3 -I tables.py $R/executive-courts-ec/archives/ec/$y.html $S/executive-courts-ec/_work/ec_$y.json; done
python3 -I parse_executive.py $R/executive-courts-ec/congress-legislators/executive.yaml $S/executive-courts-ec
python3 -I parse_ec.py $S/executive-courts-ec/_work $S/executive-courts-ec
python3 -I build_ec_derived.py $S/executive-courts-ec $R/census-people/apportionment/apportionment.csv
```
Felhasznált kimenet: `ec_results_nara_full.json`, `ec_elections.json`, `ec_anomalies_from_nara.csv`, `electors_by_state.json`.

**census-people** (másolat: `tools/data/us/stage/census-people/parse_misc.py`, `check_apportionment.py`):

```
pdftotext -layout $R/census-people/apportionment/history/2010-cph-2-1-table-3.pdf $R/census-people/apportionment/history/2010-cph-2-1-table-3.txt
python3 -I parse_misc.py $R/census-people $S/census-people        # openpyxl kell hozzá
python3 -I check_apportionment.py $S/census-people
```
Felhasznált kimenet: `apportionment_seats_1789_2010.csv`, `apportionment_2020.csv`, `apportionment_pop_seats_1910_2020.csv`,
`apportionment_priority_values_2020.csv`.

**election-results** (a szkripteket a `lean` építő másolja a `tools/data/us/stage/election-results/` könyvtárba; itt csak hivatkozás;
az eredeti hely a felderítő `tmp/election-results/` könyvtára). A felhasznált kimenetek és szkriptjeik (`S` itt a
`stage/election-results`, `R` a `raw/election-results` könyvtár):

```
python3 -I fec_congress.py pylib . $R/fec $S/fec_congress_candidates_2002_2022.csv      # + …_totals.csv
python3 -I fec_president.py pylib . $R/fec $S
for y in 2016 2018 2020 2022 2024; do pdftotext -layout $R/clerk/statistics$y.pdf clerk$y.txt; python3 -I clerk_parse.py $y clerk$y.txt $S/clerk_congress_candidates_$y.csv; done
python3 -I sitting_members.py pylib <legislators-historical.yaml> <legislators-current.yaml> $S/sitting_members_on_election_day_1976_2024.csv
python3 -I stage_state_president.py $S/state_president_1976_2024.csv $R/medsl-github/constituency-returns_1976-2016-president.csv $S/fec_president_state_summary.csv $S/fec_president_general_candidates.csv
python3 -I stage_congress.py $S <medsl house csv> <medsl senate csv> $S/fec_congress_candidates_2002_2022.csv $S/sitting_members_on_election_day_1976_2024.csv $S/clerk_congress_candidates_2024.csv --medsl-until=2000
python3 -I wiki_race_tables.py {house|senate|governor} $S/wikipedia_<kind>_2026.csv $R/wikipedia/2026_…_elections.json
python3 -I wiki_midterm.py <page.json> $S/midterm_seat_change_wikipedia.csv
python3 -I benchmarks.py $S pylib $R/census-cps/a1.xlsx $R/census-cps/a9.xlsx
```
Felhasznált kimenet: `house_races_1976_2024.csv`, `senate_races_1976_2024.csv`, `sitting_members_on_election_day_1976_2024.csv`,
`state_president_1976_2024.csv`, `fec_congress_candidates_2002_2022.csv` és `…_totals.csv`, `midterm_seat_change_wikipedia.csv`,
`wikipedia_{senate,governors,house}_2026.csv`, `benchmarks.json`.

**research** (kézzel összeállított, forrásmegjelöléssel ellátott táblák, nem szkript terméke):
`facts-federal-2026-data/senate_2026_elections.csv`, `facts-federal-2026-data/house_2026_by_state.csv`, `facts-federal-2026.md`
(országos összesítők), `facts-states-2026.governors.csv`, `facts-states-2026.ballot-measures-2026.csv`.

## 4. Kemény ellenőrzések az építőben (mind teljesül)

- **Elektori kollégium:** mind a 60 évben az állami elektorszámok összege = a NARA létszáma, az elnök- és az alelnökjelöltek állami
  szavazatainak összege = az országos összeg; 1964 óta 538; **2024: 312–226, 2020: 306–232, 2016: 304–227 és 7 eltérő elektor**; a Ház
  döntött 1800-ban és 1824-ben, választási bizottság 1876-ban; az időszakonkénti elektorszámok megegyeznek az időszak utolsó
  választásának állami soraival; 1910-től minden államban elektor = képviselői hely + 2 (DC: 3 az 1960-as időszaktól).
- **Helykiosztás:** az oszlopok összege 65, 106, 142, 186, 213, 242, 232, 237, 243, 293, 332, 357, 391, majd 435 (1950: 437) és megegyezik
  a forrás országos sorával; a két Census-tábla helyei egyeznek (a négy ismert felvétel utáni cella kivételével: AZ, NM 1910; AK, HI
  1950); a 2020-as kiosztási népesség 331 108 434.
- **Huntington–Hill:** a 2020-as népességből a hivatalos 435 hely, a hivatalos elsőbbségi sorrend az 51.–445. helyre (395 hely) és az
  elsőbbségi értékek (10⁻⁶ relatív pontossággal); a számítás 1910-re és 1930–2010-re is a hivatalos kiosztást adja.
- **Elnökválasztás:** 663 sor; országos FEC-összegek (2024: 75 017 613 / 77 302 580; 2020: 81 283 501 / 74 223 975; 2016: 65 853 514 /
  62 984 828); minden évben és államban a népszavazás győztesének pártja = az elektorok többségének pártja; az 1976–2000-es összegek
  javításainak listája rögzített (8 állam–év), a javított országos összeg 1992-ben 104 445 127, 1996-ban 96 266 818, 2000-ben
  105 424 288.
- **Képviselőház:** ciklusonként 435 rendes verseny és 435 győztes; mind a 25 ciklus mandátumszáma rögzítve (pl. 1994: 204–230–1,
  2006: 233–202, 2024: 215–220); a 2012–2024-es körzetlista a kiosztás szerinti (2010, illetve 2020), 2022-től azonos a gerinc `cd120`
  listájával; FEC-forrású sor összege nem nagyobb a FEC saját körzeti összegénél (4 735 sor összevetve).
- **Szenátus:** évenként 33/33/34 rendes verseny az osztály szerint; mind a 25 ciklus győztesszáma rögzítve; 244 verseny 2012–2024 között;
  az időközi választások osztálya: 2014 HI 3, OK 3, SC 3; 2018 MN 2, MS 2; 2020 AZ 3, GA 3; 2022 CA 3, OK 2; 2024 CA 1, NE 2; a
  hivatalban lévők névsorával végzett pártegyeztetés két (ismert, későbbi pártváltásból eredő) eltérést hagy; FEC-összeg-őr 379 sorra.
- **2026:** Szenátus 35 verseny, 22 D / 13 R, 9 pártváltás; a két forrás (kutatási tábla és Wikipédia-kivonat) győztese, aránya, második
  helyezettje és különbsége egyezik; kormányzók 36 államban 24 D / 12 R, utána 30 D / 20 R; a Ház 260 D / 175 R, egységenként a körzeti
  táblával egyezően.
- **Félidős sor:** az idézett tábla 20 választásának (1946–2022) átlaga −25,6 (Ház) és −3,4 (Szenátus), mediánja −22 és −2,5 – megegyezik a
  mércékkel, és a 2006-os javítás (−32 → −30) után is ennyi; 1978–2026 között az elnök pártjának választás utáni helyszáma megegyezik a csomag saját győztesszámaival (egyetlen
  kivétel: 2006, lásd 5.9); a szenátusi változás legfeljebb 1-gyel tér el a csomag soraiból számolt nettó pártváltástól.
- **Hivatalban lévők:** ciklusonként rögzített „indult/nyert” számok. Ház 1976–2000: 383/371, 377/358, 395/362, 378/355, 409/393, 391/385,
  410/403, 406/391, 344/325, 383/349, 382/361, 401/395, 400/394; 2002–2024: 385/381, 400/395, 402/380, 399/380, 393/339, 373/351, 387/374,
  388/380, 371/342, 386/373, 367/360, 382/371. Szenátus 1976–2000: 25/16, 22/15, 26/16, 30/28, 29/26, 28/21, 27/23, 32/31, 27/23, 26/24, 20/19,
  29/26, 29/23; 2002–2024: 27/24, 26/25, 29/23, 30/25, 23/21, 22/21, 28/23, 29/27, 32/27, 31/26, 29/29, 25/22.
- **Mércék:** a csomag soraiból számolt érték eltérése a szakaszolttól korlátos; az eltéréseket az 5.12 pont táblázata adja. A körzeti
  kilengés legfeljebb 0,20 ponttal tér el; az elnökválasztási állami számok (megnyert államok, 5 pont alatti és 20 pont fölötti különbségek,
  medián) egyeznek a felderítő értékeivel.
- **Részvétel:** a számláló megegyezik a csomag saját összegeivel; a szakaszolt sortól csak a javított évek térnek el (1992, 1996, 2000,
  2006).
- **Népszavazások:** 164 sor, 102 elfogadott, 41 terület.

## 5. Adathibák a forrásokban és kezelésük

A katalógus által megnevezettek:

1. **Megkettőzött kaliforniai szavazatok (MEDSL, 2018).** A szakaszolás a MEDSL-t csak 2000-ig használja, 2002–2022-re a FEC hivatalos
   tábláit. Az építő ezen felül őrrel ellenőrzi: (a) államonként és ciklusonként a képviselőházi szavazatok összege nem haladhatja meg a
   szomszédos elnökválasztás összes szavazatának 110 %-át; (b) Kalifornia 1. körzete 2018-ban 160 046 / 131 548 (nem 320 092 / 263 096);
   (c) FEC-forrású sor összege nem lehet nagyobb a FEC saját körzeti, illetve szenátusi összesítő soránál.
2. **Egyhangú versenyek „1/1” szavazattal (MEDSL).** A szakaszolt fájlban ezek szavazatszám nélküli sorok (`no_vote_reported`); az építő
   megköveteli, hogy szavazatszám nélküli sor összege 0, minden más soré 1-nél nagyobb legyen. A fájlban az ilyen verseny `t = 0` és a
   4-es jelzőbit (2012–2024: 18 képviselőházi hely; összesítőben 1976–2024: 187 képviselőházi és 4 szenátusi verseny); arányt nem közlünk.
3. **Hibás pártcímkék (MEDSL, fúziós és keresztjelölések, elírások).** A nyertes pártját a választás napján és a két évvel később
   hivatalban lévő képviselők névsora dönti el: ha a névegyezés minden találata a másik nagy pártot mutatja, a címke megfordul. Csak
   MEDSL-forrású sorokra, csak D↔R irányban; a kifejezetten független címke (Emerson 1996, Goode 2000, Sanders) marad. **27 javítás**:
   1976 NY-10, PA-09; 1978 NY-10, NY-19, NY-34; 1980 NY-10, NY-21; 1982 MA-01, NY-06, NY-18; 1984 NY-16, PA-06; 1986 PA-09, PA-20, PA-22;
   1988 PA-09, PA-17; 1990 NY-16, PA-09, PA-10, PA-17; 1992 PA-09, PA-10; 1994 PA-05, PA-09; 1998 FL-22, TX-29. A javított sorok
   szavazatmegosztása becslés (a nyertes szavazata a nyertes arányából, a két nagy párt maradéka a másik párthoz). A javítás után az
   elnök pártjának helyszáma 1978 és 2002 között mind a hét félidős választáson megegyezik a független (idézett) félidős táblával.
   **1980 PA-01** külön javítás: a nyertes (Foglietta) a forrásban „foglietta (democrat)” saját listanévvel, a demokrata jelölttel szemben nyert, az első
   ciklusa a névsorban független: a nyertes `O` (a Ház 1980-as mérlege 242 D / 192 R / 1 egyéb).

Az építés közben talált további hibák:

4. **2006 TX-22 és NJ-13 (FEC):** az azonos napi időközi választás sorai összeolvadtak a rendes választáséival (a szakaszolt TX-22
   nyertese az időközi győztese volt). A rendes választás blokkja a FEC körzeti összegéig tart: TX-22 Lampson (D) 76 775 a 148 239-ből,
   NJ-13 összesen 99 630. Ettől lesz 2006: 233–202.
5. **2024 ME-02 (Clerk):** a rangsorolásos számlálás „Continuing Ballots” sora a nyertes szavazataihoz adódott (588 747). Mivel a
   folytatódó szavazólapok száma a két döntős összege, a nyertesé pontosan visszaszámolható: Golden 197 151, Theriault 194 445
   (8-as jelzőbit: zárókör). Ezt a hibát a megkettőzés-őr találta meg.
6. **Szenátus:** 1978 WY – a két jelölt szavazatai felcserélve (a hivatalba lépő Simpson, R a győztes); 1984 KY – mindkét jelölt
   demokrata címkével (McConnell, R: 644 990; Huddleston, D: 639 721); 2004 WA – egy sorban 5,5 milliós hibás érték (a helyes összeg a
   FEC „Senate Votes” sora: 2 818 651); 2006 CT – Lieberman saját listán nyert (egyéb, nem D); 2010 AK – a beírással
   győztes Murkowski megtámadott, de érvényes 8 160 szavazata a republikánus oszlopban; 2020 AK – Gross a demokrata jelölt; Mississippi
   pártcímke nélküli időközi választásain (2008, 2018) a pártot az egyetemi kiadás adja (2008 vesztese ott is párt nélküli: egyéb); 2012 VT – Sanders független (a FEC címkéje
   „D/IND”); 2002 MO és 2020 AZ rendesnek kódolt időközi választás; **1980 ND és 1986 NC rendes választása hiányzik a forrásból**
   (1986 NC-nél csak az azonos napi időközi szerepel) – ezek az összesítőben csak mandátumként számítanak (a nyertes pártja a két évvel
   későbbi névsorból), szavazat nélkül (`so` oszlop). A névsor szerinti pártegyeztetés a javítások után két eltérést hagy, mindkettő
   később pártot váltó szenátor (1992 CO Campbell, 2018 AZ Sinema) – ezek a megválasztáskori párttal maradnak.
7. **NARA:** elírások („Othes”, csillagos név) javítva; az „Others”, „Other”, „Other #2” oszlopok egy `*` sorban; 1832-ben a NARA a
   leadott 286 szavazat többségét (144) közli, nem a 288 elektorét; két, a szakaszolás során javított cella az `ec.fix` listában
   (1800 VA, 1936 CO).
8. **Elnökválasztási összegek 1976–2000 (MEDSL):** a szakaszolt állami összeg a nyers fájl `totalvotes` mezője, amely (a) Nebraska
   2000-es sorában elírt (967 019 a jelöltsorok 697 019-es összege helyett: a D és R arány 24,0 / 44,9 % lett volna 33,3 / 62,2 %
   helyett); (b) New York (1992, 1996, 2000), Massachusetts (2000) és Nevada (2000) soraiban az üres és érvénytelen szavazólapokat is
   tartalmazza („Blank Vote”, „Blank Vote/Scattering”, „Over Vote” sorok; a címke Iowa és Wisconsin 1992-es szórványsorán is áll).
   Az építő a nyers jelöltsorokból számol: összes = a sorok összege e címkék nélkül. Levonások (`pres.fx`): 1992 IA 741, NY 152 951,
   WI 961; 1996 NY 123 000; 2000 MA 31 022, NE 270 000, NV 456, NY 138 216. A javított országos arányok: 1992: 43,0 / 37,4 %;
   1996: 49,2 / 40,7 %; 2000: 48,4 / 47,9 %. **Nem javítható:** New York 1976-os összege egy 143 037 szavazatos, megnevezés nélküli
   „Other” sort is tartalmaz (az állam későbbi üres-érvénytelen soraival azonos nagyságrend); a forrásból nem dönthető el, hogy
   érvényes szavazat-e, ezért bent maradt (a `pres.t` státusza ezért is `mixed`).
9. **Félidős tábla, 2006 (Wikipédia):** az idézett sor (231 → 199, −32) ellentmond a 2006-ban megnyert 202 republikánus helynek. A sor a
   hivatalos forrású győztesszámokból áll: 232 → 202, −30 (`mid.fx` jelzi). A 2010-es idézett érték (−63, a választás előtti 256
   helyhez mérve) megmaradt; a győztesszámok szerinti változás (−64) a `mid.hw` oszlopban van.

10. **Körzetenkénti sorok, 2012–2024 (FEC, Clerk):** az összevethető sorok ellenőrizve a Clerk tábláival (2016–2022, 1 726 sor) vagy az egyetemi kiadás
   nyers soraival (2012–2014, 860 sor); a 2 pontnál nagyobb eltérésekből javítva: 2012 NM-02 és 2014 IN-03 (a győztes elírt szavazata),
   2018 AK és 2020 AK (Galvin a demokrata jelölt), 2018 WI-04 (felcserélt cellák), 2018 ME-02 (a rangsorolásos számlálás záróköre, 8-as
   jelző), 2022 CA-02 (Brower republikánus), 2024 VT és NY-05 (szakaszolási hiba). A 2020 MI-10 birtokosa a választás napján republikánus
   volt (a nyers névsor `party_affiliations` mezője szerint; a szakaszolt névsor a ciklus végi pártot közli), ezért nem pártváltás.
   Montana (1994, 1996) és Dél-Dakota (1988–1992) egyetlen helyét a névsor `01`, a versenysor `00` körzettel közli: a birtokos pártja
   ezekben üres volt, a névsorból pótolva (emiatt 1996-ban 36 helyett 37 pártváltás).
11. **Hivatalban lévők jelzői.** Meghatározás: a választás napján ülő tag, aki az általános választás (pótfordulós sorban a pótforduló)
   jelöltje, legalább a szavazatok 10 %-ával; versenyenként egy jelző (két ülő tag versenye egy indulás és egy győzelem).
   - *2002–2022 (FEC „(I)” jelző):* 2002-ben 28 New York-i körzet jelzője az összevont listasorokból pótolva; tételes javítás a választás
     napi névsor alapján: 2002 HI-02, TX-32, VT; 2006 CA-50; 2008 LA-06, MD-04, MS-01; 2010 FL-21; 2014 LA-05, MI-11; 2016 FL-26, KS-01,
     NH-01, OH-08; 2018 NY-14, OH-12, PA-02, TX-27; 2020 CA-25, MD-07, NY-27; 2022 PA-12; Szenátus: 2002 MN, NH; 2004 WA.
   - *1976–2000 (a szakaszolás névegyeztetése), a névsor próbája:* a hely két évvel későbbi, januárban kezdődő mandátumú birtokosát a
     `bioguide` azonosító köti a választás napi névsorhoz. **57 fel nem ismert, újraválasztott képviselő pótolva** (becenév, elírás, eltérő névalak vagy körzetkód); **15 nem ülő győztes törölve** – névrokon utód vagy aznapi időközi
     választás győztese: 1978 MD-06; 1982 OR-02, WV-01; 1984 NJ-13; 1986 NC-10; 1988 TN-02; 1990 NJ-01, OH-01; 1992 NC-01, NY-08;
     1996 AR-03, TN-09; 1998 CA-41, TX-20; 2000 MO-01. A teljes listát az építő kiírja és `must` rögzíti.
   - *13 további tétel,* amelyet a próba nem lát: elírt vagy eltérő nevű ülő tag (1976 OH-02 „Claney”, 1980 MS-04 „Henson”, 1992 NY-14 Green,
     1994 IN-04 Long, 1994 NE-02 „Hoadland”); a vesztes jelölt csak névrokona az ülő tagnak, a hely nyílt (1980 NM-02, TX-04; 1984 NC-09;
     1994 KY-03, NY-19; 2000 MO-06); 10 % alatt maradt tag (1994 NY-04, 2000 NY-01).
   - *2024:* WI-08 győztese az aznapi időközi választáson nyert, nem ülő tag (383/372 helyett 382/371).
   - *Szenátus:* 1978 IL (Percy) és 1988 RI (Chafee) újraválasztott, 1988 CT (Weicker, a forrásban „Weicher”) vesztes ülő szenátorként pótolva.
12. **Mércék a javított sorokból** (szakaszolt → csomag):

| mérce | szakaszolt | csomag |
|---|---|---|
| Ház: újraválasztási arány / nyílt helyek / pártváltás | 0,9543 / 0,1148 / 0,0813 | 0,9563 / 0,1088 / 0,0792 |
| Ház: különbség mediánja (mind; 2012–2024), egyéb pártok aránya | 31,58; 28,19; 2,17 | 31,58; 28,18; 2,16 |
| Ház: az országos kétpárti kilengés szórása | 3,57 | 3,57 |
| Szenátus: újraválasztási arány / nyílt helyek / pártváltás | 0,8556 / 0,2017 / 0,1843 | 0,8576 / 0,2063 / 0,1885 |
| Szenátus: különbség mediánja (mind; 2012–2024), egyéb pártok aránya | 17,70; 16,41; 2,78 | 17,50; 16,87; 2,83 |
| Szenátus és elnökválasztás eltérő győztese (1980, 1984, 2012, 2020) | 0,394; 0,545; 0,212; 0,029 | 0,382; 0,515; 0,242; 0,030 |
| félidős mérleg (−25,6 / −3,4), részvétel (55,6 / 36,3 %; arány 0,653) | változatlan | változatlan |

   A Szenátusnál a szakaszolt érték csak a rendes versenyekre vonatkozott, a csomagé az időközieket is tartalmazza. A szakaszolt mércék között
   nem szereplő két együttjárás a csomag soraiból: a szenátusi és az elnökválasztási kétpárti arány államok közötti korrelációja
   (`senatePresCorr`; 1976–1988: 0,341, 1990–2000: 0,443, 2002–2012: 0,667, 2014–2024: 0,858) és az állami elnökválasztási arány
   korrelációja a későbbivel (`presStates.lagCorr`; 4 év: 0,944, 8 év: 0,894, 24 év: 0,748, 48 év: 0,370). Ez 51 egység (a fővárossal), súlyozatlanul; a főváros nélküli
   50 államra a `mean50` sor: 4 év 0,911, 24 év 0,629, 48 év 0,066 – hosszú távú méréshez ezt kell használni.

Nem javított, csak megjelölt sajátosságok: 2018 NC-09 eredményét nem hitelesítették (32-es jelzőbit; a mandátum R-ként számít, ahogy a
FEC közli); 2022 AK, 2022 ME-02 és 2024 AK szavazatai első körös (rangsorolás előtti) számok, ezért Alaszkában a nyertes pártjának aránya kisebb a
másik nagy pártéénál; az összes szavazat a felsorolt jelöltek összege (a képviselőházi sorok együtt a FEC körzeti összegeinek 99,92 %-a,
a legnagyobb hiány 2020 WA-10: 15 %); a pártváltás és az „előző birtokos” azonos körzetszám szerint értendő, ezért az újraosztás utáni
első választáson (1982, 1992, 2002, 2012, 2022) a pártváltások száma felülbecsült.

Ellenőrzés a körzetenkénti táblán: a 2012–2018-as és a 2022-es győztes pártja minden helyen megegyezik a két évvel későbbi birtokos
pártjával, öt kivétellel (PA-18 2018; CA-25, MI-3, NJ-2 2020; NY-3 2024 – ezekben a helyet közben más párt tagja töltötte be, vagy a
képviselő pártot váltott).

## 6. Oszlopstátuszok (`meta.status`, 172 kulcs: 114 `doc`, 44 `mixed`, 14 `est`)

- `doc`: `ec.*`, `ea.*`, `app.*`, `pres.{y,d,r,o3,o3n,names,fx}`, `house.{y,w,h,d,r,t}`, `senate.{y,yi,s,w,h,d,r,t}`, `oth.*`,
  `turn.{y,k,b,vap,sr,sc}`, `mid.{y,pp,sc,sb,sa,fx}`, `y26.*` és `bm.{s,dt,k,res,yes,id,kinds,topics}` (az utóbbi kettő és a `mid`
  **harmadlagos** forrásból: a tábla `src` mezője azonosítja, a forrás `kind` mezője `tertiary`).
- `mixed`: `pres.t` (2004-től hivatalos; 1976–2000 javított egyetemi összeg), `house.f`, `senate.f` (az „induló / újraválasztott
  hivatalban lévő” bitek 2012–2022-ben a FEC jelzőjéből dokumentáltak, 2024-ben névegyeztetésből becsültek), `senate.c` (az időközi
  választások osztálya szabállyal levezetett), `hagg.*`, `sagg.*` – kivéve `hagg.y`, `sagg.{y,n,sp}`: `doc` – (1976–2000: egyetemi forrás javított címkékkel; pártonkénti
  szavazatösszeg a forrás címkéi szerint; az `inc` karaktersor ciklusonként jelzi, hogy az újraindulási adat dokumentált (`d`:
  2002–2022) vagy becsült (`e`: 1976–2000, tételesen javítva, és 2024)), `mid.{hc,hb,ha}` (idézett tábla, 2006 hivatalos adattal javítva), `mid.hw` (a csomag győztesszámaiból),
  `turn.p` (számított arány; a félidős években alsó becslés).
- `est`: `bench.*` (kalibrációs célok a csomag soraiból; a `presCounties`, a tagállami szenátusi küldöttségek megosztottsága és a
  `primaries` a felderítő számítása a szakaszolt sorokból),
  `hagg.{sw,swm,swn}` (körzeti kilengés azonos körzetszám szerint), `bm.tp` (témakód a cím kulcsszavaiból), `bm.fl`
  (alkotmánymódosítás / kötvény jelző a címből).

## 7. Választások, ahol a szerződés szabad kezet hagyott

- **Elektorok időszakonként:** 23 időszak (1790–2020, 1920 nélkül), az időszak utolsó választásának létszámaival; az 1789-es választás
  (az alkotmány szerinti kiosztás) nem tartozik időszakhoz, állami sorai az `ec` táblában vannak. 1910 előtt 14 cella tér el a
  „képviselői helyek + 2” értéktől (évtized közben felvett vagy szétvált államok, 1868-ban vissza nem vett déli államok).
- **Alelnöki elektori szavazatok** államonként is szerepelnek (1804-től), mert a NARA táblái közlik.
- **Helykiosztási oszlopok:** az évtized közben felvett államok helyeivel együtt (a Census táblája szerint), ezért 1950: 437.
- **Összesítők:** a szerződés 1976–2010-et kér, a fájl 1976–2024-et ad (a körzetenkénti tábla 2012–2024 ezzel ellenőrizhető), a kért
  mezőkön túl a szoros (5, 10 pont alatti) és nagy különbségű (20 pont fölötti) versenyek számával, a különbség mediánjával és a Háznál
  a körzeti kilengéssel. A nyílt helyek száma az olvasóban: versenyek − induló hivatalban lévők − csak mandátumként ismert versenyek.
- **Pártváltás (flip):** a nyertes pártja ≠ a helyet a választás napján birtokló tag pártja; betöltetlen hely nem számít
  (ezért 2006 TX-22 nem pártváltás; 2006 CT Lieberman D→egyéb annak számít).
- **Szenátus „helyenként”:** versenyenként (rendes és időközi), osztállyal.
- **Pártkódok:** D, R, O (egyéb); az `oth` tábla név szerint azonosítja az O győzteseket (Byrd 1976; Sanders 1990–2004, 2006–2024;
  Emerson 1996; Goode 2000; Lieberman 2006; King 2012–2024).
- **Népszavazások típusa:** `ref` (törvényhozási; a kötvénykérdések is, 2-es jelzőbittel), `init`, `veto`, `conv`, `auto`; a témakód
  a 12 szakpolitikai terület (`tax … civil`) vagy `gov`, `fin`, `oth`. Az igen arány 0,1 %-ra kerekített; az eredményt a `res` adja
  (három kérdés 50 % fölötti igen mellett bukott el a minősített többség miatt).
- **Kormányzók 2026:** a kutatási tábla „hivatalban lévő” oszlopa 2026 decemberi állapot (Alaszkában és Hawaiin már az új kormányzó),
  ezért a választás előtti párt nem kerül a fájlba; a pártváltást az eredmény leírása adja (4-es jelzőbit).
- **Részvétel:** a számláló a csomag saját összege (elnökválasztási évben az állami elnöki szavazatok, félidős évben a képviselőházi
  szavazatok összege), így összhangban van a `pres` és a `hagg` táblával.
- **Félidős sor:** a 2026-os sor is szerepel (−45 / −9); a `hw` oszlop a változást a csomag győztesszámaiból adja 1978-tól.
- **Mércék:** a `benchmarks.json` kulcsai (`house`, `senate`, `midterm`, `presStates`, `turnout`, `splitTicket`, `primaries`), az értékek
  többsége a csomag javított soraiból újraszámolva (5.12), két új csoporttal (`senatePresCorr`, `presStates.lagCorr`) és évenkénti sorokkal
  oszlopos alakban. Egy hosszú kulcs rövidült: `no_general_ballot_after_primary` (csak darabszám, ok nélkül). Az évenkénti kongresszusi
  számokat a javított `hagg` / `sagg` táblák váltják ki.
- **`apportion`:** lebegőpontos összehasonlítás (osztás, `Math.sqrt`), döntetlen-közelben (10⁻⁹ relatív eltérés alatt) egész népességnél
  pontos `BigInt`-összehasonlítás, pontos döntetlennél a kisebb index; a nem pozitív népességű egység 0 helyet kap; ha a helyek száma
  kisebb a pozitív népességű egységek számánál vagy nem egész, `RangeError`.

## 8. Ismert hiányok – amit a játéknak „nincs dokumentált adat”-ként kell mutatnia

- **Elektori kollégium:** népszavazati adat nincs (a NARA nem közli); pártkód csak a győztesnél és a fő ellenfélnél (160 jelöltsorból 41
  üres); `sa = 0` államok (1864: 11, 1868: 3, 1872: 2) elektori szavazata nem számított.
- **Helykiosztás:** kiosztási népesség 1910 előtt nincs; DC-nek és a területeknek nincs helye; 1920-ban nem volt kiosztás.
- **Elnökválasztás államonként:** 1976 előtt nincs; a területeken nincs elnökválasztás; 46 sorban nincs megnevezett harmadik jelölt
  (`o3 = 0`, a szavazat az „egyéb” része); New York 1976-os összege bizonytalan (lásd 5.8).
- **Képviselőház:** körzetenkénti adat 2012 előtt nincs (csak országos összesítő); `t = 0` (18 hely) – nincs közölt szavazatszám, arány
  nem mutatható; `h = '-'` (47 hely) – a választás napján nem volt azonosítható birtokos (új körzet vagy betöltetlen hely);
  jelöltnevek nincsenek a fájlban; a 2024-es és az 1976–2000-es „induló / újraválasztott” adat becsült (az elírt nevű, vesztes ülő
  tagok felismerése nem igazolható teljes körűen); az összesítő csak a rendes versenyeket számolja, a ciklus közbeni időközi választások hiányoznak; körzeti kilengés 1976-ra és az újraosztás
  utáni első választásokra nincs.
- **Szenátus:** versenyenkénti adat 2012 előtt nincs; csak a novemberi általános választással egy napon tartott időközi választások
  szerepelnek (pl. az 1992. decemberi észak-dakotai nem); 1980 ND és 1986 NC rendes választásának szavazatai hiányoznak; az 1978, 1984, 1990
  és 1992-es louisianai versenyben nincs közölt szavazatszám.
- **2026:** versenyenként csak a győztes és a második helyezett aránya, szavazatszám nincs; körzetenkénti képviselőházi eredmény ebben a
  fájlban nincs (csak egységenkénti helymegoszlás); az országos képviselőházi összes szavazat nincs megadva (csak a három pártcsoport
  száma és aránya); a 2026-os részvétel a szavazásra jogosultak arányában értendő (más alap, mint a `turn` sor); minden 2026-os érték
  harmadlagos forrásból származik, hivatalos megerősítés nélkül.
- **Részvétel:** 2022 hiányzik (a szakaszolt CPS-sorban nincs); 1976-ra és 2024-re az állampolgárokra vetített önbevallásos arány 0 = nincs
  adat; szavazásra jogosult népességre vetített sor nincs.
- **Félidős sor:** 1946 előtt nincs a fájlban (a szakaszolt CSV 1790-től tartalmazza); `hw` 1978 előtt `null`.
- **Népszavazások:** szavazatszám és leírás nincs a fájlban; 8 kérdésnek nincs hivatalos megnevezése; a témakód becslés.
- **Mércék:** a képviselőházi és elnökválasztási körzetenkénti megosztott szavazás (split ticket) nem számítható a forrásokból.

## 9. Olvasó (`src/usa/pack-elections.ts`)

Minden függvény az első híváskor fejti vissza az oszlopait; ismeretlen évre vagy indexre `undefined`-ot ad.

- `STATE_UNITS = 51`, `HOUSE_SEATS = 435`; `electionsMeta()`, `electionsPack()` (a nyers táblák típusokkal);
- `ecYears()`, `ecElection(year)` (jelöltek, alelnökjelöltek, államonként `votes` és `vp` párok), `ecAnomalies()`,
  `electorCensusYears()`, `electorsByCensus(census)`;
- `apportionedSeats(census)` (az `apportion()` bemenete: 1910: 433, 1950: 435), `electionSource(tábla)`, `electionSourceKind(tábla)` (a 2026-os
  táblák, a félidős mérleg és a népszavazások `tertiary` forrásúak), a képviselőházi sorok `firstRound` jelzője (`house.fr`: 2022 AK, 2022 ME-02, 2024 AK).
- `apportionmentYears()`, `houseSize(census)`, `seatsByCensus(census)`, `apportionmentPopYears()`, `apportionmentPop(census)`,
  `priority2020()`, **`apportion(pops, seats)`**, `apportionOrder(pops, seats)`;
- `presYears()`, `presState(year, s)`, `presSource(year)`, `presSourceKind(year)`, `presAdjustments()`;
- `houseCycles()`, `houseCycleCensus(year)`, `houseSeatRange(year, s)`, `houseSeat(year, k)`, `houseWinners(year)`;
- `senateRaces(year?)`; `congressYears()`, `houseAggregate(year)`, `senateAggregate(year)`, `otherWinners()`;
- `senate2026()`, `senate2026Totals()`, `governors2026()`, `house2026()`;
- `midterms()`, `turnout()`, `benchmarks()`, `benchmarkSeries('presStates' | 'presCounties' | 'senatePresCorr')`; `ballotMeasures2026()`.

Tudnivalók az illesztéshez:

- A körzetenkénti tábla `k` indexe: állam (gerincsorrend), azon belül körzetszám; `houseSeatRange(year, s)` adja az állam első helyét
  és helyeinek számát (2012–2020: a 2010-es, 2022-től a 2020-as kiosztás; 2022-től `k` megegyezik a gerinc `cd120` indexével).
- `houseSeat` / `senateRaces`: `d` és `r` ezrelék (0,1 %), `t` szavazat; `t = 0` esetén nincs arány. A `special` mező a Háznál a
  kivételt (2018 NC-09), a Szenátusnál az időközi választást jelöli.
- Az olvasó százalékot ad vissza ott, ahol a fájl ezreléket tárol (`senate2026().pct`, `governors2026().pct`, `turnout().pctOfVap`,
  `ballotMeasures2026().yesPct`, `houseAggregate().medianMargin`, `swingSd`, `swingMean`); a `house2026().share` és `.turnout` nyers
  ezrelék.
- `presState().other` = összes − D − R (a harmadik jelölt szavazatait is tartalmazza); `thirdName` üres, ha a forrás nem nevez meg személyt.
- `midterms()`: `house` az idézett (2006-ban javított) érték, `houseByWinners` a csomag győztesszámaiból (1978 előtt `null`).
