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
| `db` | Az adatbázis táblái és a korábbi honlapról áthozott művek és fotók. A videótár a YouTube-kulcs beállítása után magától töltődik fel |
| `scripts` | Építés (`portal`), egyfájlos csomag (`package`), élesítés (`setup`), adatok betöltése (`data`) |
| `tests` | A kész oldal ellenőrzése és egy böngészős végigjárás |

## Kipróbálás a saját gépeden

Node 22 vagy újabb kell hozzá.

```sh
npm ci
npm run portal                       # a honlap és az IRZ együtt, az out mappába
node scripts/data.mjs --local        # egyszer: művek, fotók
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

### A leggyorsabb út: a honlap egyetlen fájlból

Ehhez csak egy ingyenes Cloudflare-fiók kell. A csomagot az `npm run portal && npm run package` készíti el (`benedekkis.zip`).

1. A [Cloudflare vezérlőpultján](https://dash.cloudflare.com/) „Workers & Pages › Create application”. A lap alján, a kis „Pages” hivatkozásnál kattints a „Get started” gombra, majd „Drag and drop your files”.
2. A projekt neve legyen `benedekkis`; mellette `.pages.dev` végződésnek kell állnia. Ha „Worker name” feliratot látsz, a Workers feltöltőjébe kerültél: „Back”, és keresd a Pages hivatkozást. Az a feltöltő figyelmeztet is: „Pages _routes.json is not supported”.
3. Húzd be a zip-fájlt, majd „Deploy site”.

A honlap ezzel nyilvános: minden oldal, a fotótár, a repertoár és az IRZ bemutatója működik. A jelentkezés és a kapcsolatfelvétel ilyenkor kész levelet ad, amelyet a látogató a saját levelezőjéből küld el. A stúdió és maga az IRZ akkor nyílik meg, ha az alábbi lépések is megvannak; ugyanaz a projekt folytatódik, a cím nem változik.

### A teljes rendszer

Minden lépés böngészőben megy, programot nem kell telepíteni.

1. **Neon.** Új projekt, európai régió (Frankfurt), PostgreSQL 18 vagy 17. A „Connect” gomb alatt másold ki a `postgresql://…` kezdetű címet. Ez jelszó is, ne küldd el senkinek.
2. **Render.** „New › Blueprint”, és válaszd ezt a tárolót; a `render.yaml` minden beállítást hoz. Három értéket kér: `IRZ_DB_URL` (a Neon címe), `IRZ_CONTROLLER_NAME` és `IRZ_CONTROLLER_CONTACT` (a neved és az elérhetőséged az adatvédelmi tájékoztatóba). A honlappal közös kulcsot (`IRZ_LINK_KEY`) és a beállító kódot (`IRZ_SETUP_CODE`) maga készíti el; a szolgáltatás „Environment” lapján látszanak.
3. **Cloudflare-token.** A [Cloudflare](https://dash.cloudflare.com/profile/api-tokens) oldalán „Create Token › Create Custom Token”, ezekkel a jogokkal: *Account › Cloudflare Pages › Edit*, *Account › D1 › Edit*, *Account › Workers KV Storage › Edit*, *Account › Account Settings › Read*.
4. **Titkok a GitHubon.** A tároló „Settings › Secrets and variables › Actions” oldalán a „Secrets” lapra kerül ez a három:
   - `CLOUDFLARE_API_TOKEN`: az előbbi token
   - `STUDIO_PASSWORD`: ezzel lépsz majd be a stúdióba (`/hu/admin`), legalább 12 jel
   - `IRZ_LINK_KEY`: a Render „Environment” lapjáról; a honlap és az IRZ szervere ebből ismeri meg egymást

   Az IRZ szerverének címe (`https://irz-platform.onrender.com`) a folyamatban már benne van. Ha a Render mást adna, a „Variables” lapon az `IRZ_BACKEND` változó felülírja.
5. **Közzététel.** Ha ez a kód a `main` ágra kerül, a „Website” folyamat magától létrehozza az adatbázist és a tárat, átviszi a tartalmat, összeköti a honlapot az IRZ-vel, és mindent közzétesz a `benedekkis.pages.dev` címen. Kézzel is indítható: „Actions › Website › Run workflow”.
6. **Az első tanári fiók.** Nyisd meg a `/irz/beallitas` oldalt, és írd be az `IRZ_SETUP_CODE` értékét. A fiók létrejötte után ez az oldal megszűnik.

Ezután minden változás, amely a `main` ágra kerül, magától kikerül a honlapra és az IRZ szerverére is.

Saját gépről is megy, a 4. és 5. lépés helyett: `CLOUDFLARE_API_TOKEN=… STUDIO_PASSWORD=… npm run setup`, mellé `IRZ_LINK_KEY=…` és `-- --backend https://…`. A megadott titkok ilyenkor a `.portal-secrets.json` fájlba is bekerülnek, amely nem jut a tárolóba.

### Amit az ingyenes működésről tudni kell

- **Ébredés.** Negyedóra csend után a szerver elalszik. Ilyenkor az első belépő az „Az IRZ felébred…” feliratot látja, nagyjából egy percig. A honlap maga mindig azonnal megnyílik.
- **Hely.** Kották, hangfelvételek és mentések együtt 1 GB-ig férnek el. Egy fájl legfeljebb 25 MB, egy tanítványé összesen 60 MB lehet. Videóhoz a hivatkozás jobb választás.
- **Mentés.** Naponta egy másolat készül az adatbázisról a honlap tárába, és 14 napig marad meg. Néha érdemes egyet a saját gépedre is letölteni:
  ```sh
  kulcs="X-IRZ-Link: a közös kulcs"
  curl -H "$kulcs" https://benedekkis.pages.dev/api/store/backup/                          # a mentések listája
  curl -H "$kulcs" -o mentes.dump https://benedekkis.pages.dev/api/store/backup/irz-2026-12-20.dump/0
  ```
- **Értesítés.** Az új jelentkezés a stúdióban és az IRZ tanári felületén jelenik meg. Ha telefonos jelzést is szeretnél, a `NOTIFY_URL` titokba tehetsz egy ntfy-címet; csak annyit küld, hogy érkezett valami.

### Visszaállítás mentésből

A Render felületén vedd fel az `IRZ_RESTORE` változót egy mentés nevével, például `irz-2026-12-20.dump`. A következő induláskor a szerver elmenti a mostani állapotot, majd visszateszi a régit, egyetlen alkalommal. Utána a változót törölheted.

### Ha egyszer kinövöd

Ugyanez a rendszer saját kis szerveren is fut, alvás és szűk tárhely nélkül: [`irz-platform/docs/TELEPITES.md`](../irz-platform/docs/TELEPITES.md). Az adatbázis mentése ott is visszatölthető.
