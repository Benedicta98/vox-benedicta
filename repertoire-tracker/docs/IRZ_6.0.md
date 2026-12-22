# Repertoire Tracker 6.0 – „Egy mű – négy nézőpont”

Koncepció, audit és megvalósítási terv az Integrált Repertoáralapú Zenetanulás (IRZ) alapján.

---

## 1. Az új termékkoncepció

Az alkalmazás eddig arra a kérdésre válaszolt: **„Hány ütemet tudok már?”**
A 6.0 arra válaszol: **„Mit értek, mit hallok, mit tudok alkotni és előadni ebből a zenéből – és hol él még bennem?”**

| | 5.x | 6.0 |
|---|---|---|
| A rendszer atomja | az ütem állapota | **a mű mint világ** |
| Egy mű | sor a listában + ütemtérkép | négy nézőpontból bejárható tér, saját kottákkal, szintekkel, gondolatokkal |
| Fejlődés | tanult ütem % | kilenc dimenzió, forrás szerint szétválasztva |
| Tudás | a műhöz kötve elvész | **tudásháló**: a zenei gondolat átköltözik más művekbe, saját darabokba, improvizációba |
| Gyakorlás | időzítő + ajánlókártya | **szőtt gyakorlás**: egymásra épülő, mindig elhagyható zenei lépések |
| Kotta | külső hivatkozás | saját munkakörnyezet: PDF, MusicXML/MXL, MIDI, hang, videó, szöveg |
| Cél | – | művészi projektek, amelyek a művekre hivatkoznak, de nem másolják a haladást |

**A négy nézőpont** – *Játszom · Megírom · Rögtönzöm · Hallom* – nem négy menüpont. Ugyanannak a műnek ugyanazt
az ütemét mutatják másképp: ha a 12. ütemnél jársz a kottában, a nézőpontváltás is a 12. ütemnél nyílik.

### Vezérelvek

1. **A mű a középpont.** Minden adat (szint, szakasz, anyag, tudáselem, felvétel) a műhöz, azon belül *zenei helyhez* (ütemhez) kötődik.
2. **Nincs zár és nincs sorrend.** Minden szint, minden nézőpont, minden lépés azonnal elérhető.
3. **Az app nem állít olyat, amit nem tud.** A becslés mindig becslésnek látszik; a találkozás nem elsajátítás.
4. **A jutalom következmény, nem csali.** Új XP csak igazolt zenei eseményért jár, egyszer; semmi nem vész el, semmi nem jár le. (A Rest-Pause 5.1-es, percenként 1 XP-s szabálya a meglévő értékek védelmében megmaradt; a Beállításokban kikapcsolható.)
5. **A világ fényes, a munkaasztal csendes.** A felfedező felületek látványosak, a gyakorlófelületen csak a kotta van.
6. **Szolgáltatófüggetlenség.** Bármely AI-rendszer, kottaszerkesztő vagy tanár anyaga nyílt formátumban érkezik.

---

## 2. A jelenlegi rendszer (5.1) strukturális problémái

Az audit a teljes forrást átnézte (~53 400 sor Kotlin; `core/domain`, `core/data`, `app`).

**Ami jó, és marad:** tiszta tartományi réteg, tranzakciós események visszavonással, *származtatott* XP (soha nem vész el,
nem duplázódik), veszteségmentes migrációs lánc, offline működés, saját grafikai motor.

| # | Probléma | Hol | Következmény |
|---|---|---|---|
| S1 | Az ütemállapot az egyetlen haladásfogalom | `PieceProgress`, `PieceStats` | A „100%” azt sugallja, hogy a mű kész; harmónia, hallás, alkotás láthatatlan |
| S2 | A mű lapos rekord | `Piece` | Nincs szint, szakasz, anyag; a kotta csak egy URL (`sourceUrl`) |
| S3 | Nincs forrásjelölés | `progress_events` | Önértékelés és tény nem különböztethető meg |
| S4 | Nincs művek közti kapcsolat | – | A tudás a mű lezárásakor eltűnik |
| S5 | A gyakorlás = idő + ütemtartomány | `practice_sessions`, `Recommender` | Az ajánló csak hangszeres munkát tud javasolni |
| S6 | A `PieceCategory` egyszerre cél, állapot és életszakasz | `PieceCategory` | A fenntartás és az újraélesztés nem különül el; a művészi elmélyülés nem kifejezhető |
| S7 | A koncert csak utólag rögzíthető | `experiences` | Nincs jövőre irányuló projekt, a tervező nem ismeri a határidőt |
| S8 | Nincs médiatár | `CoverImageStore` | Nincs hová tenni kottát, felvételt, AI-anyagot |
| S9 | Az információs architektúra funkciók szerint tagolt | 5 fő fül + ~20 alképernyő | A mű szétszóródik: ütemtérkép, napló, kártya, univerzum külön helyen |
| S10 | Az XP csak ütemekből és percekből származik | `XpRules` | Zeneszerzés, improvizáció, hallás nem „számít” |

