# Repertoire Tracker 6.1 – „Egy mű – négy nézőpont”

Natív, offline működő Android-alkalmazás hangszeres zenészeknek, az **Integrált Repertoáralapú
Zenetanulás (IRZ)** szemléletében. Minden zenemű egy **világ**, amelyet négy nézőpontból járhatsz be:

- **Játszom** – előadás, technika, interpretáció, ütemtérkép;
- **Megírom** – zeneszerzés, harmonizálás, ellenpont;
- **Rögtönzöm** – improvizáció a mű saját anyagából;
- **Hallom** – hallásfejlesztés, formai és zenei elemzés.

Ezek nem külön modulok: ugyanannak a műnek ugyanazt az ütemét mutatják másképp. A műhöz szabad számú
**komplexitási szint** tartozhat, mindegyik saját teljes kottával, és a szintváltás ott folytatódik,
ahol a zenében jártál. A zenei gondolatok (harmóniai sémák, szekvenciák, kadenciák, ellenpontmodellek…)
**tudáshálóvá** kapcsolják össze a repertoárt, a saját darabokat és a rögtönzéseket.

A korábbi verziók minden értéke megmaradt: az ütemtérkép, az anticipációs láncolás (4.0), a filmszerű
ünneplések és élő világok (5.0), a Rest-Pause gyakorlás (5.1), a Zenei felfedezés (3.0). A teljes
koncepció: [docs/IRZ_6.0.md](docs/IRZ_6.0.md).

> **Ne a képernyő előtt tartsd a zenészt. Hozd meg a kedvét a zenéléshez.**
> Minden fény, ritkaság és ceremónia valódi, a zenész által dokumentált haladásból fakad.
> Nincs elveszíthető streak, XP-vesztés, kötelező napi teljesítmény, végtelen görgetés,
> lejáró jutalom, szerencsejáték-szerű jutalmazás és manipulatív értesítés.

| A mű világa | Játszom | Munkaasztal | Tudásháló |
|---|---|---|---|
| ![](docs/screenshots/v6/work.jpg) | ![](docs/screenshots/v6/realm_play.jpg) | ![](docs/screenshots/v6/desk.jpg) | ![](docs/screenshots/v6/atlas.jpg) |

*(A munkaasztal képén a hangjegyrács látszik, mert a tesztkörnyezetben nincs WebView; telefonon a MusicXML valódi kottaképként jelenik meg.)*

| Mai szál | Hallás után | Projektek | Univerzum |
|---|---|---|---|
| ![](docs/screenshots/v6/thread.jpg) | ![](docs/screenshots/v6/ear.jpg) | ![](docs/screenshots/v6/projects.jpg) | ![](docs/screenshots/v6/home.jpg) |

| Univerzum | Felfedező nézet | Legendás kártya | Ritkasági keretek |
|---|---|---|---|
| ![](docs/screenshots/v3/universe_home.jpg) | ![](docs/screenshots/v3/universe_explorer.jpg) | ![](docs/screenshots/v3/card_detail.jpg) | ![](docs/screenshots/v3/card_rarities.jpg) |

| Csillagok gyúlnak | Előtte / utána | A kártya felemelkedik | Szintlépés |
|---|---|---|---|
| ![](docs/screenshots/v3/reward_stars.jpg) | ![](docs/screenshots/v3/reward_before_after.jpg) | ![](docs/screenshots/v3/reward_card.jpg) | ![](docs/screenshots/v3/reward_level.jpg) |

| Zenei felfedezés | Egy mű részletei | Hét világ | Gyűjtemény |
|---|---|---|---|
| ![](docs/screenshots/v3/discovery.jpg) | ![](docs/screenshots/v3/discovery_detail.jpg) | ![](docs/screenshots/v3/worlds.jpg) | ![](docs/screenshots/v3/collection.jpg) |

| Nyugodt Flow | Ütemtérkép | Vizuális élmény | Magyarul, 360 dp, 130% |
|---|---|---|---|
| ![](docs/screenshots/v3/flow.jpg) | ![](docs/screenshots/v3/piece.jpg) | ![](docs/screenshots/v3/settings_visual.jpg) | ![](docs/screenshots/v3/hu_universe.jpg) |

## Telepítés

A telepíthető APK: [`dist/RepertoireTracker-6.1.0.apk`](dist/RepertoireTracker-6.1.0.apk)
(Android 8.0+, kb. 4,1 MB). Telefonon nyisd meg a fájlt, és engedélyezd az „ismeretlen
forrásból” történő telepítést. Regisztráció és fizetős szolgáltatás nem kell.
Az 1.0–6.0 bármelyike fölé telepítve frissítésként települ: az adatbázis biztonságos migrációval
(1 → 2 → 3 → 4 → 5) megőrzi az összes művet, előzményt, időt, naplót, XP-t és trófeát. A 6.0-s
migráció csak új táblákat hoz létre; a meglévő adatok egyetlen oszlopához sem nyúl.

**Az 5.0.2 javítja** a Gyakorlás fül összeomlását, amely akkor jött elő, ha a repertoárban egy
még soha nem gyakorolt darab is volt. Ugyanez a hiba a Flow és a Láncolás indításánál, a kézi
időnaplózásnál, a kezdőlapon és az értesítéseknél is előjöhetett.

**Ha az app váratlanul bezárul** (5.0.1 óta): a következő indításkor egy ablak mutatja a hiba
műszaki leírását. Ebben az app saját feljegyzése és az Android rendszerének feljegyzése
szerepel; az utóbbi a telefon grafikus motorjában történt összeomlást és a memóriahiány miatti
bezárást is rögzíti. A „Másolás” vagy a „Megosztás” gombbal ez elküldhető a fejlesztőnek.
Semmi nem megy el magától, és a leírás nem tartalmaz repertoárt, jegyzetet vagy más
személyes adatot.

**A kották és felvételek a telefonon maradnak.** A telefon saját felhőmentése az adatbázist viszi, a
fájlokat nem (azok túl nagyok lennének). Teljes mentés: Beállítások → Adatok → „Teljes mentés kottákkal” (ZIP).

**Internet csak egy esetben kell:** ha a Zenei felfedezésben bekapcsolod az élő
IMSLP-keresést és beírsz egy keresőkifejezést. Ilyenkor kizárólag a keresőkifejezés megy az
imslp.org nyilvános API-jához; személyes adat soha. A Beállításokban az online keresés
teljesen kikapcsolható; a beépített katalógus és az ajánlások offline működnek.

