# Megvalósított és hiányzó funkciók

Állapot: 0.1, első játszható prototípus. **Kész**: működik és ellenőrzött. **Részben**: működik, de a kért mélységhez képest hiányos. **Hiányzik**: nincs megírva.

## Az első prototípus kötelező elemei

| Elem | Állapot |
|---|---|
| Interaktív 3D-s földgömb | Kész |
| Országválasztó | Kész, 197 szuverén ország |
| Magyarország részletes modulja | Kész, hivatalos körzethatárokkal és 2026-os szavazatokkal |
| Választási és mandátumszámító motor | Kész, hivatalos eredményekkel ellenőrizve |
| Szereplők döntési rendszere | Kész |
| Dinamikus eseménygenerátor | Kész, 27 szálfajta |
| Gazdasági és társadalmi szimuláció | Kész |
| Kormányzás | Kész |
| Procedurális ülésterem | Kész, további hét helyszínnel |
| Animált tévéstúdió | Kész |
| Mentés és időgyorsítás | Kész |
| Teljes választási és kormányzási ciklus | Kész, teszt is végigjátssza |

## Részletesen

| Terület | Megvan | Részleges vagy hiányzik |
|---|---|---|
| Földgömb | forgatás, nagyítás, domborzat, felhő, éjszakai fény, tartományok, városok, választókerületek, tematikus térképek | nincs utcaszintű nézet; külföldön a körzetek nem valós határok |
| Intézmények | parlamentáris, elnöki, félelnöki rendszer, monarchia, egypártrendszer; hét választási rendszer; átszavazás; népszavazás; helyi, uniós és félidős választás | a felsőház csak késleltet és visszadobhat, tagjai nem külön szereplők; külföldön az alkotmányos részletek levezetettek |
| Karrier | meglévő vagy saját párt, karakter, program, kampány, viták, koalíciós alku, kormányalakítás, ellenzék, utódlás | nincs helyi politikai karrier (polgármester, képviselő-testület) |
| Kormányzás | 42 eszköz, költségvetés, kinevezések, törvényjavaslat, frakciófegyelem, vétó, alkotmányos többség, diplomácia, delegálás | a törvényjavaslat eszközszint-változás, nem szabad szöveg |
| Gazdaság és társadalom | GDP, infláció, kamat, adósság, munkanélküliség, bér, energia, lakhatás, egészségügy, oktatás, környezet, technológia, népesedés, vándorlás | az ágazatok és a kereskedelem összevontak; nincs vállalati szintű modell |
| Szereplők | személyiség, cél, emlékezet, ígéret, sérelem, ambíció, generációváltás | a külföldi vezetők egyszerűbbek; az újságírók befolyása korlátozott |
| Események | előzmény, feltétel, döntés, következmény, egymásba alakuló szálak | a szövegsablonok hosszú játszmában felismerhetővé válhatnak |
| Helyszínek | ülésterem, miniszterelnöki iroda, tárgyaló, sajtóterem, pártközpont, városi tér, tévéstúdió három állása; mind bejárható | nincs külön választási központ és nemzetközi konferenciaterem, ezek szerepét a stúdió és a tárgyaló tölti be |
| Grafika | saját megjelenítő, fizikai alapú anyagok, árnyék, közvetett fény, tükröződés, mélységélesség | **nem fotorealisztikus**: a szereplők arca, haja és ruhája stilizált; a szereplők ülnek, állnak és gesztikulálnak, de nem járnak |
| Tévé | híradó, rendkívüli adás, interjú, vita, sajtótájékoztató, elemzés, parlamenti közvetítés, választási éjszaka; élő ábrák, kameravágás, felirat | a vágás egyszerű szabályokat követ |
| Hang | saját magyar beszédszintézis, szájmozgás, szignál, taps, teremzaj | gépies hangzás; zeneként csak rövid szignálok vannak |
| Játékmódok | valóságalapú, alternatív, homokozó, megfigyelő | szabad kezdődátum nincs, négy magyar kiindulópont választható |
| Pártok összevonása (homokozó) | tetszőleges pártokból egy párt; körzetenként összeadódnak a szavazók, átkerülnek a képviselők, politikusok és folyamatban lévő ügyek | minden szavazó követi az új pártot, lemorzsolódás nincs; egy pártnak számít, így a küszöb 5%, nem a közös listák 10–15%-a; csak új összevonás van, szétválasztás nincs |
| Világadatok frissítése | verziózott, előnézhető, visszavonható csomagok; automatikus lekérés a Világbanktól | törvény, választási eredmény és tagság automatikus figyelése hiányzik, kézi csomag kell hozzá |
| Idő és archívum | valós idejű és hetenkénti léptetés, öt sebesség, automatikus mentés, ágak, korábbi állapot, visszanézhető adások | |
| Nyelv | teljes magyar felület; az angol a főbb feliratokra terjed ki | a generált szövegek csak magyarul készülnek |
| Mobil | igazodó elrendezés, érintéses vezérlés | valódi telefonon nem volt kipróbálva |
| Nyelvi modell | cserélhető, elhagyható csatoló, ténytartás-ellenőrzéssel | éles szolgáltatóval nem volt kipróbálva |

