# Unreal Engine 5.9: útmutató

> **Fontos: ez a projekt még soha nem fordult le és nem futott.** Olyan gépen készült, ahol nincs
> Unreal Engine és nincs videokártya. A C++ kódot csak kézzel írt motor-utánzatokkal, a Python
> szkriptek szintaxisát és tiszta Python részét pedig külön ellenőriztem (lásd a végén). Az első
> fordításnál számíts javítandó hibákra. Kép vagy film innen még nem készült, ezért a látványról sem
> tudok semmit állítani. Az 5.9 hivatalos dokumentációja a készítéskor nem volt elérhető, a kód a
> régóta változatlan motorfelületekre épül.

A projekt helye: `unreal/EarthCatastrophe`. Két dolgot tud:

1. **Film egy exportált jelenetből:** egy parancs felépíti a pályát, a kamerákat és a Sequencer-sávot
   a szimuláció valódi adataiból, egy másik képsorozatot renderel belőle.
2. **Élő nézet:** egy futó szimulációt követ a hídon keresztül.

Minden képen ott marad a „Fiktív szimuláció / Fictional simulation” felirat.

## Ami kell hozzá

- Windows 10/11, Unreal Engine 5.9 (Epic Games Launcher), DirectX 12-es videokártya.
- Visual Studio az 5.9 által kért változatban, „Game development with C++” összetevővel.
- Node.js 22 a szimulációhoz.

Vásárolt vagy letöltött eszköz nem kell: a motor alapidomait, saját hálókat és szkripttel készített
anyagokat használ.

## 1. Fordítás és megnyitás

1. Jobb kattintás az `EarthCatastrophe.uproject` fájlra → **Generate Visual Studio project files**.
2. Nyisd meg az `EarthCatastrophe.sln` fájlt, állítsd **Development Editor / Win64** módra, majd
   **Build Solution**.
3. Ha sikerült, nyisd meg az `EarthCatastrophe.uproject` fájlt.

Ha a fordítás elakad, a `Saved/Logs` és a Visual Studio **Output** ablakának első hibája a lényeges.
Először a `Plugins/ECBridge` fájljait nézd, minden saját kód ott van.

## 2. Az első film

Két kész jelenet van a `Scenes` mappában, mindkettő valódi szimulációs futásból:

| fájl | tartalom |
|---|---|
| `pinatubo.json` | a Pinatubo kitörése (`hist-1991-pinatubo` forgatókönyv), vulkán és környező városok |
| `nankai.json` | nagy földrengés Japánban (`crisis-nankai`), Hamamacu városa; éjszakai jelenet |

Az **Output Log** ablakban válaszd a **Python** módot a parancssor elején, majd:

```python
import ec_build_cinematic; ec_build_cinematic.build("Scenes/pinatubo.json")
```

Ez elkészíti az anyagokat (`/Game/EarthCatastrophe/Materials`), a pályát és a sávot
(`/Game/EarthCatastrophe/Cinematics/pinatubo`), majd megnyitja a Sequencerben. Itt lejátszható és
kézzel is módosítható. Újrafuttatáskor a szkript a saját sávját **felülírja**, a kézi munkát előbb
másold el.

Renderelés:

```python
import ec_render; ec_render.render("pinatubo")
```

A képek a `Saved/MovieRenders/pinatubo` mappába kerülnek (1920×1080, 30 kép/s). Más méret:
`ec_render.render("pinatubo", 3840, 2160)`. Videó belőle, ha van ffmpeg a gépen:

```
ffmpeg -framerate 30 -i pinatubo.%04d.png -c:v libx264 -crf 16 -pix_fmt yuv420p pinatubo.mp4
```

### Saját jelenet

Az `earth-catastrophe` mappában:

```bash
node tools/cli.js scenarios
node tools/cli.js run --scenario hist-2013-haiyan --days 12 --out futas
node tools/cli.js export-scene --save futas/save.json --list
node tools/cli.js export-scene --save futas/save.json --event 1 --terrain 65 --out unreal/EarthCatastrophe/Scenes/haiyan.json
```

A tervezett snittek az Unreal nélkül is megnézhetők:
`python3 unreal/EarthCatastrophe/Content/Python/ec_scene.py unreal/EarthCatastrophe/Scenes/haiyan.json`

A film alapból 60 másodperc (`build("Scenes/haiyan.json", seconds=90)`). Földrengésnél az erős rengés
legfeljebb 45 másodpercig valós időben megy, előtte és utána felgyorsul az idő, ezért ezek a filmek
hosszabbak lehetnek.

