# LifeQuest 4.1

Gamifikált életvezetési és szokásépítő Android-alkalmazás: a mindennapi fejlődést egy
nyitott világú szerepjáték karakterfejlődéseként jeleníti meg – képességfákkal,
küldetésekkel, szokás-mérföldkövekkel és trófeákkal. A 3.0-ban a saját életed válik a
játékká: tíz feloldható világ, öt új élet-birodalom, regeneráció mint játékmechanika
(esti levezetés, a pihenés csillagképe), egy lépésre fókuszáló „Mit csináljak most?”,
életkrónika és adatvédelmet tisztelő megosztás. A 4.0-ban minden valódi lépés látható és
hallható lesz: küldetés-mikropillanatok, fény, amely a gombtól az XP-szalagba repül,
háromfokú szintlépés, ritkabb kártyára emelkedő küldetések, hét ütemű világkapuk, a fő
küldetés fináléja az életterület stílusában, és világok, amelyek a megélt élettel együtt
gyúlnak ki. A 4.1-ben az egész élet bejárható univerzummá válik: a mag te vagy, minden
életterület egy galaxis, minden küldetés egy csillag.

> **Nem a tökéletes nap a cél, hanem a folyamatosan épülő élet.** Nincs elveszíthető
> sorozat (streak), nincs XP-levonás vagy szintvesztés, nincs kötelező napi cél, nincs
> piros „kihagyott nap”, nincs ranglista és nincs mesterséges időnyomás. A mini változat
> teljes értékű előrelépés, és egy hosszabb szünet után a visszatérést ünnepeljük.

| Kezdőlap | Küldetések | Szokás | Fő küldetés |
|---|---|---|---|
| ![](docs/screenshots/home.jpg) | ![](docs/screenshots/quests.jpg) | ![](docs/screenshots/habit.jpg) | ![](docs/screenshots/project.jpg) |

| Képességfa | Statisztika | Trófeák | Szintlépés |
|---|---|---|---|
| ![](docs/screenshots/skill_tree.jpg) | ![](docs/screenshots/stats.jpg) | ![](docs/screenshots/trophies.jpg) | ![](docs/screenshots/level_up.jpg) |

| Világos téma | Magyar, 360 dp, 130% betű |
|---|---|
| ![](docs/screenshots/home_light.jpg) | ![](docs/screenshots/hu_home.jpg) |

**2.0 – motivációs motor**

| Neked ajánlva | Flow mód | Jutalom | Felfedezés |
|---|---|---|---|
| ![](docs/screenshots/v2_for_you.jpg) | ![](docs/screenshots/v2_flow.jpg) | ![](docs/screenshots/v2_reward.jpg) | ![](docs/screenshots/v2_discovery.jpg) |

| A világod | Gyűjtemény | Trófeák 2.0 | Saját napló (HU) |
|---|---|---|---|
| ![](docs/screenshots/v2_world.jpg) | ![](docs/screenshots/v2_collection.jpg) | ![](docs/screenshots/v2_trophies.jpg) | ![](docs/screenshots/v2_hu_journal.jpg) |

## Telepítés

A telepíthető APK: [`dist/LifeQuest-4.1.0.apk`](dist/LifeQuest-4.1.0.apk) (Android 8.0+,
kb. 2,6 MB). Az 1.0, 2.0, 3.0 vagy 4.0 fölé telepíthető: minden küldetés, előzmény, trófea és
beállítás megmarad (biztonságos adatbázis-migráció 1 → 2 → 3; a korábbi témák a hozzájuk
illő új világra váltanak). Telefonon nyisd meg a fájlt, és engedélyezd az „ismeretlen forrásból” történő
telepítést. Fiók, internet és előfizetés nem kell; minden adat a készüléken marad.

Az első indításkor a nyolc alap képességág már megvan. A **„Mintavilág betöltése”** gomb
hat hétnyi előzményt tölt be (szokások egy szokáslánccal, napi és heti küldetések, négy
fő küldetés, kitüntetések), hogy minden képernyő azonnal kipróbálható legyen. Saját adatok
előtt a Beállítások → Adatok → „Minden adat törlése” gombbal eltávolítható (előtte
automatikus pillanatkép készül, ami ugyanott visszaállítható).

## Újdonságok a 4.1-ben – az Életuniverzum

