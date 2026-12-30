# A játszott ország választói modellje: elszámoltatás, tartós fölény, félidős választás

Ez a leírás a játszott ország (a teljes részletességgel modellezett ország) választói modelljének azokat a szabályait rögzíti, amelyek a
kormány megítélését, a pártok tartós erőviszonyát és a választások közti mozgást adják. A szabályok a `src/society/model.ts`
(`stepSociety`, `twoCamps`, `HABIT`), a `src/politics/election.ts` (`secondOrder`) és a `src/politics/life.ts` (`byElection`) fájlban
vannak; a mechanizmusokat a `tests/accountability.test.ts` őrzi. Minden itt szereplő szám ugyanazokkal a magokkal készült a változtatás
előtt és után; a parancsok a lap végén állnak.

## Mit vizsgáltam és mit találtam

A kiinduló megfigyelés: önálló (játékos nélküli) játékban Japánban három 25 éves játék 16 választásán egyszer sem változott a győztes, az
Egyesült Államokban egy párt akár kilenc képviselőházi választást nyert egymás után. A kérdés az volt, hogy ez a modell szerkezeti
hibája-e, vagy hihető kimenetel. A választói modell havi összetevőit pártonként és csoportonként szétbontottam, és minden gyanús tényezőt
külön kikapcsolva tíz-tíz 25 éves játékon mértem (a mérőeszközök nem részei a kódnak).

| Feltevés | Amit a mérés mutatott | Minősítés |
|---|---|---|
| Elnöki rendszerben a kopás rossz szereplőhöz kötődik | Nem: a modell „kormánya” az elnök pártja, a kopás az elnöki ciklusokkal számol. | rendben volt |
| A kormány megítélése nem jut el a kormánypárthoz | Igaz ott, ahol kevés nagy párt van. A pártkötődés ereje (`loose`: Egyesült Államok 0,20, Kanada 0,37, Japán 0,47, Magyarország 1) minden rendszeres hatást megszorzott, a véletlen ingadozást viszont csak a gyökével. Két év mély elégedetlenség (32 pont az 50 helyett) az Egyesült Államokban 1,6 pontot vett el az elnök pártjától, Magyarországon ugyanez másfél év alatt 8,3 pontot. Az amerikai elnök pártja a választások 42%-án nem volt első, de ez csak gyengén függött az elégedettségtől (52 pont felett 28%, 46 alatt 45%, a kettő között 43–47%). | szerkezeti hiba |
| Nincs félidős hatás | Igaz: az elnök pártjának szavazataránya félidőben átlagosan 2,0, elnökválasztási évben 1,6 ponttal csökkent, vagyis a kettő nem különbözött. | hiányzó mechanizmus |
| A kezdőnapi erőviszony mozdíthatatlan | Igaz. A kötődés mindig a kezdőnapi beállításhoz tért vissza; ezt két küszöbös szabály ellensúlyozta. Az egyik („két nagy tábor”, `loose` < 0,6) minden 25% feletti pártot 47% felé húzott: az Egyesült Államokban a váltakozást jórészt ez és a véletlen adta (kikapcsolva a győztes 110 választásból 12-szer változott a 34 helyett), Japánban viszont a 47% alá kerülő LDP-t alulról visszaemelte. A másik (nyolc év után a 38% feletti vezető kormánypárt kopása) csak `loose` ≥ 0,6 mellett hatott, Japánra tehát egyik sem úgy, ahogy kellett volna. | szerkezeti hiba |
| A kopás órája rosszkor indul | Igaz a nem magyar országokban: Japánban a kopás a 2026. februári választástól számolt (0,9 év), holott az LDP 2012 decembere óta vezeti a kormányt. A friss kormánynak járó előny (`fresh`) így majdnem teljes volt, a kopás (`ruling`) alig. | hiányzó dokumentált adat |
| A hivatalban lévő oldal közvetlen előnyei | Az időközi választás győztese akkor is országos lendületet kapott (+0,02 kötődés), ha csak megtartotta a körzetét. Japánban a 289 körzet többségét birtokló párt ebből három év alatt +0,12-t gyűjtött. A kampánypénz a mandátumokkal arányos, ezért a legnagyobb párt kampánya a legerősebb (Japánban +0,19 a +0,05-tel szemben); ezt nem változtattam meg, mert a pénzelőny valós és visszakövethető tényező, egyenlő hangerővel pedig a japán kép alig változott (3/51 helyett 5/53 győztesváltás). | az első szerkezeti torzítás, a második modellválasztás |
| A választási rendszer torzít | A vegyes japán rendszer 44–49% szavazatból 60–75% mandátumot ad a széttagolt ellenzékkel szemben. Ez megfelel a rendszer ismert működésének, nem hiba. | hihető |
| Az ellenzék nem tömörül | Részben igaz: az „Egyéb” gyűjtősor (Japánban a szavazók 21,7%-a, 64 mandátum) a modellben tehetetlen, nem kampányol, nem egyesül és nem szavaz át, így az ellenzék ötöde nem tud a kihívó mögé állni. Ez a betöltött adatok felbontásából következik (négy sor: LDP, Centrista Szövetség, Ishin, Egyéb). | ismert korlát, nem javítottam |
| Új párt nem kap súlyt | Az Egyesült Államokban ez a többségi rendszer és az elnöki rendszer mellett hihető. Japánban az új pártok a mért játékokban megalakulnak, de rendre beolvadnak; a belépési küszöb a `loose` miatt magasabb, mint Magyarországon. | részben hihető, részben korlát |

