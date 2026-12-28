# Helyi és országos pálya, önkormányzati élet

Ez a leírás azt rögzíti, mi működik a helyi és az országos politikai pálya összekapcsolásából és az önkormányzati élet
mélyítéséből, hogyan próbálható ki, mi származik megnyitott forrásból, mi a játék modellje, és mi hiányzik.
Minden, ami a játék kezdőnapja után történik, szimuláció; a megválasztott új tisztségviselők kitalált szereplők.

## 1. Mi működik

### 1.1. Az út a helyi képviselőtől a miniszterelnökig

A helyi pályán induló játékos (Politikai karrier → Helyi pálya) a következő lépcsőkön juthat végig; a lap tetején
„Az út a miniszterelnökségig” mutatja, hol tart, és egy mondatban megmondja a következő lépést.

| Lépcső | Hogyan érhető el | Mitől függ |
|---|---|---|
| Helyi politikus → önkormányzati képviselő vagy polgármester | jelentkezés az általános vagy egy időközi önkormányzati választásra | ajánlások, helyi ismertség, szervezet, kampány; az eredményt a helyi választási modell adja |
| Országgyűlési képviselő | „Országgyűlési jelöltség”: a párt jelölése a település egyéni választókerületében, vagy független indulás | párttagnak: a párt a szavazás előtti 69. napon dönt a játékos és a másik lehetséges jelölt súlya alapján; függetlennek: 500 ajánlás a 37. napig |
| Államtitkár, miniszter | a miniszterelnök felkérése (havonta mérlegel), vagy a játékos kérése | parlamenti tekintély, viszony a vezetéssel, szaktudás, ismertség; csak kormánypárti képviselő kaphat |
| Pártelnök | tisztújítás („Országos pálya” rész), vagy saját párt alapítása | ismertség, szónoki képesség, tekintély, tisztség, a párt helyzete; hivatalban lévő miniszterelnökkel szemben csak gyengülő párt esetén van esély |
| Miniszterelnök | pártelnökként választási győzelem vagy koalíciós megállapodás | az országos választási és kormányalakítási modell |

Részletek:

- **Valódi jelöltség.** A választás napján a játékos a saját körzetének jelöltje: pártjelöltként a párt szavazatait a
  személyes súlya módosítja, függetlenként külön jelöltként kap szavazatot. A mandátum a szavazatokból következik;
  aki a körzetben veszít, a párt listájáról még bejuthat, ha a listás helye mandátumot ér.
- **Összeférhetetlenség.** A megválasztott képviselő helyi tisztsége megszűnik, és a helyet időközi választás tölti be
  (kompenzációs listás hely esetén a lista következő jelöltje lép be). Fordítva is igaz: aki képviselőként helyi
  tisztséget szerez, annak a képviselői mandátuma szűnik meg.
- **Képviselői munka.** Heti teendők (felszólalás, bizottsági munka, kérdés, fogadóóra, frakciómunka, minisztériumi
  munka) építik a parlamenti tekintélyt, a körzeti beágyazottságot és a vezetéssel való viszonyt; ezekből következik
  a listás hely, a jelölés és a kormányzati megbízatás. A mandátum a következő választásig szól: a képviselőnek
  újra jelöltnek kell lennie (a játék 120 nappal a választás előtt figyelmeztet).
- **Miniszter, aki nem miniszterelnök.** A játékos a kormány tagja lesz (a tárca korábbi vezetője távozik), a tárca
  ügyei hozzá kerülnek (Döntések fül), a saját területén törvényjavaslatot nyújthat be, a megbízatásról lemondhat.
  Kormányváltáskor vagy ha a pártja kikerül a kormányból, a megbízatás megszűnik.
- **Az országos pályán induló játékost** (pártelnökként kezd) a változás nem érinti.

### 1.2. Önkormányzati élet

1. **Időközi választások.** Megüresedéskor (lemondás, összeférhetetlenség, kitalált tisztségviselő halála, a testület
   feloszlása) a játék időközi választást tűz ki; az eredményt ugyanaz a helyi választási modell adja, mint az
   általános választáson. A játékos a saját településén elindulhat. Mind a 3177 településen működik (a tízezer lakos
   alatti településeken a polgármesteri tisztségre). Valós (dokumentált) polgármesterhez a játék nem rendel
   szimulált halálesetet vagy lemondást.