## Tudatos korlátok

- A szimuláció nem előrejelzés, és pártokat nem minősít.
- Valós személy csak a magyar kezdőnapokon és a világ állam- és kormányfői között szerepel, dokumentált tisztségekkel. A játék róluk nem állít jellemvonást, visszaélést vagy halálesetet; ami a kezdőnap után történik velük, szimuláció.
- A kampány összevont, kitalált csoportokra hat, személyes adatot nem kezel.

## 2.0: állapot lépésenként

| Lépés | Állapot |
|---|---|
| Technikai felmérés | kész: [FELMERES_2_0.md](FELMERES_2_0.md) |
| 1. Valós politikus-adatbázis | kész a magyar országos szint (529 személy, 2014–2026) és a világ állam- és kormányfői (839 személy, 226 ország); hiányzik: polgármesterek és helyi politikusok, külföldi miniszterek és képviselők, nemzetközi szervezetek vezetői |
| 2. Portrék | előkészítve, nincs kész: a letöltő megvan, de a Wikimedia kapcsolattartási címet kér, ehhez a felhasználó döntése kell |
| 3. Önkormányzati választási motor | kész a 2024-es hivatalos eredményre és a 2024 utáni szimulált választásokra; hiányzik a 2014-es és a 2019-es hivatalos eredmény (a letöltésükhöz szükséges két NVI-cím nincs engedélyezve) |
| 4. Önkormányzati felület és térkép | kész: Önkormányzatok menü, nagyítható és kattintható településtérkép, települési adatlap, vármegyék, főváros, szabályok; hiányzik: a választókerületek határa, költségvetés, helyi döntések és események, helyi pálya a játékosnak |
| 5. Új arculat és navigáció | kész: új stíluslap sötét és világos megjelenéssel, 15 pontos, csoportosított főmenü, Választások és Társadalom menü, pályaoldal megfigyelőknek, homokozó-ág bármely játszmából; hiányzik: az egyes lapok belső elrendezésének átdolgozása, az új feliratok angol fordítása a menün túl, a 3D-s jelenetek megújítása |
| 6. Meridián TV az új adatokkal | kész az önkormányzati választás éjszakája: élő adás a szimulált választás települési, vármegyei és fővárosi eredményéből; hiányzik: helyi hírek a napi híradóban, kampányműsor és vita a helyi választás előtt, helyszíni kapcsolás, a valós politikusok portréi az adásban |
| 7. Önkormányzati közvetítés Unrealben | nincs kész; csak a felhasználó gépén végezhető |
| 8. Nemzetközi országmodulok | nincs kész |
| 9. Fotorealisztikus helyszínek | nincs kész; csak a felhasználó gépén végezhető |
| 10. A világ többi országa | nincs kész |

### Arculat és navigáció: mi működik