| Áttekintés | Berepülés | Egy csillag | Magyarul, 130% betű |
|---|---|---|---|
| ![](docs/screenshots/v4/universe_overview.jpg) | ![](docs/screenshots/v4/universe_realm.jpg) | ![](docs/screenshots/v4/universe_star.jpg) | ![](docs/screenshots/v4/universe_hu130_star.jpg) |

Az egész élet egyetlen, bejárható univerzumként: a **mag** te vagy (minden szinttel
fényesebb), minden **életterület egy galaxis** (köde a szintjével gazdagodik), minden
**küldetés és szokás egy csillag**, amely a valódi teljesítéseitől fénylik (ugyanazok a
fokozatok, mint a kártyáké: 1, 10, 50, 250, 1000), a **fő küldetések csillagképek**, a
teljesítettek arany **emlékművet** kapnak, a **szokásláncokat aranyszál** köti össze, és
minden valaha megtett lépés a spirálkarok **pora**. Húzás, csippentés, lendítés, dupla
koppintás; életterület-csipek darukocsi-szerű berepüléssel; koppintásra panel a csillag
történetével és „Megnyitás” gombbal; nagyítógombok és jelmagyarázat, hogy egy ujjal is
minden menjen. Eco-ban azonnal, mozgás nélkül áll. Semmi sem halványul el benne.

Belépés: Kezdőlap → „A világod” kártya → „Repülj be az életuniverzumodba”, vagy „A világod”
képernyő tetején. Videók: [`universe_intro.mp4`](docs/media/v4/universe_intro.mp4),
[`universe_fly.mp4`](docs/media/v4/universe_fly.mp4). A leírás:
[`docs/UNIVERSE_4.1.md`](docs/UNIVERSE_4.1.md), az önértékelés: [`docs/QA_4.1.md`](docs/QA_4.1.md).

## Újdonságok a 4.0-ban – mozgás, fény és hang

| Nagy erőfeszítés | Legendás rang | Kártya-evolúció | Atlantisz kapuja | Vitalitás-finálé |
|---|---|---|---|---|
| ![](docs/screenshots/v4/moment_great.jpg) | ![](docs/screenshots/v4/level_legendary.jpg) | ![](docs/screenshots/v4/card_rise.jpg) | ![](docs/screenshots/v4/world_atlantis.jpg) | ![](docs/screenshots/v4/finale_vitality.jpg) |

| Élő világ: kezdet | Élő világ: kivirágzva | Élő Metropolisz | Élő Végtelen | Diagramok |
|---|---|---|---|---|
| ![](docs/screenshots/v4/living_ancient_1.jpg) | ![](docs/screenshots/v4/living_ancient_2.jpg) | ![](docs/screenshots/v4/living_metropolis.jpg) | ![](docs/screenshots/v4/living_infinite.jpg) | ![](docs/screenshots/v4/charts.jpg) |

Videók (valós idejű, 31,25 fps): [`docs/media/v4`](docs/media/v4). A műszaki leírás:
[`docs/EFFECTS_4.0.md`](docs/EFFECTS_4.0.md), az önértékelés:
[`docs/QA_4.0.md`](docs/QA_4.0.md).

- **Öt grafikai profil** (Eco, Kiegyensúlyozott, Magas, Ultra, Filmszerű), élő előnézettel.
  A csökkentett mozgás, a rendszer animációs beállítása és az akkumulátorkímélő mindig
  felülírja. 120 Hz-es kérés, beépített képkockamérő (p50/p95/p99) és élő kijelző.
- **Küldetés-mikropillanatok:** minden naplózásnak egy saját pillanata van a kártyán (kész,
  lánc, nagy erőfeszítés, felemelkedés), saját hanggal és rezgéssel. Fény repül a megnyomott
  gombtól a „+XP” szalagba, ahol az életterület jelképe felvillan.
- **Háromfokú szintlépés:** szint, új rang, legendás rang (Mester, Úttörő, Legendás
  kalandor). Az életterület szintje címert, a szokás-mérföldkő pecsétet, a trófea talapzatot
  kap. A szertartások megvárják a kártya pillanatát, és a Vissza gomb mindig csak a
  szertartást zárja be.
- **Ritkabb kártyára emelkedő küldetések** 10, 50, 250 és 1000 teljesítésnél: töltődés,
  villanás, új fém. A gyűjtemény kártyái a telefon döntését is követhetik (beállítás).
