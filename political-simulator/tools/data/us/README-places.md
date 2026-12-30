# `data/usa/places.json`, `economy.json`, `names.json` – települések, gazdaság, névtáblák (gazda: `places`)

| csomag | építő | olvasó | teszt | méret (keret) |
|---|---|---|---|---|
| `places.json` | `tools/data/us/build-places.mjs` | `src/usa/pack-places.ts` | `tests/usa-data-places.test.ts` (7 teszt) | **345 093 bájt** (360 000) |
| `economy.json` | `tools/data/us/build-economy.mjs` | `src/usa/pack-economy.ts` | `tests/usa-data-economy.test.ts` (8 teszt) | **115 913 bájt** (130 000) |
| `names.json` | `tools/data/us/build-names.mjs` | `src/usa/pack-names.ts` | `tests/usa-data-names.test.ts` (4 teszt) | **50 376 bájt** (60 000) |

Állapotnap: 2026-12-30. Minden nyers fájl letöltésének napja 2026-12-30.

```
node tools/data/us/build-places.mjs      # kb. 10 másodperc
node tools/data/us/build-economy.mjs     # 1 másodpercen belül
node tools/data/us/build-names.mjs       # 1 másodpercen belül
node --test tests/usa-data-places.test.ts tests/usa-data-economy.test.ts tests/usa-data-names.test.ts   # 19 teszt
node_modules/.bin/tsc --noEmit
```

Az építők a `codec.mjs` `STAGE` és `RAW` könyvtárából olvasnak (`US_STAGE`, `US_RAW` felülírja), hálózatot nem használnak. Kétszer
futtatva mindhárom kimenet bájtra azonos (ellenőrizve). Minden ellenőrzés `must`: ha egy is megbukik, a fájl nem íródik ki.
Kitalált érték egyik fájlban sincs: ami a forrásban nincs meg, az −1 (vagy a sor minőségjelzője 0) – a játékban **„nincs dokumentált
adat”**. A fejléc (`meta`) minden csomagban tartalmazza a forrásokat (`sources`), az oszlopok státuszát (`status`) és az oszlop →
forrásazonosító táblát (`src`: egy oszlopra a leghosszabb illeszkedő előtag érvényes; olvasója `placesSourcesOf`, `economySourcesOf`,
`namesSourcesOf`). Ebből tudja a homlokzat (`gradeOf`, `sourceOf`), melyik oszlop mögött áll hivatalos és melyik mögött harmadlagos forrás.

Licenc: a Census Bureau, a BEA és az OMB adatai az amerikai szövetségi kormány munkái, közkincsek (17 U.S.C. 105). A két harmadlagos
forrásból (lásd 2.2) csak egyedi tényadat (adókulcs) került át, szöveg nem.

---

## 1. `places.json`

### 1.1 Táblák és oszlopok

| tábla | sorok | tartalom | bájt |
|---|---|---|---|
| `pl` | 4 477 | települések: név, fajta, tagállam, fő megye, kód, népesség 2025 és 2020, vetített pont; az első 2 093 sorra társadalmi kép és pénzügyek | 210 161 |
| `sd` | 876 | a legalább 10 000 tanulós iskolarendszerek | 41 528 |
| `ca` | 3 235 (a közös megyesorrend) | megyei terület: helyi önkormányzatok száma, saját bevétele, kiadása, létszáma; választott tisztségviselők 1992 | 84 067 |
| `stFips` | 56 | a tagállamok kétjegyű FIPS-kódja (a 7 jegyű településkódhoz) | 281 |
| `meta` | | 8 forrás, 46 oszlopstátusz, `src` tábla, 12 megjegyzés | 8 733 |

**`pl` – települések.** A sorok a 2025-ös népesség csökkenő sorrendjében állnak (holtversenynél a 7 jegyű kód szerint). T1 = az első
`n1` = 387 sor (legalább 100 000 fő), T2 = a következő 1 706 sor (25 000–99 999 fő), T3 = a maradék 2 384 sor (10 000–24 999 fő);
`n12` = 2 093. Az első 982 sor pontosan az 50 000 főnél népesebb egységek köre, ugyanabban a sorrendben, mint a polgármester-tábla
(`stage/local-officials/cities_50k_mayors.csv`; az építő ellenőrzi).

| oszlop | egység, kódolás | státusz |
|---|---|---|
| `name` | játékbeli név (a Census nevéből a típusutótag nélkül: „New York city” → New York) | doc |
| `kind` | soronként egy betű: `c` város, `t` town, `v` village, `b` borough, `m` municipality, `u` összevont város–megye, `d` népszámlálási kijelölt hely (Honolulu); nagybetű = megye alatti egység: `T` township, `C` charter township, `N` town | doc |
| `st`, `cty` | a tagállam és a fő megye indexe a közös sorrendben (több megyés településnél a legnépesebb rész megyéje; New York: Kings) | doc |
| `code` | 5 jegyű FIPS-kód számként; a 7 jegyű kód = `stFips[st]` + öt jegyre kiegészített `code` | doc |
| `p25` | népesség 2025. július 1-jén, fő (Vintage 2025) | doc |
| `p20` | a 2020. április 1-jei becslési alap, fő | doc |
| `gx`, `gy` | a belső pont a térkép rácsán: x km = −2520 + 0,05·gx, y km = −1570 + 0,05·gy | vegyes: 17 sorban (`snap`) számított |
| `snap` | a 17 sor indexe, ahol a Gazetteer belső pontja vízre esik (San Francisco, Boston, Corpus Christi, Santa Monica, Portland ME …): a pont a fő megye legközelebbi partjára, 0,4 km-rel beljebb került; San Franciscónál a megye legnépesebb lapjának címkepontja (a Gazetteer pontja a Farallon-szigeteknél, a nyílt óceánon van) | est |
| `own` | csak a 1 253 town/township sorra (azok sorrendjében): a 2025-ös népességből a bejegyzett településeken kívül élők, fő | doc |
| `prof.wh`, `bl`, `hi`, `as` | nem spanyol ajkú fehér, fekete, ázsiai, illetve spanyol ajkú népesség aránya, 0,1 % | doc |
| `prof.ba` | diplomások aránya a 25 éves és idősebb népességben, 0,1 % | doc |
| `prof.inc` | a háztartások mediánjövedelme, dollár (250 001 = a forrás felső kódja) | doc |
| `prof.pov`, `a65` | szegénységi arány, 65 éves és idősebbek aránya, 0,1 % | doc |
| `fin.rev`, `exp`, `debt` | az önkormányzat általános bevétele, közvetlen általános kiadása, fennálló adóssága, dollár/fő, 2022-es pénzügyi év | **mixed** (soronként: `fin.q`) |
| `fin.q` | soronként egy számjegy: 0 nincs adat, 1 többségében jelentett tételek (dokumentált), 2 legalább felerészt a Census imputálása (becslés) | doc |

**`sd` – iskolarendszerek** (a tanulólétszám csökkenő sorrendjében): `name`, `st`, `cty` (közös indexek), `enr` (őszi tanulólétszám, fő),
`rev` (összes bevétel / tanuló, dollár), `cur` (folyó kiadás tanulónként, a forrás PPCSTOT oszlopa, dollár), `typ` (a fenntartó
kormányzat Census-típusa: 0 tagállam, 1 megye, 2 település, 3 township, 5 önálló iskolakörzet). Mind **doc**, 2024-es pénzügyi év.