Az első indításkor a **„Minta repertoár betöltése”** gomb egy orgonarepertoárt tölt be
(Bach, Franck, Duruflé, Vierne, Widor és mások) hónapnyi előzménnyel, hogy minden képernyő
kipróbálható legyen. A saját adatok bevitele előtt a Beállítások → Adatok → „Minden adat
törlése” gombbal eltávolítható (előtte automatikus pillanatkép készül).

## Újdonságok a 6.1-ben – a világ térben él

| Séta a világban | Döntött galaxis | Érem a kézben | Mű a térben |
|---|---|---|---|
| ![](docs/screenshots/v61/visit.jpg) | ![](docs/screenshots/v61/galaxy.jpg) | ![](docs/screenshots/v61/medal.jpg) | ![](docs/screenshots/v61/work.jpg) |

| Elvarázsolt Erdő | Arany Katedrális | Kozmikus Szimfónia | Szent Rezonancia |
|---|---|---|---|
| ![](docs/screenshots/v61/forest.jpg) | ![](docs/screenshots/v61/cathedral.jpg) | ![](docs/screenshots/v61/symphony.jpg) | ![](docs/screenshots/v61/organ.jpg) |

- **Hét bejárható 3D-világ** a valódi napszak fényében. Fülváltáskor a kamera a világ egy másik helyére repül.
- **Séta:** Világok → „Séta”. Körülnézhetsz, lépkedhetsz, átállíthatod a napszakot, vagy vezetett sétát kérhetsz.
- **Térbeli galaxis és tudásháló:** két ujjal dönthető, forgatható; a biztosabb mű magasabban lebeg.
- **Forgatható érmek** fémből és zománcból, a hátukon a megszerzés napjával.
- Kikapcsolható: Beállítások → Vizuális élmény → „Térbeli világ (3D)”. Android 10-től működik, régebbi
  telefonon a korábbi festett képek maradnak.

Részletek: [docs/WORLDS_6.1.md](docs/WORLDS_6.1.md), ellenőrzés: [docs/QA_6.1.md](docs/QA_6.1.md).

## Újdonságok a 6.0-ban – a mű a középpont

**Egy mű, egy felület.** A mű megnyitása a saját világába visz: fent a csillagképe, alatta egymás
fölött a komplexitási szintek rétegei, körülötte a négy nézőpont. Innen egy koppintás a kotta, a
fejlődéstérkép, a szakaszok, az anyagok, a saját felvételek és a zenei gondolatok.

- **Szabad számú komplexitási szint.** Te döntöd el, hány van és mi a tartalmuk. Nincs zár, nincs
  kötelező sorrend. A szintváltás ugyanannál az ütemnél folytatódik; ha az ütemszám eltér, az app
  arányosan vált, és jelzi, hogy a hely közelítő.
- **Munkaasztal.** PDF, MusicXML, MXL, MIDI, hang, videó, kép, szöveg és hivatkozás egy csendes
  felületen. A MusicXML- és MIDI-anyag lejátszható, lassítható, ütemtartományra ismételhető; saját
  felvétel készíthető. PDF-nél és hangfelvételnél ütemjelölő tartja a zenei helyet.
- **IRZ-anyag bárhonnan.** Fájlok egyszerre kijelölve, más appból megosztva, vagy
  [IRZ-csomagként](docs/IRZ_PACKAGE.md). A „Kérés másolása” gomb szolgáltatótól független kérést ír,
  amelyet bármely AI-rendszernek odaadhatsz; a válasz beilleszthető. Az app semmit nem küld el
  magától, és mindent megmutat, mielőtt hozzáad.
- **Kilenc dimenzió, három forrás.** Technika, folyamatosság, interpretáció, harmóniai megértés,
  hallás, improvizáció, kompozíció, memória, tartósság. Nincs százalék: négy megnevezett fokozat van,
  és külön látszik, mi **önértékelés**, mi **rögzített teljesítmény** és mi **becslés**. Egy darab
  megtanulása semmit nem állít a többi dimenzióról.
- **Tudásháló.** Egy gondolat útja: *találkoztam vele → felismerem → használom → összeér*. A legfelső
  fok csak két különböző helyen dokumentált alkalmazás után jár. Egy dallamfordulat megkereshető a
  többi mű kottájában is.
- **Hallás után.** Feladatok a mű saját kottájából: melyik ütem, szakasz, szint, hangköz vagy akkord
  szól? Az eredmény mért adat a fejlődéstérképen.
- **Mai szál.** Egy zenei gondolat köré szőtt, egymásra épülő lépések, energia, idő, kedv, életszakasz
  (elsajátítás, fenntartás, reaktiválás, művészi elmélyülés) és közelgő projekt szerint. Minden lépés
  áthelyezhető, cserélhető, elhagyható; az app megmondja, miért ajánlja.
- **Művészi projektek.** Koncert, felvétel, kamarazene, zeneszerzés, improvizáció, tanítás, YouTube.
  Egy mű több projektben is szerepelhet, a haladása egyetlen helyen él.
- **Alkotói meghívások és mérföldkövek.** A saját műveidből születnek, nincs határidejük. Az új
  jutalmak csak dokumentált zenei eseményért járnak, egyszer; törlés és kihagyás után sem vész el semmi.
  A Rest-Pause ciklusok 5.1-es perc-XP-je változatlan (a Beállításokban nullára állítható).

**Mikrofonengedélyt** csak akkor kér, amikor először felvételt indítasz. A felvétel a telefonon marad.

## Újdonságok az 5.1-ben – Rest-Pause gyakorlás

| Csarnok | Gyakorlás | Mikropihenő | Darabok közti pihenő |
|---|---|---|---|
| ![](docs/screenshots/v51/hub.jpg) | ![](docs/screenshots/v51/run_practice.jpg) | ![](docs/screenshots/v51/run_rest.jpg) | ![](docs/screenshots/v51/run_between.jpg) |

| Blokkforma | Kézi továbblépés | Elemzés | Ami beválik |
|---|---|---|---|
| ![](docs/screenshots/v51/editor.jpg) | ![](docs/screenshots/v51/run_waiting.jpg) | ![](docs/screenshots/v51/analytics.jpg) | ![](docs/screenshots/v51/analytics_shapes.jpg) |

A **Rest-Pause** a Gyakorlás fülről nyílik, és a meglévő repertoárral, XP-vel, statisztikával
és jutalomképernyővel dolgozik. A részletes leírás: [docs/REST_PAUSE_5.1.md](docs/REST_PAUSE_5.1.md).

