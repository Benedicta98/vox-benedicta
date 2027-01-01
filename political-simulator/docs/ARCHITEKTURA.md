# Architektúra

## Alapelvek

- **A világ egyetlen egyszerű JSON-állapot** (`src/world/types.ts`). Menthető, elágaztatható, összehasonlítható.
- **Az állapotot két belépési pont módosítja**: `tick(w)` egy napot léptet, `exec(w, parancs)` a játékos döntését hajtja végre. A parancsok naplóba kerülnek, így a játszma a véletlenmagból és a naplóból pontosan visszajátszható.
- **Megismételhetőség**: minden alrendszer saját véletlenfolyamot kap (`core/rng.ts`), a hatvány-, logaritmus- és szögfüggvények saját megvalósításúak (`core/dmath.ts`). **Ismert hiány:** tíz motorfájlban maradt beépített `Math`-hívás, és ezek eredménye a Node és a böngésző között az utolsó jegyekben eltérhet, ezért ugyanaz a mag a két környezetben hosszabb távon eltérő világot adhat (lásd `LATVANY_FELMERES.md`, „Ismert motorhiba”). Egy környezeten belül a futás megismételhető.
- **A szimuláció nem tud a megjelenítésről.** A `core`–`game` mappák felület nélkül, parancssorból is futnak; a tesztek így dolgoznak.

## Rétegek

```
data/  (verziózott adatcsomagok)          src/i18n (nyelvtan, felületszótár)
   │                                               │
world ── institutions ── politics ── gov ── economy ── society ── actors ── events
   └──────────────── game (tick, parancsok, játékos) ─────────────────┘
                              │ csak olvasás
     tv (műsorszerkesztő) ── globe ── scenes ── characters ── audio
                              │
                    render (saját WebGL2) ── ui ── app
```

| Kért rendszer | Hely |
|---|---|
| Globális világmodell | `src/world`, `src/game/tick.ts` |
| Földrajzi és térképmotor | `src/geo`, `src/globe`, `src/ui/globeview.ts` |
| Intézményi és választási motor | `src/institutions`, `src/politics/election.ts`, `runoff.ts` |
| Önkormányzatok | `src/local/rules.ts` (szabályok), `data.ts` (hivatalos adat), `sim.ts` (szimulált választás), `night.ts` (a számlálás menete a műsorhoz), `map.ts` (településtérkép), `src/ui/s-local.ts` |
| Választások, naptár | `src/politics/calendar.ts` (a kitűzött választások a léptető szabályaiból), `src/world/membership.ts` (EU-, NATO-, euróövezeti tagság a kezdőnap szerint), `src/ui/s-elect.ts` |
| Gazdasági szimuláció | `src/economy/model.ts`, `src/gov/effects.ts` |
| Társadalmi szimuláció | `src/society/model.ts` |
| Szereplők döntéshozatala | `src/actors`, `src/politics/parties.ts`, `campaign.ts`, `formation.ts`, `src/gov/agenda.ts` |
| Eseménygenerátor | `src/events` |
| Diplomácia | `src/world/diplomacy.ts` |
| Pártprofilok, ideológiai változás, államrendszerek | `src/polity/dims.ts` (dimenziók, mutatók, rezsimbesorolás), `seed.ts` (kiinduló értékek a V-Dem- és a V-Party-kivonatból, becslések jelölve), `regime.ts` (intézményi dinamika, fordulópontok, a többi ország pártjai), `elite.ts` (a többi ország szereplői: pártelnökök, vezető politikusok, áramlatok, elnökválasztás, szakadás, a kormányfő személye), `ideology.ts` (a játszott ország pártjai, áramlatok, politikusok; a profil hatása a döntésekre), `view.ts` (a felület adatai, csak olvas), `src/ui/s-ideo.ts` (képernyő); leírás: [POLITIKAI_RENDSZER.md](POLITIKAI_RENDSZER.md) |
| Kapcsolati háló | `src/net/graph.ts` (csomópontok, élek, eredetjelölés, elrendezés, feliratozás; tiszta függvények, az állapotot csak olvassák), `src/ui/s-net.ts` (képernyő) |
| Valós idejű megjelenítő | `src/render` |
| Procedurális környezetek | `src/scenes` |
| Karakterek és animáció | `src/characters` |
| Televíziós rendszer | `src/tv` |
| Hang és beszédszintézis | `src/audio` |
| Felhasználói felület | `src/ui`, `src/app` |
| Adatfrissítés | `src/data`, `tools/update-data.mjs`, `tools/data` |
| Mentés és archívum | `src/save`, `src/ui/saves.ts`, `src/ui/s-media.ts` |

