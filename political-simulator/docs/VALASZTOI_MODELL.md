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

## Mi maradt egyhangú, és hihető-e

- **Japán.** A kért három 25 éves játékban továbbra sincs győztesváltás (0/15), a két 50 évesben kettő van (az egyikben az LDP 2052-ben
  veszít, négy választáson át a Centrista Szövetség az első, majd az LDP visszatér; a másikban az LDP mandátumaránya 77%-ról 42–46%-ra
  kopik, de első marad). A kiindulópont dokumentált: 2026-ban az LDP a mandátumok 68%-át szerezte, a második szervezett párt 16,6%-on
  áll. A fölény oka a javítás után a széttagolt ellenzék és a többségi elemű választási rendszer, nem a korábbi visszaemelő szabály; az
  LDP a mért játékokban többször elveszíti az önálló többségét. Történeti párhuzam: az LDP 1958 és 2005 között minden alsóházi
  választáson a legtöbb mandátumot szerezte. A kimenetel tehát hihető, de a széttagoltság egy része a tehetetlen „Egyéb” gyűjtősorból
  ered, ami a modell korlátja.
- **Egyesült Államok.** A leghosszabb győzelmi sor kilencről hatra csökkent, a győztes a képviselőházi választások harmadán változik
  (1946 és 2024 között a valóságban nagyjából minden ötödiken, 1994 óta minden harmadikon). Új párt nem kap súlyt; ez az egyéni körzetes,
  elnöki rendszerben hihető. A kétpárti szavazatarány ingadozása a valósnál nagyobb: a szórása a tíz játékban 6,0 pont (a változtatás előtt
  5,1), a valóságban nagyjából 3. A győztes mandátumaránya emiatt egyes választásokon 80% fölé megy (legfeljebb 84%, előtte 77%).
- **Spanyolország.** A három játékban a leghosszabb győzelmi sor négyről hétre nőtt (a Néppárt hét választáson át első), a kormány élén
  viszont játékonként 7–9 váltás van. A dokumentált óra szerint a PSOE 2018 óta kormányoz, ezért a kopása a kezdőnapon már előrehaladott.

## Ismert korlátok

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
npm run longrun -- JPN 25 3      # és: JPN 50 2, USA 25 3, USA 50 2, HUN 25 8, HUN 25 16, DEU|GBR|FRA|POL|ITA|ESP|CAN|AUS 25 3
```

A tíz-tíz játékos összevetés és a szétbontás mérőprogramjai (választásonkénti adatok gyűjtése, a szabályok egyenkénti kikapcsolása) nem részei a
kódnak; a táblázatok számai a `tools/longrun.ts` `longRun` függvényével azonos módon futtatott játékokból (`newGame`, naponta `tick`) származnak.
