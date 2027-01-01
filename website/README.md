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
| `src/i18n` | A két nyelv egy helyen: névsorrend, dátum- és számformák, a felület szavai (lásd „Két nyelv”) |
| `src/styles` | A megjelenés; az oktatási fejezeté: `education.css` |
| `src/motion` | Az élő háttér: vonalrendszer, képek mélysége, átmenetek, mozgáskapcsoló |
| `public/scenes` | A fejezetek nyitóképei és mélységtérképeik |
| `functions`, `server` | Ami a honlapon válaszol: űrlapok, stúdió, kapu az IRZ-hez |
| `db` | Az adatbázis táblái és a korábbi honlapról áthozott művek és fotók. A videótár a YouTube-kulcs beállítása után magától töltődik fel. A `db/changes` mappa a későbbi tartalomcseréket őrzi: mindegyik egyszer fut le az éles oldalon, utána újra a stúdió dönt |
| `scripts` | Építés (`portal`), egyfájlos csomag (`package`), élesítés (`setup`), adatok betöltése (`data`) |
| `tests` | A kész oldal ellenőrzése és egy böngészős végigjárás |

## Két nyelv

A magyar és az angol változat ugyanabból a kódból készül, és mindkettőnek úgy kell szólnia, mintha eredetileg azon a nyelven írták volna. Ezt a `src/i18n` tartja egy kézben:

- **Minden szöveg pár.** `tr('magyarul', 'in English')`: így semmi sem létezhet csak az egyik nyelven.
- **A név** a nyelv szerinti sorrendben áll: `name(lang)` magyarul „Kis Benedek”, angolul „Benedek Kis”. Az oldalcímeket, a megosztási kártyákat és a keresőknek szóló adatokat a `src/lib/site.js` ebből rakja össze.
- **A felület szavai** (menü, gombok, címkék, állapotok, hibaüzenetek, képernyőolvasónak szóló szövegek) a `src/i18n/ui.js` szótárában vannak, `ui(lang)` adja őket. Ugyanazt a dolgot így mindenhol ugyanúgy hívjuk. Ami csak egy oldalé, az az oldal mellett marad, szintén párként.
- **Dátum, szám, felsorolás, idézőjel**: `format.date`, `format.range`, `format.number`, `format.list`, `format.quote` írja mindkét nyelv szokása szerint (2025. november 3–6. · 3–6 November 2025). Az angol brit helyesírású.
- **Nyelvváltás.** A fejléc kapcsolója ugyanarra az oldalra visz a másik nyelven, a cím minden részével (mi van nyitva, mire keresel), és ugyanoda görget vissza, ahol tartottál (`src/i18n/place.js`). Amit egy oldal meg akar őrizni, azt a címben tartja (`useAddress`) vagy a lapon belüli vázlatban (`useDraft`, `src/lib/keep.js`).
- **Nyelv nélküli cím.** A puszta kezdőcím a böngésző nyelve szerint választ (`functions/index.js`); az ismeretlen cím a saját nyelvén kap „nem található” oldalt.
- **Ami eredeti nyelven marad**: nevek, műcímek, márkajelek. Ezek listája: `tests/lib/allowed.mjs`. Az oldalak címe (`/en/philosophy/a-szabadsag-merteke/`) szándékosan közös a két nyelven, hogy a meglévő hivatkozások éljenek.

Az `npm test` három oldalról őrzi ezt: a szótár minden szava megvan-e mindkét nyelven; van-e a kódban közvetlenül a lapra írt, egynyelvű szöveg; és a kész oldalakon áll-e magyar mondat az angol változatban, angol a magyarban, vagy a név rossz sorrendben. Új felületi elemnél ezért elég a szótárból vagy párból dolgozni: ha valami kimarad, a teszt megmondja, hol.

## Az élő háttér

A kotta öt vonala végigkíséri az egész oldalt, és fejezetenként alakot vált. Ugyanaz az öt vonal lesz