## A szabályok

1. **Elszámoltatás tompítás nélkül.** A kormány megítélése (a csoportok elégedettsége: kormánypártnak `0,95 × dis`, ellenzékinek
   `−0,38 × dis`) és a kormányzás kopása (`ruling`) minden pártrendszerben ugyanakkora erővel hat. A pártkötődés (`loose`) csak a pártok
   közti verseny tagjait tompítja (saját ügy, hitelesség, ígéretek, ideológiai elmozdulás). Indok: kevés nagy párt mellett a felelősség a
   legvilágosabb, a korábbi szabály viszont éppen ott tette a kormány sorsát a véletlen függvényévé.
2. **Két nagy tábor versenye.** Ahol a pártkötődés erős és a két legnagyobb szervezett párt együtt a szavazók túlnyomó részét adja, a
   lemaradó tábor a másik szavazóihoz igazodik: a kettőjük közti különbség évente a különbség 40%-ának megfelelő ütemben olvad, és amit
   az egyik veszít, a másik kapja. A súly `clamp((0,6 − loose)/0,4) × clamp((a két párt együttes aránya − 0,7)/0,2)`: az Egyesült
   Államokban 1, Kanadában a kezdőnapon 0,45, Japánban és minden laza, sokpárti rendszerben 0. A szabály nem húz rögzített arány felé, és
   ahol nincs második nagy tábor, nem hat: domináns pártot nem emel vissza, a kihívóját nem növeszti fel.
3. **Megszokás (futó mérleg).** A kezdőnapi erőviszony nem örök horgony. Amelyik szervezett pártot a választók tartósan jobbnak látják a
   többinél, annak a kötődése évi 10%-os ütemben beépül a területi beágyazottságába; a tartósan rosszabbul megítélté kikopik belőle. Az
   átírás a pillanatnyi támogatottságot nem változtatja meg, csak azt, hová tér vissza a kötődés. A hosszú kormányzás kopása így
   évtizedek alatt felhalmozódik. Ez váltotta fel a „nyolc év után 38% felett” küszöbös szabályt: nincs benne célarány és határév.
4. **Másodrendű (félidős) választás.** Elnöki rendszerben az a törvényhozási választás, amely nem esik egybe az államfő megválasztásával,
   nem dönt a végrehajtó hatalomról. Ilyenkor az államfő pártjának szavazói hasznossága ezen az egy szavazáson
   `clamp(−0,07 − 0,010 × (50 − megítélés), −0,28, +0,05)` értékkel tolódik el: 45%-os megítélésnél nagyjából három százalékpont
   veszteség, 35%-nál öt és fél, 57% felett semmi. A támogatottság maga nem változik. A választás adatai (`second`) és a „Félidős
   választás” hír megnevezi a pártot, a mértéket és az okot. A nagyságrend modellfeltevés a félidős veszteségek hosszú távú átlaga alapján.
5. **Időközi választás.** Országos lendületet csak az elhódított körzet ad; a megtartott körzet nem.
6. **A kopás órája.** Tizennégy országban a vezető kormánypárt megszakítás nélküli kormányzásának kezdete dokumentált adat
   (`LEAD_PARTY_SINCE`, lásd [ADATFORRASOK.md](ADATFORRASOK.md)); a kopás ebből számol.
