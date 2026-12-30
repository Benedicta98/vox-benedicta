# Kutatási útmutató és adatséma

Ez a leírás a `data/research/<azonosító>.json` fájlok készítésének szabályait rögzíti. Egy fájl egy intézmény többforrású, forrásmegjelöléses adatait tartalmazza. A Wikidata csak egy a források közül; a hivatalos, naprakész intézményi forrás elsőbbséget élvez.

## Alapszabályok

1. **Csak az kerül a fájlba, amit egy ténylegesen letöltött lapon olvastál.** Emlékezetből, keresési találat kivonatából vagy következtetésből nem veszünk fel adatot. Ha valamit nem találsz, a `gaps` listába írd, mit kerestél.
2. **Minden adathoz forrás, dátum és érvényesség tartozik:** a forrás címe (`url`), a letöltés napja (`accessed`), és az adat érvényességi ideje (`from`/`to`, vagy ha csak az tudható, hogy egy adott időpontban igaz volt: `asOf`).
3. **Minden adathoz szó szerinti idézet kell** (`quote`, legfeljebb 400 karakter, a forrás nyelvén, a letöltött szövegből kimásolva). Az ellenőrző program visszakeresi az idézetet a forrás eltárolt szövegében; ami nincs benne, az hibás adat. Névsoroknál (`teachers`, `alumni`) az idézet elhagyható, de a névnek szerepelnie kell a lapon.
4. **Forráselsőbbség:** hivatalos intézményi lap és dokumentum (szervezeti szabályzat, szenátusi határozat, éves jelentés, évkönyv) > állami és nemzetközi nyilvántartás > szakfolyóirat és megbízható sajtó > lexikon (Wikipédia) > egyéb. Ahol lehet, legalább két független forrást adj meg (`src` több elemmel).
5. **Ellentmondás:** ha két forrás mást mond, mindkettőt jegyezd fel a `conflicts` listában, és írd le, melyiket követted és miért.
6. **Az adott ország nyelvén is keress** (német, francia, orosz, lengyel, cseh, finn, japán, magyar), ne csak angolul. A neveket és megnevezéseket a forrás írásmódjával add meg; nem latin betűs névnél a `nameLatin` mezőbe kerül az átírás.
7. **Személyek:** csak nyilvános szakmai adat (név, tisztség, szakterület, időszak). Valós személyhez nem rendelünk pedagógiai nézetet, jellemzést, értékelést. Dokumentált módszer vagy reform a `methods` listába kerül, forrással és idézettel.
8. **Hallgatók:** nem gyűjtünk hallgatói névsort. Az `alumni` listába csak olyan egykori vagy jelenlegi hallgató kerülhet, akit az intézmény maga vagy megbízható nyilvános forrás név szerint, szakmai összefüggésben bemutat (nevezetes növendékek, díjazottak).
9. **Történelmi adatok:** a régi vezetőket, szerkezetet és megnevezéseket a korabeli alakjukkal add meg (például igazgató, főigazgató, rektor), a forrás szerint.
10. **A kutatói szöveg magyarul készül.** A megjegyzés (`note`), a hiányok (`gaps`) és az ellentmondások (`conflicts`) leírása a játék felületén is megjelenik: közérthető magyar mondatokban írd, belső mezőnevek nélkül. Az idézet, a nevek, az egységnevek és a tisztségnevek a forrás nyelvén maradnak.

## Eszközök

```bash
node tools/research/fetch.mjs <url>                       # letölti, eltárolja, kiírja a szöveget
node tools/research/fetch.mjs <url> --grep 'Rektor|Dekan' # csak az illeszkedő sorok a környezetükkel (--ctx N)
node tools/research/fetch.mjs <url> --links               # a lap hivatkozásai (navigáláshoz)
node tools/research/check.mjs <azonosító>                 # séma és idézetek ellenőrzése
```

A `fetch.mjs` HTML-t, PDF-et és sima szöveget kezel, általános ügyfélnévvel kér, és a letöltött lapot ujjlenyomattal együtt eltárolja (`.research-cache/`, a tárolóba nem kerül be). Az idézetet mindig a `fetch.mjs` által kiírt szövegből másold: az ellenőrző ugyanazt a szöveget használja.

Korlátok, amelyeket nem szabad megkerülni:

- Ha egy honlap robotellenőrzést ad (403, „Just a moment…”), azt a lapot nem olvassuk: böngészőnek álcázott kérés nem megengedett. Ilyenkor más forrásból (nyilvántartás, sajtó, lexikon) dolgozz, és a hiányt írd a `gaps` listába. A kutatás idején a Royal Academy of Music (`www.ram.ac.uk`) és a New England Conservatory (`necmusic.edu`) honlapja volt ilyen.
- Csak a hálózati engedélylistán szereplő gazdagépek érhetők el. Az archivált weblapok tára (`web.archive.org`) ebből a környezetből nem engedélyezhető, ezért archivált lapot csak akkor használj, ha azt egy elérhető gazdagép szolgálja ki (a forrás fajtája ilyenkor `archive`, az `archiveOf` az eredeti cím).

Egy intézmény adatai több részfájlba is kerülhetnek: `lfze.json` mellett például `lfze-oktatok.json` (az `inst` mező mindkettőben `lfze`). A fordító összevonja őket:

```bash
node tools/research/build.mjs          # ellenőriz, majd elkészíti a data/research/index.json fájlt és a docs/kutatas/lefedettseg.md jelentést
```

## A fájl szerkezete