## A világ léptetése

Naponta: események szálai, törvényhozás, tárgyalások, a játékos határidői. Hetente: teendők, közvélemény. Havonta: gazdaság mind a 197 szuverén országban ugyanazzal az egyenletrendszerrel, társadalom, pártok, szereplők. Évente: költségvetés, népesedés, nemzedékváltás.

A **fókuszország** részletesen fut (frakciók, minisztériumok, törvényjavaslatok, régiók, társadalmi csoportok). A többi ország egyszerűbb, de önállóan él: gazdaság, választás, kormányváltás, konfliktus, szerződés.

### Gazdaság

Havi lépésközű makromodell: kibocsátási rés, inflációs várakozás, kamatszabály, Okun-kapcsolat, adósságazonosság, kockázati felár, tőke- és termelékenységi trend. A közpolitikák nem közvetlenül adnak népszerűséget. Csatornákon hatnak (egészségügy, beruházás, lakhatás, bizalom), eszközönként eltérő időállandóval és a kormányzati kapacitással arányosan. A tesztek a könyvelési azonosságokat minden lépésben ellenőrzik.

### Társadalom és választás

Összevont, kitalált társadalmi csoportok és térségek modellje, személyek profilozása nélkül. A pártválasztást programtávolság, teljesítmény, vezető, pártkötődés, szervezet és kampány alakítja. A választás térségi szavazatszámokból indul, a mandátumokat az ország saját szabálya osztja ki.

### Események

Az esemény nem előre megírt jelenet, hanem **szál**: kiváltó feltétel, előzmény, szakaszok, döntések, következmények. A döntési lehetőségek hatása adatként tárolódik, ezért mentés után is ugyanúgy lefut. A 27 szálfajta egymásba is átalakul (bezárás → sztrájk → tüntetés → miniszteri lemondás → koalíciós válság). A szövegek a világ állapotából épülnek, ismétléskerüléssel.

## Megjelenítő

Saját WebGL2-csővezeték: fizikai alapú anyagmodell (fém, fa, szövet, bőr, bőrfelület), irányított és pontfények, árnyéktérképek, besugárzás-rács a közvetett fényhez, síktükröződés a padlón és a pulton, környezeti takarás, mélységélesség, fényudvar, HDR-színleképzés. Négy minőségi fokozat van; automatikus módban a program a mért képidő alapján vált közöttük.

A geometria távolságmezőkből, forgástestekből és söprésekből készül. A szereplők csontvázat, kétcsontos inverz kinematikát, pislogást, tekintetkövetést és hanghoz igazított szájmozgást kapnak. Az ülésterem tetszőleges létszámra épül fel. A termek bejárhatók, a járás a díszlet háromszögeiből készült foglaltsági rácson ütközik.

## Televízió

`rundown.ts` a szimuláció archívumából adásmenetet ír, `gfx.ts` élőben rajzolja az ábrákat, `director.ts` díszletet, kamerát és gesztusokat vezérel, `audio/speech.ts` pedig kiejtésből számított formánsszintézissel beszél. Felvett hang vagy videó nincs benne.

A választási éjszakákat egy-egy szerkesztő (`Desk`) írja. **Bemutatót ad, nem számlálást:** a `src/politics/reveal.ts` a választás tárolt végeredményéből megnyitási sort épít (egységenként a valódi végeredménnyel, a képernyőre kiírt sorrendben), a szerkesztő ennek `t ∈ [0,1]` pillanatához ad mondatot és ábrát. A parlamenti választásé a `NightDesk` (`tv/night-desk.ts`), az önkormányzatié a `LocalDesk` (`tv/local-desk.ts`) a `src/local/night.ts` megnyitási sorával. Futó összeg csak a megnyitott egységek végleges mandátumaiból készül; „feldolgozottság”, számlálási óra, futó országos arány és becslés nincs. Ugyanerre a magra épül a felület **választási központja** (`ui/s-election.ts`, `ui/elect-board.ts`) és a `src/politics/coalitions.ts` koalíciószámolója; a részletes amerikai modell választási éjszakája a saját, ugyanilyen elvű magját használja (`src/usa/reveal.ts`).

## Önkormányzatok: dokumentált kiindulás és szimuláció

