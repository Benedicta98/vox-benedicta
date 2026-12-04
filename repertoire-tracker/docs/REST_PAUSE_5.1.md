# Rest-Pause gyakorlási motor (Repertoire Tracker 5.1)

A Rest-Pause a Repertoire Tracker integrált gyakorlási motorja. Nem külön alkalmazás:
ugyanazt a repertoár-adatbázist, XP-rendszert, statisztikát, jutalomképernyőt és vizuális
világot használja, mint az app többi része. A korábbi gyakorlási módok (fókusz, Flow,
láncolás, interleaving, kézi naplózás) változatlanul megmaradnak.

## 1. A módszer

Négy bevált elvet köt össze:

| Elv | Hogyan valósul meg |
|---|---|
| **Rest-Pause** | Egy darab blokkja gyakorlószakaszokból áll, köztük rövid mikropihenőkkel (alapból 5′ · 30″ · 3′ · 30″ · 2′). |
| **Chaining** | Egy blokkon belül nincs darabváltás: a darab végig a figyelem középpontjában marad. |
| **Interleaving** | A ciklus darabról darabra halad; a nap minden új ciklusa másik darabbal kezd (kikapcsolható). |
| **Distributed practice** | Naponta akár három ciklus (reggel, délután, este), egyik sem kötelező; egy félbehagyott ciklus később folytatható. |

A cél a környezet átformálása, nem a maximális ülésidő: rövid, fókuszált, fenntartható
ciklusok. Ezért a félbehagyás soha nem jár büntetéssel, és minden gyakorolt perc beszámít.

## 2. Felépítés

```
core/domain/restpause/RestPause.kt           tiszta állapotgép (RpRun) és tervező
core/domain/restpause/RestPauseAnalytics.kt  napi/darab/forma-statisztika, hatékonyság, felidézés
core/data/db/RestPauseDao.kt                 rp_templates, rp_piece_configs, rp_cycles, rp_blocks, rp_recall
core/data/db/Migrations.kt                   MIGRATION_3_4 (csak új táblák)
core/data/restpause/RestPauseRepository.kt   sablonok, darabonkénti formák, XP-főkönyv, elemzés
core/data/restpause/RestPauseEngine.kt       élő ciklus, ülések, perzisztencia, jelzések
app/restpause/RestPauseService.kt            előtérszolgáltatás + részleges wake lock
app/restpause/RestPauseSignals.kt            szintetizált hang- és rezgésjelzések
app/feature/restpause/*                      csarnok, időzítő, elemzés, formaszerkesztő
```

### Az állapotgép

Az `RpRun` egy monoton órán (`SystemClock.elapsedRealtime`) futó, tiszta függvényekből álló
állapotgép. A terv (`RpPlan`) lépések sorozata: `PRACTICE`, `REST` (mikropihenő) és
`PIECE_REST` (pihenő a darabok között). A határok **kiszámítottak**: ha a rendszer késve
ébreszti az appot, az `at(now)` pontosan a határidőpontnál lép tovább, így semmi nem csúszik
el és semmi nem vész el. Kézi módban a lépés végén `waiting` állapotba kerül, és a
következő lépés csak koppintásra indul (a várakozás nem számít gyakorlásnak).

Műveletek: szünet / folytatás, lépés átugrása, ugrás a következő darabra, tovább (kézi módban),
értékelés, automatikus ↔ kézi váltás futás közben.

### Pontosság kikapcsolt képernyővel

- A motor a következő határig alszik (`nextBoundary`), majd `tick()`-kel lép tovább.
- Futás közben **előtérszolgáltatás** (`specialUse`) és **részleges wake lock** tartja ébren a
  CPU-t, legfeljebb a ciklus tervezett végéig + 5 percig. Szünetben nincs wake lock.
- Az értesítésben a visszaszámlálást a rendszer rajzolja (`Chronometer` countdown), így
  az app frissítése nélkül is pontos. Az értesítésből szüneteltetni, folytatni és átugrani lehet.
- A jelzések az `USAGE_ALARM` hangfolyamon szólnak (mint egy konyhai időzítő), rezgéssel együtt:
  emelkedő üveghang = gyakorlás, ereszkedő celesta = mikropihenő, hárfa = pihenő a darabok
  között, hármas jelzés = lejárt az idő (kézi mód), kadencia = a ciklus vége.

### Adatok és integráció

- Egy **ülés** (a ciklus egyetlen, megszakítás nélküli része) közönséges `practice_sessions`
  sor `REST_PAUSE` módban: darabonként **csak a nettó gyakorlási időt** tartalmazza. A pihenő
  soha nem számít bele, így a darabstatisztikák, a napi idő, a krónika és a rekordok
  automatikusan helyesek.
