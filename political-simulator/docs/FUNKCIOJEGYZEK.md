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
| 1. Valós politikus-adatbázis | kész a magyar országos szint (529 személy, 2014–2026) és a világ állam- és kormányfői (839 személy, 226 ország); a polgármesterek neve és jelölője a hivatalos választási adatból szerepel, a Politikusok menüben kereshetően (életrajz nélkül); hiányzik: a helyi képviselők, a polgármesterek életrajza, külföldi miniszterek, képviselők és pártvezetők, nemzetközi szervezetek vezetői |
| 2. Portrék | kész: 1014 szabad licencű arckép a Wikimedia Commonsról (245 magyar, 769 külföldi), automatikus letöltéssel, licenc- és személyazonosság-ellenőrzéssel, arcra igazított kivágással, képenkénti szerzővel, licenccel és forrásoldallal; megjelenik a szereplők listáiban, az adatlapon és az országlapon, a teljes jegyzék a Beállítás Adatok fülén. Hiányzik: 50 személy képe (licenc vagy azonosítási ok miatt kimaradt, köztük az Európai Parlament licence alatt álló képek), a polgármesterek és a helyi képviselők képe, pártlogók, portrék a televíziós adásban |
| 3. Önkormányzati választási motor | kész: a 2014-es, a 2019-es és a 2024-es hivatalos eredmény, a játék a kezdőnap előtti legutóbbi választás állapotából indul (2018-as kezdés: 2014, 2022-es: 2019, 2026-os és 2027-es: 2024), onnan szimulált választások; a polgármesteri tisztség ismert változásai forrással; a hivatalban lévő polgármester esélye a település (szimulált) állapotától is függ; a helyi pályán lévő játékos valódi jelöltként indul; hiányzik: a 2014–2025 közötti időközi választások teljes hivatalos adata, a testületek időközi változásai, pontosan a 2014-es vagy a 2019-es választás napján induló forgatókönyv |
| 4. Önkormányzati felület és térkép | kész: Önkormányzatok menü, nagyítható és kattintható településtérkép, települési adatlap, vármegyék, főváros, szabályok; a tízezer lakos feletti településeknél, a kerületeknél és a fővárosnál költségvetés, feladatok állapota, beruházások és helyi események (modellszámítás, így jelölve); helyi pálya a játékosnak; hiányzik: a választókerületek határa, a tízezer lakos alatti települések költségvetése, valós költségvetési adatok |
| 5. Új arculat és navigáció | kész: új stíluslap sötét és világos megjelenéssel, 15 pontos, csoportosított főmenü, Választások és Társadalom menü, pályaoldal megfigyelőknek, homokozó-ág bármely játszmából; hiányzik: az egyes lapok belső elrendezésének átdolgozása, az új feliratok angol fordítása a menün túl, a 3D-s jelenetek megújítása |
| 6. Meridián TV az új adatokkal | kész: az önkormányzati választás éjszakája élő adásban a szimulált választás települési, vármegyei és fővárosi eredményéből (a vármegyei holtversenyek külön szerepelnek, a végeredmény a számlálás végén hangzik el); helyi hírek az országos hírfolyamban és így a napi híradóban (a főváros, a megyei jogú városok és a játékos településének beruházásai, elutasított hitelkérelmei, a játékos megválasztása); hiányzik: kampányműsor és vita a helyi választás előtt, helyszíni kapcsolás, a valós politikusok portréi az adásban |
| 7. Önkormányzati választási közvetítés az Unreal Engine-ben | a felhasználó gépén futó munkamenet jelentése szerint elkészült, de a GitHubra nincs feltöltve, ezért innen nem ellenőrizhető: külön pálya (`L_OnkormanyzatiEste`) a teljes műsorral, településtérképpel és a fővárossal; 61 időpontban 1154 számösszevetés az adatfájllal, eltérés nélkül; egyperces videórészlet és öt kiírt képkocka a gépen. A jelentés szerint hiányzik: látható műsorvezető és hang, a teljes műsor videója. A jelenet a minta-adásfájl korábbi változatából készült; a fájl azóta változott (vármegyei holtversenyek, a végeredmény időpontja, a vármegyék véglegessé válásának ideje), ezért a gépen újra kell építeni |
| 8. Nemzetközi országmodulok | tizennégy ország (Egyesült Államok, Egyesült Királyság, Németország, Franciaország, Olaszország, Spanyolország, Lengyelország, Ausztria, Románia, Szlovákia, Csehország, Kanada, Japán, Ausztrália) a saját alkotmányos szabályai szerint játszható: választási naptár, államfőválasztás, kormányalakítás és -buktatás, második kamara, saját intézménynevek. A moduljuk hiányos, a játék országonként megmutatja, mi van meg; részletek, források és hiányok: [ORSZAGMODULOK.md](ORSZAGMODULOK.md). Hiányzik mindenhol: külföldi miniszterek, képviselők és pártvezetők valós személyként, területi és helyi szint, választókerületi eredmények |
| 9. Fotorealisztikus helyszínek | nincs kész; csak a felhasználó gépén végezhető |
| 10. A világ többi országa | nincs kész |

### Politikusok: polgármesterek

- A Politikusok menü „Polgármesterek” szűrője mind a 3177 település és a főváros vezetőjét mutatja, névre és településre kereshetően, jelölő szerint szűrhetően. A dokumentált valós személy és a játékban megválasztott kitalált szereplő külön jelölést kap; a sorra kattintva a település adatlapja nyílik meg.
- A lista mindig a játék aktuális állapotát adja: a kezdőnapon a legutóbbi hivatalos választás (és a forrásolt változások) szerinti neveket, egy szimulált választás után az új, kitalált polgármestereket is.
- Hiányzik: a polgármesterek életrajza és korábbi tisztségei (a hivatalos választási adat csak nevet és jelölőt ad), a képviselő-testületek tagjainak neve.

### Országmodulok: mi működik

- **Állapot a játékban:** a Saját ország menü Modul füle nyolc területen mutatja, mi kész, mi részleges és mi hiányzik (választási szabályok, legutóbbi eredmény, korábbi kezdőnapok, állam- és kormányfő, miniszterek és képviselők, kormánypártok, területi szint, országspecifikus intézmények). A Világ menü Modulok füle az első hullám húsz országát és Magyarországot egy táblázatban adja. Az új játék országválasztója is kiírja a besorolást.
- **Három besorolás:** részletes (csak Magyarország), alap (kézzel rögzített alapszabály és forrásolt legutóbbi eredmény), levezetett (a nyilvános országadatokból számított közelítés). Hiányos modul nem kaphat „részletes” címkét; ezt teszt őrzi.
- **Első hullám, alapmodul (18):** Egyesült Államok, Egyesült Királyság, Franciaország, Németország, Olaszország, Ausztria, Lengyelország, Szlovákia, Csehország, Románia, Kanada, Japán, Dél-Korea, Ausztrália, India, Brazília, Oroszország, Ukrajna. Levezetett: Spanyolország (a betöltött eredmény elavult), Kína (nincs versengő választás).
- **Időhű vezetők:** a külföldi állam- és kormányfő a játék kezdőnapja szerinti valós személy (például a 2018-as kezdésnél más, mint a 2027-esnél).