- **Darabonként egy teljes blokk**: gyakorlószakaszok rövid mikropihenőkkel (alapból
  5′ · 30″ · 3′ · 30″ · 2′), utána pihenő, majd a következő darab. Blokkon belül nincs darabváltás.
- **Testreszabható időzítő**: tetszőleges számú szakasz, saját szakasz- és pihenőhosszak,
  darabonként eltérő forma, menthető sablonok (Klasszikus 5-3-2, Rövid 3-2-1, Mély 8-5-3,
  Egyenletes 4×4 és a sajátjaid), pihenő a darabok között, automatikus vagy kézi továbblépés,
  szünet / folytatás / átugrás, hang és rezgés. Kikapcsolt képernyőnél is pontos
  (előtérszolgáltatás, a rendszer által rajzolt visszaszámlálás az értesítésben).
- **Napi ciklusok**: reggel, délután, este – egyik sem kötelező. Egy félbehagyott ciklus később
  (akár másnap) folytatható; a nap új ciklusai másik darabbal kezdenek.
- **Figyelemelterelés-mentes időzítő**: nagy gyűrű, a fázis színe messziről látszik (arany
  gyakorlás, türkiz lélegző mikropihenő, ibolya pihenő a darabok között), alatta a blokk
  szakaszai, a következő lépés és darab, a teljes ciklus, a mai nettó idő és a ciklus XP-je.
- **Csak a nettó gyakorlás számít**: a darabstatisztikába, a napi időbe és az XP-be a pihenő
  soha nem kerül bele. XP jár a gyakorolt percekért és a teljesített blokkokért; a
  félbehagyás nem jár büntetéssel.
- **Elemzés**: napi nettó idő, teljesített blokkok, napi ciklusszám, darabonkénti idő,
  gyakorlás/pihenő arány, opcionális koncentráció- és fáradtság-értékelés, másnapi
  felidézés, és a blokkformák hatékonysága – a legjobban beváló forma kiemelve.

## Újdonságok az 5.0-ban – filmszerű mozgás, fény és hang

| Megtanult ütem | Előadásra kész | Legendás rang | A kártya felemelkedik |
|---|---|---|---|
| ![](docs/screenshots/v5/bar_learned.jpg) | ![](docs/screenshots/v5/bar_ready.jpg) | ![](docs/screenshots/v5/level_legendary.jpg) | ![](docs/screenshots/v5/card_evolution.jpg) |

| Új világ: a kapu | Új világ: a neve | Barokk finálé: trófea | Filmzene-finálé: kész |
|---|---|---|---|
| ![](docs/screenshots/v5/world_gate.jpg) | ![](docs/screenshots/v5/world_name.jpg) | ![](docs/screenshots/v5/finale_baroque.jpg) | ![](docs/screenshots/v5/finale_film.jpg) |

| Klasszikus: két végéről | Modern: fényhullám | Romantikus: kész | A finálé vége |
|---|---|---|---|
| ![](docs/screenshots/v5/era_classical.jpg) | ![](docs/screenshots/v5/era_modern.jpg) | ![](docs/screenshots/v5/era_romantic.jpg) | ![](docs/screenshots/v5/finale_done.jpg) |

| Élő világ: Csillagvizsgáló | Élő világ: Erdő | Zeneszerző-szálak | Diagramok megjelenése |
|---|---|---|---|
| ![](docs/screenshots/v5/living_observatory.jpg) | ![](docs/screenshots/v5/living_forest.jpg) | ![](docs/screenshots/v5/composer_threads.jpg) | ![](docs/screenshots/v5/charts.jpg) |

| Megtanult ütem | Előadásra kész | Legendás rang | Új világ | Barokk finálé | Élő világ |
|---|---|---|---|---|---|
| ![](docs/media/v5/1_learned.gif) | ![](docs/media/v5/4_performance_ready.gif) | ![](docs/media/v5/level_3_legendary.gif) | ![](docs/media/v5/world_golden_cathedral.gif) | ![](docs/media/v5/finale_baroque.gif) | ![](docs/media/v5/living_cathedral.gif) |

**Videók** (valós idejű MP4, a tesztek képkockáiból, 31,25 fps):
[megtanult ütem](docs/media/v5/1_learned.mp4) ·
[stabil ütem](docs/media/v5/2_stable.mp4) ·
[híd](docs/media/v5/3_bridge.mp4) ·
[előadásra kész](docs/media/v5/4_performance_ready.mp4) ·
[Eco](docs/media/v5/eco_learned.mp4) ·
[új szint](docs/media/v5/level_1_level.mp4) ·
[új rang](docs/media/v5/level_2_rank.mp4) ·
[legendás rang](docs/media/v5/level_3_legendary.mp4) ·
[kártya-evolúció](docs/media/v5/card_evolution.mp4) ·
[új világ](docs/media/v5/world_golden_cathedral.mp4) ·
[barokk finálé](docs/media/v5/finale_baroque.mp4) ·
[filmzene-finálé](docs/media/v5/finale_film.mp4) ·
[élő világ](docs/media/v5/living_cathedral.mp4) ·
[zeneszerző-szálak](docs/media/v5/composer_threads.mp4) ·
[diagramok](docs/media/v5/charts_reveal.mp4)

- **Ütem-mikroesemények.** Megtanult ütem: a csempe felpattan, fényhullám fut át rajta,
  aranypor száll fel. Stabil: a csempe kristályként megül. Híd: fény fut át a következő ütembe.
  Előadásra kész: fényoszlop és csillagkorona. Egy változásra egy rezgés és egy hang felel.
- **Szintlépés három fokozatban:** új szint, új rang, legendás rang (aranyáradat,
  napkitörés, csillagkorona).
- **Kártya-evolúció:** ha egy kártya magasabb ritkaságra lép, saját ceremóniát kap. A kártya
  holografikus, ujj alatt és a telefon döntésére is mozdul (kapcsolható).
- **Új világ hét ütemben:** sötétedés, jelkép, a világ saját építészetű kapuja, áthaladás,
  felfedés, a név, belépés. Átugorható.
- **Egy mű befejezése nyolc pillanatban**, a korszaka stílusában. A Bach-fúga szólamonként
  gyúl ki, a klasszikus mű két végéről szimmetrikusan, a romantikus hullámzó ívben, a modern
  szabadon, a filmzene szélesvásznon. Ezután fényhullám, trófea, a kártya átalakulása, filmes
  zeneszerzőnév, gördülő dátum, és a mű helye a galériában.
