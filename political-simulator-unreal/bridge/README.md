# Híd a szimulációs motor és az Unreal Engine között

A híd a `political-simulator/` motorját változtatás nélkül futtatja, és verziózott JSON-t ad belőle. A motort csak olvassa: a meglévő alkalmazáshoz és a böngészőben tárolt mentésekhez nem nyúl. Nincs külső függősége, Node.js 22.18 vagy újabb kell hozzá.

| Parancs | Mit csinál |
|---|---|
| `npm run export` | Kiírja a fájlokat ide: `../unreal/Content/Data`. Más este: `npm run export -- --seed este-19` |
| `npm run serve` | Helyi HTTP-híd: `http://127.0.0.1:8791/v1` |
| `npm test` | Kilenc teszt: szerződés, egyezés a motor végeredményével, determinizmus, HTTP |

## Fájlok

| Fájl | Tartalom | Jelölés |
|---|---|---|
| `show_demo.json` | 45 másodperces bemutató | SZIMULÁCIÓ |
| `show_night.json` | a teljes, 180 másodperces választási este | SZIMULÁCIÓ |
| `show_test.json` | kitalált pártok, szélső esetek a képernyőkhöz | TESZTADAT |
| `state.json` | parlament, kormány, felmérés, hírek a szimuláció adott napján | SZIMULÁCIÓ |
| `map_hu.json` | a 106 egyéni választókerület hivatalos határa, 0 és 1 közé vetítve | a forrás a fájlban |

A mezők pontos leírása: [`src/contract.ts`](src/contract.ts). Az arányok 0 és 1 közöttiek, az idők másodpercek, a színek `#rrggbb` alakúak.

## HTTP

| Végpont | Válasz |
|---|---|
| `GET /v1` | elérhető műsorok és az élő óra állása |
| `GET /v1/show?id=demo` | teljes műsor (`demo`, `night`, `test`) |
| `GET /v1/moment?id=demo&t=20` | az állás a 20. másodpercben: eredmény, megszólalás, eldőlt körzetek |
| `POST /v1/live/start?id=demo&speed=1` | elindítja az élő órát |
| `GET /v1/live` | az élő óra szerinti pillanat |
| `POST /v1/live/stop` | leállítja az élő órát |
| `GET /v1/state`, `POST /v1/advance?days=7` | a parlament állása, illetve a szimuláció léptetése |
| `GET /v1/map` | körzethatárok |

A híd csak a saját gépről érhető el, és elutasítja a weboldalakról érkező kéréseket. A léptetés csak a híd memóriájában lévő szimulációt érinti, és csak a `/v1/state` válaszában látszik; az elkészült választási műsorok nem változnak.

## Valós és szimulált adat

Minden válaszban szerepel a `source` mező (`status`, `label`, `note`). A `label` szövegét a képernyőn végig ki kell írni. Az előző választás sorai külön mezőben vannak (`previous`), saját jelöléssel (`documented` vagy `simulated`).

A bemutató magja az `este-4`. Az `este-1` … `este-48` magok közül ez adta a legszorosabb eredményt (96–96–7 mandátum, senkinek sincs többsége), ezért a bemutató egyik valós pártot sem mutatja győztesnek. Holtversenynél a híd kihagyja a motor győztes- és vesztesmondatait, mert azok ilyenkor nem igazak.
