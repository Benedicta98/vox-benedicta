# `data/usa/units.json` – területi egységek (gazda: `units`)

Építő: `tools/data/us/build-units.mjs` · olvasó: `src/usa/pack-units.ts` · teszt: `tests/usa-data-units.test.ts` ·
méret: **604 679 bájt** (keret: 780 000) · állapotnap: 2026-12-30.

```
node tools/data/us/build-units.mjs          # kb. 20 másodperc; kétszer futtatva bájtra azonos kimenet (ellenőrizve)
node --test tests/usa-data-units.test.ts    # 12 teszt
node_modules/.bin/tsc --noEmit
```

Az építő a `codec.mjs` `STAGE` és `RAW` könyvtárából olvas (`US_STAGE`, `US_RAW` felülírja), hálózatot nem használ. Minden ellenőrzés
`must`: ha bármelyik megbukik, a fájl nem íródik ki.

## 1. Táblák

Minden tábla a közös gerinc (`stage/spine.json`) sorrendjét követi. A hosszú oszlopok `encInts` kódolásúak, oszloponkénti eltolással
(`o`: a tényleges érték = visszafejtett érték + `o`) és hiányjellel (a fájl `na` értéke = −2³¹); a rövid `st` tábla oszlopai sima tömbök
(hiány: `null`). A tagállami hozzárendelés nem oszlop, hanem tagállamonkénti darabszám (`sn`): a sorok tagállamonként összefüggők.

| tábla | sorok | tartalom | bájt |
|---|---|---|---|
| `st` | 56 (50 tagállam, DC, AS, GU, MP, PR, VI) | kódok, angol és magyar név, jogállás, belépés napja, főváros és forrása, népszámlálási körzet, terület, belső pont, 2020-as népesség, becslési bázis, becslések 2020–2026, népmozgalmi összetevők 2021–2026, városi arány, profil | 18 496 |
| `cty` | 3 235 (Connecticut 9 tervezési régiója, Alaszka 30 egysége Chugach és Copper River körzettel, Puerto Rico 78 községe, 13 szigetterületi egység) | GEOID, név, típus (LSAD, CLASSFP, FUNCSTAT, megyei kormányzat), CBSA-kód, terület, belső pont, népesség 2020 és 2025, változás, természetes szaporodás, vándorlás, városi arány, profil | 230 251 |
| `cd` | 435 + 6 (a 120. Kongresszus körzetei, utána a küldöttek: DC, AS, GU, MP, PR, VI) | terület, belső pont, népesség 2020, profil, az átrajzolt rész aránya | 21 868 |
| `sldu` | 1 958 (2026-os beosztás) | kód, név, terület, belső pont, népesség 2020, profil, az átrajzolt rész aránya | 93 756 |
| `sldl` | 4 873 (2026-os beosztás; Nebraskának és DC-nek nincs) | ugyanaz | 233 126 |
| `meta` | | változat, állapotnap, 12 forrás, 55 oszlopstátusz, 8 megjegyzés | 6 980 |

Profilvektor (20 tárolt egész oszlop, `pk` sorrendben; az arányok 0,1 %-ban): `u18`, `a65`, `age` (medián életkor ×10), `nhw`, `blk`, `his`,
`asn`, `ain`, `ba`, `inc` (dollár), `pov`, `une`, `fb`, `vet`, `uni`, `own`, `mfg`, `agm`, `gov`, `cvap`. A 21. elem, a népsűrűség (`dens`,
fő/km²) nem tárolt: az olvasó számolja a 2020-as népességből és a szárazföldi területből.

Az ACS-ből számolt arányok képlete (számláló / nevező, az ACS 2020–2024 részletes tábláiból):