2. **Testületi szavazás, koalíció.** A polgármester többsége a megválasztott testület összetételéből következik.
   Többség nélkül koalíció köthető; az ára, hogy a partner kiemelt területe a kiadásokból egy alsó határnál nem kaphat
   kevesebbet. A megszegett megállapodás felbomlik, a volt partner egy évig bizalmatlan.
3. **Helyi kampány.** Az általános választás előtti hetekben: kampánykassza, fő üzenet, kopogtatás, helyi média,
   jelölti vita. A játékosra és minden vetélytársára ugyanaz a képlet érvényes.
4. **Éves költségvetés.** A testület évente szavaz a költségvetésről. Elutasítás után a polgármester módosíthat,
   koalíciót köthet vagy alkudhat; a harmadik elutasítás után a többség a saját módosításával fogadja el, válságban
   lévő településen pedig a testület a feloszlásáról szavazhat (új testület és polgármester időközi választáson).
5. **Vármegyei döntések: hiányzik** (lásd 5. pont); a felület hiányzó modulként jelöli.
6. **Kistelepülések.** A tízezer lakos alatti települések lapján egyszerűsített gazdálkodási modell látszik (bevétel,
   kiadás, adósság, elégedettség), modellértékként jelölve; az elégedettség hat a polgármester újraválasztására.

## 2. Kipróbálás lépésről lépésre

1. `npm run build`, majd a `dist/index.html` megnyitása. Új játszma → helyi pálya, például Szolnok, párttagként.
2. **Politikai karrier → Helyi pálya.** Heti teendőkkel építs ismertséget és szervezetet; jelentkezz
   polgármesterjelöltnek. A szavazás előtti nyolc hétben megjelenik a **Kampány** rész.
3. Megválasztott polgármesterként a **Település** fülön: „Testület és koalíció” (többség, megállapodás, az idei
   költségvetés beterjesztése), alatta a költségvetés és a beruházások.
4. Az országgyűlési választás előtti 300 napban: **Országgyűlési jelöltség** → „A párt jelölését kérem” vagy
   „Függetlenként indulok”. A választás után, ha mandátumot szereztél, a helyi tisztséged megszűnik; a település
   lapján (Önkormányzatok → település) megjelenik az **Időközi választás**.
5. Képviselőként: **Országgyűlési munka** (heti teendők) és **Kormányzati tisztség** (felkérés, kérés, miniszterként
   törvényjavaslat és a Döntések fül).
6. **Országos pálya** rész: az esélyed a tisztújításon; pártelnökként az országos kampány és kormányalakítás a már
   meglévő módon működik.
7. Lemondás: „Lemondás a helyi tisztségről” (Helyi pálya), „Lemondás a mandátumról” (Országgyűlési munka).
8. Kistelepülés: Önkormányzatok → Települések → egy tízezer lakos alatti település lapja →
   „Gazdálkodás (egyszerűsített modell)”.

Parancsok (a parancsnaplóba kerülnek, visszajátszhatók): `nrun` (országgyűlési jelöltség), `nact` (képviselői munka),
`nask`, `noffer`, `nresign`, `nbill` (kormányzati tisztség), `lresign` (lemondás a helyi tisztségről), `lby`
(indulás időközi választáson), `lsess` (költségvetés, koalíció), `lcamp` (kampány).

## 3. Források (ebben a fejlesztési szakaszban megnyitott oldalak)

