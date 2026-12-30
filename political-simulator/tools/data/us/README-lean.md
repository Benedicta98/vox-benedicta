# `data/usa/lean.json` – választási alapvonal és pártmodell (gazda: `lean`)

Építő: `tools/data/us/build-lean.mjs` · olvasó: `src/usa/pack-lean.ts` · teszt: `tests/usa-data-lean.test.ts` ·
méret: **277 429 bájt** (keret: 300 000) · állapotnap: 2026-12-30.

```
node tools/data/us/build-lean.mjs               # kb. 6 másodperc; kétszer futtatva bájtra azonos kimenet
LEAN_DIAG=1 node tools/data/us/build-lean.mjs   # ugyanaz + részletes diagnosztika (keresztellenőrzés, VIF, legnagyobb eltérések)
node --test tests/usa-data-lean.test.ts         # 9 teszt
node_modules/.bin/tsc --noEmit
```

Bemenetek (hálózat nélkül): a `codec.mjs` `STAGE` könyvtára (`US_STAGE` felülírja) és a 2026-os kutatási táblák a
`STAGE/../research` könyvtárból (`US_RESEARCH` felülírja). Minden ellenőrzés `must`: ha bármelyik megbukik, a fájl nem íródik ki.
A számítás determinisztikus (saját `exp`/`log` a `src/core/dmath.ts` szó szerinti másolataként, rögzített bejárási sorrend, nincs véletlen).

## 1. Táblák

Területi sorrend mindenütt a közös gerinc (`stage/spine.json`); a face-ek a `stage/faces_blocks.csv` sorai (megye szerint rendezve).

| tábla | tartalom | sorok | bájt |
|---|---|---|---|
| `cty` | megyei elnökválasztási szavazatok 2016, 2020, 2024 (D, R, egyéb); kétpárti D arány 2000–2012 (láncolt különbség, 0,1 %); megyei maradék (`b`, `b16`, `b20`); részvétel (`t24`, `t20`, `t16`); sorállapot (`q`); face-ek száma (`nf`) | 3 235 | 149 591 |
| `face` | megyén belüli szerkezet: a face logit-eltérése a megyétől (`o`, 0,01 logit) és becsült kétpárti szavazata 2024-ben (`v`) | 14 441 | 67 377 |
| `cd120`, `cd119`, `sldu`, `sldl` | becsült kétpárti D arány 2024 (`s24`, 0,1 %) és a 2020-as, 2016-os eltérés (`d20`, `d16`) | 435, 435, 1 958, 4 873 | 2 554 + 2 562 + 10 929 + 27 173 |
| `st` | körzet (Census division), megyék száma, a megyei sorok tagállami összege 2016, 2020, 2024 (D, R, egyéb) | 56 | 3 646 |
| `model` | dimenziók, standardizálás, együtthatók évenként (7 × 8), körzeti állandók (7 × 9), illeszkedés, megyén belüli gradiens, kalibráció, részvételi modell | | 1 613 |
| `exc` | a megyei fájl és a hivatalos tagállami összeg 0,5 %-nál nagyobb eltérései | 39 | 718 |
| `h26` | 2026-os képviselőházi eredmények körzetenként, küldöttek, országos összeg, környezet | 435 + 6 | 4 391 |
| `tn` | országos részvételi sor 1976–2024 | 24 | 524 |
| `meta`, `yrs`, `ysrc` | változat, állapotnap, 11 forrás, oszlopstátuszok, megjegyzések; évek; a megyei sorok forrása évenként | | 6 243 |

## 2. Források

| azonosító | kiadó, cím | URL | változat / letöltés | licenc | fajta |
|---|---|---|---|---|---|
| `medsl-county` | MIT Election Data and Science Lab: County Presidential Election Returns 2000–2016 (GitHub-kiadás) | https://raw.githubusercontent.com/MEDSL/county-returns/master/countypres_2000-2016.csv | változat 20190722; 2026-12-30 | a tárolóban nincs licencfájl (a Dataverse-kiadás, doi:10.7910/DVN/VOQCHQ, CC0 – nem ellenőrizhető, a gazdagép nem volt elérhető) | tudományos |
| `tonmcg` | Tony McGovern: US County Level Presidential Results 2020, 2024 (médiaoldalakról gyűjtve; doi:10.5281/zenodo.14223604) | https://raw.githubusercontent.com/tonmcg/US_County_Level_Election_Results_08-24/master/ | 2026-12-30 | MIT | **harmadlagos** |
| `fec` | Federal Election Commission: Federal Elections 2004–2020; 2024 Presidential General Election Results (tagállami összegek) | https://www.fec.gov/introduction-campaign-finance/election-results-and-voting-information/ | 2026-12-30 | közkincs | hivatalos |
| `medsl-state` | MIT Election Data and Science Lab: U.S. President 1976–2016, tagállami szint (forrása a Ház jegyzője) | https://raw.githubusercontent.com/MEDSL/constituency-returns/master/1976-2016-president.csv | 2026-12-30 | nincs licencfájl | tudományos |
| `acs5` | U.S. Census Bureau: American Community Survey, ötéves, 2020–2024 (B15003, B03002, B01001, B19013, B19301, B29001) | https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/5YRData/ | 2026-12-30 | közkincs | hivatalos |
| `blocks` | U.S. Census Bureau: 2020-as népszámlálás, P.L. 94-171 blokkadatok; a 119. és 120. Kongresszus és a tagállami körzetek blokkmegfeleltetései | https://www2.census.gov/programs-surveys/decennial/2020/data/01-Redistricting_File--PL_94-171/ | 2026-12-30 | közkincs | hivatalos |
| `popest` | U.S. Census Bureau: népességbecslések (megyék, Vintage 2025; 2010-es és 2020-as népszámlálási értékek) | https://www2.census.gov/programs-surveys/popest/datasets/ | 2026-12-30 | közkincs | hivatalos |
| `cps` | U.S. Census Bureau: Current Population Survey, Voting and Registration, A-1 (1976–2020) és A-9 (2024) tábla | https://www2.census.gov/programs-surveys/cps/tables/time-series/voting-historical-time-series/a1.xlsx | 2026-12-30 | közkincs | hivatalos |
| `house-returns` | MEDSL U.S. President / U.S. House 2000-ig; FEC Federal Elections 2002–2024 (a legmagasabb tisztségre leadott szavazatok) | https://www.fec.gov/introduction-campaign-finance/election-results-and-voting-information/ | 2026-12-30 | közkincs / nincs licencfájl | tudományos |
| `wiki-house-2026` | Wikipedia: 2026 United States House of Representatives elections, 1393874362. változat (2026-12-29) | https://en.wikipedia.org/w/index.php?title=2026_United_States_House_of_Representatives_elections&oldid=1393874362 | 2026-12-30 | CC BY-SA 4.0 | **harmadlagos** |
| `cook-pvi` | ugyanennek a Wikipedia-táblának a „PVI” oszlopa (a Cook Political Report indexe a 2026-os körzetekre) – **csak kalibrálásra és ellenőrzésre, az értékek nincsenek a csomagban** | ugyanaz | 2026-12-30 | CC BY-SA 4.0 (tábla) | **harmadlagos** |