| Hol | Mivé válik |
|---|---|
| Kezdőlap | kotta, rajta a névből faragott dallam fénylő hangjai |
| Music | felhangok, egy húr rezgései |
| Stories | tenger |
| Innovation | jel, amely hullámból lépcsővé finomodik |
| Philosophy | boltív |
| Education | négy szólam, az IRZ négy színében |
| Koncertek, Alkotói univerzum | orgonasípok |
| Bemutatkozás | kinyíló fény |
| Galéria, videótár | képkeretek |
| Kapcsolat, minden lap alja | egyetlen vonal: unisono |
| Hosszabb szövegek mellett | a lap szélén álló, félrehúzódó vonalak |

Így működik:

- Egyetlen rajzfelület fut végig minden oldalon (`motion/Stage.jsx`), ezért lapváltáskor nem szakad meg. Az alakok a `motion/forms.js`-ben, a kiválasztásuk a `motion/director.js`-ben van.
- Egy új szakasz úgy kap hátteret, hogy a `<Scene name="…" form="…">` lesz az első eleme. A kép szkriptek nélkül is látszik.
- A szöveg mindig valódi szöveg, a keresők és a képernyőolvasók ugyanazt kapják, mint mozgás nélkül.
- A **Mozgás** kapcsoló a fejlécben és a lap alján van. Az oldal a készülék „csökkentett mozgás” beállítását is követi: ilyenkor a vonalak állóképként maradnak meg.
- Lassú készüléken az oldal magától egyszerűsít: előbb a finomságot csökkenti, végül csak a képeket és a szöveget hagyja meg.

A nyitóképek a honlap korábbi illusztrációiból készültek. A nagyítás a Real-ESRGAN (BSD-3), a mélységtérkép a MiDaS (MIT) nyílt modellel történt. A valódi fényképeket egyik sem érintette, azok csak kivágást és sötétítést kaptak.

## Mozgáskészlet

Bármelyik elem egyetlen attribútummal kérhet mozgást, bármelyik oldalon, mindkét nyelven (`motion/toolkit.js`, a megjelenése a `styles/base.css` „The toolkit” részében). Új komponenshez ezért nem kell saját egérkövető vagy görgetésfigyelő kódot írni.

| Attribútum | Mit tesz |
|---|---|
| `data-glow` | meleg fény követi a mutatót az elemen (kártyák, csempék, sorok, képek) |
| `data-tilt="5"`, benne `data-depth="18"` | az elem térben a mutató felé dől; a mélységet kapó belső elemek előrébb lebegnek |
| `data-lean="8"` | néhány képpontnyit a mutató felé hajol, mint a fő gombok |
| `data-reveal="rise \| mask \| zoom \| words"` | látótérbe érve megjelenik: felemelkedik, a kép felülről kinyílik, a kép nagyobbról megnyugszik, vagy a cím soronként érkezik. Visszagörgetve visszafelé is lejátszódik |
| `data-parallax="0.12"` | a görgetéssel szemben mozdul, mintha távolabb volna |

Mindez megáll, ha a látogató kikapcsolta a mozgást (`html[data-motion='off']`: a saját kapcsolója dönt, nem a rendszerbeállítás), a fény és a dőlés pedig csak egérrel vagy tollal él. Szkriptek nélkül semmi nincs elrejtve. A pontos leírás példákkal a `motion/toolkit.js` elején olvasható.

## Utazás az orgonában

A kezdőlapon a nyitókép és az öt világ között egy görgetéssel vezérelt út visz az orgona homlokzatától a sípok között a játszóasztalig (`components/Voyage.jsx`, `styles/voyage.css`). Háromféleképpen mondja el ugyanazt:

1. **Mozgás nélkül vagy szkriptek nélkül:** három kép a szövegével, egymás alatt.
2. **Mozgással:** egyetlen álló ablak, amelyben a három kép a görgetésre egymásba úszik.
3. **Ahol a készülék bírja:** a képek helyét maga a hangszer veszi át három dimenzióban, valós időben (`src/organ3d`, three.js). A kamera a görgetést követi, ezért visszafelé is lejátszható.

