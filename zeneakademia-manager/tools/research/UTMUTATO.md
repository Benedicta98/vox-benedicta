# Kutatási útmutató és adatséma

Ez a leírás a `data/research/<azonosító>.json` fájlok készítésének szabályait rögzíti. Egy fájl egy intézmény többforrású, forrásmegjelöléses adatait tartalmazza. A Wikidata csak egy a források közül; a hivatalos, naprakész intézményi forrás elsőbbséget élvez.

## Alapszabályok

1. **Csak az kerül a fájlba, amit egy ténylegesen letöltött lapon olvastál.** Emlékezetből, keresési találat kivonatából vagy következtetésből nem veszünk fel adatot. Ha valamit nem találsz, a `gaps` listába írd, mit kerestél.
2. **Minden adathoz forrás, dátum és érvényesség tartozik:** a forrás címe (`url`), a letöltés napja (`accessed`), és az adat érvényességi ideje (`from`/`to`, vagy ha csak az tudható, hogy egy adott időpontban igaz volt: `asOf`).
3. **Minden adathoz szó szerinti idézet kell** (`quote`, legfeljebb 400 karakter, a forrás nyelvén, a letöltött szövegből kimásolva). Az ellenőrző program visszakeresi az idézetet a forrás eltárolt szövegében; ami nincs benne, az hibás adat. Névsoroknál (`teachers`, `alumni`) az idézet elhagyható, de a névnek szerepelnie kell a lapon.
4. **Forráselsőbbség:** hivatalos intézményi lap és dokumentum (szervezeti szabályzat, szenátusi határozat, éves jelentés, évkönyv) > állami és nemzetközi nyilvántartás > szakfolyóirat és megbízható sajtó > lexikon (Wikipédia) > egyéb. Ahol lehet, legalább két független forrást adj meg (`src` több elemmel).
5. **Ellentmondás:** ha két forrás mást mond, mindkettőt jegyezd fel a `conflicts` listában, és írd le, melyiket követted és miért.
6. **Az adott ország nyelvén is keress** (német, francia, orosz, lengyel, cseh, finn, japán, magyar), ne csak angolul. A neveket és megnevezéseket a forrás írásmódjával add meg; nem latin betűs névnél a `nameLatin` mezőbe kerül az átírás.
7. **Személyek:** csak nyilvános szakmai adat (név, tisztség, szakterület, időszak). Valós személyhez forrás nélkül nem rendelünk pedagógiai nézetet, jellemzést, értékelést. A nyilvánosan megfogalmazott szakmai álláspont a `profiles` szakaszba kerül, szó szerinti idézettel és az eredeti szövegkörnyezettel (lásd „Szakmai profilok”); magánemberi jellemvonást nem rögzítünk és nem találgatunk. Dokumentált módszer vagy reform a `methods` listába kerül, forrással.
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

## Szakmai profilok (`profiles`)

A profil egy valós oktató **nyilvánosan dokumentált** művészeti és pedagógiai álláspontját rögzíti: interjú, saját írás, előadás, mesterkurzus, hivatalos életrajz, kurzusleírás, dokumentált műsor és felvétel alapján. Nem jellemrajz: magánéleti, világnézeti, egészségi vagy jellembeli megállapítás nem kerülhet bele, és semmi, amit a személy nem a szakmájáról mondott vagy tett nyilvánosan. A profilok az intézmény `<azonosító>-profilok.json` részfájljába kerülnek (ugyanaz a fejléc és `sources` lista, mint a többi fájlban).

**Dimenziók** (az érték 0 … 1; a 0 az első, az 1 a második pólus):