Hivatalos megyei eredmény 2020-ra és 2024-re nem volt elérhető (a Harvard Dataverse a felderítés alatt végig HTTP 429-et adott), ezért ez a két év
médiából gyűjtött, harmadlagos adat: az országos összeg 2024-ben 0,23 %-kal, 2020-ban 0,02 %-kal kisebb a hivatalosnál. Ha a MEDSL 2000–2024-es
Dataverse-kiadása elérhető lesz, a `stage_county_president.py` változtatás nélkül feldolgozza (lásd a szkript fejlécét), és a két év tudományos forrásra cserélhető.

## 3. A stage-bemenetek előállítása a nyers fájlokból

A felderítő szkriptjei **változatlanul** a `tools/data/us/stage/election-results/` könyvtárba másolva (az eredeti hely a felderítő
`tmp/election-results/` könyvtára; a `hist` építő is ezekre hivatkozik): `fec_common.py`, `fec_president.py`, `fec_congress.py`, `clerk_parse.py`,
`sitting_members.py`, `stage_county_president.py`, `stage_state_president.py`, `stage_congress.py`, `wiki_race_tables.py`, `wiki_midterm.py`,
`benchmarks.py`. Ebből az építő közvetlenül a `stage_county_president.py`, `stage_state_president.py` (és vele a `fec_president.py`,
`fec_common.py`), a `stage_congress.py` (a 2024-es képviselőházi ellenőrzéshez) és a `benchmarks.py` kimenetét olvassa.
Saját kiegészítő szkript: `stage_lean_extras.py`.

`R` = `raw/election-results`, `S` = `stage/election-results`; a Python mindig `-I` kapcsolóval fut; `pylib` = `pip install --target pylib openpyxl xlrd pyyaml`
(a tárolón kívül):

```
python3 -I fec_president.py pylib . $R/fec $S
python3 -I stage_county_president.py $S/county_president_2000_2024.csv $R/medsl-github/county-returns_countypres_2000-2016.csv \
   --fallback 2020=$R/github-other/tonmcg_2020_US_County_Level_Presidential_Results.csv 2024=$R/github-other/tonmcg_2024_US_County_Level_Presidential_Results.csv
python3 -I stage_state_president.py $S/state_president_1976_2024.csv $R/medsl-github/constituency-returns_1976-2016-president.csv \
   $S/fec_president_state_summary.csv $S/fec_president_general_candidates.csv
# a képviselőházi lánc (house_races_1976_2024.csv; a benchmarks.py is ezt olvassa) – a teljes parancssor a README-elections.md-ben:
python3 -I fec_congress.py pylib . $R/fec $S/fec_congress_candidates_2002_2022.csv
python3 -I clerk_parse.py 2024 clerk2024.txt $S/clerk_congress_candidates_2024.csv        # pdftotext -layout után
python3 -I sitting_members.py pylib <legislators-historical.yaml> <legislators-current.yaml> $S/sitting_members_on_election_day_1976_2024.csv
python3 -I stage_congress.py $S <medsl house csv> <medsl senate csv> $S/fec_congress_candidates_2002_2022.csv \
   $S/sitting_members_on_election_day_1976_2024.csv $S/clerk_congress_candidates_2024.csv --medsl-until=2000
python3 -I benchmarks.py $S pylib $R/census-cps/a1.xlsx $R/census-cps/a9.xlsx
# a lean építő saját táblái (csak a Python szabványos könyvtára):
python3 -I stage_lean_extras.py <raw könyvtár> <stage könyvtár>
```

A `stage_lean_extras.py` kimenetei (`S/lean_*.csv`):

| fájl | sorok | tartalom | nyers bemenet |
|---|---|---|---|
| `lean_ak_hd_results.csv` | 120 | Alaszka elnökválasztási eredménye képviselőházi körzetenként: 2016 (MEDSL), 2020 és 2024 (tonmcg); 2013-as, illetve 2022-es körzetbeosztás | a két megyei forrásfájl |
| `lean_ak_borough_hd2013_pop2020.csv` | 70 | a (borough × 2013-as körzet) párok 2020-as blokknépessége | `raw/census-people/dec2020/pl/ak2020.pl.zip` (`SLDL18` mező) |
| `lean_dc_wards_2024.csv` | 8 | Columbia kerület 2024-es eredménye kerületenként (ward) | tonmcg 2024 |
| `lean_ct_town_xwalk.csv` | 169 | Connecticut települései: régi megye, tervezési régió, 2020-as népesség, 18+, terület, ACS 2020–2024 profil | `raw/census-geo/codes/ct_cou_to_cousub_crosswalk.txt`, `stage/census-people/dec2020_pl_cousub.csv`, `acs5_2024_cousub.csv` |
| `lean_sld2024_blockpop.csv` | 6 833 | a 2024-es tagállami körzetek 2020-as blokknépessége (az ACS 2020–2024 körzethatárainak azonosítására) | `raw/census-geo/rel2020/SLD{L,U}2024_UR_POPAREA.txt` |

