# Kis Benedek honlapja és az IRZ egy címen

Egyetlen cím, egyetlen megjelenés: a gyökérben a kétnyelvű művészi honlap, a `/irz/` alatt az oktatási platform. Mindkettő ingyenes csomagokon fut.

```
látogató ──► benedekkis.pages.dev  (Cloudflare Pages)
              ├── /hu, /en …        a honlap, kész lapok
              ├── /irz/             az IRZ felülete
              ├── /api/…            űrlapok, fotótár, videótár, repertoár  ──► D1 adatbázis, KV tár
              └── /irz/api/…        kapu ──► az IRZ szervere (Render) ──► PostgreSQL (Neon)
                                              fájlok és napi mentések ──► a honlap KV tára
```

Az IRZ szervere önmagában senkinek nem válaszol: csak a honlap kapujának, a kettejük közös kulcsával. Belépés nélkül az IRZ-ből a belépőoldal és az adatvédelmi tájékoztató látszik.

## Mit hol találsz

| Mappa | Mi van benne |
|---|---|
| `src/app`, `src/components` | A lapok. Az oktatási fejezet: `components/education` |
| `src/content` | A szövegek két nyelven. A módszertani írás: `method.js` |
| `src/styles` | A megjelenés; az oktatási fejezeté: `education.css` |
| `functions`, `server` | Ami a honlapon válaszol: űrlapok, stúdió, kapu az IRZ-hez |
| `db` | Az adatbázis táblái és a korábbi honlapról áthozott művek, videók, fotók |
| `scripts` | Építés (`portal`), élesítés (`setup`), adatok betöltése (`data`) |
| `tests` | A kész oldal ellenőrzése és egy böngészős végigjárás |

## Kipróbálás a saját gépeden

Node 22 vagy újabb kell hozzá.

```sh
npm ci
npm run portal                       # a honlap és az IRZ együtt, az out mappába
node scripts/data.mjs --local        # egyszer: művek, videók, fotók
printf 'STUDIO_PASSWORD="legalabb tizenket jel"\nIRZ_LINK_KEY="barmi hosszu szoveg"\nIRZ_BACKEND="http://127.0.0.1:8090"\n' > .dev.vars
npm run preview                      # http://localhost:8788
```

Az IRZ szervere hozzá, egy másik ablakban, mintaadatokkal:

```sh
cd ../irz-platform/server
PORT=8090 IRZ_LINK_KEY="barmi hosszu szoveg" IRZ_PUBLIC_URL=http://localhost:8788/irz ./gradlew dev
```

Ellenőrzés: `npm test` a kész lapokat nézi át, `npm run walk` böngészőben járja végig a menüt, a bemutatót, a jelentkezést és a stúdiót (Playwright kell hozzá).

## Élesítés ingyen

Három ingyenes fiók kell. Egyik lépésnél se válassz fizetős csomagot vagy próbaidőszakot.

| Szolgáltató | Mire | Az ingyenes csomag határa |
|---|---|---|
| Cloudflare | honlap, cím, HTTPS, fájltár | 1 GB tárhely és napi 1000 írás a tárban, 25 MB egy érték |
| Render | az IRZ szervere | 512 MB memória, negyedóra csend után elalszik |
| Neon | az IRZ adatbázisa | 0,5 GB, használaton kívül elalszik |

1. **Neon**: új projekt, európai régió (Frankfurt), PostgreSQL 18 vagy 17. A „Connect” gomb alatt másold ki a `postgresql://…` kezdetű címet. Ez jelszó is, ne küldd el senkinek.
2. **Cloudflare**: készíts egy API-tokent Pages, D1 és Workers KV szerkesztési joggal, majd ebben a mappában:
   ```sh
   CLOUDFLARE_API_TOKEN=… npm run setup
   ```
   Ez létrehozza az adatbázist és a tárat, átviszi a tartalmat, felépíti és közzéteszi az oldalt. A közös kulcs a `.portal-secrets` fájlba kerül; a fájl nem kerül a tárolóba.
3. **Cloudflare, a vezérlőpulton**: a `benedekkis` projekt beállításainál vedd fel titokként a `STUDIO_PASSWORD` értékét (legalább 12 jel). Ezzel lépsz be a stúdióba: `/hu/admin`.
4. **Render**: „New › Blueprint”, és válaszd ezt a tárolót; a `render.yaml` minden beállítást hoz. Négy értéket kér: `IRZ_DB_URL` (a Neon címe), `IRZ_LINK_KEY` (a `.portal-secrets` fájlból), `IRZ_CONTROLLER_NAME` és `IRZ_CONTROLLER_CONTACT` (a neved és az elérhetőséged az adatvédelmi tájékoztatóba).
5. **A kettő összekötése**, a Render által adott címmel:
   ```sh
   CLOUDFLARE_API_TOKEN=… npm run setup -- --backend https://irz-platform-xxxx.onrender.com
   ```
   A `wrangler.toml` ekkor kitöltött azonosítói nem titkosak, mentsd el a tárolóba.
6. **Az első tanári fiók**: nyisd meg a `/irz/beallitas` oldalt. A kód a Render felületén, az `IRZ_SETUP_CODE` változónál látszik. A fiók létrejötte után ez az oldal megszűnik.

A 2. és az 5. lépés bármikor megismételhető, és frissítéshez is ugyanez a parancs kell. Az IRZ szerverét a Render magától újraépíti, ha a `main` ágon változik.

### Amit az ingyenes működésről tudni kell

- **Ébredés.** Negyedóra csend után a szerver elalszik. Ilyenkor az első belépő az „Az IRZ felébred…” feliratot látja, nagyjából egy percig. A honlap maga mindig azonnal megnyílik.
- **Hely.** Kották, hangfelvételek és mentések együtt 1 GB-ig férnek el. Egy fájl legfeljebb 25 MB, egy tanítványé összesen 60 MB lehet. Videóhoz a hivatkozás jobb választás.
- **Mentés.** Naponta egy másolat készül az adatbázisról a honlap tárába, és 14 napig marad meg. Néha érdemes egyet a saját gépedre is letölteni, ebben a mappában:
  ```sh
  kulcs="X-IRZ-Link: $(sed -n 's/^IRZ_LINK_KEY=//p' .portal-secrets)"
  curl -H "$kulcs" https://benedekkis.pages.dev/api/store/backup/                          # a mentések listája
  curl -H "$kulcs" -o mentes.dump https://benedekkis.pages.dev/api/store/backup/irz-2026-12-20.dump/0
  ```
- **Értesítés.** Az új jelentkezés a stúdióban és az IRZ tanári felületén jelenik meg. Ha telefonos jelzést is szeretnél, a `NOTIFY_URL` titokba tehetsz egy ntfy-címet; csak annyit küld, hogy érkezett valami.

### Visszaállítás mentésből

A Render felületén vedd fel az `IRZ_RESTORE` változót egy mentés nevével, például `irz-2026-12-20.dump`. A következő induláskor a szerver elmenti a mostani állapotot, majd visszateszi a régit, egyetlen alkalommal. Utána a változót törölheted.

### Ha egyszer kinövöd

Ugyanez a rendszer saját kis szerveren is fut, alvás és szűk tárhely nélkül: [`irz-platform/docs/TELEPITES.md`](../irz-platform/docs/TELEPITES.md). Az adatbázis mentése ott is visszatölthető.
