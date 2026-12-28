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
| 3. Önkormányzati választási motor | nincs kész |
| 4. Önkormányzati felület és térkép | nincs kész |
| 5. Új arculat és navigáció | nincs kész |
| 6. Meridián TV az új adatokkal | nincs kész |
| 7. Önkormányzati közvetítés Unrealben | nincs kész; csak a felhasználó gépén végezhető |
| 8. Nemzetközi országmodulok | nincs kész |
| 9. Fotorealisztikus helyszínek | nincs kész; csak a felhasználó gépén végezhető |
| 10. A világ többi országa | nincs kész |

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