| Szabály a játékban | Forrás |
|---|---|
| Egyéni választókerületi jelöltséghez legalább 500 érvényes ajánlás; pártjelöltként vagy függetlenként; ajánlóív a 69. nap után; bejelentés a 37. napon 16 óráig; lemondás a jelölésről a 3. nap 16 óráig | Nemzeti Választási Iroda, „Országgyűlési választások – Jelölt, lista állítása”: https://www.valasztas.hu/orszaggyulesi-valasztasok3 |
| Időközi országgyűlési választáson is 500 ajánlás és a 37. napi határidő | NVI, „Időközi országgyűlésiképviselő-választás”: https://www.valasztas.hu/idokozi-orszaggyulesi-kepviselo-valasztas1 |
| A polgármester megbízatásának megszűnésekor a helyi választási bizottság időközi választást tűz ki; polgármesterjelölti ajánlások száma (3%, 300, 500; főpolgármester 5000); egyéni kerületi jelöltnek a kerület választóinak 1%-a; megüresedett egyéni kerületi mandátumra időközi választás; kompenzációs listáról a következő jelölt lép be; feloszlott testület után új testület és új polgármester; jelöltbejelentés a 34. napon 16 óráig | NVI, „Időközi helyi önkormányzati választás”: https://www.valasztas.hu/idokozi-helyi-onkormanyzati-valasztas2 |
| A vonatkozó törvények listája (csak hivatkozásként) | NVI, „Jogszabályok”: https://www.valasztas.hu/jogszabalyok |

**Nem sikerült megnyitni** (a Nemzeti Jogszabálytár a fejlesztés teljes ideje alatt üres választ vagy 503-as hibát adott;
más jogtár nem volt elérhető erről a gépről), ezért az alábbiakból a játék semmit nem állít jogszabályi tényként:

- az Országgyűlésről szóló 2012. évi XXXVI. törvény (https://njt.hu/jogszabaly/2012-36-00-00): az összeférhetetlenség
  pontos szakasza. A szabályt a játék a megbízás szerint alkalmazza (a 2014-ben megalakult Országgyűléstől a képviselő
  nem lehet polgármester és helyi önkormányzati képviselő); a felület jelzi, hogy a szakasz ellenőrizetlen
  (`NAT_RULES.incompat.checked = false`).
- a választási eljárásról szóló 2013. évi XXXVI. törvény (https://njt.hu/jogszabaly/2013-36-00-00) és a helyi
  önkormányzati képviselők és polgármesterek választásáról szóló 2010. évi L. törvény
  (https://njt.hu/jogszabaly/2010-50-00-00): az időközi választás kitűzésének határideje és tilalmi időszaka, a
  kampányidőszak hossza.
- Magyarország helyi önkormányzatairól szóló 2011. évi CLXXXIX. törvény (https://njt.hu/jogszabaly/2011-189-00-00):
  a testületi határozatképesség és többség, a feloszlás szabályai, a polgármester helyettesítése, a vármegyei
  önkormányzat feladatai.
- az államháztartásról szóló 2011. évi CXCV. törvény: a költségvetési rendelet határideje és az el nem fogadás
  jogkövetkezményei.

## 4. Mi modell (nem jogszabály és nem mért adat)

- A párt jelölési döntése (a játékos súlya a helyi ismertségből, szervezetből, tisztségből; a vetélytárs súlya a
  körzet mostani képviselőjéből vagy a pártszervezet erejéből), a listás hely képlete, a személyes szavazat mértéke,
  az, hogy mennyi ajánlás gyűlik össze.
- A parlamenti tekintély, a körzeti beágyazottság, a vezetéssel való viszony és a teendők hatása; az államtitkári és
  miniszteri felkérés küszöbei (például 365 nap államtitkári munka a miniszterelnök felkéréséhez, 180 nap a kéréshez);
  a tisztújítás esélye.
- Időközi választás: a megüresedés és a szavazás közötti idő (a megüresedést követő 100. nap utáni első vasárnap); ha
  addig általános választás lesz, a játék nem tart időközit; a megüresedett hely előző pártjának kis szervezeti előnye;
  a kitalált tisztségviselők lemondásának és halálának esélye.
- Testület: a csoportok viszonya a polgármesterhez (országos szembenállás, helyi csoportok), a szavazás menete (a
  polgármester szavazata számít, a javaslathoz a szavazatok több mint fele kell), a koalíció ára, a költségvetési
  javaslat megítélése (adók, adósság, a település hangulata), a harmadik elutasítás utáni kényszerű megegyezés, a
  feloszlás feltétele (válságban lévő település), az el nem fogadott költségvetés következményei (nem indítható új
  beruházás, romlik az elégedettség). A játék ezekhez jogszabályi határidőt nem rendel.
- Kampány: a hossza (56 nap), a költségek, a hatások és a vetélytársak viselkedése.
- Kistelepülési gazdálkodás: minden érték (a működés lakosságtól független része 150, az állami kiegészítés 110 lakos
  fejenkénti kiadásának felel meg; az adósság a szerkezeti hiányból számolt szint). A modell nem tárol településenkénti
  állapotot.
- A települések költségvetési számai továbbra is modellértékek; hivatalos költségvetési adat nincs betöltve.

## 5. Mi hiányzik, mi közelítés

- **Vármegyei szintű döntések:** nincs megvalósítva, mert a hatásköröket rögzítő törvényt nem tudtuk megnyitni. A
  felület (Önkormányzatok → Vármegyék, illetve a karrierlap) hiányzó modulként jelöli.
- **A jogszabályi határidők és jogkövetkezmények** (3. pont második fele): ellenőrizetlenek, a játék modellel helyettesíti.
- **Országgyűlési időközi választás:** a megüresedett egyéni mandátumot a `vacateParliamentSeat` (src/career/national.ts)
  a `nation.vacant` listába írja, a helyet betöltetlenül hagyja; az időközi választást a politikai eseménymotor tartja
  meg (nem ennek a modulnak a része). A listás mandátumot a párt azonnal betölti.
- **Független képviselő:** a mandátum pártazonosítója `FUGG`, amelyhez nem tartozik párt; frakciója, kormányzati
  megbízatása nem lehet.
- **Főváros:** a főpolgármesteri tisztségre is van időközi választás, de a játékos időközi választáson csak a saját
  településén indulhat; a Fővárosi Közgyűlés feloszlását a játék nem modellezi.
- **Kistelepülések:** nincs testületi szavazás és költségvetési döntés, csak az egyszerűsített gazdálkodási modell és a
  polgármesteri időközi választás; a kistelepülési testület feloszlása nincs modellezve.
- **Nem játékos szereplők átlépése** a helyi és az országos politika között (kitalált polgármesterből képviselő és
  fordítva) nincs megvalósítva.
- **Államtitkár:** a kormány listájában nem jelenik meg külön tisztségként, csak a játékos pályáján.
- A végigjátszási teszt több (település, párt, mag) összeállítást próbál; a kalibráláskor nyolc próbából hat jutott el
  24 szimulált év alatt a miniszterelnökségig.

## 6. Mentések, állapot

Minden új mező választható, a régi mentések betöltődnek és futnak tovább: `player.nat` (országos pálya),
`nation.vacant` (betöltetlen egyéni mandátumok), `local.by`, `local.byDone` (időközi választások), `local.rivals`
(a vetélytársak kampánya a játékos településén), `gov[...].life` (koalíció, szavazások, az idei költségvetés állapota;
csak ott keletkezik, ahol történik valami), `local career`: `via`, `byRun`, `camp`. A betöltetlen polgármesteri tisztséget
a név helyén álló „betöltetlen” jelöli. A hivatal vezette települések koalíciója az állapotból levezetett, nem mentett adat.

## 7. Tesztek

- `node --test --test-reporter=dot tests/path.test.ts` – jelöltség, mandátum, összeférhetetlenség, képviselői munka,
  kormányzati tisztség, régi mentés, és a teljes végigjátszás parancsokkal a helyi politikustól a miniszterelnökig
  (a játszma a parancsnaplóból visszajátszva ugyanazt a világot adja).
- `node --test --test-reporter=dot tests/locallife.test.ts` – időközi választások, testület és koalíció, költségvetési
  holtpont, tízéves megfigyelt világ, kampány, kistelepülési modell.
- Az érintett meglévő tesztek: `tests/career.test.ts`, `tests/localgov.test.ts`, `tests/local.test.ts`,
  `tests/localnight.test.ts`, `tests/electoral.test.ts`, `tests/play.test.ts`, `tests/replay.test.ts`.