Más családok stage-fájljai, amelyeket az építő olvas (előállításuk a saját családjuk szkriptjeivel: `tools/data/us/stage/census-people/`,
`census-geo/`): `spine.json`, `faces_blocks.csv`; `census-people/acs5_2024_{county,cd,sldu,sldl,state}.csv`, `popest_county_2020_2025.csv`,
`popest_county_history_1970_2025.csv`, `popest_state_history_1900_2026.csv`. Kutatási táblák (kézzel összeállított, forrásmegjelöléssel):
`research/facts-federal-2026-data/house_2026_districts.csv` és `research/facts-federal-2026.md` (az országos képviselőházi szavazatösszeg és részvétel sora).

## 4. Oszlopok és adatállapotuk

A fejléc `status` térképe oszloponként `doc`, `est` vagy `mixed`. Az olvasóban soronként: `leanCountyStatus(sor, év)`.

| oszlop | egység | állapot |
|---|---|---|
| `cty.q` | sorállapot, megyénként egy betű (lásd lent) | doc |
| `cty.d16 … o24` | szavazat (darab) | mixed: a `q` szerint; 2016 tudományos (`medsl-county`), 2020 és 2024 harmadlagos (`tonmcg`) |
| `cty.s12, s08, s04, s00` | kétpárti D arány, 0,1 százalékpont, láncolt különbség 2016-tól visszafelé | mixed: a `q` szerint; tudományos forrás |
| `cty.b` | ezredlogit: 2024-es megyei logit − modell | est |
| `cty.b16`, `cty.b20` | századlogit, a `b` kerekített értékéhez képest: az adott évi regresszió maradéka | est |
| `cty.t24`, `t20`, `t16` | összes szavazat / becsült CVAP, 0,1 % (a két korábbi év különbségként) | est |
| `cty.nf`, `cty.al` | face-ek száma; [Kalawao, Maui] sor | doc |
| `face.o`, `face.v` | 0,01 logit; becsült kétpárti szavazat (darab) | est |
| `cd120/cd119/sldu/sldl.s24, d20, d16` | kétpárti D arány, 0,1 % (−1 = nincs elnökválasztás) | est |
| `st.div`, `st.nc` | Census division (0 = terület); megyék száma | doc |
| `st.d`, `st.r`, `st.o` | a megyei sorok összege (darab); Alaszka: hivatalos tagállami összeg (`fec`) | doc |
| `model.*` | együtthatók logit / szórás; állandók logit | est |
| `exc` | [év, tagállam, D, R, összes eltérés ezrelékben]: két dokumentált forrás számtani különbsége | doc |
| `h26.w, dp, rp, inc, fl, ro, del, nat` | győztes párt; szavazatarány 0,1 % (több azonos párti jelöltnél az összegük); hivatalban lévő; pártváltás; második forduló; küldöttek; országos összeg | doc, **harmadlagos** (`wiki-house-2026`) |
| `h26.env` | logit | est |
| `tn.b`, `tn.vap` | ezer szavazat; ezer fő | doc (`tn.s`: `a` tudományos, `o` hivatalos szavazatszám; a népesség `cps`) |

`cty.q` jelei: `d` 3 041 megye – minden év dokumentált; `n` 62 – New York: a 2004-es és 2012-es arány becslés (5.4); `b` 1 – Broomfield (CO): 2000 hiányzik;
`c` 9 – Connecticut tervezési régiói: 2024 dokumentált, 2000–2020 becslés (5.2); `a` 30 – Alaszka: minden év becslés (5.1); `k` 1 – Kalawao (HI): nincs külön
eredmény (5.3); `x` 91 – területek: nincs elnökválasztás.

## 5. A megyei eredmények és a földrajzi döntések

A felderítő már egységesítette az azonosítókat (Kansas City → Jackson megye; Bedford város → Bedford megye; Shannon → Oglala Lakota; Wade Hampton → Kusilvak;
Virginia önálló városai külön egységek). A csomag a 2026-os megyebeosztást követi.

### 5.1 Alaszka (30 borough; minden érték becslés)
Megyei szintű eredmény nincs: a források képviselőházi körzetenként (HD) közlik az adatot. A tagállami összeg mindig a **hivatalos** (FEC) érték, mert a megyei
fájlok alaszkai összege megbízhatatlan (2004-ben +56 %, 2020-ban az összes szavazat +8,8 %).
- **2024**: a 40 körzet (2022-es beosztás = a face-ek `sldl` kódja) eredménye a hivatalos tagállami összegre skálázva; körzeten belül a face-ek a megyén belüli
  modell szerint térnek el (6. pont); a borough értéke a face-einek összege, egészre kerekítve úgy, hogy a tagállami D, R és egyéb összeg pontos legyen.
- **2016, 2020**: a 2013-as beosztás 40 körzetének eredménye a (borough × körzet) cellákra osztva a 2020-as blokknépesség × CVAP-arány szerint; körzeten belül a
  borough-ok az adott évi megyei együtthatók szerint térnek el; a hivatalos tagállami összegre igazítva.
- **2000–2012**: a 2016-os becsült borough-értékek egyenletes (tagállami) logit-elmozdulással, a hivatalos tagállami arányra igazítva – csak a trendoszlophoz.
- Korlát: a két körzetbeosztás miatt az évek közötti borough-szintű elmozdulás részben műtermék; kis borough-okban a hiba 10 százalékpont is lehet.
  A regresszióban Alaszka egyetlen, dokumentált tagállami megfigyelés.