**`ca` – megyei területek** (3 235 sor a közös megyesorrendben):

| oszlop | tartalom | év | státusz |
|---|---|---|---|
| `co`, `mu`, `tw`, `sp`, `si`, `sdp` | megyei, települési, township-önkormányzatok, különleges célú körzetek, önálló iskolakörzetek, függő iskolarendszerek száma | 2026 | doc |
| `own`, `exp` | a területen működő összes helyi önkormányzat saját bevétele (adók + díjak + egyéb) és közvetlen általános kiadása, dollár/fő | 2022 | **mixed** (soronként: `fq`) |
| `fq` | megyénként egy számjegy: 0 nincs adat, 1 többségében jelentett rekordok, 2 többségében imputált | 2022 | doc |
| `emp` | a helyi önkormányzatok teljes munkaidős alkalmazottai 10 000 lakosra | 2022. március | **mixed** (soronként: `eq`) |
| `eq` | megyénként egy számjegy: 0 nincs adat, 1 a létszám többsége nem imputált tétel, 2 legalább a fele imputált | 2022. március | doc |
| `eoC`, `eoM`, `eoT`, `eoS`, `eoD` | választott megyei, települési, township-, iskolakörzeti, különleges körzeti tisztségviselők száma | 1992 | doc |
| `eoSt` | ugyanez tagállamonként (`c`, `m`, `t`, `s`, `d`; 56 elemű tömbök) | 1992 | doc |
| `nyc` | `host` = New York megye sora, `parts` = a másik négy New York-i megye sora | | |

### 1.2 Források

| azonosító | kiadó, cím, évjárat | URL |
|---|---|---|
| `pep25` | U.S. Census Bureau, Population Estimates Program: Vintage 2025 megye alatti becslések (SUB-EST2025) és megyei becslések (CO-EST2025-ALLDATA) | https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/cities/totals/sub-est2025.csv |
| `gaz26` | U.S. Census Bureau, Geography Division: 2026 U.S. Gazetteer Files (places, county subdivisions) | https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2026_Gazetteer/ |
| `acs5` | U.S. Census Bureau: American Community Survey 5 éves becslések 2020–2024 (B01001, B03002, B15003, B19013, C17002) | https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/5YRData/ |
| `cog22` | U.S. Census Bureau: 2022 Census of Governments – Finance, Individual Unit File (2022-es pénzügyi év) | https://www2.census.gov/programs-surveys/gov-finances/tables/2022/2022_Individual_Unit_File.zip |
| `cog22e` | U.S. Census Bureau: 2022 Census of Governments – Employment, Individual Unit Files (2022. március) | https://www2.census.gov/programs-surveys/apes/datasets/2022/2022%20COG-E%20Individual%20Unit%20Files.zip |
| `gus26` | U.S. Census Bureau: Government Units Survey 2026 (a 2026. június 30-án végződő pénzügyi évben működő önkormányzatok jegyzéke) | https://www2.census.gov/programs-surveys/gus/datasets/2026/gov_units_2026.zip |
| `f33` | U.S. Census Bureau: Annual Survey of School System Finances (F-33), 2024-es pénzügyi év (`elsec24t.txt`) | https://www2.census.gov/programs-surveys/school-finances/tables/2024/secondary-education-finance/elsec24t.txt |
| `eo92` | U.S. Census Bureau: 1992 Census of Governments, Popularly Elected Officials – a történeti adatbázis megyei táblája (`3_Govt_Org_Elected_Officials.xls`, 26. tábla) | https://www2.census.gov/programs-surveys/gov-finances/datasets/historical/1-3_Govt_Org_Nat_CoArea_ElecOff.zip |

Mind hivatalos (`kind: official`), közkincs. Az NCES LEA-jegyzéke (`ccd_lea_029_2526`) a `p07` előkészítő bemenete, de a csomagba adat nem
kerül belőle (az építő csak az F-33 oszlopait használja); az öt kézi névjavítás helyesírásának ellenőrzésére szolgált.

**A Census figyelmeztetése az egységszintű fájlokhoz** (2022 State and Local Finance Public Use Files Disclaimer; 2022 State & Local
Government Employment & Payroll Individual Unit File Disclaimer): az egyedi rekordokat a Census kizárólag a tagállami és
kormányzattípus szerinti becslések érdekében szerkeszti; a rekordok „should not be viewed as an accurate time series for any individual
unit”, a pénzügyi fájl „may contain high levels of non-sampling error”. A fájlokból készített saját összegzésnél a Census csak az
eredeti adat forrásaként nevezhető meg: a megyei összegek (`ca.own`, `ca.exp`, `ca.emp`) és az egy főre vetített települési értékek
(`pl.fin`) **az építő számításai, nem a Census közlései**; a Census ezeket nem ellenőrizte és nem hagyta jóvá. Mindkét fájl tételenként
jelzi, mi jelentett és mi imputált adat (pénzügy: a tételsorok 18 %-a imputált; létszám: a helyi önkormányzatok teljes munkaidős létszámának 20,8 %-a). Ezért ezek
az oszlopok `mixed` státuszúak, soronkénti minőségjelzővel (`fin.q`, `ca.fq`, `ca.eq`), és a játék csak tájékoztató adatként mutathatja őket.

### 1.3 Döntések, ahol a szerződés választást hagyott

- **Egy tábla a bejegyzett településeknek és a town/township egységeknek.** A polgármester-tábla 982 egysége között 158 megye
  alatti egység van (New York, New Jersey, Pennsylvania, Új-Anglia, Michigan stb. town- és township-önkormányzatai), ezért ezek is
  sorok. A kör a `local-officials` család szabálya (`p01_universe.py`): SUMLEV 162 legalább 10 000 fővel (3 224), és SUMLEV 061
  legalább 10 000 fővel, működő önkormányzattal (FUNCSTAT A, B, C), ha a neve nem egy bejegyzett település neve, és nem egybeeső egy
  ilyennel (azonos tagállam és alapnév, 6 %-on belüli népesség) (1 253). A town/township területén lehetnek bejegyzett települések,
  amelyek külön sorok: a népességek ezért **nem adhatók össze**; a `pl.own` adja meg, hányan élnek a town/township területén a
  bejegyzett településeken kívül (488 egységnél van ilyen rész, 23 teljes egészében bejegyzett településekből áll, pl. Niles
  township, Illinois: 0).
- **A T1 kör**: 387 sor, ebből 343 bejegyzett település (ez a szerződés „≈ 343” száma) és 44 town/township.
- **`p20`** a Vintage 2025 becslési alapja (2020. április 1., a 2025-ös határokra átszámítva, a népszámlálás utólagos javításaival),
  nem a 2020-ban közzétett népszámlálási szám; így a 2020-as és a 2025-ös érték ugyanarra a területre vonatkozik.
- **Név és fajta**: a Census nevének típusutótagja a `kind` betűje lesz; 20 név kézi átírású (összevont kormányzatok: Athens,
  Augusta, Macon, Lexington, Louisville, Butte, Nashville, Hartsville, Indianapolis, Anchorage, Juneau, Carson City; Honolulu;
  Milford; Princeton; Paso Robles; Ventura; Boise; Pecos; Orange township, New Jersey). Azonos nevű township több is van egy
  tagállamban (pl. 13 „Center” Indianában): a megkülönböztetéshez a megye kell (`cty`).
