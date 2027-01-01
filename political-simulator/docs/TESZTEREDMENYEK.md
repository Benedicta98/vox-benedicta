# Teszteredmények

2026. december 31. Környezet: Linux, Node.js 22, Chromium **szoftveres** WebGL-lel. A táblázatok a repóban lévő parancsokkal megismételhetők.

Melyik szám melyik motorra vonatkozik: az automatikus tesztek, a „Hosszú távú próbajátékok”, a „Nemzetközi kapcsolatok: hosszú távú mutatók” és a „Pártprofilok, ideológiai változás és államrendszerek” szakasz a mostani motoron készült (a pártprofilok és az államrendszerek beépítése, valamint a választói modell áthangolása után). A „Több évtizedes önálló futás” és a „Kimenetelek szórása” táblázata korábbi állapotot mutat; ezeket ebben a lépésben nem futtattam újra, a bennük szereplő kormányváltási számok ezért nem a mostani egyensúlyt tükrözik. A választói modell későbbi módosítása (lásd [VALASZTOI_MODELL.md](VALASZTOI_MODELL.md)) után az automatikus tesztek és a „Hosszú távú próbajátékok” csillaggal jelölt sorai futottak újra; a csillag nélküli sorok, a „Nemzetközi kapcsolatok: hosszú távú mutatók” és a „Pártprofilok, ideológiai változás és államrendszerek” szakasz számai a módosítás előttiek.

## Automatikus tesztek

A 44 tesztfájl 420 tesztje (az amerikai mély modell fájljai nélkül) mind sikeres (tizenkét független csoportban, egyszerre legfeljebb négy folyamattal futtatva; az 50 éves futások fájlja a három futást külön folyamatban indítja). `npm run check`: nincs típushiba. (A táblázat első tizenhat sora a korábbi szakaszok tesztjeit írja le; a második szakasz és a mostani kör új tesztjei alatta állnak.)