- **Hét ütemű világkapuk** mind a tíz világnak, az új öt világ saját építészetével. Átugorható,
  „Belépés” vagy „Később”.
- **A fő küldetés fináléja:** nyolc pillanat, 7,3 másodperc, az életterület öt stílusának
  egyikében (Vitalitás, Tudós, Otthon, Alkotó, Utazó). Az út valódi lépései gyúlnak ki,
  csillagképpé emelkednek, majd trófea, emlékkártya, a küldetés neve, a gördülő dátum és a
  helye a galériában.
- **Élő világok:** a világ saját fényei (gyertyák, csillagkép, lámpásvirágok, bolygók,
  mécsesek, gyöngyök, jelzőfények, égi lámpások, tűztálak, spirálcsillagok) a szinttel és az
  aktív napokkal gyúlnak ki, és egy csendes nap semmit nem vesz el. Minden befejezett fő
  küldetés csillagként marad az égen. Aznapi tevékenység után a horizont melegebb.
- **Mozgó diagramok:** a vonal kirajzolódik, az oszlopok hullámban nőnek, a fánk körbesöpör.
- **Saját, kódból szintetizált hangok** két kapcsolható kategóriában (effektek, fanfárok),
  opcionális világhangulat mind a tíz világhoz; fókusz és esti levezetés alatt csend. Az
  eszköz primitívjeiből épített rezgésnyelv.
- **Hibanapló:** egy váratlan leállás leírása (az Android saját feljegyzéseivel együtt) a
  következő indításkor egyszer megjelenik, és megosztható.

## Újdonságok a 3.0-ban – a saját életed a játék

| Elveszett Atlantisz | Futurisztikus Metropolisz | Égi Palota | Ősi Civilizáció | Végtelen Univerzum |
|---|---|---|---|---|
| ![](docs/screenshots/v3/world_atlantis.jpg) | ![](docs/screenshots/v3/world_metropolis.jpg) | ![](docs/screenshots/v3/world_sky_palace.jpg) | ![](docs/screenshots/v3/world_ancient.jpg) | ![](docs/screenshots/v3/world_infinite.jpg) |

| Esti levezetés | Jó éjt | Jó reggelt | Új birodalmak |
|---|---|---|---|
| ![](docs/screenshots/v3/evening.jpg) | ![](docs/screenshots/v3/good_night.jpg) | ![](docs/screenshots/v3/morning.jpg) | ![](docs/screenshots/v3/realms.jpg) |

| Mit csináljak most? | Életkrónika – év | Rekordok | Megosztás (alapból név nélkül) |
|---|---|---|---|
| ![](docs/screenshots/v3/what_now.jpg) | ![](docs/screenshots/v3/chronicle_year.jpg) | ![](docs/screenshots/v3/chronicle_records.jpg) | ![](docs/screenshots/v3/share_story.jpg) |

**Új vizuális identitás** – a Repertoire Trackerben bevált „Astral Resonance” motor
LifeQuest-változata: procedurális köd, többrétegű csillagos égbolt, parallaxis, festett
jelenetek, aranyozott ereklyepanelek, egyedi ikonok, lebegő navigációs dokk és filmszerű
képernyőváltások. **Tíz világ**: a 2.0 témái teljes világgá váltak (Éjszakai
Obszervatórium, Kozmikus Birodalom, Mágikus Akadémia, Arany Katedrális, Éteri Királyság), és
öt új, saját jelenettel készült: Elveszett Atlantisz (15. szint), Futurisztikus Metropolisz
(Építész kitüntetés), Égi Palota (30. szint), Ősi Civilizáció (Szokásmester kitüntetés) és a
végső világ, a Végtelen Univerzum (50. szint: lassan forgó spirálgalaxis, távoli galaxisok).
Mind szinttel vagy valódi kitüntetéssel nyílik – vásárlás és szerencsejáték nincs.
A Beállításokban Filmszerű / Kiegyensúlyozott / Nyugodt látványminőség, mélységhatás és
energiatakarékos viselkedés választható; akkumulátorkímélő módban és kikapcsolt
rendszeranimációnál magától visszavesz. Mind a tíz világ minden szövegszíne legalább 4,5:1
kontrasztú sötét és világos módban (automatikus teszt).

