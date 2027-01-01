# Global Political Simulator

Kódalapú, háromdimenziós politikai világ- és kormányzásszimulátor böngészőre. Játékmotor, 3D-modellező program és külső mesterségesintelligencia-szolgáltatás nélkül működik: a földgömböt, a termeket, a szereplőket, a hangot és a tévéadást is a program állítja elő.

![Választási stúdió](docs/kepek/valasztasi-studio.jpg)

> Az eredmények szimulált eredmények, nem előrejelzések. Minden szereplő kitalált; a valós pártoknak csak a dokumentált választási adatai szerepelnek.

## Futtatás

Node.js 22.18 vagy újabb kell hozzá.

```bash
cd political-simulator
npm ci
npm run dev      # http://localhost:5178, mentéskor újraépít
npm run build    # dist/index.html, egyetlen önálló fájl
```

A `dist/index.html` szerver nélkül, dupla kattintással is megnyitható. WebGL2-t támogató böngésző szükséges (Chrome, Edge, Firefox, Safari 15 vagy újabb).

## Első játszma

1. **Új játszma → Valóságalapú → Magyarország**, majd válassz meglévő pártot, vagy alapíts sajátot.
2. A felső sávban indul az idő (1×–max). Döntésnél, választásnál és kormányalakításnál magától megáll; ez a beállításokban kikapcsolható.
3. Az **Iroda** a heti teendők és a döntések helye. Amit nem akarsz kézben tartani, a **Stáb** fülön átadhatod.
4. A panel alján a **kabinetfőnöknek** magyarul írhatsz: „Tarts gyűlést Pécsen az egészségügyről”, „Hogy állunk?”, „Emeld a kórházak pénzét 5,5 százalékra”.
5. A választás estéjén a **Tévé** alatt élőben fut az eredményközlés.

| Mód | Mire jó |
|---|---|
| Valóságalapú | a legfrissebb beépített adatokból indul |
| Alternatív történelem | 2018., 2022. vagy 2026. januári kiindulópont |
| Homokozó | gazdaság, pártok, választási szabályok és események szabad szerkesztése, pártok összevonása |
| Megfigyelő | játékos nélkül futó világ, évtizedes gyorsítással |

## Parancsok

| Parancs | Feladat |
|---|---|
| `npm run check` | típusellenőrzés |
| `npm test` | automatikus tesztek |
| `npm run soak -- HUN,DEU,USA 30` | több évtizedes önálló futás stabilitási korlátokkal |
| `node tools/montecarlo.ts HUN 30 12` | kimenetelek szórása sok véletlenmaggal |
| `npm run polity -- HUN 50 mag hu-2026-12` | 50 éves önálló futás: rezsimváltások, pártok elmozdulása, kormányváltások összesítve |
| `node tools/evolve.ts DEU 25 a2 - --json > ki/DEU-a2-25.json` | játékos nélküli világ mérése: rezsimek, állam- és kormányformák, pártrendszerek, vezetőváltások, országonkénti pályák |
| `python3 -I tools/evolve-summary.py ki 25` | több ilyen futás összevetése a dokumentált mércékkel (ismétlődő pályák, a változások üteme és iránya) |
| `node tools/bench/regime-fates-documented.ts` és a `tools/bench/` többi programja | a dokumentált mércék (a rezsimek sorsa, a választási hatalomváltás gyakorisága és hatása) és ugyanezek mérése a szimulációban; a parancsok a [POLITIKAI_RENDSZER.md](docs/POLITIKAI_RENDSZER.md) „Megismétlés” részében |
| `node tools/bench/sim-panel.ts HUN a1 25 ki.json --focus` | egy játékos nélküli világ éves panelje: minden ország rezsimtípusa, demokráciaindexe, mutatói, a fordulópontok és a változások okai (`--focus`: a játszott ország külön sorban) |
| `node tools/bench/doc-panel.ts doc.json` | ugyanez a dokumentált 1990–2025-ös idősorból (V-Dem v16, a játék besorolásával) |
| `node tools/bench/panel-stats.ts ki*.json [--common doc.json] [--each] [--json] [--from a --to b]` | a panelek statisztikái: átmenetek, teljes demokratizálódás és bezárulás, esések és emelkedések, visszafordulás; a dokumentált és a szimulált panelre ugyanaz a számítás |
| `node tools/bench/economy.ts` | a gazdasági visszaesések és következményeik mérése a forrásadatokhoz |
| `node tools/bench/suspended-documented.ts` | dokumentált mérce: a felfüggesztett választások utáni rendek sorsa |
| `node tools/longrun.ts HUN 50 2` | a játszott ország hosszú játszmái (itt két 50 éves): választások, győztesváltások, krónika, a mentés mérete |
| `python3 tools/district-spread.py` | a választói modell területi különbségeinek mércéje a 2014., 2018. és 2022. évi hivatalos körzeti listás eredményekből |
| `node tools/update-data.mjs` | friss gazdasági adatcsomag a Világbank nyílt adataiból |
| `npm run data` | a beépített térkép- és országadatok újraépítése a forrásokból |
| `node tools/ui.mjs lepesek.mjs 1440 860 kimenet` | böngészős ellenőrzés képernyőképekkel (Playwright kell hozzá) |