### Országmodulok: ismert hiányok

- Egyik külföldi ország sem „kész”: nincs országspecifikus intézményrendszer (elektori kollégium, előválasztás, második kamara, szövetségi tagállamok), nincs választókerületi eredmény, nincsenek korábbi kezdőnapok, a miniszterek, képviselők és pártvezetők kitalált szereplők.
- A választási alapszabályok (rendszer, küszöb, képlet) nincsenek hivatalos eredményen visszamérve.
- Németországnál a CSU és az SSW szavazataránya, Ukrajnánál a kisebb pártoké becsült; Dél-Koreánál nincs szavazatarány; Romániánál a 19 nemzetiségi hely nem szerepel.
- A spanyol 2026. novemberi választás végleges eredménye nincs betöltve.
- A kormánypártok listája kézi, a tárcák elosztása nincs meg.

### Arculat és navigáció: mi működik

- **Főmenü:** Világ, Saját ország, Politikai karrier, Parlament, Kormány, Önkormányzatok, Választások, Gazdaság, Társadalom, Diplomácia, Politikusok, Meridián TV, Történelmi archívum, Sandbox, Beállítások. Asztali nézetben széles, feliratos oldalmenü öt csoportban, ami ikonsávvá szűkíthető; mobilon alsó sáv és „Több” lap az összes menüponttal.
- **Megjelenés:** sötét és világos téma, a rendszer beállítását követi vagy kézzel váltható (felső sáv, Beállítások). A települési térkép és a színskálák a témával együtt váltanak; a 3D-s jelenetek és az adásgrafika mindkét témában azonosak.
- **Választások:** naptár a kitűzött választásokkal (parlamenti, európai parlamenti, önkormányzati, államfő), friss közvélemény-kutatás és idősor, pártok listája, eredmények, a választási rendszer. A naptár ugyanabból a szabályból számol, amely szerint a játék a választást megtartja; ezt teszt őrzi.
- **Társadalom:** közérzet idősorral, választói csoportok, népesedés.
- **Politikai karrier:** játékosként az iroda és a saját párt egy helyen; megfigyelőként a lap megmondja, mit tartalmaz a pálya, és mi hiányzik belőle.
- **Sandbox:** bármely játszmából nyitható homokozó-ág; az eredeti játszma változatlan marad.
- **Időhű tagságok:** az EU, a NATO és az euróövezet tagjai a kezdőnap szerint (például az Egyesült Királyság 2020. január 31-ig EU-tag, Finnország 2023-tól, Svédország 2024-től NATO-tag).

### Meridián TV: az önkormányzati választás éjszakája

- **Honnan indul:** a játékban tartott önkormányzati választás utáni értesítésből („Az önkormányzati választás éjszakája élőben”) és a Meridián TV menüből. Mindig a legutóbbi szimulált helyi választásról szól; hivatalos (2014-es, 2019-es, 2024-es) eredményről nem készül „élő” adás.
- **Miből készül:** a települési szimuláció tényleges végeredményéből (3177 polgármester, a 166 nagyobb település és kerület versenyei, 19 vármegyei közgyűlés, főpolgármester, Fővárosi Közgyűlés). **Bemutató, nem számlálás** (2027. januártól): a műsor a végeredményt egységenként nyitja meg, mindegyiket a végleges adataival, a képernyőre kiírt sorrendben (kis települések vármegyénként, a nagyobbak egyenként, a legszorosabbak a végén, utána a vármegyék és a főváros).
- **Szöveg és grafika együtt:** minden mondat és a mellé kerülő ábra ugyanahhoz a megnyitási lépéshez tartozik, a képernyő sarkában a megnyitott egységek száma áll („megnyitva: 408 / 3177 település”). Ezt automatikus teszt őrzi. Ugyanez a szabály érvényes a parlamenti választás éjszakájára is.
- **Amit mutat:** részvétel (az első szimulált választáson a kiinduló hivatalos adathoz, később az előző szimulált választáshoz mérve), megválasztott polgármesterek szervezet szerint, megyei jogú városok eredménye (marad, új polgármester, fordulat), a főpolgármester-választás eredménye, kerületi polgármesterek, vármegyei közgyűlések egyenként és térképen, végeredmény. Részeredményt és becslést nem mutat.
- **Szabályok időben:** 2019-es játékbeli választásnál a Fővárosi Közgyűlés a kerületi polgármesterekből áll össze, 2024-től listáról; a műsor a napon hatályos szabályt mondja.
- **Valós személyek:** a műsorban csak a csatorna kitalált munkatársai beszélnek, politikus nem szólal meg. Az Unreal-stúdiónak szánt kiadásnak van olyan változata is, amelyben egyetlen valós személy neve sem szerepel. Dokumentált polgármester neve csak akkor hangzik el, ha a szimulált választáson marad, és adat igazolja, hogy a játék kezdőnapján hivatalban volt (időközi választás eredménye vagy a Wikidata); igazolás nélkül a műsor annyit mond: „marad a hivatalban lévő polgármester”. Minden adatot mutató ábrán és az élő jelzés mellett ott a „szimuláció” felirat.
- **Főváros:** a főpolgármester-választás eredménye a záró blokkban hangzik el, a saját ábrájával.
- **Mobilon:** adás közben nagyobb a kép, a vezérlők a panelbe kerülnek, az ábra nem csúszik a feliratok alá.
- **Korlát:** a jelöltek közül csak a győztesnek van neve. A korábbi változat a végeredmény köré kitalált, ingadozó részállásokat mutatott; ez 2027 januárjában megszűnt (lásd TESZTEREDMENYEK.md, „Választási élmény”).

### Önkormányzatok: mi működik