### 5.2 Connecticut (9 tervezési régió)
2024-re a forrás a régiókat közli (dokumentált). 2000–2020-ra csak a nyolc régi megye eredménye létezik; a régiók nem megyék uniói (19 megye × régió metszet), ezért
a régiós érték **becslés**, települési szinten (169 település, `lean_ct_town_xwalk.csv`):
1. a település 2024-es logitja = a régió dokumentált 2024-es logitja + a település profiljának eltérése a régióétól a 2024-es megyei együtthatókkal, a régió eredményére
   igazítva; szavazatsúly = 18 éves és idősebb népesség × a részvételi modell;
2. az y évre a település logitja = 2024-es logit + (β_y − β_2024)·z, régi megyénként egy eltolással úgy, hogy a régi megye dokumentált D és R szavazata **pontosan** kijöjjön;
3. a régió = településeinek összege, egészre kerekítve; a kilenc régió összege minden évben a nyolc régi megye dokumentált összege (ellenőrzött).
A regresszióban Connecticut 2000–2020 között nem szerepel (nincs a mai egységekre dokumentált eredmény).

### 5.3 Kalawao (HI), Broomfield (CO), Columbia kerület
Kalawao megyének (15005) egyik forrásban sincs külön sora: szavazatai Maui megyében szerepelnek → minden értéke hiány; a face-e Maui logitját kapja nulla súllyal.
Broomfield 2001-ben jött létre: a 2000-es érték hiány. Columbia kerület 2024-es eredménye kerületenként (ward = `sldu`) is megvan: a face-ek ezt követik.

### 5.4 New York 2004 és 2012
A MEDSL megyei fájl ebben a két évben a fúziós listák (Working Families, Conservative stb.) szavazatait „egyéb”-ként kódolja (D −3,1 % / R −5,3 %, illetve
D −3,6 % / R −10,7 % a hivatalos tagállami összeghez képest). A trendoszlophoz és a regresszióhoz a megyei D és R szavazatot a hivatalos tagállami összegre
skáláztuk (2004: D ×1,0319, R ×1,0554; 2012: D ×1,0374, R ×1,1201) – ez a két év a 62 New York-i megyében becslés.

### 5.5 A megyei és a tagállami összegek eltérései (az ellenőrzés kivétellistája)
A megyei fájl tagállami összegét (D, R, összes) a hivatalos tagállami összeghez (2000: MEDSL/Clerk, 2004–2024: FEC) mérve 357 tagállam-évből 318 van 0,5 %-on belül.
A 39 kivétel (`exc`; az építő hibát ad, ha a lista változik):

- **A D vagy R szavazat is eltér**: 2004 AK (+62,5 / +53,1 %; nem használjuk), ME (−8,2 / −6,4 %), MS (−3,9 / −2,7 %), NY (fúzió); 2008 NY (−0,7 / −0,4 %); 2012 CT (−1,5 / −1,7 %),
  ME (−0,5 / −0,3 %), NY (fúzió); 2016 ME (−0,8 / −0,2 %); 2020 KS (−2,0 / −1,7 %), ME (−1,1 / −0,2 %); 2024 OR (−1,0 / −1,0 %).
- **Csak az összes szavazat tér el** (az egyéb jelöltek és a beírt szavazatok eltérő kezelése): 2000 GA (+0,5 %), IA (−2,8 %), MA (−1,1 %), NE (−27,9 %), NY (−2,0 %), WY (+2,2 %);
  2008 MT (+1,2 %), NJ (−0,8 %), PA (−0,6 %), SD (−1,1 %), WY (+0,5 %); 2016 AZ (+1,2 %), MA (−1,5 %), PA (−0,8 %), WA (−3,3 %); 2020 AK (+8,8 %); 2024 AK (−4,2 %), IL (−0,7 %),
  MA (−0,6 %), MD (−0,7 %), ND (−0,8 %), NE (−0,5 %), NY (−0,8 %), RI (−0,5 %), VT (−0,8 %), WA (−0,6 %), WY (−1,0 %).
- 2000 NE: itt a **tagállami** fájl hibás – a MEDSL tagállami táblában 967 019 áll, a megyék összege 697 019 (számjegycsere a tagállami forrásban).

A megyei forrás 2024-es tagállami kétpárti aránya legfeljebb 0,0069 százalékponttal tér el a hivatalostól; az országos kétpárti demokrata arány a megyei sorokból
(Alaszka a hivatalos összeggel): 2000 50,268 %, 2004 48,756 %, 2008 53,679 %, 2012 52,011 %, 2016 51,111 %, 2020 52,270 %, **2024 49,249 %**
(D 75 007 075, R 77 294 850, összes 154 877 819; a hivatalos összegből 49,249 %).

## 6. A modell (minden eleme modellbecslés)

### 6.1 Megyei regresszió évenként
Függő változó: a megye kétpárti demokrata logitja, ln(D/R). Súly: a kétpárti szavazat. Megfigyelések: csak dokumentált egységek (megyék; Alaszka egy tagállami
egységként; Connecticut csak 2024-ben). Magyarázó változók: nyolc standardizált dimenzió az ACS 2020–2024-ből + kilenc körzeti (Census division) állandó:

| kulcs | dimenzió (nyers egység) | átlag | szórás |
|---|---|---|---|
| `ba` | felsőfokú végzettségűek aránya a 25+ népességben | 0,356 | 0,11686 |
| `dens` | log10(fő/km²; 0,05 és 40 000 közé vágva; 2020-as népesség / szárazföldi terület) | 2,3192 | 0,73525 |
| `blk` | nem spanyol ajkú feketék aránya | 0,11912 | 0,12032 |
| `his` | spanyol ajkúak aránya | 0,19336 | 0,16868 |
| `asn` | nem spanyol ajkú ázsiaiak aránya | 0,05876 | 0,06833 |
| `ain` | nem spanyol ajkú amerikai indiánok és alaszkai őslakosok aránya | 0,00507 | 0,0298 |
| `a65` | 65 évesek és idősebbek aránya | 0,17208 | 0,04138 |
| `inc` | ln(a háztartások medián jövedelme, dollár) | 11,31028 | 0,25656 |