**Regeneráció mint játékmechanika** – a pihenés nem a fejlődés hiánya:
- *Esti levezetés* 19 órától: alacsony ingerszintű éjszakai égbolt (részecskék és csillogás
  nélkül), a nap szelíd lezárása („Ma 3 dolgot tettél az életedért” – vagy: „csendes nap
  volt, ez is része az útnak”), opcionális rituálé (a holnapi első lépés kiválasztása, egy jó
  dolog felidézése, egy perc lassú légzés egy lélegző fénnyel, fények halkítása).
- A **„Jó éjt”** gomb lezárja a munkamenetet, és a háttérbe küldi az alkalmazást – az esti
  mód a telefonhasználat befejezését segíti, nem nyújtja meg.
- Reggel egy koppintás: „Felébredtem”. Az éjszaka hossza és a holnapra választott első
  lépés jelenik meg.
- Minden rögzített éjszaka egy csillagot gyújt **a nyugalmad csillagképében**; a
  pihenés-mérföldkövek (1, 7, 21, 50, 100, 365 éjszaka) csak gyűlnek. Az alvás órák szerint
  **nem ad XP-t** (ez a túlalvást jutalmazná vagy a rövid éjszakát büntetné); a 2 óránál
  rövidebb vagy 16 óránál hosszabb bejegyzés nem számít éjszakának. A számok leíró
  jellegűek, nem egészségügyi értékelések. A legalább két lépéses esti rituálé egy kis,
  csendes regenerációs naplóbejegyzést ad.

**Öt új élet-birodalom** – Karrier és hivatás, Pénzügyek, Mentális jóllét, Mindennapi élet,
Felfedezés és élmények, saját ikonnal, színnel és alképességekkel. A képességfák között
ajánlatként jelennek meg, és csak kérésre kerülnek a világodba (egy birodalom sosem
duplázódik) – egy új világ így nem lesz zsúfolt.

**„Mit csináljak most?” – egyetlen lépés** – a döntési túlterhelés csökkentésére egyszerre
egy javaslat látszik, átlátható indoklással; a „Valami más (1 / 3)” lapoz. Este a pihenés
kerül előre.

**Életkrónika** – havi és éves összefoglaló (XP, aktív napok, tevékenységek, pihentető
éjszakák, fókuszidő, teljesített fő küldetések, kitüntetések, „ahol az életed fejlődött”
birodalmanként, éves bontás hónapokra, kiemelkedő napok, legaktívabb nap és napszak,
összevetés az előző időszakkal) és személyes rekordok (legjobb nap és hét, legtöbb aktív nap
egy hónapban, leghosszabb fókusz, legtöbb birodalom és tevékenység egy nap alatt).

**Adatvédelmet tisztelő megosztás** – az összefoglaló négyzet, álló vagy story formátumú
képként, a világ égboltjával és az életed csillagképével (birodalmanként egy csillag).
**Alapból csak összesítések** kerülnek a képre; a birodalmak nevét és a kiemelkedő napok
tevékenységeit csak külön bekapcsolva mutatja.

Minőségbiztosítási jelentés (pontozás bizonyítékokkal és a fennmaradó korlátokkal):
[`docs/QA_3.0.md`](docs/QA_3.0.md).

## Újdonságok a 2.0-ban – motivációs motor

A cél: ne a képernyő előtt tartson, hanem kedvet adjon a valódi tevékenységhez. Az autonómia
(minden választható és kikapcsolható), a kompetencia (látható, valódi fejlődés), a
kapcsolódás (közös élmények, saját „miért”) és a játékosság (felfedezés, meglepetés) a vezérelv.

- **Dinamikus kezdőlap** – minden nap más, valódi kérdés („Mire vagy ma kíváncsi?”), opcionális
  időkeret és a meglévő napi állapot (energia), majd egy véges kártyasor **„Neked ajánlva”**:
  Folytatás, Új felfedezés, Gyors sikerélmény, Közeli mérföldkő, Kedvenc, Fő küldetés lépése,
  Újra felfedezhető. Minden kártya indítható (Flow mód) vagy azonnal kipipálható, és „Most nem”
  gombbal félretehető.
- **Offline, átlátható ajánlómotor** – érdeklődés, visszajelzett öröm, saját célok (ritmus,
  fő küldetés, napszak), elérhető siker és változatosság alapján pontoz; a „Miért ez?” lap
  megmutatja az okokat és a tényezők súlyát. A személyre szabás kikapcsolható, a tanultak
  törölhetők. Sosem az alkalmazás használatának mennyiségét optimalizálja.
