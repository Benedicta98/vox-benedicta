# Architektúra és adatbázis

## Honnan indultunk

A Repertoire Tracker 6.1 egyfelhasználós androidos alkalmazás. A vizsgálat eredménye:

| Rész | Állapot | Döntés |
|---|---|---|
| `core/domain` (tiszta Kotlin: ütemállapotok, négy nézőpont, tevékenységek, tudásháló, napi szövés, MusicXML- és MIDI-olvasó, hallásfeladatok) | Jól tesztelt, nem függ az Androidtól | **Változtatás nélkül** ez a szerver szakmai magja is |
| `core/data` (Room-adatbázis a telefonon) | Egy ember adataira készült | Marad az androidos alkalmazásé; a szerver saját, többfelhasználós sémát kapott |
| `app` (Compose, 3D világok) | Androidhoz kötött | Marad; a web új felületet kapott |
| Biztonsági mentés (`.json`, `.zip`) | Szabványos kivonat | Ez a híd: a mentés behozható a webre, ismételt behozásnál nem keletkezik másolat |

Így egyetlen helyen él, hogy mit jelent egy ütem állapota vagy egy szál, és a meglévő adat sem vész el.

## Áttekintés

```mermaid
flowchart LR
  subgraph Eszköz
    PWA[PWA: React + service worker]
    IDB[(IndexedDB: utolsó állapot, küldésre váró napló)]
  end
  subgraph Szerver
    C[Caddy: HTTPS]
    A[Ktor: hitelesítés, jogosultság, szabályok]
    D[domain: IRZ-mag]
    G[AI-kapu]
  end
  P[(PostgreSQL: soronkénti védelem)]
  F[(Fájlok véletlen néven)]
  X[[AI-szolgáltató, opcionális]]
  PWA <--> C <--> A
  PWA <--> IDB
  A --- D
  A <--> P
  A <--> F
  A --- G -.-> X
```

Egy szerverfolyamat, egy adatbázis, egy fájltár. Néhány száz tanulónak ez bőven elég, olcsó, és egy ember is átlátja. A növekedés varratai megvannak: a fájltár (`BlobStore`) S3-szerű tárra cserélhető, a munkamenet és a korlátozás az adatbázisban él, tehát több szerverpéldány is futhat egymás mellett.

### Miért így

- **Kotlin a szerveren**, mert a kész, tesztelt szakmai mag Kotlin. Másik nyelvben újra kellett volna írni.
- **PostgreSQL ORM nélkül**, mert a soronkénti védelem (row level security) és az összetett kulcsok így pontosan látszanak és tesztelhetők.
- **React PWA**, mert egy kódból telepíthető telefonra, tabletre és asztali gépre, APK nélkül.
- **Egy hívás, egy világ**: a tanuló egész világa (`GET /api/world/{id}`) egyben érkezik, ezért a felület azonnal lapoz, és kapcsolat nélkül is olvasható. A napló és a beszélgetés lapozva jön.

## Szerver

| Csomag | Feladata |
|---|---|
| `people` | Fiókok, meghívók, munkamenetek, jelszavak, adatkivitel és törlés |
| `learn` | Művek, szintek, szálak, lépések, napló, tudás, célok, beszélgetés, behozatal |
| `files` | Feltöltés, felismerés, kiszolgálás, kotta olvasása, lejátszás, hallásfeladatok |
| `path` | Adaptív útvonal: szintjavaslat (`PathAdvisor`), mai terv (`TodayPlanner`) |
| `ai` | Szolgáltatófüggetlen AI-kapu és feladatvázlatok |
| `http` | Útvonalak, biztonsági fejlécek, a webalkalmazás kiszolgálása |

**A jogosultság két rétegű.** Minden kérés először a szerver kódjában kap engedélyt, utána az adatbázis is csak azokat a sorokat adja ki, amelyekhez a kérdezőnek köze van. Ha valaki a kódban elront egy ellenőrzést, az adatbázis akkor is nemet mond.

## Az adaptív útvonal

A szintek száma sehol nincs rögzítve. A `PathAdvisor` ezekből számol: a mű hossza és nehézsége, a kottából mért sajátosságok (sűrűség, ugrások, szólamok, módosítójelek), a tanuló állása a négy területen, a heti idő, az eddigi „hogy ment” visszajelzések, a tanár véleménye, a célok és a határidő. Az eredmény egy **indokolt javaslat**, amelyet el lehet fogadni, át lehet írni vagy el lehet hagyni.

A `TodayPlanner` naponta több utat kínál. Előre a tanár vagy a tanuló által kért szálak kerülnek, a csendet az alkalmazás saját szövése tölti ki. A terv az időhöz, az energiához és a kedvhez igazodik, megmondja, miért ajánlja, és **sehol nem tartja számon, ami kimaradt**.

A fejlődésnek nincs egyetlen pontszáma. A négy terület külön látszik, és minden állítás mellett ott van, ki mondja: a tanuló, a tanár, vagy az alkalmazás becslése.