- **Hivatalos adat, három választás:** a 2014. október 12-i, a 2019. október 13-i és a 2024. június 9-i általános önkormányzati választás hivatalos eredménye (Nemzeti Választási Iroda). 2024: mind a 3177 település; 2019: mind a 3177; 2014: 3176 (Tanakajd nem szerepel önállóan). Településenként a polgármester névvel, jelölő szervezettel és szavazatszámmal, a testület összetétele, az egyéni választókerületek eredménye; a 19 vármegyei közgyűlés listás szavazatai és mandátumai; a főpolgármester-választás és a Fővárosi Közgyűlés. A kompenzációs listák töredékszavazata 2014-re és 2024-re van meg. Népesség és terület a KSH helységnévtárából (2024-es adat).
- **A kiinduló állapot időhű:** a játék a kezdőnap előtti legutóbbi általános választás hivatalos állapotából indul: a 2018-as kezdés a 2014-esből, a 2022-es a 2019-esből, a 2026-os és a 2027-es a 2024-esből. A kezdőnap utáni valós eredmény nem kerül a játékba; az Archívum fülön külön, valós adatként megnézhető.
- **Változások a választás és a kezdőnap között:** a polgármesteri tisztség ismert változásai (haláleset, lemondás, időközi választás) forrással: az NVI időközi választási eredményei (2025 decemberétől) és a Wikidata. Ahol az utód ismert, ő szerepel hivatalban lévőként (például a 2018-as kezdésnél Hódmezővásárhelyen és Salgótarjánban); ahol a tisztség megüresedett vagy az utód kezdőnapja bizonytalan, a település polgármester nélkül szerepel. A településlap megmutatja a változásokat és azt, hogy a kezdőnapi tisztséget adat igazolja-e.
- **Szabályok az adott napon:** testületi létszám a lakosságszámból, 5–10–15 százalékos küszöb, települési kompenzációs kiosztás 1–3–5 osztósorral, vármegyei lista d'Hondt-módszerrel, a Fővárosi Közgyűlés 2014–2019 között a kerületi polgármesterekből és d'Hondt-módszerrel kiosztott kilenc kompenzációs helyből, 2024-től 32 listás helyből; a választás napja (2019-ig október, 2024-től az EP-választással együtt).
- **Ellenőrzés:** a hivatalos szavazatokból újraszámolt mandátumok egyeznek a hivatalos eredménnyel: 19 vármegyei lista mindhárom évben, a települési kompenzációs listák 2014-ben (169 település) és 2024-ben (166), a fővárosi kompenzációs lista 2014-ben, a fővárosi lista 2024-ben.
- **Szimuláció:** a játékban ötévente általános választás mind a 3177 településen; az eredmény az országos erőviszonyokat követi, a hivatalban lévők előnnyel indulnak. A kiinduló hivatalos eredmény szerinti polgármesterek neve dokumentált, az utánuk következők kitalált szereplők.
- **Térkép:** országos, vármegyei, települési és fővárosi kerületi szint egy nagyítható térképen; témák: polgármester jelölője, a testület legnagyobb csoportja, a polgármester szavazataránya, részvétel, népesség, népsűrűség (a 2024-es kiinduló állapotnál a listák is); rámutatásra buborék, kattintásra adatlap. Az Archívum fülön a térkép a kiválasztott év hivatalos polgármestereit mutatja.
- **Adatlap:** polgármester (eredetjelöléssel: NVI, időközi választás, Wikidata vagy szimuláció), testület, kerületek, kompenzációs listák, a korábbi választások hivatalos eredménye a játék kezdőnapjáig, a következő választás napja.
- **Archívum fül:** a három választás hivatalos eredménye évenként: részvétel, polgármesterek jelölő szervezet szerint, megyei jogú városok, vármegyei közgyűlések, főpolgármester, Fővárosi Közgyűlés, forrás és teljesség.
- **Keresés:** település neve szerint; a fővárosi kerületek sorszámmal is („8. kerület”).

### Önkormányzatok: ismert hiányok

- **Időközi választások:** az NVI jelenlegi oldala csak a 2025. december 7. óta tartott időközi választások eredményét adja meg géppel olvashatóan. A 2014 és 2025 közötti polgármester-váltások közül csak azok szerepelnek, amelyeket a Wikidata rögzít (összesen 160 bejegyzés a három ciklusra). A többi településen nincs kizárva, hogy a kezdőnapon a valóságban már más volt a polgármester; a lap ezt „nincs ellenőrizve” jelzéssel mutatja. Megerősített (a ciklusban végig hivatalban lévő) polgármester ciklusonként 276–286 településen van, köztük a megyei jogú városok többsége.
- A Wikidata dátumai részben csak évre pontosak; ilyenkor a változás a kezdőnap évében bizonytalan, és a település polgármester nélkül indul. A Wikidata szerinti utód jelölő szervezete nincs betöltve; a játékban független jelöltként indul újra.
- A testületek időközi változásai (képviselői helyek) nincsenek betöltve; a testület összetétele a kiinduló általános választásé.
- Nincs pontosan a 2014-es vagy a 2019-es választás napján induló forgatókönyv; e két eredményből a 2018-as és a 2022-es kezdés indul.
- A 2019-es kompenzációs listák töredékszavazata nincs a forrásban, ezért a 2019-es települési kompenzációs kiosztás nincs újraszámolva.
- A 2014-es forrásban hét kis település testületi létszáma eggyel eltér a jegyzőkönyvi adattól (betöltetlen hely); a fájl megjegyzése felsorolja őket.
- A jelölő szervezetek besorolása (Fidesz–KDNP, ellenzéki összefogás, helyi szervezet stb.) a hivatalos rövid nevek alapján készül.
- 2014 és 2024 között 11–15 település lépte át a tízezres határt; a szimuláció náluk a 2024-es besorolást (vegyes vagy egyéni listás rendszer) használja.
- A fővárosi kompenzációs lista küszöbe a 2014–2019-es szabályban modellfeltevés.
- A választókerületek határa nincs a térképen (az NVI szavazóköri címjegyzéket közöl; a szavazókörök közelítő körvonala letölthető, de nem illeszkedik egymáshoz).
- A játékban nincs időközi választás, nincs települési költségvetés, nincsenek helyi döntések és helyi események, a játékos nem indulhat helyi tisztségért.
- A szimulált testületekben a helyi szervezetek egy csoportként szerepelnek; a közös listák magasabb küszöbe a szimulációban nem érvényesül, mert a játékban minden párt önállóan indul.
- A helyi jelöltek erejének modellparaméterei nincsenek a 2019-es és a 2024-es valós eredményen visszamérve.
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
- A külföldi vezetők csak névvel szerepelnek, saját szereplő és pálya nélkül; az első hullámon kívüli országok vezetőit nem ellenőriztem második forrásból, a forrás szerint bizonytalan adatot a játék megjelöli.
- Külföldi pártelnökök nincsenek: a Wikidata erre vonatkozó adata a próbán részben elavultnak bizonyult (részletek: ADATFORRASOK.md).

## 2.0: helyi politikai karrier és önkormányzati kormányzás