```jsonc
{
  "inst": "mdw",                       // az intézmény azonosítója (a fájl neve)
  "researched": "2026-12-29",          // a kutatás napja
  "sources": [
    { "id": "s1", "url": "https://…", "title": "a lap címe", "publisher": "a kiadó neve",
      "kind": "official",              // official | official-doc | register | government | press | journal | scholarly | encyclopedia | archive | biography | other
      "lang": "de", "accessed": "2026-12-29",
      "published": "2025-10-01",       // a lap vagy dokumentum kelte, ha ismert (különben null)
      "archiveOf": null }              // archivált lapnál az eredeti cím
  ],

  // az intézmény nevei az idők során
  "names":    [ { "name": "…", "from": "1817", "to": "1909", "src": ["s3"], "quote": "…" } ],

  // az intézmény első számú vezetői (jelenlegi és történeti); title: a korabeli megnevezés a forrás nyelvén
  "leaders":  [ { "name": "…", "nameLatin": null, "title": "Rektorin", "from": "2015-10-01", "to": null,
                  "acting": false,     // megbízott vagy ideiglenes vezető
                  "src": ["s1", "s2"], "quote": "…", "note": "" } ],

  // további tisztségviselők: rektorhelyettes (vice), dékán (dean), tanszék- vagy intézetvezető (head), kancellár (chancellor) …
  "officers": [ { "name": "…", "title": "Vizerektorin für Lehre", "role": "vice", "unit": null,
                  "from": "2023-10-01", "to": null, "asOf": "2026-12", "src": ["s1"], "quote": "…" } ],

  // szervezeti egységek: karok, tanszékek, intézetek; fieldsEn: a tanított szakok angol kulcsszavai
  "units":    [ { "name": "Institut für Tasteninstrumente", "kind": "institute", "parent": null,
                  "fieldsEn": ["piano", "organ"], "from": null, "to": null, "asOf": "2026-12", "src": ["s4"], "quote": "…" } ],

  // létszámok és más számadatok az évvel együtt
  "figures":  [ { "what": "students", "value": 3000, "unit": "fő", "year": 2024,
                  "scope": "institution",  // institution: az egész intézmény (alapértelmezés) | music: csak a zenei kar vagy részleg
                 "part": true,            // (elhagyható) részadat: csak egy képzési szint, tagozat vagy program létszáma – nem lesz a modell támpontja
                 "derived": "sum",        // (elhagyható) számított összeg: a forrás két külön sorának összege; a megjegyzés megnevezi az összeadandókat, amelyek részadatként külön is szerepelnek
                  "src": ["s5"], "quote": "…" } ],
              // what: students | teaching_staff | staff_total | intl_students | intl_share_pct | applicants | admitted | budget | tuition

  // oktatók (hivatalos névsorból, tanszéki lapról): szakterület angol kulcsszóval
  "teachers": [ { "name": "…", "title": "Univ.-Prof.", "fieldEn": "piano", "field": "Klavier", "unit": "…",
                  "from": null, "to": null, "asOf": "2026-12", "src": ["s6"] } ],

  // nevezetes egykori vagy jelenlegi hallgatók (lásd a 8. szabályt)
  "alumni":   [ { "name": "…", "fieldEn": "violin", "from": null, "to": null, "src": ["s7"], "note": "" } ],

  // képzések, tantervi és felvételi követelmények
  "programs": [ { "name": "…", "level": "bachelor", "credits": 240, "years": 4, "fieldEn": "piano",
                  "asOf": "2026-12", "src": ["s8"], "quote": "…" } ],
              // level: pre-college | bachelor | master | doctoral | diploma | postgraduate | other

  // dokumentált pedagógiai módszerek, reformok, tantervi és felvételi szabályok
  "methods":  [ { "what": "…", "kind": "reform", "person": null, "from": "1907", "to": null, "src": ["s9"], "quote": "…" } ],
              // kind: method | reform | curriculum | requirement

  // intézménytörténet: alapítás, névváltás, összevonás, jogállás, épület, reform, vezetőváltás
  "history":  [ { "year": 1909, "to": null, "what": "…", "kind": "status", "src": ["s3"], "quote": "…" } ],
              // kind: founding | rename | merger | status | building | reform | leadership | closure | other

  // nemzetközi együttműködések: hálózati tagság, csereprogram, kétoldalú megállapodás, közös képzés
  "partners": [ { "name": "…", "kind": "network", "from": null, "asOf": "2026-12", "src": ["s10"], "quote": "…" } ],

  "gaps":      [ "Mit kerestem és nem találtam." ],
  "conflicts": [ { "what": "…", "a": "az egyik állítás (forrás: s1)", "b": "a másik állítás (forrás: s5)", "resolution": "melyiket követtem és miért" } ]
}
```

Dátumok: `éééé`, `éééé-hh` vagy `éééé-hh-nn`. Nyitott vagy ismeretlen végpont: `null`.

## A program által képzett ellenőrzöttségi fokozat

Nem kell kézzel megadni; a fordító a források fajtájából és az idézetek visszakereséséből számolja:

| Fokozat | Jelentés |
|---|---|
| hivatalos | legalább egy hivatkozott forrás hivatalos (intézményi lap vagy dokumentum, nyilvántartás, kormányzati közlés) |
| megerősített | legalább két, egymástól független kiadó forrása állítja |
| egy forrás | egyetlen, nem hivatalos forrás állítja |

Emellett minden adatnál rögzül, hogy az idézetet a program visszakereste-e a forrás eltárolt szövegében (gépileg ellenőrzött), vagy a forrásról nem volt pillanatkép (nem ellenőrzött).