7. **Megismételt beiktatási szavazás.** Ha a kormányfőjelölt a beiktatási szavazáson nem kapja meg a szükséges többséget, tíz nap múlva még
   egyszer a képviselők elé állhat; előrehozott választás csak a második eredménytelen szavazás után jön. Korábban egyetlen eredménytelen
   szavazás feloszlatással járt, így egy-két távol maradó képviselő a többségi pártot is új választásra kényszerítette: a mai Magyarország
   egyik 50 éves próbajátékában (mag: `vilag2`) 2054-ben három országgyűlési választás követte egymást (a második után a 101 mandátumos párt
   jelöltje 99 igent kapott). A szabály után ugyanebben a játékban két választás van: a patthelyzetet (93 igen, 99 nem) a második szavazás
   sem oldja fel, az új választás után koalíció alakul.
8. **Tartós társadalmi bázis.** A pártok csoportonkénti kötődése (fiatalok, családosok, munkások, diplomások, vidékiek, idősek) nem
   nullához, hanem a párt saját társadalmi arculatához (`home`) tér vissza. Az arculat a kezdőnapi (új pártnál az alapításkori) kötődések
   csoportok közti különbsége, a csoportok méretével súlyozott átlaga nulla: azt rögzíti, kik a párt szavazói, azt nem, hogy hányan
   vannak. Korábban a kötődés évi 0,62-es ütemben nullához tért vissza, ezért a pártok társadalmi arculata néhány év alatt eltűnt, minden
   csoport egyformán szavazott, és a körzetek közti különbség is elolvadt. Egyesüléskor az új párt arculata a tagpártoké együtt; régi
   mentésben az első heti lépés a pillanatnyi kötődésből pótolja.
9. **A körzetek közti különbség megmarad.** A körzeti alapszintek hosszú távú átrendeződése (26 éves időállandó) eddig csak az alapszintek
   szórását őrizte, a megfigyelhető különbséget nem. A modell most pártonként megméri a körzeti listás arányok logit-szórását (a
   választók számával súlyozva), és az alapszintek párton belüli eltéréseit évi 0,35-ös ütemben a célérték felé nyújtja vagy
   zsugorítja. A célérték `geo0 × (1,29 − 0,81 × országos arány)`: a `geo0` az ország kezdőnapi, a pártok méretével súlyozott szintje
   (a betöltött körzeti adatokból, legalább 0,28), a zárójeles tag a hivatalos magyar körzeti eredményekből illesztett méretfüggés (a
   kisebb pártok szavazói arányosan egyenetlenebbül oszlanak el; lásd „Területi különbségek”). A szabály a különbségek nagyságát tartja
   meg, a mintázatot nem írja elő: hogy egy párt hol erős, azt továbbra is a társadalmi bázis, az átrendeződés véletlen tagja és a
   megszokás adja.
10. **Új párt saját területi mintázattal.** Az új párt körzeti alapszintje korábban körzetenként a legerősebb pártét követte, ezért ott
   volt erős, ahol a vezető párt, és a szavazói egyenletesen oszlottak el. Most a kiváló párt az anyapártja területi mintázatát örökli (a
   körzetek eltérését az anyapárt átlagától), az új mozgalom pedig saját mintázatot kap (régiónként közös tag 0,15, körzetenkénti tag
   0,16 logit szórással). Az országos szintje ugyanabból a képletből adódik, mint eddig (a körzetenként legerősebb párt átlagos szintje
   mínusz a belépési hátrány).

Egyik szabály sem ír elő kormányváltást, győztesváltási arányt vagy naptári fordulópontot: mindegyik az állapot (elégedettség, megítélés,
támogatottság, hivatali idő) függvénye, és egyik sem tartalmaz országra szabott állandót.

## Mérések

A „győztesváltás” azt jelenti, hogy a legtöbb mandátumot szerző párt más, mint az előző választáson.

### A mechanizmusok külön (azonos zajjal futó párhuzamos világok)

| Mérés | Előtte | Utána |
|---|---|---|
| Egyesült Államok: két év mély elégedetlenség (32 pont) hatása az elnök pártjára | −1,6 pont | −7,8 pont |
| Egyesült Államok: két év elégedettség (64 pont) hatása | +1,2 pont | +6,5 pont |
| Másfél év elégedetlenség (34 pont) hatása a kormányoldalra: Egyesült Államok / Japán / Magyarország | −1,3 / −3,2 / −8,3 pont | −6,6 / −7,3 / −8,5 pont |
| Japán: a 35%-ra gyengített LDP körzeti alapjának változása három év alatt | +0,166 (visszaemelés) | +0,010 |
| Japán: megtartott időközi körzet után az országos kötődés változása | +0,020 | 0 |
| Japán: a kopás kezdete a kezdőnapon | 2026. február 8. | 2012. december 26. |