- **Pont**: a Gazetteer belső pontja az összetett Albers-vetülettel (az építő a három érintett keret – szárazföld, Alaszka, Hawaii –
  állandóit másolja; más terület nem kell, mert 10 000 főnél népesebb bejegyzett település csak a tagállamokban és a fővárosban van
  ebben a körben). Az építő futás közben ellenőrzi, hogy mind a 4 477 pont rácsértéke azonos a `tools/data/us/stage/census-geo/proj.mjs`
  (a scout vetülete) és a `tools/data/us/stage/census-geo/frames.mjs` (a `geo` építő vetülete) eredményével, a rács és a keretek állandói megegyeznek a `data/usa/geo.json`-ban
  szállítottakkal, és minden alaszkai, hawaii pont a saját betétkeretében van. A town/township pontja a megye alatti egységek
  Gazetteer-fájljából való (egy kódjavítással: South Orange Village).
- **Társadalmi kép**: a bejegyzett települések ACS-sora a 7 jegyű kódon, a town/townshipé a 10 jegyű megye alatti kódon; két
  pennsylvaniai township (Mount Lebanon, Penn Hills) a becslésekben település, az ACS-ben megye alatti egység – ott az utóbbi sor áll.
  Az építő ellenőrzi, hogy az ACS-népesség 15 %-on belül van a 2022-es becsléshez képest.
- **Pénzügyek** (`pl.fin`): az egységfájl települési (2-es típus) vagy township- (3-as típus) rekordja a 7 jegyű kódon; hét kódjavítás
  (összevont kormányzatok, Honolulu, Easthampton, South Orange Village). Nevező: a sor 2022. július 1-jei becslése; az összevont
  város–megye kormányzatoknál annak a megyének a népessége, amelyet megyeként is kiszolgálnak (Jacksonville, Indianapolis, Nashville,
  Louisville, Honolulu, Baton Rouge, Augusta, Kansas City [Kansas], Athens, Lafayette, Butte, Houma), Milfordnál az összevont város
  teljes népessége. **Az általános bevétel** a szövetségi, tagállami és más helyi önkormányzattól kapott pénzt is tartalmazza: az
  előkészített `gen_rev` oszlop a helyi szektor összesítő sora (a helyi önkormányzatok egymás közti átutalásai nélkül), ezért az építő
  a nyers egységfájlból hozzáadja a D kódú tételeket (pl. New York: 119 636 608 + 1 295 169 ezer dollár). A town/township sorok
  értéke a township saját, a Középnyugaton igen kicsi költségvetése (pl. Niles township: 34 dollár/fő).
- **Hibás rekordok kiszűrése** (`fin.q = 0`): a sor egésze hiányzó adat, ha az egység rekordjának egyik oldala nulla (általános
  bevétel vagy közvetlen általános kiadás – a forrásban csak az egyik oldal tételei vannak meg, pl. New Rochelle: csak adósságtételek),
  vagy ha az általános bevétele és az összes általános kiadása (közvetlen + más kormányzatnak átadott) több mint háromszorosan eltér
  (pl. Old Bridge township). A forrás negatív adóssága (Niles township) −1 az adósságoszlopban, a sor többi értéke marad.
- **Iskolarendszerek neve**: az F-33 nagybetűs, rövidített nevét (LOS ANGELES UNIF SCH DIST) az építő rövidítéstáblával bontja ki; a
  texasi nevek végéről lekerül a körzetszám; öt név kézi javítás, mert a forrásban elírt vagy csonka (Grapevine-Colleyville Independent
  School District, Arlington Independent School District, Craven County Schools, Davenport Community School District, Berkeley County
  School District). A kibontott név nem mindig a hivatalos teljes név.
- **Megyei terület**: a Census megyei területe a megyével azonos, két kivétellel: New York City öt megyéje egy terület (a darabszámok
  a New York megyei soron, a másik négy megyén −1; az egy főre jutó értékek az öt megye együttes népességére számolva mind az öt
  soron azonosak), Kalawao megyének (Hawaii) pedig nincs sora. A saját bevétel = adók + díjak + egyéb általános bevétel; a nevező a
  megye 2022-es becslése; a létszám a teljes munkaidős alkalmazottak száma (nem teljes munkaidőre átszámított létszám). Minden
  önkormányzat egy megyei területhez tartozik (a több megyére kiterjedő iskolakörzet vagy különleges körzet a Census szerinti
  megyéjéhez), ezért egyes megyék értékei nem a helyben nyújtott szolgáltatást mérik: pl. Broomfield (Colorado) területén a fájlban
  nincs iskolakörzet (az iskoláit fenntartó körzetek más megyékhez tartoznak), a létszámaránya ezért alacsony (84 / 10 000 lakos).
- **A megyei pénzügyi összegek szűrése** (`ca.fq = 0`, az értékek −1): (A) a megyei önkormányzat rekordja hibás (a fenti szabály
  szerint) vagy hiányzik, pedig van megyei önkormányzat: 120 terület; (B) egyik oldalán nulla a rekordja egy településnek (az erős
  township-rendszerű tizenkét tagállamban town/townshipnek is), amely a terület népességének legalább tizedét adja: 48 terület;
  (C) a terület összesített általános bevétele és közvetlen általános kiadása több mint kétszeresen eltér: 8 terület. A megmaradó
  soroknál `fq = 2`, ha az általános bevétel legalább fele olyan egységektől származik, amelyek tételeinek legalább fele imputált
  (182 terület), különben 1.
- **A megyei létszám szűrése** (`ca.eq = 0`, az érték −1): (A) a területen van megyei önkormányzat, de a rekordjában nincs teljes
  munkaidős alkalmazott: 5 terület (17071, 38043, 39079, 50013, 50019; pl. Jackson megye, Ohio: 0 teljes és 7 részmunkaidős);
  (B) üres – sem teljes, sem részmunkaidős alkalmazottat nem tartalmazó – a rekordja egy településnek (az erős township-rendszerű
  tagállamokban town/townshipnek is), amely a terület népességének legalább tizedét adja: 9 terület (19071, 27063, 27087, 29207,
  38001, 46069, 46117, 48149, 53043). A megmaradó soroknál `eq = 2`, ha a teljes munkaidős létszám legalább fele imputált tétel
  (a létszámfájl A, B, D, G, J, P, Q, X jelzője: a nem válaszoló egység előző évi adata növekedési rátával stb.): 502 terület;
  különben 1. Az üres jelzőjű tételek (a létszám 2,6 %-a) nem számítanak imputáltnak.
- **1992-es választott tisztségviselők**: átkódolás a mai megyékre (Shannon → Oglala Lakota; Wade Hampton → Kusilvak; a megyébe
  olvadt virginiai városok – Bedford, Clifton Forge, South Boston – a megyéjükhöz adva).
- **Pénz**: egész dollár/fő (a szerződés három értékes jegye helyett), hogy a −1 hiányjel és a kézzel ellenőrzött értékek pontosak
  maradjanak; a méretkeretbe így is belefér.

### 1.4 Ellenőrzések (az építőben `must`, a tesztben az olvasón át újra)