**Helyi pálya (kész, kipróbálható):** új játszma indításakor Magyarországon a „Helyi pálya” választható: település (a tízezer lakosnál népesebb 143 település és a 23 fővárosi kerület) és hovatartozás (független vagy egy párt tagja). A játékos országos tisztség nélkül kezd.

- Heti helyi teendők: lakossági fórum, körzeti bejárás, helyi szervezet építése, helyi ügy felkarolása, helyi sajtó; polgármesterként egyeztetés a kormánnyal. Az ismétlés hozama csökken.
- Jelöltség: képviselőjelölt egy választókerületben, polgármesterjelölt (aki a választókerületében is indul), a fővárosban főpolgármester-jelölt, párttagként vármegyei lista. A szükséges ajánlások száma a törvény szerinti; az, hogy a játékos mennyit gyűjt össze, a játék becslése.
- A választáson a játékos a választási motor valódi jelöltje: párttagként a párt jelöltjének helyén, függetlenként külön jelöltként. A hivatalban lévő polgármester külön jelentkezés nélkül újraindul.
- Polgármesterként: adókulcsok, a működési keret megoszlása, beruházások pályázatból, hitelből vagy saját forrásból. Testületi többség nélkül a módosításoknak csak egy része megy át, a beruházáshoz alku kell.
- Helyi ügyek (hat fajta) döntési lehetőségekkel; határidő után a hivatal az alapértelmezett megoldást választja.
- Országos pálya: saját párt alapítása (a település országgyűlési választókerületében induló bázissal) vagy a saját párt elnökségének megszerzése tisztújításon. A helyi tisztség megmarad, amíg a játékos miniszterelnök nem lesz.
- A helyi és az országos politika hat egymásra: a kormánnyal való viszony a pályázatokon és a hitelengedélyen múlik; a pártjelölt polgármester megítélése kis mértékben mozdítja a párt helyi támogatottságát; az országos hangulat hat a helyi elégedettségre.

**Önkormányzati kormányzás (kész, modell):** költségvetés (állami feladatfinanszírozás, iparűzési adó, lakossági helyi adók, egyéb), adósság, hat feladatterület állapota (településüzemeltetés, helyi infrastruktúra, tömegközlekedés, közterületek, kulturális intézmények, helyi közszolgáltatások) és városfejlesztés, tizenegy beruházástípus, lakossági elégedettség, helyi gazdaság, viszony a kormánnyal. A döntések hatása lassú: az infrastruktúra évek alatt javul vagy romlik. Ahol nem a játékos a polgármester, ott a játék dönt a hivatal nevében.

**Hiányzik:**

- vármegyei szintű döntések (a közgyűlési tagság csak a pályázati és hitelesélyt javítja), helyi pártszervezet vezetése külön tisztségként, alpolgármester és bizottságok;
- helyi kampány (pénz, üzenetek, vita) és a jelöltek megnevezése a helyi versenyben; időközi választás, lemondás, visszahívás;
- a tízezer lakos alatti települések költségvetése és helyi pályája;
- valós költségvetési adatok: a számok a lakosságszámból és a vármegye gazdasági mutatójából számolt modellértékek;
- a helyi pálya 3D-s helyszínei (városháza, testületi ülés): a játékos a meglévő irodában látszik.

## 2.0, második szakasz: önállóan fejlődő politikai világ

A szakasz hét feladata a megrendelés sorrendjében. Minden pontnál külön áll, ami hiányzik.

| # | Feladat | Állapot |
|---|---|---|
| 1 | Élő politikai eseménymotor | kész, kipróbálható |
| 2 | A helyi és az országos pálya összekapcsolása | kész a játékos pályáján; a gépi szereplők helyi és országos pályája nincs összekötve |
| 3 | Az első külföldi országok játszhatósága | tizennégy ország saját szabályokkal játszható; a moduljuk hiányos |
| 4 | Meridián TV hanggal és műsorvezetővel | a böngészős rész kész (három új műsor, egységes stúdiókiadás két névváltozattal); az Unreal-oldali rész ebben a szakaszban nem készült el |
| 5 | Hosszú távú automatikus próbajátékok | kész: 10, 25 és 50 éves futások, eredmények a [TESZTEREDMENYEK.md](TESZTEREDMENYEK.md) fájlban |
| 6 | Elemző és előrejelző üzemmód | az első prototípus kész |
| 7 | Történelmi kezdőpontok | 1990, 1994, 1998, 2002, 2006, 2010 és 2014 „előkészítve, hiányos” állapotban játszható; 2018, 2022 és 2026 a korábbi forgatókönyvekkel |

### 1. Élő politikai eseménymotor

A politikai változások a világ állapotából következnek, nem eseménysablonokból: minden hónapban a pártok támogatottsága, összetartása, áramlatai, a kormány helyzete és a szereplők tulajdonságai döntik el, mi történhet.

- Pártok: elnökváltás (tisztújítás, lemondás, nemzedékváltás), frakcióváltás, szakadás (az elégedetlen áramlat saját pártot alapít), új párt, beolvadás, ellenzéki tömörülés, megszűnés.
- Kormány: minisztercsere, kormányátalakítás, kormányfőváltás cikluson belül, koalícióváltozás, bizalmi szavazás, kormánybukás, előrehozott választás.
- Mandátumok: megüresedés (lemondás, összeférhetetlenség, visszavonulás) és időközi választás a körzetben; a listás hely a pártnál marad.
- Krónika: minden ilyen esemény bekerül a játék krónikájába (18 fajta). Az Archívum „Idővonal” füle ebből rajzolja a pártrendszer alakulását és az események listáját; a politikusok és a pártok adatlapján a játékbeli pálya ebből áll össze.
- A valós és a szimulált adat külön van: a dokumentált pálya forrással, a játékban történtek „a játékban” felirattal. Kitalált botrány és bűncselekményre utaló történetszál csak kitalált szereplőhöz kapcsolódhat; valós nevet kitalált szereplő nem kaphat (a névgenerátor az adatbázis minden ismert nevét kizárja).
- A hosszú próbajátékok alapján javított gyengeségek: a körzetek közti különbség évtizedek alatt elolvadt (többségi rendszerben 57 százalék szavazat a mandátumok 99–100 százalékát adta), a 2022-es kezdőponton a széttagolt ellenzék 24 évig nem tudott váltani, és ritkán három választás is követte egymást egy éven belül. A részletek a teszteredmények között vannak.

Hiányzik: világnézeti tengely a pártoknál (a pártok közelségét a szavazótábor összetétele, a programvállalások és a viszonyuk adja, ezért előfordulhat a valóságban valószínűtlen egyesülés); nemzetközi események hatása a belpolitikára a meglévő gazdasági és bizalmi hatásokon túl; csúcstalálkozók, szankciók, uniós döntéshozatal külön mechanikaként.