| kulcs | számláló / nevező | tábla |
|---|---|---|
| `u18`, `a65` | 0–17 évesek, 65 évesek és idősebbek / teljes népesség | B01001 |
| `age` | medián életkor | B01002 |
| `nhw`, `blk`, `asn`, `ain` | nem spanyol ajkú, egyetlen rasszt megjelölő fehér, fekete, ázsiai, amerikai indián és alaszkai őslakos / teljes népesség | B03002 |
| `his` | spanyol ajkú vagy latin-amerikai származású (bármely rassz) / teljes népesség | B03002 |
| `ba` | alapfokozat vagy magasabb / 25 éves és idősebb népesség | B15003 |
| `inc` | a háztartások medián jövedelme az elmúlt 12 hónapban (2024-es dollár) | B19013 |
| `pov` | a szegénységi küszöb 100 %-a alatti jövedelműek / akikre a szegénységi státusz megállapított | C17002 |
| `une` | munkanélküliek / polgári munkaerő | B23025 |
| `fb` | külföldön születettek / teljes népesség | B05012, B05012PR |
| `vet` | veteránok / 18 éves és idősebb polgári népesség | B21001 |
| `uni` | egészségbiztosítás nélküliek / intézeten kívüli polgári népesség | B27020 |
| `own` | tulajdonos által lakott / lakott lakások | B25003 |
| `mfg`, `agm` | feldolgozóipar; mezőgazdaság, erdészet, halászat, vadászat és bányászat / 16 éves és idősebb polgári foglalkoztatottak | C24050 |
| `gov` | helyi, tagállami és szövetségi kormányzati alkalmazottak / ugyanez a sokaság | B24080 |
| `cvap` | 18 éves és idősebb állampolgárok / teljes népesség | B29001, B01001 |

## 2. Források

Mindegyik kiadója a U.S. Census Bureau, kivéve az utolsót. Letöltve: 2026-12-30.

| azonosító | cím | URL | változat | licenc | fajta |
|---|---|---|---|---|---|
| `acs5` | American Community Survey, ötéves becslések 2020–2024, táblaalapú összefoglaló fájl (24 részletes tábla) | https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/5YRData/ | 2020–2024 (kiadva 2026-01-29); 119. Kongresszus és 2024-es tagállami körzetek | közkincs (szövetségi mű, 17 U.S.C. § 105) | hivatalos |
| `pep26` | Population Estimates, Vintage 2026, tagállamok (NST-EST2026-ALLDATA) | https://www2.census.gov/programs-surveys/popest/datasets/2020-2026/state/totals/NST-EST2026-ALLDATA.csv | Vintage 2026 (2026-12-17) | közkincs | hivatalos |
| `pep25` | Population Estimates, Vintage 2025, megyék (CO-EST2025-ALLDATA) és Puerto Rico községei (CC-EST2025-AGESEX-72) | https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/counties/ | Vintage 2025 | közkincs | hivatalos |
| `c2020` | 2020-as népszámlálás, P.L. 94-171 újraosztási adatfájl, tömbrekordok | https://www2.census.gov/programs-surveys/decennial/2020/data/01-Redistricting_File--PL_94-171/ | 2020 (kiadva 2021-08-12) | közkincs | hivatalos |
| `tiger26` | TIGER/Line 2026 és Gazetteer 2026 (nevek, kódok, működési állapot, CBSA, terület, belső pont) | https://www2.census.gov/geo/tiger/TIGER2026/ | 2026 | nem áll szerzői jogi védelem alatt; forrásmegjelölés: U.S. Census Bureau | hivatalos |
| `ua20` | A 2020-as népszámlálás városi és vidéki népessége tagállamonként és megyénként | https://www2.census.gov/geo/docs/reference/ua/ | 2020 | közkincs | hivatalos |
| `ia20` | 2020 Island Areas Censuses, demográfiai profil (AS, GU, MP, VI) | https://www2.census.gov/programs-surveys/decennial/2020/data/island-areas/ | 2020 | közkincs | hivatalos |
| `cog26` | Government Units Survey 2026 (megyei kormányzatok megyei területenként); Individual State Descriptions: 2012 (Kalawao megye) | https://www2.census.gov/programs-surveys/gus/datasets/2026/gov_units_2026.zip | 2026; 2012 | közkincs | hivatalos |
| `gslcg` | Guide to State and Local Census Geography (a 2010-es népszámlálás kiadása): főváros, a tagállammá válás napja | https://www2.census.gov/geo/pdfs/reference/guidestloc/All_GSLCG.pdf | 2013-09-26 | közkincs | hivatalos |
| `bef` | Tömbmegfeleltetési fájlok: 119. és 120. Kongresszus, 2024-es és 2026-os tagállami körzetek | https://www2.census.gov/programs-surveys/decennial/rdo/mapping-files/ | 2025/ és 2027/ alkönyvtár | közkincs | hivatalos |
| `rel24` | A 2024-es tagállami körzetek 2020-as tömbnépessége (SLDU2024_UR_POPAREA, SLDL2024_UR_POPAREA) – a 2024-es beosztás ellenőrzéséhez | https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/ | 2024-11-14 | közkincs | hivatalos |
| `wp-terr` | Wikipedia (angol): Territories of the United States, 1393843752. változat – a négy szigetterület székhelye | https://en.wikipedia.org/w/index.php?oldid=1393843752 | letöltve 2026-12-30 | CC BY-SA 4.0 (csak négy helynév, szöveg nem) | harmadlagos |

