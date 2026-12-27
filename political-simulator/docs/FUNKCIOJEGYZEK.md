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
- Valós személy nem szerepel; a kormányfők és pártvezetők is kitaláltak.
- A kampány összevont, kitalált csoportokra hat, személyes adatot nem kezel.