### 2. Helyi és országos pálya

Részletek: [HELYI_ES_ORSZAGOS_PALYA.md](HELYI_ES_ORSZAGOS_PALYA.md). A játékos végigjárhatja a helyi képviselő, polgármester, országgyűlési képviselő, államtitkár, miniszter, pártelnök, miniszterelnök utat; van helyi kampány, testületi ülés és szavazás, helyi koalíció, éves költségvetés, időközi helyi választás, lemondás, összeférhetetlenség (2014-től).

Hiányzik: vármegyei szintű döntések; a gépi szereplők mozgása a helyi és az országos szint között; a fővárosi időközi választás a játékosnak; a szabályok egy része modellérték, mert a jogszabálytár innen nem volt elérhető (a dokumentum tételesen jelöli).

### 3. Külföldi országok

Részletek: [ORSZAGMODULOK.md](ORSZAGMODULOK.md). A választások a világ minden országában a játékostól függetlenül megtörténnek; a tizennégy országban a saját naptáruk és szabályaik szerint.

Hiányzik vagy közelítés: az amerikai elektori testület becsült területi megoszlásból számol; a nem választott felsőházak csak megnevezve; a többlépcsős eljárások egy szavazásként futnak; a külföldi pártok vezetői, a miniszterek és a képviselők kitalált szereplők; Spanyolország a 2023-as összetételből indul (a játék elavultként jelöli); Japánban a kormánypárt a próbajátékokban szinte mindig nyer.

### 4. Meridián TV

- Új műsorok a böngészős stúdióban: Mérleg (gazdasági jelentés), Világtükör (külpolitikai összefoglaló), Évkönyv (politikai évértékelő a krónikából). A meglévők: választási éjszaka, önkormányzati választási éjszaka, híradó, rendkívüli adás, vita, Súlypont, sajtótájékoztató, parlamenti közvetítés.
- Egységes műsorgeneráló: minden műsor ugyanabból a szerkezetből áll (megszólalások, grafikák, szereplők), a szimuláció adataiból, kézi szöveg nélkül.
- Valós személy nem szólal meg: a sajtótájékoztatón és az interjúban a kitalált szóvivő beszél. A hírekben és a döntési helyzetekben sem: ott a döntés a tisztségé („A pénzügyminiszter döntése: …”), idézet, vélemény, szándék, minősítés és életkor nélkül, „(Szimulált esemény.)” jelöléssel.
- Stúdiókiadás (Tévé → Stúdiókiadás): egy JSON-fájl a külső stúdiónak, időzített megszólalásokkal, felolvasható szöveggel, hangbeállítással, kameraállásokkal és grafikai adatokkal. Két névváltozat: valós nevekkel (játékon belüli műsor, állandó SZIMULÁCIÓ felirattal) és fiktív szereplőkkel (nyilvános videóhoz; a pártok, a személyek és a párthoz köthető nevek mind kitaláltak, a számok változatlanok).
- Hang: a böngészőben a gép beszédhangja olvassa fel a szöveget; hangklónozás nincs.

Hiányzik: az Unreal-oldal (a kiadás lejátszása, műsorvezető-figurák, narráció, filmes kamera, fotorealisztikus stúdió): a felhasználó gépe ebben a szakaszban nem volt csatlakoztatva, ezért ehhez nem nyúltam; a választási éjszaka visszajátszása az egységes kiadási formátumban (a két választási műsornak saját, korábbi formátuma van).

### 6. Elemző üzemmód

Részletek: [ELEMZO_UZEMMOD.md](ELEMZO_UZEMMOD.md). A főmenüből nyílik, a játéktól független: hivatalos választási adatok (2014, 2018, 2022, 2026), saját kutatási adatok bevitele, Monte-Carlo-futások, mandátumbecslés sávval, visszamérés korábbi választásokon, forgatókönyvek összehasonlítása. A játék kitalált eseményeit és paramétereit nem használja.

### 7. Történelmi kezdőpontok

Részletek: [TORTENELMI_KEZDOPONTOK.md](TORTENELMI_KEZDOPONTOK.md). A kezdőnap adatai forrásból valók (választási eredmény, kormány, képviselők, korabeli választási szabály), utána a történelem szabadon alakul. A Modulok fül minden történelmi játszmában felsorolja, mi igazolt és mi hiányzik.

Hiányzik: a külföldi világ a mai (a korabeli nemzetközi környezet nincs betöltve); 2014 előtt nincs önkormányzati adat; a NATO- és az uniós csatlakozás nincs lejátszva; korabeli arcképek nincsenek; a teljes modell a régi rendszer második fordulóját közelítéssel számolja, ezért a kezdő választás újrajátszva eltér a hivatalos mandátumszámoktól.

## 2.0: dinamikus nemzetközi kapcsolatok

Részletek: [NEMZETKOZI_KAPCSOLATOK.md](NEMZETKOZI_KAPCSOLATOK.md). A megrendelés kilenc eleme és az állapotuk:

| Elem | Állapot |
|---|---|
| Nemzetközi csúcstalálkozók | kész: Európai Tanács, G7, G20, NATO, ENSZ-közgyűlés, éghajlati konferencia, BRICS; dokumentált házigazdák és időpontok, a napirend a világ állapotából, a döntéseknek következménye van |
| Kereskedelmi megállapodások | kész: a dokumentált megállapodások betöltve; új tárgyalások, aláírás, megerősítés, megszakadás; az uniós megállapodásról a Tanács dönt |
| Diplomáciai konfliktusok | kész: három fokozatú viták a két ország helyzetéből (kereskedelem, energia, vándorlás, biztonság, szomszédság); a játszott ország vitájáról a kormány dönt |
| Nemzetközi szervezetek | részben: az uniós intézmények részletesen; az ENSZ Biztonsági Tanácsa (az állandó tagok vétójával), a G7, a G20, a NATO és a BRICS a csúcsaikon keresztül; együttműködési formátumok összetartással. A többi szervezet (WTO, OECD és társaik) továbbra is csak tagságként szerepel |
| Európai uniós döntéshozatal | kész: minősített többség és egyhangúság a tényleges szabályokkal, vétó, alkuk, soros elnökség, többéves pénzügyi keret, bővítés, mentőcsomag; a játékos kormányfőként szavaz. Az Európai Parlament és a Bizottság nincs külön modellezve |
| Szankciók | kész: három szint, uniós és nemzeti rendszerek, meghosszabbítás és lejárat, fokozatos enyhítés; játékosparancs a kezdeményezésre és a feloldásra |
| Gazdasági válságok | kész: adósságválság átterjedéssel, világgazdasági visszaesés, energiaár-válság, kereskedelmi háború |
| Migrációs és demográfiai folyamatok | kész a válságok miatti vándorlásra és a csatlakozás utáni munkavállalásra: megmaradó áramlás, befogadási korlát, visszatérés, a népesség mindkét oldalon változik |
| Nemzetközi politikai együttműködések | kész: kétoldalú együttműködési megállapodások és együttműködési formátumok |

