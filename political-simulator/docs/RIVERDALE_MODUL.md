# Riverdale – kitalált településmodul az Egyesült Államok részletes modelljéhez

> **Nem hivatalos rajongói modul.** A Riverdale és szereplői a jogtulajdonosok tulajdona; a modul tőlük független, és a sorozat cselekményét nem követi. Minden itteni adat és esemény szimuláció.

A modul egy kitalált kisvárost helyez el egy valós amerikai megyében. A lakók élik az életüket: iskolába járnak, dolgoznak, céget alapítanak, családot alapítanak, elköltöznek, tisztségért indulnak – akár a településen, akár a megyében, a tagállamban vagy az országos politikában. A nyitó helyzet a sorozat szereplőiből, családjaiból, intézményeiből és cégeiből áll; minden, ami utána történik, szimuláció. Senkinek nincs előre megírt sorsa.

**Hol található.** Az új játszma „Ország és kiindulópont” lépésén, az Egyesült Államok részletes modelljének kapcsolója alatt áll a „Fiktív város (választható modul)” szakasz. Alapból ki van kapcsolva, és csak a részletes modellel együtt érhető el, bármelyik játszott országnál. Bekapcsolva az Egyesült Államok képernyőn jelenik meg a település saját füle, a neve mellett a „(fiktív)” jelöléssel: Áttekintés, Lakók, Családok és kapcsolatok, Gazdaság, Város és iskola, Választások, Krónika. Ha a játszott ország az Egyesült Államok, és nem megfigyelőként játszol, a „Saját lakó” lap is ott van. Homokozó módban az egyes lapok alján „Homokozó” szakaszok írják át a települést.

## 1. Bekapcsolás

A modult egy új világ létrehozásakor lehet bekapcsolni, utólag nem. Kikapcsolva semmilyen nyomot nem hagy: a részletes amerikai modell ugyanúgy fut, mintha a modul nem is létezne.

| Beállítás | Lehetőségek | Alapérték |
|---|---|---|
| Település | `riverdale` – a sorozat városa; `kestrel` – Kestrel Ford, ehhez a programhoz írt, a sorozattól független kisváros | nincs (kikapcsolva) |
| Befogadó megye | Rockland megye, New York (`36087`); Clinton megye, New York (`36019`); Essex megye, Massachusetts (`25009`) | `36087` |
| Eltolás | −60 és +60 év között egész szám: ennyivel tolja el a nyitó helyzet napját | 0 |

A kezdőképernyőn a szereposztás és a befogadó megye választható; az eltolás egyelőre csak programból adható meg: `initUs(világ, { fic: { id: 'riverdale', host: '36087', shift: 0 } })`.

**A nyitó helyzet és az előtörténet.** A szereplők nyitó helyzete 2016. szeptember 1-jére szól (feltevés: a sorozat nem ad évszámot). A játék kezdőnapjáig terjedő éveket a modul lejátssza: ez a szimulált előtörténet. Mire a játék 2027-ben elkezdődik, a tizenévesek már felnőttek, és a pályájuk minden játékban más. Aki a nyitó helyzethez közelebbi állapotból indulna, pozitív eltolást választhat: +10 évnél a nyitó nap 2026. szeptember 1., +11 évtől pedig maga a kezdőnap, előtörténet nélkül. Negatív eltolásnál hosszabb az előtörténet, és a világ létrehozása tovább tart.

## 2. Mi van benne a kezdetkor

**Riverdale.** 12 ezer lakos két negyedben (Northside, Southside). Név szerint 32 szereplő van a nyitó helyzetben: Andrews, Blossom, Cooper, Jones és Lodge család, továbbá a McCoy, Keller, Mantle, Tate, Topaz, Weatherbee és Clayton nevű szereplők. Van köztük tanuló, szülő és nagyszülő; néhányan máshol élnek, és hazatérhetnek.

- **Tisztségek:** Sierra McCoy a polgármester, Tom Keller a rendőrfőnök (a sorozat seriffje), Waldo Weatherbee az iskolaigazgató. A hat tanácstag, az öt iskolaszéki tag és a települési bíró sorsolt lakó.
- **Iskolák:** Riverdale High School és Southside High School.
- **Cégek:** tizenegy, köztük az Andrews Construction, a Blossom Maple Farms, a The Riverdale Register, a Pop's Chock'lit Shoppe és a New York-i Lodge Industries.
- **Szomszédok:** Greendale és Midvale, mindig „(kitalált)” jelöléssel, mert ilyen nevű valós helyek is léteznek.