- **Felfedezés mód** és **„Lepj meg!”** – rövid ötletek a saját küldetésekből (mini változat,
  valami új, csendes szeglet, fő küldetés lépése, öt perc, következő a szokásláncban, régi
  ismerős); cserélhetők, félretehetők.
- **Flow mód** (a fókuszmód utódja) – eltelt idő, választott időkeret vagy rejtett óra;
  minimális nézet; munka közben semmi sem ugrik fel. Az alkalmazás nem állítja, hogy
  „flow-t érzékel”.
- **Jutalomképernyő** minden Flow-alkalom végén – XP, szint, fejlődő életterületek előtte/utána,
  szokás-mérföldkövek, új kitüntetések; rövid alkalmat sem minősít. Opcionális, nem értékelt
  visszatekintés (címkék, „Mit fedeztél fel?”, „Milyen érzés volt?”). Négy egyenrangú
  választás: **Folytatás, Másik küldetés, Pihenés, Befejezés**.
- **Várakozás (anticipation)** – következő rang, közeli szokás-mérföldkő, szintlépéshez közeli
  terület, feloldható keret/téma, közeli kitüntetések. Nincs visszaszámlálás, semmi sem jár le.
- **Achievement Engine 2.0** – 32 beépített kitüntetés hat kategóriában (Szokások, Világ,
  Fókusz, Visszatérés, Kapcsolódás, Utazás), kategóriánként egyedi érem-formával és ritkasági
  kerettel; rejtett kitüntetések („Megállt az idő”, „Új fejezet”, „Újrafelfedezés”,
  „Összekapcsolt rituálé”, „Kapcsolódás”), amelyek természetes, változatos élet közben
  bukkannak fel. Az 1.0-s kulcsok változatlanok, a feloldott trófeák megmaradnak.
- **Fejlődő világ** – minden életterület egy csillagkép: a küldetések csillagai a teljesítésektől
  fényesednek, a szint tágítja a fényt, a befejezett fő küldetések emlékművet emelnek.
- **Gyűjtemény** – küldetéskártyák, amelyek csak valódi teljesítéstől lesznek ritkábbak
  (1/10/50/250/1000 alkalom), terület-gyűjtemények, befejezett fő küldetések, valamint
  szinttel/kitüntetéssel feloldható keretek és világtémák. Nincs véletlen, vásárlás, lejárat.
- **Emlékek** – időnként visszatekintés valós előzményekből: egy szokás útja, „ezen a napon”,
  első fő küldetés, egy hónap fejlődése, egy terület előtte/utána, újra felvett szokás.
- **Saját napló** – küldetésenként és fő küldetésenként: miért fontos, mit szeretek benne,
  milyen élményt ad; visszatekintések; **Közös élmények** (együtt, mentor/óra, közösség, ünnep).
- **Élmény-elemzés** (helyi, kikapcsolható) – honnan indulnak a tevékenységek, milyen érzés
  volt, területenkénti választások. Képernyőidőt, megnyitásokat, értesítés-kattintást nem mér.
- **Értesítések** – alapból kikapcsolva; heti keret (1–7), egyenletes elosztás, csendes órák,
  felfedezési ötlet típus; csak ha aznap még nincs rögzítés.
- **Karakterkártya megosztása** képként (csak saját fejlődés, összehasonlítás nélkül).
- **Prémium vizuálok** – érem-fényjáték, csillagképek, jutalom-animációk, világtémák; minden
  animáció és hang kikapcsolható.

Szándékosan **nincs**: végtelen görgetés, büntető sorozat, XP-vesztés, kötelező napi feladat,
FOMO, lejáró jutalom, szerencsejáték-szerű jutalom, mesterségesen késleltetett jutalom,
manipulatív értesítés, képernyőidő-maximalizálás. Minden új adat bekerül a JSON-mentésbe
(v2, az 1.0-s mentések továbbra is beolvashatók) és CSV-be exportálható („Saját napló”).

## Funkciók (1.0-tól)

**Karakter** – név/becenév, avatar (saját fotó vagy szín), globális szint, rangok
(Kezdő kalandor → Felfedező → Útkereső → … → Legendás kalandor a 100. szinten),
látványos szintlépés opcionális hanggal. A profil kiemeli: a szint kizárólag a
dokumentált aktivitást jelöli, nem az ember értékét.