### Tíz-tíz 25 éves játék (magok: hosszu1…hosszu10)

| Mutató | Japán előtte | Japán utána | Egyesült Államok előtte | Egyesült Államok utána |
|---|---|---|---|---|
| Győztesváltás | 3/51 (6%) | 6/50 (12%) | 34/110 (31%) | 36/110 (33%) |
| Játék legalább egy győztesváltással | 2/10 | 4/10 | 10/10 | 10/10 |
| Leghosszabb győzelmi sor | 7 | 6 | 9 | 8 |
| Váltás a kormány élén, játékonként | 0,3 | 0,6 | 3,0 | 3,1 |
| A legtöbb mandátumot szerző pártnak nincs önálló többsége | 3/61 | 10/60 | 0/120 | 0/120 |
| A legtöbb mandátumot szerző párt szavazataránya: medián (szélső értékek) | 50% (37–65) | 44% (29–61) | 54% (48–64) | 54% (47–65) |
| A legtöbb mandátumot szerző párt mandátumaránya: medián (szélső értékek) | 73% (48–87) | 68% (40–85) | 61% (50–77) | 62% (50–84) |
| A vezető kormánypárt nem első a szavazatokban | 3/61 | 7/60 | 50/120 | 60/120 |
| A vezető kormánypárt szavazatarányának változása választásról választásra | −2,5 pont | −3,4 pont | −1,8 pont | −2,5 pont |
| Ebből félidős választáson / elnökválasztási évben | – | – | −2,0 / −1,6 pont | −3,7 / −1,2 pont |
| Győztesváltás félidőben / elnökválasztási évben | – | – | 20/59 / 14/51 | 22/60 / 14/50 |
| A választás előtti elégedettség és a kormánypárt szavazatváltozásának korrelációja | 0,17 | 0,27 | 0,24 | 0,37 |
| Egy elégedettségi pont hatása a kormánypárt szavazatarányára | 0,5 pont | 1,0 pont | 0,5 pont | 0,8 pont |
| A vezető kormánypárt nem első, ha az elégedettség 49 pont alatt / 52 pont felett van | 0/11 / 0/15 | 2/13 / 0/14 | 14/32 / 8/29 | 26/40 / 12/28 |

Az Egyesült Államokban a győztesváltások aránya alig változott; az változott meg, hogy mitől függnek. Korábban a 47%-os horgony és a véletlen
adta őket, most a kormány megítélése és a félidős hatás. Japánban az LDP az első, 2030-as választáson korábban tíz játékból kilencben 54–65%-ot
kapott a kezdőnapi 49% után; most a tíz játék átlaga 51,5% (39–61%). A 25 év összes választásán a párt szavazatarányának mediánja 50%-ról 42%-ra
csökkent, és a párt háromszor annyi választáson veszíti el az önálló többségét (10/60 a 3/61 helyett).

### A kért sorozat (ugyanazok a magok)

| Ország, évek × játék | Győztesváltás előtte | utána | Leghosszabb győzelmi sor előtte | utána | Váltás a kormány élén játékonként, előtte | utána | A kezdő pártok mandátumaránya a végén, előtte | utána |
|---|---|---|---|---|---|---|---|---|
| Japán, 25 × 3 | 0/16 | 0/15 | 7 | 6 | 0 | 0 | 100% | 100% |
| Japán, 50 × 2 | 4/24 | 2/23 | 13 | 12 | 0–4 | 0–2 | 100% | 93–97% |
| Egyesült Államok, 25 × 3 | 8/33 | 11/33 | 9 | 6 | 4 | 2–3 | 100% | 100% |
| Egyesült Államok, 50 × 2 | 10/48 | 18/48 | 9 | 6 | 7 | 6–7 | 100% | 100% |
| Magyarország (2026. december), 25 × 8 | 22/40 | 18/40 | 4 | 4 | 2–5 | 1–4 | 27–94% | 78–93% |
| Németország, 25 × 3 | 7/16 | 8/15 | 4 | 4 | 1–4 | 2–4 | 61–100% | 73–84% |
| Egyesült Királyság, 25 × 3 | 6/13 | 7/12 | 3 | 3 | 2 | 2–3 | 76–99% | 19–100% |
| Franciaország, 25 × 3 | 8/12 | 8/12 | 2 | 2 | 3–4 | 3–4 | 76–100% | 79–100% |
| Lengyelország, 25 × 3 | 3/18 | 7/18 | 7 | 5 | 1–3 | 3–5 | 94–100% | 85–100% |
| Olaszország, 25 × 3 | 4/12 | 5/12 | 4 | 5 | 1–2 | 0–3 | 96–100% | 100% |
| Spanyolország, 25 × 3 | 7/15 | 4/16 | 4 | 7 | 8–10 | 7–9 | 100% | 100% |
| Kanada, 25 × 3 | 7/18 | 8/18 | 5 | 4 | 2–3 | 2–3 | 99–100% | 99–100% |
| Ausztrália, 25 × 3 | 8/24 | 9/23 | 6 | 4 | 2–3 | 2–4 | 99–100% | 26–100% |