---

## 3. Az új információs architektúra

```
┌ Univerzum ───── a repertoár csillagtérképe, a művek közti tudásfonalak; ma kínált szőtt gyakorlás; projektek
├ Művek ───────── a teljes repertoár (szűrés, rendezés, új mű, Zenefelfedező)
├ Gyakorlás ───── szőtt gyakorlás · flow · láncolás · Rest-Pause · időzítő   (középső gomb)
├ Tudásháló ───── zenei gondolatok atlasza (művek ↔ gondolatok ↔ saját alkotások)
└ Utam ────────── fejlődés · díjak · projektek · krónika

Mű megnyitása ▶ MŰVILÁG
   ├ Világ        szintrétegek a csillagkép alatt, kilenc dimenzió, szakaszok, folytatás ugyanott
   ├ Játszom      ütemtérkép, játszható anyagok, felvételek, előadói útmutatók
   ├ Megírom      kompozíciós feladatok, saját darabok, ellenpont- és harmóniaminták
   ├ Rögtönzöm    improvizációs modellek, rögtönzések
   └ Hallom       hallásgyakorlat a mű saját anyagából, elemzés, referenciafelvételek
        │
        ▼
   MUNKAASZTAL   (csendes, teljes képernyős): kotta/hang/videó/szöveg – szintváltás ugyanannál az ütemnél
```

Az 5.x minden képernyője megmarad és elérhető; az ütemtérkép a *Játszom* nézőpont mélysége lett.

---

## 4. A felhasználói élmény teljes folyamata

1. **Megnyitás.** Az univerzum a saját repertoár; két mű között fonal húzódik, ha közös zenei gondolat köti össze őket.
2. **Belépés egy műbe.** A kamera a csillagképbe repül, alatta egymás fölött a szintek rétegei. Egyetlen főgomb: *Folytasd a 12. ütemnél*.
3. **Anyag érkezik.** Fájlok egyszerre kijelölve, vagy egy IRZ-csomag (bármely AI-tól, tanártól). Előnézet után a helyükre kerülnek.
4. **Munkaasztal.** Teljes kotta; alul vékony szintsáv. A szintváltás a zenei helyet tartja, nem az oldalt. Meghallgatható, lassítható, ismételhető.
5. **Nézőpontváltás.** Ugyanaz a hely – most a harmóniája, egy rögtönzési modell, egy hallási feladat.
6. **Gondolat kiemelése.** Kijelölt ütemekből egy koppintással tudáselem („Lefelé ereszkedő kvintszekvencia, 9–14. ütem”).
7. **Alkotás.** Rövid improvizáció felvétele vagy kompozíciótöredék; a felhasznált gondolatok hozzákötve.
8. **Visszatekintés.** Egy mondat, ha akarod; önértékelés, ha akarod. A felvétel visszahallgatása után az értékelés „felvétel alapján” jelölést kap.
9. **Következmény.** Új fonal az univerzumban, új réteg fénye, ritkán egy rejtett díj.
10. **Kihagyás után.** Semmi nem romlott el: a mű *újraélesztési* szakaszba kerülhet, és rövid visszatalálást kínál.

---

## 5. A javasolt adatmodell (Room v5)

Csak új táblák; a meglévő 15 tábla egyetlen oszlopa sem változik, ezért a migráció veszteségmentes.

