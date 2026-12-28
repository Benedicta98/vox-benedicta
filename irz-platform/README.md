# IRZ platform

Többfelhasználós, telepíthető webalkalmazás (PWA) az Integrált Repertoáralapú Zenetanuláshoz: **egy mű, négy nézőpont** – játszom, megírom, rögtönzöm, hallom. A tanár személyre szabott utat készít, a tanítvány gyakorol, naplóz, kérdez, és mindketten ugyanazt a munkát látják.

A Repertoire Tracker androidos alkalmazás zenepedagógiai magjára épül (`../repertoire-tracker/core/domain`), azt változtatás nélkül használja. Az androidos alkalmazás ettől függetlenül tovább működik, a mentése ide is behozható.

| Mappa | Mi van benne |
|---|---|
| `server/` | A szerver: Kotlin, Ktor, PostgreSQL. Itt van minden jogosultság, üzleti szabály, fájl és az AI-kapu. |
| `web/` | A felület: React, TypeScript, Vite. Telepíthető, magyar és angol, világos és sötét. |
| `deploy/` | Dockerfile, compose, HTTPS, napi mentés, visszaállítás. |
| `docs/` | Dokumentáció, lásd lent. |

## Dokumentáció

- [Használat](docs/HASZNALAT.md): tanárnak, az első tanítvány meghívásától az első visszajelzésig
- [Telepítés és üzemeltetés](docs/TELEPITES.md): szerver, domain, mentés, frissítés, hibák
- [Architektúra és adatbázis](docs/ARCHITEKTURA.md): a kiinduló kód vizsgálata, döntések, táblák
- [Biztonság](docs/BIZTONSAG.md): kockázatok, védelem, és amit nem ígérünk
- [Adatvédelem](docs/ADATVEDELEM.md): GDPR-teendők a működtetőnek
- [Ütemterv](docs/UTEMTERV.md): mi készült el, mi jön

## Kipróbálás a saját gépeden, két perc alatt

Docker kell hozzá. A `deploy` mappában:

```sh
cp .env.example .env        # írj be egy IRZ_DB_PASSWORD és egy IRZ_SETUP_CODE értéket
docker compose -f compose.yaml -f compose.local.yaml up -d --build
```

Nyisd meg: <http://localhost:8080/beallitas>, és hozd létre a tanári fiókot a megadott kóddal.

## Fejlesztés

Docker nem kell, csak Java 21 és Node 22 vagy újabb.

```sh
cd web && npm ci && npm run build      # a felület
cd ../server && ./gradlew dev          # szerver beágyazott PostgreSQL-lel, mintaadatokkal: http://localhost:8080
```

Mintafiókok, csak fejlesztéshez: `tanar@pelda.hu`, `anna@pelda.hu`, `bence@pelda.hu`, jelszó: `Prelúdium és menüett 32`. A felület folyamatos szerkesztéséhez: `cd web && npm run dev` (a kéréseket a 8080-as szerverhez továbbítja).

```sh
cd server && ./gradlew test            # jogosultság, elkülönítés, mentés, útvonal, AI-kapu
cd web && npm test && npm run check    # felületi logika, a két nyelv egyezése, típusok
cd web && node e2e/lesson.mjs          # egy teljes óra két böngészőben, futó „dev” szerver mellett
cd web && npm run build && node e2e/clock.mjs   # a gyakorlás órája a valódi időhöz mérve, szerver nélkül
cd web && npm run build && node e2e/update.mjs  # így ér el egy új változat egy eszközt, amelyen még a régi van
```

Minden kiadáskor emeld a `web/package.json` verzióját: a Beállítások alján ez látszik, ebből tudható, melyik változat fut egy eszközön.

## Betűtípusok

Manrope (SIL Open Font License 1.1) és a TeX Gyre Schola szűkített, „IRZ Schola” néven szereplő változata (GUST Font License). A licencek a `web/public/licenses` mappában vannak, és az alkalmazással együtt kerülnek ki.