- **Élő világok.** A megtanult ütemek és a szint gyújtják ki a világ saját fényeit (gyertyák,
  csillagkép, lámpásvirágok, bolygók, aranyozott iniciálék, mécsesek, orgonasípok). Egy
  befejezett mű csillagként marad az égen. Egy kihagyott nap semmit nem vesz el.
- **Interaktív univerzum:** a kijelölt művet aranyszálak kötik össze a zeneszerző többi
  művével.
- **Animált diagramok:** a vonal üstökösfejjel rajzolódik ki, az oszlopok egymás után nőnek,
  a fánk körbesöpör.
- **Grafikai profilok:** Eco, Kiegyensúlyozott, Magas, Ultra és Filmszerű, 60/120 Hz-es
  kéréssel. Van beépített képkockamérő (p50/p95/p99), csökkentett mozgás és
  akkumulátorkímélő mód.
- **Hang és haptika:** saját, kódból szintetizált hangok. Az effektek és a fanfárok külön
  kapcsolhatók, a világhangulat opcionális. **Gyakorlás közben semmi nem szól**, és az
  ünneplések a munkamenet végére várnak.
- **Minden ünneplés átugorható** (koppintás vagy Vissza), és egyik sem villódzik. A rögzített
  képsorokat a `tools/video/flash_audit.py` a WCAG 2.3.1 küszöbéhez méri.

Részletek: [docs/EFFECTS_5.0.md](docs/EFFECTS_5.0.md) (motor, profilok, effektuskatalógus,
teljesítmény, korlátok) és [docs/QA_5.0.md](docs/QA_5.0.md) (minőségi önértékelés).

## Újdonságok a 4.0-ban – a gyakorlás az élmény közepén

| Láncolás: két hang | Előrevételezés | Folytatás és célok | Asszisztens |
|---|---|---|---|
| ![](docs/screenshots/v4/chain_two_notes.jpg) | ![](docs/screenshots/v4/chain_anticipation.jpg) | ![](docs/screenshots/v4/home_quick.jpg) | ![](docs/screenshots/v4/coach.jpg) |

| Krónika – év | Rekordok | Megosztás (story) | Csillagkép-megosztás |
|---|---|---|---|
| ![](docs/screenshots/v4/chronicle_year.jpg) | ![](docs/screenshots/v4/chronicle_records.jpg) | ![](docs/screenshots/v4/share_story.jpg) | ![](docs/screenshots/v4/share_constellation.jpg) |

**Anticipációs láncolás** – egy szakasz láncszemenként épül fel, a zongora- és orgonapedagógia
bevált technikáival:
- *kéthangos átmenet*: csak az ütem utolsó és a következő ütem első hangja, lassan, a végleges
  ujjrenddel (a célt tempó 60%-ával, ha a mű tempója ismert);
- *előrevételezés*: az egység és a következő ütem első hangja – a kéz játék közben készül;
- *átfedő láncszemek*: 1–2, 2–3, 3–4 …, így egyetlen illesztés sem marad gyakorlatlanul;
- *növekvő lánc*: minden második egység után az eddigi rész megállás nélkül.

A zenész csak két gombot nyom: **Tiszta** vagy **Újra**. A lépés akkor teljesül, ha egymás után
elég tiszta ismétlés volt (kéthangos lépésnél 5, futásnál 2, egyébként 3); egy „Újra” nullázza
a sorozatot. A teljesített lépések közvetlenül az ütemtérképre íródnak (ütem → megtanult,
átmenet → gyakorolt), **stabil pedig csak egy korábbi napon már elért szint tiszta
ismétléséből lesz** – a konszolidáció tudományos alapelve szerint. A már stabil részeket a
terv kihagyja, a záró futás mindig marad. Belépés: kezdőlap, Gyakorlás, a mű oldala
(kijelölt ütemekkel) és az asszisztens javaslatai.

**Folytatás egy koppintással** – a kezdőlap első kártyája a legutóbb épített mű
*visszatérési pontja*: ha az utoljára gyakorolt szakasz még nem biztos, azt erősíti meg; ha
igen, a következő ütemeket ajánlja egy már ismert ütemmel előtte (hogy ráláncolódjon); a kész
mű leggyengébb nyolcütemes ablakát ismétlésre adja. Láncolás vagy Flow, egyetlen koppintással.

**Napi és heti célok** – napi perc és heti gyakorlási nap (állítható vagy kikapcsolható). A
teljesítések csak gyűlnek; egy kihagyott nap soha nem vesz el semmit, nincs elveszíthető sorozat.

**Gyakorlási asszisztens** – kizárólag a rögzített ütemekből, átmenetekből és gyakorlási
időből, minden megfigyelés mellett a bizonyítékkal: *elakadás* (14 napon belül ≥ 2 alkalom és
≥ 20 perc, új megtanult ütem nélkül), *törékeny ütemek* (≥ 2 visszacsúszás 60 napon belül),
*nehéz átmenetek* (≥ 10 napja gyakorolt vagy visszacsúszott), *következő cél*, *karbantartás*
(21 nap után, a két leginkább esedékes), *gyorsuló tempó* (csak ha az előző négy hétben is
volt legalább 8 ütem). Minden javaslat egy koppintással láncolásként indítható. Mellette a 12
hetes trend és a gyakorlási ritmus (legalább 6 alkalom után). Kevés adat esetén az asszisztens
nem találgat.

**Krónika** – havi és éves összefoglaló (idő, alkalmak, gyakorlási napok, megtanult és
stabilizált ütemek, fényhidak, befejezett művek, a legtöbbet gyakorolt művek csillagképe,
zeneszerzők, legaktívabb nap és napszak, összevetés az előző időszakkal, éves bontás
hónapokra) és **személyes rekordok** (leghosszabb alkalom, legjobb nap/hét, legtöbb
gyakorlási nap egy hónapban, leggyorsabban megtanult és leghosszabb megtanult mű). Ha egy
alkalom rekordot dönt, a jutalomképernyő megmutatja.

**Megosztható képek** – a havi és éves összefoglaló, a rekordok és egy mű csillagképe natívan
rajzolt képként, három közösségi formátumban (1080×1080, 1080×1350, 1080×1920): a világ
égboltja és ködje, aranyozott keret, monumentális számok és a mű valódi csillagképe.

**Javítások** – a kezdőlap univerzum-fejléce görgetéskor nem csúszik a következő kártya alá;
egy új időszak betöltés közben sosem mutatja az előző számait.