- **Főmenü:** Világ, Saját ország, Politikai karrier, Parlament, Kormány, Önkormányzatok, Választások, Gazdaság, Társadalom, Diplomácia, Politikusok, Meridián TV, Történelmi archívum, Sandbox, Beállítások. Asztali nézetben széles, feliratos oldalmenü öt csoportban, ami ikonsávvá szűkíthető; mobilon alsó sáv és „Több” lap az összes menüponttal.
- **Megjelenés:** sötét és világos téma, a rendszer beállítását követi vagy kézzel váltható (felső sáv, Beállítások). A települési térkép és a színskálák a témával együtt váltanak; a 3D-s jelenetek és az adásgrafika mindkét témában azonosak.
- **Választások:** naptár a kitűzött választásokkal (parlamenti, európai parlamenti, önkormányzati, államfő), friss közvélemény-kutatás és idősor, pártok listája, eredmények, a választási rendszer. A naptár ugyanabból a szabályból számol, amely szerint a játék a választást megtartja; ezt teszt őrzi.
- **Társadalom:** közérzet idősorral, választói csoportok, népesedés.
- **Politikai karrier:** játékosként az iroda és a saját párt egy helyen; megfigyelőként a lap megmondja, mit tartalmaz a pálya, és mi hiányzik belőle.
- **Sandbox:** bármely játszmából nyitható homokozó-ág; az eredeti játszma változatlan marad.
- **Időhű tagságok:** az EU, a NATO és az euróövezet tagjai a kezdőnap szerint (például az Egyesült Királyság 2020. január 31-ig EU-tag, Finnország 2023-tól, Svédország 2024-től NATO-tag).

### Meridián TV: az önkormányzati választás éjszakája

- **Honnan indul:** a játékban tartott önkormányzati választás utáni értesítésből („Az önkormányzati választás éjszakája élőben”) és a Meridián TV menüből. Mindig a legutóbbi szimulált helyi választásról szól; hivatalos (2024-es) eredményről nem készül „élő” adás.
- **Miből készül:** a települési szimuláció tényleges végeredményéből (3177 polgármester, a 166 nagyobb település és kerület versenyei, 19 vármegyei közgyűlés, főpolgármester, Fővárosi Közgyűlés). A műsor csak azt adja hozzá, milyen sorrendben érkeznek be az eredmények: a kis községek korán, a városok később, Budapest a végén.
- **Szöveg és grafika együtt:** minden mondat és a mellé kerülő ábra ugyanabból a pillanatfelvételből készül, a képernyő sarkában kiírt feldolgozottság is ehhez tartozik. Ezt automatikus teszt őrzi. Ugyanez a szabály mostantól a parlamenti választás éjszakájára is érvényes.
- **Amit mutat:** részvétel (2024 után a hivatalos adathoz, később az előző szimulált választáshoz mérve), megválasztott polgármesterek szervezet szerint, megyei jogú városok eredménye (marad, új polgármester, fordulat), nyitott versenyek, a főpolgármester-választás részeredményei és kimondása, kerületi polgármesterek, vármegyei közgyűlések egyenként és térképen, mandátumbecslés a listákból, végeredmény.
- **Szabályok időben:** 2019-es játékbeli választásnál a Fővárosi Közgyűlés a kerületi polgármesterekből áll össze, 2024-től listáról; a műsor a napon hatályos szabályt mondja.
- **Valós személyek:** a műsorban csak a csatorna kitalált munkatársai beszélnek, politikus nem szólal meg. A 2024-ben megválasztott, dokumentált polgármesterek neve elhangzik, ha a szimulált választáson maradnak; minden adatot mutató ábrán és az élő jelzés mellett ott a „szimuláció” felirat.
- **Mobilon:** adás közben nagyobb a kép, a vezérlők a panelbe kerülnek, az ábra nem csúszik a feliratok alá.
- **Korlát:** a részeredmények a végeredmény körüli, a feldolgozottsággal eltűnő ingadozásból készülnek, nem szavazókörönkénti számlálásból. A jelöltek közül csak a győztesnek van neve.

### Önkormányzatok: mi működik