Az egyik ország változása más országokra is hat: a táblázatot lásd a részletes leírásban („Hogyan hat egy ország a többire”).

Történelmi kezdőpontok: a később csatlakozó országok bővítési folyamata a dokumentált belépési napból visszaszámolt, „bizonytalan adat” jelölésű állapotból indul (például 2002-ben a tíz 2004-es belépő tárgyaló ország), és a belépésről a játék tanácsi szavazásai döntenek. Felvételt a gazdaságilag az Unióra utalt európai állam is kér.

Közben javított hibák: elnöki rendszerben a pártelnökváltás leválthatta a közvetlenül választott elnököt; a kétoldalú viszonyok kiindulópontja egy folyamaton belüli gyorsítótárból jött, ezért egy korábban futtatott játszma befolyásolhatta a következőt, és a mentésből új programindítás után folytatott játék eltérhetett a megszakítás nélkülitől (a kiinduló érték most a mentés része).

Hiányzik vagy közelítés: a kiinduló tényeket a gyűjtés nem tudta elsődleges forrásból megnyitva ellenőrizni; a viszonyok alapja a szervezeti tagság, történelmi szembenállás csak egy rövid, bizonytalanként jelölt listán keresztül jelenik meg; a tagállamok álláspontja képlet, nem a valós kormányoké; a történelmi kezdőpontokon csak az akkor már érvényes dokumentált tételek töltődnek be, a korabeli soros elnökség 2024 előtt modellérték. (A kapcsolati háló megjelenítése azóta elkészült, lásd a következő szakaszt.)

## 2.0: kapcsolati háló

Részletek: [KAPCSOLATI_HALO.md](KAPCSOLATI_HALO.md). A megrendelés 9. pontjából („Grafikai és felhasználói élmény”) a „politikai kapcsolatrendszerek vizualizációja” készült el.

| Elem | Állapot |
|---|---|
| Politikusok hálója | kész: a kormányfő, a miniszterek, a pártelnökök, a platformvezetők, az ismertebb szereplők és a pártjaik; párttagság, pártvezetés, kormánytagság, forrásból ismert korábbi kormányzati kapcsolat, személyes viszony, viszony a saját karakterhez |
| Pártok hálója | kész: koalíció, pártközi viszony, szavazási egyezés a játszma parlamenti szavazásaiból, szakadás és egyesülés leszármazási nyíllal; a megszűnt pártok is megjeleníthetők |
| Országok hálója | kész: négy nézet (az országunk környezete, az Európai Unió és a jelöltek, a húsz legnagyobb gazdaság, feszültséggócok); szervezeti tagság, megállapodások, szankciók iránnyal, viták, háborúk, kétoldalú viszony, fő kereskedelmi partnerek |
| Eredetjelölés | kész: minden kapcsolaton látszik, hogy a kezdőnapon dokumentált tény (folytonos vonal) vagy a szimulációban keletkezett (szaggatott vonal); a táblázatban és a részleteknél szöveges címke is áll |
| Valós személyek védelme | kész: két valós személy között csak szerkezeti kapcsolat jelenik meg, személyes viszony nem; a pár napos átadási átfedésből nem lesz „közös kormányzás”; az egyesült párt tagsága szimuláció |
| Kezelés | kész: rámutatás, kijelölés, névkereső, kapcsolatfajták szűrése, nagyítás és mozgatás (görgő, csippentés, gombok), táblázatos nézet, hivatkozás az adatlapokról és vissza; sötét és világos megjelenés; telefonos elrendezés; a 3D-nézet nélkül is működik |

A háló a játék állapotából készül, külön adatot nem tárol: a mentések és a szimuláció változatlanok.

Hiányzik: a 9. pont többi eleme ebben a lépésben nem készült (részletesebb politikusi profilok, interaktív ülésterem, épületek 3D-ben, további térképrétegek, animált diagramok, idővonalak bővítése, Unreal-jelenetek). A hálóban nincs időbeli visszajátszás (csak az aktuális nap állapota látszik), és a képviselők teljes köre nem szerepel, csak a játék szereplői.

## 2.0: pártprofilok, ideológiai változás, államrendszerek

Részletek: [POLITIKAI_RENDSZER.md](POLITIKAI_RENDSZER.md). A megrendelés nyolc pontja szerint:

| Pont | Állapot |
|---|---|
| 1. Pártok önálló profilja | kész: tizenegy dimenzió minden párton, minden országban; a kiinduló értékek, ahol van, szakértői felmérésből (V-Party), egyébként jelölt becslésből. A profil hat a koalíciós hajlandóságra, a kormányprogramra és a törvényjavaslatokra, a szavazásra, az intézményekkel szembeni magatartásra és a választói támogatásra |
| 2. Ideológiai változás | kész: vezetőváltás, áramlatok, választási eredmény, válság, kormányzás és ellenzéki lét, a választói közép elmozdulása mozgatja; radikalizálódás, mérséklődés, középre húzódás, a demokratikus elkötelezettség erősödése és gyengülése, irányváltás, szakadás egyaránt előfordul, egyik sem kötelező. Minden érdemi elmozdulás naplózott az okával |
| 3. Politikusok profilja | részben: a **kitalált** szereplőknek nyolc jellemzőjük és saját álláspontjuk van, amely eltérhet a pártjukétól; áramlat szerveződhet körülöttük, kihívhatják a pártelnököt, kiléphetnek, pártot alapíthatnak, és pártelnökként idővel a saját irányukba húzzák a pártot. **Valós személyhez a program szándékosan nem rendel jellemvonást és egyéni álláspontot:** ő a pártja vonalát képviseli (lásd lent) |
| 4. Változó államrendszerek | kész: hat rezsimtípus, az átmenet mindkét irányban lehetséges; az államforma (köztársaság, monarchia, teokratikus állam), a kormányforma és a rezsimtípus három külön változó |
| 5. Intézményi dinamika | kész: tíz külön mutató országonként, a kezdőnapon dokumentált adatból (V-Dem), 1990-től idősorral; a rezsimbesorolás a tíz mutató együtteséből következik |
| 6. Önálló politikai világ | kész: a mechanikák játékos nélkül, mind a 197 szuverén országban futnak; előre megírt végkifejlet nincs. A játszott országon kívül a pártok élete egyszerűsített (nincsenek áramlatok és politikusok) |
| 7. Felület | kész: „Ideológia és rendszer” képernyő három füllel (pártok ideológiai térképe és profillapja az áramlatokkal és a változások történetével; intézményi mutatók idősorral és a fordulatok okaival, következményeivel; a világ rendszerváltásainak idővonala és a színezett földgömb), valamint „Politikai profil” a szereplők lapján |
| 8. Egyensúly | tesztelt és a mérések alapján hangolt: nyolc független, 50 éves önálló futás (és három további a tesztcsomagban), a mai Magyarországról tizenkét 25 éves és nyolc 50 éves játszma, valamint a 98 játszmás hosszú távú sorozat. Nincs menetrendszerű kormányváltás, kötelező demokratizálódás vagy egyirányú radikalizálódás; az eredmények és a megmaradt gyengeségek a POLITIKAI_RENDSZER.md-ben |