A kulcsok a `units.json` profilkulcsai; az átlag és a szórás a 3 144 megye (50 tagállam + DC) népességgel súlyozott értéke, a csomagban ezekkel a kerekített
állandókkal. Egy megyében (De Baca, NM) az ACS nem közöl medián jövedelmet: ott a tagállami medián × az egy főre jutó jövedelmek aránya áll.

Illeszkedés és együtthatók (logit a dimenzió egy szórásnyi növekedésére):

| év | n | R² | R² (5-szörös keresztell.) | maradék szórás (logit) | RMSE (arány) | ba | dens | blk | his | asn | ain | a65 | inc |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2000 | 3 104 | 0,6362 | 0,6027 | 0,3532 | 0,0808 | 0,110 | 0,213 | 0,214 | 0,131 | 0,123 | 0,067 | 0,118 | −0,186 |
| 2004 | 3 105 | 0,6473 | 0,6152 | 0,3565 | 0,0808 | 0,234 | 0,163 | 0,241 | 0,133 | 0,108 | 0,064 | 0,120 | −0,229 |
| 2008 | 3 105 | 0,7078 | 0,6845 | 0,3493 | 0,0776 | 0,276 | 0,131 | 0,282 | 0,193 | 0,108 | 0,057 | 0,080 | −0,224 |
| 2012 | 3 105 | 0,7310 | 0,7094 | 0,3667 | 0,0801 | 0,271 | 0,139 | 0,339 | 0,236 | 0,132 | 0,072 | 0,083 | −0,231 |
| 2016 | 3 105 | 0,8424 | 0,8306 | 0,3303 | 0,0692 | 0,447 | 0,167 | 0,379 | 0,308 | 0,108 | 0,076 | 0,056 | −0,238 |
| 2020 | 3 105 | 0,8503 | 0,8384 | 0,2989 | 0,0642 | 0,464 | 0,153 | 0,367 | 0,230 | 0,043 | 0,070 | 0,034 | −0,181 |
| 2024 | 3 114 | 0,8381 | 0,8273 | 0,2961 | 0,0647 | 0,478 | 0,141 | 0,352 | 0,146 | 0,003 | 0,059 | 0,017 | −0,173 |

Körzeti állandók (1 New England, 2 Middle Atlantic, 3 East North Central, 4 West North Central, 5 South Atlantic, 6 East South Central, 7 West South Central, 8 Mountain, 9 Pacific),
2024: 0,402; 0,015; 0,100; 0,054; −0,314; −0,551; −0,451; 0,109; 0,576 (a többi év a csomagban).

**A választás indoklása és a stabilitás vizsgálata.**
- A körzeti állandók sokat javítanak (2024: R² 0,694 → 0,838; keresztellenőrzött 0,683 → 0,827); a tagállami állandók (51) már csak keveset (0,888; keresztellenőrzött 0,866), és
  elnyelnék azt a tagállami szintű különbséget, amelyet a motor a megyei maradékból (`b`) és a tagállami tagból vesz – ezért maradt a kilenc körzet.
- A keresztellenőrzött R² minden évben 0,011–0,034-gyel marad el az illesztettől: 17 paraméter 3 100 megfigyelésre nem illeszt túl.
- A 2024-es együtthatók a három specifikációban (körzeti | állandó nélkül | tagállami): ba 0,478 | 0,423 | 0,467; dens 0,141 | 0,151 | 0,137; blk 0,352 | 0,231 | 0,378;
  his 0,146 | 0,158 | 0,181; asn 0,003 | 0,132 | 0,011; ain 0,059 | 0,071 | 0,055; a65 0,017 | 0,035 | 0,027; inc −0,173 | −0,110 | −0,188.
- Egy-egy körzet kihagyásával (2024): ba 0,462…0,510; dens 0,127…0,155; blk 0,291…0,371; his 0,092…0,180; asn −0,017…0,011; ain 0,054…0,065; a65 0,006…0,028; inc −0,242…−0,140.
- Varianciainflációs tényezők (2024): ba 3,59; dens 3,18; blk 2,09; his 1,96; asn 2,56; ain 1,11; a65 1,65; inc 3,69 – a végzettség, a jövedelem és a sűrűség együtt mozog, de egyik sem 5 fölötti.
- Bizonytalan elem: az ázsiai arány együtthatója specifikációfüggő (a Csendes-óceáni állandóval és a sűrűséggel osztozik), az iránya (2012 óta csökken) mindhárom változatban azonos.
- **Korlát**: a profil minden évre az ACS 2020–2024 pillanatfelvétele. Az együtthatók évsora tehát azt méri, hogyan szavaztak a *mai* összetételű megyék az egyes években;
  a megyék 2000 óta változó összetétele nincs benne. (2000-re és 2010-re megyei rassz- és etnikai adat lenne, végzettség és jövedelem nem.)

**Az átrendeződés adata** (`leanCoefSeries`): a végzettség együtthatója 0,110-ről 0,478-ra nő (a legnagyobb ugrás 2012 → 2016), a sűrűségé stabil (0,13–0,21), a feketék arányáé
0,21 → 0,38 (2016) → 0,35, a spanyol ajkúaké 2016-ig nő (0,308), majd a felére esik (0,146), az ázsiaiaké eltűnik (0,123 → 0,003), az időseké 0,118 → 0,017.
A megyei elmozdulásokból ennyit magyaráz az együtthatók változása (szavazattal súlyozva): 2016 → 2024 korreláció 0,791, meredekség 1,00, R² 0,624 (a tényleges elmozdulás
szórása 0,217 logit, a magyarázatlan rész 0,133); 2020 → 2024 korreláció 0,791, meredekség 0,97, R² 0,623 (0,101; 0,062).

