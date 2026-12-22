# Biztonság

## Kockázatok és válaszok

| Kockázat | Válasz | Ellenőrzi |
|---|---|---|
| Egy tanuló más adatát látja | Kódbeli ellenőrzés és soronkénti védelem az adatbázisban; idegen azonosítóra „nincs ilyen” a válasz | `IsolationTest` |
| Egy továbbküldött hivatkozás másnak is megnyílik | Minden cím mögött belépés és jogosultság áll; a fájloknak nincs nyilvános címük | `IsolationTest`, `AccessTest` |
| Meghívó illetéktelen kézbe kerül | Egyszer használható, 14 napig él, visszavonható; csak a lenyomata van tárolva; a titok a `#` mögött van, ezért nem kerül szervernaplóba | `AccessTest` |
| Jelszópróbálgatás | Argon2id; korlát címre, hálózatra és a kettő párjára; a válasz nem árulja el, létezik-e a fiók | `AccessTest` |
| Ellopott munkamenet | `HttpOnly`, `Secure`, `SameSite=Lax`, `__Host-` süti; 30 nap tétlenség vagy 180 nap után lejár; eszközönként kiléptethető; jelszóváltás minden mást kiléptet | `AccessTest` |
| Más oldal kérést hamisít (CSRF) | Kötelező fejléc és eredetvizsgálat minden módosító kérésnél | `AccessTest` |
| Káros feltöltés | A szerver a tartalomból ismeri fel a formátumot; `nosniff`, elszigetelő CSP; HTML és SVG nem tölthető fel; méret- és tárhelykorlát | `LearningTest` |
| Szkript befecskendezése | React alapértelmezett kódolása, szigorú CSP beágyazott szkript nélkül | `AccessTest` |
| AI-kulcs kiszivárog | A kulcs csak a szerver környezetében él; a felület azt sem tudja, milyen szolgáltató van mögötte | `PathAndAiTest` |
| AI-költség elszabadul | Napi és havi korlát, kikapcsolható; az árakat meg kell adni | `PathAndAiTest` |
| Adatvesztés | Éjszakai mentés 14 napig, kipróbált visszaállítás, automatikus mentés gyakorlás közben | `deploy/restore.sh` |
| Régi összetevő sebezhetősége | Rögzített verziók; negyedévente frissítés ajánlott | kézi |

## Szerepek

| | Saját tanár | Tanuló | Más tanuló | Más tanár |
|---|---|---|---|---|
| Művek, szálak, anyagok | látja, szerkeszti | látja, a sajátját szerkeszti | – | – |
| Napló | látja, de a „csak én látom” és a vázlat rejtve marad | mindent | – | – |
| Tanár jegyzete a tanulóról | csak a tanár | a felületen nem látja, de az adatletöltésében benne van* | – | – |
| Hol tart a művel | saját nevében mond véleményt | saját nevében mond véleményt | – | – |
| Hozzáférés | szüneteltetheti, lezárhatja, új jelszóhoz hivatkozást adhat | letöltheti és törölheti az adatait | – | – |

\* A tanulóról írt jegyzet a tanuló személyes adata, ezért a hozzáférési jog erre is kiterjed; lásd [Adatvédelem](ADATVEDELEM.md).

## Amit nem ígérünk

- **Teljes másolásvédelem nincs.** Aki lát egy kottát, le tudja fényképezni. A nem menthető anyagnál nincs letöltés gomb, nem kerül az eszköz tárába, és a kottán ott áll, kinek a példánya. Ez visszatart, de nem akadályoz meg mindent.
- **Végpontok közötti titkosítás nincs.** A szerver üzemeltetője műszakilag hozzáfér az adatokhoz.
- **Kétlépcsős belépés még nincs.** Az ütemtervben a tanári fiókhoz elsőként szerepel.
- **A mentés ugyanazon a gépen van**, amíg valaki el nem viszi máshová; lásd [Telepítés](TELEPITES.md).

## Teendők a működtetőnek

1. A `.env` fájl titok: ne kerüljön levélbe, tárolóba, képernyőképre.
2. A tanári fiók jelszava legyen hosszú mondat, és máshol ne szerepeljen.
3. A szerver SSH-belépése kulccsal menjen, jelszóval ne.
4. Havonta frissíts (`docker compose pull && docker compose up -d --build`).
5. Félévente próbáld ki a visszaállítást egy másik gépen.