Mind a negyvenkét „utána” játék szerkezeti hiba nélkül futott végig (a program havonta ellenőrzi a világ szerkezetét).

### Területi különbségek: mérce és mérés (2026. december 30.)

**A hiba.** A hosszú próbajáték 50 éves tesztje (a mai Magyarország, mag: `vilag2`) azt mutatta, hogy ugyanaz a párt tíz választást nyer egymás
után, miközben a szavazataránya 66%-ról 20–26%-ra esik. A 2058-as választáson a szavazatok 31,8%-ával mind a 106 egyéni körzetet megnyerte, 2062-ben
26,4%-kal 95-öt. Az ok nem a választási rendszer volt, hanem az, hogy a körzetek egyformává váltak: a vezető párt listás arányának körzeti szórása a
kezdőnapi 6,2 pontról négy év alatt 3,7, később 2–3 pontra csökkent, az új pártoké pedig eleve kicsi volt. Ahol minden körzet egyforma, ott a
néhány pontos országos előny minden körzetben előnyt jelent. Három szerkezeti oka volt: a pártok csoportonkénti kötődése néhány év alatt nullához
tért vissza (a társadalmi arculat eltűnt); az új pártok körzetről körzetre a legerősebb párt alapszintjét másolták; a területi átrendeződés csak az
alapszintek szórását őrizte, a megfigyelhető különbséget nem. A három javítás a szabályok 8–10. pontja.

**A mérce** a három legutóbbi, azonos körzetbeosztású országgyűlési választás hivatalos körzeti listás eredménye (`data/hu/ogy-2014.json`,
`ogy-2018.json`, `ogy-2022.json`; a 106 körzetben leadott listás szavazatok, levélszavazatok nélkül):

| Választás | Párt vagy lista | Arány | Körzeti szórás | A szórás az arányhoz mérve | Logit-szórás | Körzetet vezet |
|---|---|---|---|---|---|---|
| 2014 | Fidesz–KDNP | 43,7% | 5,6 pont | 0,13 | 0,23 | 98 |
| 2014 | közös baloldali lista | 26,3% | 6,5 pont | 0,25 | 0,34 | 8 |
| 2014 | Jobbik | 20,8% | 6,1 pont | 0,29 | 0,41 | 0 |
| 2014 | LMP | 5,5% | 2,4 pont | 0,45 | 0,49 | 0 |
| 2018 | Fidesz–KDNP | 47,7% | 7,0 pont | 0,15 | 0,29 | 106 |
| 2018 | Jobbik | 19,9% | 5,0 pont | 0,25 | 0,34 | 0 |
| 2018 | MSZP–Párbeszéd | 12,5% | 3,7 pont | 0,30 | 0,33 | 0 |
| 2018 | LMP | 7,4% | 2,8 pont | 0,39 | 0,42 | 0 |
| 2018 | DK | 5,6% | 1,9 pont | 0,35 | 0,35 | 0 |
| 2018 | Momentum | 3,2% | 1,6 pont | 0,52 | 0,51 | 0 |
| 2022 | Fidesz–KDNP | 52,4% | 8,2 pont | 0,15 | 0,33 | 86 |
| 2022 | Egységben Magyarországért | 36,1% | 7,7 pont | 0,22 | 0,34 | 20 |
| 2022 | Mi Hazánk | 6,2% | 1,4 pont | 0,22 | 0,26 | 0 |
| 2022 | MKKP | 3,4% | 1,3 pont | 0,38 | 0,40 | 0 |