- **Hivatalos adat:** a 2024. június 9-i választás jogerős eredménye mind a 3177 településre (köztük a 23 fővárosi kerületre): polgármester névvel, jelölő szervezettel és szavazatszámmal, a testület összetétele, az 1586 egyéni választókerület eredménye, a kompenzációs listák, a 19 vármegyei közgyűlés, a főpolgármester és a Fővárosi Közgyűlés. Népesség és terület a KSH helységnévtárából.
- **Szabályok az adott napon:** testületi létszám a lakosságszámból, 5–10–15 százalékos küszöb, kompenzációs kiosztás 1–3–5 osztósorral, vármegyei és fővárosi lista d'Hondt-módszerrel, a Fővárosi Közgyűlés 2014–2019 közötti és 2024-től érvényes összetétele, a választás napja (2019-ig október, 2024-től az EP-választással együtt).
- **Ellenőrzés:** a 166 kompenzációs kiosztás, a 19 vármegyei lista és a fővárosi lista mandátumai a hivatalos szavazatokból újraszámolva egyeznek a hivatalos eredménnyel.
- **Szimuláció:** a játékban ötévente általános választás mind a 3177 településen; az eredmény az országos erőviszonyokat követi, a hivatalban lévők előnnyel indulnak. A 2024-ben megválasztott polgármesterek neve dokumentált, az utánuk következők kitalált szereplők.
- **Térkép:** országos, vármegyei, települési és fővárosi kerületi szint egy nagyítható térképen; hét téma (polgármester jelölője, a testület legnagyobb csoportja, a polgármester szavazataránya, a 2024-es listák, részvétel, népesség, népsűrűség); rámutatásra buborék, kattintásra adatlap. A szomszédos települések határa pontosan illeszkedik.
- **Adatlap:** polgármester, testület, kerületek, kompenzációs listák, listás szavazatok, a következő választás napja; mindenhol jelölve, hogy dokumentált adat vagy szimuláció.
- **Időhűség:** a 2024 előtt induló játékban a 2024-es eredmény nem jelenik meg; az első, játékban tartott választásig a települések „nincs adat” állapotban vannak.

### Önkormányzatok: ismert hiányok

- A 2014-es és a 2019-es hivatalos eredmény nincs betöltve, ezért a 2018-as és a 2022-es kezdőnapon nincs kiinduló polgármester és testület.
- A választókerületek határa nincs a térképen (az NVI szavazóköri címjegyzéket közöl; a szavazókörök közelítő körvonala letölthető, de nem illeszkedik egymáshoz).
- Nincs időközi választás, nincs települési költségvetés, nincsenek helyi döntések és helyi események, a játékos nem indulhat helyi tisztségért.
- A szimulált testületekben a helyi szervezetek egy csoportként szerepelnek; a közös listák magasabb küszöbe a szimulációban nem érvényesül, mert a játékban minden párt önállóan indul.
- A helyi jelöltek ereje a 2024-es szerkezethez igazodik; a modell paraméterei a 2019-es eredményen nincsenek ellenőrizve.
- Nemzetiségi önkormányzatok nincsenek.

### Valós személyek: mi működik

- A négy magyar kezdőnapon a kormányfő, a miniszterek, az államfő, a házelnök, a pártelnökök, a jegybankelnök, a legfőbb ügyész, az Alkotmánybíróság elnöke és a 199 képviselőből 197–199 valós személy.
- Minden személynek adatlapja van: dokumentált pálya forrással, külön lapon a játékbeli adatok.
- A képviselők listája körzettel, „valós” és „kitalált” jelöléssel, kereséssel.
- A világ országainál a kezdőnapon hivatalban lévő kormányfő és államfő neve.
- A játék menetében a valós személyek pártot vezetnek, kormányoznak, veszítenek, visszavonulnak; helyükre idővel kitalált szereplők lépnek.

### Valós személyek: ismert hiányok

- A 2018-as és 2022-es kezdőnap a 2026-os körzetbeosztást használja, ezért 17–18 képviselő körzete közelítő. A 2018-as ciklusra nincs gépi hivatalos ellenőrzés.
- Kezdőnaponként legfeljebb két mandátumról nincs adat (betöltetlen hely vagy hiányos forrás).
- A számvevőszéki elnök és az érdekképviseletek vezetői kitaláltak maradtak.
- 78 személy születési dátuma hiányzik a forrásból.
- A külföldi vezetők csak névvel szerepelnek, saját szereplő és pálya nélkül.