**Kestrel Ford.** Szintén 12 ezer lakos, 38 szereplő, hat fő család (Ostrander, Tran, Bellamy, Marchetti, Quill, Sandoval), tíz cég, két iskola. Ugyanaz a mechanizmus mozgatja: a program egyetlen képlete sem ismer településnevet, családot vagy szereplőt.

A névvel követett lakók száma legfeljebb 64. A többi lakos névtelen, és korcsoportonként számolja őket a modell. Új lakók születnek, beköltöznek vagy a névtelen lakosságból lépnek elő; a háttérbe húzódó sorsolt lakók idővel kikerülnek a névsorból.

## 3. Mi honnan való

Minden értéken áll az eredete. Négy fajtát különböztetünk meg.

| Eredet | Mi tartozik ide |
|---|---|
| **A sorozat nyomán** | nevek, rokonság, a nyitó szerepek, a cégek neve és tulajdonosa, az intézmények. Forrásuk 17 angol nyelvű Wikipédia-szócikk megadott változata; a település lapja felsorolja őket. Amit a források csak későbbi évadból, képregényből vagy következtetésből adnak, azon ez külön ott áll. |
| **Modellfeltevés** | születési évek, népesség, negyedek aránya, vagyon, végzettség, létszámok, tulajdoni hányadok, a cégek ágazata, kapcsolatok erőssége, a befogadó megye és a nyitó nap |
| **Dokumentált vagy becsült adat** | csak a megyéről, a tagállamról és az országról: ezek az amerikai adatcsomagból jönnek, és a települést soha nem dokumentálják |
| **Szimuláció** | minden, ami a nyitó helyzet óta megváltozott |

**A személyiség.** Mindenkinek 14 vonása van (például törekvés, megnyerő fellépés, feddhetetlenség, kockázatvállalás). A sorozat szereplőinél ezek a források jellemző szavaiból készültek egyetlen közös táblázattal: ugyanaz a szó mindenkinél ugyanannyit mozdít a semleges középértéken. A számok ettől még a modell feltevései. Amelyik vonásról a leírások nem szólnak, az semleges, és a lapon ez olvasható mellette. Akiről nincs leírás, annak a vonásai sorsoltak. Kestrel Fordnál a vonásokat a modulhoz írt szereposztás adja.

**Nincs kivételezett szereplő.** Egyetlen szabály sem olvas nevet. Egy különbség mégis van, és tudni kell róla: a sorozat szereplői és Kestrel Ford alapító lakói életük végéig név szerint megmaradnak, míg egy ismeretlenné vált sorsolt lakó kikerülhet a névsorból. Aki név szerint megmarad, később még céget alapíthat vagy tisztséget vállalhat. Ezért az alapító családok 50 év után valamivel befolyásosabbak, mint a jelölés nélkül lennének; a mért különbség a 6. szakaszban áll. A névsorból kikerült lakók vagyona és kapcsolatai a családjuk befolyásába továbbra is beleszámítanak.

## 4. Amit a modul nem tartalmaz

- **Nincs sorozatcselekmény:** nincs bűncselekmény, rejtély, banda vagy szekta. A sorozat több szereplője ezért szándékosan hiányzik, és a nevüket új lakónak, cégnek vagy listának sem lehet megadni.
- **18 év alatt** egy lakónak csak iskolája, családja, barátsága és lakóhelye van. Munkát, céget, párkapcsolatot, közéleti szerepet nem kap, a lapján mutató, vagyon vagy vonás nem jelenik meg, és kép helyett kezdőbetűk állnak.
- **Nincs adat** senki etnikai hovatartozásáról, vallásáról, egészségi állapotáról vagy irányultságáról.
- **Párkapcsolatok.** Új párnál egyetlen sorsolás dönti el, hogy a két fél azonos nemű-e. Az esély 1,84%: ennyi az azonos nemű párok aránya az amerikai párkapcsolati háztartások között (Census Bureau, American Community Survey, 2025). Hogy az új párok aránya ugyanekkora, modellfeltevés. A sorsolás mindenkinél ugyanaz, és a lakóról semmit nem tárol.
- **Valós személyek** csak tisztségükkel és választási eredményükkel fordulhatnak elő, név nélkül, zárt mondatokban. Egyetlen lakó sem áll kapcsolatban valós személlyel.
- **Botrány.** Az a nagykorú lakó, aki közéleti pályára lép, az országos szimulációban ugyanolyan kitalált politikus, mint a többi. Az általános botrányszabály ezért őt is elérheti, és lemondás, visszahívás vagy felelősségre vonási eljárás követheti. Konkrét vétséget egyik bejegyzés sem nevez meg. A játékos saját lakóját botrány nem érinti.