A fájlba csak nevek, kódok és számok kerülnek; forrásszöveg nem.

## 3. A szakaszolt bemenetek újraépítése a nyers gyorsítótárból

`U` = a munkakönyvtár (`codec.mjs`: `STAGE` = `$U/stage`, `RAW` = `$U/raw`), `R` = `$U/raw`, `S` = `$U/stage`,
`T` = `tools/data/us/stage/census-people` (az alkalmazás könyvtárából). A Python mindig `-I` kapcsolóval fut, az archívumokat a szkriptek helyben olvassák.

A felhasznált felderítő szkriptek **változatlan** másolatai a `T` könyvtárban: `get.sh`, `ls.sh`, `dl_acs.sh`, `dl_pl.sh`, `pl_states.txt`,
`parse_acs5.py`, `parse_popest.py`, `parse_pl2020.py`, `parse_misc.py`. Saját szakaszoló szkriptek ugyanott: `island_units.py`,
`faces_pl2020.py`, `faces_sld24.py`. Más családok szkriptjei, amelyek az itt olvasott közös táblákat állítják elő (szintén változatlan másolatok, a
saját könyvtáramban, hogy a parancsok a tárolóból futtathatók legyenek): `T/upstream/census-geo/{split_bef.sh, overlaps.py, tables.py}`,
`T/upstream/census-governments/{p01_gov_units.py, p09_isd2012.py}`, `T/upstream/shared/{spine.py, faces.py}`.
(A `T/check_apportionment.py` nem ehhez az építőhöz tartozik.)