```
pieces (változatlan)
  ├─< irz_works         1:1  életszakasz (kézi), utolsó zenei hely, világ-jegyzet
  ├─< irz_sections      névvel ellátott, tetszőleges, akár átfedő szakaszok (ütem-től–ig)
  ├─< irz_levels        szabad számú komplexitási szint, sorrend, leírás, ütemszám, eredeti-e
  ├─< irz_materials     minden anyag: szerep + formátum + nézőpont + szint; fájl | szöveg | hivatkozás
  │      └─< irz_anchors    ütem ↔ oldal / időpont (ettől tartható a zenei hely PDF-ben és hangban)
  ├─< irz_evidence      dimenzió × fokozat × FORRÁS (önértékelés | rögzített) + szakasz/szint szűkítés
  ├─< irz_activities    mi történt zeneileg (tevékenység, nézőpont, jegyzet, felfedezés, eredmény)
  └─< irz_creations     saját kompozíció, improvizáció, feldolgozás, kadencia

irz_knowledge  ─< irz_knowledge_links >─  mű (ütemhely) | alkotás     hogyan: találkozás · felismerés · alkalmazás
irz_knowledge  ─< irz_knowledge_relations (miből nő ki)
irz_projects   ─< irz_project_works >─ pieces      (hivatkozás, nem másolat)
               ─< irz_project_steps
irz_rewards    egyszeri jutalomkulcsok (kulcs = elsődleges kulcs → nem duplázható, törléstől nem vész el)
```

**Miért külön `evidence` és nem mentett százalék?** Mert a pillanatnyi kép mindig újraszámolható, a forrás megmarad,
és a képlet később javítható anélkül, hogy az adat sérülne.

### A kilenc dimenzió és a három forrás

| Dimenzió | Nézőpont | Mit becsülhet az app? |
|---|---|---|
| Technikai biztonság | Játszom | igen – az ütemtérképből |
| Előadói folyamatosság | Játszom | igen – az átmenetekből |
| Interpretációs érettség | Játszom | **nem** |
| Memóriabiztonság | Játszom | **nem** |
| Hosszú távú stabilitás | Játszom | igen – a stabil állapot időbeli kiállásából |
| Harmóniai megértés | Hallom + Megírom | **nem** |
| Hallási felismerés | Hallom | csak a hallásgyakorlat *mért* eredményéből |
| Improvizációs alkalmazhatóság | Rögtönzöm | **nem** |
| Kompozíciós alkalmazhatóság | Megírom | **nem** |

Nincs százalék: négy megnevezett fokozat van (*Ébredő · Formálódó · Megbízható · Elmélyült*), és a „még nem vizsgált” külön állapot.
Ha a felvétel és az önértékelés eltér, az app ezt megmutatja, nem átlagolja el.

### A tudáselem útja

*Találkoztam vele → Felismerem → Használom → Összeér* – az utolsó csak akkor, ha legalább két különböző műben vagy
alkotásban dokumentáltan alkalmaztad. Egy mű megtanulása önmagában soha nem léptet előre.

---

## 6. Innovatív funkciók

1. **Zenei hely mint közös koordináta.** Kotta, MIDI, hangfelvétel és szintek között az *ütem* a kapocs; eltérő ütemszámú szintnél szakaszos megfeleltetés, és az app jelzi, ha a hely csak közelítő.
2. **Hallásgyakorlat a saját műből.** A MusicXML/MIDI anyagból készül: *Melyik ütem szól? Melyik szint? Melyik akkord? Melyik szakasz?* Az eredmény mért adat, nem önértékelés.
3. **Szőtt gyakorlás.** A tervező nem feladatlistát ad, hanem *fonalat*: egy zenei gondolat köré rendezett játék–harmónia–improvizáció–alkotás lépéseket, amelyeket át lehet rendezni, kihagyni, cserélni.
4. **Vándorló gondolatok.** Ha egy gondolat több műben szerepel, a tervező összekapcsolja őket: „ez a szekvencia a Pachelbelben is ott van”.
5. **IRZ-csomag és AI-híd.** Nyílt JSON/ZIP formátum, és egy másolható kérés, amelyet *bármely* AI-rendszernek oda lehet adni; a válasz beilleszthető.
6. **Őszinte fejlődéstérkép.** Három forrás három különböző vonallal; a becslés soha nem írja felül, amit te mondasz.
7. **Életszakaszok a gyakorlásban.** Elsajátítás, fenntartás, újraélesztés, művészi elmélyülés – mindegyik más arányban sző.
8. **Rétegzett csillagkép.** A szintek egymás alatti átlátszó síkok; amelyikhez kotta tartozik, világít.
9. **Alkotói küldetések.** A mű valós adataiból (szakasz, gondolat, szint) születő, lejárat nélküli meghívások.
10. **Művek utóélete.** Befejezett mű nem archívum: a belőle származó gondolatok tovább élnek a hálóban.

---

## 7. Megvalósítási stratégia

Minden réteg végén fordul, tesztelt és használható az app.