A modul minden képernyőjén, a személyein, a pártjain és a bejegyzésein ott áll a „fiktív – Riverdale” vagy „fiktív – Kestrel Ford” jelölés. Kitalált adat soha nem kerül dokumentált adatok táblázatába.

## 5. Hogyan működik

**Élet.** Iskola, továbbtanulás, munka, költözés, pár, gyermek, nyugdíj, halál, öröklés. Az esélyek életkorból, vonásokból, vagyonból, kapcsolatokból és a helyi gazdaságból következnek.

**Gazdaság.** Cégek hat ágazatban, munkanélküliség, jövedelem, lakásár, építkezés, ingázás. A népesség a jó iskolához, a megfizethető lakáshoz, a munkához és a jó szolgáltatásokhoz igazodik; a friss adóemelés taszít.

**Helyi közélet.** Polgármester, tanács, iskolaszék és bíró választott; a rendőrfőnök és az igazgató kinevezett. A választások napja és szabályai a befogadó megye valós rendjéhez igazodnak. A tanács adóról, költségvetésről, építési engedélyekről, kötvényről és a megyével kötött szolgáltatási szerződésről dönt; a polgármester vétózhat, vitás ügyben népszavazás lehet. Három egyetértő ismerőssel helyi lista alapítható. Ebből ritkán tagállami párt is lehet, de ehhez a településen kívül is támogatottság kell.

**Kapcsolat a megyével, a tagállammal és az országgal**

| Irány | Példák |
|---|---|
| Befelé | szövetségi és tagállami adó-, oktatás-, munkaügyi és jóléti politika; önkormányzati támogatás; késedelmes tagállami költségvetés; helyi adókorlát; szövetségi leállás; gazdasági növekedés és munkanélküliség; a megye pártállása és költségvetési helyzete; népszámlálás, új választókerületek |
| Kifelé | a lakók a megyei testülettől az elnökségig bármelyik tisztségért indulhatnak az országos szimuláció saját versenyeiben, ugyanazokkal a szabályokkal, mint bárki más; a pártjuk is felkérheti őket, és a felkérést visszautasíthatják |

A település mérete miatt ez ritka: nagyobb választókerületben drágább a kampány, és több az ismeretlen vetélytárs. Egy lakó az országos hangulatot nem befolyásolja.

**Befolyásos családok.** A rangsor öt részből áll: vagyon, munkahelyek, tisztségek, helyi sajtó, kapcsolatok. A súlyok feltevések.

### A három mód

1. **Megfigyelő.** A település magától él; a krónika minden bejegyzése megadja az okait számokkal.
2. **Saját lakó.** Egy nagykorú lakót választasz, vagy újat hozol létre (18–75 év). Ő csak a te döntésedre indul tisztségért. Egy játszmában egyszerre egy saját szereplő lehet: futó országos pálya mellett saját lakó nem választható, élő saját lakó mellett pedig országos pálya nem indítható (a felület mindkét helyen kiírja az okot).
3. **Homokozó.** Közvetlenül beavatkozol. Ilyenkor a modul minden képernyőjén jelölés áll.

| Parancs | Mit tesz |
|---|---|
| `fic-me`, `fic-new` | saját lakó választása; új lakó létrehozása |
| `fic-choose` | félévenként egy élethelyzeti döntés. Ami csak rajtad múlik (költözés, különválás, nyugdíj, belépés a közéletbe, képzés), biztosan megtörténik. Ami máson vagy pénzen is múlik (pár, házasság, gyermek, cégalapítás félévi lehetőségként), a szimuláció esélyével sikerül, és ezt az esélyt előre látod. |
| `fic-effort` | heti öt időegység: munka, tanulás, kapcsolatok, települési ügyek, kampány |
| `fic-run` | indulás tisztségért; a saját tisztségednél ez jelenti be az újraindulást; ha a pártod felkért, ezzel vállalod |
| `fic-quit` | visszalépés a jelentkezés zárásáig, vagy a felkérés visszautasítása. A megyei és magasabb versenyeknél végleges: ugyanabban a versenyben nincs újabb indulás. |
| `fic-vote` | szavazat előre egy testületi ügyben, ha tag vagy polgármester vagy |
| `fic-found`, `fic-sell` | cégalapítás saját tőkéből; tulajdonrész eladásra kínálása |
| `fic-meet`, `fic-study`, `fic-move`, `fic-list` | találkozó, képzés, költözés, helyi lista alapítása |
| `sb-fic-…` | homokozó: tisztség, adókulcs, kiadási arányok, iskolapénz, cég, családi vagyon, kapcsolat, építési engedélyek |