A tizennégy párt–év adatra illesztett egyenes: logit-szórás ≈ 0,41 − 0,26 × országos arány (az eltérések négyzetes középértéke 0,06; a
számítás: `python3 tools/district-spread.py`). A
mintázat tartós: ugyanannak a pártnak a körzeti arányai két egymást követő választás között 0,89–0,97-es korrelációt mutatnak (Fidesz
2014–2018: 0,89, 2018–2022: 0,94; Jobbik 2014–2018: 0,94; LMP: 0,96; a baloldal 2014-es közös listája és a 2018-as külön listák összege:
0,97), nyolc év távlatában a Fideszé 0,75. Ez megfelel a modell 26 éves átrendeződési időállandójának (négy évre 0,86, nyolcra 0,74), ezért az
időállandón nem változtattam.

**A modell a kezdőnapon.** A `geo0` szint a magyar kezdőállapotokban 0,28–0,39 (2026. december: 0,284; 2026. január: 0,305; 2018: 0,300;
2022: 0,389), a nagy pártok logit-szórása 0,25–0,39. A többi játszható országban a körzeti alapszintek nem hivatalos körzeti adatból, hanem a
modell területi szórásából származnak (ez feltevés): Egyesült Államok 0,78, Japán 0,71, Franciaország 0,61, Egyesült Királyság 0,57, Németország
0,52; a szabály ott is a kezdőnapi szintet tartja meg.

**Ugyanaz a játszma a javítás előtt és után** (a mai Magyarország, 50 év, mag: `vilag2`; a két történet a javítás miatt eltér, a táblázat a
területi különbségeket és az egyéni körzetek megoszlását veti össze):

| | Előtte | Utána |
|---|---|---|
| A vezető párt körzeti szórása az arányához mérve, 8–24 év után | 0,06–0,09 | 0,11–0,19 (dokumentált: 44–52%-os pártnál 0,13–0,15, 36%-osnál 0,22) |
| A 10–30%-os pártoké a játszma második felében | 0,07–0,20 | 0,19–0,35 (dokumentált, 12–26%-os pártoknál: 0,25–0,30) |
| A körzetek közti különbség a célértékhez mérve 24, illetve 48 év után (`tools/longrun.ts`: `geo`) | 0,51 és 0,43 | 0,93 a játszma végén |
| Az egyéni körzetekben első párt körzetei, ha a listás előnye 5 pontnál kisebb | 96/106 (+3,6 pont), 69 és 75/106 (−2,4 és −1,4 pont), 59/106 (+4,9 pont) | 86/106 (+4,7 pont), 63/106 (+1,8 pont), 58/106 (−0,9 pont) |
| … ha 5–11 pont | 106/106 (8,2 pont, a szavazatok 31,8%-ával), 95/106 (5,9 pont, 26,4%-kal), 75/106 (7,1 pont), 46/106 (5,2 pont) | 94/106 (6,0 pont, 37,7%-kal), 90/106 (7,6 pont), 65/106 (9,1 pont), 85/106 (10,4 pont) |
| … ha 15 pontnál nagyobb | 105–106/106 | 101–106/106 |
| Győztesváltás, leghosszabb győzelmi sor | 1/12, 10 választás | 2/11, 7 választás |

A javítás után a vezető párt az első négy választást a szavazatok 49–63%-ával nyeri (17–35 pontos előnnyel), a következő hármat 33–38%-kal, 5–8
pontos előnnyel, majd kétszer vált a győztes. A hosszú fölény tehát megmaradt, de már a szavazatokból következik, nem a körzetek egyformaságából.
Nyolc 50 éves játszmában (magok: `vilag1`…`vilag8`) a győztes előtte a választások 34%-án (30/88), utána 31%-án (27/88) változott, a leghosszabb
győzelmi sor előtte 3–10, utána 3–7 választás: a javítás a váltások gyakoriságát nem növelte, a szélső esetet szüntette meg.
A legutolsó motoron (az intézményi javítások után, amelyek a játszott ország modelljét nem érintették, a körülötte lévő világot viszont igen)
ugyanez a nyolc játszma: a győztes a választások 36%-án változott (32/89), a leghosszabb győzelmi sor 4–8 választás, a pártok száma 14–19,
a kezdő pártok szavazataránya a végén 40–69%; hiba egyikben sem volt.