A térbeli jelenet teljes egészében kódból épül: nincs letöltött modell vagy textúra. Csak akkor töltődik be, amikor a látogató a közelébe ér, és csak olyan készüléken, amely az oldal saját hátterét is gond nélkül rajzolja. Három minőségi szintje van (asztali gép, laptop és táblagép, telefon), a felbontását menet közben a képkockák idejéhez igazítja, és ha a készülék így is lassú, visszaadja a helyet a képeknek. Amíg az út kitölti az ablakot, az oldal háttere pihen.

A három állókép a kész jelenetből készül, ugyanott, ahol a három felvonás megpihen, így a képből a jelenetbe váltás nem látszik. Újrakészítésük (Playwright kell hozzá): `node scripts/voyage-pictures.cjs`.

## Amit az oldalak tudnak

- **Kezdőlap:** a nyitó jelenetek nyílbillentyűvel és ujjal is lapozhatók; az öt világ sípjai a mutató felé fordulnak, és ha a hangkép be van kapcsolva, mindegyik megszólal.
- **Zenei világ:** a repertoárból műsor állítható össze (sorrend, eltávolítás, billentyűzettel is), amely egy gombbal a kapcsolati oldal koncertmegkereséséhez csatolható; zeneszerzők szerinti ugrólista; a saját kompozíció oldala görgetéssel vezetett jelenet.
- **Koncertek:** közelgő és korábbi alkalmak külön, kinyitható műsorral; a közelgő esemény naptárfájlként letölthető (a böngészőben készül).
- **Kapcsolat:** koncertmegkeresésnél vezetett kérdések (alkalom, helyszín és hangszer, időpont, műsor), amelyekből olvasható, szerkeszthető üzenet áll össze. A szerver ugyanazt kapja, mint eddig.
- **Bemutatkozás:** léptethető idővonal (billentyűzettel és az évskáláról), a hely a címben is megmarad.
- **Fotógaléria:** a nagyító kis mozi: nagyítás és mozgatás (görgő, csípés, dupla koppintás, + és −), filmcsík, lapozás húzással.
- **Videótár:** „nemrég megnézett” sor (csak azonosítók, csak ezen az eszközön, törölhető), keresés a `/` billentyűvel.
- **Gondolatok és esszék:** a tíz téma gondolattérképe a témák saját kapcsolataiból; a megnyitott témákat az eszköz megjegyzi.
- **Innovációs labor:** a harmóniai redukció bemutatója meg is szólal (csak gombnyomásra).
- **Oktatás:** a műhelyben a játszott ütem kijelölve halad a kottában, és a háttér öt vonala a menüettre figyel.

Amit a látogató egy oldalon kiválasztott (keresés, szűrő, megnyitott kép vagy felvétel, félig megírt üzenet, összeállított műsor), az nyelvváltáskor megmarad: a címben (`useAddress`) vagy a lapon belüli vázlatban (`useDraft`) él.

## Előnézet, élesítés, visszaállítás

| Ág | Hova kerül |
|---|---|
| `claude/website-aaa` | az elkülönített előnézetre: `benedekkis-elonezet.pages.dev` |
| `main` | az éles oldalra: `benedekkis.pages.dev` |

Az előnézet külön Cloudflare-projekt, saját adatbázis és titkok nélkül. A keresők nem veszik fel, az IRZ hivatkozásai pedig az éles oldalra visznek, így az oktatási rendszerhez nem nyúl.

**Azonnali visszaállítás** (fél perc, nem kell hozzá új építés): Cloudflare → Workers & Pages → `benedekkis` → Deployments → a korábbi sor végén a három pont → *Rollback to this deployment*. Az adatbázist és az IRZ-t ez nem érinti.

A megújulás előtti változat a `main` ág `280d197` állapota.

## Kipróbálás a saját gépeden

Node 22 vagy újabb kell hozzá.

```sh
npm ci
npm run portal                       # a honlap és az IRZ együtt, az out mappába
node scripts/data.mjs --local        # egyszer: művek, fotók
node scripts/data.mjs --local --changes   # ami azóta változott (db/changes)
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