- **Három hivatalos eredmény** (`data/hu/local-2014.json`, `local-2019.json`, `local-2024.json`) közös szerkezetben érhető el (`Doc`, `src/local/data.ts`): `docOf(év)` adja az adott választást, `docAt(nap)` a megadott nap előtti legutóbbit.
- **Kiinduló állapot** (`initLocal`, `src/local/sim.ts`): a játék kezdőnapja előtti legutóbbi választás (`LocalState.src` őrzi az évét). A későbbi valós eredmény soha nem kerül a játékállapotba; az Archívum fül közvetlenül az adatfájlokból olvas.
- **Változások a választás és a kezdőnap között** (`data/hu/local-changes.json`): `holderAt(év, település, nap)` megmondja, hogy a kezdőnapon ismert-e utód (`e`), vagy a tisztség betöltője nem állapítható meg. Egy változás `from` napjától már bekövetkezhetett, `sure` napjától biztosan érvényes; utódot a játék csak `sure ≤ kezdőnap` esetén vesz át. `LocalState.real` jelöli, hogy a `names`-ben álló név dokumentált személyé (1: NVI időközi eredmény, 2: Wikidata).
- **Megerősítés:** `confirmed(év, település)` igaz, ha a Wikidata szerint a győztes a ciklusban végig hivatalban volt. A műsor (`LocalDesk`) valós személyt csak akkor nevez meg, ha `mayorIsConfirmed` igaz.
- **Szimulált választás** (`runLocal`): a szerkezeti adatokat (kerületek, a helyi szervezetek ereje) a kiinduló választásból veszi, a testületi létszámot is; a fővárosi szabály a választás napja szerint vált (`capitalRule`, `capitalCompSeats`).
- **Régi mentés:** a `src` nélküli mentés a 2024-es állapotként viselkedik; a `real` hiánya azt jelenti, hogy minden dokumentált név az általános választás győztese.

## Új országmodul

1. Másold le a `src/institutions/modules/hungary.ts` szerkezetét (`InstitutionSpec`, `SCENARIOS`, térségek, `SOURCES`).
2. Minden valós adat kapjon forrást és érvényességi dátumot; a becslés jelölése kötelező (`est`, `status`).
3. Vedd fel a modult a `src/institutions/derive.ts` felülírásai közé, és írj hozzá választásitest-esetet hivatalos eredményből.

Részletes modul nélkül az ország a levezetett intézményi szabályokkal és a nyilvános országadatokkal játszható.

## Az Egyesült Államok részletes modellje a világban

Az amerikai részletes modell (`src/usa/`, állapota a mentésben: `w.us`) választható réteg a világmotor fölött: 50 tagállam, a megyék, a kongresszusi és a tagállami törvényhozási körzetek, a szövetségi, a tagállami és a helyi intézmények, minden szint választásai. A kezdőállapot a 2027. január 1-jei dokumentált állapot; minden későbbi esemény szimuláció.