- Települések: 3 224 bejegyzett település legalább 10 000 fővel, ebből 1 623 / 824 / 343 legalább 25 000 / 50 000 / 100 000 fős;
  town/township: 1 253 / 470 / 158 / 44; a bejegyzett sorok népessége 187 460 906 (2025) és 182 162 929 (2020-as alap); New York
  8 584 629 (alap: 8 805 594), Los Angeles 3 869 089; egyedi 7 jegyű kódok; a polgármester-tábla 982 sora azonos sorrendben.
- Pontok: a legnagyobb távolság a fő megye belső pontjától 173,7 km (Chino Hills, San Bernardino megye); mind a 4 477 pont azonos a
  két másik vetületmegvalósítással.
- Társadalmi kép: 2 091 / 2 093 sor. Pénzügyek: 2 044 / 2 093 sor, ebből 262 többségében imputált.
- Az egységfájl összegei kormányzattípusonként a közzétett 2022-es országos értékhez képest: megyék – általános bevétel 1,0000,
  közvetlen általános kiadás 0,9981; települések 0,9994 / 0,9994; townshipek 0,9997 / 0,9997 (adósság mindháromnál 0,999 fölött).
- Iskolarendszerek: a forrásfájl 14 077 rendszere közül 876 legalább 10 000 tanulós, együtt 25 175 628 tanulóval (tagállami 3,
  megyei 86, települési 40, township 1, önálló 746).
- Megyei területek: 3 139 terület; 3 031 megyei, 19 489 települési, 16 173 township-önkormányzat, 40 511 különleges körzet, 12 525
  önálló és 1 275 függő iskolarendszer (2026). A megyei sorok saját bevétele együtt 1 361 378 358 ezer dollár (a közzétett országos
  helyi érték 1 361 918 463; −0,04 %), közvetlen általános kiadása 2 072 876 670 ezer dollár (közzétett: 2 079 737 190; −0,33 %);
  teljes munkaidős létszám 11 094 794 (közzétett: 11 104 202; −0,085 %); minden egységnél a funkciósorok összege az egység összlétszáma.
- 1992: a megyei sorok összege 493 831, az országos sor 493 830, a tagállami sorok összege 493 830 (Tennessee tagállami sora a
  forrásban eggyel kisebb a megyéi összegénél); átvéve 484 774 tisztségviselő 3 121 mai megyére.

Kézzel, a nyers forrásból ellenőrzött értékek (a tesztben):

- népesség (`sub-est2025.csv`): New York, Los Angeles, Frisco, Hempstead town, Niles township, Lakewood township;
- pont (független vetületszámítás a Gazetteer koordinátáiból): New York, Anchorage, Honolulu, Hempstead town;
- társadalmi kép: New York az öt ACS-táblából (310 / 204 / 285 / 146 / 416 ezrelék, 80 483 dollár, 179 és 166 ezrelék);
- pénzügyek: New York fennálló adóssága 127 158 571 ezer dollár (a nyers egységfájl 49U tétele) / 8 362 665 fő = 15 206 dollár, Los Angelesé
  37 323 309 ezer dollár / 3 833 523 fő = 9 736 dollár; New York bevétele (14 461) és kiadása (14 327), Hempstead town (748) és Houma (5 085) bevétele;
- iskolarendszerek (`elsec24t.txt`): New York City, Los Angeles, Houston, Fairfax megye;
- darabszámok (`Govt_Units_2026_Final.xlsx`): Los Angeles, Cook, Autauga megye és New York City;
- Autauga megye saját bevétele (66 936 + 13 627 + 6 051 ezer dollár / 59 755 fő = 1 449 dollár) és létszáma (14 egység, 1 680 teljes
  munkaidős alkalmazott → 281 / 10 000 lakos; ebből 1 277 imputált, G jelzővel);
- 1992 (a munkafüzet 26. táblája): Autauga, Los Angeles, Cook, Harris megye, a főváros és New York City sorai.

### 1.5 Eltérések a szerződéstől

1. A települési tábla a town/township egységeket is tartalmazza (1 253 sor); a T1 kör ezért 387 sor, ebből 343 bejegyzett település.
2. `p20` a becslési alap, nem a közzétett 2020-as népszámlálási szám.
3. A pénzértékek egész dollárok (nem három értékes jegy).
4. A pénzügyi és a létszámoszlopok (`pl.fin.*`, `ca.own`, `ca.exp`, `ca.emp`) státusza `mixed`, nem `doc`: a Census figyelmeztetése és
   az imputált rekordok miatt; a hibás vagy hiányos rekordú sorok hiányzó adatok.
5. Az iskolarendszerek táblájában a tanulónkénti folyó kiadás és a fenntartó típusa is szerepel (a szerződés csak a bevételt kéri).
6. A létszám teljes munkaidős alkalmazott, nem teljes munkaidőre átszámított létszám (az egységfájlban ez van).
7. A 2024-es elnökválasztási hajlás (a homlokzat 10. pontja) nincs a csomagban: azt a homlokzat számolja.

### 1.6 Hiányok – a játékban „nincs dokumentált adat”

- **Társadalmi kép** (2 sor): St. George (Louisiana) és Mulberry (Georgia) – új városok, még nincs ACS-soruk. A T3 sorokhoz
  (2 384) nincs társadalmi kép és pénzügyi adat (a szerződés szerint).
- **Települési pénzügyek** (49 sor): nincs rekordja az egységfájlban (10): Mableton, St. George, Mulberry, Mountain House és hat
  indianai township (Fall Creek, Franklin, Jeffersonville, White River, Center, Pigeon); hibás rekord (39): New Rochelle, Pharr,
  Camden, Stonecrest, Goldsboro, Ithaca, Westerville, Kearns, Magna, Matthews, North Royalton, Katy, Slidell, University Park,
  Sayreville, valamint 24 town/township (köztük Old Bridge, Upper Darby, Poughkeepsie, Guilderland, Palm Tree, Livingston, Whitehall,
  Wallkill, Rotterdam és 15 középnyugati township). Niles township (Illinois) adóssága hiányzik (a forrásban negatív).
- **Megyei pénzügyek**: 176 megyei terület (lásd 1.3), Kalawao megye, Puerto Rico 78 községe és a szigetterületek 13 egysége.
  A sorokat a `ca.fq` oszlop 0 értéke jelöli; a C csoport: 06045, 17069, 29217, 32009, 38041, 38045, 47071, 51595.
- **Megyei darabszámok**: Kalawao megye, Puerto Rico, szigetterületek; New York négy megyéjének darabszáma a New York megyei soron áll.
- **Megyei létszám**: ugyanezek, továbbá 14 megyei terület hiányos rekord miatt (lásd 1.3). A megyekód nélküli egységek 2 098
  alkalmazottja (Arkansas 392, New Jersey 1 706) egyik megyénél sem szerepel.
- **Iskolarendszerek**: az F-33 tételenkénti jelzői (jelentett, imputált) nincsenek a felhasznált fájlban, ezért soronkénti jelző
  nincs; a Census a hiányzó tételeket az előző évi adat átvitelével pótolja.