### 6.2 Megyei maradék
`b` = a 2024-es megyei logit − a 2024-es modell (ezredlogit): a modell + `b` a megye 2024-es eredményét adja vissza. Szórása (szavazattal súlyozva) 0,296 logit.
`b16`, `b20` a 2016-os és 2020-as regresszió maradéka (szórás 0,331 és 0,299); korrelációjuk a 2024-essel 0,917 és 0,978 – a maradék tartós helyi sajátosság.
A maradék az építő saját (kerekítetlen) profiljához tartozik; a `units.json` 0,1 %-ra kerekített profiljával a modell + `b` négyzetes középhibája 0,0016 logit, legnagyobb hibája
0,0053 logit (3 142 megyén mérve). Pontos illesztéshez a motor a saját profiljával számolja újra a maradékot: `leanCountyResidualFor(sor, z)`.

### 6.3 Megyén belüli szerkezet (face-ek)
1. **Face-profil**: a 2020-as blokknépességből indulva iteratív arányos illesztés (IPF, 400 kör) négy peremre – SLDL, SLDU, CD119 és megye ACS 2020–2024 számlálóira
   (népesség, 25+, diplomások, fekete, spanyol ajkú, ázsiai, őslakos, 65+, összjövedelem, CVAP). A megyei perem pontos; a körzeti peremek legnagyobb relatív eltérése a legalább
   50 fős céloknál: népesség 1,0·10⁻³, 25+ 9,8·10⁻⁴, diplomások 2,4·10⁻³, fekete 8,6·10⁻³, spanyol ajkú 4,7·10⁻³, ázsiai 1,1·10⁻², őslakos 1,2·10⁻², 65+ 2,3·10⁻³, jövedelem 9,6·10⁻³,
   CVAP 9,0·10⁻⁴. Kimaradt 10 SLDL- és 22 SLDU-perem, ahol a 2026-os körzethatár eltér az ACS 2024-es határától (Minnesota 08A, 08B, 41B, 54A, 54B, 58B; Mississippi
   alsóház 16, 22, 36, 39; Michigan felsőház 2–11, 13, 23, 24; Mississippi felsőház 1, 2, 11, 19, 34, 41, 42, 44, 45). A sűrűség a face saját népességéből és területéből, a
   jövedelem a megyei medián × a face és a megye egy főre jutó jövedelmének aránya (⅓ és 3 közé vágva).
2. **Szavazatsúly**: a megye (Alaszkában a körzet, DC-ben a kerület) 2024-es kétpárti szavazata a face-ek között a becsült CVAP × a részvételi modell arányában.
3. **Eltérés**: a face logitja = az egység logitja + (g·z − súlyozott átlag) + τ(CD120), az egység dokumentált eredményére igazítva (egy logit-eltolás egységenként:
   a face-ek szavazattal súlyozott összege pontosan a megye D szavazata).

**Eltérés a szerződés szövegétől – és az indoka.** A szerződés a megyén belüli eltérést „a 2024-es együtthatókon át” kéri. Így is kiszámoltuk, de a körzeti szintű adatokon
gyengének bizonyult: a megyék közötti együtthatók alulbecsülik a megyén belüli különbségeket a nagy, vegyes megyékben. Ezért a megyén belüli gradiens (`model.g`) és
körzetenkénti eltolások (τ) a 2026-os körzetek Cook-indexére (PVI = 0,75 × a 2024-es + 0,25 × a 2020-as kétpárti arány eltérése az országostól; harmadlagos forrás,
egészre kerekített) vannak kalibrálva:
- **A lépés**: nyolc együttható (g), Gauss–Newton, gerincbüntetéssel a megyei 2024-es együtthatók felé (ρ = 300; az őslakos arány együtthatója rögzített, mert csak néhány
  körzet azonosítja). Eredmény: ba 0,4474; dens 0,2189; blk 0,5410; his 0,3120; asn −0,0560; ain 0,0591; a65 −0,0070; inc −0,1532.
- **B lépés**: 435 körzeti logit-eltolás (τ), gerincbüntetéssel (λ = 4): szórásuk 0,150, a legnagyobb 0,65 (NY-9), 27 körzetben nagyobb 0,3-nál.

| megyén belüli szerkezet | CD120: PVI-hiba (RMSE / legnagyobb, pont) | CD120 ↔ 2026-os eredmény (rangkorreláció, 415 körzet) | CD119 ↔ 2024-es képviselőházi eredmény (rangkorreláció, 397 körzet) |
|---|---|---|---|
| nincs (a megye értéke) | 4,574 / 25,5 | – | 0,9416 |
| megyei együtthatókkal (a szerződés szövege) | 3,178 / 19,5 | 0,9470 | 0,9574 |
| A: kalibrált gradiens | 2,076 / 9,2 (ötszörös keresztellenőrzés: 2,161) | 0,9653 | 0,9767 |
| A + B (a csomagban) | 0,279 / 1,34 | 0,9726 | 0,9847 |

A harmadik oszlop független ellenőrzés: a 119. Kongresszus körzeteire semmit sem kalibráltunk (a PVI a 120. Kongresszus körzeteire vonatkozik), a 2024-es képviselőházi
eredmény pedig hivatalos (Clerk). A megyei adatok és a PVI-képlet ellenőrzése: a 20 körzetben, amely (a szavazatok 99 %-áig) egész megyékből áll, a megyei eredményekből
számolt index hibája 0,287 pont (legnagyobb 0,45) – vagyis a kerekítésen (±0,5) belül van. A PVI-értékek maguk nincsenek a csomagban.

A 2016-os és 2020-as körzetértékek ugyanebből a szerkezetből készülnek: a face logitja + (β_év − β_2024)·z, megyénként az adott évi megyei eredményre igazítva.
Face-szinten csak a 2024-es érték van a csomagban; a 2016-os és 2020-as értékek körzetszinten.