| Réteg | Tartalom | Kész, ha |
|---|---|---|
| 1 | Tartományi modell, Room v5, migráció | valódi v4 adatbázis veszteség nélkül megnyílik |
| 2 | Tárolók, médiatár, mentés v5, jutalomkönyv | mentés → visszaállítás azonos adatot ad |
| 3 | Szabad számú szint, kotta: PDF, MusicXML/MXL, MIDI, helytartó váltás | szintváltás ugyanannál az ütemnél |
| 4 | Művilág, négy nézőpont, munkaasztal, import, felvétel | minden formátum megnyílik |
| 5 | Tudásháló, kilenc dimenzió | atlasz és fejlődéstérkép valós adatból |
| 6 | Szőtt gyakorlás, projektek, küldetések, rejtett díjak | a javaslat indokolt és elhagyható |
| 7 | Rétegzett univerzum, tudásfonalak, új navigáció | teljes út a megnyitástól a visszatekintésig |
| 8 | Teljes tesztkör, teljesítmény, dokumentáció, APK | aláírt 6.0.0, ugyanazzal a kulccsal |

### Műszaki döntések

- **Kottametszés:** MusicXML-hez az OpenSheetMusicDisplay 3.0 (BSD-3) az appba csomagolva, hálózat nélkül, elzárt nézetben. Saját metszőmotor egy orgonafúga hangzatos, többszólamú szövésénél gyengébb lenne; a zenei *logika* (elemzés, lejátszás, hallásgyakorlat, helytartás) viszont natív Kotlin.
- **Lejátszás:** a kottából az app maga állít elő MIDI-t, így a tempó és az ismételt szakasz szabadon változik.
- **Fájlok:** az app privát tárhelyén, tartalom szerinti névvel; a mentés külön, teljes archívumba (ZIP) is kérhető.
- **Engedély:** csak a mikrofon, és csak akkor, amikor felvételt indítasz.

---

## 8. Ami a 6.0.0-ban megvalósult

| Kérés | Hol él az appban | Forrás |
|---|---|---|
| Egy mű – négy nézőpont | a mű világa: *A mű · Játszom · Megírom · Rögtönzöm · Hallom* | `feature/work/WorkWorldScreen` |
| Interaktív tudásuniverzum | egy felületen: kották, szintek, redukciók, modellek, feladatok, felvételek, útmutatók, gondolatok, fejlődéstérkép | `WorkWorldScreen`, `WorkspaceScreen` |
| Progresszív rekonstrukció | szabad számú szint, saját kottával; váltás ugyanannál az ütemnél; saját szakaszok | `domain/irz/Places`, `WorkspaceScreen` |
| Többdimenziós fejlődés | kilenc dimenzió × három forrás, műre, szakaszra, szintre | `domain/irz/Development` |
| Zenei tudáshálózat | atlasz (térkép és lista), gondolat-lap, motívumkeresés, származás | `feature/atlas`, `domain/irz/KnowledgeNet` |
| Adaptív gyakorlás | Mai szál (a tervben: „fonal”) | `domain/irz/Weaver`, `feature/weave` |
| Gamifikáció nyomás nélkül | egyszeri növekedési XP, rejtett díjak, meghívások, fényívek | `domain/irz/Rewards`, `feature/journey` |
| Vizuális univerzum | rétegzett csillagkép, nézőpontonként más jelenet, művek közti fényívek | `WorkConstellation`, `ui/irz/RealmScenes`, `UniverseView` |
| Multimédiás munkakörnyezet | PDF, MusicXML/MXL, MIDI, hang, videó, kép, szöveg, hivatkozás; megosztás más appból | `media`, `feature/work`, `data/irz/IrzImporter` |
| Művészi projektek | hét projektfajta, lépések, több projekt egy haladással | `feature/projects` |
| Szolgáltatófüggetlenség | nyílt csomag és másolható kérés | [IRZ_PACKAGE.md](IRZ_PACKAGE.md) |

### Tudatos határok

- **Az app nem hallgatja és nem pontozza a játékot.** A felvétel visszahallgatható, az értékelés a zenészé. Az automatikus
  hangfelismerés többszólamú orgonajátéknál megbízhatatlan volna, és hamis pontosságot sugallna.
- **Az akkordkérdéshez akkordjelnek kell lennie a kottában.** Az app nem talál ki harmóniát.
- **PDF-ben és hangfelvételben** a zenei helyet a zenész egy-egy ütemjelölővel köti meg; a köztes hely becsült, és ez látszik.
- **AI-rendszerrel az app nem beszél közvetlenül**: a kérést te viszed el, a választ te hozod vissza.