- **1992-es választott tisztségviselők**: Connecticut (a nyolc régi megye nem vihető át a kilenc tervezési régióra; a tagállami
  összeg megvan az `eoSt`-ben), négy azóta felosztott alaszkai terület (243 tisztségviselő), Broomfield (Colorado), Kalawao, a később
  alakult alaszkai egységek (02063, 02066, 02105, 02195, 02198, 02230, 02275, 02282), New York City négy megyéje (az érték a New York
  megyei soron), Puerto Rico és a szigetterületek. Ennél frissebb ilyen felmérés nincs.
- 10 000 főnél kisebb település, 10 000 tanulónál kisebb iskolarendszer nincs a csomagban.

### 1.7 Az olvasó (`pack-places.ts`)

- `placeCount()`, `placeTierCount(1|2|3)`, `placeProfiledCount()` (= `n12`), `placeTier(i)`, `placeNames()`, `placeKind(i)`,
  `placeIsTown(i)`, `placeCol('st'|'cty'|'code'|'p25'|'p20')`, `placeXY()` (km, a térkép vásznán), `placeOwnPop()` (teljes hosszú:
  bejegyzett településnél a `p25`).
- `placeGeoid(i)` a 7 jegyű kód (town/townshipnél tagállam + megye alatti kód – ugyanaz, mint a polgármester-tábla `geoid` oszlopa);
  `placeIndexByGeoid(geoid)` a fordítottja (−1, ha nincs ilyen sor). A 10 jegyű megye alatti GEOID = a fő megye GEOID-ja + `code`.
- `placeProfile(k)` és `placeFinance(k)` **`n12` hosszú** (csak a T1/T2 sorokra); `placeFinanceQuality(i)` 0 | 1 | 2 (T3 sorra 0).
- `schoolCount()`, `schoolNames()`, `schoolCol(k)`, `schoolType(i)`, `schoolYear()`.
- `countyAreaCol(k)` (3 235 hosszú, a közös megyesorrendben), `countyAreaFinanceQuality(i)`, `countyAreaEmploymentQuality(i)`,
  `countyAreaYears()`, `countyAreaHost(i)`
  (New York négy megyéjénél a New York megyei sor; −1, ha nincs adat), `countyElected92(i)`, `stateElected92(k)`.
- A `mixed` oszlopok soronkénti státusza: `placeFinanceQuality` (`pl.fin.*`), `countyAreaFinanceQuality` (`ca.own`, `ca.exp`) és
  `countyAreaEmploymentQuality` (`ca.emp`): 1 = dokumentált, 2 = becslés, 0 = nincs dokumentált adat.

---

## 2. `economy.json`

### 2.1 Szakaszok és oszlopok

A tagállami oszlopok a közös gerinc 56 sorát követik; −1 = nincs dokumentált adat. Pénz: millió dollár (egészre kerekítve), ha más
nincs írva.

| szakasz | tartalom | státusz | bájt |
|---|---|---|---|
| `ser` | éves tagállami sorok 1998–2025 (index = tagállam × 28 + év − 1998): `gdp` folyó áras GDP, `rgdp` 2017-es láncolt GDP, `pci` egy főre jutó személyes jövedelem (dollár), `pop` népesség (fő), `jobs` állások száma, `tax` tagállami adóbevétel (pénzügyi év); `us` = országos sorok | doc | 30 391 |
| `sec` | kilenc ágazatcsoport aránya 0,1 %-ban: `g` a GDP-ben 1998–2025, `e` a foglalkoztatásban 2001–2022, `a` az ACS 2025 szerinti foglalkoztatásban | doc | 37 149 |
| `now` | 30 oszlopos helyzetkép: BEA (`gq`, `rq` a 2026. III. negyedévi, évesített folyó áras és reál GDP; a többi 2025: `rpp`, `rph` regionális árparitás, `tr`, `mcaid`, `mcare`, `ss`, `snap`, `ui` transzferek, `psl`, `pst` a közszféra bértömege, `pbe`, `pas` a nyugdíjalapok kötelezettsége és eszközei, `og`, `fg` az olaj- és gázkitermelés, illetve a szövetségi kormányzat aránya a GDP-ben), ACS 1 éves 2025 (`mhi`, `une`, `lfp`, `pov`, `gini`, `mhv`, `rent`, `own`, `unins`, `govw`), SAIPE 2025 (`spov`, `spovc`, `smhi`, `spovn`) | doc | 6 218 |
| `fin` | 2024-es pénzügyi év: `s` a tagállami kormányzat 20 oszlopa, `l` a helyi önkormányzatok 17 oszlopa (bevétel forrás szerint, közvetlen kiadás funkció szerint, adósság) | doc | 7 607 |
| `stc` | tagállami adóbevétel 10 adócsoport × 6 pénzügyi év (2000, 2008, 2016, 2020, 2024, 2025); `lev` = mely adónemeket vetik ki (bitek) | doc | 7 558 |
| `rate` | adókulcsok 2021-ben (`il`, `ih` jövedelemadó alsó és felső kulcsa, `sl` forgalmi adó, `cl`, `ch` társasági adó; ezred százalék; −2 = nincs ilyen adó, −1 = nincs dokumentált kulcs) és hat 2026-os érték (`r26`) | doc, **harmadlagos forrásból** | 1 535 |
| `fed` | szövetségi költségvetés az 1977–2027-es pénzügyi évekre: bevétel, kiadás, bruttó és a köz által birtokolt adósság, GDP, a tagállamoknak és önkormányzatoknak adott támogatás, 18 funkció, a fel nem osztott ellentételező bevételek és egy maradékoszlop, öt bevételi forrás, diszkrecionális és kötelező kiadás, a végrehajtó hatalom polgári létszáma (ezer fő), GDP-árindex; `est` = 1 a becslési évekre | **mixed** (`est` jelzi) | 7 537 |
| `proj` | országos népesség-előreszámítás 2023–2100: fő, magas, alacsony és nulla bevándorlású változat; teljes termékenységi arányszám, várható élettartam, születés, halálozás, vándorlás; korspecifikus ráták hét horgonyévre | doc (hivatalos előreszámítás, nem tény) | 9 276 |

Az oszlopok pontos egysége és indexelése az olvasó (`pack-economy.ts`) magyar megjegyzéseiben áll.

### 2.2 Források