## Android-csomag

`npm run build`, majd `APK_KEYSTORE=<kulcstár> npm run apk`: a kész oldalból közvetlenül telepíthető Android-csomag készül (`dist/GlobalPoliticalSimulator-2.0.apk`), Gradle és hálózat nélkül. Részletek, korlátok és az aláírókulcs szerepe: [android/README.md](android/README.md).

## Dokumentáció

- [Architektúra](docs/ARCHITEKTURA.md)
- [Adatforrások és becslések](docs/ADATFORRASOK.md)
- [Megvalósított és hiányzó funkciók](docs/FUNKCIOJEGYZEK.md)
- [Kapcsolati háló](docs/KAPCSOLATI_HALO.md)
- [Pártprofilok, ideológiai változás, államrendszerek, hatalmi kör, hosszú távú mérések és ismert korlátok](docs/POLITIKAI_RENDSZER.md)
- [Választói modell és kormányalakítás](docs/VALASZTOI_MODELL.md)
- [Dinamikus nemzetközi kapcsolatok](docs/NEMZETKOZI_KAPCSOLATOK.md)
- [Országmodulok: az első külföldi országok](docs/ORSZAGMODULOK.md)
- [Helyi és országos pálya, önkormányzati élet](docs/HELYI_ES_ORSZAGOS_PALYA.md)
- [Történelmi kezdőpontok – Magyarország, 1990–2014](docs/TORTENELMI_KEZDOPONTOK.md)
- [Választási elemző üzemmód](docs/ELEMZO_UZEMMOD.md)
- [Az Egyesült Államok részletes modellje – leírás játékosoknak](docs/USA_MODELL.md)
- [Látványfejlesztés: a meglévő rendszer felmérése és az építési terv](docs/LATVANY_FELMERES.md)
- [Riverdale – kitalált településmodul az Egyesült Államok részletes modelljéhez (nem hivatalos rajongói modul; alapból kikapcsolva)](docs/RIVERDALE_MODUL.md)
- [Teszteredmények](docs/TESZTEREDMENYEK.md)
- [Fejlesztési terv](docs/FEJLESZTESI_TERV.md)
- [Technikai felmérés a 2.0 előtt](docs/FELMERES_2_0.md)

## Nyelvi modell (nem kötelező)

A játék nélküle teljes. A Beállításokban megadható egy szolgáltató és a **saját API-kulcsod**; ekkor a modell a kész párbeszédeket fogalmazza át természetesebbre. Számot, nevet vagy eredményt nem változtathat: a program elveti az olyan választ, amelyben ilyen eltérés van. A kulcs csak akkor marad meg a böngészőben, ha ezt külön bejelölöd.