**Ami eltér a mércétől, és amit a javítás nem változtatott meg.** Az egyéni körzetek megoszlása a javítás után is meredek: 5–8 pontos listás
előny a körzetek 80–89%-át adhatja (a dokumentált körzeti szórásból egyszerű becsléssel 70–80% következne). A különbség egy része a modell
taktikai szavazásából és a hivatalban lévő képviselő előnyéből ered (a körzetben esélytelen jelöltek szavazóinak egy része a két első jelölt
közül választ, ami a vezetőnek is kedvez): azonos állapotban az egyéni szavazás a vezető pártnak 0–7 körzettel többet ad, mint ahány körzetben
a listán vezet; a hivatalos eredményekben 2014-ben és 2022-ben a két szám 1–2-vel tért el. A magyar körzetek közti különbség a hivatalos adatokban is kicsi (5–8 pont), ezért a rendszer a valóságban is erősen jutalmazza a
győztest; a mérték ellenőrzésére azonban nincs dokumentált választás 10 pontnál kisebb különbséggel a mostani körzetbeosztásban. Nagy előnynél a vesztes kevesebb körzetet tart meg, mint a hivatalos eredményekben
(2014-ben 17 pontos előny mellett 10, 2022-ben 16 pontos előny mellett 19 körzetet; a modellben 15–17 pontos előnynél 1–4-et): a hivatalos
adatokban a két nagy tábor körzeti mintázata egymás tükörképe (a korreláció −0,79 és −0,99 között van), a modellben a pártrendszer átalakulása
után ez az ellentét gyengébb. A kormányoldal mandátumaránya ezért nagy előnynél 7–10 ponttal magasabb a dokumentáltnál.

## Mi maradt egyhangú, és hihető-e

- **Japán.** A kért három 25 éves játékban továbbra sincs győztesváltás (0/15), a két 50 évesben kettő van (az egyikben az LDP 2052-ben
  veszít, négy választáson át a Centrista Szövetség az első, majd az LDP visszatér; a másikban az LDP mandátumaránya 77%-ról 42–46%-ra
  kopik, de első marad). A kiindulópont dokumentált: 2026-ban az LDP a mandátumok 68%-át szerezte, a második szervezett párt 16,6%-on
  áll. A fölény oka a javítás után a széttagolt ellenzék és a többségi elemű választási rendszer, nem a korábbi visszaemelő szabály; az
  LDP a mért játékokban többször elveszíti az önálló többségét. Történeti párhuzam: az LDP 1958 és 2005 között minden alsóházi
  választáson a legtöbb mandátumot szerezte. A kimenetel tehát hihető, de a széttagoltság egy része a tehetetlen „Egyéb” gyűjtősorból
  ered, ami a modell korlátja.
  A területi javítás utáni végleges motoron (2026. december 30.) két 50 éves japán játszmában a győztes 12, illetve 11 választásból
  2-szer változott, a leghosszabb győzelmi sor 6, illetve 7 választás (a javítás előtt ugyanezekkel a magokkal 9 és 5), a kezdő pártok
  együttes szavazataránya a végén 41%, illetve 65% (előtte 80–81%): a pártrendszer jobban megújul, a győztes személye viszont ritkán
  változik.
  A legutolsó motoron (az intézményi javítások után; a japán modell nem változott, a világ igen) ugyanez a két játszma: a győztes 11,
  illetve 12 választásból 4-szer változott, a leghosszabb győzelmi sor 4 választás, a kezdő pártok szavazataránya a végén 76%, illetve 58%.
  Két 50 éves amerikai játszmában a győztes 24 választásból 8-szor változott (a leghosszabb sor 6), két brit játszmában 9-ből 5-ször,
  illetve 3-szor.
- **Egyesült Államok.** A leghosszabb győzelmi sor kilencről hatra csökkent, a győztes a képviselőházi választások harmadán változik
  (1946 és 2024 között a valóságban nagyjából minden ötödiken, 1994 óta minden harmadikon). Új párt nem kap súlyt; ez az egyéni körzetes,
  elnöki rendszerben hihető. A kétpárti szavazatarány ingadozása a valósnál nagyobb: a szórása a tíz játékban 6,0 pont (a változtatás előtt
  5,1), a valóságban nagyjából 3. A győztes mandátumaránya emiatt egyes választásokon 80% fölé megy (legfeljebb 84%, előtte 77%).
  A végleges motoron két 50 éves amerikai játszmában a győztes 24 választásból (elnök- és félidős választások) 6-szor, illetve 10-szer
  változott, a leghosszabb sor 7, illetve 6; két 50 éves brit játszmában 9 választásból 4-szer, illetve 6-szor (a leghosszabb sor 5,
  illetve 3).