| azonosító | kiadó, cím, évjárat | URL | fajta |
|---|---|---|---|
| `bea` | U.S. Bureau of Economic Analysis, Regional Economic Accounts: SAGDP1/2 (1997–2025, kiadva 2026-09-30), SQGDP1 (2026 III. negyedévig, 2026-12-23), SAINC1/4/35/6N/70 (2026-09-30), SARPP (2008–2025, 2026-12-10) | https://apps.bea.gov/regional/zip/ | hivatalos |
| `beaemp` | BEA CAEMP25N, tagállami sorok 2001–2022 (megszűnt tábla, utolsó kiadás 2023-11-16) | https://apps.bea.gov/regional/zip/CAEMP25N.zip | hivatalos |
| `acs1` | U.S. Census Bureau, American Community Survey 1 éves becslések 2025 | https://www2.census.gov/programs-surveys/acs/summary_file/2025/table-based-SF/data/1YRData/ | hivatalos |
| `saipe` | U.S. Census Bureau, Small Area Income and Poverty Estimates 2025 (`est25all.txt`) | https://www2.census.gov/programs-surveys/saipe/datasets/2025/2025-state-and-county/est25all.txt | hivatalos |
| `stc` | U.S. Census Bureau, Annual Survey of State Government Tax Collections: történeti adatbázis (2026. április) és a 2025-ös pénzügyi év fájlja | https://www2.census.gov/programs-surveys/stc/datasets/ | hivatalos |
| `slf` | U.S. Census Bureau, Annual Survey of State and Local Government Finances, GS00LOCALFIN (2017–2024, 2026-09-24) | https://www2.census.gov/programs-surveys/gov-finances/data/GS00LOCALFIN.zip | hivatalos |
| `omb` | Office of Management and Budget, Historical Tables, Budget of the U.S. Government, Fiscal Year 2027 (2026. április) | https://www.whitehouse.gov/wp-content/uploads/2026/04/hist_fy2027.zip | hivatalos |
| `np2023` | U.S. Census Bureau, 2023 National Population Projections (2023-11-09) | https://www2.census.gov/programs-surveys/popproj/datasets/2023/2023-popproj/ | hivatalos |
| `bos21` | The Council of State Governments, The Book of the States 2021, 7.23, 7.26, 7.28 táblák (2021-es adókulcsok; a Federation of Tax Administrators adatai) – csak tényadatok | https://www.nga.org/wp-content/uploads/2022/10/CSG-book-of-the-states-2021.pdf | **harmadlagos** |
| `tf26` | Tax Foundation 2026-os adókulcstáblái, sajtóösszefoglalókon át: öt 2026-ban hatályos kulcs és a New Hampshire-i kamat- és osztalékadó megszűnése | https://taxfoundation.org/ | **harmadlagos** |

A `rate.*` oszlopok forrása harmadlagos: a `meta.src` ezt jelzi, a homlokzat ezeket nem mutathatja hivatalos adatként.

### 2.3 Ellenőrzések

- Éves sorok: 51 terület × 28 év; a tagállamok népességének és állásainak összege minden évben pontosan az országos sor; a
  tagállami folyó áras GDP összege legfeljebb 0,73 %-kal marad el az országostól, a reál GDP-é 1 %-on belül – a szerződés 1 %-os határán belül.
- Ágazatok: a kilenc GDP-arány összege kerekítésen belül 100 %; 141 titkosított foglalkoztatási cella (a 10 098-ból) −1, ez 2 % alatt van;
  Kalifornia 2022: a kormányzati szektor a foglalkoztatás 11,0 %-a (2 779 431 / 25 300 974).
- Szövetségi költségvetés: 2024-es kiadás **6 735 261 millió dollár** (a szerződés „≈ 6,75 billió” értékéhez az előkészített szám),
  bevétel 4 919 884; 2025: 5 236 421 / 7 011 105, hiány 1 774 684 millió dollár.
- SAIPE: a szegénységben élők tagállami összege (39 264 186) kerekítésen belül azonos az országos számmal (39 264 183).
- Adók: a tagállami adóbevétel 50 tagállami összege az országos sorral egyezik (kerekítésen belül); a 2025-ös pénzügyi év országos
  összege 1 535 844 millió dollár; jövedelemadó nélkül: AK, FL, NV, SD, TX, WY; általános forgalmi adó nélkül: AK, DE, MT, NH.
- Pénzügyek: a tagállami adóbevétel a pénzügyi felmérésben megegyezik az STC 2024-es országos összegével; a tagállami és a helyi
  közvetlen általános kiadás összege megegyezik az együttes sorral.
- Előreszámítás: a korspecifikus termékenységi ráták összege a horgonyévekben a teljes termékenységi arányszámot adja (teszt); a 2022-es
  bázis minden változatban azonos; 2100-as népesség a fő változatban 365 558 109.

Kézzel, a nyers forrásból ellenőrzött értékek a tesztben: BEA-sorok (SAGDP1, SAINC1, SAINC4, SAGDP2, CAEMP25N), ACS B19013
(Kalifornia 102 159, Puerto Rico 29 272 dollár), SAIPE (Alabama, ország), GS00LOCALFIN (Kalifornia), az STC 2025-ös fájlja
(Kalifornia, Texas, a főváros), az OMB 1.1. és 3.1. táblája, az előreszámítás a1–a5 táblái.

### 2.4 Eltérések és hiányok

1. Az előkészített BEA-fájlok között nincs tagállami ágazati foglalkoztatási tábla: az ágazati foglalkoztatás a megszűnt CAEMP25N tábla
   tagállami sorai (2001–2022) arányként, 141 titkosított cella −1; az összes állás 1998–2025-re a SAINC4-ből való; az ACS 2025
   arányai (`sec.a`) más fogalmat mérnek (lakóhely szerinti foglalkoztatottak).
2. A pénz pontos millió dollár, nem három értékes jegy (a keretbe belefér).
3. Az OMB 1.1. és 7.1. táblája a 2025-ös pénzügyi évig tény: 2026–2027 az OMB 2026. áprilisi becslése (`est` = 1, a szakasz státusza
   `mixed`), a hiány a bevétel és a kiadás különbsége, a becslési évekre nincs adósságadat (−1). A funkciók mellett áll egy maradék
   oszlop (`alw`).
4. A tagállami pénzügyek funkció szerinti oszlopai közvetlen kiadások (az önkormányzatoknak átadott pénz külön oszlop: `igx`); a
   tartalékalapokról (rainy day fund) nincs dokumentált adat a csomagban.
5. Adókulcsok: csak a 2021-es állapot (harmadlagos forrás) és hat 2026-os cella; a `lev` a Census besorolását követi.
6. A fővárosnak nincs tagállami kormányzati pénzügyi sora, és az adónemek táblájában csak a 2025-ös pénzügyi éve van meg.
7. Puerto Ricóra és a szigetterületekre nincs BEA-, Census-pénzügyi és SAIPE-adat (−1); ACS-adat Puerto Ricóra van.
8. A tagállami közszféra bértömege (`pst`) Delaware, a főváros, Dél-Dakota és Wyoming esetében hiányzik (a BEA nem bontja meg).
9. Munkanélküliségi idősor (BLS) nincs; az előreszámításban a halálozás és a vándorlás csak a fő változatra van meg.

### 2.5 Az olvasó (`pack-economy.ts`)

`economyMeta()`, `economySourcesOf(oszlop)`; `seriesYears()`, `stSeries(k)`, `stSeriesAt(k, st, év)`, `usSeries(k)`; `ECON_SECTORS`,
`ECON_SECTOR_HU`, `sectorYears`, `gdpShare`, `empShare`, `usShare`, `acsEmpShare`; `stNow(k)`, `usNow(k)`; `finYear()`,
`stFinState(k)`, `stFinLocal(k)`, `usFin()`; `TAX_GROUPS`, `TAX_GROUP_HU`, `TAX_BIT`, `taxYears()`, `stTax`, `usTax`, `taxLevied(st)`,
`taxRates()`; `fedYears()`, `fedCol(k)`, `fedAt(k, pénzügyi év)`, `fedIsEstimate(pénzügyi év)`, `fedBalance(pénzügyi év)`; `projYears()`,
`projBase()`, `projCol(k)`, `projAnchors()`, `projAsfr(a)`, `projAsdr(nem, a)`. Az indexek a közös tagállamsorrend sorszámai.
A `fed` oszlopok soronkénti státusza: `fedIsEstimate` (becslési év = nem tény).