**Képességfák** – nyolc alapág (Fizikai fejlődés, Zene, Kreativitás, Tudás, Technológia,
Kapcsolatok, Környezet, Regeneráció) a specifikáció szerinti részterületekkel. Minden ág
saját szinttel, XP-vel, színnel, ikonnal, képességfa-térképpel, mérföldkövekkel és heti
grafikonnal rendelkezik. Ágak és részterületek létrehozhatók, átnevezhetők,
átrendezhetők, archiválhatók és törölhetők – a megszerzett XP törléskor sem vész el.

**Küldetések** – egyszeri, ismétlődő, napi lehetőség, heti, szokás és mellékküldetés;
név, leírás, ág/részterület, ikon, XP, becsült idő, mennyiségi cél és mértékegység
(perc, ismétlés, oldal, szó, ütem, pohár, km, darab vagy egyéni), gyakoriság, határidő,
nehézség. Minden küldetésnek **Mini / Normál / Bővített** mérete van: egy koppintás
rögzíti, hosszú nyomás után a valódi mennyiség adható meg (a részleges teljesítés is
teljes értékű). Fókuszmódban a méret menet közben is módosítható.

**Szokásépítő** – gyakoriság (naponta, hetente N-szer, kiválasztott napokon, N naponta,
szabadon), napszak, emlékeztető, kiváltó esemény, **szokáslánc** („melyik szokás után”,
körmentesen ellenőrizve, láncként megjelenítve), jutalom, megjegyzés. A
szokásfejlődési térkép kumulatív mérföldkövei (1, 3, 5, 10, 25, 50, 100, 250, 500, 1000)
nem igényelnek egymást követő napokat. A szokás állapotát (Új → Rutinszerű) mindig a
felhasználó választja, sosem az app.

**XP** – alapértékek: mini 5, normál 15, bővített 30, projekt-mérföldkő 100, fő küldetés
teljesítése 250; mennyiség alapú XP (pl. 0,05 XP/szó, felső korláttal), nehézségi bónusz.
Minden érték testreszabható; a változás csak az új bejegyzésekre hat. Minden bejegyzés
eltárolja az XP összetételét (átláthatóan megjelenik), és egyszerre jóváíródik a
globális szinthez, az ághoz, a részterülethez és a szokáshoz/projekthez. Véletlen
dupla rögzítésnél az app szelíden rákérdez; egyszeri jutalmak (mérföldkő, projekt,
import) adatbázis-szinten is csak egyszer számíthatók. XP soha nem vonódik le; a hibás
bejegyzés kézi javítása (visszavonás) az egyetlen kivétel.

**Visszatérés** – ha egy szokás vagy terület egy ideig (7 nap, fő küldetésnél 14 nap)
pihent, a következő rögzítés pozitív üzenetet kap („Újra úton vagy!”), büntetés nélkül.

**Kezdőlap** – karakterfej, opcionális napi állapot (kevés/normál/sok energia, kreatív,
pihenős), „Mit csináljak most?” és Gyorsrögzítés, a mai kalandtérkép (minden ág egy régió,
a mai tevékenységek fényes pontok), mai összesítő, elérhető küldetések, fő küldetések és
a ma teljesítettek. Rögzítés után 5 másodpercig egy érintéssel visszavonható.

**„Mit csináljak most?”** – teljesen helyi ajánló: a rendelkezésre álló idő, az energia,
a napszak, a szokások ritmusa, az aktív fő küldetések és a rég látogatott területek
alapján javasol – mindig csak meghívásként, indoklással.

**Fókusz és váltogatott mód** – időmérő szünettel, mennyiségkövetéssel; a váltogatott mód
testreszabható lépéseket és szüneteket forgat, és a lépés végén csak felajánlja a váltást.
A futó alkalom az app újraindítását is túléli.

**Fő küldetések** – százalék (mennyiségi célból, részfeladatokból, mérföldkövekből vagy
kézi értékből), tetszőleges sorrendű részfeladatok, mérföldkövek, borítókép, jegyzetek,
állapot (aktív, szünetel, befejezett, archivált). A befejezettek a trófeagalériába kerülnek.

**Kitüntetések** – 18 beépített kitüntetés öt ritkasággal (Hétköznapi, Ritka, Epikus,
Legendás, Mitikus), haladással és feloldási dátummal, valamint **saját kitüntetések**
(feltétel: tevékenységszám, egy küldetés/szokás, terület szintje vagy XP-je, összes XP,
aktív napok, vagy kézi megjelölés).