| jel | dimenzió | 0 | 1 |
|---|---|---|---|
| `trad` | hagyomány és innováció | hagyományőrző | újító |
| `rep` | repertoárbeli nyitottság | szűk törzsrepertoár | széles, kortárs és ritkán játszott művek is |
| `vers` | specializáció és sokoldalúság | specialista | sokoldalú előadó és alkotó |
| `techd` | technikai követelmények | engedékeny | szigorú |
| `interp` | interpretációs szabadság | kottahű, kötött | szabad, egyéni |
| `improv` | a rögtönzés és a komponálás szerepe | mellékes | központi |
| `hip` | történetileg informált előadásmód | nem tekinti mércének | elkötelezett híve |
| `flex` | pedagógiai rugalmasság | egységes követelmény és módszer | a hallgatóhoz igazított út |
| `popview` * | a klasszikus és a populáris zene viszonya | értékkülönbséget lát | egyenrangúnak tekinti |
| `film` * | a filmzene művészeti értéke | alkalmazott zenének tartja | önálló művészetnek tartja |
| `genres` | nyitottság a jazz, a rock, az elektronikus és a könnyűzene iránt | távolságtartó | nyitott |
| `cross` | műfajközi együttműködés | nem támogatja | támogatja, maga is műveli |
| `popint` | populáris művek a hangversenyen és az oktatásban | kívül tartaná | beemelné |
| `aud` * | művészeti autonómia és közönségközpontúság | a művészi mérce az első | a közönség igénye az első |
| `prim` * | a klasszikus zene kulturális elsőbbsége | nem vall elsőbbséget | elsőbbséget vall |

A csillaggal jelölt dimenziók megítélést fejeznek ki: ezekhez csak **saját megnyilvánulás** (interjú, saját írás, előadás) rendelhető. Abból, hogy valaki mit játszik, nem következik, mit gondol.

**Egy profil szerkezete:**

```json
{ "name": "A személy neve a forrás írásmódjával",
  "statements": [
    { "id": "m1", "type": "interjú", "date": "2006-03", "src": ["s3"], "lang": "en",
      "quote": "Szó szerinti idézet az eredeti nyelven, a letöltött szövegből kimásolva (20–600 karakter).",
      "context": "Hol, kinek, milyen kérdésre vagy miről szólva hangzott el; ha a mondat egy hosszabb gondolatmenet része, annak a lényege is.",
      "hu": "Magyar tartalmi összefoglaló (nem szó szerinti fordításként).",
      "dims": { "prim": 2, "popview": -1 } }
  ],
  "dims": { "prim": { "why": "Miért ebbe az irányba és ilyen erősséggel olvasod a megnyilvánulás(oka)t; mi szól ellene, ha van ilyen." } },
  "values": [ { "text": "Nyilvánosan megfogalmazott oktatási értékrend egy tétele, saját szavakkal, röviden.", "st": ["m1"] } ],
  "gaps": [ "Melyik dimenzióhoz nem találtál nyilvános megnyilvánulást, és hol kerested." ] }
```

Szabályok:

1. **A megnyilvánulás fajtája** (`type`): `interjú`, `saját írás`, `előadás, mesterkurzus` (ezek saját megnyilvánulások, súlyuk 1); `hivatalos életrajz`, `tanterv, kurzusleírás`, `dokumentált gyakorlat` (műsor, felvétel, közös produkció, tanított tárgy; súlyuk 0,5); `harmadik fél` (kritikus, újságíró, pályatárs jellemzése: csak háttér, dimenzióhoz nem rendelhető).
2. **Az idézet a személy saját szava legyen**, ha a fajta saját megnyilvánulás. Újságírói összefoglalás („X szerint a popzene …”) nem saját megnyilvánulás: az `harmadik fél`. A forráslap szövegében a személy nevének szerepelnie kell (az ellenőrző megnézi).
3. **Az eredeti szövegkörnyezet kötelező** (`context`): ironikus, feltételes vagy egy konkrét helyzetre vonatkozó mondatot ne általánosíts. Ha a szövegkörnyezet nélkül a mondat mást jelentene, ne vedd fel.
4. **Irány és erősség** (`dims`): −2 erősen az első pólus felé, −1 mérsékelten, +1 mérsékelten a második pólus felé, +2 erősen. Egy megnyilvánulás **legfeljebb három** dimenzióhoz rendelhető, és csak ahhoz, amelyről közvetlenül szól. ±2 csak egyértelmű, általános érvényű kijelentésnél indokolt.
5. **Egyetlen kijelentésből ne következtess teljes értékrendre.** A program egy forrásra támaszkodva a középtől legfeljebb 0,2-re, két független forrásnál 0,3-ra, három vagy többnél 0,4-re engedi az értéket. Ezért ugyanarra a dimenzióra keress több, egymástól független megnyilvánulást, és az ellentétes irányút is vedd fel.
6. **Ami nem dokumentálható, az ismeretlen marad.** Ne tölts ki dimenziót „valószínűleg” alapon; a hiányt a `gaps` listában nevezd meg. Az ismeretlen nem semleges és nem elutasító: a játékban az illető az adott kérdésben nem foglal állást.
7. **Indoklás** (`dims.<jel>.why`): minden olyan dimenzióhoz, amelyhez megnyilvánulást rendeltél, írj egy-két mondatos indoklást: miért így olvasod, mennyire erős az alap, mi árnyalja.
8. **Értékrend** (`values`): a nyilvánosan megfogalmazott oktatási elvek rövid tételei, mindegyik megnyilvánulásra hivatkozva (például: „A kívülről játszást a mű elsajátításának feltételeként követeli meg.”).
9. **Időbeli változás:** ha valaki az évek során mást mondott, mindkét megnyilvánulást vedd fel a dátumával; a `why` mezőben jelezd a változást.
10. **Kritika és vita:** a személy saját, nyilvános bíráló megjegyzése (például a populáris kultúráról) felvehető, de mindig a teljes mondattal és a szövegkörnyezettel; mások róla szóló bírálata nem.
11. **A dimenzió arról szóljon, amiről a mondat.** A saját előadói mércéről szóló mondat nem a hallgatókkal szembeni követelmény; az istentiszteleti könnyűzenéről szóló vélemény nem a hangversenytermi vagy az oktatási műsorról szól; az elektronikus orgonát mint hangszert bíráló mondat nem az elektronikus zenéről. Ilyenkor a megnyilvánulás felvehető (a szövegkörnyezet mondja ki, mire vonatkozik), de ahhoz a dimenzióhoz nem rendelhető.
12. **Szűkítés egy műfaji kérdésre** (`dims.<jel>.only`, elhagyható): ha egy összevont dimenzió (például a jazz, a rock, az elektronikus és a könnyűzene iránti nyitottság) megnyilvánulásai csak az egyik műfajról szólnak, add meg, melyik műfaji kérdésben használhatja a játék: `"only": ["pop"]` (lehetséges értékek: `pop`, `film`, `cross`, `jazz`, `early`). Aki csak a populáris zenéről nyilatkozott, annak a szavaiból a játék így nem következtet a jazzről vallott nézetére.
13. **Gyenge alap.** Amit csak egyetlen, nem saját szavú megnyilvánulás támaszt alá (egy életrajzi mondat, egy tantárgyleírás, egy dokumentált eset), azt a program megjeleníti, de a játék döntésben nem használja: a szereplő abban a dimenzióban ismeretlen álláspontúnak számít. Ezt nem kell jelölni, a fordító számolja (legalább egy saját megszólalás vagy legalább két megnyilvánulás kell).

A modellértéket nem a kutató adja meg: a `tools/research/profil.mjs` szabálya számolja a megnyilvánulásokból (súlyozott erősségek összege × 0,1, a fenti korlátokkal). A fordító a profilokról olvasható jelentést is készít: `docs/kutatas/szakmai-profilok.md`. A rendszer teljes leírása, a játékra gyakorolt hatással együtt: `docs/SZAKMAI-PROFILOK.md`. A `node tools/research/check.mjs <azonosító>-profilok` minden idézetet visszakeres a forrás eltárolt szövegében.

## A program által képzett ellenőrzöttségi fokozat

Nem kell kézzel megadni; a fordító a források fajtájából és az idézetek visszakereséséből számolja:

| Fokozat | Jelentés |
|---|---|
| hivatalos | legalább egy hivatkozott forrás hivatalos (intézményi lap vagy dokumentum, nyilvántartás, kormányzati közlés) |
| megerősített | legalább két, egymástól független kiadó forrása állítja |
| egy forrás | egyetlen, nem hivatalos forrás állítja |

Emellett minden adatnál rögzül, hogy az idézetet a program visszakereste-e a forrás eltárolt szövegében (gépileg ellenőrzött), vagy a forrásról nem volt pillanatkép (nem ellenőrzött).