---

## 3. `names.json`

### 3.1 Táblák

| tábla | sorok | oszlopok | státusz |
|---|---|---|---|
| `sur` | 2 000 vezetéknév csökkenő gyakoriság szerint | `name` (játékbeli írásmód), `cnt` (fő), `w`, `b`, `a`, `i`, `m`, `h` (a név viselőinek megoszlása 0,1 %-ban: nem spanyol ajkú fehér, fekete, ázsiai és csendes-óceáni, amerikai indián és alaszkai őslakos, két vagy több rassz, spanyol ajkú); `tot` a forrás által lefedett népesség (294 979 229), `oth` az „ALL OTHER NAMES” sor | doc |
| `f`, `m` | 600–600 női és férfi keresztnév | `name`, `fq` (gyakoriság az adott nem körében, 0,001 %) | doc |

### 3.2 Források

| azonosító | kiadó, cím | URL |
|---|---|---|
| `sur2010` | U.S. Census Bureau, Frequently Occurring Surnames from the 2010 Census (`Names_2010Census.csv`, 2016) | https://www2.census.gov/topics/genealogy/2010surnames/names.zip |
| `giv1990` | U.S. Census Bureau, Frequently Occurring Names from the 1990 Census (`dist.female.first`, `dist.male.first`) | https://www2.census.gov/topics/genealogy/1990surnames/ |

Mindkettő hivatalos, közkincs. Frissebb hivatalos keresztnév-gyakoriság a Census Bureau-tól nincs (az 1990-es mintából való).

### 3.3 Döntések, ellenőrzések, hiányok