### 6.4 Részvétel
- **Megyei arány** (`t24`, `t20`, `t16`): összes szavazat / CVAP, ahol a nevező az ACS 2020–2024 CVAP a megye népességváltozásával skálázva (2020, 2024: Vintage 2025 becslés /
  a 2020–2024-es átlag; 2016: mértani interpoláció a 2010-es és 2020-as népszámlálás között; 11 megyében – a 9 connecticuti régió és 2 alaszkai egység – a tagállam ütemével).
  Országosan: 2016 58,8 %, 2020 66,4 %, 2024 63,4 %. Öt nagyon kis megyében az arány 100 % fölötti (Loving TX 324 %, Kenedy TX 188,5 %, McMullen TX 129,2 %, Mineral CO 115,6 %,
  Edwards TX 115,0 %): a CVAP mintavételi hibája; megjelenítéskor és a motorban le kell vágni.
- **Részvételi modell** megyén belüli egységekhez (2024, logit(szavazat/CVAP), CVAP-pal súlyozva, n = 3 113): R² 0,652 (keresztellenőrzött 0,634), maradék szórás 0,219;
  együtthatók: ba 0,1131; dens −0,0789; blk −0,0028; his −0,0788; asn −0,1180; ain −0,0098; a65 0,0884; inc 0,2014.
- **Országos sor** (`tn`): a legmagasabb tisztségre leadott szavazat / a CPS választókorú népessége, 1976–2024; elnökválasztási átlag 55,6 %, félidős 36,3 %.

## 7. A 2026-os képviselőházi választás és az országos környezet

Tények (harmadlagos forrás; hivatalos, gépi feldolgozásra alkalmas közlés 2026-12-30-án nincs): 260 D / 175 R; 52 demokrata és 4 republikánus nyereség; 2 hely második
fordulóban dőlt el (LA-5, LA-6); 415 körzetben volt mindkét nagy pártnak jelöltje százalékos eredménnyel. Csak százalékok vannak, szavazatszám körzetenként nincs.

**A 2026. novemberi környezet a 2024-es elnökválasztási alapvonalhoz képest** (logit, pozitív = demokrata irány; a 415 megvívott körzetben a 2026-os kétpárti logit
mínusz a körzet becsült 2024-es elnökválasztási logitja):

| mérték | érték |
|---|---|
| `e`: átlagos eltolódás a hivatalban lévők előnyének kiszűrése után – **a motor ehhez rögzítse a kezdő környezetet** | **+0,3416** (50 %-nál +8,5 százalékpont) |
| `inc`: a hivatalban lévő jelölt előnye | 0,0378 |
| `raw`: nyers átlag / `med`: medián | 0,3410 / 0,3375 |
| `nat`: az országos szavazatösszegből (D 67 308 741, R 50 342 101 → 57,21 % kétpárti; 2024: 49,25 %) | 0,3205 |
| a körzeti felül- és alulteljesítés szórása | 0,1531 |

Szabad meredekséggel illesztve a meredekség 0,989 (a körzeti alapvonal egy az egyben átmegy a 2026-os eredménybe); a lineáris korreláció logitban 0,9725.
A körzetenkénti felül- és alulteljesítés (`leanHouse2026()[i].over`) = 2026-os logit − alapvonal − `e` − `inc` × (hivatalban lévő előjele); a legnagyobbak:
TX-28 +0,65, TX-15 +0,56, IL-4 +0,56 … NY-12 −0,48, WA-7 −0,41, OR-4 −0,41.

## 8. Ellenőrzések (az építő `must` feltételei; a teszt az olvasón át megismétli)

- sorok: megye 3 235, face 14 441 (2020-as népességük 334 735 155), CD120 435, CD119 435, SLDU 1 958, SLDL 4 873; minden körzethez tartozik face;
- ACS: országos népesség 334 922 499, CVAP 240 833 681; a megyék összege az országos érték;
- hivatalos országos összegek (FEC): 2024 D 75 017 613 / R 77 302 580 / összes 155 238 302; 2020 D 81 283 501 / R 74 223 975; 2016 D 65 853 514 / R 62 984 828 / összes 136 669 276;
- megyei ↔ tagállami összeg 0,5 %-on belül, a 39 ismert kivétellel (5.5);
- **a modell az igazítás után pontosan visszaadja a 2024-es eredményt**: a kiszállított face-oszlopokból visszafejtve a legnagyobb eltérés megyénként és tagállamonként
  1,6·10⁻⁴ szavazat; a face-szavazatok megyénként egészre pontosan a megye kétpárti szavazatát adják;
- Alaszka borough-sorainak összege 2016-ban, 2020-ban és 2024-ben a hivatalos tagállami eredmény; Connecticut régióinak összege 2016-ban és 2020-ban a régi megyék összege;
- országos kétpárti demokrata arány 2024: **49,249 %**; 19 tagállam + DC demokrata többségű;
- CD120-becslés ↔ Cook-index: RMSE 0,279 pont, legnagyobb 1,34 (29 körzetben 0,5 fölött, 1 körzetben 1 fölött: LA-6);
- **CD-lean ↔ 2026-os körzeti eredmény rangkorrelációja 0,9726 (> 0,9)**; CD119 ↔ 2024-es képviselőházi eredmény 0,9847;
- 2026: 435 sor, 260 D / 175 R, 52 + 4 pártváltás, 5 küldöttválasztás, a győztes összhangban van a százalékokkal; az országos szavazatösszeg a kutatási jegyzet szerinti;
- országos részvételi sor: 24 választás 1976–2024, 2022 nélkül.

## 9. Eltérések a szerződéstől

1. **Megyén belüli eltérések**: nem tisztán a 2024-es megyei együtthatókkal, hanem a körzeti indexre kalibrált gradienssel és körzeti eltolásokkal készültek (6.3); a tiszta
   változat mutatói a táblázatban szerepelnek. Új forrás került a fejlécbe (`cook-pvi`, harmadlagos; az értékek nincsenek a csomagban).