Ismert korlátok:

- **Valós személyek.** Mivel valós személy nem kap jellemvonást és egyéni álláspontot, a valós pártelnök alatt a pártot nem a vezető személye, hanem a többi tényező mozgatja; a „vezetőváltás megváltoztatja a párt karakterét” mechanika akkor lép működésbe, amikor a pártot kitalált szereplő vezeti (a magyar játékban az első utódlástól, a többi játszható országban a kezdettől).
- **Pártadatok.** A V-Party felmérése 2019-ig tart, és nem minden pártot tartalmaz: a mai magyar játékban a Tisza, a Mi Hazánk és az MKKP profilja pártcsalád szerinti becslés; a külföldi pártok nagyjából felének a profilja becslés. A pragmatizmus és a kormányzati ambíció mindenütt becslés.
- **Államforma.** A monarchia vagy teokratikus állam köztársasággá válhat, és az uralkodói kormányzás alkotmányos monarchiává alakulhat; fordított irányú váltás (köztársaságból monarchia) nincs modellezve.
- **Totalitárius rendszer.** A besorolás létezik, és a kiinduló adatok szerint néhány ország ide tartozik; új totalitárius rendszer kialakulása a próbákban ritka.
- **Egyensúly.** A mérések nyomán a játszott ország választói modelljét és a külföldi kormánypártok népszerűségét áthangoltam: a győztes a mért választások 48%-án vált (előtte 76%), a külföldi demokráciákban a vezető kormánypárt a választások felén, a versengő autoriter rendszerekben nagyjából 30%-án. Ami gyenge maradt: néhány ország első lépése a legtöbb futásban ugyanaz (India, Jordánia, Lengyelország, az Egyesült Királyság, Szingapúr; az időzítés és a folytatás más), a zárt diktatúrák pedig nagyon stabilak (Oroszország, Belarusz, Irán és Szaúd-Arábia nyolc 50 éves futásból egyben sem változott). A mérséklődés nagyjából másfélszer gyakoribb, mint a radikalizálódás.

## 2.0: a teljes szimuláció minden országban, hosszú távú kalibráció (2026. december 30.)

Részletek, mércék és mérések: [POLITIKAI_RENDSZER.md](POLITIKAI_RENDSZER.md); a tesztek és az újrafogalmazott elvárások: [TESZTEREDMENYEK.md](TESZTEREDMENYEK.md).

| Feladat | Állapot |
|---|---|
| Teljes politikusi, párton belüli és ideológiai szimuláció minden országban | kész: mind a 197 országban személyek (kormányfő, államfő, pártelnökök, áramlatok vezetői), pártelnök-választás, áramlatok, kilépés és pártalapítás, a pártprofilok változása és a pártrendszer megújulása (új pártok, megszűnés, beolvadás). A játszott ország modellje ennél részletesebb marad (képviselők, törvényjavaslatok, koalíciós tárgyalás) |
| Valós politikusok: csak dokumentált álláspont | kész: valós személy nem kap jellemvonást; saját álláspontja csak ott van, ahol nyilvános besorolás dokumentálja, forrásmegjelöléssel; a többi helyen a pártja profilja látszik, „nem dokumentált” jelöléssel |
| Ismétlődő, determinisztikus országpályák megszüntetése | nagyrészt kész: a végleges sorozat nyolc 25 éves futásában 197 országból egy (Szamoa, egylépéses, határ közeli váltás) járta be mindig ugyanazt a változó pályát, a hat 50 éves futásban egy sem. Ebben a körben két szerkezeti okot szüntettem meg (az összeomlási esély túl magas korlátja; a választást tartó autoriter rendszerek választáson kívüli rendszerváltásai). Ami megmaradt: több ország iránya a futások többségében azonos, mert a kezdőállapotból következik (Törökország a tizennégy futásból tizenegyben demokráciaként végez, India tizenháromból tizenegyben ugyanazt az utat járja be, Haiti tizennégyből tizenháromban ugyanazt a két lépést teszi meg), eltérő utakon és években |
| Stabil autokráciák belső dinamikája | kész: hatalmi kör országonként három–öt tömbbel (biztonsági szolgálatok, hadsereg, párt- és államapparátus, gazdasági elit és technokraták, vallási vezetés, uralkodóház, helyi előkelők), tisztogatás, palotaforradalom, utódlási válság, felülről indított reform és visszafordítása, tiltakozás, megtorlás, engedmény, megegyezéses átmenet, felkelés, katonai hatalomátvétel és visszatérés a polgári kormányzáshoz |
| Radikalizálódás és mérséklődés egyensúlya | kész, előírt arány nélkül: a radikalizálódó és a mérséklődő pártelmozdulások aránya a 25 éves futásokban 53:47, az 50 évesekben 50:50, a 100 évesekben 43:57 |
| Államforma és kormányforma változása | kész: népszavazás, parlamenti döntés, alkotmányreform, megnyitás és felkelés is megváltoztathatja; futásonként 4–15 változás 25 év, 10–23 változás 50 év, 20–29 változás 100 év alatt |
| Egyhangú pályák (Japán, Egyesült Államok) | megvizsgálva és javítva (lásd VALASZTOI_MODELL.md); a tartós fölény lehetséges, de nem szerkezeti hiba következménye. A végleges motoron Japánban 50 év alatt a győztes 11–12 választásból négyszer változik (a leghosszabb győzelmi sor 4 választás), az Egyesült Államokban 24 választásból 8-szor (a leghosszabb sor 6) |
| A játszott ország területi különbségei és társadalmi bázisa | javítva: a pártoknak tartós társadalmi bázisuk van, a körzetek közti különbség megmarad, az új párt saját területi mintázattal indul. A javítás előtt a körzetek évtizedek alatt egyformává váltak (a különbség a kiinduló érték felére-harmadára esett), ezért néhány pontos országos előny az összes egyéni körzetet elvitte. Mérce: a 2014-es, 2018-as és 2022-es hivatalos listás eredmények körzetenkénti szórása (`python3 tools/district-spread.py`) |
| Visszakövethető események | kész: minden fordulópont, választás, kormányváltás, alkotmányos folyamat és stabilizációs program okokkal és következményekkel szerepel a krónikában |
| Új ebben a körben | vitatott (epizodikus) intézményi átalakítások; hatalmi kör; elnökválasztás második fordulóval; törvényhozási vétó; stabilizációs program a tartósan magas inflációjú országokban; megismételt beiktatási szavazás; elavult inflációs adatok kezelése a kezdőállapotban; tartós társadalmi bázis és megmaradó területi különbségek a játszott országban |
| Demokratizálódás és diktatúrává válás a dokumentált ütemben (2026. december 31.) | kész a többi országban, a mércék egy részén kívül maradva: a hatalomféltő leépítés szélesebb és addig tart, amíg az állapot hordozza; a kormány saját leépítése előnyt ad és hatalmi lépésekhez vezethet (elhalasztott, megsemmisített választás); a hatalomátvétel mélysége a megelőző intézményektől függ; a zárt rendszerek nyomás alatt korlátozott választást engedhetnek; a felfüggesztett alkotmányos rend helyreállhat; a megnyitások folytatódnak; gazdasági visszaesések és a kormányzást követő bizalom rázza meg a rezsimeket. Egy 25 éves világban a demokráciából vagy hibrid rendszerből zárttá váló országok száma 18,1 (előtte 16,4, dokumentált 19–25), az autoriter vagy zárt rendszerből demokráciává válóké 27,2 (előtte 18,7, dokumentált 23–40). Kvóta, naptári kiváltó ok és országlista nincs |
| A dokumentált korlátok javítása (előző kör) | a polgári kormányzás hirtelen összeomlása választási demokráciákban és hibrid rendszerekben, a dokumentált kereszttáblához mérve (jövedelem × ellensúlyok); a stabilitás kezdőértéke a havi képlet célértéke; a választási csatorna kiterjesztése a megnyitásra és a megegyezésre; az ellenzéki választási győzelem hatása a dokumentált középértékek szerint, a tényleges okokkal; ritkább ismétlődő hírcímek. Új mércék: a rezsimek sorsa 10 és 25 év múlva, a választási hatalomváltás gyakorisága és következménye |