- A forrás csupa nagybetűs, írásjel nélküli alakot közöl (MCDONALD, OBRIEN, DELACRUZ). A játékbeli írásmódot az építő állítja elő:
  Mc-szabály (61 név), kézi lista (19 név: O'Brien, De La Cruz, LeBlanc, Van Dyke stb.), a gyanús előtagú, de egyszerűen írt nevek
  kézzel átnézett listája. Amelyik név írásmódja nem dönthető el megbízhatóan, kimaradna (`sur.drop`): ilyen most nincs (0).
- Smith 2 442 977, Johnson 1 932 812, Garcia 1 166 120 fő (kézzel a nyers fájlból); a 2 000 név a lefedett népesség 49,31 %-a.
- Az 1990-es első 1 000 vezetéknévből 999 szerepel a 2010-es első 2 000-ben (keresztellenőrzés a `dist.all.last` fájllal).
- Keresztnevek: a 600 női név együtt 76,763 %, a 600 férfinév 86,013 % (a forrás gyakoriságai szerint).
- **Hiány**: 26 megoszlási cella a forrás adatvédelmi okból elnyomott „(S)” jele → −1 („nincs dokumentált adat”); a keresztnevek
  nincsenek csoportok szerint bontva (a forrás nem közli), és 1990 utániak nincsenek.

### 3.4 Az olvasó (`pack-names.ts`)

`namesMeta()`, `namesSourcesOf(oszlop)`, `surnameCount()`, `surnames()`, `surnameCounts()`, `surnameShares(csoport)`, `surnameTotal()`,
`surnameOther()`, `givenNames(0 férfi | 1 nő)`, `givenFreq(nem)`; `NAME_GROUPS`, `NAME_GROUP_HU`.

---

## 4. Az előkészített bemenetek újraépítése a nyers fájlokból

A scout-szkriptek **változatlan másolatai** (az eredeti gyorsítótár-útvonalakkal; más gépen az útvonalakat paraméterként kell megadni,
illetve a `run_all.sh` és a `dl.sh` elején átírni). A letöltött fájlok nem megbízható adatok: a Python `-I` kapcsolóval fut, az
archívumok saját, új könyvtárba (`x_<név>/`) csomagolandók ki, a szkriptek külön könyvtárban vannak. Letöltés csak a gyorsítótár
hiányakor, a `GPS-data-builder/2.0 (open-source political simulation; data tool)` ügynöknévvel, lassú ismétléssel.

### 4.1 `tools/data/us/stage/census-governments/`

| fájl | mit állít elő (a `stage/census-governments/` könyvtárba) | ki használja |
|---|---|---|
| `dl.sh` | letöltő (`dl.sh <alkönyvtár> <URL>...`); `downloads.tsv` = a 78 letöltött nyers fájl jegyzéke (útvonal, méret, nap, URL) | |
| `p01_gov_units.py` | `county_gov_counts_2026.csv` (és az egységjegyzékek) | places |
| `p03_state_local_finance.py` | `sl_finance_wide_selected.csv` | places, economy |
| `p04_unit_finance.py` | `unit_finance_2022.csv`, `unit_finance_schools_special_2022.csv`, `county_area_finance_2022.csv` | places |
| `p05_stc.py` | `stc_historical.csv` | economy |
| `p06_apes.py` | `unit_employment_2022.csv`, `public_employment_by_state.csv` | places |
| `p07_school_districts.py` | `school_district_finance_fy24.csv` | places |
| `p08_elected_officials_1992.py` | `elected_officials_county_area.csv` | places |

```
R=<US_RAW>/census-governments; S=<US_STAGE>/census-governments; T=tools/data/us/stage/census-governments
python3 -I $T/p01_gov_units.py $R/gus/x_gov_units_2026/Govt_Units_2026_Final.xlsx 2026 $S
python3 -I $T/p03_state_local_finance.py $R/finance/x_GS00LOCALFIN/GS00LOCALFIN.dat $R/state/x_GS00STATEFIN01/GS00STATEFIN01.dat $S
python3 -I $T/p04_unit_finance.py "$R/finance/x_2022_Individual_Unit_File/2022_Individual_Unit_files/2022FinEstDAT_07152026modp.txt" \
    "$R/finance/x_2022_Individual_Unit_File/2022_Individual_Unit_files/Fin_PID_2022.txt" $R/finance/Finance_Aggregate_Lines_2021.xlsx 2022 $S
python3 -I $T/p05_stc.py $R/stc/STC-Historical-DB.xlsx $R/stc/FY2025-Flat-File.txt $S
python3 -I $T/p06_apes.py $R/apes $S
python3 -I $T/p07_school_districts.py $R/f33/elsec24t.txt $R/nces/x_ccd_lea_029_2526/ccd_lea_029_2526_w_1a_072926.csv $S
python3 -I $T/p08_elected_officials_1992.py $R/elected/x_hist_govorg/3_Govt_Org_Elected_Officials.xls $S
```

Függőségek: `openpyxl` (p01, p04, p05), `xlrd` (p08; a szkript a scout saját `pylib` könyvtárából tölti be – más gépen az útvonal
átírandó). A nyers fájlok URL-jei a `downloads.tsv`-ben állnak (75 a `www2.census.gov`, 3 az `nces.ed.gov` gépről).

### 4.2 `tools/data/us/stage/economy/`

| fájl | szerep |
|---|---|
| `fetch.sh` | letöltő (`fetch.sh <URL> <célfájl>`) |
| `run_all.sh` | a család összes előkészített fájlját újraépíti a gyorsítótárból (hálózat nélkül) |
| `bea_common.py`, `parse_bea_state.py`, `parse_bea_county.py` | BEA-archívumok → `state_gdp_annual.csv`, `state_income_annual.csv`, `state_gdp_industry_naics.csv`, `state_profile_latest.csv`, `state_transfers.csv`, `state_pensions.csv` (és megyei fájlok) |
| `parse_acs.py` | ACS 1 éves 2025 → `acs_state_1y2025.csv` |
| `parse_saipe.py` | `est25all.txt` → `saipe_2025.csv` |
| `build_compact_preview.py` | a `run_all.sh` utolsó lépése (méretbecslés; a csomag nem használja) |
| `omb_dump.py`, `parse_omb.py` | az OMB történeti táblái → `stage/executive-courts-ec/federal_budget_annual.csv` (az `executive-courts-ec` család scout-szkriptjei; itt állnak, mert a repó ottani könyvtárából hiányoznak, és ezt a fájlt csak a gazdasági csomag használja) |

```
F=tools/data/us/stage/economy/fetch.sh; R=<US_RAW>/economy
$F https://apps.bea.gov/regional/zip/SAGDP.zip $R/bea/SAGDP.zip          # ugyanígy: SQGDP, SAINC, SARPP, CAEMP25N stb.
$F https://www2.census.gov/programs-surveys/acs/summary_file/2025/table-based-SF/data/1YRData/acsdt1y2025-b19013.dat $R/acs/1y2025/acsdt1y2025-b19013.dat   # táblánként
$F https://www2.census.gov/programs-surveys/saipe/datasets/2025/2025-state-and-county/est25all.txt $R/saipe/est25all.txt
tools/data/us/stage/economy/run_all.sh
python3 -I tools/data/us/stage/economy/omb_dump.py <US_RAW>/executive-courts-ec/omb/hist_fy2027_unzipped <US_STAGE>/executive-courts-ec/omb_csv
python3 -I tools/data/us/stage/economy/parse_omb.py <US_STAGE>/executive-courts-ec
```

A `run_all.sh` a BEA-archívumokat az `x_<NÉV>/` könyvtárakba csomagolja ki, majd sorban futtatja a `parse_bea_state.py`, `parse_bea_county.py`,
`parse_acs.py` (1y2025 és 5y2024), `parse_saipe.py` és `build_compact_preview.py` szkripteket; az útvonalai a scout gyorsítótárára mutatnak
(a fájl elején írhatók át). Az ACS-táblák mellé a `Geos20251YR.txt` földrajzi fájl is kell (ugyanabból a könyvtárfából, a `documentation/` alól); az
OMB-archívum az `executive-courts-ec` család letöltőjével kerül a gyorsítótárba (`tools/data/us/stage/executive-courts-ec/get.sh
https://www.whitehouse.gov/wp-content/uploads/2026/04/hist_fy2027.zip omb/hist_fy2027.zip`), és az `omb/hist_fy2027_unzipped/` könyvtárba
csomagolandó ki (57 munkafüzet). Függőség: csak a szabványos könyvtár, az `omb_dump.py`-nál `openpyxl`.

### 4.3 Más családok előkészített fájljai, amelyeket az építők olvasnak

| fájl | család (a szkriptek helye) | építő |
|---|---|---|
| `spine.json` | közös gerinc | mind |
| `census-people/popest_place_2020_2025.csv`, `popest_mcd_2020_2025.csv`, `popest_county_2020_2025.csv` | `stage/census-people/parse_popest.py` | places |
| `census-people/acs5_2024_place.csv`, `acs5_2024_cousub.csv` | `stage/census-people/parse_acs5.py` | places |
| `census-people/popproj2023_*.csv` (hat fájl) | `stage/census-people/parse_misc.py` | economy |
| `census-geo/places.csv`, `counties.csv` | `stage/census-people/upstream/census-geo/tables.py` (a `units` építő másolata) | places |
| `state-rules-government/census_stc_fy2025_tax_presence.csv`, `state_rules_long.csv` | `stage/state-rules-government/stc_presence.py`, `build_rules.py` | economy |
| `executive-courts-ec/federal_budget_annual.csv` | `stage/economy/omb_dump.py`, `parse_omb.py` (lásd 4.2) | economy |
| `local-officials/cities_50k_mayors.csv` | `stage/local-officials/p01_universe.py` és társai – csak a sorrend ellenőrzéséhez; ha nincs meg, az ellenőrzés kimarad | places |

A `tools/data/us/` alatti útvonalak; ezeket a másolatokat más építők helyezték el, a parancsaik az ő leírásukban állnak (`README-units.md`,
`README-people-state.md`, `README-people-fed.md`). A települési csomaghoz szükséges négy parancs:

```
T=tools/data/us/stage/census-people
python3 -I $T/parse_popest.py <US_RAW>/census-people <US_STAGE>/census-people             # popest_{place,mcd,county}_2020_2025.csv
python3 -I $T/parse_acs5.py <US_RAW>/census-people/acs5y2024 <US_STAGE>/census-people     # acs5_2024_{place,cousub}.csv
python3 -I $T/parse_misc.py <US_RAW>/census-people <US_STAGE>/census-people               # popproj2023_*.csv
python3 -I $T/upstream/census-geo/tables.py <US_RAW>/census-geo <US_STAGE>/census-geo     # places.csv, counties.csv
```

### 4.4 Közvetlenül olvasott nyers fájlok

| fájl (`<US_RAW>/…`) | mire | építő |
|---|---|---|
| `census-people/popest/2020-2025/cities/totals/sub-est2025.csv` | a town/township területén fekvő bejegyzett települések részei (SUMLEV 071) a `pl.own` oszlophoz | places |
| `census-geo/x/gaz_2026_Gaz_cousubs_national/2026_Gaz_cousubs_national.txt` | a town/township egységek belső pontja | places |
| `census-governments/finance/x_2022_Individual_Unit_File/2022_Individual_Unit_files/2022FinEstDAT_07152026modp.txt` | a más helyi önkormányzattól kapott (D) és annak átadott (M) tételek egységenként | places |
| `census-governments/apes/x_2022_COG-E_Individual_Unit_Files/22empst.txt` | a létszámtételek jelzői (jelentett vagy imputált) egységenként | places |
| `census-governments/stc/FY2025-Flat-File.txt` | a főváros 2025-ös adóbevétele | economy |
| `economy/bea/x_CAEMP25N/CAEMP25N_US_2001_2022.csv` | ágazati foglalkoztatás tagállamonként | economy |
| `names/x_names/Names_2010Census.csv`, `names/dist.female.first`, `names/dist.male.first`, `names/dist.all.last` | névtáblák | names |

A névfájlok letöltése (a `names` családnak nincs előkészítő szkriptje, az építő a nyers fájlokat olvassa):

```
UA='GPS-data-builder/2.0 (open-source political simulation; data tool)'; D=<US_RAW>/names; mkdir -p $D/x_names
curl -sS -L -A "$UA" --retry 3 --retry-delay 5 -o $D/names.zip https://www2.census.gov/topics/genealogy/2010surnames/names.zip
for f in dist.female.first dist.male.first dist.all.last; do
  curl -sS -L -A "$UA" --retry 3 --retry-delay 5 -o $D/$f https://www2.census.gov/topics/genealogy/1990surnames/$f; sleep 1; done
unzip -q -o $D/names.zip -d $D/x_names
```