2. **Face-profil nincs a csomagban** (kb. 150 kB lenne): a csomag a face teljes logit-eltérését (`face.o`) és szavazatsúlyát (`face.v`) adja.
3. **Regressziós minta**: csak dokumentált egységek (Connecticut 2000–2020 és az alaszkai borough-ok nélkül; Alaszka egy tagállami egység).
4. **Trend 2000–2012**: nem évenkénti érték, hanem láncolt különbség a 2016-os arányból (kb. 13 kB megtakarítás); az olvasó évenkénti arányt ad.
5. **Tagállami összegek** (`st.d/r/o`) 2016–2024-re a csomagban vannak (a megyei sorok összege) – a hivatalos tagállami eredmények 1976–2024 az `elections.json`-ban.
6. **A 0,5 %-os ellenőrzés** a hivatalos tagállami összegekhez mér (nem ugyanannak a forrásnak a tagállami táblájához): ez a szigorúbb próba; kivételek az 5.5 pontban.
7. A másolt szkriptek köre bővebb az építő közvetlen bemeneteinél: a család teljes feldolgozólánca (11 szkript), mert a `hist` építő leírása is erre a könyvtárra hivatkozik.

## 10. Hiányok – amit a játék „nincs dokumentált adat” felirattal mutasson

- **Területek** (Puerto Rico 78 községe, 13 szigetterületi egység; 8 + 40 Puerto Ricó-i tagállami körzet; 161 face): nincs elnökválasztás → minden megyei, körzeti és face-érték `NaN`.
- **Kalawao megye (HI)**: nincs külön eredmény (Maui megyében számolják). **Broomfield (CO) 2000**: a megye még nem létezett.
- **Megyén belüli elnökválasztási eredmény** sehol sincs dokumentálva (kivétel: Alaszka körzetei és DC kerületei): minden face-, CD-, SLDU- és SLDL-érték **modellbecslés**.
- **Alaszka borough-jai** (minden év), **Connecticut régiói 2000–2020**, **New York 2004 és 2012**: modellbecslés, nem dokumentált adat.
- **2020-as és 2024-es megyei eredmények**: dokumentáltak, de harmadlagos (médiából gyűjtött) forrásból – a felületen ezt jelölni kell.
- **2026**: körzetenkénti szavazatszám nincs (csak százalék); 20 körzetben nincs kétpárti arány – AK-AL (a kihívó független), AZ-3, CA-4, CA-6, CA-7, CA-11, CA-12, CA-14, CA-29,
  CA-34, CA-37, MA-1, MA-2, MA-5, MA-7, NJ-8, PA-3, WI-2 (nincs republikánus jelölt), CA-40 (két republikánus), FL-10 (százalék sincs); Puerto Rico küldöttjét 2026-ban nem választották.
- **Részvétel**: a megyei nevező becslés; az országos sorból 2022 hiányzik (a letöltött CPS-táblában nincs hozzá népesség); 2026-ra csak a harmadlagos „a jogosultak 48,8 %-a” érték van.
- **De Baca megye (NM)**: nincs dokumentált medián háztartási jövedelem (a modellben becsült érték áll).

## 11. Az olvasó (`src/usa/pack-lean.ts`) – tudnivalók az illesztéshez

- Minden kivitt név `lean` / `Lean` előtagú (a `pack-elections.ts` is kivisz `house2026` és `turnout` nevű függvényt). Visszafejtés az első használatkor; a tömbök közösek, nem módosíthatók.
- Sorrend: a gerinc; a face → megye megfeleltetést az olvasó a `cty.nf`-ből maga állítja elő (`leanFaceCounty()`, `leanCountyFaceStart()`), a face → körzet megfeleltetés a `geo` csomagé.
- **Megye**: `leanCountyVotes(év)`, `leanCountyTotal`, `leanCountyShare(év)` (mind a hét év), `leanCountyStatus(sor, év)`, `leanCountyResidual(év)`, `leanCountyTurnout(év)`, `leanCountyLogit()`.
- **Modell**: `leanZ(profil)` közvetlenül elfogadja a `pack-units.ts` `UnitProfile` objektumát (0,1 %-os arányok, fő/km², dollár) → z-vektor; `leanCoef(év)`, `leanCoefSeries(dim)`,
  `leanModelLogit(év, z, division)`, `leanFit()`, `leanWithinGradient()`, `leanTurnoutModelRate(z, division)`, `leanCountyResidualFor(sor, z)`.
- **Face**: `leanFaceLogit()` (2024-es kétpárti logit), `leanFaceOffset()` (= face − megye: a választói modell `o(f)` tagja, ha a megyei tag a megye teljes logitja = modell + `b`),
  `leanFaceVotes()`, `leanFaceShare()`. **Újrarajzolt körzetekhez**: `leanAggregate(faceEgysége, n)` tetszőleges face-unió 2024-es kétpárti arányát és szavazatsúlyát adja.
- **Körzet**: `leanDistrictShare(réteg, év)`, `leanDistrictLean(réteg, év)` (arány − országos arány); **tagállam**: `leanStateVotes`, `leanStateShare`, `leanNationalShare`.
- **2026**: `leanHouse2026()` (győztes, arányok, hivatalban lévő, pártváltás, alapvonal, felül- és alulteljesítés), `leanDelegates2026()`, `leanHouse2026National()`, `leanEnv2026()`.
- **Részvétel**: `leanNationalTurnout()`. Kivételek: `leanSourceExceptions()`. Feliratok: `LEAN_STATUS_HU`, `LEAN_DIM_HU`.
- A teszt a gerinc sorszámaival hivatkozik a megyékre és körzetekre (pl. Los Angeles megye = 205., WY-AL = 434. sor); ha a gerinc változik, a teszt hibát jelez.