- **Spanyolország.** A három játékban a leghosszabb győzelmi sor négyről hétre nőtt (a Néppárt hét választáson át első), a kormány élén
  viszont játékonként 7–9 váltás van. A dokumentált óra szerint a PSOE 2018 óta kormányoz, ezért a kopása a kezdőnapon már előrehaladott.

## Ismert korlátok

- Az egyéni körzetekben a győztes jutalma a területi javítás után is nagy, a vesztes pedig nagy különbségnél kevesebb körzetet tart meg, mint
  a hivatalos eredményekben (lásd „Területi különbségek”). A körzetek közti különbség szintje (`geo0`) csak Magyarországon származik hivatalos
  körzeti adatból; a többi játszható országban a modell területi szórása adja.
- Az új mozgalom területi mintázata véletlen (régiónként húzott), nem a fő ügyéből következik; a társadalmi bázisa viszont a fő ügyéből
  (melyik választói csoportnak fontos).
- A gyűjtősorok („Egyéb”, függetlenek) tehetetlenek; ahol nagyok (Japán), az ellenzék tömörülését és az új pártok súlyát alulbecsülik.
- A pártkötődés ereje (`loose`) a kezdőnapon rögzül, és csak pártegyesülés csökkenti; a pártrendszer későbbi széttöredezése nem lazítja.
- A kampánypénz a mandátumokkal arányos, ezért a legnagyobb párt kampánya a legerősebb. Ez valós tényező, de a mértéke modellfeltevés.
- A megszokás üteme (évi 10%) és a félidős hatás nagysága modellfeltevés; egyiket sem illesztettem győztesváltási arányhoz.
- A megszokás a támogatottsággal súlyozott átlaghoz mér, és a kötődés minden összetevőjét beépíti (a kampány és az események nyomát is). A nagy pártok
  kötődését a kampány és a kormányzati események rendszeresen emelik, ezért az átlag alatti megítélésű kis párt beágyazottsága lassan kopik: egy vizsgált
  magyar játékban a Mi Hazánk körzeti alapja kilenc év alatt 0,36-tal csökkent. A mai Magyarország tizenhat 25 éves játékában (hosszu1…16) új párt
  kettőben adott kormányfőt (előtte négyben), a kezdő pártok mandátumaránya egyben esett 50% alá (előtte négyben), a győztes 35/80 választáson változott
  (előtte 38/80). A különbség ekkora mintán nem szignifikáns, de az irány az új és kis pártok kisebb súlya. A nyolc 50 éves magyar játékban
  (hosszu1…8) ez nem látszik: új párt előtte is, utána is négy játékban adott kormányfőt, a végén 6–10 párt működik (előtte 5–10), a győztes 40/88
  választáson változott (előtte 54/88). Lehetséges folytatás: csak a rendszeres megítélés (teljesítmény, kopás, saját ügy, hitelesség) épüljön be,
  a kampány és az események nyoma ne.
- A félidős szabály csak a játszott országra hat; a háttérben futó országok választásait más modell adja.
- A dokumentált kopási óra a rezsimmodell „hivatali idő” mutatójába is bekerül (ugyanabból az állapotmezőből olvas).

## Megismétlés

```
node --test tests/accountability.test.ts
python3 tools/district-spread.py           # a területi különbségek mércéje a hivatalos körzeti eredményekből
node --test tests/longrun.test.ts          # a körzetek közti különbség mutatója (geo) 25 és 50 év után
npm run longrun -- JPN 25 3      # és: JPN 50 2, USA 25 3, USA 50 2, HUN 25 8, HUN 25 16, DEU|GBR|FRA|POL|ITA|ESP|CAN|AUS 25 3
```

A tíz-tíz játékos összevetés és a szétbontás mérőprogramjai (választásonkénti adatok gyűjtése, a szabályok egyenkénti kikapcsolása) nem részei a
kódnak; a táblázatok számai a `tools/longrun.ts` `longRun` függvényével azonos módon futtatott játékokból (`newGame`, naponta `tick`) származnak.