- **Bekapcsolás.** `newGame({ …, us: true })`; a fiktív városmodul (`fic: { id }`) magával hozza. Csak támogatott kezdőnapon hat (ma egy ilyen van: 2027. január 1.). Kapcsoló nélkül a világ bitre azonos a modul előttivel; ezt a `tests/usa-golden.test.ts` kilenc rögzített világa őrzi. Ugyanaz a mag a modellel és nélküle két különböző világot ad: az Egyesült Államok általános lépése kimarad, ezért a közös véletlenfolyamok a második hónaptól másképp alakulnak. A két világ statisztikailag hasonló marad.
- **Két üzem.** *Háttér* (más a játszott ország): a teljes addigi napi lépés fut; az amerikai modell napi lépése (`usDay`) a nap végén, a havi (`usMonth`) a hónap első napján következik. *Amerikai játék* (`usPlay(w)`: a játszott ország az USA, és a modell be van kapcsolva): a nap lépését a `tickUs` adja (nemzetközi nap; a hónap első napján világgazdaság, nemzetközi kapcsolatok, az amerikai havi lépés, rezsimdinamika; a többi ország választásai; amerikai nap). A `w.nation` ilyenkor alvó váz: a motor nem lépteti, a felület nem mutatja. A lépés szövetségi választási napon `election`, a játékosnak szóló új kérdésnél `decision` jelzéssel áll meg.
- **Melyik a „játszott ország”?** Az `isNation(w, id)` (`src/usa/util.ts`) áll az `id === w.focus` összehasonlítás helyén mindenütt, ahol a `w.nation` által hordozott országról van szó. Modell nélkül ugyanaz az összehasonlítás; amerikai játékban az USA a világgazdaság, a diplomácia és a rezsimdinamika számára ugyanolyan ország, mint a többi.
- **Illesztő (`src/usa/link.ts`).** Amíg a modell fut, egyedül ez írja a `w.countries.USA` politikai mezőit: a pártokat (legfeljebb hat és az „Egyéb és független” gyűjtősor), az elnököt és a megbízatását, a két ház összetételét, a választási naptárt, a kormányváltást, a költségvetési irányt (az elfogadott szövetségi adó-, jóléti és egészségügyi politikából), az intézményi mutatók mozgatóit, a választási archívum sorait, a kormányzati leállás és az adósságplafon-válság gazdasági hatását, a híreket. Visszafelé nem hat: a részletes modell állapota ugyanaz az illesztővel és nélküle (teszt: 11 év; mérés: 2 mag × 25 év).
- **Mi marad az általános motoré az USA-ban.** A recessziók, a közbizalom, az adósságválság, a rezsimbesorolás, a szankciók és a teljes diplomácia. Kikapcsol: az általános választás, a pártok támogatottsága és megújulása, az elitréteg, az alkotmányos eljárások.
- **Felfüggesztés.** Ha az általános motorban megtörik az alkotmányos rend (puccs, összeomlás), a szövetségi tisztségek semleges szöveggel megüresednek, a tagállamok tovább működnek, és a szövetségi szint a következő törvényes választás előestéjén indul újra, csak kitalált szereplőkkel. Amíg valós személy az elnök, ilyen törés nem következhet be.
- **Parancsok.** `exec(w, { k: 'us', c })`; naplózott és visszajátszható. A homokozó parancsai (`sb-…`) homokozó módot kérnek; a pálya és a városmodul parancsai amerikai játékot és a megfigyelőtől eltérő módot. Amerikai játékban az addigi parancsok nem érvényesek. Az elutasított parancs nem hagy nyomot.
- **Betöltés.** `usLoad(w)` a mentés beolvasása után (az `App.open` hívja). Ha a mentés más adatcsomaggal készült: háttérben a részletes modell leválik, és az általános amerikai modell megy tovább ugyanazzal a választási naptárral; amerikai játékban a betöltés magyar nyelvű hibaüzenettel megáll.
- **A modult használó kódnak** be kell töltenie a `src/usa/index.ts` fájlt (az alkalmazás megteszi); enélkül az első hívás magyar nyelvű hibát dob. Modell nélküli világ a modul kódját nem hívja.

**A felületen.** A kezdőképernyő „Ország és kiindulópont” lépésén kapcsolható be (`src/ui/start-opts.ts`: `usOffer`, `usOn`, `toNewGame`): a játszott Egyesült Államoknál alapból be, más országnál ki van kapcsolva; nem támogatott kezdőnapon a szakasz az okot írja ki. Játszott országként valóságalapú, homokozó és megfigyelő módban indítható; alternatív történelemben nem, mert egyetlen dokumentált kezdőállapota van. Játszott USA-nál a kezdőképernyő karakter- és pártlépése elmarad: a szereplő a „Saját pálya” fülön jön létre (`src/ui/s-usa-career.ts`, a `start` parancs). A „Homokozó” fül (`src/ui/s-usa-sandbox.ts`) homokozó módban látszik. A két fül megjelenítés nélküli része a `src/ui/s-usa-cmd.ts`: hogy egy lépés most lehetséges-e, azt a motor próbája (`career.ts: trial`) mondja meg a világ másolatán, elküldött parancs nélkül. Amerikai játékban az alvó `w.nation` képernyői helyett az amerikai képernyő nyílik (`src/ui/s-usa-nav.ts`), a megállás szövegét a `src/ui/s-usa-pause.ts` adja. A képernyők parancsot csak az `App.us(parancs)` segéden át adhatnak ki.

**A fiktív város füle.** A választható modul kapcsolója a kezdőképernyőn a részletes modell alatt áll (`start-opts.ts`: `ficOffer`, `ficOn`, `ficPick`). A fül (`src/ui/s-usa-fic.ts`, a lapjai: `s-usa-fic-people.ts`, `s-usa-fic-town.ts`, `s-usa-fic-me.ts`, a homokozó-vezérlők: `s-usa-fic-box.ts`) csak akkor látszik, ha a világban fut a modul, és csak a `src/usa/fiction-view.ts` nézeteit olvassa. Ami a saját lakóval most nem tehető meg, annak okát a parancs próbája adja a világ másolatán (`s-usa-fic-logic.ts`: `tryFic`); a feltételeket a felület nem írja le újra. A modul lapjain kívül minden lakó és párt neve jelölést visel: jelvényt (`person`, `ptg`) vagy egyszerű szövegben „(fiktív)” végződést (`src/usa/view.ts`: `nameT`).

## A játszott ország a közös rezsimmotoron: előkészítés zárt kapcsolóval