**Statisztika** – összes XP, teljesítések, idő, aktív napok, szokásismétlések; napi/heti/
havi/éves XP-oszlopdiagram, kumulatív görbe, radar a területekről, 26 hetes hőtérkép,
eloszlás, szokás-mérföldkövek, fő küldetések – minden grafikon táblázatos nézettel is.
A csendes napok semlegesen jelennek meg. Napló nézet minden bejegyzéssel.

**Értesítések** – teljesen opcionálisak és típusonként kapcsolhatók: szokás-emlékeztető,
szelíd napi meghívás (csak ha még nincs rögzítés), aktív fő küldetés, mérföldkő közelében.

**Hozzáférhetőség** – sötét/világos/rendszer téma, 100/115/130% betűméret, balkezes
elrendezés, kapcsolható animációk, részecskék, hangok és rezgés; a színek mellett mindig
ikon vagy felirat is jelöl. A hosszú magyar szavak sosem törnek el szó közben: a feliratok
szükség esetén kicsit kisebbek lesznek, a gombok és csempék pedig egymás alá rendeződnek.

**Adatok** – automatikus helyi pillanatkép 12 óránként (az utolsó 10 megmarad), JSON-mentés
exportálása és visszaállítása (előtte biztonsági pillanatkép), CSV-export (napló,
küldetések, fő küldetések), angol és magyar felület.

## Repertoire Tracker-integráció

A Beállítások → Repertoire Tracker alatt egy Repertoire Tracker JSON-mentés importálható:
a megtanult és stabilizált ütemek a Zene → Repertoártanulás területen íródnak jóvá. Minden
változás egyedi azonosítót kap (`externalId`), így az ismételt import sosem számol duplán, és
az XP nem duplikálódik.

*Korlát (3.0):* az automatikus, háttérben futó összekötés még nem készült el. Technikailag
megvalósítható – a két alkalmazás ugyanazzal a kulccsal van aláírva, így egy
aláírás-szintű engedéllyel védett, csak olvasható adatszolgáltató (ContentProvider) a
Repertoire Trackerben biztonságosan átadhatná a zenei eseményeket –, de ez a következő
iteráció feladata.

## Felépítés

```
lifequest/
├── core/domain   tiszta Kotlin: modellek, XP-kalkulátor és szintgörbék, rangok,
│                 szokáslogika (ütemezés, mérföldkövek, láncok, visszatérés), duplikáció-
│                 védelem, projekt-haladás, kitüntetések, ajánló, statisztika, JSON-mentés,
│                 CSV, Repertoire Tracker-import, alapértelmezett tartalom; 3.0: regeneráció
│                 (éjszakák, pihenés-mérföldkövek), életkrónika (időszakok, rekordok)
├── core/data     Android library: Room (entitások, DAO-k), LifeRepository (XP-routing,
│                 egyszeri jutalmak, kitüntetések kiértékelése), fókusz-munkamenet,
│                 beállítások, mentés/visszaállítás, képek
└── app           Jetpack Compose UI: „Astral Resonance” vizuális motor (ui/cosmos: égbolt,
                  köd, jelenetek, fényhatások, világok), saját komponensek, kalandtérkép,
                  képességfa, szokástérkép, esti levezetés, életkrónika, megosztási képek,
                  grafikonok, ünneplések, értesítések, navigáció, kézi DI
```

- Kotlin 2.2, Jetpack Compose (BOM 2025.10), Room 2.8, Navigation Compose,
  kotlinx.serialization; compileSdk 36, minSdk 26. Teljesen offline.
- Betűtípusok: Manrope és Cinzel (SIL Open Font License, `app/src/main/assets/licenses`).

## Tesztek

```
./gradlew :core:domain:test :core:data:testDebugUnitTest :app:testDebugUnitTest
```

- **domain** (58 teszt; 4.0: felemelkedési fokozatok, világnyitás, kártya-evolúció küszöbei, finálé-stílusok, képkocka-statisztika; 3.0: regeneráció – éjszakák számítása, pihenés-mérföldkövek, esti
  időszak, elakadt éjszaka –, életkrónika – havi/éves összefoglaló, rekordok –; a 2.0 motor: ajánlás, felfedezés, Achievement 2.0 metrikák,
  jutalomösszegzés, emlékek, gyűjtemény, várakozás, analitika, csendes órák, mentés v2): XP-számítás (méretek, mennyiség, korlát, nehézség), szintgörbék
  és rangok, szokás-ütemezés és -mérföldkövek, szokásláncok és körfigyelés,
  duplikáció-védelem, projekt-haladás, kitüntetések, ajánló, statisztika, mentés és
  Repertoire Tracker-import.