- A ciklus, a blokkok, az értékelések, a sablonok és a darabonkénti formák az `rp_*`
  táblákban vannak. A migráció (3 → 4) csak új táblákat hoz létre: minden meglévő adat
  érintetlen (teszt: `MigrationV4Test`).
- A mentés (JSON) 4-es formátuma a Rest-Pause adatait is tartalmazza; régi mentések
  változatlanul betölthetők.
- **XP**: blokkonként minden teljes nettó perc után 1 XP, minden teljesített blokkért +5 XP
  (a Beállítások → XP-ben állítható). Egy blokk teljesített, ha minden szakasza lezárult és a
  tervezett gyakorlás legalább fele megtörtént. Az XP a tárolt blokkokból számolódik, így
  soha nem vész el és nem számolódik kétszer.
- A futó ciklus közben indított normál gyakorlás szünetelteti a ciklust (és fordítva):
  az idő soha nem számít kétszer.
- Folyamat-leállás után (pl. a rendszer bezárja az appot) a ciklus az utolsó mentett
  pontnál szünetelve áll helyre; a mentés 20 másodpercenként és minden változáskor történik.

## 3. Képernyők

- **Gyakorlás fül → Rest-Pause**: a módválasztóban saját kártya.
- **Csarnok**: a mai nettó idő, teljesített blokkok és a reggel / délután / este ciklusai;
  a nyitott ciklus folytatása vagy lezárása; a másnapi felidézés kérdése; az új ciklus
  összeállítása (darabok sorrendje, darabonként saját blokkforma, alapértelmezett sablon,
  saját sablonok, pihenő a darabok között, automatikus/kézi továbblépés, hang, rezgés,
  sorrend-forgatás, értékelés kérése, képernyő ébren tartása) és a becsült időtartam.
- **Időzítő**: mindig éjszakai paletta, nagy gyűrűs visszaszámláló. A gyakorlás arany, a
  mikropihenő türkiz (lassan „lélegző” fénnyel), a darabok közti pihenő ibolya. Megjelenik a
  darab, a blokk szakaszsávja, a következő lépés és a következő darab, a teljes ciklus
  haladása, a mai nettó gyakorlási idő, a ciklus nettó ideje és XP-je. A darabok közti
  pihenőben és a ciklus végén opcionális koncentráció- és fáradtság-értékelés.
  A Vissza gomb nem állítja le a ciklust: a többi képernyőn egy saját sáv mutatja.
- **Elemzés**: napi nettó idő (14 nap), teljesített blokkok, napi ciklusszám, darabonkénti
  idő, gyakorlás/pihenő arány, átlagos koncentráció, fáradtság és felidézés, valamint a
  blokkformák összehasonlítása. A **hatékonyság** (0–100) a rendelkezésre álló jelek átlaga:
  teljesített blokkok aránya, koncentráció, frissesség (alacsony fáradtság), másnapi
  felidézés. A formák 3 blokktól hasonlíthatók össze; a legjobb „Neked ez válik be” jelölést kap.

## 4. Tesztek

| Csomag | Mit ellenőriz |
|---|---|
| `core/domain` `RestPauseTest` (18) | tervezés, határok pontos átlépése késett ébredésnél, szünet, átugrás, kézi mód, értékelés, nettó idő, XP, elemzés, hatékonyság, felidézés |
| `core/data` `RestPauseEngineTest` (8) | nettó idő a darabstatisztikába, megszakítás és folytatás másnap, folyamat-leállás utáni helyreállítás, kézi mód, darabonkénti formák és sablonok, forgatás, XP a jutalomban, elemzés, mentés–visszaállítás |
| `core/data` `MigrationV4Test` | egy valódi v3 adatbázis megőrzése a v4-re lépéskor |
| `app` `v51/RestPauseUiTest` (5) | a valódi activityben: Gyakorlás fül → csarnok → saját forma → ciklus → mikropihenő → szünet → darabok közti pihenő értékeléssel → vissza a sávval → befejezés és jutalom (300 s nettó, a pihenő nem számít); kézi mód és „folytatás később”; elemzés két ciklus után; magyarul 130%-os betűmérettel; világos téma és üres elemzés |

Utolsó futás: `core/domain` 130/130, `core/data` 50/50 (benne a migráció és a motor),
`app` `v3` + `v4` 127/127 és `v51` 5/5 – hiba nélkül. Az `app` `v5` és a gyökércsomag
UI-tesztjei ebben a körben nem futottak újra.

## 5. Telepítés

`dist/RepertoireTracker-5.1.0.apk` (versionCode 8), ugyanazzal a kulccsal aláírva, mint az
5.0.x – frissítésként települ, a meglévő adatok megmaradnak. Mellette az R8-leképezés:
`dist/RepertoireTracker-5.1.0-mapping.txt.xz`.

Képernyőképek: `app/build/screenshots/v51/rest_pause/` (a `docs/screenshots/v51/` mappába
másolva a legfontosabbak).