```
# 0. letöltés (csak ha a nyers fájl hiányzik; a get.sh a meglévő fájlt nem tölti le újra). A két tömeges letöltő a saját helyéhez képest
#    ../../raw alá ír, ezért a munkakönyvtár tmp/census-people mappájából kell futtatni:
mkdir -p $U/tmp/census-people && cp $T/get.sh $T/ls.sh $T/dl_acs.sh $T/dl_pl.sh $T/pl_states.txt $U/tmp/census-people/
$U/tmp/census-people/dl_acs.sh                      # ACS 2020–2024, 24 tábla  -> $R/census-people/acs5y2024/
$U/tmp/census-people/dl_pl.sh                       # P.L. 94-171, 52 zip      -> $R/census-people/dec2020/pl/
$T/get.sh https://www2.census.gov/geo/pdfs/reference/guidestloc/All_GSLCG.pdf $R/census-people/gslcg/All_GSLCG.pdf
B=https://www2.census.gov/programs-surveys/decennial/rdo/mapping-files/2025/2024-state-legislative-bef
$T/get.sh $B/sldu24.zip $R/census-people/bef2024/sldu24.zip ; $T/get.sh $B/sldl24.zip $R/census-people/bef2024/sldl24.zip
#    a többi nyers fájl ($R/census-people/popest, urban, island-areas; $R/census-geo; $R/census-governments) a felderítés gyorsítótárából való

# 1. census-people – felderítő szkriptek
python3 -I $T/parse_acs5.py   $R/census-people/acs5y2024  $S/census-people   # acs5_2024_{us,state,county,cd,sldu,sldl}.csv        (20 s)
python3 -I $T/parse_pl2020.py $R/census-people/dec2020/pl $S/census-people   # dec2020_pl_state.csv                               (50 s)
python3 -I $T/parse_popest.py $R/census-people            $S/census-people   # popest_county_2020_2025.csv                        (8 s)
python3 -I $T/parse_misc.py   $R/census-people            $S/census-people   # urban_rural_state_2020_2010.csv, urban_rural_county_2020.csv,
                                                                            # island_areas_2020_profile.csv (openpyxl kell hozzá)
# 2. census-people – saját szkriptek
python3 -I $T/island_units.py $R/census-people $S/census-people              # island_areas_2020_units.csv: 4 terület + 13 megyei egység
pdftotext -layout $R/census-people/gslcg/All_GSLCG.pdf $R/census-people/gslcg/All_GSLCG.txt        # poppler 24.02
python3 -I $T/faces_pl2020.py $R/census-people/dec2020/pl $U/tmp/census-geo/work/bef $R/census-geo/grf2026/public_grfc_cur26_09.txt \
        $S/faces_blocks.csv $S/census-people/faces_pl2020.csv                # a 14 441 lap 2020-as népszámlálási számlálói         (1,5 perc)
python3 -I $T/faces_sld24.py  $R/census-people/dec2020/pl $U/tmp/census-geo/work/bef $R/census-people/bef2024/sldu24.zip \
        $R/census-people/bef2024/sldl24.zip $S/faces_blocks.csv $S/census-people/faces_sld24.csv   # 1 196 részlap (MI, MN, MS)    (50 s)

# 3. más családok táblái, amelyeket az építő olvas (a 2. lépés előtt kell meglenniük). A census-geo család letöltője az archívumokat
#    a $R/census-geo/x/<név>/ könyvtárakba csomagolja ki; a kormányzati felmérés táblája openpyxl-t igényel.
$T/upstream/census-geo/split_bef.sh $R/census-geo/x $U/tmp/census-geo/work/bef                      # a négy országos tömbmegfeleltetési fájl tagállamonként
python3 -I $T/upstream/census-geo/overlaps.py $R/census-people/dec2020/pl $U/tmp/census-geo/work/bef \
        $R/census-geo/grf2026/public_grfc_cur26_09.txt $S/census-geo/overlaps                       # (4 perc)
python3 -I $T/upstream/census-geo/tables.py $R/census-geo $S/census-geo                             # states.csv, counties.csv, cd120.csv, sldu.csv, sldl.csv
python3 -I $T/upstream/shared/spine.py $S                                                           # spine.json
python3 -I $T/upstream/shared/faces.py $R/census-people/dec2020/pl $U/tmp/census-geo/work/bef \
        $R/census-geo/grf2026/public_grfc_cur26_09.txt $S/faces_blocks.csv                          # faces_blocks.csv
python3 -I $T/upstream/census-governments/p01_gov_units.py $R/census-governments/gus/x_gov_units_2026/Govt_Units_2026_Final.xlsx 2026 \
        $S/census-governments                                                                       # county_gov_counts_2026.csv
pdftotext $R/census-governments/elected/x_hist_govorg/Individual_State_Descriptions_2012.pdf $R/census-governments/isd/isd2012_raw.txt
python3 -I $T/upstream/census-governments/p09_isd2012.py $R/census-governments/isd/isd2012_raw.txt $S/census-governments   # isd2012/HI.txt
```

Közvetlenül a nyers gyorsítótárból olvasott fájlok: `census-people/popest/2020-2026/state/totals/NST-EST2026-ALLDATA.csv`,
`census-people/popest/2020-2025/counties/asrh/cc-est2025-agesex-72.csv`, `census-people/gslcg/All_GSLCG.txt`,
`census-geo/rel2020/SLDU2024_UR_POPAREA.txt`, `census-geo/rel2020/SLDL2024_UR_POPAREA.txt`,
`state-rules-government/wikipedia/Territories_of_the_United_States.json` (a `state-rules-government` család gyorsítótárazott letöltése).

Ellenőrizve: az `island_units.py`, a `faces_pl2020.py`, a `faces_sld24.py` és a `pdftotext -layout` parancs a tárolóbeli másolatból újrafuttatva
bájtra azonos kimenetet ad a szakaszolt fájlokkal. Az `island_units.py` a cellák szótárát (tábla, mező, címke) a `parse_misc.py` által írt
`island_areas_2020_profile.csv` fájlból veszi a célkönyvtárból, és a területi szintű értékek egyezését megköveteli, ezért utána kell futtatni.

## 4. Az oszlopok státusza

Minden oszlop `doc` (dokumentált: a megnevezett forrásból vett érték, vagy közölt számokból egyetlen osztással képzett arány), kivéve:

| oszlop | státusz | soronkénti jelölés |
|---|---|---|
| `st.cap` | `mixed` | `st.capSrc`: `g` = `gslcg` (hivatalos; 50 tagállam és Puerto Rico), `w` = `wp-terr` (harmadlagos; AS, GU, MP, VI), `-` = nincs adat (DC) |
| `cd.p`, `sldu.p`, `sldl.p` | `mixed` | `ps` (futáshossz-kódolt): `a` = dokumentált (`acs5`), `e` = modellbecslés, `i` = dokumentált (`ia20`), `n` = nincs adat |
| `st.hu` | – | szerkesztői magyar névalak, nem forrásadat (nincs a `meta.status`-ban) |

Dokumentált oszlopok forrásai: `st.fips/usps/name/kind/area/lon/lat` `tiger26` (a négy szigetterület tagállami szintű belső pontja `ia20`);
`st.adm`, `st.cap` `gslcg`; `st.div/base20/est/births/deaths/intl/dom` `pep26`; `st.pop20`, `cty.pop20`, `cd/sldu/sldl.pop20` `c2020` tömbösszeg a
2026-os határokra (`bef`), a szigetterületeken és 13 megyei egységükön a szigetterületi népszámlálás létszáma (`ia20`); `st.urb`, `cty.urb` `ua20`; `cty.id/name/k/cbsa/area/lon/lat` `tiger26`, a `kinds` negyedik eleme (megyei kormányzat) `cog26`;
`cty.pop25/gr/nat/mig` `pep25`; `st.p`, `cty.p` `acs5` (szigetterületek: `ia20`); `sldu/sldl.code`, `.name`, `cd/sldu/sldl.area/lon/lat` `tiger26`;
`cd/sldu/sldl.pe` `c2020` + `bef`.

Profilsorok állapota: tagállam 52 `a` / 4 `i`; megye 3 222 `a` / 11 `i` / 2 `n`; kongresszusi körzet 298 `a` / 139 `e` / 4 `i`;
felsőházi körzet 1 921 `a` / 37 `e`; alsóházi körzet 4 847 `a` / 26 `e`.

## 5. A becslés (`est`) módja és mért hibája

**Mely körzet változott.** Egy körzet akkor változatlan, ha a lakott 2020-as tömbjeinek halmaza a régi és az új beosztásban azonos (a
tömbmegfeleltetési fájlokból, tömbönként összevetve). A 120. Kongresszus 435 körzetéből 139 változott a 119.-hez képest (AL 4, CA 44, FL 21,
LA 6, NC 2, OH 13, TN 8, TX 37, UT 4). A tagállami körzetek közül a 2024-es beosztáshoz (ezt közli az ACS) képest 37 felsőházi (MI 14, MN 14,
MS 9) és 26 alsóházi (MN 21, MS 5) változott; a többi tagállamban a 2024-es és a 2026-os fájl minden tömbje azonos. Ellenőrzés: a 2024-es
körzetek tömbnépessége minden tagállamban megegyezik a hivatalos `rel24` táblával.
A csak **lakatlan** tömbökben módosult körzetek dokumentáltak maradnak: 6 kongresszusi (0611, 0612, 0615, 0619, 1203, 1206), 18 felsőházi és
21 alsóházi (MN, MS; a lista a `meta.notes`-ban).

**Eljárás** (tagállamonként, a „lapokon”: a megye × CD120 × SLDU × SLDL × CD119 – a három érintett tagállamban × SLDU 2024 × SLDL 2024 – szerinti
legfinomabb közös felosztáson, amelynek 2020-as tömbnépessége pontos):
1. Az ACS közölt számlálóit (31 sorozat: minden arány számlálója és a maradéka) a lapokra bontjuk arányos illesztéssel (IPF, 400 kör). A peremek a
   dokumentált ACS-összegek: megye, a 119. Kongresszus körzete, a 2024-es felső- és alsóházi körzet.
2. Kiinduló súlyok: rasszra és eredetre a lap megfelelő 2020-as népszámlálási számlálója; életkorra a 18 év alattiak, illetve a felnőttek 2020-as
   létszáma (a 65 évesek és idősebbek kiinduló súlya is a felnőttek száma, mert a tömbadat nem bontja tovább); minden másra regressziós súly:
   tagállamonként nemnegatív legkisebb négyzetekkel illesztjük a dokumentált egységek ACS-számlálóját nyolc népszámlálási számlálóra (öt rassz- és
   eredetcsoport, a többiek, a 18 év alattiak, a lakott lakások), és a lapra az így kapott összeget tesszük. Minden lakott lap kap még egytized főt,
   hogy a 2020-ban üres csoportba is kerülhessen ACS-létszám.