**A hallgatás nemet jelent.** Ha van tisztséged, és a zárás előtti napig nem jelented be az újraindulást, a lakód nem indul. Ugyanez igaz a párt megválaszolatlan felkérésére. Ez az elnökségre is áll: ha a saját lakód elnök, és nem jelenti be az újraindulást, a pártja más jelölteket állít, őt a modell akkor sem veszi vissza a versenybe, ha egyedüli jelölt volt.

## 6. Mért adatok

A mérés: 24 önálló futás településenként, összesen 1100–1100 szimulált év (12 × 25, 8 × 50 és 4 × 100 év), játékos nélkül, a teljes amerikai modellel együtt, az alapértelmezett megyével. Magok: Riverdale `g5r25-1…12`, `g5r50-1…8`, `g5r100-1…4`; Kestrel Ford `g5k25-1…12`, `g5k50-1…8`, `g5k100-1…4`. Ezeket a magokat a hangolás nem használta. A ± a futások közötti standard hiba. A sávok a modell feltevései, nem dokumentált adatok.

| Mutató | Sáv | Riverdale | Kestrel Ford |
|---|---|---|---|
| Polgármester-választás több jelölttel | 40–70% | 58,6 ± 4,0% | 53,4 ± 4,9% |
| Többi helyi választás több jelölttel | 20–50% | 43,9 ± 1,7% | 32,6 ± 2,2% |
| Választás, ahol jelöltet kellett sorsolni | legfeljebb 5% | 1,3 ± 0,2% | 2,3 ± 0,3% |
| Tanácsi ülés a költségvetésen túli üggyel | 15–40% | 22,3 ± 1,1% | 22,4 ± 1,0% |
| Települési szint fölé jutó lakó 25 évenként (átlag; a legtöbb egy 25 éves futásban) | legfeljebb 6 | 0,84; 2 | 0,36; 2 |
| Törvényhozási helyek a népességarányhoz képest | legfeljebb 2-szeres | 1,00 ± 0,21 | 0,15 ± 0,05 |
| Helyi listából 25 éven belül tagállami párt | legfeljebb 1 az 5-ből | 3 a 33-ból | 0 a 14-ből |
| Cégmegszűnés évente (a futások középértéke) | 5–12% | 7,1% | 7,6% |
| Lakásár a jövedelemhez a futás végén (középérték) | 0,9–1,3 | 1,00 | 1,00 |
| A település a megye népességében a futás végén (középérték) | 2–5% | 3,4% | 3,5% |

Összevonva minden sáv teljesült mindkét településen. Egyes csoportokban nem: az 50 éves futások végén a lakásár középértéke éppen a sáv alatt volt (0,898 és 0,897), a négy 100 éves riverdale-i futásban pedig a névvel követett felnőttek a 25. évben átlagosan 9 évvel idősebbek voltak a település felnőttjeinél (sáv: 8 év).

**Nemzedékváltás.** 50 év után a nyitó felnőttek a tisztségek legfeljebb 7%-át viselték, 100 év után már egyet sem. A 40. évig minden futásban jutott tisztség vagy cégrész olyan lakónak, aki a nyitó nap után született.

**Meddig jutnak a lakók.** A 2200 év alatt ketten jutottak szövetségi tisztségbe; kormányzó vagy más, egész tagállamra szóló tisztségviselő egyikükből sem lett. Erre a modellben van út, de egy 12 ezres városból nagyon ritka.

**Helyi ügyek száz évre vetítve** (Riverdale / Kestrel Ford): új helyi lista 3,5 / 2,5; polgármesteri vétó 2,5 / 2,9; helyi népszavazás 4,5 / 3,8; iskola-összevonás 0 / 0,5. Riverdale-ben az összevonás 18-szor szavazásra került, de egyszer sem ment át.