## 3. Élő nézet

```bash
node tools/bridge-server.js --scenario crisis-manila --speed 1
```

Az Unrealben egyszer: `import ec_build_cinematic; ec_build_cinematic.build_live_level()`, majd
**Play**. A nézet a legerősebb aktív eseményhez ugrik, és a végéig követi. A teljes földgömb:
`build_globe_level()`.

| billentyű | |
|---|---|
| 1 – 6 | műhold, légi, utcai, radar, híradó, szabad kamera |
| szóköz | szünet / folytatás |
| N | egy szimulált óra (élő nézetben) |
| W A S D, egér | mozgás szabad kamerával |

A szerver címe a `Config/DefaultGame.ini` fájlban van (`ServerUrl`). Csak a saját gépről érhető el.

## Mi van megírva

| rész | feladata |
|---|---|
| `UECBridgeSubsystem` | HTTP-kapcsolat, a szimuláció tükrözése; Blueprint-események: esemény kezdete, fázisváltása, vége, város és idő változása; új játék, léptetés, sebesség, parancsok |
| `AECSceneDirector` | egy helyszín összerakása fájlból vagy élőben |
| `AECSunSky` | nap, ég, köd, felhők a szimulált idő és időjárás szerint |
| `AECTerrain` | domborzat, tenger, városok; a sérült házak összedőlnek, az áram nélküliek elsötétülnek |
| hatásvezérlők | földrengés, árvíz és szökőár, trópusi ciklon, vulkánkitörés, erdőtűz |
| `AECCameraRig` | hat kameramód, a lencse elé rögzített felirattal, amely a renderelt képre is rákerül |
| `UECBroadcastOverlay` | híradós képernyőgrafika (Meridián) játék közben |
| `AECGlobe` | földgömb az aktív eseményekkel |
| `Content/Python` | anyagok, pálya, Sequencer-sáv és renderelés |

**A szimulációból jön:** az események helye, ideje, ereje, a városok kára, áramellátása, vízszintje,
az időjárás, a napállás. **Csak látvány:** az egyes házak helye és alakja, a kis dombok, a füst
gomolygása, a lángok és a por mozgása.

## Ismert hiányok

- A domborzat alapja nagyjából 110 km-es rács, ezért a táj nem a valódi helyszín pontos mása.
- Az épületek egyszerű hasábok. Nincsenek utak, járművek, emberek, növényzet és hangok.
- Az esőt csak felhő és köd jelzi. A radarkép felülnézet, külön radarszínezés nélkül.
- A többi eseménytípus (például becsapódás, tornádó, járvány) a feliratban és a városok állapotában
  látszik, saját látványa nincs.
- Élő nézetben a kép szimulált óránként ugrik, csak a rengés első percei futnak valós időben.
- A képernyőgrafika nincs rajta a renderelt filmen, ott a kamera saját felirata látszik.
- Ha a Python-szkriptek nem futottak le, minden a motor szürke alapanyagával jelenik meg.

## Ha valami nem megy

- **„No module named ec_build_cinematic”**: az *Edit → Plugins* alatt legyen bekapcsolva a *Python
  Editor Script Plugin*, majd indítsd újra a szerkesztőt.
- **„has no attribute ECSceneDirector”**: a bővítmény nem fordult le, vissza az 1. lépéshez.
- **Üres élő nézet**: fut-e a szerver? A `http://127.0.0.1:8792/v1/status` címnek válaszolnia kell,
  és kell legalább egy aktív esemény.
- **A renderelő szkript hibázik**: a sáv kézzel is renderelhető a *Window → Cinematics → Movie Render
  Queue* ablakból.

## Mit ellenőriztem Unreal nélkül

- a projekt-, bővítmény- és modulleírók összhangját, a fejlécek alapszabályait, a zárójeleket;
- hogy minden mezőnév, amelyet a C++ kód olvas, szerepel a híd valódi üzeneteiben;
- a C++ fájlok szintaxisát és típusait `clang++ -fsyntax-only` paranccsal, a motor emlékezetből írt
  utánzatával. Ez az elgépeléseket kiszűri, azt nem bizonyítja, hogy az 5.9 ugyanígy fogadja;
- a Python fájlok szintaxisát, és a jelenettervező rész futását a két kész jeleneten.

A `clang++`-próbán kívül mindez automatikus teszt:
`node --disable-warning=ExperimentalWarning --test tests/bridge/unreal-static.test.js`

A hálózati protokoll leírása: `BRIDGE_PROTOCOL.md`.