3. Az új körzet arányai a lapjainak összegéből adódnak. Az illesztés maradék eltérése a peremektől legfeljebb 0,8 % (a cél, de legalább 50 fő arányában).
4. Mediánok (életkor, jövedelem): a lap kiinduló értéke a legkisebb dokumentált egységé, amelybe esik, majd a súlyozott átlagokat a dokumentált egységek
   mediánjához igazítjuk. A körzet becslése az **előd** (a régi beosztás legnagyobb népességátfedésű körzete) közölt mediánja szorozva az új és a régi
   körzet lapátlagának hányadosával. A becsült jövedelem három értékes jegyre kerekített.

Következmény: a becslés hibája a körzet átrajzolt részével arányos. Ezt a részt a `pe` oszlop adja meg (a körzet 2020-as népességének az elődön
kívül élő része, 0,1 %): kongresszusi körzetek 2 / 22 / 51 / 64 (1 % alatt / 1–10 % / 10–30 % / 30 % felett; legnagyobb 76,6 %: FL-22), felsőházi
14 / 3 / 5 / 15, alsóházi 20 / 1 / 4 / 1. Minnesotában csak néhány tömb került át (felsőház legfeljebb 0,1 %, alsóház legfeljebb 1,1 %), ott a becslés
a régi körzet közölt értékeit adja vissza (pl. 49A alsóházi körzet: közölt medián jövedelem 119 106 USD, becslés 119 000).

**Mért hiba (óvatos mérce: a teljesen új körzet esete).** A 119. Kongresszus 429 körzetét (a többkörzetes tagállamokban) a saját peremük és előd nélkül, csak a megyei és
tagállami körzeti peremekből becsültük, és a közölt ACS-értékhez mértük. Átlagos abszolút eltérés / 90. percentilis / legnagyobb:

| mutató | eltérés | mutató | eltérés |
|---|---|---|---|
| `u18` | 0,09 / 0,2 / 0,6 százalékpont | `pov` | 0,19 / 0,5 / 1,2 százalékpont |
| `a65` | 0,21 / 0,5 / 1,9 | `une` | 0,07 / 0,2 / 0,6 |
| `age` | 0,35 / 0,8 / 2,1 év | `fb` | 0,24 / 0,7 / 3,7 |
| `nhw` | 0,12 / 0,3 / 0,9 | `vet` | 0,08 / 0,2 / 0,8 |
| `blk` | 0,09 / 0,3 / 0,6 | `uni` | 0,14 / 0,4 / 1,9 |
| `his` | 0,12 / 0,3 / 1,4 | `own` | 0,64 / 1,7 / 6,5 |
| `asn` | 0,07 / 0,2 / 0,7 | `mfg` | 0,13 / 0,3 / 1,0 |
| `ain` | 0,01 / 0,0 / 0,1 | `agm` | 0,05 / 0,1 / 1,8 |
| `ba` | 0,58 / 1,3 / 5,5 | `gov` | 0,18 / 0,5 / 1,7 |
| `inc` | 3,0 % / 6,2 % / 17,7 % | `cvap` | 0,19 / 0,5 / 1,7 |

A tényleges becsléseknél a régi körzet pereme és az előd mediánja is rendelkezésre áll, ezért a várható hiba ennél kisebb, és annál kisebb, minél
kisebb a körzet átrajzolt része. A becsült sorok így is modellbecslések: a felület „becslés” jelzéssel mutassa őket.

## 6. Döntések (ahol a szerződés választást hagyott)

- **Magyar nevek:** csak ott tér el az angoltól, ahol a magyar alak valóban használatos: Alaszka, Kalifornia, Észak- és Dél-Karolina, Észak- és
  Dél-Dakota, Új-Mexikó, Nyugat-Virginia, Columbia kerület, Amerikai Szamoa, Északi-Mariana-szigetek, Amerikai Virgin-szigetek. A többi (Pennsylvania,
  Hawaii, Puerto Rico, Guam …) az angol névvel azonos.
- **Belépés napja, főváros:** a Census Bureau földrajzi útmutatójából (50 belépési nap, 51 főváros). A négy szigetterület székhelye a Wikipediából
  (harmadlagos), soronként jelölve. DC-nél a forrásban nincs fővárossor: üres.