**Az alapító lakók megtartásának hatása** (60 futás 50 évig, a modul önállóan, magok: `org0…59`). Az alapító családok része a rangsorolt családok befolyásából az 50. évben 59,7 ± 1,4% Riverdale-ben és 45,7 ± 1,4% Kestrel Fordnál. Ha az alapító lakókat is ugyanúgy össze lehetne vonni, mint a sorsoltakat, 56,5 ± 1,8% és 40,1 ± 1,5% lenne.

**Hatások a tagállam és a szövetség felől** (16 világpár, egyetlen eltérő bemenettel, a motor többi része áll; magok: `cs0…15`):

| Bemenet | Hatás | Pár azonos előjellel |
|---|---|---|
| Önkormányzati támogatás −25%, változatlan helyi kulcsokkal | iskolai minőség 4 év után −0,013 | 16 / 16 |
| Ugyanez, szabad kulcsokkal | a helyi adókulcs és iskolaadó szorzata kb. 23%-kal magasabb | 16 / 16 |
| Ugyanez | a népesség 10 év után 1,3%-kal kisebb | 16 / 16 |
| Kétszeres ingatlanadó | a népesség 4 év után 2,1%-kal, 10 év után 1,9%-kal kisebb | 16 / 16, majd 11 / 16 |
| Kétéves visszaesés | 2 év alatt 0,4-del több megszűnt cég (a visszaesés nélküli 2,4 mellett) | 6 / 16, a többinél nincs eltérés |
| Visszaesés | a lakásár a jövedelemhez képest 0,05-dal alacsonyabb | 16 / 16 |
| Tagállami társasági adó +1% a GDP arányában | a cégek adózott eredménye egy év alatt 0,70 millió dollárral kisebb (5,2 millió mellett) | 16 / 16 |

**Futásidő.** A modul egy szimulált évhez 15–17 ezredmásodpercet ad hozzá (négy éves mérés, két és fél–ötös gépterhelés mellett). A világ létrehozása eltolás nélkül 0,1 másodperccel, −60 évnél bemelegített programmal 0,6, első indításkor 1,3 másodperccel hosszabb.

## 7. A modell korlátai

- **Az állapot mérete.** A település állapota legfeljebb 54 000 bájt. Januárban a krónika és az archívum legkisebb értékű sorai 51 000 bájtig ritkulnak; 2027. január 1-je óta a hónap első napján is lefut a ritkítás (52 500 bájtig), mert egy 100 éves világmotoros futás 91. évében az év közben újra megtelő krónika három hónapra 54 014–54 174 bájtra vitte az állapotot. A ritkítás csak megjelenített sorokat érint, a település pályáját nem.

- **Minden sáv, súly és küszöb feltevés.** A helyi választásokhoz, az indulási döntésekhez és a helyi listákhoz nem állt rendelkezésre dokumentált mérce. Dokumentált adathoz mérve csak a cégek megszűnési aránya készült (Census Bureau, Business Dynamics Statistics), és az azonos nemű párok aránya ered ilyen forrásból.
- A hosszú futások az alapértelmezett megyével készültek. A másik két megyét a tesztek rövidebb futásokkal ellenőrzik.
- A település soha nem hat vissza az országos gazdaságra vagy hangulatra.
- A lakáspiac hosszú hullámokban mozog: a nyitás utáni évtizedek emelkedő árait és építkezéseit 40–50 év múlva átlagosan 10%-kal alacsonyabb árak követik.
- A krónika a 40 legfontosabb bejegyzést őrzi meg, az évi sorok 40 évre nyúlnak vissza.
- A sorozat szereplőiről a források Wikipédia-szócikkek; több vonás olvasata nem igazolt, és ez a lapon is ott áll.
- A modul névhasználata nem jelent engedélyt a jogtulajdonosoktól. A nevek egyetlen adatfájlban vannak, ezért a program nélkülük is kiadható Kestrel Forddal.

## 8. A fájlok

| Fájl | Tartalom |
|---|---|
| `data/fiction/riverdale.json`, `data/fiction/kestrel.json` | a két szereposztás |
| `tools/fiction/` | a szereposztások készítő programjai, a sorozat adatlapja a forrásokkal és a kizárt tartalmak listájával |
| `src/usa/fiction*.ts` | a modul; a képernyők adatait a `fiction-view.ts` adja |
| `src/ui/s-usa-fic*.ts` | a település füle az amerikai képernyőn; a kezdőképernyő kapcsolója: `src/ui/start-opts.ts` (`ficOffer`, `ficPick`) |
| `tools/fic-lab.ts` | a hosszú futások mérőprogramja |
| `tests/usa-fiction*.test.ts` | a tesztek |