Ismert korlátok (részletesen a POLITIKAI_RENDSZER.md végén): a besorolásváltások összesített üteme a dokumentált sávban van (0,57 országonként és évtizedenként), de a választási demokráciáké alatta (0,46 a 0,49–0,71 helyett), a hibrid rendszerek viszont a dokumentáltnál többször romlanak; húsz-harminc éves távon a nagy elmozdulások ritkábbak a dokumentáltnál; az emelkedések gyakrabban fordulnak vissza; a pártrendszerek lassabban újulnak meg; hosszú távon (50–100 év) a világ átlagos demokráciaindexe emelkedik (0,566-ról 50 év alatt 0,631-ra, 100 év alatt 0,695-re), ezt a javítás nem szüntette meg; a zárt rendszerekből közvetlenül demokráciába vezető út ritkább a dokumentáltnál; a játszott ország egyéni körzeteiben a győztes jutalma a javítás után is nagyobb a dokumentáltnál; a játszott ország intézményi mutatói a régi, folyamatos képlettel változnak, és ott nincs hatalmi kör, konszolidáció, hatalmi lépés, gazdasági visszaesés-modell és felfüggesztett rend (a játszott ország a világ változásait a külkapcsolatokon és a kereskedelmen át érzi); az Unreal-oldal ebben a körben nem változott.

## 2.0: látványfejlesztés (2027. január)

A kiindulást és a döntéseket a [LATVANY_FELMERES.md](LATVANY_FELMERES.md), az ellenőrzéseket a
[TESZTEREDMENYEK.md](TESZTEREDMENYEK.md) „Látványfejlesztés” szakasza írja le. Alapelv: a látvány minden eleme a
szimuláció tényleges állapotából táplálkozik; ahol a motornak nincs adata, a felület ezt mondja.

| Terület | Állapot |
|---|---|
| Földgömb: dátumot követő fény, éjszakai oldal városfényekkel, légkör, mozgó felhők, új felszín | Kész |
| Valódi műholdkép a felszínen | Kész bolygó- és kontinensnézetben (NASA, 2048×1024); nagyobb felbontású, éjszakai és felhőkép nincs |
| Élő világ: a szimuláció eseményei a térképen, ívek, kameraút, felvillanó határok, adatoszlopok | Kész |
| Folyamatos kamera a bolygótól a településekig (megyék, körzetek, települések a gömbön) | Hiányzik: a magyar és az amerikai részletes térkép ma külön síktérkép |
| Világkrónika: időcsúszkás visszajátszás akár 100 évre, rétegek évszámmal, idővonalak összevetése | Kész; a külföldi gazdasági múlt csak az éves világrekord bevezetése utáni évekre van meg |
| Választási élmény: a végeredmény egységenkénti bemutatása, választási központ, koalíciószámoló | Kész, minden játszott országban |
| Amerikai választási éjszaka (tagállamok, megyék, elektori sáv, kamarák, összevetés a dokumentált évekkel) | Kész; régebbi éjszakák csak részben játszhatók vissza |
| Felület: mozgás- és szövegméret-beállítás, külön 3D-kapcsoló, kis képernyő és nagyítás, kontraszt | Kész |
| Teljesítmény: rejtett rajzolás leállítása, ritkább automatikus mentés, minőségszabályzó, elveszett 3D-környezet | Kész (valódi eszközön még nem mérve) |
| Meridián TV: képkivágás, jelölések, színház mód, kormányváltás-műsor, rendkívüli sáv, földgömbös világösszefoglaló, látványos évösszefoglaló | Kész (magyar nyelven) |
| Személyi adatlapok: egységes lap karrier-idővonallal, külföldi vezetőknek is; valós személyek semleges alakja | Kész; a név nélküli statiszták semleges változata hátravan |
| Intézményi 3D-jelenetek: valódi szavazást lejátszó ülésterem, kormányülés, csúcstalálkozó, tárgyalás, önkormányzati ülés, eseményjelenetek | Hiányzik (következő csomag) |
| Betölthető csomagok, gyorsítósáv külön szálon, általános modulnyilvántartás | Hiányzik; a térképréteg- és eseménykapocs (`registerLayer`, `registerMapModule`) megvan |
| Teljes angol lokalizáció | Hiányzik: az új képernyők kétnyelvűek, a régi felület és a motor mondatai magyarok |