Minőségbiztosítási jelentés (pontozás bizonyítékokkal és a fennmaradó korlátokkal):
[`docs/QA_4.0.md`](docs/QA_4.0.md).

## Újdonságok a 3.0-ban

**Zenei univerzum a kezdőlapon** – minden mű saját csillagkép (alakja a műből
determinisztikusan születik, mérete az ütemszámból, színe a korszakból). El nem kezdett ütem:
halvány por; elkezdett: parázs; megtanult: csillag; stabil: fényes csillag; előadásra kész:
sugárzó csillag. Stabil átkötés = fényhíd; kész mű = kozmikus aura; a ma gyakorolt mű
üstököscsóvát húz; a galaxis magja a szinttel fényesedik. Koppintásra információs panel
(gyakorlás, megnyitás, kártya), a felfedező nézetben szabad pásztázás, nagyítás, keresés és
„repülés” egy csillagképhez. Hidegindításkor az univerzum csillagképenként kigyúl (átugorható).

**Hét feloldható világ** – Égi Archívum, Éjféli Csillagvizsgáló, Elvarázsolt Erdő, Kozmikus
Szimfónia, Titkos Kézirat, Arany Katedrális, Szent Rezonancia. Mindegyik saját égbolttal,
procedurális köddel, festett jelenettel (könyvtárkupola, refraktor, rózsaablak, ólomüveg,
orgonasípok…), atmoszférával (csillagpor, meteorok, szentjánosbogarak, tinta, aranypor),
ornamentikával és mozgáskarakterrel. Feloldás valódi eredménnyel (szint, első stabil mű,
első előadásra kész mű).

**Legendás műalkotás-kártyák** – minden mű egyedi, procedurálisan festett kártyát kap a
korszak képi nyelvén (illuminált neumák, orgonahomlokzat, oszlopcsarnok, holdfényes
katedrális, üvegablak-geometria…), zeneszerző-monogrammal. Ritkaság kizárólag valódi
haladásból: **Common** (ezüst), **Rare** (zafír), **Epic** (ametiszt), **Legendary** (arany),
**Mythic** (irizáló, kozmikus – előadásra kész mű teljes átkötéssel vagy valódi fellépéssel).
Hologramos fénysöprés, prizmatikus perem, húzásra 3D dőlés, a kártya megfordítható
(statisztika, a következő ritkaság feltételei, IMSLP-link), képként megosztható.

**Filmszerű jutalomceremónia** – csak valódi tartalommal: az XP részecskékkel áramlik, a
frissen megtanult ütemek csillagként gyúlnak ki a mű csillagképében, előtte/utána
összevetés, a kártya ritkasági átalakulása, szintlépés címerrel, trófea- és
mérföldkő-ceremónia. Koppintás = tovább, „Kihagyás” = összegzés. Opcionális, procedurálisan
szintetizált hangok és haptika.

**Nyugodt Flow** – filmszerű minimalizmus: majdnem fekete tér, egyetlen lassan lélegző
fény, amely a megjelölt ütemekkel fényesedik; a vezérlők visszahúzódnak.

**Zenei felfedezés (IMSLP)** – lásd lent.

**Vizuális minőség és akkumulátor** – Filmszerű / Kiegyensúlyozott / Nyugodt szint; a
Nyugodt szint teljesen statikus. Akkumulátorkímélő módban automatikusan visszavesz, a rendszer
animációkikapcsolását tiszteletben tartja; parallaxis, részecskék, animációk, hangok és
haptika külön kapcsolhatók. Minden ambient mozgás egyetlen, képkocka-korlátozott kozmikus
órából fut, csak előtérben, és csak újrarajzolást okoz (újrakomponálást nem). Szöveg-kontraszt
minden világban, sötét és világos módban is ≥ 4,5:1 (teszttel őrizve).

Részletes design system és implementációs útmutató: [`docs/DESIGN_SYSTEM_3.0.md`](docs/DESIGN_SYSTEM_3.0.md).

## Zenei felfedezés és IMSLP

- **Katalógus**: 222 mű 119 zeneszerzőtől (143 eredeti orgonamű, 79 átírásra alkalmas mű
  zenekarra, kórusra, zongorára, csembalóra, pedálzongorára, mechanikus orgonára, kamaraegyüttesre),
  közte 108 ritkán játszott vagy elfeledett kincs. Minden cím az IMSLP-n ellenőrzött.
- **Ajánlások négy polcon** – *Neked ajánlott, Elfeledett kincsek, Orgonára átírható,
  Következő kihívás* – a repertoárod (zeneszerzők, korszakok, műfajok, nehézség) és a
  visszajelzéseid (tetszik, nem nekem, megnyitás, hozzáadás; időbeli lecsengéssel) alapján.
  Minden ajánlás rövid indoklást kap; átiratoknál a technikai megvalósíthatóságot és a zenei
  lehetőségeket is (pl. „basszus a pedálba”, „dallam szólóregiszteren”). A tanult ízlésprofil
  a „Zenei iránytűben” átlátható, a szint kézzel beállítható, a tanultak törölhetők.
- **Egy koppintás**: „Kotta megnyitása az IMSLP-n” (a mű IMSLP-oldala nyílik meg a
  böngészőben) és „Hozzáadás a repertoárhoz” (cím, zeneszerző, korszak, nehézség,
  becsült ütemszám és IMSLP-link).
- **Becslések egyértelmű jelöléssel**: a nehézség az IMSLP Difficulty Project közösségi
  szintje, ahol van (44 mű), máshol jelölt becslés; az átirhatóság, a népszerűség, a hossz és
  az ütemszám mindig becslés („≈”).
- **Jogi keretek** (ellenőrizve 2026 novemberében): csak az IMSLP nyilvános MediaWiki API-ja
  (`api.php`) és dokumentált listázó API-ja; `Special:` oldalakat és kottafájlokat az app
  soha nem tölt le automatikusan (a robots.txt szerint is tiltott), a kotta az IMSLP saját
  oldalán nyílik meg, ahol az IMSLP licenc- és jogi tájékoztatása érvényes. Legalább 2 s a
  kérések között, egyhetes gyorsítótár, személyes adat nélküli User-Agent. A
  közkincs-jelzés a zeneszerző halálozási évén alapuló tájékoztató becslés régiónként (EU,
  Kanada, USA); kiadások és átiratok saját jogvédelem alatt állhatnak. A katalógus
  metaadatai az IMSLP-ről származnak, **CC BY-SA 4.0** licenc alatt
  ([`ATTRIBUTION.md`](app/src/main/assets/catalog/ATTRIBUTION.md),
  [`docs/IMSLP_NOTES.md`](docs/IMSLP_NOTES.md)); a katalógus újraépíthető a
  `tools/catalog/` szkriptjeivel.