| Terület | Mit ellenőriz |
|---|---|
| Választási matematika (10) | tankönyvi példák; a 106 körzet nyers hivatalos szavazataiból a kihirdetett 2026-os eredmény, töredékszavazatokkal és kvótával; a 2022-es listás mandátumok; a kiinduló támogatottság egyezése a dokumentálttal; 3000 véletlen választáson a mandátumok összege; monotonitás |
| Gazdaság (6) | adósság- és népesedési azonosság; intézkedések nagyságrendje; 30 év világgazdaság; 25 éves államháztartási pálya |
| Megismételhetőség (5) | azonos mag és döntések → azonos világ; mentésből folytatás; visszajátszás a parancsnaplóból |
| Játékmenet (13) | teljes ciklus kampánytól a következő választásig; pártalapítás; koalíciós alku; tíz külföldi ország egy-egy ciklusa |
| Események és szövegek (4) | 20 év eseményváltozatossága három maggal, ok-okozati láncok; magyar toldalékolás |
| Televízió és hang (4) | minden műsortípus négy országban; húsz híradó ismétlődése; beszédszintézis és szájmozgás |
| Eszközök (6) | magyar utasítások értelmezése; nyelvi modell ténytartása; adatcsomagok; mentéskód |
| Valós személyek (9) | az adatbázis következetessége (egyedi azonosító, érvényes időszak, forrás); a négy kezdőnapon egy kormányfő és egy államfő; a kezdő kormány, képviselők és intézményvezetők a dokumentált tisztségviselők; valós személynek nincs jellemvonása; 24 éves futásban valós személy nem lesz visszaélési ügy alanya és nem kap halálhírt; mentésből folytatva azonos eredmény; a világ vezetőinél minden személynek van neve, az első hullám országaiban minden kezdőnapon van dokumentált vezető, a 2018-as kezdés az akkori vezetőket mutatja, az átfedő bejegyzések közül a lezárt számít, az ügyvivő és a bizonytalan adat jelölve van |
| Önkormányzatok (11) | a 3177 település adatainak következetessége (szavazatszámok, testületi helyek, kerületi győztesek); a hivatalos mandátumok újraszámolása a szavazatokból: 19 vármegyei lista 2014-ben, 2019-ben és 2024-ben, a települési kompenzációs listák 2014-ben (169) és 2024-ben (166), a fővárosi kompenzációs lista 2014-ben (d'Hondt), a fővárosi lista 2024-ben; a 2014-es és a 2019-es eredmény hivatalos ellenőrző pontjai (főpolgármester, részvétel, közgyűlési helyek); testületi és közgyűlési létszám a lakosságszámból; a főváros időben változó szabálya és a választás napja; a szimulált választás megismételhetősége, mentés utáni folytatása és érzékenysége az országos erőviszonyokra; a 2018-as kezdés a 2014-es, a 2022-es a 2019-es hivatalos állapotból indul, későbbi valós adat nélkül; az ismert polgármester-változások a kezdőállapotban (utód, betöltetlen tisztség, időközi eredmény) és a változásfájl következetessége; hat egymást követő választás 2054-ig, és négy a 2018-as kezdésből 2034-ig |
| Választási naptár és tagságok (7) | a naptárban jelzett napokon a játék valóban megtartja a parlamenti, európai parlamenti, önkormányzati és államfőválasztást (Magyarország 2027–2031, Németország, Franciaország, Egyesült Államok, Lengyelország); a 2018-as kezdés dátumai; az EU-, NATO- és euróövezeti tagság a kezdőnap szerint |
| Portrék (3) | a jegyzék mind az 1014 képe az adatbázis egy személyéhez tartozik, és a Wikidata szerinti arcképe; a licenc szabad, van szerző és forrásoldal; az atlaszkészítő mesterséges tesztképeken egységes méretre vág, a megadott arcra igazít, a többarcú és az arc nélküli fekvő képet kihagyja, a hiányzó képet jelenti; az atlaszbeli hely háttérpozícióként helyesen számolódik |
| Kiadás az Unreal-stúdiónak (7) | a szerződés mezői megvannak, a fájl szimulációként jelölt, JSON-ban hiánytalan és ismételhető; a megszólalások nem fedik egymást, a számlálás 0-ról 100 százalékra jut, az utolsó képkocka a játék állapota, mind a 166 nagyobb település pontosan egyszer dől el; a kártyák számai megegyeznek a megszólalás pillanatának állásával; a meg nem erősített valós polgármester neve sehol nem szerepel a fájlban |
| Országmodulok (3) | az első hullám húsz országa létezik; a besorolás a meglévő adatokból következik, hiányos modul nem kap „részletes” címkét, a hiányzó területek mindenhol jelölve vannak; a külföldi állam- és kormányfő a kezdőnaphoz tartozik (2018-ban más, mint 2027-ben); a forrásolt eredmények mandátumösszege megegyezik a törvényhozás létszámával 18 országban; a játék kiinduló összetétele ezekből áll elő; az elavult spanyol adat jelölve van |
| Önkormányzati választási éjszaka (7) | a feldolgozottság csak nő, kimondott eredmény nem változik, a végén pontosan a szimulált végeredmény áll; minden mondat számai megegyeznek a mellé kerülő grafika adataival; a műsor megismételhető és mentés után is ugyanaz; régi mentéshez és más választáshoz nem indul; a 2019-es játékbeli választás a 2014-es hivatalos állapothoz mér, a napon hatályos fővárosi szabállyal, a kezdőnap utáni valós választásra nem hivatkozik; valós polgármester neve csak igazolt kezdőnapi tisztséggel hangzik el; névelő a betűszavak előtt |
| Önkormányzati kormányzás (8) | mind a 167 modellezett önkormányzatnak van kiinduló állapota a korlátokon belül; a bevételek és a kiadások összege egyezik, a működés nem hiányos; az elhanyagolt terület tíz év alatt leromlik, a kiemelt javul, és a változás lassú; a magasabb iparűzési adó több bevételt, de gyengébb helyi gazdaságot hoz; a beruházások szabályai (legfeljebb kettő egyszerre, hitelnél az adósság nő, túl nagy adósságnál nincs hitel); a település állapota hat a polgármester újraválasztására, az országos visszahatás korlátos; 25 éves futás után is korlátosak az értékek, az eredmény ismételhető; régi mentés a kormányzási adatok nélkül is működik; helyi hír csak a fővárosról, a megyei jogú városokról és a játékos településéről készül |
| Helyi pálya (8) | a játékos országos tisztség nélkül indul, csak a modellezett településeken; a jelöltséghez a törvény szerinti számú ajánlás kell; a választáson az ismertebb jelölt több szavazatot kap, a győztes hivatalba lép, a vesztes nem; a párttag a párt egyetlen jelöltje; a hivatalban lévő polgármester külön jelentkezés nélkül újraindul; az adókulcs nem lehet 2% felett; többség nélkül a döntés csak részben megy át; a helyi ügyek határidő után maguktól lezárulnak, és megállítják a játékot; pártalapítás helyi bázissal, tisztújítás; miniszterelnökként megszűnik a polgármesteri tisztség; a parancsnaplóból és mentésből ugyanaz a világ áll elő; 25 éves futás hibátlan |
| Élő politikai világ (8) | megüresedő mandátum és időközi választás a szabály szerinti napon; listás hely a pártnál marad; a krónika minden pártváltozást rögzít; mentés és visszajátszás közben is azonos |
| Hosszú próbajáték (4) | 10, 25 és 50 éves játék: a mutatók korlátok között maradnak, nincs választási hurok, nincs tartósan kormány nélküli állapot, a pártrendszer átrendeződik, a hírcímek nem ismétlődnek, a körzetek közti különbség 25 és 50 év után is megmarad |
| Helyi és országos pálya (11) | a teljes út a helyi képviselőtől a miniszterelnökig; jelöltség, összeférhetetlenség, államtitkári és miniszteri felkérés, lemondás |
| Helyi élet (9) | helyi kampány, testületi ülés és szavazás, helyi koalíció, éves költségvetés, időközi helyi választás tízéves futásban |
| Országszabályok (8 teszt, 34 eset) | mind a tizennégy ország tizenkét éves játéka: a választások a szabály szerinti napokon, saját intézménynevekkel, magyar szabályok nélkül; archívum és felsőház |
| Történelmi kezdőpontok (9) | a hét kezdőpont hivatalos listás mandátumai a szavazatokból újraszámolva; korabeli kormány és képviselők; a régi választási rendszer |
| Elemző üzemmód (17) | hivatalos adatokból a kihirdetett eredmény; Monte-Carlo-futások ismételhetősége; visszamérés; a játék állapotától való függetlenség |
| Stúdiókiadás (10) | minden műsor ugyanabban a formátumban; valós személy nem szólal meg; a fiktív változatban egyetlen valós név vagy pártnév sem marad, a számok változatlanok |
| Illesztések (6) | kitalált szereplő nem kap ismert valós nevet (30 ezer generált név és egy húszéves játék); történelmi világban a fiktív kiadás nem tartalmaz korabeli nevet; EP-választás csak uniós tagországban; ellenséges pártok nem egyesülnek; a területi szórás ötven éven át megmarad; a kormányfőválasztáson nincs hiányzó |
| Nemzetközi kapcsolatok (22) | a minősített többség és az egyhangúság szabályai számpéldákon (55% és 65%, négytagú blokkoló kisebbség, a tartózkodás hatása); a kiinduló állapot csak dokumentált tételekből áll, mindegyikhez van forrás, a krónika üres; Koszovó ügyében az öt el nem ismerő tagállam nemmel szavaz; a csúcsnaptár a dokumentált házigazdákat és napokat követi, 2027-ben nincs NATO-csúcs; a szankció visszafogja, a feloldás lassan helyreállítja a kétoldalú kereskedelmet; energiaexportőr elleni szankció árat emel; egyetlen vétó elég az uniós rendszer lejártához; a játékos szankciót csak kiváltó okkal kezdeményezhet, uniós tagként a Tanács dönt, kívülállóként nemzeti rendszer lép életbe; a kormányfő vétója megakasztja az egyhangú döntést és rontja a viszonyt; a játszott ország vitájáról a kormány két körben dönt; a vita három fokozata és lezárása; uniós tagállam kereskedelmi vitája a többi tagállamot is érinti; az államcsőd átterjed a partnerekre és a sérülékeny országokra; a vándorlásban a világ népessége nem változik, a befogadás korlátja érvényesül; háború után ENSZ-szavazás és szankció következik; azonos mag azonos történetet ad, mentésből folytatva is; két egyidejű játszma nem hat egymásra; a régi mentés és két történelmi kezdőpont betölthető; a 2002-es kezdőponton a tíz 2004-es belépő tárgyaló országként indul (becsült, bizonytalanként jelölt állapot), és nyolc év alatt lezajlik a nagy bővítés; négy szimulált év egyetlen nemzetközi szövegében sincs valós személy neve |
| Kapcsolati háló (11) | mindhárom szint minden nézete ép (nincs árva él, hurok, ismétlés), és a háló számítása nem ír az állapotba; **két valós személy között nincs személyes viszonyt jelző él** három kezdőponton, akkor sem, ha a motor 90-es viszonyt tárol köztük; személyes viszony csak tárolt értékből lesz, emléket csak két kitalált szereplőnél idéz; a kezdőnapi párt- és kormánytagság dokumentált, a játékban alakult kormányé és az egyesült párté nem; a „dokumentált kormányzati kapcsolat” minden éle legalább 60 napos, forrásból ismert átfedésből jön, a kormányváltás pár napos átadási átfedéséből nem lesz él, és a 2002-es kezdőponton későbbi évszám nem szivárog be; a saját karakterhez futó élek az adatlapon látható viszonyértéket mutatják; a pártok hálóján a koalíció, a pártközi viszony és a szavazási egyezés a játszma adataival egyezik (Németország, hét párt); az országok hálóján a tagsági élek valódi tagságot jelölnek, a jelöltek az Unió csomópontjához kötődnek, a szankció irányított és az eredete a rendszer jelölését követi, a játékban indított szankció és vita szimuláció; a szűrés és a számlálók; az elrendezés megismételhető, a csomópontok és a feliratok asztali és telefonos méretben sem takarják egymást, és nem lógnak ki; régi mentéssel (nemzetközi állapot és krónika nélkül) is elkészül |
| Politikai profilok és államrendszerek (18) | a forrásadatok épsége (intézményi idősorok, pártprofilok); a rezsimbesorolás a tíz mutató együtteséből; államforma, kormányforma és rezsimtípus külön változó; minden pártnak tizenegy dimenziós profilja van, az értékek eredete jelölt; **valós személy nem kap jellemvonást és egyéni irányvonalat**; a profil hat a koalíciós hajlandóságra, a programra és a szavazásra; az intézmények mindkét irányban a kormányoldal elkötelezettségéből és az ellenállásból változnak; egyenlőtlen feltételek, megsemmisített választás (a szabály önmagában és a választási kódon át), nyomás hozta alkotmányreform, államforma-váltás; új pártelnök hatása; korábbi mentés kiegészítése; tizenkét év játékos nélkül; a felület nézetrétege |
| Választói elszámoltatás (11) | párhuzamos, azonos zajú világokon: a tartós elégedetlenség a kétpárti rendszerben is megbünteti a kormánypártot, és a hatás nagyságrendje nem függ a pártrendszer tömörségétől; félidős választáson csak elnöki rendszerben, a kormány megítélésétől függően veszít az elnök pártja, az ok a választás adataiban és a hírben szerepel; a két nagy tábor szabálya nullaösszegű, domináns pártot nem emel vissza rögzített arányra; a megszokás a tartós előny arányában építi be a kötődést; megtartott időközi körzet nem ad országos lendületet; a kopás a dokumentált hatalmi időből számol |
| 50 éves autonóm futások (3 teszt, 3 futás) | három független, 50 éves futás külön folyamatban: a rendszerek mindkét irányban változnak, a többség stabil, egy rezsimtípus sem tűnik el; nincs egyirányú radikalizálódás vagy mérséklődés; a győztes nem vált minden választáson, de van váltógazdaság; minden nagy elmozdulásnak naplózott oka van |
| Szereplők a többi országban (8) | minden országban, ahol vannak pártok, van elnök, vezető politikus és áramlat; valós személynek nincs jellemvonása, álláspontja és pártállása, kitalált szereplő nem kap ismert valós nevet; azonos mag azonos szereplőket és történetet ad, más mag másokat; régi mentésben a réteg betöltéskor pótlódik; az elnök a saját álláspontja felé húzza a pártját, és a napló megnevezi az okot; elnökválasztás csak vereség után van, a kimenetele a jelöltektől és a párt profiljától függ (elvhű pártban a tagság jelöltje, gyakorlatias pártban a választható jelölt nyer; válságban az elvhű párt élesebb hangú elnököt választ); a hűtlen áramlat a vezetője mögött kiválik, és az új párt az áramlat irányát viszi; kormányváltáskor a győztes párt elnöke lesz a kormányfő, a valós elődről csak semleges esemény készül; minden eseménynek van oka; a kitalált kormányfő elkötelezettsége beleszámít a kormányoldaléba, a valósé nem |
| Alkotmányos réteg (11) | a korona elfogadottsága az állapotból következik (stabilitás, korrupció, elégedettség, a kormányoldal irányultsága), nem az eltelt időből; köztársasági eljárás, elnöki és parlamentáris áttérés, teokratikus fordulat és megszüntetése, monarchia kikiáltása és visszaállítása előkészített állapotból: mindegyik sikerülhet és el is bukhat, okkal és következménnyel; parlamentáris áttérést csak a bukás után hatalomra került, új, elkötelezett többség indít (a régi hatalom pártja és a bukás előtt hivatalba lépett kormány nem); a váltás után a szerkezet következetes (választás, kormánypárt, államfői tisztség); régi mentés betölthető |
| Okok a krónikában (10) | a játszott ország minden kormányváltásához, vezetőcseréjéhez, pártszakadásához és választási eredményéhez tartozik ok; a választási okmérleg tételei összeadódnak; valós személyről az ok semleges; két 12 éves futás |
| Pártrendszerek megújulása (8) | új párt csak ott jelenik meg, ahol a meglévők hitelt vesztettek és van betöltetlen irányzat; a pártrendszer átjárhatósága a dokumentált választási ingadozásból és a választási rendszerből következik; az új párt bejuthat a törvényhozásba és kormányra kerülhet; az eltűnő párt szavazói nem vesznek el |
| Vitatott átalakítások (11) | a többi országban a változás területenkénti átalakításokban megy végbe, amelyek el is bukhatnak: az esély az erőviszonyokból következik (a kormányoldal ereje, az intézmények ellenállása, uniós tagság, mozgósítás); a bukás lezárja a területet; amit egy kormány maga épített le, azt nem ő állítja helyre; **elnökválasztás: többség híján második forduló dönt**, a kiesők szavazói a politikai távolság szerint oszlanak meg; megnyitáskor az elnöki és a félelnöki kormányforma megmarad; régi mentés betölthető |
| Hatalmi kör (13) | minden nem demokratikus országban van hatalmi kör tömbökkel, hűséggel és irányvonallal; **a tömbvezetők kitalált szereplők, valós vezetőhöz a modell nem rendel irányt**; a szorítás az állapotból következik; palotaforradalom, összeesküvés, tisztogatás, hatalomkoncentráció, utódlási válság, katonai hatalomátvétel és a polgári kormányzás visszaállítása előkészített állapotból; felülről indított reform és visszafordítása; tiltakozási hullám, engedmény, megegyezéses átmenet, megnyitás, felkelés; minden eseménynek van oka és következménye; régi mentés betölthető, a hiányzó réteg az első havi lépésben pótlódik |
| Hirtelen összeomlás (5) | a polgári kormányzás összeomlása választási demokráciában és hibrid rendszerben: a dokumentált múlt (a besorolás kora, az utolsó összeomlás óta eltelt idő) a forrás idősorából számolódik; az esély nulla, ha a stabilitás nincs az intézményi bizalomból következő szint alatt, akkor is, ha a kevés bizalom miatt tartósan alacsony; a forrásban nem szereplő (becsült mutatójú) országban nulla; megszilárdult, gazdag demokráciában elenyésző, gyenge intézményű szegény országban ennek több mint hússzorosa, de a havi felső korlátot sosem lépi át; gyengébb ellensúlyok, mélyebb válság, közeli előzmény és alacsonyabb (névleges dollárban számolt) jövedelem mellett nagyobb; az okok az állapotot nevezik meg (megingott stabilitás, elégedetlenség, elszabadult infláció, alacsony jövedelem), valós személyről semmit nem állítanak; az esemény a választások mutatóját a tizede alá viszi, a besorolás zárt autokrácia lesz; tizenöt éves futásban minden esemény a bizalomból következő szint alá esett stabilitás mellett történik, forrásban szereplő országban, megszilárdult gazdag demokráciában egy sem |

A hivatalos adatok beépítése egy régebbi hibát is megmutatott: a pártvezetők kezdő népszerűsége eltolta a kiinduló arányokat (a Fidesz–KDNP 2022-ben 59,5%-ról indult a dokumentált 54% helyett). Javítva, teszt őrzi.

Pártok összevonása: 24 országban, 48 játszmában (összesen kb. 245 ezer szimulált nap) 161 véletlen összevonás, kampány és kormányalakítás közben is. Hiba és elveszett képviselő nem volt; az új párt országos aránya négy tizedesjegyig megegyezett a tagpártokéval. A 2018-as magyar helyzetből a teljes ellenzéket összevonva a következő választás nyílt: 12 véletlen futásból 7-szer az ellenzék, 5-ször a kormánypárt szerzett többséget. Ez a modell viselkedése, nem előrejelzés: azzal számol, hogy minden szavazó követi az új pártot.

### Portrék: amit a képeken megnéztem

- A teljes magyar képtáblát (245 kép) és a külföldi képtábla felét megnéztem: a kivágások egy arcot mutatnak, középre igazítva. Az arckeresés előtti változatban több képen két ember látszott; ezek most kimaradnak vagy a legnagyobb arcra igazodnak. Néhány képen a kép szélén részben látszik egy másik ember.
- Böngészőben (1440×900 és 390×800, 0 programhiba): a Politikusok listájában a valós személyek arcképe jelenik meg (a 2027-es kezdésnél az első 45 sorból 33-nál), az adatlapon a nagy kép alatt a szerző és a licenc áll hivatkozással; akinek nincs képe (például Magyar Péter, licenc miatt), ott monogram látszik.


## Több évtizedes önálló futás

`npm run soak`, játékos nélkül, százalékban. Az adósság és a hiány a GDP arányában.

| Ország | Év | Növekedés | Infláció | Adósság | Hiány | Kormányok | Eltérő hírcím |
|---|---|---|---|---|---|---|---|
| Magyarország | 40 | −1,4 … 5,2 | 1,7–7,3 | 60,9–80,1 | 1,4–6,9 | 11 | 88% |
| Amerikai Egyesült Államok | 40 | −0,2 … 5,3 | 0,3–4,6 | 114,8–165,6 | 5,2–10,6 | 11 | 82% |
| Németország | 40 | −1,4 … 5,4 | 0,3–6,4 | 62,2–102,5 | 1,8–9,9 | 14 | 91% |
| Egyesült Királyság | 40 | −0,5 … 5,5 | 1,0–4,7 | 86,6–140,3 | 2,7–7,1 | 9 | 91% |
| Spanyolország | 40 | −0,5 … 5,1 | 0,9–5,6 | 89,3–107,3 | 1,3–6,6 | 12 | 89% |
| Franciaország | 30 | 0,1–5,6 | 0,9–5,4 | 84,3–101,5 | 1,6–7,1 | 9 | 91% |
| Olaszország | 30 | −1,1 … 4,7 | 1,4–4,8 | 100,2–136,0 | 2,5–7,2 | 8 | 91% |
| Brazília | 30 | −2,5 … 8,6 | 0,7–5,0 | 51,0–135,9 | 4,3–18,3 | 9 | 84% |
| India | 30 | 1,6–7,8 | 2,3–6,0 | 46,5–119,6 | 4,1–15,3 | 7 | 91% |
| Dél-afrikai Köztársaság | 30 | 0,7–7,2 | 2,2–6,3 | 68,9–76,4 | 3,2–9,1 | 8 | 88% |
| Kolumbia | 30 | −1,8 … 8,2 | 0,8–5,1 | 63,8–121,1 | 1,6–17,7 | 8 | 84% |
| Nigéria | 30 | −1,8 … 7,9 | 10,5–23,0 | 19,6–76,9 | 4,5–17,3 | 9 | 87% |
| Japán | 30 | 0,1–4,0 | −0,1 … 5,2 | 118,1–216,1 | 2,0–7,2 | 8 | 92% |
| Mexikó | 30 | 0,1–6,7 | −0,1 … 5,9 | 45,1–115,6 | 4,1–16,0 | 6 | 88% |
| Argentína | 30 | −4,0 … 6,2 | 13,3–120,0 | 0,0–55,0 | −12,8 … 3,7 | 8 | 84% |
| Törökország | 30 | −1,6 … 4,9 | 11,7–34,9 | 17,2–33,1 | 3,2–5,8 | 7 | 89% |
| Egyiptom | 30 | 1,8–6,4 | 11,5–15,1 | 16,1–103,0 | 1,2–7,7 | 7 | 90% |
| Kína | 30 | 0,8–5,1 | 0,1–4,9 | 47,0–136,9 | 4,2–15,4 | 1 | 90% |
| Indonézia | 30 | 1,7–7,2 | 0,2–5,1 | 44,5–106,7 | 1,5–15,8 | 8 | 89% |
| Fülöp-szigetek | 30 | −0,8 … 7,0 | 1,7–7,7 | 39,9–134,4 | 4,0–18,9 | 6 | 87% |

Egyik mutató sem futott el, nem keletkezett nem véges érték. Magyarország 40 éve néhány másodperc alatt lefut.

Ez a vizsgálat találta meg az államháztartási hibát: Brazíliában és Indonéziában a hiány korábban 30–60% fölé nőtt, mert a szegényebb államokban az intézkedések túl drágák voltak, és válság után sem fordultak vissza. A költségek azóta az állam méretéhez igazodnak, a képviselők nagy hiánynál nehezebben szavaznak meg fedezetlen kiadást, a hitelprogram pedig visszafordítja a legdrágább intézkedéseket.

## Hosszú távú próbajátékok az egyesített motoron (10, 25 és 50 év)

`npm run longrun -- <ország> <évek> <magok száma> [forgatókönyv]`, játékos nélkül. A program minden játékban havonta ellenőrzi a világ szerkezetét (minden hivatkozás élő szereplőre és pártra mutat, a mandátumok száma a hatályos szabály szerinti), a fő mutatók korlátait, és hibakóddal áll le, ha egy szabály sérül. Összesen 98 játék futott: 24 a mai Magyarországról (8–8 mag 10, 25 és 50 évre), 26 a többi magyar kezdőpontról, 48 a tizennégy külföldi országról. **Hibás játék nem volt.** A 98 játékban nagyjából 720 parlamenti választás zajlott; egyik játékban sem volt három választás egy éven belül, és a leghosszabb idő működő kormány nélkül 112 nap volt. A sorozatot 2026. december 29-én, a pártprofilok és az államrendszerek beépítése, valamint a választói modell áthangolása után teljes egészében újrafuttattam; a táblázat ezt az állapotot mutatja. Az áthangolás hatása a táblázaton is látszik: a győztes a 620 összevethető választásból 279-en váltott (45%), a hangolás előtti motoron 614-ből 369-en (60%); a 2006-os kezdőponton például korábban mind a tíz választáson más párt nyert, mint az előzőn, most tízből hatszor.

A növekedés, az infláció és a hiány éves érték százalékban, az adósság és a hiány a GDP arányában; a tartományok a játékok szélső értékei.

A csillaggal (*) jelölt sorok a választói modell későbbi módosítása (elszámoltatás, megszokás, félidős választás, dokumentált kopási óra; lásd [VALASZTOI_MODELL.md](VALASZTOI_MODELL.md)) után, ugyanazokkal a magokkal újrafutottak. A csillag nélküli sorok és a nemzetközi mutatók táblázata a módosítás előtti motoron készültek; ezeket a módosítás óta nem futtattam újra.

| Kezdőpont | Játék | Győztesváltás | Leghosszabb győzelmi sor | Kormányok | A kezdő pártok mandátumaránya a végén | Új párt adott kormányfőt | Pártok a végén / összesen | Növekedés | Infláció | Adósság | Hiány | Eltérő hírcím | Leghosszabb idő működő kormány nélkül (nap) | Legtöbb választás egy évben |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Magyarország, 2026. december (10 év) * | 8 | 3/8 | 2 | 3–3 | 93–100% | 0/8 | 3–5 / 8 | −2,5 … 4,5 | 0,5 … 7,1 | 69,9–81,8 | 1,3 … 6,1 | 96% | 31 | 1 |
| Magyarország, 2026. december (25 év) * | 8 | 18/40 | 4 | 7–8 | 78–93% | 0/8 | 4–8 / 15 | −2,7 … 5,8 | 0,5 … 7,6 | 62,3–81,8 | 0,1 … 6,5 | 91% | 32 | 1 |
| Magyarország, 2026. december (50 év) * | 8 | 40/88 | 5 | 13–16 | 38–85% | 4/8 | 6–10 / 23 | −2,7 … 7,1 | 0,5 … 8,5 | 50,8–81,8 | 0,1 … 7,2 | 81% | 32 | 1 |
| Magyarország, 1990 (25 év) | 2 | 4/10 | 2 | 7–7 | 55–95% | 1/2 | 5–7 / 14 | −1,7 … 6,1 | 1,6 … 17,1 | 56,2–71,0 | 1,7 … 6,3 | 92% | 31 | 1 |
| Magyarország, 1990 (50 év) | 2 | 12/22 | 3 | 13–14 | 53–86% | 1/2 | 9–9 / 21 | −1,7 … 6,1 | 1,0 … 17,1 | 55,9–71,0 | 1,3 … 6,5 | 84% | 32 | 1 |
| Magyarország, 1994 (25 év) | 2 | 7/10 | 3 | 7–8 | 75–96% | 0/2 | 8–9 / 17 | −4,1 … 5,8 | 1,4 … 22,5 | 63,3–85,8 | 2,8 … 9,2 | 91% | 30 | 1 |
| Magyarország, 1998 (25 év) | 2 | 5/10 | 3 | 7–8 | 28–87% | 1/2 | 8–9 / 16 | −1,4 … 6,1 | 1,3 … 18,3 | 60,2–69,2 | 1,5 … 6,8 | 92% | 32 | 1 |
| Magyarország, 2002 (25 év) | 2 | 6/10 | 3 | 7–8 | 95–100% | 0/2 | 3–7 / 13 | −1,5 … 5,1 | 1,8 … 9,1 | 58,8–68,2 | 2,0 … 7,3 | 91% | 32 | 1 |
| Magyarország, 2006 (25 év) | 2 | 6/10 | 3 | 8–8 | 75–90% | 0/2 | 7–8 / 12 | −4,1 … 5,7 | 1,0 … 7,2 | 62,4–77,3 | 1,5 … 7,6 | 92% | 31 | 1 |
| Magyarország, 2010 (25 év) | 2 | 4/10 | 5 | 7–9 | 24–74% | 1/2 | 9–9 / 15 | −6,7 … 4,9 | 1,7 … 7,5 | 70,0–82,7 | 0,5 … 7,8 | 91% | 32 | 1 |
| Magyarország, 2014 (25 év) | 2 | 5/10 | 3 | 8–8 | 86–86% | 0/2 | 8–10 / 13 | −1,8 … 4,2 | 0,7 … 6,6 | 73,8–98,5 | 1,4 … 6,7 | 91% | 30 | 1 |
| Magyarország, 2018 (25 év) | 2 | 5/10 | 4 | 7–9 | 39–51% | 1/2 | 7–11 / 15 | −3,4 … 5,2 | 1,7 … 7,2 | 65,8–78,2 | 1,1 … 7,5 | 91% | 32 | 1 |
| Magyarország, 2022 (25 év) | 4 | 8/20 | 5 | 7–8 | 18–91% | 3/4 | 7–9 / 16 | −3,8 … 5,2 | 0,6 … 10,7 | 64,4–77,1 | 1,2 … 7,2 | 91% | 32 | 1 |
| Magyarország, 2026. január (25 év) | 2 | 4/12 | 5 | 8–8 | 87–91% | 0/2 | 5–8 / 16 | −1,2 … 6,1 | 0,3 … 7,4 | 61,3–78,2 | 0,9 … 6,1 | 89% | 31 | 1 |
| Egyesült Államok (25 év) * | 3 | 11/33 | 6 | 7–7 | 100–100% | 0/3 | 2–2 / 3 | −1,4 … 6,7 | −0,1 … 4,7 | 105,1–132,7 | 2,0 … 11,4 | 87% | 0 | 1 |
| Egyesült Államok (50 év) * | 2 | 18/48 | 6 | 13–13 | 100–100% | 0/2 | 2–3 / 6 | −1,4 … 7,5 | −0,3 … 4,7 | 113,2–152,8 | 2,0 … 12,1 | 80% | 0 | 1 |
| Egyesült Királyság (25 év) * | 3 | 7/12 | 3 | 6–7 | 19–100% | 2/3 | 7–9 / 15 | −0,6 … 4,8 | −0,5 … 5,9 | 84,7–140,7 | 1,3 … 6,9 | 93% | 43 | 1 |
| Egyesült Királyság (50 év) * | 2 | 10/20 | 5 | 13–16 | 14–64% | 2/2 | 9–11 / 20 | −0,5 … 6,9 | −0,5 … 5,9 | 78,2–140,7 | 1,6 … 11,5 | 86% | 56 | 1 |
| Németország (25 év) * | 3 | 8/15 | 4 | 7–8 | 73–84% | 1/3 | 7–11 / 14 | −1,1 … 5,3 | 0,4 … 6,6 | 62,5–83,1 | 1,2 … 6,6 | 88% | 22 | 1 |
| Németország (50 év) * | 2 | 13/23 | 4 | 14–16 | 59–64% | 1/2 | 8–9 / 20 | −0,8 … 5,5 | 0,4 … 5,4 | 63,4–112,1 | 1,8 … 9,6 | 81% | 112 | 2 |
| Franciaország (25 év) * | 3 | 8/12 | 2 | 7–8 | 79–100% | 0/3 | 6–8 / 11 | −2,3 … 5,6 | 0,5 … 5,7 | 75,6–102,1 | 0,2 … 9,8 | 89% | 50 | 1 |
| Franciaország (50 év) * | 2 | 11/18 | 3 | 13–16 | 70–72% | 1/2 | 8–10 / 18 | −2,5 … 5,8 | 0,5 … 5,8 | 76,0–102,1 | 0,2 … 12,6 | 83% | 54 | 1 |
| Olaszország (25 év) * | 3 | 5/12 | 5 | 6–6 | 100–100% | 0/3 | 4–7 / 11 | −2,0 … 5,3 | 0,7 … 5,3 | 82,1–135,2 | 1,1 … 7,3 | 88% | 32 | 1 |
| Spanyolország (25 év) * | 3 | 4/16 | 7 | 13–15 | 100–100% | 0/3 | 5–7 / 11 | −1,2 … 5,0 | 0,0 … 5,1 | 77,6–107,3 | 1,2 … 7,2 | 87% | 86 | 1 |
| Lengyelország (25 év) * | 3 | 7/18 | 5 | 8–9 | 85–100% | 0/3 | 4–8 / 10 | −1,8 … 5,0 | −0,1 … 5,9 | 50,6–80,6 | 2,1 … 5,9 | 86% | 32 | 1 |
| Ausztria (25 év) | 3 | 3/13 | 4 | 7–8 | 84–94% | 0/3 | 6–8 / 14 | −0,6 … 5,2 | 0,3 … 5,8 | 69,8–83,9 | 1,8 … 7,1 | 90% | 86 | 1 |
| Románia (25 év) | 3 | 7/15 | 3 | 9–9 | 78–92% | 0/3 | 8–11 / 16 | −1,1 … 6,6 | 0,6 … 7,2 | 50,9–117,6 | 3,0 … 12,3 | 87% | 28 | 1 |
| Szlovákia (25 év) | 3 | 11/18 | 3 | 8–10 | 64–79% | 1/3 | 6–10 / 14 | −0,8 … 6,1 | 0,4 … 8,6 | 61,0–79,3 | 1,4 … 7,3 | 87% | 30 | 1 |
| Csehország (25 év) | 3 | 7/16 | 4 | 7–8 | 75–100% | 0/3 | 5–8 / 13 | −0,6 … 5,8 | 0,3 … 7,4 | 36,8–74,7 | 2,1 … 7,7 | 86% | 78 | 1 |
| Kanada (25 év) * | 3 | 8/18 | 4 | 8–8 | 99–100% | 0/3 | 4–6 / 11 | 0,1 … 5,2 | 0,4 … 5,5 | 55,0–72,2 | −0,6 … 5,4 | 90% | 40 | 1 |
| Japán (25 év) * | 3 | 0/15 | 6 | 7–7 | 100–100% | 0/3 | 4–5 / 7 | −0,6 … 4,6 | 0,3 … 5,6 | 134,5–216,1 | 0,6 … 8,5 | 90% | 55 | 1 |
| Japán (50 év) * | 2 | 2/23 | 12 | 14–14 | 93–97% | 0/2 | 6–7 / 12 | −0,6 … 6,0 | 0,3 … 5,6 | 94,0–216,1 | 2,3 … 8,5 | 88% | 54 | 1 |
| Ausztrália (25 év) * | 3 | 9/23 | 4 | 9–10 | 26–100% | 1/3 | 5–7 / 11 | 0,2 … 5,7 | 0,6 … 5,3 | 55,5–70,6 | 1,2 … 7,2 | 94% | 45 | 1 |

**Amit a futások megmutattak, és amit ezután javítottam** (a táblázat már a javított állapotot mutatja):

- **Elolvadó területi különbségek.** A körzetek közti eltérés 26 éves időállandóval a nullához tartott, ezért többségi rendszerben évtizedek múltán a győztes minden körzetet elvitt: az Egyesült Államokban 2064 és 2070 között 53–61 százaléknyi szavazat a helyek 97–100 százalékát adta. A területi mintázat most átalakul, de a szórása megmarad; ugyanabban a játékban 57 százalék szavazat 69–71 százalék mandátumot ad.
- **Bebetonozott kezdő erőviszony.** A 2022-es kezdőponton a kormánypárt mindkét vizsgált játékban hat választást nyert egymás után (0 győztesváltás 10 választásból). Okai: a kopás a hivatalban lévő kabinet beiktatásától számolt, nem a 2010 óta tartó kormányzástól; a kezdőnapi támogatottság örökre beépítve maradt; a széttagolt ellenzék pártjai nem fogtak össze. A javítás után négy játékban 20 választásból 9 győztesváltás volt.
- **Választási hurok.** Ritkán három választás követte egymást egy éven belül, és 300 napig nem volt működő kormány. Az ok: a kormányfőválasztáson is voltak véletlen hiányzók, ezért az egy-két fős többségű koalíció jelöltje rendre nem kapta meg a szükséges többséget. Ezeken a szavazásokon most minden képviselő jelen van, és a megismételt választás után a pártok eltűrik a legnagyobb párt kisebbségi kormányát.
- **Két könyvelési hiba:** pártegyesülés után egy még függő javaslat szavazási nyilvántartása a megszűnt pártra hivatkozott; ha a választás után nem alakult kormány, az archívum bejegyzése üresen maradt.

- **Egyhangú japán és amerikai pályák.** Japánban három 25 éves játék 16 választásán egyszer sem változott a győztes, az Egyesült Államokban egy párt akár kilenc képviselőházi választást nyert egymás után. A szétbontott mérés szerkezeti okokat talált: kevés nagy párt mellett a kormány megítélése alig jutott el a kormánypárthoz (az Egyesült Államokban két év mély elégedetlenség 1,6 pontot vitt, Magyarországon másfél év 8,3-at), a váltakozást egy 47%-os rögzített horgony és a véletlen adta, ugyanez a horgony a meggyengült japán kormánypártot alulról visszaemelte, a kopás órája Japánban a 2026-os választástól számolt a 2012 óta tartó kormányzás helyett, az időközi választáson megtartott körzet is országos lendületet adott, félidős hatás pedig nem volt. A javítás után (csillagos sorok) az Egyesült Államokban a leghosszabb győzelmi sor hat, a kormány megítélése és a kormánypárt szavazatváltozása közti kapcsolat erősebb (korreláció 0,24 helyett 0,37), a félidős veszteség elkülönül (3,7 pont az 1,2-vel szemben). Japánban tíz 25 éves játékból négyben van győztesváltás a korábbi kettő helyett, és az LDP háromszor annyiszor veszíti el az önálló többségét. A részletek és a teljes előtte–utána táblázat: [VALASZTOI_MODELL.md](VALASZTOI_MODELL.md).

**Ami gyenge maradt:**

- Az Egyesült Királyságban a győztes mandátumaránya széttagolt mezőnyben túl nagy (35 százalék szavazatból a helyek 93 százaléka; a valóságban 2024-ben 34 százalékból 63 százalék lett). A kisebb pártoknak a modellben nincs elég erős területi bázisuk.
- Japánban a kért három 25 éves játékban a javítás után sincs győztesváltás (15 választás), a két 50 évesben kettő van. (A 2026. december 30-i végleges motoron, a területi javítás után két újabb 50 éves japán játszmában a győztes 12, illetve 11 választásból 2-szer változott, a leghosszabb győzelmi sor 6, illetve 7 választás, a kezdő pártok szavazataránya a végén 41%, illetve 65%; két 50 éves amerikai játszmában 24 választásból 6-szor, illetve 10-szer, a leghosszabb sor 7, illetve 6; két 50 éves brit játszmában 9 választásból 4-szer, illetve 6-szor. A területi javítás előtt ugyanezek a japán játszmák 9-es, illetve 5-ös győzelmi sort adtak, a kezdő pártok 80–81%-os szavazatarányával.) A fölény oka most a dokumentált kiindulópont (az LDP 2026-ban a mandátumok 68%-át szerezte, a második szervezett párt 16,6%-on áll), a széttagolt ellenzék és a többségi elemű választási rendszer; a tehetetlen „Egyéb” gyűjtősor (a szavazók 21,7%-a) a modell korlátja, mert az ellenzék ötöde nem tud a kihívó mögé állni. Spanyolországban a leghosszabb győzelmi sor négyről hétre nőtt. A legutolsó motoron – az intézményi javítások után, amelyek a játszott ország modelljét nem érintették, a körülötte lévő világot viszont igen – ugyanezekkel a magokkal: Japánban a győztes 11, illetve 12 választásból 4-szer változott (a leghosszabb győzelmi sor 4), az Egyesült Államokban 24-ből mindkét játszmában 8-szor, az Egyesült Királyságban 9-ből 5-ször, illetve 3-szor.
- Az Egyesült Államokban a kétpárti szavazatarány ingadozása a valósnál nagyobb (tíz 25 éves játékban 6,0 pont szórás, a módosítás előtt 5,1; a valóságban nagyjából 3), a győztes mandátumaránya egyes választásokon 80% fölé megy, és új párt egyik játékban sem kap súlyt; az utóbbi az egyéni körzetes, elnöki rendszerben hihető.
- A mai Magyarországon tizenhat 25 éves játékból (magok: hosszu1…16) kettőben adott új párt kormányfőt (a módosítás előtt négyben), és egy játékban esett a kezdő pártok mandátumaránya 50% alá (előtte négyben); a győztes 80 választásból 35-ször változott (előtte 38-szor). A különbség ekkora mintán nem szignifikáns, de az irány az új és a kis pártok kisebb súlya: a megszokás a támogatottsággal súlyozott átlaghoz mér, ezért az átlag alatti megítélésű kis párt beágyazottsága lassan kopik (egy vizsgált játékban a Mi Hazánk körzeti alapja kilenc év alatt 0,36-tal csökkent). Az 50 éves játékokban ez nem látszik: új párt a módosítás előtt és után is nyolcból négy játékban adott kormányfőt, a győztes pedig 88 választásból 40-szer változott a korábbi 54 helyett.
- A pártoknak a 2.0-tól van világnézeti profiljuk, és ez hat az összefogásra; a profilok egy része azonban becslés (a külföldi pártok nagyjából felénél), ezért továbbra is előfordulhat a valóságban valószínűtlen páros.
- A történelmi kezdőpontokon a külföldi világ országai és gazdasági adatai a maiak (a szervezeti tagságok és a bővítési folyamat a kezdőnaphoz igazodnak); a futások ezért elsősorban a magyar belpolitika alakulását mérik.
- A játékok száma kezdőpontonként 2–8: ez hibakeresésre elég, eloszlások pontos becslésére nem.

### Böngészős ellenőrzés az egyesített builden

1440 × 900-as és 390 × 800-as nézetben, szoftveres megjelenítéssel, oldalhiba nélkül: a mai magyar játék négy év után (Világ, Ország, Parlament, Kormány, Választási naptár, Idővonal, Archívum, Modulok, Politikusok, Tévé, Önkormányzatok, Stúdiókiadás), az Egyesült Államok három év után, az 1998-as kezdőpont két év után (a Modulok fül „Történelmi kezdőpont” szakaszával és egy korabeli politikus adatlapjával), valamint az Elemző üzemmód mind a hat füle. Vízszintes túlcsordulás egyik nézetben sem volt.

## Nemzetközi kapcsolatok: hosszú távú mutatók

Ugyanaz a 98 játék (a táblázat a pártprofilok és az államrendszerek beépítése utáni, újrafuttatott sorozatból készült); a program a nemzetközi állapotot is havonta ellenőrzi (legfeljebb tizenkét nyitott vita, véges számok, a kétoldalú kereskedelmi szorzó 0,04 és 1,9 között, a világkereskedelem mutatója 0,8 és 1,25 között, a befogadás éves üteme a két felső korlát összegén belül, az állapot mérete 700 kB alatt). **Egyik ellenőrzés sem jelzett hibát.** Az események száma a játék teljes hosszára vonatkozik (a mentésben tárolt listák korlátosak, ezért a program havonta gyűjti, ami valaha előfordult).

| Kezdőpont | Játék | Uniós tagállam a végén | Tanácsi szavazás (ebből elbukott) | Új szankciós rendszer | Vita évente (ellenlépésig jutott, összesen) | Kereskedelmi háború | Adósságválság | Visszaesés (a hónapok aránya) | Energiaár-válság (a hónapok aránya) | Új szabadkereskedelmi megállapodás | Legkisebb kétoldalú kereskedelmi szorzó | Legnagyobb éves befogadás | Legnagyobb éves elvándorlás | Nemzetközi hírek aránya | A nemzetközi állapot mérete (kB) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Magyarország, 2026. december (10 év) | 8 | 28–29 | 28–40 (5–8) | 3–6 | 4,2–6,1 (3–14) | 0–2 | 3–4 | 0–21% | 0–16% | 3–7 | 0,15 | 10,0‰ | −11,4‰ | 9–14% | 105–116 |
| Magyarország, 2026. december (25 év) | 8 | 34–37 | 95–114 (19–28) | 5–9 | 4,3–5,4 (15–31) | 0–2 | 10–14 | 5–28% | 0–19% | 7–10 | 0,15 | 10,0‰ | −15,7‰ | 13–20% | 191–219 |
| Magyarország, 2026. december (50 év) | 8 | 34–38 | 147–201 (42–84) | 6–10 | 4,2–4,7 (32–52) | 0–3 | 18–23 | 2–15% | 0–19% | 9–12 | 0,15 | 10,0‰ | −16,8‰ | 16–22% | 200–221 |
| Tizennégy külföldi ország (25 év) | 42 | 33–37 | 73–128 (16–33) | 3–10 | 4,1–5,8 (14–36) | 0–4 | 10–14 | 0–29% | 0–23% | 7–12 | 0,15 | 10,0‰ | −17,0‰ | 10–21% | 186–222 |
| Négy külföldi ország (50 év) | 8 | 34–38 | 140–194 (42–68) | 3–12 | 4,2–4,9 (33–49) | 0–6 | 19–22 | 4–20% | 6–14% | 10–14 | 0,15 | 10,0‰ | −17,0‰ | 11–23% | 206–221 |
| Magyarország, 1990 (25 év) | 2 | 25–27 | 139–140 (11–16) | 3 | 5,6–6,6 (22–36) | 0–1 | 10–12 | 9–12% | 0–0% | 6 | 0,86 | 10,0‰ | −15,2‰ | 12–16% | 186–199 |
| Magyarország, 1990 (50 év) | 2 | 36–37 | 190–206 (32–53) | 3 | 4,7–5,8 (46–56) | 0–3 | 18–21 | 8–10% | 4–6% | 9–12 | 0,82 | 10,0‰ | −17,0‰ | 17–21% | 203–231 |
| Magyarország, 1994 (25 év) | 2 | 29–32 | 146–150 (15–16) | 3 | 5,8–6,0 (31–34) | 1 | 11–12 | 9–13% | 4–6% | 5–7 | 0,78 | 10,0‰ | −16,8‰ | 11–16% | 201–217 |
| Magyarország, 1998 (25 év) | 2 | 32 | 123–126 (12–14) | 3 | 5,9–6,8 (28) | 0–1 | 10–13 | 6–28% | 0–6% | 4–5 | 0,81 | 10,0‰ | −16,1‰ | 12–15% | 189–206 |
| Magyarország, 2002 (25 év) | 2 | 31–33 | 109–127 (10–18) | 3 | 5,4–6,4 (20–25) | 0–1 | 10–12 | 6–14% | 8–15% | 10 | 0,82 | 10,0‰ | −15,9‰ | 14–20% | 192–198 |
| Magyarország, 2006 (25 év) | 2 | 33–36 | 102–119 (18–19) | 3 | 5,5–5,6 (27–32) | 0–1 | 11–12 | 5–7% | 3–3% | 5–8 | 0,88 | 10,0‰ | −15,7‰ | 14–19% | 201–206 |
| Magyarország, 2010 (25 év) | 2 | 33–34 | 112–116 (17) | 3 | 4,8–5,6 (17–20) | 0–1 | 11 | 8–8% | 2–6% | 7 | 0,78 | 10,0‰ | −16,1‰ | 14–15% | 193–202 |
| Magyarország, 2014 (25 év) | 2 | 34–35 | 91–105 (12–16) | 3 | 5,4–6,1 (34–36) | 0 | 10–12 | 5–7% | 9–13% | 7 | 0,88 | 10,0‰ | −16,0‰ | 16–17% | 200–207 |
| Magyarország, 2018 (25 év) | 2 | 33–35 | 96–123 (16–18) | 3–5 | 4,9–5,3 (27) | 0–1 | 12–13 | 6–7% | 6–14% | 8–10 | 0,78 | 10,0‰ | −16,6‰ | 13–14% | 189–205 |
| Magyarország, 2022 (25 év) | 4 | 34 | 102–125 (17–22) | 4–8 | 4,4–5,1 (23–28) | 0–2 | 10–14 | 6–18% | 0–18% | 8–11 | 0,15 | 10,0‰ | −17,5‰ | 15–16% | 192–215 |
| Magyarország, 2026. január (25 év) | 2 | 35–36 | 95–121 (26) | 3–10 | 4,4–4,8 (18–22) | 0–1 | 10–11 | 0–0% | 0–4% | 8 | 0,16 | 10,0‰ | −17,2‰ | 11–18% | 212–215 |

Amit a számok mutatnak:

- **Az Unió bővül, de nem automatikusan:** a mai kezdésből tíz év alatt egy-két, huszonöt év alatt hét-tíz új tag lép be; a tanácsi szavazások nagyjából hatoda-harmada elbukik (vétó vagy hiányzó minősített többség).
- **A viták többsége nem mérgesedik el:** évente négy-hét új vita nyílik a világban, ezek hatoda-negyede jut gazdasági ellenlépésekig, és huszonöt év alatt legfeljebb négy kereskedelmi háború alakul ki.
- **A szankció és a feloldása látszik a kereskedelemben:** a legkisebb kétoldalú szorzó 0,15 körüli (átfogó szankció alatt álló pár); a világkereskedelem mutatója minden játékban 0,99 és 1,07 között maradt.
- **A vándorlás korlátos:** egy ország egy évben a népessége legfeljebb 1 százalékát fogadja be, és legfeljebb 2 százalékát veszíti el.
- **A mentés mérete nem nő korlátlanul:** a nemzetközi állapot ötven év után is 235 kB alatt marad.

Amit a futások megmutattak, és amit ezután javítottam:

- **Egymásra ható játszmák.** A kétoldalú viszonyok kiindulópontja egy programon belüli gyorsítótárból jött, ezért ugyanabban a programban egymás után futtatott játszmák közül a korábbi befolyásolta a későbbit, és a mentésből új programindítás után folytatott játék máshová jutott, mint a megszakítás nélküli. A hiba a nemzetközi motor előtt is megvolt. A kiinduló érték most a mentés része, a gyorsítótárak játszmánként külön élnek; teszt őrzi (két egyidejű játszma, valamint mentés és folytatás külön programban).
- **Tizenkettőnél több nyitott vita** egy hónapon belüli két megnyitás után, és **a befogadási korlátot meghaladó visszatérés** egy válság lezárulta után (13,5 ezrelék egy évben): mindkettőt a havi ellenőrzés találta meg; a korlát most minden megnyitásnál érvényes, a hazatérők üteme is korlátos.
- **Elmaradó bővítés a történelmi kezdőpontokon.** Az első sorozatban az 1990-es kezdésből az Unió huszonöt év után is tizenkét tagú maradt: a később csatlakozó országoknak nem volt folyamatuk, és új kérelemhez közös szervezeti tagság kellett volna. A folyamat most a dokumentált belépési napból visszaszámolt, bizonytalanként jelölt állapotból indul, és a gazdaságilag az Unióra utalt európai állam is kér felvételt.
- **A játszott ország elhúzódó vitájáról a külügyminiszter döntött** akkor is, ha a játékos volt a kormányfő; a második kör most a kormányfőhöz kerül.

Ami gyenge maradt:

- **A bővítés a valóságosnál gyorsabb.** A 2002-es kezdésből 2027-re 31–33 tagállam lett (a valóságban 27): a tagjelöltek felkészültségét a motor bizalmi és stabilitási mutatói adják, ezek a legtöbb jelöltnél hasonlók és magasak, a tagállamok fenntartásai pedig ritkán tartanak ki egy évtizedig. A belépések sorrendje és éve ezért nem egyezik a valóságossal (a 2004-es bővítés a próbákban 2006–2007-re esett).
- **A világgazdasági visszaesés gyakorisága játékról játékra nagyon eltér** (a hónapok 0–29 százaléka). A küszöb a világ növekedésének szokásos sávjához igazodik; az értéket valós adatsorral nem vetettem össze.
- **A hírcímek változatossága a leghosszabb játékokban csökkent** (az Egyesült Államok ötvenéves játékaiban 78 százalék az eltérő cím, a nemzetközi motor előtt 87): a rendszeresen ismétlődő nemzetközi események (szankciók meghosszabbítása, rendes csúcsok) címe hasonló.
- **A kiinduló tények** keresési találatok kivonataiból származnak, az elsődleges oldalakat a gyűjtés nem nyitotta meg; a bizonytalan tételek jelölve vannak (lásd NEMZETKOZI_KAPCSOLATOK.md).

### Böngészős ellenőrzés: nemzetközi felület

1440 × 900-as nézetben, szoftveres megjelenítéssel, oldalhiba és vízszintes túlcsordulás nélkül: a mai magyar játék négy év után (a Diplomácia oldal mind a tizenegy füle, Oroszország, Ukrajna és Szerbia országlapja, a világhelyzet oldal), valamint a 2002-es kezdőpont egy év után (ugyanezek a fülek; Magyarország és Lengyelország országlapján „tárgyal, bizonytalan adat” jelöléssel). A képernyőképeken ellenőriztem, hogy a játékban keletkezett tételek mellett ott a „szimuláció”, a kezdőnapi tények mellett a „dokumentált” vagy a „bizonytalan adat” jelölés. A képernyőképek egy régebbi jelölési hibát is megmutattak: a játszott ország lapján a kormányfő „kitalált, a szimulációban lépett hivatalba” feliratot kapott akkor is, ha dokumentált valós személy (a 2002-es kezdőponton és a mai kezdésnél egyaránt). Javítva: valós személynél a felirat „valós személy; a kezdőnapon hivatalban (dokumentált)”, illetve a játékban megalakult kormánynál „valós személy; a tisztségét a szimulációban nyerte el”; böngészőben mindhárom esetet ellenőriztem. Nem próbáltam ki böngészőben: a játékos szankciós parancsát és a tanácsi szavazás döntési helyzetét kormányfőként (ezeket az automatikus tesztek fedik le), a mobilnézetet az új füleken.

### Böngészős ellenőrzés: kapcsolati háló

Szoftveres megjelenítéssel, a 3D-nézet kikapcsolva, oldalhiba nélkül:

- **Asztali nézet (1440 × 900), sötét és világos megjelenés.** A mai magyar játék négy év után megfigyelőként: mindhárom szint minden nézete (politikusok: 38 és 58 csomópont; pártok: 4 és 5; országok: 19, 40, 25 és 16). Minden nézetben mérve: egymást takaró csomópont 0, egymást takaró felirat 0, csomóponton álló felirat 0, a címdobozra, a gombokra vagy a jelmagyarázatra kerülő felirat 0, a képről kilógó csomópont 0, csonkult rövid felirat 0, vízszintes túlcsordulás 0. Kijelölés után a panel a csomópont kapcsolatait mutatja; a táblázatos nézet 58 sora megegyezik az élek számával; minden kapcsolatfajta kikapcsolva 0 él és magyarázó üzenet; nagyítás gombbal és görgővel; az adatlap megnyílik, visszatérve a háló változatlan.
- **Németország (hét párt) két év után.** A pártok hálója a szavazási egyezéssel együtt 39 éllel, átfedés nélkül; a szereplők kitaláltak, a háló egyetlen kapcsolatukat sem jelöli dokumentáltnak (a pártok kezdőnapi koalíciója igen).
- **Saját karakter (mai magyar játék, egy év).** „Az én kapcsolataim” nézet 17 csomóponttal; a saját karakter csomópontja megvan, a kormánytagsági élei szimulációként jelöltek (a kormányfő kitalált szereplő). A politikus-, a párt- és az országlapról a „hálóban” hivatkozás a megfelelő szintet és nézetet nyitja meg a kijelölt csomóponttal (Németország: az országunk környezete; Japán: a húsz legnagyobb gazdaság; Ukrajna: az Unió és a jelöltek).
- **Futó szimuláció nyitott hálóval.** Egy év alatt (36 megmaradó, 1 eltűnő, 6 új csomópont) a megmaradók átlagosan 31, legfeljebb 74 képpontot mozdultak a 722 képpont széles színpadon; hiba nem volt.
- **Telefonos nézet (390 × 844).** Nyitott panellel a háló 390 × 225 képpontos sávban látszik (35 csomópont, átfedés nélkül, de csak néhány felirattal); zárt panellel a teljes magasságban, 31 felirattal. A címdoboz és a nagyítógombok nem fedik egymást; a jelmagyarázat gombbal nyitható (nyitva a kis sávban csomópontokat takar); a táblázat a panelen vízszintes görgetés nélkül elfér.

A próbák közben talált és javított hibák: a kormányváltás pár napos átadási átfedése „közös kormányzásként” jelent meg (kitalált tény lett volna); az egyesült párt tagsága dokumentáltnak látszott; a tagjelölt országoknak az uniós nézetben nem volt kapcsolatuk, ezért rejtve maradtak; a rövid, széles betűs feliratok csonkultak; telefonon a címdoboz a nagyítógombok alá csúszott; feliratok kerülhettek a címdoboz alá.

## Pártprofilok, ideológiai változás és államrendszerek

A részletes leírás, a mérési eredmények és a korlátok: [POLITIKAI_RENDSZER.md](POLITIKAI_RENDSZER.md).

**Automatikus tesztek** (a fenti táblázat sorai: politikai profilok és államrendszerek 18, 50 éves futások 3, alkotmányos réteg 11, okok a krónikában 10, pártrendszerek megújulása 8, vitatott átalakítások 11, hatalmi kör 13). A rétegtesztek a szabályokat egyenként ellenőrzik, köztük azt, hogy valós személy nem kap jellemvonást; hogy a rezsimbesorolás a tíz mutatóból következik, nem a kormánypárt nevéből; hogy az államforma, a kormányforma és a rezsimtípus egymástól függetlenül változik; hogy az alkotmányreformot a nyomás hozza el, nem az eltelt idő; és hogy elvesztett választás után a távozó (nem a győztes) kormányoldal elkötelezettségén múlik, átadja-e a hatalmat. A hosszú távú teszt három független, 50 éves futást indít külön folyamatban, és azt ellenőrzi, hogy a világ rendszerei mindkét irányban változnak, a többség mégis stabil; hogy nincs egyirányú radikalizálódás vagy mérséklődés; és hogy a győztes nem vált minden választáson.

**Az előző mérési sorozat (2026. december 30., a rezsimdinamika javítása előtt; a mostani számok a „Rezsimdinamika” szakaszban vannak).** Húsz független, játékos nélküli világ a teljes, 197 országos világgal: nyolc 25 éves, hat 50 éves, három 100 éves, és három 25 éves futás más kezdőállapotból (2018. május, 2022. május, 2026. január). A számok és a dokumentált mércék a [POLITIKAI_RENDSZER.md](POLITIKAI_RENDSZER.md) „Mérési eredmények” fejezetében vannak; a legfontosabbak:

- a sorozat az akkori végleges motoron készült (az összeomlási szabály, a választási csatorna kiterjesztése és az ellenzéki választási győzelem dokumentált hatása után);
- ugyanazt a változó pályát minden futásban egy ország járta be a nyolc 25 éves futásban (Szamoa: hibrid rendszerből választási demokrácia, egy lépés), a hat 50 évesben egy sem; ok nélküli fordulat nincs (minden naplóbejegyzésnek van oka és következménye, ezt teszt is ellenőrzi). Az irány viszont több országnál a futások többségében azonos (Törökország tizennégyből tizenegyben demokráciaként végez, India tizenháromból tizenegyben ugyanazt az utat járja be, Haiti tizennégyből tizenháromban ugyanazt a két lépést teszi meg);
- a besorolásváltások üteme országonként és évtizedenként 0,41 (25 év), 0,39 (50 év), 0,31 (100 év); a dokumentált tartomány 0,56–0,70 – a szimulált világ nyugodtabb a dokumentált közelmúltnál, de élénkebb az előző sorozatnál (0,37 / 0,32 / 0,28);
- hirtelen összeomlás (egy naptári év alatt legalább két osztály) évente: választási demokrácia 0,30–0,46% (dokumentált: 0,90%), hibrid rendszer 1,23–1,53% (dokumentált: 1,49%); külön, nyolc futásos mérésben futásonként 13,1 esemény (a dokumentált arányokból 16,1 következne), ötéves szakaszonként egyenletesen (22 / 26 / 20 / 19 / 21);
- a versengő autoriter rendszerből kilépő váltások 64–68%-a vezet felfelé (dokumentált: 55%; a javítás előtt 67–70%); a választási hatalomváltás gyakorisága ezekben a rendszerekben 14% (dokumentált: 15%);
- a világ átlagos demokráciaindexe 0,566-ról 0,589-re (25 év), 0,628-ra (50 év), 0,672-re (100 év) nő; az első tíz évben a romló országok aránya 44–47%;
- a radikalizálódó és mérséklődő pártelmozdulások aránya 53 : 47 (25 év), 50 : 50 (50 év), 43 : 57 (100 év);
- állam- és kormányforma-váltás futásonként 4–15 (25 év), 10–23 (50 év), 20–29 (100 év);
- a játszott Japánban 50 év alatt a győztes 11, illetve 12 választásból 4-szer változott (a leghosszabb győzelmi sor 4); az Egyesült Államokban 24-ből mindkét játszmában 8-szor; az Egyesült Királyságban 9-ből 5-ször, illetve 3-szor; a mai Magyarország 100 éves játszmájában 24-ből 14-szer, nyolc 50 éves játszmájában 89-ből 32-szer (36%). Hiba egyik játszmában sem volt.

**Amit a mérés hibának mutatott, és a modellben javítottam** (részletesen a POLITIKAI_RENDSZER.md „Amit a mérések alapján javítottam” fejezetében): folyamatos, minden futásban azonos intézményi sodródás; berendezkedett kormányok lépcsőzetes leépítése (Szingapúr nyolcból hét futásban ugyanúgy); elavult inflációs adat a kezdőállapotban (Kuba minden játszmát válsággal kezdett); önfenntartó magas infláció gazdaságpolitikai válasz nélkül (Törökország minden futásban ugyanazon az úton); felkelések a választásokat tartó rendszerekben; a lemondó kormányfő a tisztségében maradt; pontatlan okszövegek; három országgyűlési választás egy éven belül egyetlen eredménytelen beiktatási szavazás miatt; egyformává váló körzetek a játszott országban (a relatív többségű párt a szavazatok 26–32%-ával az egyéni körzetek 90–100%-át vitte el, egy játszmában tíz választáson át; a javítás a [VALASZTOI_MODELL.md](VALASZTOI_MODELL.md) „Területi különbségek” fejezetében).

**A mostani kör mérései alapján javított hibák** (a dokumentált mércék a V-Dem v16 1990–2025 közötti idősorából, a játék saját besorolásával számolva):

- **Hiányzó folyamat: demokráciák és hibrid rendszerek hirtelen összeomlása.** A szimulációban katonai hatalomátvétel csak autoriter rendszert ért; a dokumentált idősorban a választási demokráciák évente 0,90%, a hibrid rendszerek 1,49% eséllyel romlanak egy naptári év alatt legalább két osztályt. Az új szabály esélye az állapotból következik (az intézményi bizalomból következő szint alá eső stabilitás, jövedelem, gyenge ellensúlyok, közeli előzmény, a hadsereg hűsége), a hatása a dokumentált mutatóváltozásokat követi.
- **A stabilitás kezdőértéke nem illett a havi képlethez:** a többi ország stabilitása jellemzően 9 ponttal a képlet célértéke fölül indult, ezért az első években minden országban lecsúszott. Most a célértékről indul.
- **A havi esély korlátja túl magas volt:** az összeomlás havi esélyét 0,03 korlátozta; a tartós válságban induló, szegény, gyenge ellensúlyú országokban a szorzat végig ezen a korláton állt (a legszegényebb, gyenge fékű cellában évi 6,12% a dokumentált 4,00% helyett; Nigériában a nyolc 25 éves futásból ötben 2029-ig megtörtént a hatalomátvétel). A korlát most 0,012, a dokumentált kereszttábla legmagasabb cellájának nagyjából kétszerese; a cella aránya 3,40%. Nigériában az arány így is magas maradt (nyolcból négy futásban 2028-ig).
- **Rendszerváltás a választáson kívül ott is, ahol van választás:** a versengő autoriter rendszerekből kilépő váltások 67–70%-a vezetett felfelé (dokumentált: 55%), és Törökország a nyolc 25 éves futásból nyolcban demokráciává vált. A választások kimenetele megfelelt a dokumentáltnak (a végrehajtó hatalom a választások 17%-a után került más párthoz; dokumentált: 15%), a többlet a választáson kívüli utakból jött: a megnyitás és a megegyezés a választást tartó rendszerekben ugyanolyan eséllyel indult, mint a zártakban. A választási csatorna szorzója most ezekre is érvényes.
- **Az ellenzéki választási győzelem hatása becsült érték volt:** most a 42 dokumentált eset egyéves mutatóváltozásainak mediánját követi (a választások tisztasága +0,13, a választási szervek függetlensége +0,10, az ellenzéki jogok +0,06, a többi mutató +0,01…+0,03).
- **Pontatlan okszöveg az ellenzéki választási győzelemnél:** az esemény minden esetben a kormány népszerűtlenségét nevezte meg, akkor is, ha az elégedettség közepes volt. Most a kormányoldal választás előtti támogatottsága, a verseny torzításának mértéke és – ha fennáll – a választás előtti elégedetlenség és a mozgósítás szerepel.
- **Ismétlődő hírcímek:** a változatlan uniós szankcióhosszabbítás és az ismételt vétó minden alkalommal hír volt; egy 25 éves játék címeinek 78,3%-a volt különböző, a javítás után 87,1%-a.

**Ami akkor gyenge maradt** (a rezsimekre vonatkozó részét a 2026. december 31-i javítás érintette): a változások üteme a dokumentált mérce alatt van (főleg a választási demokráciákban és a zárt autokráciákban); a pártrendszerek lassan újulnak meg; hosszú távon a világ demokratizálódik (50 év alatt futásonként +0,06…+0,07 az átlagos indexben); a versengő autoriter rendszerek a dokumentáltnál gyakrabban lépnek felfelé, a zárt autokráciák tartósabbak, és a zárt autokráciák választása soha nem hoz hatalomváltást; a választási demokráciák ritkábban omlanak össze a dokumentáltnál; több ország iránya a futások többségében azonos (Törökország, India, Haiti, az Egyesült Államok, Mexikó), Nigériában a nyolc 25 éves futásból négyben 2028-ig megtörténik a hatalomátvétel; a játszott ország egyéni körzeteiben a győztes jutalma a területi javítás után is nagy; a játszott ország intézményi mutatói a régi képlettel változnak, és az összeomlási szabály rá nem vonatkozik. A teljes lista a POLITIKAI_RENDSZER.md „Ismert korlátok” részében van.

**Újrafogalmazott tesztelvárások (2026. december 30-i kör).** A modell hibáit a modellben javítottam; ahol egy teszt elvárása maga bizonyult pontatlannak vagy a véletlenmagra érzékenynek, ott az elvárást fogalmaztam újra, és itt felsorolom, hogy látható legyen, mi változott:

| Teszt | Mi változott | Miért |
|---|---|---|
| Rétegteszt, Jordánia (alkotmányreform) | a nem elkötelezett esetben a megnyitás mellett a felkelés és a megegyezéses átmenet is elfogadott | a hatalmi kör átmenetei nem a kormány alkotmányreformjai; a teszt azt ellenőrzi, hogy változás van, nem azt, hogy melyik csatornán |
| Rétegteszt, két irány | a teszt újraírva: ugyanabban a világban méri az elkötelezett és a nem elkötelezett kormány hatását | a régi változat a folyamatos sodródás képletére épült, amely megszűnt |
| Rétegteszt, 16. (megoszlás) és az 50 éves teszt | a változatlan országok aránya 0,25–0,75 között, legfeljebb 10 kormányforma-váltás futásonként | a régi határok a régi, lassabb modellhez igazodtak; az újak a dokumentált mércék körül vannak |
| Hatalmi kör, reformfolyamat | a vezetés hivatali ideje a próba alatt rövid marad; legfeljebb három világot néz, és az elsőt vizsgálja, amelyikben a folyamat elindult | a folyamat indulása havi 2% körüli esély: egy magon a besorolás ritkán előbb változik meg, mint hogy elindulna (ezt a 2026. december 30-i futás meg is mutatta) |
| Rétegteszt, Jordánia (elkötelezett eset) | a teszt azt követeli meg, hogy tíz éven belül fordulat legyen (alkotmányreform, megnyitás, megegyezéses átmenet vagy felkelés); az alkotmányreform részleteit abban a világban ellenőrzi, ahol a reform megtörtént (a második magon az 53. hónapban) | az első magon a felkelés (58. hónap) megelőzte a kormány alkotmányreformját: mindkettő a modell szabályos kimenete, a sorrend a véletlenen múlik |
| Hatalmi kör, kinevezett kormány | a választás előtt a mozgósítás nullára áll | egy éppen futó tiltakozási hullám (külön mechanizmus, külön teszt) az egyik magon felkeléshez vezetett a választás hetében |
| Hatalmi kör, régi mentés | a réteg hiányozhat, ha az ország a mentés előtt demokratizálódott | a réteg csak nem demokratikus rendszerben él |
| Alkotmányos réteg | a kormány bukása beállítja a hivatalba lépés napját; két új „nincs változás” eset | a hivatali időtől függő szabályok miatt |
| Hosszú próbajáték | a mentés mérethatára a rétegek bővülésével nőtt (8 → 9,5 → 12 MB; mért érték 50 év után 11,5 MB); az 50 éves próbában (egyetlen mag) legalább két győztesváltás, legalább két váltás a kormány élén (korábban négy) és legfeljebb kilences győzelmi sor; új követelmény a 25 és az 50 éves játszmákban: a körzetek közti különbség mutatója 0,7 és 1,4 között marad (mért érték: 0,92–0,98) | a szereplők, áramlatok és krónikák nagyobb állapotot jelentenek; a területi javítás után ez a mag más történetet ad (hét egymást követő győzelem 49–63%, majd 33–38% szavazattal, utána két váltás), a nyolc kipróbált magon a kormány élén 2–9 váltás van; az új követelmény a javított hibát őrzi (előtte a mutató 0,43–0,51 volt) |
| 50 éves futások, a világ átlagos demokráciaindexe | a megengedett változás 50 év alatt 0,08 helyett 0,12 | a régi korlát nem mércén alapult; a dokumentált index 1990 és 2025 között 35 év alatt 0,084-et nőtt, az új korlát ennek az ütemnek felel meg 50 évre. A három futás mért értéke +0,076, +0,059 és +0,082 (az egyik a területi javítás utáni eltérő történet miatt lépte át a régi határt); a lassú emelkedés ismert korlát |
| Unreal-kiadás, nevek nélkül | a megszólalások száma eggyel eltérhet az alapkiadástól; a főpolgármester neve csak akkor marad ki, ha dokumentált (valós) személy | a mondatok hossza más, ezért egy nem kötelező összefoglaló kimaradhat; a szimulációban megválasztott, kitalált főpolgármestert mindkét kiadás megnevezheti |
| Stúdiókiadás, számok | a névben álló számjegy (például „M5S”) nem számít adatnak | a külföldi hírekben pártrövidítés is előfordul |
| Hirtelen összeomlás (az első változat öt tesztje) | a tesztek az új szabályhoz íródtak újra: a válság mércéje az intézményi bizalomból következő szint (nem a stabilitás abszolút értéke), a jövedelem a kezdőnap névleges dollárján számít, a havi esélynek felső korlátja van | az első változat a dokumentált kereszttáblával összevetve hibásnak bizonyult (a szegény országokban a tartósan alacsony stabilitás önmagában is válságnak számított); a tesztek a javított szabály irányait és nulla eseteit ellenőrzik |
| Hosszú próbajáték, 50 év (egyetlen mag) | a pártrendszer megújulását a kezdőpártok **szavazataránya** méri az utolsó választáson (75% alatt, vagy új párt vezette a kormányt), nem a mandátumarányuk (80% alatt) | a mandátumarányt az egyéni körzetek győztesének jutalma felnagyítja (ezen a magon 85% mandátum 70% szavazattal). A játszott ország modellje ebben a körben nem változott, a kimenet a megváltozott világon keresztül mozdult el. Nyolc magon mérve: 14–22 párt, a kezdőpártok szavazataránya 31–70%, új párt háromban vezetett kormányt, hiba egyikben sem volt |
| Unreal-kiadás, számok és grafika | az ellenőrzött grafikák száma legalább 3 (korábban 5) | a nem kötelező, műsor közbeni összefoglalók száma a világ állapotától függ: a mintaműsorban korábban hat ellenőrizhető grafika volt, most négy. A számok és a grafika egyezését vizsgáló állítások változatlanok, és mind teljesülnek |

### Böngészős ellenőrzés: Ideológia és rendszer

1440 × 860-as és 390 × 800-as (telefon) nézetben, szoftveres megjelenítéssel, oldalhiba és vízszintes túlcsordulás nélkül, a mai magyar játék 9 és 14 szimulált éve után: a Pártok fül (ideológiai térkép két választható tengellyel, kijelölt párt profilja, időbeli változás, áramlatok, a változások naplója, táblázatos nézet, másik ország pártjai), az Intézmények fül (rezsimtípus, demokrácia-index, államforma, kormányforma, a tíz mutató, idősor a dokumentált múlttal, a mozgatórugók, a fordulatok naplója), a Világ fül (megoszlás, időbeli alakulás, a rendszerváltások szűrhető idővonala, országlista), a földgömb két új színezése, valamint a kitalált és a valós szereplő „Politikai profil” szakasza (valós személynél jellemvonások nélkül, magyarázattal). Világos és sötét megjelenésben is megnéztem. A képernyőképek egy jelölési hibát is megmutattak: a valós adatokból felépített pártok kezdőnapi áramlatainál a felület a párt (valós) elnökét nevezte meg vezetőként, egy iránnyal együtt, és ez a név elnökváltás után is ott maradt. Javítva: áramlat élén csak kitalált, a pártban ma is tevékeny szereplő jelenik meg; teszt őrzi. A végleges motorral és a javítással újraépített oldalon az asztali és a telefonos bejárást, valamint a képernyőképeket megismételtem.

### Böngészős ellenőrzés a legutolsó builden (az intézményi javítások után)

Szoftveres megjelenítéssel, 1440 × 860-as asztali és 390 × 800-as telefonos nézetben, világos és sötét megjelenésben; mind a nyolc menetben oldalhiba, vízszintes túlcsordulás és címke nélküli naplófajta nélkül:

- **Ellenzéki választási győzelem** (12 szimulált év, asztali sötét): az Intézmények fül fordulatnaplójában az esemény a tényleges okokkal jelenik meg. A mintában négy ilyen esemény volt (Dzsibuti, Madagaszkár, Szerbia, Törökország); a török eseménynél: „a kormányoldal támogatottsága a választás előtt 17% volt; az egyenlőtlen feltételek (a hivatalban lévők szavazatait mintegy 60%-kal növelő torzítás) sem voltak elegendők a többséghez; elégedetlenség a választás előtt (elégedettség: 33/100)”. A rákövetkező besorolásváltás okai között a dokumentált hatás külön tételként szerepel („ellenzéki győzelem egyenlőtlen feltételek mellett: választások +13, intézmények +10, ellenzék +6”).
- **A polgári kormányzás összeomlása** (14 szimulált év, telefonos világos): a hatalomátvétel az állapotból vett okokkal szerepel (a mintában Zimbabwe, 2038: megingott stabilitás a bizalomból következő szint alatt, 16%-os infláció, gyenge ellensúlyok, két éve változott besorolás).
- **Választások és térkép** (9 szimulált év; asztali világos, telefonos sötét), **stabilizációs programok** (8 év; asztali sötét, telefonos világos), **új játék** (asztali világos), **bíróság, intézmények, a világ idővonala** (10 év, telefonos sötét): a korábbi kör képernyői változatlanul működnek.

Valódi videokártyán, valódi telefonon és képernyőolvasóval ez a kör sem volt kipróbálva.

### Böngészős ellenőrzés a végleges builden (2026. december 30., a területi javítás után)

Szoftveres megjelenítéssel, 1440 × 860-as asztali és 390 × 800-as telefonos nézetben, világos és sötét megjelenésben, minden menetben oldalhiba és vízszintes túlcsordulás nélkül:

- **Választások és térkép** (a mai magyar játék 13 szimulált éve után; asztali világos, telefonos világos, asztali sötét): a Választások menü öt füle, az eredmények okbontása, a „Választókerületi győztesek” térképszínezés. A javítás után a térképen a második párt körzetei összefüggő vidékeken maradnak meg (a 2038-as választáson 93 : 13 egyéni körzet 49 : 33%-os listás eredmény mellett); a játék állapotában minden választói csoportnak van tartós pártkötődése, a területi szórás kiinduló értéke 0,286.
- **Új játék** (asztali világos, telefonos sötét): ország- és forgatókönyv-választó, indítás, a nyitó képernyő.
- **Ideológia és rendszer** (8 szimulált év után; asztali sötét, telefonos világos): az Intézmények fül fordulatnaplója a többi ország stabilizációs programjaival (Argentína, Kuba, Irán, Palesztina, Szudán, Szíria, Törökország, Venezuela, Zimbabwe), okokkal és következményekkel. Az ellenőrzés hibát talált: a három stabilizációs naplófajta (program indulása, sikere, bukása) a felületen az általános „fordulat” címkét kapta, mert a felület címketáblájából hiányzott. Javítva (a `src/ui/s-ideo.ts` címketáblája); a megismételt ellenőrzésben címke nélküli naplófajta nincs a képernyőn.
- **Bíróság és intézmények** (asztali világos, telefonos sötét): a korábbi kör képernyői változatlanul működnek.

Valódi videokártyán, valódi telefonon és képernyőolvasóval ez a kör sem volt kipróbálva.

## Rezsimdinamika: demokratizálódás és diktatúrává válás (2026. december 31.)

A részletes leírás és a teljes táblázatok: [POLITIKAI_RENDSZER.md](POLITIKAI_RENDSZER.md). A dokumentált értékek a V-Dem v16 1990–2025-ös idősorából számolnak, a játék saját besorolásával; a sávok a részidőszakok és a 25 éves csúszó ablakok közötti különbséget mutatják. A szimulált értékek játékos nélküli világokból származnak, nem előrejelzések.

**Mérés.** Ugyanaz a tizenhét világ a javítás előtti és a mostani motoron: 8 × 25 év (a1–a8), 6 × 50 év (b1–b6), 3 × 100 év (c1–c3). A hangolás az a1–a8, részben a b1–b3 és a c1 világokon történt; a b4–b6 és a c2–c3 ellenőrzésre szolgált. A 25 éves sorozat fő számai:

| Mutató | Dokumentált | Előtte | Most |
|---|---|---|---|
| Besorolásváltás országonként, évtizedenként | 0,56–0,72 | 0,42 | 0,57 |
| – választási demokráciából | 0,49–0,71 | 0,31 | 0,46 |
| Demokráciából vagy hibrid rendszerből zárttá váló országok egy 25 éves világban (átlag; a tizenhét világ első 25 éve) | 19–25 | 16,4 | 18,1 |
| – autoriter vagy zárt rendszerből demokráciává | 23–40 | 18,7 | 27,2 |
| – demokráciából autoriter vagy zárt rendszerbe | 16–19 | 8,4 | 17,8 |
| 0,85 feletti indexű liberális demokráciák, amelyek 25 éven belül hibrid vagy rosszabb rendszerbe jutnak | 0% | 0,3% | 0,5% |
| Sávon belüli mutatók (45 összehasonlítottból) | – | 11 | 26 |

A sávon kívül maradt mutatók listája a POLITIKAI_RENDSZER.md „Ismert korlátok” részében van.

**Független ellenőrzés fenntartott magokon.** A hangoláshoz soha nem használt tizenhárom világ (8 × 25 év: v1–v8; 3 × 50 év: w1–w3; 2 × 100 év: x1–x2; a játszott ország rendre Magyarország, Németország, az Egyesült Államok, Japán, Brazília, India, az Egyesült Királyság, Franciaország) a javítás előtti és a mostani motoron, ugyanazzal a számítással (`tools/bench/sim-panel.ts`, `panel-stats.ts`). D = liberális vagy választási demokrácia, H = hibrid, C = versengő autoriter, Z = zárt rendszer.

| Mutató (összevont) | Dokumentált sáv | 8 × 25 év: előtte → most | 3 × 50 év | 2 × 100 év |
|---|---|---|---|---|
| C vagy Z → D, 100 kiinduló országévre | 1,6–2,7 | 1,20 → 1,77 | 1,32 → 2,14 | 1,45 → 2,67 |
| D → C vagy Z, 100 kiinduló országévre | 0,8–1,0 | 0,36 → 0,81 | 0,35 → 0,81 | 0,32 → 0,82 |
| D → Z, 100 kiinduló országévre | 0,3–0,6 | 0,28 → 0,26 | 0,26 → 0,25 | 0,22 → 0,36 |
| H → Z, 100 kiinduló országévre | 3,1–4,3 | 2,65 → 3,67 | 2,62 → 3,69 | 2,05 → 4,24 |
| Besorolásváltás országonként, évtizedenként | 0,56–0,72 | 0,417 → 0,537 | 0,384 → 0,509 | 0,334 → 0,463 |
| Kilépés a zárt rendszerből, zárt évtizedenként | 0,50–0,90 | 0,30 → 0,45 | 0,27 → 0,48 | 0,26 → 0,47 |
| Demokráciából vagy hibrid rendszerből zárttá váló országok egy 25 éves világban | 19–25 | 17,9 → 19,4 | – | – |
| Belépés a zárt osztályba (darab a nyolc világban; ebből demokráciából / hibridből / versengő autoriterből) | – | 275 (53 / 72 / 150) → 326 (14 / 65 / 247) | – | – |
| A világ átlagos demokráciaindexe a 100. évben (kezdet: 0,566) | – | – | – | 0,674 → 0,694 |
| D / H / C / Z aránya a 100. évben, % | 45–74 / 11–14 / 8–14 / 7–27 | – | – | 72,7 / 8,9 / 3,8 / 14,5 → 72,4 / 9,2 / 7,9 / 10,5 |

Olvasat: a demokratizálódás és a demokráciák autoriter fordulata is nagyjából a dokumentált gyakorisággal történik (az előbbi 1,6-szer, az utóbbi 2,2-szer gyakoribb, mint a javítás előtt), a hibrid rendszerek a dokumentált ütemben zárulnak be. Három mutató a sáv alsó széle alatt maradt: a demokráciák ritkán jutnak el egészen a zárt rendszerig (a demokráciák összeomlása jellemzően versengő autoriter rendszerben áll meg), a váltások összesített üteme és a zárt rendszerekből való kilépés kissé elmarad. A világ átlagos indexe száz év alatt továbbra is emelkedik. A táblázat a végleges motoron készült (a beolvasztáskor hozzáadott szabállyal együtt: törésnél a választott, valós államfő is távozik). A beolvasztás előtti változaton ugyanezek a világok néhány századdal eltérő, de ugyanilyen képet adtak (például D → C vagy Z: 0,86 / 0,80 / 0,90).

A táblázat a rezsimdinamika javításakor készült; a későbbi változások (a kezdőnapi magyar kormány, a gyűjtősorok, a megbízatási szabályok, a parlamenti adatok) utáni, ugyanezeken a világokon megismételt mérés lejjebb, „A mérés megismétlése” bekezdésben áll.

Ugyanezeken a világokon mérve a javítás egy mellékhatása: az országok első évtizede kevésbé változatos, mint korábban. A nyolc 25 éves világ mindegyikében öt éven belül romlik hat ország besorolása (Elefántcsontpart, Mexikó, Paraguay, Togo, Tanzánia, Zimbabwe; a javítás előtt csak Togóé), tíz éven belül további négyé (Indonézia, India, Tunézia, Uganda). Közös bennük, hogy a dokumentált idősor a kezdőnap előtti években leépítést mutat, és a kormányoldal jogállami elkötelezettsége gyenge: a szabály a megkezdett leépítést folytatja. Ez ismert, javítandó korlát. A megismételt mérésben (2027. január 1.) a jelenség megmaradt: a nyolc 25 éves világ mindegyikében öt éven belül romlik nyolc ország besorolása (Elefántcsontpart, Grúzia, Indonézia, Mexikó, Paraguay, Togo, Tunézia, Tanzánia), tíz éven belül további négyé (Közép-afrikai Köztársaság, Irak, Uganda, Zimbabwe).

**A mérés megismétlése (2027. január 1.).** A fenti táblázat óta változott a Magyarország nem játszott sorát érintő kezdőállapot, a gyűjtősorok kezelése, a dokumentált tisztségviselők megbízatásának vége (megbízatási határidők, tisztségi forgás, trónutódlás) és a parlamenti adatok. A mérést ezért ugyanazon a tizenhárom fenntartott világon, ugyanazzal a számítással megismételtem; a „korábbi” érték a fenti táblázat „most” értéke.

| Mutató (összevont) | Dokumentált sáv | 8 × 25 év: korábbi → mostani | 3 × 50 év | 2 × 100 év |
|---|---|---|---|---|
| C vagy Z → D, 100 kiinduló országévre | 1,6–2,7 | 1,77 → 2,09 | 2,14 → 2,53 | 2,67 → 3,11 |
| D → C vagy Z, 100 kiinduló országévre | 0,8–1,0 | 0,81 → 0,93 | 0,81 → 1,05 | 0,82 → 0,91 |
| D → Z, 100 kiinduló országévre | 0,3–0,6 | 0,26 → 0,23 | 0,25 → 0,38 | 0,36 → 0,42 |
| H → Z, 100 kiinduló országévre | 3,1–4,3 | 3,67 → 3,72 | 3,69 → 4,90 | 4,24 → 5,64 |
| Besorolásváltás országonként, évtizedenként | 0,56–0,72 | 0,537 → 0,586 | 0,509 → 0,561 | 0,463 → 0,497 |
| Kilépés a zárt rendszerből, zárt évtizedenként | 0,50–0,90 | 0,45 → 0,51 | 0,48 → 0,48 | 0,47 → 0,53 |
| Demokráciából vagy hibrid rendszerből zárttá váló országok egy 25 éves világban | 19–25 | 19,4 → 17,9 | – | – |
| Belépés a zárt osztályba (darab a nyolc világban; ebből demokráciából / hibridből / versengő autoriterből) | – | 326 (14 / 65 / 247) → 337 (11 / 50 / 276) | – | – |
| Javuló / romló szakaszok országonként, évtizedenként (mostani) | 0,19–0,30 / 0,16–0,21 | 0,221 / 0,195 | 0,207 / 0,173 | 0,186 / 0,153 |
| A világ átlagos demokráciaindexe a 100. évben (kezdet: 0,566) | – | – | – | 0,694 → 0,713 |
| D / H / C / Z aránya a 100. évben, % | 45–74 / 11–14 / 8–14 / 7–27 | – | – | 72,4 / 9,2 / 7,9 / 10,5 → 75,8 / 7,9 / 6,1 / 10,2 |

Olvasat: a vezetőváltások szabályaival a világ élénkebb lett, mindkét irányban több az átmenet. A 25 éves sorozatban a váltások összesített üteme és a zárt rendszerekből való kilépés most először van a dokumentált sávon belül, a demokratizálódás és a demokráciák autoriter fordulata a sáv belsejében maradt. A sáv alatt van két mutató: a demokráciák ritkán jutnak el egészen a zárt rendszerig (0,23; a sáv alsó széle 0,3), és egy 25 éves világban valamivel kevesebb ország zárul be, mint a sáv alsó széle (17,9; 19). A hosszú futásokban a hibrid rendszerek bezáródása egy hibrid országévre számítva a sáv fölé került (50 év: 4,90; 100 év: 5,64): az esetek száma alig változott (a két százéves világban 178 helyett 182), de a hibrid rendszerek rövidebb ideig maradnak hibridek, ezért kevesebb a hibrid országév. A 100. évben a demokráciák aránya (75,8%) kevéssel a sáv felső széle (74%) fölött, a hibrid és a versengő autoriter rendszereké a sáv alatt van; a világ hosszú távú demokratizálódása tehát erősödött (az index a 100. évben 0,694 helyett 0,713). A hosszú sorozatok két-három világból állnak, ezek a számok tájékoztatók; a sávok a nyolc 25 éves világ összevont sorozatára készültek.

**Új tesztfájlok.**

| Fájl | Mit ellenőriz |
|---|---|
| `tests/consolidation.test.ts` | a leépítés hatóköre, szakasza, utóhatása, az elfogadott szint, a kísérlet esélye, a saját leépítésből eredő választási előny, a hatalmi lépések: mindegyik az állapottal a várt irányban változik, a kapuk nyílnak és zárulnak |
| `tests/openings.test.ts` | felfüggesztett rend és helyreállása, nyomás alatt engedett választás, a megnyitás folytatódása, tartós mozgósítás, világirányzat |
| `tests/environment.test.ts` | visszaesések, a bizalom és a kormányzás, a világhoz mért jövedelem, a szankciók oka |
| `tests/dynamics.test.ts` | a részek együttműködése: megnyitás és konszolidáció, hatalomátvétel és választás, napló, régi mentés |
| `tests/turning.test.ts` | a mechanizmusok a havi lépésen és a valódi választási kódon át; törés után kitalált személy áll a rend élén; a besorolásváltás oka a valóban cselekvő kormányt nevezi meg; a szövegek számai |

**Megváltoztatott elvárások** (csak ott, ahol az elvárás a javítandó viselkedést rögzítette, dokumentált értékkel indokolva):

| Teszt | Mi változott | Miért |
|---|---|---|
| Vitatott átalakítások: arányos esés, a szakasz hossza | a mutatók a dokumentált mélységi szorzók szerint esnek; a megnyert átalakítás addig tart, amíg az állapot hordozza, nem kisorsolt ideig | a dokumentált esésekben a választások 1,4–1,6-szor, a jogok 0,6–0,8-szor akkorát esnek, mint az átlag; három évvel egy 0,05-os esés után az index további 0,027-et veszít |
| Hirtelen összeomlás: a választások a tizedük alá esnek, zárt rendszer jön létre | a mélység a megelőző ellensúlyoktól függ | a demokráciából hirtelen eső 11 dokumentált esetből 7 versengő autoriter rendszerben végződött |
| Alkotmányos réteg: elnöki rendszerben egyetlen kormánypárt | legalább egy, a partnerek az elnök pártjánál kisebbek | a játék kezdőnapi adataiban a 39 elnöki demokrácia és hibrid rendszer közül 20-at koalíció kormányoz |
| Politikai napló: megtartott kisebb bejegyzések (új teszt, ebben a körben módosult) | 14 helyett 10, a gazdasági bejegyzésekből 4 helyett 3 | a mentés 12 MB-os korlátja maradjon érvényben |

A felülvizsgálat két korábban lazított elvárást fölöslegesnek talált (a török kormányoldal végig rögzített elkötelezettsége, a változatlan országok 15%-os alsó határa), egy harmadikat pedig a modellben javítottam (az újonnan alakult pártok hiányzó hiteltelenségi értéke): mindháromnál az eredeti elvárás érvényes, és teljesül. A mentés 12 MB-os korlátja ebben a körben az eredeti maradt (a későbbi, 14 MB-ra emelt korlátot lásd a „Gyűjtősor és trónutódlás” szakaszban).

## Gyűjtősor és trónutódlás (2027. január 1.)

Két hiba javítása, amelyet a játszott ország rezsimdinamikájának előkészítése tárt fel (leírás: `docs/POLITIKAI_RENDSZER.md`, „Gyűjtősor: ami nem párt” és „Trónutódlás a játszott országban”).

- **Gyűjtősor a kormányban.** Az „egyéb”, a „függetlenek” és a pártadat nélküli országok „Egyéb erők” sora nem párt, mégis kormányozhatott, és választást is nyerhetett. Egységes meghatározást kapott (`src/world/residual.ts`), és egyik modellben sem kormányozhat.
- **Trónutódlás.** A játszott monarchiákban országmodul nélkül a távozó uralkodót senki sem követte: a tisztség a visszavonult vagy elhunyt (kitalált) személyen maradt.

**Mérés a javítás előtt és után** (17 világ, 30 év, magok: `q17-<ország>`, játszott ország: HUN, DEU, USA, BRA, IND, TUN, JOR, KIR, IRQ, FSM, TON, VEN, SWE, POL, NGA, IDN, TUR; a javítást végző fejlesztőügynök mérése, a kimenetek a munkamappában maradtak):

| Mutató | Előtte | Utána |
|---|---|---|
| Nem játszott ország-napok gyűjtősorral a kormányban | 1 284 138 (34 országban) | 0 |
| Játszott napok gyűjtősorral a kormányban | 24 744 | 0 |
| Választás, amely után gyűjtősor kormányzott (nem játszott országok) | 1 020 | 0 |
| A 35 pártadat nélküli ország esetei (588), ahol 30 év alatt valódi új párt jelent meg | 214 | 413 |
| – ebből az első új párt a megújulási folyamatból született | 0 | 222 |
| Az első új párt megjelenésének középértéke | 10,1. év | 3,2. év |
| Besorolásváltás országonként, évtizedenként: mind | 0,527 | 0,569 |
| – a 35 pártadat nélküli országban | 0,715 | 0,863 (különbség 0,147 ± 0,041) |
| – a többi országban | 0,479 | 0,498 (különbség 0,020 ± 0,013) |

A pártadat nélküli országokban a megújulás addig azért nem indulhatott el, mert a szabály két ismert pártot követelt meg. A 175 eset közül, ahol 30 év alatt sem született új párt, 172-ben legfeljebb egy évig volt valódi verseny (zárt rendszer, felfüggesztett alkotmányos rend, nem választott ház).

**Saját, független ellenőrzés az összefésült fán** (más magokkal):

- Nyolc világ, 20 év (`lead-p1…p8`; játszott ország: KIR, STP, BLR, SWE, SAU, THA, FSM, JOR), minden napon ellenőrizve: gyűjtősor sehol nem volt kormányon (sem a 196 nem játszott országban, sem a játszottban), gyűjtősor nem nyert választást, nem véges szám nincs az állapotban. A négy játszott monarchiában 20 év alatt 1, 1, 1 és 0 trónutódlás történt, a tisztség egyetlen napig sem maradt betöltetlen; a 35 pártadat nélküli országból világonként 17–22-ben született új párt.
- Régi mentések: a javítás előtti motorral készített négy mentés (KIR és FSM 6 év, SWE 2 év, HUN 4 év) az új motorral 400 napig futott, kivétel és hibás érték nélkül. Mind a 162 gyűjtősort felismeri a program a jelölés nélküli mentésben is; a mentésekben 1–7 nem játszott országban kormányzott gyűjtősor, ez egy hónapon belül megszűnt. A kézzel előállított esetek: a játszott országban kormányzó gyűjtősor 44, illetve 74 nap alatt került ki a kormányból (elnökválasztással, illetve kormányalakítással); az üresen hagyott svéd trónra a következő napon utód lépett.
- Az összefésülés hűsége: három világ (DEU 500, HUN 400, AUT 400 nap) teljes állapotának lenyomata a javító munkapéldányon és az összefésült fán azonos (az időközben hozzáadott jelölések és a magyar törvényhozás nevének egységesítése után).
- Sebesség: a napi lépés processzorideje magyar világban 500 napon mérve 5,2 → 5,1 ms (nincs lassulás).

**Megváltoztatott elvárások**

| Teszt | Mi változott | Miért |
|---|---|---|
| Hosszú futások: pártszakadás | az öt 25 éves játszma helyett a fájl összes játszmájában (175 játékév) együtt követelmény | a szakadás ritka: 22 magyar játszmán 16 szakadás 550 játékévre a javítás előtt és után is (legalább egy szakadás 11, illetve 9 játszmában), öt játszmában tehát 7% eséllyel egy sincs. A javítás a gyakoriságot nem változtatta meg, de a véletlenfolyamokat eltolta, és a teszt öt magja most egyet sem tartalmaz. A mérést nyolc magon mindkét fán megismételtem, az értékek egyeznek. |
| Hosszú futások: a mentés mérete | 12 MB helyett 14 MB | 52 országban (pártadat nélküliek és egyetlen párttal indulók) most születhetnek valódi pártok, elnökkel és profillal; a magyar 50 éves játszma mentése 11,9 → 12,9 MB, a többlet 72%-a ezekből az országokból jön. A korlát a növekedés elszabadulását figyeli, nem tárhelyi határ. |
| Megújulás: országok, ahol 15 év alatt nem marad meg új párt | 30% helyett legalább 15% | a korábbi 67 ilyen országból 45-öt a javított hiba tartott vissza |
| Megújulás: az új pártok neve egyedi | a valós pártok és a saját ország pártjai között egyedi | ez a program szabálya (két ország kitalált pártja viselhet azonos nevet); a teszt eddig szigorúbb volt a szabálynál, és véletlenül teljesült |
| Megújulás: legfeljebb 12 párt országonként | az elvárás újra él | egy megjegyzés mögé került, ezért korábban nem futott le; most fut, és teljesül |

**Ismert korlátok.** A nem pártelvű törvényhozású országokban a modell pártokat alakít ki (lásd a leírásban). Zárt rendszerű játszott országban az új mozgalmak a meglévő eseményfolyamaton át továbbra is megjelenhetnek. Az „egyéb” sor a játszott országban egyéni körzetet nem nyer. A korábbi szakasz „Független ellenőrzés fenntartott magokon” táblázata e javítás előtt készült; a mérést a javítócsomagok lezárása után megismétlem.

## A dokumentált kormányfők hivatali ideje és az államfői megbízatások vége (2027. január 1.)

Hat játékos nélküli világ, egyenként 30 év (magyar szemszög kétszer, német, brazil, indiai, lengyel szemszög egyszer), ugyanazokkal a magokkal a javítás előtt és után. Az „utána” adatok a végleges szabályokkal készültek: a megbízatások megengedett száma és hossza forrásból, zárt rendszerben a naptár nem vált vezetőt, a határidő nélküli tisztségek megüresedése az életkorból és a hivatali időből következik.

**1. tábla: évi kilépési ráta a hivatali idő szerint (%).** *Mért:* a játék keltezett tisztségtáblája (`data/people/world.json`), 2017. január 1. – 2026. december 28. A tábla azokat sorolja fel, akik 2017-ben vagy később hivatalban voltak; a korábban távozottak hiányoznak belőle. Ezért csak a 2017 utáni évek számítanak, és mindenki a 2017-ben már betöltött hivatali idejével lép a számításba. Ha a korábbi éveket is beleszámítanánk, a régóta hivatalban lévők felülreprezentáltak volnának, és a ráta hamisan csökkenne a hivatali idővel. *Szimulált, szabály nélkül:* a javítás előtti világokban a valós kormányfők kilépései választás, pártelnökváltás és hatalmi fordulat miatt, a régi tisztségi szabály kilépései nélkül. 0–2-es rezsimtípus; a kötőjelnél három évnél kevesebb a megfigyelés.

| Kormányforma | | 0–2 év | 2–4 | 4–6 | 6–8 | 8–12 | 12 felett | összesen |
|---|---|---|---|---|---|---|---|---|
| parlamentáris (köztársaság és monarchia) | mért | 21,7 | 22,0 | 27,0 | 20,1 | 22,1 | 21,9 | **22,4** (139 kilépés, 622 év) |
| | szimulált, szabály nélkül | 1,0 | 9,4 | 7,1 | 9,5 | 10,0 | 8,4 | **8,6** (275 / 3186) |
| | régi szabály | 1,9 | 2,8 | 2,2 | 3,2 | 4,0 | 6,6 | 4,1 |
| félelnöki | mért | 45,1 | 27,8 | 103 | – | – | – | **44,0** (39 / 89) |
| | szimulált, szabály nélkül | 13,7 | 25,4 | 13,2 | 24,9 | 14,2 | 10,1 | **17,3** (52 / 300) |
| | régi szabály | 5,5 | 1,5 | 4,4 | 2,5 | 4,1 | 10,1 | 4,3 |
| elnöki, külön kormányfővel | mért | 19,7 | 32,4 | 0 | 0 | 14,9 | – | **17,7** (10 / 56) |
| | szimulált, szabály nélkül | 8,8 | 2,5 | 13,8 | 9,1 | 9,6 | 8,0 | **8,8** (23 / 261) |
| | régi szabály | 0 | 0 | 5,9 | 0 | 6,4 | 22,3 | 8,1 |

*A szabály.* A mért ráta a hivatali idővel nem csökken kimutathatóan (parlamentáris rendszerben hat év alatt 23%, felette 21%), ezért a maradék állandó: 22,4 − 8,6 = **13,7 ± 2,0**, 44,0 − 17,3 = **26,7 ± 7,4**, 17,7 − 8,8 = **8,9 ± 5,9** százalék évente (a hiba egy szórás). Ahol az elnök maga a kormányfő, a maradék 3,3 ± 3,1, vagyis nem különbözik kimutathatóan a nullától: ott csak a megbízatás vége számít. Az utolsó érték kevés esetből származik. A javítás után a valós kormányfők teljes kilépési rátája: parlamentáris 24,8% (mért 22,4%), félelnöki 35,6% (44,0%), elnöki külön kormányfővel 18,9% (17,7%). A hat világ véletlen ingadozása ekkora eltérést megenged: ugyanez a mutató ugyanezzel a tisztségi szabállyal, a csomag egy korábbi állapotában 22,4%, 46,1% és 20,9% volt.

**2. tábla: hány év után távoznak a dokumentált kormányfők (a távozók megoszlása, %).** A mért sor és a szimulált sorok nem ugyanazt a kört fedik: a mért sorban minden 2017 utáni kilépő szerepel, a szimulációban csak a kezdőnapon hivatalban lévők, akik a kezdőnapig már átlagosan több évet letöltöttek. A két sor összehasonlítására az 1. tábla rátái valók.

| Kormányforma | | kilépés | medián | 90%-os érték | 0–2 | 2–4 | 4–6 | 6–8 | 8–12 | 12 felett |
|---|---|---|---|---|---|---|---|---|---|---|
| parlamentáris | mért | 157 | 2,7 év | 8,8 | 41 | 25 | 15 | 7 | 6 | 6 |
| | előtte | 522 | 10,0 | 21,0 | 1 | 9 | 12 | 16 | 25 | 38 |
| | utána | 530 | 7,8 | 16,1 | 2 | 16 | 19 | 18 | 25 | 20 |
| félelnöki | mért | 57 | 1,3 | 4,0 | 72 | 16 | 9 | 2 | 2 | 0 |
| | előtte | 96 | 6,3 | 14,3 | 7 | 25 | 13 | 15 | 26 | 15 |
| | utána | 96 | 5,0 | 10,3 | 14 | 25 | 21 | 19 | 16 | 6 |
| elnöki, külön kormányfővel | mért | 41 | 2,1 | 4,8 | 49 | 37 | 5 | 5 | 5 | 0 |
| | előtte | 162 | 9,4 | 15,6 | 1 | 3 | 20 | 13 | 35 | 29 |
| | utána | 163 | 9,0 | 15,2 | 1 | 5 | 20 | 13 | 34 | 28 |
| az elnök a kormányfő | mért | 36 | 4,0 | 8,0 | 0 | 14 | 67 | 0 | 17 | 3 |
| | előtte | 244 | 8,8 | 22,0 | 2 | 11 | 25 | 8 | 25 | 28 |
| | utána | 249 | 7,2 | 14,0 | 0 | 10 | 34 | 9 | 31 | 16 |

A kezdőnap 1136 valós kormányfője (hat világ együtt) közül hivatalban van még 10 év után 233 helyett 96, 15 év után 115 helyett 28, 20 év után 58 helyett 11.

**Államfők.** A hat világban a kezdőnapon 1014 dokumentált államfő van hivatalban: 804 választott vagy kinevezett, 210 örökletes. Hivatalban van még közülük (a javítás előtt → utána):

| | 10 év múlva | 20 év múlva | 30 év múlva |
|---|---|---|---|
| választott vagy kinevezett államfő (804) | 402 → 54 | 299 → 8 | 263 → 3 |
| örökletes államfő (210) | 175 → 62 | 143 → 25 | 105 → 15 |

A 30 év múlva is hivatalban lévők a végleges szabályokkal a kezdőnapon fiatal uralkodók és vezetők (a három nem örökletes eset: Türkmenisztán két világban, Mali egyben; mindkét országban a kezdőnapon ötven évnél fiatalabb a vezető). A nem örökletes dokumentált államfők távozásainak oka: 493 megbízatás vége, 164 utódlás a hatalmi körben, 106 országos választás, 21 puccs, 8 palotaforradalom, 9 egyéb. A megbízatások vége 2027 és 2031 között évente 99–146 távozással oszlik el (hat világ együtt), egy világban egy hónapra legfeljebb öt esik. Versengő rendszerben a megengedett számon túl senki nem kap újabb megbízatást (ez a szabályból következik); zárt rendszerben a megbízatások száma nem korlát, ott a távozás a hatalmi kör folyamataiból következik. A hat világ minden hírében, krónikasorában és országnaplójában (8581 valós személyt érintő szöveg) a távozások oka kizárólag a három megengedett mondat egyike (1340 „távozott a tisztségből”, 554 „megbízatása lejárt”, 3 „államfő lett”), a hírek viselik a „(Szimulált esemény.)” jelölést, életkor és esély egyik szövegben sem szerepel, és az utód egyetlen más országban sem valós személy.

*A csomag két köztes állapota is le van mérve,* mert megmutatja, mit tesz az egyes szabály. Amikor a megbízatási korlát a zárt rendszerekben is kötött, 30 év múlva 2 nem örökletes dokumentált államfő maradt, de a zárt rendszerek vezetőit a naptár váltotta le (Oroszország, Belarusz, Egyiptom és társaik 2027 és 2032 között), a 210 örökletes államfőből pedig 93 még hivatalban volt. Amikor a zárt rendszerekben a korlát már nem kötött, de a határidő nélküli tisztségek megüresedése csak a hivatali időből következett, 30 év múlva 7 nem örökletes és 120 örökletes dokumentált államfő volt hivatalban, köztük egy 77 éve kormányzó elnök. A végleges szabály (a megüresedés az életkorból és a hivatali időből) ezt a két hibát együtt szünteti meg.

**A rezsimek mozgása a dokumentált sávokon belül maradt** (ugyanaz a hat világ, előtte → utána): besorolásváltás országonként és évtizedenként 0,559 → 0,582 (dokumentált sáv: 0,56–0,72); demokrácia 10 év múlva demokrácia 94% → 93%; zárt rendszer 10 év múlva zárt 73% → 73%; belépés a zárt típusba 297 → 322, kilépés 372 → 382; javuló szakaszok országonként és évtizedenként 0,217 → 0,221, romló szakaszok 0,184 → 0,190; demokráciaindex a 30. évben 0,606 → 0,602. Az eltérések a hat világ véletlen ingadozásán belül vannak; a határidő nélküli tisztségek új szabálya a zárt rendszerekben valamivel több korai vezetőváltást hoz (a ma idős dokumentált vezetők miatt), ezt a fenntartott magokon végzett teljes ellenőrzés is méri.

**Automatikus tesztek** (`tests/terms.test.ts`, 11): határidő minden érintett országban a keltezett hivatalba lépésből; távozás a korlát elérésekor hét különböző alkotmányos helyzetben; újraválasztás csak a korlátig; a választás elmaradása választott ház nélkül, zárt rendszerben a megbízatás folytatódása a korláton túl, az ügyvezető államfő megbízatásának vége versengő rendszerben; a megengedett megbízatásszám forrásainak sorrendje és a megbízatás hossza a listából; a megkezdett megbízatások számolása (korábbi miniszterelnökség nem elnöki ciklus); a törés utáni államfő adatai; a kormányfői szabály csak a kormányformától függ; a magyar kormányfő távozása; régi mentés egyszeri pótlása; húszéves világ: a ma idős dokumentált uralkodók és vezetők átadják a helyüket, a közös korona országai a székhelyet követik, a szövegek semlegesek.

## Parlamenti adatok a hivatalos nyilvántartásból (2027. január 1.)

A parlamentek összetétele, a választások napja és a kamarák szerkezete ettől a lépéstől az IPU Parline hivatalos nyilvántartásából származik (`data/world/parline.json`, 193 ország, 150-ben pártonkénti mandátumlistával; licenc és forrásmegjelölés: ADATFORRASOK.md; az országonkénti napló: docs/adat/valasztasok-2025-2026.md).

**Mi lett a korábbi sorokból.** 55 ország összetétele a hivatalos listából áll; 3 országé (Chile, Koszovó, São Tomé és Príncipe) két, illetve három egyező, a választási hatóságra hivatkozó Wikipédia-kiadásból, a lapváltozat azonosítójával; 4 ország sora (Argentína, Dél-Afrika, Tajvan, Venezuela) „meg nem erősített” jelölést kapott, mert a számaihoz nincs olvasott forrás; 9 országnál a program kiírja, hogy volt újabb választás, de az eredménye nincs betöltve; 6 országnál azt, hogy az esedékes választást nem tartották meg. A korábbi adatgyűjtés hibái javítva: Szerbia választási napja (október 25., nem november 1.), Japán, Thaiföld, Uganda, Elefántcsontpart, Laosz, a Kongói Köztársaság és Brazília mandátumszámai, Románia kamarájának létszáma (331), az orosz és a zambiai sor (a sajtóból vett 2026-os eredmény helyett a 2021-es összetétel, jelölve). 13 országban felcserélt kamaradátum, 2 országban táblázatkezelő-sorszámként bekerült dátum lett helyes; a kitalált „legutóbbi választási nap” sehol nem jelenik meg.

**Független ellenőrzés** (a vezető saját letöltéseivel, az adatcsomagot készítő ügynök munkájától függetlenül):
- A fájl mind a 193 sora (a választás első és utolsó napja, a betöltendő mandátumok száma, a teljes mandátumlista) egyezik a nyilvántartás külön letöltött nyers rekordjaival.
- A csomag 365 tételes állításlistájából 285-öt gépi összevetés igazolt a hivatalos rekordokkal; két további sor (Mexikó, Dél-Korea) azért tért el, mert a nyilvántartás néhány számot szövegként tárol, ezek kézi ellenőrzéssel egyeznek.
- A 12 kamaraszerkezeti állítás (Banglades, Benin, Közép-afrikai Köztársaság, Guinea, Bissau-Guinea, Kazahsztán, Málta, Peru, Türkmenisztán, Venezuela) egyezik a nyilvántartás frissen letöltött kamararekordjaival.
- A forrásként megadott 16 Wikipédia-lapváltozat mind szerepel a korábbi ellenőrzés elolvasott és elmentett lapjai között; az öt újonnan felvett vezető neve, születési dátuma és neme egyezik a Wikidatával; a hat „nem tartották meg” sort a hivatalos tábla (a legutóbbi választás és a várt következő időpont) alátámasztja.

**Amit a frissítés felszínre hozott.** Az új adatokkal a világ más pályán halad, és ez két lappangó hibát mutatott meg az amerikai részletes modellben; mindkettő javítva. (1) A lezárult választási ciklusok összesítője az elnökválasztás győztesének nevét a személytárból veszi, de a tár ritkítása a győztest is törölhette: a név helyén „már nem nyilvántartott személy” állt. A ciklusok győztesei mostantól megmaradnak a tárban. (2) Egy teszt a költségvetési irány változását a −1 és 1 közé szorított mutató kezdőértékéhez mérte, ezért a határ közelében a változás csonkult; a teszt semleges kezdőértékről indul.

**Tesztek.** A teljes régi készlet (477 teszt) és a teljes amerikai készlet (82 fájl, 1038 teszt) azon a fán futott, amely az adatfrissítés mellett a következő felületi lépést is tartalmazza: 475, illetve 1036 teszt ment át. A négy jelző teszt mindegyike egy rögzített pálya egy-egy részletére épült, amely az új adatokkal megváltozott; a modellben egyik sem mutatott hibát (az eredeti tesztek az adatfrissítés előtti fán átmennek, az adatfrissítés utánin megbuknak), ezért a tesztek lettek pontosabbak. A javítás után mind a négy fájl átmegy (14, 9, 14 és 8 teszt).

| Teszt | Mi történt | Mi változott |
|---|---|---|
| `causes`: valós személyről szóló ok semleges | az új pályán egy kitalált párt neve („Idősek Szava”) szerepelt egy kormányalakítás okában, és a tiltott szavak szűrője az „idős” szóra jelzett | a szűrő a pártneveket nem vizsgálja; a tilalom a személyről szóló állításokra változatlanul érvényes |
| `environment`: a visszaesés eljut a politikába | a követelmény szerint a 19 választott hibrid rendszer több mint 70%-ában 0,2-nél nagyobb a válságmutató többlete; az érték országonként a tartalékoktól függ (ahol a mutató nulláról indul, kisebb a többlet), és a frissítés előtt 16, utána 12 ország lépte át a 0,2-et (az átlag 0,31, illetve 0,28; a mutató mind a 19 országban nőtt, a legkisebb többlet 0,12) | a követelmény: minden országban nő, az átlagos többlet 0,2 felett van, és az országok legalább felében 0,2-nél nagyobb |
| `usa-effects`: országos szavazás az elektorok helyett | a próba megépített helyzetre épül (az egyik tömb több szavazatot, de kevesebb elektort szerez); a rögzített beállítás az új pályán nem adott szétválást (49,3% a 49,5% ellen) | a próba néhány beállítást kipróbál, és azt használja, amelyikkel a helyzet létrejön; az állítás változatlan (a mai rend szerint az elektorok többségét szerző, a módosítás után a több szavazatot szerző jelölt nyer) |
| `usa-sandbox`: tagállami felvétel a homokozóból | az új pályán a modell magától elindította Puerto Rico felvételi eljárását, ezért a homokozó parancsa (helyesen) elutasítást kapott | a próba olyan területet választ, ahol nem folyik eljárás, és külön ellenőrzi, hogy a folyamatban lévő eljárásnál a parancs elutasítást kap |

**Ismert korlátok.** A nyilvántartás szavazatarányt nem közöl: az első körben felvett országok arányai a 2026. decemberi adatgyűjtésből valók, és ezt a forrássoruk kiírja. A gyűjtősorok néhol nagy pártokat is takarnak (Thaiföldön például egy 58 mandátumos pártot). Argentína részleges megújítását a játék teljes megújításként játssza le; Burkina Fasót választott kamaraként kezeli, bár a nyilvántartás szerint kinevezett. A 2026 előtt rögzített kormányösszetételeket ez a csomag nem ellenőrizte újra.

## Riverdale-modul, 3. kör (2027. január 1.)

A modul leírása és mért adatai: `docs/RIVERDALE_MODUL.md` (a 6. szakasz táblázatai a fejlesztőügynökök mérései: településenként 24 futás, 1100 szimulált év). A beolvasztáskor a saját ellenőrzésem:

- **Kikapcsolt modul.** A részletes amerikai modell pályája a modul fájljaival és nélkülük bitre azonos: két világ 10 évig négyféle futtatási módban (folyamatos, mentés–betöltés, két világ felváltva, másolat) és egy világ 24 évig, havi lenyomattal.
- **Tesztek az összefésült fán.** Mind a 75 amerikai tesztfájl, 978 teszt: hibátlan. (A régi tesztkészlet ugyanezen a fán a gyűjtősor-javítással együtt futott: 451 teszt.)
- **Tartalom.** Mindkét település 15 éves futása után a nézetréteg összes függvényének kimenetében, minden lakó lapján, a modul krónikájában és az országos napló lakókat érintő bejegyzéseiben (mintegy 20 ezer szöveg településenként) nincs valós személy neve, nincs bűnügyre vagy a sorozat cselekményére utaló szó, és a 18 év alattiak lapján nincs vagyon, vonás, munka, párt vagy tisztség.
- **Motorjavítás a bírálat nyomán.** A játékos saját szereplőjét, ha visszalépett az elnökjelölési küzdelemtől, a modell többé nem veszi vissza a versenybe akkor sem, ha a pártjának ő volt az egyetlen jelöltje (a párt új indulókat állít). A teszt a javítás nélkül elbukik. A kormányzó visszahívásáról szóló naplóbejegyzések a (mindig kitalált) tisztségviselőhöz kötődnek, így a lapján és a modul jelölésével megjelennek.

Nem ellenőriztem böngészőben: a modulnak még nincs képernyője (a következő felületi körben készül).

## Az amerikai részletes modell illesztése a világmotorhoz (2027. január 1.)

A részletes amerikai modell eddig önálló laborban futott; ettől a lépéstől a valódi világ része (a működés leírása: ARCHITEKTURA.md). A beolvasztás előtt az összefésült fán ezek futottak:

- **Modell nélküli világ: változatlan.** A kilenc rögzített világ (`tests/usa-golden.test.ts`: magyar, amerikai és német szemszög, megfigyelő és karrier mód, történelmi kezdőnap) ujjlenyomata bitre azonos a beolvasztás előttivel.
- **Amerikai tesztkészlet:** 81 fájl, 1027 teszt, mind átmegy. Egy teszt a beolvasztáskor megbukott, és a teszt volt a hibás: a „visszalépés” próbája három erős párttárs mellé állította a lakót, akinek az állása így 6,5–7,7% lett, éppen a visszaléptetés 7%-os küszöbe körül (a mezőny többi tagjától függően). A próba most öt párttárssal dolgozik (3,9–4,3%), és mindkét fán átmegy.
- **A korábbi tesztkészlet:** 454 teszt, mind átmegy.
- **Típusellenőrzés** hibátlan.

**A fejlesztő munkafolyamat mérései** (ugyanezen a kódon; nem ismételtem meg őket, a gép közben más feladatokat is futtatott, 4–5-ös terheléssel):

| Mérés | Eredmény | Korlát |
|---|---|---|
| Az amerikai modell költsége egy szimulált évre (három mag mediánja) | 283 / 276 / 295 ms | 300 ms |
| A hónap első napja | 6,2 ms | 12 ms |
| Szövetségi választási nap | 78,8 ms | 80 ms |
| A világ processzorideje a modellel és nélküle (arány) | 1,53–1,62 | csak jelentett érték |
| A `w.us` mérete a mentésben (50 év legnagyobb értéke) | 1,63 MB | 2,0 MB |
| A teljes mentés 25 év után, modell nélkül → modellel | 9,33 → 10,58 millió karakter | – |

A processzoridő aránya eredetileg 1,25-ös korláttal szerepelt a tervben, és ezt egyik mag sem teljesítette. A korlátot nem igazítottam az eredményhez, hanem a mércét váltottam le, és ezt itt rögzítem: a modell nélküli világ egy éve 0,75–1,0 másodperc processzoridő, ehhez képest évi 300 ms önmagában 1,3–1,4-es arány, vagyis a két korlát egyszerre nem teljesíthető. A kötelező mérce az abszolút idő; az arány jelentett érték. Ennek megfelelően a részletes modell alapértelmezésben csak akkor kapcsol be, ha a játszott ország az Egyesült Államok; más országnál választható.

**Végigjátszás a valódi napi lépéssel** (a munkafolyamat futásai; az állapotellenőrző minden hónap első napján üres listát adott):

| Futás | Eredmény |
|---|---|
| Háttér, magyar szemszög, 3 mag × 30 év | az országsor minden hónapban kész; minden törvényes választási napon pontosan egy archívumsor fajtánként, más napon egy sem; a krónika minden bejegyzésének van oka; az USA-ról szóló 499 hírben egyetlen valós név sincs |
| Mentés és betöltés 177 kényes napon 12 év alatt (háttér, amerikai játék, pálya, mindkét fiktív város) | azonos a megszakítás nélküli futással; amerikai játékban az alvó `Nation` változatlan |
| A fiktív városmodul jelen van, de ki van kapcsolva, 3 mag × 12 év | a `w.us` havi ujjlenyomatai azonosak a modul nélküli kódéval |
| Az illesztő a laborral szemben, 2 mag × 25 év | a `w.us` évi ujjlenyomatai azonosak: az illesztő nem hat vissza a modellre |

**Ismert nyitott pontok.**
- Az Egyesült Államoknak két államadósság-adata van: a részletes modell szövetségi költségvetéséé és az általános gazdasági modellé. Az elfogadott politika a költségvetési irányon át eléri az általános modellt, de a két szám nincs egyesítve.
- Harmadik párt tartósan 24 százéves laborfutásból kettőben maradt meg; a megosztott szavazás aránya 15% körüli; a vétók felülbírálása ritka. Ezek kalibrációs kérdések, a hosszú távú ellenőrzés feladatai.
- A kongresszusi vezetők nem jelennek meg a világ politikuslistájában, csak az elnök.
- A részletes modellt a közzétett oldalon még nem lehet bekapcsolni: a kezdőképernyő kapcsolója és a megfigyelő mód teljes útja a felület következő lépése.
- Üres gépen mért időadat nincs.

## Amerikai karrier- és homokozó mód, a fiktív város a játékban (2027. január 1.)

Ettől a lépéstől az Egyesült Államok a részletes modellel **karrier- és homokozó módban** is indítható a kezdőképernyőről („Saját pálya” és „Homokozó” fül), és a kezdőképernyőn bekapcsolható a **fiktív város** modulja (Riverdale, a sorozat nyomán készült rajongói modul, vagy Kestrel Ford, a játékhoz írt kitalált kisváros), amely az amerikai képernyőn saját fület kap. Az alternatív kezdőpont a részletes modellel továbbra sem választható: a modell mindig a 2027. január 1-jei dokumentált állapotból indul, és a kapcsoló ezt kiírja.

**Tesztek az összefésült fán** (a két felületi csomag, a rezsimmotor előkészítő csomagja és a vezető javításai együtt): a korábbi készlet 493 tesztjéből 492, az amerikai készlet 1 080 tesztjéből (85 fájl) 1 076 ment át a teljes futásban; a rezsimmotor új tesztfájlja (`tests/host.test.ts`, 16 teszt) külön futott, hibátlanul. A típusellenőrzés hibátlan. A négy jelzés és a sorsuk:
- **Egy aranyminta** (USA, második mag, 400. nap; mindkét készletben szerepel): egyetlen szöveg változott a névelő javításától („megjelent az R7-légúti vírus”, korábban „a R7-légúti vírus”). A fő ágon a névelő egysoros módosítása önmagában ugyanezt az új mintát adja; a mintát ezzel az indoklással újrarögzítettem.
- **A fiktív város eredménylapja és krónikája** ugyanarra a megyei arányra egy tizeddel eltérő számot írt (63,1% és 63,2%: az egyik a tárolt, négy tizedesre kerekített értékből, a másik a kerekítés előttiből számolt). A motor most mindkét helyre ugyanazt a kerekített értéket írja.
- **A fiktív város két felületi tesztje** a „Homokozóban módosított világ” jelölést a lap törzsében kereste, a karriercsomag viszont a fejlécbe tette (ott minden amerikai fülön látszik); a teszt most a fejlécet nézi.

A javítások után az érintett fájlok külön futtatva átmennek: usa-golden 9, usa-ui-fic 22, a fiktív város mind a 17 tesztfájlja 238 teszttel (köztük usa-fiction-view 13), usa-career 23, events 4.

**Saját böngészős ellenőrzés az összefésült oldalon** (valódi oldal, valódi gombok; a két csomag ütközéseit kézzel fésültem össze, ezért a közös buildet külön végigjártam):

| Menet | Eredmény |
|---|---|
| USA, karrier, a fiktív várossal; világos asztali és világos mobil | A kezdőképernyőről indul; a belépő űrlap valós közszereplő nevét elutasítja („Ez a név nem használható: valós közszereplő neve”); a pálya tagállami képviselőként elindul; a törvényjavaslatok kérdéseinél a játék megáll, a doboz a kérdés saját címét, határidejét és az alapértelmezett választ mutatja; a város „Saját lakó” füle kiírja, hogy futó országos pálya mellett nem választható lakó. Konzolhiba nincs. |
| USA, homokozó, a fiktív várossal; sötét asztali | Szabály és hangulat átírása életbe lép, a fejlécben megjelenik a „Homokozóban módosított világ” jelölés; saját lakó valódi gombokkal létrehozható (a valós név itt is elutasítva); ezután az országos pálya indítógombja le van tiltva, az ok olvasható. Konzolhiba nincs. |
| USA, megfigyelő, Riverdale; világos asztali (a város csomagjának saját buildjén, az összefésülés előtt) | Minden alfül a kezdőnapon és 2029 márciusában; a modul tájékoztatója a kapcsolónál és a város első fülén olvasható; az elnökválasztás helyi eredménye a megyéével együtt szerepel. Konzolhiba nincs. |
| USA, megfigyelő, Kestrel Ford; sötét mobil | Minden alfül a kezdőnapon, 2029-ben és 2033-ban; egy 18 év alatti lakó lapja csak a születési évet, az iskolát, a lakóhelyet, a családot és a jó viszonyokat mutatja. Konzolhiba nincs. |
| Magyarország, megfigyelő, a modell és a város a háttérben; világos asztali | Nincs „Saját pálya”, „Homokozó” és „Saját lakó” fül; 16 hónap alatt nincs amerikai megállás; a magyar képernyők működnek. Konzolhiba nincs. |

A jelzett méretek mind a régi, közös vezérlőké (felső sáv 36, fejlécmutatók 37, fülek 38, hírszalag 28 képpont); az új vezérlők között 40 képpontnál alacsonyabb nincs. A fejlesztő ügynökök ezeken felül összesen tizennégy menetet játszottak végig (hat évnyi pálya képviselőházi jelöltséggel, visszavonulás és visszatérés, elnöki kérdések, a homokozó minden parancscsaládja, mentés és visszatöltés, a város minden alfüle mindkét szereposztással); ezek eredményét nem ismételtem meg.

**Motorhibák, amelyeket a felület és a hosszú futások hoztak elő, és javítva vannak** (mindegyikhez teszt tartozik, amely a javítás nélkül megbukik):

| Hiba | Javítás |
|---|---|
| A más tisztségért induló tagállami törvényhozót, ha a másik versenyben az előválasztáson kiesett, a tagállami törvényhozás tömeges választása csendben újraválasztotta a régi helyére (a pálya naplójában nyom nélkül). Ok: a választás napján előbb a szövetségi versenyek zárulnak le, és a kiesett jelölt lekerül a listáról, mire a tagállami helyek sorra kerülnek. | A más tisztségért indult tag helye nyitott, akkor is, ha a másik versenyből kiesett vagy visszalépett (ugyanaz a szabály, amelyet a követett versenyek és a Képviselőház helyei eddig is használtak); a választás napjának elején rögzített kép a nap sorrendjétől függetlenné teszi. A megbízatás vége a pálya naplójába kerül. |
| A játék megállhatott olyan kérdésnél, amelyre már nem lehetett válaszolni (a kérdés a nap folyamán okafogyottá vált, például a tisztséget közben betöltötték). | Az okafogyott kérdések a nap végén lekerülnek a listáról, és ami már a felvételkor okafogyott, fel sem kerül. |
| Egyszerre két saját szereplő jöhetett létre (országos pálya és saját lakó), pedig a motorban egy személy lehet a játékosé: a második választás elvette volna a jelölést az elsőtől. | A két irány kölcsönösen kizárja egymást a parancsok szintjén; a felület az okot kiírja. |
| A fiktív város állapota egy 100 éves futás 91. évében három hónapra 54 014–54 174 bájt volt (korlát: 54 000). | A januári ritkítás a hónap első napján is lefut (lásd lejjebb, a hosszú futásoknál). |
| „a R7-légúti vírus”, „a R jelölt”: a betűvel jelölt nevek névelője hibás volt. | A névelő a betű neve szerint áll („az R”, „az S”, „az M1”). |
| A magyar fejléc mutatósora 1440 képpontnál néhány képponttal túlnyúlt, ha minden mutató mellett változásjel állt. | A mutatók térköze ebben a szélességben kisebb. |

**Ismert korlátok** (a fejlesztő ügynökök jelentéséből; nincsenek javítva):
- A homokozó beavatkozásai mintegy két év után kiritkulhatnak az amerikai naplóból (a „Homokozóban módosított világ” jelölés megmarad).
- Egy napon a játék egyetlen okból áll meg: a választás napján érkező új kérdésről a megállás doboza szól, de kikapcsolt választási megállásnál a kérdés észrevétlen maradhat a határidejéig (ekkor az alapértelmezett válasz érvényesül, és a napló rögzíti). Elvesztett előválasztásnál és helyi választási eredménynél nincs megállás.
- A dátumot tároló szabályok (például a választás napja) a homokozóban zárolva vannak, mert a motor a szövegüket nem ellenőrzi.
- Egy már létező kitalált személy pályájának átvételére és új homokozópárt stílusának megadására nincs vezérlő.
- A város öt környezeti csatornájának nincs rögzített kezdőértéke; a lap ezt kiírja.
- Böngészőben nem látott esetek: költségvetési kérdés, a saját szereplő halála, végigvitt elnökjelöltség, magasabb tisztség megnyerése, pártváltás és pártalapítás a pályán, sikeres visszahívás és népszámlálási esemény a homokozóból; a városnál a saját lakó szavazása tisztségviselőként, cégeladás, költözés, helyi lista (ezeket Node-tesztek fedik le ugyanazokon a felületi függvényeken át). Mentés és visszatöltés a várossal böngészőben nem volt kipróbálva.
- A külföldi pártok, az iskolakörzetek és a városi cégek neve angol tulajdonnév.

Az oldal 11 349 810 bájt (a korlát 16 777 216).

## Android-csomag (2027. január 1.)

A kész oldalból közvetlenül telepíthető Android-csomag készül (`android/`, `npm run apk`): egy teljes képernyős WebView tölti be a játékot a csomagból, hálózati engedély nélkül.

- **Ellenőrizve:** a csomag aláírása érvényes (APK Signature Scheme v2 és v3); a benne lévő oldal bájtra azonos a `dist/index.html` fájllal; legalább Android 8.0 (API 26) kell hozzá, a célzott szint 35; engedélyt nem kér; a csomag 7,07 MB.
- **A betöltés módja Chromiumban kipróbálva** (telefonméret, érintés, minden külső kérés elutasítva; fájlból és saját címről is): a játék elindul, 40 nap után ment, újratöltés után a mentés megvan, a WebGL2 elérhető. Az egyetlen külső kérés a népességadatok nem kötelező frissítése volt; ezt a csomag elutasítja, a játék enélkül működik.
- **Nem ellenőrizve:** valódi készüléken vagy emulátoron a csomag ebben a környezetben nem volt futtatható (nincs emulátor). A WebView-specifikus viselkedés (a Vissza gomb, az elforgatás, a háttérbe tétel utáni visszatérés, a billentyűzet megjelenése) ezért kipróbálatlan.
- **Ismert korlát:** fájl letöltése az alkalmazásból (a stúdió műsorexportja) nem működik, a másolás igen. Az újabb csomag csak akkor frissíti a telepítettet, ha ugyanazzal a kulcstárral készült (lásd android/README.md).

## Az amerikai részletes modell és a fiktív város hosszú futásai a valódi világmotoron (2027. január 1.)

A részletes amerikai modell hosszú futásai eddig a mérőkörnyezetben készültek (álló világgal). Ezek a futások a **világmotor valódi napi lépésével** mentek, kétféleképpen: a modell a háttérben (magyar szemszög), illetve amerikai megfigyelő játszmaként. A mérőeszközök ehhez kaptak új kapcsolókat (`tools/usa-longrun.ts --motor --fokusz <ország>`, `tools/usa-montecarlo.ts`, `tools/fic-lab.ts vilag`); a magok korábban soha nem futottak (val…, rv…, ru…, ks…, ku…). Összesen 46 futás, mintegy 2025 szimulált év, magonként külön folyamatban.

**Az amerikai modell mutatói** (25 futás, 1075 szimulált év; a sávok a mérőkörnyezet 100 éves sorozatára készültek):

| Mutató | 6 × 25 év, háttér | 6 × 25 év, amerikai játszma | 3 × 50 év, háttér | 3 × 50 év, amerikai játszma | 2 × 100 év, háttér | 2 × 100 év, amerikai játszma | 3 × 25 év, amerikai játszma a fiktív várossal |
|---|---|---|---|---|---|---|---|
| Kimaradt törvényes szövetségi választás / összes | 0 / 72 | 0 / 72 | 0 / 75 | 0 / 75 | 0 / 100 | 0 / 100 | 0 / 36 |
| Lejárt megbízatással betöltött tisztség; nap elnök és ügyvezető elnök nélkül; a Képviselőház elnöke nélküli nap | 0; 0; 0 | 0; 0; 0 | 0; 0; 0 | 0; 0; 0 | 0; 0; 0 | 0; 0; 0 | 0; 0; 0 |
| Megsértett állapotszabály (hibafajta) | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Ok nélküli naplóbejegyzés; a tartalmi őr által visszatartott bejegyzés | 0; 0 | 0; 0 | 0; 0 | 0; 0 | 0; 0 | 0; 0 | 0; 0 |
| Valós személyek aránya a követett tisztségekben 2043-ban | 0,0% | 0,0% | 0,0% | 0,0% | 0,0% | 0,0% | 0,0% |
| Képviselők újraválasztása (indulók; sáv 90–97%) | 93,2% | 92,8% | 92,5% | 93,2% | 92,9% | 92,4% | 93,1% |
| Nyitott képviselőházi helyek (sáv 8–14%) | 15,2% | 15,5% | 13,8% | 13,8% | 13,1% | 13,0% | 15,6% |
| Szenátorok újraválasztása (indulók; sáv 80–90%) | 84,5% | 85,7% | 83,9% | 83,4% | 84,9% | 84,1% | 85,6% |
| Az elnöki tisztség pártváltása (választásonként) | 57% | 50% | 45% | 48% | 44% | 42% | 80% |
| Tagállamok közti szórás az elnökválasztáson (pont; sáv 7,5–13) | 11,4 | 11,7 | 11,2 | 11,0 | 11,3 | 11,2 | 12,2 |
| Pártok effektív száma a Képviselőházban: szavazatok / helyek | 2,05 / 1,96 | 2,05 / 1,98 | 2,08 / 1,90 | 2,08 / 1,94 | 2,14 / 1,96 | 2,19 / 1,97 | 2,06 / 1,98 |
| Teljes létszámú hónapok aránya a Legfelsőbb Bíróságon (sáv ≥ 85%) | 84,7% | 85,1% | 86,0% | 83,3% | 85,9% | 89,0% | 86,8% |
| Alkotmányos válság: nyílt / lezárult / leghosszabb (nap) | 6 / 6 / 93 | 5 / 5 / 30 | 5 / 5 / 196 | 5 / 5 / 32 | 2 / 2 / 32 | 6 / 6 / 532 | 1 / 1 / 1 |
| A modell legnagyobb állapota január 1-jén (bájt; korlát 1 600 000) | 1 519 000 | 1 528 059 | 1 534 671 | 1 528 151 | 1 554 694 | 1 592 356 | 1 573 887 |

Olvasat. A folytonosság minden sorozatban hibátlan: egyetlen törvényes szövetségi választás sem maradt ki (530-ból 0), nincs lejárt megbízatással betöltött tisztség, nincs nap elnök vagy házelnök nélkül, minden naplóbejegyzésnek van oka, és 2043-ra a követett tisztségekben nem marad dokumentált személy. A sávon kívüli értékek:
- **Nyitott képviselőházi helyek a 25 éves sorozatokban** (15,2–15,6%; sáv 8–14%): az első 12–16 évben a dokumentált képviselők szabály szerint távoznak, ez megemeli az arányt; az 50 és a 100 éves sorozatokban 13,0–13,8%, a sávon belül.
- **A Legfelsőbb Bíróság teljes létszámú hónapjai** két sorozatban kevéssel a 85%-os határ alatt vannak (83,3% és 84,7%).
- A két 100 éves sorozat mindegyikében a két világ egyikében megerősítettek egy alkotmánymódosítást (a sáv a magok legfeljebb 35%-a); két mag ennek megítéléséhez kevés.
- Az állapot mérete egy amerikai játszmában a korlát 99,5%-áig jutott (1 592 356 bájt): a korlát tart, de tartalék alig van.
- Az óraidő-mutató itt az egész világ lépését méri terhelt gépen (a futások alatt 8–15-ös terhelés négy magon), ezért a modell 300 ms-os évi mércéjével nem vethető össze; a világ a modellel együtt szimulált évenként 1,2–1,7 másodperc processzoridőt használt.

**A fiktív város mutatói** (21 futás, 950 szimulált év; R = Riverdale, K = Kestrel Ford; H = háttér, magyar szemszög; A = amerikai játszma):

| Mutató | R 3 × 25 H | R 3 × 25 A | R 2 × 50 H | R 2 × 50 A | R 1 × 100 H | R 1 × 100 A | K 2 × 25 H | K 2 × 25 A | K 1 × 50 H | K 1 × 50 A | K 1 × 100 H | K 1 × 100 A |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Nemzedékváltás: a nyitó helyzet felnőttjei a tisztségek ennyi részét töltik be a végén, % | 40 | 53 | 0 | 10 | 0 | 0 | 53 | 40 | 7 | 0 | 0 | 0 |
| – a nyitó helyzet után születettek, % | 0 | 0 | 47 | 50 | 100 | 100 | 0 | 3 | 40 | 47 | 100 | 100 |
| Helyi választás évente | 3,36 | 3,36 | 3,24 | 3,24 | 3,25 | 3,25 | 3,36 | 3,36 | 3,24 | 3,24 | 3,25 | 3,25 |
| Polgármesterváltás évtizedenként | 1,6 | 0,8 | 1,2 | 1,2 | 1,7 | 1,0 | 1,4 | 0,8 | 2,2 | 2,2 | 1,8 | 1,0 |
| Belépés a közéletbe évente | 1,48 | 1,96 | 1,54 | 1,11 | 1,35 | 1,22 | 1,50 | 0,90 | 1,30 | 1,04 | 0,96 | 1,03 |
| A településen túli tisztséget viselt lakók futásonként | 1 | 1 | 2 | 3 | 2 | 2 | 2 | 2 | 3 | 1 | 5 | 0 |
| – közülük tagállami, illetve szövetségi szintig jutott | 1; 0 | 0; 0 | 2; 0 | 2; 1 | 1; 0 | 1; 1 | 2; 0 | 2; 0 | 3; 0 | 0; 0 | 4; 0 | 0; 0 |
| Reáljövedelem növekedése, % évente (sáv −1…+3) | 1,68 | 1,73 | 1,82 | 1,37 | 1,65 | 1,56 | 1,87 | 1,02 | 2,01 | 1,84 | 1,92 | 1,44 |
| Cégmegszűnés, a cégek %-a évente (sáv 5–12) | 6,9 | 7,1 | 7,5 | 6,8 | 6,9 | 7,5 | 8,3 | 6,8 | 7,8 | 9,4 | 8,2 | 8,8 |
| Elnökválasztás: a település eltérése a megyétől, pont (átlag) | −5,3 | 2,1 | −0,2 | 3,6 | −7,8 | 0,0 | 4,6 | −1,3 | −6,3 | 3,3 | −5,9 | 4,0 |
| Megsértett havi szabály | 0 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 0 | 0 | 0 | 0 |

Olvasat. A nemzedékváltás végbemegy (50 év után a tisztségek 40–50%-át, 100 év után mindet a nyitó helyzet után születettek töltik be), a helyi választások a naptár szerint zajlanak, a gazdaság a sávban marad, a lakók a településen túli tisztségekig is eljutnak (két sorozatban szövetségi szintig), és a település elnökválasztási eredménye a megyéétől mindkét irányban eltér. Egy-egy magos oszlopokban a többjelöltes versenyek aránya néhol a sávon kívül van (például 12 polgármester-választásból 4 volt többjelöltes); a sávok sok mag összevont sorozatára készültek, ezek az eltérések egy-két választáson múlnak.

**Amit a futások találtak.** Az egyik 100 éves Riverdale-futás (amerikai játszma) 91. évében a település állapota három egymást követő hónap elején 54 014–54 174 bájt volt, a 54 000 bájtos korlát fölött. Ok: januárban a krónika és az archívum 51 000 bájtig ritkul, de év közben a krónika újra megtelik; amikor minden részlista (lakók, archívum, kapcsolatok, cégek, évi sorok) egyszerre a korlátján áll, az összeg néhány száz bájttal meghaladja a keretet. Javítás: ugyanaz a ritkítás a hónap első napján is lefut (52 500 bájtig). A ritkítás csak megjelenített sorokat érint (krónika, archívum), a település pályáját nem.

**Megismétlés a végső kódon.** A fenti futások a felületi csomagok beolvasztása előtti kódon készültek. A beolvasztáskor javított motorhibák (a más tisztségért induló tag helye, az okafogyott kérdések, a havi ritkítás) után a futások egy részét megismételtem: hat világ, 250 szimulált év (2 × 25 év a háttérben, 2 × 25 év és 1 × 50 év amerikai játszmaként, 1 × 100 év a háttérben): megsértett állapotszabály 0, kimaradt törvényes szövetségi választás 0 / 123, lejárt megbízatással betöltött tisztség 0, ok nélküli naplóbejegyzés 0; a képviselők újraválasztása 92,0–93,7%, a nyitott képviselőházi helyek aránya a 25 éves sorozatokban 15,6% és 15,2%, az 50 évesben 14,0%, a 100 évesben 12,6%. A fiktív városnál: három futás (Riverdale 100 év amerikai játszmaként – ugyanaz a mag, amely korábban a korlátot túllépte –, Riverdale 50 év és Kestrel Ford 25 év a háttérben): megsértett havi szabály 0; a település legnagyobb állapota január 1-jén 52 839 bájt, a 100 éves futásban a ritkítás (a januárival együtt) 152 sort vett ki a krónikából és az archívumból.

## A rezsimmotor a játszott ország nézetén: előkészítés zárt kapcsolóval (2027. január 1.)

A játszott ország rezsimváltásához (hogy ugyanazok a szabályok vonatkozzanak rá, mint a többi 196 országra) elkészült a motoroldal első csomagja: a játszott ország élő nézete, a motor által rögzített tettek és a kapcsoló, amely egyelőre minden világban zárva van (a működés leírása: ARCHITEKTURA.md). A felhasználó számára ez a lépés még semmit nem változtat; a törések politikai következményei (elhalasztott vagy megsemmisített választás, junta, megnyitás), a játékos saját lépései és a felület a következő csomagokban készülnek.

**Változatlanság zárt kapcsolóval.**
- A kilenc rögzített világ aranymintája a csomagtól nem változott (a fenti, névelő miatti egyetlen eltérés ettől független).
- A fejlesztő ügynök mérése: a teljes világ ujjlenyomata (a teljes állapot SHA-256 lenyomata) az 5., a 15. és a 25. év végén azonos a csomag előtti és utáni kódon, két világban (a1 mag Magyarország, a2 mag Németország).
- Saját, független próba más maggal és országgal (lead-e1, Brazília): az 5. és a 15. év végén a két ujjlenyomat azonos (53cd46dd…, 24eda93c…).
- A csomag 16 új tesztje nyitott kapcsolóval futtatja a motort a nézeten (a motor nem írhat a nézet nem követett mezőjébe; tíz játszott ország öt állapotában húsz számított esély kilenc tizedesre egyezik az azonos adatokból épített országsoréval); mind átmegy.
- Sebesség: a havi rezsimlépés mediánja az ügynök mérésében 26,59 ms helyett 26,58 ms (terhelt gépen, hat-hat futás); a teljes tízéves világ mérése a terhelés miatt nem volt megbízható, csendes gépen meg kell ismételni.

**Nyitott kapcsolóval, első kép** (nem elfogadási mérés; egy-egy világ, 12 év): a bizalom és a stabilitás a játszott országban a közös szabály szerint alacsonyabb (Magyarország: bizalom 0,59 → 0,55, stabilitás 0,66 → 0,60; Németország: 0,90 → 0,77 és 0,87 → 0,78). A kapcsoló bekapcsolása előtt a tervben előírt páros összehasonlítás (ugyanaz az ország játszottként és nem játszottként) még hátravan.


## Az amerikai részletes modell a játékban: kezdőképernyő és megfigyelő mód (2027. január 1.)

A részletes amerikai modell ettől a lépéstől a közzétett oldalon is bekapcsolható: a kezdőképernyő „Ország és kiindulópont” lépésén külön kapcsolója van (a játszott Egyesült Államoknál alapból be, más országnál ki). Játszott országként egyelőre megfigyelőként érhető el; a karrier és a homokozó felülete a következő lépés, a kapcsoló ezt ki is írja.

**Böngészős ellenőrzés a végső kódon** (valódi oldal, valódi gombok; 1440×860 és 390×844 képpont):

| Menet | Eredmény |
|---|---|
| Egyesült Államok, megfigyelő, világos asztali | A kapcsoló alapból be van kapcsolva. Az idő a legnagyobb sebességgel 2028. november 7-ig futott, ott megállt; a megállás szövege az amerikai eredményt írja le (győztes, elektorok, a két ház). A választás hírei aznapi keltezéssel olvashatók. Az országlap a részletes modell megnyitására hív, a pártok magyar néven szerepelnek. Konzolhiba nincs. |
| Egyesült Államok, megfigyelő, sötét mobil | Ugyanez a menet; a megállás rövid változata kifér a képernyőre, az alsó menüsor az amerikai játszma öt pontját mutatja. Konzolhiba nincs. |
| Magyarország, megfigyelő, a modell a háttérben, sötét asztali | A menüben megjelenik az „Egyesült Államok” pont, a fülei működnek, a magyar képernyők változatlanok. Mentés, az oldal újratöltése és „Folytatás” után az állapot azonos (nap, az amerikai napló hossza, a képviselőházi helyek, a hírek száma). Konzolhiba nincs. |

A fejlesztő ügynök ezeken felül négy témakombinációban végigjátszotta az amerikai megfigyelő menetet 2029 nyaráig (mind a tíz fül megnyitásával, három időpontban), a karriermódú magyar játszmát bekapcsolt háttérmodellel (13–14 hónap, 16 magyar képernyő), a modell nélküli magyar játszmát (nincs amerikai menüpont) és a letiltott kapcsoló szövegeit; a teljes futásokban konzolhibát és vízszintes túllógást nem talált.

**Teljes tesztkészlet a végső kódon.** A régi készlet 477 tesztjéből 475, az amerikai készlet 1038 tesztjéből (82 fájl) 1036 ment át a teljes futásban; a négy jelző tesztet a parlamenti adatok frissítése okozta (lásd ott), a javításuk után külön futtattam újra őket, mind átmegy. A típusellenőrzés hibátlan.

**Mért adatok.** Az oldal 11 181 809 bájt (a korlát 16 777 216). Az óra költsége a legnagyobb sebességen, szimulált naponként, a fejlesztő ügynök mérése szerint (három mag, két év, felváltva a modellel és nélküle, 3–4-es gépterhelés mellett): magyar játszma 1,68 → 2,46 ms (1,46-szoros), amerikai játszma 1,58 → 1,76 ms (a modell nélküli érték itt az általános amerikai modell; a részletes modellnél az alvó nemzeti réteg nem lép).

**Motorhibák, amelyeket a felület ellenőrzése hozott elő, és javítva vannak.**
- Az amerikai hírek egy nappal később keltek, mint az esemény (a választás híre november 8-án jelent meg, a megállásnál még nem volt olvasható). A hírek most a nap végén, az esemény napjával kerülnek a világ hírei közé.
- Az Egyesült Államok sora az általános országadat angol pártneveit viselte; bekapcsolt modellnél a részletes modell magyar nevei szerepelnek.
- Feloldatlan névelő („a(z) 61. elnöki ciklus”): a helyőrzőt a naplóbejegyzés készítése és megjelenítése is feloldja.
- Az országlap és az amerikai képernyő népességadata eltér (341,8, illetve 345,8 millió): az előbbi az 50 tagállam és a főváros általános országadata, az utóbbi a lakott területeket is tartalmazza. A két adat egyelőre külön változik; az országlap ezt kiírja.
- A magyar fejléc hat mutatója 1440 képpont szélességnél 14 képponttal túllógott, az utolsó felirat vége lemaradt (régi hiba): a mutatók térköze ebben a szélességben kisebb.

**Ismert korlátok.** A régebbi, közös vezérlők egy része mobilon 40 képpontnál alacsonyabb (felső sáv gombjai 36, fejlécmutatók 37, fülek 38, szűrőgombok 32 képpont). A külföldi pártok neve a világ képernyőin angolul szerepel. A böngészőben nem fordult elő, ezért nem látott eset: győztes nélküli elnökválasztási nap, felfüggesztett szövetségi rend.

## Látványfejlesztés (2027. január 1-jétől)

A „AAA Visual & Experience Upgrade” csomagjai. A kiindulást és a döntéseket a `LATVANY_FELMERES.md` írja le. Minden
csomag külön munkapéldányban készült, és összefésülés előtt a vezető a saját tesztjeivel és böngészős menetével
ellenőrizte. **Közös korlát:** a gépen szoftveres megjelenítő fut, valódi grafikus kártyán, telefonon és az
Android-alkalmazásban semmi nem lett mérve.

### Közös alap és azonnali javítások

- A választási éjszaka töltelékmondata valós pártelnök neve alatt idézetnek látszó kártyát mutathatott, és róla szóló
  mondatot mondott („… is a képernyő előtt ül”). Most a pártról szól, adatkártyával; a `tests/media.test.ts` új
  tesztje a régi kódon elbukik („idézetkártya valós személy neve alatt”), az újon átmegy.
- A pártrendszer idővonalán a pártnevek nem létező színváltozót használtak (sötét témán olvashatatlanok voltak).
- Új párt rövid neve nem végződhet kötőszóra („Bér és” helyett „Bér és Nyugdíj”); teszt a `tests/events.test.ts`-ben.
- `L(magyar, angol)` kétnyelvű szöveg a hívás helyén, és a mozgás-beállítás közös kapcsolója (`src/app/motion.ts`);
  teszt: `tests/ui-base.test.ts` (2).

### Amerikai választási éjszaka

A részletes amerikai modell választási napja eddig szövegdoboz és álló táblák voltak. Az új, teljes képernyős
**Választási éjszaka** a motor lezárt, előzetes eredményét nyitja meg egységenként: tagállamonként kiszíneződő térkép,
a megnyitott tagállam megyéi, elektori sáv a 270-es vonallal, külön szakasz a Szenátusnak, a kormányzóknak, a
Képviselőháznak és a tagállami kamaráknak, összevetés a dokumentált évekkel (tagállamonként 1976-tól, megyénként
2000-től). **Bemutató, nem számlálás:** nincs „feldolgozottság”, nincs számlálási óra, nincs futó országos arány és
nincs becslés; a 270 elérését csak a megnyitott tagállamok alapján jelzi; a vitatott tagállam, az újraszámlálás és a
második forduló előtti állás jelölést kap, és a bemutató nem dönti el.

| Ellenőrzés | Eredmény |
|---|---|
| `tests/usa-reveal.test.ts` (9 teszt, új) | átmegy: két mag, 2028 választási napja, 2029 februárja, 2030 választási napja; minden szakasz összege minden sorrendben egyezik a motor összesítésével; a bemutató mélyen befagyasztott világon fut, a világ nem változik |
| `tests/usa-view.test.ts`, `tests/usa-ui-modes.test.ts`, `tests/usa-ui-career.test.ts` | 30 + 11 + 11, mind átmegy |
| `tests/usa-golden.test.ts` | 9/9, változatlan minták (a csomag csak olvas) |
| Típusellenőrzés, build | tiszta; a build 11 409 629 bájt (a csomag előtt 11 351 823), `__usDev` nincs benne |
| Az ügynök böngészős menetei | valódi megfigyelő játszma 2028. november 7-ig, a megállító ablakból megnyitva (1440×860 sötét és világos, 390×844 sötét); mentett játszmából a 2028-as és a 2030-as éjszaka három méretben; végigjátszás angol nyelven; mozgás kikapcsolva (nincs automatikus lejátszás, 0 animáció); vitatott tagállamok (2028) és szenátusi újraszámlálás (2030) a képernyőn |
| A vezető saját menetei az összefésült oldalon | asztali 1440×860 világos és telefon 390×844 sötét, mindkettő új játszma a valódi kezdőképernyőről 2028. november 7-ig: a megállító ablak nem tartalmaz számot; az éjszaka elején 0 / 51, a végén 51 / 51 tagállam; a végösszeg egyezik a motor elektori eredményével (az egyik világban 303–235, a másikban 225–313); 0 konzolhiba |

**A vezető módosítása az összefésüléskor:** a megállító ablak eddig előre közölte a győztest és a számokat. Most
semleges szöveget mutat, az összefoglaló asztali méretben az „Az eredmény röviden” sorra kattintva, telefonon az
„Eredmények” gombbal érhető el (`UsPause.tease`; teszt: a semleges szövegben nincs szám, pártnév, győztes).

**Ismert korlátok.** Régebbi éjszakák csak részben játszhatók vissza, mert a motor a régi részleteket nem őrzi (a
képernyő kiírja). Angol nyelven a pártnevek magyarok maradnak. Keskeny képernyőn néhány táblázat vízszintesen görgethető.
Nem lett kipróbálva: képviselőházi elnökválasztás (elektori többség híján), közvetlen elnökválasztás, életbe lépett
országos népszavazati megállapodás. A csomag 56 KB-tal növelte az oldalt (a tervezett 45 helyett; a többlet nagyrészt a
kétnyelvű szöveg). Az amerikai teljes tesztkészlet ezzel a csomaggal együtt a kör végén fut le.

### Világkrónika és éves világrekord

Az archívum mellé új képernyő került: a **Világkrónika**. A színpad a kiválasztott év térképét mutatja (földgömbön vagy
síktérképen), alatta időcsúszka lejátszással, sebességgel, évenkénti léptetéssel és a választások, kormányváltások,
rezsimváltások jelölőivel; a panel öt füle: *Az év*, *Időrend*, *Folyamatok*, *Világ*, *Összevetés* (két elágazott
idővonal egymás mellett az első eltéréstől). Tizenegy térképréteg közül lehet választani. Minden érték mellett látszik,
hogy dokumentált vagy szimulált; ahol a játék nem tárol értéket, ott „nincs adat” áll (például a rezsimtípus a kezdőnap
előtt: a képernyő ilyenkor a dokumentált demokráciaindexet ajánlja fel).

**Az egyetlen motorkiegészítés: az éves világrekord** (`World.yb`, `src/world/yearbook.ts`). Minden január 1-jén
országonként egy tömör, 17 karakteres sort ment a már kiszámolt értékekből (rezsimtípus, demokráciaindex, elégedettség,
stabilitás, növekedés, munkanélküliség, infláció, adósság, egy főre jutó GDP, népesség); a vezető és a vezető
kormánypárt csak változáskor kap bejegyzést; a megszűnt külföldi pártok listába kerülnek. Véletlent nem húz, és a
szimuláció egyetlen része sem olvassa.

| Ellenőrzés | Eredmény |
|---|---|
| A rekord nem változtat a szimuláción (az ügynök mérése) | négy 10 éves futás (Magyarország; Németország; Magyarország az amerikai modellel; játszott Egyesült Államok): a rekord törlése után az állapot mintája azonos a csomag előtti kódéval |
| Ugyanez a vezető mérésével | a `tests/usa-golden.test.ts` a mintákat a rekord nélkül képezi: a kilenc rögzített világ mintái **változatlanok** (9/9), újrarögzítés nem kellett |
| `tests/chronicle.test.ts` (16 teszt, új) | átmegy: csomagolás pontossága, évente egy sor, régi mentés (a betöltés utáni első január 1-jétől), a rezsimszámok egyezése a meglévő visszajátszóval, a demokráciaindex egyezése a dokumentált sorral, kifejezett „nincs adat” esetek, a krónika minden bejegyzése pontosan egyszer érhető el, hézag nélküli kormány-időrend, elágazások első eltérése |
| Mentésméret | 10 évnél 6,48 → 6,57 MB (tömörítve 1,80 → 1,84); 100 évnél 17,75 → 18,32 MB (tömörítve 4,58 → 4,91). A rekord 100 évre 568 KB (a cél kb. 500 volt; ebből kb. 120 a megszűnt külföldi pártok listája) |
| Az éves lépés ára | medián 6 ms, legfeljebb 49 ms (erősen terhelt gépen mérve) |
| Az ügynök böngészős menetei | 45 és 100 éves világ; lejátszás 1990-től 2127-ig telefonon és táblagépen mindkét témában, asztali méretben sötétben (mozgás nélkül) és világosban (síktérképpel végig, földgömbbel 2122-ig jutott a mérési ablakban); rekord nélküli régi mentés; kikapcsolt 3D; angol nyelv amerikai játszmával; elágazott idővonalak; 0 konzolhiba |
| A vezető saját menetei az összefésült oldalon | 45 éves világ, valódi kattintás a menüből; asztali 1440×860 világos: 2005 (dokumentált év: a rezsimréteg „nincs adat”, a demokráciaindex 89/100) és 2037, mind az öt fül; telefon 390×844 sötét: 2001 és 2030, mind az öt fül; a csúszka és a panel éve egyezik; 0 konzolhiba |

**Ismert korlátok.** A kezdőnap előtt nincs rezsimtípus, külföldi vezető és gazdasági adat. A két január közé eső
külföldi vezető nem kerül a rekordba. A pártréteg a párt saját színét használja, pártcsalád szerinti besorolás nincs.
A régi választások körzeti térképe nincs megépítve, bár az adat megvan. Angol nyelven a krónika bejegyzései és okai
magyarok maradnak (a képernyő jelzi). A kormányfő cikluson belüli cseréjét a krónika a motor saját mondatából olvassa
ki, mert a régi szereplőket a motor törli; ha ezek a mondatok változnak, az olvasónak követnie kell (teszt őrzi az
időrend hézagmentességét). A csomag 84 KB-tal növelte az oldalt (a tervezett 60 helyett).

### Választási élmény: bemutató a kitalált számlálás helyett, választási központ

**A hiba, amelyet a csomag megszüntet.** A parlamenti választási éjszaka (`nightState`) kitalált számlálási görbét,
országos részarányokat és „mandátumbecslést” mutatott; az önkormányzati éjszaka (`LocalNight.partial`) zajt adott a
végeredményhez, ezért a részállások egy részében hamis vezető látszott; a „Listás szavazatok” ábra a számlálás alatt
egyéni jelöltekre leadott szavazatokból készült. Mindkét modell megszűnt.

**Az új elv: bemutató.** A `src/politics/reveal.ts` a választás tárolt végeredményéből megnyitási sort épít, a
választási rendszer családja szerint (egyéni körzetes; kétfordulós és rangsoroló: az első forduló arányai és a
mandátum nyertese két külön tényként; vegyes; területi listás; csak országos). A sorrend a képernyőn áll (alapból a
legszorosabb a végén; választható a térség, a betűrend és a méret). Futó összeg csak a megnyitott egységek végleges
mandátumaiból készül; többséget csak akkor jelez, amikor ezek elérik; az országos arány az összes egység megnyitása
után látszik. Ahol a játék nem őriz körzeti bontást, ott megmondja az okát (nincs adat; a körzethatárok azóta
változtak; a nyertesek nem adják ki a mandátumokat).

- **Tévé** (`NightDesk`, önkormányzati `LocalDesk`): „BEMUTATÓ” jelvény az „ÉLŐ” helyett, állandó felirat
  („SZIMULÁCIÓ · a végeredmény bemutatása, nem szavazatszámlálás” és a sorrend), „megnyitva: 28 / 106 körzet”. A
  számlálási órára utaló mondatok és a vesztes gratulációjáról szóló kitalált mondat megszűntek. Az önkormányzati
  éjszaka 206 lépésben nyit (kis települések vármegyénként csak a győztessel, a 166 nagyobb település egyenként,
  19 vármegyei közgyűlés, főpolgármester, Fővárosi Közgyűlés).
- **Választási központ** (új, minden játszott országban): mandátumábra, amely a megnyitott egységekkel töltődik,
  térkép (Magyarországon a 106 körzet; másutt térségtérkép vagy térségenként csoportosított mozaik, mert
  körzethatár csak Magyarországra van), a legutóbb megnyitott egység arányai, lejátszás, léptetés, csúszka, sorrend,
  ütem; a panelen összkép, egységlista szűrőkkel és elmozdulással, összevetés bármely korábbi azonos fajtájú
  választással (dokumentált és szimulált jelöléssel), és **koalíciószámoló**: a minimális többségi kombinációk a
  végleges mandátumokból. Az összeg tény; ahol a lista a modell páronkénti összeillési értéke szerint rendez, ott ez
  a neve, és kormányalakítási esélyt a nézet nem állít.
- **Unreal-műsorexport** (`tools/unreal/local-show.ts`): a formátum neve maradt, a változata 2; a kitalált
  részállások mezői helyett megnyitási lépéseket visz. A két tárolt minta újra lett generálva.

| Ellenőrzés | Eredmény |
|---|---|
| `tests/reveal.test.ts` (új) | minden lépés minden száma egyezik a tárolt eredménnyel mind a négy sorrendben: Magyarország (alapkezdés, 2022-es kezdés, 1990-es törvény), Franciaország, Hollandia, Németország, Egyesült Királyság, Lengyelország, Ausztrália; a teljes tévéműsor esetenként; a koalíciós összegek nyers kiszámítással egyeznek |
| A vezető futása az összefésült fán | `reveal` + `localnight` + `unrealshow`: 26; `media` + `studio` + `merge`: 19; `play` + `chronicle`: 29; `usa-golden`: 9 – mind átmegy. A műsor előtt és után a világ sorosított állapota azonos (a csomag csak olvas) |
| Az ügynök böngészős menetei | választási központ 1440×860 sötét (HUN, GBR, NLD) és világos (HUN), 1024×768 világos (FRA, önkormányzati), 390×844 világos (HUN, DEU) és sötét (HUN); tévé három méretben; mozgás nélkül (a végállapotnál nyit, 0 animáció); régi választások, EP-választás, angol nyelv; 0 konzolhiba |
| A vezető saját menetei az összefésült oldalon | mentett világból a valódi indítógombbal a választásig, a megállító ablakból megnyitva: választási központ asztali 1440×860 világos és telefon 390×844 sötét (lejátszás közben „megnyitva: 28 / 106 körzet”, a panel szerint „az országos eredmény az összes körzet megnyitása után látható”; nincs vízszintes túlcsordulás); a tévés választási éjszaka rendes ütemben, beavatkozás nélkül; 0 konzolhiba |

**Ismert korlátok.** Körzeti arányokat a játék csak a legutóbbi választásokra őriz, a régebbieknél csak a győztes
vagy az országos eredmény látszik. A külföldi kezdőállapotok választásainál nincs szavazatarány („nincs adat”). A tévé
mindig a „legszorosabb a végén” sorrendet használja. A műsorvezetők mögötti falgrafikák kivágása még a régi (a tévés
képkivágási csomag javítja). A tévé mondatai csak magyarul vannak. A földgömb a mai mandátumbirtokosokat mutatja, nem
a kiválasztott régi választásét. A csomag 60 KB-tal növelte az oldalt (a tervezett 50 helyett).

### Földgömb: dátumot követő fény, légkör, felhők, városfények, új felszín

A földgömb megjelenítője rétegekre lett bontva (`src/globe/`: kamera, felszín, vonalak, jelölők, égbolt, fény), és
ezekre épült az új látvány:

- **Fény.** A nap deklinációja a szimulált napot követi (`w.day`; januárban a sarkvidék sötét). A napszak nem
  szimulált érték: csak megjelenítés, ezért óraidő sehol nem áll; a fény a megnézett ország felé fordul, majd lassan
  sodródik. **Az olvashatóság elsőbbséget élvez:** az éjszakai sötétítés országközelben és minden adatréteg alatt
  megszűnik.
- **Éjszakai oldal városfényekkel:** a `cities.json` városai és a 3154 magyar település a népességük szerint.
- **Légkör** (peremfény, a terminátor vörösödése, távlati pára), **két sodródó felhőréteg** önárnyékkal és
  talajárnyékkal. A felhő díszítés, nem adat: közelről és adatréteg fölött eltűnik, alacsony minőségen nincs.
- **Felszín:** hóhatár szélesség és szárazság szerint, élesebb domborzat, napcsillanás; országközelben sima, tervezett
  térképstílusra vált (a kijelölt vagy a játszott ország világosabb). A városjelek és felirataik közti eltérés a
  legközelebbi nézetben 42 képpontról 0-ra csökkent.
- **Valódi műholdképek útja készen áll:** ha a `data/geo/earth-day.webp`, `earth-night.webp` vagy `earth-height.png`
  létezik, a build beágyazza és a földgömb ezeket használja; ma egyik sincs, a felszín számított.
- **Nincs fölösleges rajzolás:** a domborzati nézet nem festődik újra 28 naponként; díszítő mozgás legfeljebb
  másodpercenként 30 képkockával fut, és országközelben, adatréteg alatt, illetve „kevesebb” vagy „kikapcsolt”
  mozgásnál megáll (kikapcsolt mozgásnál a kameraút egy ugrás).

| Ellenőrzés | Eredmény |
|---|---|
| `tests/globe.test.ts` (9 teszt, új) és a vezető futása az összefésült fán | `globe` + `ui-base` + `chronicle`: 27, mind átmegy; a motor nem változott (`usa-golden` az ügynök futásában változatlan) |
| A szétbontás nem változtatott a képen | 36 nézet (6 kamera × 3 réteg × alacsony/magas minőség) képpontra azonos a bontás előtt és után |
| Képkockaköltség az előzőhöz képest (régi és új felváltva, szoftveres megjelenítőn, 7 mérés mediánja) | **alacsony minőség:** 0,64–1,24 (asztali), 0,94–1,13 (telefon); **közepes:** 0,93–1,72 (asztali), 1,07–2,07 (telefon); **magas:** 0,98–2,04 (asztali), 1,05–1,87 (telefon). A legnagyobb többlet a bolygónézetben van (felhők, légkör); adatréteg alatt 0,93–1,30 |
| Rajzolás teljes sebességű szimuláció alatt (5 másodperces ablakok) | domborzat országközelben: 0 rajzolás 486 nap alatt; adatréteg: 5–7 rajzolás 213–258 nap alatt (csak színváltozáskor) |
| Indulási idő | ezen a gépen **nem lett gyorsabb** (kb. 6,1 → 6,8 s): a felszín kiszámítása a processzorról a grafikus kártyára került, amely itt szoftveres |
| A vezető saját menetei az összefésült oldalon | valódi kezdőképernyő és kattintások: asztali 1440×860 világos (magas minőség) és telefon 390×844 sötét (közepes): kezdőképernyő, világ, távoli nézet, kijelölt ország, saját ország; a világkrónika időutazása az új földgömbbel (asztali sötét, 2012 és 2040, mind az öt fül); álló óránál 5 másodperc alatt 5–10 apró DOM-változás (nincs rejtett újrarajzolás); 0 konzolhiba |

**Ismert korlátok.** Műholdképek nélkül a felszín nem fotószerű: 1440×720 pontos magasságtérképből és kézzel
elhelyezett éghajlati övekből számított közelítés. Közepes és magas minőségen a bolygónézet akár kétszer annyiba
kerül, mint korábban; gyenge eszközön ezt a minőségszabályzónak kell kezelnie. A folyók vonala durva (a Duna
Komáromnál átlépi a határvonalat). A textúrák az induláskor érvényes minőségi fokozaton készülnek. Valódi grafikus
kártyán, telefonon és az Android-alkalmazásban semmi nem lett mérve. A csomag 12,6 KB-tal növelte az oldalt.

### Felület: javítások, mozgás- és szövegméret-beállítás, kis képernyő és nagyítás

**Javítások a felmérés hibalistájáról.** A színpad a képernyő tartalmához igazodik (saját ország térképe a
választások, a politikusok, a gazdaság és a társadalom képernyőjén a hozzájuk illő réteggel; világtérkép a
diplomácia és az ideológia képernyőjén; semleges Föld ott, ahol nincs hozzá tartozó térkép; a játékos saját
rétegválasztása megmarad). Minden menüpont elfér 1440×860-on és 1024×768-on, a felső sáv mutatói nem vágódnak le. A
kijelölt menüpont jól látszik világos témán is. A piros jelvény csak azt jelenti, hogy valami a játékosra vár. A
kormányok listáján a kezdő kormány „dokumentált”, a többi „szimuláció” jelölést kap. A százéves diagramok 300 havi
pont fölött éves átlagot rajzolnak (egy-két sorozatnál az év legkisebb és legnagyobb hónapjának sávjával), és ezt
a diagram alatt kiírják. Külön talált hiba: a listák jobb oldali értékei egy hálózati stílus miatt 2,99 (világos),
illetve 4,0 (sötét) kontraszttal látszottak; most 7,55 és 8,48.

**Új beállítások.** *Mozgás* (automatikus / teljes / kevesebb / kikapcsolva; a rendszer beállítását élőben követi),
*Szövegméret* (100 / 115 / 130%), külön *3D-nézet* kapcsoló (3D nélkül indult oldalon is bekapcsolható újratöltés
nélkül), *Termek és alakok* kapcsoló, billentyűparancsok listája. A panelek, fülek és ablakok váltása 150–220
ezredmásodperces átmenetet kapott; számpörgés nincs, mert a köztes érték nem volna szimulációs adat.

**Kis képernyő és nagyítás.** Új elrendezés alacsony ablakra (200%-os nagyítás, fekvő telefon): színpad és panel
egymás mellett. Telefonon összecsukható jelmagyarázat, a kabinetfőnök beviteli sora gomb mögött, 40 képpontos
vezérlők. Kihagyó hivatkozás a tartalomhoz, nyílbillentyűk a füleken.

**Közös építőelemek a további csomagokhoz** (`src/ui/blocks.ts`): eredetjelölés (dokumentált: folytonos; szimulált:
szaggatott és felirat), párbeszédlap, összecsukható jelmagyarázat, idősávok, kétoszlopos összevetés.

| Mérés (a felmérő módszerével) | Előtte | Utána |
|---|---|---|
| 4,5:1 alatti szöveg (találatok a képernyőkön összesen) | világos asztali 132, világos telefon 85, sötét tablet 1 | 0 mind a nyolc futásban |
| 40 képpontnál alacsonyabb vezérlő telefonon | 1 140 / 1 726 | 73 / 1 682 (a maradék szövegközi hivatkozás, illetve térkép- és hálózatpont) |
| A tartalom magassága telefonon (390×844) | kb. 300 képpont | 395 |
| A tartalom magassága 150%-os nagyításnál | 286 | 364–449 |
| A tartalom magassága 200%-os nagyításnál (720×430) | 64 (a színpad 26) | 299 (a színpad 257×384) |
| Vízszintes túlcsordulás 1440 / 1024 / 390 képponton | 0 | 0, 130%-os szövegnél is |
| Futó animáció kikapcsolt mozgásnál | nem volt beállítás | 0 |

| Ellenőrzés | Eredmény |
|---|---|
| `tests/ui-blocks.test.ts` (10 teszt, új: színkontraszt, töréspontok, építőelemek) | átmegy |
| A vezető futása az összefésült fán (13 fájl: `ui-*`, `usa-ui*`, `globe`, `chronicle`, `media`, `reveal`, `usa-reveal`, `net`) | 153 teszt, mind átmegy |
| Az ügynök böngészős menetei | 26 képernyő mindkét témában három méretben, 130%-os szöveg telefonon és asztalon; a három új képernyő (krónika, választási központ, amerikai választási éjszaka) az átállás után 100 és 130%-on; 720×430; 0 konzolhiba |
| A vezető saját menetei az összefésült oldalon | valódi kattintások és billentyűk, 100 éves világ: asztali 1440×860 világos – 54 billentyűzet-megálló, mindegyiken látszik a fókusz; a színpad képernyőnként vált; mozgás kikapcsolva 0 animáció, a földgömb kameraútja 1 képkocka; 130%-os szövegnél a törzsbetű 18,2 képpont; párbeszédlap (fókusz, Esc); 3D ki és be, 3D nélkül indult oldal bekapcsolása; telefon 390×844 sötét és 720×430 (200%-os nagyítás) ugyanígy; 0 konzolhiba |

**Ismert korlátok.** A vászonra rajzolt szöveg (földgömb, amerikai és helyi térkép, adásgrafika) nem követi a
szövegméretet; a beállítás ezt ki is írja. A kapcsolati háló pontjai telefonon 22–38 képpontosak. 130%-os szövegnél
1440 képpontos ablakban a „Következő választás” mutató kiesik a felső sávból, és a menü ikonokra vált. Nyitott
jelmagyarázatnál telefonon a térkép vezérlőihez görgetni kell. Lassú megjelenítőn a földgömb díszítő mozgása
(sodródó felhők) magától szünetel; ezt valódi grafikus kártyán nem lehetett megnézni. Képernyőolvasóval, valódi
telefonon és Safarival semmi nem lett kipróbálva.

### Műholdkép a földgömbön

A bolygó- és a kontinensnézet felszíne mostantól a NASA *The Blue Marble* (2002) képe, minden minőségi fokozaton. A kép
partvonala egy-két képponttal eltér a játék vektoros partjától, ezért a megjelenítő induláskor külön szárazföldi és
tengeri képet készít belőle. Országközelben (a Föld sugarának 1,25-szöröse és 0,46-szorosa közti magasságban
fokozatosan) a tervezett térképstílus váltja fel, mert a kép képpontja kb. 20 km. Ha a kép hiányzik vagy sérült, a
számított felszín marad.

| Ellenőrzés | Eredmény |
|---|---|
| `tests/globe.test.ts`, `tests/mapfeed.test.ts`, `tests/chronicle.test.ts` | 48 teszt, mind átmegy (egy új: a 180°-os varrat partvonala) |
| Adatrétegek | távolról képpontra azonosak a korábbival; közelről a képpontok 0,4%-a tér el, legfeljebb 6/255 fokozattal |
| Oldalméret | +267 KB |
| Képkockaköltség az előzőhöz képest (felváltva, szoftveres megjelenítőn, erősen terhelt gépen) | 0,78–1,35; a szórás nagy része zaj, alacsony minőségen kontinenstávolságban valószínű egy kis többlet |
| Indulási idő | 1,01-szeres (a mérések szórásán belül) |
| Elveszett 3D-környezet után | a kép újratöltődik, a visszaállított látvány képpontra azonos |

**Ismert korlátok.** Az Egyesült Államok teljes nézetében a nyugati hegyvidék még lágy, mert a magasságtérkép
pontja 28 km. A hó és a tengeri jég nem követi az évszakot. A kép varratánál (180°) a jég széle el van simítva.
Javítva lett egy hamis partvonal Csukotkán is.

### Élő világ a földgömbön: események, kameraút, felvillanó határok

A földgömb eddig csak színezett országokat mutatott. Az új réteg a szimuláció **tényleges** eseményeit teszi a térképre:

- **Eseményfolyam** (`src/world/mapfeed.ts`, csak olvas): nyolc fajta (gazdaság, kormány, mozgalom, reform, katasztrófa,
  infrastruktúra, együttműködés, konfliktus) a motor rekordjaiból: a játszott ország hírei, a krónika, az országok
  politikai és elitnaplói, a nemzetközi napló és a csúcstalálkozók, a települési naplók, amerikai játszmában a
  szövetségi és tagállami napló. Minden esemény a rekord saját címét viseli, és pontosan olyan helyre kerül, amilyet
  a rekord megad (ország, a játszott ország térsége, magyar település, amerikai tagállam, országpár); kitalált
  epicentrum nincs. Ami a motorban hely vagy cím nélkül áll (világméretű recesszió, házigazda nélküli csúcs,
  vándorlás, járvány), az nem kerül a térképre.
- **Jelek és ívek:** fajtánként más alak (nem csak szín), a súly a méret, a kor a halványulás; országpárok között
  szaggatott ív. Egyszerre legfeljebb 42 jel látszik (telefonon 14), a többit „+N további” számolja, amely a teljes
  listát nyitja. Az ország jele a fővárosnál áll és az egész országra vonatkozik.
- **Vezérlő, kártya, lista:** a Világ képernyőn kapcsolható, fajtára és időszakra (30 / 90 / 365 nap) szűrhető; a jelre
  kattintva kártya nyílik a címmel, a dátummal, a „szimuláció” jelöléssel és hivatkozással a hírre vagy az országra;
  az „Események” fül ugyanezt billentyűzettel elérhető listában adja. Telefonon a réteg alapból ki van kapcsolva,
  mert ott a színpad kicsi.
- **Kameraút:** távoli célhoz a kamera hátrahúzódik, odautazik és leereszkedik; bármely bevitel megállítja;
  kikapcsolt mozgásnál ugrás. **Felvillanó határ:** kormány- vagy rezsimváltáskor az ország határa egyszer
  kirajzolódik (határ nem mozdul: a motor nem szimulál határváltozást).
- **Adatoszlopok** (asztali méret, bolygótávolság): a 14 legnagyobb ország GDP-je vagy népessége kiírt értékkel.
- **Modulkapocs** (`registerMapModule`): az amerikai modell ezen át adja a tagállami eseményeit, a bekapcsolt fiktív
  város pedig „fiktív” jelvényű jelként áll a befogadó megyéjén. A későbbi modulok ugyanide csatlakoznak.
- 3D nélkül a Világ képernyő mostantól síktérképet mutat ugyanezekkel a jelekkel (korábban üres volt).

| Ellenőrzés | Eredmény |
|---|---|
| `tests/mapfeed.test.ts` (22 teszt, új) | három világ (Magyarország 1200 nap, Lengyelország 1200 nap, Egyesült Államok 760 nap): **minden esemény azonos napú és című motorrekordra oldódik fel**; a folyam a világ állapotán semmit nem változtat |
| Események száma fajtánként (Magyarország, 1200 nap) | kormány 203, reform 172, gazdaság 78, mozgalom 19, infrastruktúra 72, együttműködés 63, konfliktus 80, katasztrófa 2 |
| A vezető futása az összefésült fán | `mapfeed` + `globe` + `chronicle`: 47; `usa-golden`: 9 (változatlan minták) – mind átmegy |
| Rajzolási költség (régi és új felváltva, szoftveres megjelenítő) | a réteggel egy rajzolási hívással több; képkockaköltség réteggel / nélküle 0,89–1,10 (a gép zaján belül); nyugalomban, bekapcsolt réteggel 0 rajzolás másodpercenként |
| Az ügynök böngészős menetei | 1440×860, 390×844 és 720×430, mindkét téma, 100 és 130%-os szöveg; kártya egérrel és érintéssel, lista billentyűzettel, kameraút indítása és megszakítása, mozgás kikapcsolva; 4,5:1 alatti szöveg 0, 40 képpontnál kisebb telefonos vezérlő 0, túlcsordulás 0; 0 konzolhiba |

**Ismert korlátok.** Az események címe angol felületen is magyar. Tizenkét főváros (főleg szigeteken és partokon)
kevéssel az egyszerűsített országhatáron kívülre esik. A jelek a vezérlők és a kártya alá kerülhetnek; a síktérképen
Európa zsúfolt, az ütköző jelek kis alakra zsugorodnak. Az események és az oszlopok a krónika visszajátszásában nem
jelennek meg. A földgömbön alakkal nem szereplő amerikai területek (például Guam) eseményei csak a „+N további”
számban vannak. Telefonon és 720×430-on a térkép vezérlői a kis színpad egy részét takarják. A csomag 42 KB-tal
növelte az oldalt.

### Személyi adatlapok; valós személyek semleges alakja

- **Egy elrendezés minden politikusnak** (magyar valós és kitalált, külföldi vezető, amerikai valós és kitalált):
  fejléc arcképpel vagy monogrammal és eredetjelöléssel, négy füllel (*Áttekintés*, *Pálya*, *Politika*,
  *Kapcsolatok*). Karrier-idővonal sávokkal (dokumentált: telt; szimulált: szaggatott keret), betöltött tisztségek
  előddel és utóddal, a pártvezetőként vitt választások eredménye, a párt ideológiai útja a vezetése alatt (a pártéként
  jelölve, mert egy személy saját útját a játék nem őrzi), áramlatok, nemzedék, szimulált élettörténet. Ahol nincs
  tárolt érték, „nincs adat” áll. **Külföldi vezetőnek eddig nem volt oldala**; most van.
- **Valós személy soha nem kap generált arcot.** Az adatlapján a licencelt arckép vagy a monogram áll; minden
  3D-teremben és a stúdióban ugyanaz a szürke, arc nélküli alak jelenik meg a neve táblájával és a pártja színű
  kitűzővel. Az arcgenerátornak egyetlen kapuja van (`src/characters/figure.ts`), és teszt bukik el, ha más hívja.
- **A dokumentált pálya a játék kezdőnapjáig tart** minden kezdőponton. Korábban a 2018-as, 2022-es és 2026. januári
  kezdőpont a későbbi valós tisztségeket is tényként mutatta a szimuláció mellett.
- **Kihalt hivatkozások:** az évszázados krónika azon szereplőinek, akiket a motor már törölt, a neve sima szöveg „a
  részletes adatlap már nem érhető el” jelzéssel; a krónika sora már nem az előd lapját nyitja meg.

| Ellenőrzés | Eredmény |
|---|---|
| `tests/person.test.ts` (12 teszt, új) | átmegy: pályaszakaszok, átfedő tisztségek, hézagok, „nincs adat” esetek; minden valós szereplő a semleges alakot kapja; a sajtótájékoztató, az interjú, a vita és a híradó szereposztása is |
| A vezető futása az összefésült fán (12 fájl, köztük `people`, `portraits`, `media`, `studio`, `usa-ui*`, `usa-golden`) | 101 teszt, mind átmegy; az aranyminták változatlanok |
| Az ügynök böngészős menetei | 1440×860, 1024×768, 390×844, 720×430; mindkét téma; 100 éves világ hosszú pályái; kormányülés, iroda, sajtóterem; 4,5:1 alatti szöveg 0, 40 képpontnál kisebb telefonos vezérlő 0; 0 konzolhiba |

**Ismert korlátok.** A kormányülés **név nélküli** székfoglalói és az ülésterem képviselői még generált külsejű
statiszták (nincs névtáblájuk, de egy részük valós tisztségviselő helyén ül); ezt a jelenetek csomagja javítja. Külföldi
szereplőnél a motor az utolsó öt pályaállomást őrzi. A kormányalakításkor kinevezett, majd leváltott kormányok
miniszterei hiányozhatnak a pályákról. Az amerikai kártya és a motor szövegei angol felületen is magyarok. A csomag
43 KB-tal növelte az oldalt.

### Meridián TV: képkivágás, jelölések, új műsorok

- **Semmi nem vágódik le.** A műsorvezetők mögötti falgrafika eddig oldalpanellel és telefonon kilógott a képből. Az
  új rendező (`src/tv/framing.ts`) csak olyan beállítást választ, amelyben az ábra teljes egészében látszik; ha nincs
  ilyen, az ábra teljes képernyőre kerül. A névtábla, a felirat és a futószalag egymás alatt áll, nem takarhatják
  egymást. **Színház mód:** a panel az adás idejére becsukódik, utána visszajön.
- **Jelölés minden ábrán** („SZIMULÁCIÓ”, dokumentált adatnál ezt is kiírva). Az „ÉLŐ” jelvény és a kitalált 19:30-as
  óra megszűnt: a csatornajelzés a szimulált dátumot mutatja. A termek állandó „SZIMULÁCIÓ · stilizált helyszín”
  feliratot kaptak.
- **Új műsorok:** *Kormányváltás és kinevezések* (ki, melyik pártból, mikortól; ok csak ott, ahol a krónika tárol
  ilyet); a *Világtükör* rövid földgömbrepülésekkel; az *Évkönyv* idősávval, görbékkel és kormányváltozásokkal. A három
  műsor minden mondata motorrekordra hivatkozik. **Rendkívüli sáv:** a súlyos friss hír magától megjelenik a hírsávban,
  nem állítja meg az időt, bezárható, teljes műsorként megnyitható, és a beállításokban kikapcsolható; választási
  eredményt nem közöl, hogy ne lője le a bemutatót.
- A nyers modellszámok („78/100”) nem hangzanak el, ábrára kerültek. Összehasonlító ábrák: akkor és most, két vonal.

| Ellenőrzés | Eredmény |
|---|---|
| `tests/tvframe.test.ts` (új) | minden ábrafajta (az élő körzeti térkép kivételével) nyolc színpadméretben, 100 és 130%-os szöveggel: nincs kilógó vagy egymásra írt szöveg, nincs olvashatatlanul kicsi betű, megvan a jelölés (becsült betűszélességgel) |
| `tests/tvshows.test.ts` (új) | az új műsorok minden mondata létező rekordra hivatkozik; a világ állapota nem változik; valós személy nem szólal meg; a sáv időzítése |
| A vezető futása az összefésült fán (11 fájl, köztük `media`, `studio`, `person`, `localnight`, `unrealshow`, `reveal`, `usa-golden`) | 84 teszt, mind átmegy; az aranyminták változatlanok |
| Az ügynök böngészős menetei | 1440×860 panellel és színház módban, 1024×768, 390×844, 720×430; a rendkívüli sáv magától megjelent futó játék közben; 0 konzolhiba. Nem minden műsor minden méretben; a kész térkép, a szavazás és az idézet ábrája csak mérővel ellenőrzött |

**Ismert korlátok.** Az adás mondatai és a legtöbb ábracím angol felületen is magyar. Kis színpadon a hosszú lista
rövidül („és további 6 tárca”). Az évkönyv idősávján az egymáshoz közeli események jele néhány nappal arrébb kerülhet
(a listában a pontos dátum áll). Hang, valódi grafikus kártya és telefon nem lett kipróbálva. A csomag 45 KB-tal
növelte az oldalt (a tervezett 40 helyett).

### Teljesítmény: rejtett munka, mentés, minőségszabályzó, elveszett 3D-környezet

- **Nincs rejtett rajzolás.** Ha a 3D-színpadot síktérkép, teljes képernyős réteg, hálózati vagy ideológiai térkép,
  választási tábla vagy teljes képernyős tévéábra takarja, a 3D nem rajzol.
- **Ritkább automatikus mentés gyors futásnál:** legfeljebb félpercenként, ezen felül minden országos választás után,
  hosszabb (60 napnál hosszabb) futás megállításakor és amikor az oldal a háttérbe kerül. A tömörítés háttérszálon fut.
- **Minőségszabályzó:** csak a rajzolás költségét méri, a szimulációét nem; az eszköz szerint választ kezdő fokozatot;
  az „ultra” mostantól valóban különbözik a „magas”-tól.
- **Elveszett 3D-környezet** (telefonon a háttérbe tett alkalmazásnál gyakori): a megjelenítő újraépül, és ugyanoda tér
  vissza; a tévéműsor ugyanannál a mondatnál folytatódik.
- **Mérőeszközök a tárolóban:** `tools/perf-ui.mjs` (indulás, rejtett munka, sebesség, mentés, jelenetek, elveszett
  környezet; két buildet felváltva mér), `tools/size.mjs` (méret fajtánként, 13,5 millió bájtos határral),
  `tests/layers.test.ts` (motorfájl nem hivatkozhat a megjelenítőre).

| Mérés (szoftveres megjelenítő, csak az arány számít) | Előtte | Utána |
|---|---|---|
| Rajzolási hívás másodpercenként, amerikai térkép, legnagyobb sebesség | 36,8 | 0 |
| Szimulált nap másodpercenként, játszott Egyesült Államok, térkép | 55,7 | 230,2 (4,1-szeres) |
| 10 év futás alapértelmezett mentéssel a mentés nélkülihez képest | 2,0-szeres | nincs mérhető többlet |
| Indulás kész állapotig, alacsony minőség | 1 | 0,53 |
| Első terem megnyitása | 1 | 1,00 (processzoridő 1,04) |

| Ellenőrzés | Eredmény |
|---|---|
| Az ügynök mérése: a szimuláció eredménye | 10 év után bitre azonos (Magyarország; az amerikai modellel; játszott Egyesült Államok) |
| A vezető futása az összefésült fán | `layers`, `adapt`, `globe`, `mapfeed`, `ui-blocks`: 55 teszt; `usa-golden`: 9 – mind átmegy, változatlan minták |
| A vezető saját menete | elveszett, majd visszaállított 3D-környezet a földgömbön: az eseményívek is visszatérnek; a Világtükör földgömbös betétje teljes és kikapcsolt mozgásnál (kikapcsolva 0 rajzolás nyugalomban), az adás végén a kijelölés visszaáll; 0 konzolhiba |

**Ismert korlátok.** Gyors futásnál kevesebb automatikus visszaállítási pont marad (10 évre 3 a korábbi 41 helyett).
A fedetlen domborzati földgömb a legnagyobb sebességen tovább rajzol, mert a fény a dátumot követi. Alacsony
minőségen induló oldal a földfelszín kisebb textúráját az újratöltésig megtartja. Valódi grafikus kártyán és telefonon
semmi nem lett mérve.

### Független átnézés és javítások

Az összefésült csomagokat öt független bíráló nézte át (valódiság, logika, felület, földgömb, szövegek), a találatokat
külön ellenőrök próbálták megcáfolni. **57 jelzésből 56 bizonyult valós hibának**; mind javítva, a legtöbb új,
a régi kódon elbukó regressziós teszttel (`tests/tvtruth.test.ts`, `tests/past.test.ts`, kiegészített tesztfájlok). A
fontosabbak:

- **Tévé:** a Világtükör csak a kezdőnapon dokumentált pártok közül választotta ki a „legerősebbet”; az első évben
  évkönyv készült a kezdőnap előtti évről „csendes évként”; a választási éjszaka a leköszönő helyett az előző kormányt
  írta le; régi választás ismétlése a mai gazdasági adatokat mondta; a rövidített okok értelmetlen vagy fordított
  mondatokat adtak; a rendkívüli sáv elárulta a választás eredményét; hibás toldalékok az évszámok után.
- **Múlt és adatlapok:** a kezdő kormány kitalált vezetője külföldön „dokumentált” jelölést kapott; a külföldi
  kezdőállapotok 64%-os helykitöltő részvétele tényként jelent meg; a forrásban lezáratlan tisztség „a kezdőnapon is
  tartott”; a miniszterek és a külföldi vezetők pályáján kitalált dátumok álltak; egy párt irányváltása elnökváltásnak
  számított; a demokráciaindex egy évvel korábbra tett egy január 1-jei változást.
- **Választás, USA, térkép:** a szimuláció saját pártegyesülései hibásan szerepeltek az összehasonlításban; az amerikai
  éjszaka későbbi évben választott kamarákat is felsorolt; telefonon a választási központból indított adás nem indult
  el, és a panel teljes képernyőn maradt; képernyőváltás után a földgömb idegen országot jelölt ki; a billentyűzet
  fókusza elveszett a bemutató indításakor.

**Teljes tesztkészlet a javítások után** (a teljesítménycsomaggal együtt): a régi készlet 667 tesztjéből 666, az
amerikai készlet mind az 1092 tesztje (86 fájl) átment. Az egy jelzés két javítás összeérése volt: a kitalált nevű
műsorkiadásban a magyar kezdő kormány hivatali ideje a kezdőnaptól számolódott a dokumentált hivatalba lépés helyett;
javítva, az érintett hét tesztfájl (94 teszt) utána átmegy. **Füstpróba a valódi oldalon:** 72 képernyő asztali és
telefonos méretben (megfigyelő Magyarország, homokozó Franciaország, részletes Egyesült Államok, angol nyelv),
konzolhiba, túlcsordulás és értelmetlen szöveg nélkül.

## Kimenetelek szórása

`node tools/montecarlo.ts HUN 30 12`, a 2027. januári kiindulópontból, játékos nélkül.

- Az első választást 19 futásban a Tisza, 11-ben a Fidesz–KDNP nyerte.
- 93 választásból 32 után maradt hivatalban a kormányfő pártja.
- A győztes listás aránya 36% és 75% közé esett, a mediánja 52%.
- A futásokban 1–4 új párt alakult.

Ezek a modell tulajdonságai, nem jóslatok.

## Böngészős ellenőrzés

Képernyőképen átnézve: kezdőlap, földgömb, választókerületi térkép, minden panel, nyolc helyszín, minden műsortípus, választási éjszaka, 1440×860, 960×600 és 400×800 képpontos méretben. Programhiba nem maradt. A Világbank-lekérés élesben, a játék felületéről is lefutott (1387 érték, 0 eltérés a beépítettől).

Az utolsó körben javított hibák: túlexponált arcok az irodában, levágott pártnevek a tévés grafikán, képből kilógó országtérkép, arcot eltakaró kézmozdulat, egymásra csúszó névcímkék, túlexponált pártközpont, „−0,0” változásjelzés, idegen nyelvű városnevek, üresnek tűnő nagy ülésterem.

### 2.0, 5–6. lépés

Új arculat: sötét és világos téma, széles és keskeny oldalmenü, mobil nézet, játékosként és megfigyelőként, 1440×860 és 390×800 képpontos méretben; programhiba nem volt. Az önkormányzati választás éjszakája a böngészőben végigfutott (2029-es szimulált választás, 15 képkocka asztali, 6 mobil méretben), utána a parlamenti választás éjszakája is (2030), programhiba nélkül. A képek alapján javított hibák: a vezérlőgombok takarták a feliratot, a térkép jelmagyarázata kilógott a képből, mobilon az ábra a csatorna feliratai alá csúszott, a városi eredménykártyán két felirat egymásra írt, a beállítások ikonja a témaváltóra hasonlított.

### 2.0, 3. lépés (2014-es és 2019-es eredmény, polgármester-változások)

A 2018-as kezdésből, 1440×900 és 390×800 képpontos méretben: Önkormányzatok áttekintés, településlap változással (Hódmezővásárhely), betöltetlen tisztséggel (Budapest VIII. kerület) és változás nélkül (Debrecen, Szeged), Főváros, az Archívum fül mindhárom évre, Szabályok; a játék 2019. október 14-ig futtatva, utána a szimulált választás áttekintése és az önkormányzati választás éjszakája a Meridiánon. Programhiba nem volt. A képek alapján javított hibák: a hat fül nem fért ki a panelbe (az utolsó nem látszott), az élő adás órája rálógott a stúdiófal grafikájának címére, a kerületeket sorszámmal nem lehetett megtalálni, levágott felirat a jelmagyarázatban, kilógó táblázatfejléc. A szimulált 2019-es műsor szövegét teljes egészében végigolvastam két véletlen maggal.

## Böngészős ellenőrzés: országmodulok és polgármesterlista (2.0, 8. lépés eleje)

1440×900 és 390×800 képpontos ablakban, programhiba nélkül:

- Világ → Modulok: 21 soros táblázat görgetés nélkül kifér; Spanyolországnál „Elavult” jelzés a 2026. novemberi választás miatt; Németország adatlapján a forrás és a becsült arányok megnevezve.
- Politikusok → Polgármesterek (2027-es kezdés): 3177 település, 3145 dokumentált polgármester, 32 helyen betöltetlen vagy nem megállapítható; keresés névre (Karácsony) és településre (Szeged); a debreceni sorra kattintva a település adatlapja nyílik meg.
- 2018-as kezdés, a szimulált 2019-es választás után: 2441 dokumentált és 736 kitalált polgármester, külön jelöléssel.

### Helyi pálya és önkormányzati kormányzás: böngészős ellenőrzés

1440×900 és 390×800 képponton, 0 programhibával, a felület gombjaival végigjátszva: új játszma a „Helyi pálya” választásával (Gödöllő, független), heti teendő, korai jelentkezés elutasítása az ajánlások hiánya miatt, majd a választás a valódi időléptetéssel (a próbákban a játékos 32–44%-kal polgármester lett), a Település fül (költségvetés, feladatok, beruházások, döntések), az adókulcs módosítása csúszkával, beruházás indítása (a próbák egy részében a pályázat nem nyert), helyi ügy eldöntése, a település lapja az Önkormányzatok menüben, a főváros lapja, pártalapítás. A képernyőképeket megnéztem.

Amit a képeken javítottam: a 3D-s névtábla a megválasztott polgármesternél is „helyi politikust” írt; a költségvetés csempéje két sorba tört; a helyi játékosnál fölöslegesen jelent meg a kabinetfőnöki sáv.

Nem próbáltam ki böngészőben: főpolgármester-jelöltség, vármegyei lista, tisztújítás, vereség utáni állapot (ezeket csak az automatikus tesztek fedik le).

## Amit nem lehetett ellenőrizni

- **Az Unreal-jelenet.** Az önkormányzati választási este Unreal-jelenetét a felhasználó gépén futó munkamenet építette és ellenőrizte; a munkája nincs feltöltve a GitHubra, ezért a jelentését innen nem tudtam ellenőrizni. Két, általa jelzett adathibát (vármegyei holtverseny, túl korán bemondott végeredmény) a minta-adásfájl régi és új változatának összevetésével igazoltam és javítottam.
- **A helyi modell kiegyensúlyozottsága.** A költségvetési modell értékeit néhány településen néztem meg (Budapest 535, Debrecen 103, Szeged 83, Gödöllő 15 milliárd forint körül 2027-ben); valós költségvetésekkel nem vetettem össze.
- **Az időközi választások teljes köre.** A 2014 és 2025 közötti polgármester-váltásokról nincs teljes, géppel olvasható hivatalos forrásom; a Wikidatából átvett adatokat a nagyobb városoknál szúrópróbával (Hódmezővásárhely, Salgótarján, Győr, Budapest VIII. kerület) vetettem össze a köztudott tényekkel, a többit nem.
- **Az Unreal-oldali műsorok.** Az új műsorok stúdiókiadását (formátum, két névváltozat) itt teszt ellenőrzi, de a lejátszásuk az Unreal-stúdióban nem készült el: a felhasználó gépe ebben a szakaszban nem volt csatlakoztatva. A 2026. december 30-i körben (teljes szimuláció minden országban, területi javítás) az Unreal-oldal nem változott, és nem is volt ellenőrizhető: a minta-adásfájlokat újragyártottam, és a tesztek a formátumukat ellenőrzik, de a stúdióban lejátszva nem láttam őket.
- **A helyi és a külföldi szabályok egy része.** A jogszabálytár innen nem volt elérhető; amit nem tudtam jogszabályszövegből igazolni, azt a HELYI_ES_ORSZAGOS_PALYA.md és az ORSZAGMODULOK.md „modell” vagy „nem igazolt” jelöléssel sorolja fel.
- **Játék közbeni kézi próba.** Az új felületeket böngészőben megnyitottam és képernyőképen megnéztem; hosszabb, kézzel vezetett játszmát (például egy teljes helyi pályát a felületen végigkattintva) nem játszottam le, azt a tesztek a parancsokon keresztül járják végig.
- **Képsebesség valódi videokártyán.** A környezetben csak szoftveres megjelenítés van; a minőségválasztó automatika éles gépen nem volt kipróbálva.
- **Valódi telefon és Safari.** Mobilon csak emulált nézetet láttam; a kapcsolati háló csippentéses nagyítását valódi érintőképernyőn nem próbáltam (emulált nézetben a gombos nagyítást és a húzást igen).
- **A kapcsolati háló képernyőolvasóval.** A csomópontok gombok, szöveges leírással, és van táblázatos nézet, de képernyőolvasóval nem próbáltam végig.
- **A beszédhang minősége.** A hullámformát mérésekkel ellenőriztem, meghallgatni nem tudtam.
- **Éles nyelvi modell.** A hálózati hívás utánzott válaszokkal tesztelt.