- **Megyetípus:** a TIGER három kódja (LSAD, CLASSFP, FUNCSTAT) és a megyei kormányzat megléte. Az utóbbi a 2026-os kormányzati egységfelmérésből
  való: a megyei területen van-e megyei kormányzat (3 031 igen, 113 nem). New York öt megyéje a felmérésben egy terület (megyei kormányzat nélkül);
  Kalawao megye az ISD 2012 szerint a tagállami kormányzat része. Puerto Rico községeire és a szigetterületekre a felmérés nem terjed ki (91 egység: `null`).
- **Belső pont:** a TIGER belső pontja (ezredfokban), nem mértani középpont.
- **Megyei változás:** (2025. július 1-jei becslés − 2020. április 1-jei becslési bázis) / bázis, ezrelékben; a természetes szaporodás és a vándorlási
  egyenleg ugyanerre a bázisra vetítve. Puerto Rico községeinél a bázis a kor–nem szerinti fájl első (2020. április 1-jei) sora.
- **Városi arány:** a városi–vidéki tábla saját népességével számolva. Connecticutban a tábla 2022-es régióhatárai két régióban 363 fővel eltérnek a
  2026-os tömbbesorolástól (09140: +363, 09170: −363); az arány a tábla szerinti.
- **Jövedelem:** a dokumentált értékek a közölt pontos dollárösszegek (nem három értékes jegyre kerekítve), hogy a forrással egyeztethetők legyenek.
  Öt alsóházi körzetben (09042, 09136, 09141, 25109, 51006) az érték az ACS felső kódja: 250 001 („250 000 dollár vagy több”).
- **Küldötti körzetek:** a `cd` tábla végén, DC, AS, GU, MP, PR, VI sorrendben; népességük és profiljuk a területé (DC, PR: az ACS 98-as körzetsora).
- **Többletoszlopok a szerződéshez képest:** tagállami becslési bázis, a 2020. július 1-jei becslés, évenkénti születés, halálozás, nemzetközi és
  belföldi vándorlás, városi arány, tagállami profil és belső pont; megyei természetes szaporodás és vándorlás; a körzetek területe; `pe`.

## 7. Eltérések a szerződéstől

1. A népsűrűség nem tárolt egész oszlop: az olvasó számolja (lebegőpontos, fő/km²).
2. A dokumentált medián jövedelem nincs három értékes jegyre kerekítve (lásd 6.).
3. A szigetterületek profilja nem ACS, hanem a 2020-as szigetterületi népszámlálás (dokumentált, `ia20`), eltérő meghatározásokkal: a jövedelem és a
   szegénység 2019-re vonatkozik; AS, GU és MP esetében a `nhw` és `blk` az egyetlen rasszt megjelölő fehérek és feketék aránya a spanyol ajkú
   eredettől függetlenül (a Virgin-szigeteken nem spanyol ajkú); az `asn` és `ain` mindenütt eredettől független; az `fb` a „máshol születettek”
   aránya; a `gov` az összes kormányzati alkalmazott; `cvap` nincs. A társadalmi és gazdasági jellemzők sokasága Amerikai Szamoán, Guamon és a
   Virgin-szigeteken a háztartásokban élő népesség (Guamon a katonai lakóegységekben élők nélkül), az Északi-Mariana-szigeteken a teljes népesség.
4. A megyei működési státusz forrása a 2026-os felmérés, az ISD 2012 csak Kalawao megyénél.
5. A más családokhoz tartozó szkriptek másolatai a saját családom könyvtárában vannak (`T/upstream/`), nem a családjukéban.
6. Puerto Rico `st.intl` oszlopa a teljes vándorlási egyenleg (a forrás nem bontja); a `st.dom` ott hiány.

## 8. Hiányok – amit a játéknak „nincs dokumentált adat” felirattal kell mutatnia

Az olvasóban a hiány mindenütt `NaN` (szövegnél `null`).