A többi 196 ország a közös rezsimmotoron (`src/polity/*`) demokratizálódik vagy válik diktatúrává; a játszott ország egyelőre a régi, folyamatos képlettel változik. A kettő összekötésének motoroldala elkészült, de nincs bekapcsolva:

- `polity/host.ts`: a játszott ország országsor-alakú, élő **nézete** (`viewOf`), a motor által rögzített **tettek** listája (`act`, `actsOf`), és a kapcsoló (`hostOf`). A kapcsoló minden világban zárva van (`LIVE = false`); teszt az `openSeam(w)` hívással nyithatja ki. A mély modellel játszott Egyesült Államoknál a kapcsoló nyitva sem hat.
- `polity/regime.ts`: a havi lépés a játszott országnál a `stepHome` függvényben dönt: zárt kapcsolónál a régi képlet fut változatlanul (`follow`), nyitottnál a közös motor a nézeten.
- `politics/order.ts`, `politics/turning.ts`, `career/regime.ts`: a következő csomagok helye (mi engedett egy adott rendben; a tettek átvezetése a teljes modellbe; a játékos saját lépései). Most csak az aláírásaik élnek.

Zárt kapcsolóval a világok bitre azonosak a korábbiakkal (lásd TESZTEREDMENYEK.md). A felhasználó számára ez a lépés még semmit nem változtat.

## Mentések és adatváltozatok

A mentés tartalmazza a teljes világot, a parancsnaplót és az adatcsomag azonosítóját. Az adatcsomag telepítése csak az új játszmákra hat, és egy lépésben visszavonható.

## A kész oldal: egyetlen fájl, tömörítve beágyazott adatokkal

A `npm run build` (`tools/build.mjs`) egyetlen önálló HTML-fájlt készít: a program, a stílusok, a képek és az összes adat benne van, hálózatra nincs szükség. A fájl mérete legfeljebb 16 MiB lehet; a kiadási build e fölött hibával megáll.

A nagyobb JSON-adatfájlok (32 KB fölött) tömörítve kerülnek az oldalba: nyers DEFLATE (RFC 1951) és base64, fájlonként ellenőrző összeggel. Induláskor a `src/core/unpack.ts` saját, szinkron kibontója állítja vissza őket, külső függőség nélkül; ha az adat sérült, a program hibával megáll, részleges adatot nem használ. Egy fájl csak akkor kerül be tömörítve, ha így legalább ötödével kisebb: a már tömör bináris csomagok (például az amerikai térkép) változatlanul maradnak. A forráskód, a fejlesztői build és a tesztek a JSON-fájlokat közvetlenül olvassák.

Mért hatás (2027. január 1.): 37 adatfájl 7,48 MB helyett 3,28 MB; a kész oldal 14,65 MB-ról 10,75 MB-ra csökkent, az indulás ideje nem változott mérhetően (a két változat felváltva, háromszor mérve: 5,1–5,4, illetve 4,9–5,3 másodperc a terhelt fejlesztői gépen, a világ felépítésével együtt). A kibontót a `tests/unpack.test.ts` ellenőrzi: minden adatfájl bájtra pontosan visszaáll, mindhárom blokkfajta és a tömörítő minden beállítása mellett, és a sérült adat soha nem marad észrevétlen.

## Világkrónika: a múlt olvasómodellje és az éves világrekord

- **Olvasómodell** (`src/world/chronicle.ts`): `historyOf(w)` megmondja, mely évekről van adat és milyen forrásból; `worldAt(w, év)` az adott év állapotát adja minden országra és részletesen a játszott országra. Minden érték `{ v, src: 'doc' | 'sim' }` vagy `null` („nincs adat”); becsült vagy két pont közé húzott érték nincs.
- **Éves világrekord** (`World.yb`, `src/world/yearbook.ts`): passzív archívum, január 1-jén íródik a hónap számításai előtt. Véletlent nem húz, más mezőhöz nem nyúl, és a szimuláció nem olvassa; régi mentésben hiányzik, és a betöltés utáni első január 1-jén indul. A `tests/usa-golden.test.ts` a rögzített mintákat e mező nélkül képezi, így a minták a rekord bevezetése előttiek maradtak.
- **Térképrétegek** (`src/maplayers/`): `registerLayer({ id, label, legend, years(w), value(w, egység, év) })`; a földgömböt és a síktérképet (a 2D megfelelőt) ugyanaz a réteg színezi. Új réteg vagy későbbi modul ide regisztrál.
- **Idővonalak összevetése** (`src/save/digest.ts`): a mentésből kis, összevethető kivonat készül; két elágazott mentés az első eltéréstől állítható egymás mellé.