## Újdonságok a 2.0-ban – motivációs motor

**Pozitív kör** – kíváncsiság → megnyitás → személyre szabott lehetőség → valódi gyakorlás →
gyors rögzítés → azonnali (Flow-módban a végén megjelenő) jutalom → felhalmozott eredmények →
új mérföldkövek → önkéntes visszatérés. Az app sehol nem az alkalmazásban töltött időre optimalizál.

**Dinamikus kezdőlap** – minden nap más kérdés („Ma melyik zenei világot szeretnéd
felfedezni?”), opcionális energia- és időválasztás, majd valódi adatokra épülő ajánlókártyák:
*Folytatás, Új felfedezés, Gyors sikerélmény, Közeli mérföldkő, Kedvenc zenemű,
Stabilizálható szakasz, Újrafelfedezés* (pl. „Már csak 2 ütem választ el az 50%-os
mérföldkőtől”). Minden kártya elutasítható; az „i” gomb megmutatja, miért jelent meg.

**Ajánlómotor (offline)** – a kedvenc szerzők, a gyakran választott és aktív művek, a
haladás, a saját tanulási sebesség, a közeli mérföldkövek, az energia és a rendelkezésre álló
idő, a korábbi elfogadások/elutasítások és a gyakorlás után jelzett élvezet alapján pontoz.
Elsődleges szempontok: érdeklődés, élvezet, saját célok (a mű kategóriája), elérhető
sikerélmény, változatosság – nem a gyakorlás mennyisége. A tényezők súlya megtekinthető, a
személyre szabás kikapcsolható, a tanultak visszaállíthatók. Külső AI-szolgáltatás nincs.

**Zenei felfedezés** – rövid, könnyen elkezdhető lehetőségek: hathangos mozgássejt, egy új
ütem, két ütem összekapcsolása, rövid motívum, megtanult részlet szabad eljátszása, átmenet
stabilizálása, egy pihenő mű rövid meglátogatása. Indítás, csere vagy „most nem”.
**„Lepj meg egy zenei lehetőséggel!”** – egyetlen érdekes, megvalósítható ötlet az aktív repertoárból.

**Flow-gyakorlás** – minimális képernyő: mű, ütemtartomány, nagy koppintható ütemek
hidakkal, gyors „Megtanult / Stabil / Előadásra kész” jelölés, szünet, bármikori befejezés.
Az óra alapból a felhalmozott időt mutatja (választható: hátralévő idő vagy rejtett mérés).
Gyakorlás közben nincs felugró jutalom vagy szintlépés-animáció – minden a végén jelenik meg.
Az app nem állítja, hogy felismeri a pszichológiai flow-állapotot.

**Jutalomképernyő** – minden gyakorlás után RPG-stílusú összegzés animált számlálókkal:
új megtanult és stabilizált ütemek, stabil átmenetek, érintett művek előtte → utána
haladása, XP és szintsáv, mérföldkövek, feloldott kitüntetések, gyakorlási idő. Rövid vagy
eredmény nélküli alkalom után sincs negatív értékelés. Négy egyenrangú választás:
**Folytatás, Másik zenemű, Pihenés, Befejezés**.

**Zenei napló** – művenként: „Miért szeretném megtanulni?”, „Mit szeretek benne?”, „Milyen
élmény játszani?”; gyakorlás után opcionális címkék (élvezetes volt, elmélyültem, kíváncsi
lettem, elégedett vagyok, fárasztó volt, semleges) és jegyzetek („Mit fedeztem fel ma?”),
emlékezetesnek jelölés. Semmit nem pontoz és nem minősít.

**Kapcsolódás** – opcionálisan dokumentálható zenei élmények tanárokkal, zenésztársakkal,
közönséggel (tanóra, közös zenélés, koncert, közönségélmény), művekhez kapcsolva; személyes
**eredménykártya** képként megosztható. Nincs kötelező közösségi funkció vagy verseny.

**Kitüntetések 2.0** – 34 kitüntetés hat kategóriában (technikai fejlődés, repertoárépítés,
fókusz és élmény, visszatérés, művészi mérföldkövek, az út), négy ritkasággal, kategóriánként
egyedi formájú, fényes érmékkel. Rejtett kitüntetések (pl. *Zenei elmerülés, Szabad játék,
Új fejezet, Régi barát*) természetes, változatos zenélés közben oldódnak fel; egyik sem függ
szerencsétől, alkalmazásmegnyitástól vagy képernyőidőtől. Az 1.0 kitüntetései megmaradnak.

**Pozitív várakozás** – a következő rang, a következő feloldható keret/téma és a legközelebbi
kitüntetések haladása – időkorlát és lejárat nélkül.

**Fejlődő zenei világ** – minden mű egy csillagkép: a dokumentált ütemek csillagokat
gyújtanak, a stabil átmenetek hidakká válnak, a befejezett művek emlékművet kapnak.

**Gyűjtemény** – zeneműkártyák (ritkaságuk a valódi haladással nő), szerzői és korszak-
gyűjtemények (a korszakot az app a szerző alapján javasolja), emlékezetes gyakorlások,
koncertélmények, valamint a haladással feloldható kártyakeretek és világtémák. Nincs
fizetős jutalom, loot box vagy véletlenszerű nyeremény.

**Az eddigi út** – időnként visszatekintés: mikor kezdtél el egy művet és mennyit ismertél
akkor, az első teljes műved napja, egykor nehéz, ma stabil szakaszok, a havi növekedés, és
előtte–utána ütemtérkép-összehasonlítás (az eseménynaplóból visszajátszva).

**Gyakorlási élmény (opcionális elemzés)** – önként indított alkalmak, gyakoriság,
megtanult/stabilizált ütemek hetente, felfedezett művek, visszatérések, az alkalmak indulása
(saját választás, javaslat, felfedezés, meghívás), a jelzett élmények eloszlása és a szabad
műválasztás mintázata – minden adat helyben marad.

**Meghívások** – opcionális, ritka és szelíd értesítések (alapból kikapcsolva): heti
legfeljebb 1–7, választott időpontban, csendes időszakkal, típusonként kapcsolható; nem
érkezik olyan napon, amikor már gyakoroltál, és sosem sürget.