- **data** (21 Robolectric-teszt; 3.0: valódi 2.0-s adatbázis migrálása a 3.0-s sémára
  (pihenésnapló), birodalom hozzáadása duplikáció nélkül, mentés v3 az éjszakákkal; korábbról:
  valódi 1.0-s adatbázis migrálása a 2.0-s sémára,
  indítási forrás, élmények → kitüntetés és visszavonás, napló, reflexiók, visszajelzés,
  mentés–visszaállítás az új adatokkal): alapadatok, XP-routing az ághoz/részterülethez/szokáshoz,
  szokás-mérföldkövek, dupla rögzítés kezelése, részleges teljesítés, küldetés módosítása
  az előzmények megőrzésével, visszavonás, törlés XP-vesztés nélkül, visszatérés, egyszeri
  projektjutalmak, import-duplikáció, mentés–visszaállítás oda-vissza, újraindítás utáni
  adatmegmaradás, fókuszidő elszámolása.
- **app** (143 teszt; 4.1: az Életuniverzum szabályai – determinizmus, átfedésmentes galaxisok 1–14 életterületig, fény a valódi teljesítésekből, csillagképek és emlékművek, szokásláncok szálai a mag kikerülésével, növekedés és csendes nap, 600-as csillagkeret, kamera –, a nyitány, berepülés, koppintás egy csillagra, nagyítógombok, Eco, magyar 130%-os képek; 4.0: küldetés-mikropillanatok, XP-repülés csak valódi XP-re, egy naplózás szertartásainak sorrendje, háromfokú szintlépés, életterület, pecsét, trófea, kártya-evolúció, giroszkóp-szűrő, a világnyitás 7 üteme mind a 10 világban, átugrás és Vissza, az 5 finálé-stílus, élő világok mind a 10 világban, mozgó diagramok, Eco, magyar képek; 3.0: mind a tíz világ képernyőképe, kontraszt ≥ 4,5:1 minden világban, látványminőség-választó, esti rituálé → „Jó éjt” →
  pihentető napló, reggeli kártya lezárja az éjszakát, birodalom hozzáadása egyszer,
  egylépéses „Mit csináljak most?”, életkrónika hónap/év/rekordok EN és HU 130%, megosztási
  képek mindhárom formátumban alapértelmezett adatvédelemmel; 2.0: Flow-alkalom → jutalomképernyő → reflexió, Folytatás/Pihenés,
  ajánlás félretétele és tanulás, „Lepj meg!”, rejtett kitüntetések, napló és kedvenc,
  értesítési szabályok, karakterkártya, valamint 32 új képernyőkép angolul és magyarul): UI-folyamatok (méretgomb → XP → szelíd rákérdezés ismétlésnél;
  gyorsrögzítés; visszavonás; „Mit csináljak most?”; új szokás a szerkesztőben), valamint
  képernyőkép-tesztek minden képernyőre: angol, világos téma, és magyar 360 dp széles
  kijelzőn 130%-os betűmérettel. Képek: `./gradlew :app:testDebugUnitTest -Proborazzi.test.record=true` →
  `app/build/screenshots/`. A 4.0-s videók: `docs/EFFECTS_4.0.md`, 6. pont.

## Build

JDK 17+ és Android SDK (platform 36) kell:

```
./gradlew :app:assembleRelease     # app/build/outputs/apk/release/app-release.apk
```

A release build R8-cal tömörített (4.0 óta osztályátnevezés nélkül, hogy a hibanapló nyomai olvashatók legyenek; a leképezés: `dist/LifeQuest-4.1.0-mapping.txt.xz`), és a repóban lévő `keystore/debug.keystore` kulccsal
van aláírva. Ez szándékosan **nem titkos** kulcs: azért van a repóban, hogy bármely gépen
vagy CI-ben készült build frissíteni tudja a már telepített alkalmazást. Play Store-os
terjesztéshez saját, titokban tartott release-kulcs kell.

A szövegek a `tools/strings/strings_table.py` táblából generálódnak
(`tools/strings/update.sh`), így az angol és a magyar változat mindig szinkronban marad.