| hol | mi hiányzik | miért |
|---|---|---|
| AS, GU, MP, VI (tagállami szint) | becslések 2020–2026, becslési bázis, születés, halálozás, vándorlás; `cvap` | a népességbecslések és az ACS nem terjednek ki rájuk; egyetlen adatpont a 2020-as népszámlálás |
| 13 szigetterületi megyei egység | 2025-ös becslés, változás, természetes szaporodás, vándorlás; `cvap` | ugyanez |
| Rose Island (60030), Swains Island (60040) | a teljes profil és a városi arány | 2020-ban lakatlan |
| Puerto Rico (tagállami szint) | belföldi vándorlás | a forrás csak a teljes egyenleget közli |
| Puerto Rico 78 községe | természetes szaporodás, vándorlás | a megyei összetevőfájl nem tartalmazza |
| 91 egység (Puerto Rico, szigetterületek) | van-e megyei kormányzat | a kormányzati egységfelmérés nem terjed ki rájuk |
| Columbia kerület | főváros | a forrás nem közöl |
| DC és az 5 terület | belépés napja | nem tagállamok (`null`) |
| De Baca megye, Új-Mexikó (35011) | medián háztartási jövedelem | az ACS nem közli |
| körzetek (`cd`, `sldu`, `sldl`) | városi arány | körzetekre nincs kész tábla |
| megyék | CBSA neve | csak a kód van a csomagban (1 320 megye egy térséghez sem tartozik: 0) |
| 139 + 37 + 26 átrajzolt körzet | dokumentált profil | modellbecslés van helyette (`est`) |

Egyéb korlátok: az ACS mintavételi hibahatárai nincsenek a csomagban (a kis egységek értékei zajosak, pl. Loving megye, Texas: 64 lakos);
megyei becslés 2026-ra nincs (a megyei sorozat Vintage 2025, a tagállami Vintage 2026 – a két sorozat országos összege 2025-re 2 033 fővel eltér);
a 2020-as tömbszámok a népszámlálás adatvédelmi zaját hordozzák.

## 9. Az olvasó (`src/usa/pack-units.ts`)

Szintek: `UnitLevel` = `'st' | 'cty' | 'cd' | 'sldu' | 'sldl'`. Minden függvény a szint sorrendjében ad vissza tömböt; a visszafejtés az első
híváskor történik, az eredmény gyorsítótárazott (a visszaadott tömböket ne módosítsd). Hiány: `NaN`.

- Azonosítás: `unitCount`, `unitGeoids`, `unitRow(lv, geoid)` (−1, ha nincs), `unitNames` (hivatalos angol név), `unitStates` (tagállamindex soronként),
  `unitRange(lv, st)` (a tagállam sorainak [tól, ig) tartománya; a `cd` szinten csak a szavazati jogú körzetek), `stateIndex('CA' | '06')`.
- Tagállam: `stateUnits()` (`fips`, `usps`, `name`, `hu`, `kind`, `admitted`, `capital`, `capitalSrc`, `division`, `region`), `stateEstimate(év)`,
  `stateEstimateYears()`, `stateBase2020()`, `stateComponent('births' | 'deaths' | 'intl' | 'dom', év)`, `stateComponentYears()`; `DIVISION_HU`, `REGION_HU`.
- Megye: `countyShortNames`, `countyKinds`, `countyKindIndex`, `countyKind(row)` (`lsad`, `classfp`, `funcstat`, `gov: boolean | null`, `suffix`, `hu`),
  `FUNCSTAT_HU`, `countyCbsa`, `countyPop2025`, `countyGrowth`, `countyNatural`, `countyMigration`.
- Kongresszusi körzet: `CD_VOTING` (435), `cdNumbers` (0 = egyetlen körzet vagy küldött), `cdLabels` (`CA-12`, `WY-AL`), `cdIsDelegate(row)`,
  `cdDelegateRow(st)`. Tagállami körzet: `sldCodes(lv)`.
- Minden szinten: `pop2020`, `landKm2`, `centroidLon`, `centroidLat`; `urbanShare('st' | 'cty')`.
- Profil: `PROFILE_KEYS` (20 tárolt + `dens`), `PROFILE_HU`, `profileColumn(lv, kulcs)`, `profileOf(lv, row)`, `profileStatus(lv, row)`
  (`'doc' | 'est' | 'none'`), `profileSource(lv, row)` (`'acs5' | 'ia20' | null`), `profileFlags(lv)` (soronként egy betű), `redrawnShare(lv)`
  (a becsült sorokon az átrajzolt rész, 0,1 %; máshol `NaN`). `unitsMeta()` a fejléc.
- A magyar megnevezések: `UNIT_LEVEL_HU`, `PROFILE_HU`, `DIVISION_HU`, `REGION_HU`, `FUNCSTAT_HU`, a megyetípusé `countyKind(row).hu`.