**Megjelenés 2.0** – világtémák (Éjfél, Sarki fény, Ametiszt, Parázs, Erdő), kártyakeretek,
prémium érmék, opcionális hanghatások; minden animáció és hang kikapcsolható. A magyar
feliratok sosem törnek szó közben és nem csonkulnak: szükség esetén kissé kisebbek lesznek,
a gombok és csempék pedig egymás alá rendeződnek.

## Funkciók (1.0-tól)

**Repertoár** – szerző, cím, tétel, ütemszám, céltempó, nehézség (1–5), borítókép,
megjegyzések, kategória (aktívan tanult / stabilizálás alatt / koncertre kész / fenntartott /
később), tanulás kezdete. Szerkesztés, archiválás, törlés, keresés, szűrés, rendezés.

**Interaktív ütemtérkép** – minden ütem egy számozott mező egy „pályán” (kottasor vagy
kanyargó ösvény elrendezés). Állapotok: szürke (nem gyakorolt), kék (tanulás alatt), sárga
(megtanult), zöld (stabil), lila (előadásra kész), színen kívül ikonnal is megkülönböztetve.
Koppintásos többes kijelölés, hosszú nyomás + húzás tartományhoz (automatikus görgetéssel),
pontos tartomány (pl. 24–32), **+1 / +2 / +4 / +8** gombok (a kijelölés előre lép), összes,
„szint fel”, többszintű visszavonás. Tetszőleges sorrendben tanulható. Állapotváltáskor
színátmenet, „pop”, fénygyűrű és szikrák (kikapcsolható).

**Átmenetek (bridging)** – két szomszédos ütem kapcsolata külön jelölhető (nincs kötve /
kötés alatt / stabil), az összekötő elemek színe mutatja; külön százalék; kikapcsolható.

**Gamifikáció** – XP csak akkor jár, amikor egy ütem *először* ér el egy állapotot
(alapértékek: tanulás 2, megtanult 10, stabil 15, stabil átmenet 5, előadásra kész 20 –
mind állítható). Az XP a „valaha elért legjobb állapotból” számolódik, így újrajelöléssel
nem lehet XP-t gyűjteni, a visszavonás viszont pontosan visszaveszi. Globális szint
látványos szintlépés-animációval (a szint csak a dokumentált haladást jelöli). Művenkénti
mérföldkövek (10/25/50/75/90/100%) és repertoárszintű kitüntetések (első megtanult mű,
100/500/1000 ütem, 10 teljes mű, első teljesen stabil mű, stb.). A teljesen megtanult
művek gyűjthető, megfordítható trófeakártyákként kerülnek a galériába (megtanult → stabil →
előadásra kész fokozat).

**Kezdőlap** – szint és XP, összes megtanult ütem, mai és elmúlt 7 napi haladás, a
repertoár összesített haladása (megtanult / stabil / előadásra kész / átmenet külön),
„folytasd, ahol abbahagytad”, aktív művek kártyái (gyűrű, miniatűr ütemtérkép, következő
mérföldkő, gyakorlás indítása), következő mérföldkövek.

**Váltogatott gyakorlás (interleaving)** – művek és blokkonkénti ütemszám kiválasztása,
ütem- vagy időalapú váltás, opcionális visszaellenőrző blokkok a megtanult szakaszokból.
A blokk végén az app javasolja a következő művet, de a váltásról mindig a felhasználó dönt.

**Időmérő és statisztika** – opcionális időmérő (háttérben is pontos, folyamat-leállás után
helyreáll), utólagos időrögzítés. Napi / heti / havi nézet: gyakorlási idő, új megtanult és
stabilizált ütemek, stabil átmenetek, tanulási sebesség (ütem/óra). Interaktív grafikonok
(húzással olvasható értékek, táblázatos nézet): kumulatív haladás, tanulási sebesség,
megtanult vs. stabilizált, gyakorlási idő eloszlása, művenkénti haladás. A hátralévő
gyakorlási idő becslése a saját, időben súlyozott tanulási sebességből számol.

**Adatok** – offline-first Room adatbázis, automatikus helyi pillanatképek (12 óránként,
az utolsó 10 megmarad), JSON-mentés és -visszaállítás (visszaállítás előtt biztonsági
pillanatkép), CSV-export (repertoár, gyakorlási napló, haladási napló), Android Auto Backup.

**Megjelenés** – sötét (alapértelmezett) és világos téma, magyar és angol nyelv
(rendszer szerint vagy kézzel), nagyobb betűméret (115%, 130%), egykezes használatra a
képernyő alján elhelyezett vezérlők, balkezes elrendezés, haptika, animációk és
részecskeeffektek külön kapcsolhatók, tableten oldalsó navigáció.

## Felépítés

```
repertoire-tracker/
├── core/domain   tiszta Kotlin: állapotok, haladásmotor, XP/szint, mérföldkövek,
│                 statisztika, becslés, interleaving-tervező, JSON-mentés (3. formátum), CSV;
│                 engage/: ajánlómotor, kitüntetések, jutalomösszegzés (ritkaság előtte/utána),
│                 gyűjtemény és 7 világ feloldása; discovery/: katalógus-kodek, IMSLP-elemző,
│                 nehézség-/átirat-/népszerűség-becslő, közkincs-szabályok, ízlésprofil, ajánló;
│                 restpause/: Rest-Pause állapotgép, tervező és elemzés (5.1);
│                 irz/: szintek, zenei hely, kilenc dimenzió, tudásháló, mai szál, meghívások,
│                 IRZ-csomag; irz/score: MusicXML/MXL/MIDI-olvasó, lejátszás, hallásgyakorlat (6.0)
├── core/data     Android library: Room (1 → … → 5 migráció), repository-k visszavonással,
│                 gyakorlási időmérő, beállítások, mentés/visszaállítás; discovery/: IMSLP-kliens
│                 (rate limit, cache), DiscoveryRepository; restpause/: Rest-Pause motor és tár;
│                 irz/: IRZ-tár, anyagtár, importáló (6.0)
├── app           Jetpack Compose UI: ui/space (3D-motor, hét térbeli világ, érmek; 6.1), ui/cosmos (világok, Fx, kozmikus óra, háttér, jelenetek,
│                 ornamentika, RtIcons), ui/components, ui/universe, ui/cards, ui/discovery,
│                 ui/celebration, képernyők, kézi DI (AppContainer); restpause/: időzítő-
│                 szolgáltatás és jelzések; feature/restpause: csarnok, időzítő, elemzés;
│                 feature/work: a mű világa és a munkaasztal; feature/atlas, weave, projects,
│                 journey; media/: lejátszó, felvevő, kottapolc; assets/score: kottakép (6.0);
│                 assets/catalog/works.json (a beépített katalógus)
└── tools         strings/ (EN/HU szövegtábla), catalog/ (a katalógus reprodukálható építése)
```