## Adatbázis

Minden tanulóról szóló sorban ott a `learner_id`, és összetett idegen kulcs köti a művéhez. Egy lépés így akkor sem mutathat más tanuló művére, ha a kód hibázna.

```mermaid
erDiagram
  users ||--o{ sessions : "belépve"
  users ||--o{ teaching : "tanít / tanul"
  users ||--o| learner_profiles : ""
  users ||--o{ entitlements : "jogosult"
  users ||--o{ works : "repertoár"
  works ||--o{ work_levels : "szintek"
  works ||--o{ work_sections : "részek"
  works ||--o{ threads : "szálak"
  threads ||--o{ steps : "lépések"
  works ||--o{ materials : "anyagok"
  materials }o--o| files : "fájl"
  materials ||--o{ anchors : "ütem → oldal"
  works ||--o{ evidence : "hol tartok"
  users ||--o{ journal : "napló"
  users ||--o{ knowledge : "zenei gondolatok"
  knowledge ||--o{ knowledge_links : "hol fordul elő"
  creations ||--o{ knowledge_links : ""
  users ||--o{ creations : "saját zene"
  users ||--o{ goals : "célok"
  users ||--o{ messages : "beszélgetés"
```

| Tábla | Lényeg |
|---|---|
| `users`, `teaching` | Szerepek: `TEACHER`, `STUDENT`, és előkészítve `SOLO` (önálló előfizető). A tanár–tanuló kapcsolat sok-sok típusú, tehát több tanár is elfér. |
| `invitations` | Egyszer használható hivatkozások; csak a lenyomatuk van tárolva. |
| `works` | Mű, ütemenkénti és átmenetenkénti állapottal. |
| `work_levels` | Tetszőleges számú szint a legegyszerűbbtől az eredetiig. |
| `threads`, `steps` | A szál egyetlen zenei gondolatot visz végig a négy nézőponton. A tanár piszkozata (`visible = false`) a tanulónak láthatatlan. |
| `journal` | A `client_key` miatt a kétszer elküldött bejegyzés egyszer mentődik; erre épül a kapcsolat nélküli írás és az automatikus mentés. |
| `evidence` | Állítás a tudás egy oldaláról, mindig forrással (`SELF`, `RECORDED`, `TEACHER`). |
| `materials`, `files` | Az anyag jogosultsága dönt a fájlról; a fájlnév és a tárolási hely sosem jut ki. |
| `entitlements` | Mit használhat valaki az alapokon túl és meddig. Egy későbbi fizetés ide ír majd. |
| `ai_usage` | Minden AI-hívás költsége és kimenetele. |
| `audit_log` | Belépések, meghívók, hozzáférés változásai; egy év után törlődik. |

A séma a `server/src/main/resources/db/` mappában számozott fájlokból épül. Új változathoz új fájl kell (`V002__….sql`); a szerver indításkor lefuttatja, amit még nem futtatott. Kiadott fájlt nem szabad utólag átírni.

## Mesterséges intelligencia

Egyelőre egyetlen feladata van: **vázlatot készít a tanárnak** egy szálhoz. A tanár átnézi, átírja, és csak akkor látja a tanítvány, ha megkapja.

- A `AiProvider` felület mögött két megvalósítás van: Claude (hivatalos SDK) és bármely szokásos chat-completions szolgáltató. A szolgáltató, a modell és a kulcs csak a szerver környezeti változóiban él.
- Elküldött adat: a mű címe, szerzője, ütemszáma, részeinek és szintjeinek neve, valamint az, amit a tanár a gondolathoz és a kéréshez beírt. A tanuló nevét, naplóját, felvételeit és üzeneteit a program nem küldi el.
- Napi korlát személyenként, havi keret pénzben, mérés hívásonként.
- A választ a szerver ellenőrzi (szerkezet, létező ütemek, szintek, tevékenységek). Hibás válasznál egyszer újrakérdez, aztán a beépített szabályok készítik el a vázlatot. **AI nélkül is minden működik.**

## Web

| Rész | Hol |
|---|---|
| Állapot, kapcsolat nélküli működés | `src/store.ts`, `public/sw.js` |
| Kotta (MusicXML), PDF, lejátszó | `src/score/` |
| Munkaasztal: óra, felvétel, hallásjáték, napló | `src/pages/Bench.tsx` |
| Szövegek | `src/i18n/hu.ts` adja az alakot, az `en.ts` fordítási hibát ad, ha valami hiányzik belőle |
| Kinézet | `src/styles.css`, egyetlen készlet színből, betűből, térközből |

**Kapcsolat nélkül** olvasható az utolsó állapot, a mentésre engedett kották, és írható a napló. A többi művelet kapcsolatot kér, és ezt meg is mondja. Kijelentkezéskor minden személyes adat törlődik az eszközről, kivéve az el nem küldött bejegyzéseket: azokról előbb kérdez.