- Kotlin 2.2, Jetpack Compose (BOM 2025.10), Material 3 alapokon saját dizájnrendszer,
  Room 2.8, Navigation Compose, kotlinx.serialization; compileSdk 36, minSdk 26.
- Egy mű ütemállapotai tömör számsorként (`"0123…"`) tárolódnak, így több ezer ütemes
  repertoár is gyorsan töltődik és rajzolódik; az ütemtérkép csak a látható sorokat rajzolja.
- Kottakép: OpenSheetMusicDisplay (BSD 3-Clause, `app/src/main/assets/score`), az appba csomagolva.
- Betűtípusok: Manrope és Cinzel (SIL Open Font License, `app/src/main/assets/licenses`).

## Tesztek

```
./gradlew :core:domain:test :core:data:testDebugUnitTest :app:testDebugUnitTest
```

- **domain** (169 teszt): haladásmotor, XP, szintgörbe, mérföldkövek, statisztika, becslés,
  interleaving, mentés/CSV, ajánlómotor és kitüntetések; 3.0: Mythic ritkaság, ritkaság
  előtte/utána és frissen megtanult ütemek a jutalomösszegzésben, világ-aliasok; IMSLP-elemzés
  valódi API-válaszokon, becslők, közkincs-határévek, ízlés-tanulás, ajánlópolcok
  (kizárások, diverzitás, indoklás), a beépített katalógus dekódolása; 4.0: láncolási terv
  (kéthangos, előrevételező, átfedő lépések, kihagyott stabil részek), a stabilitás csak korábbi
  nap után, visszatérési pontok, célok, rekordok, havi/éves összefoglaló, asszisztens
  (elakadás, törékeny ütemek, nehéz átmenetek, karbantartás, tempó, szokások – adathiány esetén
  hallgat).
- **data** (64 Robolectric-teszt): **1 → 2 → 3 → 4 → 5 migráció** (régi adatok megmaradnak, a Room
  sémaellenőrzése átmegy), mentés v3 és a régi mentések betöltése, IMSLP-kliens (rate limit,
  gyorsítótár, hibaállapotok hamis hálózattal), DiscoveryRepository (repertoárba vétel IMSLP-
  linkkel, kizárás), valamint a 2.0 repository-k.
- **app** (326 teszt): UI-folyamatok, a Zenei felfedezés végpontok közötti tesztje a valódi
  motorral (hálózat nélkül), világkontraszt-teszt, és képernyőkép-tesztek minden 3.0-s
  képernyőre (univerzum, kártyák, gyűjtemény, világok, jutalomszakaszok, Flow, gyakorlás,
  felfedezés, beállítások…) sötét és világos módban, több világban, angolul és magyarul
  360 dp-n 130%-os betűmérettel; 4.0: a láncolás tiszta ismétlései valóban az ütemtérképre
  írnak, a befejezés a jutalomhoz vezet, a kezdőlap folytatás-kártyája és céljai, az
  asszisztens és a krónika képernyői, a megosztható képek mindhárom formátumban; 5.0 (84 teszt a `v5/` csomagban): grafikai profilok és
  képkockamérés, a hang csendje gyakorlás közben, ütem-mikroesemények, háromfokú szintlépés,
  kártya-evolúció, a világnyitás hét üteme minden világban, a finálé öt korszakstílusa és nyolc
  pillanata, az élő világok, a zeneszerző-szálak és a diagramok mozgása – mindez átugrással,
  Eco és csökkentett mozgás mellett is. 5.0.1: a Gyakorlás fül a valódi activityben minden profillal, üres és
  futó gyakorlással, Galaxy S23 Ultra-méreten 100–200%-os betűvel, Android 16-on, kikapcsolt
  animációkkal, a koppintás utáni minden 8 ms-os képkockával; minden darab minden gyakorlási
  módban; a hibanapló és az Android natív összeomlás-feljegyzésének olvasása. 5.0.2: egy soha
  nem gyakorolt darab a Gyakorlás fülön, a Flow- és láncolás-célban és a kézi naplózásban, Android
  16-on S23 Ultra-méreten is; egy őrteszt pedig kizárja a `…At ?: 0` alakú Int-visszaesést.
  5.1 (Rest-Pause): 18 domain-, 8 motor- és 1 migrációs teszt, valamint 5 végponttól végpontig
  tartó teszt a valódi activityben (`v51/`): a teljes ciklus a Gyakorlás fültől a jutalomig,
  kézi mód és „folytatás később”, elemzés két ciklus után, magyarul 130%-os betűvel, világos téma.
  6.0 (IRZ): domainben a kottaolvasók, a zenei hely, a kilenc dimenzió, a tudásháló, a mai szál, a
  hallásgyakorlat, a csomagformátum és egy 300 műves repertoár sebessége; adatrétegben a 4 → 5 migráció, az
  importálás és a teljes mentés; a valódi activityben (`v6/`) a mű világa, a szintváltás ugyanannál az
  ütemnél, a hallásgyakorlat, a megosztás más appból, a szál, a projektek és a meghívások. Részletek:
  [docs/QA_6.0.md](docs/QA_6.0.md); 6.1 (3D): [docs/QA_6.1.md](docs/QA_6.1.md). Képek rögzítése: `./gradlew :app:recordRoborazziDebug`;
  képkockasorok és videók: [docs/EFFECTS_5.0.md](docs/EFFECTS_5.0.md#6-tesztek-és-videók).

## Build

JDK 17+ és Android SDK (platform 36) kell:

```
./gradlew :app:assembleRelease     # app/build/outputs/apk/release/app-release.apk
```

A release build R8-cal tömörített, és a repóban lévő `keystore/debug.keystore` kulccsal
van aláírva. Ez szándékosan **nem titkos** kulcs: azért van a repóban, hogy bármely gépen
vagy CI-ben készült build frissíteni tudja a már telepített alkalmazást. Play Store-os
terjesztéshez saját, titokban tartott release-kulcs kell.

A szövegek a `tools/strings/strings_table.py` és a területenkénti `strings_v3_*.py`
táblákból generálódnak (`tools/strings/update.sh`), így az angol és a magyar változat mindig
szinkronban marad.
